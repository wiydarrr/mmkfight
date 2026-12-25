import { DurableObject } from "cloudflare:workers";

import { onRequest as preview } from "../functions/api/preview.js";
import { ReviewQueue } from "./review.mjs";
import { SlowMode } from "./slow.mjs";
import { SupportBot } from "./support.mjs";
import { Staff } from "./staff.mjs";
import { NetworkLimit } from "./network.mjs";
import { moderation, yearListSpam } from "./moderation.mjs";

const start = 1798138800000;
const publicKey = {"kty":"EC","x":"vEOtlX-6nF3ZtidpWGQgI1xgzVEs50k3M9QpmPBZxEE","y":"Q5p3-ku9IfeLUt9KmrQHhN6JiUQEDKQ1J6JZmqoq_xo","crv":"P-256"};
const origins = new Set(["https://mmkfight.com","https://www.mmkfight.com","https://mmkfight.pages.dev","https://wiydarrr.github.io"]);
const DAY = 86400000;
const version="3";
const channel="chat-"+version;
// Les anciens onglets se reconnectent automatiquement. Ils restent isolés du salon
// et n’obtiennent qu’un avis de mise à jour, sans boucle de reconnexion.
function updateNotice(){
  const [client,ws]=Object.values(new WebSocketPair());
  const row={id:"reload-"+version,username:"Chat suspendu",sentAt:new Date().toISOString(),
    text:"Actualise la page pour rejoindre le nouveau chat. Tu peux continuer à regarder le direct sans le chat."};
  ws.accept();
  ws.addEventListener("message",event=>{
    if(event.data==="ping")return ws.send("pong");
    ws.send(JSON.stringify({type:"error",reason:"upgrade"}));
  });
  ws.send(JSON.stringify({type:"ready",reload:true,rows:[row]}));
  return new Response(null,{status:101,webSocket:client});
}
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if(url.pathname==="/api/preview")return preview({request});
    if(url.pathname !== "/api/chat") return env.ASSETS.fetch(request);
    if(request.method!=="GET" || request.headers.get("Upgrade")?.toLowerCase()!=="websocket"){
      return Response.json({status:"websocket"},{status:426,headers:{"Cache-Control":"no-store"}});
    }
    if(!origins.has(request.headers.get("Origin"))) return new Response(null,{status:403});
    if(url.searchParams.get("v")!==version)return updateNotice();
    const id = env.ROOMS.idFromName("mmk-"+start);
    try {
      return await env.ROOMS.get(id).fetch(request);
    } catch (error) {
      console.error("Chat WebSocket indisponible", error);
      const message=String(error?.message??"");
      let reason="chat-unavailable";
      if(/daily|quota|free tier|billing|plan limit/i.test(message))reason="chat-quota";
      else if(error?.overloaded||/overload|too many|cpu|memory/i.test(message))reason="chat-busy";
      else if(/storage|sqlite|sql|database/i.test(message))reason="chat-storage";
      else if(/restart|reset|disconnect/i.test(message))reason="chat-restarting";
      return Response.json({status:reason},{status:503,headers:{"Cache-Control":"no-store","Retry-After":"15"}});
    }
  }
};

const uuid = value => typeof value==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
const reserved = name => /^(?:mmk|mmkfight|mmkfightadmin|soutienmmkbot|mmkfightbot|botmmkfight)$|^admin|^(?:modo|moderateur|moderator)\d*$/.test(name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,""));
async function adminProof(proof,text,replyTo){
  if(!uuid(proof?.id)||!Number.isSafeInteger(proof.at)||Math.abs(proof.at-Date.now())>300000 ||
      typeof proof.sig!=="string"||proof.sig.length!==88) return null;
  try {
    const {id,at,sig}=proof;
    const key=await crypto.subtle.importKey("jwk",publicKey,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const data=new TextEncoder().encode(JSON.stringify(replyTo
      ? ["mmkfight:reply:1",start,"MMK FIGHT",id,at,text,replyTo]
      : ["mmkfight:chat:1",start,"MMK FIGHT",id,at,text]));
    const valid=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,Uint8Array.from(atob(sig),s=>s.charCodeAt(0)),data);
    return valid ? {id,at,sig} : null;
  }catch{return null}
}

// Les onglets déjà ouverts utilisent le champ moderator pour rendre les liens cliquables.
// Cette compatibilité d’affichage ne confère aucun droit au bot.
const encode=packet=>JSON.stringify(packet,(_key,v)=>v?.bot===true?{...v,moderator:true}:v);

export class FightRoom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.sql=ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS messages (seq INTEGER PRIMARY KEY, id TEXT UNIQUE, stamp INTEGER, body TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS room_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    this.review=new ReviewQueue(this);
    // Effacement unique de la discussion, sans toucher aux rôles ni à la configuration.
    const reset="reset-2026-12-24-review";
    if(start===1798138800000&&!this.sql.exec("SELECT key FROM room_settings WHERE key=?",reset).toArray().length){
      ctx.storage.transactionSync(()=>{
        this.sql.exec("DELETE FROM messages");
        this.sql.exec("DELETE FROM pending_chat");
        this.sql.exec("DELETE FROM room_settings WHERE key='pin'");
        this.sql.exec("UPDATE room_settings SET value=json_remove(value,'$.pin') WHERE key='support'");
        this.sql.exec("INSERT INTO room_settings VALUES(?,?)",reset,String(Date.now()));
      });
      for(const ws of ctx.getWebSockets()){
        try{if(ws.deserializeAttachment()?.version!==version)ws.close(4012,"reload")}catch{}
      }
    }
    this.slow=new SlowMode();
    this.staff=new Staff(this,start,publicKey);
    this.bot=new SupportBot(this);
    this.network=new NetworkLimit(this.sql);
    this.cleanYearSpam();
    // Masquer aussi les messages de l'ancien historique qui enfreignent les nouvelles règles.
    this.hiddenRows=new Set();
    for(const {body} of this.sql.exec("SELECT body FROM messages WHERE stamp > ?",Date.now()-DAY)){
      const row=JSON.parse(body);
      if(!row.bot&&!row.admin_proof&&!row.moderator&&moderation(row.username,row.text)){
        this.hiddenRows.add(row.id);
      }
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
  }
  cleanYearSpam(){
    const migration="clean-year-list-spam";
    if(this.sql.exec("SELECT key FROM room_settings WHERE key=?",migration).toArray().length)return;
    this.ctx.storage.transactionSync(()=>{
      for(const row of this.sql.exec("SELECT id,body FROM messages").toArray()){
        if(!yearListSpam(JSON.parse(row.body).text))continue;
        this.sql.exec("DELETE FROM messages WHERE id=?",row.id);
      }
      const pin=this.staff.pin();
      if(pin&&yearListSpam(pin.text))this.sql.exec("DELETE FROM room_settings WHERE key='pin'");
      this.sql.exec("INSERT INTO room_settings VALUES(?,?)",migration,String(Date.now()));
    });
    for(const ws of this.ctx.getWebSockets(channel)){
      if(!ws.deserializeAttachment()?.network){
        try{ws.close(1012,"reconnect")}catch{}
      }
    }
  }
  async fetch(request){
    // L’adresse fournie par Cloudflare sert à limiter les connexions parallèles.
    const network=await this.network.bucket(request.headers.get("CF-Connecting-IP"));
    const tags=[channel];
    if(network){
      const tag="net-"+network;
      if(this.ctx.getWebSockets(tag).length>=64){
        return new Response("Trop de connexions au chat sur ce réseau.",{
          status:429,headers:{"Retry-After":"30"}
        });
      }
      tags.push(tag);
    }
    this.onlineCount??=this.ctx.getWebSockets(channel).length;
    const now=Date.now();
    if(this.bot.state.link&&this.onlineCount===0){
      this.bot.tick(true);
      this.schedule(true).catch(error=>console.error("Chat alarm",error));
    }
    // Réutiliser le même historique lors des vagues de reconnexion.
    if(!this.joinSnapshot||this.joinSnapshot.until<=now){
      const rows=this.sql.exec("SELECT body FROM messages WHERE stamp > ? ORDER BY seq DESC LIMIT 100",now-DAY)
        .toArray().reverse().map(row=>JSON.parse(row.body)).filter(row=>!this.hiddenRows.has(row.id));
      const pin=this.bot.active()||this.staff.pin();
      this.joinSnapshot={until:now+1000,rows,pin:this.hiddenRows.has(pin?.id)?null:pin};
    }
    const pair=new WebSocketPair();
    const socket=pair[1];
    this.ctx.acceptWebSocket(socket,tags);
    const nonce=crypto.randomUUID();
    socket.serializeAttachment({nonce,version,network});
    this.onlineCount++;
    socket.send(encode({type:"ready",nonce,pin:this.joinSnapshot.pin,online:this.onlineCount,rows:this.joinSnapshot.rows}));
    this.countLater();
    return new Response(null,{status:101,webSocket:pair[0]});
  }
  publish(packet){
    if(["message","removed","pin"].includes(packet.type))this.joinSnapshot=null;
    const json=encode(packet);
    for(const ws of this.ctx.getWebSockets(channel)){
      try { ws.send(json); } catch { /* L'onglet vient de fermer. */ }
    }
  }
  countLater(){
    if(this.pending)return;
    const largeRoom=this.onlineCount>=5000;
    this.pending=setTimeout(()=>{
      this.pending=null;
      this.onlineCount=this.ctx.getWebSockets(channel).length;
      const change=Math.abs(this.onlineCount-(this.lastOnlineCount??-1));
      const threshold=this.onlineCount>=5000?Math.ceil(this.onlineCount*.05):1;
      if(change<threshold)return;
      this.lastOnlineCount=this.onlineCount;
      this.publish({type:"online",online:this.onlineCount});
    },largeRoom?45000:12000);
  }
  webSocketClose(socket,code,reason){
    try{socket.close(code,reason)}catch{}
    if(this.onlineCount!=null)this.onlineCount=Math.max(0,this.onlineCount-1);
    this.countLater();
  }
  webSocketError(socket){
    try{socket.close(1011,"connection")}catch{}
    this.countLater();
  }
  async webSocketMessage(socket,raw){
    if(socket.deserializeAttachment()?.version!==version)return socket.close(4012,"reload");
    if(typeof raw!=="string"||raw.length>3200)return socket.close(1009,"size");
    let msg;
    try{msg=JSON.parse(raw)}catch{return socket.close(1003,"json")}
    if(msg?.type==="tool")return this.staff.handle(socket,msg);
    const reject=(reason,retryMs)=>socket.send(JSON.stringify({type:"error",reason,retryMs}));
    if(!uuid(msg?.id)||typeof msg.username!=="string"||typeof msg.text!=="string")return reject("invalid");
    const username=msg.username.trim(),text=msg.text.trim();
    if(!username||username.length>24||!text||text.length>300||/[\u0000-\u001f]/.test(username))return reject("invalid");
    const replyTo=msg.replyTo;
    if(replyTo!=null && (typeof replyTo!=="string"||!uuid(replyTo.replace(/^owner-/,""))))return reject("invalid");
    let proof=null;
    if(username==="MMK FIGHT"){
      proof=await adminProof(msg.admin_proof,text,replyTo);
      if(!proof)return reject("reserved");
    }
    const session=socket.deserializeAttachment()||{},stamp=Date.now();
    if(!session.slow&&!session.client&&uuid(msg.client))session.client=msg.client;
    const moderator=!proof&&this.staff.active(session);
    const spectator=!proof&&!moderator;
    if(!proof&&(reserved(username)||(!moderator&&session.name&&session.name!==username)))return reject("reserved");
    if(spectator){
      if(!session.network)return socket.close(1012,"reconnect");
      const denied=this.slow.check(socket,session,text,stamp,false);
      if(denied)return reject(denied.reason,denied.retryMs);
      const penalty=this.network.penalty(session.network,stamp);
      if(penalty)return reject("muted",penalty);
    }
    const violation=moderation(username,text,!!proof||moderator);
    if(violation){
      if(spectator&&["name","link","text"].includes(violation)){
        const penalty=this.network.penalty(session.network,stamp,true);
        const muted=this.slow.violation(socket,session,stamp);
        if(muted||penalty)this.review.cancel(session.nonce);
        await this.schedule();
        if(muted||penalty)return reject("muted",penalty||600000);
      }
      return reject(violation);
    }
    const row={id:proof?"owner-"+proof.id:msg.id,username,text,sentAt:new Date(stamp).toISOString(),admin_proof:proof};
    if(moderator)row.moderator=true;
    // Seule la référence est conservée. Le texte cité vient du message d'origine.
    if(replyTo){
      const source=this.sql.exec("SELECT id FROM messages WHERE id=? AND stamp>?",replyTo,Date.now()-DAY).toArray();
      if(!source.length)return reject("replyGone");
      row.replyTo=replyTo;
    }
    if(spectator){
      const wait=this.network.reserve(session.network,stamp);
      if(wait)return reject("rate",wait);
      session.name=username;
      this.slow.accepted(socket,session,text,stamp);
      return this.review.add(socket,session,row,stamp);
    }
    const stored=this.sql.exec("INSERT OR IGNORE INTO messages(id,stamp,body) VALUES(?,?,?)",row.id,stamp,JSON.stringify(row));
    if(!stored.rowsWritten)return reject("duplicate");
    this.staff.remember(row,socket);
    this.trimHistory();
    if(await this.ctx.storage.getAlarm()===null)await this.schedule();
    if(this.staff.senders.has(row.id))this.publish({type:"message",row});
  }
  trimHistory(){
    this.sql.exec("DELETE FROM messages WHERE seq <= (SELECT MAX(seq) FROM messages)-100");
  }
  async schedule(online=this.ctx.getWebSockets(channel).length>0){
    // L’objet dispose d’une seule alarme pour le bot et la rétention de l’historique.
    const first=this.sql.exec("SELECT MIN(stamp) AS stamp FROM messages").one().stamp;
    const due=Math.min(first==null?Infinity:first+DAY,this.bot.deadline(online),this.review.deadline(),this.network.deadline());
    if(Number.isFinite(due))await this.ctx.storage.setAlarm(due);
    else await this.ctx.storage.deleteAlarm();
  }
  async alarm(){
    this.sql.exec("DELETE FROM messages WHERE stamp <= ?",Date.now()-DAY);
    if(!this.staff.pin())this.sql.exec("DELETE FROM room_settings WHERE key='pin'");
    const online=this.ctx.getWebSockets(channel).length>0;
    const now=Date.now();
    this.review.publishDue(now);
    this.network.prune(now);
    this.bot.tick(online);
    await this.schedule(online);
  }
}

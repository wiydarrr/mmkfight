import { DurableObject } from "cloudflare:workers";

import { moderation } from "./moderation.mjs";

const start = 1798138800000;
const publicKey = {"kty":"EC","x":"vEOtlX-6nF3ZtidpWGQgI1xgzVEs50k3M9QpmPBZxEE","y":"Q5p3-ku9IfeLUt9KmrQHhN6JiUQEDKQ1J6JZmqoq_xo","crv":"P-256"};
const origins = new Set(["https://mmkfight.com","https://www.mmkfight.com","https://mmkfight.pages.dev","https://wiydarrr.github.io"]);
const DAY = 86400000;
export default {
  async fetch(request,env) {
    const url = new URL(request.url);
    if(url.pathname !== "/api/chat") return env.ASSETS.fetch(request);
    if(request.method!=="GET" || request.headers.get("Upgrade")?.toLowerCase()!=="websocket"){
      return Response.json({status:"websocket"},{status:426,headers:{"Cache-Control":"no-store"}});
    }
    if(!origins.has(request.headers.get("Origin"))) return new Response(null,{status:403});
    const id = env.ROOMS.idFromName("mmk-"+start);
    return env.ROOMS.get(id).fetch(request);
  }
};

const uuid = value => typeof value==="string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(value);
const reserved = name => /^(?:mmk|mmkfight|mmkfightadmin)$|^admin/.test(name.normalize("NFKC").toLowerCase().replace(/[^a-z0-9]/g,""));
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

export class FightRoom extends DurableObject {
  constructor(ctx,env){
    super(ctx,env);
    this.sql=ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS messages (seq INTEGER PRIMARY KEY, id TEXT UNIQUE, stamp INTEGER, body TEXT)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS room_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
    // Remise à zéro unique demandée par le propriétaire pour la soirée du 24 décembre.
    if(start===1798138800000 && !this.sql.exec("SELECT key FROM room_settings WHERE key='reset-2026-12-24'").toArray().length){
      ctx.storage.transactionSync(()=>{
        this.sql.exec("DELETE FROM messages");
        this.sql.exec("INSERT INTO room_settings VALUES('reset-2026-12-24',?)",String(Date.now()));
      });
    }
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping","pong"));
  }
  async fetch(){
    const pair=new WebSocketPair();
    const socket=pair[1];
    this.ctx.acceptWebSocket(socket);
    const rows=this.sql.exec("SELECT body FROM messages WHERE stamp > ? ORDER BY seq DESC LIMIT 100",Date.now()-DAY)
      .toArray().reverse().map(row=>JSON.parse(row.body));
    socket.send(JSON.stringify({type:"ready",online:this.ctx.getWebSockets().length,rows}));
    this.countLater();
    return new Response(null,{status:101,webSocket:pair[0]});
  }
  publish(packet){
    const json=JSON.stringify(packet);
    for(const ws of this.ctx.getWebSockets()){
      try { ws.send(json); } catch { /* L'onglet vient de fermer. */ }
    }
  }
  countLater(){
    if(this.pending)return;
    this.pending=setTimeout(()=>{
      this.pending=null;
      this.publish({type:"online",online:this.ctx.getWebSockets().length});
    },1500);
  }
  webSocketClose(socket,code,reason){
    try{socket.close(code,reason)}catch{}
    this.countLater();
  }
  webSocketError(socket){
    try{socket.close(1011,"connection")}catch{}
    this.countLater();
  }
  async webSocketMessage(socket,raw){
    if(typeof raw!=="string"||raw.length>3200)return socket.close(1009,"size");
    let msg;
    try{msg=JSON.parse(raw)}catch{return socket.close(1003,"json")}
    const reject=reason=>socket.send(JSON.stringify({type:"error",reason}));
    if(!uuid(msg?.id)||typeof msg.username!=="string"||typeof msg.text!=="string")return reject("invalid");
    const username=msg.username.trim(),text=msg.text.trim(),stamp=Date.now();
    if(!username||username.length>24||!text||text.length>300||/[\u0000-\u001f]/.test(username))return reject("invalid");
    const session=socket.deserializeAttachment()||{};
    if(stamp-session.last<1800)return reject("rate");
    session.last=stamp;
    socket.serializeAttachment(session);
    const replyTo=msg.replyTo;
    if(replyTo!=null && (typeof replyTo!=="string"||!uuid(replyTo.replace(/^owner-/,""))))return reject("invalid");
    let proof=null;
    if(username==="MMK FIGHT"){
      proof=await adminProof(msg.admin_proof,text,replyTo);
      if(!proof)return reject("reserved");
    }else{
      if(reserved(username)||(session.name && session.name!==username))return reject("reserved");

    }
    const violation=moderation(username,text,!!proof);
    if(violation)return reject(violation);
    if(!proof){
      if(session.previous===text&&stamp-session.previousAt<20000)return reject("rate");
      session.previous=text;session.previousAt=stamp;session.name=username;
      socket.serializeAttachment(session);
    }
    const row={id:proof?"owner-"+proof.id:msg.id,username,text,sentAt:new Date(stamp).toISOString(),admin_proof:proof};
    // Seule la référence est conservée. Le texte cité vient du message d'origine.
    if(replyTo){
      const source=this.sql.exec("SELECT id FROM messages WHERE id=? AND stamp>?",replyTo,Date.now()-DAY).toArray();
      if(!source.length)return reject("replyGone");
      row.replyTo=replyTo;
    }
    const stored=this.sql.exec("INSERT OR IGNORE INTO messages(id,stamp,body) VALUES(?,?,?)",row.id,stamp,JSON.stringify(row));
    if(!stored.rowsWritten)return reject("duplicate");
    this.sql.exec("DELETE FROM messages WHERE seq <= (SELECT MAX(seq) FROM messages)-100");
    if(await this.ctx.storage.getAlarm()===null)await this.ctx.storage.setAlarm(stamp+DAY);
    this.publish({type:"message",row});
  }
  async alarm(){
    this.sql.exec("DELETE FROM messages WHERE stamp <= ?",Date.now()-DAY);
    const first=this.sql.exec("SELECT MIN(stamp) AS stamp FROM messages").one().stamp;
    if(first!=null)await this.ctx.storage.setAlarm(first+DAY);
  }
}

// Les commandes de gestion sont signées pour cette soirée et cette connexion.
// Les clés privées des modérateurs sont générées et conservées dans leur navigateur.
const TTL=10*60*1000;
const DAY=86400000;
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const safeSend=(ws,packet)=>{try{ws.send(JSON.stringify(packet))}catch{}};
async function verify(ownerKey,start,nonce,cmd){
  try{
    if(typeof cmd.sig!=="string"||cmd.sig.length!==88||!nonce)return false;
    const owner=cmd.actor==="owner";
    if(!owner&&(typeof cmd.actor!=="string"||cmd.actor.length!==88))return false;
    const key=await crypto.subtle.importKey(owner?"jwk":"raw",owner?ownerKey:decode(cmd.actor),
      {name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    const data=JSON.stringify(["mmkfight:staff:1",start,nonce,cmd.seq,cmd.actor,cmd.op,cmd.value]);
    return await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,decode(cmd.sig),new TextEncoder().encode(data));
  }catch{return false}
}
export class Staff {
  constructor(room,start,ownerKey){
    this.room=room;
    this.sql=room.sql;
    this.start=start;
    this.ownerKey=ownerKey;
    this.senders=new Map();
    this.sql.exec("CREATE TABLE IF NOT EXISTS mods (id TEXT PRIMARY KEY, label TEXT, device TEXT UNIQUE, invite TEXT UNIQUE, until INTEGER)");
  }
  remember(row,socket){
    this.senders.set(row.id,socket);
    if(this.senders.size>100)this.senders.delete(this.senders.keys().next().value);
  }
  active(session){
    return !!session.mod && !!this.sql.exec("SELECT id FROM mods WHERE id=? AND device IS NOT NULL",session.mod).toArray().length;
  }
  pin(){
    const pin=this.sql.exec("SELECT value FROM room_settings WHERE key='pin'").toArray()[0];
    if(!pin)return null;
    const row=JSON.parse(pin.value);
    return Date.parse(row.sentAt)>Date.now()-DAY?row:null;
  }
  setPin(row){
    this.room.bot.dismiss(false);
    if(row)this.sql.exec("INSERT OR REPLACE INTO room_settings VALUES('pin',?)",JSON.stringify(row));
    else this.sql.exec("DELETE FROM room_settings WHERE key='pin'");
    this.room.publish({type:"pin",row});
  }
  list(){
    this.sql.exec("DELETE FROM mods WHERE device IS NULL AND until<=?",Date.now());
    return this.sql.exec("SELECT id,label,until FROM mods ORDER BY rowid DESC").toArray();
  }
  async handle(ws,cmd){
    const send=(info={})=>safeSend(ws,{type:"toolResult",seq:cmd.seq,...info});
    const deny=(error="denied")=>send({error});
    let session=ws.deserializeAttachment()||{};
    if(!Number.isSafeInteger(cmd.seq)||cmd.seq<1||cmd.seq<=(session.seq||0)||
      typeof cmd.op!=="string"||typeof cmd.value!=="string"||cmd.value.length>(cmd.op==="support"?512:128))return deny();
    if(Date.now()-session.lastTool<150)return deny("rate");
    session.lastTool=Date.now();session.seq=cmd.seq;
    ws.serializeAttachment(session);
    const {op,actor,value}=cmd;
    const owner=actor==="owner";
    if(!owner&&!["claim","resume","remove","mute","pin","unpin"].includes(op))return deny();
    if(!owner&&op==="claim"&&!this.sql.exec("SELECT id FROM mods WHERE invite=? AND until>?",value,Date.now()).toArray().length)return deny("badInvite");
    if(!owner&&op!=="claim"&&!this.sql.exec("SELECT id FROM mods WHERE device=?",actor).toArray().length)return deny("revoked");
    if(!await verify(this.ownerKey,this.start,session.nonce,cmd))return deny();
    session=ws.deserializeAttachment();
    if(!session||session.seq!==cmd.seq)return deny();
    if(!owner){
      if(op==="claim"){
        const claimed=this.sql.exec("UPDATE OR IGNORE mods SET device=?,invite=NULL,until=NULL WHERE invite=? AND until>? AND device IS NULL",actor,value,Date.now());
        if(!claimed.rowsWritten)return deny("badInvite");
      }
      const member=this.sql.exec("SELECT id FROM mods WHERE device=?",actor).toArray()[0];
      if(!member)return deny("revoked");
      if(op==="claim"||op==="resume"){
        session.mod=member.id;ws.serializeAttachment(session);
        return send({role:member.id});
      }
      if(session.mod!==member.id)return deny();
    }
    if(owner&&op==="support"){
      if(!await this.room.bot.configure(value))return deny("badPayPal");
      return send({link:this.room.bot.state.link});
    }
    if(owner&&op==="list")return send({mods:this.list(),link:this.room.bot.state.link});
    if(owner&&op==="invite"){
      const label=value.trim();
      if(!label||label.length>32||this.list().length>=40)return deny();
      const code="MMK-"+crypto.randomUUID().replace(/-/g,"");
      this.sql.exec("INSERT INTO mods(id,label,invite,until) VALUES(?,?,?,?)",crypto.randomUUID(),label,code,Date.now()+TTL);
      return send({code});
    }
    if(owner&&op==="revoke"){
      this.sql.exec("DELETE FROM mods WHERE id=?",value);
      this.room.publish({type:"revoke",id:value});
      return send({mods:this.list(),link:this.room.bot.state.link});
    }
    const temporary=this.room.bot.active();
    if(op==="unpin"&&temporary?.id===value){this.room.bot.dismiss();return send()}
    const pinned=this.pin();
    if(op==="unpin"&&pinned?.id===value){this.setPin(null);return send()}
    if(!["pin","mute","remove"].includes(op))return deny();
    const rec=this.sql.exec("SELECT body FROM messages WHERE id=? AND stamp>?",value,Date.now()-DAY).toArray()[0];
    const row=rec?JSON.parse(rec.body):pinned?.id===value?pinned:temporary?.id===value?temporary:null;
    if(!row)return deny("replyGone");
    if(row.bot&&op!=="remove")return deny();
    if(op==="pin"){
      this.setPin(row);return send();
    }
    if(row.admin_proof&&!owner)return deny();
    if(op==="mute"){
      const target=this.senders.get(value);
      if(!target||target.readyState!==1||row.admin_proof||row.moderator)return deny("gone");
      const state=target.deserializeAttachment();
      if(!state||this.active(state))return deny();
      this.room.slow.mute(target,state);
      this.room.review.cancel(state.nonce);
      safeSend(target,{type:"muted",retryMs:TTL});
    }
    this.sql.exec("DELETE FROM messages WHERE id=?",value);
    this.senders.delete(value);
    if(temporary?.id===value)this.room.bot.dismiss();
    if(pinned?.id===value){
      if(temporary)this.sql.exec("DELETE FROM room_settings WHERE key='pin'");
      else this.setPin(null);
    }
    this.room.publish({type:"removed",id:value});
    return send();
  }
}

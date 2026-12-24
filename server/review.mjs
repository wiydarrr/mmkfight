import { CHAT_GAP_MS } from "./slow.mjs";
import { moderation } from "./moderation.mjs";

// Aucune entrée ne rejoint l’historique public avant cette échéance.
const WAIT=10000;
function fingerprint(text){
  return text.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}]/gu,"")
    .replace(/(.)\1+/gu,"$1");
}
export class ReviewQueue{
  constructor(room){
    this.room=room;
    this.sql=room.sql;
    this.sources=new Map();
    this.sql.exec("CREATE TABLE IF NOT EXISTS pending_chat (id TEXT PRIMARY KEY, due INTEGER NOT NULL, sender TEXT, phrase TEXT, body TEXT)");
    this.sql.exec("CREATE INDEX IF NOT EXISTS pending_due ON pending_chat(due)");
  }
  deadline(){
    return this.sql.exec("SELECT MIN(due) AS due FROM pending_chat").one().due??Infinity;
  }
  async add(socket,session,row,stamp){
    const due=stamp+WAIT;
    const phrase=fingerprint(row.text);
    const insert=this.sql.exec("INSERT OR IGNORE INTO pending_chat VALUES(?,?,?,?,?)",row.id,due,session.nonce,phrase,JSON.stringify(row));
    if(!insert.rowsWritten)return socket.send(JSON.stringify({type:"error",reason:"duplicate"}));
    this.sources.set(row.id,socket);
    socket.send(JSON.stringify({type:"review",id:row.id,delay:WAIT,retryMs:CHAT_GAP_MS}));
    const alarm=await this.room.ctx.storage.getAlarm();
    if(alarm==null||alarm>due)await this.room.schedule();
  }
  reject(id,reason){
    const ws=this.sources.get(id);
    this.sources.delete(id);
    if(ws?.readyState===1)try{ws.send(JSON.stringify({type:"error",id,reason}))}catch{}
  }
  cancel(nonce){
    for(const {id} of this.sql.exec("DELETE FROM pending_chat WHERE sender=? RETURNING id",nonce).toArray())this.reject(id,"muted");
  }
  publishDue(now){
    const ready=this.sql.exec("SELECT * FROM pending_chat WHERE due<=? ORDER BY due,rowid LIMIT 100",now).toArray();
    if(!ready.length)return;
    // Détecter aussi les copier-coller entre plusieurs comptes pendant l’attente.
    const recent=new Set(this.sql.exec("SELECT body FROM messages WHERE stamp>=?",now-60000).toArray()
      .map(entry=>fingerprint(JSON.parse(entry.body).text)));
    for(const job of ready){
      const row=JSON.parse(job.body);
      let reason=moderation(row.username,row.text);
      if(!reason&&job.phrase.length>=18&&recent.has(job.phrase))reason="repeat";
      if(!reason&&row.replyTo&&!this.sql.exec("SELECT id FROM messages WHERE id=?",row.replyTo).toArray().length)reason="replyGone";
      if(job.due<now-60000)reason="invalid";
      row.sentAt=new Date(now).toISOString();
      this.room.ctx.storage.transactionSync(()=>{
        this.sql.exec("DELETE FROM pending_chat WHERE id=?",job.id);
        if(!reason&&!this.sql.exec("INSERT OR IGNORE INTO messages(id,stamp,body) VALUES(?,?,?)",row.id,now,JSON.stringify(row)).rowsWritten)reason="duplicate";
      });
      if(reason){this.reject(row.id,reason);continue}
      recent.add(job.phrase);
      const ws=this.sources.get(row.id);
      if(ws)this.room.staff.remember(row,ws);
      this.sources.delete(row.id);
      this.room.publish({type:"message",row});
    }
    this.room.trimHistory();
  }
}

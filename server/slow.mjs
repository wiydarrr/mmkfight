// Le serveur fait foi pour chaque connexion. Un identifiant aléatoire privé
// prolonge le délai lors d'un rechargement sans pénaliser une IP partagée.
export const CHAT_GAP_MS=120000;
const WINDOW=180000, MUTE=600000;
function compact(text){
  return text.normalize("NFKD").toLowerCase().replace(/[^\p{L}\p{N}\p{S}]/gu,"")
    .replace(/(.)\1{2,}/gu,"$1$1") || text;
}
export class SlowMode {
  constructor(){this.recent=new Map()}
  save(ws,session,state,now){
    session.slow=state;
    ws.serializeAttachment(session);
    if(!session.client)return;
    const cache=this.recent;
    cache.delete(session.client);
    cache.set(session.client,{state,expires:now+MUTE});
    for(const [key,value] of cache){
      if(value.expires>now&&cache.size<=10000)break;
      cache.delete(key);
    }
  }
  state(session){
    return this.recent.get(session.client)?.state||session.slow||{};
  }
  mute(ws,session){
    const now=Date.now();
    this.save(ws,session,{mutedUntil:now+MUTE},now);
  }
  check(ws,session,text,now,owner){
    const state=this.state(session);
    const error=(reason,retryMs=0)=>({reason,retryMs});
    if(now<state.mutedUntil)return error("muted",state.mutedUntil-now);
    const delay=(state.last||0)+CHAT_GAP_MS-now;
    const duplicate=!owner&&now-state.last<WINDOW&&state.previous===compact(text);
    if(!duplicate&&delay<=0)return null;
    if(!owner){
      if(!state.since||now-state.since>=WINDOW){
        state.since=now;state.copies=0;state.bursts=0;
      }
      if(duplicate)state.copies++;
      if(delay>0)state.bursts++;
      if(state.copies>=3||state.bursts>=6){
        this.mute(ws,session);
        return error("muted",MUTE);
      }
      this.save(ws,session,state,now);
    }
    return delay>0?error("rate",delay):error("repeat");
  }
  violation(ws,session,now){
    const state=this.state(session);
    if(!state.firstBlocked||now-state.firstBlocked>=WINDOW){
      state.firstBlocked=now;state.blocked=0;
    }
    if(++state.blocked>=4){this.mute(ws,session);return true}
    this.save(ws,session,state,now);return false;
  }
  accepted(ws,session,text,now){
    const state=this.state(session);
    state.last=now;state.previous=compact(text);
    this.save(ws,session,state,now);
  }
}

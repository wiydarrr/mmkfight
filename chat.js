"use strict";
const log=$("log"),form=$("form");
let statusKey="connecting",visitors=null,sendMessage,sending=false,lastSent=0;
let client,localChannel,chatAttempt=0;
const seen=new Set(),palette=["#c0fa38","#ffb65c","#7ac6ff","#72e3cc","#fa88ac","#baa4ff"];
const uid=()=>crypto.randomUUID?.()||Date.now()+"-"+Math.random();
function renderChat(){
  const local=statusKey==="localChat",offline=statusKey==="offline";
  const ready=statusKey==="connected"||local;
  $("online").classList.toggle("on",statusKey==="connected");
  $("online").textContent=visitors&&statusKey==="connected"?visitors+" "+t("online"):t(statusKey);
  $("welcome").textContent=t(offline?"unplug":"welcome");
  $("invite").textContent=t(offline?"unplugHint":"invite");
  $("reconnect").hidden=!offline;
  if(local)$("online").append(icon("reset"));
  $("online").disabled=!local&&!offline;
  $("online").title=local||offline?t("retry"):"";
  document.querySelector(".note").textContent=local?t("localHint"):t("chatNote");
  $("send").disabled=sending||!ready;
  $("text").disabled=$("username").disabled=offline;
  if($("chat").classList.contains("expanded"))command("pop","close");
  else command("pop","pop");
}
function statusChat(key){
  statusKey=key;renderChat();
  if(log.children.length>1&&(key==="offline"||key==="localChat")){
    $("empty").hidden=false;
    log.append($("empty"));log.scrollTop=log.scrollHeight;
  }
}
function appendMessage(msg){
  if(typeof msg?.username!=="string"||typeof msg.text!=="string")return;
  const name=msg.username.trim().slice(0,24),text=msg.text.trim().slice(0,300),id=String(msg.id??"");
  if(!name||!text||seen.has(id))return;
  if(id)seen.add(id);
  if(seen.size>500)seen.delete(seen.values().next().value);
  const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<80;
  $("empty").hidden=true;
  const article=el("article",null,"msg"), avatar=el("b",Array.from(name)[0].toUpperCase()),user=el("strong",name);
  user.style.color=avatar.style.color=palette[Array.from(name).reduce((a,c)=>a+c.codePointAt(0),0)%palette.length];
  const date=new Date(Date.parse(msg.created_at||msg.sentAt)||Date.now()),time=el("time",date.toLocaleTimeString(lang,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"}));
  time.dateTime=date.toISOString();
  // Afficher les messages comme texte brut, jamais comme HTML.
  article.append(avatar,user,time,el("p",text));log.append(article);
  if(log.children.length>101)log.querySelector(".msg").remove();
  if(bottom)log.scrollTop=log.scrollHeight;
}
$("pop").onclick=()=>{
  const expanded=$("chat").classList.toggle("expanded");
  $("pop").setAttribute("aria-expanded",expanded);
  document.querySelectorAll(".mast,.intro,#screen,.bottom,footer").forEach(n=>n.inert=expanded);
  renderChat();
};
for(const emoji of ["🔥","👊","🥊","😱","😂","👏","❤️"]){
  const btn=el("button",emoji);
  btn.type="button";btn.onclick=()=>{
    const input=$("text");
    if(input.value.length+emoji.length>300)return;
    input.setRangeText(emoji,input.selectionStart,input.selectionEnd,"end");input.focus();
  };
  $("emojis").append(btn);
}
try{$("username").value=sessionStorage.getItem("mmk-username")||""}catch{}
form.onsubmit=async e=>{
  e.preventDefault();
  if(sending||!sendMessage||$("send").disabled)return;
  const username=$("username").value.trim().slice(0,24),text=$("text").value.trim().slice(0,300);
  if(!username||!text){$(username?"text":"username").focus();return}
  if(Date.now()-lastSent<2000){notify(t("rate"));return}
  sending=true;lastSent=Date.now();renderChat();
  try{sessionStorage.setItem("mmk-username",username)}catch{}
  try{
    await sendMessage({username,text});
    if($("text").value.trim()===text)$("text").value="";
    log.scrollTop=log.scrollHeight;
  }catch{notify(t("failed"))}
  finally{sending=false;renderChat()}
};
function presence(db,id){
  const channel=db.channel("mmkfight-visitors",{config:{presence:{key:uid()}}});
  channel.on("presence",{event:"sync"},()=>{
    if(id!==chatAttempt)return;
    visitors=Object.values(channel.presenceState()).flat().length;
    if(visitors>CONFIG.maxViewers)roomFull=true;
    else if(visitors<CONFIG.reopenViewers)roomFull=false;
    renderChat();renderPlayer();
  }).subscribe(async state=>{
    if(id!==chatAttempt)return;
    if(state==="SUBSCRIBED"){
      try{await channel.track({online_at:new Date().toISOString()})}catch{}
    }else{
      visitors=null;roomFull=false;renderChat();renderPlayer();
    }
  });
}
function localChat(id){
  if(id!==chatAttempt)return;
  if(!window.BroadcastChannel){statusChat("offline");return}
  try{
    localChannel=new BroadcastChannel("mmk-local-"+start);
    localChannel.onmessage=e=>appendMessage(e.data);
    sendMessage=async msg=>{
      const payload={...msg,id:uid(),sentAt:new Date().toISOString()};
      localChannel.postMessage(payload);appendMessage(payload);
    };
    statusChat("localChat");
  }catch{statusChat("offline")}
}
async function connect(){
  const id=++chatAttempt;
  if(localChannel)$("text").value="";
  localChannel?.close();localChannel=null;
  sendMessage=null;visitors=null;roomFull=false;
  log.replaceChildren($("empty"));$("empty").hidden=false;seen.clear();
  statusChat("connecting");renderPlayer();
  const previous=client;
  if(previous)previous.removeAllChannels().catch(()=>{});
  if(!navigator.onLine){localChat(id);return}
  try{
    if(!window.supabase)await loadScript("assets/supabase.js");
    if(id!==chatAttempt)return;
    const db=client=window.supabase.createClient(CONFIG.supabaseUrl,CONFIG.supabaseKey,{
      auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}
    });
    const fields="id, username, text, created_at";
    const history=()=>db.from(CONFIG.chatTable).select(fields).order("created_at",{ascending:false}).limit(50)
      .abortSignal(AbortSignal.timeout(9000));
    const {data,error}=await history();
    if(id!==chatAttempt)return;
    const ephemeral=["42P01","PGRST205"].includes(error?.code);
    if(error&&!ephemeral){localChat(id);return}
    const channel=ephemeral?db.channel("mmkfight-public-chat",{config:{broadcast:{self:false,ack:true}}}):db.channel("mmkfight-chat-rows");
    if(ephemeral){
      channel.on("broadcast",{event:"message"},({payload})=>{if(id===chatAttempt)appendMessage(payload)});
      sendMessage=async msg=>{
        const payload={...msg,id:uid(),sentAt:new Date().toISOString()};
        const result=await channel.send({type:"broadcast",event:"message",payload});
        if(result!=="ok")throw Error(result);
        if(id===chatAttempt)appendMessage(payload);
      };
    }else{
      data.reverse().forEach(appendMessage);log.scrollTop=log.scrollHeight;
      channel.on("postgres_changes",{event:"INSERT",schema:"public",table:CONFIG.chatTable},e=>{
        if(id===chatAttempt)appendMessage(e.new);
      });
      sendMessage=async msg=>{
        const {data,error}=await db.from(CONFIG.chatTable).insert(msg).select(fields).single();
        if(error)throw error;
        if(id===chatAttempt)appendMessage(data);
      };
    }
    channel.subscribe(async state=>{
      if(id!==chatAttempt)return;
      if(state!=="SUBSCRIBED"){statusChat("offline");return}
      if(log.children.length>1)$("empty").hidden=true;
      statusChat("connected");
      if(!ephemeral){
        try{
          const {data}=await history();
          if(id===chatAttempt)data?.reverse().forEach(appendMessage);
        }catch{}
      }
    });
    presence(db,id);
  }catch{localChat(id)}
}
$("online").onclick=$("reconnect").onclick=connect;
if(!CONFIG.chatEnabled){
  $("chat").hidden=$("cinema").hidden=true;
  $("watch").classList.add("noChat");
}
updateCover();
translate();
syncNav();
setInterval(updateCover,1000);
if(CONFIG.chatEnabled)connect();

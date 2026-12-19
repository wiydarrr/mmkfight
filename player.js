"use strict";
const stage=$("stage"),video=$("video");
const source=CONFIG.streams.en.trim();
let roomFull=false,active=false,hls=null,attempt=0,generation=0;
let retryTimer,watchdog,stableTimer,idleTimer,phase="",errorMsg="",waiting="";
function updateCover(){
  const now=Date.now();
  const next=CONFIG.testMode?"live":now<start?"upcoming":now<finish?"live":"ended";
  // Ne pas interrompre une vidéo en cours à l’heure de fin estimée.
  if(next==="ended"&&active&&!video.ended)return;
  if(next!==phase){
    if(phase==="upcoming") renderFights();
    phase=next;
    if(next==="ended"&&active){stopPlayer();active=false}
    renderPlayer();
  }
  if(phase!=="upcoming")return;
  const s=Math.ceil((start-now)/1000);
  [Math.floor(s/86400),Math.floor(s/3600)%24,Math.floor(s/60)%60,s%60]
    .forEach((value,i)=>$(["days","hours","min","sec"][i]).textContent=String(value).padStart(2,"0"));
}
function mediaLabels(){
  command("play",video.paused?"play":"pause");
  command("mute",video.muted||!video.volume?"unmute":"mute");
  $("volume").value=video.muted?0:video.volume;
}
function renderPlayer(){
  const cinema=document.body.classList.contains("cinema"),key=cinema?"showChat":"cinema";
  $("cinema").lastElementChild.textContent=t(key);label($("cinema"),key);
  $("cinema").setAttribute("aria-pressed",cinema);
  $("cover").hidden=active;
  $("video").hidden=$("controls").hidden=!active;
  $("countbox").hidden=phase!=="upcoming";
  $("launch").hidden=phase==="upcoming";
  $("state").textContent=t(phase||"upcoming");
  const blocked=source&&roomFull&&phase==="live"&&!errorMsg;
  $("start").disabled=!!blocked;
  $("start").textContent=t(phase==="ended"?"official":!source?"where":blocked?"roomFull":errorMsg?"retry":"watch");
  $("info").textContent=errorMsg?t(errorMsg):!source&&phase==="live"?"Paramount+ · US":"";
  $("reminder").hidden=$("scheduleAction").hidden=phase==="ended"||Date.now()>=start;
  if($("quality").options[0]) $("quality").options[0].text=t("auto");
  if(waiting) loading(waiting);
  syncFull();
  mediaLabels();
}
function loading(key=""){
  waiting=key;
  $("load").hidden=!key;
  $("load").textContent=key?t(key)+(key==="reconnect"?" "+Math.min(20,attempt*3)+" s…":""):"";
}
function stopPlayer(){
  generation++;
  [retryTimer,watchdog,stableTimer,idleTimer].forEach(clearTimeout);
  retryTimer=null;
  video.onerror=null;
  if(hls){hls.destroy();hls=null}
  video.pause();video.removeAttribute("src");video.load();
  $("quality").hidden=true;$("quality").replaceChildren();
  stage.classList.remove("idle");
  loading();
}
function fail(id){
  if(generation!==id||retryTimer||!active)return;
  stopPlayer();
  if(attempt>=CONFIG.maxRetries){
    active=false;errorMsg="unavailable";renderPlayer();return;
  }
  attempt++;loading("reconnect");
  retryTimer=setTimeout(begin,Math.min(20,3*attempt)*1000);
}
function monitor(id,delay=24000){
  clearTimeout(watchdog);
  watchdog=setTimeout(()=>fail(id),delay);
}
async function requestPlay(id){
  if(generation!==id)return;
  try{await video.play()}catch(e){
    if(id!==generation)return;
    if(e.name==="NotAllowedError"){
      clearTimeout(watchdog);loading("play");showControls();
    }else if(e.name!=="AbortError")fail(id);
  }
}
async function begin(){
  if(phase!=="live"||!source||(!active&&roomFull&&!errorMsg))return;
  stopPlayer();
  const id=generation;
  active=true;errorMsg="";
  renderPlayer();loading("loading");monitor(id);
  try{
    // Safari et iOS utilisent le moteur HLS du système. Les navigateurs
    // compatibles MediaSource profitent du sélecteur de qualité HLS.js.
    const native=video.canPlayType("application/vnd.apple.mpegurl");
    const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.vendor==="Apple Computer, Inc.";
    if(native&&(apple||!window.MediaSource)){
      video.onerror=()=>fail(id);
      video.src=source;
      requestPlay(id);return;
    }
    if(!window.Hls){
      try{await loadScript("assets/hls.min.js")}catch(e){if(!native)throw e}
    }
    if(id!==generation)return;
    if(!window.Hls?.isSupported()){
      if(native){video.onerror=()=>fail(id);video.src=source;requestPlay(id);return}
      attempt=CONFIG.maxRetries;fail(id);return;
    }
    let recovered=false;
    const instance=hls=new Hls({enableWorker:true,lowLatencyMode:false,liveSyncDurationCount:3,
      liveMaxLatencyDurationCount:8,maxBufferLength:30,backBufferLength:30,capLevelToPlayerSize:true});
    instance.on(Hls.Events.MANIFEST_PARSED,()=>{
      if(id!==generation)return;
      const menu=$("quality");
      menu.replaceChildren(new Option(t("auto"),"-1"));
      instance.levels.forEach((v,i)=>menu.add(new Option(v.height?v.height+"p":Math.round(v.bitrate/1000)+" kb/s",String(i))));
      menu.hidden=instance.levels.length<2;
      menu.onchange=()=>{instance.currentLevel=Number(menu.value)};
      requestPlay(id);
    });
    instance.on(Hls.Events.ERROR,(_,data)=>{
      if(id!==generation||!data.fatal)return;
      if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&!recovered){
        recovered=true;instance.recoverMediaError();monitor(id);return;
      }
      fail(id);
    });
    instance.attachMedia(video);instance.loadSource(source);
  }catch{fail(id)}
}
function reload(){attempt=0;begin()}
$("start").onclick=async()=>{
  if(phase==="ended"){window.open(CONFIG.ufc,"_blank","noopener");return}
  if(!source){if(inFull())await fullscreen();where();return}
  reload();
};
$("reset").onclick=reload;
function jump(){
  if(Number.isFinite(hls?.liveSyncPosition))video.currentTime=hls.liveSyncPosition;
  else if(video.seekable.length)video.currentTime=Math.max(0,video.seekable.end(video.seekable.length-1)-2);
}
$("edge").onclick=()=>{
  if(retryTimer||video.error){reload();return}
  jump();requestPlay(generation);
};
$("play").onclick=()=>{
  if(retryTimer||video.error){reload();return}
  if(video.paused){jump();requestPlay(generation)}else video.pause();
};
$("mute").onclick=()=>{
  if(!video.volume){video.volume=.7;video.muted=false}else video.muted=!video.muted;
};
$("volume").oninput=()=>{video.volume=+$("volume").value;video.muted=!video.volume};
video.onvolumechange=mediaLabels;
video.onplaying=()=>{
  if(!active)return;
  loading();clearTimeout(watchdog);clearTimeout(stableTimer);
  stableTimer=setTimeout(()=>attempt=0,15000);
  mediaLabels();showControls();
};
video.onpause=()=>{
  if(video.currentSrc&&!video.error&&!retryTimer){
    clearTimeout(watchdog);clearTimeout(stableTimer);loading();
  }
  mediaLabels();showControls();
};
video.onwaiting=()=>{
  if(!active||video.paused||retryTimer)return;
  loading("loading");monitor(generation,20000);
};
video.onended=()=>{updateCover();if(active)fail(generation)};
function showControls(){
  clearTimeout(idleTimer);stage.classList.remove("idle");
  if(active&&!video.paused)idleTimer=setTimeout(()=>stage.classList.add("idle"),3000);
}
stage.onpointermove=stage.onpointerdown=showControls;
video.onclick=()=>{if(matchMedia("(pointer:fine)").matches)$("play").click()};
if(document.pictureInPictureEnabled&&video.requestPictureInPicture){
  $("pip").hidden=false;
  $("pip").onclick=async()=>{
    try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else await video.requestPictureInPicture()}
    catch{notify(t("unavailable"))}
  };
}
const inFull=()=>document.fullscreenElement||stage.classList.contains("wide");
function syncFull(){
  $("exitFull").hidden=!inFull()||active;
  command("expand",inFull()?"shrink":"expand",inFull()?"exitFull":"full");
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(stage.classList.contains("wide"))stage.classList.remove("wide");
    else if(stage.requestFullscreen)await stage.requestFullscreen();
    else if(active&&video.webkitEnterFullscreen)video.webkitEnterFullscreen();
    else stage.classList.add("wide");
  }catch{stage.classList.toggle("wide")}
  syncFull();
}
$("full").onclick=$("exitFull").onclick=$("expand").onclick=fullscreen;
document.addEventListener("fullscreenchange",syncFull);
$("cinema").onclick=()=>{
  document.body.classList.toggle("cinema");
  renderPlayer();$("screen").scrollIntoView({block:"nearest"});
};
document.addEventListener("keydown",e=>{
  if(modal.open||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  if(e.key==="Escape"){
    if(stage.classList.contains("wide"))fullscreen();
    else if($("chat").classList.contains("expanded"))$("pop").click();
    else if(!inFull()&&document.body.classList.contains("cinema"))$("cinema").click();
    return;
  }
  if(e.target.closest("input,textarea,select,button,summary,a,[contenteditable]"))return;
  const btn=({c:"cinema",f:"full",m:"mute"," ":"play",k:"play"})[e.key.toLowerCase()];
  if(btn&&!$(btn).hidden&&(active||btn==="full"||btn==="cinema")){
    e.preventDefault();$(btn).click();
  }
});
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden){updateCover();if(active&&!video.paused)jump()}
});
window.addEventListener("online",()=>{if(active&&retryTimer)reload()});

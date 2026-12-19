"use strict";
const $ = id => document.getElementById(id);
const paths = {
  score:'M8 5H5q-1 0-1 2v13q0 1 1 1h14q1 0 1-1V7q0-2-1-2h-3M8 3h8v4H8ZM8 12h8m-8 4h5',
  right:'m9 6 6 6-6 6',
  radio:'M8 7a7 7 0 0 0 0 10m8-10a7 7 0 0 1 0 10M5 4a11 11 0 0 0 0 16M19 4a11 11 0 0 1 0 16M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M3 10h18M8 3v4m8-4v4',
  octagon:'M8 2h8l6 6v8l-6 6H8l-6-6V8ZM9 8v6a3 3 0 0 0 6 0V8',
  heart:'M12 21 3.8 13C-2 6 6 0 12 6c6-6 14 0 8.2 7Z',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
  down:'m6 9 6 6 6-6',
  pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  feather:'M2 22 17 7M5 19v-7l8-8a5 5 0 1 1 7 7l-8 8Zm5-5h7',
  bell:'M10 20a2 2 0 0 0 4 0M12 4V2m-9 15h18q-3-3-3-7a6 6 0 0 0-12 0q0 4-3 7Z',
  share:'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0M8 11l8-5M8 13l8 5',
  audio:'M2 10v4m4-8v12m4-15v18m4-13v8m4-11v14m4-9v4',
  external:'M14 3h7v7m0-7L10 14m10-1v6q0 2-2 2H5q-2 0-2-2V6q0-2 2-2h6',
  cinema:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2M6 16h12',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  pop:'M14 4h6v6m0-6-6 6M4 14v6h6m-6 0 6-6',
  close:'m6 6 12 12M6 18 18 6',
  chat:'M6 3h12q3 0 3 3v9q0 3-3 3H9l-6 4V6q0-3 3-3M8 9h8m-8 4h5',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M5 21v-2a7 5 0 0 1 14 0v2',
  send:'M22 2 2 10l9 3 3 9ZM11 13 22 2',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
  bolt:'M13 2 4 14h7l-1 8 10-13h-8Z',
  target:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 12 22 2',
  play:'M6 4v16l14-8Z',pause:'M8 5v14m8-14v14',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
  unmute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M22 9l-6 6',
  reset:'M20 12a8 8 0 1 1-2.3-5.7M20 3v5h-5',
  pip:'M2 4h20v16H2ZM12 11h7v6h-7Z'
};
function icon(name){
  const node=document.createElementNS("http://www.w3.org/2000/svg","svg");
  node.setAttribute("class","icon");
  node.setAttribute("viewBox","0 0 24 24");
  node.setAttribute("aria-hidden","true");
  const path=document.createElementNS(node.namespaceURI,"path");
  path.setAttribute("d",paths[name]);
  node.append(path);
  return node;
}
document.querySelectorAll("[data-icon]").forEach(n=>n.replaceWith(icon(n.dataset.icon)));
document.querySelectorAll("[data-url]").forEach(n=>n.href=CONFIG[n.dataset.url]);
function el(tag,content,cls){
  const n=document.createElement(tag);
  if(content!=null) n.textContent=content;
  if(cls) n.className=cls;
  return n;
}
function save(k,v){try{localStorage.setItem("mmk-"+k,v);return true}catch{return false}}
function read(k){try{return localStorage.getItem("mmk-"+k)}catch{return null}}
const preferred=read("language")||navigator.language.slice(0,2);
let lang=languages.includes(preferred)?preferred:"fr";
const t=key=>labels[key][languages.indexOf(lang)];
function label(node,key){
  node.title=t(key);
  node.setAttribute("aria-label",node.title);
}
function command(id,name,key=name){
  $(id).replaceChildren(icon(name));
  label($(id),key);
}
function loadScript(src){
  return new Promise((ok,fail)=>{
    const script=document.createElement("script");
    script.src=src;script.onload=ok;script.onerror=fail;
    document.head.append(script);
  });
}
let toastTimer;
function notify(msg){
  clearTimeout(toastTimer);
  $("toast").textContent=msg;$("toast").hidden=false;
  toastTimer=setTimeout(()=>$("toast").hidden=true,3200);
}
const start=Date.parse(CONFIG.start), main=Date.parse(CONFIG.mainCard), finish=Date.parse(CONFIG.end);
const lastNames=CONFIG.fighters.map(f=>f.split(" ").pop());
const title=CONFIG.event+" — "+lastNames.join(" vs ");
document.title="MMK FIGHT — "+title;
$("event").textContent=CONFIG.event;
$("a").textContent=lastNames[0];$("b").textContent=lastNames[1];
$("city").textContent=CONFIG.location;
$("arena").textContent=CONFIG.arena;
$("year").textContent=new Date().getFullYear();
$("poster").onerror=()=>{ $("poster").hidden=true; };
if(CONFIG.poster) $("poster").src=CONFIG.poster;
$("support").hidden=!CONFIG.iban;
const zone=$("zone");
if([...zone.options].some(o=>o.value===read("zone"))) zone.value=read("zone");
const format=(stamp,options)=>new Intl.DateTimeFormat(
  {fr:"fr-FR",en:"en-GB",es:"es-ES",pt:"pt-BR",ru:"ru-RU"}[lang],
  {...options,timeZone:zone.value==="local"?undefined:zone.value}
).format(stamp);
function renderTime(){
  $("zoneName").textContent=zone.selectedOptions[0].textContent;
  for(const [id,date] of [["date",start],["preTime",start],["mainTime",main]]){
    $(id).dateTime=new Date(date).toISOString();
    $(id).textContent=format(date,id==="date"?{day:"numeric",month:"long",year:"numeric"}:
      {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
  }
}
zone.onchange=()=>{save("zone",zone.value);renderTime()};
function translate(){
  document.documentElement.lang=lang;
  $("lang").value=lang;$("locale").textContent=lang.toUpperCase();
  document.querySelectorAll("[data-t]").forEach(n=>n.textContent=t(n.dataset.t));
  document.querySelectorAll("[data-label]").forEach(n=>label(n,n.dataset.label));
  $("username").placeholder=t("username");$("text").placeholder=t("message");
  renderTime(); renderFights(); renderPlayer(); renderChat(); updateScore();
}
$("lang").onchange=()=>{
  lang=$("lang").value;save("language",lang);translate();
};
function activeNav(id){
  document.querySelectorAll("nav a").forEach(a=>{
    const active=a.hash==="#"+id;
    a.classList.toggle("active",active);
    if(active) a.setAttribute("aria-current","location");
    else a.removeAttribute("aria-current");
  });
}
function syncNav(){
  const target=location.hash.slice(1);
  const mobile=matchMedia("(max-width:780px)").matches;
  const bottom=$("fights").getBoundingClientRect().top<innerHeight*.55;
  activeNav(!bottom?"direct":mobile?($("schedule").getBoundingClientRect().top<innerHeight*.68?"schedule":"fights"):target==="schedule"?"schedule":"fights");
}
addEventListener("scroll",syncNav,{passive:true});
addEventListener("hashchange",syncNav);
const modal=$("modal"), content=$("content");
function dialog(key,...children){
  $("modalTitle").textContent=t(key);content.replaceChildren(...children);
  if(!modal.open) modal.showModal();
}
$("close").onclick=()=>modal.close();
modal.onclick=e=>{
  if(e.target===modal){
    const r=modal.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close();
  }
};
function action(text,fn,primary=false){
  const node=el("button",text,"btn"+(primary?" bright":""));node.onclick=fn;return node;
}
function link(text,url,primary=false){
  const a=el("a",text,"btn"+(primary?" bright":""));
  a.href=url;a.target="_blank";a.rel="noopener noreferrer";a.append(icon("external"));return a;
}
async function copy(value){
  try{await navigator.clipboard.writeText(value);modal.close();notify(t("copied"))}
  catch{window.prompt(t("copyText"),value)}
}
$("support").onclick=()=>dialog("support",el("p",t("donate")),el("code",CONFIG.iban),
  action(t("copyIban"),()=>copy(CONFIG.iban.replace(/\s/g,"")),true));
function where(){
  dialog("where",el("p",t("watchInfo")),link("Paramount+ · US",CONFIG.broadcaster,true),link(t("official"),CONFIG.ufc));
}
$("where").onclick=where;
const pageURL=/^https?:$/.test(location.protocol)?location.origin+location.pathname:CONFIG.siteURL;
async function share(text){
  if(navigator.share){
    try{await navigator.share({title,text,url:pageURL});return}
    catch(e){if(e.name==="AbortError")return}
  }
  const value=text===title?pageURL:text+"\n"+pageURL;
  dialog("share",el("code",value),action(t(text===title?"copy":"copyText"),()=>copy(value),true));
}
$("share").onclick=()=>share(title);
const utc=date=>new Date(date).toISOString().replace(/[-:]/g,"").split(".")[0]+"Z";
const escapeICS=s=>s.replace(/([\\,;])/g,"\\$1").replace(/\r?\n/g,"\\n");
function calendar(){
  const place=CONFIG.arena+", "+CONFIG.location;
  const desc=t("main")+" · "+$("mainTime").textContent+" ("+$("zoneName").textContent+")";
  const google=new URL("https://calendar.google.com/calendar/render");
  google.search=new URLSearchParams({action:"TEMPLATE",text:title,dates:utc(start)+"/"+utc(finish),
    details:desc+"\n"+CONFIG.siteURL,location:place});
  function download(){
    const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//MMK FIGHT//MMA//FR","BEGIN:VEVENT",
      "UID:"+utc(start)+"@mmkfight.pages.dev","DTSTAMP:"+utc(Date.now()),"DTSTART:"+utc(start),"DTEND:"+utc(finish),
      "SUMMARY:"+escapeICS(title),"LOCATION:"+escapeICS(place),"DESCRIPTION:"+escapeICS(desc),"URL:"+CONFIG.siteURL,
      "BEGIN:VALARM","TRIGGER:-PT15M","ACTION:DISPLAY","DESCRIPTION:MMK FIGHT","END:VALARM","END:VEVENT","END:VCALENDAR",""];
    const a=el("a");
    a.href=URL.createObjectURL(new Blob([lines.join("\r\n")],{type:"text/calendar;charset=utf-8"}));
    a.download="MMK-FIGHT.ics";content.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    modal.close();
  }
  dialog("calendar",el("strong",title),el("p",$("preTime").textContent+" · "+$("zoneName").textContent),
    link("Google Calendar",google.href,true),action(t("download"),download),el("small",t("alarm"),"muted"));
}
$("scheduleAction").onclick=$("reminder").onclick=calendar;

// Sélection de la carte annoncée par l’UFC. Mettre à jour si une affiche change.
const groups=[
  [CONFIG.fighters,["Daniel Rodriguez","Roberto Soldić"],["Chidi Njokuani","Ignacio Bahamondes"],["Geoff Neal","Chris Curtis"]],
  [["John Garza","Toshiomi Kazama"],["Sam Hughes","Karolina Kowalkiewicz"],["Kennedy Nzechukwu","Elisha Ellison"],
   ["Alden Coria","Michael Aljarouj"],["Ryan Spann","Louie Sutherland"],["Gilbert Urbina","Robert Valentin"]]
];
let group=0;
const choices=new Set(), pickKey=pair=>"pick-"+start+"-"+pair.join("-");
for(const pair of groups.flat()){
  const saved=read(pickKey(pair));
  if(pair.includes(saved)) choices.add(saved);
}
function stats(){
  const details=el("details");
  details.append(el("summary",t("compare")));
  const unit=lang==="ru"?" см":" cm";
  for(const [name,l,r] of [["height",180+unit,183+unit],["reach",180+unit,191+unit],["kos",8,15]]){
    const row=el("div",null,"stat");
    row.append(el("strong",l),el("span",t(name)),el("strong",r));details.append(row);
  }
  return details;
}
function updatePicks(){
  $("total").textContent=choices.size||"";
  $("total").hidden=!choices.size;
}
function renderFights(){
  $("main").setAttribute("aria-pressed",group===0);
  $("prelims").setAttribute("aria-pressed",group===1);
  $("bouts").replaceChildren();
  const locked=Date.now()>=start;
  document.querySelector(".hint").textContent=t(locked?"locked":"pickHint");
  for(const pair of groups[group]){
    const block=el("article",null,"fight"), row=el("div",null,"match");
    pair.forEach((name,i)=>{
      const btn=el("button",(pair===CONFIG.fighters?["🇲🇽 ","🇺🇸 "][i]:"")+name);
      btn.setAttribute("aria-pressed",choices.has(name));
      btn.disabled=locked;
      btn.onclick=()=>{
        if(Date.now()>=start){renderFights();return}
        const old=choices.has(name);
        pair.forEach(n=>choices.delete(n));
        if(!old) choices.add(name);
        if(!save(pickKey(pair),old?"":name)) notify(t("storage"));
        row.querySelectorAll("button").forEach((b,j)=>b.setAttribute("aria-pressed",choices.has(pair[j])));
        updatePicks();
      };
      if(i) row.append(el("b","VS"));
      row.append(btn);
    });
    block.append(row);
    if(pair===CONFIG.fighters) block.append(stats());
    $("bouts").append(block);
  }
  updatePicks();
}
$("main").onclick=()=>{group=0;renderFights()};
$("prelims").onclick=()=>{group=1;renderFights()};
$("picks").onclick=()=>{
  const text=[...choices].join("\n");
  dialog("picks",el("code",text||t(Date.now()<start?"pickHint":"emptyPicks")),
    action(t("goPicks"),()=>{modal.close();$("fights").scrollIntoView()}));
  if(text) content.append(action(t("share"),()=>{modal.close();share(title+"\n"+t("picks")+"\n"+text)},true));
};

// Feuille de score personnelle du combat principal
const scores=["","10–9","9–10","10–8","8–10","10–7","7–10","10–10","9–9"];
const scoreKey="score-"+start+"-"+lastNames.join("-");
const rounds=Array.from({length:5},(_,i)=>{
  const value=read(scoreKey+i);
  return scores.includes(value)?value:"";
});
function updateScore(){
  const totals=[0,0];
  for(const entry of rounds)if(entry)entry.split("–").forEach((v,i)=>totals[i]+=Number(v));
  const result=lastNames[0]+"  "+totals.join(" – ")+"  "+lastNames[1];
  $("scorePreview").textContent=rounds.some(Boolean)?result:lastNames.join(" vs ");
  if($("scoreTotal")){
    $("scoreTotal").textContent=result;
    $("scoreShare").disabled=!rounds.some(Boolean);
  }
}
$("score").onclick=()=>{
  const total=el("strong");total.id="scoreTotal";
  const list=el("div",null,"rounds");
  rounds.forEach((value,i)=>{
    const row=el("label",t("round")+" "+(i+1)),select=el("select");
    scores.forEach(v=>select.add(new Option(v||"—",v)));
    select.value=value;
    select.onchange=()=>{
      rounds[i]=select.value;
      if(!save(scoreKey+i,select.value)) $("scoreHint").textContent=t("storage");
      updateScore();
    };
    row.append(select);list.append(row);
  });
  const button=action(t("share"),()=>{
    const lines=rounds.map((v,i)=>v&&t("round")+" "+(i+1)+" · "+v).filter(Boolean);
    modal.close();share([t("score"),total.textContent,...lines].join("\n"));
  },true);
  button.id="scoreShare";
  const hint=el("p",t("scoreHint"));hint.id="scoreHint";
  dialog("score",hint,total,list,button);
  updateScore();
};

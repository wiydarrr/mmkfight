// Le propriétaire est le seul à pouvoir régler la destination des dons.
const EVERY=180000, DURATION=30000;
const initialLink="";
export function paypalLink(value){
  if(typeof value!=="string"||!value.trim()||value.length>512)return null;
  let u;
  const raw=value.trim();
  if(/[\s\\<>\u0000-\u001f]/u.test(raw))return null;
  try{u=new URL(/^https:\/\//i.test(raw)?raw:"https://"+raw)}catch{return null}
  if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash)return null;
  const host=u.hostname.replace(/^www\./,""),path=u.pathname.replace(/\/$/,"");
  // Ignorer les paramètres de partage et de suivi, ne jamais accepter de redirection.
  const profile=host==="paypal.me"?path.match(/^\/([a-z0-9._-]{1,60})$/i):
    host==="paypal.com"?path.match(/^\/paypalme\/(?:my\/)?([a-z0-9._-]{1,60})$/i):null;
  if(profile)return "https://"+u.hostname+path;
  if(host!=="paypal.com")return null;
  if(/^\/donate$/i.test(path)){
    const id=u.searchParams.get("hosted_button_id");
    return /^[A-Z0-9]{8,40}$/i.test(id||"")?"https://www.paypal.com/donate/?hosted_button_id="+id:null;
  }
  if(/^\/(?:ncp\/payment|donate\/p|pool|qrcodes\/p2p|pay)\/[a-z\d_-]{5,90}$/i.test(path))
    return "https://www.paypal.com"+path;
  return null;
}
export class SupportBot{
  constructor(room){
    this.room=room;
    const saved=room.sql.exec("SELECT value FROM room_settings WHERE key='support'").toArray()[0];
    this.state=saved?JSON.parse(saved.value):{link:paypalLink(initialLink)||"",next:0};
  }
  save(){
    this.room.sql.exec("INSERT OR REPLACE INTO room_settings VALUES('support',?)",JSON.stringify(this.state));
  }
  active(){
    const row=this.state.pin;
    return row?.pinUntil>Date.now()?row:null;
  }
  deadline(online){
    const {link,next,pin}=this.state;
    return Math.min(pin?.pinUntil??Infinity,link&&online?next:Infinity);
  }
  dismiss(restore=true){
    if(!this.state.pin)return;
    delete this.state.pin;
    this.save();
    if(restore)this.room.publish({type:"pin",row:this.room.staff.pin()});
  }
  async configure(value){
    const link=value===""?"":paypalLink(value);
    if(link===null)return false;
    if(link===this.state.link)return true;
    this.dismiss();
    // Si la destination change ou si le bot est coupé, retirer les anciennes demandes.
    const old=this.room.sql.exec("DELETE FROM messages WHERE json_extract(body,'$.bot')=1 RETURNING id").toArray();
    for(const {id} of old)this.room.publish({type:"removed",id});
    this.state={link,next:0};
    this.save();
    this.tick(true);
    await this.room.schedule();
    return true;
  }
  tick(online){
    const now=Date.now(),s=this.state;
    if(s.pin&&s.pin.pinUntil<=now)this.dismiss();
    if(!s.link||!online||s.next>now)return;
    const row={
      id:crypto.randomUUID(),bot:true,username:"Soutien MMK · BOT",
      text:"Tu apprécies le direct ? Aide MMK FIGHT à couvrir les frais de diffusion sur PayPal ❤️ "+s.link,
      sentAt:new Date(now).toISOString(),pinUntil:now+DURATION
    };
    this.room.ctx.storage.transactionSync(()=>{
      this.room.sql.exec("INSERT INTO messages(id,stamp,body) VALUES(?,?,?)",row.id,now,JSON.stringify(row));
      this.room.trimHistory();
      s.next=now+EVERY;
      s.pin=row;
      this.save();
    });
    this.room.publish({type:"message",row});
    this.room.publish({type:"pin",row});
  }
}

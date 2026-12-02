'use strict';
const http=require('http'),crypto=require('crypto'),fs=require('fs'),WG=require('./worldgen.js');
const PORT=process.env.PORT||3000,FILE=process.env.DATA_FILE||'data.json';
let db={players:{},islands:[],edits:{}};
try{db=Object.assign(db,JSON.parse(fs.readFileSync(FILE,'utf8')));}catch(e){}
let dirty=false,nextId=1;
const clients=new Map(),has=i=>i<db.islands.length,DROP={1:2,3:4};
const NAME_RE=/^[A-Za-z0-9_ğüşıöçĞÜŞİÖÇ]{3,16}$/;
const ek=(x,y,z)=>x+','+y+','+z;
const getB=(x,y,z)=>{const v=db.edits[ek(x,y,z)];return v!==undefined?v:WG.base(x,y,z,has);};
function setB(x,y,z,v){const k=ek(x,y,z);if(WG.base(x,y,z,has)===v)delete db.edits[k];else db.edits[k]=v;dirty=true;}
function frame(s){const p=Buffer.from(s),n=p.length;let h;
 if(n<126)h=Buffer.from([0x81,n]);else if(n<65536){h=Buffer.alloc(4);h[0]=0x81;h[1]=126;h.writeUInt16BE(n,2);}
 else{h=Buffer.alloc(10);h[0]=0x81;h[1]=127;h.writeBigUInt64BE(BigInt(n),2);}
 return Buffer.concat([h,p]);}
const raw=(c,f)=>{if(!c.socket.destroyed)c.socket.write(f);};
const send=(c,o)=>raw(c,frame(JSON.stringify(o)));
const all=o=>{const f=frame(JSON.stringify(o));for(const c of clients.values())if(c.p)raw(c,f);};
const err=(c,m)=>send(c,{t:'err',msg:m});
function parse(c){for(;;){const b=c.buf;if(b.length<2)return;
 const op=b[0]&15,fin=b[0]&128,masked=b[1]&128;let len=b[1]&127,off=2;
 if(len===126){if(b.length<4)return;len=b.readUInt16BE(2);off=4;}
 else if(len===127){if(b.length<10)return;len=Number(b.readBigUInt64BE(2));off=10;}
 if(len>1e6){c.socket.destroy();return;}
 const hl=off+(masked?4:0);if(b.length<hl+len)return;
 const pl=Buffer.from(b.subarray(hl,hl+len));
 if(masked){const mk=b.subarray(off,off+4);for(let i=0;i<len;i++)pl[i]^=mk[i&3];}
 c.buf=b.subarray(hl+len);
 if(op===8){c.socket.end();return;}
 if(op===9){raw(c,Buffer.concat([Buffer.from([0x8A,pl.length]),pl]));continue;}
 if(op===1||op===0){c.frag=(c.frag||'')+pl.toString('utf8');
  if(fin){const s=c.frag;c.frag='';try{onMsg(c,JSON.parse(s));}catch(e){}}}}}
function onJoin(c,m){
 const name=String(m.name||'').trim();
 if(!NAME_RE.test(name))return err(c,'İsim 3-16 karakter olmalı (harf, rakam, _).');
 const key=name.toLowerCase();let p=db.players[key];
 if(p){if(p.token!==m.token)return err(c,'Bu isim daha önce alınmış. Başka bir isim seç.');}
 else{p=db.players[key]={name,token:crypto.randomBytes(12).toString('hex'),island:-1,inv:{}};dirty=true;}
 for(const o of [...clients.values()])if(o!==c&&o.key===key){clients.delete(o.id);o.socket.destroy();}
 Object.assign(c,{key,p,name:p.name,x:0.5,y:65,z:0.5,yaw:0});
 send(c,{t:'joined',id:c.id,name:p.name,token:p.token,inv:p.inv,island:p.island,islands:db.islands.map(s=>s.name),edits:db.edits});}
function canEdit(c,x,y,z){
 if(![x,y,z].every(Number.isInteger)||c.p.island<0||!WG.inZone(c.p.island,x,z)||y<30||y>110)return false;
 const dx=x+0.5-c.x,dy=y+0.5-c.y,dz=z+0.5-c.z;return dx*dx+dy*dy+dz*dz<=144;}
const reject=(c,x,y,z)=>{if([x,y,z].every(Number.isInteger))send(c,{t:'blk',x,y,z,b:getB(x,y,z)});send(c,{t:'inv',inv:c.p.inv});};
function onMsg(c,m){
 if(m.t==='join'){if(!c.p)onJoin(c,m);return;}
 if(!c.p)return;const p=c.p;
 if(m.t==='pos'){if([m.x,m.y,m.z,m.yaw].every(Number.isFinite)){c.x=m.x;c.y=m.y;c.z=m.z;c.yaw=m.yaw;}}
 else if(m.t==='createIsland'){
  if(p.island<0){p.island=db.islands.length;db.islands.push({name:p.name});dirty=true;all({t:'island',idx:p.island,name:p.name});}
  const s=WG.spawn(p.island);send(c,{t:'tp',x:s.x,y:s.y,z:s.z,island:p.island});}
 else if(m.t==='break'){const{x,y,z}=m;
  const b=canEdit(c,x,y,z)?getB(x,y,z):0;if(!b)return reject(c,x,y,z);
  setB(x,y,z,0);const d=DROP[b]||b;p.inv[d]=(p.inv[d]||0)+1;all({t:'blk',x,y,z,b:0});send(c,{t:'inv',inv:p.inv});}
 else if(m.t==='place'){const{x,y,z,b}=m;
  if(!Number.isInteger(b)||b<1||b>10||!canEdit(c,x,y,z)||getB(x,y,z)!==0||!(p.inv[b]>0))return reject(c,x,y,z);
  setB(x,y,z,b);if(--p.inv[b]<=0)delete p.inv[b];all({t:'blk',x,y,z,b});send(c,{t:'inv',inv:p.inv});}}
const srv=http.createServer((q,r)=>{r.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'});r.end('SkyBlock sunucusu çalışıyor\n');});
srv.on('upgrade',(req,socket)=>{
 const k=req.headers['sec-websocket-key'];if(!k){socket.destroy();return;}
 const acc=crypto.createHash('sha1').update(k+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+acc+'\r\n\r\n');
 socket.setNoDelay(true);
 const c={id:nextId++,socket,buf:Buffer.alloc(0),frag:'',p:null};clients.set(c.id,c);
 socket.on('data',d=>{c.buf=Buffer.concat([c.buf,d]);parse(c);});
 const bye=()=>clients.delete(c.id);socket.on('close',bye);socket.on('error',bye);});
const r2=v=>Math.round(v*100)/100;
setInterval(()=>{const list=[];for(const c of clients.values())if(c.p)list.push({id:c.id,name:c.name,x:r2(c.x),y:r2(c.y),z:r2(c.z),yaw:r2(c.yaw)});
 if(list.length)all({t:'pl',list});},100);
function save(){if(!dirty)return;dirty=false;try{fs.writeFileSync(FILE+'.tmp',JSON.stringify(db));fs.renameSync(FILE+'.tmp',FILE);}catch(e){console.error(e);}}
setInterval(save,10000);
for(const s of['SIGTERM','SIGINT'])process.on(s,()=>{save();process.exit(0);});
srv.listen(PORT,()=>console.log('SkyBlock sunucusu port '+PORT));

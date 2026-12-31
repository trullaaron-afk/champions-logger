/* Reads a Pokémon Champions battle video in the browser.
   scan():  video -> timeline of messages, pop-ups and HP readings
   draft(): timeline + teams -> the same steps a person would log by hand
   Screen positions were measured on a 1040x480 replay recording. The game keeps its
   battle text in a centred 16:9 area, so they are stored relative to the centre. */
(function(root){
const E=root.Engine||globalThis.Engine,{id,D}=E;
const MSG=[222,345,800,412],BARY=445,BARS=[109,248,667,807],NUM=[[105,215],[245,355],[662,780],[800,915]];
let ocr=null;

/* ---------- text reader ---------- */
async function loadOcr(){
  return ocr??=(async()=>{const n=(navigator.hardwareConcurrency||2)>=4?2:1,wait=new Map;let c=0;
    const W=await Promise.all(Array.from({length:n},()=>new Promise((ok,no)=>{const w=new Worker('ocr-worker.js');w.onerror=()=>no(Error('ocr'));w.onmessage=({data:m})=>{if(m.ready)ok(w);else if(m.fail)no(Error('ocr'));else{wait.get(m.n)?.(m);wait.delete(m.n)}}})));
    const go=(kind,i)=>new Promise(r=>{const k=++c;wait.set(k,r);W[k%n].postMessage({n:k,kind,...i})});
    return{text:i=>go('text',i),num:i=>go('num',i).then(m=>m.text)}})().catch(e=>{ocr=null;throw e});
}
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=Math.round(w);c.height=Math.round(h);return c};
const cx2=c=>c.getContext('2d',{willReadFrequently:true});

/* ---------- scan ---------- */
async function scan(video,{onProgress=()=>{},signal,rate=4,step=.3}={}){
  const O=await loadOcr();
  const W=video.videoWidth,H=video.videoHeight; if(!W)throw Error('novideo');
  const box=await findPicture(video,W,H);const s=box.h/480,mid=box.x+box.w/2;
  const X=x=>mid+(x-520)*s,Y=y=>box.y+y*s;
  const grab=(c,x0,y0,x1,y1,k)=>{const w=Math.round((x1-x0)*k),h=Math.round((y1-y0)*k);if(c.width!==w){c.width=w;c.height=h}const g=cx2(c);g.imageSmoothingQuality='high';g.drawImage(video,X(x0),Y(y0),(x1-x0)*s,(y1-y0)*s,0,0,w,h);return g.getImageData(0,0,w,h)};
  const edge=(c,side,y0,y1,k)=>{const a=side?box.x+box.w-160*s:box.x+66*s,w=94;const cw=w*k,ch=(y1-y0)*k;if(c.width!==cw){c.width=cw;c.height=ch}const g=cx2(c);g.imageSmoothingQuality='high';g.drawImage(video,a,Y(y0),w*s,(y1-y0)*s,0,0,cw,ch);return g.getImageData(0,0,cw,ch)};
  const out={msgs:[],pops:[],hp:[],shots:[],names:{},duration:video.duration,aspect:box.w/box.h,box}; const jobs=new Set(); let latest='';
  const run=p=>{jobs.add(p);p.catch(()=>{}).finally(()=>jobs.delete(p))};
  const mask=(d,th)=>{const n=d.data.length/4,m=new Uint8Array(n);for(let i=0,j=0;i<n;i++,j+=4){const a=d.data;m[i]=a[j]>th&&a[j+1]>th&&a[j+2]>th?1:0}return m};
  const both=(a,b)=>{const m=new Uint8Array(a.length);let c=0;for(let i=0;i<a.length;i++)if(a[i]&b[i]){m[i]=1;c++}return[m,c]};
  const same=(a,b)=>{if(!a||!b||a.length!==b.length)return 0;let i=0,u=0;for(let k=0;k<a.length;k++){if(a[k]&b[k])i++;if(a[k]|b[k])u++}return u?i/u:1};
  const ink=(m,w,h,p=20)=>{const W=w+p*2,H=h+p*2,px=new Uint8Array(W*H).fill(255);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(m[y*w+x])px[(y+p)*W+x+p]=0;return{w:W,h:H,px}};
  const cm=cv(8,8),cb=cv(8,8),cn=cv(8,8),ce=[cv(8,8),cv(8,8)],c1=cv(1,1); const K=2.5;
  const P={msg:null,last:null,pop:[null,null],popLast:[null,null],bar:[null,null,null,null],read:[null,null,null,null],tries:[0,0,0,0]}; let best=0,led=false;
  const bar=(d,k)=>{ // share of the bar that is coloured, or null when no bar is showing
    let fill=0,bad=0,edge=0,seenEmpty=false;for(let q=1;q<99;q++){const j=((BARS[k]-100+q)*2+Math.round((BARY-440)*2)*d.width)*4,r=d.data[j],g=d.data[j+1],b=d.data[j+2],mx=Math.max(r,g,b),mn=Math.min(r,g,b);
      if(mx>185&&mx-mn>110&&(g>140||r>185)&&b<150){if(seenEmpty)bad++;else edge=q+1.4;fill++}else if(mx<125&&mx>38&&mx-mn<42&&b>=r-6){if(q>fill+3||!fill)seenEmpty=true}else bad++}
    return bad>9?null:Math.min(100,edge>97?100:edge)};
  const panel=()=>{const g=cx2(c1),v=[];for(const[x,y]of[[172,120],[172,260],[172,400],[868,120],[868,260],[868,400]]){g.drawImage(video,X(x),Y(y),2,2,0,0,1,1);v.push(g.getImageData(0,0,1,1).data)}return v.every(p=>p[2]>85&&p[2]>p[0]+30&&p[2]>p[1]+45)&&Math.max(...v.map(p=>p[2]))-Math.min(...v.map(p=>p[2]))<70};
  function preview(t){ // team preview: solid blue cards on the left, solid red on the right
    const g=cx2(c1);let n=0;for(const y of[95,150,207,263,320,376])for(const[x,l]of[[172,1],[205,1],[750,0],[785,0]]){g.drawImage(video,X(x),Y(y),2,2,0,0,1,1);const p=g.getImageData(0,0,1,1).data;if(l?p[2]>p[0]+35&&p[2]>90:p[0]>p[2]+20&&p[0]>85)n++}
    if(n>best&&n>=18){best=n;const c=cv(box.w,box.h);c.getContext('2d').drawImage(video,box.x,box.y,box.w,box.h,0,0,c.width,c.height);out.preview=c;out.previewT=t}}
  const shot=(t,k)=>{const w=360,h=Math.round(w*box.h/box.w),c=cv(w,h);c.getContext('2d').drawImage(video,box.x,box.y,box.w,box.h,0,0,w,h);out.shots.push({t:k,url:c.toDataURL('image/jpeg',.62)})};
  let due=null,calmFor=0,lastT=0;
  function sample(t){
    const dt=Math.min(1,t-lastT);lastT=t;
    if(!led&&t%1<step)preview(t);
    if(due&&t>=due.at){shot(t,due.k);due=null}
    if(panel()){P.msg=null;calmFor+=dt;return}
    /* message line */
    const d=grab(cm,...MSG,K),m=mask(d,160);
    if(P.msg){const[a,n]=both(m,P.msg);if(n>700&&n<a.length*.3){if(same(a,P.last)<.8){P.last=a;if(due)shot(t,due.k);due={at:t+1.6,k:t};run(O.text(ink(a,d.width,d.height)).then(r=>{if(r.conf>35&&/[a-z]{3}/i.test(r.text)){out.msgs.push({t,...r});if(r.conf>70)latest=r.text;if(/sent out|^go/i.test(r.text))led=true}}))}}else if(n<300)P.last=null}
    const still=P.msg?(()=>{let d=0,n=0;for(let i=0;i<m.length;i++){if(m[i]!==P.msg[i])d++;n+=m[i]}return d<Math.max(40,n*.03)})():false;
    P.msg=m;
    /* HP: read the bar every time, the number once the bar has stopped moving */
    const hd=grab(cb,100,440,920,476,2);
    let moved=false;
    for(let k=0;k<4;k++){const b=bar(hd,k),was=P.bar[k];P.bar[k]=b;if((b==null)!==(was==null)||b!=null&&Math.abs(b-was)>.4)moved=true;if(b==null){P.read[k]=null;P.tries[k]=0;continue}
      if(was!=null&&Math.abs(b-was)<.6&&(P.read[k]==null||Math.abs(P.read[k]-b)>=.9)){P.read[k]=b;const q=NUM[k],nd=grab(cn,q[0],446,q[1],474,5),nm=mask(nd,205);
        /* undo the italic slant so digits read cleanly */
        const w=nd.width,h=nd.height,u=new Uint8Array(nm.length);for(let y=0;y<h;y++){const sh=Math.round((y-h/2)*-.22);for(let x=0;x<w;x++){const z=x+sh;if(z>=0&&z<w)u[y*w+x]=nm[y*w+z]}}
        run(O.num(ink(u,w,h,25)).then(x=>{const z=/^(100|\d{1,2})/.exec(x),v=z?+z[1]:null,B=Math.round(b);if(v!=null&&Math.abs(v-b)<=3.5){out.hp.push({t,k,v,b:B});P.tries[k]=0}else{if(B>2)out.hp.push({t,k,v:B,b:B,rough:B<99});if(P.tries[k]++<4)P.read[k]=null}}))}}
    calmFor=still&&!moved&&!due?calmFor+dt:0;
    if(!out.field&&led&&P.bar.filter(b=>b>90).length>1){const c=cv(box.w,box.h);c.getContext('2d').drawImage(video,box.x,box.y,box.w,box.h,0,0,c.width,c.height);out.field=c}
    /* ability and item pop-ups at the edges */
    for(const e of[0,1]){const pd=edge(ce[e],e,186,228,3),pm=mask(pd,165),prev=P.pop[e];P.pop[e]=pm;if(!prev)continue;{let d=0;for(let i=0;i<pm.length;i++)if(pm[i]!==prev[i])d++;if(d>60)calmFor=0}const[a,n]=both(pm,prev);if(n<350||n>a.length*.25){P.popLast[e]=null;continue}if(same(a,P.popLast[e])<.75){P.popLast[e]=a;run(O.text(ink(a,pd.width,pd.height)).then(r=>{if(/[a-z]{3}/i.test(r.text))out.pops.push({t,side:e?'p2':'p1',...r})}))}}
  }
  /* play fast and look at a frame every step seconds of video */
  if(!video.requestVideoFrameCallback)throw Error('decode');video.muted=true;video.currentTime=0;await new Promise(r=>{video.onseeked=r;setTimeout(r,3000)});
  await new Promise((ok,no)=>{let last=-9,done=false,late=0;const end=e=>{if(done)return;done=true;video.pause();video.onended=null;e?no(e):ok()};
    signal?.addEventListener('abort',()=>end(Error('stopped')));video.onended=()=>end();video.onerror=()=>end(Error('decode'));
    let base=rate,wasFast=false;const frame=(_,meta)=>{if(done)return;const t=meta.mediaTime;if(t-last>=step-.02){const fast=video.playbackRate>base||wasFast;wasFast=video.playbackRate>base;if(!fast&&t-last>.7&&last>=0&&++late>3&&base>1){base=Math.max(1,base/2);late=0}last=t;try{sample(t)}catch(e){return end(e)}const want=calmFor>.8?Math.max(base,12):base;if(video.playbackRate!==want)video.playbackRate=want;onProgress({t,of:video.duration,latest,found:out.msgs.length})}
      if(jobs.size>14&&!video.paused){video.pause();const wait=()=>{if(done)return;if(jobs.size<5)video.play().catch(end);else setTimeout(wait,40)};wait()}
      video.requestVideoFrameCallback(frame)};
    video.requestVideoFrameCallback(frame);video.playbackRate=rate;video.play().catch(end);
    const seen=()=>{if(done)return document.removeEventListener('visibilitychange',seen);document.hidden?video.pause():video.play().catch(()=>{})};document.addEventListener('visibilitychange',seen)});
  if(due)shot(video.currentTime,due.k);
  {const ok=tidy(out.msgs.filter(m=>m.conf>=60&&!/choosing/i.test(m.text)).sort((a,b)=>a.t-b.t));out.shots=out.shots.filter(x=>ok.some(m=>Math.abs(m.t-x.t)<.05))}
  while(jobs.size)await Promise.race([...jobs]).catch(()=>{});
  if(out.preview){const s2=out.preview.height/480,m2=out.preview.width/2;for(const[p,x0,x1]of[['p1',170,298],['p2',742,876]]){const c=cv((x1-x0)*4,20*4),g=cx2(c);g.imageSmoothingQuality='high';g.drawImage(out.preview,m2+(x0-520)*s2,59*s2,(x1-x0)*s2,20*s2,0,0,c.width,c.height);const i=g.getImageData(0,0,c.width,c.height);const r=await O.text(ink(mask(i,170),c.width,c.height));out.names[p]=r.text.replace(/[^\p{L}\p{N} _.-]/gu,'').trim()}}
  for(const k of['msgs','pops','hp'])out[k].sort((a,b)=>a.t-b.t);
  return out;
}
/* ignore black borders around the picture */
async function findPicture(v,W,H){
  const cw=Math.min(W,1280),c=cv(cw,Math.round(cw*H/W)),g=cx2(c),mx=new Uint8Array(c.width*c.height);
  for(const f of[.1,.25,.4,.55,.7,.85]){v.currentTime=v.duration*f;await new Promise(r=>{v.onseeked=r;setTimeout(r,4000)});g.drawImage(v,0,0,c.width,c.height);const d=g.getImageData(0,0,c.width,c.height).data;for(let i=0;i<mx.length;i++)mx[i]=Math.max(mx[i],d[i*4],d[i*4+1],d[i*4+2])}
  const row=y=>{let n=0;for(let x=0;x<c.width;x++)if(mx[y*c.width+x]>40)n++;return n>c.width*.05},col=x=>{let n=0;for(let y=0;y<c.height;y++)if(mx[y*c.width+x]>40)n++;return n>c.height*.05};
  let t=0,b=c.height-1,l=0,r=c.width-1;while(t<b&&!row(t))t++;while(b>t&&!row(b))b--;while(l<r&&!col(l))l++;while(r>l&&!col(r))r--;
  const k=W/c.width;if(b-t<c.height*.4||r-l<c.width*.4)return{x:0,y:0,w:W,h:H};
  const z=(a,m)=>a<=1?0:a*k;return{x:z(l),y:z(t),w:(r>=c.width-2?W:(r+1)*k)-z(l),h:(b>=c.height-2?H:(b+1)*k)-z(t)};
}

/* ---------- matching what was read ---------- */
function dist(a,b){const m=a.length,n=b.length;if(!m||!n)return m+n;let p=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=m;i++){const q=[i];for(let j=1;j<=n;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=q}return p[n]}
const like=(a,b)=>{a=id(a);b=id(b);return a&&b?1-dist(a,b)/Math.max(a.length,b.length):0};
function closest(txt,names,min=.74){let best=null,s=min;for(const n of names){const v=like(txt,n);if(v>s||v===s&&!best){s=v;best=n}}return best}
const cache={};const lookup=(txt,k)=>{const n=id(txt);if(D[k][n])return D[k][n];const key=k+n;if(key in cache)return cache[key];const a=closest(txt,Object.values(D[k]).filter(r=>r.c||k!=='m').map(r=>r.n),.76);return cache[key]=a?D[k][id(a)]:null};
const STAT=[['spatk','spa'],['spdef','spd'],['specialattack','spa'],['specialdefense','spd'],['attack','atk'],['defense','def'],['speed','spe'],['accuracy','accuracy'],['evasiveness','evasion']];

const WORDS='the opposing used sent out withdrew went back come flinched couldn move effective super very not affect doesn frozen solid thawed burned buffeted sandstorm kicked poisoned paralyzed asleep fell rose sharply drastically harshly severely attack defense speed accuracy fainted failed protected itself avoided missed critical damaged recoil energy drained damage lessened weakened berry took leech seed health sapped its hurt burn poison leftovers restored little using from side your stronger against special physical moves wore off petered returned normal twisted dimensions weirdness electricity grass mist disappeared battlefield weird started rain stopped sunlight turned harsh faded snow subsided evolved into mega reacting ready help knocked pointed stones dug spikes lost forfeited choosing actions trainers became confused confusion light screen reflect aurora veil tailwind safeguard'.split(' ');
const COMMON='some come came from with that this into have been were will would could cannot still again more less much many what when then than them they there their here also just only even ever every other each both half whole field team ally allies partner foes foe moves move turn turns hits time times rest keep kept gave give gone done made make took take tried same seem seems away down over under back fully high higher lower lowest highest stat stats item items held hold hidden sudden while after before during being cant wont dont isnt wasnt wasn isn hasn didn nothing happened long longer became become becomes began begins start'.split(' ');
const WSET=new Set([...WORDS,...COMMON]),fixed={};
const spell=s=>s.replace(/[A-Za-z]{4,}/g,w=>{const l=w.toLowerCase();if(WSET.has(l))return w;if(l in fixed)return fixed[l]||w;let b='',v=l.length>6?2.02:1.02;for(const x of WORDS)if(Math.abs(x.length-l.length)<2&&x.length>3){const n=dist(l.replace(/f/g,'t'),x.replace(/f/g,'t'))+(l===x?0:.01);if(n<v){v=n;b=x}}const known=['m','i','a','s'].some(k=>D[k][l])||Object.keys(D.m).some(k=>k.includes(l));fixed[l]=known?'':b;return fixed[l]||w});
// who a message is about: "The opposing Kingdra fainted!" -> Kingdra
const SUBJ=/^(?:the opposing |opposing )?([a-z][a-z .'-]{1,20}?)(?:'s? | (?:fainted|used|was|is|went|restored|had|became|fell|rose|avoided|protected|flinched|couldn|hurt|took|withdrew)\b)/i,whoC={};
const whoIs=t=>{const x=SUBJ.exec(strip(t));if(!x)return null;const n=x[1].trim().toLowerCase();if(n in whoC)return whoC[n];
  const sp=Object.values(D.s).map(z=>z.b);let b=null,v=.7;for(const c of sp){const q=like(n,c);if(q>v){v=q;b=c}}return whoC[n]=b||n};
function tidy(list,gap=2.6){ // join repeated readings of one message
  const r=[];for(const m of list){const L=r[r.length-1];const q=L?like(L.text,m.text):0,one=L&&like(L.text.split(' ')[0],m.text.split(' ')[0])>.6;
    // "The opposing Kingambit fainted!" then "The opposing Kingdra fainted!" are two messages, not one read twice
    const a=L&&whoIs(L.text),b=whoIs(m.text),other=a&&b&&a!==b&&like(a,b)<.75;
    if(L&&!other&&m.t-L.t2<gap&&(q>.8&&one&&(Math.min(L.conf,m.conf)<80||q>.93)||q>.6&&Math.min(L.conf,m.conf)<62)){L.t2=m.t;if(m.conf>L.conf){L.text=m.text;L.conf=m.conf}}else r.push({...m,t2:m.t})}return r}
const strip=s=>s.replace(/[’‘`]/g,"'").replace(/^[^A-Za-z]+/,'').replace(/\s+/g,' ').trim();

/* names in the messages, for building teams when none were pasted */
function namesSeen(tl){const r={p1:[],p2:[]},add=(p,n)=>{n=strip(n).replace(/[^\p{L}\p{N} .'-]/gu,'').trim();if(n&&n.length>1&&!r[p].some(x=>like(x,n)>.75))r[p].push(n)};
  for(const m of tidy(tl.msgs)){const s=strip(m.text);let x;if(m.conf<60)continue;if(x=/^(.+?) sent out (.+?)[!.]/i.exec(s)){tl.names.p2=tl.names.p2||x[1];x[2].split(/ and /).forEach(n=>add('p2',n))}else if(x=/^Go[!.,l1i|]* (.+?)[!.]/i.exec(s))x[1].split(/ and /).forEach(n=>add('p1',n))}return r}

/* ---------- draft ---------- */
function draft(tl,game){
  const g=JSON.parse(JSON.stringify(game));g.events=[];
  const dbl=E.FORMATS[g.format].d,ev=g.events,notes=[];
  const msgs=tidy(tl.msgs.filter(m=>m.conf>=45||/choosing/i.test(m.text))).map(m=>({...m,s:spell(strip(m.text))}));
  const pops=[];for(const p of tidy(tl.pops,3)){const s=strip(p.text),w=s.split(' ');let hit=null;for(let i=1;i<w.length&&!hit;i++){const tail=w.slice(i).join(' ');const a=closest(tail,Object.values(D.a).map(x=>x.n),.8),it=a?null:closest(tail,Object.values(D.i).map(x=>x.n),.8);if(a||it)hit={t:p.t,side:p.side,who:w.slice(0,i).join(' ').replace(/['s]+$/,m=>/'/.test(m)?'':m),ab:a,item:it}}if(hit)pops.push(hit)}
  const slotOf=k=>dbl?['p1a','p1b','p2b','p2a'][k]:['p1a','p1a','p2a','p2a'][k];
  const HP=tl.hp.map(h=>({...h,s:slotOf(h.k)}));
  const nameOf=(p,i)=>{const m=g[p].team[i];return m.nick||D.s[id(m.sp)]?.b||m.sp};
  const act={},hp={p1:{},p2:{}},out={p1:{},p2:{}};const slots=dbl?['p1a','p1b','p2a','p2b']:['p1a','p2a'];
  const cur=s=>act[s]!=null?hp[s.slice(0,2)][act[s]]??100:null;const setCur=(s,v)=>{hp[s.slice(0,2)][act[s]]=v;if(v<=0)out[s.slice(0,2)][act[s]]=true};
  const alive=s=>act[s]!=null&&!out[s.slice(0,2)][act[s]];
  const teamIdx=(p,n)=>{n=n.replace(/^mega /i,'');let b=-1,v=.6;g[p].team.forEach((m,i)=>{for(const c of[m.nick,D.s[id(m.sp)]?.b,m.sp]){const x=c?like(n,c):0;if(x>v){v=x;b=i}}});return b};
  const who=txt=>{let p='p1';let n=txt.trim();const o=/^(?:and )?th?e? ?opposing /i.exec(n);if(o){p='p2';n=n.slice(o[0].length)}n=n.replace(/^mega /i,'');let b=null,v=.55;for(const s of slots)if(s.startsWith(p)&&act[s]!=null){const m=g[p].team[act[s]];for(const c of[m.nick,D.s[id(m.sp)]?.b])if(c){const x=like(n,c);if(x>v){v=x;b=s}}}return b};
  const many=t=>t.split(/ and /i).map(who).filter(Boolean);
  const say=(e,t)=>{e.chk=(e.chk?e.chk+' ':'')+t};
  const push=(e,t)=>{e.vt=Math.round(t*10)/10;ev.push(e);return e};
  let mv=null,end=null,lead=null,pend=[],sw=null,lastT=0,started=false,over=false;

  /* readings for each slot between two moments, in order */
  const reads=(s,a,b)=>HP.filter(h=>h.s===s&&!h.used&&h.t>=a-.05&&h.t<b);
  const last=(r,s,t)=>{const z=r[r.length-1];if(z?.rough){for(let i=r.length-2;i>=0&&Math.abs(r[i].b-z.b)<=2;i--)if(!r[i].rough)return r[i];if(s){const n=reads(s,t,t+2.5).find(x=>!x.rough);if(n&&Math.abs(n.v-z.v)<=6){n.used=true;return n}}}return z};
  function closeMove(t){ if(!mv)return; const m=mv;mv=null;const e=m.e,M=D.m[id(e.m)],u=e.s,dmg=M.q!=='S';let heals=[];
    for(const s of slots){ if(act[s]==null||(out[s.slice(0,2)][act[s]]&&!m.faint.has(s)))continue; const r=reads(s,m.t,t);
      if(s===u&&m.selfT){const late=reads(s,t,Math.max(t,m.selfT+2.5))[0];if(late){late.used=true;r.push(late)}}if(!r.length&&!m.faint.has(s))continue;const was=cur(s);const F=last(r,s,t);let v=r.length?F.v:0,low=Math.min(was,...r.filter(x=>!x.rough).map(x=>x.v),v);if(m.faint.has(s))v=low=0;
      const rough=r.length&&F.rough;
      if(s===u){ if(Math.abs(v-was)>1||m.recoil||m.drain){ if(v>was&&!m.drain&&!M.hl&&!M.dr&&(m.fail||!dmg)&&v-was<9)heals.push([s,v]);else if(v!==was){e.uhp=v;if(m.recoil)e.why='Recoil';else if(m.why)e.why=m.why;setCur(s,v);if(rough)say(e,'HP read from the bar, may be off by 1 or 2.')} } continue }
      if(low<was-0){ const x=target(m,s);if(x.r==='protect'||x.r==='immune'||x.r==='miss')continue;x.hp=low;setCur(s,low);if(rough)say(e,`${label(s)}'s HP was read from the bar, may be off by 1 or 2.`);if(v>low+1)heals.push([s,v]) }
      else if(v>was+1){ if(M.hl||m.healed){const x=target(m,s);x.hp=v;setCur(s,v)}else heals.push([s,v]) } }
    if((m.recoil||m.why)&&e.uhp==null&&!m.faint.has(u)&&!e.fail)say(e,`${m.recoil?'Recoil':m.why} damage was on screen, but ${label(u)}'s HP drop wasn't read. Enter it under "afterwards".`);
    for(const s of m.faint)if(s===u&&e.uhp==null&&!M.sd){e.uhp=0;setCur(s,0)}else if(s===u&&M.sd)setCur(s,0);
    if(m.crit){const z=e.tg.filter(x=>x.r==='hit');if(z.length===1)z[0].c=1;else say(e,'There was a critical hit. Tick it on the right target.')}
    if(dmg&&!e.fail&&!e.charge){ if(!e.tg.length){const c=slots.filter(s=>s[1]!==u[1]&&alive(s));if(c.length){e.tg=c.slice(0,1).map(s=>({s,r:'hit',hp:cur(s)}));say(e,'No HP change was seen for this move. Check the target and damage.')}else{e.fail=true}}
      for(const x of e.tg)if(x.r==='hit'&&x.hp==null){x.hp=cur(x.s);say(e,`No HP change was seen on ${label(x.s)}.`)} }
    else if(!dmg&&!e.fail&&!e.tg.length&&!/^(self|allySide|allyTeam|allies|all|foeSide|scripted|allAdjacentFoes|allAdjacent)$/.test(M.g)){const al=/Ally/.test(M.g),c=slots.filter(s=>(s[1]===u[1])===al&&s!==u&&alive(s));if(c.length){e.tg=[{s:c[0],r:'hit'}];if(c.length>1)say(e,'The video text does not say who was targeted.')}}
    if(/^(allAdjacentFoes|allAdjacent)$/.test(M.g)&&!dmg&&!e.fail&&!e.tg.length)e.tg=slots.filter(s=>alive(s)&&s!==u&&(M.g==='allAdjacent'||s[1]!==u[1])).map(s=>({s,r:'hit'}));
    e.tg.sort((a,b)=>slots.indexOf(a.s)-slots.indexOf(b.s)); if(e.tg.length>1){const foe=e.tg.filter(x=>x.s[1]!==u[1]),al=e.tg.filter(x=>x.s[1]===u[1]);e.tg=[...foe,...al]}
    for(const x of e.tg)if(x.sec&&!Object.keys(x.sec).length)delete x.sec;
    for(const a of m.after)push(a,m.t);
    for(const[s,v]of heals){const it=pops.find(p=>p.item&&p.t>=m.t&&p.t<t&&p.side===s.slice(0,2));if(it&&/Berry/.test(it.item)){push({t:'hp',s,hp:v,c:it.item==='Sitrus Berry'?'Sitrus Berry':'Other'},m.t);setCur(s,v)}else residual(s,v,null,m.t)}
  }
  const label=s=>nameOf(s.slice(0,2),act[s]);
  const target=(m,s)=>{let x=m.e.tg.find(y=>y.s===s);if(!x){x={s,r:'hit'};m.e.tg.push(x)}return x};
  function residual(s,v,c,t){ if(!end)end={r:[],t,chk:''};const it=pops.find(p=>p.item&&Math.abs(p.t-t)<6&&p.side===s.slice(0,2));if(!c){c=v>cur(s)?(field.has('Grassy Terrain')?'Grassy Terrain':'Leftovers'):'Other';if(it&&E.CAUSE[it.item])c=it.item;else if(c==='Other'||g[s.slice(0,2)].team[act[s]].item!==c)end.chk+=`${label(s)} went to ${v}% with no message on screen; ${c==='Other'?'the cause is unknown':c+' is a guess'}. `}
    end.r.push({k:'hp',s,c,hp:v});if(c==='Leech Seed'){const f=slots.find(x=>x[1]!==s[1]&&alive(x));if(f)end.r[end.r.length-1].of=f}setCur(s,v) }
  const field=new Set(); let resOpen=null;
  function closeResidual(t){ if(!resOpen)return;const{s,c,t:a}=resOpen;resOpen=null;const r=reads(s,a-.6,t).filter(x=>x.v!==cur(s));let v=r.length?last(r,s,t).v:null;if(v==null){const f={Sandstorm:6,Burn:6,Poison:12,'Leech Seed':12,'Salt Cure':12,Curse:25,Leftovers:-6}[c]||6;v=Math.max(0,Math.min(100,cur(s)-f));if(!end)end={r:[],t:a,chk:''};end.chk+=`${label(s)}'s HP after ${c} was not readable, so this is an estimate. `}residual(s,v,c,a) }
  function closeTurn(t){ closeMove(t);closeResidual(t);if(!started||over)return;const e=end||{r:[],t,chk:''};end=null;const x=push({t:'end',r:e.r},e.t||t);if(e.chk)x.chk=e.chk.trim();turnOpen=false }
  let turnOpen=false,waited=false;
  const major=t=>{closeMove(t);closeResidual(t);closeSwitch(t)};
  function closeSwitch(t){ if(!sw)return;const x=sw;sw=null;const p=x.e.s.slice(0,2),m=g[p].team[x.e.i],ab=x.ab||pops.find(q=>q.ab&&q.side===p&&q.t>=x.t-.5&&q.t<t&&ANN(q.ab))?.ab;if(ab){x.e.ab=ab;m.ab=m.ab||ab}
    for(const h of x.e.hz){if('hp'in h){const r=reads(x.e.s,h.t,t);h.hp=r.length?r[r.length-1].v:cur(x.e.s);setCur(x.e.s,h.hp);delete h.t}} }
  const ANN=a=>/^(drizzle|drought|sandstream|snowwarning|orichalcumpulse|electricsurge|grassysurge|mistysurge|psychicsurge|hadronengine|intimidate|moldbreaker|pressure|unnerve|teravolt|turboblaze|cloudnine|airlock|fairyaura|darkaura)$/.test(id(a));
  const byEffect=(s,set)=>{const p=s.slice(0,2);const m=g[p].team[act[s]];return(m.ab&&set.includes(id(m.ab))?m.ab:(D.s[id(m.sp)]?.a||[]).find(a=>set.includes(id(a))))||null};
  const WX=[[/started to rain/,'RainDance','drizzle'],[/sunlight turned harsh/,'SunnyDay','drought','orichalcumpulse'],[/sandstorm kicked up/,'Sandstorm','sandstream'],[/started to snow/,'Snowscape','snowwarning']];
  const TX=[[/battlefield got weird|weird!? *$/,'Psychic Terrain','psychicsurge'],[/electric current r[au]n/,'Electric Terrain','electricsurge','hadronengine'],[/grass grew/,'Grassy Terrain','grassysurge'],[/mist swirled/,'Misty Terrain','mistysurge']];
  const SIDES=['Light Screen','Reflect','Aurora Veil','Tailwind','Safeguard','Mist'];
  function entering(p,names,t){ // someone was sent out
    names.forEach(n=>{const i=teamIdx(p,n);if(i<0){notes.push({t,text:`${n} is not on ${g[p].name||p}'s team list.`});return}
      if(!started){lead??={t:'lead',slots:{},ab:{},vt:t};const s=slots.find(x=>x.startsWith(p)&&lead.slots[x]==null);if(s){lead.slots[s]=i;act[s]=i;hp[p][i]=100}return}
      let s=pend.find(x=>x.startsWith(p));if(s)pend=pend.filter(x=>x!==s);else{s=slots.find(x=>x.startsWith(p)&&!alive(x));if(s&&turnOpen)closeTurn(t)}
      const e={t:'switch',s:s||slots.find(x=>x.startsWith(p)),i,hz:[]};if(!s)say(e,'The video text did not say who left the field.');act[e.s]=i;hp[p][i]??=100;push(e,t);if(e.drag==null&&mv===null&&dragged){e.drag=true;dragged=false}sw={e,t} }) }
  let dragged=false,flushed=false;
  function begin(t){ if(started)return;if(!lead)return;
    /* entry abilities, in the order they were seen */
    const add=(s,ab)=>{if(s&&ab&&!lead.ab[s]){lead.ab[s]=ab;const m=g[s.slice(0,2)].team[act[s]];m.ab=m.ab||ab}};const Q=[];
    for(const p of pops)if(p.t<t&&p.ab&&ANN(p.ab)){const s=who((p.side==='p2'?'the opposing ':'')+p.who);if(s)Q.push([p.t,s,p.ab])}
    for(const m of msgs)if(m.t<t){const n=m.s.toLowerCase();for(const[re,,...ab]of[...WX,...TX])if(re.test(n))for(const s of slots){const a=act[s]!=null&&byEffect(s,ab);if(a){Q.push([m.t,s,a]);break}}
      if(/attack fell/.test(n)&&!/sp/.test(n)){const vict=many(m.s.replace(/['’]?s attack fell.*/i,''))[0];const s=slots.find(x=>act[x]!=null&&vict&&x[1]!==vict[1]&&byEffect(x,['intimidate']));if(s)Q.push([m.t,s,'Intimidate'])}}
    Q.sort((a,b)=>a[0]-b[0]).forEach(([,s,a])=>add(s,a));for(const f in field)void f;
    ev.unshift(lead);started=true;turnOpen=true;
    for(const p of pops)if(p.t<t&&p.item&&/ Seed$/.test(p.item)){const s=who((p.side==='p2'?'the opposing ':'')+p.who);if(s){push({t:'item',s,n:p.item,on:0},p.t);const m=g[s.slice(0,2)].team[act[s]];m.item=m.item||p.item}} }

  for(let k=0;k<msgs.length&&!over;k++){ const M=msgs[k],t=M.t,s=M.s.replace(/ tell(?=[!.]|$| )/,' fell'),n=s.toLowerCase().replace(/[^a-z' ]/g,' ').replace(/\s+/g,' ').trim(),nx=msgs[k+1]?.t??1e9; let x,a;
    if(/choosing act|are choosing/.test(n)){ // a new turn: check every HP bar against what was worked out
      if(!started){begin(t);waited=true;continue} if(end||mv||!waited){if(turnOpen)closeTurn(t);major(t)} if(!waited){turnOpen=true;waited=true;
        for(const y of slots)if(alive(y)){const r=reads(y,t-.4,t+3);if(r.length){const F=last(r),v=F.v;if(Math.abs(v-cur(y))>(F.rough?3:0)){const e=push({t:'hp',s:y,c:'Other',hp:v},t);say(e,`The bar showed ${v}% at the start of the turn, but the steps added up to ${cur(y)}%.`);setCur(y,v)}}}} continue }
    if(x=/^(.+?) sent out (.+?)[!.]*$/i.exec(s)){major(t);tl.names.p2=tl.names.p2||x[1];entering('p2',x[2].split(/ and /i),t);waited=false;continue}
    if(x=/^go[!.,l1i|]* (.+?)[!.]*$/i.exec(s)){major(t);entering('p1',x[1].split(/ and /i),t);waited=false;continue}
    if(!started&&!lead)continue;
    if(x=/^(.+?) used (.+?)[!.]*$/i.exec(s)){ const u=who(x[1]),m=lookup(x[2],'m');if(!started)begin(t);major(t);waited=false;turnOpen=true;
      if(!u||!m){notes.push({t,text:`Could not match "${s}".`});continue}
      const e=push({t:'move',s:u,m:m.n,tg:[]},t);mv={e,t,faint:new Set(),after:[]};const T=g[u.slice(0,2)].team[act[u]];if(!T.mv.includes(m.n)&&T.mv.length<4)T.mv.push(m.n);continue }
    if(!started)continue;
    if(x=/^(.+?) withdrew (.+?)[!.]*$/i.exec(s)){major(t);waited=false;turnOpen=true;const p=like(x[1],tl.names.p1||'')>like(x[1],tl.names.p2||'')?'p1':'p2';const y=who((p==='p2'?'the opposing ':'')+x[2]);if(y)pend.push(y);continue}
    if(x=/^(.+?),? come back[!.]*$/i.exec(s)||/come back,? (.+?)[!.]*$/i.exec(s)){major(t);waited=false;turnOpen=true;const y=who(x[1]);if(y)pend.push(y);continue}
    if(x=/^(.+?) went back to /i.exec(s)){const y=who(x[1]);closeMove(t);if(y)pend.push(y);continue}
    if(x=/^(.+?) was dragged out/i.exec(s)){const p=/opposing/i.test(x[1])?'p2':'p1',c=mv?.e.tg.find(y=>y.s.startsWith(p))?.s;major(t);if(c)pend.push(c);dragged=true;entering(p,[x[1].replace(/the opposing /i,'')],t);continue}
    if(x=/^(.+?) has mega evolved into (.+?)[!.]*$/i.exec(s)){major(t);waited=false;turnOpen=true;const y=who(x[1]);const f=E.find(x[2])||(y&&(D.megas[D.s[id(g[y.slice(0,2)].team[act[y]].sp)]?.b]||[])[0]);if(y&&f){push({t:'mega',s:y,f:f.n},t);const T=g[y.slice(0,2)].team[act[y]];if(f.m!==1)T.item=f.m}else notes.push({t,text:`Could not match "${s}".`});continue}
    if(/reacting to|mega evol/.test(n))continue;
    if(x=/^(.+?) lost[!.]*$/i.exec(s)){major(t);if(end)closeTurn(t);const p=like(x[1],'you')>.7||like(x[1],tl.names.p1||g.p1.name)>like(x[1],tl.names.p2||g.p2.name)?'p1':'p2';push({t:'win',w:p==='p1'?'p2':'p1'},t);over=true;continue}
    if(/forfeit|gave up/.test(n)){major(t);const p=like(s.split(' ')[0],tl.names.p1||g.p1.name)>like(s.split(' ')[0],tl.names.p2||g.p2.name)?'p1':'p2';push({t:'win',w:p==='p1'?'p2':'p1',ff:1},t);over=true;continue}
    /* couldn't act */
    const CANT=[[/^(.+?) flinched/i,'flinch'],[/^(.+?) is frozen solid/i,'frz'],[/^(.+?) is fast asleep/i,'slp'],[/^(.+?)(?:'s| is|s) paraly[sz]ed!? (?:it|so it)? ?(?:can't|cant|couldn't|couldnt)/i,'par'],[/^(.+?) (?:couldn't|couldnt|can't|cant) move because/i,'par'],[/^(.+?) must recharge/i,'recharge']];
    let done=false;for(const[re,r]of CANT)if(x=re.exec(s)){const y=who(x[1]);major(t);waited=false;turnOpen=true;if(y)push({t:'cant',s:y,r},t);done=true;break} if(done)continue;
    /* results of the current move */
    if(/but it failed/.test(n)){if(mv)mv.e.fail=true;continue}
    if(x=/^it doesn'?t affect (.+?)[.!]*$/i.exec(s)){for(const y of many(x[1]))if(mv){const z=target(mv,y);z.r='immune';const p=pops.find(q=>q.ab&&q.side===y.slice(0,2)&&Math.abs(q.t-t)<3.5&&like(q.who,label(y))>.6);if(p)z.ia=p.ab}continue}
    if(x=/^it'?s (super effective|not very effective)(?: on (.+?))?[.!]*$/i.exec(s)){if(mv&&x[2])for(const y of many(x[2]))if(y!==mv.e.s)target(mv,y);continue}
    if(x=/critical hit(?: on (.+?))?[.!]*$/i.exec(s)){if(mv){const L=x[1]?many(x[1]):[];if(L.length)L.forEach(y=>target(mv,y).c=1);else mv.crit=true}continue}
    if(x=/^(.+?) protected (?:itself|themselves)/i.exec(s)){const y=who(x[1]);if(mv&&y&&y!==mv.e.s)target(mv,y).r='protect';continue}
    if(x=/^(.+?) avoided the attack/i.exec(s)){const y=who(x[1]);if(mv&&y)target(mv,y).r='miss';continue}
    if(/attack missed/.test(n)){if(mv){const c=slots.filter(y=>y[1]!==mv.e.s[1]&&alive(y));mv.e.tg=c.slice(0,1).map(y=>({s:y,r:'miss'}));if(c.length>1)say(mv.e,'The move missed. Check who it was aimed at.')}continue}
    if(x=/^(.+?)(?:'s|s'|s) (.+? berry) (?:lessened|weakened)/i.exec(s)){const y=who(x[1]),b=lookup(x[2],'i');if(mv&&y&&b){target(mv,y).berry=b.n;const T=g[y.slice(0,2)].team[act[y]];T.item=T.item||b.n}continue}
    if(/damaged by the recoil/.test(n)){if(mv){mv.recoil=true;mv.selfT=t}continue} if(/energy drained/.test(n)){if(mv){mv.drain=true;mv.selfT=t}continue}
    if(/lost some of its hp/.test(n)){if(mv){mv.why='Life Orb';mv.selfT=t}continue}
    if(x=/^(.+?) knocked off (.+?)(?:'s|s'|s) (.+?)[!.]*$/i.exec(s)){const it=lookup(x[3],'i');if(mv&&it){const y=who(x[2])||mv.e.tg.find(q=>q.r==='hit')?.s;if(y){target(mv,y).knock=it.n;const T=g[y.slice(0,2)].team[act[y]];T.item=T.item||it.n}}continue}
    if(x=/^(.+?) fainted/i.exec(s)){const y=who(x[1]);if(!y)continue;if(resOpen&&resOpen.s===y){closeResidual(t+.1);if(cur(y)>0){end.r[end.r.length-1].hp=0;setCur(y,0)}}else if(mv)mv.faint.add(y);else if(cur(y)>0){const z=end?.r.filter(q=>q.s===y).pop();if(z){z.hp=0;setCur(y,0)}else{push({t:'faint',s:y},t);setCur(y,0)}}continue}
    if(x=/hit (?:the target )?(\d+) times?/i.exec(s)){if(mv)mv.e.hits=+x[1];continue}
    if(/put in a substitute/.test(n))continue;if(/substitute took/.test(n)){if(mv&&(x=/for (.+?)[!.]*$/i.exec(s))){const y=who(x[1]);if(y)target(mv,y).r='sub'}continue} if(/substitute faded/.test(n)){const y=who(s.replace(/(?:'s|s) substitute.*/i,''));if(mv&&y)target(mv,y).r='nosub';continue}
    if(/ready to help/.test(n)){const y=who(s.replace(/^.*ready to help /i,'').replace(/[!.]+$/,''));if(mv&&y)target(mv,y);continue}
    /* status */
    const ST=[[/^(.+?) was burned/i,'brn'],[/^(.+?) was frozen solid/i,'frz'],[/^(.+?) was badly poisoned/i,'tox'],[/^(.+?) was poisoned/i,'psn'],[/^(.+?) fell asleep/i,'slp'],[/^(.+?) is paraly[sz]ed/i,'par'],[/^(.+?) became confused/i,'confusion']];
    for(const[re,st]of ST)if(x=re.exec(s)){done=true;const y=who(x[1]);if(!y)break;const m=mv&&D.m[id(mv.e.m)];
      if(sw&&sw.e.s===y&&/psn|tox/.test(st)){sw.e.hz.push({c:'Toxic Spikes',st});break}
      if(m){const i=(m.sec||[]).findIndex(q=>q.st===st||q.v===st);if(m.st===st||m.v===st){target(mv,y);break}if(i>=0){(target(mv,y).sec??={})[i]=true;break}}
      const e=st==='confusion'?{t:'vol',s:y,v:st,on:1}:{t:'status',s:y,st};if(mv)mv.after.push(e);else push(e,t);break} if(done)continue;
    if(x=/^(.+?) (?:woke up|thawed out|was cured of|is cured of|snapped out)/i.exec(s)){const y=who(x[1]);if(y){major(t);push(/snapped/.test(n)?{t:'vol',s:y,v:'confusion',on:0}:{t:'status',s:y,st:''},t)}continue}
    if(/ is confused/.test(n))continue; if(/hurt itself in its confusion/.test(n)){notes.push({t,text:'A Pokémon hurt itself in confusion. Add that HP change.'});continue}
    /* stat changes */
    if(x=/^(.+?)(?:'s|s'|s) (.+?) (rose|fell|harshly fell|severely fell)( sharply| drastically| harshly| severely)?[!.]*$/i.exec(s)){ const st=STAT.find(q=>id(x[2]).endsWith(q[0]))?.[1],L=many(x[1]),w=(x[3]+(x[4]||'')).toLowerCase(),amt=(/rose/.test(w)?1:-1)*(/drast|sever/.test(w)?3:/sharp|harsh/.test(w)?2:1);if(!st||!L.length)continue;
      const m=mv&&D.m[id(mv.e.m)];if(m){const all=[m.b,m.sb,...(m.sec||[]).filter(q=>q.p>=100).flatMap(q=>[q.b,q.sb])];const aim=()=>{if(m.q==='S')L.forEach(y=>{if(y!==mv.e.s)target(mv,y)})};if(all.some(b=>b&&b[st])){aim();continue}if(id(m.n)==='partingshot'&&/atk|spa/.test(st)){aim();continue}const i=(m.sec||[]).findIndex(q=>q.b?.[st]||q.sb?.[st]);if(i>=0){L.forEach(y=>{const z=m.sec[i].sb?mv.e.tg[0]:target(mv,y);if(z)(z.sec??={})[i]=true});continue}}
      if(!mv&&st==='atk'&&amt===-1){if(sw&&L[0][1]!==sw.e.s[1]){sw.ab=sw.ab||byEffect(sw.e.s,['intimidate']);continue}}
      if(pops.some(q=>q.item&&/ Seed$/.test(q.item)&&Math.abs(q.t-t)<5))continue;
      if(sw&&st==='spe'&&amt===-1&&L[0]===sw.e.s){sw.e.hz.push({c:'Sticky Web'});continue}
      for(const y of L){const e={t:'boost',s:y,k:st,n:amt};if(mv)mv.after.push(e);else push(e,t)}continue }
    if(/go any (higher|lower)/.test(n))continue;
    /* weather, terrain, field */
    for(const[re,w,...ab]of WX)if(re.test(n)){done=true;if(mv&&D.m[id(mv.e.m)].w)break;const y=sw&&byEffect(sw.e.s,ab);if(y)sw.ab=y;else{const z=slots.find(q=>act[q]!=null&&byEffect(q,ab));push({t:'weather',k:w,by:z||''},t)}break} if(done)continue;
    for(const[re,f,...ab]of TX)if(re.test(n)){done=true;field.clear();field.add(f);if(mv&&D.m[id(mv.e.m)].tr)break;const y=sw&&byEffect(sw.e.s,ab);if(y)sw.ab=y;else push({t:'field',f,on:1},t);break} if(done)continue;
    if(/twisted the dimensions/.test(n))continue;
    const fend=f=>{closeMove(t);closeResidual(t);closeSwitch(t);end??={r:[],t,chk:''};if(!end.r.some(q=>q.k===f.k&&q.f===f.f&&q.c===f.c&&q.p===f.p))end.r.push(f)};
    if(/twisted dimensions returned|dimensions returned/.test(n)){if(!(mv&&D.m[id(mv.e.m)].pw))fend({k:'fend',f:'Trick Room'});continue}
    if(x=/(weirdness|electricity|grass|mist) disappeared/.exec(n)){const f={weirdness:'Psychic Terrain',electricity:'Electric Terrain',grass:'Grassy Terrain',mist:'Misty Terrain'}[x[1]];field.delete(f);fend({k:'fend',f});continue}
    if(/rain stopped|sunlight faded|sandstorm subsided|snow stopped/.test(n)){fend({k:'wend'});continue}
    if(/wore off|petered out/.test(n)){const c=SIDES.find(q=>n.includes(q.toLowerCase()));if(c){fend({k:'send',p:/opposing/.test(n)?'p2':'p1',c});continue}}
    /* damage at the end of the turn, or on the way in */
    const RS=[[/^(.+?) is buffeted by the sandstorm/i,'Sandstorm'],[/^(.+?) (?:is|was) hurt by its burn/i,'Burn'],[/^(.+?) (?:is|was) hurt by (?:its )?poison/i,'Poison'],[/^(.+?)(?:'s|s) health is sapped by leech seed/i,'Leech Seed'],[/^(.+?) (?:is|was) (?:being )?(?:hurt by|salt cured|hurt by its) salt/i,'Salt Cure'],[/^(.+?) is afflicted by the curse/i,'Curse'],[/^(.+?) restored a little hp using its leftovers/i,'Leftovers'],[/^(.+?) (?:is|was) healed by the grassy terrain/i,'Grassy Terrain']];
    for(const[re,c]of RS)if(x=re.exec(s)){done=true;major(t);const y=who(x[1]);if(y)resOpen={s:y,c,t};if(c==='Leftovers'&&y)g[y.slice(0,2)].team[act[y]].item='Leftovers';break} if(done)continue;
    if(x=/pointed stones dug into (.+?)[!.]*$/i.exec(s)||/^(.+?) (?:is|was) hurt by the spikes/i.exec(s)){const c=/stones/i.test(s)?'Stealth Rock':'Spikes';if(sw)sw.e.hz.push({c,hp:null,t});continue}
    if(x=/^(.+?) (?:was|is) hurt by (.+?)(?:'s|s) (rocky helmet|rough skin|iron barbs)/i.exec(s)){const c=[...'Rocky Helmet,Rough Skin,Iron Barbs'.split(',')].find(q=>id(q)===id(x[3]));if(mv){mv.why=c;mv.selfT=t}continue}
    if(x=/^(.+?) (?:hung on using|endured the hit|restored its health using|restored .* using) ?(?:its )?(.*?)[!.]*$/i.exec(s)){const y=who(x[1]),it=x[2]&&lookup(x[2],'i');if(y&&it&&it.n!=='Leftovers'){g[y.slice(0,2)].team[act[y]].item=it.n;if(mv)mv.after.push(it.n==='Sitrus Berry'?null:{t:'item',s:y,n:it.n,on:0});if(mv)mv.after=mv.after.filter(Boolean)}continue}
    if(/perish|made your side stronger|made the opposing|tailwind blew|floated? in the air|scattered|center of attention|began charging|intensif|is ready|getting pumped|turn(ed)? to|trapped|received an encore|fell for the taunt|protected by/.test(n))continue;
    if(M.conf>=72&&/^[A-Z][A-Za-z' .,!-]{9,}[!.]+$/.test(s)&&(s.match(/[a-z]{3,}/g)||[]).length>=3){const L=ev[ev.length-1];if(L)say(L,`Also on screen: "${s}"`);else notes.push({t,text:`Also on screen: "${s}"`})}
  }
  if(!over){major(1e9);if(end)closeTurn(tl.duration||0);const A=E.compile(g);if(A.over)push({t:'win',w:A.over==='p1'?'p2':'p1'},tl.duration||0)}
  /* anything seen between a faint and its replacement belongs to the end of that turn */
  g.notes=notes;g.p1.name=g.p1.name||tl.names.p1||'';g.p2.name=g.p2.name||tl.names.p2||'';
  return g;
}
root.Reader={scan,draft,namesSeen,tidy,like,loadOcr};
})(typeof window==='undefined'?globalThis:window);
if(typeof module!=='undefined')module.exports=globalThis.Reader;

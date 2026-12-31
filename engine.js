/* Battle engine: turns a list of logged events into Showdown battle-log lines.
   No simulation happens here. What the video showed is what gets written. */
(function(root){
const id=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const D={s:{},m:{},i:{},a:{},chart:{},megas:{}};
function load(rows){
  for(const r of rows){ if(r.k==='t'){D.chart=r.chart;continue} D[r.k][id(r.n)]=r; if(r.k==='s'&&r.m)(D.megas[r.b]??=[]).push(r) }
}
const FORMATS={
  gen9championsdraft:{n:'[Gen 9 Champions] Draft',d:0,bring:6},
  gen9champions4v4doublesdraft:{n:'[Gen 9 Champions] 4v4 Doubles Draft',d:1,bring:4},
  gen9championsvgc2026regmb:{n:'[Gen 9 Champions] VGC 2026 Reg M-B',d:1,bring:4},
  gen9championscustomgame:{n:'[Gen 9 Champions] Custom Game',d:0,bring:6},
  gen9championsdoublescustomgame:{n:'[Gen 9 Champions] Doubles Custom Game',d:1,bring:6}
};
const STAT={atk:'Attack',def:'Defense',spa:'Sp. Atk',spd:'Sp. Def',spe:'Speed',accuracy:'Accuracy',evasion:'Evasion'};
const STATUS={brn:'Burn',par:'Paralysis',psn:'Poison',tox:'Bad poison',slp:'Sleep',frz:'Freeze'};
const WEATHER={RainDance:'Rain',SunnyDay:'Sun',Sandstorm:'Sandstorm',Snowscape:'Snow'};
const wkey=w=>({raindance:'RainDance',sunnyday:'SunnyDay',sandstorm:'Sandstorm',snowscape:'Snowscape',snow:'Snowscape'})[id(w)]||w;
const FIELD=['Trick Room','Electric Terrain','Grassy Terrain','Misty Terrain','Psychic Terrain','Gravity','Magic Room','Wonder Room'];
const SIDE={Tailwind:'move: Tailwind','Stealth Rock':'move: Stealth Rock',Spikes:'Spikes','Toxic Spikes':'move: Toxic Spikes','Sticky Web':'move: Sticky Web',Reflect:'Reflect','Light Screen':'move: Light Screen','Aurora Veil':'move: Aurora Veil',Safeguard:'Safeguard',Mist:'Mist'};
const SIDELEN={Tailwind:4,Reflect:5,'Light Screen':5,'Aurora Veil':5,Safeguard:5,Mist:5};
const VOL={confusion:'confusion',substitute:'Substitute',leechseed:'move: Leech Seed',taunt:'move: Taunt',encore:'Encore',disable:'Disable',yawn:'move: Yawn',saltcure:'Salt Cure',torment:'Torment',healblock:'move: Heal Block',throatchop:'Throat Chop',aquaring:'Aqua Ring',ingrain:'move: Ingrain',curse:'Curse',focusenergy:'move: Focus Energy',attract:'Attract',syrupbomb:'Syrup Bomb'};
const VNAME={confusion:'Confusion',substitute:'Substitute',leechseed:'Leech Seed',taunt:'Taunt',encore:'Encore',disable:'Disable',yawn:'Yawn',saltcure:'Salt Cure',torment:'Torment',healblock:'Heal Block',throatchop:'Throat Chop',aquaring:'Aqua Ring',ingrain:'Ingrain',curse:'Curse',focusenergy:'Focus Energy',attract:'Attract',syrupbomb:'Syrup Bomb'};
/* HP change causes: tag, and who gets credit for a KO */
const CAUSE={
  'Leftovers':{t:'[from] item: Leftovers'},'Black Sludge':{t:'[from] item: Black Sludge'},
  'Sitrus Berry':{t:'[from] item: Sitrus Berry',eat:'Sitrus Berry'},
  'Life Orb':{t:'[from] item: Life Orb'},'Recoil':{t:'[from] Recoil'},
  'Rocky Helmet':{t:'[from] item: Rocky Helmet',of:1},'Rough Skin':{t:'[from] ability: Rough Skin',of:1},'Iron Barbs':{t:'[from] ability: Iron Barbs',of:1},
  'Burn':{t:'[from] brn',by:'status'},'Poison':{t:'[from] psn',by:'status'},
  'Sandstorm':{t:'[from] Sandstorm',by:'weather'},
  'Stealth Rock':{t:'[from] Stealth Rock',by:'side'},'Spikes':{t:'[from] Spikes',by:'side'},
  'Leech Seed':{t:'[from] Leech Seed',of:1},'Drain':{t:'[from] drain',of:1},
  'Salt Cure':{t:'[from] Salt Cure',by:'vol'},'Curse':{t:'[from] Curse',by:'vol'},
  'Confusion':{t:'[from] confusion'},'Bad Dreams':{t:'[from] ability: Bad Dreams',of:1},
  'Grassy Terrain':{t:'[from] Grassy Terrain'},
  'Wish':{t:'[from] move: Wish'},'Crash':{t:'[from] highjumpkick'},'Substitute':{t:''},'Belly Drum':{t:''},
  'Protect move (Spiky Shield)':{t:'[from] Spiky Shield',of:1},'Other':{t:''}
};
const WABIL={drizzle:'RainDance',drought:'SunnyDay',sandstream:'Sandstorm',snowwarning:'Snowscape',orichalcumpulse:'SunnyDay'};
const TABIL={electricsurge:'Electric Terrain',grassysurge:'Grassy Terrain',mistysurge:'Misty Terrain',psychicsurge:'Psychic Terrain',hadronengine:'Electric Terrain'};
const NODROP=new Set(['clearbody','whitesmoke','fullmetalbody','hypercutter','innerfocus','owntempo','oblivious','scrappy']);
const HPRE=/^(?:([+-])?\s*(\d+(?:\.\d+)?)\s*%?|(\d+)\s*\/\s*(\d+))$/;
/* "34" = 34% left, "-45" = lost 45, "+6" = gained 6, "81/175" = exact HP */
function hp(txt,cur){
  const m=HPRE.exec(String(txt??'').trim()); if(!m)return null;
  let v; if(m[3]!=null){ if(!+m[4])return null; v=+m[3]/+m[4]*100; if(v>0&&v<1)v=1 } else v=m[1]==='-'?cur-m[2]:m[1]==='+'?cur+ +m[2]:+m[2];
  if(v>100&&!m[1])return null; v=Math.max(0,Math.min(100,v)); return v>0&&v<1?1:Math.round(v);
}
function eff(type,types){let e=0;for(const t of types||[]){const v=D.chart[t]?.[type];if(v===1)e++;else if(v===2)e--;else if(v===3)return null}return e}
function parseTeam(txt){
  const out=[];
  for(const block of String(txt||'').replace(/\r/g,'').split(/\n\s*\n/)){
    const L=block.split('\n').map(s=>s.trim()).filter(Boolean); if(!L.length)continue;
    const full=L.slice(1).some(l=>/^-\s|:/.test(l));
    for(const line of full?[L[0]]:L){
      if(/^={3}/.test(line))continue;
      let [head,item='']=line.replace(/^\d+[.)]\s*/,'').split(/\s@\s/); let g='',nick='';
      head=head.replace(/\s*\((M|F)\)\s*$/,(_,x)=>(g=x,'')).trim();
      const p=/^(.*)\(([^()]+)\)$/.exec(head); if(p&&p[1].trim()&&(D.s[id(p[2])]||find(p[2])&&!find(head))){nick=p[1].trim();head=p[2]}
      const sp=find(head); const mon={sp:sp?sp.n:head.trim(),nick,g,item:item.trim(),ab:'',mv:[],bad:!sp};
      if(sp&&sp.m){const b=D.s[id(sp.b)]; if(sp.m!==1&&!mon.item)mon.item=sp.m; if(b)mon.sp=b.n}
      if(full)for(const l of L.slice(1)){ if(/^Ability:/i.test(l))mon.ab=l.slice(8).trim(); else if(/^-\s/.test(l)){const mv=D.m[id(l.slice(1).split('/')[0])]; if(mv)mon.mv.push(mv.n)} }
      out.push(mon);
    }
  }
  return out;
}
function aim(S,s,mv){const m=S.active?.[s];if(!mv)return'';if(id(mv.n)==='expandingforce'&&S.field?.['Psychic Terrain']&&m&&!(S.types||(()=>[]))(m).includes('Flying')&&id(m.ab)!=='levitate'&&m.item!=='Air Balloon')return'allAdjacentFoes';return mv.g}
function find(name){
  const n=id(name); if(D.s[n])return D.s[n];
  let m=/^mega(.+?)(x|y)?$/.exec(n); if(m&&D.s[m[1]+'mega'+(m[2]||'')])return D.s[m[1]+'mega'+(m[2]||'')];
  // forms in any order and spelling: "Hisuian Goodra", "Goodra Hisui", "Goodra-H", "H-Goodra", "Wash Rotom", "Rotom (Wash)"
  const REG={alolan:'alola',alola:'alola',a:'alola',hisuian:'hisui',hisui:'hisui',h:'hisui',galarian:'galar',galar:'galar',g:'galar',paldean:'paldea',paldea:'paldea',p:'paldea'};
  const w=String(name).toLowerCase().replace(/[’']/g,'').split(/[^a-z0-9]+/).filter(Boolean);
  if(w.length>1)for(let i=0;i<w.length;i++){const rest=w.filter((_,j)=>j!==i).join('');
    for(const f of[REG[w[i]],w[i]])if(f&&(f!==w[i]||w[i].length>1)&&D.s[rest+f])return D.s[rest+f];
    for(const f of[REG[w[i]],w[i]])if(f&&(f!==w[i]||w[i].length>1)&&D.s[f+rest])return D.s[f+rest]
    const o=w.filter((_,j)=>j!==i);if(REG[w[i]]&&o.length>1){const k=o[0]+REG[w[i]]+o.slice(1).join('');if(D.s[k])return D.s[k]}}
  for(const k in REG)if(k.length>1&&n.startsWith(k)&&D.s[n.slice(k.length)+REG[k]])return D.s[n.slice(k.length)+REG[k]];
  for(const k in REG)if(k.length>1&&n.endsWith(k)&&D.s[n.slice(0,-k.length)+REG[k]])return D.s[n.slice(0,-k.length)+REG[k]];
  return null;
}
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const clean=s=>String(s||'').replace(/[|\n\r,\[\]]/g,' ').replace(/\s+/g,' ').trim();

function compile(game,upto=game.events.length){
  const F=FORMATS[game.format]||FORMATS.gen9championsdraft, dbl=!!F.d;
  const S={turn:0,dbl,slots:dbl?['p1a','p1b','p2a','p2b']:['p1a','p2a'],active:{},weather:null,field:{},side:{p1:{},p2:{}},winner:null,
    mons:{p1:[],p2:[]},spans:[],warn:[],pending:null,last:null};
  const names={p1:clean(game.p1.name)||'Player 1',p2:clean(game.p2.name)||'Player 2'};
  if(id(names.p1)===id(names.p2))names.p2+=' 2';
  for(const p of['p1','p2'])S.mons[p]=game[p].team.map((m,i)=>{const s=D.s[id(m.sp)];
    return{p,i,name:clean(m.nick).slice(0,18)||s?.b||m.sp,sp:m.sp,cur:m.sp,g:s?.g||m.g||'',item:m.item,ab:m.ab,hp:100,st:'',fnt:false,boost:{},vol:{},mv:new Set(m.mv),seen:false,k:0,ki:0,dealt:0,took:0,by:null}});
  const out=[]; let e_i=-1; const w=(...a)=>out.push('|'+a.join('|'));
  const T=Math.floor((game.at||0)/1000);
  const mon=s=>S.active[s]; const nm=s=>s+': '+mon(s).name; const det=(m,sp=m.cur)=>`${sp}, L50${m.g&&m.g!=='N'?', '+m.g:''}`;
  const cond=m=>m.fnt||m.hp<=0?'0 fnt':m.hp+'/100'+(m.st?' '+m.st:'');
  const types=m=>m.vol.type?[m.vol.type]:D.s[id(m.cur)]?.t||[];
  const foes=s=>S.slots.filter(x=>x[1]!==s[1]&&mon(x)&&!mon(x).fnt); const allies=s=>S.slots.filter(x=>x[1]===s[1]&&x!==s&&mon(x)&&!mon(x).fnt);
  const warn=t=>S.warn.push({i:e_i,t}); const sideName=p=>`${p}: ${names[p]}`;
  const credit=(victim,by,direct)=>{ if(by&&by.p!==victim.p){direct?by.k++:by.ki++} victim.by=by?by.name:null };
  /* write an HP change; by = who caused it */
  function setHp(s,v,tag,by,direct,heal){
    const m=mon(s),old=m.hp; m.hp=v; if(v<=0){m.hp=0}
    const d=old-v; if(d>0){m.took+=d; if(by&&by.p!==m.p)by.dealt+=d}
    w(heal||d<0?'-heal':'-damage',nm(s),v<=0?'0 fnt':cond(m),...(tag?tag.split('|'):[]));
    if(v<=0)S.toFaint.push([s,by,direct]);
  }
  S.toFaint=[];
  function faints(){ for(const[s,by,dir]of S.toFaint){const m=mon(s); if(!m||m.fnt)continue; m.fnt=true;m.hp=0;m.st='';m.vol={};m.boost={}; w('faint',nm(s)); credit(m,by,dir)} S.toFaint=[];
    for(const p of['p1','p2']){const team=S.mons[p]; const lost=team.filter(m=>m.fnt).length; S['left_'+p]=Math.max(0,Math.min(+game.bring||F.bring,team.length)-lost)} }
  function boost(s,b,tags=[]){ if(!mon(s)||mon(s).fnt||mon(s).hp<=0)return; for(const k in b){const n=b[k]; if(!n)continue; const m=mon(s),o=m.boost[k]||0; const v=Math.max(-6,Math.min(6,o+n)); m.boost[k]=v; w(n>0?'-boost':'-unboost',nm(s),k,Math.abs(v-o),...tags)} }
  function status(s,st,by,tag){ const m=mon(s); if(!m||m.hp<=0)return; if(m.st){warn(`${m.name} already has a status`)} m.st=st;m.stBy=by; w('-status',nm(s),st,...(tag||[])) }
  function vol(s,v,by,extra,tags=[]){ const m=mon(s); if(!m||m.hp<=0||!VOL[v])return; m.vol[v]={by}; w('-start',nm(s),VOL[v],...(extra?[clean(extra)]:[]),...tags) }
  function side(p,c,by){ const x=S.side[p]; if(x[c]&&!/Spikes/.test(c)){warn(`${c} is already up`);} x[c]={n:(x[c]?.n||0)+1,by,at:S.turn}; w('-sidestart',sideName(p),SIDE[c]) }
  function sideEnd(p,c,tags=[]){ delete S.side[p][c]; w('-sideend',sideName(p),SIDE[c],...tags) }
  function weather(k,by,tags=[]){ S.weather=k?{k,by,at:S.turn}:null; w('-weather',k||'none',...tags) }
  function field(f,on,s,tags=[]){ if(on){ if(/Terrain/.test(f))for(const x in S.field)if(/Terrain/.test(x))delete S.field[x]; S.field[f]={at:S.turn}; w('-fieldstart','move: '+f,...tags,...(s?['[of] '+nm(s)]:[])) } else {delete S.field[f]; w('-fieldend','move: '+f)} }
  function ability(s,ab,ev){
    const m=mon(s),a=id(ab); if(!a)return; m.ab=D.a[a]?.n||ab;
    if(WABIL[a]){weather(WABIL[a],m,['[from] ability: '+m.ab,'[of] '+nm(s)]);return}
    if(TABIL[a]){field(TABIL[a],1,s,['[from] ability: '+m.ab]);return}
    if(a==='intimidate'){ w('-ability',nm(s),'Intimidate','boost');
      for(const f of foes(s)){const t=mon(f),ta=id(t.ab); if((ev.skip||[]).includes(f)||NODROP.has(ta)){w('-fail',nm(f),'unboost','Attack',...(NODROP.has(ta)?['[from] ability: '+t.ab,'[of] '+nm(f)]:[]));continue}
        if(ta==='guarddog'){boost(f,{atk:1});continue}
        boost(f,{atk:-1}); if(ta==='defiant'){w('-ability',nm(f),'Defiant','boost');boost(f,{atk:2})} if(ta==='competitive'){w('-ability',nm(f),'Competitive','boost');boost(f,{spa:2})} }
      return}
    w('-ability',nm(s),m.ab);
  }
  function enter(s,i,v,drag,tag){
    const p=s.slice(0,2),old=mon(s),m=S.mons[p][i]; if(!m){warn('That Pokémon is not on the team');return}
    if(m.fnt)warn(`${m.name} already fainted`); if(Object.entries(S.active).some(([x,a])=>a===m&&x!==s))warn(`${m.name} is already on the field`);
    if(old){old.boost={};old.vol={}; if(D.s[id(old.cur)]?.x)old.cur=old.sp}
    m.boost={};m.vol={};m.seen=true; if(v!=null)m.hp=v; S.active[s]=m;
    w(drag?'drag':'switch',nm(s),det(m),cond(m),...(tag?['[from] '+tag]:[]));
  }
  /* preamble */
  if(T)w('t:',T); w('gametype',dbl?'doubles':'singles');
  for(const p of['p1','p2'])w('player',p,names[p],p==='p1'?'1':'2','');
  const bring=Math.min(+game.bring||F.bring,Math.max(1,game.p1.team.length,game.p2.team.length));
  w('gen','9');w('tier',F.n);w('rule','Species Clause: Limit one of each Pokémon');w('clearpoke');
  for(const p of['p1','p2'])for(const m of S.mons[p])w('poke',p,det(m,m.sp),'');
  w('teampreview',bring); out.push('|');
  for(const p of['p1','p2'])w('teamsize',p,Math.min(bring,S.mons[p].length)); w('start');
  w('raw','<div class="infobox">Re-created from a Pokémon Champions recording. Not a battle played on Pokémon Showdown.</div>');
  faints(); let ended=false; S.head=out.length;
  const newTurn=()=>{S.turn++; w('turn',S.turn); out.push('|')};

  for(e_i=0;e_i<upto;e_i++){
    const e=game.events[e_i],from=out.length; S.at_turn=S.turn; let txt=''; try{txt=describe(e)}catch(_){txt='Broken step'}
    try{ run(e) }catch(err){ warn('This step no longer fits the battle: check it or delete it'); S.toFaint=[] }
    S.spans.push({from,to:out.length,txt,turn:S.at_turn,betw:!!S.betw});
  }
  function describe(e){
    const n=s=>mon(s)?.name||'?', d=(a,b)=>b===a?`stays at ${b}%`:b<=0?`${a}% to 0%, faints`:`${a}% to ${b}%`;
    const pn=(s,i)=>S.mons[s.slice(0,2)][i]?.name||'?';
    switch(e.t){
    case'lead':return'Leads: '+['p1','p2'].map(p=>S.slots.filter(s=>s.startsWith(p)&&e.slots[s]!=null&&e.slots[s]!=='').map(s=>pn(s,e.slots[s])).join(' and ')).join(' vs. ');
    case'move':{const R={miss:'missed',protect:'blocked by Protect',immune:'immune',sub:'hit the Substitute',nosub:'broke the Substitute'};
      const t=(e.tg||[]).filter(t=>mon(t.s)).map(t=>(t.r==='miss'?'missed '+n(t.s):n(t.s))+(t.r==='miss'?'':R[t.r]?' '+R[t.r]:t.hp!=null?' '+d(mon(t.s).hp,t.hp)+(t.c?' (crit)':'')+(t.berry?` (${t.berry})`:''):''));
      return`${n(e.s)} used ${e.m}`+(e.fail?', but it failed':e.charge?' (charging)':t.length?': '+t.join('; '):'')+(e.uhp!=null?`. ${n(e.s)} ${d(mon(e.s).hp,e.uhp)}`:'')}
    case'switch':return`${mon(e.s)?n(e.s)+(e.drag?' was dragged out for ':' out, '):''}${pn(e.s,e.i)}${e.drag?'':' in'}`+((e.hz||[]).length?` (${e.hz.map(h=>h.c).join(', ')})`:'')+(e.ab?`, ${e.ab}`:'');
    case'mega':return`${n(e.s)} Mega Evolved into ${e.f}`; case'form':return`${n(e.s)} changed form to ${e.f}`;
    case'cant':return`${n(e.s)} couldn't move (${({par:'paralysis',slp:'asleep',frz:'frozen',flinch:'flinched',recharge:'recharging'})[e.r]||e.r.replace('move: ','')})`;
    case'hp':return`${n(e.s)} ${d(mon(e.s).hp,e.hp)}${e.c&&e.c!=='Other'?` (${e.c})`:''}`;
    case'status':return e.st?`${n(e.s)}: ${STATUS[e.st]}`:`${n(e.s)} cured of its status`;
    case'boost':return`${n(e.s)} ${STAT[e.k]} ${e.n>0?'+':''}${e.n}`; case'clear':return`${n(e.s)} stat changes reset`;
    case'vol':return`${n(e.s)}: ${VNAME[e.v]}${e.on?'':' ended'}`; case'ability':return`${n(e.s)} ability: ${e.a}`;
    case'item':return`${n(e.s)} ${e.on?'revealed':'used up or lost'} ${e.n}`;
    case'weather':return e.k?`${WEATHER[e.k]} started`:'Weather ended'; case'field':return`${e.f} ${e.on?'started':'ended'}`;
    case'side':return`${e.c} ${e.on?'up on':'gone from'} ${names[e.p]}'s side`; case'faint':return`${n(e.s)} fainted`;
    case'raw':return'Custom line: '+e.x; case'win':return e.w==='tie'?'The battle ended in a tie':`${names[e.w]} won${e.ff?' by forfeit':''}`;
    case'end':{const h=(e.r||[]);const c={};const o=h.map(x=>{if(x.k==='hp'){const a=c[x.s]??mon(x.s)?.hp;c[x.s]=x.hp;return`${n(x.s)} ${d(a,x.hp)} (${x.c})`}return x.k==='wend'?'weather ends':x.k==='send'?`${x.c} ends`:x.f+' ends'});return'End of turn'+(o.length?': '+o.join('; '):'')}
    }}
  function run(e){
    const need=s=>{if(!mon(s))throw 0; return mon(s)};
    let done=false;
    switch(e.t){
    case'lead':
      for(const s of S.slots)if(e.slots[s]!=null&&e.slots[s]!=='')enter(s,+e.slots[s]);
      for(const s in e.ab||{})if(e.ab[s]&&mon(s))ability(s,e.ab[s],{});
      newTurn();break;
    case'move':{
      const u=need(e.s),mv=D.m[id(e.m)]; if(!mv)throw 0; if(u.fnt)warn(`${u.name} already fainted`);
      if(e.m!=='Struggle')u.mv.add(mv.n);
      const TG=(e.tg||[]).filter(t=>mon(t.s)); S.types=types; const spread=/allAdjacent|allAdjacentFoes/.test(aim(S,e.s,mv))&&S.dbl&&TG.length>1;
      const self=/^(self|allySide|allyTeam|allies|all|foeSide|scripted)$/.test(mv.g)&&!TG.length;
      const landed=TG.filter(t=>!['miss','protect','immune'].includes(t.r)); const allMiss=TG.length&&TG.every(t=>t.r==='miss');
      const main=self?(mv.g==='foeSide'?foes(e.s)[0]:e.s):(TG[0]?.s||'');
      w('move',nm(e.s),mv.n,main?nm(main):'',...(spread?['[spread] '+landed.map(t=>t.s).join(',')]:[]),...(allMiss?['[miss]']:[]),...(e.fail?['[still]']:[]));
      if(e.fail){w('-fail',nm(e.s));break}
      if(e.charge){w('-prepare',nm(e.s),mv.n);break}
      for(const t of landed)if(t.berry){w('-enditem',nm(t.s),t.berry,'[eat]');w('-enditem',nm(t.s),t.berry,'[weaken]');mon(t.s).item='';mon(t.s).lost=1}
      for(const t of landed){const m=mon(t.s); if(m.fnt)warn(`${m.name} already fainted`);
        if(mv.q!=='S'&&t.r!=='sub'&&t.r!=='nosub'){const f=t.e&&t.e!=='auto'?+t.e:eff(mv.t,types(m)); if(f>0)w('-supereffective',nm(t.s),f); if(f<0)w('-resisted',nm(t.s),-f)} }
      for(const t of landed)if(t.c)w('-crit',nm(t.s));
      for(const t of TG){const m=mon(t.s);
        if(t.r==='miss'){w('-miss',nm(e.s),nm(t.s));continue}
        if(t.r==='protect'){w('-activate',nm(t.s),'move: Protect');continue}
        if(t.r==='immune'){w('-immune',nm(t.s),...(t.ia?['[from] ability: '+t.ia]:[]));continue}
        if(t.r==='sub'){w('-activate',nm(t.s),'move: Substitute','[damage]');continue}
        if(t.r==='nosub'){delete m.vol.substitute;w('-end',nm(t.s),'Substitute');continue}
        if(t.hp!=null){ 
          if(mv.q==='S'&&t.hp>=m.hp)setHp(t.s,t.hp,'',u,true,true);
          else{ if(t.hp>m.hp)warn(`${m.name} gained HP from ${mv.n}`); setHp(t.s,t.hp,'',u,true)} }
      }
      for(const t of landed)if(e.hits>1||mv.mh&&e.hits)w('-hitcount',nm(t.s),e.hits);
      const hit=landed.length||self||!TG.length;
      /* move effects */
      if(hit&&!e.noeff){
        if(mv.w)weather(wkey(mv.w),u); if(mv.tr){field(D.m[mv.tr]?.n,1,e.s)}
        if(mv.pw){const f=D.m[id(mv.pw)]?.n; if(S.field[f])field(f,0);else field(f,1,e.s)}
        if(mv.sc){const c=Object.keys(SIDE).find(k=>id(k)===id(mv.sc)); const p=mv.g==='foeSide'?(e.s[1]==='1'?'p2':'p1'):e.s.slice(0,2); if(c)side(p,c,u);else if(/guard|craftyshield/.test(id(mv.sc)))w('-singleturn',nm(e.s),mv.n)}
        if(mv.pr&&!mv.sc)w('-singleturn',nm(e.s),mv.n==='Endure'?'move: Endure':'Protect');
        if(mv.v==='followme'||mv.v==='ragepowder')w('-singleturn',nm(e.s),'move: '+mv.n);
        if(mv.v==='helpinghand'&&TG[0])w('-singleturn',nm(TG[0].s),'Helping Hand','[of] '+nm(e.s));
        if(id(mv.n)==='perishsong'){for(const s of S.slots)if(mon(s)&&!mon(s).fnt&&!mon(s).vol.perish){mon(s).vol.perish={n:4,by:u};w('-start',nm(s),'perish3','[silent]')} w('-fieldactivate','move: Perish Song')}
        if(id(mv.n)==='haze'){for(const s of S.slots)if(mon(s))mon(s).boost={};w('-clearallboost')}
        if(id(mv.n)==='bellydrum'){ if(e.uhp!=null){setHp(e.s,e.uhp,'',null);done=true} u.boost.atk=6;w('-setboost',nm(e.s),'atk','6','[from] move: Belly Drum') }
        if(/^(defog|rapidspin|mortalspin|tidyup)$/.test(id(mv.n))){const own=e.s.slice(0,2),both=/defog|tidyup/.test(id(mv.n)); for(const p of both?['p1','p2']:[own])for(const c of['Stealth Rock','Spikes','Toxic Spikes','Sticky Web',...(id(mv.n)==='defog'&&p!==own?['Reflect','Light Screen','Aurora Veil','Safeguard','Mist']:[])])if(S.side[p][c])sideEnd(p,c,['[from] move: '+mv.n,'[of] '+nm(e.s)])}
        if(id(mv.n)==='brickbreak'||id(mv.n)==='psychicfangs')for(const c of['Reflect','Light Screen','Aurora Veil'])if(TG[0]&&S.side[TG[0].s.slice(0,2)][c])sideEnd(TG[0].s.slice(0,2),c);
        if(self){ if(mv.b)boost(e.s,mv.b); if(mv.v&&VOL[mv.v]&&mv.g==='self')if(mv.v!=='substitute')vol(e.s,mv.v,u) }
        for(const t of landed){ if(t.r==='sub'||t.r==='nosub')continue;
          if(mv.b)boost(t.s,mv.b); if(mv.st)status(t.s,mv.st,u); if(mv.v&&VOL[mv.v])vol(t.s,mv.v,u,mv.v==='disable'?t.x:'');
          (mv.sec||[]).forEach((x,k)=>{ if(x.p>=100?(t.sec||{})[k]!==false:(t.sec||{})[k]){ if(x.b)boost(t.s,x.b); if(x.st)status(t.s,x.st,u); if(x.v&&VOL[x.v])vol(t.s,x.v,u) } }) }
        if(mv.sb)boost(e.s,mv.sb);
        (mv.sec||[]).forEach((x,k)=>{ if(x.sb&&(x.p>=100?landed.length:landed.some(t=>(t.sec||{})[k])))boost(e.s,x.sb) });
        if(id(mv.n)==='partingshot')for(const t of landed)boost(t.s,{atk:-1,spa:-1});
        if(id(mv.n)==='knockoff')for(const t of landed)if(t.knock){mon(t.s).item='';mon(t.s).lost=1;w('-enditem',nm(t.s),t.knock,'[from] move: Knock Off','[of] '+nm(e.s))}
      }
      if(e.uhp!=null&&!done){ const why=e.why||(mv.dr?'Drain':mv.rc?'Recoil':mv.hl||e.uhp>u.hp?'':id(mv.n)==='substitute'?'Substitute':'Recoil');
        const c=CAUSE[why]||{t:''}; const o=c.of&&TG[0]?TG[0].s:null; setHp(e.s,e.uhp,c.t+(o?'|[of] '+nm(o):''),o&&why!=='Drain'?mon(o):null) }
      if(id(mv.n)==='substitute'&&!e.noeff)vol(e.s,'substitute',u);
      if(mv.sd&&hit&&!e.noeff){S.toFaint.push([e.s,null,false]);u.hp=0}
      faints(); if(mv.ss&&hit&&!u.fnt)S.pivot={s:e.s,m:mv.n}; else S.pivot=null; if(mv.fs&&landed[0]&&!mon(landed[0].s).fnt)S.drag=landed[0].s;
      break}
    case'switch':{
      const piv=S.pivot&&S.pivot.s===e.s?S.pivot.m:''; const old=mon(e.s); if(old&&!old.fnt&&e.out!=null)old.hp=e.out; else if(old&&!old.fnt&&id(old.ab)==='regenerator')old.hp=Math.min(100,old.hp+33);
      enter(e.s,+e.i,e.hp,e.drag,piv);S.pivot=null;S.drag=null; const p=e.s.slice(0,2),m=mon(e.s);
      for(const h of e.hz||[]){ if(h.c==='Toxic Spikes'){status(e.s,h.st||'psn',S.side[p][h.c]?.by);continue} if(h.c==='Sticky Web'){w('-activate',nm(e.s),'move: Sticky Web');boost(e.s,{spe:-1});continue}
        setHp(e.s,h.hp,CAUSE[h.c].t,S.side[p][h.c]?.by,false) }
      faints(); if(e.ab&&!m.fnt)ability(e.s,e.ab,e);break}
    case'mega':{const m=need(e.s),f=D.s[id(e.f)]; if(!f)throw 0; const it=f.m&&f.m!==1?f.m:''; m.cur=f.n; if(it)m.item=it; m.ab=f.a[0]||m.ab;
      w('detailschange',nm(e.s),det(m));w('-mega',nm(e.s),m.sp,it); if(WABIL[id(m.ab)]||TABIL[id(m.ab)]||id(m.ab)==='intimidate')ability(e.s,m.ab,e);break}
    case'form':{const m=need(e.s),f=D.s[id(e.f)]; if(!f)throw 0; m.cur=f.n; w('-formechange',nm(e.s),f.n,'');break}
    case'cant':need(e.s);w('cant',nm(e.s),e.r,...(e.m&&/Taunt|Disable|Throat Chop/.test(e.r)?[e.m]:[]));break;
    case'hp':{const m=need(e.s),c=CAUSE[e.c]||CAUSE.Other; const of=c.of&&e.of&&mon(e.of)?mon(e.of):null;
      const by=of||(c.by==='status'?m.stBy:c.by==='weather'?S.weather?.by:c.by==='side'?S.side[m.p][e.c]?.by:c.by==='vol'?m.vol[id(e.c)]?.by:null)||null;
      if(c.eat){w('-enditem',nm(e.s),c.eat,'[eat]');m.item='';m.lost=1}
      setHp(e.s,e.hp,c.t+(of?'|[of] '+nm(e.of):''),by,false);faints();break}
    case'status':need(e.s);if(e.st)status(e.s,e.st,e.by&&mon(e.by)?mon(e.by):null,e.why?['[from] '+e.why,...(e.by&&mon(e.by)?['[of] '+nm(e.by)]:[])]:null);else{const m=mon(e.s);w('-curestatus',nm(e.s),m.st||'slp','[msg]');m.st=''}break;
    case'boost':need(e.s);boost(e.s,{[e.k]:e.n});break;
    case'clear':need(e.s);mon(e.s).boost={};w('-clearboost',nm(e.s));break;
    case'vol':need(e.s);if(e.on)vol(e.s,e.v,e.by&&mon(e.by)?mon(e.by):null,e.x);else{delete mon(e.s).vol[e.v];w('-end',nm(e.s),VOL[e.v])}break;
    case'ability':need(e.s);ability(e.s,e.a,e);break;
    case'item':{const m=need(e.s);if(e.on){m.item=e.n;w('-item',nm(e.s),e.n)}else{m.item='';m.lost=1;w('-enditem',nm(e.s),e.n,...(/Berry/.test(e.n)?['[eat]']:[]));const sd=/^(Electric|Grassy|Misty|Psychic) Seed$/.exec(e.n);if(sd)boost(e.s,{[/E|G/.test(sd[1][0])?'def':'spd']:1},['[from] item: '+e.n])}break}
    case'weather':weather(e.k||null,e.by&&mon(e.by)?mon(e.by):null);break;
    case'field':field(e.f,e.on);break;
    case'side':if(e.on)side(e.p,e.c,e.by&&mon(e.by)?mon(e.by):null);else sideEnd(e.p,e.c);break;
    case'faint':need(e.s);S.toFaint.push([e.s,null,false]);faints();break;
    case'raw':for(const l of String(e.x).split('\n')){const x=l.trim();if(x)out.push(x[0]==='|'?x:'|'+x)}break;
    case'end':{
      out.push('|'); const has=(k)=>(e.r||[]).filter(x=>x.k===k);
      if(S.weather&&!has('wend').length)w('-weather',S.weather.k,'[upkeep]'); if(has('wend').length)weather(null);
      for(const x of has('hp')){const m=mon(x.s);if(!m||m.fnt||m.hp<=0)continue;const c=CAUSE[x.c]||CAUSE.Other;const of=x.of&&mon(x.of);
        const by=of||(c.by==='status'?m.stBy:c.by==='weather'?S.weather?.by:c.by==='vol'?m.vol[id(x.c)]?.by:null)||null; setHp(x.s,x.hp,c.t+(of?'|[of] '+nm(x.of):''),by,false);faints()}
      for(const s of S.slots){const m=mon(s),q=m?.vol.perish;if(!q||m.fnt)continue;q.n--;w('-start',nm(s),'perish'+q.n);if(q.n<=0){S.toFaint.push([s,q.by,false])}} faints();
      for(const x of has('send'))if(S.side[x.p][x.c])sideEnd(x.p,x.c); for(const x of has('fend'))if(S.field[x.f])field(x.f,0);
      w('upkeep');S.betw=true;S.pivot=null;break}
    case'win':out.push('|');if(e.ff)w('-message',names[e.w==='p1'?'p2':'p1']+' forfeited.');S.winner=e.w;w(e.w==='tie'?'tie':'win',...(e.w==='tie'?[]:[names[e.w]]));break;
    }
    /* a new turn starts once every fainted slot has been refilled */
    if(e.t==='end'||S.betw){ if(!S.winner&&S.left_p1>0&&S.left_p2>0&&!holes().length){S.betw=false;newTurn()} }
  }
  function holes(){const r=[];for(const p of['p1','p2']){const act=S.slots.filter(s=>s.startsWith(p)); const live=S.mons[p].filter(m=>!m.fnt&&!act.some(s=>mon(s)===m)).length; const room=Math.max(0,S['left_'+p]-act.filter(s=>mon(s)&&!mon(s).fnt).length);
    let n=Math.min(live,room); for(const s of act)if(mon(s)?.fnt&&n-->0)r.push(s)} return r}
  S.holes=S.turn?holes():[]; S.names=names; S.out=out; S.format=F; S.log=out.join('\n');
  S.over=['p1','p2'].find(p=>S.turn&&S['left_'+p]===0)||null; S.types=types; S.brought={p1:S.mons.p1.filter(m=>m.seen).length,p2:S.mons.p2.filter(m=>m.seen).length};
  for(const p of['p1','p2'])if(S.brought[p]>bring)S.warn.push({i:-1,t:`${names[p]} has used ${S.brought[p]} Pokémon, but the format brings ${bring}`});
  return S;
}
/* what probably happens at the end of this turn; every value stays editable */
function residuals(S){
  const r=[],g=(m,f)=>Math.min(100,Math.round(m.hp+f)),l=(m,f)=>Math.max(0,Math.round(m.hp-f)); const cur={};
  const add=(s,c,d,of)=>{const m=S.active[s]; if(cur[s]===undefined)cur[s]=m.hp; if(cur[s]<=0||(d>0&&cur[s]>=100))return; cur[s]=Math.max(0,Math.min(100,cur[s]+d)); r.push({k:'hp',s,c,of,hp:cur[s]>0?Math.max(1,Math.round(cur[s])):0,on:true})};
  const live=S.slots.filter(s=>S.active[s]&&!S.active[s].fnt);
  if(S.weather){const age=S.turn-S.weather.at+1; const ends=age>=5; r.push({k:'wend',l:WEATHER[S.weather.k]+' ends',on:ends&&age!==5?true:ends,age}); if(S.weather.k==='Sandstorm'&&!ends)for(const s of live){const m=S.active[s];if(!S.types(m).some(t=>/Rock|Ground|Steel/.test(t))&&!/^(sandveil|sandrush|sandforce|overcoat|magicguard)$/.test(id(m.ab))&&m.item!=='Safety Goggles')add(s,'Sandstorm',-6.25)}}
  for(const s of live){const m=S.active[s]; if(S.field['Grassy Terrain']&&!S.types(m).includes('Flying')&&id(m.ab)!=='levitate')add(s,'Grassy Terrain',6.25); if(m.item==='Leftovers')add(s,'Leftovers',6.25)}
  for(const s of live){const m=S.active[s],mg=id(m.ab)==='magicguard';
    if(m.vol.leechseed&&!mg){const b=m.vol.leechseed.by;const of=S.slots.find(x=>S.active[x]===b)||S.slots.find(x=>x[1]!==s[1]&&live.includes(x)); add(s,'Leech Seed',-12.5,of)}
    if(m.st==='brn'&&!mg)add(s,'Burn',-6.25); if((m.st==='psn'||m.st==='tox')&&!mg&&id(m.ab)!=='poisonheal')add(s,'Poison',-12.5);
    if(m.vol.saltcure&&!mg)add(s,'Salt Cure',S.types(m).some(t=>/Water|Steel/.test(t))?-12.5:-6.25); if(m.vol.curse&&!mg)add(s,'Curse',-25)}
  for(const p of['p1','p2'])for(const c in S.side[p])if(SIDELEN[c]){const age=S.turn-S.side[p][c].at+1; r.push({k:'send',p,c,l:`${S.names[p]}'s ${c} ends`,on:age>=SIDELEN[c],age})}
  for(const f in S.field){const age=S.turn-S.field[f].at+1; r.push({k:'fend',f,l:f+' ends',on:age>=5,age})}
  return r;
}
function hazards(S,s,i){
  const p=s.slice(0,2),m=S.mons[p][i],r=[]; if(!m)return r; const ty=D.s[id(m.cur)]?.t||[],air=ty.includes('Flying')||id(m.ab)==='levitate'; let h=m.hp; const x=S.side[p];
  if(m.item==='Heavy-Duty Boots'||id(m.ab)==='magicguard')return r;
  if(x['Stealth Rock']){const e=eff('Rock',ty)||0;h=Math.max(0,h-12.5*2**e);r.push({c:'Stealth Rock',hp:Math.round(h),on:true})}
  if(x.Spikes&&!air){h=Math.max(0,h-[0,12.5,16.67,25][Math.min(3,x.Spikes.n)]);r.push({c:'Spikes',hp:Math.round(h),on:true})}
  if(x['Toxic Spikes']&&!air&&!m.st&&!ty.includes('Steel')&&!ty.includes('Poison'))r.push({c:'Toxic Spikes',st:x['Toxic Spikes'].n>1?'tox':'psn',on:true});
  if(x['Sticky Web']&&!air)r.push({c:'Sticky Web',on:true}); return r;
}
const STYLE="html,body {font-family:Verdana, sans-serif;font-size:10pt;margin:0;padding:0;}body{padding:12px 0;} .battle-log {font-family:Verdana, sans-serif;font-size:10pt;} .battle-log-inline {border:1px solid #AAAAAA;background:#EEF2F5;color:black;max-width:640px;margin:0 auto 80px;padding-bottom:5px;} .battle-log .inner {padding:4px 8px 0px 8px;} .battle-log h2 {margin:0.5em -8px;padding:4px 8px;border:1px solid #AAAAAA;background:#E0E7EA;border-left:0;border-right:0;font-family:Verdana, sans-serif;font-size:13pt;} .subtle {color:#3A4A66;} .infobox {border:1px solid #6688AA;padding:2px 4px;}";
/* same file layout as Showdown's own "Download replay" button */
function replayFile(game,S,readable=''){
  const {p1,p2}=S.names,t=esc(S.format.n),u=n=>`<a href="http://pokemonshowdown.com/users/${id(n)}" class="subtle" target="_blank">${esc(n)}</a>`;
  return `<!DOCTYPE html>\n<meta charset="utf-8" />\n<!-- version 1 -->\n<title>${t} replay: ${esc(p1)} vs. ${esc(p2)}</title>\n<style>\n${STYLE}\n</style>\n<div class="wrapper replay-wrapper" style="max-width:1180px;margin:0 auto">\n<input type="hidden" name="replayid" value="${replayId(game)}" />\n<div class="battle"></div><div class="battle-log"></div><div class="replay-controls"></div><div class="replay-controls-2"></div>\n<h1 style="font-weight:normal;text-align:center"><strong>${t}</strong><br />${esc(p1)} vs. ${esc(p2)}</h1>\n<script type="text/plain" class="battle-log-data">${S.log.replace(/<\/?script/gi,'').replace(/\//g,'\\/')}</script>\n</div>\n<div class="battle-log battle-log-inline"><div class="inner">${readable}</div></div>\n</div>\n<script>\nlet daily = Math.floor(Date.now()/1000/60/60/24);document.write('<script src="https://play.pokemonshowdown.com/js/replay-embed.js?version'+daily+'"></'+'script>');\n</script>\n`;
}
const replayId=g=>`championslogger-${g.format}-${Math.floor((g.at||0)/1000)}`;
root.Engine={id,D,load,FORMATS,STAT,STATUS,WEATHER,FIELD,SIDE,VNAME,CAUSE,hp,eff,parseTeam,find,aim,compile,residuals,hazards,replayFile,replayId,esc};
})(typeof window==='undefined'?globalThis:window);
if(typeof module!=='undefined')module.exports=globalThis.Engine;

{
const $=s=>document.querySelector(s), app=$('#app'), dlg=$('#dlg');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const shuffle=a=>{a=[...a];for(let i=a.length;i-->1;){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const store={get(k,d){try{return JSON.parse(localStorage.getItem('navidad-'+k))??d}catch{return d}},set(k,v){try{localStorage.setItem('navidad-'+k,JSON.stringify(v))}catch{}}};

/* ---------- estado ---------- */
let S={done:{},teams:{},cnt:{},win:{},...store.get('cena',{})}, mine=store.get('juegos2',{}), opt=store.get('opt',{son:true,voz:true});
/* S.win[juego]={k:[equipos o personas marcados],w:[personas que suman un punto],n:'equipo rojo'}; S.done[juego]={w,n}; S.teams[juego]=[[personas],…]; S.cnt[juego]={rojo:2} */
const FUERA=['impostor','adorno','pie'];
const COL=['rojo','verde','dorado'], ALL=Object.keys(GENTE);
const names=a=>a.map(x=>GENTE[x]).join(' y ').replace(/ y (?=.* y )/g,', ');
const games=()=>{
  const all=BASE.map(b=>({...b,...mine[b.id]}));
  for(const id in mine) if(!FUERA.includes(id)&&!BASE.some(b=>b.id===id)) all.push({...mine[id],id});
  return all.filter(g=>!g.oculto&&g.nombre);
};
const has=id=>id in S.done;
const pending=()=>games().filter(g=>!has(g.id));
/* juegos que ya no están en la ruleta: si se jugaron, sus puntos siguen contando */
const points=w=>[...games(),...FUERA.map(id=>({id}))].filter(g=>(S.win[g.id]||S.done[g.id])?.w?.includes(w)).length;
const turn=()=>ALL[games().filter(g=>has(g.id)).length%ALL.length];

/* guardado compartido entre teléfonos; localStorage es la copia local */
let db=null, readyDone=false, readyGames=false, dirtyDone=false, writing=0, chain=Promise.resolve();
const dirtyGames=new Set(), copy=x=>JSON.parse(JSON.stringify(x));
/* los equipos son listas dentro de listas: se guardan como texto */
const pack=()=>({done:copy(S.done),teams:JSON.stringify(S.teams),cnt:copy(S.cnt),win:copy(S.win)});
const unpack=d=>({done:copy(d.done||{}),teams:JSON.parse(d.teams||'{}'),cnt:copy(d.cnt||{}),win:copy(d.win||{})});
const push=(path,val)=>{writing++;chain=chain.then(()=>db.doc(path).set(val)).catch(()=>toast('Sin conexión: por ahora se guarda solo en este teléfono.')).finally(()=>writing--)};
let queued=0;
function saveDone(){store.set('cena',S);dirtyDone=true;if(readyDone){clearTimeout(queued);queued=setTimeout(()=>{queued=0;push('partida/cena',pack())},350)}}
function saveGame(id){store.set('juegos2',mine);dirtyGames.add(id);if(readyGames)push('juegos/'+id,mine[id])}
async function connect(){
  try{db=await window.claude?.use?.('db')}catch{}
  if(!db)return;
  db.doc('partida/cena').onSnapshot(s=>{
    if(s.metadata?.fromCache||writing||queued)return;
    const first=!readyDone;readyDone=true;
    if(first&&(dirtyDone||(!s.exists&&Object.keys(S.done).length)))return push('partida/cena',pack());
    S=s.exists?unpack(s.data()):{done:{},teams:{},cnt:{},win:{}};store.set('cena',S);refresh();
  },()=>{});
  db.collection('juegos').onSnapshot(s=>{
    if(s.metadata?.fromCache||writing)return;
    const first=!readyGames, got={};readyGames=true;
    s.docs.forEach(d=>{got[d.id]={...d.data()}});
    if(first)for(const id in mine)if(dirtyGames.has(id)||!(id in got)){got[id]=mine[id];push('juegos/'+id,mine[id])}
    mine=got;store.set('juegos2',mine);refresh();
  },()=>{});
}
/* un cambio llegado de otro teléfono no interrumpe un juego en marcha */
function refresh(){const v=view();if(v==='')home();else if($('.win')){paintTeams(v);paintWin(v)}}

/* ---------- sonidos ---------- */
let ac=null, music=null;
function audio(){
  if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;ac=new C()}
  if(ac.state!=='running')ac.resume().catch(()=>{});
  return ac;
}
function note(f,at,len,type='sine',vol=.2,out){
  const c=audio();if(!c)return;
  const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+at;
  o.type=type;o.frequency.setValueAtTime(f,t);
  g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+len);
  o.connect(g).connect(out||c.destination);o.start(t);o.stop(t+len+.03);return o;
}
const hz=m=>440*2**((m-69)/12);
const bell=(m,at,len=.9,vol=.16,out)=>{note(hz(m),at,len,'sine',vol,out);note(hz(m)*2.76,at,len*.4,'sine',vol*.3,out)};
const SFX={
  tap(){note(880,0,.09,'triangle',.18)},
  tick(){note(1500,0,.035,'square',.05)},
  back(){note(620,0,.1,'triangle',.16);note(440,.07,.13,'triangle',.16)},
  open(){[72,76,79].forEach((m,i)=>bell(m,i*.07,.5))},
  win(){[67,72,76,79,84].forEach((m,i)=>bell(m,i*.11,1.1,.18))},
  done(){for(let i=0;i<7;i++)bell(91+(i%2)*5,i*.08,.35,.09);[72,76,79,84].forEach(m=>bell(m,.6,1.6,.11))},
  point(){bell(79,0,.4);bell(84,.1,.6)},
  beep(){note(700,0,.12,'square',.07)},
  end(){[0,.22,.44].forEach(t=>note(330,t,.2,'sawtooth',.12))},
  card(){[84,79,88].forEach((m,i)=>bell(m,i*.05,.3,.1))}
};
const sfx=n=>{if(opt.son)SFX[n]()};
const TUNES=[
 ['Jingle Bells (Navidad, Navidad)',.27,'64 1 64 1 64 2 64 1 64 1 64 2 64 1 67 1 60 1.5 62 .5 64 4 65 1 65 1 65 1.5 65 .5 65 1 64 1 64 1 64 .5 64 .5 64 1 62 1 62 1 64 1 62 2 67 2'],
 ['Noche de paz',.42,'67 1.5 69 .5 67 1 64 3 67 1.5 69 .5 67 1 64 3 74 2 74 1 71 3 72 2 72 1 67 3'],
 ['Deck the Halls (Ya llegó la Navidad)',.29,'67 1.5 65 .5 64 1 62 1 60 1 62 1 64 1 60 1 62 .5 64 .5 65 .5 62 .5 64 1.5 62 .5 60 1 59 1 60 2'],
 ['We Wish You a Merry Christmas',.32,'67 1 72 1 72 .5 74 .5 72 .5 71 .5 69 1 69 1 69 1 74 1 74 .5 76 .5 74 .5 72 .5 71 1 67 1 67 1 76 1 76 .5 77 .5 76 .5 74 .5 72 1 69 1 67 .5 67 .5 69 1 74 1 71 1 72 2'],
 ['Al mundo paz (Joy to the World)',.38,'72 1 71 .75 69 .25 67 1.5 65 .5 64 1 62 1 60 1.5 67 .5 69 1.5 69 .5 71 1.5 71 .5 72 3'],
 ['Adeste fideles',.36,'60 1 60 2 55 1 60 1 62 2 55 2 64 1 62 1 64 1 65 1 64 2 62 2']
].map(([nombre,beat,s])=>({nombre,beat,n:s.split(' ').map(Number)}));
/* toca una melodía; devuelve cuánto dura en segundos */
function play(tunes){
  hush();const c=audio();if(!c)return 0;
  const g=c.createGain();g.connect(c.destination);music=g;let t=.05;
  for(const u of tunes){for(let i=0;i<u.n.length;i+=2){const d=u.n[i+1]*u.beat;bell(u.n[i]+12,t,Math.max(.35,d*1.3),.17,g);note(hz(u.n[i]-12),t,d,'triangle',.08,g);t+=d}t+=.15}
  return t;
}
function hush(){if(music){music.disconnect();music=null}}

/* ---------- asistente de voz ---------- */
let tts=null, said=0, primed=false;
const synth=window.speechSynthesis;
Promise.resolve(window.claude?.use?.('tts')).then(t=>{tts=t||null},()=>{});
/* nombres de las voces en español de iPhone, Mac, Windows y Edge */
const FEM=/paulina|m[oó]nica|ang[eé]lica|soledad|isabela|marisol|francisca|jimena|sabina|helena|laura|elvira|dalia|elena|abril|catalina|camila|salom[eé]|valentina|paloma|luc[ií]a|carmen|conchita|lupe|pen[eé]lope|\bmia\b|esperanza|marcela|\bflo\b|sandy|shelley|female|mujer|femenin/i;
const MAS=/jorge|juan|diego|carlos|pablo|ra[uú]l|[aá]lvaro|tom[aá]s|eddy|reed|rocko|grandpa|enrique|miguel|andr[eé]s|gonzalo|alonso|\bmale\b|hombre/i;
const score=v=>(FEM.test(v.name)?4:MAS.test(v.name)?0:/google/i.test(v.name)?3:2)+(/AR/.test(v.lang)?.5:/MX|US|419/.test(v.lang)?.3:0);
const esVoices=()=>(synth?.getVoices()||[]).filter(v=>/^es/i.test(v.lang)&&score(v)>=1).sort((a,b)=>score(b)-score(a));
const CLAUDE=['airy','glassy','buttery','rounded'];
/* 't:airy' es una voz de Claude; 'l:Nombre' es una voz del teléfono */
function voice(){
  const L=esVoices();
  if(opt.v?.startsWith('l:')&&L.some(v=>'l:'+v.name===opt.v))return opt.v;
  if(opt.v?.startsWith('t:')&&tts)return opt.v;
  return L[0]&&(score(L[0])>=3||!tts)?'l:'+L[0].name:tts?'t:airy':'l:';
}
/* velocidad elegida en la barra: 1 es normal, de 0,5 a 2 */
const speed=()=>Math.min(2,Math.max(.5,+opt.vel||1));
const bar=()=>`<div class="vel"><label for="vel">Velocidad de la voz <output id="velo"></output></label><input id="vel" type="range" min="0.5" max="2" step="0.1" value="${speed()}"><div aria-hidden="true"><span>Más lenta</span><span>Más rápida</span></div></div>`;
function bindBar(root,after){
  const i=root.querySelector('#vel'),o=root.querySelector('#velo'),show=()=>{o.value=speed().toLocaleString('es-AR')+'x';i.setAttribute('aria-valuetext',o.value)};show();
  i.oninput=()=>{opt.vel=+i.value;store.set('opt',opt);show();sfx('tick')};i.onchange=()=>after?.();
}
function local(text,rate,name){return new Promise(r=>{
  if(!synth)return r(false);
  const u=new SpeechSynthesisUtterance(text),v=esVoices().find(v=>v.name===name)||esVoices()[0];
  u.lang=v?.lang||'es-MX';if(v)u.voice=v;u.rate=rate;u.pitch=v&&FEM.test(v.name)?1.05:1.3;
  let began=false;const end=ok=>{clearTimeout(t);clearTimeout(s);r(ok)};
  const t=setTimeout(()=>end(true),2500+text.length*95/Math.min(1,rate)),s=setTimeout(()=>{if(!began&&!synth.speaking){synth.cancel();end(false)}},1800);
  u.onstart=()=>{began=true};u.onend=()=>end(true);u.onerror=()=>end(false);
  synth.cancel();synth.speak(u);local.keep=u;
})}
async function say(text,rate=1){
  const id=++said;
  if(!opt.voz){await wait(900+text.length*45);return}
  const v=voice(),mine=()=>id===said;rate=Math.min(2,Math.max(.5,rate*speed()));
  if(v[0]==='l'&&await local(text,rate,v.slice(2)))return;
  if(!mine())return;
  if(tts){
    try{await tts.speak(text,{language:'es',rate:Math.min(1.5,Math.max(.7,rate)),voice:v[0]==='t'?v.slice(2):'airy'});return}
    catch(e){if(!mine()||/stop/.test(e?.code||''))return;if(e?.code==='not_granted')tts=null}
  }
  const ok=v[0]==='t'&&await local(text,rate);
  if(!ok&&mine()){if(!say.told){say.told=1;toast('Este teléfono no pudo hablar. Las frases aparecen en pantalla.')}await wait(900+text.length*45)}
}
function chooseVoice(){
  sfx('tap');
  const L=[...esVoices().slice(0,8).map(v=>['l:'+v.name,v.name.replace(/Microsoft |Google /,'').replace(/ -.*/,'')]),...(tts?CLAUDE.map((c,i)=>['t:'+c,'Voz de Claude '+(i+1)]):[])];
  dlg.innerHTML=`<h2>Elegir la voz</h2><p>${L.length?'Tocá una para escucharla. Queda guardada en este teléfono.':'Este teléfono no tiene voces en español.'}</p><div class="voices">${L.map(([k,n])=>`<button data-v="${esc(k)}" aria-pressed="${k===voice()}">${esc(n)}</button>`).join('')}</div>${bar()}<button class="gold wide" id="vx">Listo</button>`;
  bindBar(dlg,()=>say('Así de rápido hablo ahora.'));dlg.showModal();$('#vx').onclick=()=>{quiet();sfx('tap');dlg.close()};
  dlg.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>{opt.v=b.dataset.v;opt.voz=true;store.set('opt',opt);$('#t-voz')?.setAttribute('aria-pressed',true);
    dlg.querySelectorAll('[data-v]').forEach(x=>x.setAttribute('aria-pressed',x===b));say('¡Hola! Soy la voz de los juegos de Navidad.')});
}
function quiet(){said++;try{tts?.stop?.()}catch{}synth?.cancel()}
addEventListener('pointerdown',()=>{
  audio();
  if(!primed&&synth){primed=true;const u=new SpeechSynthesisUtterance(' ');u.volume=0;synth.speak(u)}
},true);

/* ---------- dibujos ---------- */
/* colores del traje; foto: ancho/alto; gorro: altura del borde, corrimiento y giro */
const LOOK={
 daniel:['#a3161c','#7a0f14','#5c6b3c',248/360,34,0,2],clari:['#5c6b3c','#3b402c','#a3161c',287/360,34,1,0],juli:['#cfa75a','#a07c38','#a3161c',270/360,31,0,4],
 marita:['#a3161c','#7a0f14','#cfa75a',305/360,30,0,9],cata:['#5c6b3c','#3b402c','#cfa75a',350/360,29,0,2],dana:['#cfa75a','#a07c38','#5c6b3c',354/360,33,1,0]};
/* duende de cabeza grande, recortada de la foto de cada persona en cabezas/ */
const elf=w=>{
  const [a,s,b,q,hy,hx,rot]=LOOK[w],collar=a==='#cfa75a'?'#a3161c':'#cfa75a',W=84*q,x=50-W/2,k=(W+7)/70;
  return `<svg class="elf" viewBox="0 -7 100 137" aria-hidden="true">
  <path d="M29 130q1-30 21-30t21 30z" fill="${a}"/><path d="M50 100q20 0 21 30H57q2-18-7-30z" fill="${s}"/>
  <path d="M${x+8} 74Q${x-7} 68 ${x-8} 54q10 1 17 9zM${92-x} 74Q${107-x} 68 ${108-x} 54q-10 1-17 9z" fill="#eab08a"/>
  <path d="M33 103l6 9 5-6 6 8 6-8 5 6 6-9z" fill="${collar}"/><circle cx="50" cy="121" r="2.600" fill="${collar}"/>
  <image href="cabezas/${w==='juli'?'juli-2':w}-negro.webp" x="${x}" y="22" width="${W}" height="84"/>
  <g transform="translate(${50+hx} ${hy}) rotate(${rot}) scale(${k} ${Math.min(k,1.05)}) translate(-50 -40)"><path d="M20 40Q28 14 74 9q-4 8 6 31z" fill="${a}"/><path d="M74 9q-4 8 6 31H61Q62 21 74 9z" fill="${s}"/><path d="M44 40l5-17 9-5-3 22z" fill="${b}"/>
  <circle cx="76" cy="12" r="6.500" fill="${b==='#cfa75a'?'#f4ede4':'#cfa75a'}"/><rect x="15" y="34" width="70" height="11" rx="5.500" fill="#f4ede4"/></g></svg>`};
const scene=`<svg class="scene" viewBox="0 0 400 700" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
 <rect width="400" height="700" fill="#67181a"/><circle cx="200" cy="350" r="290" fill="#721c1e"/><circle cx="200" cy="350" r="215" fill="#7d2022"/>
 ${[[30,60],[92,24],[370,90],[330,30],[24,230],[380,260],[14,400],[388,430],[200,16],[150,90],[255,70]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${2+i%3}" fill="#f4ede4" opacity=".85"/>`).join('')}
 ${[[20,560,1.3],[95,590,.9],[385,555,1.35],[310,592,.9]].map(([x,y,k])=>`<g transform="translate(${x} ${y}) scale(${k})"><path d="M0-130l30 48H18l28 44H30l32 50H-62l32-50h-16l28-44h-12z" fill="#3b402c"/><path d="M0-130l30 48H18l28 44H30l32 50H4z" fill="#2b2f20"/><path d="M0-130l13 21q-7 6-13 0t-13 0z" fill="#f4ede4"/></g>`).join('')}
 <path d="M0 590q100-50 210-14t190-16v140H0z" fill="#cfc0a6"/><path d="M0 634q120-44 230-12t170-8v86H0z" fill="#e1d5c1"/></svg>`;
const ic={son:`<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9z"/><path class="on" d="M16.5 8.5a5 5 0 010 7M19 6a9 9 0 010 12"/><path class="off" d="M17 9l5 6M22 9l-5 6"/></svg>`,
 voz:`<svg viewBox="0 0 24 24"><path d="M4 5h16v11h-8l-5 4v-4H4z"/><path class="on" d="M9 9v3M12 8v5M15 9v3"/><path class="off" d="M9 8l6 5M15 8l-6 5"/></svg>`};
const toggles=()=>`<button class="round" id="t-voz" aria-label="Voz del asistente" aria-pressed="${opt.voz}">${ic.voz}</button><button class="round" id="t-son" aria-label="Sonidos" aria-pressed="${opt.son}">${ic.son}</button>`;
function bindToggles(){for(const k of['voz','son'])$('#t-'+k).onclick=e=>{opt[k]=!opt[k];store.set('opt',opt);e.currentTarget.setAttribute('aria-pressed',opt[k]);if(k==='voz'&&!opt.voz)quiet();sfx('tap');toast((k==='voz'?'Voz ':'Efectos de sonido ')+(opt[k]?'activados':'apagados').replace(/os$/,k==='voz'?'a':'os'))}}

/* ---------- ruleta ---------- */
let angle=0, spinning=false, dragging=false;
const PAINT=[['#8e0f18','#fff'],['#4b5433','#fff'],['#e1d5c1','#3a1113']];
function lines(n){if(n.length<12)return[n];const w=n.split(' ');let b=[n],m=99;for(let i=1;i<w.length;i++){const l=[w.slice(0,i).join(' '),w.slice(i).join(' ')],x=Math.max(l[0].length,l[1].length);if(x<m){m=x;b=l}}return b}
function wheel(gs){
  const n=gs.length,a=360/n,R=150,p=(d,r)=>{const t=(d-90)*Math.PI/180;return(r*Math.cos(t)).toFixed(2)+' '+(r*Math.sin(t)).toFixed(2)};
  const segs=gs.map((g,i)=>{
    const gray=has(g.id);let c=PAINT[i%3];if(i===n-1&&n%3===1&&n>1)c=PAINT[1];if(gray)c=['#8f8f8f','#ededed'];
    const L=lines(g.corto||g.nombre),fs=Math.min(14.5,104/(Math.max(...L.map(s=>s.length))*.56),a*1.1);
    const shape=n===1?`<circle r="${R}" fill="${c[0]}"/>`:`<path d="M0 0L${p(i*a,R)}A${R} ${R} 0 ${a>180?1:0} 1 ${p((i+1)*a,R)}z" fill="${c[0]}" stroke="#ecdcb8" stroke-width="1.5"/>`;
    return `<g data-id="${esc(g.id)}">${shape}<g transform="rotate(${(i+.5)*a-90})" fill="${c[1]}">${L.map((s,k)=>`<text x="${R-9}" y="${(k-(L.length-1)/2)*fs*1.05+fs*.34}" text-anchor="end" style="font-size:${fs}px">${esc(s)}</text>`).join('')}</g></g>`}).join('');
  return `<svg viewBox="-180 -192 360 376" id="wh" tabindex="0" role="button" aria-label="Ruleta con ${n} juegos. Deslizá para girarla">
   <defs><linearGradient id="au" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ecd29a"/><stop offset="1" stop-color="#9c7631"/></linearGradient></defs>
   <circle cy="7" r="174" fill="#350b0d"/><circle r="174" fill="url(#au)"/><circle r="155" fill="#5e4520"/>
   <g>${Array.from({length:24},(_,i)=>{const[x,y]=p(i*15+7.5,164.5).split(' ');return`<circle class="bulb" cx="${x}" cy="${y}" r="4.6"/>`}).join('')}</g>
   <g id="disk" transform="rotate(${angle})">${segs}</g>
   <circle cy="3" r="27" fill="#350b0d" opacity=".5"/><circle r="26" fill="url(#au)"/><circle r="20" fill="#a3161c"/><path d="M0-14l3.6 9.2 9.8.5-7.6 6.2 2.5 9.6L0 6.200l-8.300 5.300 2.500-9.600-7.600-6.200 9.800-.5z" fill="#ecd29a"/>
   <path d="M0-134l-15-34a18 18 0 1130 0z" fill="#350b0d" transform="translate(0 4)"/><path d="M0-134l-15-34a18 18 0 1130 0z" fill="#f4ede4"/><circle cy="-174" r="8" fill="#a3161c"/></svg>`;
}
/* v: velocidad del impulso en grados por milisegundo; el signo es el sentido */
function spin(v){
  const gs=games(),free=pending();if(spinning||!free.length)return;
  hush();quiet();spinning=true;
  const g=free[Math.random()*free.length|0],i=gs.findIndex(x=>x.id===g.id),a=360/gs.length,s=Math.sign(v)||1,q=Math.min(3,Math.max(.4,Math.abs(v)));
  const goal=360-(i+.5+(Math.random()-.5)*.6)*a,from=angle,turns=calm?0:Math.max(1,Math.round(q*1500/360-.5));
  const total=s*(360*turns+((s*(goal-from))%360+360)%360),T=calm?300:Math.abs(total)*3/q,t0=performance.now();
  const disk=$('#disk'),box=$('.wheelbox');let last=Math.floor(from/a);
  box.classList.add('spinning');$('.hint').textContent='Girando…';
  const step=now=>{
    if(!disk.isConnected){spinning=false;return}
    const k=Math.min(1,Math.max(0,(now-t0)/T));angle=from+total*(1-(1-k)**3);
    disk.setAttribute('transform',`rotate(${angle})`);
    const c=Math.floor(angle/a);if(c!==last){last=c;sfx('tick')}
    if(k<1)return requestAnimationFrame(step);
    angle%=360;spinning=false;box.classList.remove('spinning');$('.hint').textContent=HINT;land(g);
  };requestAnimationFrame(step);
}
const HINT='Deslizá la ruleta para girarla';
function grab(){
  const w=$('#wh'),disk=$('#disk');if(!w)return;
  const at=e=>{const b=w.getBoundingClientRect();return Math.atan2(e.clientY-b.top-b.height*192/376,e.clientX-b.left-b.width/2)*180/Math.PI};
  let id=null,prev=0,log=[],tick=0;const a=360/games().length;
  w.onpointerdown=e=>{if(spinning||id!==null)return;id=e.pointerId;dragging=true;prev=at(e);log=[[e.timeStamp,angle]];tick=Math.floor(angle/a);try{w.setPointerCapture(id)}catch{}};
  w.onpointermove=e=>{if(e.pointerId!==id)return;const n=at(e);angle+=((n-prev+540)%360)-180;prev=n;
    log.push([e.timeStamp,angle]);while(log.length>2&&e.timeStamp-log[0][0]>110)log.shift();
    disk.setAttribute('transform',`rotate(${angle})`);const c=Math.floor(angle/a);if(c!==tick){tick=c;sfx('tick')}};
  const end=e=>{if(e.pointerId!==id)return;id=null;dragging=false;const[t,x]=log[0],dt=Math.max(8,e.timeStamp-t),v=(angle-x)/dt;
    if(Math.abs(v)>.12)spin(v);else toast('Dale más impulso para que gire.')};
  w.onpointerup=end;w.onpointercancel=e=>{if(e.pointerId===id){id=null;dragging=false}};
  w.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();spin(1.5)}};
  w.onclick=e=>{if(!e.detail&&!e.pointerType)spin(1.5)};
}
function land(g){
  sfx('win');confetti();
  const w=turn();
  dlg.innerHTML=`${elf(w)}<p>A ${GENTE[w]} le salió</p><h2>${esc(g.nombre)}</h2><div class="row"><button class="ghost" id="again">Volver a girar</button><button class="gold" id="go">Ver las reglas</button></div>`;
  dlg.showModal();$('#go').focus();
  $('#go').onclick=()=>{dlg.close();go(g.id)};
  $('#again').onclick=()=>{sfx('back');dlg.close()};
  setTimeout(()=>{if(dlg.open)say('¡Salió '+g.nombre+'!')},700);
}
function confetti(){
  if(calm)return;const c=$('#conf'),x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;
  const P=Array.from({length:90},()=>({x:c.width/2,y:c.height*.4,vx:(Math.random()-.5)*13,vy:-Math.random()*13-2,r:4+Math.random()*6,c:['#cfa75a','#5c6b3c','#a3161c','#f4ede4'][Math.random()*4|0]}));let f=0;
  const go=()=>{x.clearRect(0,0,c.width,c.height);if(++f>130)return;for(const p of P){p.x+=p.vx;p.y+=p.vy;p.vy+=.33;x.fillStyle=p.c;x.fillRect(p.x,p.y,p.r,p.r*(.4+Math.abs(Math.sin(f/7+p.r))))}requestAnimationFrame(go)};go();
}

/* ---------- páginas ---------- */
let stopGame=()=>{};
const view=()=>{const h=location.hash.slice(1);return h==='ruleta'?'':h};
function go(id){const h=id||'ruleta';if(location.hash.slice(1)===h)route();else location.hash=h}
function route(){
  stopGame();stopGame=()=>{};hush();quiet();spinning=dragging=false;if(dlg.open)dlg.close();
  const v=view();
  if(v==='nuevo')editor();
  else if(v.startsWith('cartas-')&&games().some(g=>g.id===v.slice(7)))cartas(v.slice(7));
  else if(v.startsWith('retos-')&&games().some(g=>g.id===v.slice(6)))retos(v.slice(6));
  else if(v.startsWith('equipos-')&&games().some(g=>g.id===v.slice(8)))picker(v.slice(8));
  else if(v.startsWith('editar-')&&games().some(g=>g.id===v.slice(7)))editor(v.slice(7));
  else if(games().some(g=>g.id===v))game(v);
  else home();
  scrollTo(0,0);
}
function home(){
  if(spinning||dragging)return;
  const gs=games(),left=pending().length,pts=ALL.map(points),top=Math.max(...pts),best=ALL.filter((_,i)=>pts[i]===top);
  const fin=!top?'¡Feliz Navidad!':best.length===ALL.length?'¡Empate total!':`¡${best.length>1?'Ganaron':'Ganó'} ${names(best)}!`;
  app.innerHTML=`<div class="home"><div class="stage">${scene}<div class="wrap" style="position:relative">
   <header><h1>Juegos de Navidad</h1>${toggles()}</header>
   <div class="rank">${ALL.map((w,i)=>`<div>${elf(w)}<b>${GENTE[w]}</b><strong>${pts[i]}</strong></div>`).join('')}</div>
   <p class="turn">${!gs.length?'Agregá el primer juego':left?`Le toca girar a ${GENTE[turn()]}`:fin}</p>
   <div class="wheelbox">${gs.length?wheel(gs):''}</div>
   ${left?`<p class="hint">${HINT}</p>`:`<button class="gold spin">${gs.length?'Jugar otra vez':'Agregar un juego'}</button>`}</div></div>
   <section class="list"><div class="wrap"><h2>${left?`Quedan ${left} de ${gs.length}`:'Todos los juegos completados'}</h2>
   <ul>${gs.map(g=>{const h=has(g.id);return`<li><button data-id="${esc(g.id)}"><span class="dot" style="${h?'background:#8f8f8f;border-color:#8f8f8f':''}"></span><span class="${h?'hecho':''}">${esc(g.nombre)}</span><small>${h?esc(S.done[g.id].n?'Ganó '+S.done[g.id].n:'Completado'):''}</small></button></li>`}).join('')}</ul>
   <div class="row"><button id="add">Agregar un juego</button><button id="vz">Elegir la voz</button><button id="reset" class="ghost">Reiniciar la noche</button></div></div></section></div>`;
  bindToggles();
  if(left)grab();else $('.spin').onclick=()=>gs.length?reset():go('nuevo');
  const pick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id&&!spinning){sfx('open');go(id)}};
  $('.list ul').onclick=pick;$('#vz').onclick=chooseVoice;
  $('#add').onclick=()=>{sfx('tap');go('nuevo')};$('#reset').onclick=reset;
}
function reset(){
  sfx('tap');
  dlg.innerHTML=`<h2>¿Reiniciar la noche?</h2><p>Se borran los puntajes y los equipos, y todos los juegos vuelven a tener color.</p><div class="row"><button class="ghost" id="no">Cancelar</button><button class="gold" id="yes">Reiniciar</button></div>`;
  dlg.showModal();$('#no').onclick=()=>{sfx('back');dlg.close()};
  $('#yes').onclick=()=>{S={done:{},teams:{},cnt:{},win:{}};saveDone();dlg.close();sfx('open');home()};
}
/* quiénes suman puntos en un juego: equipos o personas */
const isTeam=g=>g.eq==2||g.eq==3;
function sides(g){
  const t=S.teams[g.id];
  if(isTeam(g))return(t||[]).map((m,i)=>({k:COL[i],n:'Equipo '+COL[i],m}));
  return ALL.map(w=>({k:w,n:GENTE[w],m:[w],solo:1}));
}
function game(id){
  const g=games().find(x=>x.id===id),fr=g.frases||[],m=g.modo||'reglas';
  const first={azar:'Tocá Empezar y prestá atención',frases:'Tocá el botón y escuchá',secreta:'Solo mira quien va a actuar',musica:'Tocá el botón y empieza la música',dibujo:'Solo mira quien va a dibujar'}[m];
  const btn={azar:'Empezar',frases:'Siguiente',secreta:'Ver palabra secreta',musica:'Poner música',dibujo:'Ver imagen secreta'}[m];
  const can=!!btn&&(fr.length||m==='musica'||m==='dibujo');
  app.innerHTML=`<div class="game"><div class="wrap"><header><button class="link" id="back" style="text-align:start">Volver a la ruleta</button>${toggles()}</header><h1>${esc(g.nombre)}</h1></div>
  <section class="rules"><div class="wrap">${g.cosas?.length?`<h2>Necesitamos</h2><ul class="need">${g.cosas.map(c=>`<li>${esc(c)}</li>`).join('')}</ul>`:''}
  <h2>Reglas</h2><ol>${(g.reglas||[]).map(r=>`<li><span>${esc(r)}</span></li>`).join('')}</ol><button class="wide" id="read">Escuchar las reglas</button></div></section>
  ${g.eq!=0?'<section class="play"><div class="wrap" id="teams"></div></section>':''}
  ${m==='impostor'||m==='reto'?`<section class="play"><div class="wrap"><h2>A jugar</h2><button class="gold wide" id="deal">${m==='reto'?'Empezar los retos':'Repartir las cartas'}</button></div></section>`:''}
  ${can||g.seg?`<section class="play" style="${g.eq!=0?'padding-top:0':''}"><div class="wrap"><h2>A jugar</h2>${can?`<div class="phrase" id="ph" aria-live="polite">${first}</div><div class="row"><button class="gold" id="next">${btn}</button><button id="alt" hidden></button></div>${m==='azar'?bar():''}`:''}
  ${g.seg?`<div class="clock"><output id="clk"></output><button id="tm" class="${can?'':'gold'}">Iniciar tiempo</button></div>`:''}</div></section>`:''}
  <section class="win"><div class="wrap" id="win"></div></section></div>`;
  bindToggles();paintTeams(id);paintWin(id);
  if($('#deal'))$('#deal').onclick=()=>{sfx('open');go((m==='reto'?'retos-':'cartas-')+id)};
  $('#back').onclick=()=>{sfx('back');go('')};
  let run=0,alive=true;
  const rb=$('#read');
  rb.onclick=async()=>{
    if(rb.dataset.on){quiet();rb.dataset.on='';rb.textContent='Escuchar las reglas';return}
    sfx('tap');halt();
    if(!opt.voz)return toast('La voz está apagada. Activala arriba.');
    rb.dataset.on=1;rb.textContent='Detener la lectura';
    await say(g.nombre+'. '+(g.cosas?.length?'Necesitamos: '+g.cosas.join(', ')+'. ':'')+(g.reglas||[]).join(' '));
    if(rb.isConnected){rb.dataset.on='';rb.textContent='Escuchar las reglas'}
  };
  let iv=0;const clk=$('#clk'),tm=$('#tm');
  const show=s=>{clk.value=s>=60?`${s/60|0}:${String(s%60).padStart(2,'0')}`:s};
  const stopT=()=>{clearInterval(iv);iv=0;if(tm){tm.textContent='Iniciar tiempo';show(g.seg)}};
  const startT=()=>{if(!tm)return;stopT();const end=Date.now()+g.seg*1000;let last=g.seg;tm.textContent='Detener';
    iv=setInterval(()=>{const s=Math.max(0,Math.ceil((end-Date.now())/1000));if(s===last)return;last=s;show(s);
      if(s===0){clearInterval(iv);iv=0;tm.textContent='Iniciar de nuevo';sfx('end');say('¡Tiempo!')}else if(s<=5)sfx('beep')},100)};
  if(tm){show(g.seg);tm.onclick=()=>{sfx('tap');if(iv)stopT();else startT()}}
  const nx=$('#next'),alt=$('#alt'),ph=$('#ph');
  const halt=()=>{run++;hush();quiet();if(nx){nx.textContent=btn;delete nx.dataset.on}if(rb.dataset.on){rb.dataset.on='';rb.textContent='Escuchar las reglas'}};
  stopGame=()=>{alive=false;run++;clearInterval(iv)};
  if(!can)return;
  let deck=[];const draw=src=>{if(!deck.length)deck=shuffle(src);return deck.pop()};
  const text=(a,b)=>{ph.classList.remove('pic');ph.textContent=a;if(b){const e=document.createElement('em');e.textContent=b;ph.append(e)}};
  const showAlt=(t,f)=>{alt.hidden=!t;alt.textContent=t||'';alt.onclick=f};
  const ACT={
    async azar(){
      if(nx.dataset.on){halt();sfx('back');text(first);return}
      halt();sfx('open');const my=run,ok=()=>alive&&my===run;nx.dataset.on=1;nx.textContent='Detener';
      text('¡Prepárense!');await say('¡Prepárense!');await wait(400+Math.random()*900);
      /* cada ronda sortea su largo y su ritmo, sin repetir el tipo de la anterior */
      const kinds=[[1,3],[4,7],[8,12],[13,18]].filter((_,i)=>i!==kind),[lo,hi]=kinds[Math.random()*kinds.length|0];kind=[1,4,8,13].indexOf(lo);
      const n=lo+(Math.random()*(hi-lo+1)|0),fast=Math.random(),speedUp=Math.random()<.4;let a='',b='';
      for(let i=0;i<n;i++){
        if(!ok())return;
        /* evita el orden de la canción y repetir la misma parte más de dos veces */
        const next=x=>fr[(fr.indexOf(x)+1)%fr.length],o=fr.filter(f=>!(f===a&&(f===b||Math.random()<.8))&&!(a&&f===next(a)&&(b===''||a===next(b)||Math.random()<.5)));
        const f=(o.length?o:fr)[Math.random()*(o.length||fr.length)|0];b=a;a=f;
        const q=Math.min(1,speedUp?fast*.4+i/n*.7:fast);
        text(f);await say(f,.85+q*.2);if(!ok())return;await wait((900+(1-q)*1300+Math.random()*400)/speed())}
      if(!ok())return;text('¡BASTA!');ph.style.background='#cfa75a';await say('¡Basta!',1.2);
      if(!ok()){ph.style.background='';return}sfx('end');nx.textContent='Otra ronda';delete nx.dataset.on;setTimeout(()=>{ph.style.background=''},1500)},
    frases(){const[q,r]=draw(fr).split('|').map(s=>s.trim());halt();stopT();sfx('card');text(q);say(q);
      if(r)showAlt('Ver respuesta',()=>{sfx('point');stopT();text(q,r);say(r);showAlt('')});else showAlt('Repetir',()=>{sfx('tap');say(q)})},
    secreta(){
      if(nx.dataset.on){halt();sfx('tap');text(g.seg?'¡A actuar!':'Palabra oculta');startT();return}
      halt();stopT();sfx('card');text(draw(fr));nx.dataset.on=1;nx.textContent=g.seg?'Ocultar y empezar':'Ocultar'},
    dibujo(){
      if(nx.dataset.on){halt();sfx('tap');text('¡A dibujar!');startT();
        nx.textContent='Otra imagen';showAlt('Volver a verla',()=>{sfx('card');pic()});return}
      halt();stopT();sfx('card');now=draw(DIBUJOS);pic()},
    async musica(){
      if(nx.dataset.on){halt();sfx('back');text(first);return}
      halt();const my=run;nx.dataset.on=1;nx.textContent='Detener';text('¡Música!');
      let mix=[];for(let i=0;i<3;i++)mix.push(...shuffle(TUNES.filter((_,i)=>i!==1&&i!==5)));play(mix);
      await wait(7000+Math.random()*17000);if(!alive||my!==run)return;
      halt();const f=fr[0]||'¡Alto!';text(f);sfx('end');say(f);nx.textContent='Otra ronda'}
  };
  if(m==='azar')bindBar(app);
  let kind=-1,now;const pic=()=>{ph.innerHTML=now[1]+`<span>${now[0]}</span>`;ph.classList.add('pic');nx.dataset.on=1;nx.textContent='Ocultar imagen';showAlt('')};
  nx.onclick=()=>ACT[m]();
}
function paintTeams(id){
  const box=$('#teams'),g=games().find(x=>x.id===id);if(!box||!g)return;
  const t=S.teams[id],title=g.eq==1?'¿A quién le toca?':g.eq==='duelo'?'¿Quiénes se enfrentan?':'Equipos';
  box.innerHTML=`<h2>${title}</h2>${t?t.map((m,i)=>`<div class="team ${COL[i]}">${m.map(elf).join('')}<b>${names(m)}<small>${g.eq==1?'Le toca':g.eq==='duelo'?'Duelo '+(i+1):'Equipo '+COL[i]}</small></b></div>`).join(''):''}
   <button class="wide ${t?'':'gold'}" id="mk" style="${t?'min-height:48px;font-size:17px':''}">${t?'Sortear de nuevo':g.eq==1?'Sortear con los dedos':g.eq==='duelo'?'Sortear las parejas':'Armar los equipos'}</button>`;
  $('#mk').onclick=()=>{sfx('open');go('equipos-'+id)};
}
/* marcar o desmarcar: el punto se suma en el momento a cada persona */
function setWin(id,keys){
  const g=games().find(x=>x.id===id),W=sides(g).filter(s=>keys.includes(s.k));
  if(W.length)S.win[id]={k:W.map(s=>s.k),w:W.flatMap(s=>s.m),n:W[0].solo?names(W.map(s=>s.k)):W.map(s=>s.n.toLowerCase()).join(' y ')};
  else delete S.win[id];
  saveDone();
}
/* el contador decide quién va ganando: más puntos, o menos intentos cuando todos anotaron; en empate suman todos los empatados */
function autoWin(id){
  const g=games().find(x=>x.id===id),c=S.cnt[id]||{},L=sides(g),v=s=>c[s.k]||0,few=g.cuenta==='Intentos';
  const best=few?(L.every(v)?Math.min(...L.map(v)):0):Math.max(0,...L.map(v));
  setWin(id,best?L.filter(s=>v(s)===best).map(s=>s.k):[]);
}
const strip=id=>`<h2 style="margin-top:26px">Puntos de la noche</h2><div class="rank tot">${ALL.map(w=>`<div>${elf(w)}<b>${GENTE[w]}</b><strong>${points(w)}</strong>${S.win[id]?.w.includes(w)?'<i>+1</i>':''}</div>`).join('')}</div>`;
function paintWin(id){
  const box=$('#win'),g=games().find(x=>x.id===id),h=has(id);if(!box||!g)return;
  const L=sides(g),c=S.cnt[id]||{},on=k=>!!S.win[id]?.k.includes(k),solo=!isTeam(g),count=!solo||g.cuenta==='Velas';
  const pairs=g.eq==='duelo'&&S.teams[id]?.length?S.teams[id]:null;
  const tile=w=>`<button class="tile" data-w="${w}" aria-pressed="${on(w)}">${elf(w)}<span>${GENTE[w]}</span><small>${on(w)?'¡Ganó!':''}</small></button>`;
  const rows=()=>L.map(s=>`<div class="ent ${s.solo?'solo':s.k}" data-k="${s.k}"><div>${s.solo?elf(s.k):''}<span>${s.n}${s.solo?'':`<small>${names(s.m)}</small>`}</span></div>
    <div class="cnt" role="group" aria-label="${esc(g.cuenta||'Puntos')} de ${s.n}"><button data-d="-1" aria-label="Restar">−</button><output>${c[s.k]||0}</output><button data-d="1" aria-label="Sumar">+</button></div>
    <button class="gano" data-w="${s.k}" aria-pressed="${on(s.k)}">${s.solo?'Ganó':on(s.k)?'¡Ganó! +1 a cada uno':'Marcar que ganó'}</button></div>`).join('')+`<p class="note">Contador: ${esc((g.cuenta||'Puntos').toLowerCase())}. ${g.cuenta==='Intentos'?'Cuando todos tengan sus intentos, gana el equipo que hizo menos.':'Gana quien tenga más.'} El punto se suma automáticamente. En un empate suman todos los empatados, y siempre podés cambiar el ganador a mano.</p>`;
  const body=!L.length?'<p style="margin-bottom:18px">Primero armen los equipos y acá aparece el contador de cada uno.</p>'
    :count?rows():pairs?pairs.map((p,i)=>`<p class="note" style="margin:0 0 6px">Duelo ${i+1}</p><div class="tiles two">${p.map(tile).join('')}</div>`).join('')
    :`<p class="note" style="margin:0 0 10px">Tocá a cada persona que ganó.</p><div class="tiles">${ALL.map(tile).join('')}</div>`;
  const y=scrollY;
  box.innerHTML=(h?`<h2>Juego completado</h2><p style="margin-bottom:18px">${S.done[id].n?`Ganó ${esc(S.done[id].n)}. Un punto para ${names(S.done[id].w)}.`:'Quedó sin ganador.'}</p><button class="wide" id="undo">Marcar como pendiente</button>`
   :`<h2>${isTeam(g)?'Puntaje por equipos':'¿Quién ganó?'}</h2>${body}`)+strip(id)+(h?'':'<button class="gold wide" id="ok" style="margin-top:22px">Completada</button>')
   +'<div style="text-align:center;margin-top:12px"><button class="link" id="ed">Editar este juego</button></div>';
  if(scrollY!==y)scrollTo(0,y);
  $('#ed').onclick=()=>{sfx('tap');go('editar-'+id)};
  if(h){$('#undo').onclick=()=>{delete S.done[id];saveDone();sfx('back');paintWin(id)};return}
  box.querySelectorAll('.ent').forEach(el=>{
    const k=el.dataset.k;
    el.querySelectorAll('[data-d]').forEach(x=>x.onclick=()=>{const v=Math.max(0,(S.cnt[id]?.[k]||0)+ +x.dataset.d);(S.cnt[id]??={})[k]=v;autoWin(id);sfx(x.dataset.d>0?'point':'back');paintWin(id);box.querySelector(`[data-k="${k}"] [data-d="${x.dataset.d}"]`)?.focus({preventScroll:true})});
  });
  box.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{
    const k=b.dataset.w,cur=S.win[id]?.k||[],add=!cur.includes(k),rival=pairs?.find(p=>p.includes(k))||[];
    setWin(id,add?[...cur.filter(x=>!rival.includes(x)),k]:cur.filter(x=>x!==k));
    sfx(add?'point':'back');paintWin(id);box.querySelector(`[data-w="${k}"]`)?.focus({preventScroll:true});
    if(add)toast('+1 punto para '+names(L.find(s=>s.k===k).m)+'.');
  });
  let aviso=false;
  $('#ok').onclick=()=>{
    const W=S.win[id],n=W?.n||'';
    if(!W&&!aviso){aviso=true;$('#ok').textContent='Completar sin ganador';sfx('back');toast(L.length?'Falta marcar quién ganó.':'Falta armar los equipos para sumar puntos.');return}
    S.done[id]={w:W?.w||[],n};saveDone();go('');sfx('done');confetti();
    setTimeout(()=>say(pending().length?(n?`¡Punto para ${n}!`:'¡Juego completado!'):'¡Completaron todos los juegos! ¡Feliz Navidad!'),900)};
}
/* ---------- impostor ---------- */
function cartas(id){
  const g=games().find(x=>x.id===id);let inn=new Set(store.get('presentes',ALL)),live=true;stopGame=()=>{live=false};
  if(inn.size<3)inn=new Set(ALL);
  app.innerHTML=`<div class="wrap pick"><header><button class="link" id="back" style="text-align:start">Volver al juego</button>${toggles()}</header><div id="st" class="stepbox"></div></div>`;
  bindToggles();$('#back').onclick=()=>{sfx('back');go(id)};
  const st=$('#st');let order,imp,word,hint;
  function start(){
    st.innerHTML=`<h1>¿Quiénes juegan?</h1><div class="chips three">${ALL.map(w=>`<button data-w="${w}" aria-pressed="${inn.has(w)}">${GENTE[w]}</button>`).join('')}</div><p>El celular va pasando de mano en mano. Cada persona da vuelta su carta, la lee en secreto y la oculta antes de pasarlo.</p><button class="gold wide" id="nx">Empezar</button>`;
    st.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{const w=b.dataset.w;if(inn.has(w)&&inn.size<4)return toast('Hacen falta al menos 3 personas.');inn.has(w)?inn.delete(w):inn.add(w);store.set('presentes',[...inn]);b.setAttribute('aria-pressed',inn.has(w));sfx('tap')});
    $('#nx').onclick=()=>{
      order=ALL.filter(w=>inn.has(w));imp=order[Math.random()*order.length|0];
      const all=IMPOSTOR.flatMap(([p,l])=>l.map(x=>[p,x]));let used=store.get('palabras',[]),free=all.filter(x=>!used.includes(x[1]));
      if(!free.length){used=[];free=all}
      [hint,word]=free[Math.random()*free.length|0];store.set('palabras',[...used,word]);sfx('open');pass(0)};
  }
  function pass(i){
    if(i===order.length)return talk();
    const w=order[i];
    st.innerHTML=`<h1>Pasale el celular a ${GENTE[w]}</h1><p>Carta ${i+1} de ${order.length}. Que nadie más mire.</p><button class="card" id="cd"><span class="face back">${elf(w)}<b>Tocá para dar vuelta tu carta</b></span></button><button class="wide" id="nx" disabled>Ocultar y pasar</button>`;
    say('Pasale el celular a '+GENTE[w]);
    const cd=$('#cd'),nx=$('#nx');
    cd.onclick=async()=>{
      if(cd.dataset.up)return;cd.dataset.up=1;quiet();sfx('card');cd.classList.add('half');await wait(calm?0:190);if(!live||!cd.isConnected)return;
      cd.innerHTML=`<span class="face">${w===imp?'<small>Tu carta</small><b>Sos impostor</b>':`<small>La palabra es</small><b>${esc(word)}</b>`}<em>Pista: ${esc(hint)}</em></span>`;
      cd.classList.remove('half');nx.disabled=false;nx.classList.add('gold')};
    nx.onclick=()=>{sfx('tap');pass(i+1)};
  }
  function talk(){
    const f=order[Math.random()*order.length|0];
    st.innerHTML=`${elf(f)}<h1>Empieza ${GENTE[f]}</h1><p>Por turnos, cada quien dice una palabra relacionada, sin nombrar la palabra secreta. Después voten quién es el impostor.</p><button class="gold wide" id="nx">Ya votamos, revelar</button>`;
    say(`Ya están todas las cartas. Empieza ${GENTE[f]}.`);
    $('#nx').onclick=reveal;
  }
  function reveal(){
    quiet();sfx('win');confetti();
    st.innerHTML=`${elf(imp)}<h1>${GENTE[imp]} era impostor</h1><p>La palabra era <b>${esc(word)}</b>. ¿Lo descubrieron?</p><div class="row" style="width:100%"><button class="ghost" id="no">No, ganó ${GENTE[imp]}</button><button class="gold" id="si">Sí, ganó el resto</button></div><p class="note">Si alguien dijo la palabra secreta, pierde: en la página siguiente podés quitarle el punto.</p>`;
    setTimeout(()=>{if(live)say(`El impostor era ${GENTE[imp]}. La palabra era ${word}.`)},700);
    $('#no').onclick=()=>{setWin(id,[imp]);sfx('point');go(id)};
    $('#si').onclick=()=>{setWin(id,order.filter(w=>w!==imp));sfx('point');go(id)};
  }
  start();
}
/* ---------- reto secreto ---------- */
function retos(id){
  const g=games().find(x=>x.id===id);let inn=new Set(store.get('presentes',ALL)),live=true;stopGame=()=>{live=false};
  if(inn.size<3)inn=new Set(ALL);
  app.innerHTML=`<div class="wrap pick"><header><button class="link" id="back" style="text-align:start">Volver al juego</button>${toggles()}</header><div id="st" class="stepbox"></div></div>`;
  bindToggles();$('#back').onclick=()=>{sfx('back');go(id)};
  const st=$('#st');let order,won=[],used=store.get('retos',[]),reto;
  /* un reto que no nombre a quien juega ni a alguien que no está */
  const pickReto=w=>{
    const ok=t=>!ALL.some(x=>(x===w||!inn.has(x))&&new RegExp('(^|[^\\p{L}])'+GENTE[x]+'($|[^\\p{L}])','iu').test(t));
    const all=(g.frases||[]).filter(ok);let free=all.filter(t=>!used.includes(t));
    if(!free.length){used=used.filter(t=>!all.includes(t));free=all}
    if(!free.length)return'Aplaudir tres veces';
    const t=free[Math.random()*free.length|0],others=order.filter(x=>x!==w);used.push(t);store.set('retos',used);
    return t.replaceAll('{otro}',()=>GENTE[others[Math.random()*others.length|0]]);
  };
  function start(){
    st.innerHTML=`<h1>¿Quiénes juegan?</h1><div class="chips three">${ALL.map(w=>`<button data-w="${w}" aria-pressed="${inn.has(w)}">${GENTE[w]}</button>`).join('')}</div><p>Cada persona tiene un turno para adivinar su reto. El orden sale al azar.</p><button class="gold wide" id="nx">Empezar</button>`;
    st.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{const w=b.dataset.w;if(inn.has(w)&&inn.size<4)return toast('Hacen falta al menos 3 personas.');inn.has(w)?inn.delete(w):inn.add(w);store.set('presentes',[...inn]);b.setAttribute('aria-pressed',inn.has(w));sfx('tap')});
    $('#nx').onclick=()=>{order=shuffle(ALL.filter(w=>inn.has(w)));won=[];setWin(id,[]);sfx('open');away(0)};
  }
  function away(i){
    if(i===order.length)return end();
    const w=order[i];reto=pickReto(w);
    st.innerHTML=`${elf(w)}<h1>Le toca a ${GENTE[w]}</h1><p>Turno ${i+1} de ${order.length}. ${GENTE[w]} se aleja y no mira. El resto se junta para ver el reto.</p><button class="gold wide" id="nx">Ya se alejó, ver el reto</button>`;
    say(`Le toca a ${GENTE[w]}. Alejate y no mires.`);
    $('#nx').onclick=()=>{sfx('card');quiet();show(i)};
  }
  function show(i){
    const w=order[i];
    st.innerHTML=`<h1>Que ${GENTE[w]} no mire</h1><div class="card"><span class="face"><small>${GENTE[w]} tiene que</small><b style="font-size:27px">${esc(reto)}</b></span></div><div class="row" style="width:100%"><button class="ghost" id="ot">Cambiar reto</button><button class="gold" id="nx">Ocultar y jugar</button></div>`;
    $('#ot').onclick=()=>{sfx('card');reto=pickReto(w);show(i)};
    $('#nx').onclick=()=>{sfx('open');play1(i)};
  }
  function play1(i){
    const w=order[i];
    st.innerHTML=`${elf(w)}<h1>¡A probar, ${GENTE[w]}!</h1><p>Si se acerca al reto, todos dicen "¡Oh!". Si no, dicen "Nah".</p><div class="ohnah"><button id="oh">¡Oh!</button><button id="nah">Nah</button></div><div class="row" style="width:100%"><button class="ghost" id="no">Se rinde</button><button class="gold" id="si">¡Lo logró!</button></div>`;
    say(`¡Vení, ${GENTE[w]}! Adiviná tu reto.`);
    $('#oh').onclick=()=>{sfx('point');say('¡Oh!')};$('#nah').onclick=()=>{sfx('beep');say('Naah')};
    const done=ok=>{quiet();if(ok){won.push(w);setWin(id,won);sfx('win');confetti()}else sfx('back');
      st.innerHTML=`${elf(w)}<h1>${ok?`¡Punto para ${GENTE[w]}!`:'Esta vez no salió'}</h1><p>El reto era: <b>${esc(reto)}</b>.</p><button class="gold wide" id="nx">${i+1<order.length?'Siguiente turno':'Ver el resultado'}</button>`;
      if(ok)setTimeout(()=>{if(live)say(`¡Punto para ${GENTE[w]}!`)},700);
      $('#nx').onclick=()=>{sfx('tap');away(i+1)}};
    $('#si').onclick=()=>done(true);$('#no').onclick=()=>done(false);
  }
  function end(){sfx('done');go(id)}
  start();
}
/* ---------- sorteo con los dedos ---------- */
function picker(id){
  const g=games().find(x=>x.id===id),duel=g.eq==='duelo';
  let size=duel?2:+g.eq||2,inn=new Set(store.get('presentes',ALL)),marks=[],busy=false,live=true;
  stopGame=()=>{live=false};
  app.innerHTML=`<div class="wrap pick"><header><button class="link" id="back" style="text-align:start">Volver al juego</button>${toggles()}</header>
   <h1>${duel?'Sortear las parejas':size===1?'¿A quién le toca?':'Armar los equipos'}</h1><div id="ctl">
   ${duel||size===1?'':`<div class="seg" role="group" aria-label="Integrantes por equipo">${[2,3].map(n=>`<button data-n="${n}">${n} por equipo</button>`).join('')}</div>`}
   <div class="chips" role="group" aria-label="Quiénes juegan">${ALL.map(w=>`<button data-w="${w}">${GENTE[w]}</button>`).join('')}</div></div>
   <div id="call" aria-live="polite"></div><div id="pad"></div><div id="res"></div></div>`;
  bindToggles();
  const pad=$('#pad'),call=$('#call'),res=$('#res'),who=()=>ALL.filter(w=>inn.has(w));
  const count=()=>size===1?1:Math.ceil(who().length/size);
  const ask=()=>{const w=who()[marks.length];call.innerHTML=`<b>${GENTE[w]}, poné tu dedo</b>${marks.length?(n=>n===1?"Falta una persona":`Faltan ${n} personas`)(who().length-marks.length):size===1?'Se sortea una persona':`Son ${who().length}: ${count()} ${duel?'parejas':'equipos'} de ${size}${who().length%size?', uno incompleto':''}`}. Después podés soltarlo.`};
  const restart=()=>{busy=false;marks.forEach(m=>m.el.remove());marks=[];res.innerHTML='';
    app.querySelectorAll('[data-n]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.n===size));
    app.querySelectorAll('.chips button').forEach(b=>b.setAttribute('aria-pressed',inn.has(b.dataset.w)));ask()};
  app.querySelectorAll('[data-n]').forEach(b=>b.onclick=()=>{if(busy)return;size=+b.dataset.n;sfx('tap');restart()});
  app.querySelectorAll('.chips button').forEach(b=>b.onclick=()=>{if(busy)return;const w=b.dataset.w,min=size===1?2:size+1;
    if(inn.has(w)&&inn.size<=min)return toast('Tienen que quedar al menos '+min+' personas.');
    inn.has(w)?inn.delete(w):inn.add(w);store.set('presentes',[...inn]);sfx('tap');restart()});
  $('#back').onclick=()=>{sfx('back');go(id)};
  const pos=e=>{const r=pad.getBoundingClientRect(),c=(v,m)=>Math.max(50,Math.min(m-50,v));return[c(e.clientX-r.left,r.width),c(e.clientY-r.top,r.height)]};
  const put=(m,x,y)=>{m.x=x;m.y=y;m.el.style.left=x/pad.clientWidth*100+'%';m.el.style.top=y/pad.clientHeight*100+'%'};
  pad.addEventListener('touchstart',e=>e.preventDefault(),{passive:false});
  pad.oncontextmenu=e=>e.preventDefault();
  /* el lugar queda marcado al soltar: hay teléfonos que no registran seis dedos a la vez */
  pad.onpointerdown=e=>{
    if(busy||marks.length>=who().length)return;
    const[x,y]=pos(e),near=marks.find(m=>Math.hypot(m.x-x,m.y-y)<62);
    if(near){sfx('back');return toast('Ese lugar ya es de '+GENTE[near.w]+'. Poné el dedo más lejos.')}
    const w=who()[marks.length],el=document.createElement('div');el.className='mark on';el.textContent=GENTE[w];pad.append(el);
    const m={w,el,p:e.pointerId};put(m,x,y);marks.push(m);sfx('point');
    if(marks.length===who().length)reveal();else ask();
  };
  const lift=e=>{const m=marks.find(m=>m.p===e.pointerId);if(m){m.p=null;m.el.classList.remove('on')}};
  pad.onpointerup=pad.onpointercancel=lift;
  async function reveal(){
    busy=true;call.innerHTML=`<b>Sorteando…</b>`;const n=count();
    const order=shuffle(marks),teams=Array.from({length:n},()=>[]);
    if(size===1)teams[0].push(order[0]);else order.forEach((m,i)=>teams[i%n].push(m));
    const paint=(m,c)=>{m.el.className='mark '+(c||'')};
    for(let i=0;i<(calm?1:13);i++){if(!live)return;marks.forEach(m=>paint(m,COL[Math.random()*3|0]));sfx('tick');await wait(90+i*16)}
    if(!live)return;
    marks.forEach(m=>paint(m,'off'));teams.forEach((t,i)=>t.forEach(m=>paint(m,COL[i])));
    const T=teams.map(t=>t.map(m=>m.w));
    call.innerHTML=`<b>${size===1?'¡Le toca a '+GENTE[T[0][0]]+'!':duel?'¡Parejas listas!':'¡Equipos listos!'}</b>`;
    sfx('win');confetti();
    res.innerHTML=(size===1?'':T.map((m,i)=>`<div class="team ${COL[i]}">${m.map(elf).join('')}<b>${names(m)}<small>${duel?'Duelo '+(i+1):'Equipo '+COL[i]}</small></b></div>`).join(''))+`<div class="row"><button class="ghost" id="re">Sortear de nuevo</button><button class="gold" id="use">Listo, a jugar</button></div>`;
    res.scrollIntoView({behavior:calm?'auto':'smooth',block:'end'});
    $('#re').onclick=()=>{sfx('tap');quiet();restart();scrollTo(0,0)};
    $('#use').onclick=()=>{S.teams[id]=T;delete S.cnt[id];delete S.win[id];saveDone();sfx('open');go(id)};
    setTimeout(()=>{if(live&&busy)say(size===1?`¡Le toca a ${GENTE[T[0][0]]}!`:T.map((m,i)=>(duel?names(m)+' se enfrentan':`Equipo ${COL[i]}: ${names(m)}`)).join('. ')+'.')},900);
  }
  restart();
}
function editor(id){
  const old=id?games().find(g=>g.id===id):null,key='draft2-'+(id||'nuevo'),J=a=>(a||[]).join('\n');
  const v=store.get(key,null)||(old?{nombre:old.nombre,cosas:J(old.cosas),reglas:J(old.reglas),eq:String(old.eq??0),modo:old.modo,frases:J(old.frases),seg:old.seg||''}:{nombre:'',cosas:'',reglas:'',eq:'2',modo:'reglas',frases:'',seg:''});
  const opts=(L,x)=>L.map(([k,t])=>`<option value="${k}"${k===String(x)?' selected':''}>${esc(t)}</option>`).join('');
  app.innerHTML=`<div class="wrap"><header><button class="link" id="back" style="text-align:start">Volver</button>${toggles()}</header><h1 style="font-size:36px;margin-bottom:16px">${old?'Editar juego':'Agregar un juego'}</h1>
  <form id="f"><label>Nombre<input id="f-nombre" maxlength="60" required value="${esc(v.nombre)}"></label>
  <label>Qué necesitamos<small>Una cosa por línea.</small><textarea id="f-cosas" style="min-height:90px">${esc(v.cosas)}</textarea></label>
  <label>Reglas<small>Una por línea.</small><textarea id="f-reglas" required>${esc(v.reglas)}</textarea></label>
  <label>Cómo se juega<select id="f-eq">${opts(FORMAS,v.eq)}</select></label>
  <label>Qué hace el asistente<select id="f-modo">${opts(Object.entries(MODOS),v.modo)}</select></label>
  <label id="lf">Frases del asistente<small id="hf"></small><textarea id="f-frases">${esc(v.frases)}</textarea></label>
  <label>Cronómetro en segundos<small>Dejalo vacío si no hace falta.</small><input id="f-seg" type="number" inputmode="numeric" min="0" max="3600" value="${esc(v.seg)}"></label>
  <button class="gold wide">Guardar juego</button>${old?'<button type="button" class="ghost" id="del">Quitar de la ruleta</button>':''}</form></div>`;
  bindToggles();
  const val=()=>Object.fromEntries(['nombre','cosas','reglas','eq','modo','frases','seg'].map(k=>[k,$('#f-'+k).value]));
  const hint=()=>{const m=$('#f-modo').value;$('#lf').style.display=m==='reglas'||m==='dibujo'||m==='impostor'?'none':'';$('#hf').textContent=m==='reto'?'Un reto por línea. Donde escribas {otro}, la app pone a otra persona al azar.':m==='frases'?'Una por línea. Para una trivia escribí: pregunta | respuesta':m==='musica'?'Lo que dice cuando la música para.':'Una por línea.'};
  hint();$('#f').oninput=()=>{hint();store.set(key,val())};
  $('#back').onclick=()=>{sfx('back');store.set(key,null);go(id||'')};
  $('#f').onsubmit=e=>{e.preventDefault();const x=val(),L=s=>s.split('\n').map(t=>t.trim()).filter(Boolean);
    const nid=id||'juego-'+Date.now().toString(36),nombre=x.nombre.trim();
    if(!nombre)return toast('Escribí el nombre del juego.');
    const eq=x.eq==='duelo'?x.eq:+x.eq;
    if(old&&String(old.eq)!==String(eq)){delete S.teams[id];delete S.cnt[id];delete S.win[id];saveDone()}
    mine[nid]={nombre,corto:old&&old.nombre===nombre?old.corto||nombre:nombre,cuenta:old?.cuenta||'Puntos',cosas:L(x.cosas),reglas:L(x.reglas),eq,modo:x.modo,frases:L(x.frases),seg:Math.max(0,Math.min(3600,Math.round(+x.seg||0))),oculto:false};
    saveGame(nid);store.set(key,null);sfx('done');go(nid);toast('Juego guardado en la ruleta.')};
  if(old)$('#del').onclick=()=>{const {id:_,...rest}=old;mine[id]={...rest,oculto:true};saveGame(id);store.set(key,null);sfx('back');go('');
    toast(old.nombre+' ya no está en la ruleta.',()=>{mine[id]={...rest,oculto:false};saveGame(id);refresh()})};
}
let tt=0;
function toast(t,undo){const b=$('#toast');b.innerHTML='<span></span>';b.firstChild.textContent=t;b.hidden=false;clearTimeout(tt);tt=setTimeout(()=>{b.hidden=true},undo?7000:3200);
  if(undo){const u=document.createElement('button');u.textContent='Deshacer';u.onclick=()=>{sfx('tap');b.hidden=true;undo()};b.append(u)}}

/* una sola vez: suma los puntos de partidas ya anotadas en el contador que quedaron sin ganador */
if(!opt.auto){
  const d=dirtyDone,r=readyDone;readyDone=false;
  for(const g of games())if(!S.win[g.id]&&!S.done[g.id]?.w?.length&&Object.values(S.cnt[g.id]||{}).some(Boolean)){
    autoWin(g.id);const W=S.win[g.id];if(W&&has(g.id))S.done[g.id]={w:W.w,n:W.n};
  }
  store.set('cena',S);dirtyDone=d;readyDone=r;opt.auto=true;store.set('opt',opt);
}
addEventListener('hashchange',route);
route();connect();
}

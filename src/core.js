/* ========= 定数 ========= */
const DRUMS={kick:{n:'キック',m:36},snare:{n:'スネア',m:38},rim:{n:'リム',m:37},clap:{n:'クラップ',m:39},hh:{n:'HH',m:42},ohh:{n:'オープンHH',m:46},ride:{n:'ライド',m:51},crash:{n:'クラッシュ',m:49},tom1:{n:'タム1',m:48},tom2:{n:'タム2',m:45},tom3:{n:'フロア',m:41}};
const ROWS_ORDER=['crash','ride','ohh','hh','clap','rim','snare','tom1','tom2','tom3','kick'];
/* 型:16 ステップ(ワルツは 12)。x=強 o=弱 .=休み */
const STYLES={
 '8beat':{n:'8 ビート',swing:0,p:{kick:'x.......x.x.....',snare:'....x.......x...',hh:'x.x.x.x.x.x.x.x.'}},
 '16beat':{n:'16 ビート',swing:0,p:{kick:'x.....x...x.....',snare:'....x.......x..o.',hh:'xoxoxoxoxoxoxoxo'}},
 'shuffle':{n:'シャッフル',swing:100,p:{kick:'x.......x.x.....',snare:'....x.......x...',hh:'x.o.x.o.x.o.x.o.'}},
 'halfshuffle':{n:'ハーフタイム・シャッフル',swing:100,p:{kick:'x.....x...x.....',snare:'..o.o.o.x.o...o.',hh:'x.o.x.o.x.o.x.o.'}},
 'four':{n:'4 つ打ち',swing:0,p:{kick:'x...x...x...x...',clap:'....x.......x...',hh:'x.x.x.x.x.x.x.x.',ohh:'..x...x...x...x.'}},
 '2beat':{n:'2 ビート',swing:0,p:{kick:'x.......x.......',snare:'....x.......x...',hh:'x.x.x.x.x.x.x.x.'}},
 'ballad':{n:'バラード',swing:0,p:{kick:'x.........x.....',rim:'....x.......x...',hh:'x.o.x.o.x.o.x.o.'}},
 'bossa':{n:'ボサノバ',swing:0,p:{kick:'x..xx..xx..xx..x',rim:'x..x..x...x..x..',hh:'xoxoxoxoxoxoxoxo'}},
 'waltz':{n:'ワルツ(3/4)',swing:0,steps:12,p:{kick:'x...........',snare:'....o...o...',hh:'x.o.x.o.x.o.'}}
};
const INTS={quiet:'静か',normal:'普通',loud:'盛り上げ'};
const SOUNDS={pad:'パッド',organ:'オルガン',epiano:'エレピ',piano:'ピアノ',strings:'ストリングス'};
const RHY={whole:'白玉',half:'2分',quarter:'4分','8th':'8分'};
const GM={pad:89,organ:16,epiano:4,piano:0,strings:48};
const MAXBARS=400;
const NOTE_NAMES=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
const PC={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const QUAL=[ // 長いものから照合
 ['maj9',[0,4,7,11,14]],['maj7',[0,4,7,11]],['M7',[0,4,7,11]],['△7',[0,4,7,11]],['m7b5',[0,3,6,10]],['mM7',[0,3,7,11]],['madd9',[0,3,7,14]],['m9',[0,3,7,10,14]],['m7',[0,3,7,10]],['m6',[0,3,7,9]],
 ['dim7',[0,3,6,9]],['dim',[0,3,6]],['aug',[0,4,8]],['+',[0,4,8]],['sus2',[0,2,7]],['sus4',[0,5,7]],['sus',[0,5,7]],['7sus4',[0,5,7,10]],['add9',[0,4,7,14]],['add2',[0,2,4,7]],
 ['69',[0,4,7,9,14]],['9',[0,4,7,10,14]],['6',[0,4,7,9]],['7',[0,4,7,10]],['min',[0,3,7]],['m',[0,3,7]],['-',[0,3,7]],['maj',[0,4,7]],['',[0,4,7]]
];
/* ========= コード ========= */
function parseChord(sym){
  sym=String(sym).trim().replace(/♯/g,'#').replace(/♭/g,'b');
  const m=/^([A-Ga-g])([#b]?)(.*?)(?:\/([A-Ga-g])([#b]?))?$/.exec(sym);if(!m)return null;
  const root=(PC[m[1].toUpperCase()]+(m[2]=='#'?1:m[2]=='b'?-1:0)+12)%12;
  let q=m[3]||'';const hit=QUAL.find(([k])=>k===q);if(!hit)return null;
  const bass=m[4]?(PC[m[4].toUpperCase()]+(m[5]=='#'?1:m[5]=='b'?-1:0)+12)%12:root;
  return {root,iv:hit[1],bass,sym};
}
function splitBars(prog){ // "Am | F | C G" → ["Am","F","C G"]
  if(Array.isArray(prog))return prog.map(x=>String(x).trim()).filter(Boolean);
  return String(prog).split(/[|｜]/).map(s=>s.trim().replace(/\s+/g,' ')).filter(Boolean);
}
function validBars(bars){const bad=[];bars.forEach(b=>b.split(' ').forEach(c=>{if(c!=='%'&&c!=='-'&&!parseChord(c))bad.push(c)}));return bad}
function trSym(sym,n){
  return sym.replace(/([A-G])([#b]?)/g,(a,r,acc)=>{const pc=(PC[r]+(acc=='#'?1:acc=='b'?-1:0)+n+120)%12;return NOTE_NAMES[pc]});
}
/* 前の和音から近い押さえ方を選ぶ(C3〜C5 付近) */
function voice(ch,prev){
  const pcs=[...new Set(ch.iv.map(i=>(ch.root+i)%12))];
  const cands=[];
  for(let base=52;base<=64;base++){ // 一番下の音
    if(!pcs.includes(base%12))continue;
    const v=[base];let cur=base;
    const rest=pcs.filter(p=>p!==base%12);
    // 下から順に積む
    const order=[...rest].sort((a,b)=>((a-base%12+12)%12)-((b-base%12+12)%12));
    for(const p of order){let n=cur+1;while(n%12!==p)n++;v.push(n);cur=n}
    if(v[v.length-1]<=79)cands.push(v.slice(0,4));
  }
  if(!cands.length)return pcs.map(p=>60+p);
  if(!prev)return cands.reduce((a,b)=>Math.abs(avg(a)-62)<Math.abs(avg(b)-62)?a:b);
  const cost=v=>v.reduce((s,n)=>s+Math.min(...prev.map(p=>Math.abs(p-n))),0)+Math.abs(avg(v)-avg(prev))*.5;
  return cands.reduce((a,b)=>cost(a)<=cost(b)?a:b);
}
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;

/* ========= ドラムのパターン ========= */
function stepsPerBar(){return S.drums.style==='waltz'||S.ts===3?12:16}
function basePattern(){
  if(S.drums.custom)return S.drums.custom;
  const st=STYLES[S.drums.style]||STYLES['8beat'];return st.p;
}
function grid(str,n){str=String(str||'').replace(/\s/g,'');let o='';for(let i=0;i<n;i++)o+=str[i%Math.max(1,str.length)]||'.';return o}
/* 1 小節分の発音リスト(強弱・フィル・クラッシュ込み) */
function barHits(barNo,loopLen){
  const n=stepsPerBar(),p=basePattern(),hits={};
  for(const k in p){if(DRUMS[k])hits[k]=[...grid(p[k],n)]}
  const it=S.drums.int;
  if(it==='quiet'){
    if(hits.snare&&!S.drums.custom){hits.rim=hits.rim||Array(n).fill('.');hits.snare.forEach((c,i)=>{if(c==='x')hits.rim[i]='x'});delete hits.snare}
    if(hits.ohh)delete hits.ohh;
    if(hits.kick)hits.kick=hits.kick.map((c,i)=>i%4===0?c:'.');
  }
  if(it==='loud'){
    if(hits.hh&&!hits.ride&&S.drums.style!=='four'){hits.ride=hits.hh.map(c=>c==='.'?'.':c==='o'?'o':'x');delete hits.hh}
    if(barNo%Math.max(4,loopLen)===0){hits.crash=Array(n).fill('.');hits.crash[0]='x'}
    if(hits.kick&&n===16&&hits.kick[14]==='.')hits.kick[14]='o';
  }
  const f=+S.drums.fill;
  if(f&&(barNo+1)%f===0){
    const s=n-4; // 最後の 1 拍
    for(const k in hits)if(k!=='kick')for(let i=s;i<n;i++)hits[k][i]='.';
    const seq=it==='quiet'?['snare','snare','snare','snare']:['snare','tom1','tom2','tom3'];
    seq.forEach((k,j)=>{hits[k]=hits[k]||Array(n).fill('.');hits[k][s+j]=j===0?'x':'x'});
    if(hits.kick)hits.kick[n-1]='x';
  }
  if(f&&barNo%f===0&&barNo>0&&it!=='quiet'){hits.crash=hits.crash||Array(n).fill('.');hits.crash[0]='x'}
  return hits;
}
/* ハネ:拍の中の位置をずらす */
function swingPos(step,n){
  const per=4,beat=Math.floor(step/per),inb=(step%per)/per;
  const s=0.5+S.drums.swing/100/6;
  const t=inb<0.5?inb/0.5*s:s+(inb-0.5)/0.5*(1-s);
  return beat+t; // 拍単位
}
/* ========= 音源 ========= */
let ctx=null,master,bus={},sess=null,noiseBuf,comp,off=false;
const PARTS=['drums','keys','bass','mel','rec','midi'];
const volOf=k=>{const v=(S.vol[k]??70)/100;return v*v*(k==='keys'?0.55:1)};
/* 再生のたびに出口を作り直す(止めたとき、のばしている音も確実に消すため) */
function newSession(){sess=ctx.createGain();sess.connect(master);bus={};mbus=[];exclu={};for(const k of PARTS){bus[k]=ctx.createGain();bus[k].gain.value=volOf(k);bus[k].connect(sess)}}
function initAudio(){
  if(ctx)return ctx;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;
  ctx=new AC();
  comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(ctx.destination);
  master=ctx.createGain();master.gain.value=0.9;master.connect(comp);
  newSession();
  noiseBuf=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);
  const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  return ctx;
}
function unlock(){const c=initAudio();if(c&&c.state!=='running')c.resume().catch(()=>{});
  // iOS:無音を 1 回鳴らす
  try{const b=c.createBuffer(1,1,22050),s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(0)}catch(e){}
}
function applyVol(){if(!ctx)return;for(const k in bus)bus[k].gain.setTargetAtTime(volOf(k),ctx.currentTime,0.03)}
const mtof=m=>440*Math.pow(2,(m-69)/12);
let active=0;
function env(g,t,a,peak,dec,sus,end,rel){g.gain.setValueAtTime(0.0001,t);g.gain.linearRampToValueAtTime(peak,t+a);g.gain.setTargetAtTime(peak*sus,t+a,dec);g.gain.setValueAtTime(peak*sus,end);g.gain.setTargetAtTime(0.0001,end,rel)}
function keyNote(m,t,dur,vel,snd,out0){
  const live=!off;if(live){if(active>60)return;active++}
  const g=ctx.createGain(),f=ctx.createBiquadFilter();f.type='lowpass';
  const out=out0||bus.keys,end=t+dur,stop=end+1.2,oscs=[];
  const osc=(type,freq,det=0,gain=1)=>{const o=ctx.createOscillator(),og=ctx.createGain();o.type=type;o.frequency.value=freq;o.detune.value=det;og.gain.value=gain;o.connect(og).connect(f);oscs.push(o);return o};
  const fr=mtof(m),v=vel/127;
  if(snd==='pad'){osc('sawtooth',fr,-9,.35);osc('sawtooth',fr,9,.35);osc('triangle',fr/2,0,.3);f.frequency.value=1400;f.Q.value=.5;env(g,t,.35,.5*v,.6,.85,end,.35)}
  else if(snd==='strings'){osc('sawtooth',fr,-6,.3);osc('sawtooth',fr,7,.3);osc('sawtooth',fr*2,3,.08);f.frequency.value=2600;env(g,t,.18,.45*v,.5,.9,end,.3)}
  else if(snd==='lead'){osc('sawtooth',fr,0,.35);osc('square',fr,6,.15);const lf=ctx.createOscillator(),lg=ctx.createGain();lf.frequency.value=5.5;lg.gain.setValueAtTime(0,t);lg.gain.linearRampToValueAtTime(7,t+.35);lf.connect(lg);lg.connect(oscs[0].detune);lg.connect(oscs[1].detune);oscs.push(lf);f.frequency.value=2400;f.Q.value=2;env(g,t,.015,.5*v,.2,.8,end,.08)}
  else if(snd==='flute'){osc('sine',fr,0,.8);osc('triangle',fr*2,0,.08);const lf=ctx.createOscillator(),lg=ctx.createGain();lf.frequency.value=5;lg.gain.value=5;lf.connect(lg);lg.connect(oscs[0].detune);oscs.push(lf);f.frequency.value=3500;env(g,t,.06,.55*v,.3,.85,end,.12)}
  else if(snd==='organ'){osc('sine',fr,0,.5);osc('sine',fr*2,0,.3);osc('sine',fr*3,0,.18);osc('sine',fr*4,0,.1);f.frequency.value=5000;env(g,t,.01,.45*v,.1,1,end,.05)}
  else if(snd==='epiano'){osc('sine',fr,0,.7);osc('sine',fr*2,3,.15);const mo=ctx.createOscillator(),mg=ctx.createGain();mo.frequency.value=fr*14;mg.gain.setValueAtTime(fr*1.2,t);mg.gain.exponentialRampToValueAtTime(1,t+.6);mo.connect(mg);mg.connect(oscs[0].frequency);oscs.push(mo);f.frequency.value=4000;env(g,t,.005,.6*v,.9,.25,end,.25)}
  else{osc('triangle',fr,0,.6);osc('sawtooth',fr,2,.12);osc('sine',fr*2,0,.15);f.frequency.setValueAtTime(5200,t);f.frequency.setTargetAtTime(1200,t,.5);env(g,t,.004,.6*v,.8,.18,end,.3)}
  f.connect(g).connect(out);
  oscs.forEach(o=>{o.start(t);o.stop(stop)});
  oscs[0].onended=()=>{if(live)active--;try{g.disconnect()}catch(e){}};
}
function bassNote(m,t,dur,vel){
  const live=!off;if(live){if(active>64)return;active++}
  const o=ctx.createOscillator(),o2=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  o.type='sawtooth';o2.type='sine';o.frequency.value=o2.frequency.value=mtof(m);
  f.type='lowpass';f.frequency.setValueAtTime(900,t);f.frequency.setTargetAtTime(320,t,.12);f.Q.value=3;
  const g2=ctx.createGain();g2.gain.value=.25;o.connect(g2).connect(f);o2.connect(f);f.connect(g).connect(bus.bass);
  env(g,t,.005,.8*vel/127,.25,.6,t+dur,.06);
  o.start(t);o2.start(t);o.stop(t+dur+.5);o2.stop(t+dur+.5);o.onended=()=>{if(live)active--;try{g.disconnect()}catch(e){}};
}
function noise(t,dur,type,freq,q,peak,decay,out=bus.drums){
  const s=ctx.createBufferSource();s.buffer=noiseBuf;
  const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;
  const g=ctx.createGain();g.gain.setValueAtTime(peak,t);g.gain.exponentialRampToValueAtTime(0.0001,t+decay);
  s.connect(f).connect(g).connect(out);s.start(t,Math.random()*1.5);s.stop(t+decay+.05);
}
function tone(t,f0,f1,dur,peak,type='sine'){
  const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;
  o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur*.6);
  g.gain.setValueAtTime(peak,t);g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g).connect(bus.drums);o.start(t);o.stop(t+dur+.02);
}
const SMP={};let smpState='';
function loadKit(){
  if(smpState||!initAudio())return;smpState='loading';
  Promise.all(Object.keys(DRUMS).map(k=>Promise.resolve(b64buf(DRUM_WAV[k])).then(b=>new Promise((ok,ng)=>ctx.decodeAudioData(b,ok,ng))).then(buf=>{SMP[k]=buf})))
   .then(()=>{smpState='ready';render()}).catch(()=>{smpState='failed';render()});
}
const b64buf=s=>{const t=atob(s),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return u.buffer};
let ohhSrc=null;
function drum(k,t,v,boost=1){
  const a=(v===2?1:0.45)*boost;
  if(S.kit==='gm'&&SMP[k]){
    const src=ctx.createBufferSource(),g=ctx.createGain();src.buffer=SMP[k];g.gain.value=a*1.6;
    src.connect(g).connect(bus.drums);src.start(t);
    if(k==='hh'&&ohhSrc){try{ohhSrc.g.gain.setTargetAtTime(0,t,.015)}catch(e){}ohhSrc=null}
    if(k==='ohh')ohhSrc={g};
    return;
  }
  switch(k){
    case 'kick':tone(t,150,48,.42,1.0*a);tone(t,1200,200,.02,.3*a,'triangle');break;
    case 'snare':tone(t,230,170,.12,.45*a,'triangle');noise(t,.2,'highpass',1500,.7,.75*a,.18);break;
    case 'rim':tone(t,1700,1600,.03,.35*a,'square');noise(t,.04,'bandpass',3000,2,.4*a,.04);break;
    case 'clap':for(let i=0;i<3;i++)noise(t+i*.011,.02,'bandpass',1200,1.2,.6*a,.03);noise(t+.033,.2,'bandpass',1200,1.2,.6*a,.18);break;
    case 'hh':noise(t,.05,'highpass',7500,.8,.35*a,.05);break;
    case 'ohh':noise(t,.35,'highpass',7000,.8,.3*a,.32);break;
    case 'ride':noise(t,.6,'bandpass',5200,3,.22*a,.55);tone(t,620,600,.4,.05*a,'square');break;
    case 'crash':noise(t,1.6,'highpass',4500,.5,.45*a,1.5);break;
    case 'tom1':tone(t,260,180,.3,.7*a);break;
    case 'tom2':tone(t,190,130,.32,.7*a);break;
    case 'tom3':tone(t,130,85,.38,.75*a);break;
  }
}
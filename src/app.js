/* ========= 曲データ ========= */
const DEF={v:1,title:'',kit:'gm',countIn:true,bpm:100,key:'C',ts:4,drums:{on:true,style:'8beat',int:'normal',fill:4,swing:0,custom:null},keys:{on:true,snd:'pad',rhy:'whole'},bass:{on:true,rhy:'quarter'},chords:['C','G','Am','F','C','G','Am','F'],sections:[],mel:{on:true,snd:'lead',notes:[],recOn:true,recBeat:0},vol:{drums:80,keys:60,bass:70,mel:70,rec:80,midi:80}};
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone=o=>JSON.parse(JSON.stringify(o));
const r4=v=>+v.toFixed(4);
const MSND={lead:'リード',flute:'フルート風',piano:'ピアノ',epiano:'エレピ',organ:'オルガン'};
let S=clone(DEF),REC=null; // REC = {buf, anchor, bytes, name, mime}:鼻歌の録音
const hist=[],fut=[];
const state=label=>({s:JSON.stringify(S),label,rec:REC,mid:MID});
function snap(label){hist.push(state(label));if(hist.length>80)hist.shift();fut.length=0}
function back(from,to){const h=from.pop();if(!h)return;to.push(state(h.label));S=JSON.parse(h.s);if(REC!==h.rec){REC=h.rec;keepRec()}MID=h.mid;melSel=-1;clampSel();render();save();toast((from===hist?'戻しました:':'やり直しました:')+h.label)}
function change(label,fn){snap(label);fn();clampSel();render();save()}
function save(){keepMid();try{localStorage.setItem('mmkpc.song',JSON.stringify(S))}catch(e){}}
let toastT=0;function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,Math.max(2500,t.length*90))}
function msg(title,body,copy){$('msgT').textContent=title;$('msgB').textContent=body;$('msgCopy').hidden=!copy;$('msgCopy').onclick=()=>copyText(copy);$('msgDlg').showModal()}
async function copyText(t){try{await navigator.clipboard.writeText(t)}catch(e){const a=document.createElement('textarea');a.value=t;(document.querySelector('dialog[open]')||document.body).append(a);a.select();const ok=document.execCommand('copy');a.remove();if(!ok){toast('コピーできませんでした。');return}}toast('コピーしました。')}
function download(data,name,type){const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),30000)}
/* 保存するファイルの名前。先頭に保存した日(例:20261226_曲名) */
const today8=()=>{const d=new Date(),z=v=>String(v).padStart(2,'0');return d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())};
const fileBase=()=>today8()+'_'+((S.title||'無題の曲').replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').trim()||'無題の曲');

/* 録音と持ち込み MIDI は大きいので IndexedDB に残す */
function keepMid(){if(MID===midSaved)return;clearTimeout(midT);midT=setTimeout(async()=>{const m=MID;try{const d=await idb(),t=d.transaction('f','readwrite').objectStore('f');if(m)t.put(m,'mid');else t.delete('mid');midSaved=m}catch(e){}},300)}
async function loadMid(){try{const d=await idb();const v=await new Promise((ok,ng)=>{const r=d.transaction('f').objectStore('f').get('mid');r.onsuccess=()=>ok(r.result);r.onerror=ng});if(v&&!MID&&!hist.length){MID=midSaved=checkMid(v);render();ensureSf().catch(()=>{})}}catch(e){}}
function idb(){return new Promise((ok,ng)=>{const r=indexedDB.open('mmkpc',1);r.onupgradeneeded=()=>r.result.createObjectStore('f');r.onsuccess=()=>ok(r.result);r.onerror=()=>ng(r.error)})}
async function keepRec(){try{const d=await idb(),t=d.transaction('f','readwrite').objectStore('f');if(REC)t.put({bytes:REC.bytes,name:REC.name,mime:REC.mime,anchor:REC.anchor,leak:!!REC.leak},'rec');else t.delete('rec')}catch(e){}}
async function loadRec(){try{const d=await idb();const v=await new Promise((ok,ng)=>{const r=d.transaction('f').objectStore('f').get('rec');r.onsuccess=()=>ok(r.result);r.onerror=ng});if(v&&!REC){REC=await makeRec(v.bytes,v.name,v.mime,v.anchor);REC.leak=!!v.leak;render()}}catch(e){}}
async function makeRec(bytes,name,mime,anchor){if(!initAudio())throw 0;const buf=await new Promise((ok,ng)=>ctx.decodeAudioData(bytes.slice(0),ok,ng));return {buf,anchor,bytes,name,mime}}

/* ========= 小節と区切り ========= */
const SECN=['イントロ','Aメロ','Bメロ','サビ','Cメロ','間奏','ソロ','大サビ','アウトロ'];
const SECC={'イントロ':'#6fa8dc','Aメロ':'#5fd0a0','Bメロ':'#c9b458','サビ':'#ff8a5c','Cメロ':'#b48ce0','間奏':'#7f93ad','ソロ':'#e07fb0','大サビ':'#ff6b6b','アウトロ':'#6fa8dc'};
const secCol=n=>SECC[n]||(k=>SECC[k]||'#9aa6b6')((/intro|イントロ/i.test(n)&&'イントロ')||(/ou?t+ro|ending|アウトロ/i.test(n)&&'アウトロ')||(/sabi|chorus|サビ/i.test(n)&&'サビ')||(/solo|ソロ/i.test(n)&&'ソロ')||(/inter|間奏/i.test(n)&&'間奏')||(/(^|[^a-z])a($|[^a-z])|verse|aメロ/i.test(n)&&'Aメロ')||(/(^|[^a-z])b($|[^a-z])|pre|bメロ/i.test(n)&&'Bメロ')||(/(^|[^a-z])c($|[^a-z])|bridge|cメロ/i.test(n)&&'Cメロ')||'');
let sel={bar:0,h:null,end:0}; // bar〜end(両端を含む)
const beatsPB=()=>stepsPerBar()/4;
function clampSel(){const n=S.chords.length;sel.bar=Math.max(0,Math.min(sel.bar,n-1));sel.end=Math.max(sel.bar,Math.min(sel.end,n-1));if(loopR){loopR.b=Math.min(loopR.b,n);if(loopR.a>=loopR.b)loopR=null}}
const pick=(bar,h=null,end=bar)=>{sel={bar,h,end}};
const secAt=i=>S.sections.findIndex(s=>i>=s.bar-1&&i<s.bar-1+s.bars);
const sortSec=()=>S.sections.sort((a,b)=>a.bar-b.bar);
function setSection(a,b,name){ // a〜b(両端を含む)に名前を付ける。重なる所は削る
  const out=[];
  for(const s of S.sections){const x=s.bar-1,y=x+s.bars-1;if(y<a||x>b){out.push(s);continue}
    if(x<a)out.push({...s,bars:a-x});if(y>b)out.push({name:s.name,bar:b+2,bars:y-b})}
  if(name)out.push({name,bar:a+1,bars:b-a+1});S.sections=out;sortSec()}
let dupR=null;
function shiftNotes(at,n){const T=at*beatsPB(),d=n*beatsPB();S.mel.notes=S.mel.notes.map(([p,s,l])=>[p,s>=T-1e-6||!at?r4(s+d):s,l]);midShift(at,n,dupR);if((S.mel.recBeat||0)>=T-1e-6&&T>0)S.mel.recBeat=r4((S.mel.recBeat||0)+d)}
function insertBars(at,arr,own){
  S.chords.splice(at,0,...arr);
  for(const s of S.sections){const x=s.bar-1;if(x>=at)s.bar+=arr.length;else if(!own&&at<=x+s.bars)s.bars+=arr.length}
  if(at<S.chords.length-arr.length)shiftNotes(at,arr.length);
  if(own){S.sections.push({name:own,bar:at+1,bars:arr.length});sortSec()}
}
function deleteBars(a,b){
  const n=b-a+1,bp=beatsPB(),A=a*bp,B=(b+1)*bp;
  midCut(a,b);S.chords.splice(a,n);
  S.sections=S.sections.map(s=>{const x=s.bar-1,y=x+s.bars;const cut=Math.max(0,Math.min(y,b+1)-Math.max(x,a));return {...s,bar:(x>b?x-n:Math.min(x,a))+1,bars:s.bars-cut}}).filter(s=>s.bars>0);
  S.mel.notes=S.mel.notes.filter(([,s])=>s<A-1e-6||s>=B-1e-6).map(([p,s,l])=>[p,s>=B-1e-6?r4(s-n*bp):s,l]);
  if((S.mel.recBeat||0)>=B)S.mel.recBeat=r4(S.mel.recBeat-n*bp);
}
function dupSection(i){const s=S.sections[i];if(S.chords.length+s.bars>MAXBARS){toast(MAXBARS+' 小節までです。');return}
  change('区切りを複製',()=>{const a=s.bar-1,at=a+s.bars,bp=beatsPB(),ns=S.mel.notes.filter(n=>n[1]>=a*bp-1e-6&&n[1]<at*bp-1e-6).map(([p,t,l])=>[p,r4(t+s.bars*bp),l]);
    dupR=[a,at];const tail=at>=S.chords.length;insertBars(at,S.chords.slice(a,at),s.name);if(tail)midShift(at,s.bars,dupR);dupR=null;S.mel.notes=S.mel.notes.concat(ns).sort((x,y)=>x[1]-y[1]);pick(at,null,at+s.bars-1)})}

/*SFJS*/
/* ========= 再生 ========= */
let countPending=false,playing=false,timer=null,nextTime=0,step=0,barNo=0,pos=0,lastPb=-9,loopR=null,cur=null,prevVoice=null,recSrc=null,soloSrc=null;
const vq=[];
function stopRec(at){if(recSrc){try{recSrc.stop(at||0)}catch(e){}recSrc=null}}
/* 1 小節ぶんのコード・ベース・メロディ */
function playParts(pb,T,beats,spb,withMel=S.mel.on){
  const parts=(S.chords[pb]||'').split(' ').filter(Boolean);let last=null;const seg=beats/Math.max(1,parts.length);
  const divOf=r=>({whole:seg,half:Math.min(2,seg),quarter:Math.min(1,seg),'8th':.5}[r]||seg);
  parts.forEach((sym,i)=>{
    const ch=sym==='%'||sym==='-'?last:parseChord(sym);if(!ch)return;last=ch;const t0=T+i*seg*spb;
    if(S.keys.on){const v=voice(ch,prevVoice);prevVoice=v;const div=divOf(S.keys.rhy);
      for(let b=0;b<seg-1e-6;b+=div)v.forEach(m=>keyNote(m,t0+b*spb,div*spb*(S.keys.rhy==='whole'?.98:.85),b===0?88:72,S.keys.snd))}
    if(S.bass.on){const bm=40+((ch.bass-4+12)%12),div=divOf(S.bass.rhy);for(let b=0;b<seg-1e-6;b+=div)bassNote(bm,t0+b*spb,div*spb*.9,b===0?110:90)}
  });
  if(withMel){const b0=pb*beats;for(const [p,st,l] of S.mel.notes)if(st>=b0-1e-6&&st<b0+beats-1e-6)keyNote(p,T+(st-b0)*spb,l*spb*.95,96,S.mel.snd,bus.mel)}
}
/* 録音:曲の途中から始めても、合う位置から鳴らす */
function playRec(pb,T,beats,spb,jump){
  if(!REC)return;if(jump)stopRec(T);
  const dt=beatSec(S.mel.recBeat||0)-beatSec(pb*beats)-REC.anchor;
  if(dt>=beats*spb-1e-6||(!jump&&dt<0)||-dt>=REC.buf.duration)return;
  stopRec(T);const s=ctx.createBufferSource();s.buffer=playBuf();s.connect(bus.rec);
  if(dt>=0)s.start(T+dt);else s.start(T,-dt);recSrc=s;
}
function barStart(){
  if(recM)return recBar();
  const n=stepsPerBar(),beats=n/4;let spb=spbOf(Math.min(pos,S.chords.length-1));
  if(countPending){countPending=false;const hh=[];for(let i=0;i<n;i++)hh.push(i%4===0?'x':'.');
    cur={n,spb,beats,hits:S.countIn?{hh}:{},pb:-1,t0:nextTime,count:true};
    if(pos===0){playParts(-1,nextTime,beats,spb);if(S.mel.recOn&&preVoice()){playRec(-1,nextTime,beats,spb,true);lastPb=-1}}return} // 食って入る歌は、カウントの小節から鳴らす
  const N=S.chords.length;let a=0,b=N;if(loopR){a=loopR.a;b=loopR.b}
  if(pos<a||pos>=b)pos=a;
  const pb=pos;pos++;spb=spbOf(pb);
  cur={n,spb,beats,hits:S.drums.on?barHits(barNo,N):{},pb,t0:nextTime};
  playParts(pb,nextTime,beats,spb);playMid(pb,nextTime,beats,spb);
  if(S.mel.recOn)playRec(pb,nextTime,beats,spb,pb!==lastPb+1);
  lastPb=pb;barNo++;
  if(a===0&&pos>=b&&N>1){ // くり返しで頭に戻る前の小節に、食い込みの音を重ねる
    if(S.mel.on)playParts(-1,nextTime,beats,spb);
    if(S.mel.recOn&&preVoice()&&beatSec(S.mel.recBeat||0)-REC.anchor+REC.buf.duration<beatSec(pb*beats)+.3){playRec(-1,nextTime,beats,spb,true)}}
}
function tick(){
  while(playing&&nextTime<ctx.currentTime+(recM?.5:.18)){
    if(step===0)barStart();
    const t=cur.t0+swingPos(step,cur.n)*cur.spb;
    for(const k in cur.hits){const c=cur.hits[k][step];if((c==='x'||c==='o')&&t>ctx.currentTime-.03)drum(k,t,c==='x'?2:1,cur.count?2.2:1)} // 処理が遅れたとき、過ぎた音をまとめて連打しない
    vq.push({t,pb:cur.pb,step,spb:cur.spb});step++;
    if(step>=cur.n){step=0;nextTime=cur.t0+cur.beats*cur.spb}else nextTime=cur.t0+(step/4)*cur.spb;
  }
}
/* 録音中の 1 小節:カウント → 伴奏(または拍の音だけ)。前のメロディと録音は鳴らさない */
function recBar(){
  const n=stepsPerBar(),beats=n/4,N=S.chords.length,hh=[];for(let i=0;i<n;i++)hh.push(i%4===0?'x':'.');
  if(countPending){countPending=false;cur={n,spb:spbOf(pos%N),beats,hits:{hh},pb:-1,t0:nextTime,count:true};return}
  if(recM.t0==null){recM.t0=nextTime;const m=recM;setTimeout(()=>{if(recM===m)$('recState').textContent='録音中'},Math.max(0,(nextTime-ctx.currentTime)*1000))}
  else if(MID&&pos>=N){setTimeout(()=>recEnd(true),Math.max(0,(nextTime-ctx.currentTime)*1000));cur={n,spb:60,beats,hits:{},pb:N-1,t0:nextTime};return} // 持ち込み曲は最後まで来たら終える
  const pb=pos%N,spb=spbOf(pb);pos++;cur={n,spb,beats,hits:recM.back?(S.drums.on?barHits(barNo,N):{}):{hh},pb,t0:nextTime};barNo++;
  if(recM.back){playParts(pb,nextTime,beats,spb,false);playMid(pb,nextTime,beats,spb)}
}
let waitSf=false;
function start(from){
  if(MID&&!SF){unlock();if(waitSf)return;waitSf=true;toast('音を準備しています…');ensureSf().then(()=>{waitSf=false;$('toast').hidden=true;start(from)},()=>{waitSf=false;toast('このブラウザでは持ち込み MIDI の音を鳴らせません。Chrome か Edge の新しい版で開いてください。')});return}
  unlock();if(!ctx){toast('このブラウザでは音が出せません。');return}
  if(playing)stop();stopSolo();
  playing=true;step=0;pos=from??(loopR?loopR.a:0);countPending=S.countIn||!!recM||(pos===0&&hasPre());barNo=pos;lastPb=-9;prevVoice=null;ohhSrc=null;if(REC&&!recM)playBuf();nextTime=ctx.currentTime+(recM?.35:.1);
  timer=setInterval(tick,25);tick();$('play').textContent='■';$('play').classList.add('on');$('play').setAttribute('aria-label','停止');
}
function stop(){
  if(recM&&recM.st==='rec')recEnd(false);
  if(!playing)return;playing=false;clearInterval(timer);vq.length=0;recSrc=null;
  const old=sess;old.gain.setTargetAtTime(0,ctx.currentTime,.02);setTimeout(()=>old.disconnect(),200);newSession();
  $('play').textContent='▶';$('play').classList.remove('on');$('play').setAttribute('aria-label','再生');
  $('posV').textContent=(sel.bar+1)+' : 1';$('posL').textContent='小節:拍';markNow(-1,-1);$('ph').hidden=true;
}
function stopSolo(){if(soloSrc){try{soloSrc.stop()}catch(e){}soloSrc=null}$('mOrig').textContent='録音だけ聴く'}
function frame(){
  if(playing){let e=null;while(vq.length&&vq[0].t<=ctx.currentTime)e=vq.shift();
    if(e){const bt=Math.floor(e.step/4)+1;$('posV').textContent=e.pb<0?'· '+bt+' ·':(e.pb+1)+' : '+bt;$('posL').textContent=e.pb<0?'カウント':'小節:拍';markNow(e.pb,e.pb<0?-1:e.step);
      if(e.pb>=0||preB()){const x=X(e.pb*beatsPB()+e.step/4),w=$('melWrap');$('ph').hidden=false;$('ph').style.left=x+'px';if(!drag&&(x<w.scrollLeft||x>w.scrollLeft+w.clientWidth-40))w.scrollLeft=Math.max(0,x-20)}}}
  requestAnimationFrame(frame);
}
let nowBar=-1,nowStep=-1;
function markNow(pb,st){
  if(pb!==nowBar){const pr=$('prog');pr.querySelectorAll('.bar.now').forEach(b=>b.classList.remove('now'));
    const b=pb>=0&&pr.querySelector('.bar[data-b="'+pb+'"]');if(b){b.classList.add('now');showBar(b)}nowBar=pb}
  if(MID&&pb>=0){const c=$('midList').querySelector('canvas');if(c){$('mph').hidden=false;$('mph').style.left=(c.offsetLeft+c.clientWidth*(pb+Math.max(0,st)/stepsPerBar())/S.chords.length)+'px'}}else $('mph').hidden=true;
  if(st!==nowStep){document.querySelectorAll('.cell.ph').forEach(c=>c.classList.remove('ph'));if(st>=0)document.querySelectorAll('.cell[data-s="'+st+'"]').forEach(c=>c.classList.add('ph'));nowStep=st}
}
function showBar(b){const pr=$('prog'),y=b.getBoundingClientRect().top-pr.getBoundingClientRect().top+pr.scrollTop;if(y<pr.scrollTop+30||y+b.offsetHeight>pr.scrollTop+pr.clientHeight)pr.scrollTop=y-36}

/* ========= 画面 ========= */
const opts=o=>Object.entries(o).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('');
$('melSnd').innerHTML=opts(MSND);$('keysSnd').innerHTML=opts(SOUNDS);
$('keysRhy').innerHTML=$('bassRhy').innerHTML=opts({whole:'のばす(白玉)',half:'2 分音符',quarter:'4 分音符','8th':'8 分音符'});
$('mix').innerHTML=[['drums','ドラム'],['keys','キーボード'],['bass','ベース'],['mel','メロディ'],['rec','録音の声'],['midi','持ち込み MIDI']].map(([k,n])=>'<span data-m="'+k+'">'+n+'</span><input type="range" min="0" max="100" data-v="'+k+'" aria-label="'+n+'の音量"><output id="v_'+k+'"></output>').join('');
$('preset').innerHTML+=PRESETS.map((p,i)=>'<option value="'+i+'">'+p[0]+'</option>').join('');
const cols=()=>S.ts===3?(innerWidth>=1100?12:innerWidth>=760?8:4):innerWidth>=1400?16:innerWidth>=760?8:4;
function secOptions(name){const l=[...SECN];if(name&&!l.includes(name))l.unshift(name);return l.map(n=>'<option'+(n===name?' selected':'')+'>'+esc(n)+'</option>').join('')+'<option value="*">名前を入力…</option><option value="">区切りを外す</option>'}
function renderSong(){
  const C=cols(),N=S.chords.length,pr=$('prog'),st=pr.scrollTop;let h='',i=0;
  while(i<N){
    const si=secAt(i),s=S.sections[si];let len;
    if(s)len=Math.min(s.bar-1+s.bars,N)-i;else{const nx=S.sections.find(q=>q.bar-1>i);len=(nx?nx.bar-1:N)-i}
    const w=Math.min(len,C),lp=loopR&&loopR.a===i&&loopR.b===i+len;
    h+='<div class="blk" style="width:'+(w/C*100)+'%;--c:'+(s?secCol(s.name):'#0000')+'">'+(s?'<div class="bh"><select data-sn="'+si+'" aria-label="区切りの名前">'+secOptions(s.name)+'</select><span class="info">'+(len>3?len+' 小節':'')+'</span>'+(len>1?'<button data-lp="'+si+'" aria-pressed="'+lp+'" title="ここだけくり返し再生">くり返す</button>':'')+(len>2?'<button data-dup="'+si+'" title="同じものを後ろに増やす">複製</button>':'')+'</div>':S.sections.length?'<div class="bh no">区切りなし</div>':'')+'<div class="bg" style="grid-template-columns:repeat('+w+',minmax(0,1fr))">';
    for(let k=i;k<i+len;k++){const c=S.chords[k],ps=c.split(' '),on=k>=sel.bar&&k<=sel.end,one=k===sel.bar;
      h+='<div class="bar'+(on?' rng':'')+(loopR&&(k<loopR.a||k>=loopR.b)?' out':'')+'" data-b="'+k+'" role="button" tabindex="'+(one?0:-1)+'" aria-label="'+(k+1)+' 小節目 '+esc(c||'コードなし')+'"><small>'+(k+1)+'</small>'+(ps.length>1?'<div class="hv'+(ps.length>2?' q':'')+'">'+ps.map((x,j)=>j&&x===ps[j-1]&&!(one&&(sel.h===j||sel.h===j-1))?'':'<span data-h="'+j+'" class="'+(one&&sel.h===j?'hs':'')+'">'+esc(x)+'</span>').join('')+'</div>':'<b>'+esc(c||'—')+'</b>')+'</div>'}
    h+='</div></div>';i+=len;
  }
  pr.innerHTML=h+'<button class="addbar" id="addTile">＋ 小節</button>';pr.scrollTop=st;
}
function selText(){const a=sel.bar+1,b=sel.end+1;$('selInfo').textContent=(a===b?a+' 小節目を選択中':a+'〜'+b+' 小節目を選択中')+'(全 '+S.chords.length+' 小節・約 '+fmtTime(barsTime(0,S.chords.length))+')'}
const fmtTime=s=>Math.floor(s/60)+':'+String(Math.round(s%60)%60).padStart(2,'0');
function render(){
  if(document.activeElement!==$('title'))$('title').value=S.title;
  if(document.activeElement!==$('bpm'))$('bpm').value=S.bpm;
  $('undo').disabled=$('mUndo').disabled=!hist.length;$('melSec').classList.toggle('closed',!melOpen);document.body.classList.toggle('melClosed',!melOpen);$('melTog').setAttribute('aria-expanded',melOpen);$('melArr').textContent=melOpen?'▼':'▶';$('redo').disabled=!fut.length;
  const f=document.activeElement&&document.activeElement.classList.contains('bar');
  renderSong();selText();if(f)focusBar();
  const cs=secAt(sel.bar);$('secSel').innerHTML='<option value="-" selected>区切りを付ける…</option>'+secOptions('');$('secSel').value='-';
  const lsel=!!loopR&&loopR.a===sel.bar&&loopR.b===sel.end+1;$('loopSel').setAttribute('aria-pressed',!!loopR);$('loopSel').textContent=loopR?'くり返しをやめる':'選んだ所をくり返す';
  if(!playing)$('posV').textContent=(sel.bar+1)+' : 1';
  renderPal();
  $('keysOn').checked=S.keys.on;$('keysSnd').value=S.keys.snd;$('keysRhy').value=S.keys.rhy;$('bassOn').checked=S.bass.on;$('bassRhy').value=S.bass.rhy;
  $('styles').innerHTML=Object.entries(STYLES).map(([k,v])=>'<button data-st="'+k+'" aria-pressed="'+(!S.drums.custom&&S.drums.style===k)+'">'+v.n+'</button>').join('')+(S.drums.custom?'<button aria-pressed="true">カスタム</button>':'');
  $('ints').innerHTML=Object.entries(INTS).map(([k,v])=>'<button data-it="'+k+'" aria-pressed="'+(S.drums.int===k)+'">'+v+'</button>').join('');
  $('fill').value=String(S.drums.fill);$('drumsOn').checked=S.drums.on;$('countIn').checked=S.countIn;$('kit').value=S.kit;
  $('swing').value=S.drums.swing;$('swingV').textContent=S.drums.swing+'%';
  $('drumInfo').textContent='マスを押すとリズムを変えられます'+(smpState==='failed'?'(生ドラム風の音を読めず、シンセで鳴らします)':'');
  const n=stepsPerBar(),p=basePattern(),rows=ROWS_ORDER.filter(k=>p[k]||['kick','snare','hh'].includes(k));
  $('grid').style.setProperty('--n',n);
  $('grid').innerHTML=rows.map(k=>{const s=grid(p[k]||'',n);return '<div class="lab">'+DRUMS[k].n+'</div>'+[...s].map((c,i)=>'<button tabindex="-1" class="cell'+(i%4===0?' beat':'')+(c==='x'?' v2':c==='o'?' v1':'')+'" data-k="'+k+'" data-s="'+i+'" aria-label="'+DRUMS[k].n+' '+(i+1)+'"></button>').join('')}).join('');
  nowBar=nowStep=-2;
  document.querySelectorAll('[data-v]').forEach(e=>{e.value=S.vol[e.dataset.v];$('v_'+e.dataset.v).textContent=S.vol[e.dataset.v]});
  renderMid();document.querySelectorAll('[data-m=midi],[data-v=midi],#v_midi').forEach(e=>e.hidden=!MID);
  drawMel();fitProg();applyVol();applyMid();
}
/* 曲の流れの高さ:ほかの欄を閉じたぶんだけ広く使う */
function fitProg(){const H=id=>{const e=$(id);return e.hidden?0:e.offsetHeight+8},v=innerHeight-document.querySelector('header').offsetHeight-H('guide')-H('melSec')-H('midSec')-Math.min(230,H('low'))-86;$('prog').style.setProperty('--ph',Math.max(innerWidth<760?230:170,v)+'px')}
function focusBar(){const b=$('prog').querySelector('.bar[data-b="'+sel.bar+'"]');if(b){b.focus({preventScroll:true});showBar(b)}}
function curSym(){const ps=(S.chords[sel.bar]||'').split(' ');return ps.length>1&&sel.h!=null?ps[sel.h]:ps[0]}
const qualOf=s=>(String(s||'').match(/^[A-G][#b]?(.*?)(\/|$)/)||[])[1];
function renderPal(){
  $('keySel').value=KEYS.includes(S.key)?S.key:'C';
  $('dia').innerHTML=diatonic().map(d=>'<button data-c="'+esc(d.sym)+'">'+esc(d.sym)+'<small>'+d.rn+'</small></button>').join('');
  const c=parseChord(curSym()||''),q=c?qualOf(curSym()):null;
  document.querySelectorAll('#roots button').forEach(b=>b.classList.toggle('on',!!c&&+b.dataset.r===c.root));
  document.querySelectorAll('#quals button').forEach(b=>b.classList.toggle('on',q===b.dataset.q));
  $('cSplit').textContent=(S.chords[sel.bar]||'').includes(' ')?'1 つにまとめる':'半分に分ける';
  $('cDel').disabled=sel.end-sel.bar+1>=S.chords.length;
}

/* ========= 操作:上段 ========= */
let dragA=null;
const hOf=i=>(S.chords[i]||'').includes(' ')?0:null;
$('prog').addEventListener('pointerdown',e=>{
  if(e.pointerType==='touch')return; // 指の操作は下の touch 用で受ける(スクロールと区別するため)
  const b=e.target.closest('.bar');if(!b||e.button)return;const i=+b.dataset.b,h=e.target.closest('[data-h]');
  if(e.shiftKey){pick(Math.min(sel.bar,i),null,Math.max(sel.end,i));dragA=null}else{pick(i,h?+h.dataset.h:hOf(i));dragA=i}
  e.preventDefault();unlock();render();focusBar();if(!playing&&dragA!=null)previewChord(curSym());
});
const markRange=()=>{document.querySelectorAll('.bar').forEach(x=>x.classList.toggle('rng',+x.dataset.b>=sel.bar&&+x.dataset.b<=sel.end));selText()};
/* 指:タップ = 1 つ選ぶ、長押ししてなぞる = 範囲、「ここから範囲を選ぶ」→ 最後の小節をタップ = 範囲 */
let rngMode=false;
function setRng(on){rngMode=on;$('rngBtn').setAttribute('aria-pressed',on);$('rngBtn').textContent=on?'最後の小節をタップ':'ここから範囲を選ぶ';$('prog').classList.toggle('picking',on)}
$('rngBtn').onclick=()=>setRng(!rngMode);
$('prog').addEventListener('contextmenu',e=>{if(e.target.closest('.bar')&&matchMedia('(any-pointer:coarse)').matches)e.preventDefault()});
$('prog').addEventListener('touchstart',e=>{
  const b=e.target.closest('.bar');if(!b||e.touches.length>1)return;
  const i=+b.dataset.b,h=e.target.closest('[data-h]'),hi=h?+h.dataset.h:null,t0=e.touches[0],x0=t0.clientX,y0=t0.clientY,el=e.target,pr=$('prog');let st='wait',y=y0,x=x0,sc=0;
  const at=()=>{const q=document.elementFromPoint(x,y),c=q&&q.closest('.bar');if(c){const k=+c.dataset.b;pick(Math.min(i,k),null,Math.max(i,k));markRange()}};
  const tm=setTimeout(()=>{st='range';setRng(false);pick(i);markRange();if(navigator.vibrate)navigator.vibrate(25);
    sc=setInterval(()=>{const r=pr.getBoundingClientRect(),d=y>r.bottom-28?8:y<r.top+28?-8:0;if(d){pr.scrollTop+=d;at()}},30)},380);
  const mv=v=>{x=v.touches[0].clientX;y=v.touches[0].clientY;if(st==='range'){v.preventDefault();at()}else if(Math.hypot(x-x0,y-y0)>10){st='scroll';clearTimeout(tm)}};
  const end=v=>{clearTimeout(tm);clearInterval(sc);el.removeEventListener('touchmove',mv);el.removeEventListener('touchend',end);el.removeEventListener('touchcancel',end);
    if(st==='range'){v.preventDefault();render()}
    else if(st==='wait'&&v.type==='touchend'){v.preventDefault();unlock();
      if(rngMode){setRng(false);pick(Math.min(sel.bar,i),null,Math.max(sel.bar,i));render()}
      else{pick(i,hi!=null?hi:hOf(i));render();if(!playing)previewChord(curSym())}}};
  el.addEventListener('touchmove',mv,{passive:false});el.addEventListener('touchend',end,{passive:false});el.addEventListener('touchcancel',end);
},{passive:true});
$('prog').addEventListener('pointerover',e=>{if(dragA==null||!(e.buttons&1))return;const b=e.target.closest('.bar');if(!b)return;const i=+b.dataset.b;
  if(i===dragA&&sel.bar===sel.end)return;pick(Math.min(dragA,i),null,Math.max(dragA,i));markRange()});
addEventListener('pointerup',()=>{if(dragA!=null){const r=sel.end>sel.bar;dragA=null;if(r)render()}});
$('prog').addEventListener('click',e=>{
  const l=e.target.closest('[data-lp]'),d=e.target.closest('[data-dup]');
  if(e.target.closest('#addTile')){if(S.chords.length>=MAXBARS)return toast(MAXBARS+' 小節までです。');change('小節を足す',()=>{insertBars(S.chords.length,[S.chords[S.chords.length-1].split(' ').pop()]);pick(S.chords.length-1)})}
  else if(l){const s=S.sections[+l.dataset.lp],a=s.bar-1,b=a+s.bars;loopR=loopR&&loopR.a===a&&loopR.b===b?null:{a,b};pick(a,null,b-1);if(loopR)start();render()}
  else if(d)dupSection(+d.dataset.dup);
});
function askName(cb){$('nameIn').value='';$('nameDlg').returnValue='';$('nameDlg').showModal();$('nameDlg').onclose=()=>{const v=$('nameIn').value.trim();if($('nameDlg').returnValue==='ok'&&v)cb(v);else render()}}
$('prog').addEventListener('change',e=>{const s=e.target.closest('[data-sn]');if(!s)return;const i=+s.dataset.sn;
  const set=v=>change(v?'区切りの名前':'区切りを外す',()=>{if(v)S.sections[i].name=v;else S.sections.splice(i,1)});
  if(s.value==='*')askName(set);else set(s.value)});
$('secSel').onchange=e=>{const v=e.target.value;if(v==='-')return;let a=sel.bar,b=sel.end;
  if(a===b){const i=secAt(a);if(i>=0){a=S.sections[i].bar-1;b=a+S.sections[i].bars-1}else if(v){const nx=S.sections.find(q=>q.bar-1>a);b=(nx?nx.bar-1:S.chords.length)-1}} // 1 小節だけ選んだときは、次の区切り(または最後)まで
  const go=n=>change(n?'区切りを付ける':'区切りを外す',()=>{setSection(a,b,n);pick(a,null,b)});if(v==='*')askName(go);else go(v)};
$('playSel').onclick=()=>{if(loopR&&(sel.bar<loopR.a||sel.bar>=loopR.b))loopR=null;start(sel.bar);render()};
$('loopSel').onclick=()=>{if(loopR)loopR=null;else{loopR={a:sel.bar,b:sel.end+1};start()}render()};
$('play').onclick=()=>playing?stop():start();
const setBpm=v=>{v=Math.max(40,Math.min(240,Math.round(v)||S.bpm));if(v===S.bpm){$('bpm').value=v;return}change('速さ',()=>S.bpm=v);if(REC&&S.mel.recOn)toast('録音の声は伸び縮みしないので、速さを変えるとずれることがあります。')};
$('bpmDn').onclick=()=>setBpm(S.bpm-2);$('bpmUp').onclick=()=>setBpm(S.bpm+2);$('bpm').onchange=e=>setBpm(+e.target.value);$('bpm').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('title').onchange=e=>change('曲名',()=>S.title=e.target.value.trim());
$('undo').onclick=()=>back(hist,fut);$('redo').onclick=()=>back(fut,hist);

/* ========= 操作:コード ========= */
function previewChord(sym){const c=parseChord(sym||'');if(!c||!ctx||ctx.state!=='running'||playing)return;voice(c,null).forEach(m=>keyNote(m,ctx.currentTime+.01,.7,80,S.keys.snd))}
function putChord(sym,adv=true){
  change('コード',()=>{
    if(sel.end>sel.bar){for(let i=sel.bar;i<=sel.end;i++)S.chords[i]=sym;return}
    const ps=(S.chords[sel.bar]||'').split(' ');if(ps.length>1&&sel.h!=null&&sym)ps[sel.h]=sym;else ps.splice(0,ps.length,sym);S.chords[sel.bar]=ps.join(' ');
    if(adv){if(ps.length>1&&sel.h<ps.length-1)sel.h++;else if(sel.bar<S.chords.length-1)pick(sel.bar+1,hOf(sel.bar+1))}
  });
  previewChord(sym);const b=$('prog').querySelector('.bar[data-b="'+sel.bar+'"]');if(b&&!playing)showBar(b);
}
$('dia').onclick=e=>{const b=e.target.closest('[data-c]');if(b){unlock();putChord(b.dataset.c)}};
$('roots').onclick=e=>{const b=e.target.closest('[data-r]');if(b){unlock();putChord(NOTE_NAMES[+b.dataset.r]+(qualOf(curSym())||''),false)}};
$('quals').onclick=e=>{const b=e.target.closest('[data-q]');if(b){unlock();const c=parseChord(curSym()||'')||{root:keyInfo().root};putChord(NOTE_NAMES[c.root]+b.dataset.q,false)}};
$('sev').onchange=()=>renderPal();
$('keySel').onchange=e=>change('キー',()=>S.key=e.target.value);
const trans=n=>change('移調',()=>{S.chords=S.chords.map(b=>trSym(b,n));S.key=trSym(S.key,n);S.mel.notes=S.mel.notes.map(([p,s,l])=>[Math.max(24,Math.min(108,p+n)),s,l]);midMap(p=>p.drum?p:{...p,notes:p.notes.map(q=>[Math.max(0,Math.min(127,q[0]+n)),...q.slice(1)])});if(REC&&S.mel.recOn)toast('録音の声の高さは変わりません。')});
$('trUp').onclick=()=>trans(1);$('trDn').onclick=()=>trans(-1);
$('cSplit').onclick=()=>change('分ける',()=>{sel.end=sel.bar;const ps=(S.chords[sel.bar]||S.key.replace(/m$/,'')).split(' ');if(ps.length>1){S.chords[sel.bar]=ps[0];sel.h=null}else{S.chords[sel.bar]=ps[0]+' '+ps[0];sel.h=1}});
$('cSame').onclick=()=>{const p=sel.h>0?S.chords[sel.bar].split(' ')[sel.h-1]:(S.chords[sel.bar-1]||'').split(' ').pop();if(p)putChord(p)};
$('cRest').onclick=()=>putChord('');
$('cIns').onclick=()=>{if(S.chords.length>=MAXBARS)return toast(MAXBARS+' 小節までです。');change('小節を足す',()=>{const at=sel.end+1;insertBars(at,[S.chords[sel.end].split(' ').pop()]);pick(at)})};
$('cDel').onclick=()=>change('小節を消す',()=>{deleteBars(sel.bar,sel.end);pick(Math.min(sel.bar,S.chords.length-1))});
function putRun(arr,label){ // 選んだ小節から順に入れる。範囲を選んでいればその中をくり返しで埋める
  const a=sel.bar,n=sel.end>a?sel.end-a+1:arr.length;if(a+n>MAXBARS)return toast(MAXBARS+' 小節までです。');
  change(label,()=>{const over=a+n-S.chords.length;if(over>0)insertBars(S.chords.length,Array(over).fill('C'));for(let i=0;i<n;i++)S.chords[a+i]=arr[i%arr.length];pick(a,null,a+n-1)})}
$('preset').onchange=e=>{const p=PRESETS[+e.target.value],v=e.target.value;e.target.value='';if(v===''||!p)return;const t=keyInfo().major,sym=([d,q])=>NOTE_NAMES[(t+d)%12]+q;putRun(p[1].map(x=>Array.isArray(x[0])?x.map(sym).join(' '):sym(x)),'よくある進行')};
$('progSet').onclick=()=>{const b=splitBars($('progIn').value),bad=validBars(b);if(!b.length)return;if(bad.length)return toast('読めないコード:'+bad.join(', '));putRun(b,'コード進行')};
$('progIn').onkeydown=e=>{if(e.key==='Enter')$('progSet').click()};

/* ========= 操作:ドラム・音 ========= */
const bind=(id,label,fn)=>$(id).onchange=e=>change(label,()=>fn(e.target.type==='checkbox'?e.target.checked:e.target.value));
bind('keysOn','キーボード',v=>S.keys.on=v);bind('keysSnd','音色',v=>S.keys.snd=v);bind('keysRhy','リズム',v=>S.keys.rhy=v);bind('bassOn','ベース',v=>S.bass.on=v);bind('bassRhy','ベースのリズム',v=>S.bass.rhy=v);
bind('fill','フィル',v=>S.drums.fill=+v);bind('drumsOn','ドラム',v=>S.drums.on=v);bind('countIn','カウント',v=>S.countIn=v);bind('kit','ドラムの音',v=>S.kit=v);bind('swing','ハネ',v=>S.drums.swing=+v);
bind('melOn','メロディ',v=>S.mel.on=v);bind('melSnd','メロディの音色',v=>S.mel.snd=v);
$('recOn').onchange=e=>{change('録音の声',()=>S.mel.recOn=e.target.checked);if(!S.mel.recOn)stopRec();else lastPb=-9};
$('swing').oninput=e=>$('swingV').textContent=e.target.value+'%';
$('styles').onclick=e=>{const b=e.target.closest('[data-st]');if(!b)return;const w=b.dataset.st==='waltz';if(MID&&w!==(stepsPerBar()===12)){if(w)return toast('持ち込み MIDI が 4 拍子なので、ワルツは使えません。')}if(!MID&&w!==(stepsPerBar()===12)&&S.mel.notes.length)toast('拍子が変わったので、メロディの位置が小節とずれます。');
  change('ドラムの型',()=>{S.drums.style=b.dataset.st;S.drums.custom=null;S.drums.swing=STYLES[b.dataset.st].swing;if(!MID)S.ts=w?3:4})};
$('ints').onclick=e=>{const b=e.target.closest('[data-it]');if(b)change('強さ',()=>S.drums.int=b.dataset.it)};
$('grid').onclick=e=>{const c=e.target.closest('.cell');if(!c)return;const k=c.dataset.k,i=+c.dataset.s,n=stepsPerBar();
  change('ドラムの手直し',()=>{const p=clone(basePattern()),s=[...grid(p[k]||'',n)];s[i]=s[i]==='.'?'x':s[i]==='x'?'o':'.';p[k]=s.join('');for(const q in p)p[q]=grid(p[q],n);S.drums.custom=p});if(playing===false&&ctx)drum(k,ctx.currentTime+.01,2)};
let mixB=null; // 音量も「戻す」の対象にする(つまみを動かし始める前の状態を覚えておく)
$('mix').oninput=e=>{if(!mixB)mixB=state('音量');const k=e.target.dataset.v;S.vol[k]=+e.target.value;$('v_'+k).textContent=e.target.value;applyVol();applyMid()};$('mix').onchange=()=>{if(mixB){hist.push(mixB);if(hist.length>80)hist.shift();fut.length=0;mixB=null}render();save()};

/* ========= 操作:鼻歌 ========= */
const melStat=t=>$('melStat').textContent=t;
$('melFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)loadHum(f)};
function humTrack(buf){
    const sr=8000,ratio=buf.sampleRate/sr,len=Math.floor(buf.length/ratio),x=new Float32Array(len);
    for(let c=0;c<buf.numberOfChannels;c++){const ch=buf.getChannelData(c);for(let i=0;i<len;i++){let a=0;const j0=Math.floor(i*ratio),j1=Math.floor((i+1)*ratio);for(let j=j0;j<j1;j++)a+=ch[j];x[i]+=a/Math.max(1,j1-j0)/buf.numberOfChannels}}
    return yinTrack(x,sr);
}
/* 録音を、今の感度・まとめ方・そろえ方で音符にする。base = 録音の基準点を置く拍 */
const humSigs=new Set();try{humSigs.add(localStorage.getItem('mmkpc.sig')||'')}catch(e){} // 自動で読み取ったままの音符かどうかの目印
function humNotes(rec,base){
  if(!rec.tr)rec.tr=humTrack(rec.buf);const b0=Math.max(0,Math.floor(base/beatsPB())),t2b=beatClock(b0),u=60/S.bpm;
  const raw=framesToNotes(rec.tr).map(r=>{const a=t2b(r.t-rec.anchor),b=t2b(r.t+r.d-rec.anchor);return {t:a*u,d:(b-a)*u,m:r.m}});
  const ns=raw.length?placeNotes(raw,0).map(([p,s,l])=>[p,r4(s+base),l]).filter(n=>n[1]+n[2]>minB()+.05).map(([p,s,l])=>s<minB()?[p,minB(),r4(l+s-minB())]:[p,s,l]):[];
  const g=JSON.stringify(ns);humSigs.add(g);try{localStorage.setItem('mmkpc.sig',g)}catch(e){}return ns}
function reread(force){
  if(!REC||recM)return;if(!force&&S.mel.notes.length&&!humSigs.has(JSON.stringify(S.mel.notes)))return toast('音符を動かしたり直したりしたあとなので、そのままにしました。\n今の設定で読み直すときは「読み直す」を押してください。');
  const ns=humNotes(REC,S.mel.recBeat||0);if(JSON.stringify(ns)!==JSON.stringify(S.mel.notes))change('鼻歌を読み直す',()=>{S.mel.notes=ns;melSel=-1});melStat('音符 '+ns.length+' 個にしました。')}
const saveHum=()=>{try{localStorage.setItem('mmkpc.hum',JSON.stringify(humOpt))}catch(e){}};
$('humSens').value=humOpt.sens;$('humJoin').value=humOpt.join;
$('humSens').onchange=e=>{humOpt.sens=+e.target.value;saveHum();reread()};$('humJoin').onchange=e=>{humOpt.join=+e.target.value;saveHum();reread()};$('humRe').onclick=()=>reread(true);
let melOpen=true;try{melOpen=localStorage.getItem('mmkpc.melOpen')!=='0'}catch(e){}
$('melTog').onclick=()=>{melOpen=!melOpen;try{localStorage.setItem('mmkpc.melOpen',melOpen?'1':'0')}catch(e){}render()};
$('mUndo').onclick=()=>$('undo').click();
async function loadHum(f){
  if(!melOpen){melOpen=true;render()}unlock();if(!ctx)return melStat('このブラウザでは音を扱えません。');
  if(f.size>60e6)return melStat('ファイルが大きすぎます。2 分までの録音にしてください。');
  melStat('読み込み中…');
  try{
    const bytes=await f.arrayBuffer(),rec=await makeRec(bytes,f.name,f.type,0),buf=rec.buf;
    if(buf.duration>120)return melStat('録音が長すぎます(2 分まで)。短く区切ってください。');
    melStat('音の高さを調べています…');await new Promise(r=>setTimeout(r,40));
    rec.tr=humTrack(buf);const raw=framesToNotes(rec.tr);
    if(!raw.length)return melStat('音の高さを読み取れませんでした。静かな所で、はっきり歌って録ってみてください。');
    rec.anchor=raw[0].t;const base=$('melAt').value==='sel'?sel.bar*beatsPB():0,notes=humNotes(rec,base);melOpen=true;
    change('鼻歌を音符に',()=>{REC=rec;S.mel.notes=notes;S.mel.on=true;S.mel.recOn=true;S.mel.recBeat=base});keepRec();lastPb=-9;
    $('melWrap').scrollLeft=Math.max(0,X(base)-20);
    melStat('音符 '+notes.length+' 個にしました。');
  }catch(err){melStat('このファイルは読めませんでした。m4a・mp3・wav の録音を試してください。')}
}
const melEnd=()=>S.mel.notes.reduce((m,n)=>Math.max(m,n[1]+n[2]),0);
$('fitBtn').onclick=()=>{const n=Math.min(MAXBARS,Math.ceil(melEnd()/beatsPB()-1e-6)),N=S.chords.length;if(n>N)change('小節を増やす',()=>insertBars(N,Array.from({length:n-N},(_,i)=>S.chords[i%N])))};
$('mOrig').onclick=()=>{if(soloSrc)return stopSolo();if(!REC)return;unlock();stop();soloSrc=ctx.createBufferSource();soloSrc.buffer=playBuf();soloSrc.connect(master);soloSrc.start();$('mOrig').textContent='■ 止める';soloSrc.onended=stopSolo};
const shiftMel=(db,dp,label)=>{if(!S.mel.notes.length&&!REC)return;if(db<0&&(S.mel.notes.length?S.mel.notes[0][1]:S.mel.recBeat||0)+db<minB()-1e-6)return toast('1 小節目の前へ動かせるのは、1 小節ぶんまでです。');
  change(label,()=>{S.mel.recBeat=r4((S.mel.recBeat||0)+db);S.mel.notes=S.mel.notes.map(([p,s,l])=>[Math.max(24,Math.min(108,p+dp)),r4(s+db),l])});lastPb=db?-9:lastPb};
$('mLeft').onclick=()=>shiftMel(-.25,0,'メロディを前へ');$('mRight').onclick=()=>shiftMel(.25,0,'メロディを後ろへ');$('mBarL').onclick=()=>shiftMel(-1,0,'メロディを前へ');$('mBarR').onclick=()=>shiftMel(1,0,'メロディを後ろへ');
$('mOctD').onclick=()=>shiftMel(0,-12,'オクターブ下げ');$('mOctU').onclick=()=>shiftMel(0,12,'オクターブ上げ');
$('melClear').onclick=()=>{if(!S.mel.notes.length&&!REC)return;stopSolo();stopRec();change('メロディと録音を消す',()=>{S.mel.notes=[];S.mel.recBeat=0;REC=null;melSel=-1});keepRec();melStat('');recSay('');toast('メロディと録音を消しました。「戻す」で元に戻せます。')};
const PXB=26,CH=186;
/* 食い込みがあるとき(と編集中)は、1 小節目の前に 1 小節ぶんの場所を出す */
const preB=()=>melEditOn||preNotes()||(REC&&REC.tr&&preVoice())?beatsPB():0,X=b=>(b+preB())*PXB,minB=()=>-beatsPB();
let ML={lo:60,hi:79,rowH:10},melSel=-1,drag=null,melEditOn=false;
function drawMel(){
  const cv=$('melCv'),beats=beatsPB(),nb=S.chords.length,ns=S.mel.notes,endB=Math.max(nb*beats,melEnd());
  const W=Math.max($('melWrap').clientWidth-2,Math.ceil(X(endB))+(melEditOn?PXB*8:10)),dpr=Math.min(devicePixelRatio||1,32000/W);
  cv.width=W*dpr;cv.height=CH*dpr;cv.style.width=W+'px';
  const g=cv.getContext('2d');g.setTransform(dpr,0,0,dpr,0,0);
  let lo=60,hi=79;if(drag||(melEditOn&&ML.ed)){lo=ML.lo;hi=ML.hi;if(!drag)for(const [p] of ns){lo=Math.min(lo,p-2);hi=Math.max(hi,p+2)}}else if(ns.length){const pad=melEditOn?4:2;lo=Math.min(...ns.map(n=>n[0]))-pad;hi=Math.max(...ns.map(n=>n[0]))+pad;if(hi-lo<14){const c=(hi+lo)/2;lo=Math.floor(c-7);hi=Math.ceil(c+7)}}
  const rowH=(CH-16)/(hi-lo+1),y=p=>16+(hi-p)*rowH;ML={lo,hi,rowH,ed:melEditOn};const pcs=scalePcs();
  for(let p=lo;p<=hi;p++)if(!pcs.includes(((p%12)+12)%12)){g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,y(p),W,rowH)}
  for(const s of S.sections){g.fillStyle=(secCol(s.name))+'55';g.fillRect(X((s.bar-1)*beats),0,s.bars*beats*PXB-2,14)}
  g.font='11px system-ui';
  if(preB()){g.fillStyle='rgba(140,170,220,.10)';g.fillRect(0,0,X(0),CH);g.fillStyle='#9aa6b6';g.fillText('1 小節目の前',4,11)}
  for(let b=-preB();b<=endB;b++){const x=X(b),bar=b%beats===0;g.fillStyle=bar?'#3d4c62':'#232c38';g.fillRect(x,bar?0:15,1,CH);if(bar&&b>=0&&b/beats<nb){g.fillStyle='#c3ccd8';g.fillText((b/beats+1)+'  '+S.chords[b/beats].split(' ').filter((c,i,l)=>c!==l[i-1]).join(' '),x+4,11,beats*PXB-8)}}
  if(nb*beats<endB){g.fillStyle='rgba(255,122,122,.12)';g.fillRect(X(nb*beats),0,W,CH)}
  if(melEditOn){g.fillStyle='#7888a0';for(let p=lo;p<=hi;p++)if(((p%12)+12)%12===0)g.fillText('C'+(Math.floor(p/12)-1),2,y(p)+rowH-1)}
  ns.forEach(([p,st,l],i)=>{const on=i===melSel;g.fillStyle=on?'#5fd0a0':st<nb*beats?'#ffb454':'#7a5a30';g.fillRect(X(st)+1,y(p)+1,Math.max(3,l*PXB-2),Math.max(3,rowH-2))});
  if(!ns.length){g.fillStyle='#9aa6b6';g.fillText(melEditOn?'空いた所をクリックすると音符が増えます':'鼻歌の録音を落とすと、ここに音符が並びます',14,102)}
  $('melInfo').textContent=(ns.length?'音符 '+ns.length+' 個':'まだありません')+(REC?'・録音あり('+REC.name+')':'');
  $('melOn').checked=S.mel.on;$('melSnd').value=S.mel.snd;$('recOn').checked=!!REC&&S.mel.recOn;$('recOn').disabled=$('mOrig').disabled=$('recSave').disabled=$('humRe').disabled=!REC;$('latBox').hidden=!REC;$('latV').textContent=REC&&REC.adj?(REC.adj>0?'+':'')+REC.adj:'0';
  $('melDel').disabled=melSel<0;$('fitBtn').hidden=!(melEnd()>nb*beats+1e-6&&nb<MAXBARS);
}
const cvPos=e=>{const r=$('melCv').getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
function hitNote(x,y){const ns=S.mel.notes;for(let i=ns.length-1;i>=0;i--){const [p,st,l]=ns[i],x0=X(st),x1=X(st+l),y0=16+(ML.hi-p)*ML.rowH;if(x>=x0&&x<=x1+2&&y>=y0-2&&y<=y0+ML.rowH+2)return {i,edge:x>x1-Math.min(8,(x1-x0)*.4)}}return null}
const gridB=()=>+$('melGrid').value===.3333?1/3:+$('melGrid').value,qz=v=>Math.round(v/gridB())*gridB(),lim=p=>Math.max(24,Math.min(108,p));
const blip=p=>{if(ctx&&ctx.state==='running'&&!playing)keyNote(p,ctx.currentTime+.005,.25,90,S.mel.snd,bus.mel)};
$('melEdit').onclick=()=>{melEditOn=!melEditOn;$('melEdit').setAttribute('aria-pressed',melEditOn);$('melCv').classList.toggle('edit',melEditOn);$('melEditHint').hidden=!melEditOn;melSel=-1;drawMel()};
$('melDel').onclick=()=>{if(melSel>=0)change('音を消す',()=>{S.mel.notes.splice(melSel,1);melSel=-1})};
$('melCv').addEventListener('pointerdown',e=>{
  if(!melEditOn||e.button)return;unlock();e.preventDefault();if(document.activeElement)document.activeElement.blur();const {x,y}=cvPos(e),h=hitNote(x,y);
  if(h){melSel=h.i;const n=S.mel.notes[h.i];snap(h.edge?'音の長さ':'音を動かす');drag={n,mode:h.edge?'len':'move',x0:x,y0:y,orig:[...n],moved:false};blip(n[0])}
  else{const n=[lim(Math.floor(ML.hi-(y-16)/ML.rowH)+1),r4(Math.max(minB(),Math.floor((x/PXB-preB())/gridB()+1e-6)*gridB())),Math.max(r4(gridB()),.5)];snap('音を足す');S.mel.notes.push(n);S.mel.notes.sort((a,b)=>a[1]-b[1]);melSel=S.mel.notes.indexOf(n);drag={n,mode:'move',x0:x,y0:y,orig:[...n],moved:true};blip(n[0])}
  $('melCv').setPointerCapture(e.pointerId);drawMel()});
$('melCv').addEventListener('pointermove',e=>{if(!drag)return;const {x,y}=cvPos(e),n=drag.n,o=drag.orig;if(Math.abs(x-drag.x0)+Math.abs(y-drag.y0)>3)drag.moved=true;if(!drag.moved)return;
  if(drag.mode==='len')n[2]=r4(Math.max(gridB(),qz(o[2]+(x-drag.x0)/PXB)));else{const p=lim(o[0]-Math.round((y-drag.y0)/ML.rowH));if(p!==n[0]){n[0]=p;blip(p)}if(Math.abs(x-drag.x0)>3)n[1]=r4(Math.max(minB(),qz(o[1]+(x-drag.x0)/PXB)))}drawMel()});
function endDrag(){if(!drag)return;const d=drag;drag=null;if(!d.moved)hist.pop();S.mel.notes.sort((a,b)=>a[1]-b[1]);melSel=S.mel.notes.indexOf(d.n);save();render()}
$('melCv').addEventListener('pointerup',endDrag);$('melCv').addEventListener('pointercancel',endDrag);
$('melCv').addEventListener('dblclick',e=>{if(!melEditOn)return;const {x,y}=cvPos(e),h=hitNote(x,y);if(h){melSel=h.i;$('melDel').click()}});

/*RECJS*/
/* ========= 曲データを読む(確認つき) ========= */
const ALIAS={'Db':'C#','D#':'Eb','Gb':'F#','G#':'Ab','A#':'Bb'};
function normKey(k){const m=/^\s*([A-Ga-g])\s*([#b♯♭]?)\s*(m(?:in(?:or)?)?(?![a-z])|minor|M|maj(?:or)?|マイナー|メジャー)?\s*$/.exec(String(k));if(!m)return null;let r=m[1].toUpperCase()+(m[2]||'').replace('♯','#').replace('♭','b');r=ALIAS[r]||r;if(!NOTE_NAMES.includes(r))return null;return r+(/^(m$|min|minor|マ)/.test(m[3]||'')?'m':'')}
function readSong(text){
  text=String(text).replace(/^\uFEFF/,'');const a=text.indexOf('{'),b=text.lastIndexOf('}');
  if(a<0||b<a)return {errs:['曲データ({ から } まで)が見つかりません。']};
  let t=text.slice(a,b+1),j;
  try{j=JSON.parse(t)}catch(e){try{j=JSON.parse(t.replace(/[“”]/g,'"').replace(/,(\s*[}\]])/g,'$1'))}catch(e2){return {errs:['JSON の形が壊れています(カンマ、かっこ、ダブルクォーテーションを確認)。途中で切れていることもあります。詳細: '+e.message]}}}
  return checkSong(j);
}
function checkSong(j){
  const errs=[],o=j&&j.song||j,s=clone(DEF);s.sections=[];const isO=v=>v&&typeof v==='object'&&!Array.isArray(v);
  if(!isO(o)||!('chords' in o))return {errs:['song の中に chords がありません。']};
  const num=(v,lo,hi,name,d)=>{if(v==null)return d;const n=+v;if(!isFinite(n)||n<lo||n>hi){errs.push(name+' は '+lo+'〜'+hi+' の数にしてください(今の値: '+JSON.stringify(v)+')');return d}return n};
  const one=(v,set,name,d)=>{if(v==null)return d;if(!Object.keys(set).includes(String(v))){errs.push(name+' に使えない値 '+JSON.stringify(v)+' があります。使える値: '+Object.keys(set).join(', '));return d}return v};
  const flag=(v,d)=>v==null?d:!!v;
  s.title=String(o.title||'').slice(0,60);s.bpm=Math.round(num(o.bpm,40,240,'bpm',DEF.bpm));s.countIn=flag(o.countIn,true);s.kit=one(o.kit,{gm:1,synth:1},'kit','gm');
  if(o.key!=null){const k=normKey(o.key);if(k)s.key=k;else errs.push('key '+JSON.stringify(o.key)+' が読めません。例: "C" "F#" "Am"')}
  s.ts=+one(o.ts,{3:1,4:1},'ts',4);
  const ch=typeof o.chords==='string'?splitBars(o.chords):o.chords;
  if(!Array.isArray(ch)||!ch.length)errs.push('chords は 1 小節ずつ並べた配列にしてください。');
  else{if(ch.length>MAXBARS)errs.push('chords は '+MAXBARS+' 小節までです(今は '+ch.length+' 小節)。');
    let last='';s.chords=ch.map((c,i)=>{const ps=String(c??'').trim().replace(/♯/g,'#').replace(/♭/g,'b').split(/\s+/).filter(Boolean);if(ps.length>4)errs.push((i+1)+' 小節目:コードは 1 小節に 4 つまでです。');
      return ps.map(p=>{if(p==='%'||p==='-')p=last;else if(!parseChord(p))errs.push((i+1)+' 小節目のコード「'+p.slice(0,20)+'」が読めません。');last=p;return p}).filter(Boolean).join(' ')})}
  const d=isO(o.drums)?o.drums:{};
  s.drums={on:flag(d.on,true),style:one(d.style,STYLES,'drums.style','8beat'),int:one(d.int,INTS,'drums.int','normal'),fill:+one(d.fill,{0:1,2:1,4:1,8:1},'drums.fill',4),swing:Math.round(num(d.swing,0,100,'drums.swing',0)),custom:null};
  if(s.drums.style==='waltz')s.ts=3;
  if(d.custom!=null){const p={},n=s.ts===3?12:16;if(!isO(d.custom))errs.push('drums.custom は {"kick":"x...",…} の形か null にしてください。');else{for(const k in d.custom){const v=String(d.custom[k]).replace(/\s/g,'');if(!DRUMS[k])errs.push('drums.custom の楽器名「'+k+'」は使えません。');else if(!/^[xo.]+$/.test(v)||v.length>n)errs.push('drums.custom の '+k+' は x o . だけで '+n+' 文字にしてください。');else p[k]=v}if(Object.keys(p).length)s.drums.custom=p}}
  const k=isO(o.keys)?o.keys:{},b=isO(o.bass)?o.bass:{},m=isO(o.mel)?o.mel:{},v=isO(o.vol)?o.vol:{};
  s.keys={on:flag(k.on,true),snd:one(k.snd,SOUNDS,'keys.snd','pad'),rhy:one(k.rhy,RHY,'keys.rhy','whole')};
  s.bass={on:flag(b.on,false),rhy:one(b.rhy,RHY,'bass.rhy','whole')};
  s.mel={on:flag(m.on,true),snd:one(m.snd,MSND,'mel.snd','lead'),notes:[],recOn:flag(m.recOn,true),recBeat:num(m.recBeat,-800,800,'mel.recBeat',0)};
  if(m.notes!=null){if(!Array.isArray(m.notes)||m.notes.length>5000)errs.push('mel.notes は [音の高さ, 始まり, 長さ] の配列にしてください。');
    else m.notes.forEach((n,i)=>{let p;try{p=parsePitch(n[0])}catch(e){p=NaN}if(!Array.isArray(n)||!(p>=24&&p<=108)||!(+n[1]>=-4&&+n[1]<=800)||!(+n[2]>0&&+n[2]<=800)){if(errs.length<30)errs.push('mel.notes の '+(i+1)+' 番目 '+(JSON.stringify(n)||'').slice(0,40)+' が正しくありません(高さは 24〜108、始まりは -4 以上、長さは 0 より大きく)。')}else s.mel.notes.push([p,r4(+n[1]),r4(+n[2])])});s.mel.notes.sort((x,y)=>x[1]-y[1])}
  for(const q in s.vol)s.vol[q]=Math.round(num(v[q],0,100,'vol.'+q,s.vol[q]));
  if(o.sections!=null){if(!Array.isArray(o.sections))errs.push('sections は配列にしてください。');else{const N=s.chords.length;
    const l=o.sections.map((q,i)=>{const r={name:String(q&&q.name||'').trim().slice(0,20),bar:+(q&&q.bar),bars:+(q&&q.bars)};
      if(!r.name||!Number.isInteger(r.bar)||!Number.isInteger(r.bars)||r.bar<1||r.bars<1){errs.push('sections の '+(i+1)+' 番目は name、bar(1 以上)、bars(1 以上)が必要です。');return null}
      if(r.bar+r.bars-1>N){errs.push('区切り「'+r.name+'」('+r.bar+'〜'+(r.bar+r.bars-1)+' 小節目)が、曲の長さ '+N+' 小節を超えています。');return null}return r}).filter(Boolean).sort((x,y)=>x.bar-y.bar);
    l.forEach((r,i)=>{const p=l[i-1];if(p&&p.bar+p.bars>r.bar)errs.push('区切り「'+p.name+'」と「'+r.name+'」が '+r.bar+' 小節目で重なっています。')});s.sections=l}}
  let rec=null;if(j.rec&&typeof j.rec.b64==='string')rec=j.rec;
  return {song:s,errs,rec,mid:checkMid(j.midi)};
}
async function openSong(r,label){
  let rec=null;if(r.rec)try{rec=await makeRec(b64buf(r.rec.b64),String(r.rec.name||'録音').slice(0,80),String(r.rec.mime||''),Math.max(0,+r.rec.anchor||0))}catch(e){toast('中の録音は読めませんでした。曲だけ開きます。')}
  stop();stopSolo();loopR=null;change(label||'曲を開く',()=>{S=r.song;REC=rec;MID=r.mid||null;pick(0);melSel=-1});keepRec();recSay('');$('recBtn').textContent='● 録音';if(MID)ensureSf().catch(()=>{});melStat('');$('prog').scrollTop=$('melWrap').scrollLeft=0;
}
const errText=e=>'M-Maker で曲データを開いたら、次の問題がありました。直した曲データを、省略せずに全体で書いてください。\n'+e.slice(0,30).map(x=>'- '+x).join('\n');
async function openFile(f){
  unlock();const n=f.name.toLowerCase();
  if(/\.(json|mmk|txt)$/.test(n)||f.type==='application/json'){const r=readSong(await f.text());if(r.errs.length)return msg('「'+f.name+'」を開けませんでした',r.errs.slice(0,12).join('\n'),errText(r.errs));await openSong(r);toast('「'+(S.title||f.name)+'」を開きました。')}
  else if(/\.midi?$/.test(n)){try{const r=readMidi(new Uint8Array(await f.arrayBuffer()));r.song.title=/[^\d\W_]|[^\x00-\x7f]/.test(r.song.title)&&!/^(untitled|無題|track|seq)/i.test(r.song.title)?r.song.title:f.name.replace(/\.midi?$/i,'').replace(/^\d{8}_/,'').slice(0,60);await openSong(r,'MIDI を開く');msg('MIDI を開きました',r.notes.join('\n'))}catch(e){msg('MIDI を開けませんでした',e.jp||'ファイルの中身を読み取れませんでした。')}}
  else loadHum(f);
}
$('openFile').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)openFile(f)};
for(const [l,i] of [['openLab','openFile'],['melLab','melFile']])$(l).onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();$(i).click()}};
let dd=0;const hasF=e=>e.dataTransfer&&[...e.dataTransfer.types].includes('Files');
addEventListener('dragenter',e=>{if(hasF(e)){e.preventDefault();dd++;$('dropOv').hidden=false}});addEventListener('dragover',e=>{if(hasF(e)){e.preventDefault();e.dataTransfer.dropEffect='copy'}});
addEventListener('dragleave',e=>{if(hasF(e)){dd=Math.max(0,dd-1);if(!dd)$('dropOv').hidden=true}});addEventListener('drop',e=>{if(!hasF(e))return;e.preventDefault();dd=0;$('dropOv').hidden=true;if(!recM&&!document.querySelector('dialog[open]')&&e.dataTransfer.files[0])openFile(e.dataTransfer.files[0])});

/* ========= 保存 ========= */
const buf64=b=>{const u=new Uint8Array(b);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)};
const songJson=(rec)=>JSON.stringify({mmaker:1,song:S,...(rec&&REC?{rec:{name:REC.name,mime:REC.mime,anchor:REC.anchor,b64:buf64(REC.bytes)}}:{}),...(rec&&MID?{midi:MID}:{})});
let saveKind='json';try{saveKind=localStorage.getItem('mmkpc.save')||'json'}catch(e){}
function saveFile(){const r=document.querySelector('[name=sv][value="'+saveKind+'"]');if(r)r.checked=true;const x=[REC&&'鼻歌の録音',MID&&'持ち込み MIDI'].filter(Boolean);$('svJ').textContent='M-Maker で続きを作る'+(x.length?'。'+x.join('と')+'も入る':'');$('saveDlg').showModal();$('saveGo').focus()}
$('saveGo').onclick=()=>{saveKind=document.querySelector('[name=sv]:checked').value;try{localStorage.setItem('mmkpc.save',saveKind)}catch(e){}
  const j=saveKind!=='mid',m=saveKind!=='json';if(j)download(songJson(true),fileBase()+'.mmk.json','application/json');
  if(m){const go=()=>download(toMidi(0,S.chords.length,1),fileBase()+'.mid','audio/midi');j?setTimeout(go,400):go()}
  $('saveDlg').close();toast((j&&m?'曲データと MIDI':m?'MIDI':'曲データ')+'を保存しました。\nダウンロードフォルダを見てください。')};
$('saveBtn').onclick=saveFile;

/* ========= MIDI 書き出し ========= */
const FIFTHS={C:0,G:1,D:2,A:3,E:4,B:5,'F#':6,'C#':7,F:-1,Bb:-2,Eb:-3,Ab:-4};
function toMidi(a,b,reps){
  const PPQ=480,n=stepsPerBar(),beats=n/4,us=Math.round(60e6/S.bpm),len=b-a,total=len*reps,tx=s=>[...new TextEncoder().encode(s)],meta=(t,ty,s)=>{const d=tx(s);return {t,o:0,b:[0xFF,ty,...vlq(d.length),...d]}};
  const mj=NOTE_NAMES[keyInfo().major];
  const t0=[meta(0,3,S.title||'M-Maker'),{t:0,o:0,b:[0xFF,0x51,3,(us>>16)&255,(us>>8)&255,us&255]},{t:0,o:0,b:[0xFF,0x58,4,n===12?3:4,2,24,8]},{t:0,o:0,b:[0xFF,0x59,2,(FIFTHS[mj]||0)&255,keyInfo().minor?1:0]}];
  const used=new Set(MID?MID.parts.map(p=>p.ch):[]),fr=[0,1,2,3,4,5,6,7,8,10,11,12,13,14,15].filter(c=>!used.has(c)),[cK,cB,cM]=[0,1,2].map(i=>fr[i]??i);
  const dr=[meta(0,3,'Drums')],ky=[meta(0,3,'Keyboard'),{t:0,o:0,b:[0xC0|cK,GM[S.keys.snd]]}],bs=[meta(0,3,'Bass'),{t:0,o:0,b:[0xC0|cB,33]}],ml=[meta(0,3,'Melody'),{t:0,o:0,b:[0xC0|cM,{lead:81,flute:73,piano:0,epiano:4,organ:16}[S.mel.snd]]}];
  const mt=MID?MID.parts.map(p=>{const t=[meta(0,3,p.name),{t:0,o:0,b:[0xC0|p.ch,p.prog]},{t:0,o:0,b:[0xB0|p.ch,7,Math.round(p.vol*1.25)]}];t.prog=p.prog;return t}):[];
  const note=(tr,c,t,d,m,v)=>tr.push({t:Math.round(t),o:2,b:[0x90|c,m,v]},{t:Math.round(t+d),o:0,b:[0x80|c,m,0]});let pv=null;
  const pre=a===0&&S.mel.on&&preNotes()?1:0;if(MID&&MID.tm&&pre)t0[1].b=[0xFF,0x51,3,...(u=>[(u>>16)&255,(u>>8)&255,u&255])(Math.round(60e6/S.bpm*MID.tm[0]))];
  for(let r=-pre;r<total;r++){const pb=r<0?-1:a+r%len,T=(r+pre)*beats*PPQ;
    const s=S.sections.find(q=>q.bar-1===pb);if(s)t0.push(meta(T,6,s.name));
    if(MID&&MID.tm&&pb>=0){const u=Math.round(60e6/S.bpm*(MID.tm[pb]||1));t0.push({t:T,o:0,b:[0xFF,0x51,3,(u>>16)&255,(u>>8)&255,u&255]})}
    {const q=(S.chords[pb]||'').split(' ').filter(Boolean);q.forEach((c,i)=>{if(!i||c!==q[i-1])t0.push(meta(T+Math.round(i*beats/q.length*PPQ),1,c))})}
    if(MID)MID.parts.forEach((p,i)=>{if(!partGain(i))return;const k=mt[i];for(const n of midBar(p,pb)){const t=Math.round(T+(n[1]-pb*beats)*PPQ),g=n[4]??p.prog;if(g!==k.prog){k.push({t,o:1,b:[0xC0|p.ch,g]});k.prog=g}note(k,p.ch,t,Math.max(1,n[2]*PPQ),n[0],n[3])}
      for(const [q,v] of p.bend)if(q>=pb*beats&&q<(pb+1)*beats){const w=Math.max(0,Math.min(16383,8192+Math.round(v/200*8192)));k.push({t:Math.round(T+(q-pb*beats)*PPQ),o:1,b:[0xE0|p.ch,w&127,w>>7]})}});
    if(S.drums.on&&pb>=0){const h=barHits(a+r,S.chords.length);for(const k in h)h[k].forEach((c,i)=>{if(c!=='.')note(dr,9,T+swingPos(i,n)*PPQ,60,DRUMS[k].m,c==='x'?110:70)})}
    const parts=(S.chords[pb]||'').split(' ').filter(Boolean),seg=beats/Math.max(1,parts.length),dv=q=>({whole:seg,half:Math.min(2,seg),quarter:Math.min(1,seg),'8th':.5}[q]);
    parts.forEach((sym,i)=>{const ch=parseChord(sym);if(!ch)return;const st=T+i*seg*PPQ;
      if(S.keys.on){const v=voice(ch,pv);pv=v;const div=dv(S.keys.rhy);for(let q=0;q<seg-1e-6;q+=div)v.forEach(m=>note(ky,cK,st+q*PPQ,div*PPQ*(S.keys.rhy==='whole'?.98:.85),m,q===0?88:72))}
      if(S.bass.on){const div=dv(S.bass.rhy);for(let q=0;q<seg-1e-6;q+=div)note(bs,cB,st+q*PPQ,div*PPQ*.9,40+((ch.bass-4+12)%12),100)}});
    if(S.mel.on)for(const [p,s0,l] of S.mel.notes)if(s0>=pb*beats-1e-6&&s0<(pb+1)*beats-1e-6)note(ml,cM,T+(s0-pb*beats)*PPQ,l*PPQ*.95,p,100);
  }
  const tr=[t0,...[dr,ky,bs,ml].filter(t=>t.length>2),...mt.filter((t,i)=>partGain(i))].map(trackChunk),out=[0x4D,0x54,0x68,0x64,0,0,0,6,0,1,0,tr.length,PPQ>>8,PPQ&255];
  for(const t of tr)for(const x of t)out.push(x);return new Uint8Array(out);
}

/* ========= MIDI 読み込み ========= */
function parseMidi(u){
  const fail=m=>{const e=new Error(m);e.jp=m;throw e};let p=0;const str=(a,n)=>String.fromCharCode(...u.subarray(a,a+n)),u32=a=>u[a]*16777216+(u[a+1]<<16)+(u[a+2]<<8)+u[a+3];
  const dec=d=>{for(const e of['utf-8','shift_jis'])try{return new TextDecoder(e,{fatal:true}).decode(d).replace(/\0/g,'').trim()}catch(x){}return new TextDecoder('latin1').decode(d).trim()};
  if(str(0,4)==='RIFF')for(let q=12;q<u.length-8;q++)if(str(q,4)==='MThd'){u=u.subarray(q);break}
  if(str(0,4)!=='MThd')fail('MIDI ファイルではありません。');const ppq=(u[12]<<8)|u[13],form=u[9];if(ppq&0x8000||!ppq)fail('この種類の MIDI(時間の単位が特殊なもの)には対応していません。');if(form===2)fail('フォーマット 2 の MIDI には対応していません。0 か 1 で書き出してください。');
  const R={form,tempo:[],ts:[],key:null,marks:[],texts:[],title:'',names:{},ev:[]};p=8+u32(4);let ti=0,sq=0;
  while(p+8<=u.length){const id=str(p,4),end=Math.min(u.length,p+8+u32(p+4));p+=8;if(id!=='MTrk'){p=end;continue}
    let t=0,run=0,port=0;const vl=()=>{let v=0,b;do{b=u[p++];v=v*128+(b&127)}while(b&128&&p<end);return v};
    while(p<end){t+=vl();let st=u[p];if(st&128)p++;else st=run;const T=t/ppq;
      if(st===0xFF){const ty=u[p++],l=vl(),d=u.subarray(p,p+l);p+=l;
        if(ty===0x51)R.tempo.push([T,(d[0]<<16)|(d[1]<<8)|d[2]]);else if(ty===0x58)R.ts.push([T,d[0],1<<d[1]]);else if(ty===0x59&&!R.key)R.key=[d[0]>127?d[0]-256:d[0],d[1]];else if(ty===6)R.marks.push([T,dec(d)]);else if(ty===1)R.texts.push([T,dec(d)]);else if(ty===0x21)port=d[0];else if(ty===3){if(!R.names[ti])R.names[ti]=dec(d);if(!ti)R.title=R.names[0]}else if(ty===0x2F)break}
      else if(st===0xF0||st===0xF7){const l=vl();p+=l}
      else{if(!(st&128))fail('MIDI の中身が壊れています。');run=st;const k=st>>4,a=u[p++],v=(k===12||k===13)?0:u[p++];R.ev.push({t:T,s:sq++,tr:ti,c:port*16+(st&15),k,a,v})}
    }p=end;ti++}
  // 時刻順に見て、音色・音量・ペダル・ベンドを反映しながら音符にする
  R.ev.sort((a,b)=>a.t-b.t||((a.k===9&&a.v>0)-(b.k===9&&b.v>0))||a.s-b.s);
  R.tempo.sort((a,b)=>a[0]-b[0]);R.ts.sort((a,b)=>a[0]-b[0]);R.texts.sort((a,b)=>a[0]-b[0]);R.marks.sort((a,b)=>a[0]-b[0]);
  const ch={},C=c=>ch[c]=ch[c]||{prog:0,vol:100,ex:127,ped:false,rng:2,rpn:-1,on:{},held:[],bend:[]},P={},order=[];let last=0;
  const close=(n,t)=>{n.r[2]=r4(Math.max(.01,t-n.r[1]))};
  for(const e of R.ev){const c=C(e.c);last=Math.max(last,e.t);
    if(e.k===9&&e.v>0){const key=e.tr+':'+e.c;if(!P[key]){P[key]={tr:e.tr,c:e.c,notes:[],v0:c.vol};order.push(key)}
      const g=c.vol?Math.min(1.27,(c.vol/P[key].v0||1)*(c.ex/127)):0,r=[e.a,r4(e.t),.25,Math.max(1,Math.min(127,Math.round(e.v*g))),c.prog];(c.on[e.a]=c.on[e.a]||[]).push({r});if(g)P[key].notes.push(r)}
    else if(e.k===8||e.k===9){const q=c.on[e.a]&&c.on[e.a].shift();if(q){close(q,e.t);if(c.ped)c.held.push(q)}}
    else if(e.k===12)c.prog=e.a;
    else if(e.k===14)c.bend.push([r4(e.t),Math.round((((e.v<<7)|e.a)-8192)/8192*c.rng*100)]);
    else if(e.k===11){if(e.a===7)c.vol=e.v;else if(e.a===11)c.ex=e.v;else if(e.a===101)c.rpn=e.v?-1:0;else if(e.a===100&&c.rpn>=0)c.rpn=e.v?-1:0;else if(e.a===6&&c.rpn===0)c.rng=Math.max(1,Math.min(24,e.v));
      else if(e.a===64){const d=e.v>=64;if(c.ped&&!d){c.held.forEach(n=>close(n,e.t));c.held=[]}c.ped=d}}}
  for(const c of Object.values(ch)){for(const l of Object.values(c.on))l.forEach(n=>close(n,last));c.held.forEach(n=>close(n,last))}
  R.parts=order.sort((a,b)=>P[a].tr-P[b].tr||P[a].c-P[b].c).filter(k=>P[k].notes.length).map(k=>{const q=P[k],cnt={};q.notes.forEach(n=>cnt[n[4]]=(cnt[n[4]]||0)+1);const prog=+Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0][0],drum=q.c%16===9,many=order.filter(o=>P[o].tr===q.tr).length>1;
    q.notes.forEach(n=>{if(n[4]===prog)n.pop()});const b=ch[q.c].bend;
    return {name:((!many&&R.names[q.tr])||(drum?'ドラム':GMN[prog])).slice(0,40),ch:q.c%16,drum,prog,on:true,solo:false,vol:Math.round(Math.max(1,q.v0)/1.27),notes:q.notes,bend:b.some(x=>x[1])?b:[]}});
  return R;
}
const CQ=[['',[0,4,7]],['m',[0,3,7]],['7',[0,4,7,10]],['M7',[0,4,7,11]],['m7',[0,3,7,10]],['sus4',[0,5,7]],['sus2',[0,2,7]],['add9',[0,2,4,7]],['6',[0,4,7,9]],['dim',[0,3,6]],['aug',[0,4,8]],['m7b5',[0,3,6,10]]];
function guessChord(ns,a,b){ // 鳴っている音の長さから、いちばん合うコードを選ぶ
  const w=Array(12).fill(0);let low=null;for(const n of ns){const o=Math.min(b,n.t+n.d)-Math.max(a,n.t);if(o<=.05)continue;w[n.m%12]+=o;if(!low||n.m<low.m)low=n}
  const sum=w.reduce((x,y)=>x+y,0);if(!sum)return null;let best=null;const mx=Math.max(...w);
  for(let r=0;r<12;r++)for(const [q,iv] of CQ){let s=0;for(let i=0;i<12;i++){const inn=iv.includes((i-r+12)%12);s+=inn?w[i]/sum:-1.1*w[i]/sum;if(inn&&w[i]<mx*.12)s-=.22}if(low.m%12===r)s+=.18;s-=iv.length*.01+(['','m'].includes(q)?0:.03);if(!best||s>best.s)best={s,r,q}}
  const bp=low.m%12,tones=CQ.find(c=>c[0]===best.q)[1];return {s:best.s,sum,sym:NOTE_NAMES[best.r]+best.q+(bp!==best.r&&tones.includes((bp-best.r+12)%12)?'/'+NOTE_NAMES[bp]:'')};
}
/* MIDI に書かれたコード名を M-Maker の書き方に直す。コードでない文字は null */
function normChord(t){
  let m=/^([A-Ga-g])([#b♯♭]?)([^\/\s]*)(?:\/([A-Ga-g][#b♯♭]?))?$/.exec(t.trim());if(!m||!/[A-G]/.test(m[1]))return null;
  let q=m[3].replace(/[()\s,]/g,'').replace(/♭/g,'b').replace(/♯/g,'#').replace(/^(min|mi|-)(?=$|\d|[(Mm])/,'m').replace(/^(maj|Maj|ma|△|Δ)(?=\d)/,'M').replace(/^(maj|Maj|M|△|Δ)$/,'M7'.slice(0,/△|Δ/.test(m[3])?2:0)).replace(/^(ø|φ)7?$/,'m7b5').replace(/^(o|°)7$/,'dim7').replace(/^(o|°)$/,'dim').replace(/m7-5|m7b5/,'m7b5').replace(/^M9$/,'maj9');
  const r=m[1]+m[2].replace('♯','#').replace('♭','b'),b=m[4]?'/'+m[4][0].toUpperCase()+m[4].slice(1).replace('♯','#').replace('♭','b'):'';
  if(parseChord(r+q+b))return r+q+b;
  if(!/^(m|M|maj|dim|aug|sus|add|\d|-|\+)/.test(q))return null; // 「Drum」「Guitar」などの文字をコードと間違えない
  for(const [re,x] of [[/^m7/,'m7'],[/^m(?!aj)/,'m'],[/^(M7|maj7|M9|maj)/,'M7'],[/^(7|9|11|13)/,'7'],[/^dim/,'dim'],[/^(aug|\+)/,'aug'],[/^sus/,'sus4']])if(re.test(q))return r+x+b;
  return null;
}
function readMidi(u){
  const M=parseMidi(u),notes=[],s=clone(DEF),fail=m=>{const e=new Error(m);e.jp=m;throw e};if(!M.parts.length)fail('音符が入っていない MIDI です。');
  const q4=t=>t[1]*4/t[2],ts=M.ts[0]||[0,4,4],q=q4(ts);s.ts=Math.abs(q%3)<1e-6?3:4;const bp=s.ts;s.drums.style=s.ts===3?'waltz':'8beat';
  if(q!==bp)notes.push('・'+ts[1]+'/'+ts[2]+' 拍子なので、小節の数え方が元と違います(演奏はそのままです)。');if(new Set(M.ts.map(q4)).size>1)notes.push('・途中で拍子が変わるため、小節の線がずれる所があります(演奏はそのままです)。');
  const bpm=M.tempo.length?60e6/M.tempo[0][1]:120;s.bpm=Math.max(40,Math.min(240,Math.round(bpm)));s.title=M.title==='M-Maker'?'':M.title.slice(0,60);
  let end=0;for(const p of M.parts)for(const n of p.notes)end=Math.max(end,n[1]+Math.min(n[2],bp));
  let bars=Math.max(1,Math.ceil(end/bp-.05));if(bars>MAXBARS){bars=MAXBARS;notes.push('・長いので、最初の '+MAXBARS+' 小節だけ読み込みました。')}
  M.parts.forEach(p=>p.notes=p.notes.filter(n=>n[1]<bars*bp));
  // 途中の速さの変化:小節ごとの長さにする
  let tm=null;const base=60/s.bpm;if(M.tempo.length>1||Math.abs(60/bpm-base)>base*.0005){const at=t=>{let v=.5;for(const e of M.tempo){if(e[0]<=t+1e-6||v===.5)v=e[1]/1e6;else break}return v};
    tm=[];for(let i=0;i<bars;i++){const pts=[i*bp,...M.tempo.map(e=>e[0]).filter(t=>t>i*bp&&t<(i+1)*bp),(i+1)*bp];let sec=0;for(let k=1;k<pts.length;k++)sec+=(pts[k]-pts[k-1])*at(pts[k-1]);tm.push(+(sec/bp/base).toFixed(5))}
    if(M.tempo.some(e=>e[1]!==M.tempo[0][1]))notes.push('・途中の速さの変化も、小節ごとに反映しました。')}
  // コード:ファイルに書いてあればそれを使い、なければ音から推定する
  const ct=M.texts.map(([t,x])=>[t,normChord(x)]).filter(x=>x[1]&&x[0]<bars*bp),has=ct.length>=Math.max(2,bars/20),har=M.parts.filter(p=>!p.drum).flatMap(p=>p.notes.map(n=>({t:n[1],d:n[2],m:n[0]})));
  const mel=M.parts.find(p=>/melod|メロ|vocal|歌|lead/i.test(p.name)),h2=mel?M.parts.filter(p=>!p.drum&&p!==mel).flatMap(p=>p.notes.map(n=>({t:n[1],d:n[2],m:n[0]}))):har,H=h2.length?h2:har;
  const by=[];for(const n of H)for(let i=Math.floor(n.t/bp);i<=Math.min(bars-1,Math.floor((n.t+n.d)/bp));i++)(by[i]=by[i]||[]).push(n);
  const guess=i=>{const a=i*bp,b=a+bp,L=by[i]||[],w=guessChord(L,a,b);if(!w)return '';if(bp===4){const x=guessChord(L,a,a+2),y=guessChord(L,a+2,b);if(x&&y&&x.sym!==y.sym&&(x.s+y.s)/2>w.s+.2)return x.sym+' '+y.sym}return w.sym};
  let hold='',lastBar=-9,est=0;s.chords=[];
  for(let i=0;i<bars;i++){
    if(!has){s.chords.push(guess(i));continue}
    const l=ct.filter(c=>c[0]>=i*bp-.06&&c[0]<(i+1)*bp-.06).map(c=>[Math.max(0,c[0]-i*bp),c[1]]);
    if(!l.length){const nx=ct.find(c=>c[0]>=(i+1)*bp-.06),gap=(nx?Math.floor((nx[0]+.06)/bp):bars)-lastBar-1;if(gap>=3){est++;s.chords.push(guess(i))}else s.chords.push(hold);continue}
    lastBar=i;if(l[0][0]>.13&&hold)l.unshift([0,hold]);hold=l[l.length-1][1];
    let n=[1,2,3,4].find(n=>n>=l.length&&l.every(c=>{const x=c[0]*n/bp;return Math.abs(x-Math.round(x))*bp/n<.13}));
    if(!n)n=l.length<=2?l.length:4;
    const sl=[];for(let k=0;k<n;k++){let c=l[0][1];l.forEach((x,j)=>{if(n===l.length?j<=k:x[0]<=k*bp/n+.13)c=x[1]});sl.push(c)}
    s.chords.push(sl.every(c=>c===sl[0])?sl[0]:sl.join(' '));
  }
  const F=Object.entries(FIFTHS);
  if(M.key){const mj=(F.find(f=>f[1]===M.key[0])||F.find(f=>((f[1]-M.key[0])%12+12)%12===0)||['C'])[0];s.key=M.key[1]?NOTE_NAMES[(NOTE_NAMES.indexOf(mj)+9)%12]+'m':mj}
  else if(har.length){const w=Array(12).fill(0);har.forEach(n=>w[n.m%12]+=n.d);const c1=parseChord((s.chords.find(Boolean)||'C').split(' ')[0]),lc=parseChord(([...s.chords].reverse().find(Boolean)||'C').split(' ').pop()),tot=w.reduce((x,y)=>x+y,0);let bst=null;for(let r=0;r<12;r++)for(const mi of[0,1]){let v=(mi?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).reduce((x,d)=>x+w[(r+d)%12],0)/tot;for(const c of[c1,lc])if(c&&c.root===r&&c.iv.includes(mi?3:4))v+=.04;if(!bst||v>bst.v)bst={v,k:NOTE_NAMES[r]+(mi?'m':'')}}s.key=bst.k}
  const mm=M.marks.filter(m=>m[1]&&m[0]<bars*bp).map(m=>({name:m[1].slice(0,20),b:Math.round(m[0]/bp)})).filter((m,i,l)=>m.b<bars&&(!i||l[i-1].b!==m.b));
  s.sections=mm.map((m,i)=>({name:m.name,bar:m.b+1,bars:(mm[i+1]?mm[i+1].b:bars)-m.b})).filter(m=>m.bars>0);
  // 演奏は MIDI のパートが受け持つので、M-Maker の伴奏は止めておく
  s.countIn=false;s.keys.on=s.bass.on=s.drums.on=false;s.drums.fill=0;s.mel.notes=[];
  notes.unshift('・'+M.parts.length+' パート、音符 '+M.parts.reduce((a,p)=>a+p.notes.length,0)+' 個を読み込みました。▶ で元の演奏がそのまま流れます。','・コードは'+(has?'ファイルに書かれていた名前を使いました。'+(est?'書かれていない '+est+' 小節は、音から推定しました。':''):'音から推定しました。違う所は上の段で直してください。'),...(s.sections.length?['・区切りの名前も '+s.sections.length+' か所読み込みました。']:[]));
  if(M.form===0&&M.parts.length>1)notes.push('・フォーマット 0 なので、パートの名前は音色から付けました。フォーマット 1 で書き出すと、元の名前が残ります。');
  return {song:s,notes,mid:{parts:M.parts,tm}};
}

/* ========= MP3 / WAV ========= */
/* 長い曲でも速く作れるよう、4 小節ずつ音にして足し合わせ、最後に録音の声と全体の仕上げを通す */
let liveCtx=null;
const useCtx=(oc,fn)=>{liveCtx=ctx; // 音を出す関数の行き先を、いったん書き出し用に切り替える(途中で待たないので再生とは混ざらない)
  const keep={ctx,master,bus,sess,comp,recSrc,ohhSrc,mbus,exclu};
  try{off=true;ctx=oc;master=oc.createGain();recSrc=ohhSrc=null;newSession();fn()}finally{off=false;({ctx,master,bus,sess,comp,recSrc,ohhSrc,mbus,exclu}=keep)}};
async function renderSongAudio(a,b,reps,withVoice,withMel,prog=()=>{},list=null){
  initAudio();for(let i=0;i<100&&smpState==='loading';i++)await new Promise(r=>setTimeout(r,50));
  if(MID)await ensureSf();stop();stopSolo();if(withVoice&&REC)playBuf();
  const pre=a===0&&((withMel&&preNotes())||(withVoice&&preVoice()))?1:0,body=list||Array.from({length:(b-a)*reps},(_,r)=>a+r%(b-a)),seq=pre?[-1,...body]:body; // 食って入る歌は、前に 1 小節足す
  const sr=44100,n=stepsPerBar(),beats=n/4,total=seq.length,pbOf=r=>seq[r],at=[0];for(let r=0;r<total;r++)at.push(at[r]+beats*spbOf(pbOf(r)));const dur=at[total],N=Math.ceil((dur+2.2)*sr),dry=new Float32Array(N),K=4;let pv=null;
  for(let r0=0;r0<total;r0+=K){
    const cnt=Math.min(K,total-r0),longest=Math.max(withMel?S.mel.notes.reduce((m,q)=>Math.max(m,q[2]),0):0,MID?MID.parts.reduce((m,p,j)=>partGain(j)?p.notes.reduce((x,q)=>Math.max(x,q[2]),m):m,0):0)*60/S.bpm*1.2,L=Math.ceil((at[r0+cnt]-at[r0]+Math.max(3,Math.min(60,longest)+1.5))*sr),oc=new OfflineAudioContext(1,L,sr);
    useCtx(oc,()=>{master.connect(oc.destination);const live=prevVoice;prevVoice=pv;
      for(let q=0;q<cnt;q++){const r=r0+q,T=at[r]-at[r0],pb=pbOf(r),spb=spbOf(pb);playParts(pb,T,beats,spb,withMel);playMid(pb,T,beats,spb,false);if(pre&&withMel&&!list&&seq[r+1]===0&&pb>0)playParts(-1,T,beats,spb,true);
        if(S.drums.on&&pb>=0){const h=barHits(a+r-pre,S.chords.length);for(let i=0;i<n;i++)for(const k in h){const c=h[k][i];if(c!=='.')drum(k,T+swingPos(i,n)*spb,c==='x'?2:1)}}}
      pv=prevVoice;prevVoice=live});
    const x=(await oc.startRendering()).getChannelData(0),o=Math.round(at[r0]*sr);for(let i=0;i<L&&o+i<N;i++)dry[o+i]+=x[i];prog((r0+cnt)/total);
  }
  const oc=new OfflineAudioContext(1,N,sr);
  useCtx(oc,()=>{comp=oc.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;comp.connect(oc.destination);master.gain.value=.9;master.connect(comp);
    const bf=oc.createBuffer(1,N,sr);bf.copyToChannel(dry,0);const src=oc.createBufferSource();src.buffer=bf;src.connect(sess);src.start();
    if(withVoice){let last=-9;for(let r=0;r<total;r++){const pb=pbOf(r);if(!list||!recSrc)playRec(pb,at[r],beats,spbOf(pb),list?!r:pb!==last+1);last=pb}}
    sess.gain.setValueAtTime(1,dur+1.2);sess.gain.linearRampToValueAtTime(0,dur+2.1)});
  const x=(await oc.startRendering()).getChannelData(0);let pk=0;for(let i=0;i<x.length;i++){const v=Math.abs(x[i]);if(v>pk)pk=v}
  const g=pk?Math.min(6,.92/pk):1,o=new Int16Array(x.length);for(let i=0;i<x.length;i++)o[i]=Math.round(x[i]*g*32767);return {pcm:o,sr};
}
function toWav(p,sr){const b=new ArrayBuffer(44+p.length*4),d=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');d.setUint32(4,36+p.length*4,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,2,true);d.setUint32(24,sr,true);d.setUint32(28,sr*4,true);d.setUint16(32,4,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,p.length*4,true);
  const o=new Int16Array(b,44);for(let i=0;i<p.length;i++)o[2*i]=o[2*i+1]=p[i];return b}
async function toMp3(p,sr,prog){const e=new lamejs.Mp3Encoder(1,sr,128),out=[],B=1152*60;for(let i=0;i<p.length;i+=B){const m=e.encodeBuffer(p.subarray(i,i+B));if(m.length)out.push(new Uint8Array(m));prog(i/p.length);await new Promise(r=>setTimeout(r))}const m=e.flush();if(m.length)out.push(new Uint8Array(m));return new Blob(out,{type:'audio/mpeg'})}
let busy=false;
const fmt=()=>document.querySelector('[name=fmt]:checked').value;
function expUI(){const f=fmt(),au=f==='mp3'||f==='wav';$('expAudio').hidden=f==='json';$('expVoice').closest('label').hidden=$('expMel').closest('label').hidden=!au;$('expVoice').disabled=!REC;
  $('expNote').textContent=!au?'':REC?'':'鼻歌の声は、録音を読み込んでいるときだけ入れられます。'}
$('expBtn').onclick=()=>{$('expRange').innerHTML='<option value="all">曲の全部</option>'+(sel.end>sel.bar?'<option value="sel">選んだ小節('+(sel.bar+1)+'〜'+(sel.end+1)+')</option>':'')+S.sections.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'('+s.bar+'〜'+(s.bar+s.bars-1)+')</option>').join('');
  $('expVoice').checked=!!REC&&S.mel.recOn;$('expMel').checked=S.mel.on;$('expErr').textContent='';$('expProg').hidden=true;expUI();$('expDlg').showModal()};
document.querySelectorAll('[name=fmt]').forEach(r=>r.onchange=expUI);
$('expDlg').addEventListener('cancel',e=>{if(busy)e.preventDefault()});
$('expGo').onclick=async()=>{
  if(busy)return;const f=fmt(),r=$('expRange').value;let a=0,b=S.chords.length,tag='';if(r==='sel'){a=sel.bar;b=sel.end+1;tag='_'+(a+1)+'-'+b}else if(r!=='all'){const s=S.sections[+r];a=s.bar-1;b=a+s.bars;tag='_'+s.name.replace(/[\\/:*?"<>|]/g,'_')}
  const name=fileBase()+tag,rep=+$('expRep').value;
  if(f==='json'){download(songJson(false),fileBase()+'.mmk.json','application/json');$('expDlg').close();return toast('曲データを書き出しました。')}
  if(f==='mid'){download(toMidi(a,b,rep),name+'.mid','audio/midi');$('expDlg').close();return toast('MIDI を書き出しました。')}
  if(barsTime(a,b)*rep>900){$('expErr').textContent='15 分を超える書き出しはできません。くり返しを減らしてください。';return}
  busy=true;$('expGo').disabled=true;$('expGo').textContent='作っています…';$('expProg').hidden=false;$('expProg').removeAttribute('value');$('expErr').textContent='';await new Promise(r=>setTimeout(r,40));
  try{const {pcm,sr}=await renderSongAudio(a,b,rep,$('expVoice').checked&&!!REC,$('expMel').checked,v=>$('expProg').value=v*(f==='mp3'?.6:1));
    if(f==='wav')download(toWav(pcm,sr),name+'.wav','audio/wav');else download(await toMp3(pcm,sr,v=>$('expProg').value=.6+v*.4),name+'.mp3','audio/mpeg');
    $('expDlg').close();toast(f.toUpperCase()+' を書き出しました。ダウンロードフォルダを見てください。')}
  catch(e){console.error(e);$('expErr').textContent='書き出せませんでした。範囲を短くして、もう一度試してください。'}
  finally{busy=false;$('expGo').disabled=false;$('expGo').textContent='書き出す';$('expProg').hidden=true}
};

/* ========= AI と作る・新しい曲・使い方 ========= */
$('aiBtn').onclick=()=>{$('aiErr').textContent='';$('aiErrCopy').hidden=true;$('aiDlg').showModal()};
$('aiNo').textContent='説明書-'+AI_GUIDE_NO;
$('aiCopy').onclick=()=>copyText(AI_GUIDE);
$('aiCopySong').onclick=()=>copyText(AI_GUIDE+'\n\n## 今の曲データ(これを元に直してください)\n\n```json\n'+songJson(false)+'\n```\n');
$('aiSave').onclick=()=>download(AI_GUIDE,'M-Maker_AI用説明書-'+AI_GUIDE_NO+'.md','text/markdown');
let aiE=[];
$('aiText').oninput=()=>{$('aiErr').textContent='';$('aiErrCopy').hidden=true};
$('aiOpen').onclick=async()=>{const t=$('aiText').value;if(!t.trim()){$('aiErr').textContent='AI が書いた曲データを貼り付けてください。';return}const r=readSong(t);aiE=r.errs;if(aiE.length){$('aiErr').textContent='このままでは開けません。下のボタンでコピーして、AI に渡すと直してくれます。\n'+aiE.slice(0,8).map(x=>'・'+x).join('\n')+(aiE.length>8?'\n・ほか '+(aiE.length-8)+' 件':'');$('aiErrCopy').hidden=false;return}
  if(!r.song.mel.notes.length&&REC)r.song.mel.recOn=S.mel.recOn;const keepR=REC,keepM=MID;await openSong(r,'AI の曲を開く');if(keepR&&S.mel.notes.length&&r.song.title===JSON.parse(hist[hist.length-1].s).title){REC=keepR;keepRec();render()}
  if(keepM&&r.song.title&&r.song.title===JSON.parse(hist[hist.length-1].s).title){MID=keepM;save();render()}
  $('aiText').value='';$('aiDlg').close();toast('曲を開きました。▶ で聴いてみてください。')};
$('aiErrCopy').onclick=()=>copyText(errText(aiE));
$('newBtn').onclick=()=>$('newDlg').showModal();
[['まっさらな曲(8 小節)',null],...SAMPLES.map(s=>[s.song.title,s])].forEach(([n,j])=>{const b=document.createElement('button');b.textContent=n;b.onclick=async()=>{$('newDlg').close();await openSong(j?checkSong(j):{song:clone(DEF)},'新しい曲')};$('newList').append(b)});
$('helpBtn').onclick=()=>$('helpDlg').showModal();
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>{if(!busy)b.closest('dialog').close()});
/* 欄の開け閉め。閉じた欄は次に開いたときも閉じたまま */
const folds={};
function applyFold(k){const b=document.querySelector('[data-fold="'+k+'"]'),x=!!folds[k];document.querySelector('[data-box="'+k+'"]').classList.toggle('folded',x);b.setAttribute('aria-expanded',!x);b.firstChild.textContent=x?'▶':'▼'}
document.querySelectorAll('[data-fold]').forEach(b=>{const k=b.dataset.fold;try{const v=localStorage.getItem('mmkpc.fold.'+k);folds[k]=v!=null?v==='1':k==='guide'&&localStorage.getItem('mmkpc.guide')==='1'}catch(e){}
  applyFold(k);b.onclick=()=>{folds[k]=!folds[k];try{localStorage.setItem('mmkpc.fold.'+k,folds[k]?'1':'0')}catch(e){}applyFold(k);fitProg()}});

/* ========= キー操作 ========= */
addEventListener('keydown',e=>{
  if(recM){if((e.key===' '||e.key==='Escape')&&!e.repeat){e.preventDefault();$(e.key===' '&&recM.st==='rec'?'recStop':'recCancel').click()}else if(e.key!=='Tab'&&e.key!=='Enter')e.preventDefault();return}
  const mod=e.ctrlKey||e.metaKey;if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();if(!document.querySelector('dialog[open]'))saveFile();return}
  if(document.querySelector('dialog[open]')||e.target.closest('input:not([type=checkbox]):not([type=range]),textarea'))return;
  if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();$(e.shiftKey?'redo':'undo').click();return}
  if(mod&&e.key.toLowerCase()==='y'){e.preventDefault();$('redo').click();return}
  if(mod||e.altKey||e.target.closest('select,input,summary'))return;
  if(e.key===' '){e.preventDefault();if(!e.repeat)$('play').click();return}
  const ar=e.key.startsWith('Arrow');
  if(melEditOn&&melSel>=0&&S.mel.notes[melSel]&&(ar||e.key==='Delete'||e.key==='Backspace')&&!e.target.closest('.bar')){e.preventDefault();if(!ar)return $('melDel').click();
    const n=S.mel.notes[melSel],v=/Up|Down/.test(e.key),d=/Up|Right/.test(e.key)?1:-1;change(v?'音の高さ':'音の位置',()=>{if(v)n[0]=lim(n[0]+d);else n[1]=r4(Math.max(minB(),n[1]+d*gridB()));S.mel.notes.sort((a,b)=>a[1]-b[1]);melSel=S.mel.notes.indexOf(n)});if(v)blip(S.mel.notes[melSel][0]);return}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const d=e.key==='ArrowRight'?1:-1;if(e.shiftKey)sel.end=Math.max(sel.bar,Math.min(S.chords.length-1,sel.end+d));else{const i=Math.max(0,Math.min(S.chords.length-1,(d>0?sel.end:sel.bar)+d));pick(i,hOf(i))}render();focusBar()}
});
addEventListener('keyup',e=>{if(e.key===' '&&e.target.closest('button'))e.preventDefault()});
let rz=0;addEventListener('resize',()=>{cancelAnimationFrame(rz);rz=requestAnimationFrame(render)});

/* ========= 起動 ========= */
try{const t=localStorage.getItem('mmkpc.song');if(t){const r=checkSong({song:JSON.parse(t)});if(!r.errs.length)S=r.song}}catch(e){}
render();loadKit();loadRec();loadMid();requestAnimationFrame(frame);
}

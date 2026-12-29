/* ========= 持ち込み MIDI を鳴らす音源(サウンドフォント SF2 を読む) ========= */
let SF=null,sfP=null;
function ensureSf(){
  return sfP||(sfP=(async()=>{
    const raw=b64buf($('sfData').textContent.trim());
    const u=new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    SF=parseSf(u);$('sfData').textContent='';return SF})().catch(e=>{console.error(e);sfP=null;throw e}));
}
function parseSf(u){
  const d=new DataView(u.buffer),id=p=>String.fromCharCode(u[p],u[p+1],u[p+2],u[p+3]),C={};
  for(let p=12;p<u.length-8;){const n=d.getUint32(p+4,true);if(id(p)==='LIST')for(let q=p+12;q<p+8+n;){const m=d.getUint32(q+4,true);C[id(q)]=[q+8,m];q+=8+m+(m&1)}p+=8+n+(n&1)}
  const tab=(k,sz,f)=>{const [o,n]=C[k],a=[];for(let i=0;i<n/sz;i++)a.push(f(o+i*sz));return a},u16=p=>d.getUint16(p,true),i16=p=>d.getInt16(p,true),u32=p=>d.getUint32(p,true);
  const phdr=tab('phdr',38,p=>({prog:u16(p+20),bank:u16(p+22),bag:u16(p+24)})),pbag=tab('pbag',4,u16),pgen=tab('pgen',4,p=>[u16(p),i16(p+2),u[p+2],u[p+3]]);
  const inst=tab('inst',22,p=>u16(p+20)),ibag=tab('ibag',4,u16),igen=tab('igen',4,p=>[u16(p),i16(p+2),u[p+2],u[p+3]]);
  const shdr=tab('shdr',46,p=>({s:u32(p+20),e:u32(p+24),ls:u32(p+28),le:u32(p+32),sr:u32(p+36),root:u[p+40],cor:d.getInt8(p+41),type:u16(p+44)}));
  const zones=(bag,gen,a,b,end)=>{const out=[];let g0={};for(let i=a;i<b;i++){const g={};for(let j=bag[i];j<bag[i+1];j++){const [o,v,lo,hi]=gen[j];g[o]=o===43||o===44?[lo,hi]:v}if(g[end]==null){if(i===a)g0=g;continue}out.push({...g0,...g})}return out};
  const pre={};for(let i=0;i<phdr.length-1;i++)pre[phdr[i].bank+':'+phdr[i].prog]=[phdr[i].bag,phdr[i+1].bag];
  return {pre,memo:{},bufs:{},smp:C.smpl[0],u,shdr,
    get(bank,prog){const k=bank+':'+prog;if(this.memo[k])return this.memo[k];const r=this.pre[k]||this.pre[bank===128?'128:0':'0:'+prog]||this.pre['0:0'];
      return this.memo[k]=zones(pbag,pgen,r[0],r[1],41).map(p=>({p,z:zones(ibag,igen,inst[p[41]],inst[p[41]+1],53)}))},
    buf(i){if(this.bufs[i])return this.bufs[i];const h=shdr[i],n=Math.max(1,h.e-h.s),b=ctx.createBuffer(1,n,Math.max(8000,h.sr)),c=b.getChannelData(0);for(let j=0;j<n;j++)c[j]=d.getInt16(this.smp+(h.s+j)*2,true)/32768;return this.bufs[i]=b}};
}
const inR=(r,v)=>!r||(v>=r[0]&&v<=r[1]);
let exclu={};
/* 1 音鳴らす。cents = ピッチベンド [[時刻, セント], …] */
function sfNote(drumKit,prog,key,vel,t,dur,out,cents){
  for(const {p,z} of SF.get(drumKit?128:0,prog)){
    if(!inR(p[43],key)||!inR(p[44],vel))continue;
    for(const g of z){
      if(!inR(g[43],key)||!inR(g[44],vel))continue;const h=SF.shdr[g[53]];if(!h||h.type&0x8000)continue;
      const add=(o,df)=>(g[o]??df)+(p[o]??0),tc=(o)=>Math.pow(2,Math.max(-12000,Math.min(8000,add(o,-12000)))/1200);
      const k=g[46]>=0?g[46]:key,v=g[47]>=0?g[47]:vel,root=g[58]>=0?g[58]:h.root;
      const s=ctx.createBufferSource(),e=ctx.createGain();s.buffer=SF.buf(g[53]);
      const cent=(k-root)*add(56,100)+add(51,0)*100+add(52,0)+h.cor;s.playbackRate.value=Math.pow(2,cent/1200);
      const off=Math.max(0,((g[0]||0)+(g[4]||0)*32768)/h.sr);
      if((g[54]&3)===1||(g[54]&3)===3){const a=(h.ls-h.s+(g[2]||0)+(g[45]||0)*32768)/h.sr,b=(h.le-h.s+(g[3]||0)+(g[50]||0)*32768)/h.sr;if(b>a){s.loop=true;s.loopStart=a;s.loopEnd=b}}
      if(cents)for(const [ct,c] of cents)s.detune.setValueAtTime(c,Math.max(t,ct));
      // 音量の動き(立ち上がり → 減衰 → 保持 → 余韻)
      const pk=Math.pow(v/127,2)*Math.pow(10,-Math.max(0,add(48,0))*.4/200),dl=tc(33),at=tc(34),hd=tc(35)*Math.pow(2,(60-k)*(g[39]||0)/1200),dc=tc(36)*Math.pow(2,(60-k)*(g[40]||0)/1200),sB=Math.max(0,Math.min(1000,add(37,0))),rl=Math.max(.02,tc(38));
      const dEnd=dc*sB/1000,fl=x=>Math.max(1e-5,x),lv=x=>{x-=dl;if(x<=0)return 0;if(x<at)return pk*x/at;x-=at+hd;if(x<=0)return pk;return pk*Math.pow(10,-(x>=dEnd?sB:sB*x/dEnd)/200)};
      const G=e.gain,end=Math.max(dur,.01),T1=dl+at,T2=T1+hd,T3=T2+dEnd;
      G.setValueAtTime(0,t);G.setValueAtTime(0,t+dl);
      G.linearRampToValueAtTime(fl(lv(Math.min(T1,end))),t+Math.min(T1,end));
      if(end>T1)G.setValueAtTime(fl(pk),t+Math.min(T2,end));
      if(end>T2)G.exponentialRampToValueAtTime(fl(lv(Math.min(T3,end))),t+Math.min(T3,end));
      if(end>T3)G.setValueAtTime(fl(lv(end)),t+end);
      G.setTargetAtTime(0,t+end,rl/9);
      let node=s;const fc=add(8,13500),me=add(11,0);
      // こもり具合(フィルター)。me = 鳴った瞬間に開く量(セント)。開く → 保つ → 閉じる の時間も音源の指定どおりにする
      if(Math.min(fc,fc+me)<13000){const f=ctx.createBiquadFilter(),F=f.frequency,hz=c=>Math.max(20,Math.min(20000,ctx.sampleRate*.49,8.176*Math.pow(2,c/1200)));f.type='lowpass';f.Q.value=Math.max(0,add(9,0)/10-3);F.value=hz(fc);
        if(me){const D=tc(25),A=tc(26),H=tc(27)*Math.pow(2,(60-k)*(g[31]||0)/1200),C=tc(28)*Math.pow(2,(60-k)*(g[32]||0)/1200),sm=Math.max(0,Math.min(1000,add(29,0)))/1000,t1=t+D+A,t2=t1+H;
          F.setValueAtTime(hz(A>.002?fc:fc+me),t);if(A>.002){F.setValueAtTime(hz(fc),t+D);F.exponentialRampToValueAtTime(hz(fc+me),t1)}
          if(sm>0){F.setValueAtTime(hz(fc+me),t2);F.exponentialRampToValueAtTime(hz(fc+me*(1-sm)),t2+Math.max(.002,C*sm))}}
        node.connect(f);node=f}
      node.connect(e).connect(out);s.start(t,off);s.stop(t+end+rl);
      const x=g[57];if(x){const q=prog+':'+x;if(exclu[q]&&exclu[q].t<t-.001)exclu[q].l.forEach(o=>{o.gain.cancelScheduledValues(t);o.gain.setTargetAtTime(0,t,.01)});if(!exclu[q]||exclu[q].t<t-.001)exclu[q]={t,l:[]};exclu[q].l.push(e)}
      s.onended=()=>{try{e.disconnect()}catch(er){}};
    }}
}
const GMN='ピアノ,明るいピアノ,エレクトリック・グランド,ホンキートンク,エレピ 1,エレピ 2,ハープシコード,クラビ,チェレスタ,グロッケン,オルゴール,ビブラフォン,マリンバ,シロフォン,チューブラーベル,ダルシマー,ドローバー・オルガン,パーカッシブ・オルガン,ロック・オルガン,教会オルガン,リード・オルガン,アコーディオン,ハーモニカ,バンドネオン,ナイロン弦ギター,スチール弦ギター,ジャズギター,クリーンギター,ミュートギター,オーバードライブ,ディストーション,ギター・ハーモニクス,アコースティックベース,指弾きベース,ピック弾きベース,フレットレスベース,スラップベース 1,スラップベース 2,シンセベース 1,シンセベース 2,バイオリン,ビオラ,チェロ,コントラバス,トレモロ弦,ピチカート,ハープ,ティンパニ,ストリングス 1,ストリングス 2,シンセ弦 1,シンセ弦 2,コーラス「アー」,コーラス「ウー」,シンセボイス,オーケストラヒット,トランペット,トロンボーン,チューバ,ミュートトランペット,ホルン,ブラス,シンセブラス 1,シンセブラス 2,ソプラノサックス,アルトサックス,テナーサックス,バリトンサックス,オーボエ,イングリッシュホルン,ファゴット,クラリネット,ピッコロ,フルート,リコーダー,パンフルート,ボトル,尺八,口笛,オカリナ,リード(矩形波),リード(ノコギリ波),リード(カリオペ),リード(チフ),リード(チャラン),リード(声),リード(5 度),ベース+リード,パッド(ニューエイジ),パッド(ウォーム),パッド(ポリシンセ),パッド(クワイア),パッド(ボウ),パッド(メタリック),パッド(ハロー),パッド(スイープ),雨,サウンドトラック,クリスタル,アトモスフィア,ブライトネス,ゴブリン,エコー,SF,シタール,バンジョー,三味線,琴,カリンバ,バグパイプ,フィドル,シャナイ,ティンクルベル,アゴゴ,スチールドラム,ウッドブロック,太鼓,メロディックタム,シンセドラム,逆シンバル,ギターのフレット音,ブレス音,波,鳥,電話,ヘリコプター,拍手,銃声'.split(',');

/* ========= 持ち込み MIDI のパート =========
 MID = {parts:[{name, ch, drum, prog, on, solo, vol, notes:[[高さ, 始まり(拍), 長さ(拍), 強さ, 音色?]], bend:[[拍, セント]]}], tm:[小節ごとの長さの倍率]|null}
 中身は書き換えず、変えるときは新しい MID を作る(戻す機能のため) */
let MID=null,midSaved=null,midT=0;
const MCOL=['#46e0f0','#4aa3ff','#6f8fc0','#8f86ff','#6c8bbd','#4fa8a0','#4fae72','#8ff08f','#20c8f0','#10dca8','#ff9f3a','#e07fb0'];
const PSEL={};
const spbOf=pb=>60/S.bpm*(MID&&MID.tm&&MID.tm[Math.max(0,pb)]||1);
const barsTime=(a,b)=>{let t=0;for(let i=a;i<b;i++)t+=spbOf(i)*beatsPB();return t};
const beatSec=b=>{if(b<0)return b*spbOf(0);const bp=beatsPB(),i=Math.min(S.chords.length,Math.floor(b/bp+1e-9));return barsTime(0,i)+(b-i*bp)*spbOf(i)}; // 曲の頭から数えた拍 → 秒
/* 1 小節目より前から始まる歌か */
const preNotes=()=>S.mel.notes.some(n=>n[1]<-1e-6);
function preVoice(){if(!REC||!S.mel.recOn)return false;const i=voiceMask(REC).indexOf(1);return i>=0&&beatSec(S.mel.recBeat||0)+i*REC.tr.hop+.12-REC.anchor<-.12&&REC.buf.duration-REC.anchor+beatSec(S.mel.recBeat||0)>0}
const hasPre=()=>(S.mel.on&&preNotes())||preVoice();
const midIdx=new WeakMap(); // 小節ごとの音符の早見表
function midBar(part,pb){const bp=beatsPB();let m=midIdx.get(part.notes);if(!m||m.bp!==bp){m={bp,b:[]};for(const n of part.notes)(m.b[Math.floor(n[1]/bp+1e-6)]||(m.b[Math.floor(n[1]/bp+1e-6)]=[])).push(n);midIdx.set(part.notes,m)}return m.b[pb]||[]}
let mbus=[];
const partGain=(i)=>{const p=MID.parts[i],any=MID.parts.some(q=>q.solo);return (any?p.solo:p.on)?Math.pow(p.vol/100,2)*1.56:0};
function partOut(i){if(!mbus[i]){mbus[i]=ctx.createGain();mbus[i].gain.value=partGain(i);mbus[i].connect(bus.midi)}return mbus[i]}
function applyMid(){if(ctx&&MID)mbus.forEach((g,i)=>{if(MID.parts[i])g.gain.setTargetAtTime(partGain(i),ctx.currentTime,.02)})}
function playMid(pb,T,beats,spb,all=true){
  if(!MID||!SF)return;
  MID.parts.forEach((p,i)=>{if(!all&&!partGain(i))return;const o=partOut(i),b0=pb*beats;
    for(const n of midBar(p,pb)){const t=T+Math.max(0,(n[1]-b0)*spb);let c=null;
      if(p.bend.length){c=[];let cur=0;for(const [q,v] of p.bend){if(q<=n[1]+1e-6)cur=v;else if(q<n[1]+n[2]+1)c.push([T+(q-b0)*spb,v]);else break}c.unshift([t,cur]);if(c.length===1&&!cur)c=null}
      sfNote(p.drum,n[4]??p.prog,n[0],n[3],t,n[2]*spb,o,c)}});
}
const midMap=f=>{if(MID)MID={...MID,parts:MID.parts.map(f)}};
function midShift(at,n,dup){ // at 小節目の前に n 小節あける。dup=[a,b] ならその範囲を写す
  if(!MID)return;const bp=beatsPB(),A=at*bp,d=n*bp,mv=l=>l.map(x=>x[1]>=A-1e-6?[x[0],r4(x[1]+d),...x.slice(2)]:x);
  midMap(p=>{let ns=mv(p.notes);if(dup)ns=ns.concat(p.notes.filter(x=>x[1]>=dup[0]*bp-1e-6&&x[1]<dup[1]*bp-1e-6).map(x=>[x[0],r4(x[1]+(at-dup[0])*bp),...x.slice(2)])).sort((x,y)=>x[1]-y[1]);return {...p,notes:ns,bend:p.bend.map(([q,v])=>[q>=A?r4(q+d):q,v])}});
  if(MID.tm){const t=[...MID.tm];t.splice(at,0,...(dup?MID.tm.slice(...dup):Array(n).fill(MID.tm[Math.max(0,at-1)]||1)));MID={...MID,tm:t}}
}
function midCut(a,b){
  if(!MID)return;const bp=beatsPB(),A=a*bp,B=(b+1)*bp,d=B-A;
  midMap(p=>({...p,notes:p.notes.filter(n=>n[1]<A-1e-6||n[1]>=B-1e-6).map(n=>n[1]>=B-1e-6?[n[0],r4(n[1]-d),...n.slice(2)]:n),bend:p.bend.filter(q=>q[0]<A||q[0]>=B).map(([q,v])=>[q>=B?r4(q-d):q,v])}));
  if(MID.tm)MID={...MID,tm:MID.tm.filter((_,i)=>i<a||i>b)};
}
function setPart(i,o,label){change(label,()=>midMap((p,j)=>j===i?{...p,...o}:p));applyMid()}
let midOpen=false;try{midOpen=localStorage.getItem('mmkpc.midOpen')==='1'}catch(e){} // 初めての人が迷わないよう、最初は閉じておく
$('midTog').onclick=()=>{midOpen=!midOpen;try{localStorage.setItem('mmkpc.midOpen',midOpen?'1':'0')}catch(e){}renderMid();if(midOpen)$('midSec').scrollIntoView({block:'nearest'})};
function renderMid(){
  $('midSec').hidden=!MID;if(!MID)return;
  $('midBody').hidden=$('midAll').hidden=$('midDel').hidden=!midOpen;$('midTog').setAttribute('aria-expanded',midOpen);$('midArr').textContent=midOpen?'▼':'▶';
  $('midInfo').textContent=midOpen?'右の帯をクリックすると、その場所へ移動します':MID.parts.length+' パート(押すと開きます)';if(!midOpen)return;
  const L=$('midList');
  if(L._n!==MID.parts.length||L._k!==MID.parts.map(p=>p.name+p.drum).join()){
    L._n=MID.parts.length;L._k=MID.parts.map(p=>p.name+p.drum).join();
    const go=GMN.map((n,i)=>'<option value="'+i+'">'+n+'</option>').join('');
    L.innerHTML=MID.parts.map((p,i)=>'<div class="mrow" data-i="'+i+'" style="--c:'+MCOL[i%MCOL.length]+'"><span class="mn" title="'+esc(p.name)+'">'+esc(p.name)+'</span><button data-a="on" title="鳴らす / 消す">音</button><button data-a="solo" title="このパートだけ聴く">ソロ</button>'+(p.drum?'<select disabled aria-label="音色"><option>ドラム</option></select>':'<select data-a="prog" aria-label="'+esc(p.name)+'の音色">'+go+'</select>')+'<input type="range" min="0" max="100" data-a="vol" aria-label="'+esc(p.name)+'の音量">'+(p.drum?'<span></span>':'<button data-a="mel" title="上のメロディ欄に移して、音符を直せるようにする">直す</button>')+'<canvas></canvas></div>').join('');
  }
  L.querySelectorAll('.mrow').forEach((r,i)=>{const p=MID.parts[i];r.querySelector('[data-a=on]').setAttribute('aria-pressed',p.on);r.querySelector('[data-a=solo]').setAttribute('aria-pressed',!!p.solo);r.classList.toggle('off',!partGain(i));const s=r.querySelector('[data-a=prog]');if(s)s.value=p.prog;r.querySelector('[data-a=vol]').value=p.vol;drawLane(r.querySelector('canvas'),p,MCOL[i%MCOL.length])});
}
function drawLane(cv,p,col){
  const W=cv.clientWidth,H=cv.clientHeight,dpr=devicePixelRatio||1,tot=S.chords.length*beatsPB();if(!W)return;
  const sig=[W,tot,S.sections.map(s=>s.bar).join()].join();if(cv._p===p.notes&&cv._s===sig)return;cv._p=p.notes;cv._s=sig;
  cv.width=W*dpr;cv.height=H*dpr;const g=cv.getContext('2d');g.scale(dpr,dpr);
  g.fillStyle='#4a5a70';for(const s of S.sections)g.fillRect((s.bar-1)*beatsPB()/tot*W,0,1,H);
  let lo=127,hi=0;for(const n of p.notes){lo=Math.min(lo,n[0]);hi=Math.max(hi,n[0])}const k=(H-5)/Math.max(6,hi-lo);
  g.fillStyle=col;for(const n of p.notes)g.fillRect(n[1]/tot*W,H-3.5-(n[0]-lo)*k,Math.max(1,n[2]/tot*W-.3),2);
}
$('midList').addEventListener('click',e=>{const b=e.target.closest('[data-a]'),r=e.target.closest('.mrow');if(!r)return;const i=+r.dataset.i,p=MID.parts[i];
  if(e.target.tagName==='CANVAS'){const q=e.target.getBoundingClientRect(),bar=Math.max(0,Math.min(S.chords.length-1,Math.floor((e.clientX-q.left)/q.width*S.chords.length)));pick(bar,hOf(bar));if(playing)start(bar);render();const el=$('prog').querySelector('.bar[data-b="'+bar+'"]');if(el)showBar(el);return}
  if(!b)return;if(b.dataset.a==='on')setPart(i,{on:!p.on},p.on?'パートを消す':'パートを鳴らす');
  else if(b.dataset.a==='solo')setPart(i,{solo:!p.solo},'ソロ');
  else if(b.dataset.a==='mel'){const near={};let last=-1;for(const n of p.notes)if(!near[n[1]]||n[0]>near[n[1]][0])near[n[1]]=n;const ns=Object.values(near).sort((a,b)=>a[1]-b[1]).filter(n=>{const ok=n[1]>last+.03;if(ok)last=n[1];return ok}).map(n=>[lim(n[0]),n[1],n[2]]);
    melOpen=true;change('メロディ欄に移す',()=>{S.mel.notes=ns;S.mel.on=true;S.mel.recBeat=S.mel.recBeat||0;melSel=-1;midMap((q,j)=>j===i?{...q,on:false,solo:false}:q)});applyMid();$('melSec').scrollIntoView({block:'nearest',behavior:'smooth'});toast('「'+p.name+'」をメロディ欄に移しました。元のパートは消音にしてあります。'+(ns.length<p.notes.length*.95?'\n重なった音は、いちばん高い音だけにしました。':''))}});
$('midList').addEventListener('change',e=>{const a=e.target.dataset.a,r=e.target.closest('.mrow');if(!r||!a)return;const i=+r.dataset.i;
  if(a==='prog')setPart(i,{prog:+e.target.value,notes:MID.parts[i].notes.map(n=>n.length>4?n.slice(0,4):n)},'パートの音色');else if(a==='vol')setPart(i,{vol:+e.target.value},'パートの音量')});
$('midList').addEventListener('input',e=>{if(e.target.dataset.a!=='vol'||!mbus.length)return;const i=+e.target.closest('.mrow').dataset.i;if(mbus[i]&&partGain(i))mbus[i].gain.setTargetAtTime(Math.pow(e.target.value/100,2)*1.56,ctx.currentTime,.02)});
$('midDel').onclick=()=>{change('持ち込み MIDI を外す',()=>{MID=null;S.keys.on=S.bass.on=S.drums.on=true});toast('MIDI のパートを外し、M-Maker の伴奏に切り替えました。')};
$('midAll').onclick=()=>{change('全部のパートを鳴らす',()=>midMap(p=>({...p,on:true,solo:false})));applyMid()};
function checkMid(m){ // ファイルから読んだものを確かめる
  if(!m||!Array.isArray(m.parts))return null;const N=(v,a,b,d)=>{v=+v;return isFinite(v)?Math.max(a,Math.min(b,v)):d};
  const parts=m.parts.slice(0,64).map(p=>({name:String(p.name||'パート').slice(0,40),ch:N(p.ch,0,15,0)|0,drum:!!p.drum,prog:N(p.prog,0,127,0)|0,on:p.on!==false,solo:!!p.solo,vol:N(p.vol,0,100,80),
    notes:(Array.isArray(p.notes)?p.notes:[]).filter(n=>Array.isArray(n)&&isFinite(n[1])&&n[1]>=0&&n[2]>0).map(n=>{const o=[N(n[0],0,127,60)|0,+n[1],+n[2],N(n[3],1,127,90)|0];if(n[4]!=null)o.push(N(n[4],0,127,0)|0);return o}).sort((a,b)=>a[1]-b[1]),
    bend:(Array.isArray(p.bend)?p.bend:[]).filter(q=>Array.isArray(q)&&isFinite(q[0])&&isFinite(q[1])).map(q=>[+q[0],+q[1]])})).filter(p=>p.notes.length);
  return parts.length?{parts,tm:Array.isArray(m.tm)?m.tm.map(v=>N(v,.05,20,1)):null}:null;
}

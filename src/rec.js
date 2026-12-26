/* ========= その場で録音 =========
 マイクの音を、再生と同じ時計(AudioContext)の時刻つきで受け取る。伴奏の 1 小節目の頭が録音の何秒目かが正確にわかるので、位置合わせがいらない */
let recM=null,micId='',latAdj=0;try{latAdj=+localStorage.getItem('mmkpc.lat')||0}catch(e){}
const WK="registerProcessor('cap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0;this.t=0}process(i){const c=i[0];if(!c||!c[0])return true;if(!this.n)this.t=currentTime;const L=c[0].length;for(let k=0;k<L;k++){let v=0;for(let j=0;j<c.length;j++)v+=c[j][k];this.b[this.n+k]=v/c.length}this.n+=L;if(this.n>=2048){this.port.postMessage({t:this.t,b:this.b});this.b=new Float32Array(2048);this.n=0}return true}})";
const recSay=(t,err)=>{$('recMsg').textContent=t;$('recMsg').classList.toggle('err',!!err)};
function recUI(){
  const on=!!recM;document.body.classList.toggle('recing',on);
  for(const id of['songSec','midSec','low','melTools','melOpts'])$(id).inert=on;document.querySelectorAll('header>*').forEach(e=>e.inert=on);
  $('zoneIdle').hidden=on;$('zoneRec').hidden=!on;
}
async function micList(){try{const l=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput'&&d.deviceId&&d.label);$('micSel').hidden=l.length<2;$('micSel').innerHTML=l.map(d=>'<option value="'+esc(d.deviceId)+'">'+esc(d.label)+'</option>').join('');if(l.some(d=>d.deviceId===micId))$('micSel').value=micId}catch(e){}}
$('micSel').onchange=e=>micId=e.target.value;
async function recStart(){
  if(recM)return;unlock();if(!ctx)return recSay('このブラウザでは録音できません。',1);
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!ctx.audioWorklet)return recSay('この開き方では録音できません。Chrome か Edge で開いてください。',1);
  stop();stopSolo();const M=recM={st:'wait',blocks:[],peak:0,base:$('melAt').value==='sel'?sel.bar:0,back:$('recBack').checked,t0:null};
  recSay('');recUI();$('recState').textContent='マイクの準備中…';$('recSub').textContent='「マイクの使用」を聞かれたら、許可を押してください';$('recStop').disabled=true;$('recLv').style.width='0';
  try{
    const a={echoCancellation:false,noiseSuppression:false,autoGainControl:false};if(micId)a.deviceId={ideal:micId};
    M.stream=await navigator.mediaDevices.getUserMedia({audio:a});if(recM!==M)return M.stream.getTracks().forEach(t=>t.stop());
    const tr=M.stream.getAudioTracks()[0],se=tr.getSettings?tr.getSettings():{};micId=se.deviceId||micId;M.inLat=Math.min(.2,se.latency||.01);tr.onended=()=>{if(recM===M)recEnd(M.st==='rec')};micList();
    if(MID)await ensureSf();
    if(!recStart.ok){await ctx.audioWorklet.addModule('data:text/javascript,'+encodeURIComponent(WK));/* blob: だと、ファイルを直接開いたとき(file://)に読めない */recStart.ok=true}
    if(recM!==M)return;if(ctx.state!=='running')await ctx.resume();
    M.src=ctx.createMediaStreamSource(M.stream);M.node=new AudioWorkletNode(ctx,'cap');M.mute=ctx.createGain();M.mute.gain.value=0;M.src.connect(M.node).connect(M.mute).connect(ctx.destination);
    let last=0,sm=0;M.node.port.onmessage=({data})=>{M.blocks.push(data);let p=0;for(const v of data.b)p=Math.max(p,Math.abs(v));if(M.t0&&data.t>M.t0)M.peak=Math.max(M.peak,p);sm=Math.max(p,sm*.85);$('recLv').style.width=Math.min(100,Math.sqrt(sm)*100)+'%';$('recLv').classList.toggle('hot',p>.97);
      if(M.t0){const s=Math.max(0,ctx.currentTime-M.t0);if(s-last>.2){last=s;$('recSub').textContent=fmtTime(s)+' / 2:00'}if(s>=118)recEnd(true)}};
    M.st='rec';$('recStop').disabled=false;$('recState').textContent='カウント…';$('recSub').textContent='1 小節のカウントのあとに歌います';
    start(M.base);
  }catch(e){
    if(recM!==M)return;recEnd(false);const n=e&&e.name;console.warn('rec',n,e&&e.message);
    recSay(n==='NotAllowedError'||n==='SecurityError'?'マイクが許可されていません。アドレス欄の左にあるアイコンから、マイクを「許可」にしてください。':n==='NotFoundError'?'マイクが見つかりません。つないでから、もう一度押してください。':n==='NotReadableError'?'マイクを使えません。ほかのアプリが使っていないか確かめてください。':'録音を始められませんでした。',1);
  }
}
/* 録音を終える。keep=false なら捨てる */
async function recEnd(keep){
  const M=recM;if(!M)return;const lat=(ctx.outputLatency||ctx.baseLatency||0)+(M.inLat||0);
  if(keep&&M.st==='rec'){M.st='tail';$('recStop').disabled=true;await new Promise(r=>setTimeout(r,120));if(recM!==M)return}
  recM=null;if(playing)stop();
  try{if(M.src){M.src.disconnect();M.node.disconnect();M.mute.disconnect()}}catch(e){}
  if(M.stream)M.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});recUI();
  if(!keep)return;
  if(!M.t0||!M.blocks.length||ctx.currentTime-M.t0<.6)return recSay('カウントのあとに歌ってから、止めてください。',1);
  if(M.peak<.004)return recSay('マイクの音が入っていませんでした。マイクの選び方と音量を確かめてください。',1);
  recSay('音符にしています…');await new Promise(r=>setTimeout(r,40));
  try{
    // 受け取った音を、時刻どおりに 1 本につなぐ。歌い出しが早い人のために 1 拍前から残す
    const sr=ctx.sampleRate,zero=M.t0+lat+latAdj/1000,from=Math.max(M.blocks[0].t,zero-Math.min(1,60/S.bpm)),end=M.blocks[M.blocks.length-1].t+2048/sr,x=new Float32Array(Math.max(1,Math.ceil((end-from)*sr)));
    for(const {t,b} of M.blocks){const o=Math.round((t-from)*sr);if(o>=0&&o<x.length)x.set(b.subarray(0,x.length-o),o);else if(o<0&&o+b.length>0)x.set(b.subarray(-o),0)}
    const g=Math.min(8,.8/Math.max(.02,M.peak)),pc=new Int16Array(x.length);for(let i=0;i<x.length;i++)pc[i]=Math.max(-1,Math.min(1,x[i]*g))*32767;
    const d=new Date(),z=v=>String(v).padStart(2,'0'),name='録音 '+z(d.getMonth()+1)+'-'+z(d.getDate())+' '+z(d.getHours())+'.'+z(d.getMinutes())+'.wav';
    const rec=await makeRec(toWav1(pc,sr),name,'audio/wav',zero-from);rec.adj=latAdj;
    const base=M.base*beatsPB(),ns=humNotes(rec,base);
    change('録音',()=>{REC=rec;S.mel.notes=ns;S.mel.on=true;S.mel.recOn=true;S.mel.recBeat=base;melSel=-1});keepRec();$('melWrap').scrollLeft=Math.max(0,base*PXB-20);
    recSay(ns.length?'録音しました。▶ で聴けます。':'録音しました。音の高さは読み取れなかったので、声だけ鳴ります。');$('recBtn').textContent='● 録り直す';melStat(ns.length?'音符 '+ns.length+' 個にしました。':'');
  }catch(e){console.error(e);recSay('録音を音符にできませんでした。もう一度録ってみてください。',1)}
}
function beatClock(bar){return t=>{if(t<=0)return t/spbOf(bar);let b=0,i=bar;const bp=beatsPB(),N=S.chords.length;for(let k=0;k<2000;k++){const d=spbOf(i%N)*bp;if(t<d)return b+t/spbOf(i%N);t-=d;b+=bp;i++}return b}}
function toWav1(p,sr){const b=new ArrayBuffer(44+p.length*2),d=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>d.setUint8(o+i,c.charCodeAt(0)));w(0,'RIFF');d.setUint32(4,36+p.length*2,true);w(8,'WAVEfmt ');d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,sr,true);d.setUint32(28,sr*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);w(36,'data');d.setUint32(40,p.length*2,true);new Int16Array(b,44).set(p);return b}
$('recBtn').onclick=recStart;$('recStop').onclick=()=>recEnd(true);$('recCancel').onclick=()=>{recEnd(false);recSay('録音をやめました。')};
/* 録音の保存:伴奏と一緒に / 声だけ */
$('recSave').onclick=()=>{if(!REC)return;$('rsErr').textContent='';$('rsProg').hidden=true;$('recDlg').showModal()};
$('recDlg').addEventListener('cancel',e=>{if(busy)e.preventDefault()});
$('rsGo').onclick=async()=>{
  if(busy||!REC)return;const both=document.querySelector('[name=rsw]:checked').value==='both',mp3=document.querySelector('[name=rsf]:checked').value==='mp3',P=$('rsProg');
  busy=true;$('rsGo').disabled=true;$('rsGo').textContent='作っています…';P.hidden=false;P.value=0;$('rsErr').textContent='';await new Promise(r=>setTimeout(r,40));
  try{
    let pcm,sr;
    if(both){ // 録音した小節だけを、録ったときと同じ並びで作る(曲より長く録ったときは、伴奏もくり返す)
      const N=S.chords.length,a=Math.max(0,Math.min(N-1,Math.floor((S.mel.recBeat||0)/beatsPB()))),end=REC.buf.duration-REC.anchor-.15,list=[];let t=-((S.mel.recBeat||0)/beatsPB()-a)*barsTime(a,a+1);
      for(let i=a;(t<end||!list.length)&&list.length<600;i++){if(MID&&i>=N)break;list.push(i%N);t+=barsTime(i%N,i%N+1)}
      ({pcm,sr}=await renderSongAudio(a,N,1,true,$('rsMel').checked,v=>P.value=v*(mp3?.6:1),list));
    }else{stop();stopSolo();const b=REC.buf,n=b.length;sr=b.sampleRate;pcm=new Int16Array(n);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)pcm[i]+=Math.max(-1,Math.min(1,d[i]))*32767/b.numberOfChannels}}
    const nm=fileBase()+(both?'_歌と伴奏':'_声だけ');
    if(mp3)download(await toMp3(pcm,sr,v=>P.value=both?.6+v*.4:v),nm+'.mp3','audio/mpeg');else download(both?toWav(pcm,sr):toWav1(pcm,sr),nm+'.wav','audio/wav');
    $('recDlg').close();toast((both?'歌と伴奏':'声だけ')+'を保存しました。ダウンロードフォルダを見てください。');
  }catch(e){console.error(e);$('rsErr').textContent='保存できませんでした。もう一度試してください。'}
  finally{busy=false;$('rsGo').disabled=false;$('rsGo').textContent='保存する';P.hidden=true}
};
$('rsF').onchange=()=>$('rsMelL').hidden=document.querySelector('[name=rsw]:checked').value!=='both';
/* 声だけの細かい位置合わせ。その場で録ったものは、次の録音にも同じずれを使う */
const nudge=ms=>{if(!REC)return;const live=REC.adj!=null,v=Math.max(-400,Math.min(400,(REC.adj||0)+ms)),d=(v-(REC.adj||0))/1000;change('声の位置',()=>REC={...REC,anchor:Math.max(0,REC.anchor+d),adj:v,live});keepRec();if(live){latAdj=v;try{localStorage.setItem('mmkpc.lat',v)}catch(e){}}lastPb=-9};
$('latE').onclick=()=>nudge(10);$('latL').onclick=()=>nudge(-10);

/* ========= その場で録音 =========
 マイクの音を、再生と同じ時計(AudioContext)の時刻つきで受け取る。伴奏の 1 小節目の頭が録音の何秒目かが正確にわかるので、位置合わせがいらない */
/* 声のすき間を静かにする:歌っていない所に入った伴奏の漏れや雑音を下げる。元の録音(REC.bytes / REC.buf)は変えない */
let gateOn=true;try{gateOn=localStorage.getItem('mmkpc.gate')!=='0'}catch(e){}
function voiceMask(rec){ // 10ms ごとに、声が出ているか
  if(!rec.tr)rec.tr=humTrack(rec.buf);if(rec.mask)return rec.mask;const F=rec.tr.frames,n=F.length,vr=F.filter(f=>f.m!=null).map(f=>f.r).sort((a,b)=>a-b),m=new Uint8Array(n);if(!vr.length)return rec.mask=m;
  const g=vr[Math.floor(vr.length*.9)]*.16;let run=0;
  for(let i=0;i<n;i++){run=F[i].m!=null&&F[i].r>g?run+1:0;if(run===5)for(let k=Math.max(0,i-4-12);k<=i;k++)m[k]=1;else if(run>5)m[i]=1} // 0.05 秒以上続く声だけ。子音のぶん、0.12 秒前から開く
  let h=0;for(let i=0;i<n;i++){if(m[i])h=20;else if(h>0){h--;m[i]=2}}
  return rec.mask=m}
function playBuf(rec=REC){
  if(!gateOn)return rec.buf;if(rec.gb)return rec.gb;const m=voiceMask(rec);if(!m.some(Boolean))return rec.buf;
  const b=rec.buf,n=b.length,sr=b.sampleRate,o=(off?liveCtx:ctx).createBuffer(b.numberOfChannels,n,sr),hop=rec.tr.hop*sr,up=1-Math.exp(-1/(.008*sr)),dn=1-Math.exp(-1/(.05*sr));
  for(let c=0;c<b.numberOfChannels;c++){const x=b.getChannelData(c),y=o.getChannelData(c);let g=0;
    // 漏れがあるときは、歌の間に残るハイハットなどを減らすため、5kHz より上も下げる
    const w=2*Math.PI*5000/sr,cs=Math.cos(w),al=Math.sin(w)*.7071,a0=1+al,b0=(1-cs)/2/a0,b1=(1-cs)/a0,a1=-2*cs/a0,a2=(1-al)/a0;let x1=0,x2=0,y1=0,y2=0;
    for(let i=0;i<n;i++){const t=m[Math.min(m.length-1,Math.floor(i/hop))]?1:.02;g+=(t-g)*(t>g?up:dn);let v=x[i];if(rec.leak){const q=b0*v+b1*x1+b0*x2-a1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=q;v=q}y[i]=v*g}}
  return rec.gb=o}
/* 伴奏の引き算:スピーカーから出てマイクに入った伴奏を、鳴らした音そのもの(ref)から計算して消す。
   部屋とスピーカーの癖を「ref → マイク」の変換として周波数ごとに求め(声の大きい所は軽く扱う)、録音から引く */
function fft(re,im,inv){const n=re.length;for(let i=1,j=0;i<n;i++){let b=n>>1;for(;j&b;b>>=1)j^=b;j^=b;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t}}
  if(!fft.c||fft.n!==n){fft.n=n;fft.c=new Float64Array(n/2);fft.s=new Float64Array(n/2);for(let i=0;i<n/2;i++){fft.c[i]=Math.cos(2*Math.PI*i/n);fft.s[i]=Math.sin(2*Math.PI*i/n)}}
  const C=fft.c,Q=fft.s,sg=inv?1:-1;for(let L=2;L<=n;L<<=1){const h=L>>1,st=n/L;for(let i=0;i<n;i+=L)for(let k=0;k<h;k++){const c=C[k*st],s=sg*Q[k*st],a=i+k,b=a+h,xr=re[b]*c-im[b]*s,xi=re[b]*s+im[b]*c;re[b]=re[a]-xr;im[b]=im[a]-xi;re[a]+=xr;im[a]+=xi}}
  if(inv)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n}}
async function cancelBacking(y,x,sr){
  const N=32768,H=N/2,hop=N/4,K=Math.floor((y.length-N)/hop)+1,none={y,leak:false};let ex=0;for(let i=0;i<x.length;i+=7)ex+=x[i]*x[i];if(K<6||ex/x.length*7<1e-7)return none;
  const win=new Float32Array(N);for(let i=0;i<N;i++)win[i]=.5-.5*Math.cos(2*Math.PI*i/N);
  const X=[],Y=[],stp=Math.max(1,Math.ceil(K/160)); // 長い録音は間引いて調べる(メモリを抑える)
  let D=0;const spec=(s,o)=>{const re=new Float64Array(N),im=new Float64Array(N);for(let i=0;i<N;i++){const v=s[o+i];if(v)re[i]=v*win[i]}fft(re,im);return [Float32Array.from(re.subarray(0,H+1)),Float32Array.from(im.subarray(0,H+1))]};
  const load=async()=>{X.length=0;Y.length=0;for(let k=0;k<K;k+=stp){Y.push(spec(y,k*hop));const o=k*hop-D;X.push(o>=0?spec(x,o):[new Float32Array(H+1),new Float32Array(H+1)]);if(k%(stp*12)===0)await new Promise(r=>setTimeout(r))}};
  const solve=(hr,hi,taps)=>{ // hr/hi があれば、その残りの大きさで重みを付け直す。taps = 残す長さ(サンプル)
    const re=new Float64Array(N),im=new Float64Array(N);
    for(let b=0;b<=H;b++){let a=0,c=0,p=0,avg=0;for(let k=0;k<X.length;k++)avg+=X[k][0][b]**2+X[k][1][b]**2;avg/=X.length;let ey=0;for(let k=0;k<Y.length;k++)ey+=Y[k][0][b]**2+Y[k][1][b]**2;ey/=Y.length;
      for(let k=0;k<X.length;k++){const xr=X[k][0][b],xi=X[k][1][b],yr=Y[k][0][b],yi=Y[k][1][b];let er=yr,ei=yi;if(hr){er-=hr[b]*xr-hi[b]*xi;ei-=hr[b]*xi+hi[b]*xr}const w=1/(er*er+ei*ei+ey*.003+1e-9);a+=w*(yr*xr+yi*xi);c+=w*(yi*xr-yr*xi);p+=w*(xr*xr+xi*xi)}
      const q=p+1e-3*avg/(ey*.05+1e-9)*X.length*.05+1e-9;re[b]=a/q;im[b]=c/q;if(b&&b<H){re[N-b]=re[b];im[N-b]=-im[b]}}
    fft(re,im,true);if(taps)for(let i=0;i<N;i++){const t=i<H?i:i-N;if(t<-256||t>taps)re[i]=0;im[i]=0}return [re,im]};
  await load();let [h]=solve(null,null,0),pk=0;for(let i=0;i<sr*.35;i++)if(Math.abs(h[i])>Math.abs(h[pk]))pk=i;D=Math.max(0,pk-200);
  if(D)await load();let hr=null,hi=null,h2;
  for(let it=0;it<4;it++){let q;[h2,q]=solve(hr,hi,6000);hr=Float64Array.from(h2);hi=new Float64Array(N);fft(hr,hi);await new Promise(r=>setTimeout(r))}
  // 引く(ブロックごとの畳み込み)
  const est=new Float32Array(y.length),re=new Float64Array(N),im=new Float64Array(N),B=N-6300;
  for(let o=0;o<y.length;o+=B){for(let i=0;i<N;i++){const p=o+i-6000-D;re[i]=p>=0&&p<x.length?x[p]:0;im[i]=0}fft(re,im);for(let b=0;b<N;b++){const a=re[b]*hr[b]-im[b]*hi[b];im[b]=re[b]*hi[b]+im[b]*hr[b];re[b]=a}fft(re,im,true);for(let i=0;i<B&&o+i<y.length;i++)est[o+i]=re[i+6000];if((o/B)%16===0)await new Promise(r=>setTimeout(r))}
  // 声のない静かな所で、本当に減ったかを確かめる。減らないなら何もしない
  const W=Math.round(sr*.05),n=Math.floor(y.length/W),f=[];for(let i=0;i<n;i++){let a=0,b=0,c=0;for(let k=i*W;k<(i+1)*W;k++){a+=y[k]*y[k];const d=y[k]-est[k];b+=d*d;c+=est[k]*est[k]}f.push([a,b,c])}
  const act=f.filter(q=>q[2]>0).sort((a,b)=>a[1]-b[1]),lo=act.slice(0,Math.max(4,act.length>>2)),sum=i=>lo.reduce((s,q)=>s+q[i],0),top=[...f].sort((a,b)=>b[0]-a[0])[Math.floor(n*.05)][0],lk=f.reduce((s,q)=>s+q[2],0)/n;
  if(!(sum(1)<sum(0)*.6))return none;
  const o=new Float32Array(y.length);for(let i=0;i<y.length;i++)o[i]=y[i]-est[i];return {y:o,leak:lk>top*.0008,db:10*Math.log10(sum(0)/Math.max(1e-12,sum(1)))};
}
let recM=null,micId='',latAdj=0;try{latAdj=+localStorage.getItem('mmkpc.lat')||0}catch(e){}
const WK="registerProcessor('cap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0;this.t=0}process(i){const c=i[0],q=i[1];if(!c||!c[0])return true;if(!this.n){this.t=currentTime;this.r=new Float32Array(2048)}const L=c[0].length;for(let k=0;k<L;k++){let v=0,w=0;for(let j=0;j<c.length;j++)v+=c[j][k];if(q)for(let j=0;j<q.length;j++)w+=q[j][k];this.b[this.n+k]=v/c.length;this.r[this.n+k]=q&&q.length?w/q.length:0}this.n+=L;if(this.n>=2048){this.port.postMessage({t:this.t,b:this.b,r:this.r});this.b=new Float32Array(2048);this.n=0}return true}})";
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
    M.src=ctx.createMediaStreamSource(M.stream);M.node=new AudioWorkletNode(ctx,'cap',{numberOfInputs:2,numberOfOutputs:1});comp.connect(M.node,0,1);M.mute=ctx.createGain();M.mute.gain.value=0;M.src.connect(M.node).connect(M.mute).connect(ctx.destination);
    let last=0,sm=0;M.node.port.onmessage=({data})=>{M.blocks.push(data);let p=0;for(const v of data.b)p=Math.max(p,Math.abs(v));if(M.t0&&data.t>M.t0)M.peak=Math.max(M.peak,p);sm=Math.max(p,sm*.85);$('recLv').style.width=Math.min(100,Math.sqrt(sm)*100)+'%';$('recLv').classList.toggle('hot',p>.97);
      if(M.t0){const s=Math.max(0,ctx.currentTime-M.t0);if(s-last>.2){last=s;$('recSub').textContent=fmtTime(s)+' / 2:00'}if(s>=118)recEnd(true)}};
    // マイクが動き出す瞬間は音が乱れやすい(特にスマホ)。時計どおりに届き始めるまで待つ
    for(let i=0,ok=0;i<30&&ok<6;i++){await new Promise(r=>setTimeout(r,100));if(recM!==M)return;const q=M.blocks,z=q[q.length-1];ok=z&&ctx.currentTime-z.t<.25?ok+1:0}M.blocks.length=0;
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
  try{if(M.src){comp.disconnect(M.node);M.src.disconnect();M.node.disconnect();M.mute.disconnect()}}catch(e){}
  if(M.stream)M.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});recUI();
  if(!keep)return;
  if(!M.t0||!M.blocks.length||ctx.currentTime-M.t0<.6)return recSay('カウントのあとに歌ってから、止めてください。',1);
  if(M.peak<.004)return recSay('マイクの音が入っていませんでした。マイクの選び方と音量を確かめてください。',1);
  recSay('音符にしています…');await new Promise(r=>setTimeout(r,40));
  try{
    // 受け取った音を、時刻どおりに 1 本につなぐ。食って入る歌のために 1 小節前から残す
    const sr=ctx.sampleRate,zero=M.t0+lat+latAdj/1000,from=Math.max(M.blocks[0].t,zero-beatsPB()*spbOf(M.base)),end=M.blocks[M.blocks.length-1].t+2048/sr,x0=new Float32Array(Math.max(1,Math.ceil((end-from)*sr))),rf=new Float32Array(x0.length);
    const put=(d,b,o)=>{if(o>=0&&o<d.length)d.set(b.subarray(0,d.length-o),o);else if(o<0&&o+b.length>0)d.set(b.subarray(-o),0)};
    for(const {t,b,r} of M.blocks){const o=Math.round((t-from)*sr);put(x0,b,o);put(rf,r,o)}M.blocks.length=0;
    let cx={y:x0,leak:false};try{cx=await cancelBacking(x0,rf,sr)}catch(e){console.warn('cancel',e)}const x=cx.y,leak=cx.leak;M.peak=0;for(const v of x)M.peak=Math.max(M.peak,Math.abs(v));
    if(M.peak<.004)return recSay('歌声が入っていませんでした。マイクに近づいて、もう一度録ってみてください。',1);
    const g=Math.min(8,.8/Math.max(.02,M.peak)),pc=new Int16Array(x.length);for(let i=0;i<x.length;i++)pc[i]=Math.max(-1,Math.min(1,x[i]*g))*32767;
    const d=new Date(),z=v=>String(v).padStart(2,'0'),name='録音 '+z(d.getMonth()+1)+'-'+z(d.getDate())+' '+z(d.getHours())+'.'+z(d.getMinutes())+'.wav';
    const rec=await makeRec(toWav1(pc,sr),name,'audio/wav',zero-from);rec.adj=latAdj;
    const base=M.base*beatsPB(),ns=humNotes(rec,base);
    rec.leak=leak;change('録音',()=>{REC=rec;S.mel.notes=ns;S.mel.on=true;S.mel.recOn=true;S.mel.recBeat=base;melSel=-1});keepRec();$('melWrap').scrollLeft=Math.max(0,X(base)-20);
    recSay(ns.length?'録音しました。▶ で聴けます。':'録音しました。音の高さは読み取れなかったので、声だけ鳴ります。');$('recBtn').textContent='● 録り直す';if(leak)recSay('マイクに入った伴奏を消しました。イヤホンをつけると、もっときれいに録れます。');melStat(ns.length?'音符 '+ns.length+' 個にしました。':'');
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
      const N=S.chords.length,a=Math.max(0,Math.min(N-1,Math.floor((S.mel.recBeat||0)/beatsPB()))),end=REC.buf.duration-REC.anchor-.15,list=[];let t=beatSec(a*beatsPB())-beatSec(S.mel.recBeat||0);
      for(let i=a;(t<end||!list.length)&&list.length<600;i++){if(MID&&i>=N)break;list.push(i%N);t+=barsTime(i%N,i%N+1)}
      ({pcm,sr}=await renderSongAudio(a,N,1,true,$('rsMel').checked,v=>P.value=v*(mp3?.6:1),list));
    }else{stop();stopSolo();const b=playBuf(),n=b.length;sr=b.sampleRate;pcm=new Int16Array(n);for(let c=0;c<b.numberOfChannels;c++){const d=b.getChannelData(c);for(let i=0;i<n;i++)pcm[i]+=Math.max(-1,Math.min(1,d[i]))*32767/b.numberOfChannels}}
    const nm=fileBase()+(both?'_歌と伴奏':'_声だけ');
    if(mp3)download(await toMp3(pcm,sr,v=>P.value=both?.6+v*.4:v),nm+'.mp3','audio/mpeg');else download(both?toWav(pcm,sr):toWav1(pcm,sr),nm+'.wav','audio/wav');
    $('recDlg').close();toast((both?'歌と伴奏':'声だけ')+'を保存しました。ダウンロードフォルダを見てください。');
  }catch(e){console.error(e);$('rsErr').textContent='保存できませんでした。もう一度試してください。'}
  finally{busy=false;$('rsGo').disabled=false;$('rsGo').textContent='保存する';P.hidden=true}
};
$('rsF').onchange=()=>$('rsMelL').hidden=document.querySelector('[name=rsw]:checked').value!=='both';
/* 声だけの細かい位置合わせ。その場で録ったものは、次の録音にも同じずれを使う */
const nudge=ms=>{if(!REC)return;const live=REC.adj!=null,v=Math.max(-400,Math.min(400,(REC.adj||0)+ms)),d=(v-(REC.adj||0))/1000;change('声の位置',()=>REC={...REC,anchor:Math.max(0,REC.anchor+d),adj:v,live});keepRec();if(live){latAdj=v;try{localStorage.setItem('mmkpc.lat',v)}catch(e){}}lastPb=-9};
$('gateOn').checked=gateOn;$('gateOn').onchange=e=>{gateOn=e.target.checked;try{localStorage.setItem('mmkpc.gate',gateOn?'1':'0')}catch(x){}lastPb=-9;toast(gateOn?'歌っていない所を静かにします。':'録音をそのまま鳴らします。')};
$('latE').onclick=()=>nudge(10);$('latL').onclick=()=>nudge(-10);

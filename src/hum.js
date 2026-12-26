const KEYS=[...NOTE_NAMES,...NOTE_NAMES.map(n=>n+'m')];
$('keySel').innerHTML=KEYS.map(k=>'<option value="'+k+'">キー '+k+(k.endsWith('m')?'(マイナー)':'(メジャー)')+'</option>').join('');
const QL=[['','メジャー'],['m','マイナー'],['7','7'],['M7','M7'],['m7','m7'],['sus4','sus4'],['sus2','sus2'],['add9','add9'],['6','6'],['dim','dim'],['aug','aug'],['m7b5','m7♭5']];
$('quals').innerHTML=QL.map(([q,n])=>'<button data-q="'+q+'">'+n+'</button>').join('');
$('roots').innerHTML=NOTE_NAMES.map((n,i)=>'<button data-r="'+i+'">'+n+'</button>').join('');
const PRESETS=[ // [名前, [[メジャーの主音からの半音, タイプ],...]]
 ['王道進行(IV V iii vi)',[[5,'M7'],[7,'7'],[4,'m7'],[9,'m']]],
 ['カノン進行',[[0,''],[7,''],[9,'m'],[4,'m'],[5,''],[0,''],[5,''],[7,'']]],
 ['小室進行(vi IV V I)',[[9,'m'],[5,''],[7,''],[0,'']]],
 ['I V vi IV',[[0,''],[7,''],[9,'m'],[5,'']]],
 ['50年代(I vi IV V)',[[0,''],[9,'m'],[5,''],[7,'']]],
 ['丸サ進行(IVM7 III7 vim7 Vm7 I7)',[[5,'M7'],[4,'7'],[9,'m7'],[[7,'m7'],[0,'7']]]],
 ['ブルース 12 小節',[[0,'7'],[0,'7'],[0,'7'],[0,'7'],[5,'7'],[5,'7'],[0,'7'],[0,'7'],[7,'7'],[5,'7'],[0,'7'],[7,'7']]]
];
function keyInfo(){const k=S.key||'C',minor=/m$/.test(k)&&!/M$/.test(k),r=parseChord(minor?k.slice(0,-1):k);const root=r?r.root:0;return {root,minor,major:minor?(root+3)%12:root}}
function diatonic(){
  const {root,minor}=keyInfo(),sev=$('sev').checked;
  const deg=minor?[0,2,3,5,7,8,10,7]:[0,2,4,5,7,9,11];
  const tri=minor?['m','dim','','m','m','','','']:['','m','m','','','m','dim'];
  const s7=minor?['m7','m7b5','M7','m7','m7','M7','7','7']:['M7','m7','m7','M7','7','m7','m7b5'];
  const rn=minor?['i','ii','III','iv','v','VI','VII','V']:['I','ii','iii','IV','V','vi','vii'];
  return deg.map((d,i)=>{let q=sev?s7[i]:tri[i];if(minor&&i===7)q=sev?'7':'';return {sym:NOTE_NAMES[(root+d)%12]+q,rn:rn[i]}});
}
function scalePcs(){const {root,minor}=keyInfo();return (minor?[0,2,3,5,7,8,10]:[0,2,4,5,7,9,11]).map(d=>(root+d)%12)}
function yinTrack(x,sr){
  const W=Math.round(sr*0.04),tauMax=Math.round(sr/65),tauMin=Math.round(sr/1100),hop=Math.round(sr*0.01);
  const frames=[];const d=new Float32Array(tauMax+1);
  let maxR=0;for(let i=0;i<x.length;i+=hop){let r=0;for(let j=0;j<W&&i+j<x.length;j++)r+=x[i+j]*x[i+j];frames.push({r:Math.sqrt(r/W)});if(frames[frames.length-1].r>maxR)maxR=frames[frames.length-1].r}
  const gate=maxR*0.02; // ここではほぼ全部調べ、感度は音符にするときに効かせる(つまみを動かしてもすぐ読み直せるように)
  frames.forEach((f,fi)=>{
    const i=fi*hop;f.m=null;if(f.r<gate||i+W+tauMax>=x.length)return;
    for(let tau=1;tau<=tauMax;tau++){let sum=0;for(let j=0;j<W;j++){const df=x[i+j]-x[i+j+tau];sum+=df*df}d[tau]=sum}
    let run=0,best=-1;
    for(let tau=1;tau<=tauMax;tau++){run+=d[tau];const c=run?d[tau]*tau/run:1;d[tau]=c}
    for(let tau=tauMin;tau<tauMax;tau++){if(d[tau]<0.15){while(tau+1<tauMax&&d[tau+1]<d[tau])tau++;best=tau;break}}
    if(best<0)return;
    const a=d[best-1],b=d[best],c=d[best+1],den=a-2*b+c,t=den?best+0.5*(a-c)/den:best;
    const hz=sr/t;f.m=69+12*Math.log2(hz/440);f.conf=1-b;
  });
  return {frames,hop:hop/sr};
}
function median(a){const b=[...a].sort((p,q)=>p-q);return b[Math.floor(b.length/2)]}
/* 音の高さの記録を音符にまとめる。
 sens(0〜100)= 感度:小さいほど、大きい声だけを拾う。join(0〜2)= まとめ方:大きいほど、短い音や揺れを前後の音にまとめる */
let humOpt={sens:50,join:1};try{Object.assign(humOpt,JSON.parse(localStorage.getItem('mmkpc.hum')||'{}'))}catch(e){}
function framesToNotes(tr,opt=humOpt){
  const F=tr.frames,n=F.length,ms=x=>Math.max(1,Math.round(x/1000/tr.hop)),J=[.45,1,1.8][opt.join]||1;
  const vr=F.filter(f=>f.m!=null).map(f=>f.r).sort((a,b)=>a-b);if(!vr.length)return [];
  // 声の大きさの基準は、最大ではなく上から 1 割の所(ぶつけた音や息の破裂に引っぱられないように)
  const gate=vr[Math.floor(vr.length*.9)]*.5*Math.pow(10,-opt.sens*.0105);
  let on=false;const v=F.map(f=>{on=f.m!=null&&f.r>gate*(on?.7:1.15);return on?f.m:null});
  const fr=v.filter(x=>x!=null).map(x=>x-Math.round(x));let sx=0,sy=0;fr.forEach(f=>{sx+=Math.cos(f*2*Math.PI);sy+=Math.sin(f*2*Math.PI)});const off=fr.length?Math.atan2(sy,sx)/(2*Math.PI):0;
  // ごく短い途切れは、音量が落ちていなければつながっているとみなす
  const ph=[];let st=-1,last=-1;const cut=()=>{if(st>=0)ph.push([st,last+1]);st=-1};
  for(let i=0;i<n;i++){if(v[i]==null)continue;if(st>=0&&i-last>1){let lo=1e9;for(let k=last+1;k<i;k++)lo=Math.min(lo,F[k].r);if(i-last-1>ms(60*J)||lo<.45*Math.min(F[last].r,F[i].r))cut()}if(st<0)st=i;last=i}cut();
  // 1 つづきの声ごとに、いちばん無理のない「半音の階段」を選ぶ。音が変わるたびに点を引くので、ビブラートや一瞬の読み違いでは区切れない
  const LO=33,K=64,pen=6*J,out=[];
  for(const [a,b] of ph){
    const L=b-a,back=new Uint8Array(L*K);let c=new Float32Array(K);
    for(let i=0;i<L;i++){let mi=0;for(let k=1;k<K;k++)if(c[k]<c[mi])mi=k;const sw=c[mi]+(i?pen:0),d=new Float32Array(K),x=v[a+i];
      for(let k=0;k<K;k++){const stay=c[k]<=sw;back[i*K+k]=stay?k:mi;d[k]=(stay?c[k]:sw)+(x==null?0:Math.min(1.5,Math.abs(x-off-(LO+k))))}c=d}
    let k=0;for(let q=1;q<K;q++)if(c[q]<c[k])k=q;const path=new Uint8Array(L);for(let i=L-1;i>=0;i--){path[i]=k;k=back[i*K+k]}
    let segs=[];for(let i=0;i<L;){let e=i;while(e<L&&path[e]===path[i])e++;segs.push({s:a+i,e:a+e,q:LO+path[i]});i=e}
    // それでも短い音は、隣の音にくっつける(隣がなければ捨てる)
    const mn=ms(90*J);for(let g=0;g<200&&segs.length>1;g++){let w=0;segs.forEach((s,i)=>{if(s.e-s.s<segs[w].e-segs[w].s)w=i});if(segs[w].e-segs[w].s>=mn)break;const p=segs[w-1],q=segs[w+1];if(p&&(!q||Math.abs(p.q-segs[w].q)<=Math.abs(q.q-segs[w].q)))p.e=segs[w].e;else q.s=segs[w].s;segs.splice(w,1);segs=segs.reduce((o,s)=>{const z=o[o.length-1];if(z&&z.q===s.q)z.e=s.e;else o.push(s);return o},[])}
    for(const s of segs){const len=s.e-s.s;let r=0;for(let i=s.s;i<s.e;i++)r+=F[i].r;r/=len;if(len<ms(80*J)||(len<ms(160)&&r<gate*1.6))continue;
      const vals=v.slice(s.s,s.e).filter(x=>x!=null&&Math.abs(x-off-s.q)<1);out.push({t:s.s*tr.hop,d:len*tr.hop,m:vals.length?s.q+Math.max(-.49,Math.min(.49,median(vals)-off-s.q)):s.q})}
  }
  return out;
}
function placeNotes(raw,t0=raw.length?raw[0].t:0){
  const grid=+$('melGrid').value,bps=S.bpm/60,snap=$('melSnap').checked,pcs=scalePcs();
  if(!raw.length)return [];
  let out=[];
  raw.forEach(r=>{
    let p=Math.round(r.m);
    if(snap&&!pcs.includes(((p%12)+12)%12)){const up=p+1,dn=p-1;p=pcs.includes(((dn%12)+12)%12)&&(r.m-dn<up-r.m||!pcs.includes(((up%12)+12)%12))?dn:up}
    const st=Math.round((r.t-t0)*bps/grid)*grid;let len=Math.max(grid,Math.round(r.d*bps/grid)*grid);
    const z=out[out.length-1];
    if(z&&z[0]===p&&r.t-z.end<.02){z.end=r.t+r.d;z[2]=+Math.max(grid,Math.round((z.end-t0)*bps/grid)*grid-z[1]).toFixed(4);return} // キーに寄せたら同じ高さになった、つながった音
    const o=[p,+st.toFixed(4),+len.toFixed(4)];o.end=r.t+r.d;out.push(o);
  });
  out.sort((a,b)=>a[1]-b[1]);
  const merged=[];out.forEach(nt=>{const pv=merged[merged.length-1];if(pv&&pv[1]===nt[1]){if(nt[2]>pv[2])merged[merged.length-1]=nt;return}if(pv&&pv[1]+pv[2]>nt[1])pv[2]=+(nt[1]-pv[1]).toFixed(4);merged.push(nt)});
  // 音域をメロディらしい高さへ(C4〜C6 付近)
  const avgP=merged.reduce((a,b)=>a+b[0],0)/merged.length;let sh=0;while(avgP+sh<60)sh+=12;while(avgP+sh>84)sh-=12;
  return merged.map(([p,st,l])=>[p+sh,st,l]);
}
const nn=p=>NOTE_NAMES[((p%12)+12)%12]+(Math.floor(p/12)-1);
function parsePitch(v){if(typeof v==='number')return Math.round(v);const m=/^([A-Ga-g])([#b]?)(-?\d)$/.exec(String(v).trim());if(!m)throw new Error('音の高さが読めません: '+v);return (PC[m[1].toUpperCase()]+(m[2]=='#'?1:m[2]=='b'?-1:0))+(+m[3]+1)*12}
/* ========= MIDI 書き出し ========= */
function vlq(n){const b=[n&127];while(n>>=7)b.unshift((n&127)|128);return b}
function trackChunk(evs){
  evs.sort((a,b)=>a.t-b.t||a.o-b.o);let last=0;const d=[];
  for(const e of evs){d.push(...vlq(Math.max(0,Math.round(e.t)-last)),...e.b);last=Math.max(last,Math.round(e.t))}
  d.push(0,0xFF,0x2F,0);
  const len=d.length;return [0x4D,0x54,0x72,0x6B,(len>>>24)&255,(len>>>16)&255,(len>>>8)&255,len&255,...d];
}
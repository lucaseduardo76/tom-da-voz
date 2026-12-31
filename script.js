const MAJ=[5,2,3.5,2,4.5,4,2,4.5,2,3.5,1.5,4],MIN=[5,2,3.5,4.5,2,4,2,4.5,3.5,2,3,3];
// YIN: devolve a frequência em Hz, ou 0 quando não há nota clara
function pitch(x,sr){
  const W=x.length>>1,lo=Math.floor(sr/1000),hi=Math.min(W-2,Math.ceil(sr/70)),d=new Float32Array(hi+2);
  let e=0;for(let i=0;i<W;i++)e+=x[i]*x[i];
  if(Math.sqrt(e/W)<.0008)return 0;
  let sum=0;d[0]=1;
  for(let t=1;t<=hi+1;t++){let s=0;for(let i=0;i<W;i++){const v=x[i]-x[i+t];s+=v*v}sum+=s;d[t]=sum?s*t/sum:1}
  for(let t=lo;t<=hi;t++)if(d[t]<.2){
    while(t<hi&&d[t+1]<d[t])t++;
    const a=d[t-1],b=d[t],c=d[t+1],q=a+c-2*b;
    return sr/(t+(q?(a-c)/(2*q):0));
  }
  return 0;
}
const fresh=()=>({h:Array(120).fill(0),n:0,lo:999,hi:0,last:0,run:0});
// acumula só notas sustentadas; dt em segundos
function add(s,f,dt){
  if(!f){s.last=0;s.run=0;return}
  const m=69+12*Math.log2(f/440);
  s.run=s.last&&Math.abs(m-s.last)<.6?s.run+1:0;s.last=m;
  if(s.run<2)return;
  s.h[((Math.round(m*10)%120)+120)%120]+=dt;s.n+=dt;
  if(s.run>3){s.lo=Math.min(s.lo,m);s.hi=Math.max(s.hi,m)}
}
const rms=x=>{let e=0;for(let i=0;i<x.length;i++)e+=x[i]*x[i];return Math.sqrt(e/x.length)};
// voz junto com instrumentos: mede a força de cada nota no som inteiro
function mix(s,x,sr,dt){
  if(rms(x)<.0015)return false;
  const n=x.length,p=[];
  for(let m=51;m<=88;m++){const w=2*Math.PI*440*2**((m-69)/12)/sr,c=2*Math.cos(w);let a=0,b=0;
    for(let i=0;i<n;i++){const y=x[i]*(1-Math.cos(2*Math.PI*i/n))+c*a-b;b=a;a=y}
    p.push(Math.sqrt(Math.max(0,a*a+b*b-c*a*b)))}
  const o=[...p].sort((a,b)=>a-b),top=o[37];
  if(top<o[12]*8)return false; // só ruído, sem notas
  const q=p.map((v,i)=>v>top*.15&&v>=(p[i-1]||0)&&v>=(p[i+1]||0)?v:0),t=q.reduce((a,b)=>a+b);
  q.forEach((v,i)=>s.h[(i+51)%12*10]+=dt*v/t);s.n+=dt;return true;
}
function analyse(s){
  let a=0,b=0;s.h.forEach((v,i)=>{a+=v*Math.cos(i*Math.PI/5);b+=v*Math.sin(i*Math.PI/5)});
  const off=Math.atan2(b,a)/(2*Math.PI),c=Array(12).fill(0);
  s.h.forEach((v,i)=>c[((Math.round(i/10-off)%12)+12)%12]+=v);
  const corr=(p,k)=>{const mp=p.reduce((x,y)=>x+y)/12,mc=c.reduce((x,y)=>x+y)/12;let n=0,u=0,w=0;
    for(let i=0;i<12;i++){const x=p[i]-mp,y=c[(i+k)%12]-mc;n+=x*y;u+=x*x;w+=y*y}return w?n/Math.sqrt(u*w):0};
  const keys=[];for(let k=0;k<12;k++)keys.push({k,minor:false,r:corr(MAJ,k)},{k,minor:true,r:corr(MIN,k)});
  return{c,off,keys:keys.sort((x,y)=>y.r-x.r)};
}
{
const $=i=>document.getElementById(i),SH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],FL=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const PT={C:'Dó',D:'Ré',E:'Mi',F:'Fá',G:'Sol',A:'Lá',B:'Si'};
const major=k=>k.minor?(k.k+3)%12:k.k,set=k=>[5,10,3,8,1].includes(major(k))?FL:SH;
const pt=n=>PT[n[0]]+(n[1]==='#'?' sustenido':n[1]==='b'?' bemol':'');
const cif=k=>set(k)[k.k]+(k.minor?'m':''),full=k=>pt(set(k)[k.k])+(k.minor?' menor':' maior');
let s=fresh(),live=null,cur=0,top2=null,job=0,ac=null;
const P=(r,a)=>[200+r*Math.sin(a),200-r*Math.cos(a)].map(v=>v.toFixed(1)).join(' ');
const wedge=(r0,r1,a,b)=>`M${P(r0,a)}L${P(r1,a)}A${r1} ${r1} 0 0 1 ${P(r1,b)}L${P(r0,b)}A${r0} ${r0} 0 0 0 ${P(r0,a)}Z`;
function draw(){
  const A=analyse(s),ok=s.n>=5,best=A.keys[0],second=A.keys[1],mx=Math.max(...A.c)||1,names=ok?set(best):SH;
  const scale=ok?[0,2,4,5,7,9,11].map(i=>(i+major(best))%12):[];
  const now=cur?((Math.round(cur-A.off)%12)+12)%12:-1;
  let g='';
  for(let i=0;i<12;i++){const n=i*7%12,a=(i-.5)*Math.PI/6+.02,b=(i+.5)*Math.PI/6-.02,v=A.c[n]/mx,on=scale.includes(n);
    g+=`<path d="${wedge(78,164,a,b)}" fill="#3b0a1e"/>`;
    if(v>.01)g+=`<path d="${wedge(78,78+86*v,a,b)}" fill="${on||!ok?'#ff7d6b':'#9a4a5e'}"/>`;
    const [x,y]=P(182,i*Math.PI/6).split(' ');
    if(n===now)g+=`<circle cx="${x}" cy="${y}" r="17" fill="#ffd34a"/>`;
    g+=`<text x="${x}" y="${y}" font-size="17" font-weight="${on?700:400}" fill="${n===now?'#3b0a1e':on||!ok?'#fff1ee':'#d88f9d'}">${names[n]}</text>`}
  $('wheel').innerHTML=g+`<text x="200" y="200" font-size="58" font-weight="700" fill="#ffd34a">${ok?cif(best):'?'}</text>`;
  $('time').textContent=Math.round(s.n)+' s';
  const nn=m=>names[((Math.round(m)%12)+12)%12]+(Math.floor(Math.round(m)/12)-1);
  $('now').textContent=cur?nn(cur):'–';$('range').textContent=s.hi?nn(s.lo)+'–'+nn(s.hi):'–';
  $('res').hidden=!ok;top2=ok?[best,second]:null;
  if(ok){
    const gap=best.r-second.r,sure=s.n>=12&&gap>.08&&best.r>.7?'Boa confiança.':s.n>=10&&gap>.03?'Confiança média.':'Ainda incerto; cante mais um pouco.';
    const c=Math.round(A.off*100);
    $('name').textContent=full(best);
    say(sure+(Math.abs(c)>=15?` A voz está uns ${Math.abs(c)} centésimos de semitom ${c>0?'acima':'abaixo'} do diapasão.`:''));
    const N=set(best),t=(best.minor?[[0,'m'],[3,''],[5,'m'],[7,'m'],[7,'7'],[8,''],[10,'']]:[[0,''],[2,'m'],[4,'m'],[5,''],[7,''],[9,'m'],[11,'°']]);
    $('chords').innerHTML=t.map(([i,q])=>`<span>${N[(best.k+i)%12]}${q}</span>`).join('');
    $('alt').textContent=`Segunda opção: ${full(second)} (${cif(second)}).`;
  }
}
const START='Uns 15 a 30 segundos, de preferência só a voz e até o fim da frase.';
const say=t=>{if($('msg').textContent!==t)$('msg').textContent=t};
const meter=(v,t)=>{$('meter').className=t?'on':'';$('bar').style.transform=`scaleX(${v})`;if($('hear').textContent!==t)$('hear').textContent=t};
const half=x=>{const y=new Float32Array(x.length>>1);for(let i=0;i<y.length;i++)y[i]=(x[2*i]+x[2*i+1])/2;return y};
function stop(){if(!live)return;clearInterval(live.t);live.st.getTracks().forEach(t=>t.stop());live.ctx.close();live=null;cur=0;meter(0,'');$('mic').textContent='Continuar ouvindo';$('mic').className='';draw()}
function clear(){job++;if(!live)meter(0,'');s=fresh();cur=0;$('name').textContent='Cante um trecho';say(START);draw()}
$('reset').onclick=()=>{clear();if(!live)$('mic').textContent='Ouvir pelo microfone'};
$('mic').onclick=async()=>{
  if(live)return stop();
  job++;$('mic').disabled=true;$('mic').textContent='Aguardando permissão…';say('Permita o microfone quando o navegador perguntar. Se nada aparecer, veja o ícone ao lado do endereço da página.');
  let ctx;
  try{
    ctx=new (window.AudioContext||webkitAudioContext)();
    const st=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:true}});
    await ctx.resume();
    const an=ctx.createAnalyser(),buf=new Float32Array(8192);an.fftSize=8192;ctx.createMediaStreamSource(st).connect(an);
    let k=0,prev=performance.now(),heard=0,began=prev,quiet=0,label='Pode cantar';
    live={ctx,st,t:setInterval(()=>{
      an.getFloatTimeDomainData(buf);const x=half(buf),v=x.subarray(2048),sr=ctx.sampleRate/2,f=pitch(v,sr),n=performance.now(),dt=Math.min(.1,(n-prev)/1000),L=rms(v);
      add(s,f,dt);prev=n;cur=f?69+12*Math.log2(f/440):0;quiet=f?0:quiet+1;
      let mixed=false;if(quiet>4&&quiet%4===0)mixed=mix(s,x,sr,.2);
      if(f||mixed){heard=n;label=f?'Ouvindo sua voz':'Ouvindo música'}
      else if(n-heard>1200)label=L>.0015?'Há som, mas nenhuma nota clara. Cante mais perto.':n-began>4000?'Quase nenhum som chegando. Cante mais perto ou confira o microfone.':'Pode cantar';
      meter(L?Math.max(0,Math.min(1,1+Math.log10(L*4)/3)):0,label);
      if(++k%3===0)draw()},50)};
    st.getAudioTracks()[0].onended=stop;
    $('mic').textContent='Ouvindo… toque para parar';$('mic').className='on';if(s.n<5){$('name').textContent='Pode cantar';say(START)}
  }catch(e){
    ctx?.close();
    say(e.name==='NotFoundError'?'Nenhum microfone encontrado. Envie uma gravação.':'O microfone não foi liberado aqui. Permita o microfone nas configurações do site no navegador, ou envie uma gravação de voz.');
  }
  if(!live)$('mic').textContent='Tentar o microfone de novo';
  $('mic').disabled=false;
};
$('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  stop();clear();const id=job;$('name').textContent='Analisando…';say('Abrindo a gravação.');
  try{
    const b=await new (window.OfflineAudioContext||webkitOfflineAudioContext)(1,1,22050).decodeAudioData(await f.arrayBuffer());
    const ch=b.getChannelData(0),x=Float32Array.from(ch);
    if(b.numberOfChannels>1){const r=b.getChannelData(1);for(let i=0;i<x.length;i++)x[i]=(x[i]+r[i])/2}
    const hop=1102,end=Math.min(x.length,22050*300)-4096;let q=0;
    for(let i=0,k=0;i<end;i+=hop){const f=pitch(x.subarray(i,i+2048),22050);add(s,f,.05);q=f?0:q+1;if(q>4&&q%4===0)mix(s,x.subarray(i,i+4096),22050,.2);
      if(++k%40===0){draw();meter(i/end,`Analisando a gravação: ${Math.round(100*i/end)}%`);await new Promise(r=>setTimeout(r));if(id!==job)return}}
    meter(1,'Gravação analisada');draw();if(s.n<5){$('name').textContent='Poucas notas detectadas';say(`Encontrei ${Math.round(s.n)} s de notas claras; preciso de pelo menos 5. Tente um trecho mais longo.`)}
  }catch(_){if(id===job){meter(0,'');$('name').textContent='Não deu para abrir';say('Este arquivo não pôde ser lido. Tente MP3, M4A ou WAV.')}}
};
function chord(k){if(!k)return;stop();ac??=new (window.AudioContext||webkitAudioContext)();ac.resume();const t=ac.currentTime+.03,off=analyse(s).off;
  [0,k.minor?3:4,7,12].forEach(i=>{const o=ac.createOscillator(),g=ac.createGain();o.type='triangle';o.frequency.value=440*2**((48+k.k+i+off-69)/12);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.16,t+.03);g.gain.exponentialRampToValueAtTime(.001,t+2.2);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+2.3)})}
$('play').onclick=()=>chord(top2?.[0]);$('play2').onclick=()=>chord(top2?.[1]);
draw();
}

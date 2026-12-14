// NCMFlow. Pure planning functions; the default path never reads PCM or changes gain.
(function (root) {
  'use strict';
  const defaults = Object.freeze({mode:'gapless',seconds:4,protect:true});
  function edge(buffer, tail) {
    const length=Math.min(buffer.length,Math.round(buffer.sampleRate*.06));
    let sum=0;
    for(let c=0;c<buffer.numberOfChannels;c++){
      const x=buffer.getChannelData(c), start=tail?x.length-length:0;
      for(let i=start;i<start+length;i++) sum+=x[i]*x[i];
    }
    return Math.sqrt(sum/(length*buffer.numberOfChannels));
  }
  // Short-window onset autocorrelation at 100 Hz. Use only within 16 s of the join.
  function pulse(buffer,tail) {
    const x=buffer.getChannelData(0),sr=buffer.sampleRate;
    const n=Math.min(1600,Math.floor(x.length*100/sr));
    if(n<600)return null;
    const start=tail?x.length-Math.round(n*sr/100):0;
    const on=new Float32Array(n);
    let last=0;
    for(let i=0;i<n;i++){
      let e=0;
      const end=start+Math.round((i+1)*sr/100);
      for(let j=start+Math.round(i*sr/100);j<end;j+=4)e+=x[j]*x[j];
      e=Math.sqrt(e);on[i]=Math.max(0,e-last);last=e;
    }
    const score=lag=>{
      let ab=0,aa=0,bb=0;
      for(let j=lag;j<n;j++){
        ab+=on[j]*on[j-lag];aa+=on[j]**2;bb+=on[j-lag]**2;
      }
      return ab/Math.sqrt(aa*bb+1e-15);
    };
    let best=0,period=0;
    for(let lag=34;lag<=85;lag++){
      const r=score(lag)+.25*score(lag*2);
      if(r>best){best=r;period=lag;}
    }
    if(best<.45)return null;
    const bins=new Float64Array(period);
    for(let i=0;i<n;i++)bins[i%period]+=on[i];
    const peak=Math.max(...bins);
    if(peak<3*bins.reduce((a,b)=>a+b,0)/period)return null;
    const phase=bins.indexOf(peak);
    return {bpm:6000/period,period:period/100,offset:(tail?(n-phase)%period:phase)/100};
  }
  const exact=reason=>({seconds:0,reason});
  function plan(a,b,pref,sameAlbum) {
    if(!pref||pref.mode==='gapless')return exact('原轨衔接');
    const seconds=Math.min(12,Math.max(0,Number(pref.seconds)||0),a.duration/3,b.duration/3);
    if(seconds<.2)return exact('保留原轨');
    if(pref.protect && (sameAlbum || (edge(a,true)>.009 && edge(b,false)>.009)))
      return exact(sameAlbum?'同专辑保护':'两端有声，保留原轨');
    if(pref.mode==='fade')return {seconds,reason:'交叉淡化'};
    const x=pulse(a,true),y=pulse(b,false);
    if(!x||!y||Math.abs(x.bpm/y.bpm-1)>.025)return exact('节拍不稳定，保留原轨');
    // Use a whole number of estimated four-beat bars plus the phase offset.
    const bar=2*(x.period+y.period),offset=x.offset+y.offset;
    const bars=Math.floor((seconds-offset+.001)/bar);
    if(bars<1||Math.abs(x.period-y.period)*bars*4>.08)return exact('无法对拍，保留原轨');
    return {seconds:Math.min(seconds,bars*bar+offset),reason:Math.round(x.bpm)+' → '+Math.round(y.bpm)+' BPM'};
  }
  root.NCMFlowPlan={plan,defaults,pulse};
  if(typeof module==='object')module.exports=root.NCMFlowPlan;
})(globalThis);

(() => {
  'use strict';
  const id='ncmflow-050';
  if(document.getElementById(id))return;
  const host=document.createElement('div');
  host.id=id;
  host.style.cssText='position:fixed;bottom:26px;right:256px;z-index:9999;-webkit-app-region:no-drag;line-height:1;display:block';
  const root=host.attachShadow({mode:'closed'});
  const icon=path=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
  const mark=icon('M2 10v4M6 6v12M10 9v6M14 3v18M18 7v10M22 10v4');
  // Static artwork. No audio sampling, canvas or animation loop.
  const silk=Array.from({length:27},(_,i)=>{
    const t=i/26;
    return '<path d="M0 '+(74-t*34)+' C42 '+(72-t*64)+' 52 '+(-55+t*147)+' 99 '+(49+t*23)+' S159 '+(98-t*110)+' 212 '+(12+t*38)+'"/>';
  }).join('');
  root.innerHTML=`
<style>
:host{all:initial}*{box-sizing:border-box;font:inherit;color:inherit} [hidden]{display:none!important}
main{--bg:#fff;--ink:#22232c;--sub:#676875;--hair:#e9e9ee;--tray:#f3f3f6;--raised:#fff;--red:#df304e;--hot:#f3455d;--soft:#ffeff1;--art:linear-gradient(110deg,#fff4f3 8%,#ffebef 57%,#eee9ff);--green:#109367;
font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;color:var(--ink);font-variant-numeric:tabular-nums;-webkit-app-region:no-drag;user-select:none}
@media(prefers-color-scheme:dark){
 main{color-scheme:dark;--bg:#222228;--ink:#faf9fc;--sub:#b6b6c2;--hair:#3b3b45;--tray:#313139;--raised:#474750;--red:#ff8596;--hot:#f75972;--soft:#452932;--art:linear-gradient(110deg,#38272e,#492933 56%,#39304e);--green:#49dbac}
}
button{cursor:pointer;border:0;background:none;padding:0}
button:disabled{cursor:default;opacity:.58}
button:focus-visible,input:focus-visible{outline:2px solid var(--red);outline-offset:2px}
button:active:not(:disabled){filter:brightness(.94)}
svg{display:block;width:16px;height:16px;flex:none}
#badge,header,.row,.group,.center,#tabs button,.mini{display:flex;align-items:center;gap:7px}
header,.row{justify-content:space-between}.center,#tabs button,.mini{justify-content:center}
#badge{background:var(--soft);color:var(--red);border-radius:20px;border:1px solid #d8204224;height:30px;font-size:12px;font-weight:600;gap:5px;padding:0 11px}
#badge.off{color:var(--sub);background:var(--tray);border-color:var(--hair)}
#badge[aria-expanded=true],#badge:hover{background:var(--hot);color:white}
section{outline:none;position:fixed;bottom:87px;right:clamp(16px,12vw,188px);width:min(360px,calc(100vw - 32px));max-height:calc(100vh - 110px);overflow:auto;overscroll-behavior:contain;padding:18px 20px 15px;border-radius:22px;background:var(--bg);box-shadow:0 24px 64px -16px #16132645,0 3px 12px #25193412,0 0 0 1px #301f3914}
header{margin-bottom:15px}strong{font-weight:600}
.brand{font-size:18px;letter-spacing:-.55px;font-weight:700;gap:9px}
.logo{width:30px;height:30px;background:linear-gradient(145deg,#ff7968,#f42758 85%);color:white;border-radius:10px;box-shadow:inset 0 1px #ffffff47,0 3px 7px #ed24552b}
.logo svg{width:21px;height:21px;stroke-width:2.1}
#close{color:var(--sub);width:26px;height:26px;border-radius:50%;margin-right:-4px}
#close:hover,.mini:hover:not(:disabled){background:var(--tray);color:var(--ink)}
#toggle{position:relative;border-radius:13px;width:35px;height:21px;background:#9898a67a;margin:0 6px 0 0}
#toggle:after{content:'';position:absolute;width:17px;height:17px;background:#fff;box-shadow:0 1px 3px #0003;left:2px;top:2px;border-radius:100%}
#toggle[aria-checked=true]{background:var(--hot)}#toggle[aria-checked=true]:after{transform:translateX(14px)}
#state{position:relative;isolation:isolate;border-radius:15px;background:var(--art);padding:16px;overflow:hidden}
#art{position:absolute;right:-21px;top:50%;transform:translateY(-50%);width:61%;height:auto;z-index:-1}
#state:not(.ready) #art{opacity:.45}
#message{font-size:17px;line-height:1.45;font-weight:650;letter-spacing:-.25px}
#hint{margin-top:5px;max-width:64%;font-size:12px;color:var(--sub);overflow-wrap:anywhere}
#dot{width:7px;height:7px;border-radius:50%;background:var(--sub);margin:0 2px}
.ready #dot{background:var(--green);box-shadow:0 0 0 3px #12ae8020}
#tabs{background:var(--tray);display:flex;padding:3px;gap:2px;border-radius:11px;margin:17px 0 9px}
#tabs button{flex:1;gap:5px;height:32px;border-radius:8px;font-size:12px;font-weight:500;color:var(--sub)}
#tabs button:hover{color:var(--ink)}
#tabs button[aria-pressed=true]{color:var(--red);background:var(--raised);box-shadow:0 1px 4px #23182819,0 0 0 1px #33313f08;font-weight:600}
#explain,footer,.muted,#details,#limit{font-size:12px;color:var(--sub)}
#explain{margin:0 2px}#adjust{margin:14px 2px 0}
input{accent-color:var(--hot);margin:0;cursor:pointer}
#slider{appearance:none;width:100%;height:5px;border-radius:6px;margin:13px 0 16px;display:block;background:linear-gradient(to right,var(--hot) var(--pos),var(--hair) var(--pos))}
#slider::-webkit-slider-thumb{appearance:none;width:15px;height:15px;border:1px solid #0001;border-radius:50%;background:white;box-shadow:0 1px 4px #0003}
#seconds{color:var(--red);font-weight:600}label{cursor:pointer}
#memory{margin-top:17px;padding:15px 1px 14px;border-top:1px solid var(--hair)}
#memory strong{font-size:14px}#used{font-size:14px;font-weight:600}
#track{margin:10px 0 11px;display:flex;overflow:hidden;height:6px;background:var(--tray);border-radius:6px}
#held{background:var(--hot)}#idle{background:#fb9ba6}
#details{font-size:11.5px;margin-top:4px}
.mini{gap:4px;font-size:12px;border-radius:9px;background:var(--bg);border:1px solid var(--hair);padding:5px 9px;box-shadow:0 1px 2px #19132409}
.mini svg{width:14px;height:14px}.mini:disabled{color:var(--sub)}
footer{border-top:1px solid var(--hair);padding-top:12px;font-size:11.5px}
#rate{display:flex;align-items:center;gap:5px}#rate svg{width:14px;height:14px}
@media(prefers-reduced-motion:no-preference){#toggle:after{transition:transform .16s}button{transition:background-color .14s,color .14s}}
@media(max-width:1130px){#badge{padding:0 6px}#word{display:none}section{right:16px}}
@media(max-width:370px){section{padding:14px}#tabs svg,.mini svg{display:none}#art{opacity:.45}}
</style>
<main>
<button id="badge" aria-label="NCMFlow 播放设置" title="NCMFlow · 播放设置" aria-expanded="false" aria-controls="panel">${mark}<span id="word">无缝</span></button>
<section id="panel" tabindex="-1" hidden role="dialog" aria-label="NCMFlow">
<header><div class="brand group"><span class="logo center">${mark}</span>NCMFlow</div>
<div class="group"><button role="switch" id="toggle" aria-label="接管播放" title="接管播放" aria-checked="true"></button>
<button id="close" aria-label="关闭面板">${icon('M6 6l12 12M6 18L18 6')}</button></div></header>
<div id="state" role="status">
<svg id="art" viewBox="0 0 200 100" aria-hidden="true"><defs><linearGradient id="thread"><stop stop-color="#ffad74" stop-opacity="0"/><stop offset=".38" stop-color="#ff735e"/><stop offset=".66" stop-color="#f33375"/><stop offset="1" stop-color="#9867ff"/></linearGradient></defs><g fill="none" stroke="url(#thread)" stroke-width=".85" opacity=".82">${silk}</g></svg>
<div class="group"><i id="dot"></i><span id="message"></span></div><div id="hint"></div></div>
<div id="options">
<div id="tabs" role="group" aria-label="衔接方式">
<button data-mode="gapless">${icon('M12 12C9 8 7.5 6 5 6A5 6 0 0 0 5 18C10 18 14 6 19 6A5 6 0 0 1 19 18C16.5 18 15 16 12 12')}</button>
<button data-mode="fade">${icon('M3 6c9 0 9 12 18 12M3 18c9 0 9-12 18-12')}</button>
<button data-mode="beat">${icon('M2 13h5l3-9 4 16 3-7h5')}</button></div>
<p id="explain"></p>
<div id="adjust" hidden><div class="row"><span id="duration">淡化时长</span><output id="seconds"></output></div>
<input type="range" id="slider" min="0" max="12" step=".5" value="4" aria-labelledby="duration">
<label class="group"><input type="checkbox" id="protect" checked>保护同专辑与连续音轨</label></div>
<div id="memory">
<div class="row"><strong>内存缓存</strong><div><span id="used"></span><span id="limit"></span></div></div>
<div id="track" role="meter" aria-label="内存缓存用量" aria-valuemin="0"><i id="held"></i><i id="idle"></i></div>
<div class="row"><div class="muted" id="detailsCount"></div>
<button class="mini" id="clear" title="只移除闲置的音轨，回听时可能需要重新加载">${icon('M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7')}<span id="action"></span></button></div>
<div id="details" aria-live="polite"></div></div></div>
<footer class="row"><span id="rate" title="播放时钟采样率">${mark}<span id="clock"></span></span><span id="count"></span></footer>
</section></main>`;
  const $=s=>root.querySelector(s), panel=$('section'), badge=$('#badge'), toggle=$('#toggle');
  const modes={gapless:'原轨无缝',fade:'交叉淡化',beat:'节拍过渡'};
  const prefs={...window.NCMFlowPlan.defaults};
  let busy=false,error='',timer,notice='',noticeUntil=0;
  const mib=n=>Math.round(n/1048576);
  const set=(id,v)=>{const el=$(id);if(el.textContent!==v)el.textContent=v};
  function place(){
    host.style.right=innerWidth<930?'16px':'256px';
    host.style.bottom=innerWidth<930?'96px':'26px';
    panel.style.bottom=innerWidth<930?'135px':'87px';
    panel.style.maxHeight='calc(100vh - '+(innerWidth<930?155:107)+'px)';
  }
  function cache(s){
    const used=s.cacheBytes, idle=s.cacheIdleBytes, limit=s.cacheLimit;
    set('#used',String(mib(used)));set('#limit',' / '+mib(limit)+' MiB');
    $('#track').setAttribute('aria-valuemax',limit);
    $('#track').setAttribute('aria-valuenow',used);
    $('#track').setAttribute('aria-valuetext',mib(used)+' MiB，闲置 '+mib(idle)+' MiB');
    $('#held').style.width=(used-idle)/limit*100+'%';
    $('#idle').style.width=idle/limit*100+'%';
    $('#track').title='播放和预载 '+mib(used-idle)+' MiB · 闲置 '+mib(idle)+' MiB';
    set('#detailsCount',s.cacheCount+' / '+s.cacheTracks+' 首  ·  已复用 '+s.cacheHits+' 次');
    $('#clear').disabled=!idle;
    set('#action',idle?'清理闲置 '+(mib(idle)||'<1')+' MiB':'无闲置缓存');
    set('#details',Date.now()<noticeUntil?notice:'闲置 '+s.cacheTTL/60000+' 分钟自动清理 · 退出即清空');
  }
  function display(){
    const api=window.NcmGapless;
    const enabled=!!api?.installed;
    const exact=prefs.mode==='gapless',beat=prefs.mode==='beat';
    badge.classList.toggle('off',!enabled);
    set('#word',!enabled?'原生':exact?'无缝':beat?'节拍':'淡化');
    if(panel.hidden)return;
    const s=enabled?api.status():{};
    toggle.setAttribute('aria-checked',String(enabled));toggle.disabled=busy;
    $('#options').hidden=!enabled;
    $('#adjust').hidden=exact;
    for(const b of root.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===prefs.mode));
    set('#duration',beat?'最长过渡时间':'淡化时长');
    set('#explain',exact?'提前准备下一首，保留专辑原有的静音与衔接。':beat?'实验模式 · 按四拍小节衔接，节拍不稳时保留原轨。':'让上一首的尾音和下一首的开头平滑交叠。');
    $('#state').classList.toggle('ready',!!s.nextReady&&!error&&!busy);
    set('#message',error?'切换未完成':busy?'正在切换…':!enabled?'已交回网易云':s.loading?'正在加载当前曲目':!s.active?'等待重新选歌':s.nextReady?'下一首已备好':s.playing?'正在播放':'已暂停');
    const reason=s.overlap?s.flow.reason+' · '+s.overlap.toFixed(1)+' 秒':s.flow?.seconds?'剩余时间不足或已变速，保留原轨':s.flow?.reason||'原轨衔接';
    set('#hint',error||(busy?'请稍候':!enabled?'按 ⌘Q 退出可关闭调试端口':s.loading?'下载和解码完成后开始播放':!s.active?(s.fallbacks?'超限或受限音源使用原生播放':'请在网易云选择一首在线歌曲'):s.nextReady?reason+(s.nextOrigin==='cache'?' · 已复用缓存':''):s.preparing?'正在准备下一首…':'下一首未就绪或队列已结束'));
    if(enabled)cache(s);
    set('#clock',s.sampleRate?(s.sampleRate/1000)+' kHz':'本次会话');
    set('#count',enabled?'已衔接 '+s.transitions+' 次 · 回退 '+s.fallbacks+' 次':'NCMFlow 0.5.1');
  }
  function refresh(){
    clearInterval(timer);
    if(!panel.hidden&&!document.hidden){display();timer=setInterval(display,1000)}
  }
  function open(value){
    panel.hidden=!value;badge.setAttribute('aria-expanded',String(value));refresh();
    if(value){panel.scrollTop=0;panel.focus({preventScroll:true})}
  }
  badge.onclick=()=>open(panel.hidden);
  $('#close').onclick=()=>{open(false);badge.focus()};
  function change(){if(window.NcmGapless?.installed)window.NcmGapless.configure(prefs);display()}
  root.querySelectorAll('[data-mode]').forEach(b=>{
    b.append(modes[b.dataset.mode]);b.onclick=()=>{if(prefs.mode!==b.dataset.mode){prefs.mode=b.dataset.mode;change()}};
  });
  const slider=$('#slider');
  slider.value=prefs.seconds;
  slider.oninput=()=>{set('#seconds',slider.value+' 秒');slider.style.setProperty('--pos',slider.value/slider.max*100+'%')};
  slider.oninput();
  slider.onchange=()=>{prefs.seconds=Number(slider.value);change()};
  $('#protect').checked=prefs.protect;
  $('#protect').onchange=e=>{prefs.protect=e.target.checked;change()};
  $('#clear').onclick=()=>{
    const bytes=window.NcmGapless.clearIdleCache();
    notice='已移除 '+(bytes&&!mib(bytes)?'<1':mib(bytes))+' MiB · 回听时可能需要重新加载';
    noticeUntil=Date.now()+3500;display();
  };
  toggle.onclick=async()=>{
    if(busy)return;
    busy=true;error='';noticeUntil=0;display();
    try {
      if(window.NcmGapless.installed) await window.NcmGapless.uninstall();
      else {window.NcmGapless.install();window.NcmGapless.configure(prefs)}
    }catch{error='请退出网易云，再从官方图标打开。'}
    finally{busy=false;display()}
  };
  root.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){open(false);badge.focus()}});
  for(const ev of ['click','dblclick','pointerdown','keyup'])root.addEventListener(ev,e=>e.stopPropagation());
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!e.composedPath().includes(host))open(false)},true);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('resize',place);
  document.body.append(host);place();display();
})();

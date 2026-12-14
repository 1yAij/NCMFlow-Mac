const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Warm,identity}=require('../src/warm');
const {fixture}=require('./helpers/controller-fixture.cjs');
function song(id){return {songId:id,md5:'digest-'+id,musicurl:'https://music.126.net/'+id+'.flac',bitrate:900000}}
const decoded=async info=>({info,buffer:{length:100,numberOfChannels:2}});
const get=(w,info)=>w.obtain(info,new AbortController().signal,decoded,false);

test('key tolerates CDN rotation but separates sources and quality',()=>{
 const a=song('A');
 assert.equal(identity(a),identity({...a,musicurl:'https://p.music.126.net/music.flac?new'}));
 for(const extra of [{songId:'B'},{md5:'other'},{bitrate:800000},{level:'hires'},{immerseType:2}])
   assert.notEqual(identity(a),identity({...a,...extra}));
});
test('cache bounded by bytes, count and idle time, retains no player nodes',async()=>{
 let clock=0;const w=new Warm({limit:1600,ttl:100,now:()=>clock});
 const a=await get(w,song('A'));a.source={};a.gain={};
 await get(w,song('B'));const again=await get(w,song('A'));
 assert.equal(again.buffer,a.buffer);assert(!again.source&&!again.gain);
 await get(w,song('C'));assert.equal(w.total,1600);assert(!w.items.has(identity(song('B'))));
 clock=101;w.expire();assert.equal(w.total,0);assert.equal(w.items.size,0);
 w.limit=100000;
 for(let i=0;i<7;i++)await get(w,song(''+i));
 assert.equal(w.items.size,4);
 w.reset();w.touch(a);assert.equal(w.total,0);
});
test('manual next takes over one pending prefetched file, never stores cancelled work',async()=>{
 const w=new Warm({limit:2000});let calls=0,release;
 const decode=info=>{calls++;return new Promise(r=>release=()=>r(decoded(info)))};
 const a=new AbortController();
 const first=w.obtain(song('B'),a.signal,decode,true);a.abort();await assert.rejects(first);
 const second=w.obtain(song('B'),new AbortController().signal,decode,false);release();
 assert.equal((await second).origin,'shared');assert.equal(calls,1);
 const late=w.obtain(song('C'),new AbortController().signal,decode,false);w.reset();release();
 await assert.rejects(late);assert.equal(w.total,0);
});
function playlist(t) {
 const f=fixture();t.after(()=>f.close());
 const s=f.sandbox,c=s.NcmGaplessClient.discover(), state=c.getState(), sources=[];
 const ctx=f.contexts[0],make=ctx.createBufferSource.bind(ctx);
 ctx.createBufferSource=()=>{let node=make();sources.push(node);return node};
 let sub=()=>{};
 let next=null,lookups=0;
 c.nextInfo=async()=>{lookups++;return next};
 const cmd=(name,args)=>s.channel.call('audioplayer.'+name,()=>{},args);
 c.emit=(event,id)=>{if(event==='Load')cmd('play',[id,'play'])};
 const status=()=>s.NcmGapless.status();
 async function play(id,following,extra={}){
   state.playing.playId=id;state.playing.curPlaying={id};
   next=following?song(following):null;
   cmd('load',[id,{...song(id),...extra}]);
   await f.finish();await f.advance(1);
 }
 return {f,s,c,state,sources,cmd,play,status,ctx,lookups:()=>lookups};
}
test('A → B → previous A → seek to last 150 ms → B, no extra fetch or decode',async t=>{
 const {f,s,c,state,sources,cmd,play,status,ctx}=playlist(t);
 await play('A','B');assert.equal(status().nextReady,true);
 const first=sources[0],b=sources[1];ctx.currentTime=1.06;first.onended();
 await play('B',null);assert.equal(status().transitions,1);
 cmd('stop',['B']);await play('A','B');
 assert.equal(status().loadOrigin,'cache');assert.equal(status().nextOrigin,'cache');
 assert.equal(status().nextReady,true);
 cmd('seek',['A','seek',.85]);await f.flush();
 assert.equal(status().nextReady,true);
 const [again,following]=sources.slice(-2);
 assert.notEqual(again,first);assert.notEqual(following,b);
 assert.equal(following.buffer,b.buffer);
 const [aStart,bStart]=f.starts.slice(-2);
 assert.ok(Math.abs(bStart[0]-aStart[0]-.15)<1e-7);
 ctx.currentTime=bStart[0];again.onended();await play('B',null);
 assert.equal(status().transitions,2);assert.equal(status().lastBoundaryDeltaFrames,0);
 assert.equal(f.requests.length,2);assert.equal(status().decoded,2);
 assert.equal(status().loadHits,1);assert.equal(status().nextHits,1);
 await s.NcmGapless.uninstall();assert.equal(status().cacheBytes,0);
});
test('replaying does not reuse a different quality or restricted source',async t=>{
 const {f,play,status,state}=playlist(t);
 await play('A','B');
 state.setting.quantity={level:1};await play('A',null);
 assert.equal(f.requests.length,3);
 await play('A',null,{freeTrialInfo:{}});assert.equal(status().active,false);
 assert.equal(status().cacheCount,0);
});
test('repeated play events during lookup do not restart prefetch',async t=>{
 const {f,c,cmd,play,status}=playlist(t);
 let resolve,count=0;c.nextInfo=()=>{count++;return new Promise(r=>resolve=r)};
 await play('A','B');for(let i=0;i<10;i++)cmd('play',['A','resume']);
 await f.flush();await f.advance(500);
 assert.equal(count,1);resolve(song('B'));await f.flush();
 assert.equal(status().nextReady,true);assert.equal(f.requests.length,2);
});
test('seek during cold load is applied at first scheduled start',async t=>{
 const {f,cmd}=playlist(t);f.begin();cmd('seek',['fixture-play','tag',.75]);await f.finish();
 assert.equal(f.starts[0][1],.75);
});
test('a cancelled preload can finish while returning to A and is reused several seconds later',async()=>{
 const w=new Warm({limit:2000});
 const ac=new AbortController();
 let release,calls=0;
 const slow=info=>{calls++;return new Promise(r=>release=()=>r(decoded(info)))};
 const original=w.obtain(song('C'),ac.signal,slow,true);
 ac.abort();await assert.rejects(original);
 await new Promise(resolve=>setTimeout(resolve,1600));
 assert.equal(w.orphan.controller.signal.aborted,false);
 const back=w.obtain(song('C'),new AbortController().signal,slow,false);
 release();assert.equal((await back).origin,'shared');
 assert.equal(calls,1);assert.equal(w.orphan,null);
});
test('only one orphan may continue and reset cancels it',async()=>{
 const w=new Warm({limit:3000});
 const signals=[];
 const slow=(info,signal)=>new Promise((resolve,reject)=>{
   signals.push(signal);
   signal.addEventListener('abort',()=>reject(new Error('CANCELLED')),{once:true});
 });
 for(const id of ['A','B','C']){
   const ac=new AbortController();
   const req=w.obtain(song(id),ac.signal,slow,true);ac.abort();await assert.rejects(req);
 }
 assert.deepEqual(signals.map(s=>s.aborted),[true,true,false]);
 w.reset();assert.equal(signals[2].aborted,true);assert.equal(w.jobs.size,0);
});
test('grace period ends after 5.5 s and abandoned work cannot refill the cache',async()=>{
 const w=new Warm({limit:3000});
 let signal,release;
 const slow=(info,s)=>{signal=s;return new Promise(resolve=>release=()=>resolve(decoded(info)))};
 const ac=new AbortController();
 const req=w.obtain(song('A'),ac.signal,slow,true);ac.abort();await assert.rejects(req);
 await new Promise(resolve=>setTimeout(resolve,5600));assert.equal(signal.aborted,true);
 release();await new Promise(resolve=>setImmediate(resolve));assert.equal(w.total,0);
});

test('clearing only idle buffers leaves pending prefetch, playback and cache hits intact',async()=>{
 const w=new Warm({limit:4000});
 const a=await get(w,song('A'));await get(w,song('B'));
 let finish;
 const pending=w.obtain(song('C'),new AbortController().signal,
   info=>new Promise(r=>finish=()=>r(decoded(info))),true);
 assert.equal(w.idle([a.buffer]),800);
 assert.equal(w.total,1600);
 assert.equal(w.idle([a.buffer],true),800);
 assert.equal(w.idle([a.buffer],true),0);
 assert.equal(w.total,800);
 finish();const c=await pending;
 assert.equal((await get(w,song('C'))).buffer,c.buffer);
 assert.equal((await get(w,song('A'))).buffer,a.buffer);
 assert.equal((await get(w,song('B'))).origin,'network');
});
test('manual cleanup preserves scheduled next track, also when paused',async t=>{
 const {s,play,cmd,status,f}=playlist(t);
 const ctx=f.contexts[0], decode=ctx.decodeAudioData.bind(ctx);
 ctx.decodeAudioData=async data=>({...await decode(data)}); // Distinct PCM per decoded song.
 await play('A',null);cmd('stop',['A']);await play('B','C');
 const api=s.NcmGapless, before=status();
 assert.equal(before.cacheCount,3);assert.ok(before.cacheIdleBytes>0);
 assert.equal(before.cacheLimit,320*1048576);assert.equal(before.cacheTracks,4);
 assert.equal(before.cacheTTL,300000);
 cmd('pause',['B','pause']);await f.flush();
 assert.equal(status().playing,false);
 assert.equal(api.clearIdleCache(),before.cacheIdleBytes);
 assert.equal(status().cacheBytes,before.cacheBytes-before.cacheIdleBytes);
 assert.equal(status().cacheCount,2);assert.equal(status().nextReady,true);
 assert.equal(api.clearIdleCache(),0);
 cmd('play',['B','resume']);await f.flush();
 assert.equal(status().playing,true);assert.equal(status().nextReady,true);
 assert.equal(f.requests.length,3);
});
test('file size alone cannot identify two different undigested tracks',()=>{
 const original={...song('A'),md5:'',size:123};
 assert.notEqual(identity(original),identity({...original,musicurl:'https://music.126.net/new-mix.flac'}));
 assert.equal(identity(original),identity({...original,musicurl:'https://p.music.126.net/A.flac?refreshed'}));
});

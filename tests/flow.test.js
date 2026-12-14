const {test}=require('node:test'), assert=require('node:assert/strict');
const planner=require('../src/transitions.js');
const {Engine}=require('../src/gapless-engine.js');
function track(step,offset=0){
 const sampleRate=8000,length=sampleRate*16,x=new Float32Array(length);
 if(step)for(let i=offset*sampleRate;i<length;i+=step*sampleRate)x.fill(.8,i,i+240);
 return {length,sampleRate,duration:16,numberOfChannels:1,getChannelData:()=>x};
}
const a=track(.5),b=track(.5,.125),auto={mode:'beat',seconds:5,protect:true};
test('default never analyzes PCM',()=>assert.equal(planner.plan({}, {},planner.defaults).seconds,0));
test('same album stays intact',()=>assert.equal(planner.plan(a,b,auto,true).seconds,0));
test('two loud edges stay intact',()=>{let x=track(0);x.getChannelData().fill(.1);assert.equal(planner.plan(x,x,{...auto,mode:'fade'}).seconds,0)});
test('manual fade respects short songs',()=>assert.equal(planner.plan(a,b,{mode:'fade',seconds:12}).seconds,16/3));
test('silent segments and different tempos use exact gapless',()=>{
 assert.equal(planner.plan(track(0),b,auto).seconds,0);
 assert.equal(planner.plan(track(.4),b,auto).seconds,0)
});
test('120 BPM, offset beat, two bars',()=>{const p=planner.plan(a,b,auto);assert.ok(Math.abs(p.seconds-4.125)<.012,p.seconds)});
test('late preparation never starts the next track in the past',async()=>{
 const ctx={currentTime:0,sampleRate:8000,createGain:()=>({connect(){},disconnect(){},gain:{}}),createBufferSource:()=>({connect(){},disconnect(){},playbackRate:{},start(){},stop(){}}),resume:async()=>{}};
 const e=new Engine(ctx);e.load({buffer:a});await e.play();ctx.currentTime=e.current.end-.5;
 e.queue({buffer:b,flow:{seconds:2}});assert.equal(e.next.start,e.current.end);
 ctx.currentTime=e.current.end-.01;assert.equal(e.queue({buffer:b}),false)
});

function transport(){
 const context={currentTime:0,state:'running',sampleRate:8000,
  createGain:()=>({connect(){},disconnect(){},gain:{}}),
  createBufferSource:()=>({connect(){},disconnect(){},playbackRate:{},start(){},stop(){}}),
  resume:async()=>{}};
 const engine=new Engine(context);
 engine.load({buffer:a});
 return {engine,context};
}
test('a late replacement preserves the already scheduled track',async()=>{
 const {engine,context}=transport();
 await engine.play();const ready={buffer:b};
 assert.equal(engine.queue(ready),true);
 context.currentTime=engine.current.end-.02;
 assert.equal(engine.queue({buffer:a}),false);
 assert.ok(engine.next===ready && ready.source && !ready.cancelled);
});
test('play after the final boundary starts a new source at frame zero',async()=>{
 const {engine,context}=transport();await engine.play();
 const first=engine.current.source;context.currentTime=engine.current.end;first.onended();
 assert.equal(engine.position(),a.duration);
 await engine.play();
 assert.ok(engine.current.source && engine.current.source!==first);
 assert.equal(engine.current.offset,0);
});
test('invalid seek leaves the existing playback clock intact',async()=>{
 const {engine}=transport();await engine.play();const first=engine.current.source;
 await assert.rejects(engine.seek(NaN),RangeError);
 assert.ok(first===engine.current.source);
});

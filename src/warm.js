// Only store decoded PCM. Each use requires a fresh player load or official nextInfo.
(function (root) {
  'use strict';
  function identity(info) {
    const path = new URL(info.musicurl).pathname;
    const ext = (path.match(/\.([a-z0-9]+)$/i)?.[1] || info.format || '').toLowerCase();
    const md5 = String(info.md5 || '').toLowerCase();
    const size = Number(info.fileSize || info.size || 0);
    const bitrate = Number(info.bitrate || info.br || 0);
    // CDN host and query may change. Never match just by song id or retain signed URLs.
    const file = path.split('/').pop();
    const digest = md5 || JSON.stringify([file,size]);
    return JSON.stringify([String(info.songId), ext, digest, bitrate, info.soundQuality || info.level || '',info.immerseType || 0]);
  }
  const bytes = b => b.length*b.numberOfChannels*4;
  class Warm {
    constructor({limit, maxTracks=4, ttl=300000, now=Date.now}) {
      this.limit=limit; this.maxTracks=maxTracks; this.ttl=ttl; this.now=now;
      this.orphan=null;this.scope={};this.items=new Map(); this.jobs=new Map(); this.total=0;
      this.hits=0; this.joins=0;
    }
    drop(k) {
      const row=this.items.get(k);
      if(row){ this.total-=row.cost;this.items.delete(k); }
    }
    expire() {
      const now=this.now();
      for(const [k,row] of this.items) if(row.until<=now)this.drop(k);
    }
    // Compare buffer identities, never duplicate PCM or disturb an in-flight load.
    idle(pinned, remove=false) {
      let bytes=0;
      for (const [key,row] of this.items) {
        if (pinned.includes(row.buffer)) continue;
        bytes+=row.cost;
        if (remove) this.drop(key);
      }
      return bytes;
    }
    keep(key,entry) {
      const cost=bytes(entry.buffer);
      if(cost>this.limit)return;
      this.drop(key);
      while(this.items.size && (this.total+cost>this.limit || this.items.size>=this.maxTracks))
        this.drop(this.items.keys().next().value);
      this.items.set(key,{buffer:entry.buffer,cost,until:this.now()+this.ttl});
      this.total+=cost;
    }
    touch(entry) {
      if(!entry?.buffer || !entry.warmKey || entry.scope!==this.scope)return;
      this.keep(entry.warmKey,entry);
    }
    detach(job) {
      // At most one interrupted preload may finish in the background.
      // Returning to the previous track often takes a few seconds.
      if(this.orphan && this.orphan!==job){
        clearTimeout(this.orphan.timer);
        this.orphan.controller.abort();
      }
      this.orphan=job;
      job.timer=setTimeout(()=>{
        if(this.orphan===job && job.users===0){
          this.orphan=null;job.controller.abort();
        }
      },5500);
    }
    reset() {
      this.orphan=null;
      this.scope={};
      for(const job of this.jobs.values()){clearTimeout(job.timer);job.controller.abort();}
      this.jobs.clear();this.items.clear();this.total=0;
    }
    async obtain(info,signal,decode,background) {
      if(signal.aborted)throw new Error('CANCELLED');
      this.expire();
      const key=identity(info), scope=this.scope;
      const cached=this.items.get(key);
      if(cached) {
        this.hits++;this.keep(key,cached);
        return {info,buffer:cached.buffer,warmKey:key,scope,origin:'cache'};
      }
      let job=this.jobs.get(key);
      if(job?.controller.signal.aborted)job=null;
      const joined=!!job;
      if(job){
        clearTimeout(job.timer);
        if(this.orphan===job)this.orphan=null;
        this.joins++;
      }
      else {
        job={controller:new AbortController(),users:0,background};
        this.jobs.set(key,job);
        job.result=decode(info,job.controller.signal).then(entry=>{
          if(scope!==this.scope || job.controller.signal.aborted)throw new Error('CANCELLED');
          const actual=identity(entry.info);
          this.keep(actual,entry);
          return {buffer:entry.buffer,warmKey:actual,scope,info:entry.info};
        }).finally(()=>{
          clearTimeout(job.timer);
          if(this.orphan===job)this.orphan=null;
          if(this.jobs.get(key)===job)this.jobs.delete(key);
        });
      }
      // Keep a promoted prefetch resumable even if a second Next interrupts it.
      job.users++;
      let onAbort;
      try {
        const entry=await Promise.race([job.result,new Promise((_,reject)=>{
          onAbort=()=>reject(new Error('CANCELLED'));
          signal.addEventListener('abort',onAbort,{once:true});
        })]);
        if(signal.aborted || scope!==this.scope)throw new Error('CANCELLED');
        return {...entry,info:joined?info:entry.info,origin:joined?'shared':'network'};
      } finally {
        signal.removeEventListener('abort',onAbort);
        if(--job.users===0 && this.jobs.get(key)===job){
          // Stop → Load is often two separate SDK events. Let a manual Next adopt the request.
          if(job.background)this.detach(job);
          else job.controller.abort();
        }
      }
    }
  }
  root.NCMFlowWarm=Warm;
  if(typeof module==='object')module.exports={Warm,identity};
})(globalThis);

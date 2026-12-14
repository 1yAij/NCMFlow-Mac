(function (root) {
  'use strict';
  if (root.NcmGapless && root.NcmGapless.installed) return;

  function install(options) {
    if (root.NcmGapless?.installed) return root.NcmGapless.status();
    options = Object.assign({ maximumDecodedBytes: 256 * 1024 * 1024, maximumEncodedBytes: 80 * 1024 * 1024 }, options);
    const warm=new root.NCMFlowWarm({limit:320*1024*1024});
    const now=()=>root.performance?.now?.() ?? Date.now();
    const planCache=new WeakMap();
    let prefs = {...root.NCMFlowPlan?.defaults};
    function planTransition(active,entry){
      const lib=root.NCMFlowPlan;
      if(!lib || prefs.mode==='gapless')return {seconds:0,reason:'原轨衔接'};
      try {
        const state=client.getState();
        const album=t=>t?.album?.id || t?.al?.id || t?.albumId || t?.track?.album?.id;
        const match=state.playingList.curPlayingList.find(t=>String(t?.id??t?.songId??t?.track?.id)===String(entry.info.songId));
        const first=album(state.playing.curPlaying)||album(active.info);
        const second=album(match)||album(entry.info);
        const same=!!first && String(first)===String(second);
        let pairs=planCache.get(active.buffer);
        if(!pairs){pairs=new WeakMap();planCache.set(active.buffer,pairs);}
        const tag=[prefs.mode,prefs.seconds,prefs.protect,same].join('/');
        const prior=pairs.get(entry.buffer);
        if(prior?.tag===tag){counters.planHits++;return prior.value;}
        const value=lib.plan(active.buffer,entry.buffer,prefs,same);
        pairs.set(entry.buffer,{tag,value});return value;
      } catch { return {seconds:0,reason:'保留原轨'}; }
    }
    const client = root.NcmGaplessClient.discover(root);
    const native = (name, callback, args) => client.callNative(name, callback || function () {}, args || []);
    let context = new root.AudioContext({ latencyHint: 'playback' });
    const counters = { planHits:0, loadHits:0, nextHits:0, lastLoadMs:null, lastNextMs:null, downloads:0, loads: 0, decoded: 0, prepared: 0, transitions: 0, unpreparedEnds: 0, fallbacks: 0,
      cancelledPrefetch: 0, errors: 0, lastError: null, lastBoundaryDeltaFrames: null, lastSourceCapabilities: null, aacTimingFixes: 0, officialRefreshes: 0 };
    let current = null, handoff = null, installed = true, generation = 0, preparation = 0;
    let loadController = null, loading = null, prefetchController = null, prefetchTimer = null;
    let early=null;
    let queueReference, modeReference, qualityReference, tickTimer;
    const reports = new Map();
    let scopeQuality=client.getState().setting?.quantity;
    let scopeUser=client.getState().user?.userId;
    function syncScope() {
      const state=client.getState();
      const q=state.setting?.quantity,u=state.user?.userId;
      if(u===scopeUser && q===scopeQuality)return false;
      scopeUser=u;scopeQuality=q;early?.controller.abort();early=null;warm.reset();return true;
    }
    const expireTimer=setInterval(()=>warm.expire(),30000);
    function acquire(info,signal,background) {
      if(!supported(info))throw new Error('FORMAT_OR_SOURCE_UNSUPPORTED');
      return warm.obtain(info,signal,decode,background);
    }
    let engine = new root.NcmGaplessEngine.Engine(context, { onBoundary: onBoundary });
    let sourceRateChosen = false, initialization = Promise.resolve();
    engine.setVolume(Number(client.getState().playing.playingVolume) || 0);
    engine.rate = Number(client.getState().playing.playingSpeed) || 1;

    function code(error) {
      if (error?.name === 'AbortError') return 'CANCELLED';
      const text = String(error?.message || 'UNKNOWN');
      return /^[A-Z0-9_:-]{1,90}$/.test(text) ? text : 'OPERATION_FAILED';
    }
    function problem(error) { counters.errors++; counters.lastError = code(error); }
    function emit(name) { client.emit.apply(null, arguments); }
    function acknowledge(callback, value) { if (typeof callback === 'function') callback(value); }
    function later(callback) { Promise.resolve().then(callback).catch(problem); }
    function songId(info) { return String(info?.songId || ''); }
    function sameSource(left, right) {
      return songId(left) && songId(left) === songId(right) &&
        (!left.md5 || !right.md5 || left.md5 === right.md5) &&
        (!left.bitrate || !right.bitrate || String(left.bitrate) === String(right.bitrate));
    }
    function supported(info) {
      if (!info?.musicurl || !songId(info) || info.freeTrialInfo || info.freeTrialPrivilege?.resConsumable || info.freeTrialPrivilege?.userConsumable) return false;
      let url; try { url = new URL(info.musicurl); } catch (_) { return false; }
      if (!['http:', 'https:'].includes(url.protocol) || !/(^|\.)(music\.126\.net|music126\.net|music\.163\.com|netease\.com)$/.test(url.hostname)) return false;
      const format = String(info.format || /\.([a-z0-9]+)$/.exec(url.pathname)?.[1] || '').toLowerCase();
      return ['mp3', 'flac', 'wav', 'm4a', 'aac'].includes(format);
    }
    async function decode(info, signal) {
      if (!supported(info)) throw new Error('FORMAT_OR_SOURCE_UNSUPPORTED');
      let extra = {}; try { extra = typeof info.extHeader === 'string' ? JSON.parse(info.extHeader) : info.extHeader || {}; } catch (_) {}
      const headers = {};
      for (const key of Object.keys(extra)) if (['x-cdn-trace-tag', 'x-song-info'].includes(key.toLowerCase())) headers[key] = extra[key];
      counters.downloads++;
      let response = await root.fetch(info.musicurl, { signal, headers });
      if ([401, 403, 410].includes(response.status)) {
        info = await client.refreshInfo(info, signal);
        if (!supported(info)) throw new Error('FORMAT_OR_SOURCE_UNSUPPORTED');
        counters.officialRefreshes++;
        response = await root.fetch(info.musicurl, { signal, headers });
      }
      if (!response.ok && new URL(info.musicurl).protocol === 'http:') {
        const secure = new URL(info.musicurl); secure.protocol = 'https:';
        response = await root.fetch(secure.href, { signal, headers });
      }
      if (!response.ok) throw new Error('AUDIO_HTTP_' + response.status);
      const declared = Number(response.headers.get('Content-Length'));
      if (declared > options.maximumEncodedBytes) {
        response.body?.cancel?.().catch(()=>{});throw new Error('ENCODED_MEMORY_LIMIT');
      }
      const reader = response.body.getReader();
      // Write directly into the final allocation for known sizes. For chunked
      // responses retain bounded chunks, yielding during the final copy.
      let bytes=Number.isSafeInteger(declared)&&declared>0 ? new Uint8Array(declared) : null;
      let length=0;
      const chunks=[];
      for (;;) {
        const result=await reader.read();if(result.done)break;
        if(signal.aborted)throw new Error('CANCELLED');
        const chunk=result.value;
        if(length+chunk.length>options.maximumEncodedBytes){await reader.cancel();throw new Error('ENCODED_MEMORY_LIMIT');}
        if(bytes && length+chunk.length>bytes.length) {
          chunks.push(bytes.subarray(0,length));bytes=null;
        }
        if(bytes)bytes.set(chunk,length);else chunks.push(chunk);
        length+=chunk.length;
      }
      if(signal.aborted)throw new Error('CANCELLED');
      if(!bytes){
        bytes=new Uint8Array(length);
        let offset=0,lastYield=now();
        for(const chunk of chunks){
          bytes.set(chunk,offset);offset+=chunk.length;
          if(now()-lastYield>5){
            await new Promise(resolve=>setTimeout(resolve,0));lastYield=now();
            if(signal.aborted)throw new Error('CANCELLED');
          }
        }
        chunks.length=0;
      } else if(length!==bytes.length)bytes=bytes.slice(0,length);
      const extension = /\.([a-z0-9]+)$/i.exec(new URL(info.musicurl).pathname)?.[1]?.toLowerCase();
      const isAac = ['aac', 'm4a'].includes(String(info.format || extension).toLowerCase());
      const prepared = isAac ? root.NcmGaplessAac.prepare(bytes.buffer) : { bytes: bytes.buffer };
      if (!sourceRateChosen) {
        sourceRateChosen = true;
        const sampleRate = prepared.metadata?.sampleRate;
        if (sampleRate && sampleRate !== context.sampleRate) initialization = (async () => {
          await engine.close();
          if(!installed)throw new Error("CANCELLED");
          context = new root.AudioContext({ latencyHint: 'playback', sampleRate });
          engine = new root.NcmGaplessEngine.Engine(context, { onBoundary });
          engine.setVolume(Number(client.getState().playing.playingVolume) || 0);
          engine.rate = Number(client.getState().playing.playingSpeed) || 1;
        })();
      }
      await initialization;
      if (signal.aborted || !installed) throw new Error('CANCELLED');
      // Overlap the official next-track lookup with the decoder, without
      // competing with the foreground audio transfer for bandwidth.
      const decoding=context.decodeAudioData(prepared.bytes);
      if(loading && songId(loading.info)===songId(info) && !early && !current){
        const state=client.getState();
        if(state.playing.playId===loading.id){
          const controller=new AbortController();
          const task=Promise.resolve().then(()=>client.nextInfo(controller.signal)).catch(()=>null);
          early={controller,task,queue:state.playingList.curPlayingList,mode:state.playing.playingMode,id:loading.id};
        }
      }
      const buffer = await decoding;
      if (prepared.metadata) {
        const expected = prepared.metadata.sourceFrames * context.sampleRate / prepared.metadata.sampleRate;
        if (Math.abs(buffer.length - expected) > 1) throw new Error('AAC_DECODED_LENGTH_MISMATCH');
        if (!prepared.metadata.exactMovieTiming) counters.aacTimingFixes++;
      }
      if (signal.aborted) throw new Error('CANCELLED');
      if (buffer.length * buffer.numberOfChannels * 4 > options.maximumDecodedBytes) throw new Error('DECODED_MEMORY_LIMIT');
      counters.decoded++;
      return { info, buffer, encodedBytes: length, codecMetadata: prepared.metadata };
    }
    function cancelPreparation() {
      early?.controller.abort();early=null;
      preparation++; clearTimeout(prefetchTimer);prefetchTimer=null;
      if (prefetchController && !prefetchController.signal.aborted) { prefetchController.abort(); counters.cancelledPrefetch++; }
      prefetchController = null; engine.cancelNext();
    }
    function queueStamp() {
      const state = client.getState();
      queueReference = state.playingList.curPlayingList;
      modeReference = state.playing.playingMode;
      qualityReference = state.setting?.quantity;
    }
    function planNext(delay=0) {
      if (!installed || !current || handoff || engine.next || prefetchController) return;
      if(prefetchTimer!=null && !delay)return;
      clearTimeout(prefetchTimer);
      prefetchTimer=setTimeout(prepareNext,delay);
    }
    async function prepareNext() {
      prefetchTimer=null;
      if (!installed || !current || handoff || prefetchController || engine.next) return;
      const epoch = preparation, active = current, started=now();
      const saved=early;early=null;
      const valid=saved && saved.id===active.id && saved.queue===queueReference && saved.mode===modeReference;
      if(!valid)saved?.controller.abort();
      const abort=valid?saved.controller:new AbortController(); prefetchController=abort;
      try {
        let info=valid?await saved.task:null;
        if(!info && !abort.signal.aborted)info=await client.nextInfo(abort.signal);
        if (!info || !supported(info) || abort.signal.aborted || current !== active || epoch !== preparation) return;
        const entry = await acquire(info, abort.signal,true);
        const memory = (active.buffer.length * active.buffer.numberOfChannels + entry.buffer.length * entry.buffer.numberOfChannels) * 4;
        if (memory > options.maximumDecodedBytes) throw new Error('DECODED_MEMORY_LIMIT');
        if (abort.signal.aborted || current !== active || epoch !== preparation) return;
        entry.flow=planTransition(active,entry);
        if (engine.queue(entry)) {
          counters.prepared++;counters.lastNextMs=Math.round(now()-started);
          if(entry.origin==='cache')counters.nextHits++;
        }
      } catch (error) {
        if (!abort.signal.aborted && installed && current === active) {
          problem(error);
          if (code(error) === 'PREFETCH_BUSY') {prefetchController=null;planNext(60);}
        }
      } finally { if (prefetchController === abort) prefetchController = null; }
    }
    function remember(entry, position) {
      if (!entry?.id) return;
      reports.set(entry.id, { playedTime: position, playedAudioTime: position, result: true,
        playedPercent: Math.min(1, position / entry.buffer.duration), wholeCached: true, preloadWholeCached: true,
        sourceAudioFormat: { channels: entry.buffer.numberOfChannels, samplerate: entry.buffer.sampleRate, samplesize: 32 },
        playAudioFormat: { channels: entry.buffer.numberOfChannels, samplerate: context.sampleRate, samplesize: 32 },
        deviceAudioFormat: { channels: context.destination.channelCount, samplerate: context.sampleRate, samplesize: 32 } });
      while (reports.size > 8) reports.delete(reports.keys().next().value);
    }
    function onBoundary(previous, next) {
      if (!installed || current !== previous) return;
      remember(previous, previous.buffer.duration);warm.touch(previous);warm.touch(next);
      if (next) {
        counters.transitions++;
        counters.lastBoundaryDeltaFrames = Math.round((next.start - previous.end) * context.sampleRate);
        handoff = { entry: next, previousId: previous.id };
      } else counters.unpreparedEnds++;
      emit('PlayProgress', previous.id, previous.buffer.duration, 1, true);
      emit('End', previous.id, { activeCode: 0, code: 0, errorCode: 0, errorString: '', playedTime: previous.buffer.duration * 1000 });
    }
    function load(id, info, callback) {
      const epoch = ++generation, started=now();
      const changed=syncScope();
      if(!changed)warm.touch(current);
      loadController?.abort(); cancelPreparation();
      if (!changed && handoff && sameSource(handoff.entry.info, info) && engine.current === handoff.entry) {
        current = handoff.entry; handoff = null;
        Object.assign(current, { id, info, playTag: '' });
        if (current.gain) current.gain.gain.setValueAtTime(Math.pow(10, (Number(info.volumeDelta) || 0) / 20), context.currentTime);
        queueStamp(); acknowledge(callback);
        later(() => emit('Load', id, { activeCode: 0, code: 0, duration: current.buffer.duration, errorCode: 0, errorString: '' }));
        return;
      }
      handoff = null; engine.clear(); current = null;
      const oldId = client.getState().playing.playId;
      native('audioplayer.stop', null, [oldId]);
      const abort = new AbortController(); loadController = abort;
      const pending = { id, info, paused: false }; loading = pending;
      let timedOut = false;
      const deadline = setTimeout(() => { timedOut = true; abort.abort(); }, 30000);
      counters.loads++; acknowledge(callback);
      acquire(info, abort.signal,false).then(entry => {
        if (!installed || abort.signal.aborted || epoch !== generation) return;
        counters.lastLoadMs=Math.round(now()-started);
        if(entry.origin==='cache')counters.loadHits++;
        current = Object.assign(entry, { id, playTag: '', initialPaused: pending.paused });
        loading = null;
        engine.load(current); queueStamp();
        if(Number.isFinite(pending.seek))engine.pausedPosition=Math.max(0,Math.min(entry.buffer.duration,pending.seek));
        planNext();
        emit('Load', id, { activeCode: 0, code: 0, duration: entry.buffer.duration, errorCode: 0, errorString: '' });
      }).catch(error => {
        if ((abort.signal.aborted && !timedOut) || epoch !== generation || !installed) return;
        counters.fallbacks++; problem(error);
        cancelPreparation();current = null; loading = null; native('audioplayer.load', null, [id, info]);
      }).finally(() => clearTimeout(deadline));
    }
    function ownId(argument) {
      const id = argument && typeof argument === 'object' ? argument.playId : argument;
      return current && (id === current.id || id === undefined || id === '');
    }
    const hook = function (name, callback, args, forward) {
      args = args || [];
      if (!installed) return forward(name, callback, args);
      const pendingId = args[0] && typeof args[0] === 'object' ? args[0].playId : args[0];
      if (loading && (pendingId === loading.id || pendingId === undefined || pendingId === '')) {
        if (name === 'audioplayer.pause' || name === 'audioplayer.play') {
          loading.paused = name === 'audioplayer.pause'; acknowledge(callback); return;
        }
        if(name==='audioplayer.seek' && Number.isFinite(Number(args[2]))) {
          loading.seek=Number(args[2]);acknowledge(callback);
          const target=loading;
          setTimeout(()=>{if(installed && (loading===target || current?.id===target.id))emit('Seek',target.id,args[1],0,target.seek)},0);
          return;
        }
        if (name === 'audioplayer.stop') {
          generation++; loadController?.abort();cancelPreparation(); loading = null; acknowledge(callback); return;
        }
      }
      if (name === 'audioplayer.load') {
        let sourceUrl; try { sourceUrl = new URL(args[1]?.musicurl); } catch (_) {}
        counters.lastSourceCapabilities = { hasUrl: !!args[1]?.musicurl, hasPath: !!args[1]?.path,
          hasSongId: !!songId(args[1]), keys: Object.keys(args[1] || {}),
          format: /^[a-z0-9_-]{1,20}$/i.test(String(args[1]?.format)) ? String(args[1]?.format) : 'other',
          protocol: sourceUrl?.protocol || null, extension: /\.([a-z0-9]{1,8})$/i.exec(sourceUrl?.pathname || '')?.[1] || null,
          hostAllowed: !!sourceUrl && /(^|\.)(music\.126\.net|music126\.net|music\.163\.com|netease\.com)$/.test(sourceUrl.hostname),
          hasTrial: !!args[1]?.freeTrialInfo || !!args[1]?.freeTrialPrivilege?.resConsumable || !!args[1]?.freeTrialPrivilege?.userConsumable };
        if (supported(args[1])) return load(args[0], args[1], callback);
        generation++; loadController?.abort(); loading = null; cancelPreparation(); engine.clear(); current = null; handoff = null;
        warm.reset();counters.fallbacks++;
        return forward(name, callback, args);
      }
      if (name === 'audioplayer.getPlayedTime' || name === 'audioplayer.getPlaybackInfo') {
        const id = typeof args[0] === 'object' ? args[0]?.playId : args[0];
        if (current?.id === id) remember(current, handoff ? current.buffer.duration : engine.position());
        if (reports.has(id)) { acknowledge(callback, Object.assign({}, reports.get(id))); return; }
      }
      if (name === 'audioplayer.setVolume' && current) {
        engine.setVolume(Number(args[2])); acknowledge(callback);
        later(() => emit('Volume', current.id, '', 0, Number(args[2]))); return;
      }
      if (name === 'audioplayer.setPlaybackRate' && current) {
        const rate = Number(typeof args[0] === 'object' ? args[0]?.rate ?? args[0]?.playbackRate ?? args[0]?.value : args[0]);
        acknowledge(callback);
        engine.setRate(rate).catch(problem); return;
      }
      if (ownId(args[0])) {
        if (name === 'audioplayer.play') {
          const active = current; active.playTag = args[1] || active.playTag;
          acknowledge(callback);
          if (active.initialPaused) {
            active.initialPaused = false;
            setTimeout(() => { if (installed && current === active) emit('PlayState', active.id, active.playTag, 2); }, 30);
            return;
          }
          engine.play().then(() => {
            if (!installed || current !== active) return;
            emit('PlayState', active.id, active.playTag, 1);
            planNext();
          }).catch(problem); return;
        }
        if (name === 'audioplayer.pause') {
          const active = current; active.playTag = args[1] || active.playTag;
          acknowledge(callback);
          engine.pause().then(() => { if (installed && current === active) emit('PlayState', active.id, active.playTag, 2); }).catch(problem);
          return;
        }
        if (name === 'audioplayer.seek') {
          const active = current; acknowledge(callback);
          engine.seek(Number(args[2])).then(() => {
            // SDK.seek registers its one-shot listener AFTER its call ack.
            // A timer preserves the native event ordering even while paused.
            setTimeout(() => {
              if (!installed || current !== active) return;
              emit('Seek', active.id, args[1], 0, engine.position());
              emit('PlayProgress', active.id, engine.position(), 1, true);
            }, 0);
          }).catch(problem); return;
        }
        if (name === 'audioplayer.stop') {
          acknowledge(callback);
          if (handoff && args[0] === handoff.previousId) return;
          warm.touch(current);remember(current, engine.position()); generation++; loadController?.abort(); cancelPreparation(); engine.clear(); current = null; handoff = null;
          return;
        }
      }
      return forward(name, callback, args);
    };

    const restoreCalls = client.intercept(hook);
    const unsubscribe = client.subscribe(() => {
      if (!installed)return;
      const changed=syncScope();
      if (!current)return;
      const state = client.getState();
      engine.setVolume(Number(state.playing.playingVolume) || 0);
      if (changed || state.playingList.curPlayingList !== queueReference || state.playing.playingMode !== modeReference || state.setting?.quantity !== qualityReference) {
        queueStamp();
        if (!handoff) { cancelPreparation(); planNext(35); }
      }
    });
    tickTimer = setInterval(() => {
      if (!current || !installed || handoff || !engine.current || !engine.playing) return;
      emit('PlayProgress', current.id, engine.position(), 1, false);
    }, 160);

    function pinnedBuffers() {
      return [current?.buffer,engine.current?.buffer,engine.next?.buffer,handoff?.entry?.buffer];
    }
    const api = {
      version: '0.6.0-experimental', installed: true,
      install: function (opts) { return installed ? api.status() : install(opts); },
      configure: function (next) {
        if (!installed || !['gapless','fade','beat'].includes(next.mode)) return;
        prefs={mode:next.mode,seconds:Math.max(0,Math.min(12,Number(next.seconds)||0)),protect:!!next.protect};
        const b=engine.next;
        if(b && current && !handoff && (!b.source || b.start>context.currentTime+.25) && (!engine.current.source || engine.current.end>context.currentTime+.25)) {
          b.flow=planTransition(current,b);
          engine.queue(b);
        }
      },
      clearIdleCache: () => warm.idle(pinnedBuffers(),true),
      status: function () {
        return Object.assign({ version: api.version, installed, clientVersion: client.version, clientCompatibility: client.compatibility, platform: client.platform,
          cacheCount:warm.items.size, cacheBytes:warm.total, cacheHits:warm.hits,sharedLoads:warm.joins,
          cacheIdleBytes:warm.idle(pinnedBuffers()),cacheLimit:warm.limit,cacheTTL:warm.ttl,cacheTracks:warm.maxTracks,
          loadOrigin:current?.origin,nextOrigin:engine.next?.origin,preparing:!!prefetchController,
          flow:engine.next?.flow, overlap:engine.next?.overlap||0, loading:!!loading,
          active: !!current, contextState: context.state, sampleRate: context.sampleRate, playbackRate: engine.rate, playing: engine.playing,
          position: engine.position(), duration: engine.current?.buffer.duration || 0,
          nextReady: !!engine.next, waitingForOfficialHandoff: !!handoff,
          currentMatchesOfficial: !!current && current.id === client.getState().playing.playId,
          decodedBytes: [engine.current, engine.next].reduce((sum, entry) => sum + (entry ? entry.buffer.length * entry.buffer.numberOfChannels * 4 : 0), 0),
        }, counters);
      },
      // Intended for a user-requested activation after installing; preserves the official queue.
      activateCurrent: function () { return client.replay(); },
      uninstall: async function () {
        if (!installed) return { installed: false };
        const item = client.getState().playing.curPlaying;
        const pending = loading;
        const info = pending?.info || current?.info;
        const position = pending ? 0 : engine.position();
        const wasPlaying = pending ? !pending.paused : engine.playing;
        const wasActive = !!current || !!pending;
        installed = false; api.installed = false; generation++; loadController?.abort(); loading = null; cancelPreparation();
        clearInterval(tickTimer);clearInterval(expireTimer);warm.reset();unsubscribe();
        restoreCalls();
        await engine.close(); current = null; handoff = null;
        if (wasActive && item) {
          await client.restorePlayback(item, position, wasPlaying, info, !!pending);
        }
        return { installed: false, officialPlaybackRestored: wasActive && !!item };
      },
    };
    root.NcmGapless = api;
    return api.status();
  }
  root.NcmGapless = { installed: false, install: install };
})(typeof globalThis === 'object' ? globalThis : this);

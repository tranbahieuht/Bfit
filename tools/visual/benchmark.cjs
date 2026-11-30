// Run with Node.js and Playwright. Set BFIT_PLAYWRIGHT_PATH to an external Playwright install if needed.
const { chromium } = require(process.env.BFIT_PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const url = process.argv[2];
const folder = path.resolve(process.argv[3] || 'review/cosmic-biofluid');
const record = process.argv.includes('--record');
const idleDuration = process.argv.includes('--long-idle') ? 30000 : 1800;
if (!url) throw new Error('Pass the preview URL and an output folder.');
fs.mkdirSync(folder, { recursive: true });

const chapters = [['origin',0],['body',.1],['mind',.28],['time',.44],['bana',.6],['experience',.74],['return',.88],['membership',.94]];
const views = [['hero',0],['macro',.038],['aperture',.056],['dna-reveal',.101],['dna',.170],
  ['body-mind',.245],['neural',.333],['neural-time',.410],['infinity',.479],['formation',.589],
  ['bana',.644],['living-loop',.842],['return',.912],['membership',.965]];
const worldReady = (page) => page.waitForSelector('.journey-ui[data-engine=live] canvas[data-opening-light]', {timeout:15000});

function instrument() {
  try { sessionStorage.setItem('bfit-cinematic-opening','1'); } catch {}
  const state = { frames:[], gpu:[], input:[], long:[], live:null, lcp:null, running:false, gpuSupported:false,
    textureBytes:0, texturePeakBytes:0, shaderSubmissions:[], ticks:[] };
  window.__bfitProfile = state;
  const now = () => performance.now();
  for (const [type, report] of [
    ['longtask', e => state.long.push([e.startTime,e.duration])],
    ['largest-contentful-paint', e => { state.lcp=e.startTime; }],
  ]) {
    try { new PerformanceObserver(list=>list.getEntries().forEach(report)).observe({type,buffered:true}); } catch {}
  }
  const observer = new MutationObserver(() => {
    if (document.querySelector('.journey-ui[data-engine=live]')) {
      state.live=now();
      observer.disconnect();
    }
  });
  observer.observe(document,{attributes:true,childList:true,subtree:true});

  let inputAt = null;
  addEventListener('scroll',()=>{ if(state.running && inputAt===null) inputAt=now(); },{passive:true});
  let frame = null;
  let gpu = null;
  let active = null;
  const pending = [];
  const proto = WebGL2RenderingContext.prototype;
  const renderers = new WeakSet();

  function include(gl) {
    if (!renderers.has(gl) && gl.canvas instanceof HTMLCanvasElement) renderers.add(gl);
    return renderers.has(gl);
  }
  // Estimate the backing bytes of 2D allocations. The canvas, depth buffers and driver overhead are outside this count.
  const allocations=new Map();
  const sizes=new Map([[0x8229,1],[0x822b,2],[0x8051,3],[0x8058,4],[0x8c43,4],
    [0x881a,8],[0x8814,16],[0x822d,2],[0x822f,4],[0x8c3a,4],[0x8c3d,4],[0x1908,4],[0x1907,3]]);
  const storage=proto.texStorage2D;
  proto.texStorage2D=function(target,levels,format,width,height){
    const result=storage.call(this,target,levels,format,width,height);
    const bytesPerPixel=sizes.get(format);
    if(target===this.TEXTURE_2D && bytesPerPixel && include(this)){
      const texture=this.getParameter(this.TEXTURE_BINDING_2D);
      if(texture){
        let bytes=0;
        for(let level=0;level<levels;level++){
          bytes+=Math.max(1,width>>level)*Math.max(1,height>>level)*bytesPerPixel;
        }
        state.textureBytes+=bytes-(allocations.get(texture)??0);
        allocations.set(texture,bytes);
        state.texturePeakBytes=Math.max(state.texturePeakBytes,state.textureBytes);
      }
    }
    return result;
  };
  const deleteTexture=proto.deleteTexture;
  proto.deleteTexture=function(texture){
    state.textureBytes-=allocations.get(texture)??0;
    allocations.delete(texture);
    return deleteTexture.call(this,texture);
  };
  for(const method of ['compileShader','linkProgram']){
    const original=proto[method];
    proto[method]=function(shader){
      const start=now();
      const result=original.call(this,shader);
      if(include(this))state.shaderSubmissions.push({method,at:start,cpu:now()-start});
      return result;
    };
  }
  for(const [name, countSlot, instanceSlot] of [
    ['drawElements',1],['drawArrays',2],['drawElementsInstanced',1,4],['drawArraysInstanced',2,3],
  ]) {
    const original=proto[name];
    proto[name]=function(...args){
      if(frame && include(this)) {
        frame.draws++;
        const count=args[countSlot] * (instanceSlot===undefined ? 1 : args[instanceSlot]);
        if(args[0]===this.TRIANGLES)frame.tris+=count/3;
        if(args[0]===this.TRIANGLE_STRIP || args[0]===this.TRIANGLE_FAN)frame.tris+=Math.max(0,count-2);
      }
      return original.apply(this,args);
    };
  }
  const clear=proto.clear;
  proto.clear=function(mask){
    if(frame && include(this) && !frame.queried && pending.length<8){
      frame.queried=true;
      if(!gpu){
        const extension=this.getExtension('EXT_disjoint_timer_query_webgl2');
        gpu={gl:this,extension};
        state.gpuSupported=Boolean(extension);
      }
      if(gpu.extension && gpu.gl===this && !active && !this.getQuery(gpu.extension.TIME_ELAPSED_EXT,this.CURRENT_QUERY)){
        const query=this.createQuery();
        this.beginQuery(gpu.extension.TIME_ELAPSED_EXT,query);
        active=query;
      }
    }
    return clear.call(this,mask);
  };

  const request=window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame=function(callback){
    return request((timestamp)=>{
      if(!state.running)return callback(timestamp);
      if(state.ticks.at(-1)!==timestamp)state.ticks.push(timestamp);
      frame={time:timestamp,draws:0,tris:0,queried:false};
      const start=now();
      try { callback(timestamp); }
      finally {
        if(active){
          gpu.gl.endQuery(gpu.extension.TIME_ELAPSED_EXT);
          pending.push(active);
          active=null;
        }
        if(frame.draws){
          state.frames.push({time:timestamp,cpu:now()-start,draws:frame.draws,tris:frame.tris,
            chapter:document.querySelector('.journey-ui')?.dataset.chapter,
            quality:document.querySelector('canvas')?.dataset.visualQuality ?? null});
          if(inputAt!==null){state.input.push(Math.max(0,start-inputAt));inputAt=null;}
        }
        frame=null;
        if(gpu?.extension && pending.length){
          if(gpu.gl.getParameter(gpu.extension.GPU_DISJOINT_EXT)){
            for(const query of pending)gpu.gl.deleteQuery(query);
            pending.length=0;
          }
          while(pending.length && gpu.gl.getQueryParameter(pending[0],gpu.gl.QUERY_RESULT_AVAILABLE)){
            const query=pending.shift();
            state.gpu.push(gpu.gl.getQueryParameter(query,gpu.gl.QUERY_RESULT)/1e6);
            gpu.gl.deleteQuery(query);
          }
        }
      }
    });
  };
}

const percentile=(values,p)=>values.length ? Number([...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*p)].toFixed(2)) : null;
const sample=(values)=>({median:percentile(values,.5),p95:percentile(values,.95),p99:percentile(values,.99),max:percentile(values,1)});
function summary(data){
  const times=data.frames.slice(1).map((frame,i)=>frame.time-data.frames[i].time);
  const elapsed=data.frames.at(-1)?.time-data.frames[0]?.time;
  const rafTimes=data.ticks.slice(1).map((time,i)=>time-data.ticks[i]);
  const renderedFps=elapsed>0?Number((1000*times.length/elapsed).toFixed(2)):null;
  return {frames:data.frames.length,renderedFps,rafIntervalMs:sample(rafTimes),renderIntervalMs:sample(times),
    longFramesOver50ms:times.filter(t=>t>50).length,
    stalls:times.flatMap((gap,i)=>gap>50?[{...data.frames[i+1],gap,previousCpu:data.frames[i].cpu}]:[]),
    longTaskEntries:data.long,
    renderCallbackCpuMs:sample(data.frames.map(frame=>frame.cpu)),gpuElapsedMs:sample(data.gpu),gpuSamples:data.gpu.length,
    gpuTimerSupported:data.gpuSupported,scrollEventToRenderMs:sample(data.input),drawCalls:sample(data.frames.map(frame=>frame.draws)),
    triangles:sample(data.frames.map(frame=>frame.tris)),longTasks:data.long.length,
    qualityModes:[...new Set(data.frames.map(f=>f.quality).filter(Boolean))],jsHeapUsedBytes:data.heap,
    textureStorage2DEstimateBytes:data.textureBytes,textureStorage2DPeakBytes:data.texturePeakBytes};
}
async function load(page, reload=false){
  if(reload)await page.reload({waitUntil:'domcontentloaded'});
  else await page.goto(url,{waitUntil:'domcontentloaded'});
  await worldReady(page);
  await page.waitForTimeout(3500);
  return page.evaluate(()=>{
    const nav=performance.getEntriesByType('navigation')[0];
    const resources=performance.getEntriesByType('resource');
    const sum=(property,filter)=>resources.filter(filter).reduce((total,r)=>total+r[property],0);
    const assets=r=>/\/cgi\/opening\//.test(r.name);
    return {responseMs:nav.responseEnd,domReadyMs:nav.domContentLoadedEventEnd,engineLiveMs:window.__bfitProfile.live,
      lcpMs:window.__bfitProfile.lcp,transferredBytes:sum('transferSize',()=>true)+nav.transferSize,
      jsEncodedBytes:sum('encodedBodySize',r=>/\.js(?:\?|$)/.test(r.name)),cgiEncodedBytes:sum('encodedBodySize',assets),
      cgiTransferBytes:sum('transferSize',assets),cgiRequests:resources.filter(assets).length,
      jsHeapUsedBytes:performance.memory?.usedJSHeapSize??null};
  });
}

async function position(page, progress) {
  await page.evaluate(({chapters,progress})=>{
    let i=0;
    while(i<chapters.length-1 && chapters[i+1][1]<=progress)i++;
    const top=document.querySelector('#'+chapters[i][0]).offsetTop;
    const next=chapters[i+1];
    const bottom=next?document.querySelector('#'+next[0]).offsetTop:document.documentElement.scrollHeight-innerHeight;
    scrollTo({top:top+(bottom-top)*(progress-chapters[i][1])/((next?.[1]??1)-chapters[i][1]),behavior:'instant'});
  },{chapters,progress});
  await page.waitForTimeout(540);
}

async function run(page, duration, reverse=false, idle=false) {
  const data=await page.evaluate(async({duration,reverse,idle,chapters})=>{
    const state=window.__bfitProfile;
    if(!idle){
      const positions=chapters.map(([id])=>document.querySelector('#'+id).offsetTop);
      positions.push(document.documentElement.scrollHeight-innerHeight);
      const progress=chapters.map(([,p])=>p).concat(1);
      let start;
      const drive=(t)=>{
        start ??=t;
        const elapsed=Math.min(1,(t-start)/duration);
        const p=reverse ? 1-elapsed : elapsed;
        let i=0;
        while(i<progress.length-2 && progress[i+1]<p)i++;
        const fraction=(p-progress[i])/(progress[i+1]-progress[i]);
        scrollTo({top:positions[i]+(positions[i+1]-positions[i])*fraction,behavior:'instant'});
        return elapsed<1;
      };
      state.frames=[];state.gpu=[];state.input=[];state.long=[];state.ticks=[];state.running=true;
      await new Promise(resolve=>requestAnimationFrame(function next(t){
        if(drive(t))requestAnimationFrame(next); else setTimeout(resolve,160);
      }));
    } else {
      state.frames=[];state.gpu=[];state.input=[];state.long=[];state.ticks=[];state.running=true;
      await new Promise(resolve=>setTimeout(resolve,duration));
    }
    state.running=false;
    return {frames:state.frames,gpu:state.gpu,input:state.input,long:state.long,ticks:state.ticks,gpuSupported:state.gpuSupported,
      heap:performance.memory?.usedJSHeapSize??null,textureBytes:state.textureBytes,texturePeakBytes:state.texturePeakBytes};
  },{duration,reverse,idle,chapters});
  return summary(data);
}

async function recordJourney(browser, name, width, height, mobile) {
  const context = await browser.newContext({
    viewport: {width, height}, isMobile: mobile, hasTouch: mobile,
    recordVideo: {dir: folder, size: mobile ? {width, height} : {width: 1088, height: 680}},
  });
  const page = await context.newPage();
  try {
    // Keep profiling hooks inactive while recording a clean forward and reverse pass.
    await page.addInitScript(() => {
      window.__bfitProfile = {};
    });
    await page.goto(url, {waitUntil: 'domcontentloaded'});
    await worldReady(page);
    await page.waitForTimeout(process.argv.includes('--long-idle') ? idleDuration : 2900);
    await run(page, 14500);
    await page.waitForTimeout(1250);
    await run(page, 10900, true);
    await page.waitForTimeout(1200);
    const video = page.video();
    await page.close();
    await video.saveAs(path.join(folder, name + '-journey.webm'));
    const original = await video.path();
    fs.unlinkSync(original);
  } finally {
    await context.close();
  }
}

async function main(){
 const browser=await chromium.launch({channel:'chrome',args:['--enable-webgl','--enable-unsafe-swiftshader','--enable-precise-memory-info']});
 try{
  const results={url,chrome:browser.version(),profiles:{}};
  for(const [name,width,height,mobile] of [['desktop',1440,900,false],['mobile',390,844,true]]){
    if (record) {
      await recordJourney(browser, name, width, height, mobile);
      continue;
    }
    const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(instrument);
    const cold=await load(page);
    const warm=await load(page,true);
    const gpu=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas');
      const gl=canvas.getContext('webgl2'),info=gl.getExtension('WEBGL_debug_renderer_info');
      return [gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER),canvas.width,canvas.height,canvas.dataset.openingMesh,canvas.dataset.dnaMesh];
    });
    const idle=await run(page,idleDuration,false,true);
    const forward=await run(page,10500);
    const reverse=await run(page,7550,true);
    const pipeline=await page.evaluate(()=>({
      measured:performance.getEntriesByType('measure').filter(e=>e.name.startsWith('bfit:'))
        .map(({name,startTime,duration})=>({name,startTime,duration})),
      shaderSubmissions:window.__bfitProfile.shaderSubmissions,
      universeTransfers:performance.getEntriesByType('resource').filter(e=>/\/cgi\/universe\//.test(e.name))
        .map(({name,transferSize,encodedBodySize,duration})=>({name,transferSize,encodedBodySize,duration})),
    }));
    for(const [label,point] of views){
      await position(page,point);
      await page.screenshot({path:path.join(folder,name+'-'+label+'.png')});
    }
    const final=await page.evaluate(()=>({fonts:document.fonts.status,width:document.documentElement.scrollWidth}));
    assert.equal(final.width,width);
    results.profiles[name]={viewport:[width,height],gpu,cold,warm,idle,forward,reverse,pipeline,errors};
    assert.deepEqual(errors,[]);
    await context.close();
    console.log(name,JSON.stringify({gpu,idle:idle.renderIntervalMs,forward:forward.renderIntervalMs,reverse:reverse.renderIntervalMs}));
  }
  if (!record) fs.writeFileSync(path.join(folder,'metrics.json'),JSON.stringify(results,null,2));
 } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exit(1);});

'use strict';
// 隔离的 headless Chrome。只使用匿名调试管道，无 TCP 端口。自有进程 PID 和临时目录。
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function withChrome(folder,fn){
  if(!folder)throw Error('请指定临时测试目录');
  const scratch=path.resolve(folder);fs.mkdirSync(scratch,{recursive:true});
  const profile=fs.mkdtempSync(path.join(scratch,'isolated-'));
  const chrome=process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const child=spawn(chrome,['--headless=new','--user-data-dir='+profile,'--remote-debugging-pipe','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-component-update','--disable-domain-reliability','--disable-extensions','--disable-sync','--disable-gpu',
    '--renderer-process-limit=2','--host-resolver-rules=MAP * ~NOTFOUND','--lang=zh-CN','about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']});
  let buffer='',seq=0,session,stderr='',fault,closed=false;
  const errors=[],external=[],events=[],queue=new Map();
  const dispatch=msg=>{
    if(msg.id){const q=queue.get(msg.id);if(!q)return;queue.delete(msg.id);clearTimeout(q.timer);
      if(msg.error)q.reject(Error(msg.error.message));else q.resolve(msg.result);return;}
    const p=msg.params;
    if(msg.method==='Runtime.exceptionThrown')errors.push(p.exceptionDetails.exception?.description||p.exceptionDetails.text);
    if(msg.method==='Runtime.consoleAPICalled'&&p.type==='error')errors.push(p.args.map(x=>x.description||x.value).join(' / '));
    if(msg.method==='Network.requestWillBeSent'&&/^https?:/.test(p.request.url))external.push('HTTP request');
    if(msg.method==='Page.loadEventFired')events.push('load');
    if(msg.method==='Page.fileChooserOpened')events.push('fileChooser');
  };
  child.stderr.on('data',d=>{stderr=(stderr+d.toString()).slice(-1800);});
  child.stdio[4].setEncoding('utf8');
  child.stdio[4].on('data',s=>{buffer+=s;let pos;while((pos=buffer.indexOf('\0'))>=0){let item=buffer.slice(0,pos);buffer=buffer.slice(pos+1);if(item)dispatch(JSON.parse(item));}});
  function fail(err){fault=err;for(const {timer,reject} of queue.values()){clearTimeout(timer);reject(err);}queue.clear();}
  child.on('error',fail);child.stdio[3].on('error',fail);
  const ended=new Promise(resolve=>child.once('close',()=>{closed=true;fail(Error('Chrome 已关闭 '+stderr.slice(-320)));resolve();}));
  function send(method,params={},sid=session){
    if(fault)return Promise.reject(fault);
    return new Promise((resolve,reject)=>{
      const id=++seq,timer=setTimeout(()=>{queue.delete(id);reject(Error('CDP 超时 '+method+' '+stderr.slice(-300)));},12000);
      queue.set(id,{resolve,reject,timer});
      child.stdio[3].write(JSON.stringify({id,method,params,...(sid?{sessionId:sid}:{})})+'\0');
    });
  }
  async function js(expression){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  }
  async function wait(expr,timeout=4000){
    const stop=Date.now()+timeout;
    while(Date.now()<stop){if(await js(expr))return;await pause(40);}
    throw Error('等待超时 '+expr+' '+errors.slice(-1));
  }
  const resize=(width,height,scale=1)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:false});
  async function open(file){
    const at=events.length;
    const nav=await send('Page.navigate',{url:pathToFileURL(path.resolve(file)).href});
    if(nav.errorText)throw Error('本地导航失败 '+nav.errorText);
    const stop=Date.now()+8000;
    while(!events.slice(at).includes('load')&&Date.now()<stop)await pause(35);
    await wait('document.readyState==="complete" && !!document.querySelector("#content h1")');
    await js('document.fonts.ready.then(()=>true)');
  }
  async function shot(file,width,height,scale=1){
    if(width)await resize(width,height,scale);
    await pause(100);
    const res=await send('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
    fs.writeFileSync(path.join(scratch,file),Buffer.from(res.data,'base64'));
  }
  const deadline=setTimeout(()=>{if(!closed)child.kill('SIGTERM');},140000);
  try{
    const version=await send('Browser.getVersion');
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    ({sessionId:session}=await send('Target.attachToTarget',{targetId,flatten:true}));
    await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
    await send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:scratch},null);
    await send('Page.setInterceptFileChooserDialog',{enabled:true});
    await resize(1440,940);
    await fn({js,send,errors,external,version:version.product,pause,wait,open,resize,shot,scratch,events});
  }finally{
    clearTimeout(deadline);
    if(!closed){try{await send('Browser.close',{},null);}catch{}}
    for(let j=0;j<45&&!closed;j++)await pause(50);
    if(!closed){child.kill('SIGTERM');await ended;}
    if(closed&&path.dirname(profile)===scratch&&path.basename(profile).startsWith('isolated-')){
      try{fs.rmSync(profile,{recursive:true,maxRetries:3,retryDelay:80});}catch{console.warn('浏览器临时目录已保留');}
    }
  }
}
module.exports={withChrome};

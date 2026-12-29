// The default preview never reads a key. --ark takes it only over stdin.
import {createServer} from 'node:http';
import {readFile,writeFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {execFile} from 'node:child_process';
import {createArkTrial,discoverFour} from '../functions/lib/core.js';
import worker from '../worker.js';
const oneRetake=process.argv.includes('--one-retake');
const bindOnce=process.argv.includes('--bind-once');
const trial=bindOnce||process.argv.includes('--ark');
const schoolSample=process.argv.includes('--school-sample');
const proof=process.argv.includes('--proof');
const proofPath=new URL('../../跨年照相馆_方舟4.0_雪夜试拍.jpeg',import.meta.url);
const demoCode=(!trial&&process.env.DEMO_CODE)||('TEST'+randomBytes(7).toString('hex').toUpperCase());
const port=Number(process.env.PORT||(trial?8274:8272));
const host='127.0.0.1:'+port;
const types={json:'application/json',txt:'text/plain',js:'text/javascript; charset=utf-8',html:'text/html; charset=utf-8',css:'text/css',jpg:'image/jpeg',bin:'application/octet-stream',pcm:'application/octet-stream'};
let balance=1;
let bound=false;
let expiry;
async function readKey(){
 let value='';
 for await(const part of process.stdin){value+=part;if(value.length>512)throw Error('无效的密钥')}
 return value.trim()
}
const env={
 sampleOnly:process.argv.includes('--sample-only'),
 arkTrial:trial&&!bindOnce?createArkTrial(await readKey(),'quota',undefined,{oneRetake}):null,
 sampleJPEG:trial?'data:image/jpeg;base64,'+await readFile(new URL(schoolSample?'fixtures/park.jpg':'../public/now.jpg',import.meta.url),'base64'):null,
 CODES:{
  get:async key=>key==='code:'+demoCode?String(balance):null,
  put:async(key,value)=>{
   if(!trial||key!=='code:'+demoCode||Number(value)!==balance-1)throw Error('Invalid request');
   balance=Number(value);
  }
 },
 ASSETS:{async fetch(request){
  const path=new URL(request.url).pathname;
  if(schoolSample&&(path==='/'||path==='/index.html')){
    const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
    return new Response(html.replace('2002.01.01','1997.01.01'),{headers:{'Content-Type':types.html}});
  }
  if(schoolSample&&['/now.jpg','/then.jpg'].includes(path)){
    const name=path==='/now.jpg'?'fixtures/park.jpg':'fixtures/school.jpg';
    return new Response(await readFile(new URL(name,import.meta.url)),{headers:{'Content-Type':types.jpg}});
  }
  if(path==='/bind'&&bindOnce&&!bound)return new Response(await readFile(new URL('bind.html',import.meta.url)),{headers:{'Content-Type':types.html}});
  if(path==='/bind.js'&&bindOnce&&!bound)return new Response(await readFile(new URL('bind.js',import.meta.url)),{headers:{'Content-Type':types.js}});
  if(path==='/then.jpg'&&proof)return new Response(await readFile(proofPath),{headers:{'Content-Type':types.jpg}});
  if(path==='/local-demo')return Response.json({demoCode,trial,oneRetake});
  const file=path==='/'?'index.html':path.slice(1),type=types[file.split('.').at(-1)];
  if(!type||!/^[a-zA-Z0-9_.-]+$/.test(file))return new Response('Not found',{status:404});
  try{return new Response(await readFile(new URL('../public/'+file,import.meta.url)),{headers:{'Content-Type':type}})}
  catch{return new Response('Not found',{status:404})}
 }}
};
createServer(async (req,res)=>{
 if(req.headers.host!==host||!req.url.startsWith('/')||req.url.startsWith('//'))return res.writeHead(403).end();
 if(req.method==='POST'&&(req.headers.origin!=='http://'+host||req.headers['content-type']!=='application/json'))return res.writeHead(403).end();
 try{
  let payload='';
  for await(const part of req){payload+=part;if(payload.length>9000000)return res.writeHead(413).end()}
  if(req.url==='/bind'&&req.method==='POST'){
   if(!bindOnce||bound||payload.length>512)return res.writeHead(403).end();
   const key=JSON.parse(payload)?.key;
   if(typeof key!=='string'||!/^[a-zA-Z0-9_-]{24,256}$/.test(key))return res.writeHead(400).end();
   let id;
   if(process.argv.includes('--discover')){
     let ids;
     try{ids=await discoverFour(key)}catch{console.warn('无法取得模型列表');return res.writeHead(503).end()}
     console.log('账号可见的 Seedream 4.0 版本',ids);
     id=ids.find(n=>n.endsWith('-20260415'))||ids[0];
     if(!id)return res.writeHead(403).end();
   }
   env.arkTrial=createArkTrial(key,'quota',id,{oneRetake});
   bound=true;
   expiry=setTimeout(()=>{env.arkTrial=null},15*60*1000);
   return res.writeHead(204,{'Cache-Control':'no-store'}).end();
  }
  const request=new Request('http://'+host+req.url,{method:req.method,body:payload||undefined});
  const result=await worker.fetch(request,env);
  if(req.url==='/api/generate'&&trial&&env.arkTrial?.available().length===0&&!env.arkTrial.canCorrect()){env.arkTrial=null;clearTimeout(expiry)}
  if(env.sampleOnly && process.env.ARK_FIXTURE_RESULT && req.url==='/api/generate' && result.ok){
    const out=await result.clone().json();
    if(out.mock===false && out.image?.startsWith('data:image/jpeg;base64,')){
      await writeFile(process.env.ARK_FIXTURE_RESULT,Buffer.from(out.image.slice(23),'base64'),{flag:'wx',mode:0o600})
        .catch(()=>console.warn('未保存虚构试拍副本'));
    }
  }
  res.writeHead(result.status,{...Object.fromEntries(result.headers),'Cache-Control':'no-store',
   'Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
   'Referrer-Policy':'no-referrer','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'});
  res.end(new Uint8Array(await result.arrayBuffer()));
 }catch{res.writeHead(500).end()}
}).listen(port,'127.0.0.1',()=>{
 const url='http://'+host+(bindOnce?'/bind':'/');
 console.log(trial?(oneRetake?'本机 4.0 试拍 · 首拍及手动调整各限一次。':'方舟本机试拍 · 4.0 最多一次，关闭窗口即停止。'):'本机预览',url);
 if(process.argv.includes('--open')&&process.platform==='darwin')execFile('/usr/bin/open',[url],()=>{});
});

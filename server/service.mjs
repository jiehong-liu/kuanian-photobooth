import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { openLedger, Stop } from './ledger.mjs';
import { generateFour } from '../functions/lib/core.js';
import { frameHints, recipe, refinesSchoolPhoto } from '../functions/lib/portrait.js';
import { validateShot } from '../functions/lib/validate.js';
import { json, normalize } from '../functions/lib/store.js';

const site='https://knzhaoxiang.com';
const maxBody=8*1024*1024+2048;
const invalid=()=>json({ok:false,error:'请从照相馆重新验证兑换码。'},403);
const unavailable=()=>json({ok:false,error:'照片服务暂时不可用，请稍后核对兑换码。'},503);
function authorized(header,secret){
  const expected=Buffer.from('Bearer '+secret),received=Buffer.from(header||'');
  return expected.length===received.length&&timingSafeEqual(expected,received);
}
async function readJSON(req,limit){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||'')||
      req.headers['content-encoding'])throw new Stop(415,'仅接受 JSON。');
  const large=()=>{throw new Stop(413,'照片过大，请缩小后重试。')};
  if(Number(req.headers['content-length'])>limit)large();
  const chunks=[];
  let n=0;
  for await(const chunk of req){
    n+=chunk.length;
    if(n>limit)large();
    chunks.push(chunk);
  }
  try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}
  catch{throw new Stop(400,'请核对提交内容。')}
}

export function createPhotoServer({secret,arkKey,filename,limit,until,now=Date.now}){
  if(!/^[\w-]{43,128}$/.test(secret||'')||!arkKey||!/^[\w-]{24,512}$/.test(arkKey)||
     secret===arkKey||!filename||until<=now())throw Error('服务端授权或有效期配置不完整。');
  const ledger=openLedger(filename,{limit,until,now});
  const cleanup=setInterval(()=>{try{ledger.cleanup()}catch{console.warn('临时会话清理失败')}},60_000);
  cleanup.unref();
  let inflight=0;
  async function handle(req,res){
    if(req.url==='/healthz'&&req.method==='GET')return json({ok:true});
    if(req.url==='/internal/ticket'&&req.method==='POST'){
      if(!authorized(req.headers.authorization,secret))return invalid();
      const data=await readJSON(req,1024);
      const code=normalize(data?.code);
      if(!code||!Number.isSafeInteger(data.usesLeft)||data.usesLeft<1)return invalid();
      return json(ledger.issue(code,data.usesLeft));
    }
    if(req.url!=='/api/generate'||req.headers.origin!==site)return invalid();
    res.setHeader('Access-Control-Allow-Origin',site);
    res.setHeader('Vary','Origin');
    if(req.method==='OPTIONS'){
      res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');
      return new Response(null,{status:204});
    }
    const session=/^Bearer ([\w-]{43})$/.exec(req.headers.authorization||'')?.[1];
    if(req.method!=='POST'||!session)return invalid();
    if(inflight>=6)return json({ok:false,error:'当前拍摄人数较多，请稍后重试。'},429);
    inflight++;
    try{
      const body=await readJSON(req,maxBody);
      if(body?.consent!==true||body.partnerConsent!==true||body.sample!==undefined||
         body.variant!=='four')return json({ok:false,error:'仅限双方授权的成年人合照和指定模型。'},400);
      const {style}=body;
      const refine=refinesSchoolPhoto(style,body.correction);
      if(refine?body.image!==undefined:body.firstPortrait!==undefined)return invalid();
      const image=refine?body.firstPortrait:body.image;
      const valid=validateShot(body,image);
      if(valid instanceof Response)return valid;
      const {reason,dim,stampYear}=valid;
      // The prompt selects a decade. Do not store a birth year, photo, raw
      // voucher, session token, nickname or personal message in SQLite.
      const frame={...frameHints(dim,body.hints),stampYear:Math.floor(stampYear/10)*10};
      const job=ledger.reserve({session,image,style,reason,refine,frame});
      let photo;
      try{
        photo=await generateFour(arkKey,style,job.frame,reason,image);
      }catch{
        ledger.finish(job,session,null);
        return json({ok:false,error:reason?'调整失败，未另扣兑换次数。':'生成失败，未扣兑换次数。请重新验证兑换码后再试。'},502);
      }
      const state=ledger.finish(job,session,photo);
      return json({ok:true,image:photo,mock:false,recipe,stampYear,...state,variants:[]});
    }finally{inflight--}
  }
  const server=createServer({requestTimeout:30_000,headersTimeout:12_000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    let result;
    try{result=await handle(req,res)}
    catch(err){result=err instanceof Stop?json({ok:false,error:err.message},err.status):unavailable()}
    if(res.destroyed)return;
    res.writeHead(result.status,Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  });
  server.on('close',()=>{clearInterval(cleanup);ledger.close()});
  return server;
}

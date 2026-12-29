import { json, normalize, getUsesLeft, rejected } from '../lib/store.js';
import { trialEnabled } from '../lib/core.js';

const site='https://knzhaoxiang.com';
const api='https://ai.knzhaoxiang.com';
const unavailable=()=>json({ok:false,error:'童年照服务暂不可用，未扣次数。'},503);

export async function onRequestPost({request,env}) {
  const live=env.PHOTO_MODE==='mainland';
  if(live && (new URL(request.url).origin!==site || request.headers.get('origin')!==site ||
    !/^application\/json\b/i.test(request.headers.get('content-type')||''))) {
    return json({ok:false,error:'请从照相馆完整页面进入。'},403);
  }
  if(Number(request.headers.get('content-length'))>1024)return json({ok:false,error:'请只输入兑换码。'},413);
  let body;
  try {
    const reader=request.body?.getReader(),decoder=new TextDecoder();
    let n=0,text='';
    while(reader){
      const {done,value}=await reader.read();
      if(done)break;
      if((n+=value.byteLength)>1024){
        reader.cancel().catch(()=>{});
        return json({ok:false,error:'请只输入兑换码。'},413);
      }
      text+=decoder.decode(value,{stream:true});
    }
    body=JSON.parse(text+decoder.decode());
    if(!body||Object.keys(body).some(k=>k!=='code'))return json({ok:false,error:'请只输入兑换码。'},400);
  }catch{return json({ok:false,error:'请输入兑换码。'},400)}
  const code=normalize(body?.code);
  if(!code)return json({ok:false,error:'请输入兑换码'},400);
  try {
    const usesLeft=await getUsesLeft(env,code);
    const problem=rejected(usesLeft);
    if(problem)return problem;
    if(live){
      // The public Worker never receives the submitted photo or the Ark key.
      if(!/^[A-Za-z0-9_-]{43,128}$/.test(env.TICKET_SECRET||''))return unavailable();
      const r=await fetch(api+'/internal/ticket',{
        method:'POST',redirect:'error',signal:AbortSignal.timeout(10000),
        headers:{Authorization:'Bearer '+env.TICKET_SECRET,'Content-Type':'application/json'},
        body:JSON.stringify({code,usesLeft})
      });
      if(r.status===410)return rejected(0);
      if(r.status===409)return json({ok:false,error:'正在制作中，请回到原页面稍候。'},409);
      if(!r.ok)return unavailable();
      const ticket=await r.json();
      if(!/^[\w-]{43}$/.test(ticket?.session||'')||!Number.isSafeInteger(ticket.usesLeft)||
         ticket.usesLeft<1||ticket.usesLeft>usesLeft)return unavailable();
      return json({ok:true,aiReady:true,variants:['four'],session:ticket.session,
        usesLeft:ticket.usesLeft,photoOrigin:api});
    }
    if(env.PHOTO_MODE && env.PHOTO_MODE!=='preview')return unavailable();
    const aiReady=trialEnabled(request,env);
    return json({ok:true,usesLeft,aiReady,variants:aiReady?env.arkTrial.available():undefined});
  } catch {
    return unavailable();
  }
}

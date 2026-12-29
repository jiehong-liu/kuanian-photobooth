import {dimensions,reasons,recipe,refinesSchoolPhoto} from '../lib/portrait.js';
import {calcStampYear,trialEnabled} from '../lib/core.js';
import {json,normalize,getUsesLeft,rejected} from '../lib/store.js';

// A local trial has a single process, independent of any production vouchers.
const pending=new Set();
export async function onRequestPost({request,env}){
  if (!trialEnabled(request,env)) return json({ok:false,error:'当前只支持本地预览，试做不扣次数。'},503);
  const body=await request.json().catch(()=>null);
  // The synthetic test must use the fixed server-side sample. A client cannot
  // use this exception to submit a user-supplied photo without both permissions.
  const fixture=body?.sample===true && !body.image && !!env.sampleJPEG && body.variant==='four';
  if (env.sampleOnly && !fixture) return json({ok:false,error:'本次仅允许使用内置虚构合照。'},403);
  if (!fixture && (body?.consent!==true||body?.partnerConsent!==true)) return json({ok:false,error:'请分别确认两位成年人的授权。'},400);
  const {birthA,birthB,style,variant}=body,code=normalize(body.code);
  // The first generated image is accepted only after its voucher-bound digest
  // has been verified by the trial. Never treat a client image as a fixture.
  const refine=refinesSchoolPhoto(style,body.correction);
  const image=refine?body.firstPortrait:(fixture?env.sampleJPEG:body.image);
  if(refine&&!env.arkTrial.canCorrect?.())return json({ok:false,error:'当前没有可调整的首张童年照。'},409);
  if (!code || (style==='school'&&variant!=='four') || !['school','same','studio90','film','datoutie'].includes(style)||!['four','standard','flash'].includes(variant)) return json({ok:false,error:'请检查兑换码、模型和照片风格。'},400);
  if (typeof image!=='string'||image.length>8*1024*1024||image.length<100||!image.startsWith('data:image/jpeg;base64,/9j/')||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(image.slice(23))) {
    return json({ok:false,error:'请重新选择有效的双人合照。'},400);
  }
  const d=dimensions(image);
  if(!d||Math.min(d.w,d.h)<240||Math.max(d.w,d.h)>4096||Math.max(d.w/d.h,d.h/d.w)>3.5) {
    return json({ok:false,error:'照片太小或比例不合适，请换一张清晰的双人近照。'},400);
  }
  const reason=body.correction??'';
  if(reason!==''&&(!reasons.includes(reason)||variant!=='four'||(reason==='scene'&&style!=='school')))return json({ok:false,error:'请核对重拍原因。'},400);
  const stampYear=calcStampYear(birthA,birthB);
  if (!stampYear) return json({ok:false,error:'仅限两位成年人，请核对出生年份。'},400);
  if (pending.has(code)) return json({ok:false,error:'该兑换码正在生成中，请勿重复提交。'},409);
  pending.add(code);
  try {
    const left=await getUsesLeft(env,code);
    const issue=reason&&left===0?null:rejected(left);
    if(issue)return issue;
    if (reason?!env.arkTrial.canCorrect?.():!env.arkTrial.available().includes(variant)) return json({ok:false,error:'本次已调用过该模型，请换另一款或查看之前的作品。'},409);
    const trialID=(fixture?'sample:':'upload:')+code;
    const photo=await env.arkTrial.generate(variant,image,style,body.hints,reason,trialID,stampYear);
    if(!reason)await env.CODES.put('code:'+code,String(left-1));
    return json({ok:true,image:photo,mock:false,stampYear,recipe:variant==='four'?recipe:undefined,canCorrect:env.arkTrial.canCorrect(),usesLeft:reason?left:left-1,variants:env.arkTrial.available()});
  } catch (err) {
    const reasons=new Map([
     ['ModelNotOpen','账号尚未开通此模型的 API，请保留免费体验设置。'],
     ['InvalidEndpointOrModel.NotFound','账号无权访问这个版本或版本不存在。'],
     ['InvalidEndpointOrModel.ModelIDAccessDisabled','账号不支持直接通过模型编号调用。'],
     ['AuthenticationError','方舟未通过密钥验证。'],
     ['AccountOverdueError','当前账号不可用，请先检查方舟账号状态。']
    ]);
    return json({ok:false,error:(reasons.get(err?.reason)||'未收到可用照片，请核对方舟请求记录。')+'没有自动重试。'},502);
  } finally {pending.delete(code)}
}

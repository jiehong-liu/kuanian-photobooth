import {validateShot} from '../lib/validate.js';
import {recipe,refinesSchoolPhoto} from '../lib/portrait.js';
import {trialEnabled} from '../lib/core.js';
import {json,normalize,getUsesLeft,rejected} from '../lib/store.js';

// A local trial has a single process, independent of any production vouchers.
const pending=new Set();
export async function onRequestPost({request,env}){
  if (!trialEnabled(request,env)) return json({ok:false,error:'本站不接收合照，请重新验证兑换码。'},503);
  const body=await request.json().catch(()=>null);
  // The synthetic test must use the fixed server-side sample. A client cannot
  // use this exception to submit a user-supplied photo without both permissions.
  const fixture=body?.sample===true && !body.image && !!env.sampleJPEG && body.variant==='four';
  if (env.sampleOnly && !fixture) return json({ok:false,error:'本次仅允许使用内置虚构合照。'},403);
  if (!fixture && (body?.consent!==true||body?.partnerConsent!==true)) return json({ok:false,error:'请分别确认两位成年人的授权。'},400);
  const {style,variant}=body,code=normalize(body.code);
  // The first generated image is accepted only after its voucher-bound digest
  // has been verified by the trial. Never treat a client image as a fixture.
  const refine=refinesSchoolPhoto(style,body.correction);
  const image=refine?body.firstPortrait:(fixture?env.sampleJPEG:body.image);
  if(refine&&!env.arkTrial.canCorrect?.())return json({ok:false,error:'当前没有可调整的首张童年照。'},409);
  if(!code)return json({ok:false,error:'请检查兑换码。'},400);
  const validated=validateShot(body,image);
  if(validated instanceof Response)return validated;
  const {stampYear,reason}=validated;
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

import { json, normalize, getUsesLeft, rejected } from '../lib/store.js';
import { trialEnabled } from '../lib/core.js';
export async function onRequestPost({request,env}) {
  const body=await request.json().catch(()=>null);
  if (!body) return json({ok:false,error:'请输入兑换码'},400);
  try {
    const usesLeft=await getUsesLeft(env,normalize(body.code));
    const aiReady=trialEnabled(request,env);
    return rejected(usesLeft) || json({ok:true,usesLeft,aiReady,
      variants:aiReady?env.arkTrial.available():undefined});
  } catch {
    return json({ok:false,error:'兑换码服务暂时不可用，请稍后重试'},503);
  }
}

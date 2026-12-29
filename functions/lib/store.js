export function json(data, status = 200) {
  return Response.json(data, {status,headers:{'Cache-Control':'no-store'}});
}
export function normalize(raw) {
  if (typeof raw!=='string') return '';
  const code = raw.trim().toUpperCase();
  return code.length<=20 ? code : '';
}
export async function getUsesLeft(env, code) {
  if (!code) return null;
  const value=await env.CODES.get('code:'+code);
  if (value===null) return null;
  const count=Number(value);
  return Number.isSafeInteger(count) && count>=0 ? count : 0;
}
export function rejected(count) {
  if (count===null) return json({ok:false,error:'兑换码不存在，请核对后重试'},404);
  if (count<=0) return json({ok:false,error:'该兑换码已用完次数'},403);
  return null;
}

// 兑换码存储（Cloudflare KV，随 Pages 一起绑定，无需第三方账号）
export async function getUsesLeft(env, code) {
  const v = await env.CODES.get(`code:${code}`);
  return v == null ? null : parseInt(v, 10);
}

export async function consume(env, code) {
  const cur = await getUsesLeft(env, code);
  if (cur == null) return null;
  if (cur <= 0) return -1;
  const after = cur - 1;
  await env.CODES.put(`code:${code}`, String(after));
  return after;
}

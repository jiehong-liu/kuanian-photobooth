// Cloudflare Pages Function: /api/redeem
import { getUsesLeft } from "../lib/store.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const code = (body.code || "").trim().toUpperCase();
    const usesLeft = await getUsesLeft(env, code);
    if (usesLeft == null) return json({ ok: false, error: "兑换码不存在，请核对后重试" }, 404);
    if (usesLeft <= 0) return json({ ok: false, error: "该兑换码已用完次数" }, 403);
    return json({ ok: true, usesLeft });
  } catch (e) {
    return json({ ok: false, error: "请求异常：" + e.message }, 400);
  }
}

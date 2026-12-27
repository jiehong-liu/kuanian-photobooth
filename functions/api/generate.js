// Cloudflare Pages Function: /api/generate
import { calcStampYear, callVolcGenerate } from "../lib/core.js";
import { consume } from "../lib/store.js";

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const { image, style, birthA, birthB } = body;
    const code = (body.code || "").trim().toUpperCase();
    if (!image || typeof image !== "string") return json({ ok: false, error: "缺少图片" }, 400);

    const stampYear = calcStampYear(birthA, birthB);
    if (!stampYear) return json({ ok: false, error: "出生年份无效（支持 1950-2021）" }, 400);

    const after = await consume(env, code);
    if (after == null) return json({ ok: false, error: "兑换码不存在" }, 404);
    if (after < 0) return json({ ok: false, error: "该兑换码已用完次数" }, 403);

    let resultImage, mock;
    if (env.VOLC_API_KEY) {
      resultImage = await callVolcGenerate(image, style, stampYear, 6, env);
      mock = false;
    } else {
      resultImage = image;
      mock = true;
    }
    return json({ ok: true, image: resultImage, mock, usesLeft: after, stampYear });
  } catch (e) {
    return json({ ok: false, error: `生成失败：${e.message}` }, 500);
  }
}

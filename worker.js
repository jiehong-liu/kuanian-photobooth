// 跨年照相馆 —— Cloudflare Workers 主入口（含静态资源 + API）
function buildPrompt(style, year, age) {
  const stamp = `${year} 01 01`;
  const prompts = {
    studio90: `把这张双人合照变成两人${age}岁左右童年时期在90年代老式照相馆里拍的合影，红色幕布背景，穿着${year}年代风格的童装，胶片质感，老照片颗粒感，右下角有橙色日期戳'${stamp}'，温馨怀旧，保持两人面部特征可辨认`,
    film: `把这张双人合照变成两人${age}岁左右童年时期的胶片风合影，户外老街背景，穿着复古童装，柯达胶片色调，柔和光晕，老照片质感，照片拍摄于${year}年，保持两人面部特征可辨认`,
    datoutie: `把这张双人合照变成两人${age}岁左右童年时期的大头贴风格合影，可爱贴纸边框，高饱和度，Y2K风格，照片拍摄于${year}年，保持两人面部特征可辨认`,
  };
  return prompts[style] || prompts.studio90;
}

function calcStampYear(birthA, birthB) {
  const a = parseInt(birthA, 10), b = parseInt(birthB, 10);
  if (!a || !b || a < 1950 || b < 1950 || a > 2021 || b > 2021) return null;
  return Math.max(a, b) + 6;
}

async function callVolcGenerate(imageB64, style, year, age, env) {
  const apiKey = env.VOLC_API_KEY || "";
  const model = env.VOLC_MODEL || "doubao-seededit-3-0-i2i-250628";
  const body = {
    model,
    prompt: buildPrompt(style, year, age),
    image: imageB64.startsWith("data:") ? imageB64 : `data:image/jpeg;base64,${imageB64}`,
    response_format: "b64_json",
    size: "1024x1024",
    watermark: false,
  };
  const resp = await fetch("https://ark.cn-beijing.volces.com/api/v3/images/generations", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`Volc API ${resp.status}: ${(await resp.text()).slice(0, 300)}`);
  const data = await resp.json();
  const b64 = data.data && data.data[0] && (data.data[0].b64_json || "");
  if (!b64) throw new Error("Volc API 未返回图片");
  return `data:image/jpeg;base64,${b64}`;
}

async function getUsesLeft(env, code) {
  const v = await env.CODES.get(`code:${code}`);
  return v == null ? null : parseInt(v, 10);
}

async function consume(env, code) {
  const cur = await getUsesLeft(env, code);
  if (cur == null) return null;
  if (cur <= 0) return -1;
  const after = cur - 1;
  await env.CODES.put(`code:${code}`, String(after));
  return after;
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json; charset=utf-8" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/redeem" && request.method === "POST") {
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

    if (url.pathname === "/api/generate" && request.method === "POST") {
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
        return json({ ok: false, error: "生成失败：" + e.message }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};

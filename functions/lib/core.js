// Cloudflare Pages Functions 核心逻辑（纯 fetch，无 Node fs）
export function buildPrompt(style, year, age) {
  const stamp = `${year} 01 01`;
  const prompts = {
    studio90: `把这张双人合照变成两人${age}岁左右童年时期在90年代老式照相馆里拍的合影，红色幕布背景，穿着${year}年代风格的童装，胶片质感，老照片颗粒感，右下角有橙色日期戳'${stamp}'，温馨怀旧，保持两人面部特征可辨认`,
    film: `把这张双人合照变成两人${age}岁左右童年时期的胶片风合影，户外老街背景，穿着复古童装，柯达胶片色调，柔和光晕，老照片质感，照片拍摄于${year}年，保持两人面部特征可辨认`,
    datoutie: `把这张双人合照变成两人${age}岁左右童年时期的大头贴风格合影，可爱贴纸边框，高饱和度，Y2K风格，照片拍摄于${year}年，保持两人面部特征可辨认`,
  };
  return prompts[style] || prompts.studio90;
}

export function calcStampYear(birthA, birthB) {
  const a = parseInt(birthA, 10), b = parseInt(birthB, 10);
  if (!a || !b || a < 1950 || b < 1950 || a > 2021 || b > 2021) return null;
  return Math.max(a, b) + 6;
}

export async function callVolcGenerate(imageB64, style, year, age, env) {
  const apiKey = env.VOLC_API_KEY || "";
  const model = env.VOLC_MODEL || "doubao-seededit-3-0-i2i-250628";
  const prompt = buildPrompt(style, year, age);
  const body = {
    model,
    prompt,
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
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Volc API ${resp.status}: ${text.slice(0, 300)}`);
  }
  const data = await resp.json();
  const b64 = data.data && data.data[0] && (data.data[0].b64_json || "");
  if (!b64) throw new Error("Volc API 未返回图片");
  return `data:image/jpeg;base64,${b64}`;
}

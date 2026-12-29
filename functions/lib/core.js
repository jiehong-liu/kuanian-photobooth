import {portraitPrompt,dimensions,frameHints,refinesSchoolPhoto} from './portrait.js';
// No dates, names, private messages or voucher numbers in the model request.
const models = new Map([
  ['four','doubao-seedream-4-0-20260415'],
  ['standard','doubao-seedream-5-5-261028'],
  ['flash','doubao-seedream-5-0-flash-260915']
]);
const scenes = new Map([
  ['school','school'],
  ['same','保持与原图相同的环境、季节、颜色、光源和取景，像同一秒回到了童年'],
  ['studio90','老式照相馆，暗红色幕布，暖色闪光灯，细腻的胶片颗粒'],
  ['film','冬天傍晚的老街小卖部，暖灯和细雪，家庭相册胶片质感'],
  ['datoutie','千禧年风格大头贴，彩色贴纸只点缀边角，不遮挡脸部']
]);

export function buildPrompt(style,frame={},reason="") {
  if (!scenes.has(style)) throw Error('未知风格');
  return portraitPrompt(style==='same'?'same':scenes.get(style),frame,reason);
}
export function calcStampYear(birthA,birthB) {
  if (![birthA,birthB].every(x=>/^\d{4}$/.test(String(x)) && x>=1950 && x<=new Date().getUTCFullYear()-18)) return null;
  return Math.max(Number(birthA),Number(birthB))+6;
}

// Only the explicitly launched loopback process has this capability.
// Adding a key to the global Worker cannot activate photo processing.
export function trialEnabled(request,env) {
  const url=new URL(request.url);
  return url.protocol==='http:' && url.hostname==='127.0.0.1' &&
    typeof env.arkTrial?.generate==='function';
}
// Enable a checked version of this one model only. No fallback providers or paid variants.
const isFour=id=>typeof id==='string' && /^doubao-seedream-4-0-(?:20)?[0-9]{6}$/.test(id);
export async function discoverFour(key) {
  const res=await fetch('https://ark.cn-beijing.volces.com/api/v3/models',{
    method:'GET',headers:{Authorization:'Bearer '+key},redirect:'error',signal:AbortSignal.timeout(15000)
  });
  if(!res.ok)throw Error('列表接口状态 '+res.status);
  const {data}=await res.json();
  if(!Array.isArray(data))return [];
  return [...new Set(data.map(item=>item.id).filter(isFour))];
}
export function createArkTrial(key, mode='quota', fourId=models.get('four'), options={}) {
  if(!isFour(fourId))throw Error('此版本不在试拍范围内。');
  if (!key || /\s/.test(key)) throw Error('请输入有效的方舟密钥。');
  const unused=new Set(mode==='compare'?['standard','flash']:['four']);
  const retake=mode==='quota'&&options.oneRetake===true;
  let correction=null;
  return {
    canCorrect:()=>!!correction,
    available:()=>[...unused],
    async generate(variant,image,style,hints={},reason='',voucher='',stampYear=0) {
      const dim=dimensions(image);
      if(!dim)throw Error('无法读取合照');
      const again=!!reason;
      const frame=variant==='four'?{...frameHints(dim,hints),stampYear}:{};
      const prompt=buildPrompt(style,again?correction?.frame:frame,reason);
      // Bind the optional edit to the first result without storing either photo.
      const digest=src=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(voucher+'|'+src));
      const hash=retake?await digest(image):null;
      if (again){
        const expected=refinesSchoolPhoto(style,reason)?correction?.childHash:correction?.hash;
        if(!correction||variant!=='four'||correction.style!==style||
          (style==='school'&&Math.floor(correction.frame.stampYear/10)!==Math.floor(stampYear/10))||
          !expected||!new Uint8Array(expected).every((n,i)=>n===new Uint8Array(hash)[i]))throw Error('请使用同一张照片和原风格重拍');
        correction=null;
      }
      const model=variant==='four'?fourId:models.get(variant);
      // Count a request before sending. Losing the response never triggers a retry.
      if (!model||(!again&&!unused.delete(variant))) throw Error('本次测试无法再用该模型。');
      const photo=await requestImage(key,variant,model,prompt,image);
      if (retake && !again) correction={style,hash,frame,childHash:style==='school'?await digest(photo):null};
      return photo;
    }
  };
}

// The mainland server accepts only the pinned 4.0 model. Never read an endpoint,
// model, prompt or API credential from the visitor's JSON.
export async function generateFour(key,style,frame,reason,image){
  return requestImage(key,'four',models.get('four'),buildPrompt(style,frame,reason),image);
}
async function requestImage(key,variant,model,prompt,image){
  const resp=await fetch('https://ark.cn-beijing.volces.com/api/v3/images/generations',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
    body:JSON.stringify({model,prompt,image,size:'1536x1024',response_format:'b64_json',
      ...(variant==='four'?{sequential_image_generation:'disabled'}:{output_format:'jpeg'}),watermark:true})
  });
  if (!resp.ok) {
    const details=await resp.json().catch(()=>null);
    const errorCode=details?.error?.code;
    const reason=typeof errorCode==='string'&&/^[a-zA-Z.]{2,64}$/.test(errorCode)?errorCode:'Other';
    console.warn('方舟请求未成功',resp.status,reason);
    const error=Error('图片服务暂不可用');
    error.reason=reason;
    throw error;
  }
  const {data}=await resp.json();
  const b64=data?.[0]?.b64_json;
  if (!Array.isArray(data)||data.length!==1||typeof b64!=='string'||b64.length<64||b64.length>16000000||
      !b64.startsWith('/9j/')||b64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw Error('没有返回预期图片');
  const photo='data:image/jpeg;base64,'+b64;
  const out=dimensions(photo);
  if (!out || (variant==='four' && (out.w!==1536 || out.h!==1024)) || photo===image)
    throw Error('出图与请求不符');
  return photo;
}

import {dimensions,reasons} from './portrait.js';
import {calcStampYear} from './core.js';
import {json} from './store.js';

export function validateShot(body,image) {
  const {style,variant,birthA,birthB}=body;
  if ((style==='school'&&variant!=='four') || !['school','same','studio90','film','datoutie'].includes(style)||!['four','standard','flash'].includes(variant)) return json({ok:false,error:'请检查兑换码、模型和照片风格。'},400);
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
  return {stampYear,reason,dim:d};
}

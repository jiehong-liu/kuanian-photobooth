'use strict';
const PORTRAIT=(()=>{
 function measure(pixels,w,h,raw){
  if(!Array.isArray(raw))return {status:'manual',text:'当前设备未完成面部检查。请确认只有两位成年人，五官清楚，头顶完整。',hints:{}};
  const boxes=raw.filter(b=>b.w>0&&b.h>0).sort((a,b)=>a.x-b.x);
  if(boxes.length!==2)return {status:'stop',text:boxes.length>2?'画面里可能有多个人，请换一张只有你们俩的合照。':'没能看清两张脸，换一张双人半身近照，尽量露出眉眼。'};
  if(boxes.some(b=>b.w<.105||b.h<.125||b.w*w<50))
    return {status:'stop',text:'人脸在照片里太小，切换时看不清变化。请换一张更近的合照。'};
  const light=boxes.map(b=>{
   let sum=0,count=0;
   for(let y=Math.max(0,Math.floor((b.y+.2*b.h)*h));y<Math.min(h,(b.y+.8*b.h)*h);y+=3)
    for(let x=Math.max(0,Math.floor((b.x+.2*b.w)*w));x<Math.min(w,(b.x+.8*b.w)*w);x+=3){
      const i=3*(y*w+x);sum+=(pixels[i]*.299+pixels[i+1]*.587+pixels[i+2]*.114);count++
    }
   return count?sum/count:0
  });
  if(light.some(x=>x<22||x>248))return {status:'stop',text:'有一张脸太暗或太亮，请换一张能清楚看见眉眼的合照。'};
  const hints={dim:Math.min(...light)<89,close:boxes.some(b=>b.h>.4||b.y<.1)};
  const risk=boxes.some(b=>b.y<.09||b.x<.025||b.x+b.w>.975||b.y+b.h>.97);
  const note=risk?'有张脸靠近边缘，请确认头顶和下巴都在画面里。':
    Math.max(w,h)<600?'这张图分辨率偏低，用原图效果更好。':
    hints.dim?'有一张脸偏暗，请确认眉眼和笑容清楚。':'';
  return {status:note?'check':'ok',text:note||'看清了两张脸。请再确认两人都在画面里。',boxes,hints};
 }
 function verdict(before,after){
  if(after.status==='stop')return '童年照里的两张脸没有都看清，建议先核对人数和五官。';
  if(!before?.boxes||!after?.boxes)return '请核对两人的位置、表情和手势，设备没有完成自动比对。';
  const [l,r]=after.boxes;
  const slip=after.boxes.some((b,i)=>{
    const a=before.boxes[i];
    return Math.abs(a.y+a.h*.5-b.y-b.h*.5)>.24 || Math.abs(a.x+a.w*.5-b.x-b.w*.5)>.27;
  });
  if(slip||r.x+r.w*.5-l.x-l.w*.5<.12)return '两张照片的人物位置变化较大，请先检查站位和手势。';
  if(after.status==='check')return after.text;
  return '两张脸都在画面内。先看看两个人的脸都像小朋友吗？再看看笑起来像不像你们。';
 }
 function frameOk(analysis,asset){
   if(!analysis?.boxes||!(asset.zoom>1))return true;
   const size=1/asset.zoom, x=(asset.cx??.5)*(1-size),y=(asset.cy??.5)*(1-size);
   return analysis.boxes.every(b=>b.x>=x-.01&&b.x+b.w<=x+size+.01&&b.y>=y-.01&&b.y+b.h<=y+size+.01);
 }
 // Compare the two faces at similar scale without changing the photo used in the movie.
 function faceWindow(b,w,h){
   if(!b||!Number.isFinite(w+h+b.x+b.y+b.w+b.h)||Math.min(b.w,b.h,w,h)<=0)return null;
   const side=Math.min(w,h,Math.max(w*b.w,h*b.h)*1.44);
   const x=Math.max(0,Math.min(w-side,(b.x+b.w/2)*w-side/2));
   const y=Math.max(0,Math.min(h-side,(b.y+b.h*.44)*h-side/2));
   return [x,y,side,side];
 }
 async function check(image){
  let worker,timer;
  try{
    const k=Math.min(1,768/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    const w=canvas.width=Math.max(1,Math.round(k*image.naturalWidth));
    const h=canvas.height=Math.max(1,Math.round(k*image.naturalHeight));
    if(Math.min(image.naturalWidth,image.naturalHeight)<240||Math.max(w/h,h/w)>3.5)
      return {status:'stop',text:'照片尺寸不合适，请换一张清晰的双人近照。'};
    const g=canvas.getContext('2d');g.drawImage(image,0,0,w,h);
    const data=g.getImageData(0,0,w,h).data,pixels=new Uint8Array(w*h*3);
    for(let i=0,j=0;i<data.length;i+=4){pixels[j++]=data[i];pixels[j++]=data[i+1];pixels[j++]=data[i+2]}
    const boxes=await new Promise(resolve=>{
      worker=new Worker('portrait-worker.js');
      timer=setTimeout(()=>resolve(null),12000);
      worker.onerror=()=>resolve(null);
      worker.onmessage=e=>resolve(e.data.boxes);
      worker.postMessage({pixels,w,h});
    });
    return measure(pixels,w,h,boxes);
  }catch{return measure(null,0,0,null)}
  finally{clearTimeout(timer);worker?.terminate()}
 }
 return {measure,verdict,frameOk,faceWindow,check};
})();

'use strict';
// Only load the small detector, not any biometric matching or attribute models.
// All assets are served from the app's origin. No image leaves this worker.
importScripts('portrait-engine.js');
async function start(){
 const {tf}=faceapi;
 if(!tf.env().platform)tf.env().setPlatform('worker',{
   now:()=>performance.now(),encode:s=>new TextEncoder().encode(s),
   decode:b=>new TextDecoder().decode(b),isTypedArray:x=>ArrayBuffer.isView(x)
 });
 // This dependency checks DOM types even when processing only tensors.
 class NoDOM {}
 faceapi.env.setEnv({Canvas:NoDOM,CanvasRenderingContext2D:NoDOM,Image:NoDOM,ImageData:NoDOM,
   Video:NoDOM,VideoFrame:NoDOM,ImageBitmap:NoDOM});
 await tf.setBackend('cpu');
 const [manifest,blob]=await Promise.all(['finder.json','finder.bin'].map(file=>fetch(file,{mode:'same-origin',redirect:'error'})));
 if(!manifest.ok||!blob.ok)throw Error('detector');
 const weights=tf.io.decodeWeights(await blob.arrayBuffer(),(await manifest.json())[0].weights);
 const net=faceapi.nets.tinyFaceDetector;
 net.loadFromWeightMap(weights);
 return net;
}
let ready;
self.onmessage=async({data:{w,h,pixels}})=>{
 let image;
 try{
   const net=await (ready??=start());
   image=faceapi.tf.tensor3d(pixels,[h,w,3],'int32');
   const locate=inputSize=>net.locateFaces(image,{inputSize,scoreThreshold:.32});
   let boxes=await locate(320);
   if(boxes.length<2)boxes=await locate(416);
   postMessage({boxes:boxes.map(({box:b})=>({x:b.x/w,y:b.y/h,w:b.width/w,h:b.height/h}))});
 }catch{postMessage({error:true})}
 finally{image?.dispose()}
};

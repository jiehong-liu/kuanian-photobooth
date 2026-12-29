'use strict';
const MEDIA=(()=>{
const enc=new TextEncoder(),text=s=>enc.encode(s),B=(...x)=>new Uint8Array(x),Z=n=>new Uint8Array(n),I=(...a)=>B(...a.flatMap(n=>[n>>>24,n>>>16,n>>>8,n])),H=(...a)=>B(...a.flatMap(n=>[n>>>8,n]));
function join(...a){const out=Z(a.reduce((k,b)=>k+b.length,0));let n=0;for(let b of a){out.set(b,n);n+=b.length}return out}
const box=(s,...b)=>join(I(8+b.reduce((a,c)=>a+c.length,0)),typeof s==='string'?text(s):s,...b),full=(name,...a)=>box(name,I(0),...a);
const descr=(k,...args)=>{let buf=join(...args);return join(B(k,buf.length),buf)};
const mat=I(65536,0,0,0,65536,0,0,0,1073741824),prefix=join(Z(6),H(1));
function aac(raw){
 const a=[],d=new DataView(raw);let offset=0;
 while(offset<raw.byteLength){const len=d.getUint16(offset);offset+=2;if(!len||offset+len>raw.byteLength)throw Error('音轨读取失败');a.push(new Uint8Array(raw,offset,len));offset+=len}
 return a
}
function mux(n,video,key,desc,audio){
 const ac=audio===null?[]:aac(audio);if(video.length!==n*24||(audio!==null&&ac.length*1024!==n*48000)||!desc||key[0]!==1)throw Error('视频编码中断');
 const t=n*1000, ftyp=box('ftyp',text('isom'),I(512),text('isomiso2avc1mp41'));
 const mvhd=full('mvhd',I(0,0,1000,t,65536),H(256,0),Z(8),mat,Z(24),I(3));
 const avc=box('avc1',prefix,Z(16),H(720,1280),I(72*65536,72*65536,0),H(1),Z(32),H(24,65535),box('avcC',desc));
 const esds=full('esds',descr(3,H(2),B(0),descr(4,B(64,21,0,8,0),I(196000,144000),descr(5,B(17,144))),descr(6,B(2))));
 const aud=box('mp4a',prefix,Z(8),H(2,16,0,0),I(48000*65536),esds);
 const dinf=box('dinf',full('dref',I(1),box('url ',I(1))));
 const offsets=[[],[]],chunks=[];let vi=0,ai=0,size=0;
 while(vi<video.length||ai<ac.length){
  const v=ai>=ac.length||(vi<video.length&&vi*2000<=ai*1024);
  const buf=v?video[vi++]:ac[ai++];offsets[v?0:1].push(size);chunks.push(buf);size+=buf.byteLength
 }
 function track(v,offset){
 const data=v?video:ac,k=data.length;
 const tk=box('tkhd',I(7,0,0,v?1:2,0,t,0,0),H(0,0,v?0:256,0),mat,I(v?720*65536:0,v?1280*65536:0));
 const md=full('mdhd',I(0,0,48000,n*48000),H(0x55c4,0));
 const hd=full('hdlr',I(0),text(v?'vide':'soun'),Z(12),text(v?'Video':'Audio'),B(0));
 const hm=v?box('vmhd',I(1),Z(8)):full('smhd',Z(4));
 const tables=box('stbl',full('stsd',I(1),v?avc:aud),full('stts',I(1,k,v?2000:1024)),v?full('stss',I(key.length,...key)):Z(0),full('stsc',I(1,1,1,1)),full('stsz',I(0,k,...data.map(x=>x.length))),full('stco',I(k,...offsets[v?0:1].map(x=>x+offset))));
 return box('trak',tk,box('mdia',md,hd,box('minf',hm,dinf,tables)))
 }
 const info=text(JSON.stringify({AIGC:{Label:'1',ContentProducer:'小快灵·跨年照相馆',ProduceID:'NY27-'+Date.now().toString(36),ReservedCode1:'',ContentPropagator:'',PropagateID:'',ReservedCode2:''}}));
 const tags=box('udta',full('meta',full('hdlr',I(0),text('mdirappl'),Z(9)),box('ilst',box(B(169,99,109,116),box('data',I(1,0),info)))));
 const moov=o=>box('moov',mvhd,track(true,o),ac.length?track(false,o):Z(0),tags);
 const meta=moov(ftyp.length+moov(0).length+8);
 return new Blob([ftyp,meta,I(8+size),text('mdat'),...chunks],{type:'video/mp4'})
}
function surface(){const c=document.createElement('canvas');c.width=720;c.height=1280;return c}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function fast(n,data,raw,onProgress){
 if(!window.VideoEncoder||!window.VideoFrame)throw Error('浏览器缺少硬件编码接口');
 const c=surface(),g=c.getContext('2d',{alpha:false}),chunks=[],keys=[];let desc,err;
 const cfg={codec:'avc1.42001f',width:720,height:1280,bitrate:3500000,framerate:24,hardwareAcceleration:'prefer-software',latencyMode:'realtime',avc:{format:'avc'}};
 if(!(await VideoEncoder.isConfigSupported(cfg)).supported){
  delete cfg.hardwareAcceleration;
  if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error('H264 编码不可用');
 }
 const encoder=new VideoEncoder({output(chunk,meta){
 if(meta?.decoderConfig?.description)desc=new Uint8Array(meta.decoderConfig.description).slice();
 if(chunk.type==='key')keys.push(chunks.length+1);
 if(chunks.length&&Math.abs(chunk.timestamp-Math.round(chunks.length*1e6/24))>50)err=Error('编码时间戳不连续');
 const buf=Z(chunk.byteLength);chunk.copyTo(buf);chunks.push(buf)
 },error:e=>err=e});
 try{
 encoder.configure(cfg);
 for(let i=0;i<n*24;i++){
 if(err)throw err;
 MOVIE.frame(g,data,n,i/24);
 const vf=new VideoFrame(c,{timestamp:Math.round(i*1e6/24),duration:Math.round((i+1)*1e6/24)-Math.round(i*1e6/24)});
 try{encoder.encode(vf,{keyFrame:i%48===0||i===Math.round(MOVIE.revealAt(n)*24)})}finally{vf.close()}
 if(i%6===0){onProgress(i/(n*24));await wait(0)}
 for(let j=0;encoder.encodeQueueSize>20;j++){if(err||j>400)throw err||Error('等待编码超时');await wait(10)}
 }
 await encoder.flush();if(err)throw err;return mux(n,chunks,keys,desc,raw)
 }finally{if(encoder.state!=='closed')encoder.close()}
}
async function record(n,data,ctx,buf,progress){
 const silent=buf===null;
 if(!window.MediaRecorder||(!silent&&(!ctx||ctx.state!=='running')))throw Error('请用最新版 Chrome 导出，或先保存双联照。');
 const candidates=silent?['video/mp4;codecs=avc1.42001f','video/mp4','video/webm;codecs=vp8','video/webm']:['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];
 const type=candidates.find(t=>MediaRecorder.isTypeSupported(t));
 if(!type)throw Error('当前浏览器不支持导出，请用最新版 Chrome。');
 const c=surface(),g=c.getContext('2d',{alpha:false}),chunks=[],stream=c.captureStream(24);
 const snd=silent?null:ctx.createBufferSource(),clock=()=>silent?performance.now()/1000:ctx.currentTime;
 if(snd){
  const d=ctx.createMediaStreamDestination();snd.buffer=buf;snd.connect(d);
  stream.addTrack(d.stream.getAudioTracks()[0])
 }
 MOVIE.frame(g,data,n,0);
 const rec=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3500000});
 return await new Promise((resolve,reject)=>{
 let req,failed=false,begin;
 function release(){cancelAnimationFrame(req);stream.getTracks().forEach(t=>t.stop());if(snd){try{snd.stop()}catch{}snd.disconnect()}document.removeEventListener('visibilitychange',visibility)}
 function visibility(){if(document.hidden){failed=true;if(rec.state!=='inactive')rec.stop()}}
 document.addEventListener('visibilitychange',visibility);
 rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
 rec.onerror=()=>{release();reject(Error('录制失败，请换用 Chrome 导出。'))};
 rec.onstop=()=>{release();if(!chunks.length||failed)reject(Error('录制中断，请保持页面在前台并重试。'));else resolve(new Blob(chunks,{type:type.split(';')[0]}))};
 const tick=()=>{const t=clock()-begin;MOVIE.frame(g,data,n,t);progress(t/n);if(t>=n){if(rec.state!=='inactive')rec.stop()}else req=requestAnimationFrame(tick)};
 rec.start();begin=clock();if(snd)snd.start();tick()
 })
}
return{fast,record,mux,aac}
})();

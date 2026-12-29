// Run from this directory with node test_render.cjs, no browser or network needed.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ctx=vm.createContext({TextEncoder,Blob,Uint8Array,DataView});
const load=(s,ex)=>vm.runInContext(fs.readFileSync('public/'+s+'.js','utf8')+'\n;'+ex,ctx);
const movie=load('film','MOVIE');
const media=load('mp4','MEDIA');
const types=[[900,1350],[1536,1024],[1080,1920],[800,800],[2200,650],[240,900]];
const draw=({width,height},sx,sy,sw,sh,x,y,w,h)=>{
 assert.deepEqual([sx,sy,sw,sh],[0,0,width,height]);
 assert(Math.abs(w/h-width/height)<1e-5);
 assert(x>=0&&x+w<=720&&y>=0&&y+h<=1280)
};
for(const [width,height] of types)for(const [tw,th] of types){
 const data={now:{image:{width,height}},then:{image:{width:tw,height:th}},name:'test',wish:'test'};
 const g=new Proxy({canvas:{width:720,height:1280},drawImage:draw,createRadialGradient(){return{addColorStop(){}}}},{get:(obj,k)=>k in obj?obj[k]:()=>{}});
 for(const n of [16])for(const t of [0,2,3,4.5,5.75,6.01,7.9,10,11,14,15.9])if(t<n)movie.frame(g,data,n,t);
 movie.poster(g,data);
 for(const zoom of [1,1.3,3])for(const cx of [0,.5,1]){
  const [x,y,w,h]=movie.sourceRect({...data.now,zoom,cx,cy:1-cx});
  assert(x>=0&&y>=0&&x+w<=width+.00001&&y+h<=height+.00001);
 }
}
for(const n of [16])for(const id of ['snow']){
 const raw=new Uint8Array(fs.readFileSync('public/'+id+n+'.bin')).buffer;
 const pcm=fs.readFileSync('public/'+id+n+'.pcm');
 assert.equal(pcm.length,n*24000*2);assert(pcm.some(v=>v!==0));
 assert.equal(media.aac(raw).length,n*48000/1024)
}
for (const n of [16]) {
 const d=movie.revealAt(n);
 assert.equal(d,6);
 for (const dt of [-1/24,0,1/24,.55]){
  let seen=[];
  const ctx=new Proxy({globalAlpha:1,canvas:{width:720,height:1280},drawImage(img){seen.push(img.id)},createRadialGradient(){return{addColorStop(){}}}},{get:(o,k)=>k in o?o[k]:()=>{}});
  movie.frame(ctx,{now:{image:{width:900,height:600,id:'now'}},then:{image:{width:900,height:600,id:'then'}},name:'',wish:''},n,d+dt);
  assert.deepEqual(seen,[dt<0?'now':'then']);
 }
 for (const track of ['snow']) {
  const pcm=fs.readFileSync('public/'+track+n+'.pcm');
  function energy(t){let e=0;for(let i=Math.round(t*24000);i<Math.round((t+.1)*24000);i++) e+=pcm.readInt16LE(2*i)**2;return e}
  assert(energy(d)>energy(d-.19)*2);
 }
}
console.log('PASS 36 pairs • 16 s + poster • full input rectangles • snow16 cue at 6s');

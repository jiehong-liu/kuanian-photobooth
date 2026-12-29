'use strict';
const MOVIE=(()=>{
const cream='#fff0d3',gold='#ffca83',ink='#4c1216',paper='#fff4df';
function ease(v){v=Math.min(1,Math.max(0,v));return v*v*(3-2*v)}
// Frame the photograph, never crop to an unrelated template. The thumbnail,
// the manual viewfinder, all video shots and the poster share these coordinates.
function sourceRect(asset){
 const i=asset.image,w=i.naturalWidth||i.width,h=i.naturalHeight||i.height;
 const z=Math.min(3,Math.max(1,asset.zoom||1)),sw=w/z,sh=h/z;
 const bound=t=>Math.max(0,Math.min(1,t??.5));
 return [(w-sw)*bound(asset.cx),(h-sh)*bound(asset.cy),sw,sh]
}
function ratio(asset){const [,,w,h]=sourceRect(asset);return w/h}
function fit(asset,x,y,w,h){
 const a=ratio(asset),width=Math.min(w,h*a),height=width/a;
 return [x+(w-width)/2,y+(h-height)/2,width,height]
}
function photo(g,asset,x,y,w,h){
 g.drawImage(asset.image,...sourceRect(asset),x,y,w,h);
 if(asset.stamp){
  g.save();const size=Math.min(w*.042,h*.092,24);
  g.font='600 '+size+'px ui-monospace,Menlo,monospace';g.fillStyle='#ffb679';
  g.shadowColor='#481514';g.shadowBlur=3;g.shadowOffsetY=1;
  g.textAlign='left';g.textBaseline='bottom';
  g.fillText(asset.stamp,x+size*.56,y+h-size*.48,w*.59);g.restore()
 }
}
function thumbnail(g,p){
 g.clearRect(0,0,g.canvas.width,g.canvas.height);
 photo(g,p,...fit(p,0,0,g.canvas.width,g.canvas.height))
}
function label(g,s,x,y,z,c=cream,mono=false,mw=640){
 g.font=(mono?'500 ':'700 ')+z+'px '+(mono?'ui-monospace,Menlo,monospace':'"Songti SC","STSong","Noto Serif CJK SC","SimSun",serif');
 g.textAlign='center';g.textBaseline='middle';g.fillStyle=c;g.fillText(s,x,y,mw)
}
function star(g,x,y,r,c){
 g.beginPath();g.fillStyle=c;
 for(let i=0;i<8;i++){const a=Math.PI/4*i,R=i%2?.245*r:r;g.lineTo(x+R*Math.cos(a),y+R*1.2*Math.sin(a))}g.closePath();g.fill()
}
function disc(g,x,y,r,c){g.beginPath();g.fillStyle=c;g.arc(x,y,r,0,2*Math.PI);g.fill()}
function back(g,t,d){
 const grad=g.createRadialGradient(355,524,50,355,560,874);
 grad.addColorStop(0,'#a92525');grad.addColorStop(.62,'#6e1217');grad.addColorStop(1,'#32090f');g.fillStyle=grad;g.fillRect(0,0,720,1280);
 for(let i=0;i<88;i++){
 const x=26+(i*9823.39)%666+7*Math.cos(t*.9+i),y=28+((i*3417.8+t*(9+i%7))%1210);
 let z=Math.sin(i*.89+t*1.67)**2;g.globalAlpha=.22+.51*z;
 if(i%6===0)star(g,x,y,2.5+z*2,gold);else disc(g,x,y,1+.7*z,gold)}
 for(let k=0;k<7;k++){
 const a=t-d-k*1.44;if(a<0||a>2.4)continue;
 for(let j=0;j<48;j++){const angle=j*2.4+k*.53,speed=(.58+.46*Math.sin(j*11.52)**2)*(176+42*(k%2));
 const r=speed*(1-Math.exp(-a*2.5)),x=(k%2?698-k*9:26+k*8)+r*Math.cos(angle),y=(k%3?1010:168)+r*Math.sin(angle)+47*a*a;
 g.globalAlpha=(1-ease((a-.24)/1.86))*(.55+.45*Math.sin(a*12+j)**2)*(x>51&&x<670&&((y>200&&y<286)||(y>935&&y<1125))?.17:1);
 if(j%4===0)star(g,x,y,4,cream);else disc(g,x,y,2.1,gold)
 }}g.globalAlpha=1
}
function printPhoto(g,p,b,angle=0,caption='',edge=13){
 const [x,y,w,h]=b,band=caption?69:0;
 const mx=x+w/2,my=y+h/2;
 g.save();g.translate(mx,my);g.rotate(angle*Math.PI/180);g.translate(-mx,-my);
 g.shadowColor='#1e080880';g.shadowBlur=20;g.shadowOffsetY=9;g.fillStyle=paper;
 g.fillRect(x-edge,y-edge,w+2*edge,h+2*edge+band);g.shadowColor='transparent';
 photo(g,p,x,y,w,h);
 if(caption){
  label(g,caption,mx,y+h+43,32,ink,false,Math.max(1,w-24));
  if(w>480)[x+48,x+w-48].forEach(l=>star(g,l,y+h+44,6,'#a82d28'))
 }
 g.restore()
}
function card(g,p,y,angle,cap){
 const center=cap?590+(y-363):561;
 const height=cap?570:478;
 const b=fit(p,46,center-height/2,628,height);
 printPhoto(g,p,b,angle,cap,14)
}
function dated(data){
 return data.stampYear&&!data.sampleOriginal?{...data.then,stamp:data.stampYear+' 01 01'}:data.then
}
function mark(data){return data.mock?'复古试做 · 原图滤镜':data.sample?'AI 生成 · 虚构样片':'AI 生成 · 童年想象'}
function paired(g,data,x,y,w,h){
 const a=dated(data),b=data.now,r1=ratio(a),r2=ratio(b);
 const space=34,edge=11;
 if(r1<.97&&r2<.97){
  // Two portraits can use the width side by side without clipping either face.
  const hh=Math.min(h*.82,(w-space)/(r1+r2)),ww=(r1+r2)*hh+space;
  const start=x+(w-ww)/2,yy=y+(h-hh)/2-24;
  printPhoto(g,a,[start,yy,r1*hh,hh],-1.2,'小时候',edge);
  printPhoto(g,b,[start+r1*hh+space,yy,r2*hh,hh],1.2,'长大后',edge);
  return
 }
 const mixed=Math.min(r1,r2)<1.06;
 const share=mixed?(r1<r2?.58:.42):Math.min(.57,Math.max(.43,r2/(r1+r2)));
 const ha=(h-space)*share,hb=h-space-ha;
 const top=fit(a,x,y,w,ha),bottom=fit(b,x,y+ha+space,w,hb);
 top[1]=y+ha-top[3];bottom[1]=y+ha+space;
 function place(p,box,caption){
  const [,,pw,ph]=box;
  if(mixed&&pw<w*.70){
   const left=x+(w-pw)*.77;
   box[0]=left;
   const cx=x+(left-x)*.5,cy=box[1]+ph/2;
   star(g,cx,cy-99,7,gold);star(g,cx,cy+99,7,gold);
   Array.from(caption).forEach((c,i)=>label(g,c,cx,cy-47+47*i,36,cream))
  }
  printPhoto(g,p,box,0,'',edge)
 }
 place(a,top,'小时候');place(b,bottom,'长大后')
}
function top(g,s){label(g,s,360,99,27,gold);g.fillStyle='#c1875d';g.fillRect(66,98,109,1);g.fillRect(545,98,109,1);[190,530].forEach(x=>star(g,x,99,6,gold))}
function split(s){
 const a=Array.from(s.trim());if(!a.length)return ['往后每年都拍一张，','拍到八十岁，好不好？'];
 if(a.length<11)return ['',s];
 const mid=Math.floor(a.length/2),cuts=a.map((ch,i)=>/[，。！、,!?？]/.test(ch)?i+1:0).filter(i=>i>=a.length-12&&i<=12&&i>1&&a.length-i>=3).sort((i,j)=>Math.abs(i-mid)-Math.abs(j-mid));
 const k=cuts[0]||mid;return [a.slice(0,k).join(''),a.slice(k).join('')]
}
function pair(g,data,t){
 const u=ease(t/.5),dy=-65*(1-u);
 g.globalAlpha=u;paired(g,data,71,169+dy,578,723);
 g.globalAlpha=1;star(g,41,170,9,gold);star(g,677,884,9,gold);
 const [a,b]=split(data.wish);
 if(a)label(g,a,360,983,49);g.globalAlpha=ease((t-(a?1:.1))/.35);label(g,b,360,a?1073:1028,52,gold);g.globalAlpha=1
}
// Film time drives both snow fields. No random state or wall clock during a seek/export.
function revealAt(){return 6}
function hash(i){
 const v=Math.sin(i*78.233+46.31)*43758.5453;
 return v-Math.floor(v)
}
const flakes=Array.from({length:440},(_,i)=>({
 x:hash(1+7*i),y:hash(2+7*i),z:hash(3+7*i),w:hash(4+7*i),
 angle:hash(5+7*i)*6.28,sway:hash(6+7*i),speed:hash(7+7*i)
}));
function glow(g,x,y,r,color,amount){
 if(amount<.002)return;
 const a=g.globalAlpha;
 g.globalAlpha=a*amount;
 const gr=g.createRadialGradient(x,y,0,x,y,r);
 gr.addColorStop(0,color);gr.addColorStop(1,color+'00');
 g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r);g.globalAlpha=a
}
// From distant flecks of ice to defocused crystals near the lens.
function snowfall(g,w,h,u,layer){
 if(u<0)return;
 const page=layer==='page',front=layer==='front';
 const scale=page?Math.max(.58,Math.min(w/850,h/780,1.25)):1;
 const count=page?Math.min(440,Math.max(140,Math.round(w*h/(4200*scale*scale)))):front?64:257;
 const intensity=ease((u+.01)/.29)*(.72+.28*Math.exp(-u*.62));
 const drift=u+.51*(1-Math.exp(-u*3));
 g.save();
 for(let i=0;i<count;i++){
  const f=flakes[front?i+258:i];
  const z=front?.67+f.z*.33:page?f.z:f.z*.74;
  const y=(f.y*(h+80)+drift*(32+148*z*z+24*f.speed)*scale)%(h+80)-40;
  const x=f.x*(w+78)-39+(Math.sin(u*(.44+f.sway*.54)+f.angle)*(12+24*z)+15*Math.sin(.85*u+f.w))*scale;
  const r=(.8+3.2*z*z+4.2*z**8)*scale;
  let opacity=intensity*(.48+.4*f.w)*(.78+.22*Math.sin(1.8*u+f.angle));
  if(!page){
   // Avoid bright flakes covering faces, titles, or the handwritten note.
   if(front&&x>93&&x<627&&y>323&&y<912)opacity*=.09;
   if(x>45&&x<675&&((y>55&&y<292)||(y>930&&y<1134)||y>1170))opacity*=.26
  }
  g.globalAlpha=opacity;
  if(z>.86){
   glow(g,x,y,r*2.9,'#fff9ef',.46);
   g.globalAlpha=opacity*.60;disc(g,x,y,r,'#fffaf5')
  }else if(i%23===0){
   star(g,x,y,r*2.3,'#fff6df')
  }else disc(g,x,y,r,i%5?'#fffdf9':'#ffd49a')
 }
 g.restore()
}
function night(g,u){
 const grad=g.createRadialGradient(358,619,64,363,588,825);
 grad.addColorStop(0,'#643e50');grad.addColorStop(.41,'#36354e');grad.addColorStop(.76,'#182a41');grad.addColorStop(1,'#0b1e33');
 g.fillStyle=grad;g.fillRect(0,0,720,1280);
 glow(g,10,820,488,'#f38568',.3);
 glow(g,700,316,400,'#91d6fa',.23);
 const rush=Math.exp(-u*2.2);
 glow(g,360,576,790,'#ffc58f',rush*.87);
 for(let i=0;i<39;i++){
  const f=flakes[i+19],x=i%2?716-f.x*130:f.x*130,y=265+f.y*660+15*Math.sin(u+f.angle);
  const r=5+f.sway**2*44;
  glow(g,x,y,r*1.7,i%3?'#ffc993':'#fff9ef',.16+.12*Math.cos(f.angle+u*1.7))
 }
 snowfall(g,720,1280,u,'back')
}
// An outward shower of warm sparks only on the downbeat.
function sparks(g,u){
 if(u<0||u>1.48)return;
 const amount=1-ease((u-.15)/1.33);
 g.save();
 for(let i=0;i<92;i++){
  const f=flakes[i],a=f.angle;
  const dist=(.66+f.y*.64)*(1-Math.exp(-3.2*u));
  const x=360+Math.cos(a)*(270+225*dist),y=562+Math.sin(a)*(195+275*dist)+u*u*87;
  if(x>100&&x<620&&y>357&&y<781)continue;
  g.globalAlpha=amount*(.4+.6*Math.sin(f.w*7+u*6)**2);
  const r=1.2+f.z**2*6;
  glow(g,x,y,r*4,'#ffc87a',.48);
  if(i%4)disc(g,x,y,r*.54,cream);else star(g,x,y,r*1.36,'#fffefa')
 }
 g.restore()
}
function captionIn(g,v,words,y,size,color){
 if(v<=0)return;
 g.save();g.globalAlpha=ease(v/.44);
 label(g,words,360,y+15*(1-ease(v/.55)),size,color);
 g.restore()
}
function revealPhoto(g,then,u){
 // Same optical center as the previous print. The frame settles and
 // the caption arrives after the eye has had time to find both faces.
 const settle=1-Math.exp(-u*3.7),breath=ease(u/4.6);
 const w=628+20*settle+8*breath;
 const b=fit(then,360-w/2,561-(478+68*settle)/2,w,478+68*settle);
 const [x,y,bw,bh]=b;
 const rot=settle*(1.45-1.15*breath);
 g.save();g.translate(360,561);g.rotate(rot*Math.PI/180);g.translate(-360,-561);
 const band=ease((u-.2)/.65);
 g.shadowColor='#0a071f99';g.shadowBlur=28;g.shadowOffsetY=13;g.fillStyle=paper;
 g.fillRect(x-14,y-14,bw+28,bh+28+band*64);g.shadowColor='transparent';
 photo(g,then,...b);
 if(band>.7){
  g.globalAlpha=ease((band-.7)/.3);
  label(g,'想象中的第一张合照',360,y+bh+42,31,ink,false,Math.max(1,bw-18));
  if(bw>490)for(const X of [x+40,x+bw-40])star(g,X,y+bh+41,6,'#a82d28')
 }
 g.restore()
}
function shutter(g,u){
 if(u<-.24||u>.52)return;
 // Peak just BEFORE the change, so the first strong note has a visible image.
 const intensity=u<0?ease((u+.24)/.22):Math.exp(-u*10.8);
 g.save();g.globalAlpha=u<0?.76*intensity:.34*intensity;
 g.fillStyle='#fff2d9';g.fillRect(0,0,720,1280);g.globalAlpha=1;
 glow(g,145+Math.min(1,Math.max(0,u+.2))*790,507,680,'#ffdbad',intensity*.47);
 g.restore()
}
function frame(g,data,n,t){
 const {now,then,name,sample}=data,d=revealAt(),u=t-d,join=11;
 g.save();g.setTransform(g.canvas.width/720,0,0,g.canvas.height/1280,0,0);g.imageSmoothingQuality='high';
 if(u<0)back(g,t,d);else night(g,u);
 if(t<3){
  top(g,'跨  年  照  相  馆');label(g,(name||'嘿')+'，看镜头。',360,240,64);
  card(g,now,363+21*(1-ease(t/.58)),-2.1,'二〇二六年的最后几秒');
  captionIn(g,t-.5,'咱俩还差一张合照。',1032,48,gold)
 }else if(u<0){
  top(g,'跨  年  照  相  馆');label(g,'别动，笑一个。',360,233,55);
  card(g,now,358,0,'');
   const s=t%1;disc(g,360,943,87,'#ba7a51');disc(g,360,943,84,ink);
   for(let i=0;i<60;i++){g.save();g.translate(360,943);g.rotate(Math.PI*i/30);g.fillStyle=i<60*s?gold:'#855347';g.fillRect(-1,-78,2,i%5===0?14:6);g.restore()}
   label(g,String(6-Math.floor(t)),360,942,90-17*ease(s/.33));label(g,'23 : 59 : '+(54+Math.floor(t)),360,1093,29,gold,true)
 }else if(t<join){
  top(g,'新  年  快  乐');
  revealPhoto(g,dated(data),u);
  captionIn(g,u+.01,'要是我们从小就认识，',221,50,cream);
  captionIn(g,u-1.24,'我就能多喜欢你好多年。',1046,48,gold)
 }else{
  top(g,'新  年  之  约');
  pair(g,data,t-join)
 }
 if(u>=0){snowfall(g,720,1280,u,'front');sparks(g,u)}
 shutter(g,u);
 label(g,mark(data),149,1203,21,'#ffe0b5');
 label(g,u<0?'2026.12.31':'2027.01.01',555,1203,22,cream,true);g.restore()
}
function poster(g,data){
 g.save();g.scale(1.5,1.5);back(g,8,6);top(g,'跨  年  照  相  馆');label(g,'要是我们从小就认识',360,195,52);
 paired(g,data,62,290,596,783);
 label(g,'新年快乐，刚当上的青梅竹马。',360,1145,36,gold);
 label(g,mark(data),360,1216,22,cream);g.restore()
}
return {frame,revealAt,snowfall,poster,split,sourceRect,fit,thumbnail}
})();

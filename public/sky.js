'use strict';
function winter(){
const canvas=document.getElementById('sky'),w=window.innerWidth,h=window.innerHeight,dpr=Math.min(2,window.devicePixelRatio||1),g=canvas.getContext('2d');
canvas.width=w*dpr;canvas.height=h*dpr;g.scale(dpr,dpr);
let seed=27;function r(){seed=seed*16807%2147483647;return seed/2147483647}
function dot(x,y,r,c){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill()}
function path(arr,c){g.beginPath();arr.forEach(([x,y],i)=>i===0?g.moveTo(x,y):g.lineTo(x,y));g.fillStyle=c;g.fill()}
const B=Math.min(1,w/745,h/720),floor=h-35*B;
for(let i=0;i<w*h/2040;i++){g.globalAlpha=.15+r()*.55;dot(r()*w,r()*h,.45+r()**3*1.7,'#fff4dc')}
for(let i=0;i<w/60;i++){
 let x=r()*w,y=r()*h*.86,l=(4+6*r())*(.52+.48*B);
 g.globalAlpha=.5+r()*.45;path([[x,y-l],[x+l*.17,y-l*.16],[x+l*.69,y],[x+l*.14,y+l*.15],[x,y+l],[x-l*.15,y+l*.13],[x-l*.7,y],[x-l*.14,y-l*.16]],'#ffda9b')
}
function firework(cx,cy,R){g.save();g.strokeStyle='#f5bb73';g.lineCap='round';for(let j=0;j<54;j++){
 const a=2.4*j,rr=R*(.54+.44*r());g.lineWidth=.6+r();g.globalAlpha=.14+.38*r();
 for(let i=0;i<3;i++){let rad=rr*(.14+i*.28+r()*.14),end=rad+rr*(.07+.12*r());
 g.beginPath();g.moveTo(cx+Math.cos(a)*rad,cy+Math.sin(a)*rad+rad**2/R*.24);g.lineTo(cx+Math.cos(a)*end,cy+Math.sin(a)*end+end**2/R*.24);g.stroke()}
 dot(cx+Math.cos(a)*rr,cy+Math.sin(a)*rr+rr**2/R*.24,1.1,'#ffc995')
}g.restore()}
g.globalAlpha=1;firework(w*.925,h*.22,165*B);firework(w*.03,h*.61,106*B);if(w>730)firework(w*.47,h*.15,69*B);
g.globalAlpha=.14;for(let i=0;i<w*h/18;i++){g.fillStyle=r()<.5?'#ebd7ba':'#000';g.fillRect(w*r(),h*r(),.65,.65)}
}
winter();window.addEventListener('resize',winter);

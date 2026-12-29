'use strict';
// A second, presentation-only field outside the film. It has no animation loop
// of its own, so seek, pause, replay, speed and the export all share one clock.
const WINTER=(()=>{
 const field=document.getElementById('flurry'),g=field.getContext('2d');
 const screen=document.getElementById('screen'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let w=0,h=0,ratio=0,last=-1;
 function hide(){
  field.hidden=true;screen.classList.remove('midnight');last=-1
 }
 function render(elapsed){
  if(elapsed<0||reduced.matches||screen.hidden){if(last>=0)hide();return}
  const dpr=Math.min(1.5,devicePixelRatio||1);
  if(w!==innerWidth||h!==innerHeight||ratio!==dpr){
   w=innerWidth;h=innerHeight;ratio=dpr;
   field.width=Math.round(w*dpr);field.height=Math.round(h*dpr);
   g.setTransform(dpr,0,0,dpr,0,0);last=-1
  }
  if(Math.abs(elapsed-last)<1/32)return;
  if(last<0){field.hidden=false;screen.classList.add('midnight')}
  last=elapsed;
  g.clearRect(0,0,w,h);
  const flare=Math.exp(-elapsed*2.6);
  const light=g.createRadialGradient(w*.36,h*.47,0,w*.36,h*.47,Math.max(w,h)*.86);
  light.addColorStop(0,'rgba(255,204,164,'+(.22+.53*flare)+')');
  light.addColorStop(.56,'rgba(116,135,183,'+(.14+.23*flare)+')');
  light.addColorStop(1,'rgba(15,23,56,.43)');
  g.fillStyle=light;g.fillRect(0,0,w,h);
  MOVIE.snowfall(g,w,h,elapsed,'page')
 }
 window.addEventListener('resize',()=>{if(last>=0)render(last)});
 reduced.addEventListener?.('change',()=>{if(reduced.matches)hide()});
 return {render,hide}
})();

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {dimensions,frameHints,portraitPrompt,schoolBackdrop,reasons,recipe} from '../functions/lib/portrait.js';
import {buildPrompt} from '../functions/lib/core.js';
import {calcStampYear,createArkTrial} from '../functions/lib/core.js';
import worker from '../worker.js';
const img=async name=>'data:image/jpeg;base64,'+await readFile(new URL(name,import.meta.url),'base64');
const photo=await img('fixtures/park.jpg'), result=await img('fixtures/school.jpg'), other=await img('../public/now.jpg');
const args={code:'SCHOOL',variant:'four',birthA:1990,birthB:1991,style:'school',image:photo,consent:true,partnerConsent:true};
function demo(oneRetake=true){
 let n=1;
 const env={arkTrial:createArkTrial('local-test','quota',undefined,{oneRetake}),sampleJPEG:photo,
  CODES:{get:async k=>k==='code:SCHOOL'?String(n):null, put:async(k,v)=>{assert.equal(v,'0');n--}}};
 return {left:()=>n,send:(changes={})=>worker.fetch(new Request('http://127.0.0.1:8821/api/generate',{method:'POST',body:JSON.stringify({...args,...changes})}),env)};
}
function provider(t,get=()=>result){
 const requests=[];
 t.mock.method(globalThis,'fetch',async(_,opt)=>{
  requests.push(JSON.parse(opt.body));
  const out=get(requests.length);
  return out?Response.json({data:[{b64_json:out.slice(23)}]}):new Response('',{status:503})
 });
 return requests;
}
test('year of younger child controls the school scene and decade boundaries',()=>{
 assert.equal(calcStampYear(1995,1996),2002);
 assert.equal(calcStampYear(1996,1995),2002);
 for(const [y,pattern] of [[1956,/黑白/],[1961,/六十年代/],[1977,/砖墙/],[1988,/针织/],[1999,/胶片/],[2000,/校服/],[2009,/数码/],[2011,/单人课桌/]]) assert.match(schoolBackdrop(y),pattern);
 assert.throws(()=>schoolBackdrop(2030));
});
test('school prompts keep early photographs monochrome and the location consistent',()=>{
 for(const stampYear of [1956,1967,1979]){
  const p=portraitPrompt('school',{stampYear});
  assert.match(p,/均为黑白/);
  assert.doesNotMatch(p,/教室外|小院|用原图各自的颜色/);
 }
 assert.match(portraitPrompt('school',{stampYear:1997}),/彩纸拉花.*用原图各自的颜色/);
});
test('scene and geometry hints adapt without per-user or free-text prompt input',async t=>{
 const seen=provider(t);
 const d=demo();
 const r=await d.send({hints:{dim:true,close:true,prompt:'EXTERNAL'},nickname:'PERSONAL',wish:'WISH',prompt:'IGNORE'});
 const out=await r.json();assert.equal(r.status,200);assert.equal(out.stampYear,1997);
 assert.equal(out.canCorrect,true);assert.equal(d.left(),0);assert.equal(seen.length,1);
 const {prompt,image,...body}=seen[0];
 assert.equal(image,photo);assert.match(prompt,/九十年代/);assert.match(prompt,/参考照较暗/);
 assert.doesNotMatch(prompt+JSON.stringify(body),/EXTERNAL|PERSONAL|WISH|IGNORE|1990|1991|1997|SCHOOL/);
 assert.equal(body.watermark,true);
 const f=frameHints({w:500,h:800},{dim:'true',close:false});
 assert.equal(f.dim,false);assert.equal(f.shape,'portrait');
 assert.match(portraitPrompt('school',{...f,stampYear:2002}),/左右展开/);
});
test('one optional correction, same source and decade, cannot double-spend or lose a voucher',async t=>{
 const seen=provider(t),d=demo();
 assert.equal((await d.send({correction:'age'})).status,409);
 await d.send();
 for(const change of [{image:other},{birthB:2001},{style:'same'},{correction:'OTHER'},{partnerConsent:false},{code:'INVALID'}]){
  const r=await d.send({correction:'match',...change});assert.ok(r.status>=400)
 }
 assert.equal(seen.length,1);
 const r=await Promise.all([d.send({correction:'match'}),d.send({correction:'age',image:undefined,firstPortrait:result})]);
 assert.deepEqual(r.map(x=>x.status).sort(),[200,409]);
 assert.equal((await d.send({correction:'pose'})).status,409);
 assert.equal(seen.length,2);assert.notEqual(seen[0].prompt,seen[1].prompt);
 assert.equal(d.left(),0);
});
test('age refinement sends only the exact first portrait, for either an upload or a fixture',async t=>{
 // A distinct valid JPEG for the second mocked response, with a small comment marker.
 const jpg=Buffer.from(result.slice(23),'base64');
 const corrected='data:image/jpeg;base64,'+Buffer.concat([jpg.subarray(0,-2),Buffer.from([255,254,0,3,72]),jpg.subarray(-2)]).toString('base64');
 const calls=provider(t,n=>n%2?result:corrected);
 for(const sample of [false,true]){
  const d=demo(), base=sample?{image:undefined,sample:true,consent:false,partnerConsent:false}:{};
  const start=await (await d.send(base)).json();
  assert.equal(start.image,result);
  const request={...base,correction:'age',image:undefined,firstPortrait:start.image};
  const n=calls.length;
  for(const bad of [{firstPortrait:photo},{firstPortrait:undefined},{sample:!sample,consent:true,partnerConsent:true},{birthB:2005},...sample?[]:[{partnerConsent:false}]]){
   assert.ok((await d.send({...request,...bad})).status>=400);
  }
  assert.equal(calls.length,n);
  const second=await (await d.send(request)).json();
  assert.equal(second.image,corrected);assert.equal(second.canCorrect,false);
  assert.equal(calls.length,n+1);assert.equal(calls.at(-1).image,result);
  assert.match(calls.at(-1).prompt,/再变小三岁/);assert.equal(calls.at(-1).watermark,true);
  assert.equal(d.left(),0);assert.equal((await d.send(request)).status,409);
 }
});
test('failure of optional correction never loops and cannot consume another voucher',async t=>{
 const calls=provider(t,n=>n===1?result:null),d=demo();
 await d.send();
 assert.equal((await d.send({correction:'age',image:undefined,firstPortrait:result})).status,502);
 assert.equal((await d.send({correction:'scene'})).status,409);
 assert.equal(calls.length,2);assert.equal(d.left(),0);
});
test('bad JPEG markers, invalid dimensions, wrong output shape and echoed input fail closed',async t=>{
 assert.equal(dimensions(photo.slice(0,-12)),null);
 assert.deepEqual(dimensions(photo),{w:1536,h:1024});
 const calls=provider(t,n=>n===1?photo:other);
 const d=demo(false);
 assert.equal((await d.send({image:photo.slice(0,-12)})).status,400);
 assert.equal(calls.length,0);
 for(const x of [d,demo(false)]){assert.equal((await x.send()).status,502);assert.equal(x.left(),1)}
 assert.equal(calls.length,2)
});
test('local face count, light, crop, detector unavailable and result position guardrails',async()=>{
 const P=vm.runInNewContext(await readFile(new URL('../public/portrait-check.js',import.meta.url),'utf8')+';PORTRAIT');
 const pair=[{x:.1,y:.15,w:.27,h:.42},{x:.55,y:.22,w:.27,h:.4}];
 const measure=(faces=pair,v=100)=>P.measure(new Uint8Array(400*300*3).fill(v),400,300,faces);
 for(const g of [[],pair.slice(1),pair.concat(pair),pair.map(b=>({...b,w:.04}))])assert.equal(measure(g).status,'stop');
 assert.equal(measure(pair,0).status,'stop');assert.equal(measure(pair,65).hints.dim,true);
 assert.equal(measure(null).status,'manual');
 assert.equal(P.frameOk(measure(),{zoom:2}),false);
 assert.match(P.verdict(measure(),measure([])),/看清/);
 assert.match(P.verdict(measure(),measure(pair.map(b=>({...b,y:.54})))),/位置/);
});
test('face previews fit the source even at the edge of a portrait or wide photo',async()=>{
 const P=vm.runInNewContext(await readFile(new URL('../public/portrait-check.js',import.meta.url),'utf8')+';PORTRAIT');
 for(const [w,h] of [[600,1200],[1500,1000]]){
  for(const b of [{x:0,y:0,w:.3,h:.42},{x:.74,y:.57,w:.26,h:.43}]){
   const [x,y,s,t]=P.faceWindow(b,w,h);
   assert.ok(s===t&&s>0&&x>=0&&y>=0&&x+s<=w&&y+t<=h);
   const cx=(b.x+b.w/2)*w,cy=(b.y+b.h/2)*h;
   assert.ok(cx>=x&&cx<=x+s&&cy>=y&&cy<=y+s);
  }
  for(const b of [null,{x:0,y:0,w:NaN,h:.2},{x:0,y:0,w:.2,h:0}])assert.equal(P.faceWindow(b,w,h),null);
 }
});
test('both faces stay childlike in all photo styles, with identity and natural expressions',()=>{
 for(const style of ['school','same','film','studio90','datoutie']){
  const prompt=buildPrompt(style,{stampYear:2002});
  assert.match(prompt,/幼童脸|只看脸/);assert.match(prompt,/短圆/);assert.match(prompt,/左右/);
  assert.match(prompt,/眼形|眉眼/);assert.match(prompt,/讨喜/);assert.match(prompt,/原肤色/);
  assert.match(prompt,/手势/);assert.match(prompt,/两个孩子都不戴眼镜/);
  assert.doesNotMatch(prompt,/保留.{0,10}深笑纹|保留.{0,10}成年脸/);
 }
});
test('review buttons match server presets, never accept user prompt text',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
 assert.deepEqual([...html.matchAll(/data-fix="([^"]+)"/g)].map(m=>m[1]).sort(),[...reasons].sort());
 for(const value of ['anything','__proto__','constructor'])assert.throws(()=>portraitPrompt('school',{stampYear:2003},value));
});
test('D is the default, only a pose retake selects E, and each adjustment changes the prompt',()=>{
 for(const style of ['school','same','film','studio90','datoutie']){
  const frame={stampYear:1997};
  const prompts=new Set();
  for(const reason of ['',...reasons]){
   const p=buildPrompt(style,frame,reason);
   if(style==='school'&&reason==='age'){
    assert.match(p,/两个孩子都不戴眼镜/);assert.match(p,/乳牙/);assert.match(p,/原肤色和发型/);
    assert.match(p,/教室背景、光线和构图不变/);assert.doesNotMatch(p,/五岁左右/);
    continue;
   }
   assert.match(p,/两个孩子都不戴眼镜。去掉原照中的眼镜或墨镜/);
   assert.match(p,/自然还原各自的眉眼、视线和笑意/);
   assert.match(p,/各自保持原照发型/);
   assert.doesNotMatch(p,/(沿用|保留)[^。]*眼镜/);
   assert.ok(!prompts.has(p),style+' '+reason);
   prompts.add(p);
   if(reason==='pose'){
    assert.match(p,/四岁半/);assert.match(p,/手势与原图完全相同/);
    assert.doesNotMatch(p,/五岁左右/);
   }else{
    assert.match(p,/五岁左右/);assert.doesNotMatch(p,/四岁半|六岁/);
    if(reason==='age')assert.match(p,/缩短鼻底到下巴/);
   }
   assert.equal(p.includes('九十年代中国小学教室'),style==='school');
  }
 }
});
test('the trial uses D first and only requests E after a manual pose correction',async t=>{
 const calls=provider(t),d=demo();
 assert.equal((await d.send()).status,200);
 assert.equal(calls.length,1);
 assert.match(calls[0].prompt,/五岁左右/);
 assert.equal((await d.send({correction:'pose'})).status,200);
 assert.equal(calls.length,2);
 assert.match(calls[1].prompt,/手势与原图完全相同/);
 assert.equal(calls[0].image,calls[1].image);
 assert.equal(d.left(),0);
});
test('a correction can specify the left or right face or softer light, with only one reshoot',async t=>{
 const calls=provider(t);
 for(const [reason,pattern] of [['age-left',/重点重画原照画面左边/],['age-right',/重点重画原照画面右边/],['glow',/窗光/]]){
  const d=demo();
  const first=await (await d.send()).json();assert.equal(first.recipe,recipe);
  const other=await (await d.send({correction:reason})).json();
  assert.equal(other.ok,true);assert.equal(other.canCorrect,false);assert.equal(other.usesLeft,0);
  assert.equal(calls.at(-1).image,photo);assert.match(calls.at(-1).prompt,pattern);
  assert.match(calls.at(-1).prompt,/九十年代/);assert.equal(calls.at(-1).watermark,true);
  assert.equal((await d.send({correction:reason})).status,409)
 }
 assert.equal(calls.length,6);
});

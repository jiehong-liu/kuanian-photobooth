import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { createPhotoServer } from '../server/service.mjs';
import { openLedger } from '../server/ledger.mjs';
import worker from '../worker.js';

const origin='https://knzhaoxiang.com',domestic='https://ai.knzhaoxiang.com';
const input=await readFile(new URL('fixtures/park.jpg',import.meta.url),'base64');
const child=await readFile(new URL('fixtures/school.jpg',import.meta.url),'base64');
const prefix='data:image/jpeg;base64,';
const sample={image:prefix+input,birthA:'1990',birthB:'1991',style:'school',
  variant:'four',consent:true,partnerConsent:true};
const realFetch=globalThis.fetch;
const random=()=>randomBytes(32).toString('base64url');
const code='TEST-'+random().slice(0,10).toUpperCase();
const settings=()=>({arkKey:random(),secret:random(),filename:':memory:',limit:5,until:Date.now()+3600_000});
async function setup(t,options={},respond=n=>Response.json({data:[{b64_json:n%2?child:input}]})){
  const cfg={...settings(),...options};
  const app=createPhotoServer(cfg);
  app.listen(0,'127.0.0.1');
  await once(app,'listening');
  t.after(()=>new Promise(resolve=>{app.close(resolve);app.closeAllConnections()}));
  const url='http://127.0.0.1:'+app.address().port;
  const env={PHOTO_MODE:'mainland',TICKET_SECRET:cfg.secret,CODES:{
    get:async key=>key==='code:'+code?'1':null,put:async()=>assert.fail('KV must remain unchanged')}};
  const calls=[];
  t.mock.method(globalThis,'fetch',async(target,init)=>{
    assert.equal(init.redirect,'error');
    if(target===domestic+'/internal/ticket'){
      assert.deepEqual(JSON.parse(init.body),{code,usesLeft:1});
      return realFetch(url+'/internal/ticket',init);
    }
    assert.equal(target,'https://ark.cn-beijing.volces.com/api/v3/images/generations');
    assert.equal(init.headers.Authorization,'Bearer '+cfg.arkKey);
    calls.push(JSON.parse(init.body));
    return respond(calls.length);
  });
  const redeem=(changes={},delta={},site=origin)=>worker.fetch(new Request(site+'/api/redeem',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({code,...changes})}),{...env,...delta});
  const send=(token,changes={},from=origin)=>realFetch(url+'/api/generate',{method:'POST',
    headers:{Origin:from,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({...sample,...changes})});
  return {cfg,calls,send,redeem,url,session:async()=>{const r=await redeem();assert.equal(r.status,200);return (await r.json()).session}};
}

test('public Worker accepts no photo, requires exact origin and opt-in, and issues no keys',async t=>{
 const {redeem,cfg,calls,url}=await setup(t);
 assert.equal((await redeem({code:'wrong'})).status,404);
 assert.equal((await redeem({},{TICKET_SECRET:undefined})).status,503);
 assert.equal((await redeem({},{TICKET_SECRET:random()})).status,503);
 assert.equal((await redeem({},{},'https://preview.example')).status,403);
 assert.equal((await redeem(sample)).status,413);
 assert.equal((await realFetch(url+'/internal/ticket',{method:'POST'})).status,403);
 const off=await (await redeem({},{PHOTO_MODE:'preview'})).json();
 assert.deepEqual(off,{ok:true,usesLeft:1,aiReady:false});
 const r=await redeem(),d=await r.json();
 assert.equal(r.headers.get('Cache-Control'),'no-store');
 assert.deepEqual(Object.keys(d).sort(),['aiReady','ok','photoOrigin','session','usesLeft','variants']);
 assert.equal(d.photoOrigin,domestic);assert.deepEqual(d.variants,['four']);
 for(const s of [cfg.secret,cfg.arkKey,code])assert.ok(!JSON.stringify(d).includes(s));
 assert.equal(calls.length,0);
});
test('cross-origin preflight, consent, ticket, tampered photo and model guards',async t=>{
 const {calls,send,url,session}=await setup(t);
 const cors=await realFetch(url+'/api/generate',{method:'OPTIONS',headers:{Origin:origin}});
 assert.equal(cors.status,204);assert.equal(cors.headers.get('access-control-allow-origin'),origin);
 const token=await session();
 assert.equal((await send(token,{},'https://wrong.example')).status,403);
 assert.equal((await send(random())).status,409);
 for(const patch of [{variant:'standard'},{variant:'flash'},{consent:false},{partnerConsent:false},
   {image:'bad'},{birthB:2020},{sample:true},{correction:'illegal'},{firstPortrait:prefix+child},
   {image:undefined,firstPortrait:prefix+child,correction:'age'}]){
   assert.ok((await send(token,patch)).status>=400);
 }
 assert.equal(calls.length,0);
 assert.equal((await send(token)).status,200);
});
test('D first, H once with the verified child photo. No voucher, birthday, names or arbitrary prompts to Ark',async t=>{
 const {calls,send,redeem,session}=await setup(t);
 const token=await session();
 const r=await send(token,{nickname:'PRIVATE',wish:'MESSAGE',prompt:'OVERRIDE',hints:{dim:true}});
 assert.equal(r.status,200);
 const first=await r.json();
 assert.equal(first.usesLeft,0);assert.equal(first.canCorrect,true);assert.equal(first.stampYear,1997);
 assert.equal(first.image,prefix+child);assert.match(calls[0].prompt,/五岁左右/);
 assert.match(calls[0].prompt,/九十年代/);
 assert.match(calls[0].prompt,/两个孩子都不戴眼镜/);
 assert.equal(calls[0].model,'doubao-seedream-4-0-20260415');
 assert.equal(calls[0].watermark,true);assert.equal(calls[0].image,sample.image);
 const text=JSON.stringify({...calls[0],image:''});
 for(const s of [code,token,'PRIVATE','OVERRIDE','MESSAGE','1990','1991','1997'])assert.ok(!text.includes(s));
 assert.equal((await redeem()).status,403);
 assert.equal((await send(token)).status,409);
 const refine={image:undefined,correction:'age',firstPortrait:first.image};
 for(const patch of [{image:sample.image},{firstPortrait:sample.image},{birthB:2000}]){
   assert.ok((await send(token,{...refine,...patch})).status>=400);
 }
 const second=await (await send(token,refine)).json();
 assert.equal(second.canCorrect,false);assert.equal(second.usesLeft,0);
 assert.equal(calls[1].image,first.image);assert.match(calls[1].prompt,/再变小三岁/);
 assert.equal((await send(token,refine)).status,409);assert.equal(calls.length,2);
});
test('parallel sessions on one code only book a single request',async t=>{
 const {calls,send,session}=await setup(t);
 const tokens=await Promise.all([session(),session()]);
 const results=await Promise.all(tokens.map(s=>send(s)));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);assert.equal(calls.length,1);
});
test('provider error preserves voucher, blocks replay and consumes attempt budget even on error',async t=>{
 const {send,redeem,session,calls}=await setup(t,{limit:2},()=>new Response('hidden',{status:503}));
 const token=await session();
 assert.equal((await send(token)).status,502);
 assert.equal((await send(token)).status,409);
 const again=await (await redeem()).json();assert.equal(again.usesLeft,1);
 assert.equal((await send(again.session)).status,502);
 assert.equal((await redeem()).status,503);assert.equal(calls.length,2);
});
test('one-call cap disables retake. Expired grants stop before any request',async t=>{
 let clock=Date.now();
 const {send,calls,session}=await setup(t,{limit:1,now:()=>clock});
 const s=await session();clock+=46*60_000;
 assert.equal((await send(s)).status,409);
 const ticket=await session();const shot=await (await send(ticket)).json();
 assert.equal(shot.canCorrect,false);
 assert.equal((await send(ticket,{correction:'pose'})).status,409);
 assert.equal(calls.length,1);
});
test('the server rejects missing keys and unsafe or expired call budgets',()=>{
 for(const patch of [{limit:0},{limit:181},{until:0},{secret:''},{arkKey:''}]){
   assert.throws(()=>createPhotoServer({...settings(),...patch}));
 }
});
test('two database connections and restarts do not reset the quota or forget prior redemption',async t=>{
 const dir=await mkdtemp(tmpdir()+'/kn-ledger-');
 t.after(()=>rm(dir,{recursive:true,force:true}));
 const file=dir+'/shots.sqlite',cfg=settings();
 const a=openLedger(file,cfg),b=openLedger(file,cfg);
 const x=a.issue(code,1),y=b.issue(code,1);
 const first=a.reserve({...x,...sample,reason:'',frame:{stampYear:1990}});
 assert.throws(()=>b.reserve({...y,...sample,reason:'',frame:{stampYear:1990}}),{status:409});
 a.finish(first,x.session,prefix+child);a.close();b.close();
 const c=openLedger(file,{...cfg,limit:1});
 assert.throws(()=>c.issue(code,1),{status:410});assert.throws(()=>c.issue('another',1),{status:503});c.close();
 const disk=await readFile(file);
 for(const forbidden of [code,x.session,y.session,input.slice(0,128),child.slice(0,128)])assert.ok(!disk.includes(forbidden));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker.js';
import {createArkTrial} from '../functions/lib/core.js';
const jpeg=await readFile(new URL('../public/now.jpg',import.meta.url),'base64');
const code='LOCAL-ONLY';
const input={code,birthA:1995,birthB:1998,style:'film',variant:'standard',image:'data:image/jpeg;base64,'+jpeg,consent:true,partnerConsent:true};
const resultJPEG=await readFile(new URL('fixtures/school.jpg',import.meta.url),'base64');
const success=async()=>Response.json({data:[{b64_json:resultJPEG}]});
function setup(ai=true,base='http://127.0.0.1:8274',mode='compare'){
 const quota=new Map([['code:'+code,'2'],['code:EXHAUSTED','0']]);
 const env={VOLC_API_KEY:'unused',sampleJPEG:input.image,arkTrial:ai?createArkTrial('mock',mode):null,CODES:{get:async k=>quota.get(k)??null,put:async(k,v)=>quota.set(k,v)}};
 return {left:()=>quota.get('code:'+code),request:(path,data)=>worker.fetch(new Request(base+'/api/'+path,{method:'POST',body:JSON.stringify(data)}),env)};
}
test('neither a key alone nor public hosts can activate generation',async t=>{
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Forbidden')});
 for(const m of [setup(false),setup(true,'https://example.org')]){
  assert.deepEqual(await (await m.request('redeem',{code:' local-only '})).json(),{ok:true,usesLeft:2,aiReady:false});
  assert.equal((await m.request('redeem',{code:'UNKNOWN'})).status,404);
  assert.equal((await m.request('redeem',{code:'EXHAUSTED'})).status,403);
  assert.equal((await m.request('generate',input)).status,503);
  assert.equal(m.left(),'2');
 }
 assert.equal(globalThis.fetch.mock.calls.length,0);
});
test('missing permission, bad input, underage year or an unknown model never reach the provider',async t=>{
 t.mock.method(globalThis,'fetch',success);
 const m=setup();
 for(const delta of [{consent:false},{partnerConsent:false},{variant:'other'},{image:''},{birthA:'1990abc'},{birthB:new Date().getFullYear()-12},{style:'unknown'}]){
  assert.equal((await m.request('generate',{...input,...delta})).status,400);
 }
 assert.equal((await m.request('generate',{...input,code:'INVALID'})).status,404);
 assert.equal(globalThis.fetch.mock.calls.length,0);
 assert.equal(m.left(),'2');
});
test('failed or malformed responses neither deduct a voucher nor trigger another call',async t=>{
 const provider=t.mock.method(globalThis,'fetch',async()=>new Response('test failure',{status:503}));
 const m=setup();
 assert.equal((await m.request('generate',input)).status,502);
 assert.equal((await m.request('generate',input)).status,409);
 assert.equal(provider.mock.calls.length,1);
 provider.mock.mockImplementation(async()=>Response.json({data:[]}));
 assert.equal((await m.request('generate',{...input,variant:'flash'})).status,502);
 assert.equal(provider.mock.calls.length,2);
 assert.equal(m.left(),'2');
});
test('two single shots have the same framing and prompt, each limited to one call',async t=>{
 const m=setup();
 const provider=t.mock.method(globalThis,'fetch',success);
 const meta=await (await m.request('redeem',{code})).json();
 assert.deepEqual(meta,{ok:true,usesLeft:2,aiReady:true,variants:['standard','flash']});
 const responses=await Promise.all([m.request('generate',input),m.request('generate',input)]);
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const result=await responses.find(r=>r.status===200).json();
 assert.equal(result.stampYear,2004);assert.ok(result.image==='data:image/jpeg;base64,'+resultJPEG);assert.deepEqual(result.variants,['flash']);
 assert.equal(m.left(),'1');assert.equal((await m.request('generate',input)).status,409);
 assert.equal((await m.request('generate',{...input,variant:'flash',nickname:'私人称呼',wish:'私人约定'})).status,200);
 assert.equal(m.left(),'0');assert.equal((await m.request('generate',input)).status,403);
 assert.equal(provider.mock.calls.length,2);
 const bodies=provider.mock.calls.map(({arguments:[url,opts]})=>{
  assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/images/generations');
  assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer mock');
  const body=JSON.parse(opts.body);
  assert.equal(body.size,'1536x1024');assert.equal(body.output_format,'jpeg');
  assert.equal(body.response_format,'b64_json');assert.equal(body.watermark,true);
  assert.equal(body.image,input.image);assert.match(body.prompt,/左右位置/);
  assert.doesNotMatch(JSON.stringify({...body,image:''}),/1995|1998|2004|私人|LOCAL-ONLY|mock/);
  return body;
 });
 assert.deepEqual(bodies.map(d=>d.model),['doubao-seedream-5-5-261028','doubao-seedream-5-0-flash-260915']);
 assert.equal(bodies[0].prompt,bodies[1].prompt);
});
test('quota-only trial cannot call paid comparison models or substitute uploaded photos',async t=>{
 const m=setup(true,'http://127.0.0.1:8274','quota');
 const mock=t.mock.method(globalThis,'fetch',success);
 const sample={code,variant:'four',style:'same',birthA:1995,birthB:1996,sample:true};
 assert.equal((await m.request('generate',input)).status,409);
 assert.equal((await m.request('generate',{...sample,image:input.image})).status,400);
 assert.equal(mock.mock.calls.length,0);
 assert.equal((await m.request('generate',sample)).status,200);
 const b=JSON.parse(mock.mock.calls[0].arguments[1].body);
 assert.equal(b.model,'doubao-seedream-4-0-20260415');
 assert.equal(b.image,input.image);
 assert.equal(b.sequential_image_generation,'disabled');
 assert.equal(b.output_format,undefined);
 assert.equal(b.watermark,true);
 assert.match(b.prompt,/手势/);
 assert.equal((await m.request('generate',sample)).status,409);
 assert.equal(mock.mock.calls.length,1)
});
test('lookup only selects the exact 4.0 family and does not send photos',async t=>{
 const {discoverFour}=await import('../functions/lib/core.js');
 const demo='doubao-seedream-4-0-20260415';
 const fetchMock=t.mock.method(globalThis,'fetch',async()=>Response.json({data:[{id:demo},{id:demo},{id:'doubao-seedream-5-5-261028'},{id:'some-custom-model'},{id:'doubao-seedream-4-0-xxxxxx'}]}));
 assert.deepEqual(await discoverFour('mock'),[demo]);
 assert.deepEqual(fetchMock.mock.calls.map(x=>x.arguments[1].method),['GET']);
 assert.throws(()=>createArkTrial('mock','quota','doubao-seedream-5-5-261028'))
});
test('sample-only process rejects uploaded photos even with both permissions',async t=>{
 const mock=t.mock.method(globalThis,'fetch',success);
 const body={...input,variant:'four',style:'same'};
 const env={sampleOnly:true,sampleJPEG:input.image,arkTrial:createArkTrial('mock'),
  CODES:{get:async()=>1,put:async()=>{}}};
 const post=(params)=>worker.fetch(new Request('http://127.0.0.1:8276/api/generate',{method:'POST',body:JSON.stringify(params)}),env);
 assert.equal((await post(body)).status,403);
 assert.equal((await post({...body,sample:true})).status,403);
 assert.equal(mock.mock.calls.length,0);
 assert.equal((await post({...body,image:undefined,sample:true})).status,200);
 assert.equal((await post({...body,image:undefined,sample:true})).status,409);
 assert.equal(mock.mock.calls.length,1);
});

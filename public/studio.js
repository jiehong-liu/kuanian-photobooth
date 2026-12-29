'use strict';
(()=>{
const $=id=>document.getElementById(id);
const stage=$('player').getContext('2d',{alpha:false});
const defaults=$('wish').defaultValue;
const sampleYear=Number(document.querySelector('.past small').textContent.slice(0,4))||2002;
const sample={sample:true,now:{image:document.querySelector('.now img'),zoom:1},then:{image:document.querySelector('.past img'),zoom:1},name:'小满',wish:defaults,stampYear:sampleYear};
const clonePhoto=p=>({image:p.image,zoom:1});
const local=['127.0.0.1','localhost'].includes(location.hostname);
const photoOrigin='https://ai.knzhaoxiang.com';
const liveSite=location.origin==='https://knzhaoxiang.com';
const defaultGuide=$('trialGuide').textContent;
let t=0,raf=0,gen=0,playing=false,source,context,activeUrl,toastTimer,locked=false;
let film,pass=null,own={},homeSample=false;
const seconds=16;
const validation=msg=>{$('warn').textContent=msg};
const status=msg=>{$('status').textContent=msg};
function toast(msg){clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3000)}
function busy(v){
 locked=v;
 for(const el of document.querySelectorAll('header button, main button, main input, main fieldset'))el.disabled=v;
}
function clearURL(){
 if(activeUrl)URL.revokeObjectURL(activeUrl);
 activeUrl=null;$('download').removeAttribute('href');$('download').hidden=true;$('export').hidden=false;status('')
}
function show(id){
 stop();WINTER.hide();clearURL();
 for(const x of document.querySelectorAll('main>section'))x.hidden=x.id!==id;
 document.body.classList.toggle('film',id==='screen');
 window.scrollTo(0,0);
}
function tickClock(){
 const diff=Math.ceil((Date.parse('2027-01-01T00:00:00+08:00')-Date.now())/1000);
 const f=i=>String(Math.floor(diff/i)%60).padStart(2,'0');
 $('countdown').textContent=diff<=0?'2027，新年快乐':'距 2027 年还有 '+Math.floor(diff/86400)+' 天 '+String(Math.floor(diff/3600)%24).padStart(2,'0')+' 时 '+f(60)+' 分 '+f(1)+' 秒'
}
tickClock();setInterval(tickClock,1000);
function gate(){
 if(pass)return edit();
 $('code-error').textContent='';show('gate');
}
$('make').onclick=gate;
$('changeCode').onclick=()=>{
 if(pass?.live&&own.then&&!confirm('换码会清空当前照片，请先保存作品。确定换码？'))return;
 clearData(false);pass=null;$('trialGuide').textContent=defaultGuide;gate();
};
$('partnerAgree').onchange=$('agree').onchange=()=>validation('');
function resetConsent(){$('agree').checked=$('partnerAgree').checked=false}
const variants={four:{title:'Seedream 4.0',price:'0.20'},standard:{title:'Seedream 5.5',price:'0.18'},flash:{title:'Seedream 5.0 Flash',price:'0.12'}};
function variant(){if(pass?.four)return 'four';return document.querySelector('input[name="variant"]:checked').value}
function variantInfo(){return variants[variant()]}
$('brand').onclick=()=>show('home');
document.querySelectorAll('[data-home]').forEach(el=>el.onclick=$('brand').onclick);
$('help').onclick=()=>{stop();$('guide').showModal()};
$('closeGuide').onclick=()=>$('guide').close();
async function post(path,data){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),path==='redeem'?18000:105000);
 try{
  const upload=path==='generate'&&pass?.live;
  const headers={'Content-Type':'application/json'};
  if(upload){
   if(!liveSite||!pass.session)throw Error('请重新验证兑换码。');
   headers.Authorization='Bearer '+pass.session;
  }
  const r=await fetch((upload?photoOrigin:'')+'/api/'+path,{method:'POST',headers,
   body:JSON.stringify(data),signal:controller.signal,cache:'no-store',credentials:'omit',
   redirect:'error',referrerPolicy:'strict-origin'});
  const d=await r.json();
  if(!r.ok||!d.ok)throw Error(d.error||'请稍后重试。');
  return d
 }catch(e){
  if(e instanceof TypeError||e instanceof SyntaxError||e.name==='AbortError')throw Error(path==='generate'&&pass?.live?'连接中断，未自动重拍。请重新验证兑换码核对余额。':'连接中断，请检查网络后再试。');
  throw e
 }finally{clearTimeout(timeout)}
}
if(local)fetch('/local-demo',{cache:'no-store'}).then(r=>r.json()).then(d=>{
 if(!d.demoCode)return;
 if(d.trial){
  if(d.oneRetake)$('quotaNotice').textContent='本机试拍最多两张。先拍一张，确认调整后可再拍一次。请先检查免费额度及上限，失败不会自动重试。';
  $('localTest').textContent='方舟试拍 · 填入本机测试码';
  $('trialGuide').textContent='使用样片试做不调用模型。试调方舟前请检查免费额度。仅在获得双方单独同意后才可上传真实合照。';
 }
 $('localTest').hidden=false;
 $('localTest').onclick=()=>{$('code-input').value=d.demoCode;$('code-error').textContent=''}
}).catch(()=>{});
$('redeem').onsubmit=async e=>{
 e.preventDefault();if(locked)return;
 const code=$('code-input').value.trim().toUpperCase();
 if(!code){$('code-error').textContent='请输入兑换码';return}
 $('code-error').textContent='';busy(true);$('redeem-btn').textContent='正在验证…';
 try{
  const info=await post('redeem',{code});
  const live=liveSite&&info.aiReady===true&&info.photoOrigin===photoOrigin&&
    /^[\w-]{43}$/.test(info.session||'')&&info.variants?.length===1&&info.variants[0]==='four';
  if(info.aiReady&&!local&&!live)throw Error('照片服务地址异常，请从正式网站进入。');
  const ai=(local||live)&&info.aiReady===true;
  if(pass?.code!==code){
   resetConsent();
   if(pass){own={};film=null;clearProof()}
  }
  pass={code:live?null:code,left:info.usesLeft,ai,live,session:live?info.session:null,
    four:ai&&info.variants?.includes('four'),variants:info.variants||[]};
  if(live){
   $('quotaNotice').textContent='首张成功后扣 1 次。可用时，45 分钟内可手动调整一次。修改文案和导出不扣次数，离开前请保存作品。';
   $('arkNotice').textContent='仅限两位成年人。完整合照经压缩后直传照相馆的中国大陆照片服务，再发往火山方舟北京接口，生成想象中的童年合照。取景调整只影响成片。照片服务不把照片写入数据库，重拍校验信息短暂保留。只向模型描述年代，不发送出生年份、昵称、约定或兑换码。清空本页不会撤回已经发出的请求。';
   $('trialGuide').textContent='样片可免费试做。用自己的合照生成童年照需双方同意，成功后扣 1 次。请先保存作品再离开页面。';
  }
  $('sameStyle').hidden=!ai;
  $('schoolStyle').hidden=!pass.four;
  document.querySelector('input[value="'+(pass.four?'school':ai?'same':'studio90')+'"]').checked=true;
  $('code-input').value='';edit()
 }catch(error){$('code-error').textContent=error.message}
 finally{busy(false);$('redeem-btn').textContent='验证兑换码'}
};
function edit(){show('editor');validation('');refresh()}
function stampYear(){
 const [a,b]=['birth-a','birth-b'].map(id=>/^\d{4}$/.test($(id).value)?Number($(id).value):0);
 return [a,b].every(x=>x>=1950&&x<=2021)?Math.max(a,b)+6:null
}
function name(){return $('nickname').value.trim().normalize('NFC')}
function style(){return document.querySelector('input[name="style"]:checked').value}
// A change to the on-screen date or message never needs a new AI image.
function signature(){return (pass.ai?variant():'local')+'-'+style()+(style()==='school'?'-'+Math.floor(stampYear()/10):'')}
function trialCache(){
 if(!pass.ai||own.sample)return;
 const saved=own.results?.[signature()];
 if(saved){own.key=signature();own.then=saved;own.mock=false}
}
function refresh(){
 const preset=!!own.sample,ai=pass.ai&&!preset,year=stampYear();
 trialCache();
 const ready=!!own.then&&own.key===signature();
 $('variants').hidden=!ai||pass.four;
 $('partner').hidden=!ai||!!own.fixture;
 $('arkNotice').hidden=!ai||!!own.fixture;
 $('quotaNotice').hidden=!ai||!pass.four;
 $('useFixture').hidden=pass.live||!ai||!pass.four||!!own.now;
 $('balance').textContent=ai&&pass.live?'剩余 '+pass.left+' 次':ai?'本机试拍 · 可请求 '+pass.variants.length+' 次':'试做不扣次数';
 $('modeNote').textContent=preset?'用示例的两张照片试做，看看你写的称呼和约定。':ai?(pass.four?'先看童年合照，满意再做成短片。改昵称、改约定和导出都不消耗生成额度。':'每次试拍只发一张合照。返回修改可切换模型对比，改昵称和导出不再收费。'):'本页仅供预览。上传合照可试做复古转场，人物年龄不变。想看童年效果，请用样片试做。';
 $('usePair').textContent=preset?'换成我的照片':'用样片试做';
 $('thumb').hidden=$('photoTools').hidden=$('replace').hidden=!own.now;
 $('pick').hidden=!!own.now;
 $('photoHint').textContent=preset?'示例合照':own.now?.zoom>1?'已调整取景':'保留完整照片';
 const g=$('thumb').getContext('2d');g.clearRect(0,0,900,420);if(own.now)MOVIE.thumbnail(g,own.now);
 const q=own.check;
 $('photoCheck').hidden=!q;
 if(q){$('photoCheck').textContent=q.text;$('photoCheck').dataset.status=q.status}
 $('opening').textContent='开场  「'+(name()||'嘿')+'，看镜头。」';
 $('count').textContent=$('wish').value.length+' / 22';
 $('stamp').textContent=year?'照片日期戳  '+year+'.01.01':'较晚出生的那位满 6 岁的年份';
 $('styles').hidden=preset;
 $('eraNote').hidden=!ai||style()!=='school';
 if(!$('eraNote').hidden){
  const years=year&&year<=new Date().getFullYear()-12;
  const era=year<1980?'砖墙、木窗和黑白胶片':year<1990?'木课桌、针织衫和暖色胶片':year<2000?'彩纸拉花、毛衣和傻瓜相机':year<2010?'绿墙裙、条纹校服和小数码相机':'彩色桌椅、窗花和运动外套';
  $('eraNote').textContent=years?year+' 年 · 一年级迎新照。'+era+'，想象你们坐在同一间教室。':'填好出生年份，自动匹配小学教室、衣服和老照片的质感。';
 }
 $('consent').hidden=preset||!!own.fixture;
 if(ai&&pass.four&&!pass.live)$('modeNote').textContent=own.fixture?'仅用内置的虚构成年合照向火山方舟北京接口请求一张童年照。':'本机试拍 · 可直接用虚构合照，或由两位成年人分别同意后再上传自己的照片。';
 $('policy').textContent=ai?'我在照片中，已满 18 岁，单独同意按上述方式处理本人的人脸照片。':'我已获得双方同意使用合照。试做只在本页处理照片，刷新后清空。';
 if(ai&&pass.live){
  $('createLabel').textContent=ready?'用这张童年照制作短片':pass.variants.length?'生成童年合照 · 1 次':own.then?'请恢复原风格或重新验证兑换码':'请重新验证兑换码';
  if(own.then&&!ready)$('modeNote').textContent='恢复上次的风格和年代可以继续制作。重新拍摄请先保存作品，再点「换个兑换码」。';
 }else $('createLabel').textContent=!ai?'制作 16 秒短片':ready?'使用已生成的童年照 · 免费':pass.variants.includes(variant())?(pass.four?'试拍并制作短片 · 1 张':'试拍并制作短片 · 约 '+variantInfo().price+' 元'):'此模型本轮已请求过';
}
for(const id of ['birth-a','birth-b','nickname','wish','styles','variants'])$(id).oninput=()=>{refresh();validation('')};
$('usePair').onclick=()=>{
 if(own.sample){$('file-input').click();return}
 if(pass.live&&own.then)return validation('请先保存当前作品，再清空照片试做样片。');
 if(own.now&&!confirm('切换后会用示例照片替换当前照片。确定继续吗？'))return;
 own={sample:true,now:clonePhoto(sample.now),then:clonePhoto(sample.then)};
 resetConsent();
 if(!$('birth-a').value)$('birth-a').value=String(sampleYear-7);
 if(!$('birth-b').value)$('birth-b').value=String(sampleYear-6);
 validation('');refresh();
};
$('useFixture').onclick=async()=>{
 busy(true);validation('在本机检查两张脸…');
 const input=clonePhoto(sample.now);
 try{await input.image.decode();own={fixture:true,now:input,check:await PORTRAIT.check(input.image)}}
 catch{validation('示例照片无法打开，请刷新。');return}finally{busy(false)}
 resetConsent();
 $('birth-a').value=String(sampleYear-7);$('birth-b').value=String(sampleYear-6);$('nickname').value='小满';
 validation('');refresh()
};
$('upload').onclick=()=>{
 if(pass.live&&own.then)return validation('请先保存作品，再通过「换个兑换码」开始新的拍摄。');
 $('file-input').click();
};
async function copy(msg){
 try{await navigator.clipboard.writeText(msg);toast('已复制')}catch(e){
 const ta=document.createElement('textarea');ta.value=msg;document.body.append(ta);ta.select();
 try{if(!document.execCommand('copy'))throw Error();toast('已复制')}catch{window.prompt('请手动复制',msg)}
 ta.remove()
 }}
let draft=null,drag,whichSlot;
const finder=$('viewfinder'),pen=finder.getContext('2d'),box=$('cropBox');
function drawCrop(){
 MOVIE.thumbnail(pen,draft);
 $('zoom').value=Math.round(draft.zoom*100);$('scaleVal').value=$('zoom').value+'%';
 finder.style.cursor=draft.zoom===1?'default':(drag?'grabbing':'grab')
}
function openCrop(which){
 const a=own[which.toLowerCase()];if(!a||locked)return;
 $('cropHint').textContent='默认保留整张照片。放大后可拖动，或用方向键微调。';
 whichSlot=which;draft={cx:.5,cy:.5,...a};
 const ar=a.image.naturalWidth/a.image.naturalHeight;
 finder.width=Math.max(1,Math.round(Math.min(1040,1140*ar)));
 finder.height=Math.max(1,Math.round(finder.width/ar));
 $('cropTitle').textContent=which==='Now'?'现在的合照':'童年合照';
 drawCrop();box.showModal()
}
$('zoom').oninput=e=>{draft.zoom=+e.target.value/100;if(draft.zoom===1)draft.cx=draft.cy=.5;drawCrop()};
$('fullPhoto').onclick=()=>{draft.zoom=1;draft.cx=draft.cy=.5;drawCrop()};
$('saveCrop').onclick=()=>{
 if(!PORTRAIT.frameOk(whichSlot==='Now'?own.check:own.then?.analysis,draft)){
  $('cropHint').textContent='取景可能切到脸了，稍微缩小或恢复全图。';return;
 }
 own[whichSlot.toLowerCase()]=draft;
 if(whichSlot==='Now'&&own.mock){own.then=null;own.key=null}
 box.close();refresh();
 if(whichSlot==='Then'){if(own.results)own.results[own.key]=own.then;if(own.picks)own.picks[own.pick]=own.then;film.then=own.then;clearURL();t=7.5;paint()}
};
$('cancelCrop').onclick=()=>box.close();
box.onclose=()=>{drag=draft=null;pen.clearRect(0,0,finder.width,finder.height)};
const clamp=x=>Math.max(0,Math.min(1,x));
finder.onpointerdown=e=>{
 if(!draft||draft.zoom===1||drag)return;
 finder.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,cx:draft.cx,cy:draft.cy};drawCrop()
};
finder.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId||!draft||draft.zoom===1)return;
 const rect=finder.getBoundingClientRect(),z=draft.zoom-1;
 draft.cx=clamp(drag.cx-(e.clientX-drag.x)/(rect.width*z));
 draft.cy=clamp(drag.cy-(e.clientY-drag.y)/(rect.height*z));
 drawCrop()
};
finder.onlostpointercapture=()=>{drag=null;if(draft)drawCrop()};
finder.onkeydown=e=>{
 if(!draft||draft.zoom===1||!e.key.startsWith('Arrow'))return;
 e.preventDefault();
 draft.cx=clamp(draft.cx+(e.key==='ArrowLeft'?.04:e.key==='ArrowRight'?-.04:0));
 draft.cy=clamp(draft.cy+(e.key==='ArrowUp'?.04:e.key==='ArrowDown'?-.04:0));
 drawCrop()
};
async function decode(src){
 const img=new Image();img.src=src;
 try{await img.decode()}catch{throw Error('无法打开这张图片，请换一张 JPG 或 PNG 照片。')}
 if(!img.naturalWidth||!img.naturalHeight)throw Error('请换一张清晰的照片。');
 return img
}
async function normal(file){
 if(file.size>10*1024*1024)throw Error('请选择 10 MB 以内的照片。');
 if(!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)&&!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))throw Error('请使用 JPG、PNG 或 WebP 照片。');
 const u=URL.createObjectURL(file);
 try{
 const img=await decode(u);
 if(img.naturalWidth*img.naturalHeight>60000000)throw Error('图片像素太高，请先缩小到 6000 万像素以内。');
 const c=document.createElement('canvas'),s=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight));
 c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
 return await decode(c.toDataURL('image/jpeg',.94))
 }finally{URL.revokeObjectURL(u)}
}
$('file-input').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file||locked)return;
 busy(true);validation('正在读取合照…');
 try{
  const image=await normal(file);
  validation('在本机检查两张脸…');
  own={sample:false,now:{image,zoom:1},check:await PORTRAIT.check(image)};resetConsent();validation('');refresh();
 }catch(error){validation(error.message)}finally{busy(false)}
};
$('cropNow').onclick=()=>openCrop('Now');
$('cropThen').onclick=()=>{stop();openCrop('Then')};
function clearData(notify=true){
 if(notify&&pass?.live&&own.then&&!confirm('清空后无法恢复这次生成的照片，已使用的次数不退回。请先保存作品。继续吗？'))return;
 draft=null;drag=null;
 stop();clearURL();own={};film=null;
 $('nickname').value='';$('wish').value=defaults;resetConsent();
 $('birth-a').value=$('birth-b').value='';$('letter').open=false;$('file-input').value='';
 clearProof();
 $('thumb').getContext('2d').clearRect(0,0,900,420);
 $('retake').open=false;
 document.querySelector(pass.four?'input[value="school"]':pass.ai?'input[value="same"]':'input[value="studio90"]').checked=true;
 stage.clearRect(0,0,720,1280);pen.clearRect(0,0,finder.width,finder.height);
 if(!notify)return;
 if(pass.live&&!pass.variants.length){pass=null;$('trialGuide').textContent=defaultGuide;gate()}else edit();
 toast('已清空本次照片和文案')
}
$('reset').onclick=$('clear').onclick=()=>clearData();
// Only the local trial uses a colour treatment. No request or KV write is needed.
async function develop(asset,style){
 const c=document.createElement('canvas'),g=c.getContext('2d');
 const [x,y,w,h]=MOVIE.sourceRect(asset);
 c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));
 g.drawImage(asset.image,x,y,w,h,0,0,c.width,c.height);
 const pixels=g.getImageData(0,0,c.width,c.height),d=pixels.data;
 const [mix,rScale,bScale,grain,fade]={studio90:[.40,1.1,.82,23,12],film:[.24,1.04,.94,30,9],datoutie:[-.26,1.12,1.1,8,7]}[style];
 for(let i=0;i<d.length;i+=4){
  const tone=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)*mix;
  const n=(Math.random()-.5)*grain+fade;
  d[i]=(d[i]*(1-mix)+tone)*rScale+n;d[i+1]=(d[i+1]*(1-mix)+tone)*.96+n;d[i+2]=(d[i+2]*(1-mix)+tone)*bScale+n
 }
 g.putImageData(pixels,0,0);
 if(style==='datoutie'){
  const size=Math.min(w,h)/36;
  g.lineWidth=size;g.strokeStyle='#ffcfde';g.strokeRect(0,0,c.width,c.height);
  g.fillStyle='#ffebf0';g.font=(2*size)+'px serif';g.fillText('✧ ♥',size,2.7*size)
 }
 return {image:await decode(c.toDataURL('image/jpeg',.94)),zoom:1}
}
function clearProof(){
 for(const id of ['oldPhoto','youngPhoto'])$(id).removeAttribute('src');
 for(const id of ['oldFace','youngFace'])$(id).getContext('2d').clearRect(0,0,480,480);
}
function viewFace(which='both'){
 const pair=[['old',own.now,own.check],['young',own.then,own.then?.analysis]];
 const ready=pair.every(([,a,q])=>a?.image?.naturalWidth>0&&q?.boxes?.length===2);
 $('faceView').hidden=!ready;
 if(!ready||!['0','1'].includes(which))which='both';
 const detail=which!=='both';
 $('proof').classList.toggle('detail',detail);
 for(const b of document.querySelectorAll('[data-face]'))b.setAttribute('aria-pressed',String(b.dataset.face===which));
 for(const [name,a,q] of pair){
  const canvas=$(name+'Face'),g=canvas.getContext('2d');
  canvas.hidden=!detail;$(name+'Photo').hidden=detail;
  g.clearRect(0,0,canvas.width,canvas.height);
  if(detail){
   const img=a.image,rect=PORTRAIT.faceWindow(q.boxes[Number(which)],img.naturalWidth,img.naturalHeight);
   if(!rect)return viewFace('both');
   g.drawImage(img,...rect,0,0,canvas.width,canvas.height);
  }
 }
}
for(const btn of document.querySelectorAll('[data-face]'))btn.onclick=()=>viewFace(btn.dataset.face);
function review(message='',face='both'){
 show('review');$('reviewWarn').textContent=message;
 $('reviewTitle').textContent=style()==='school'?'如果那年，我们是同桌':'这张照片，像你们吗？';
 $('oldPhoto').src=own.now.image.src;$('youngPhoto').src=own.then.image.src;
 viewFace(face);
 $('reviewYear').textContent=stampYear()+' 年 · '+(own.pick===1?'第二张':'第一张');
 $('swap').hidden=own.picks?.length!==2;
 $('swap').textContent=own.pick===1?'换回第一张':'看看第二张';
 $('retake').open=false;$('retake').hidden=!own.canCorrect;
 $('retakeHint').textContent=(style()==='school'?'选「两张脸都显大」会在第一张童年照上继续减龄。其他选项用成人原照重拍。':'用成人原照重拍。')+'两个人都可能变化。两张任选，不另扣兑换次数。';
 document.querySelector('[data-fix="scene"]').hidden=style()!=='school';
 $('checkResult').textContent=PORTRAIT.verdict(own.check,own.then.analysis);
 $('checkResult').dataset.status=own.then.analysis.status;
}
$('reviewBack').onclick=edit;
$('reviewAgain').onclick=()=>review();
$('swap').onclick=()=>{
 const face=document.querySelector('[data-face][aria-pressed="true"]')?.dataset.face;
 own.pick=1-own.pick;own.then=own.picks[own.pick];own.results[own.key]=own.then;review('',face)
};
$('accept').onclick=async()=>{
 if(locked)return;
 sound();busy(true);
 try{await openFilm({...own,name:name(),wish:$('wish').value.trim()||defaults,stampYear:stampYear()},false)}
 catch{review('无法打开照片，请返回修改。')}finally{busy(false)}
};
for(const btn of document.querySelectorAll('[data-fix]'))btn.onclick=()=>make(btn.dataset.fix);
async function make(reason=''){
 if(locked)return;
 if(!own.now)return validation('请上传一张两人合照，或选用样片试做。');
 const year=stampYear();
 if(reason&&(!own.canCorrect||own.key!==signature()))return;
 const refine=reason==='age'&&style()==='school';
 if(refine&&!own.picks?.[0]?.image?.src)return review('第一张童年照不可用，未再次生成。');
 if(!year)return validation(pass.ai&&!own.sample?'请填写两位成年人的四位出生年份。':'请填写两人的出生年份，范围为 1950 至 2021 年。');
 if(!own.sample&&!own.fixture&&!$('agree').checked)return validation('请先确认双方同意使用这张照片。');
 const needPhoto=!own.sample&&(!!reason||!own.then||own.key!==signature());
 if(pass.ai&&!own.sample&&Math.max(+$('birth-a').value,+$('birth-b').value)>new Date().getFullYear()-18)return validation('仅限两位已满 18 岁的成年人。');
 if(needPhoto&&pass.ai){
  if(!own.fixture&&!$('partnerAgree').checked)return validation('请先取得另一位成年人的单独同意。');
  if(own.check?.status==='stop')return validation(own.check.text+' 未调用模型。');
  if(!PORTRAIT.frameOk(own.check,own.now))return validation('请调整取景，完整保留两张脸。');
  if(own.check?.status==='manual'&&!confirm(own.check.text+' 确认继续？'))return;
  if(!reason&&!pass.variants.includes(variant()))return validation(pass.live?'本次请求已发出，请恢复原风格继续编辑，或点「换个兑换码」重新验证。':'本次试拍请求已发出，未再次调用。已有图片可恢复原风格继续编辑。');
  if(pass.four){
   const choice=reason?Array.from(document.querySelectorAll('[data-fix]')).find(b=>b.dataset.fix===reason)?.textContent:'';
   const source=refine?'第一张 AI 童年照':own.fixture?'内置虚构合照':'经双方授权的完整合照';
   if(pass.live){
    const detail=reason?'已选「'+choice+'」。仅可调整一次，两个人都可能变化，仍可选回第一张。':'生成成功后扣 1 次兑换次数。';
    if(!confirm(detail+'\n确认将'+source+'经照相馆照片服务发往火山方舟北京接口？'))return;
   }else if(!confirm((reason?'已选「'+choice+'」。'+(refine?'在童年照上继续减龄，':'用原照重拍整张，')+'两人都可能变化，消耗 1 张模型额度，不再扣兑换次数。\n':'')+'请先确认免费保护已生效，或 4.0 剩余可用上限低于剩余免费张数。确认将'+source+'发给火山方舟北京接口，试拍一张？'))return;
  }else if(!confirm('将完整合照发给火山方舟北京接口，使用 '+variantInfo().title+' 请求 1 张图，预计 '+variantInfo().price+' 元。确认继续吗？'))return;
 }
 const key=signature();
 sound();busy(true);validation('');show('pending');
 $('loading').textContent='正在回到 '+year+' 年…';
 try{
  if(needPhoto){
   if(pass.ai){
    const selected=variant();
    pass.variants=pass.variants.filter(v=>v!==selected);
    if(reason)own.canCorrect=false;
    const permission=own.fixture?{sample:true}:{consent:$('agree').checked,partnerConsent:$('partnerAgree').checked};
    const reference=refine?{firstPortrait:own.picks[0].image.src}:own.fixture?{}:{image:own.now.image.src};
    const d=await post('generate',{...(pass.live?{}:{code:pass.code}),hints:own.check?.hints,correction:reason,...permission,...reference,variant:selected,style:style(),birthA:$('birth-a').value,birthB:$('birth-b').value});
    if(d.mock||!d.image)throw Error('暂时不能生成童年照，请稍后重试。');
    pass.left=d.usesLeft;pass.variants=d.variants;
    const image=await decode(d.image);
    $('loading').textContent='正在核对童年照里的两张脸…';
    const analysis=await PORTRAIT.check(image);
    own.then={image,zoom:1,analysis};own.mock=false;
    own.canCorrect=d.canCorrect===true;
    own.picks=reason?[own.picks[0],own.then]:[own.then];own.pick=own.picks.length-1;
    (own.results??={})[key]=own.then
   }else{
    own.then=await develop(own.now,style());own.mock=true
   }
   own.key=key
  }
  if(pass.four&&!own.sample&&!own.mock)return review();
  await openFilm({...own,name:name(),wish:$('wish').value.trim()||defaults,stampYear:year},false)
 }catch(error){if(reason&&own.then)review(error.message+' 仍可使用第一张。');else{edit();validation(error.message)}}
 finally{busy(false)}
}
$('create').onclick=()=>make();
const cache=new Map();
async function bytes(key){
 if(!cache.has(key)){
  const read=async()=>{
   const r=await fetch(key);if(!r.ok)throw Error('配乐加载失败');return r.arrayBuffer()
  };
  cache.set(key,read().catch(e=>{cache.delete(key);throw e}))
 }
 return cache.get(key)
}
function sound(){
 try{
  if(!context)context=new (window.AudioContext||window.webkitAudioContext)();
  if(context.state!=='running')context.resume().catch(()=>{});
  return context
 }catch{return null}
}
async function audioBuf(){
 const samples=new Int16Array(await bytes('snow16.pcm'));
 if(samples.length!==24000*seconds)throw Error('配乐加载失败');
 const b=context.createBuffer(1,samples.length,24000),v=b.getChannelData(0);
 for(let i=0;i<samples.length;i++)v[i]=samples[i]/32768;
 return b
}
function icon(){
 $('centerPlay').hidden=playing;
 $('pp').querySelector('use').setAttribute('href',playing?'#pause':'#play')
}
function stop(){
 gen++;cancelAnimationFrame(raf);playing=false;
 if(source){try{source.stop()}catch{}source.disconnect();source=null}
 icon()
}
function paint(){
 MOVIE.frame(stage,film,seconds,t);WINTER.render(t-MOVIE.revealAt());$('seek').value=t;
 $('clock').textContent='00:'+String(Math.floor(t)).padStart(2,'0')+' / 00:'+String(seconds).padStart(2,'0')
}
async function play(){
 if(locked)return;
 if(playing)return stop();
 if(!activeUrl)status('');
 if(t>=seconds){t=0;paint()}
 if(window.innerWidth<=730&&$('canvasBtn').getBoundingClientRect().top<0)$('canvasBtn').scrollIntoView({block:'start'});
 const token=++gen,ctx=sound(),start=t;
 playing=true;icon();
 let clock=()=>performance.now()/1000,base=clock();
 try{
  if(!ctx)throw Error();
  const buf=await audioBuf();
  if(token!==gen)return;
  if(ctx.state!=='running')throw Error();
  source=ctx.createBufferSource();source.buffer=buf;source.connect(ctx.destination);base=ctx.currentTime;source.start(base,start);clock=()=>ctx.currentTime
 }catch{if(token!==gen)return;base=clock();status('当前为静音预览。再按播放键试试，或用 Chrome 打开。')}

 function tick(){
  if(gen!==token)return;
  t=Math.min(seconds,start+clock()-base);paint();
  if(t>=seconds)stop();else raf=requestAnimationFrame(tick)
 }
 tick()
}
async function openFilm(data,fromHome){
 await Promise.all([data.now.image.decode(),data.then.image.decode()]);
 homeSample=fromHome;film={...data,sampleOriginal:fromHome&&sampleYear===2002};show('screen');
 $('badge').textContent=film.mock?'复古试做 · 不改变年龄':film.sample?'AI 生成 · 虚构样片':'AI 生成 · 童年想象';
 $('title').textContent=fromHome?'要是我们从小就认识':film.name?'送给'+film.name+'的跨年短片':'送给你的跨年短片';
 $('about').innerHTML='12 月 31 日 <strong>23:59:54</strong>，一起按下播放。<br>'+(film.mock?'零点，一起穿越回 '+film.stampYear+' 年。':'零点，刚好看到小时候的你们。');
 $('backEdit').querySelector('span').textContent=fromHome?'返回':'返回修改';
 $('reset').hidden=fromHome;
 $('reviewAgain').hidden=!!(fromHome||!pass?.four||film.sample||film.mock);
 $('again').hidden=false;$('cropThen').hidden=fromHome||!!film.mock;
 $('again').textContent=fromHome?'制作我的短片':film.sample?'换成我的合照':film.mock?'用童年样片试做':pass.four?'返回修改文案':'返回对比两款模型';
 if(!fromHome&&!film.sample&&!film.mock){
  $('badge').textContent='AI 生成 · '+variantInfo().title;
 }
 t=0;paint();busy(false);play()
}
let origin='home';
$('album').onclick=$('watch').onclick=$('seeDemo').onclick=async()=>{
 if(locked)return;origin=$('home').hidden?'gate':'home';sound();busy(true);
 try{await openFilm(sample,true)}catch{show(origin);toast('样片读取失败，请刷新重试。')}finally{busy(false)}
};
$('replay').onclick=()=>{stop();t=3;paint();play()};
$('pp').onclick=$('canvasBtn').onclick=play;
$('seek').oninput=e=>{stop();t=+e.target.value;paint()};
$('backEdit').onclick=()=>homeSample?show(origin):edit();
$('again').onclick=()=>{
 if(homeSample)return gate();
 if(film.sample){edit();$('file-input').click();return}
 if(film.mock){edit();$('usePair').click();return}
 edit();if(pass.four)return;$('variants').scrollIntoView({block:'center'})
};
$('copyMsg').onclick=()=>copy((!homeSample&&film.name?film.name+'，':'')+'12 月 31 日晚上 23:59:54，和我一起按下播放键吧。到零点，送你一张我们都没见过的合照。');
$('export').onclick=async()=>{
 stop();busy(true);clearURL();
 const n=seconds,c=sound();
 const progress=f=>status('正在制作 '+Math.min(99,Math.round(100*f))+'%　请保持页面开启');
 progress(0);
 try{
  let blob;
  try{blob=await MEDIA.fast(n,film,await bytes('snow16.bin'),progress)}
  catch{if(!c)throw Error('请使用最新版 Chrome 导出视频。');blob=await MEDIA.record(n,film,c,await audioBuf(),progress)}
  const mp4=blob.type.includes('mp4'),ext=mp4?'mp4':'webm',a=$('download');
  activeUrl=URL.createObjectURL(blob);a.href=activeUrl;
  const who=(film.name||'').replace(/[^a-zA-Z0-9一-鿿]/g,'');
  a.download='初雪来信_'+(who?'给'+who+'_':'')+'16秒跨年短片.'+ext;
  a.textContent='保存 '+n+' 秒视频 · '+ext.toUpperCase();a.hidden=false;$('export').hidden=true;
  status(mp4?'短片已做好，点上方按钮保存。':'当前浏览器仅支持 WebM。需要 MP4 时，请用桌面版 Chrome 打开。')
 }catch(e){status('导出未完成。'+(e.message?.includes('请')?e.message:'请在最新版 Chrome 中重试。'))}
 finally{busy(false)}
};
$('poster').onclick=()=>{
 const c=document.createElement('canvas');c.width=1080;c.height=1920;
 MOVIE.poster(c.getContext('2d'),film);
 const a=document.createElement('a');a.href=c.toDataURL('image/jpeg',.95);a.download='要是我们从小就认识_双联照.jpg';
 document.body.appendChild(a);a.click();a.remove()
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)stop()});
window.addEventListener('pagehide',()=>stop());
})();

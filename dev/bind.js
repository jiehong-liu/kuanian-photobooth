'use strict';
const entry=document.getElementById('entry'),save=document.getElementById('save');
save.onclick=async()=>{
 const key=entry.value.trim();entry.value='';save.disabled=true;
 try{
  const r=await fetch('/bind',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key}),redirect:'error',cache:'no-store'});
  if(!r.ok)throw Error();
  location.replace('/')
 }catch{document.getElementById('msg').textContent='未能绑定，请核对本机试拍状态和密钥格式。';save.disabled=false}
};

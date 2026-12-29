import { isAbsolute } from 'node:path';
import { existsSync } from 'node:fs';
import { createPhotoServer } from './service.mjs';
process.umask(0o077);
const {ARK_API_KEY,TICKET_SECRET,PHOTO_DB,ARK_LIMIT,ARK_UNTIL,PORT='8788'}=process.env;
const until=Date.parse(ARK_UNTIL);
if(!isAbsolute(PHOTO_DB||'')||!existsSync(PHOTO_DB)||!/^\d{1,3}$/.test(ARK_LIMIT||'')||
  !/T.*(?:Z|[+-]\d\d:\d\d)$/.test(ARK_UNTIL||'')||!Number.isFinite(until)||
  until>Date.now()+7*86400_000||!/^\d{2,5}$/.test(PORT)||Number(PORT)>65535)
  throw Error('需先准备持久化账本，设置调用上限和七天以内含时区的截止时间。');
const app=createPhotoServer({arkKey:ARK_API_KEY,secret:TICKET_SECRET,filename:PHOTO_DB,
  limit:Number(ARK_LIMIT),until});
app.listen(Number(PORT),'127.0.0.1',()=>console.log('照片服务已就绪，仅监听本机反向代理。'));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close());

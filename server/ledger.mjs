import { createHash, createHmac, randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const id=s=>createHash('sha256').update(s).digest('hex');
const fingerprint=(token,photo)=>createHmac('sha256',token).update(photo).digest('hex');
const sessionTime=45*60_000;
const leaseTime=120_000; // Ark timeout is shorter. A stale response cannot complete a different lease.
export class Stop extends Error {
  constructor(status,message){super(message);this.status=status}
}
const paused=()=>{throw new Stop(503,'本次开放额度已用完或已过期，请稍后再来。')};
const unavailable=()=>{throw new Stop(409,'这次拍摄已处理或会话已过期，请重新验证兑换码。')};
const busy=()=>{throw new Stop(409,'此兑换码正在生成，请勿重复提交。')};

// One persistent mainland database per site. KV supplies the opening balance;
// rereading an older KV value must never restore a spent use.
export function openLedger(filename,{limit,until,now=Date.now}) {
  if(!Number.isSafeInteger(limit)||limit<1||limit>180||!Number.isFinite(until))paused();
  const db=new DatabaseSync(filename);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;
    PRAGMA secure_delete=ON;
    CREATE TABLE IF NOT EXISTS budget (id INTEGER PRIMARY KEY, attempts INTEGER NOT NULL);
    INSERT OR IGNORE INTO budget VALUES(1,0);
    CREATE TABLE IF NOT EXISTS vouchers (
      voucher TEXT PRIMARY KEY, remaining INTEGER NOT NULL CHECK(remaining>=0),
      owner TEXT, deadline INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tickets (
      key TEXT PRIMARY KEY, voucher TEXT NOT NULL, expires INTEGER NOT NULL,
      phase TEXT NOT NULL, proof TEXT);`);
  const get=(q,...p)=>db.prepare(q).get(...p);
  const run=(q,...p)=>db.prepare(q).run(...p);
  const atomic=action=>{
    db.exec('BEGIN IMMEDIATE');
    try{const result=action();db.exec('COMMIT');return result}
    catch(error){db.exec('ROLLBACK');throw error}
  };
  const cleanup=()=>run('DELETE FROM tickets WHERE expires<=? AND NOT EXISTS (SELECT 1 FROM vouchers WHERE owner=tickets.key AND deadline>?)',now(),now());
  function checkBudget(){
    if(now()>=until||get('SELECT attempts FROM budget WHERE id=1').attempts>=limit)paused();
  }
  function issue(code,initial){
    const voucher=id('voucher:'+code);
    const session=randomBytes(32).toString('base64url');
    return atomic(()=>{
      cleanup();
      const current=get('SELECT remaining,deadline FROM vouchers WHERE voucher=?',voucher);
      if(current?.deadline>now())busy();
      const usesLeft=Math.min(initial,current?.remaining??initial);
      if(usesLeft<1)throw new Stop(410,'该兑换码已用完次数。');
      checkBudget();
      run(`INSERT INTO vouchers(voucher,remaining) VALUES(?,?)
        ON CONFLICT(voucher) DO UPDATE SET remaining=excluded.remaining`,voucher,usesLeft);
      run("INSERT INTO tickets(key,voucher,expires,phase) VALUES(?,?,?,'new')",id(session),voucher,now()+sessionTime);
      return {session,usesLeft};
    });
  }
  function reserve({session,image,style,reason,refine,frame}){
    const key=id(session);
    const hash=fingerprint(session,image);
    return atomic(()=>{
      const ticket=get('SELECT * FROM tickets WHERE key=? AND expires>?',key,now());
      if(!ticket||ticket.phase!==(reason?'edit':'new'))unavailable();
      const v=get('SELECT * FROM vouchers WHERE voucher=?',ticket.voucher);
      if(v.deadline>now())busy();
      if(reason){
        const proof=JSON.parse(ticket.proof);
        if(proof.style!==style||proof.frame.stampYear!==frame.stampYear||
          hash!==(refine?proof.child:proof.original))unavailable();
        frame=proof.frame;
      }else if(!v.remaining)unavailable();
      checkBudget();
      run("UPDATE tickets SET phase='running',proof=NULL WHERE key=?",key);
      run('UPDATE vouchers SET owner=?,deadline=? WHERE voucher=?',key,now()+leaseTime,v.voucher);
      run('UPDATE budget SET attempts=attempts+1 WHERE id=1');
      return {key,voucher:v.voucher,frame,style,reason,hash};
    });
  }
  function finish(job,session,photo){
    const {key,voucher,frame,style,reason,hash}=job;
    const proof=photo&&!reason?JSON.stringify({frame,style,original:hash,child:fingerprint(session,photo)}):null;
    return atomic(()=>{
      const v=get('SELECT * FROM vouchers WHERE voucher=? AND owner=?',voucher,key);
      if(!v||v.deadline<=now())unavailable();
      const usesLeft=v.remaining-(photo&&!reason?1:0);
      run('UPDATE vouchers SET owner=NULL,deadline=0,remaining=? WHERE voucher=?',usesLeft,voucher);
      const canCorrect=!!proof && now()<until && get('SELECT attempts FROM budget WHERE id=1').attempts<limit;
      if(canCorrect)run("UPDATE tickets SET phase='edit',expires=?,proof=? WHERE key=?",now()+sessionTime,proof,key);
      else run('DELETE FROM tickets WHERE key=?',key);
      return {usesLeft,canCorrect};
    });
  }
  cleanup();
  return {issue,reserve,finish,cleanup,close:()=>db.close()};
}

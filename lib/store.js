const { timingSafeEqual, createHash } = require('node:crypto');
const baseline = require('../private/snapshot.json');
const {gzipSync,gunzipSync}=require('node:zlib');
function decodeReport(raw){
 const b=typeof raw==='string'?JSON.parse(raw):raw;
 if(typeof b.customerPurchasesCompressed==='string'){
   b.customerPurchases=JSON.parse(gunzipSync(Buffer.from(b.customerPurchasesCompressed,'base64'),{maxOutputLength:32*1024*1024}).toString('utf8'));
   delete b.customerPurchasesCompressed;
 }
 return b;
}
const key = 'rakshith:daily-sales:v1';
const redisURL = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
function matches(value, secret) {
  if (!secret || typeof value !== 'string') return false;
  const digest = s => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(value), digest(secret));
}
async function redis(command) {
  const response = await fetch(redisURL, {method:'POST', headers:{Authorization:'Bearer '+redisToken,'Content-Type':'application/json'},body:JSON.stringify(command)});
  if (!response.ok) throw Error('Storage unavailable');
  const body=await response.json(); if(body.error)throw Error('Storage error');
  return body.result;
}
function validate(book, minimumDate=baseline.last) {
  const date = x => typeof x==='string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const label = x => typeof x==='string' && x.length>0 && x.length<150;
  const integer=Number.isSafeInteger;
  if(!book||!date(book.first)||!date(book.last)||book.first>book.last||book.last<minimumDate||!label(book.filename)||!integer(book.duplicates)||book.duplicates<0||!Array.isArray(book.result)||!book.result.length||book.result.length>100000)return false;
  let first=book.last,last=book.first;const seen=new Set();
  for(const row of book.result){
    if(!Array.isArray(row)||row.length!==7)return false;
    const [m,p,g,v,n,missing,d]=row;
    if(!date(d)||m!==d.slice(0,7)||!label(p)||!label(g)||!integer(v)||!integer(n)||n<1||!integer(missing)||missing<0||missing>n)return false;
    const k=JSON.stringify([d,p,g]);if(seen.has(k))return false;seen.add(k);
    if(d<first)first=d;if(d>last)last=d;
  }
  if(first!==book.first||last!==book.last)return false;
  if(book.dispatch!=null){const d=book.dispatch;
    if(!date(d.day)||!Array.isArray(d.list)||!Array.isArray(d.stated)||!d.list.every(r=>Array.isArray(r)&&r[0]===d.day&&label(r[1])&&integer(r[2])&&integer(r[3])))return false;
    if(d.list.reduce((a,r)=>a+r[2],0)!==d.stated[0]||d.list.reduce((a,r)=>a+r[3],0)!==d.stated[1])return false;
  }
  if(book.dailyHistory!=null){
    if(!Array.isArray(book.dailyHistory)||book.dailyHistory.length>4000)return false;
    const days=new Set();
    for(const d of book.dailyHistory){
      if(!d||!date(d.day)||days.has(d.day)||!Array.isArray(d.list)||!d.list.length||!Array.isArray(d.stated)||d.stated.length!==2||!d.stated.every(integer)||!d.list.every(r=>Array.isArray(r)&&r.length===4&&r[0]===d.day&&label(r[1])&&integer(r[2])&&r[2]>=0&&integer(r[3])))return false;
      days.add(d.day);if(d.list.reduce((a,r)=>a+r[2],0)!==d.stated[0]||d.list.reduce((a,r)=>a+r[3],0)!==d.stated[1])return false;
    }
  }
  if(book.monthlyDispatches!=null){
    if(!Array.isArray(book.monthlyDispatches)||book.monthlyDispatches.length>240)return false;
    const periods=new Set();
    for(const d of book.monthlyDispatches){
      if(!d||typeof d.period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.period)||periods.has(d.period)||!Array.isArray(d.list)||!d.list.length||!Array.isArray(d.stated)||d.stated.length!==2||!d.stated.every(integer))return false;
      periods.add(d.period);const names=new Set();
      for(const r of d.list){
        if(!Array.isArray(r)||r.length!==3||!label(r[0])||names.has(r[0])||!integer(r[1])||r[1]<0||!integer(r[2]))return false;
        names.add(r[0]);
      }
      if(d.list.reduce((a,r)=>a+r[1],0)!==d.stated[0]||d.list.reduce((a,r)=>a+r[2],0)!==d.stated[1])return false;
    }
  }
  if(book.customerPurchases!=null){
    if(!Array.isArray(book.customerPurchases)||book.customerPurchases.length>100000)return false;
    const keys=new Set();let purchases=0,activity=0,missingActivity=0;
    for(const r of book.customerPurchases){
      if(!Array.isArray(r)||![6,7,10].includes(r.length))return false;
      const [m,c,g,p,d,n,v,all,net,missing]=r;
      if(v!==undefined&&(!integer(v)||v<0||(n>0&&v===0)))return false;
      if(r.length===10){if(!integer(all)||all<1||all<n||!integer(net)||!integer(missing)||missing<0||missing>all-n)return false;activity+=all;missingActivity+=missing;}
      if(!date(d)||m!==d.slice(0,7)||d<book.first||d>book.last||typeof c!=='string'||!c.trim()||c.length>500||!label(g)||!label(p)||!integer(n)||n<(r.length===10?0:1))return false;
      const k=JSON.stringify([m,c,g,p]);if(keys.has(k))return false;keys.add(k);purchases+=n;
    }
    if(purchases>book.result.reduce((a,r)=>a+r[4]-r[5],0)||activity>book.result.reduce((a,r)=>a+r[4],0)||missingActivity>book.result.reduce((a,r)=>a+r[5],0))return false;
  }
  return true;
}
async function save(book, region=null){
 if(region!==null&&!['AP','UP'].includes(region))throw Error('Invalid region');
 if(!validate(book,region?'':baseline.last))throw Error("Workbook failed validation");
 const storageKey=region?key+':'+region:key;
 // Preserve prior validated dates and write in an optimistic transaction.
 const script="local raw=redis.call('GET',KEYS[1]); if ARGV[1]=='' then if raw then return -1 end elseif not raw or redis.sha1hex(raw)~=ARGV[1] then return -1 end; redis.call('SET',KEYS[1],ARGV[2]);return 1";
 for(let attempt=0;attempt<3;attempt++){
   const raw=await redis(['GET',storageKey]);
   const old=raw?decodeReport(raw):region?{}:{dispatch:baseline.dispatch};
   if(old.last&&old.last>book.last)return 0;
   const daily=new Map(),monthly=new Map();
   for(const b of [old,book]){
     for(const d of b.dailyHistory||[])daily.set(d.day,d);
     if(b.dispatch)daily.set(b.dispatch.day,b.dispatch);
     for(const d of b.monthlyDispatches||[])monthly.set(d.period,d);
   }
   const next={...book,dailyHistory:[...daily.values()].sort((a,b)=>a.day.localeCompare(b.day)),monthlyDispatches:[...monthly.values()].sort((a,b)=>a.period.localeCompare(b.period))};
   next.dispatch=next.dailyHistory.at(-1)||null;
   if(Array.isArray(next.customerPurchases)){
     next.customerPurchasesCompressed=gzipSync(JSON.stringify(next.customerPurchases)).toString('base64');
     delete next.customerPurchases;
   }
   const out=JSON.stringify(next);
   if(raw===out)return 2;
   const hash=raw?createHash('sha1').update(raw).digest('hex'):'';
   const result=await redis(['EVAL',script,1,storageKey,hash,out]);
   if(result===1)return 1;
   if(result!==-1)throw Error('Storage save failed');
 }
 throw Error('Another report update is running. Retry sync.');
}
module.exports={matches,redis,validate,save,baseline,key,redisURL,redisToken,decodeReport};

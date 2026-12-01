const { timingSafeEqual, createHash } = require('node:crypto');
const baseline = require('../private/snapshot.json');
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
    const keys=new Set();let purchases=0;
    for(const r of book.customerPurchases){
      if(!Array.isArray(r)||![6,7].includes(r.length))return false;
      const [m,c,g,p,d,n,v]=r;if(v!==undefined&&(!integer(v)||v<=0))return false;
      if(!date(d)||m!==d.slice(0,7)||d<book.first||d>book.last||typeof c!=='string'||!c.trim()||c.length>500||!label(g)||!label(p)||!integer(n)||n<1)return false;
      const k=JSON.stringify([m,c,g,p]);if(keys.has(k))return false;keys.add(k);purchases+=n;
    }
    if(purchases>book.result.reduce((a,r)=>a+r[4]-r[5],0))return false;
  }
  return true;
}
async function save(book, region=null){
 if(region!==null&&!['AP','UP'].includes(region))throw Error('Invalid region');
 if(!validate(book,region?'':baseline.last))throw Error("Workbook failed validation");
    const script=`local raw=redis.call('GET',KEYS[1]); local old=raw and cjson.decode(raw) or cjson.decode(ARGV[3]); local next=cjson.decode(ARGV[2]); if old and old.last and old.last>next.last then return 0 end; local daily={}; local monthly={}; local function collect(b) if not b then return end; for _,d in ipairs(b.dailyHistory or {}) do daily[d.day]=d end; if b.dispatch and b.dispatch~=cjson.null then daily[b.dispatch.day]=b.dispatch end; for _,d in ipairs(b.monthlyDispatches or {}) do monthly[d.period]=d end end; collect(old); collect(next); local ds={}; for _,d in pairs(daily) do table.insert(ds,d) end; table.sort(ds,function(a,b) return a.day<b.day end); if #ds>0 then next.dailyHistory=ds; next.dispatch=ds[#ds] else next.dailyHistory=nil end; local ms={}; for _,d in pairs(monthly) do table.insert(ms,d) end; table.sort(ms,function(a,b) return a.period<b.period end); if #ms>0 then next.monthlyDispatches=ms else next.monthlyDispatches=nil end; local out=cjson.encode(next); if raw==out then return 2 end; redis.call('SET',KEYS[1],out);return 1`;
    return await redis(['EVAL',script,1,region?key+':'+region:key,book.last,JSON.stringify(book),JSON.stringify(region?{}:{dispatch:baseline.dispatch})]);
}
module.exports={matches,redis,validate,save,baseline,key,redisURL,redisToken};

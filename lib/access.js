const {randomBytes,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const {promisify}=require('node:util');
const derive=promisify(scrypt);
const {redis,matches,key}=require('./store');
const prefix=key+':access:';
const username=v=>String(v||'').trim().toLowerCase();
const validName=v=>/^[a-z0-9][a-z0-9._-]{2,49}$/.test(v);
const clean=v=>String(v||'').trim().replace(/\s+/g,' ');
const validPassword=v=>typeof v==='string'&&v.length>=12&&v.length<=128;
const parse=v=>v?JSON.parse(v):null;
const hash=v=>createHash('sha256').update(v).digest('hex');
async function strict(){return (await redis(['GET',prefix+'strict']))==='1'}
async function account(name){return parse(await redis(['GET',prefix+'user:'+name]))}
async function passwordRecord(password){const salt=randomBytes(16).toString('hex');return {salt,digest:(await derive(password,salt,64)).toString('hex')}}
function publicUser(u){return {username:u.username,name:u.name,role:u.role,salesperson:u.salesperson||'',disabled:!!u.disabled}}
async function authenticate(req){
 const h=req.headers.authorization||'';
 if(!h.startsWith('Bearer '))return null;
 const t=h.slice(7);
 if(/^wk1_[0-9a-f]{64}$/.test(t)){
   const s=parse(await redis(['GET',prefix+'session:'+hash(t)]));if(!s)return null;
   const u=await account(s.username);if(!u||u.disabled||s.version!==u.version)return null;
   return {...publicUser(u),legacy:false};
 }
 if(process.env.DASHBOARD_PASSWORD&&matches(t,process.env.DASHBOARD_PASSWORD)&&!await strict())return {username:'shared',name:'Shared team access',role:'legacy',legacy:true};
 return null;
}
async function canAdmin(req,actor){
 return !!actor&&(actor.role==='admin'||actor.legacy&&matches(req.headers['x-publisher-key'],process.env.PUBLISHER_KEY));
}
async function signIn(name,password){
 name=username(name);if(!validName(name)||typeof password!=='string'||password.length>128)return null;
 const rate=prefix+'attempt:'+hash(name);
 const n=await redis(['EVAL',"local n=redis.call('INCR',KEYS[1]);if n==1 then redis.call('EXPIRE',KEYS[1],900) end;return n",1,rate]);
 if(Number(n)>8){const e=Error('Too many login attempts. Try again in 15 minutes.');e.status=429;throw e}
 const u=await account(name);
 const actual=await derive(password,u?.salt||'00000000000000000000000000000000',64);
 const expected=Buffer.from(u?.digest||'00'.repeat(64),'hex');
 if(!u||u.disabled||actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
 await redis(['DEL',rate]);
 const token='wk1_'+randomBytes(32).toString('hex');
 await redis(['SET',prefix+'session:'+hash(token),JSON.stringify({username:name,version:u.version}),'EX',8*3600]);
 return {token,user:publicUser(u)};
}
async function logout(req){const t=(req.headers.authorization||'').slice(7);if(/^wk1_[0-9a-f]{64}$/.test(t))await redis(['DEL',prefix+'session:'+hash(t)])}
async function users(){
 const names=await redis(['SMEMBERS',prefix+'users']);const all=await Promise.all((names||[]).map(account));return all.filter(Boolean).map(publicUser).sort((a,b)=>a.username.localeCompare(b.username));
}
async function saveUser(body,actor){
 const name=username(body.username),role=body.role,display=clean(body.name),seller=clean(body.salesperson);
 if(!validName(name)||!display||display.length>100||!['admin','manager','salesperson'].includes(role)||(role==='salesperson'&&(!seller||seller.length>149)))throw Error('Enter a valid username, name, role and assigned salesperson.');
 const old=await account(name);
 if(actor.username===name)throw Error('Use another administrator to change your account.');
 if(actor.legacy&&role!=='admin')throw Error('Create an individual administrator first, then sign in to manage employees.');
 if(!old&&!validPassword(body.password)||body.password&&!validPassword(body.password))throw Error('Passwords must contain 12–128 characters.');
 if(!old&&(await redis(['SCARD',prefix+'users']))>=100)throw Error('Employee limit reached (100).');
 if(body.disabled&&role==='admin'&&old?.role==='admin'&&!old.disabled){const active=(await users()).filter(x=>x.role==='admin'&&!x.disabled&&x.username!==name);if(!active.length)throw Error('At least one active administrator is required.')}
 const record={username:name,name:display,role,salesperson:role==='salesperson'?seller:'',disabled:!!body.disabled,version:randomBytes(16).toString('hex'),...(body.password?await passwordRecord(body.password):{salt:old.salt,digest:old.digest})};
 if(actor.legacy&&record.disabled)throw Error('The initial administrator must be active.');
 await redis(['EVAL',"redis.call('SET',KEYS[1],ARGV[1]);redis.call('SADD',KEYS[2],ARGV[2]);return 1",2,prefix+'user:'+name,prefix+'users',JSON.stringify(record),name]);
 return publicUser(record)
}
async function targets(){return parse(await redis(['GET',prefix+'targets']))||[]}
async function saveTarget(body){
 const month=String(body.month||''),seller=clean(body.salesperson),rupees=Number(body.amount);
 if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!seller||seller.length>149||!Number.isFinite(rupees)||rupees<0||rupees>1e10)throw Error('Enter a valid month, salesperson and nonnegative INR target.');
 const id=month+'|'+seller.toUpperCase(),row=[month,seller,Math.round(rupees*100)];
 const script="local raw=redis.call('GET',KEYS[1]);local rows=raw and cjson.decode(raw) or {};local out={};for i,r in ipairs(rows) do if r[1]..'|'..string.upper(r[2])~=ARGV[1] then table.insert(out,r) end end;if tonumber(ARGV[2])>0 then table.insert(out,cjson.decode(ARGV[3])) end;if #out>10000 then return -1 end;local encoded=#out==0 and '[]' or cjson.encode(out);redis.call('SET',KEYS[1],encoded);return 1";
 if(await redis(['EVAL',script,1,prefix+'targets',id,String(row[2]),JSON.stringify(row)])!==1)throw Error('Target limit reached.');
}
function scoped(report,actor){
 if(!report||actor.role!=='salesperson')return report;
 const own=v=>clean(v).toUpperCase()===clean(actor.salesperson).toUpperCase();
 return {first:report.first,last:report.last,filename:'Assigned invoice records',duplicates:null,result:(report.result||[]).filter(r=>own(r[1])),customerPurchases:Array.isArray(report.customerPurchases)?report.customerPurchases.filter(r=>own(r[3])):undefined,dailyHistory:[],monthlyDispatches:[],dispatch:null};
}
module.exports={authenticate,canAdmin,signIn,logout,users,saveUser,strict,targets,saveTarget,scoped,prefix,redis};

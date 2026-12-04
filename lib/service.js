const {redis,redisURL,redisToken,key}=require('./store');
const {readClosureFormatting,attachFormatting}=require('./service-format');
const SHEET_ID=process.env.SERVICE_GOOGLE_SHEET_ID||'1sDQ3R_d9eDX9hLID571fH8b51f-FkVjbnydgw_yx-z0';
const TABS={'Standby stocks':'704627101','Modules details(CN Issued)':'15520630','Modules at Wareh':'1749768195','Service Log':'884056567','Replace':'1048909573','Service Pending':'919530184','Modules Tracking':'37696620','Module Complent':'472759834'};
const cacheKey=key+':service:green-v2:'+SHEET_ID;let cache=null,cachedAt=0,inflight=null;
function parseCSV(source){const rows=[];let row=[],field='',quoted=false;for(let i=0;i<source.length;i++){const c=source[i];if(c==='"'){if(quoted&&source[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===','&&!quoted){row.push(field);field='';}else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&source[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}if(quoted)throw Error('Incomplete CSV');if(field||row.length){row.push(field);rows.push(row);}if(rows[0]?.[0])rows[0][0]=rows[0][0].replace(/^\ufeff/,'');return rows;}
async function workbook(force=false){
 if(cache&&!force&&Date.now()-cachedAt<300000)return cache;if(inflight)return inflight;
 inflight=(async()=>{
  let saved=cache;const persistent=!!(redisURL&&redisToken);
  if(persistent&&!saved)try{const raw=await redis(['GET',cacheKey]);if(raw)saved=JSON.parse(raw);}catch{}
  if(saved&&!force&&Date.now()-Date.parse(saved.fetchedAt)<300000){cache=saved;cachedAt=Date.now();return saved;}
  const formatPromise=(async()=>{const r=await fetch('https://docs.google.com/spreadsheets/d/'+encodeURIComponent(SHEET_ID)+'/export?format=xlsx',{signal:AbortSignal.timeout(25000),redirect:'follow'});if(!r.ok)throw Error('Workbook formatting unavailable');return readClosureFormatting(await r.arrayBuffer());})();
  // Attach the rejection handler immediately while the CSV requests are running.
  const formatResult=formatPromise.then(value=>({value}),error=>({error}));
  const entries=await Promise.all(Object.entries(TABS).map(async([name,gid])=>{
   try{
    const r=await fetch('https://docs.google.com/spreadsheets/d/'+encodeURIComponent(SHEET_ID)+'/export?format=csv&gid='+gid,{signal:AbortSignal.timeout(22000),redirect:'follow',headers:{Accept:'text/csv'}});
    if(!r.ok)throw Error('Source unavailable');const body=await r.text();if((r.headers.get('content-type')||'').includes('text/html')||/^\s*</.test(body))throw Error('Source access changed');const rows=parseCSV(body);if(rows.length<2||rows[0].length<5)throw Error('Unexpected sheet format');const formatting=await formatResult;if(formatting.error)throw formatting.error;const flags=attachFormatting(name,rows,formatting.value[name]);return[name,{rows,gid,...flags,fetchedAt:new Date().toISOString(),mode:'live'}];
   }catch{if(saved?.sheets?.[name])return[name,{...saved.sheets[name],mode:'snapshot'}];throw Error('The service sheet could not be read. Confirm its existing sharing settings and retry.');}
  }));
  const result={sheets:Object.fromEntries(entries),sheetId:SHEET_ID,fetchedAt:new Date().toISOString()};cache=result;cachedAt=Date.now();
  if(persistent)try{await redis(['SET',cacheKey,JSON.stringify(result)]);}catch{}
  return result;
 })();try{return await inflight;}finally{inflight=null;}
}
module.exports={parseCSV,workbook};

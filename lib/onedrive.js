const crypto = require('node:crypto');
const {redis, save} = require('./store');
const prefix = 'rakshith:onedrive:';
const login = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
const scope = 'offline_access https://graph.microsoft.com/Files.ReadWrite';
function callback() {
  const site = new URL(process.env.SITE_URL);
  if(site.protocol !== 'https:') throw Error('Configure HTTPS site URL');
  return site.origin + '/api/onedrive';
}
async function token(fields) {
  const body = new URLSearchParams({...fields,client_id:process.env.MS_CLIENT_ID,client_secret:process.env.MS_CLIENT_SECRET});
  const r = await fetch(login+'token',{method:'POST',body});
  if(!r.ok) throw Error('Microsoft authorization failed. Reconnect OneDrive.');
  return r.json();
}
function cipherKey(){return crypto.createHash('sha256').update(process.env.MS_CLIENT_SECRET).digest()}
async function remember(value){
  const iv=crypto.randomBytes(12), c=crypto.createCipheriv('aes-256-gcm',cipherKey(),iv);
  const data=Buffer.concat([c.update(value,'utf8'),c.final()]);
  await redis(['SET',prefix+'token',Buffer.concat([iv,c.getAuthTag(),data]).toString('base64')]);
}
async function refresh(){
  const id=crypto.randomUUID();
  if(!await redis(['SET',prefix+'lock',id,'NX','EX',100]))throw Error('Another refresh is running.');
  try{
    const sealed=await redis(['GET',prefix+'token']);
    if(!sealed)throw Error('Connect OneDrive first.');
    const buf=Buffer.from(sealed,'base64'),dec=crypto.createDecipheriv('aes-256-gcm',cipherKey(),buf.subarray(0,12));
    dec.setAuthTag(buf.subarray(12,28));
    const grant=await token({grant_type:'refresh_token',refresh_token:Buffer.concat([dec.update(buf.subarray(28)),dec.final()]).toString()});
    if(grant.refresh_token)await remember(grant.refresh_token);
    const url=process.env.ONEDRIVE_SHARE_URL?.trim();
    if(!url)throw Error('Set ONEDRIVE_SHARE_URL in Vercel.');
    const book=await readWorkbook(url,grant.access_token);
    let result;
    try{result=await save(book)}catch(e){
      if(e.message==='Workbook failed validation')throw Error('Workbook validation failed. Check the invoice and dispatch data.');
      if(e.message.startsWith('Another report update'))throw e;
      console.error('Report storage failed:',e.name);
      throw Error('Report storage failed. Check Redis connection and storage limits.');
    }
    if(!result)throw Error('The workbook is older than the published report.');
    const regions={};
    for(const region of ['AP','UP']){
      const source=process.env['ONEDRIVE_'+region+'_SHARE_URL']?.trim();
      const statusKey=prefix+'region:'+region;
      if(!source){regions[region]={configured:false};continue}
      let status;
      try{
        const regional=await readWorkbook(source,grant.access_token);
        if(!await save(regional,region))throw Error('Older than saved report');
        status={configured:true,ok:true,latest:regional.last,at:new Date().toISOString()};
      }catch(e){
        console.error('Regional refresh failed',region,e.name);
        status={configured:true,ok:false,at:new Date().toISOString()};
      }
      await redis(['SET',statusKey,JSON.stringify(status)]);
      regions[region]=status;
    }
    return {latest:book.last,unchanged:result===2,regions};
  } finally {await redis(['EVAL',"if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end",1,prefix+'lock',id])}
}
async function readWorkbook(url,accessToken){
    const item='https://graph.microsoft.com/v1.0/shares/u!'+Buffer.from(url).toString('base64url')+'/driveItem';
    const headers={Authorization:'Bearer '+accessToken};
    const meta=await fetch(item+'?$select=name,file,id,parentReference',{headers});
    if(!meta.ok)throw Error('Microsoft could not open the shared workbook. Check the link and account.');
    const file=await meta.json();
    if(!file.file||!file.name?.toLowerCase().endsWith('.xlsx'))throw Error('The link must point to an Excel workbook.');
    const download=await fetch('https://graph.microsoft.com/v1.0/drives/'+encodeURIComponent(file.parentReference.driveId)+'/items/'+encodeURIComponent(file.id)+'/content',{headers});
    if(!download.ok)throw Error('OneDrive workbook download failed.');
    const bytes=await download.arrayBuffer();
    const parser=require('../public/workbook');
    try{return await parser({name:file.name,arrayBuffer:async()=>bytes},require('@xmldom/xmldom').DOMParser)}
    catch(e){
      console.error('Workbook import failed:',e.name);
      const reason=String(e.message);
      if(reason.startsWith('Invoice header missing'))throw Error('Workbook validation failed: monthly invoice header is missing.');
      if(reason.startsWith('Invalid invoice date in '))throw Error('Workbook validation failed: '+reason);
      if(reason.startsWith('Unrecognized date')||reason.startsWith('Invalid invoice day'))throw Error('Workbook validation failed: invalid invoice date.');
      if(reason.startsWith('Invalid invoice amount'))throw Error('Workbook validation failed: invalid invoice amount.');
      throw Error('Workbook import failed. Check that the OneDrive file is a readable Excel workbook.');
    }
}
module.exports={login,scope,callback,token,remember,refresh,prefix};

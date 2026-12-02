const {matches,redis,validate,save,baseline,key,redisURL,redisToken,decodeReport}=require('../lib/store');
const access=require('../lib/access');
const masterKey=key+':customer-master';
function validateMaster(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>25000)return false;
 const seen=new Set();
 for(const r of rows){
  if(!Array.isArray(r)||r.length!==3||r.some((v,i)=>typeof v!=='string'||v.length>(i===0?500:150))||!r[0].trim()||!r[1].trim())return false;
  const n=r[0].trim().replace(/\s+/g,' ').toUpperCase();if(seen.has(n))return false;seen.add(n);
 }
 return true;
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
  if(!['GET','POST'].includes(req.method))return res.status(405).end();
  try{
    const actor=await access.authenticate(req);if(!actor)return res.status(401).json({error:'Sign in with your employee account or enabled shared password.'});
    if(req.method==='GET'){
      const stored=redisURL&&redisToken?await redis(['GET',key]):null;
      const sync=redisURL&&redisToken?await redis(['GET','rakshith:onedrive:last-check']):null;
      const regions={};
      for(const region of ['AP','UP']){
        const configured=Boolean(process.env['ONEDRIVE_'+region+'_SHARE_URL']?.trim());
        if(!redisURL||!redisToken){regions[region]={configured};continue}
        try{
          const [report,status]=await Promise.all([redis(['GET',key+':'+region]),redis(['GET','rakshith:onedrive:region:'+region])]);
          regions[region]={...(status?JSON.parse(status):{}),configured,report:report?decodeReport(report):null};
        }catch{regions[region]={configured,ok:false}}
      }
      const master=redisURL&&redisToken?await redis(['GET',masterKey]):null;
      let report=stored?decodeReport(stored):baseline;
      let customerMaster=master?JSON.parse(master):null,targets=await access.targets();
      if(actor.role==='salesperson'){
        report=access.scoped(report,actor);
        for(const region of Object.values(regions))region.report=access.scoped(region.report,actor);
        const own=v=>String(v||'').trim().toUpperCase()===actor.salesperson.trim().toUpperCase();
        customerMaster=customerMaster?.filter(r=>own(r[2]))||null;targets=targets.filter(r=>own(r[1]));
      }
      return res.status(200).json({...report,cloudSync:sync?JSON.parse(sync):null,regions,customerMaster,targets,viewer:actor});
    }
    if(!await access.canAdmin(req,actor)||!matches(req.headers['x-publisher-key'],process.env.PUBLISHER_KEY))return res.status(403).json({error:'Publisher key is missing or incorrect.'});
    if(!redisURL||!redisToken)return res.status(503).json({error:'Connect Upstash Redis to enable shared updates.'});
    const book=typeof req.body==='string'?JSON.parse(req.body):req.body;
    if(book&&Object.hasOwn(book,'customerMaster')){
      if(!validateMaster(book.customerMaster))return res.status(422).json({error:'Invalid customer master. Use unique [company, state, assigned salesperson] rows.'});
      await redis(['SET',masterKey,JSON.stringify(book.customerMaster)]);
      return res.status(200).json({saved:true});
    }
    if(!validate(book))return res.status(422).json({error:'Workbook dates or totals failed validation.'});
    const ok=await save(book);
    if(!ok)return res.status(409).json({error:'The shared report already has a newer invoice date.'});
    return res.status(200).json({saved:true});
  }catch{return res.status(503).json({error:'Could not access shared storage. Retry after checking the Redis connection.'})}
};

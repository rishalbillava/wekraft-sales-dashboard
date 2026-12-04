const access=require('../lib/access');
const {workbook}=require('../lib/service');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='GET')return res.status(405).json({error:'Method not allowed.'});
 try{
  const actor=await access.authenticate(req);
  if(!actor)return res.status(401).json({error:'Sign in to the Wekraft dashboard again.'});
  if(!['admin','manager','legacy'].includes(actor.role))return res.status(403).json({error:'Service reports require an administrator or manager account.'});
  const refresh=req.query?.refresh==='1';const data=await workbook(refresh);return res.status(200).json(data);
 }catch{return res.status(503).json({error:'Service data could not be refreshed. Check the Google Sheet connection and try again.'});}
};

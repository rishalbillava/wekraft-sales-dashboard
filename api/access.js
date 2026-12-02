const access=require('../lib/access');
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(!['GET','POST'].includes(req.method))return res.status(405).end();
 try{
 const body=req.method==='POST'?(typeof req.body==='string'?JSON.parse(req.body):req.body)||{}:{};
 if(body.action==='login'){const session=await access.signIn(body.username,body.password);return session?res.json(session):res.status(401).json({error:'Invalid username or password.'})}
 if(body.action==='logout'){await access.logout(req);return res.json({ok:true})}
 const actor=await access.authenticate(req);if(!actor)return res.status(401).json({error:'Sign in again.'});
 if(!await access.canAdmin(req,actor))return res.status(403).json({error:'Administrator authorization required. Shared setup requires the publisher key.'});
 if(req.method==='GET')return res.json({users:await access.users(),strict:await access.strict()});
 if(body.action==='saveUser')return res.json({user:await access.saveUser(body,actor)});
 if(body.action==='target'){await access.saveTarget(body);return res.json({ok:true})}
 if(body.action==='individualOnly'){if(actor.role!=='admin'||body.confirm!==true)return res.status(403).json({error:'Sign in as an individual administrator and confirm migration.'});if((await access.users()).filter(u=>u.role==='admin'&&!u.disabled).length<2)return res.status(409).json({error:'Create and test a second active administrator before disabling shared access.'});await access.redis(['SET',access.prefix+'strict','1']);return res.json({ok:true})}
 return res.status(400).json({error:'Unknown action.'});
 }catch(e){return res.status(e.status||400).json({error:e.status===429?e.message:/^(Enter |Use |Create |Passwords |Employee |At least |The initial |Target )/.test(e.message)?e.message:'Account or target operation failed. Check storage and try again.'})}
};
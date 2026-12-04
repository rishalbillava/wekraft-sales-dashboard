(function(root){
'use strict';
const text=v=>String(v??'').trim();
const meaningful=v=>!!text(v)&&!['na','n/a','nil','nill','-'].includes(text(v).toLowerCase());
function parseDate(v){
 const s=text(v);if(!s)return null;
 let m=s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:\s|$)/);if(!m)return null;
 const d=+m[1],mo=+m[2],y=+m[3],t=new Date(Date.UTC(y,mo-1,d));
 return y>=2000&&y<=2100&&t.getUTCDate()===d&&t.getUTCMonth()===mo-1?t.toISOString().slice(0,10):null;
}
function status(value,type){
 const s=text(value).toLowerCase();if(!s)return 'Needs update';
 if(/partial|not ok|not received|under repair|pending|waiting|need more|insufficient/.test(s))return 'Open';
 if(type==='standby')return s==='received'?'Returned':/received at/.test(s)?'At service centre':'Needs update';
 if(type==='replacement')return /received/.test(s)?'Received':'Needs update';
 if(/^(ok|solved|completed|closed)$/.test(s)||/completed\(|closed|cn issued|credit note/.test(s))return 'Closed';
 if(/dispatch/.test(s))return 'Dispatched';
 if(/uploaded|updated/.test(s))return 'Submitted';
 if(/no data|no replacement|video|photo/.test(s))return 'Needs review';
 return 'Open';
}
const defs={
 log:{sheet:'Service Log',title:'Service log',singular:'service record',date:'Reported',description:'Reported issues, actions taken and resolution history.',columns:[['id','Complaint / reference'],['date','Reported'],['company','Vendor / customer'],['location','Site location'],['product','Product'],['capacity','Capacity'],['serial','Serial number'],['issue','Issue'],['rawStatus','Sheet status'],['status','Dashboard status'],['solved','Solved date'],['action','Action taken'],['reason','Pending reason'],['l1','Online support'],['l2','Site visit'],['l3','Replacement'],['centre','Service centre']]},
 pending:{sheet:'Service Pending',title:'Pending cases',singular:'case record',date:'Pending since',description:'All entries in the pending register, including records already marked completed.',columns:[['id','Case / reference'],['company','Customer'],['date','Pending since'],['age','Days since pending'],['product','Product'],['capacity','Capacity'],['serial','Serial number'],['contact','Contact'],['issue','Technical issue'],['rawStatus','Sheet status'],['status','Dashboard status'],['registered','Registered'],['received','Received at SC'],['dispatched','Dispatch date'],['replacement','Replacement'],['action','Action taken']]},
 modules:{sheet:'Modules Tracking',title:'Module tracking',singular:'module claim',date:'Registered',description:'Module claims, customer follow-up and recorded closure outcomes.',columns:[['id','Case / reference'],['company','Company'],['date','Registered'],['issue','Complaint'],['quantity','Modules'],['rawStatus','Sheet remarks'],['status','Dashboard status'],['contact','Contact'],['category','Complaint category'],['received','Receipt information'],['credit','Credit note information']]},
 complaints:{sheet:'Module Complent',title:'Module complaints',singular:'complaint',date:'Received',description:'Module complaints and upload progress. Submitted does not mean resolved.',columns:[['company','Company'],['date','Received'],['quantity','Damaged modules'],['total','Total quantity'],['issue','Complaint'],['rawStatus','Sheet status'],['status','Dashboard status'],['uploaded','Uploaded'],['contact','Contact']]},
 replacement:{sheet:'Replace',title:'Replacements',singular:'replacement record',date:'Mail date',description:'Replacement movements and original versus replacement serial numbers.',columns:[['company','Company'],['date','Mail date'],['capacity','Capacity'],['serial','Old serial'],['newSerial','Replacement serial'],['customerSerial','Wekraft to customer'],['issue','Reason'],['rawStatus','Sheet status'],['status','Dashboard status'],['invoiceDate','Invoice date'],['dc','Festa DC copy'],['remarks','Remarks']]},
 standby:{sheet:'Standby stocks',title:'Standby dispatches',singular:'standby dispatch',date:'Dispatched',description:'Backup inverter and battery dispatches, client returns and available stock.',columns:[['company','Client'],['date','Dispatched'],['serial','Serial number'],['capacity','Capacity'],['location','Destination'],['contact','Contact'],['rawStatus','Sheet remarks'],['status','Dashboard status'],['received','Received from client'],['repaired','Repaired inverter received'],['remarks','Details']]},
 warehouse:{sheet:'Modules at Wareh',title:'Module warehouse',singular:'warehouse record',date:'Undated',description:'Damaged modules at the warehouse, with serial and pallet traceability.',columns:[['product','Item'],['issue','Description'],['quantity','Quantity'],['serial','Serial number'],['remarks','Remarks'],['mail','Mail recorded'],['invoice','Invoice'],['pallet','Pallet ID']]},
 credits:{sheet:'Modules details(CN Issued)',title:'Module outcomes',singular:'module outcome',date:'Undated',description:'Credit notes and other module outcomes. Only explicit CN Issued rows count as credit notes.',columns:[['company','Company'],['id','Case / reference'],['serial','Serial numbers'],['product','Material'],['rawStatus','Sheet remarks'],['status','Dashboard status'],['quantity','CN module quantity'],['invoice','Invoice'],['pallet','Pallet ID']]}
};
for(const d of Object.values(defs))d.columns.push(['closureBasis','Status basis']);
defs.warehouse.columns.push(['status','Dashboard status']);
function normalize(payload){
 const data={};const rows=n=>payload.sheets[n]?.rows||[];
 function base(type,r,i,o){const source=defs[type].sheet,closure=payload.sheets[source]?.closedRows?.[i+1],sourceClosed=!!closure;return {...o,uid:type+'-'+(i+1),type,source,row:i+1,sourceId:text(r[0]),raw:r,date:text(o.date),dateISO:parseDate(o.date),rawStatus:text(o.rawStatus),sourceClosed,status:sourceClosed?'Closed':status(o.rawStatus,type),closureBasis:sourceClosed?'Green in source sheet · '+closure.cell+' (#'+closure.colour+')':text(o.rawStatus)?'Sheet text · '+text(o.rawStatus):'No closure recorded'};}
 data.log=rows('Service Log').flatMap((r,i)=>i&&meaningful(r[3])?[base('log',r,i,{id:text(r[1])||'LOG · row '+(i+1),date:r[2],company:text(r[3]),location:text(r[4]),product:text(r[5]),capacity:text(r[6]),serial:text(r[9]),issue:text(r[11])||text(r[10])||text(r[13]),action:text(r[13]),l1:text(r[14]),l2:text(r[15]),l3:text(r[16]),rawStatus:r[17],reason:text(r[18]),solved:text(r[19]),centre:text(r[22]),contact:(text(r[3]).match(/(?:\d[\s-]*){10}/)||[])[0]||''})]:[]);
 data.pending=rows('Service Pending').flatMap((r,i)=>i&&meaningful(r[7])&&r[7]!=='Customer name'?[base('pending',r,i,{id:meaningful(r[1])?text(r[1]):'CASE · row '+(i+1),date:r[2],registered:text(r[3]),company:text(r[7]),contact:text(r[8]),product:text(r[4]),capacity:text(r[5]),serial:text(r[6]),issue:text(r[9]),rawStatus:r[10],action:text(r[11]),received:text(r[12]),dispatched:text(r[13]),replacement:text(r[14])})]:[]);
 data.modules=rows('Modules Tracking').flatMap((r,i)=>i&&meaningful(r[1])?[base('modules',r,i,{id:text(r[3])||'MODULE · row '+(i+1),date:r[5],company:text(r[1]),contact:text(r[2]),product:'Solar module',category:text(r[6]),issue:text(r[8])||text(r[7]),quantity:text(r[9]),rawStatus:r[10],received:text(r[13]),credit:text(r[15])})]:[]);
 let inComplaints=true;data.complaints=[];
 rows('Module Complent').forEach((r,i)=>{if(/^Sl no/i.test(text(r[0])))inComplaints=false;if(i&&inComplaints&&meaningful(r[1])&&meaningful(r[4]))data.complaints.push(base('complaints',r,i,{id:'COMPLAINT · row '+(i+1),company:text(r[1]),date:r[0],quantity:text(r[2]),total:text(r[3]),issue:text(r[4]),rawStatus:r[5],uploaded:text(r[6]),contact:text(r[7]),product:'Solar module'}));});
 data.replacement=rows('Replace').flatMap((r,i)=>i&&meaningful(r[2])?[base('replacement',r,i,{id:'REPLACE · row '+(i+1),company:text(r[2]),date:r[1],capacity:text(r[4]),serial:text(r[6]),newSerial:text(r[7]),customerSerial:text(r[8]),issue:text(r[9]),rawStatus:r[10],remarks:text(r[11]),invoiceDate:text(r[3]),dc:text(r[5])})]:[]);
 let section='dispatch',lastProduct='',lastDate='',lastInvoice='';data.standby=[];data.stock=[];data.inventory=[];
 rows('Standby stocks').forEach((r,i)=>{
  if(text(r[1])==='Stock Inverters & Batteries')section='stock';
  if(/^Standby stock from Fest/i.test(text(r[0]))){section='inventory';lastProduct='';lastDate='';lastInvoice='';}
  if(/Taken from Wecraft New stock/i.test(text(r[1]))){section='newstock';lastProduct='';lastDate='';lastInvoice='';}
  if(section==='dispatch'&&i>1&&meaningful(r[4])&&meaningful(r[2]))data.standby.push(base('standby',r,i,{id:'STANDBY · row '+(i+1),company:text(r[4]),date:r[2],serial:text(r[1]),capacity:text(r[6]),location:text(r[7]),contact:text(r[5]),repaired:text(r[8]),rawStatus:r[9],remarks:text(r[10]),received:text(r[11])}));
  if(section==='stock'&&/^\d+$/.test(text(r[0]))&&meaningful(r[1]))data.stock.push({uid:'stock-'+(i+1),product:text(r[1]),model:text(r[2]),total:Number(r[3]),out:Number(r[4]),available:Number(r[5]),row:i+1,source:'Standby stocks'});
  if(['inventory','newstock'].includes(section)&&meaningful(r[2])&&!/serial/i.test(text(r[2]))){if(meaningful(r[1])){lastProduct=text(r[1]);lastDate=text(r[3]);lastInvoice=text(r[4]);}data.inventory.push({uid:'inventory-'+(i+1),product:lastProduct,serial:text(r[2]),date:text(r[3])||lastDate,invoice:text(r[4])||lastInvoice,origin:section==='inventory'?'Fest standby':'Wekraft new stock',row:i+1,source:'Standby stocks'});}
 });
 data.warehouse=rows('Modules at Wareh').flatMap((r,i)=>i>1&&meaningful(r[4])?[base('warehouse',r,i,{id:'WAREHOUSE · row '+(i+1),product:text(r[1])||text(r[2]),issue:text(r[2]),quantity:text(r[3]),serial:text(r[4]),remarks:text(r[5]),mail:text(r[6]),invoice:text(r[7]),pallet:text(r[8])})]:[]);
 data.credits=rows('Modules details(CN Issued)').flatMap((r,i)=>i&&meaningful(r[1])?[base('credits',r,i,{id:text(r[4])||'OUTCOME · row '+(i+1),company:text(r[1]),serial:text(r[2]),product:text(r[3]),rawStatus:r[5],quantity:text(r[6]),invoice:text(r[7]),pallet:text(r[8])})]:[]);
 return data;
}
function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function age(r,now=today()){if(!r.dateISO)return null;return Math.floor((Date.parse(now)-Date.parse(r.dateISO))/86400000);}
function unresolved(r){return !['Closed','Returned','Received'].includes(r.status);}
function issues(data,now=today()){
 const out=[];const add=(r,message,field,value)=>out.push({...r,uid:r.uid+'-'+out.length,message,field,value:value??r[field]??'',issue:message});
 for(const type of Object.keys(defs)){
  const seen=new Map();for(const r of data[type]||[]){
   if(r.date&&!r.dateISO)add(r,'Date needs correction','date');
   if(r.dateISO&&r.dateISO>now)add(r,'Date is in the future','date');
   if(!r.rawStatus&&!r.sourceClosed&&['log','pending','modules','replacement','standby'].includes(type))add(r,'Status not recorded','rawStatus','Blank');
   if(['pending','modules','complaints'].includes(type)&&!meaningful(r.contact))add(r,'Contact not recorded','contact','Blank');
   if(type==='pending'&&!r.date)add(r,'Pending date not recorded','date','Blank');
   if(['pending','replacement','standby'].includes(type)&&!meaningful(r.serial))add(r,'Serial number not recorded','serial','Blank');
   for(const field of ['serial','newSerial','customerSerial'])if(/\d(?:\.\d+)?e[+-]?\d+/i.test(r[field]||''))add(r,'Serial stored in scientific notation',''+field);
   for(const f of ['registered','received','dispatched','solved','uploaded','invoiceDate','repaired'])if(r[f]){const d=parseDate(r[f]);if(!d)add(r,'Date needs correction',f);else if(d>now)add(r,'Date is in the future',f);else if(r.dateISO&&['solved','received','dispatched','uploaded'].includes(f)&&d<r.dateISO)add(r,'Date is before the reported date',f);}
   if(type==='pending'&&r.dispatched&&!r.rawStatus&&!r.sourceClosed)add(r,'Dispatch date present; status blank','rawStatus','Blank');
   const key=type==='modules'&&meaningful(r.id)&&!r.id.includes('row')?r.id:type==='pending'&&meaningful(r.serial)?r.id+'|'+r.serial:null;
   if(key){if(seen.has(key))add(r,'Repeated case reference: verify source','id');else seen.set(key,true);}
  }
 }
 for(const r of data.stock)if(r.total-r.out!==r.available)add({...r,type:'standby'},'Stock figures do not reconcile','available');
 for(const r of data.inventory){const d=parseDate(r.date);if(r.date&&!d)add({...r,type:'standby'},'Date needs correction','date');else if(d>now)add({...r,type:'standby'},'Date is in the future','date');}
 return out;
}
root.WK={defs,parseDate,status,normalize,today,age,unresolved,issues,text,meaningful};
})(typeof window==='undefined'?globalThis:window);

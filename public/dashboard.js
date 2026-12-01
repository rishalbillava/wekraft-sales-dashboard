'use strict';
const data=[], el=id=>document.getElementById(id),nf=new Intl.NumberFormat('en-IN'),rf=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}),rupees=x=>'₹'+rf.format(x/100),fmt=x=>x>=1e9?'₹'+(x/1e9).toFixed(2)+' Cr':x>=1e7?'₹'+(x/1e7).toFixed(2)+' L':rupees(x),mo=m=>new Date(m+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'}),months=[];
const sum=(rs,k=3)=>rs.reduce((a,r)=>a+r[k],0);
function group(rs,k){let g=new Map();rs.forEach(r=>g.set(r[k],(g.get(r[k])||0)+r[3]));return [...g].sort((a,b)=>b[1]-a[1])}
function put(id,str){el(id).textContent=str}
function draw(){const m=el('month').value,p=el('product').value,who=el('person').value;const day=el('day').value;const sel=data.filter(r=>(!day||day===r[6])&&(!m||m===r[0])&&(!p||p===r[2])&&(!who||who===r[1]));
const total=sum(sel),un=sum(sel.filter(r=>r[1]==='Unassigned'));put('total',fmt(total));put('exact',rupees(total));put('count',nf.format(sum(sel,4)));put('missing',nf.format(sum(sel,5))+' missing invoice values');put('unassigned',fmt(un));put('share',(total?100*un/total:0).toFixed(1)+'% of selected sales');put('assigned',rupees(total-un));
const people=group(sel.filter(r=>r[1]!=='Unassigned'),1);el('rank').replaceChildren();people.forEach(([name,value],i)=>{const b=document.createElement('button');b.className='rankrow';b.setAttribute('aria-pressed',name===who);b.innerHTML='<span class="num"></span><span class="name"></span><span class="track"><span class="fill" style="display:block"></span></span><span class="money"></span>';b.children[0].textContent=i+1;b.children[1].textContent=name;b.querySelector('.fill').style.width=(people[0][1]?value/people[0][1]*100:0)+'%';b.children[3].textContent=rupees(value);b.onclick=()=>{el('person').value=who===name?'':name;draw()};el('rank').append(b)});if(!people.length)put('rank','No assigned sales for these filters.');
const scope=(day?dateLabel(day)+' · ':'')+(who||'All salespeople')+' · '+(p||'All products');put('scope',scope+' · ₹ crore');put('mixscope',(who||'All salespeople')+' · '+(day?dateLabel(day):m?mo(m):'All months'));
const axis=day?[day.slice(0,7)]:m?[m]:months,vals=axis.map(z=>sum(sel.filter(r=>r[0]===z))),max=Math.max(...vals,0),left=37,top=14,bottom=137,right=426,xx=i=>left+(right-left)*(i+.5)/axis.length,yy=v=>bottom-(bottom-top)*v/(max||1),bw=Math.min(40,(right-left)/axis.length*.72);
let s='<svg class="chart" viewBox="0 0 443 165" role="img" aria-label="Recorded sales by month">';[0,.5,1].forEach(f=>{s+='<line x1="37" x2="430" y1="'+yy(max*f)+'" y2="'+yy(max*f)+'" stroke="#dae6df"/><text x="32" text-anchor="end" y="'+(yy(max*f)+4)+'">'+(max*f/1e9).toFixed(1)+'</text>'});
axis.forEach((v,i)=>{const h=bottom-yy(vals[i]);s+='<rect x="'+(xx(i)-bw/2)+'" y="'+yy(vals[i])+'" width="'+bw+'" height="'+h+'" rx="2" fill="'+(vals[i]===max?'#195c4b':'#6ab59b')+'"><title>'+mo(v)+' · '+rupees(vals[i])+'</title></rect>';if(axis.length===1||i===0||i===6||i===12||i===18)s+='<text x="'+xx(i)+'" y="157" text-anchor="middle">'+mo(v).replace(' 20',' ’')+'</text>'});el('trend').innerHTML=s+'</svg>';put('peak',max?(axis.length===1?'Selected month':'Highest month')+' · '+mo(axis[vals.indexOf(max)])+' · '+rupees(max):'No recorded sales for these filters.');
el('mix').replaceChildren();group(sel,2).forEach(([name,v])=>{const a=document.createElement('div');a.className='mix';a.innerHTML='<span></span><span class="track"><span class="fill" style="display:block"></span></span><span></span>';a.children[0].textContent=name;a.querySelector('.fill').style.width=(total?100*v/total:0)+'%';a.children[2].textContent=fmt(v);a.title=rupees(v);el('mix').append(a)});if(!sel.length)put('mix','No invoice rows for these filters.');}
const dateLabel=iso=>new Date(iso+'T00:00:00Z').toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
let password='',book=null,handle=null,lastStamp='',polling=false;
function setSelect(id,values,all,display=x=>x){
 const s=el(id),old=s.value;s.replaceChildren(new Option(all,''));values.forEach(v=>s.add(new Option(display(v),v)));s.value=values.includes(old)?old:'';
}
function updateDays(){
 const m=el('month').value;
 setSelect('day',[...new Set(data.filter(r=>!m||m===r[0]).map(r=>r[6]))].sort().reverse(),'All days',dateLabel);
}
function show(b){
 const sync=b.cloudSync;
 put('cloudStatus',sync ? 'OneDrive '+(sync.ok?'checked':'refresh failed')+' · '+new Date(sync.at).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})+' IST' : 'First OneDrive sync pending');
 book=b;data.length=0;b.result.forEach(r=>data.push(r));months.splice(0,months.length,...[...new Set(data.map(r=>r[0]))].sort());
 setSelect('month',months,'All months',mo);updateDays();
 setSelect('person',[...new Set(data.map(r=>r[1]))].sort(),'All salespeople');
 setSelect('product',[...new Set(data.map(r=>r[2]))].sort(),'All products');
 put('coverage','Invoice sales · '+dateLabel(b.first)+' – '+dateLabel(b.last));
 renderDispatch(b);renderRegions(b.regions||{});renderCustomers(b);draw();el('dashboard').hidden=false;el('login').hidden=true;
}
let customerPageIndex=0,customerDraw=()=>{};
const companyKey=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
function renderCustomers(b){
 const sources=[{code:'MAIN',label:'Main',report:b,ok:b.cloudSync?.ok!==false},
 ...['AP','UP'].map(code=>({code,label:code,report:b.regions?.[code]?.report,ok:b.regions?.[code]?.ok!==false}))];
 const ready=sources.filter(s=>Array.isArray(s.report?.customerPurchases));
 const rows=ready.flatMap(s=>s.report.customerPurchases);
 const master=new Map((b.customerMaster||[]).map(r=>[companyKey(r[0]),r]));
 const companies=new Map([...master].map(([k,r])=>[k,{name:r[0],state:r[1],owner:r[2],rows:[],master:true}]));
 for(const r of rows){
   const key=companyKey(r[1]);
   if(!companies.has(key))companies.set(key,{name:r[1],state:'Unknown / not in master',owner:'',rows:[],master:false});
   companies.get(key).rows.push(r);
 }
 const sorted=(arr)=>[...new Set(arr)].sort((a,b)=>a.localeCompare(b));
 const periods=sorted(ready.flatMap(s=>s.report.result.map(r=>r[0]))).reverse();
 setSelect('customerMonth',periods,'All recorded months',mo);
 setSelect('customerState',sorted([...companies.values()].map(c=>c.state)),'All states');
 setSelect('customerMaterial',sorted(rows.map(r=>r[2])),'All purchased materials');
 setSelect('customerPerson',sorted([...rows.map(r=>r[3]),...[...companies.values()].map(c=>c.owner).filter(Boolean)]),'All salespeople');
 const coverage=ready.map(s=>s.label+' '+dateLabel(s.report.first)+' – '+dateLabel(s.report.last)+(s.ok?'':' (last saved)')).join(' · ');
 put('customerCoverage',(master.size?nf.format(master.size)+' master companies. ':'Customer master not imported. ')+(coverage||'Purchase details pending first sync.')+' Exact normalized name matches; dates reflect invoice records, not physical dispatch. Missing sources: '+(sources.filter(s=>!ready.includes(s)).map(s=>s.label).join(', ')||'none')+'.');
 function drawCustomers(){
   const m=el('customerMonth').value,state=el('customerState').value,status=el('customerStatus').value,material=el('customerMaterial').value,person=el('customerPerson').value,search=companyKey(el('customerSearch').value);
   const entries=[];
   function hasCoverage(code){
     const s=ready.find(s=>s.code===code);
     return Boolean(s&&s.ok&&(!m||s.report.result.some(r=>r[0]===m)));
   }
   for(const c of companies.values()){
     const matched=c.rows.filter(r=>!m||r[0]===m);
     const required=c.state==='Karnataka'?['MAIN']:c.state==='Andhra Pradesh'?['AP']:c.state==='Uttar Pradesh'?['UP']:['MAIN','AP','UP'];
     const classification=matched.length?'yes':c.master&&required.every(hasCoverage)?'no':'unknown';
     const materials=sorted(matched.map(r=>r[2]));
     const pairs=sorted(matched.map(r=>r[2]+' — '+r[3]));
     const history=c.rows.filter(r=>!m||r[0]<=m).slice().sort((a,b)=>b[4].localeCompare(a[4]));
     const last=matched.map(r=>r[4]).sort().pop()||'';
     if(state&&c.state!==state||search&&!companyKey(c.name).includes(search)||status&&status!==classification||material&&!materials.includes(material)||person&&c.owner!==person&&!matched.some(r=>r[3]===person)&&!(classification!=='yes'&&history[0]?.[3]===person))continue;
     entries.push({c,classification,materials,pairs,last,history});
   }
   entries.sort((a,b)=>a.c.name.localeCompare(b.c.name));
   const counts={yes:0,no:0,unknown:0};entries.forEach(e=>counts[e.classification]++);
   put('customerCounts',nf.format(entries.length)+' companies · '+nf.format(counts.yes)+' purchased · '+nf.format(counts.no)+' no matched purchase · '+nf.format(counts.unknown)+' unknown');
   const pageSize=50,pages=Math.max(1,Math.ceil(entries.length/pageSize));customerPageIndex=Math.min(customerPageIndex,pages-1);
   const table=el('customerRows');table.replaceChildren();
   for(const {c,classification,materials,pairs,last,history} of entries.slice(customerPageIndex*pageSize,(customerPageIndex+1)*pageSize)){
     const tr=table.insertRow();
     const statusLabel=classification==='yes'?'Purchased':classification==='no'?'No matched purchase':'Unknown / incomplete';
     [c.name,c.state,statusLabel,materials.join(', ')||'—',pairs.join('; ')||(history[0]?'Last recorded: '+history[0][3]+' ('+dateLabel(history[0][4])+')':'No invoice salesperson recorded'),c.owner||'Not assigned in master',last?dateLabel(last):'—'].forEach((v,i)=>{const cell=tr.insertCell();cell.textContent=v;if(i===2)cell.className='customer-status-'+classification});
   }
   if(!entries.length){const tr=table.insertRow(),cell=tr.insertCell();cell.colSpan=7;cell.textContent='No companies match these filters.'}
   put('customerPage','Page '+(customerPageIndex+1)+' of '+pages);
   el('customerPrev').disabled=customerPageIndex===0;el('customerNext').disabled=customerPageIndex>=pages-1;
 }
 customerDraw=drawCustomers;drawCustomers();
}
for(const id of ['customerMonth','customerState','customerStatus','customerMaterial','customerPerson','customerSearch']){
 const e=el(id);e[id==='customerSearch'?'oninput':'onchange']=()=>{customerPageIndex=0;customerDraw()};
}
el('customerPrev').onclick=()=>{customerPageIndex=Math.max(0,customerPageIndex-1);customerDraw()};
el('customerNext').onclick=()=>{customerPageIndex++;customerDraw()};
el('importMaster').onclick=()=>{if(!el('publisherKey').value){put('updateStatus','Enter publisher key first.');return}el('masterUpload').click()};
el('masterUpload').onchange=async e=>{
 try{
   const file=e.target.files[0];if(!file)return;
   const rows=JSON.parse(await file.text());
   await api('POST',{customerMaster:rows});show(await api());put('updateStatus','Customer master published.');
 }catch(e){put('updateStatus',e.message)}finally{el('masterUpload').value=''}
};
function renderRegions(regions){
 for(const [code,name] of [['AP','Andhra Pradesh'],['UP','Uttar Pradesh']]){
   const panel=el('region'+code),old=panel.querySelector('select')?.value;panel.replaceChildren();
   const source=regions[code]||{},report=source.report;
   function add(tag,value,parent=panel){const e=document.createElement(tag);e.textContent=value;parent.append(e);return e}
   add('h3',name);
   if(!report){add('p',!source.configured?'Source not configured.':source.ok===false?'Refresh failed — check workbook format or access.':'Waiting for first successful sync.');continue}
   add('p',(source.ok===false?'Refresh failed; showing last saved data. ':'')+'Invoice dates: '+dateLabel(report.first)+' – '+dateLabel(report.last));
   const select=add('select','');select.setAttribute('aria-label',name+' report month');select.add(new Option('All months',''));
   const periods=[...new Set(report.result.map(r=>r[0]))].sort().reverse();periods.forEach(m=>select.add(new Option(mo(m),m)));if(periods.includes(old))select.value=old;
   const body=add('div','');
   function drawRegion(){
     body.replaceChildren();const m=select.value,rows=report.result.filter(r=>!m||r[0]===m);
     add('h3',rupees(sum(rows)),body);add('p',nf.format(sum(rows,4))+' invoice rows',body);
     const table=add('table','',body);table.className='dispatch-table';
     const header=table.createTHead().insertRow();['Salesperson','Sales'].forEach(v=>{const th=document.createElement('th');th.scope='col';th.textContent=v;header.append(th)});
     const tb=table.createTBody();for(const [p,v] of group(rows,1)){const tr=tb.insertRow();[p,rupees(v)].forEach(x=>tr.insertCell().textContent=x)}
     const summaries=m?(report.monthlyDispatches||[]).filter(d=>d.period===m):[];
     if(!m&&report.dispatch){const d=report.dispatch;summaries.push({period:'Daily · '+dateLabel(d.day),list:d.list.map(r=>r.slice(1)),stated:d.stated})}
     if(!m)summaries.push(...(report.monthlyDispatches||[]));
     for(const d of summaries){
       add('h3',(/^\d{4}-\d{2}$/.test(d.period)?mo(d.period):d.period)+' dispatches',body);
       add('p',nf.format(d.stated[0])+' dispatches · '+rupees(d.stated[1]),body);
       const t=add('table','',body);t.className='dispatch-table';const h=t.createTHead().insertRow();
       ['Salesperson','Dispatches','Value'].forEach(v=>{const th=document.createElement('th');th.scope='col';th.textContent=v;h.append(th)});
       const b=t.createTBody();for(const [p,n,v] of d.list.slice().sort((a,b)=>b[1]-a[1])){const tr=b.insertRow();[p,nf.format(n),rupees(v)].forEach(x=>tr.insertCell().textContent=x)}
     }
     if(!summaries.length)add('p','No validated dispatch summary for this selection. Invoice rows are not dispatch counts.',body);
   }
   select.onchange=drawRegion;drawRegion();
 }
}
function renderDispatch(b){
 const panel=el('dispatchPanel'),previous=panel.querySelector('select')?.value;panel.replaceChildren();
 const title=document.createElement('h2');title.textContent='Dispatches by salesperson';panel.append(title);
 const sub=document.createElement('p');sub.className='sub';sub.textContent='Combined Karnataka, Andhra Pradesh and Uttar Pradesh. Independent of invoice filters.';panel.append(sub);
 const reports=[];
 if(b.dispatch)reports.push({key:'daily',label:'Daily · '+dateLabel(b.dispatch.day),list:b.dispatch.list.map(r=>r.slice(1)),stated:b.dispatch.stated});
 for(const d of (b.monthlyDispatches||[]).slice().reverse())reports.push({key:d.period,label:'Monthly · '+mo(d.period),list:d.list,stated:d.stated});
 if(!reports.length){const p=document.createElement('p');p.textContent='No reconciled dispatch summary is available.';panel.append(p);return}
 const label=document.createElement('label');label.textContent='Report period ';
 const select=document.createElement('select');select.setAttribute('aria-label','Dispatch report period');
 reports.forEach(r=>select.add(new Option(r.label,r.key)));if(reports.some(r=>r.key===previous))select.value=previous;
 label.append(select);panel.append(label);
 const body=document.createElement('div');panel.append(body);
 function render(){
   const report=reports.find(r=>r.key===select.value);body.replaceChildren();
   const totals=document.createElement('p');totals.className='dispatch-totals';totals.textContent=nf.format(report.stated[0])+' dispatches · '+rupees(report.stated[1]);body.append(totals);
   const table=document.createElement('table');table.className='dispatch-table';
   const header=table.createTHead().insertRow();
   ['Salesperson','Dispatches','Dispatch value'].forEach(v=>{const th=document.createElement('th');th.scope='col';th.textContent=v;header.append(th)});
   const tbody=table.createTBody();
   for(const [name,count,amount] of report.list.slice().sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))){
     const row=tbody.insertRow();[name,nf.format(count),rupees(amount)].forEach(v=>row.insertCell().textContent=v);
   }
   const total=table.createTFoot().insertRow();['Total',nf.format(report.stated[0]),rupees(report.stated[1])].forEach(v=>total.insertCell().textContent=v);
   body.append(table);
 }
 select.onchange=render;render();
 if(!b.monthlyDispatches?.length){const p=document.createElement('p');p.className='small';p.textContent='Monthly dispatch reports appear after a successful sync of a workbook containing a reconciled monthly summary.';panel.append(p)}
}
async function api(method='GET',b){
 const response=await fetch('/api/report',{method,cache:'no-store',headers:{Authorization:'Bearer '+password,...(b?{'Content-Type':'application/json','X-Publisher-Key':el('publisherKey').value}:{})},body:b?JSON.stringify(b):undefined});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Report unavailable');return result;
}
async function shareFile(file){
 const parsed=await readSalesWorkbook(file);await api('POST',parsed);show(await api());put('updateStatus','Published through '+dateLabel(parsed.last)+' · '+file.name);
}
el('loginForm').onsubmit=async e=>{e.preventDefault();password=el('teamPassword').value;try{show(await api());el('teamPassword').value='';put('loginStatus','')}catch(e){put('loginStatus',e.message)}};
el('publish').onclick=async()=>{try{
 if(!el('publisherKey').value)throw Error('Enter your publisher key first.');
 if(!window.showOpenFilePicker){el('upload').click();return}
 const [h]=await showOpenFilePicker({types:[{description:'Excel workbook',accept:{'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':['.xlsx']}}]});
 const file=await h.getFile();await shareFile(file);handle=h;lastStamp=file.lastModified+'-'+file.size;
 }catch(e){if(e.name!=='AbortError')put('updateStatus',e.message)}};
el('upload').onchange=async e=>{try{if(e.target.files[0])await shareFile(e.target.files[0])}catch(e){put('updateStatus',e.message)}finally{e.target.value=''}};
async function check(){
 if(!book||polling)return;polling=true;try{
 if(handle){const f=await handle.getFile(),stamp=f.lastModified+'-'+f.size;if(stamp!==lastStamp){await shareFile(f);lastStamp=stamp;return}}
 show(await api());put('syncStatus','Last checked '+new Date().toLocaleTimeString('en-IN'));
 }catch(e){put('syncStatus','Refresh failed · '+e.message)}finally{polling=false}
}
el('refresh').onclick=check;setInterval(check,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
el('month').onchange=()=>{el('day').value='';updateDays();draw()};for(const id of ['day','product','person'])el(id).onchange=draw;
el('latest').onclick=()=>{el('month').value=book.last.slice(0,7);updateDays();el('day').value=book.last;draw()};
el('reset').onclick=()=>{for(const k of ['month','day','person','product'])el(k).value='';updateDays();draw()};

async function cloudAction(connect){
 const status=el('updateStatus'),button=el(connect?'connectCloud':'syncCloud');
 button.disabled=true;status.textContent=connect?'Opening Microsoft sign-in…':'Reading the OneDrive workbook…';
 try{
  const response=await fetch(connect?'/api/onedrive':'/api/refresh',{method:'POST',headers:{'X-Publisher-Key':el('publisherKey').value}});
  const result=await response.json();if(!response.ok)throw Error(result.error);
  if(connect){location.assign(result.url);return}
  show(await api());status.textContent=(result.unchanged?'Already current':'Updated')+' through '+dateLabel(result.latest)+'.';
 }catch(e){status.textContent=e.message}finally{button.disabled=false}
}
el('connectCloud').onclick=()=>cloudAction(true);
el('syncCloud').onclick=()=>cloudAction(false);
if(new URLSearchParams(location.search).get('onedrive')==='connected'){
 el('updateStatus').textContent='OneDrive connected. Select Sync OneDrive now to check the first refresh.';
 el('updateStatus').closest('details').open=true;
 history.replaceState(null,'','/');
}

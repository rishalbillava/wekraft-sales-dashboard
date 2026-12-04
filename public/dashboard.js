'use strict';
const data=[], el=id=>document.getElementById(id),nf=new Intl.NumberFormat('en-IN'),rf=new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}),rupees=x=>'₹'+rf.format(x/100),fmt=x=>x>=1e9?'₹'+(x/1e9).toFixed(2)+' Cr':x>=1e7?'₹'+(x/1e7).toFixed(2)+' L':rupees(x),mo=m=>new Date(m+'-01T00:00:00Z').toLocaleDateString('en-IN',{month:'short',year:'numeric',timeZone:'UTC'}),months=[];
const sum=(rs,k=3)=>rs.reduce((a,r)=>a+r[k],0);
const canonicalProduct=v=>/^B\s*&\s*[QOS]$/i.test(String(v).trim())?'B&S':v;
function normalizeProducts(rows){return rows.map(r=>{const x=r.slice();x[2]=canonicalProduct(x[2]);return x})}
function productOrder(values){const order=['Module','Inverter','B&S'];return [...values].sort((a,b)=>(order.includes(a)?order.indexOf(a):99)-(order.includes(b)?order.indexOf(b):99)||a.localeCompare(b))}

function group(rs,k){let g=new Map();rs.forEach(r=>g.set(r[k],(g.get(r[k])||0)+r[3]));return [...g].sort((a,b)=>b[1]-a[1])}
function put(id,str){el(id).textContent=str}
function draw(){const m=el('month').value,p=el('product').value,who=el('person').value;const day=el('day').value;const sel=data.filter(r=>(!day||day===r[6])&&(!m||m===r[0])&&(!p||p===r[2])&&(!who||who===r[1]));
const total=sum(sel),un=sum(sel.filter(r=>r[1]==='Unassigned'));put('total',fmt(total));put('exact',rupees(total));put('count',nf.format(sum(sel,4)));put('missing',nf.format(sum(sel,5))+' missing invoice values');put('unassigned',fmt(un));put('share',(total?100*un/total:0).toFixed(1)+'% of selected sales');put('assigned',rupees(total-un));
const people=group(sel.filter(r=>r[1]!=='Unassigned'),1);el('rank').replaceChildren();people.forEach(([name,value],i)=>{const b=document.createElement('button');b.className='rankrow';b.setAttribute('aria-pressed',name===who);b.innerHTML='<span class="num"></span><span class="name"></span><span class="track"><span class="fill" style="display:block"></span></span><span class="money"></span>';b.children[0].textContent=i+1;b.children[1].textContent=name;b.querySelector('.fill').style.width=(people[0][1]?value/people[0][1]*100:0)+'%';b.children[3].textContent=rupees(value);b.onclick=()=>{el('person').value=who===name?'':name;draw()};el('rank').append(b)});if(!people.length)put('rank','No assigned sales for these filters.');
const scope=(day?dateLabel(day)+' · ':'')+(who||'All salespeople')+' · '+(p||'All products');put('scope',scope+' · ₹ crore');put('mixscope',(who||'All salespeople')+' · '+(day?dateLabel(day):m?mo(m):'All months'));
const axis=day?[day.slice(0,7)]:m?[m]:months,vals=axis.map(z=>sum(sel.filter(r=>r[0]===z))),max=Math.max(...vals,0),left=37,top=14,bottom=137,right=426,xx=i=>left+(right-left)*(i+.5)/axis.length,yy=v=>bottom-(bottom-top)*v/(max||1),bw=Math.min(40,(right-left)/axis.length*.72);
let s='<svg class="chart" viewBox="0 0 443 165" role="img" aria-label="Recorded sales by month">';[0,.5,1].forEach(f=>{s+='<line x1="37" x2="430" y1="'+yy(max*f)+'" y2="'+yy(max*f)+'" stroke="#263950"/><text x="32" text-anchor="end" y="'+(yy(max*f)+4)+'">'+(max*f/1e9).toFixed(1)+'</text>'});
axis.forEach((v,i)=>{const h=bottom-yy(vals[i]);s+='<rect x="'+(xx(i)-bw/2)+'" y="'+yy(vals[i])+'" width="'+bw+'" height="'+h+'" rx="2" fill="'+(vals[i]===max?'#40c4de':'#527fd1')+'"><title>'+mo(v)+' · '+rupees(vals[i])+'</title></rect>';if(axis.length===1||i===0||i===6||i===12||i===18)s+='<text x="'+xx(i)+'" y="157" text-anchor="middle">'+mo(v).replace(' 20',' ’')+'</text>'});el('trend').innerHTML=s+'</svg>';put('peak',max?(axis.length===1?'Selected month':'Highest month')+' · '+mo(axis[vals.indexOf(max)])+' · '+rupees(max):'No recorded sales for these filters.');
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
 book=b;data.length=0;normalizeProducts(b.result).forEach(r=>data.push(r));months.splice(0,months.length,...[...new Set(data.map(r=>r[0]))].sort());
 setSelect('month',months,'All months',mo);updateDays();
 setSelect('person',[...new Set(data.map(r=>r[1]))].sort(),'All salespeople');
 setSelect('product',productOrder(new Set(data.map(r=>r[2]))),'All products');
 put('coverage','Invoice sales · '+dateLabel(b.first)+' – '+dateLabel(b.last));
 renderDispatch(b);renderRegions(b.regions||{});renderCustomers(b);renderOverall(b);renderIntelligence(b);draw();el('dashboard').hidden=false;el('login').hidden=true;document.body.classList.add('signed-in');activatePage(activePage,false);
}
let activePage='executive',customerPageIndex=0,customerDraw=()=>{};
const titles={'service-overview':"Service overview",'service-log':"Service log",'service-pending':"Pending service cases",'service-modules':"Module tracking",'service-complaints':"Module complaints",'service-replacement':"Replacements",'service-standby':"Service standby stock",'service-warehouse':"Module warehouse",'service-credits':"Module outcomes",'service-quality':"Service data quality",executive:'Executive command centre',targets:'Targets & leaderboard',followup:'Customer intelligence',growth:'Growth & smart insights',quality:'Data quality & reconciliation',employees:'Employee access',overview:'Sales overview',overall:'All-region salesperson performance',dispatch:'Daily dispatches',monthly:'Monthly dispatches',customers:'All companies',buyers:'Purchased this month',nonbuyers:'Not purchased this month',top:'Top 20 companies',regions:'Regional sales reports',settings:'Data & synchronization'};
const currentMonth=()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date());
function node(tag,value,parent,cls){const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;if(parent)parent.append(n);return n}
function bars(parent,items,format=n=>nf.format(n)){
 const list=node('div',null,parent,'chart-bars'),max=Math.max(1,...items.map(x=>Math.abs(x[1])));
 if(!items.length){node('p','No records for this selection.',list,'sub');return}
 for(const [label,v] of items){const row=node('div',null,list,'chart-bar');node('span',label,row);const track=node('span',null,row,'track'),fill=node('span',null,track,'fill');fill.style.width=Math.min(100,100*Math.abs(v)/max)+'%';if(v<0)fill.classList.add('negative-bar');row.title=label+' · '+format(v);node('strong',format(v),row)}
}
function makeTable(parent,headers,rows){const wrap=node('div',null,parent,'table-scroll'),table=node('table',null,wrap,'dispatch-table'),head=table.createTHead().insertRow();headers.forEach(x=>{const c=node('th',x,head);c.scope='col'});const body=table.createTBody();for(const r of rows){const tr=body.insertRow();r.forEach(x=>tr.insertCell().textContent=x)}return table}
function activatePage(page,reset=true){
 if(page.startsWith('service-')&&(!book||!['admin','manager','legacy'].includes(book.viewer?.role)))page='executive';
 if(['settings','employees'].includes(page)&&book?.viewer&&!['admin','legacy'].includes(book.viewer.role))page='executive';activePage=page;const customer=['customers','buyers','nonbuyers','top'].includes(page),view=page.startsWith('service-')?'service':customer?'customers':page;
 for(const e of document.querySelectorAll('[data-view]'))e.hidden=e.dataset.view!==view;
 for(const e of document.querySelectorAll('[data-page]')){e.classList.toggle('active',e.dataset.page===page);if(e.dataset.page===page)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current')}
 put('pageTitle',titles[page]);window.ServiceWorkspace?.select(page,book?.viewer,password);document.body.classList.toggle('service-active',page.startsWith('service-'));if(page.startsWith('service-'))put('coverage','Service operations · Connected Google Sheets workbook');else if(book)put('coverage','Invoice sales · '+dateLabel(book.first)+' – '+dateLabel(book.last));if(page==='employees'&&book&&reset)renderEmployees(book);el('customerGraph').hidden=page!=='top';
 if(customer&&reset){
   el('customerStatus').value=page==='buyers'||page==='top'?'yes':page==='nonbuyers'?'no':'';
   if(page!=='customers')el('customerMonth').value=currentMonth();if(page==='top')el('customerSort').value='sales';
   customerPageIndex=0;customerDraw();
 }else if(customer){customerDraw()}
}
for(const e of document.querySelectorAll('[data-page]'))e.onclick=()=>activatePage(e.dataset.page);

const companyKey=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
function sourceReports(b){return [
 {code:'MAIN',label:'Main / Karnataka',report:b,ok:b.cloudSync?.ok!==false},
 ...[['AP','Andhra Pradesh'],['UP','Uttar Pradesh']].map(([code,label])=>({code,label,report:b.regions?.[code]?.report,ok:b.regions?.[code]?.ok!==false,configured:b.regions?.[code]?.configured}))
]}
function renderCustomers(b){
 const sources=sourceReports(b),ready=sources.filter(s=>Array.isArray(s.report?.customerPurchases));
 const selectedSource=el('customerSource').value||'ALL',wanted=sources.filter(s=>selectedSource==='ALL'||s.code===selectedSource),selected=ready.filter(s=>wanted.includes(s));
 const rows=selected.flatMap(s=>normalizeProducts(s.report.customerPurchases));
 const master=new Map((b.customerMaster||[]).map(r=>[companyKey(r[0]),r]));
 const companies=new Map([...master].filter(([k,r])=>selectedSource==='ALL'||(selectedSource==='MAIN'?!['Andhra Pradesh','Uttar Pradesh'].includes(r[1]):r[1]===(selectedSource==='AP'?'Andhra Pradesh':'Uttar Pradesh'))).map(([k,r])=>[k,{name:r[0],state:r[1],owner:r[2],rows:[],master:true}]));
 for(const r of rows){const key=companyKey(r[1]);if(!companies.has(key)){const match=master.get(key);companies.set(key,{name:match?.[0]||r[1],state:match?.[1]||'Unknown / not in master',owner:match?.[2]||'',rows:[],master:Boolean(match)})}companies.get(key).rows.push(r)}
 const sorted=arr=>[...new Set(arr)].sort((a,b)=>a.localeCompare(b));
 const periods=sorted([currentMonth(),...selected.flatMap(s=>s.report.result.map(r=>r[0]))]).reverse();
 setSelect('customerMonth',periods,'All recorded months',mo);
 setSelect('customerState',sorted([...companies.values()].map(c=>c.state)),'All states');
 setSelect('customerMaterial',productOrder(new Set(rows.map(r=>r[2]))),'All materials');
 setSelect('customerPerson',sorted([...rows.map(r=>r[3]),...[...companies.values()].map(c=>c.owner).filter(Boolean)]),'All salespeople');
 const coverage=selected.map(s=>s.label+' '+dateLabel(s.report.first)+' – '+dateLabel(s.report.last)+(s.ok?'':' (last saved)')).join(' · ');
 const missing=wanted.filter(s=>!selected.includes(s)).map(s=>s.label);
 const legacy=selected.some(s=>s.report.customerPurchases.some(r=>r.length!==10));
 put('customerCoverage',(master.size?nf.format(master.size)+' master companies. ':'Customer master not imported. ')+(coverage||'Purchase details pending first sync.')+(missing.length?' · Missing sources: '+missing.join(', '):'')+(legacy?' · Older company data contains positive invoices only; sync for all rows.':'')+' *Dispatch = retained invoice row, not verified shipment. Company names matched exactly after normalization.'+(selectedSource==='ALL'?' Combined figures add the available workbooks; cross-workbook duplicates cannot yet be verified.':''));
 function drawCustomers(){
   const m=el('customerMonth').value,state=el('customerState').value,status=el('customerStatus').value,material=el('customerMaterial').value,person=el('customerPerson').value,search=companyKey(el('customerSearch').value),sort=el('customerSort').value;
   const entries=[];
   function hasCoverage(code){const s=selected.find(s=>s.code===code);return Boolean(s&&s.ok&&(!m||s.report.result.some(r=>r[0]===m)))}
   for(const c of companies.values()){
     const periodRows=c.rows.filter(r=>!m||r[0]===m),positive=periodRows.filter(r=>r[5]>0);
     const required=c.state==='Karnataka'?['MAIN']:c.state==='Andhra Pradesh'?['AP']:c.state==='Uttar Pradesh'?['UP']:['MAIN','AP','UP'];
     const covered=c.master&&(selectedSource==='ALL'?wanted.every(s=>hasCoverage(s.code)):required.includes(selectedSource)&&hasCoverage(selectedSource));
     const classification=positive.length?'yes':covered?'no':'unknown';
     const matched=periodRows.filter(r=>(!material||r[2]===material)&&(!person||r[3]===person));
     const history=c.rows.filter(r=>r[5]>0&&(!m||r[0]<=m)).slice().sort((a,b)=>b[4].localeCompare(a[4]));
     if(state&&c.state!==state||search&&!companyKey(c.name).includes(search)||status&&status!==classification||material&&!matched.length||person&&!matched.length&&c.owner!==person&&!(classification!=='yes'&&history[0]?.[3]===person))continue;
     const materials=sorted(matched.filter(r=>r[5]>0).map(r=>r[2])),pairs=sorted(matched.map(r=>r[2]+' — '+r[3]));
     const last=matched.filter(r=>r[5]>0).map(r=>r[4]).sort().pop()||'';
     const freq=matched.reduce((a,r)=>a+(r.length===10?r[7]:r[5]),0),value=matched.reduce((a,r)=>a+(r.length===10?r[8]:(r[6]||0)),0);
     const hasValue=matched.every(r=>r.length>=7),known=matched.length>0||classification==='no';
     entries.push({c,classification,materials,pairs,last,history,freq,value,hasValue,known});
   }
   const bySales=(a,b)=>Number(b.known&&b.hasValue)-Number(a.known&&a.hasValue)||b.value-a.value||b.freq-a.freq||a.c.name.localeCompare(b.c.name);
   const byCount=(a,b)=>Number(b.known)-Number(a.known)||b.freq-a.freq||b.value-a.value||a.c.name.localeCompare(b.c.name);
   entries.sort(sort==='dispatch'?byCount:sort==='name'&&activePage!=='top'?(a,b)=>a.c.name.localeCompare(b.c.name):bySales);
   const graph=el('customerGraph');graph.replaceChildren();
   if(activePage==='top'){
     const layout=node('div',null,graph,'performance-charts'),salesChart=node('section',null,layout,'panel'),dispatchChart=node('section',null,layout,'panel');
     node('h3','Top 20 · Recorded sales',salesChart);bars(salesChart,entries.filter(e=>e.known&&e.hasValue&&e.value>0).sort(bySales).slice(0,20).map(e=>[e.c.name,e.value]),fmt);
     node('h3','Top 20 · Dispatch count',dispatchChart);bars(dispatchChart,entries.filter(e=>e.known&&e.freq>0).sort(byCount).slice(0,20).map(e=>[e.c.name,e.freq]));
   }
   const counts={yes:0,no:0,unknown:0};entries.forEach(e=>counts[e.classification]++);
   put('customerCounts',nf.format(entries.length)+' companies · '+nf.format(counts.yes)+' purchased · '+nf.format(counts.no)+' no matched purchase · '+nf.format(counts.unknown)+' unknown');
   const display=activePage==='top'?entries.filter(e=>e.known&&(sort==='dispatch'?e.freq>0:e.hasValue&&e.value>0)).slice(0,20):entries;
   if(['customers','buyers','nonbuyers','top'].includes(activePage))exportRows(activePage,titles[activePage]||'Company report',['Company','State','Purchase status','Materials','Dispatch count','Recorded sales INR','Salesperson / material','Assigned salesperson','Last matched invoice'],display.map(({c,classification,materials,pairs,last,history,freq,value,hasValue,known})=>[c.name,c.state,classification,materials.join(', '),known?freq:null,known&&hasValue?value/100:null,pairs.join('; '),c.owner||'',last||'']),[el('customerCoverage').textContent]);
   const pageSize=50,pages=Math.max(1,Math.ceil(display.length/pageSize));customerPageIndex=Math.min(customerPageIndex,pages-1);
   const table=el('customerRows');table.replaceChildren();
   for(const {c,classification,materials,pairs,last,history,freq,value,hasValue,known} of display.slice(customerPageIndex*pageSize,(customerPageIndex+1)*pageSize)){
     const tr=table.insertRow(),statusLabel=classification==='yes'?'Purchased':classification==='no'?'No matched purchase':'Unknown / incomplete';
     [c.name,c.state,statusLabel,materials.join(', ')||'—',known?nf.format(freq):'—',known&&hasValue?rupees(value):'—',pairs.join('; ')||(history[0]?'Last recorded: '+history[0][3]+' ('+dateLabel(history[0][4])+')':'No invoice salesperson recorded'),c.owner||'Not assigned in master',last?dateLabel(last):'—'].forEach((v,i)=>{const cell=tr.insertCell();cell.textContent=v;if(i===2)cell.className='customer-status-'+classification});
   }
   if(!display.length){const tr=table.insertRow(),cell=tr.insertCell();cell.colSpan=9;cell.textContent='No companies match these filters.'}
   put('customerPage',activePage==='top'?'Top '+display.length+' by '+(sort==='dispatch'?'dispatches':'sales'):'Page '+(customerPageIndex+1)+' of '+pages+' · '+nf.format(display.length)+' companies');
   el('customerPrev').disabled=customerPageIndex===0;el('customerNext').disabled=customerPageIndex>=pages-1;
 }
 customerDraw=drawCustomers;drawCustomers();
}
for(const id of ['customerMonth','customerState','customerStatus','customerMaterial','customerPerson','customerSearch','customerSort']){
 const e=el(id);e[id==='customerSearch'?'oninput':'onchange']=()=>{customerPageIndex=0;customerDraw()};
}
el('customerSource').onchange=()=>{customerPageIndex=0;if(book)renderCustomers(book)};
el('customerPrev').onclick=()=>{customerPageIndex=Math.max(0,customerPageIndex-1);customerDraw()};
el('customerNext').onclick=()=>{customerPageIndex++;customerDraw()};
function performanceRows(sources,month,day,person,product){
 const people=new Map(),regional=[];
 for(const source of sources){
   const report=source.report,rows=(report?.result||[]).filter(r=>(!month||r[0]===month)&&(!day||r[6]===day)&&(!person||r[1]===person)&&(!product||canonicalProduct(r[2])===product));
   regional.push({...source,sales:sum(rows),dispatch:sum(rows,4),rows:rows.length});
   for(const r of rows){if(!people.has(r[1]))people.set(r[1],{name:r[1],sales:0,dispatch:0,regions:{}});const p=people.get(r[1]),v=p.regions[source.code]||(p.regions[source.code]={sales:0,dispatch:0});p.sales+=r[3];p.dispatch+=r[4];v.sales+=r[3];v.dispatch+=r[4]}
 }
 return {regional,people:[...people.values()]};
}
function renderOverall(b){
 const parent=el('overallPanel'),prev={};for(const e of parent.querySelectorAll('select[data-field]'))prev[e.dataset.field]=e.value;
 parent.replaceChildren();node('h2','Salesperson performance · all regions',parent);node('p','Sales and invoice-based dispatches across the main, Andhra Pradesh and Uttar Pradesh workbooks. Combined totals assume the regional invoice sources are distinct; overlapping invoices cannot be ruled out.',parent,'sub');
 const sources=sourceReports(b),all=sources.flatMap(s=>s.report?.result||[]),controls=node('div',null,parent,'report-controls');
 function selector(label,field,values,display=x=>x,allLabel='All'){const l=node('label',label,controls),e=node('select',null,l);e.dataset.field=field;e.add(new Option(allLabel,''));values.forEach(v=>e.add(new Option(display(v),v)));if(values.includes(prev[field]))e.value=prev[field];return e}
 const months=[...new Set([currentMonth(),...all.map(r=>r[0])])].sort().reverse(),m=selector('Month','month',months,mo,'All months'),day=selector('Day','day',[],dateLabel,'All days'),person=selector('Salesperson','person',[...new Set(all.map(r=>r[1]))].sort(),x=>x,'All salespeople'),product=selector('Product','product',productOrder(new Set(all.map(r=>canonicalProduct(r[2])))),x=>x,'All products'),rank=selector('Rank by','rank',['sales','dispatch'],x=>x==='sales'?'Sales value':'Dispatch count','Sales value');
 const body=node('div',null,parent);
 function days(reset=false){const old=reset?'':day.value||prev.day,ds=[...new Set(all.filter(r=>!m.value||r[0]===m.value).map(r=>r[6]))].sort().reverse();day.replaceChildren(new Option('All days',''));ds.forEach(d=>day.add(new Option(dateLabel(d),d)));if(ds.includes(old))day.value=old}
 function drawOverall(){
   body.replaceChildren();
   const {regional,people}=performanceRows(sources,m.value,day.value,person.value,product.value);
   const available=regional.filter(r=>r.report),missing=regional.filter(r=>!r.report),stale=available.filter(r=>!r.ok);
   const total=available.reduce((a,r)=>a+r.sales,0),dispatch=available.reduce((a,r)=>a+r.dispatch,0);
   const cards=node('div',null,body,'cards overall-kpis');
   for(const [label,value,note] of [['Combined recorded sales',fmt(total),rupees(total)],['Combined dispatches*',nf.format(dispatch),'Retained invoice rows'],['Salespeople',nf.format(people.filter(p=>p.name!=='Unassigned').length),available.length+' of 3 sources available']]){
     const card=node('section',null,cards,'metric');node('h2',label,card);node('div',value,card,'value');node('p',note,card,'small')
   }
   if(missing.length||stale.length)node('p',(missing.length?'Not available: '+missing.map(r=>r.label).join(', ')+'. ':'')+(stale.length?'Last saved data (sync failed): '+stale.map(r=>r.label).join(', ')+'. ':'')+'Combined figures are partial.',body,'coverage-warning');
   node('h3','Regional breakdown',body);
   const regionCards=node('div',null,body,'cards');
   for(const r of regional){const card=node('section',null,regionCards,'region-metric');node('h3',r.label,card);node('div',r.report?fmt(r.sales):'Not synced',card,'value');node('p',r.report?nf.format(r.dispatch)+' dispatches*':'Source not available',card,'small');node('p',r.report?'Data through '+dateLabel(r.report.last)+(r.ok?'':' · last saved'):'Configure the source and sync',card,'report-note')}
   const layout=node('div',null,body,'performance-charts'),sc=node('section',null,layout,'panel'),dc=node('section',null,layout,'panel');
   node('h3','Sales by salesperson',sc);bars(sc,people.slice().sort((a,b)=>b.sales-a.sales).map(p=>[p.name,p.sales]),fmt);
   node('h3','Dispatches by salesperson',dc);bars(dc,people.slice().sort((a,b)=>b.dispatch-a.dispatch).map(p=>[p.name,p.dispatch]));
   node('h3','Salesperson × region',body);
   const ordered=people.slice().sort(rank.value==='dispatch'?(a,b)=>b.dispatch-a.dispatch||b.sales-a.sales:(a,b)=>b.sales-a.sales||b.dispatch-a.dispatch);
   const headers=['Rank','Salesperson',...regional.flatMap(r=>[r.label+' sales',r.label+' dispatches*']),'Total sales','Total dispatches*'];
   const rows=ordered.map((p,i)=>[String(i+1),p.name,...regional.flatMap(r=>r.report?[rupees(p.regions[r.code]?.sales||0),nf.format(p.regions[r.code]?.dispatch||0)]:['—','—']),rupees(p.sales),nf.format(p.dispatch)]);
   rows.push(['','TOTAL',...regional.flatMap(r=>r.report?[rupees(r.sales),nf.format(r.dispatch)]:['—','—']),rupees(total),nf.format(dispatch)]);
   makeTable(body,headers,rows);node('p','*Invoice-based dispatch count. Missing sources are displayed as unavailable, not zero. No manual KA/AP/UP summary is added to these totals.',body,'report-note');
 }
 m.onchange=()=>{days(true);drawOverall()};for(const e of [day,person,product,rank])e.onchange=drawOverall;days();drawOverall();
}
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
 const sources={MAIN:{label:'Main / Karnataka invoice workbook',report:b},AP:{label:'Andhra Pradesh',report:b.regions?.AP?.report},UP:{label:'Uttar Pradesh',report:b.regions?.UP?.report}};
 const today=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date());
 const allMonths=report=>[...new Set([today.slice(0,7),...(report?.result||[]).map(r=>r[0])])].sort().reverse();
 function init(parent,isMonthly){
   const prev={};for(const e of parent.querySelectorAll('select[data-field]'))prev[e.dataset.field]=e.value;
   parent.replaceChildren();node('h2',isMonthly?'Monthly dispatch by assigned salesperson':'Daily dispatch by assigned salesperson',parent);
   node('p','Invoice-based dispatch count: one recorded invoice row credited to its assigned salesperson, after the existing exact-row duplicate removal. Not an independently verified shipment count. Workbooks are kept separate to avoid double counting.',parent,'sub');
   const controls=node('div',null,parent,'report-controls');
   function select(label,field){const l=node('label',label,controls),e=node('select',null,l);e.dataset.field=field;return e}
   const source=select('Source','source'),month=select('Month','month'),person=select('Salesperson','person'),day=isMonthly?null:select('Date','day');
   for(const [key,v] of Object.entries(sources))source.add(new Option(v.label,key));source.value=prev.source in sources?prev.source:'MAIN';
   const body=node('div',null,parent);
   function options(reset=false){
     const r=sources[source.value].report,ms=allMonths(r),old=reset?'':month.value||prev.month;
     month.replaceChildren();ms.forEach(m=>month.add(new Option(mo(m),m)));
     month.value=ms.includes(old)?old:r?.last?.slice(0,7)||ms[0];
     const people=[...new Set((r?.result||[]).map(x=>x[1]))].sort(),oldP=reset?'':person.value||prev.person;
     person.replaceChildren(new Option('All salespeople',''));people.forEach(p=>person.add(new Option(p,p)));if(people.includes(oldP))person.value=oldP;
     if(day)days(false);draw();
   }
   function dates(){const m=month.value,max=m===today.slice(0,7)?Number(today.slice(-2)):m>today.slice(0,7)?0:new Date(+m.slice(0,4),+m.slice(5),0).getDate();return Array.from({length:max},(_,i)=>m+'-'+String(i+1).padStart(2,'0'))}
   function days(reset){if(!day)return;const old=reset?'':day.value||prev.day;const ds=dates();day.replaceChildren(new Option('Entire month',''));ds.slice().reverse().forEach(d=>day.add(new Option(dateLabel(d),d)));if(ds.includes(old))day.value=old}
   function ranks(rows){const map=new Map();for(const r of rows){const t=map.get(r[1])||[0,0];t[0]+=r[4];t[1]+=r[3];map.set(r[1],t)}return [...map].map(([p,[n,v]])=>[p,n,v]).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))}
   function draw(){
     body.replaceChildren();const report=sources[source.value].report;
     if(!report){node('p','Source not available. Configure the regional OneDrive link and sync the workbook.',body,'report-note');return}
     const m=month.value,p=person.value,ds=day?.value?[day.value]:dates(),rows=report.result.filter(r=>r[0]===m&&(!p||r[1]===p)&&(!day?.value||r[6]===day.value));
     const recorded=report.result.filter(r=>r[0]===m);
     const total=sum(rows,4),assigned=sum(rows.filter(r=>r[1]!=='Unassigned'),4),unassigned=total-assigned;
     const cards=node('div',null,body,'cards');
     for(const [label,n] of [['Total invoice-based dispatches',total],['Assigned to salespeople',assigned],['Unassigned',unassigned]]){const card=node('section',null,cards,'metric');node('h2',label,card);node('div',nf.format(n),card,'value')}
     node('p','Invoice data through '+dateLabel(report.last)+'. Blank salesperson entries remain unassigned. Dates without invoice entries are shown as no recorded rows.',body,'report-note');
     const sales=ranks(rows);
     node('h3','Salesperson dispatch ranking',body);bars(body,sales.map(r=>[r[0],r[1]]));makeTable(body,['Salesperson','Invoice-based dispatches','Recorded invoice value'],sales.map(r=>[r[0],nf.format(r[1]),rupees(r[2])]));
     if(!isMonthly){
       node('h3','Daily dispatch counts',body);const stats=ds.map(d=>{const rs=rows.filter(r=>r[6]===d);return [d,sum(rs,4),sum(rs),rs.length]});
       bars(body,stats.filter(r=>r[3]).map(r=>[dateLabel(r[0]),r[1]]));makeTable(body,['Date','Invoice-based dispatches','Invoice value'],stats.map(r=>[dateLabel(r[0]),r[3]?nf.format(r[1]):'No recorded rows',r[3]?rupees(r[2]):'—']));
       if(!p){const people=[...new Set(recorded.map(r=>r[1]))].sort();node('h3','Daily salesperson matrix',body);makeTable(body,['Date',...people,'Total'],ds.map(d=>{const rs=rows.filter(r=>r[6]===d);return [dateLabel(d),...people.map(p=>rs.length?nf.format(sum(rs.filter(r=>r[1]===p),4)):'—'),rs.length?nf.format(sum(rs,4)):'—']}))}
     }else{
       node('h3','Month-by-month dispatch comparison',body);
       const stats=allMonths(report).map(m=>[mo(m),sum(report.result.filter(r=>r[0]===m&&(!p||r[1]===p)),4)]);bars(body,stats.slice().reverse());makeTable(body,['Month','Invoice-based dispatches'],stats.map(r=>[r[0],nf.format(r[1])]));
       node('p','Total through '+dateLabel(report.last)+': '+nf.format(sum(report.result.filter(r=>!p||r[1]===p),4))+' invoice-based dispatches.',body,'report-note');
     }
     if(source.value==='MAIN'){
       const history=new Map((report.dailyHistory||[]).map(d=>[d.day,d]));if(report.dispatch)history.set(report.dispatch.day,report.dispatch);
       const official=(report.monthlyDispatches||[]).find(d=>d.period===m);
       const summaries=isMonthly?(official?[{label:mo(m),list:official.list}]:[...history.values()].filter(d=>d.day.startsWith(m)).map(d=>({label:dateLabel(d.day),list:d.list.map(r=>r.slice(1))}))):[...history.values()].filter(d=>ds.includes(d.day)).map(d=>({label:dateLabel(d.day),list:d.list.map(r=>r.slice(1))}));
       if(summaries.length){node('h3','Reference: combined KA / AP / UP dispatch summary',body);node('p','Separate manually recorded summary; not added to the invoice-based counts above.',body,'report-note');makeTable(body,['Period','Recorded dispatch count','Dispatch value'],summaries.map(d=>{const list=d.list.filter(r=>!p||r[0]===p);return [d.label,nf.format(list.reduce((a,r)=>a+r[1],0)),rupees(list.reduce((a,r)=>a+r[2],0))]}))}
     }
   }
   source.onchange=()=>options(true);month.onchange=()=>{days(true);draw()};person.onchange=draw;if(day)day.onchange=draw;options();
 }
 init(el('dispatchPanel'),false);init(el('monthlyPanel'),true);
}
async function api(method='GET',b){
 const response=await fetch('/api/report',{method,cache:'no-store',headers:{Authorization:'Bearer '+password,...(b?{'Content-Type':'application/json','X-Publisher-Key':el('publisherKey').value}:{})},body:b?JSON.stringify(b):undefined});
 const result=await response.json();if(!response.ok)throw Error(result.error||'Report unavailable');return result;
}
async function shareFile(file){
 const parsed=await readSalesWorkbook(file);await api('POST',parsed);show(await api());put('updateStatus','Published through '+dateLabel(parsed.last)+' · '+file.name);
}
el('loginForm').onsubmit=async e=>{e.preventDefault();try{const user=el('employeeUsername').value.trim(),secret=el('teamPassword').value;password=user?(await accessRequest({action:'login',username:user,password:secret},false)).token:secret;show(await api());el('teamPassword').value='';put('loginStatus','')}catch(e){password='';put('loginStatus',e.message)}};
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
 }catch(e){put('syncStatus','Refresh failed · '+e.message);if(/Sign in with your employee/.test(e.message)){password='';book=null;el('dashboard').hidden=true;el('login').hidden=false;document.body.classList.remove('signed-in');put('loginStatus','Session ended. Sign in again.')}}finally{polling=false}
}
el('refresh').onclick=check;setInterval(check,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)check()});
el('month').onchange=()=>{el('day').value='';updateDays();draw()};for(const id of ['day','product','person'])el(id).onchange=draw;
el('latest').onclick=()=>{el('month').value=book.last.slice(0,7);updateDays();el('day').value=book.last;draw()};
el('reset').onclick=()=>{for(const k of ['month','day','person','product'])el(k).value='';updateDays();draw()};

async function cloudAction(connect){
 const status=el('updateStatus'),button=el(connect?'connectCloud':'syncCloud');
 button.disabled=true;status.textContent=connect?'Opening Microsoft sign-in…':'Reading the OneDrive workbook…';
 try{
  const response=await fetch(connect?'/api/onedrive':'/api/refresh',{method:'POST',headers:{Authorization:'Bearer '+password,'X-Publisher-Key':el('publisherKey').value}});
  const result=await response.json();if(!response.ok)throw Error(result.error);
  if(connect){location.assign(result.url);return}
  show(await api());status.textContent=(result.unchanged?'Already current':'Updated')+' through '+dateLabel(result.latest)+'.';
 }catch(e){status.textContent=e.message;try{show(await api())}catch{}}finally{button.disabled=false}
}
el('connectCloud').onclick=()=>cloudAction(true);
el('syncCloud').onclick=()=>cloudAction(false);
if(new URLSearchParams(location.search).get('onedrive')==='connected'){
 el('updateStatus').textContent='OneDrive connected. Select Sync OneDrive now to check the first refresh.';
 el('updateStatus').closest('details').open=true;activePage='settings';
 history.replaceState(null,'','/');
}

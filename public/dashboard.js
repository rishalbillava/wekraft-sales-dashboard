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
axis.forEach((v,i)=>{const h=bottom-yy(vals[i]);s+='<rect x="'+(xx(i)-bw/2)+'" y="'+yy(vals[i])+'" width="'+bw+'" height="'+h+'" rx="2" fill="'+(vals[i]===max?'#234b92':'#42b7c0')+'"><title>'+mo(v)+' · '+rupees(vals[i])+'</title></rect>';if(axis.length===1||i===0||i===6||i===12||i===18)s+='<text x="'+xx(i)+'" y="157" text-anchor="middle">'+mo(v).replace(' 20',' ’')+'</text>'});el('trend').innerHTML=s+'</svg>';put('peak',max?(axis.length===1?'Selected month':'Highest month')+' · '+mo(axis[vals.indexOf(max)])+' · '+rupees(max):'No recorded sales for these filters.');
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
 renderDispatch(b);renderRegions(b.regions||{});renderCustomers(b);draw();el('dashboard').hidden=false;el('login').hidden=true;document.body.classList.add('signed-in');activatePage(activePage,false);
}
let activePage='overview',customerPageIndex=0,customerDraw=()=>{};
const titles={overview:'Sales overview',dispatch:'Daily dispatches',monthly:'Monthly dispatches',customers:'All companies',buyers:'Purchased this month',nonbuyers:'Not purchased this month',top:'Top purchasing companies',regions:'Regional sales reports',settings:'Data & synchronization'};
const currentMonth=()=>new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date());
function node(tag,value,parent,cls){const n=document.createElement(tag);if(value!=null)n.textContent=value;if(cls)n.className=cls;if(parent)parent.append(n);return n}
function bars(parent,items,format=n=>nf.format(n)){
 const list=node('div',null,parent,'chart-bars'),max=Math.max(1,...items.map(x=>x[1]));
 if(!items.length){node('p','No records for this selection.',list,'sub');return}
 for(const [label,v] of items){const row=node('div',null,list,'chart-bar');node('span',label,row);const track=node('span',null,row,'track'),fill=node('span',null,track,'fill');fill.style.width=Math.max(0,100*v/max)+'%';node('strong',format(v),row)}
}
function makeTable(parent,headers,rows){const wrap=node('div',null,parent,'table-scroll'),table=node('table',null,wrap,'dispatch-table'),head=table.createTHead().insertRow();headers.forEach(x=>{const c=node('th',x,head);c.scope='col'});const body=table.createTBody();for(const r of rows){const tr=body.insertRow();r.forEach(x=>tr.insertCell().textContent=x)}return table}
function activatePage(page,reset=true){
 activePage=page;const customer=['customers','buyers','nonbuyers','top'].includes(page),view=customer?'customers':page;
 for(const e of document.querySelectorAll('[data-view]'))e.hidden=e.dataset.view!==view;
 for(const e of document.querySelectorAll('[data-page]')){e.classList.toggle('active',e.dataset.page===page);if(e.dataset.page===page)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current')}
 put('pageTitle',titles[page]);el('customerGraph').hidden=page!=='top';
 if(customer&&reset){
   el('customerStatus').value=page==='buyers'||page==='top'?'yes':page==='nonbuyers'?'no':'';
   if(page!=='customers')el('customerMonth').value=currentMonth();
   customerPageIndex=0;customerDraw();
 }
}
for(const e of document.querySelectorAll('[data-page]'))e.onclick=()=>activatePage(e.dataset.page);

const companyKey=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
function renderCustomers(b){
 const sources=[{code:'MAIN',label:'Main',report:b,ok:b.cloudSync?.ok!==false},
 ...['AP','UP'].map(code=>({code,label:code,report:b.regions?.[code]?.report,ok:b.regions?.[code]?.ok!==false}))];
 const ready=sources.filter(s=>Array.isArray(s.report?.customerPurchases));
 const selectedSource=el('customerSource').value||'MAIN',selected=ready.find(s=>s.code===selectedSource);
 const rows=selected?.report.customerPurchases||[];

 const master=new Map((b.customerMaster||[]).map(r=>[companyKey(r[0]),r]));
 const companies=new Map([...master].filter(([k,r])=>selectedSource==='MAIN'?r[1]==='Karnataka'||!['Andhra Pradesh','Uttar Pradesh'].includes(r[1]):r[1]===(selectedSource==='AP'?'Andhra Pradesh':'Uttar Pradesh')).map(([k,r])=>[k,{name:r[0],state:r[1],owner:r[2],rows:[],master:true}]));
 for(const r of rows){
   const key=companyKey(r[1]);
   if(!companies.has(key)){const match=master.get(key);companies.set(key,{name:match?.[0]||r[1],state:match?.[1]||'Unknown / not in master',owner:match?.[2]||'',rows:[],master:Boolean(match)});}
   companies.get(key).rows.push(r);
 }
 const sorted=(arr)=>[...new Set(arr)].sort((a,b)=>a.localeCompare(b));
 const periods=sorted([currentMonth(),...(selected?.report.result||[]).map(r=>r[0])]).reverse();
 setSelect('customerMonth',periods,'All recorded months',mo);
 setSelect('customerState',sorted([...companies.values()].map(c=>c.state)),'All states');
 setSelect('customerMaterial',sorted(rows.map(r=>r[2])),'All purchased materials');
 setSelect('customerPerson',sorted([...rows.map(r=>r[3]),...[...companies.values()].map(c=>c.owner).filter(Boolean)]),'All salespeople');
 const coverage=selected?selected.label+' '+dateLabel(selected.report.first)+' – '+dateLabel(selected.report.last)+(selected.ok?'':' (last saved)'):'';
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
     const classification=matched.length?'yes':c.master&&required.includes(selectedSource)&&hasCoverage(selectedSource)?'no':'unknown';
     const materials=sorted(matched.map(r=>r[2]));
     const pairs=sorted(matched.map(r=>r[2]+' — '+r[3]));
     const history=c.rows.filter(r=>!m||r[0]<=m).slice().sort((a,b)=>b[4].localeCompare(a[4]));
     const last=matched.map(r=>r[4]).sort().pop()||'';const freq=matched.reduce((a,r)=>a+r[5],0),value=matched.reduce((a,r)=>a+(r[6]||0),0),hasValue=matched.every(r=>r.length===7);
     if(state&&c.state!==state||search&&!companyKey(c.name).includes(search)||status&&status!==classification||material&&!materials.includes(material)||person&&c.owner!==person&&!matched.some(r=>r[3]===person)&&!(classification!=='yes'&&history[0]?.[3]===person))continue;
     entries.push({c,classification,materials,pairs,last,history,freq,value,hasValue});
   }
   entries.sort((a,b)=>activePage==='top'?b.value-a.value||b.freq-a.freq||a.c.name.localeCompare(b.c.name):a.c.name.localeCompare(b.c.name));
   const graph=el('customerGraph');graph.replaceChildren();
   if(activePage==='top'){
     node('h3','Top 10 companies by recorded invoice value',graph);
     bars(graph,entries.filter(e=>e.classification==='yes'&&e.hasValue).sort((a,b)=>b.value-a.value).slice(0,10).map(e=>[e.c.name,e.value]),rupees);
     node('h3','Top 10 companies by purchase invoice rows',graph);
     bars(graph,entries.filter(e=>e.classification==='yes').sort((a,b)=>b.freq-a.freq).slice(0,10).map(e=>[e.c.name,e.freq]));
     node('p','Values are positive invoice records, not quantities or confirmed dispatch counts. Only the selected workbook is used for rankings; regional figures are not combined.',graph,'report-note');
   }
   const counts={yes:0,no:0,unknown:0};entries.forEach(e=>counts[e.classification]++);
   put('customerCounts',nf.format(entries.length)+' companies · '+nf.format(counts.yes)+' purchased · '+nf.format(counts.no)+' no matched purchase · '+nf.format(counts.unknown)+' unknown');
   const pageSize=50,pages=Math.max(1,Math.ceil(entries.length/pageSize));customerPageIndex=Math.min(customerPageIndex,pages-1);
   const table=el('customerRows');table.replaceChildren();
   for(const {c,classification,materials,pairs,last,history,freq,value,hasValue} of entries.slice(customerPageIndex*pageSize,(customerPageIndex+1)*pageSize)){
     const tr=table.insertRow();
     const statusLabel=classification==='yes'?'Purchased':classification==='no'?'No matched purchase':'Unknown / incomplete';
     [c.name,c.state,statusLabel,materials.join(', ')||'—',nf.format(freq)+' invoice rows',hasValue&&freq?rupees(value):'—',pairs.join('; ')||(history[0]?'Last recorded: '+history[0][3]+' ('+dateLabel(history[0][4])+')':'No invoice salesperson recorded'),c.owner||'Not assigned in master',last?dateLabel(last):'—'].forEach((v,i)=>{const cell=tr.insertCell();cell.textContent=v;if(i===2)cell.className='customer-status-'+classification});
   }
   if(!entries.length){const tr=table.insertRow(),cell=tr.insertCell();cell.colSpan=9;cell.textContent='No companies match these filters.'}
   put('customerPage','Page '+(customerPageIndex+1)+' of '+pages);
   el('customerPrev').disabled=customerPageIndex===0;el('customerNext').disabled=customerPageIndex>=pages-1;
 }
 customerDraw=drawCustomers;drawCustomers();
}
for(const id of ['customerMonth','customerState','customerStatus','customerMaterial','customerPerson','customerSearch']){
 const e=el(id);e[id==='customerSearch'?'oninput':'onchange']=()=>{customerPageIndex=0;customerDraw()};
}
el('customerSource').onchange=()=>{customerPageIndex=0;if(book)renderCustomers(book)};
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
 const panel=el('dispatchPanel'),monthlyPanel=el('monthlyPanel');
 const oldMonth=panel.querySelector('select')?.value,oldMonthly=monthlyPanel.querySelector('select')?.value;
 const history=new Map((b.dailyHistory||[]).map(d=>[d.day,d]));if(b.dispatch)history.set(b.dispatch.day,b.dispatch);
 const monthly=new Map((b.monthlyDispatches||[]).map(d=>[d.period,d]));
 const monthOptions=[...new Set([currentMonth(),...b.result.map(r=>r[0]),...[...history.keys()].map(d=>d.slice(0,7)),...monthly.keys()])].sort().reverse();
 function picker(parent,old){const controls=node('div',null,parent,'report-controls'),label=node('label','Month',controls),sel=node('select',null,label);for(const m of monthOptions)sel.add(new Option(mo(m),m));sel.value=monthOptions.includes(old)?old:([...new Set([...history.keys()].map(d=>d.slice(0,7)).concat([...monthly.keys()]))].sort().at(-1)||monthOptions[0]);return [controls,sel]}
 function aggregate(ds){const map=new Map();for(const d of ds)for(const [,name,n,v] of d.list){const r=map.get(name)||[0,0];r[0]+=n;r[1]+=v;map.set(name,r)}return [...map].map(([name,[n,v]])=>[name,n,v]).sort((a,b)=>b[1]-a[1])}
 function title(parent,heading,desc){parent.replaceChildren();node('h2',heading,parent);node('p',desc,parent,'sub')}
 title(panel,'Daily dispatch history','Confirmed daily dispatch summaries · KA / AP / UP combined. Missing days are not assumed to be zero.');
 const [controls,sel]=picker(panel,oldMonth),label=node('label','Salesperson',controls),personSel=node('select',null,label);personSel.add(new Option('All salespeople',''));const people=[...new Set([...history.values()].flatMap(d=>d.list.map(r=>r[1])))].sort();people.forEach(p=>personSel.add(new Option(p,p)));
 const dayLabel=node('label','Selected day',controls),daySel=node('select',null,dayLabel);
 const body=node('div',null,panel);
 function renderDaily(reset=false){
   const m=sel.value,today=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Kolkata'}).format(new Date()),end=m===today.slice(0,7)?Number(today.slice(-2)):m>today.slice(0,7)?0:new Date(Number(m.slice(0,4)),Number(m.slice(5)),0).getDate();
   const days=Array.from({length:end},(_,i)=>m+'-'+String(i+1).padStart(2,'0')),selected=daySel.value;
   daySel.replaceChildren(new Option('Entire month',''));days.slice().reverse().forEach(d=>daySel.add(new Option(dateLabel(d),d)));if(!reset&&days.includes(selected))daySel.value=selected;
   const person=personSel.value,visible=daySel.value?[daySel.value]:days,recorded=visible.filter(d=>history.has(d)),stats=visible.map(d=>{const summary=history.get(d);const entries=summary?.list.filter(r=>!person||r[1]===person)||[];return {day:d,known:Boolean(summary&&(!person||entries.length)),n:entries.reduce((a,r)=>a+r[2],0),v:entries.reduce((a,r)=>a+r[3],0)}});
   body.replaceChildren();node('div',nf.format(stats.reduce((a,d)=>a+d.n,0))+' confirmed dispatches',body,'dispatch-totals');node('p',recorded.length+' of '+visible.length+' days have dispatch summaries.',body,'report-note');
   bars(body,stats.filter(d=>d.known).map(d=>[dateLabel(d.day),d.n]));
   const rows=stats.map(d=>[dateLabel(d.day),d.known?nf.format(d.n):'Not recorded',d.known?rupees(d.v):'—']);
   makeTable(body,['Date','Dispatch count','Dispatch value'],rows);
   if(!person){node('h3','Day-by-day dispatch counts by salesperson',body);makeTable(body,['Date',...people,'Total'],visible.map(day=>{const d=history.get(day);return [dateLabel(day),...people.map(p=>{const matching=d?.list.filter(r=>r[1]===p);return matching?.length?nf.format(matching.reduce((a,r)=>a+r[2],0)):'—'}),d?nf.format(d.stated[0]):'Not recorded']}))}
   node('h3','Salesperson breakdown',body);
   const selectedReports=recorded.map(d=>history.get(d)),sales=aggregate(selectedReports).filter(r=>!person||r[0]===person);
   bars(body,sales.map(r=>[r[0],r[1]]));makeTable(body,['Salesperson','Confirmed dispatches','Value'],sales.map(r=>[r[0],nf.format(r[1]),rupees(r[2])]));
   node('h3','Historical invoice activity (not dispatch counts)',body);const invoiceRows=visible.map(d=>[dateLabel(d),sum(b.result.filter(r=>r[6]===d&&(!person||r[1]===person)),4)]);
   bars(body,invoiceRows.filter(r=>r[1]>0));makeTable(body,['Invoice date','Recorded invoice rows'],invoiceRows.map(r=>[r[0],nf.format(r[1])]));
 }
 sel.onchange=()=>renderDaily(true);personSel.onchange=()=>renderDaily();daySel.onchange=()=>renderDaily();renderDaily();
 title(monthlyPanel,'Monthly dispatch performance','Official monthly totals take priority; otherwise totals only include recorded daily summaries.');
 const [,ms]=picker(monthlyPanel,oldMonthly),mb=node('div',null,monthlyPanel);
 function drawMonthly(){mb.replaceChildren();const m=ms.value,official=monthly.get(m),ds=[...history.values()].filter(d=>d.day.startsWith(m)),rows=official?official.list:aggregate(ds);
 const n=official?official.stated[0]:rows.reduce((a,r)=>a+r[1],0);
 node('div',nf.format(n)+' '+(official?'reported monthly dispatches':'confirmed dispatches from recorded days'),mb,'dispatch-totals');
 node('p',official?'Official monthly summary from workbook.':ds.length?ds.length+' recorded daily summaries; month total may be incomplete.':'No confirmed dispatch records for this month.',mb,'report-note');
 bars(mb,rows.slice().sort((a,b)=>b[1]-a[1]).map(r=>[r[0],r[1]]));makeTable(mb,['Salesperson','Dispatch count','Dispatch value'],rows.slice().sort((a,b)=>b[1]-a[1]).map(r=>[r[0],nf.format(r[1]),rupees(r[2])]));
 node('h3','Month-by-month comparison',mb);const compare=monthOptions.filter(m=>monthly.has(m)||[...history.keys()].some(d=>d.startsWith(m))).map(m=>{const d=monthly.get(m);return [mo(m)+(d?' · official':' · partial'),d?d.stated[0]:[...history.values()].filter(x=>x.day.startsWith(m)).reduce((a,x)=>a+x.stated[0],0)]});bars(mb,compare);node('p','Total across available months: '+nf.format(compare.reduce((a,r)=>a+r[1],0))+' confirmed dispatches (official totals or recorded days, without adding both).',mb,'report-note');
 }
 ms.onchange=drawMonthly;drawMonthly();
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
 }catch(e){status.textContent=e.message;try{show(await api())}catch{}}finally{button.disabled=false}
}
el('connectCloud').onclick=()=>cloudAction(true);
el('syncCloud').onclick=()=>cloudAction(false);
if(new URLSearchParams(location.search).get('onedrive')==='connected'){
 el('updateStatus').textContent='OneDrive connected. Select Sync OneDrive now to check the first refresh.';
 el('updateStatus').closest('details').open=true;activePage='settings';
 history.replaceState(null,'','/');
}

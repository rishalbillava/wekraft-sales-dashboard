'use strict';
/* Local, dependency-free interactive CSS 3D revenue visualization. No network access. */
function revenueSceneSeries(rows,selected){
 const values=new Map();
 for(const r of rows)values.set(r[0],(values.get(r[0])||0)+r[3]);
 const periods=[...values.keys()].filter(m=>m<=selected).sort().slice(-12);
 if(!periods.includes(selected))periods.push(selected);
 return periods.slice(-12).map(m=>({period:m,value:values.has(m)?values.get(m):null}));
}
function renderRevenueScene(parent,rows,selected){
 const scene=node('section',null,parent,'revenue-scene');
 const head=node('div',null,scene,'scene-head'),heading=node('div',null,head);
 node('p','PERFORMANCE / HISTORICAL TREND',heading,'scene-kicker');node('h3','Revenue landscape',heading);
 node('p','Up to 12 recorded months through '+mo(selected)+' · combined available sources',heading,'small');
 const controls=node('div',null,head,'scene-controls'),toggle=node('button','3D view',controls,'btn scene-toggle'),reset=node('button','Reset angle',controls,'btn scene-reset');
 toggle.type=reset.type='button';toggle.setAttribute('aria-pressed','true');
 const viewport=node('div',null,scene,'scene-viewport'),plot=node('div',null,viewport,'scene-plot');
 const series=revenueSceneSeries(rows,selected),max=Math.max(1,...series.filter(x=>x.value!=null).map(x=>Math.abs(x.value)));
 const detail=node('div',null,scene,'scene-detail'),label=node('div','',detail,'scene-label'),value=node('strong','',detail,'scene-number');
 const hint=node('p','Move your pointer to rotate slightly. Select a month to inspect its exact recorded sales. Switch to flat view for a conventional chart.',scene,'report-note');
 const buttons=[];
 function inspect(i){const entry=series[i];label.textContent=mo(entry.period);value.textContent=entry.value===null?'No recorded rows':rupees(entry.value);buttons.forEach((b,j)=>{b.classList.toggle('selected',i===j);b.setAttribute('aria-pressed',String(i===j))})}
 for(const entry of series){
   const i=buttons.length,col=node('button',null,plot,'scene-column');col.type='button';buttons.push(col);
   col.setAttribute('aria-label',mo(entry.period)+': '+(entry.value===null?'No recorded rows':rupees(entry.value)));
   col.title=col.getAttribute('aria-label');
   const area=node('div',null,col,'scene-column-area'),bar=node('div',null,area,'scene-cuboid');
   const h=entry.value===null?0:Math.max(2,Math.abs(entry.value)/max*100);
   bar.style.setProperty('--bar-height',h+'%');
   if(entry.value===null)bar.classList.add('missing');
   else if(entry.value<0)bar.classList.add('negative');
   node('span',entry.value===null?'—':fmt(entry.value),area,'scene-bar-value');
   node('span',mo(entry.period).replace(' 20',' ’'),col,'scene-month');
   col.onclick=()=>inspect(i);col.onfocus=()=>inspect(i);col.onmouseenter=()=>inspect(i);
 }
 inspect(Math.max(0,series.findIndex(x=>x.period===selected)));
 let flat=matchMedia('(prefers-reduced-motion: reduce)').matches;
 function setMode(){scene.classList.toggle('flat',flat);toggle.textContent=flat?'Flat view':'3D view';toggle.setAttribute('aria-pressed',String(!flat));reset.disabled=flat;scene.style.setProperty('--scene-x','12deg');scene.style.setProperty('--scene-y','-10deg')}
 toggle.onclick=()=>{flat=!flat;setMode()};reset.onclick=()=>{scene.style.setProperty('--scene-x','12deg');scene.style.setProperty('--scene-y','-10deg')};
 viewport.addEventListener('pointermove',e=>{if(flat||e.pointerType!=='mouse'||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const r=viewport.getBoundingClientRect();scene.style.setProperty('--scene-x',(12-((e.clientY-r.top)/r.height-.5)*10)+'deg');scene.style.setProperty('--scene-y',(-10+((e.clientX-r.left)/r.width-.5)*22)+'deg')});
 viewport.addEventListener('pointerleave',()=>{scene.style.setProperty('--scene-x','12deg');scene.style.setProperty('--scene-y','-10deg')});setMode();
}
const motionAllowed=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
function wireVisualCards(){
 const root=el('dashboard');
 root.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'||!motionAllowed())return;
   const card=e.target.closest('.metric,.region-metric');
   if(!card||card.closest('.scene-viewport'))return;
   const r=card.getBoundingClientRect(),x=(e.clientX-r.left)/r.width,y=(e.clientY-r.top)/r.height;
   card.style.setProperty('--tilt-x',((.5-y)*5)+'deg');card.style.setProperty('--tilt-y',((x-.5)*7)+'deg');card.style.setProperty('--glow-x',(x*100)+'%');card.style.setProperty('--glow-y',(y*100)+'%');card.classList.add('tilting');
 });
 root.addEventListener('pointerout',e=>{const card=e.target.closest?.('.metric,.region-metric');if(card&&!card.contains(e.relatedTarget)){card.classList.remove('tilting');card.style.setProperty('--tilt-x','0deg');card.style.setProperty('--tilt-y','0deg')}});
}
function toggleNavigation(){
 const btn=el('navToggle'),side=document.querySelector('.sidebar');
 let collapsed=false;
 btn.onclick=()=>{collapsed=!collapsed;document.body.classList.toggle('nav-collapsed',collapsed);btn.setAttribute('aria-expanded',String(!collapsed));btn.setAttribute('aria-label',collapsed?'Expand navigation':'Collapse navigation');side.setAttribute('aria-label','Workspace navigation')};
 for(const button of side.querySelectorAll('[data-page]')){
   const raw=button.textContent.trim(),split=raw.search(/\s/),icon=node('span',split>=0?raw.slice(0,split):'•',null,'nav-symbol'),label=node('span',split>=0?raw.slice(split).trim():raw,null,'nav-label');
   button.replaceChildren(icon,label);button.title=label.textContent;button.setAttribute('aria-label',label.textContent);
 }
}
wireVisualCards();toggleNavigation();

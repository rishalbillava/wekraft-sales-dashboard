const {inflateRawSync}=require('node:zlib');
const {DOMParser}=require('@xmldom/xmldom');
const nodes=(n,tag)=>Array.from(n.getElementsByTagNameNS('*',tag));
const first=(n,tag)=>nodes(n,tag)[0];
const matchValue=v=>{const s=String(v??'').trim().replace(/\s+/g,' ').toUpperCase();return /^(?:0|[1-9]\d*)(?:\.\d+)?(?:E[+-]?\d+)?$/.test(s)&&Number.isFinite(Number(s))?String(Number(s)).toUpperCase():s;};
// Only record identity/status cells carry the closure colour. Amounts, legends,
// headings and stock totals must never mark an unrelated service record closed.
const RULES={
 'Service Log':{identity:[3,9],primary:3,colour:[3,17]},
 'Service Pending':{identity:[7,6,1,4,5],primary:7,colour:[7,10]},
 'Modules Tracking':{identity:[1,3],primary:1,colour:[1,10]},
 'Module Complent':{identity:[1,4],primary:1,colour:[1,5]},
 'Replace':{identity:[2,6,7],primary:2,colour:[2,10]},
 'Standby stocks':{identity:[4,1,6],primary:4,colour:[4,9]},
 'Modules details(CN Issued)':{identity:[1,4,2],primary:1,colour:[1,5]},
 'Modules at Wareh':{identity:[4,2],primary:4,colour:[1,4]}
};
function isGreen(hex){
 const rgb=String(hex||'').replace(/^#/,'').slice(-6);if(!/^[0-9a-f]{6}$/i.test(rgb))return false;
 const [r,g,b]=rgb.match(/../g).map(v=>parseInt(v,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min;
 if(delta<.035||g<=r+.025||g<=b+.025)return false;
 const light=(max+min)/2,sat=delta/(1-Math.abs(2*light-1));let hue=60*((b-r)/delta+2);
 return sat>=.15&&hue>=75&&hue<=160;
}
function archive(input){
 const bytes=Buffer.from(input);if(bytes.length<22||bytes.length>20*1024*1024)throw Error('Invalid formatting workbook size');
 let end=bytes.length-22;while(end>=Math.max(0,bytes.length-65557)&&bytes.readUInt32LE(end)!==0x06054b50)end--;
 if(end<0||bytes.readUInt32LE(end)!==0x06054b50)throw Error('Invalid formatting workbook');
 const entries=new Map();let offset=bytes.readUInt32LE(end+16),total=0;
 for(let i=0;i<bytes.readUInt16LE(end+10);i++){
  if(offset+46>bytes.length||bytes.readUInt32LE(offset)!==0x02014b50)throw Error('Invalid ZIP directory');
  const nl=bytes.readUInt16LE(offset+28),name=bytes.subarray(offset+46,offset+46+nl).toString();
  entries.set(name,{method:bytes.readUInt16LE(offset+10),size:bytes.readUInt32LE(offset+20),local:bytes.readUInt32LE(offset+42)});
  offset+=46+nl+bytes.readUInt16LE(offset+30)+bytes.readUInt16LE(offset+32);
 }
 function xml(name){
  const e=entries.get(name);if(!e)throw Error('Missing workbook formatting part');
  if(e.local+30>bytes.length||bytes.readUInt32LE(e.local)!==0x04034b50)throw Error('Invalid ZIP entry');
  const start=e.local+30+bytes.readUInt16LE(e.local+26)+bytes.readUInt16LE(e.local+28);if(start+e.size>bytes.length)throw Error('Truncated ZIP entry');
  const compressed=bytes.subarray(start,start+e.size),raw=e.method===0?compressed:e.method===8?inflateRawSync(compressed,{maxOutputLength:16*1024*1024}):null;
  if(!raw||(total+=raw.length)>64*1024*1024)throw Error('Invalid formatting data size');
  if(/<!DOCTYPE|<!ENTITY/i.test(raw.toString()))throw Error('Unexpected XML declaration');
  const doc=new DOMParser().parseFromString(raw.toString(),'application/xml');if(nodes(doc,'parsererror').length)throw Error('Invalid formatting XML');return doc;
 }
 return{entries,xml};
}
function readClosureFormatting(bytes){
 const {entries,xml}=archive(bytes),theme=entries.has('xl/theme/theme1.xml')?first(xml('xl/theme/theme1.xml'),'clrScheme'):null;
 const themeNames=['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6','hlink','folHlink'];
 const indexed=['000000','FFFFFF','FF0000','00FF00','0000FF','FFFF00','FF00FF','00FFFF','000000','FFFFFF','FF0000','00FF00','0000FF','FFFF00','FF00FF','00FFFF'];
 function colour(n){
  if(!n)return null;let value=n.getAttribute('rgb');
  if(!value&&n.hasAttribute('theme')){const themed=theme&&first(theme,themeNames[Number(n.getAttribute('theme'))]);const c=themed&&Array.from(themed.childNodes).find(v=>v.nodeType===1);value=c&&(c.getAttribute('lastClr')||c.getAttribute('val'));}
  if(!value&&n.hasAttribute('indexed'))value=indexed[Number(n.getAttribute('indexed'))];
  if(!value)return null;value=value.slice(-6);const tint=Number(n.getAttribute('tint')||0);
  return tint?value.match(/../g).map(v=>{const c=parseInt(v,16);return Math.round(tint<0?c*(1+tint):c+(255-c)*tint).toString(16).padStart(2,'0');}).join('').toUpperCase():value.toUpperCase();
 }
 const styles=xml('xl/styles.xml'),fills=nodes(first(styles,'fills'),'fill').map(f=>{const p=first(f,'patternFill');return p?.getAttribute('patternType')==='solid'?colour(first(p,'fgColor')):null;}),xfs=nodes(first(styles,'cellXfs'),'xf').map(x=>fills[Number(x.getAttribute('fillId')||0)]);
 const shared=entries.has('xl/sharedStrings.xml')?nodes(xml('xl/sharedStrings.xml'),'si').map(si=>nodes(si,'t').map(t=>t.textContent).join('')):[];
 const relations=new Map(nodes(xml('xl/_rels/workbook.xml.rels'),'Relationship').map(r=>[r.getAttribute('Id'),new URL(r.getAttribute('Target'),'https://workbook.invalid/xl/workbook.xml').pathname.slice(1)]));
 const result={};for(const sheet of nodes(xml('xl/workbook.xml'),'sheet')){
  const name=sheet.getAttribute('name'),rule=RULES[name];if(!rule)continue;
  const doc=xml(relations.get(sheet.getAttribute('r:id'))),closedRows={};
  for(const row of nodes(doc,'row')){
   const values=[],colours=[];let rowNum=Number(row.getAttribute('r'));
   for(const c of nodes(row,'c')){
    const ref=c.getAttribute('r'),letters=ref.match(/^[A-Z]+/)?.[0];if(!letters)continue;
    let col=0;for(const ch of letters)col=col*26+ch.charCodeAt(0)-64;col--;
    const v=first(c,'v')?.textContent,type=c.getAttribute('t');values[col]=type==='s'?shared[Number(v)]:type==='inlineStr'?nodes(c,'t').map(t=>t.textContent).join(''):v||'';
    colours[col]=xfs[Number(c.getAttribute('s')||row.getAttribute('s')||0)];
   }
   if(!values[rule.primary])continue;
   const green=rule.colour.filter(i=>isGreen(colours[i]));if(!green.length)continue;
   closedRows[rowNum]={identity:rule.identity.map(c=>matchValue(values[c])),colour:colours[green[0]],cell:column(green[0])+rowNum};
  }
  result[name]={closedRows};
 }
 return result;
}
function column(i){let s='';for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;}
function attachFormatting(name,rows,format){
 if(!format?.closedRows)throw Error('Missing source formatting');const rule=RULES[name],closedRows={};
 for(const [rowNum,m]of Object.entries(format.closedRows)){
  const r=rows[Number(rowNum)-1];if(!r)throw Error('Source changed during formatting refresh');
  const current=rule.identity.map(c=>matchValue(r[c]));
  if(current.some((v,i)=>v!==m.identity[i]))throw Error('Source changed during formatting refresh');
  closedRows[rowNum]={colour:m.colour,cell:m.cell};
 }
 return{closedRows,formatVersion:2};
}
module.exports={readClosureFormatting,attachFormatting,isGreen};

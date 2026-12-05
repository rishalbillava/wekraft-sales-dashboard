async function readSalesWorkbook(file, Parser = DOMParser) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const u16 = n => view.getUint16(n,true), u32 = n => view.getUint32(n,true);
  const decoder = new TextDecoder(), entries = new Map();
  let end = bytes.length-22;
  while (end >= Math.max(0,bytes.length-65557) && u32(end)!==0x06054b50) end--;
  if(end<0 || u32(end)!==0x06054b50) throw Error('Choose a valid .xlsx workbook.');
  let offset=u32(end+16);
  for(let i=0;i<u16(end+10);i++){
    if(u32(offset)!==0x02014b50) throw Error('Incomplete workbook download.');
    const length=u16(offset+28), name=decoder.decode(bytes.subarray(offset+46,offset+46+length));
    entries.set(name,{method:u16(offset+10),compressed:u32(offset+20),local:u32(offset+42)});
    offset+=46+length+u16(offset+30)+u16(offset+32);
  }
  const nodes=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag));
  async function xml(name){
    const entry=entries.get(name); if(!entry) throw Error('Missing workbook part: '+name);
    const start=entry.local+30+u16(entry.local+26)+u16(entry.local+28);
    const blob=new Blob([bytes.subarray(start,start+entry.compressed)]);
    const source=entry.method===0?await blob.text():await new Response(blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    const doc=new Parser().parseFromString(source,'application/xml');
    if(nodes(doc,'parsererror').length) throw Error('Invalid worksheet XML.');
    return doc;
  }
  const strings=entries.has('xl/sharedStrings.xml')?nodes(await xml('xl/sharedStrings.xml'),'si').map(si=>nodes(si,'t').map(n=>n.textContent).join('')):[];
  const links=new Map(nodes(await xml('xl/_rels/workbook.xml.rels'),'Relationship').map(n=>[n.getAttribute('Id'),new URL(n.getAttribute('Target'),'https://workbook.invalid/xl/workbook.xml').pathname.slice(1)]));
  const workbook=await xml('xl/workbook.xml'),sheets=nodes(workbook,'sheet');
  const epoch=nodes(workbook,'workbookPr')[0]?.getAttribute('date1904');
  const date1904=epoch==='true'||epoch==='1';
  const names=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const normalize=v=>String(v??'').trim().replace(/\s+/g,' ').toUpperCase();
  const aliases={PRADDEP:'PRADEEP',BHARTAH:'BHARATH',AKSHYA:'AKSHAY',WEKRAFTR:'WEKRAFT',VIGHNESH:'VIGNESH',VIGANESH:'VIGNESH'};
  const person=v=>{let n=normalize(v);n=aliases[n]||n;return n?n[0]+n.slice(1).toLowerCase():'Unassigned'};
  function rows(doc){
    return nodes(doc,'row').map(row=>{
      const values=[];
      for(const cell of nodes(row,'c')){
        const ref=cell.getAttribute('r').match(/^[A-Z]+/)[0];let col=0;for(const c of ref) col=col*26+c.charCodeAt(0)-64;
        const type=cell.getAttribute('t'),v=nodes(cell,'v')[0]?.textContent;
        if(type==='inlineStr')values[col-1]=nodes(cell,'t').map(n=>n.textContent).join('');
        else if(v!=null) values[col-1]=type==='s'?strings[Number(v)]:v;
      }
      values.sheetRow=Number(row.getAttribute('r'));
      return values;
    });
  }
  function dateParts(value,invoiceYear=null){
    const t=String(value??'').trim().replace(/\s+/g,' ');
    const fail=()=>{throw Error('Unrecognized date: '+t)};
    function checked(day,month,year){
      // Historical invoice tabs contain five-digit year typos. Keep their
      // established worksheet-year handling; dispatch dates have no such override.
      if(year>9999&&invoiceYear!==null)year=invoiceYear;
      const d=new Date(Date.UTC(year,month-1,day));
      if(year<1900||year>9999||d.getUTCFullYear()!==year||d.getUTCMonth()+1!==month||d.getUTCDate()!==day)fail();
      return [day,month,year];
    }
    if(/^\d+(\.\d+)?$/.test(t)){
      const serial=Math.floor(Number(t));
      // Excel's 1900 calendar includes a fictitious leap day at serial 60.
      if(!Number.isSafeInteger(serial)||serial<(date1904?0:1)||(!date1904&&serial===60))fail();
      const d=new Date(Date.UTC(date1904?1904:1899,date1904?0:11,date1904?1:31)+(serial-(!date1904&&serial>60?1:0))*86400000);
      return checked(d.getUTCDate(),d.getUTCMonth()+1,d.getUTCFullYear());
    }
    // Strip a valid time suffix without converting the invoice's calendar day.
    const text=t.replace(/[T ](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:\s?[AP]M|Z|[+-](?:[01]\d|2[0-3]):?[0-5]\d)?$/i,'');
    let m=text.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if(m)return checked(+m[3],+m[2],+m[1]);
    m=text.match(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2}|\d{4,5})$/);
    if(m)return checked(+m[1],+m[2],+m[3]<100?2000+(+m[3]):+m[3]);
    m=text.match(/^(\d{1,2})[- /]([a-z]+)[- /](\d{2}|\d{4})$/i);
    if(m){
      const month=names.indexOf(m[2].slice(0,3).toLowerCase())+1;
      const full=['january','february','march','april','may','june','july','august','september','october','november','december'][month-1];
      if(m[2].toLowerCase()!==names[month-1]&&m[2].toLowerCase()!==full)fail();
      return checked(+m[1],month,+m[3]<100?2000+(+m[3]):+m[3]);
    }
    fail();
  }
  const pad=n=>String(n).padStart(2,'0');
  function amount(v){
    if(v==null||String(v).trim()==='')return null;
    const n=Number(String(v).replace(/[₹,\s]/g,''));if(!Number.isFinite(n))throw Error('Invalid invoice amount: '+v);
    return Math.round((n+Number.EPSILON)*100);
  }
  const group=new Map(),seen=new Set();let first='',last='',total=0,count=0,missing=0,duplicates=0,dispatch=null;
  const monthlyDispatches=new Map(),customerPurchases=new Map(),dailyDispatches=new Map();
  for(const sheet of sheets){
    const name=sheet.getAttribute('name').trim(), match=name.match(/^([a-z]+)\s*[-_ ]\s*(20\d{2})$/i);
    const month=match?names.indexOf(match[1].slice(0,3).toLowerCase())+1:0;
    const isDispatch=/^DAILY\s+DISPATCH/i.test(name);if(!month&&!isDispatch)continue;
    const record=rows(await xml(links.get(sheet.getAttribute('r:id'))));
    if(isDispatch){
      let list=[];
      for(const r of record){
        if(normalize(r[3])==='TOTAL'&&list.length){
          let stated;try{stated=[Number(r[4]),amount(r[5])]}catch{list=[];continue}
          if(list.every(x=>x[0]===list[0][0]&&Number.isSafeInteger(x[2])&&x[2]>=0&&x[3]!==null)&&list.reduce((a,x)=>a+x[2],0)===stated[0]&&list.reduce((a,x)=>a+x[3],0)===stated[1]){
            const d={day:list[0][0],list,stated};dailyDispatches.set(d.day,d);
          }
          list=[];continue;
        }
        if(!r[2]||!/^\d+$/.test(r[1]||'')||!r[3])continue;
        if(r[4]==null||r[5]==null)continue;
        try{
          const [d,m,y]=dateParts(r[2]),day=y+'-'+pad(m)+'-'+pad(d);
          const check=new Date(day+'T00:00:00Z');
          if(!Number.isFinite(check.getTime())||check.toISOString().slice(0,10)!==day)continue;
          if(list.length&&list[0][0]!==day)list=[];
          list.push([day,person(r[3]),Number(r[4]),amount(r[5])]);
        }catch{list=[]}
      }
      for(let i=0;i<record.length;i++){
        const header=record[i];
        for(let c=0;c<header.length;c++){
          const match=normalize(header[c]).match(/^SALES?\s*PERSON\s*[- ]?\s*([A-Z]+)\s*[-_ ]\s*(20\d{2})$/);
          if(!match||normalize(header[c+1])!=='DISPATCH NO'||normalize(header[c+2])!=='AMOUNT')continue;
          const month=names.indexOf(match[1].slice(0,3).toLowerCase())+1;
          if(!month)continue;
          const period=match[2]+'-'+pad(month), list=[];let stated=null,invalid=false;
          for(const r of record.slice(i+1)){
            const label=normalize(r[c]);
            if(!label){if(list.length)break;continue}
            if(label==='TOTAL'){try{stated=[Number(r[c+1]),amount(r[c+2])]}catch{invalid=true}break}
            if(!/^\d+$/.test(String(r[c-1]??''))||r[c+1]==null||r[c+2]==null){invalid=true;break}
            const n=Number(r[c+1]),p=person(label);let v;try{v=amount(r[c+2])}catch{invalid=true;break}
            if(!Number.isSafeInteger(n)||n<0||v===null||list.some(x=>x[0]===p)){invalid=true;break}
            list.push([p,n,v]);
          }
          if(!invalid&&list.length&&stated&&list.reduce((a,r)=>a+r[1],0)===stated[0]&&list.reduce((a,r)=>a+r[2],0)===stated[1])monthlyDispatches.set(period,{period,list,stated});
        }
      }
      continue;
    }
    const header=record.findIndex(r=>normalize(r[1])==='DATE'&&normalize(r[5])==='INVOICE VALUE');
    if(header<0){if(!record.some(r=>normalize(r[4])&&normalize(r[2])&&r[5]!=null))continue;throw Error('Invoice header missing in '+name);}
    const seller=record[header].findIndex(x=>/^SALES?\s*PERSON$/.test(normalize(x)));
    const period=match[2]+'-'+pad(month);
    for(const original of record.slice(header+1)){
      const blocks=[original];if(period==='2025-05'&&original[18])blocks.push(original.slice(14));
      for(const r of blocks){
        if(!normalize(r[4])&&!(normalize(r[2])&&r[5]!=null))continue;
        let day;
        try{
          [day]=dateParts(r[1],+match[2]);
          if(day>new Date(Date.UTC(+match[2],month,0)).getUTCDate())throw Error('Invalid invoice day');
        }catch{
          const cell=(r===original?'B':'P')+original.sheetRow;
          const value=String(r[1]??'').trim().replace(/\s+/g,' ').slice(0,80);
          throw Error('Invalid invoice date in "'+name+'", cell '+cell+': '+(value?JSON.stringify(value):'blank')+'. Enter a valid date such as 05/12/2026 (DD/MM/YYYY).');
        }
        const date=period+'-'+pad(day),paise=amount(r[5]),rawSeller=seller<0?'':normalize(r[seller]);
        let product=normalize(r[3]);product=({MODULE:'Module',MODULES:'Module',INVERTER:'Inverter'})[product]||product||'Unspecified';
        const sig=JSON.stringify([date,normalize(r[2]),product,normalize(r[4]),paise,rawSeller,r[6],r[7],r[8]]);
        if(seen.has(sig)){duplicates++;continue}seen.add(sig);
        if(/^B\s*&\s*[QOS]$/i.test(product))product='B&S';
        const p=person(rawSeller),key=JSON.stringify([date,p,product]);
        if(!group.has(key))group.set(key,[period,p,product,0,0,0,date]);const row=group.get(key);
        row[3]+=paise??0;row[4]++;row[5]+=Number(paise===null);
        if(normalize(r[2])){
          const company=normalize(r[2]),variant=[r[6],r[7]].map(normalize).find(x=>['DCR','NON DCR','NON-DCR'].includes(x))||'';
          const material=product==='Module'&&['DCR','NON DCR','NON-DCR'].includes(variant)?'Module · '+(variant==='DCR'?'DCR':'Non-DCR'):product;
          const ck=JSON.stringify([period,company,material,p]);
          if(!customerPurchases.has(ck))customerPurchases.set(ck,[period,company,material,p,date,0,0,0,0,0]);
          const purchase=customerPurchases.get(ck);
          if(paise>0){if(!purchase[5]||date>purchase[4])purchase[4]=date;purchase[5]++;purchase[6]+=paise;}
          else if(!purchase[5]&&date>purchase[4])purchase[4]=date;
          purchase[7]++;purchase[8]+=paise??0;purchase[9]+=Number(paise===null);
        }
        total+=paise??0;count++;missing+=Number(paise===null);
        if(!first||date<first)first=date;if(date>last)last=date;
      }
    }
  }
  const result=[...group.values()];
  if(!result.length||result.reduce((a,r)=>a+r[3],0)!==total||result.reduce((a,r)=>a+r[4],0)!==count||result.reduce((a,r)=>a+r[5],0)!==missing)throw Error('The invoice rows did not reconcile.');
  const dailyHistory=[...dailyDispatches.values()].sort((a,b)=>a.day.localeCompare(b.day));dispatch=dailyHistory.at(-1)||null;
  return {result,first,last,dispatch,dailyHistory,customerPurchases:[...customerPurchases.values()],monthlyDispatches:[...monthlyDispatches.values()].sort((a,b)=>a.period.localeCompare(b.period)),duplicates,filename:file.name};
}

if (typeof module !== 'undefined') module.exports = readSalesWorkbook;

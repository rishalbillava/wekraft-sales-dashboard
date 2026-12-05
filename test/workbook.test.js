const {test}=require('node:test');
const assert=require('node:assert/strict');
const {DOMParser}=require('@xmldom/xmldom');
const parse=require('../public/workbook');
const {validate}=require('../lib/store');

// Minimal real XLSX containers exercise the same XML/ZIP path as OneDrive.
function zip(files){
  const local=[],central=[];let offset=0;
  for(const [path,xml] of Object.entries(files)){
    const name=Buffer.from(path),body=Buffer.from(xml),head=Buffer.alloc(30),entry=Buffer.alloc(46);
    head.writeUInt32LE(0x04034b50);head.writeUInt32LE(body.length,18);head.writeUInt32LE(body.length,22);head.writeUInt16LE(name.length,26);
    entry.writeUInt32LE(0x02014b50);entry.writeUInt32LE(body.length,20);entry.writeUInt32LE(body.length,24);entry.writeUInt16LE(name.length,28);entry.writeUInt32LE(offset,42);
    local.push(head,name,body);central.push(entry,name);offset+=head.length+name.length+body.length;
  }
  const directory=Buffer.concat(central),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}
const escape=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/"/g,'&quot;');
const cell=(ref,value,type='inlineStr')=>type==='inlineStr'?`<c r="${ref}" t="inlineStr"><is><t>${escape(value)}</t></is></c>`:`<c r="${ref}" t="${type}"><v>${escape(value)}</v></c>`;
function workbook(value,{sheet='DEC-2026',row=7,date1904=false,type='inlineStr',side=false,extra=''}={}){
  const header=`<row r="3">${cell('B3','DATE')}${cell('F3','INVOICE VALUE')}${cell('J3','SALES PERSON')}</row>`;
  const data=side?`${cell('P'+row,value,type)}${cell('Q'+row,'Example Ltd')}${cell('R'+row,'Module')}${cell('S'+row,'INV-1')}${cell('T'+row,'1234.56','n')}`:`${cell('B'+row,value,type)}${cell('C'+row,'Example Ltd')}${cell('D'+row,'Module')}${cell('E'+row,'INV-1')}${cell('F'+row,'1234.56','n')}${cell('J'+row,'AKSHAY')}`;
  const bytes=zip({
    'xl/workbook.xml':`<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr date1904="${Number(date1904)}"/><sheets><sheet name="${sheet}" r:id="r1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':`<worksheet><sheetData>${header}<row r="${row}">${data}</row>${extra}</sheetData></worksheet>`
  });
  return {name:'test.xlsx',arrayBuffer:async()=>bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)};
}

for(const value of ['05/12/2026','5.12.26','05-12-2026','2026-12-05','2026/12/05','2026-12-05T00:00:00Z','2026-12-05T23:30:00-05:00','05/12/2026 12:30 PM','5-Dec-2026','05 December 2026']){
  test('imports '+value,async()=>{
    const result=await parse(workbook(value),DOMParser);
    assert.equal(result.first,'2026-12-05');assert.equal(result.last,'2026-12-05');
    assert.equal(result.result[0][3],123456);assert.equal(result.result[0][4],1);
    assert.equal(result.customerPurchases[0][6],123456);assert.equal(validate(result,''),true);
  });
}
for(const date1904 of [false,true]){
  test('Excel serial dates, epoch '+(date1904?'1904':'1900'),async()=>{
    const epoch=date1904?Date.UTC(1904,0,1):Date.UTC(1899,11,30);
    const serial=(Date.UTC(2026,11,5)-epoch)/86400000+0.75;
    const result=await parse(workbook(serial,{date1904,type:'n'}),DOMParser);
    assert.equal(result.last,'2026-12-05');
  });
}
test('ISO typed date cells',async()=>assert.equal((await parse(workbook('2026-12-05T00:00:00',{type:'d'}),DOMParser)).last,'2026-12-05'));
for(const value of ['', 'pending', '#VALUE!', '31/11/2026','29/02/2026','2026-02-30','05/13/2026','60','999999999999999999999999']){
  test('rejects invalid date '+JSON.stringify(value)+' with exact cell',async()=>{
    await assert.rejects(parse(workbook(value,{row:42}),DOMParser),e=>e.message.includes('"DEC-2026", cell B42')&&e.message.includes(value||'blank'));
  });
}
test('side table date error retains original row/column',async()=>{
  await assert.rejects(parse(workbook('pending',{sheet:'MAY-2025',row:99,side:true}),DOMParser),/cell P99/);
});
test('date beyond worksheet month is rejected',async()=>{
  await assert.rejects(parse(workbook('31/12/2026',{sheet:'NOV-2026'}),DOMParser),/cell B7/);
});
test('existing worksheet period remains authoritative',async()=>{
  assert.equal((await parse(workbook('05/12/2025'),DOMParser)).last,'2026-12-05');
});
test('existing five-digit year typo retains worksheet-year handling',async()=>{
  assert.equal((await parse(workbook('27.05.20206',{sheet:'May-2026',row:691}),DOMParser)).last,'2026-05-27');
});
test('ambiguous numeric dates retain Indian day/month order',async()=>{
  assert.equal((await parse(workbook('04/05/2026'),DOMParser)).last,'2026-12-04');
});

test('OneDrive exposes the date cell and never saves a failed import',async t=>{
  const store=require('../lib/store'),crypto=require('node:crypto');
  const secret='test-client-secret',iv=Buffer.alloc(12),cipher=crypto.createCipheriv('aes-256-gcm',crypto.createHash('sha256').update(secret).digest(),iv);
  const encrypted=Buffer.concat([cipher.update('test-refresh-token'),cipher.final()]);
  const sealed=Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64');
  const env={...process.env};process.env.MS_CLIENT_SECRET=secret;process.env.ONEDRIVE_SHARE_URL='https://example.invalid/book';
  t.after(()=>{process.env=env;delete require.cache[require.resolve('../lib/onedrive')];});
  t.mock.method(store,'redis',async([command])=>command==='GET'?sealed:1);
  const save=t.mock.method(store,'save',async()=>1);
  const file=workbook('pending',{row:42});
  t.mock.method(global,'fetch',async url=>{
    if(String(url).endsWith('/token'))return Response.json({access_token:'test-access-token'});
    if(String(url).endsWith('/content'))return new Response(await file.arrayBuffer());
    return Response.json({name:'test.xlsx',file:{},id:'item',parentReference:{driveId:'drive'}});
  });
  delete require.cache[require.resolve('../lib/onedrive')];
  await assert.rejects(require('../lib/onedrive').refresh(),/Workbook validation failed: Invalid invoice date in "DEC-2026", cell B42/);
  assert.equal(save.mock.calls.length,0);
});

(()=>{
'use strict';
if(embeddedOrderDemo)return;
// Номера строк листа «Материалы». Ставки хранятся отдельно от основной базы.
const names=[null,null,null,
"Нет","Тюббинг 15х15+покраска","Тюббинг 20х20+покраска","Тюббинг 20х40+покраска",null,
"Нет","Композит 1200х4000","Композит 1500х4000","ПВХ 8 мм","ПВХ 10 мм",null,
"Нет","Ораджет 720 дпи","Ораджет 1440 дпи","Ораджет 720 дпи+ламинация","Ораджет 1440 дпи+ламинация","Транслюцент 720 дпи","Транслюцент 1440 дпи","Транслюцент 720 дпи+ламинация","Транслюцент 1440 дпи+ламинация","Оракал 641 цветной","Оракал 641 цветной+нарезка","Оракал зеркальный","Оракал зеркальный+нарезка","Оракал 8500 цветной","Ораджет белый","УФ печать",null,
"Нет","ПВХ 5 мм","ПВХ 8 мм","ПВХ 10 мм",null,"ПВХ 2 мм","ПВХ 3 мм","ПВХ 5 мм","ПВХ 8 мм","Акрил цветной 3 мм","Акрил 2 мм. молочный",null,"Акрил молочный 3 мм","Акрил прозрачный 3 мм","Акрил цветной 3 мм","Акрил прозрачный 10 мм","Сотовый поликарбонат 4мм","Баннер транслюцентный 360 дпи",null,"1 линз 0,3 Вт. холодный белый","2х линз 0,72 Вт. холодный белый","3х линз 1,08 Вт. холодный белый","4х линз 1,44 Вт. холодный белый",null,"60 ватт уличный","60 ватт интерьерный","100 ватт уличный","100 ватт интерьерный","150 ватт уличный","150 ватт интерьерный","200 ватт уличный","200 ватт интерьерный","300 ватт уличный","300 ватт интерьерный",null,"Клей космофен","Клей Инкрустация","Баннер 300 гр.+ печать","Баннер 440 гр. + печать","Фотореле","Фурнитура Кабель+разное",null,
"Нет","ПВХ 1-5 мм","ПВХ 6-10 мм","Акрил 1-2 мм","Акрил 3-4 мм","АКП","Акрил 3-4 мм с бортом","ПВХ 1-5 мм с бортом"];
const types=['box','frame','base','halo','slot'];
const el=id=>document.getElementById(id), esc=v=>xml(v).replaceAll("'",'&#39;');
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:4});
const ratesKey='printirk-materials-55',historyKey='printirk-sign-history-v2';
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
let book=read(ratesKey,{}),history=read(historyKey,[]),dirty=false;
function fresh(x={}){
 const kind=x.kind||'box',w=x.width/1000||0,h=x.height/1000||0,dep=x.depth/1000||0;
 return {kind,visitMin:visitMinimum(),uid:crypto.randomUUID(),source:x.source||'',number:'',date:new Date().toLocaleDateString('ru-RU'),
 qty:x.qty||1,frame:0,width:w,height:h,depth:dep,perim:0,area:0,
 baseP:w&&h?2*(w+h):0,baseA:w*h,baseD:kind==='slot'?dep:0,
 led:0,psu:0,relay:false,coeff:2.5,mount:x.mount||'none',pct:20,manual:0,transport:0,
 choices:{},rates:{...book},custom:0};
}
let d=fresh();
function fields(){
 const list=[['frame','Длина рамы, м']];
 if(!types.includes(d.kind))return [['custom','Изготовление, ₽',true],['qty','Количество, шт.',true]];
 if(d.kind==='box')list.push(['width','Ширина, м',true],['height','Высота, м',true],['depth','Глубина, м',true]);
 else{
  list.push(['perim','Периметр букв, м',true],['area','Площадь букв, м²',true]);
  if(d.kind!=='slot')list.push(['depth','Глубина букв, м',true]);
  if(d.kind!=='frame')list.push(['baseP','Периметр подложки, м',d.kind!=='halo'||!!d.baseA],['baseA','Площадь подложки, м²',d.kind!=='halo'||!!d.baseP],['baseD','Глубина подложки, м']);
 }
 return [...list,['led','Диоды, шт.'],['psu','Блоки питания, шт.'],['qty','Количество вывесок, шт.',true]];
}
// Расход на одну конструкцию. Фрезеровка повторяет столбец G своего листа.
function lines(){
 const k=d.kind,box=k==='box',base=k==='base',slot=k==='slot',halo=k==='halo';
 if(!types.includes(k))return [];
 const p=box?2*(d.width+d.height):d.perim,a=box?d.width*d.height:d.area;
 const side=p*d.depth,b=d.baseA,wrap=b+d.baseP*d.baseD;
 const rows=[];
 function add(key,title,qty,id,first=id,last=id,noMarkup=false){
  const n=d.choices[key]??id,off=[3,8,14,31,73].includes(n),rate=off?0:d.rates[n];
  const unit=n<7||n>=73?'м':n>=50&&n<=71&&![68,69].includes(n)?(n===71?'компл.':'шт.'):'м²';
  const factor=noMarkup?1:d.coeff;
  rows.push({key,title,qty:off?0:qty,n,first,last,rate,factor,unit,sum:!qty||off?0:rate?qty*rate*factor:null});
 }
 add('frame','Рама',d.frame,box||slot?6:5,3,6);
 if(base||halo||slot)add('base','Подложка',slot?b:wrap,slot?10:halo?8:11,8,12);
 add('face',box?'Лицо (+10%)':'Лицо букв',box?a*1.1:a,43,43,48);
 if(!slot)add('side','Торцы',side,box?39:base?38:37,36,41);
 add('back',slot||halo?'Задник подложки':'Задник',slot||halo?b:a,slot?33:34,31,34);
 add('faceFilm',base?'Оклейка лица и торцов':'Оклейка лица',base?a+side:a,base||halo?23:18,14,29);
 if(box)add('backFilm','Оклейка задника',a,14,14,29);
 if(!slot&&!base)add('edgeFilm','Оклейка торцов',side,halo?23:18,14,29);
 if(base||slot||halo)add('baseFilm','Оклейка подложки',base?b:wrap,base?27:halo?23:18,14,29);
 if(slot)add('backFilm','Оклейка задника',b,18,14,29);
 add('led','Диоды',d.led,base?51:box||halo?52:53,50,53);
 add('psu','Блок питания',d.psu,base?56:halo?59:slot?57:61,55,64);
 if(!slot){
  add('cutFace','Фрезеровка лица',p,base||halo?80:79,73,80,true);
  add('cutBack',box?'Фрезеровка задника':'Фрезеровка задника букв',p,halo?74:75,73,80,!base);
 }
 if(base||halo||slot)add('cutBase','Фрезеровка подложки',d.baseP,base?73:78,73,80,halo);
 if(slot||halo)add('cutRear','Фрезеровка задника подложки',d.baseP,75,73,80,halo);
 if(d.relay)add('relay','Фотореле',1,70);
 if(!box)add('template','Шаблон',a*1.2,68,68,69);
 add('fix','Фурнитура',Math.ceil((box?d.width:p)/20),71);
 add('glue','Клей',p/20,66,66,67);
 return rows;
}
function totals(){
 const rows=lines(),missing=rows.filter(r=>r.sum===null);
 const production=Math.round((rows.length?rows.reduce((s,r)=>s+r.sum,0):d.custom)*d.qty);
 const rawMount=d.mount==='manual'?d.manual:d.mount==='percent'?Math.round(production*d.pct/100):0;
 const notes=[];
 const mount=d.mount==='none'?0:rawMount+minimumDelta(notes,'выезда на монтаж',d.visitMin??0,rawMount);
 return {rows,missing,production,mount,notes,total:production+mount+d.transport};
}
function title(){return signKinds[d.kind]+' · '+d.qty+' шт.'}
function jobText(rows){
 const text=[title()];
 if(d.kind==='box'&&d.width&&d.height)text.push('Размер '+[d.width,d.height,d.depth].filter(Boolean).map(v=>fmt(v*1000).replace(/\s/g,'')).join(' × ')+' мм');
 else if(d.width&&d.height)text.push('Габариты '+Math.round(d.width*1000)+' × '+Math.round(d.height*1000)+' мм');
 if(d.kind!=='box'&&d.perim&&d.area)text.push('Буквы по макету · '+fmt(d.perim)+' м по контуру, '+fmt(d.area)+' м²');
 if(d.kind!=='box'&&d.kind!=='slot'&&d.depth)text.push('Глубина букв '+fmt(d.depth*1000)+' мм');
 if(['base','slot','halo'].includes(d.kind)&&d.baseD)text.push('Глубина подложки '+fmt(d.baseD*1000)+' мм');
 for(const r of rows){
  if(!r.qty||['fix','glue'].includes(r.key))continue;
  if(r.key==='relay'){text.push('Установить фотореле');continue}
  const count=['led','psu','frame'].includes(r.key)?' · '+fmt(r.qty)+' '+r.unit:'';
  text.push(r.title.replace(' (+10%)','')+' — '+names[r.n]+count);
 }
 if(d.mount!=='none')text.push('С монтажом');

 return text.join('\n');
}
// Предыдущие сметы можно выгрузить без изменения сохранённых ставок.
const legacy=read('printirk-sign-history-v1',[]);
const groups=['Изготовление','Нарезка','Печать наклеек','Шаблон','Фрезеровка','Транспорт','Спецтехника'];
const fix=v=>Math.round((v+Number.EPSILON)*10000)/10000;
function legacyTotals(d){
 const by=Object.fromEntries(groups.map(g=>[g,0]));
 const lines=d.rows.map(r=>{
   const k=r.factor===''?d.coeff:r.factor,qty=fix(r.qty*d.qty),cost=fix(qty*r.rate);
   const min=({11:750,12:750,13:990})[r.id]||0;
   const sum=qty&&cost>0?Math.max(min,Math.round(fix(cost*k))):0;
   by[r.dept]+=sum;
   return {...r,k,qty,cost,sum};
 });
 const trip=d.transport==='hours'?Math.round(d.hours*d.hourRate):d.transport==='manual'?roundSale(d.trip):0;
 if(trip>0){
   by['Транспорт']+=trip;
   lines.push({name:'Доставка',qty:d.transport==='hours'?d.hours:1,unit:d.transport==='hours'?'ч':'усл.',dept:'Транспорт',rate:d.transport==='hours'?d.hourRate:trip,cost:trip,k:1,sum:trip,detail:'С погрузкой и разгрузкой'});
 }
 const mill=by['Фрезеровка'];
 if(mill>0&&mill<500){
   lines.push({name:'Доплата до минимума',qty:1,unit:'усл.',dept:'Фрезеровка',rate:500-mill,cost:500-mill,k:1,sum:500-mill,detail:'1.11'});
   by['Фрезеровка']=500;
 }
 const production=groups.slice(0,5).reduce((a,k)=>a+by[k],0);
 const base=production;
 const mount=d.mount==='percent'?Math.round(base*d.pct/100):d.mount==='manual'?roundSale(d.manual):0;
 return {lines,by,production,base,mount,total:production+mount+by['Транспорт']+by['Спецтехника']};
}

function workbookRows(_,job){
 if(_.rows){
  const t=legacyTotals(_);
  const data=[{cells:['Смета v54 · '+(_.number||'')+' · '+signKinds[_.kind]+' · '+_.qty+' шт.'],style:1,merge:true},
   {cells:['Работа','Участок','Расход','Ед.','Ставка','Коэфф.','Сумма, ₽'],style:2},
   ...t.lines.map(r=>({cells:[r.name,r.dept,r.qty,r.unit,r.rate,r.k,r.sum],style:0})),
   {cells:['Монтаж',t.mount],style:0},{cells:['Итого, ₽',t.total],style:3}];
  return {data,cols:[38,20,12,10,15,12,16]};
 }
 const t=totals(),data=[];
 const line=(cells,style=0,merge=false)=>data.push({cells,style,merge});
 if(job){
  const text=el('sg-text').value.trim();
  for(const row of text.split('\n'))for(const part of row.match(/.{1,900}/gu)||[''])line([part],0,true);
  return {data,cols:[49,49]};
 }
 line(['Смета '+d.number+'   '+title()],1,true);
 for(const [k,label] of fields())if(d[k]&&k!=='qty'&&k!=='custom')line([label,d[k]]);
 if(t.rows.length)line(['Назначение','Материал','Расход на 1 шт.','Ставка, ₽','Коэфф.','Сумма, ₽ за тираж'],2);
 for(const r of t.rows)if(r.qty)line([r.title,names[r.n],fmt(r.qty)+' '+r.unit,r.rate,r.factor,Math.round(r.sum*d.qty*100)/100]);
 line(['Изготовление',t.production],2);
 if(t.mount)line(['Монтаж',t.mount]);
 for(const note of t.notes)line([note],0,true);
 if(d.transport)line(['Транспорт',d.transport]);
 line(['Итого, ₽',t.total],3);
 return {data,cols:[26,38,16,13,10,17]};
}
function xml(v){
 return String(v??'').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
}
function sheetXml({data,cols},job){
 const letter=i=>String.fromCharCode(65+i),merges=[];
 const rows=data.map(({cells,style,merge},i)=>{
   const j=i+1;
   if(merge)merges.push('<mergeCell ref="A'+j+':'+letter(cols.length-1)+j+'"/>');
   const lines=Math.max(1,...cells.map((v,k)=>typeof v==='string'?v.split('\n').reduce((s,l)=>s+Math.max(1,Math.ceil(l.length/((merge?cols.reduce((a,b)=>a+b):cols[k])*.77))),0):1));
   return '<row r="'+j+'" ht="'+Math.min(405,Math.max(style===1?32:23,lines*16+7))+'" customHeight="1">'+cells.map((v,k)=>{
     const start='<c r="'+letter(k)+j+'" s="'+style+'"';
     if(typeof v==='number')return start+'><v>'+v+'</v></c>';
     if(v?.f)return start+'><f>'+xml(v.f)+'</f><v>'+v.v+'</v></c>';
     return start+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
   }).join('')+'</row>';
 }).join('');
 return '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews><cols>'+cols.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows+'</sheetData><mergeCells count="'+merges.length+'">'+merges.join('')+'</mergeCells><pageMargins left="0.3" right="0.3" top="0.45" bottom="0.45" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="'+(job?'portrait':'landscape')+'" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
// ZIP store, UTF-8, CRC32. Без загрузки библиотек или отправки данных.
function zipFiles(files){
 const enc=new TextEncoder(),chunks=[],directory=[];
 const word=n=>[n&255,n>>>8&255],long=n=>[...word(n),...word(n>>>16)];
 let offset=0;
 for(const [name,xmlText] of Object.entries(files)){
   const bytes=enc.encode('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+xmlText),path=enc.encode(name);
   let crc=-1;
   for(const val of bytes){crc^=val;for(let i=0;i<8;i++)crc=crc&1?(crc>>>1)^0xedb88320:crc>>>1}
   const common=[...word(20),...word(2048),0,0,0,0,33,0,...long(~crc),...long(bytes.length),...long(bytes.length),...word(path.length),0,0];
   const header=Uint8Array.from([80,75,3,4,...common,...path]);
   chunks.push(header,bytes);
   directory.push(80,75,1,2,20,0,...common,...Array(10).fill(0),...long(offset),...path);
   offset+=header.length+bytes.length;
 }
 const count=word(chunks.length/2);
 return new Blob([...chunks,Uint8Array.from(directory),Uint8Array.from([80,75,5,6,0,0,0,0,...count,...count,...long(directory.length),...long(offset),0,0])],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function xlsx(d,job){
 const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const links=items=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+items.map(([name,target],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/'+name+'" Target="'+target+'"/>').join('')+'</Relationships>';
 return zipFiles({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+[['workbook','sheet.main'],['styles','styles'],['worksheets/sheet1','worksheet']].map(([path,type])=>'<Override PartName="/xl/'+path+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.'+type+'+xml"/>').join('')+'</Types>',
 '_rels/.rels':links([['officeDocument','xl/workbook.xml']]),
 'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+(job?'ТЗ':'Смета')+'" sheetId="1" r:id="rId1"/></sheets><calcPr calcMode="auto"/></workbook>',
 'xl/_rels/workbook.xml.rels':links([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
 'xl/styles.xml':'<styleSheet xmlns="'+main+'"><fonts count="3"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+['222F49','E6EDF6','DCF5EB','FFF1D4'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills><borders count="1"><border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E8EF"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">'+[0,2,3,4,5].map((fill,i)=>'<xf numFmtId="0" fontId="'+Math.min(2,i)+'" fillId="'+fill+'" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':sheetXml(workbookRows(d,job),job)
 });
}

const root=el('signView');
function opts(items,selected){
 return items.map(([id,label])=>'<option value="'+esc(id)+'" '+(id===selected?'selected':'')+'>'+esc(label)+'</option>').join('');
}
function field([k,label,req]){
 const step=['led','psu','qty','manual','transport','custom'].includes(k)?1:'any';
 return '<label class="sg-field" id="line-'+k+'">'+label+'<input id="sg-'+k+'" data-num="'+k+'" type="number" step="'+step+'" min="'+(k==='qty'?1:0)+'" placeholder="'+(req?'…':'0')+'" value="'+(d[k]||'')+'"></label>';
}
function draw(){
 const kinds=types.includes(d.kind)?types:[...types,d.kind];
 root.innerHTML=`
 <div class="panel sg-bar">
 <select id="sg-kind" aria-label="Тип вывески">${opts(kinds.map(k=>[k,signKinds[k]]),d.kind)}</select>
 <input id="sg-number" placeholder="Название / номер" aria-label="Название или номер сметы" value="${esc(d.number)}">
 <button class="btn" id="saveEstimate">Сохранить</button>
 <select id="sg-history" aria-label="Сохранённые сметы">${opts([['','Мои сметы ('+(history.length+legacy.length)+')'],...legacy.map((s,i)=>['old'+i,'Excel v54 · '+(s.number||signKinds[s.kind])+' · '+s.saved]),...history.map((s,i)=>[i,[s.number,signKinds[s.kind],s.saved].filter(Boolean).join(' · ')])],'')}</select>
 <button class="btn" id="sg-new">+ Новая</button>
 </div>
 <div id="sg-status" role="status"></div>
 <div class="sg-grid">
 <div>
 <div class="panel"><h2>Параметры одной вывески</h2>
 <div id="sg-fields">${fields().map(field).join('')}</div>
 ${types.includes(d.kind)?'<label><input type="checkbox" id="sg-relay" '+(d.relay?'checked':'')+'> Фотореле</label>':''}
 </div>
 <div class="panel">
 ${types.includes(d.kind)?field(['coeff','Коэффициент']):''}
 <div class="sg-money">Изготовление <b id="sg-production"></b></div>
 <label class="sg-money">Монтаж<select id="sg-mount">${opts([['none','Без монтажа'],['percent','% от изготовления'],['manual','Суммой']],d.mount)}</select></label>
 ${field(['pct','Монтаж, %'])}${field(['manual','Монтаж, ₽'])}
 <div class="sg-money" id="sg-mountSum"></div><div class="minimum-note" id="sg-mountNote" role="status"></div>
 ${field(['transport','Транспорт, ₽'])}
 <div class="sg-money sg-final">Итого <output id="sg-total"></output></div>
 <div id="sg-warning" class="sg-info"></div>
 <div class="sg-bar"><button class="btn primary" id="sg-transfer">В расчёт</button><button class="btn" id="sg-xls">Смета Excel</button><button class="btn" id="printEstimate">PDF</button></div>
 </div>
 </div>
 <div>
 <div class="panel" ${types.includes(d.kind)?'':'hidden'}><h2>Материалы и работы</h2>
 <div id="sg-lines"></div>
 <details id="sg-import" ${Object.keys(d.rates).length?'':'open'}>
 <summary>Загрузить цены материалов</summary>
 <p>Скопируйте <a href="https://docs.google.com/spreadsheets/d/1eH9XpecSVk6CPuVfohbncgvx39JIzUHOdoXVAyGubhg/edit#gid=155061217&range=A2:D65" target="_blank" rel="noopener noreferrer">A2:D65 с листа «Вывески — материалы»</a> и вставьте ниже. Цены сохраняются в этом браузере. Повторите после изменения цен.</p>
 <textarea rows="2" id="sg-paste" aria-label="Ставки из таблицы" placeholder="Вставьте диапазон из таблицы"></textarea>
 <button class="btn" id="sg-load">Применить цены</button> <span id="sg-loaded"></span>
 </details></div>
 <div class="panel"><div class="sg-bar"><strong style="margin-right:auto">ТЗ для цеха</strong><button class="btn primary" id="sg-job">ТЗ Excel</button></div>
 <details id="sg-details" ${d.text!=null?'open':''}><summary>Посмотреть и изменить текст</summary>
 <textarea rows="12" id="sg-text" aria-label="Текст ТЗ для цеха"></textarea>
 <button class="btn" id="sg-reset">Составить заново по расчёту</button> <span id="sg-textStatus"></span>
 </details></div></div></div>`;
 update();
}
function update(){
 const t=totals();
 const bad=fields().find(([k,,required])=>required&&!d[k]);
 const invalid=root.querySelector('input:invalid');
 const error=invalid?'Проверьте выделенное поле':bad?'Укажите значение поля «'+bad[1]+'»':
  t.rows.length&&!d.coeff?'Укажите коэффициент':t.missing.length?'Нужны цены материалов. Нажмите «Цена» в строке или загрузите таблицу.':
  d.mount==='manual'&&!d.manual||d.mount==='percent'&&!d.pct?'Укажите стоимость монтажа':!Number.isFinite(t.total)||t.total<=0?'Проверьте сумму':'';
 el('sg-warning').textContent=error;
 el('line-pct').hidden=d.mount!=='percent';el('line-manual').hidden=d.mount!=='manual';
 el('sg-mountSum').hidden=d.mount==='none';
 el('sg-mountNote').textContent=error?'':t.notes.join('');
 el('sg-mountSum').textContent=error?'':'Монтаж · '+money(t.mount);
 el('sg-production').textContent=bad||t.missing.length||!t.production?'—':money(t.production);
 el('sg-total').textContent=error?'—':money(t.total);
 for(const id of ['sg-xls','printEstimate','sg-transfer'])el(id).disabled=!!error;
 const txt=el('sg-text');
 if(d.text==null)txt.value=jobText(t.rows);
 else if(document.activeElement!==txt)txt.value=d.text;
 el('sg-job').disabled=!txt.value.trim();
 el('sg-textStatus').textContent=d.text==null?'':'Текст изменён вручную и больше не обновляется автоматически.';
 el('sg-lines').innerHTML='<div class="sg-row sg-caption"><div>Назначение</div><div>Материал</div><span>На 1 шт.</span><span>Сумма, ₽</span></div>'+t.rows.map(r=>{
  const choices=Array.from({length:r.last-r.first+1},(_,i)=>[r.first+i,names[r.first+i]]);
  const pick=r.first===r.last?'<small>'+esc(names[r.n])+'</small>':'<select aria-label="'+r.title+'" data-pick="'+r.key+'">'+opts(choices,r.n)+'</select>';
  const hint=r.rate?fmt(r.qty)+' × '+fmt(r.rate)+' ₽ × '+fmt(r.factor)+' × '+d.qty+' шт.':'Указать цену за '+r.unit;
  const sum=!r.qty?'—':'<button class="sg-rate" data-rate="'+r.n+'" title="'+hint+'">'+(r.sum==null?'Цена':fmt(Math.round(r.sum*d.qty*100)/100))+'</button>';
  return '<div class="sg-row" id="row-'+r.key+'"><div>'+r.title+'</div>'+pick+'<output>'+(r.qty?fmt(r.qty)+' '+r.unit:'—')+'</output><span>'+sum+'</span></div>';
 }).join('');
}
function applyRates(){
 const rates={};
 for(const line of el('sg-paste').value.trim().split(/\r?\n/)){
  const [label,unit,raw,code]=line.split('\t');
  if(code==='Код')continue;
  const i=Number(code?.trim().match(/^S(\d+)$/)?.[1]);
  if(!names[i]||names[i]!==label.trim()||i in rates)throw Error('Проверьте названия и коды в A2:D65');
  const num=Number(raw.replace(/\s|₽|р\.?/g,'').replace(',','.'));
  if(raw.trim()&&(!Number.isFinite(num)||num<=0))throw Error('Проверьте цену · '+label);
  rates[i]=num||null;
 }
 if(Object.keys(rates).length!==64||!Object.values(rates).some(Boolean))throw Error('Нужен весь диапазон A2:D65');
 localStorage.setItem(ratesKey,JSON.stringify(rates));book=rates;d.rates={...book};d.visitMin=visitMinimum();dirty=true;
 el('sg-import').open=false;el('sg-paste').value='';
 status('Загружено ставок · '+Object.values(rates).filter(Boolean).length);update();
}
function status(text){el('sg-status').textContent=text}
function save(){
 const next=[{...structuredClone(d),saved:new Date().toLocaleString('ru-RU')},...history];
 try{localStorage.setItem(historyKey,JSON.stringify(next))}
 catch{status('Не удалось сохранить в браузере. Скачайте Excel.');return false}
 history=next;dirty=false;draw();status('Смета сохранена в этом браузере');return true;
}
function download(job,draft=d){
 const link=document.createElement('a');
 link.download=(job?'ТЗ_':'Смета_')+(draft.number||signKinds[draft.kind]).replace(/[\\/:*?"<>|]/g,'_')+'.xlsx';
 link.href=URL.createObjectURL(xlsx(draft,job));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
function print(){
 const {data,cols}=workbookRows(d,false);
 const out=document.createElement('div');out.id='sg-print';
 out.innerHTML='<table>'+data.map(r=>'<tr class="style'+r.style+'">'+r.cells.map(v=>'<td colspan="'+(r.merge?cols.length:1)+'">'+esc(v?.v??v)+'</td>').join('')+'</tr>').join('')+'</table>';
 document.body.append(out);document.body.classList.add('print-sign');
 const title=document.title;document.title='Смета '+(d.number||d.date);
 try{window.print()}finally{document.title=title;document.body.classList.remove('print-sign');out.remove()}
}
function transfer(){
 const t=totals();if(!save())return;
 const item={name:title(),price:t.total,costKnown:false,cost:0,source:d.source||title(),
 details:['Изготовление · '+money(t.production),t.mount?'Монтаж · '+money(t.mount):'',...t.notes,d.transport?'Транспорт · '+money(d.transport):''].filter(Boolean),
 signEstimate:true,parsed:JSON.stringify({type:'signJob',uid:d.uid,qty:d.qty})};
 const prev=autoItems.findIndex(v=>v.signEstimate&&JSON.parse(v.parsed).uid===d.uid);
 if(prev<0)autoItems.push(item);else autoItems[prev]=item;
 goAuto();renderAuto();el('autoRows').scrollIntoView({block:'center'});
}
const ok=()=>!dirty||confirm('Закрыть несохранённую смету?');
root.addEventListener('input',e=>{
 const v=e.target,k=v.dataset.num;
 if(k)d[k]=Number(v.value);
 else if(v.id==='sg-number')d.number=v.value;
 else if(v.id==='sg-text')d.text=v.value;
 else return;
 if(k)d.visitMin=visitMinimum();dirty=true;status('');update();
});
root.addEventListener('change',e=>{
 const v=e.target;
 if(v.id==='sg-history'&&v.value!==''){
  if(v.value.startsWith('old')){download(false,legacy[Number(v.value.slice(3))]);v.value='';return}
  if(!ok()){v.value='';return}
  d=structuredClone(history[+v.value]);dirty=false;draw();return;
 }
 if(v.id==='sg-kind'){
  if(!ok()){v.value=d.kind;return}
  d=fresh({kind:v.value});dirty=false;draw();return;
 }
 if(v.dataset.pick)d.choices[v.dataset.pick]=Number(v.value);
 else if(v.id==='sg-mount')d.mount=v.value;
 else if(v.id==='sg-relay')d.relay=v.checked;
 else return;
 d.visitMin=visitMinimum();dirty=true;status('');update();
 if(v.dataset.pick)root.querySelector('[data-pick="'+v.dataset.pick+'"]').focus({preventScroll:true});
});
root.addEventListener('click',e=>{
 const v=e.target,i=v.dataset.rate;
 if(i){
  const s=prompt(names[i]+' · цена за единицу для этой сметы, ₽',d.rates[i]||'');
  if(s===null)return;
  const n=Number(s.replace(/\s/g,'').replace(',','.'));
  if(!Number.isFinite(n)||n<=0){status('Введите цену больше нуля');return}
  d.rates[i]=n;d.visitMin=visitMinimum();dirty=true;status('');update();
 }
 switch(v.id){
 case 'sg-reset':delete d.text;dirty=true;update();break;
 case 'sg-load':try{applyRates()}catch(e){el('sg-loaded').textContent=e.message}break;
 case 'sg-new':if(ok()){d=fresh();dirty=false;draw()}break;
 case 'saveEstimate':save();break;
 case 'sg-transfer':transfer();break;
 case 'sg-job':download(true);break;
 case 'sg-xls':download(false);break;
 case 'printEstimate':print();break;
 }
});
function show(){draw();document.querySelector('[data-view="signView"]').click();window.scrollTo(0,0)}
window.openSign=i=>{
 const x=detected[i];if(!x||x.type!=='signJob')return;
 if(d.source!==x.source){if(!ok())return;d=fresh(x);dirty=false}
 show();
};
window.reopenSign=i=>{
 const item=autoItems[i];if(!item?.signEstimate||!ok())return;
 const saved=history.find(s=>s.uid===JSON.parse(item.parsed).uid);
 if(!saved)return;
 d=structuredClone(saved);dirty=false;show();
};
draw();
})();

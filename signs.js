(()=>{
'use strict';
// Сметы вывесок. Приватные закупочные ставки загружаются только в браузер менеджера.
const stock=[["Акрил молочный 3 мм","м²","Изготовление",0,1],
["ПВХ 2 мм","м²","Изготовление",0,1],
["ПВХ 3 мм","м²","Изготовление",0,1],
["ПВХ 5 мм","м²","Изготовление",0,1],
["ПВХ 8 мм","м²","Изготовление",0,1],
["ПВХ 10 мм","м²","Изготовление",0,1],
["Композит белый","м²","Изготовление",0,1],
["Борт алюминиевый белый 80 мм","п.м.","Изготовление",0,1],
["Борт алюминиевый белый 60 мм","п.м.","Изготовление",0,1],
["Оцинкованная сталь","м²","Изготовление",0,1],
["Сотовый поликарбонат 6 мм","м²","Изготовление",0,1],
["Рама 15×15 с покраской","п.м.","Изготовление",220,0],
["Рама 20×20 с покраской","п.м.","Изготовление",275,0],
["Рама 20×40 с покраской","п.м.","Изготовление",517,0],
["Oracal 641 стандарт","м²","Изготовление",1400,0],
["Oracal 8500","м²","Изготовление",3200,0],
["Плоттерная нарезка","м²","Нарезка",990,0],
["Выборка","м²","Нарезка",399,0],
["Монтажная плёнка","м²","Нарезка",490,0],
["Наклейки 720 dpi","м²","Печать наклеек",603.9,0],
["Наклейки 1440 dpi","м²","Печать наклеек",988.9,0],
["Транслюцент 720 dpi","м²","Печать наклеек",2081.64,0],
["Шаблон на баннере 290 г 240 dpi","м²","Шаблон",196.9,0],
["Шаблон на баннере 440 г 240 dpi","м²","Шаблон",262.9,0],
["Фрезеровка · ПВХ 1–5 мм","п.м.","Фрезеровка",53.9,0],
["Фрезеровка · ПВХ 6–10 мм","п.м.","Фрезеровка",64.9,0],
["Фрезеровка · ПВХ 1–5 мм с бортом","п.м.","Фрезеровка",97.9,0],
["Фрезеровка · Акрил 3–4 мм","п.м.","Фрезеровка",86.9,0],
["Фрезеровка · Акрил 3–4 мм с бортом","п.м.","Фрезеровка",218.9,0],
["Фрезеровка · АКП","п.м.","Фрезеровка",64.9,0],
["Фотореле","шт.","Изготовление",900,0],
["Доставка","ч","Транспорт",2750,0],
["Автовышка","ч","Спецтехника",2420,0],
["Модули ELFLED SOL+ 2SMD, 40 шт.","уп.","Изготовление",0,1],
["Модуль ELF SOL+ 2SMD","шт.","Изготовление",0,1],
["Модуль ELF SOL +DOT","шт.","Изготовление",0,1],
["Модуль ELF EDGE-130 1,5 Вт","шт.","Изготовление",0,1],
["Лента ELFLED ZigZag 24 В, 5 м","кат.","Изготовление",0,1],
["БП ELF герметичный 250 Вт","шт.","Изготовление",0,1],
["БП ELF герметичный 200 Вт","шт.","Изготовление",0,1],
["БП ELF герметичный 100 Вт","шт.","Изготовление",0,1],
["БП ELF интерьерный 24 В 60 Вт","шт.","Изготовление",0,1],
["Клей Оконг","шт.","Изготовление",0,1],
["Крепёж","компл.","Изготовление",0,1],
["Кабель","компл.","Изготовление",0,1],
["Дистанционные держатели","компл.","Изготовление",0,1]];

const groups=['Изготовление','Нарезка','Печать наклеек','Шаблон','Фрезеровка','Транспорт','Спецтехника'];
const localRead=(key,d)=>{try{return JSON.parse(localStorage.getItem('printirk-'+key))??d}catch{return d}};
const rateBook=localRead('sign-prices-v1',{});
function importRates(text){
 const result={};
 for(const line of text.split(/\r?\n/)){
   const [name,unit,value,mode]=line.split('\t'),id=stock.findIndex(r=>r[0]===name?.trim());
   if(id<0)continue;
   const price=n(value?.replace(/[\s₽]/g,''));
   if(unit!==stock[id][1]||!(price>0&&Number.isFinite(price))||mode&&mode!==(stock[id][4]?'Материал':'Тариф'))throw Error('Проверьте единицу и ставку · '+name);
   result[id]=price;
 }
 if(!Object.keys(result).length)throw Error('Скопируйте столбцы A–C нового листа вместе с ценами.');
 return result;
}
const fix=v=>Math.round((v+Number.EPSILON)*10000)/10000;
const materialRate=id=>rateBook[id]??(id>=1&&id<=5?catalogData?.sections?.sign_plates?.products?.find(p=>p.name==='Пластик '+[0,2,3,5,8,10][id]+' мм')?.material_cost_per_m2:0)??0;
function lineFor(id,qty=1,detail='',key='',group){
 const [name,unit,dept,rate,raw]=stock[id]||['','шт.',group||groups[0],0,1];
 return {id,name,unit,dept,qty:fix(qty),detail,rate:rateBook[id]??(rate||materialRate(id)),factor:raw?'':1,key};
}
function geometry(d){
 const w=d.width/1000,h=d.height/1000,b=d.depth/1000,p=fix(2*(w+h)),a=fix(w*h),l=d.perimeter,s=d.area;
 const box=['box','double','dark'].includes(d.kind),base=['base','halo','slot','frieze'].includes(d.kind),slot=d.kind==='slot',rows=[];
 function add(key,id,q,detail){rows.push(lineFor(id,q,detail,key))}
 if(d.frame)add('frame',12,d.frame,'Рама');
 if(box){
   const faces=d.kind==='double'?2:1;
   const economy=d.kind==='box'&&d.variant===0,banner=d.kind==='box'&&d.variant===2;
   add('face',d.kind==='dark'?3:economy?10:banner?-1:0,a*1.1*faces,'Лицо · запас 10%');
   if(banner)Object.assign(rows.at(-1),{name:'Баннер транслюцентный с натяжкой',unit:'м²',factor:1});
   add('side',economy||banner?9:2,p*b,'Торцы');
   if(faces===1)add('back',5,a,'Задник');
   if(!economy&&!banner)add('frontMill',d.kind==='dark'?26:28,p*faces,'Лицо');
   if(faces===1)add('backMill',25,p,'Задник');
 }else if(base||['plain','frame'].includes(d.kind)){
   const sub=fix(a+p*d.baseDepth/1000);
   if(base){
     add('base',6,slot?a:sub,'Подложка');
     add('subMill',29,p,'Подложка');
     if(slot||d.kind==='halo'){
       add('back',4,a,'Задник подложки');
       add('backMill',25,p,'Задник подложки');
     }
   }
   if(d.kind!=='frieze'){
     add('face',d.kind==='plain'?3:0,s,'Лицо букв / элементов');
     if(!slot){
       add('side',2,l*b,'Торцы букв');
       add('frontMill',d.kind==='plain'?26:28,l,'Лицо букв');
       if(d.kind!=='halo'){
         add('back',4,s,'Задник букв');
         add('backMill',25,l,'Задник букв');
       }
     }
     add('template',22,s*1.2,'Шаблон · запас 20%');
   }
 }
 if(box||base||['frame','plain'].includes(d.kind)){
   const length=box?p:l;
   if(length){add('glue',42,length/20,'Норма на 20 пог. м');add('hardware',43,Math.ceil(length/20),'Крепление')}
 }
 if(d.light==='Да'){
   add('led',34,d.led,'Подсветка');
   add('psu',38,d.psu,'Питание');
   if(d.photo==='Да')add('photo',30,1,'Фотореле');
 }
 if(d.kind==='cross'&&d.width&&d.height&&d.sides){
   const sec=catalogData.sections.pharmacy_crosses,r=sec.standard_sizes.find(r=>r.name===d.width+'×'+d.height+' мм');
   const tariff=r?r[d.sides===2?'two_side':'one_side']:sec.per_m2[d.sides-1].price;
   rows.push({...lineFor(-1),key:'cross',name:'Крест · '+d.sides+' стор.',detail:r?'Стандарт 1.4':'Пиксельный 1.4',unit:r?'шт.':'м²',qty:r?1:a,rate:tariff,factor:1});
 }
 return rows;
}
function refreshGeometry(d,reset=false){
 const old=d.rows||[],preset=geometry(d);
 d.rows=preset.filter(r=>!d.excluded.includes(r.key)).map(r=>{
   const prev=old.find(o=>o.key===r.key);
   if(reset||!prev||r.key==='cross')return r;
   return {...prev,qty:prev.manual?prev.qty:r.qty};
 }).concat(old.filter(r=>!r.key));
}
function newSign(x={}){
 const date=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Irkutsk'});
 const d={uid:crypto.randomUUID(),kind:'box',source:'',qty:1,count:1,width:0,height:0,letterH:0,letterW:0,depth:0,baseDepth:0,frame:0,area:0,perimeter:0,led:0,psu:0,photo:'Нет',sides:0,variant:1,font:0,
 number:'',client:'',date,due:'',manager:'',office:'Иркутск',workshop:'',place:'',mockup:'',assembly:'',paint:'',power:'',install:'',packing:'',comments:'',coeff:2.5,transport:'',hourRate:rateBook[31]??stock[31][3],hours:0,trip:0,mount:'',pct:20,manual:0,approved:false,excluded:[],rows:[],...x};
 d.light=['dark','plain','frieze'].includes(d.kind)?'Нет':['cross','neon','other'].includes(d.kind)?'По макету':'Да';
 if(d.kind==='double')d.sides=2;
 refreshGeometry(d);
 return d;
}
function totals(d){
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
function signName(d){return signKinds[d.kind]+' · '+d.width+'×'+d.height+' мм · '+d.qty+' шт.'}
function signText(d,t){
 const parts=[signName(d)];
 if(d.kind==='box')parts.push('Исполнение — '+['эконом','норма','баннер','с объёмными элементами','сложная форма'][d.variant]);
 if(d.kind==='cross')parts.push('Пиксельный крест · ПВХ и Oracal');
 if(d.sides)parts.push('Сторон — '+d.sides);
 if(['frame','base','plain','halo'].includes(d.kind))parts.push('Букв / элементов — '+d.count+(d.letterH?', высота '+d.letterH+' мм':'')+(d.letterW?', ширина '+d.letterW+' мм':''));
 for(const [key,title,unit] of [['depth','Глубина','мм'],['baseDepth','Глубина подложки','мм'],['perimeter','Периметр элементов','пог. м'],['area','Площадь элементов','м²'],['frame','Длина профиля','пог. м']])if(d[key])parts.push(title+' — '+d[key]+' '+unit);
 parts.push('Подсветка — '+d.light+(d.photo==='Да'?' · фотореле':''),d.paint&&'Цвета и плёнки — '+d.paint,d.assembly&&'Сборка и крепление — '+d.assembly,d.light!=='Нет'&&d.power&&'Светотехника и вывод провода — '+d.power,t.by['Транспорт']&&'Доставка — '+(d.place||'уточнить адрес'),d.mount==='none'?'Без монтажа':d.mount?'Монтаж — '+(d.install||'уточнить'):'Монтаж не указан',d.packing&&'Упаковка и контроль — '+d.packing,d.mockup&&'Макет — '+d.mockup,d.comments);
 return parts.filter(Boolean).join('\n');
}
function signCosts(t){
 return [...groups.map(g=>[g,t.by[g]]),['Монтаж',t.mount]].filter(a=>a[1]).map(([g,v])=>[g==='Нарезка'?'Нарезка · интерьерный цех':g==='Фрезеровка'?'Фрезеровка · фрезеровщик':g,v]);
}
function signIssues(d,t){
 const issues=[];
 if(!(d.width>0&&d.height>0&&Number.isSafeInteger(d.qty)&&d.qty>0))issues.push('габариты и количество');
 if(!d.mount)issues.push('вариант монтажа');
 if(!d.transport&&!d.rows.some(r=>r.dept==='Транспорт')&&(Math.max(d.width,d.height)>2000||Math.min(d.width,d.height)>1000))issues.push('проверка транспорта');
 if((d.transport==='hours'&&!(d.hours>0&&d.hourRate>0))||(d.transport==='manual'&&!(d.trip>0)))issues.push('стоимость доставки');
 if(['hours','manual'].includes(d.transport)&&d.rows.some(r=>r.dept==='Транспорт'))issues.push('транспорт уже есть в строках, оставьте один способ');
 if([d.frame,d.area,d.perimeter,d.depth,d.baseDepth,d.led,d.psu].some(v=>v<0))issues.push('параметры конструкции');
 if(d.kind==='cross'&&!d.sides)issues.push('стороны креста');
 if(!t.production||!Number.isSafeInteger(t.total)||d.coeff<=0||d.pct<0||d.manual<0||t.lines.some(r=>!r.name.trim()||!r.unit.trim()||!(r.qty>0&&r.rate>0&&r.k>0&&r.sum>0)))issues.push('названия, расход и цены строк');
 if(d.rows.some(r=>r.id===32&&r.qty*d.qty<2))issues.push('автовышка от 2 часов');
 if(['base','frame','halo','plain','slot'].includes(d.kind)&&!(d.area>0&&d.perimeter>0&&d.count>0))issues.push('площадь и периметр элементов по макету');
 if(d.light==='Да'&&(!Number.isSafeInteger(d.led)||!Number.isSafeInteger(d.psu)||d.led<1||d.psu<1))issues.push('число модулей и БП или свет по макету');
 if(d.mount==='percent'&&!(d.pct>0)||d.mount==='manual'&&!(d.manual>0))issues.push('сумма или процент монтажа');
 if(d.kind==='cross'&&d.width!==d.height)issues.push('квадратный габарит креста или смета по макету');
 if(!d.approved)issues.push('проверка сметы');
 return issues;
}
function jobIssues(d,t){
 const issues=signIssues(d,t);
 for(const [key,title] of [['number','номер'],['client','заказчик'],['manager','менеджер'],['office','офис'],['workshop','цех изготовления'],['date','дата'],['due','срок'],['place','отгрузка'],['assembly','сборка'],['paint','цвета'],['packing','упаковка']])if(!d[key]?.trim())issues.push(title);
 if(['frame','base','plain','halo','box','double','dark'].includes(d.kind)&&!d.depth)issues.push('глубина');
 if(d.light!=='Нет'&&!d.power.trim())issues.push('светотехника');
 if(d.mount!=='none'&&!d.install.trim())issues.push('условия монтажа');
 if(d.due&&d.due<d.date)issues.push('порядок дат');
 return issues;
}
// Локальный экспорт Office Open XML. В файле наряда нет скрытых листов или закупочных цен.
function workbookRows(d,job){
 const t=totals(d),data=[],cols=job?[30,19,15,18,20,22]:[28,11,11,31,14,14,11,16,22];
 const add=(cells,style=0,merge=false)=>data.push({cells,style,merge});
 const line=(s,style=0)=>add([s],style,true);
 const head=s=>line(s,2);
 const pending=job?jobIssues(d,t):signIssues(d,t);
 line('PRINTIRK   /   '+(job?'ЗАКАЗ-НАРЯД НА ПРОИЗВОДСТВО':'ВНУТРЕННЯЯ СМЕТА')+'   № '+(d.number||'—'),1);
 if(pending.length)line('ЧЕРНОВИК · проверить — '+pending.join(', '),4);
 const date=s=>s?s.split('-').reverse().join('.'):'—';
 line('Дата '+date(d.date)+'     /     Срок исполнения '+date(d.due)+'     /     '+(d.client||'Заказчик не указан'));
 line('Менеджер и офис — '+d.manager+' · '+d.office+'     /     Место отгрузки — '+(d.place||'—'));
 if(job){
   head('Цех изготовления · '+(d.workshop||'не выбран'));
   line('Принят цехом __________     Сдача / монтаж __________     Ответственный за монтаж __________________');
   line('Изготовитель _____________________________________     Подпись __________________');
   head('Описание производимых работ и услуг');
   for(const s of signText(d,t).split('\n'))for(const chunk of s.match(/.{1,500}/gu)||[])line(chunk);
   head('Материалы и операции на весь заказ');
   add(['Позиция','Кол-во','Ед.','Назначение','Участок','Отметка'],2);
   for(const r of t.lines)if(r.name!=='Доплата до минимума')add([r.name,r.qty,r.unit,r.detail,r.dept,'']);
   head('Стоимость по видам работ');
   for(const [g,v] of signCosts(t))line(g+'  ·  '+money(v));
   line('Итого по заказу    '+money(t.total),3);
   line('Работу сдал ___________________________      Принял ___________________________');
 }else{
   line(signName(d)+'    /    Коэффициент материалов × '+d.coeff);
   const last=[];
   for(const [i,label] of ['Материалы и комплектация','Наши работы','Монтаж, транспорт и спецтехника'].entries()){
     const lines=t.lines.filter(r=>(groups.indexOf(r.dept)>=5?2:r.dept===groups[0]?0:1)===i);
     if(i===2&&d.mount!=='none'&&d.mount)lines.unshift({name:'Монтаж',dept:'Монтаж',qty:1,unit:'усл.',detail:d.mount==='manual'?'Вручную':d.pct+'% от '+money(t.base),rate:t.mount,cost:t.mount,k:1,sum:t.mount});
     if(!lines.length)continue;
     head(label);
     add(['Материал / работа','Кол-во','Ед.','Характеристики','Ставка, ₽','База, ₽','Коэф.','Итого, ₽','Строка наряда'],2);
     const first=data.length+1;
     for(const r of lines){
       const j=data.length+1;
       let sum='ROUND(F'+j+'*G'+j+',0)',min=({11:750,12:750,13:990})[r.id];
       if(min)sum='IF(F'+j+'>0,MAX('+min+','+sum+'),0)';
       add([r.name,r.qty,r.unit,r.detail,r.rate,{f:'ROUND(B'+j+'*E'+j+',4)',v:r.cost},r.k,{f:sum,v:r.sum},r.dept]);
     }
     const end=data.length;
     add(['Итого по разделу','','','','',{f:'SUM(F'+first+':F'+end+')',v:fix(lines.reduce((s,r)=>s+r.cost,0))},'',{f:'SUM(H'+first+':H'+end+')',v:lines.reduce((s,r)=>s+r.sum,0)}],3);
     last.push('H'+data.length);
   }
   add(['ОБЩИЙ ИТОГ, ₽','','','','','','',{f:last.join('+')||'0',v:t.total}],1);
   line('База включает закупочные ставки и готовые тарифы. Минимумы и монтаж зафиксированы на момент выгрузки. Пересчёт выполняйте в калькуляторе.');
 }
 return {data,cols};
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
 'xl/workbook.xml':'<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets><sheet name="'+(job?'Заказ-наряд':'Смета')+'" sheetId="1" r:id="rId1"/></sheets><calcPr calcMode="auto"/></workbook>',
 'xl/_rels/workbook.xml.rels':links([['worksheet','worksheets/sheet1.xml'],['styles','styles.xml']]),
 'xl/styles.xml':'<styleSheet xmlns="'+main+'"><fonts count="3"><font><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+['222F49','E6EDF6','DCF5EB','FFF1D4'].map(c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>').join('')+'</fills><borders count="1"><border><left/><right/><top/><bottom style="thin"><color rgb="FFE2E8EF"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">'+[0,2,3,4,5].map((fill,i)=>'<xf numFmtId="0" fontId="'+Math.min(2,i)+'" fillId="'+fill+'" borderId="0" xfId="0" applyAlignment="1" applyFill="1" applyFont="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':sheetXml(workbookRows(d,job),job)
 });
}

const el=id=>document.getElementById(id),esc=v=>quoteHtml(v??'').replaceAll('"','&quot;');
let d,dirty=false,history=localRead('sign-history-v1',[]);
function message(s){el('sg-msg').textContent=s}
function warn(s){el('sg-warning').textContent=s}
function okReplace(){return !dirty||confirm('Есть несохранённые изменения. Открыть другую смету?')}
function saveSign(){
 const snapshot=structuredClone({...d,saved:new Date().toLocaleString('ru-RU')});
 const next=[snapshot,...history.filter(v=>!(v.uid===d.uid&&v.saved===snapshot.saved))];
 try{localStorage.setItem('printirk-sign-history-v1',JSON.stringify(next))}
 catch{warn('В браузере нет места. Скачайте смету Excel.');return false}
 history=next;dirty=false;listSigns();message('Сохранено в этом браузере · '+snapshot.saved);return true;
}
function listSigns(){
 el('sg-history').innerHTML='<option value="">Открыть сохранённую · '+history.length+'</option>'+history.map((v,i)=>'<option value="'+i+'">'+esc([v.number,v.client,signName(v),v.saved].filter(Boolean).join(' · '))+'</option>').join('');
}
function open(i){
 const x=detected[i];
 if(!x||x.type!=='signJob')return;
 if(!d||d.source!==x.source){
   if(!okReplace())return;
   d=newSign(x);dirty=true;draw();
 }
 document.querySelector('[data-view="signView"]').click();window.scrollTo(0,0);
}
function fresh(){
 if(!okReplace())return;
 d=newSign();dirty=false;draw();
}
function fields(items){
 return items.map(([k,title,type='number',opts])=>{
   const v=d[k],a=' id="sg-'+k+'" data-field="'+k+'" ';
   let field=opts?'<select'+a+'>'+opOptions(opts,v)+'</select>':type==='area'?'<textarea'+a+'>'+esc(v)+'</textarea>':'<input'+a+'type="'+type+'" value="'+esc(type==='number'&&v===0?'':v)+'" '+(type==='number'?'min="0" step="any"':'')+'>';
   return '<label>'+title+field+'</label>';
 }).join('');
}
function draw(){
 const letters=['base','frame','halo','plain','slot'].includes(d.kind),sub=['base','halo','slot','frieze'].includes(d.kind);
 let main=[['kind','Конструкция','select',signKinds],['width','Ширина, мм'],['height','Высота, мм'],['depth','Глубина, мм'],['qty','Изделий, шт.'],['frame','Профиль рамы, пог. м']];
 if(letters)main.push(['count','Букв / фигур, шт.'],['letterH','Высота буквы, мм'],['letterW','Ширина буквы, мм'],['font','Шрифт','select',{0:'Прямой',1:'Прописной',2:'С засечками'}],['perimeter','Периметр букв, м'],['area','Площадь букв, м²']);
 if(sub)main.push(['baseDepth','Глубина подложки, мм']);
 if(d.kind==='box')main.push(['variant','Исполнение','select',{0:'Эконом',1:'Норма',2:'Баннер',3:'С объёмными элементами',4:'Сложная форма'}]);
 if(d.kind==='cross')main.push(['sides','Число сторон','select',{0:'Выберите',1:'Одна',2:'Две'}]);
 main.push(['light','Свет по смете','select',{'Да':'Модули и БП','Нет':'Без подсветки','По макету':'В составе изделия / вручную'}]);
 if(d.light==='Да')main.push(['led','Модулей, шт.'],['psu','Блоков питания, шт.'],['photo','Фотореле','select',{'Нет':'Нет','Да':'Да'}]);
 el('sg-main').innerHTML=fields(main);
 el('sg-header').innerHTML=fields([['number','№ заказа','text'],['client','Заказчик / название','text'],['date','Дата заказа','date'],['due','Срок исполнения','date'],['manager','Менеджер, контакт','text'],['office','Офис','text'],['workshop','Цех изготовления','select',{'':'Выберите цех','Ангарск':'Ангарск','Иркутск':'Иркутск'}],['place','Место отгрузки / адрес','text'],['mockup','Ссылка или имя макета','text']]);
 el('sg-notes').innerHTML=fields([['paint','Цвета, плёнки, коды и оклейка','area'],['assembly','Конструкция, рама, сборка и крепление','area'],...(d.light!=='Нет'?[['power','Модели, напряжение, вывод провода','area']]:[]),...(d.mount!=='none'?[['install','Адрес, монтаж и подключение','area']]:[]),['packing','Упаковка, фото и видео','area'],['comments','Дополнительные указания','area']]);
 el('sg-coeff').value=d.coeff;
 el('sg-coeff').dataset.field='coeff';
 el('sg-mount-fields').innerHTML=fields([['mount','Монтаж','select',{'':'Выберите',none:'Без монтажа',percent:'% от всей вывески',manual:'Сумма вручную'}],...(d.mount==='percent'?[['pct','Монтаж, %']]:d.mount==='manual'?[['manual','Монтаж, ₽']]:[]),['transport','Транспорт','select',{'':'Выберите',none:'Не нужен',hours:'Доставка по часам',manual:'Сумма вручную'}],...(d.transport==='hours'?[['hours','Часы с погрузкой'],['hourRate','Ставка за час, ₽']]:d.transport==='manual'?[['trip','Транспорт, ₽']]:[])]);
 el('sg-approve').checked=d.approved;
 el('sg-pick').innerHTML='<option value="-1">Своя позиция</option>'+stock.map(([name,unit],j)=>j===31?'':'<option value="'+j+'">'+esc(name)+' · '+unit+'</option>').join('');
 listSigns();message(dirty?'Черновик · не сохранён':'');drawRows();update();
}
function alternatives(r,i){
   const sets=[[0,1,2,3,4,5,6,9,10],[7,8],[11,12,13],[14,15],[19,20,21],[22,23],[24,25,26,27,28,29],[34,35,36],[38,39,40,41]];
   const ids=sets.find(set=>set.includes(r.id));
   if(!ids)return '';
   return '<select data-swap="'+i+'" aria-label="Заменить позицию '+(i+1)+'"><option value="">Заменить…</option>'+ids.map(j=>'<option value="'+j+'">'+esc(stock[j][0])+'</option>').join('')+'</select>';
 }
function drawRows(){
 const input=(i,r,k,label,num=false)=>'<input data-idx="'+i+'" data-key="'+k+'" aria-label="'+label+'" title="'+label+'" placeholder="'+(k==='factor'?d.coeff:label)+'" value="'+esc(num&&!r[k]?'':r[k])+'" '+(num?'type="number" min="0" step="any"':'')+' class="'+(num&&k!=='factor'&&!r[k]?'missing':'')+'">';
 el('sg-lines').innerHTML='<div class="sg-row sg-cols"><b style="text-align:left">Позиция</b><span>Расход</span><span>Ед.</span><span>Ставка, ₽</span><span>Коэф.</span><span>В наряде</span><b>Сумма</b></div>'+d.rows.map((r,i)=>
 '<div class="sg-row">'+input(i,r,'name','Материал или работа')+input(i,r,'qty','Расход',true)+input(i,r,'unit','Единица')+input(i,r,'rate','Ставка',true)+input(i,r,'factor','Коэффициент',true)+
 '<select data-idx="'+i+'" data-key="dept" aria-label="Строка наряда">'+opOptions(Object.fromEntries(groups.map(g=>[g,g])),r.dept)+'</select><b id="sg-line-'+i+'"></b><button class="btn danger" data-remove="'+i+'" aria-label="Удалить строку '+(i+1)+'">×</button>'+'<div class="sg-detail">'+alternatives(r,i)+input(i,r,'detail','Характеристики')+'</div></div>').join('');
}
function materialList(t){return t.lines.filter(r=>r.name!=='Доплата до минимума').map(r=>[r.name,r.detail,r.qty+' '+r.unit].filter(Boolean).join(' · ')).join('\n')}
function update(){
 const t=totals(d);
 const big=Math.max(d.width,d.height)>2000||Math.min(d.width,d.height)>1000;
 const guide=el('sg-guide');
 guide.textContent=signGuide(d)+(big&&!d.transport?' · Крупный габарит. Проверьте транспорт и погрузку.':'');
 t.lines.forEach((r,i)=>{const target=el('sg-line-'+i);if(target)target.textContent=r.sum?money(r.sum):'Уточнить'});
 el('sg-sums').innerHTML=signCosts(t).map(([g,v])=>'<span>'+g+'<b>'+money(v)+'</b></span>').join('')+'<span>Вся вывеска до монтажа<b>'+money(t.production)+'</b></span>';
 const issues=signIssues(d,t),pending=jobIssues(d,t);
 el('sg-total').textContent=(issues.length?'Черновик · ':'Итого · ')+money(t.total);
 el('sg-preview').textContent=['Цех изготовления · '+(d.workshop||'не выбран'),signText(d,t),materialList(t),signCosts(t).map(([g,v])=>g+' — '+money(v)).join('\n')].join('\n\n');
 el('sg-transfer').disabled=!!issues.length;
 el('sg-job').textContent=pending.length?'Черновик наряда Excel':'Наряд Excel';
 warn((issues.length?'Для расчёта — '+issues.join(', ')+'. ':'')+(pending.length>issues.length?'Для наряда — '+pending.filter(x=>!issues.includes(x)).join(', '):pending.length?'':'Наряд готов. Проверьте макет перед передачей.'));
}
function changed(){
 dirty=true;d.approved=false;el('sg-approve').checked=false;message('Есть изменения');
}
function edit(e){
 const target=e.target,{field,idx,key}=target.dataset;
 if(e.type==='input'&&target.tagName==='SELECT'||e.type==='change'&&target.tagName!=='SELECT')return;
 if(target.dataset.swap!=null&&target.value!==''){
   const i=+target.dataset.swap;
   const r=d.rows[i];
   d.rows[i]={...lineFor(+target.value,r.qty,r.detail,r.key),manual:r.manual};
   changed();drawRows();update();return;
 }
 if(field){
   if(field==='light')d.photo='Нет';
   const value=target.type==='number'||['font','sides','variant'].includes(field)?n(target.value):target.value;
   const reset=field==='kind'||field==='variant';
   if(reset&&d.rows.length&&!confirm('Заменить расчётные строки под новую конструкцию? Свои строки и реквизиты останутся.')){target.value=d[field];return}
   d[field]=value;changed();
   if(field==='variant')d.excluded=[];
   if(field==='kind'){
     const fresh=newSign({kind:value});
     Object.assign(d,{light:fresh.light,photo:'Нет',sides:value==='double'?2:0,excluded:[],variant:value==='double'?5:1,perimeter:0,area:0,baseDepth:0});
   }
   if(['kind','variant','width','height','depth','baseDepth','frame','perimeter','area','light','led','psu','photo','sides'].includes(field)){
     refreshGeometry(d,reset);drawRows();
   }
   if(['kind','variant','light','photo','mount','sides','transport'].includes(field)){draw();return}
   if(field==='coeff')el('sg-lines').querySelectorAll('[data-key="factor"]').forEach(i=>i.placeholder=d.coeff);
 }else if(key){
   const r=d.rows[idx];
   r[key]=target.type==='number'?(key==='factor'&&target.value===''?'':n(target.value)):target.value;
   if(key==='qty'){
     if(['led','psu','frame'].includes(r.key)){
       d[r.key]=r.qty;el('sg-'+r.key).value=r.qty;
     }else r.manual=true;
   }
   if(key==='name'||key==='unit'||key==='rate')r.custom=true;
   if(key==='name'||key==='unit')r.id=-1;
   target.classList.toggle('missing',target.type==='number'&&key!=='factor'&&!r[key]);changed();
 }else return;
 update();
}
function download(job){
 const link=document.createElement('a'),draft=(job?jobIssues:signIssues)(d,totals(d)).length?'Черновик_':'';
 link.download=(draft+(job?'Наряд_'+(d.workshop?d.workshop+'_':''):'Смета_')+(d.number||d.date)).replace(/[\\/:*?"<>|]/g,'_')+'.xlsx';
 link.href=URL.createObjectURL(xlsx(d,job));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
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
 const t=totals(d);
 if(signIssues(d,t).length)return;
 if(!saveSign())return;
 const item={name:signName(d),price:t.total,costKnown:false,cost:0,source:d.source,details:signCosts(t).map(([g,v])=>g+' · '+money(v)),signEstimate:true,parsed:JSON.stringify({type:'signJob',uid:d.uid,qty:d.qty})};
 const prev=autoItems.findIndex(v=>v.signEstimate&&JSON.parse(v.parsed).uid===d.uid);
 if(prev<0)autoItems.push(item);else autoItems[prev]=item;
 goAuto();renderAuto();el('autoRows').scrollIntoView({block:'center'});
}

function init(){
 d=newSign();draw();
 el('signView').addEventListener('input',edit);
 el('signView').addEventListener('change',edit);
 el('sg-lines').onclick=e=>{
   const i=e.target.dataset.remove;if(i==null)return;
   const r=d.rows.splice(+i,1)[0];if(r.key)d.excluded.push(r.key);
   changed();drawRows();update();
 };
 el('sg-add').onclick=()=>{
   const id=Number(el('sg-pick').value);
   const r=lineFor(id,id===32?2:1);
   if(id<0)r.factor=1;
   d.rows.push(r);changed();drawRows();update();
   el('sg-lines').lastElementChild.querySelector('input').focus();
 };
 el('sg-history').onchange=e=>{
   if(e.target.value==='')return;
   if(!okReplace()){e.target.value='';return}
   d=structuredClone(history[+e.target.value]);dirty=false;
   draw();message('Открыта версия '+d.saved);
 };
 el('sg-approve').onchange=e=>{d.approved=e.target.checked;dirty=true;update()};
 el('sg-load').onclick=()=>{
   try{
     const rates=importRates(el('sg-paste').value);
     Object.assign(rateBook,rates);
     if(rates[31])d.hourRate=rates[31];
     for(const r of d.rows)if(!r.custom&&rates[r.id])r.rate=rates[r.id];
     changed();drawRows();update();el('sg-paste').value='';
     localStorage.setItem('printirk-sign-prices-v1',JSON.stringify(rateBook));
     el('sg-loaded').textContent='Принято ставок · '+Object.keys(rates).length;
   }catch(e){el('sg-loaded').textContent=e.message}
 };
 el('sg-new').onclick=fresh;
 el('saveEstimate').onclick=()=>{if(saveSign())warn('Смета сохранена. Чтобы открыть её на другом компьютере, скачайте Excel.')};
 el('sg-xls').onclick=()=>download(false);
 el('sg-job').onclick=()=>download(true);
 el('printEstimate').onclick=print;
 el('sg-transfer').onclick=transfer;

}
window.openSign=open;
window.reopenSign=i=>{
 const row=autoItems[i];if(!row?.signEstimate||!okReplace())return;
 const saved=history.find(x=>x.uid===JSON.parse(row.parsed).uid);
 if(!saved)return;
 d=structuredClone(saved);dirty=false;draw();
 document.querySelector('[data-view="signView"]').click();window.scrollTo(0,0);
};
if(!embeddedOrderDemo)catalogReady.then(init);
})();

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=process.env.CALCULATOR_ROOT||path.resolve(__dirname,'..');

async function calculator(){
  const html=fs.readFileSync(process.env.CALCULATOR_HTML||path.join(root,'index.html'),'utf8');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  new vm.Script(script); // Compile the complete page, including the independent sign calculator.
  const elements=new Map(),alerts=[];
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',style:{removeProperty(){}},removeAttribute(){},dataset:{},
      classList:{add(){},remove(){}},setAttribute(){},listeners:{},addEventListener(name,fn){this.listeners[name]=fn},scrollIntoView(){},focus(){},
      setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}});
    return elements.get(id);
  };
  const context=vm.createContext({
    document:{getElementById:element,querySelector:element,querySelectorAll:()=>[]},
    localStorage:{getItem:()=>null,setItem(){}},location:{href:'http://localhost/'},
    alert:message=>alerts.push(message),console,URL,URLSearchParams,Blob,
    fetch:async file=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'))})
  });
  // The sign estimator has independent DOM inputs. Run the actual automatic calculator.
  vm.runInContext(script,context);
  await vm.runInContext('Promise.all([catalogReady,synonymReady])',context);
  const run=code=>vm.runInContext(code,context);
  return {run,alerts,elements,
    async recognize(text){element('orderText').value=text;await run('recognize()');const items=JSON.parse(run('JSON.stringify(detected)'));return items.flatMap(x=>x.sizes?x.sizes.map(s=>({...x,...s,sizes:undefined})):x);},
    addAll(){run('detected.forEach((_,i)=>addDetected(i))');return JSON.parse(run('JSON.stringify(autoItems)'));}
  };
}
const print='Пленка 720 дпи, ламинация глянец. Резка в край. 930*955мм 12шт, 1420*955мм 6 шт';
const works='930*955мм 12шт, 1420*955мм 6 шт  Демонтаж старой пленки и монтаж новой пленки';
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);


test('quick specification: choose banner stock and print quality beside the text field',async()=>{
 const c=await calculator();const e=c.elements,order=e.get('orderText');
 order.value='Плёнка 720 dpi, 500×600 мм, 1 шт.\nбаннер';
 order.setSelectionRange(order.value.length,order.value.length);
 c.run('refreshQuickSpec()');
 function choose(label){
   const choice=c.run('(()=>{const scope=quickSpecScope(quickSpecOrder.value,quickSpecOrder.selectionStart);return quickCompletionChoices(scope,quickSpecContext(scope.text)).findIndex(x=>x.value==='+JSON.stringify(label)+')})()');
   assert.ok(choice>=0,label);
   c.run('chooseQuickCompletion('+choice+')');
 }
 choose('300 г');
 assert.equal(order.value.split('\n')[1],'баннер, 300 г');
 assert.match(e.get('quickSuggestions').innerHTML,/240 dpi/);
 assert.doesNotMatch(e.get('quickSuggestions').innerHTML,/720 dpi/);
 choose('240 dpi');
 choose('люверсы по углам');
 assert.equal(order.value.split('\n')[0],'Плёнка 720 dpi, 500×600 мм, 1 шт.');
 assert.equal(order.value.split('\n')[1],'баннер, 300 г, 240 dpi, люверсы по углам');
 assert.doesNotMatch(e.get('quickSuggestions').innerHTML,/люверсы через/);
 assert.doesNotMatch(e.get('quickSuggestions').innerHTML,/Размеры и тираж/);
 order.value+=', 2100×2000 мм, 2 шт.';
 await c.run('recognize()');
 const items=JSON.parse(c.run('JSON.stringify(detected)'));
 assert.deepEqual(items.map(x=>[x.type,x.qty]),[['film',1],['banner',2]]);
 assert.deepEqual([items[1].productId,items[1].grommetCount],['banner_290',4]);
 const item=c.addAll()[1];
 assert.equal(item.name,'Баннер 300 гр/м²');
 assert.ok(item.price>0);
});

test('quick specification: inline suggestions preserve typed dimensions and postprocessing',async()=>{
 const c=await calculator();const e=c.elements,order=e.get('orderText');
 order.value='Баннер 440, 2×3 м, без люверсов';
 c.run('refreshQuickSpec()');
 assert.match(e.get('quickSuggestions').innerHTML,/240 dpi/);
 c.run('chooseQuickCompletion(0)');
 order.value+=', 3 шт.';
 await c.run('recognize()');
 assert.match(order.value,/Баннер 440 г, 2×3 м, без люверсов/);
 const x=JSON.parse(c.run('JSON.stringify(detected[0])'));
 assert.equal(x.qty,3);
 assert.equal(x.noGrommets,true);
});

test('quick specification: incomplete signs and multi-size lines stay unchanged',async()=>{
 const c=await calculator();const e=c.elements,order=e.get('orderText');
 order.value='Табличка ПВХ 3 мм 500×700 мм';
 c.run('refreshQuickSpec()');
 assert.equal(order.value,'Табличка ПВХ 3 мм 500×700 мм');
 assert.match(e.get('quickSuggestions').innerHTML,/прямая УФ-печать CMYK/);
 c.run('chooseQuickCompletion(0)');
 await c.run('recognize()');
 const x=JSON.parse(c.run('JSON.stringify(detected[0])'));
 assert.deepEqual([x.type,x.material,x.technology,x.wmm,x.hmm],['sign_plate','Пластик 3 мм','uv_standard',500,700]);
 order.value='Плёнка 720 dpi 500×600 мм 1 шт. 500×700 мм 2 шт.';
 order.setSelectionRange(order.value.length,order.value.length);
 c.run('refreshQuickSpec()');
 assert.equal(e.get('quickSuggestions').hidden,true);
});

test('quick specification: poster and digital input works without a separate form',async()=>{
 const html=fs.readFileSync(process.env.CALCULATOR_HTML||path.join(root,'index.html'),'utf8');
 assert.doesNotMatch(html,/quickSpecDetails|quickSpecForm|Размеры и параметры по полям|Размеры и тираж|Подставить в ТЗ/);
 const c=await calculator();
 const [poster]=await c.recognize('Постер 1200×840 мм 1440 dpi');
 assert.equal(poster.dpi,1440);
 assert.ok(c.addAll()[0].price>0);
 await c.recognize('Печать А6 на кальке 4+0, 50 шт.');
 assert.equal(c.addAll().at(-1).price,754);
});

test('row 59: A6 color printing on tracing paper uses 13 A4 sheets and the digital tariff',async()=>{
 const c=await calculator();
 const [detected]=await c.recognize('печать А6 4+0 калька - 50шт');
 assert.deepEqual([detected.type,detected.format,detected.color,detected.paperKey,detected.qty],['poly','A6','4+0','Калька A4',50]);
 const [item]=c.addAll();
 assert.equal(item.price,13*(25+33));
 assert.ok(item.details.includes('A4: 4 шт./лист'));
 assert.ok(item.details.includes('печатных листов: 13'));
 assert.deepEqual(c.alerts,[]);
});

test('tracing paper: weight is distinct from quantity and custom layouts fit physical A4',async()=>{
 const c=await calculator();
 const [quantity]=await c.recognize('Печать А6 4+0 на кальке 150 шт.');
 assert.deepEqual([quantity.paperKey,quantity.qty],['Калька A4',150]);
 const [heavy]=await c.recognize('Печать А6 4+0 на кальке А4 200 г 50 шт.');
 assert.deepEqual([heavy.paperKey,heavy.qty],['Калька A4 200',50]);
 const [medium]=await c.recognize('Печать А6 4+0 на кальке 150 г 50 шт.');
 assert.deepEqual([medium.paperKey,medium.qty],['Калька A4 150',50]);
 const [custom]=await c.recognize('Печать 110х150 мм 4+0 на кальке 50 шт.');
 assert.deepEqual([custom.paperKey,custom.qty],['Калька A4',50]);
 const [item]=c.addAll();
 assert.ok(item.details.includes('A4: 2 шт./лист'));
 assert.ok(item.details.includes('печатных листов: 25'));
});

test('row 46: A5 folded certificates print on A4, score once and suggest editable 300 gsm',async()=>{
 const c=await calculator(),[x]=await c.recognize('Сертификаты 50шт - формат А5 в согнутом варианте - софт тач - плотные');
 assert.equal(x.type,'poly');assert.equal(x.finishedFormat,'A5');assert.equal(x.format,'A4');
 assert.deepEqual([x.wmm,x.hmm,x.qty,x.density,x.paperKey,x.post.bigs,x.lamination],[210,297,50,300,'300',1,'roll_soft']);
 const [item]=c.addAll();close(item.price,2700);assert.match(c.elements.get('autoSummaryItems').innerHTML,/готовый A5 в сгибе/);
 c.run("detected[0].density=170;detected[0].paperKey='170'");assert.equal(JSON.parse(c.run('JSON.stringify(detected[0])')).density,170);
});
for(const [row,source] of [[47,'баннер 440 гр 2000х1300 мм с люверсами 2 баннера'],[48,'баннер 440 гр 2000х1300 мм с люверсами 2 шт.']])test('row '+row+': product quantity is separate from grommets',async()=>{
 const c=await calculator(),[x]=await c.recognize(source);assert.equal(x.qty,2);assert.equal(x.grommetCount,0);assert.equal(x.grommet,300);
 close(c.addAll()[0].price,2398.6);
});
test('explicit 2 grommets on each of 2 banners; component count alone does not become product quantity',async()=>{
 const c=await calculator();let [x]=await c.recognize('Баннер 440 гр., 2х1 м., 2 люверса 2 шт.');
 assert.equal(x.qty,2);assert.equal(x.grommetCount,2);assert.ok(c.addAll()[0].details.some(d=>/люверсы 4 шт/.test(d)));
 [x]=await c.recognize('Баннер 440 гр 2х1м люверсы 4 шт');assert.equal(x.qty,1);assert.equal(x.grommetCount,4);
});
test('row 49: 6 pockets do not become 6 stands',async()=>{
 const c=await calculator(),[x]=await c.recognize('Стенд Информационный ПВХ 5 мм. 900х900 мм., карманы А4 плоские 6 шт');
 assert.equal(x.qty,1);assert.equal(x.pocketCount,6);close(c.addAll()[0].price,4650.6);
 const [two]=await c.recognize('2 стенда ПВХ 5мм 900х900мм, карманы A4 плоские 6 шт');assert.equal(two.qty,2);
});
test('row 50: dots, hyphens and adjacent size/quantity groups form one assignment',async()=>{
 const c=await calculator(),items=await c.recognize('Наклейки 720 дпи, глянец с резкой в край 870х360 мм.-3 шт 300х300 мм-1 шт.');
 assert.deepEqual(items.map(x=>[x.wmm||x.w*1000,x.hmm||x.h*1000,x.qty]),[[870,360,3],[300,300,1]]);
 assert.equal(c.run('detected.length'),1);close(c.addAll()[0].price,810.6384);
});
test('row 51: installation of a banner on timber calculates work only',async()=>{
 const c=await calculator(),[x]=await c.recognize('Монтаж баннера на брусок 1х1 м');assert.equal(x.type,'installation_work');
 const [item]=c.addAll();close(item.price,5500);assert.match(item.name,/Монтаж баннера на брусок/);assert.equal(item.costKnown,false);
 assert.ok(!item.details.some(d=>/печать/.test(d)));assert.deepEqual(c.alerts,[]);
});
test('row 52: A2 poster at 1440 dpi with edge cutting',async()=>{
 const c=await calculator(),[x]=await c.recognize('Постер А2 1440дпи с резкой в край');
 assert.deepEqual([x.type,x.wmm,x.hmm,x.dpi,x.edgeCut],['poster',420,594,1440,true]);
 const [item]=c.addAll();close(item.price,.42*.594*659+2*(.42+.594)*22);assert.deepEqual(c.alerts,[]);
});
test('row 53: packet lamination uses 24 printed A3 sheets, not 470 finished pieces',async()=>{
 const c=await calculator();await c.recognize('Печать 83х63мм 4+0 300г с глянц лам 100мкм - 470шт');
 c.run("detected[0].packetLamFormat='A3'");const [item]=c.addAll();close(item.price,2424);
 assert.ok(item.details.some(d=>/Пакетная.*A3: 24 лист/.test(d)));
});
test('row 54: triangular prisms use A4 4+0, 300 gsm, two scores and tape per piece',async()=>{
 const c=await calculator(),[x]=await c.recognize('Призмы треугольные 30 шт.');
 assert.deepEqual([x.type,x.format,x.color,x.density,x.qty,x.post.bigs,x.post.tape],['poly','A4','4+0',300,30,2,30]);close(c.addAll()[0].price,1460);
});
test('row 55: journal with 2700 A3 sheets keeps the final digital tier',async()=>{
 const c=await calculator();await c.recognize('Журнал 36 страниц 100 шт');c.run('detected[0].qty=300');
 const calc=JSON.parse(c.run('JSON.stringify(brochureDigitalCalc(detected[0]))'));assert.equal(calc.sheets,2700);assert.equal(calc.unit,45);assert.ok(calc.sale>0);
 assert.equal(c.addAll().length,1);assert.deepEqual(c.alerts,[]);
});
for(const text of ['печать черно-белая А5 12шт 1+0 170г','ЧБ А5 12шт 170г','печать A5 1+0 170г 12шт'])test('row 56: '+text,async()=>{
 const c=await calculator(),[x]=await c.recognize(text);assert.deepEqual([x.type,x.color,x.technology,x.density],['poly','1+0','digital',170]);
 close(c.addAll()[0].price,100);assert.match(c.elements.get('detected').innerHTML,/>1\+1<\/option>/);assert.deepEqual(c.alerts,[]);
});
test('two-sided BW digital printing and large color runs remain calculable',async()=>{
 const c=await calculator();const [x]=await c.recognize('ЧБ A5 12шт 1+1 170г');assert.equal(x.color,'1+1');close(c.addAll()[0].price,114);
 await c.recognize('цифровая печать А4 4+0 170г 6000шт');assert.equal(c.addAll().length,2);assert.deepEqual(c.alerts,[]);
});
test('row 57: 250 finished A4 prints laminate as 125 A3 sheets for 5500 rubles',async()=>{
 const c=await calculator();await c.recognize('распечатка а4 4+0 170 гр с пакетной лам глянец 100 мкр 250 шт');
 c.run('detected[0].post.cutPasses=4');const [item]=c.addAll();close(item.price,10713);assert.ok(item.details.some(d=>/A3: 125 лист.*5\s*500/.test(d)));
});
test('row 58: confirmed batch cutting rate gives 43 packages at 60, total cutting 2580',async()=>{
 const c=await calculator();await c.recognize('листовка 148х60 мм 150000 шт 1+0 80 гр тиражирование');
 const lay=JSON.parse(c.run('JSON.stringify(duplicationLayout(detected[0]))'));assert.equal(lay.printSheets,10715);assert.equal(lay.cutBatches,43);close(lay.cutSale,2580);
 const [item]=c.addAll();close(item.price,43297);assert.ok(item.details.some(d=>/все проходы включены/.test(d)));
});
for(const [text,price] of [
 ['Монтаж баннера на профлист 2х3м',5500],['Монтаж баннера в бетон 2х3м',5500],
 ['Монтаж баннера на саморезы 1х2м',5500],['Монтаж баннера на металлокаркас 1х2м',5500],
 ['Демонтаж баннера с бруска 1х2м',5500],['Монтаж баннера 3х6м',5500],['Демонтаж баннера 3х6м',5500],
 ['Натяжка баннера на изготовленную из бруска конструкцию 1х2м',5500],
 ['Монтаж рамной конструкции из бруска 1х2м',5500],['Монтаж рамной конструкции из профтрубы 1х2м',5500],
 ['Монтаж прожектора 3шт',5500],['Монтаж светодиодной ленты 10 п.м.',5500],['Выезд на замер в черте города',0],
 ['Монтаж баннера на брусок 1х2м ночной со спецтехникой',5500]
])test('installation catalog: '+text,async()=>{
 const c=await calculator(),[x]=await c.recognize(text);assert.equal(x.type,'installation_work');const items=c.addAll();assert.equal(items.length,1);close(items[0].price,price);assert.deepEqual(c.alerts,[]);
});
test('percentage mounting asks for item value and all actionable mounting catalog rows are selectable',async()=>{
 const c=await calculator();await c.recognize('Монтаж готового изделия из АКП');assert.equal(c.addAll().length,0);assert.match(c.alerts.at(-1),/стоимость изделий/);
 c.run('detected[0].baseValue=10000');close(c.addAll()[0].price,5500);
 const services=JSON.parse(c.run('JSON.stringify(installationServices())'));assert.ok(services.length>=17);
 const card=c.elements.get('detected').innerHTML;for(const s of services)assert.ok(card.includes(s.name),s.name);
});

test('one assignment from the screenshot: one card, one Add button and one complete order item',async()=>{
  const c=await calculator(),source='Пленка 720 дпи, ламинация глянец. Резка в край. Демонтаж старой пленки и монтаж новой пленки\n930*955мм 12шт, 1420*955мм 6шт';
  await c.recognize(source);
  assert.equal(c.run('detected.length'),1);assert.equal(c.run('detected[0].source'),source);
  const card=c.elements.get('detected').innerHTML;
  assert.equal((card.match(/class="detected-card"/g)||[]).length,1);
  assert.equal((card.match(/>Добавить<\/button>/g)||[]).length,1);
  assert.match(card,/930×955 мм/);assert.match(card,/1420×955 мм/);assert.match(card,/Всего 18 шт/);assert.match(card,/18\.7944 м²/);
  const [item]=c.addAll();assert.equal(c.run('autoItems.length'),1);close(item.price,47067.1392);
  assert.equal(item.source,source);assert.equal(item.costKnown,false);
  assert.equal((c.elements.get('autoSummaryItems').innerHTML.match(/class="summary-item"/g)||[]).length,1);
  c.run('removeAuto(0)');assert.equal(c.run('autoItems.length'),0);
});
test('common controls update every size and preserve choices on redraw',async()=>{
  const c=await calculator();await c.recognize(print+' Демонтаж и монтаж пленки');
  c.run("detected[0].lamination='none';detected[0].filmRemove=false;renderDetected()");
  const [item]=c.addAll();close(item.price,18.7944*(604+660)+73.74*22);
  assert.ok(!item.details.some(d=>/^ламинация |^Демонтаж плёнки/.test(d)));
  assert.equal(item.details.filter(d=>/^Монтаж плёнки/.test(d)).length,2);
});
test('a shared header groups sizes on separate lines; explicitly separate products stay separate',async()=>{
  const c=await calculator();await c.recognize('Пленка 720 dpi\n930х955мм 12шт\n1420х955мм 6шт');
  assert.equal(c.run('detected.length'),1);assert.equal(c.run('detected[0].sizes.length'),2);
  await c.recognize('Пленка 720 dpi 930х955мм 12шт\nБаннер 440г 1420х955мм 6шт');
  assert.equal(c.run('detected.length'),2);assert.equal(c.run('detected.some(x=>x.sizes)'),false);
});
test('different finishing under a shared header stays independently editable',async()=>{
  const c=await calculator();await c.recognize('Пленка 720 dpi\n930х955мм 12шт ламинация глянец\n1420х955мм 6шт без ламинации');
  assert.equal(c.run('detected.length'),2);
});
test('failed grouped calculation preserves existing order items and adds no partial order',async()=>{
  const c=await calculator();await c.recognize('Баннер 440г 1х2м');const [existing]=c.addAll();
  await c.recognize(works);c.run('catalogData.sections.constructions_installation.mounting=[]');
  const items=c.addAll();assert.equal(items.length,1);close(items[0].price,existing.price);
  assert.match(c.alerts.at(-1),/Не найден тариф/);assert.equal(c.run('calculatingGroup'),false);
});

test('row 43: both sizes retain quantities, resolution, lamination and cutting; full totals',async()=>{
  const c=await calculator(),items=await c.recognize(print);
  assert.deepEqual(items.map(x=>[x.type,x.w,x.h,x.qty,x.dpi,x.laminate,x.lamGloss,x.edgeCut]),
    [['film',.93,.955,12,720,true,true,true],['film',1.42,.955,6,720,true,true,true]]);
  const added=c.addAll();assert.equal(added.length,1);assert.deepEqual(c.alerts,[]);
  const area=.93*.955*12+1.42*.955*6,perimeter=2*(.93+.955)*12+2*(1.42+.955)*6;
  close(area,18.7944);close(perimeter,73.74);
  close(added.reduce((s,x)=>s+x.price,0),area*(604+274)+perimeter*22);
  close(added.reduce((s,x)=>s+x.cost,0),area*(315+54.78)+perimeter*20);
  for(const x of added){assert.equal(x.details.filter(d=>/^печать /.test(d)).length,2);assert.ok(x.details.some(d=>/^ламинация /.test(d)));assert.ok(x.details.some(d=>/^резка в край /.test(d)));}
});
test('rows 44–45: both work operations for both sizes, no unrequested printing',async()=>{
  const c=await calculator(),items=await c.recognize(works);
  assert.deepEqual(items.map(x=>[x.type,x.w,x.h,x.qty,x.filmMount,x.filmRemove]),
    [['film_work',.93,.955,12,true,true],['film_work',1.42,.955,6,true,true]]);
  const added=c.addAll();assert.equal(added.length,1);assert.deepEqual(c.alerts,[]);
  close(added.reduce((s,x)=>s+x.price,0),18.7944*(660+880));
  for(const x of added){assert.equal(x.costKnown,false);assert.equal(x.details.filter(d=>/^Монтаж плёнки/.test(d)).length,2);assert.equal(x.details.filter(d=>/^Демонтаж плёнки/.test(d)).length,2);assert.ok(!x.details.some(d=>/^печать /.test(d)));}
  assert.match(c.elements.get('autoSummaryItems').innerHTML,/1420×955 мм · 6 шт/);
  assert.match(c.elements.get('detected').innerHTML,/Демонтаж плёнки и зачистка клея/);
});
test('demount alone does not imply mount; negated operations are excluded',async()=>{
  const c=await calculator();
  let [x]=await c.recognize('Демонтаж пленки 1000х2000мм 2 шт');
  assert.equal(x.type,'film_work');assert.equal(x.filmRemove,true);assert.equal(x.filmMount,false);
  close(c.addAll()[0].price,5500);
  [x]=await c.recognize('Пленка 720 dpi 1х2м без монтажа и без демонтажа');
  assert.equal(x.type,'film');assert.equal(x.filmMount,false);assert.equal(x.filmRemove,false);
});
test('printed film with both works includes each operation exactly once and hides unknown cost',async()=>{
  const c=await calculator();await c.recognize('Печать пленки 720 dpi 1000х2000мм 2 шт, демонтаж и монтаж');
  const [x]=c.addAll();close(x.price,4*(604+660+880));assert.equal(x.costKnown,false);
  assert.match(c.elements.get('autoSummaryItems').innerHTML,/демонтаж плёнки, монтаж плёнки/);
});
test('UV printed film also includes requested mounting',async()=>{
  const c=await calculator();await c.recognize('УФ печать пленки прозрачной 1000х2000мм 2 шт монтаж');
  const [x]=c.addAll();assert.ok(x.details.some(d=>/^Монтаж плёнки/.test(d)));assert.ok(x.details.some(d=>/^УФ CMYK/.test(d)));assert.deepEqual(c.alerts,[]);
});
test('work controls preserve an edited lamination choice when the card redraws',async()=>{
  const c=await calculator();await c.recognize('Пленка 720 dpi 1х2м ламинация глянец');
  c.run("detected[0].lamination='matte';detected[0].filmMount=true;renderDetected()");
  assert.match(c.elements.get('detected').innerHTML,/<option value="matte" selected>/);
  c.run("detected[0].lamination='none';renderDetected()");
  const [x]=c.addAll();close(x.price,2*604+5500);assert.ok(!x.details.some(d=>/^ламинация /.test(d)));
});
test('mount only, missing sizes and deselected work controls',async()=>{
  const c=await calculator();let [x]=await c.recognize('Монтаж пленки 50х60см 3 шт');
  assert.equal(x.filmRemove,false);close(c.addAll()[0].price,5500);
  await c.recognize('Монтаж пленки');c.run('autoItems=[]');assert.equal(c.addAll().length,0);
  assert.match(c.elements.get('detected').innerHTML,/Укажите размер плёнки/);
  await c.recognize('Монтаж пленки 1х2м');c.run('detected[0].filmMount=false;autoItems=[]');assert.equal(c.addAll().length,0);assert.match(c.alerts.at(-1),/Выберите монтаж/);
});
test('missing live tariff blocks calculation instead of assigning a fabricated rate',async()=>{
  const c=await calculator();await c.recognize('Монтаж пленки 1х2м');
  c.run("catalogData.sections.constructions_installation.mounting=[]");
  assert.equal(c.addAll().length,0);assert.match(c.alerts[0],/Не найден тариф/);
});
test('decimal units, separators and suffix descriptions are preserved',async()=>{
  const c=await calculator();let items=await c.recognize('Плёнка 720 dpi 0,93х0,955м 12шт, 1,42х0,955м 6шт ламинация матовая');
  assert.deepEqual(items.map(x=>[x.w,x.h,x.qty,x.lamMatte]),[[.93,.955,12,true],[1.42,.955,6,true]]);
  items=await c.recognize('Плёнка 720 dpi\n930×955мм 12шт\n1420×955мм 6шт');
  assert.deepEqual(items.map(x=>[x.type,x.w,x.qty]),[['film',.93,12],['film',1.42,6]]);
  items=await c.recognize('Плёнка 720 dpi ламинация глянец\n930×955мм 12шт, 1420×955мм 6шт');
  assert.deepEqual(items.map(x=>[x.type,x.w,x.qty,x.lamGloss]),[['film',.93,12,true],['film',1.42,6,true]]);
  const distinct='Плёнка 930х955мм 12шт, баннер 1420х955мм 6шт';
  assert.equal(c.run(`splitPositions(${JSON.stringify(distinct)}).length`),1);
  assert.equal(c.run("splitPositions('Баннер на бруске 40х40мм 1000х1000мм').length"),1);
});
test('film work minimum replaces only the price of work',async()=>{
  const c=await calculator();await c.recognize('Монтаж пленки 100х100мм');const [x]=c.addAll();
  close(x.price,5500);assert.ok(x.details.some(d=>/5\s*500/.test(d)&&/Применена минимальная стоимость/.test(d)));
});
for(const [text,type] of [
  ['УФ-ДТФ 280х120мм - 1 шт','uv_dtf'],
  ['холст 600х900мм','canvas'],
  ['холст на раме из бруска 600х900мм','canvas'],
  ['Флекс на футболку 300х300мм','apparel_application'],
  ['Печать А6 двухсторонняя цветная на бумаге 170г 30шт','poly'],
  ['визитки софт тач 90х50мм со скруглением углов 96шт','business_card'],
  ['табличка 4260х430мм из АКП 3мм пленка 720 dpi','sign_plate'],
  ['Баннер 850*2000мм резка в край','banner']
])test('regression: '+text,async()=>{
  const c=await calculator();const [x]=await c.recognize(text);assert.equal(x.type,type);
  const added=c.addAll();assert.equal(added.length,1);assert.ok(added[0].price>0);assert.deepEqual(c.alerts,[]);
});

const standSpec='ПВХ 5 мм 900×900 мм';
test('stand quantities are per unit unless the customer specifies a total',async()=>{
 const c=await calculator();
 for(const [suffix,basis,total,rounded] of [
   ['4 кармана А4','each',8,8426],['всего 4 кармана А4','total',4,7550],['4 кармана А4 на весь тираж','total',4,7550]
 ]){
   const [x]=await c.recognize('2 стенда '+standSpec+', '+suffix);
   assert.equal(x.qty,2);assert.equal(x.basis,basis);
   assert.equal(c.elements.get('pocketTotal-0').textContent,'Всего '+total+' шт.');
   assert.equal(c.run('roundSale(liveQuote(detected[0]).price)'),rounded);
   assert.equal(c.run('autoItems.length'),0);
 }
 assert.equal(c.run('money(0)'),'0 ₽');
});
test('mixed pocket formats and quantity at the end of a specification',async()=>{
 const c=await calculator();
 for(const [suffix,qty] of [['4 кармана А4 и 2 А5',1],['карманы А4 плоские 4 шт, А5 2 шт',1],
    ['4 кармана A4, 2 кармана А5, 2 шт.',2],['карманы А4 - 4, А5 - 2, тираж 3',3]]){
   const [x]=await c.recognize('Стенд '+standSpec+', '+suffix);
   assert.deepEqual(x.pockets.map(g=>[g.format,g.count]),[['A4',4],['A5',2]]);
   assert.equal(x.qty,qty);close(c.run('liveQuote(detected[0]).price'),4474.6*qty);
 }
});
test('a missing count or an unavailable pocket price blocks a partial quote',async()=>{
 const c=await calculator();
 for(const [suffix,reason] of [['карманы А4',/количество/],['1 карман А1',/формат/],['4 кармана',/формат/]]){
   await c.recognize('стенд '+standSpec+', '+suffix);
   assert.match(c.run('liveQuote(detected[0]).error'),reason);
   assert.equal(c.elements.get('add-0').disabled,true);
   assert.equal(c.addAll().length,0);
 }
});
test('second pocket row updates prices, preserves manual edits on another line and replaces a saved row',async()=>{
 const c=await calculator(),line='2 стенда '+standSpec+', 4 кармана A4';
 await c.recognize(line);c.run('addDetected(0); addPocket(0); detected[0].pockets[1].count=2; refreshPlate(0)');
 assert.equal(c.elements.get('add-0').textContent,'Обновить');
 await c.recognize(line+'\nБаннер 440 г 3×2 м 240 dpi');
 c.run('addDetected(0)');
 assert.equal(c.run('autoItems.length'),1);close(c.run('autoItems[0].price'),8949.2);
 assert.match(c.run('autoSummaryLabel(autoItems[0])'),/A4.*4.*A5.*2/);
 c.run('detected[0].basis="total";renderDetected()');
 close(c.run('liveQuote(detected[0]).price'),7811.8);
});
test('sign processing is priced per sign and lamination already in the tariff is not counted twice',async()=>{
 const c=await calculator();
 await c.recognize('Табличка ПВХ 3 мм 500×400 мм 720 dpi, 4 отверстия, 2 скрытых крепления');
 close(c.run('liveQuote(detected[0]).price'),990+4*17+2*165);
 assert.doesNotMatch(c.elements.get('detected').innerHTML,/На каждый стенд|Люверсы/);
 const [x]=await c.recognize('Стенд '+standSpec+', плёнка 720 dpi, ламинация');
 assert.equal(x.technology,'film_720_lam');assert.equal(x.extras.length,0);
 const before=c.run('liveQuote(detected[0]).price');
 c.run('detected[0].extras.push({id:"sign_lamination",count:1})');
 close(c.run('liveQuote(detected[0]).price'),before);
});
test('banner diameter and spacing are independent, perimeter glue works without seams',async()=>{
 const c=await calculator(),line='Баннер 440 г 3х2 м 240 dpi, 1 шт, ';
 const [x]=await c.recognize(line+'люверсы 12 мм через 300 мм');
 assert.equal(x.diameter,12);assert.equal(x.grommet,300);
 close(c.run('liveQuote(detected[0]).price'),6*263+34*19);
 assert.match(c.elements.get('detected').innerHTML,/Диаметр/);
 assert.doesNotMatch(c.elements.get('detected').innerHTML,/Ламинация|Нумерация/);
 await c.recognize(line+'проклейка по периметру');
 close(c.run('liveQuote(detected[0]).price'),6*263+10*76);
});
test('floor film, transfer film, ORAJET and posters have distinct operations',async()=>{
 const c=await calculator();
 for(const [s,price] of [['Стикеры на плёнке 1х1 м 720 dpi, напольная ламинация',1404],
  ['Наклейки на плёнке 1х1 м 720 dpi, монтажная плёнка',1143],
  ['Наклейка 600х800 мм 720 dpi, ламинация ORAJET',299+.48*490],
  ['Постер 600х800 мм 720 dpi, ламинация ORAJET',498.72]]){
   const [x]=await c.recognize(s);close(c.run('liveQuote(detected[0]).price'),price);
   if(x.type==='poster')assert.doesNotMatch(c.elements.get('detected').innerHTML,/Напольная|Монтажная плёнка|Люверсы/);
 }
});
test('duplication has independent prices and controls, digital synonyms retain digital processing',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('Ризограф А4 80 г 1+0, 500 шт, нумерация');
 assert.equal(x.type,'duplication');close(c.run('liveQuote(detected[0]).price'),1132.5+500*.66);
 assert.match(c.elements.get('detected').innerHTML,/Обработка тиражирования/);
 assert.doesNotMatch(c.elements.get('detected').innerHTML,/Скругление|Обработка цифровой печати/);
 for(const name of ['Листовка','Флайер']){
   const [p]=await c.recognize(name+' А6 130 г 4+0 50 шт, нумерация');
   assert.equal(p.type,'poly');assert.equal(p.post.numbering,true);
   assert.match(c.elements.get('detected').innerHTML,/Обработка цифровой печати/);
   assert.match(c.run('autoSummaryLabel(liveQuote(detected[0]))'),/нумерация/);
 }
});
test('context suggestions use the current product and existing fields',async()=>{
 const c=await calculator();
 const options=s=>c.run('(()=>{const text='+JSON.stringify(s)+';return quickCompletionChoices({text,line:text},quickSpecContext(text)).map(v=>v.value).join("|")})()');
 assert.match(options('сте'),/Стенд/);
 assert.match(options('стенд'),/ПВХ 5 мм/);
 assert.match(options('стенд ПВХ 5 мм плёнка 720 dpi'),/кармана А4/);
 assert.doesNotMatch(options('табличка ПВХ 5 мм плёнка 720 dpi'),/кармана/);
 assert.match(options('тиражирование А4 80 г 1+0'),/нумерация/);
 assert.match(options('стикеры'),/на бумаге/);
 assert.doesNotMatch(options('постер 720 dpi'),/люверсы|монтажная/);
});

test('A3 poster with no quantity uses digital print and glossy roll lamination',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('Плакат А3 4+0 130 гр., ламинация глянец');
 assert.deepEqual([x.type,x.productKind,x.format,x.color,x.paperKey,x.qty,x.technology,x.lamination],
   ['poly','Плакат','A3','4+0','130',1,'digital','roll_gloss']);
 assert.match(c.elements.get('detected').innerHTML,/Обработка цифровой печати/);
 const [added]=c.addAll();
 assert.deepEqual(c.alerts,[]);close(added.price,93+300);
 assert.match(added.details.join(' '),/Рулонная глянец.*37/);
 assert.match(c.run('autoSummaryLabel(autoItems[0])'),/Плакат A3.*глянцевая ламинация/);
});
test('short-run sheet poster variants preserve quantity, finish and explicit technology',async()=>{
 const c=await calculator();
 for(const s of ['Постер A3 130 г 4+0 глянцевая ламинация, 10 шт','Плакат 420×297 мм 4+0 130 г, 10 шт, ламинация глянец']){
   const [x]=await c.recognize(s);
   assert.deepEqual([x.technology,x.qty,x.lamination],['digital',10,'roll_gloss']);
   close(c.run('liveQuote(detected[0]).price'),920);
 }
 const [large]=await c.recognize('Плакат A3 130 г 4+0 1000 шт');
 assert.equal(large.technology,'');
 assert.equal((await c.recognize('Плакат А3 4+0 130 г, офсет, 1000 шт'))[0].type,'offset');
 assert.equal((await c.recognize('Плакат А3 4+0 130 г, цифра, 1000 шт'))[0].technology,'digital');
});
test('sheet-format suggestions offer colour choices, explicit dpi and large posters stay wide',async()=>{
 const c=await calculator();
 const options=s=>c.run('(()=>{const text='+JSON.stringify(s)+';return quickCompletionChoices({text,line:text},quickSpecContext(text)).map(v=>v.value).join("|")})()');
 assert.match(options('Плакат А3'),/4\+0/);
 assert.match(options('Плакат А3 4+0 130 г'),/глянцевая ламинация/);
 assert.doesNotMatch(options('Плакат А2'),/4\+0/);
 for(const s of ['Плакат А3 4+0 130 г 720 dpi 10 шт','Постер А2 720 dpi','Плакат 600х800 мм 130 г 4+0 10 шт 720 dpi']){
   const [x]=await c.recognize(s);
   assert.deepEqual([x.type,x.dpi],['poster',720]);
   assert.ok(c.run('liveQuote(detected[0]).price')>0);
 }
});

test('mixed stand: A4×8, A3×1 and two business card pockets require a material',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('Стенд 135х90 см, пластик 3 мм, выклейка, карманы А4х8 штук, карман А3 – 1 штука, карман под визитки - 2 шт.');
 assert.deepEqual([x.type,x.qty,x.wmm,x.hmm,x.pocketCount],['sign_plate',1,1350,900,11]);
 assert.deepEqual(x.pockets.map(p=>[p.type,p.format,p.count]),[['flat_pet','A4',8],['flat_pet','A3',1],['business','',2]]);
 assert.match(c.run('liveQuote(detected[0]).error'),/Вивак 15 мм.*оргстекло 20 мм/);
 assert.equal(c.elements.get('add-0').disabled,true);
 assert.equal(c.addAll().length,0);
 for(const [format,unit] of [['Вивак 15 мм',108.9],['Оргстекло 20 мм',328.9]]){
   c.run('detected[0].pockets[2].format='+JSON.stringify(format)+';refreshPlate(0)');
   const [item]=c.addAll();
   close(item.price,1.35*.90*2835+8*218.9+416.9+2*unit);
   assert.ok(c.run('autoSummaryLabel(autoItems[0])').includes(format));
 }
});
test('business, booklet and calendar pockets use section 1.5 prices and keep business cards separate',async()=>{
 const c=await calculator();
 for(const [spec,rate] of [['под визитки Вивак 15 мм',108.9],['для визиток из оргстекла',328.9],['под буклет',438.9],['под календарики',383.9]]){
   const [x]=await c.recognize('2 кармана '+spec);
   assert.equal(x.type,'pockets');close(c.run('liveQuote(detected[0]).price'),rate*2);
   await c.recognize('2 стенда ПВХ 5 мм 900х900 мм, 2 кармана '+spec);
   close(c.run('liveQuote(detected[0]).price'),2*3337.2+4*rate);
 }
 assert.equal((await c.recognize('Визитки 90х50 мм 4+4 1000 шт'))[0].type,'business_card');
});
test('banner starts with empty dimensions and manual changes survive additions to the specification',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('Баннер');
 assert.deepEqual([x.type,x.w,x.h],['banner',0,0]);
 const card=c.elements.get('detected').innerHTML;
 for(const s of ['Материал и плотность','Качество печати','Ширина, мм','Высота, мм','⚑ Ошибка'])assert.ok(card.includes(s),s);
 assert.equal(c.elements.get('add-0').disabled,true);
 c.run('changeBannerStock(0,bannerStock.findIndex(([id])=>id==="banner_440"))');
 const [y]=await c.recognize('Баннер 1000х1000, 360 dpi, 2 шт.');
 assert.deepEqual([y.productId,y.w,y.h,y.qty,y.dpi],['banner_440',1,1,2,360]);
 const [z]=await c.recognize('Баннер 1000х1000, 360 dpi, 2 шт., 300 г');
 assert.deepEqual([z.productId,z.density],['banner_290',300]);
});
test('two different widths create separate banner positions; an unchanged double-click does not',async()=>{
 const c=await calculator();
 await c.recognize('Баннер 440 г 1000х1000 мм 240 dpi');
 c.run('addDetected(0);addDetected(0);detected[0].w=2;updateQuote(0)');
 assert.equal(c.elements.get('add-0').textContent,'Добавить');
 const items=c.addAll();
 assert.deepEqual(items.map(p=>JSON.parse(p.parsed).w),[1,2]);
 assert.deepEqual(items.map(p=>p.price),[413,601]);
 assert.match(c.run('autoSummaryLabel(autoItems[0])'),/1×1 м/);
 assert.match(c.run('autoSummaryLabel(autoItems[1])'),/2×1 м/);
});
test('banner supports one-sided full colour and rejects double-sided specifications',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('Баннер 440 г 4+0 1000х1000 мм 1 шт');
 assert.equal(x.type,'banner');close(c.run('liveQuote(detected[0]).price'),413);
 for(const s of ['4+4','двухсторонний','двусторонний']){
   await c.recognize('Баннер 440 г 1000х1000 мм 1 шт '+s);
   assert.match(c.run('liveQuote(detected[0]).error'),/только с одной стороны/);
 }
});
test('error flag sends the current draft to the shared log even before adding an item',async()=>{
 const c=await calculator();
 await c.run('errorLogReady');
 c.run('errorLogConfig={enabled:true,endpoint:"https://example.invalid/log"};globalThis.sent=[];fetch=async(url,req)=>{sent.push([url,req.method,Object.fromEntries(req.body)])};globalThis.setTimeout=()=>{}');
 await c.recognize('Баннер 440 г 1000х1000 мм');
 c.run('detected[0].w=2;openDetectedError(0)');
 c.run('document.getElementById("errorExpected").value="Проверить ставку";document.getElementById("errorComment").value="Проверка";document.getElementById("errorManager").value="Тест";document.getElementById("errorOffice").value="Иркутск"');
 await c.run('document.getElementById("saveError").onclick()');
 assert.equal(c.run('autoItems.length'),0);assert.equal(c.run('sent.length'),1);
 const [url,method,p]=JSON.parse(c.run('JSON.stringify(sent[0])'));
 assert.deepEqual([url,method,p.manager,p.office,p.expected,p.comment,p.price],['https://example.invalid/log','POST','Тест','Иркутск','Проверить ставку','Проверка','601']);
 assert.equal(p.source,'Баннер 440 г 1000х1000 мм');assert.equal(JSON.parse(p.parsed).w,2);
 await c.recognize('Карман под визитки 2 шт');
 c.run('openDetectedError(0)');
 assert.match(c.run('errorContext.details[0]'),/Вивак/);
 assert.equal(c.run('errorContext.name'),'Карманы');
});

test('3.6: all 19 design lines appear in search, fixed rates and variations match the price sheet',async()=>{
 const c=await calculator();
 assert.equal(c.run("catalogIndex.filter(r=>r.sectionKey==='design').length"),19);
 const cases=[
  ['Макет визитки односторонний',399],['Дизайн визиток 4+4',599],['Дизайн карманного календарика',799],
  ['Дизайн календаря-домика 12 месяцев',7470],['Макет буклета А4',1590],['Дизайн приглашения 1 сторона',700],
  ['Макет флаера 2 стороны',1000],['Макет листовки А4 4+0',800],['Листовка А5 дизайн 4+4',1200],
  ['Дизайн афиши А3 4+0',1000],['Макет плаката А2 двухсторонний',1400],['Дизайн объявления ч/б',400],
  ['Макет на кружку',600],['Дизайн футболки',600],['Макет дисконтной карты',599],['Макет этикетки',990],
  ['Дизайн баннера картинки + текст + лого',1590],['Дизайн баннера только текст',590],['Макет текст на авто',590],
  ['Редизайн от 2500 руб',750],['Правки макета 1500 ₽',450],['Вёрстка книги 12 страниц',2400],
  ['2 макета визиток 4+0',798],['Дизайн листовки А5 4+0 1000 шт',800]
 ];
 for(const [t,price] of cases){
   const [x]=await c.recognize(t);
   assert.equal(x.type,'design',t);
   const q=c.run('liveQuote(detected[0])');
   assert.equal(q.price,price,t+' '+q.error);
   assert.equal(q.costKnown,false);
 }
});
test('3.6: agreed prices are never inferred and must be within the tariff',async()=>{
 const c=await calculator();
 for(const [t,min,max,total] of [['Разработка логотипа 2 варианта',7000,20000,7000],['Дизайн квартального календаря',1500,4500,1500],
   ['Макет обложки каталога',1800,0,1800],['Дизайн и вёрстка книги 10 стр',490,0,6900]]){
   await c.recognize(t);
   assert.ok(c.run('liveQuote(detected[0]).error'),t);
   assert.match(c.elements.get('detected').innerHTML,/Согласовано/);
   assert.ok(c.run('detected[0].agreed='+(min-1)+';liveQuote(detected[0]).error'));
   if(max)assert.ok(c.run('detected[0].agreed='+(max+1)+';liveQuote(detected[0]).error'));
   assert.equal(c.run('detected[0].agreed='+min+';liveQuote(detected[0]).price'),total);
 }
 c.run('detected[0].agreed=600');
 assert.equal(c.addAll()[0].price,8000);
 assert.match(c.run('autoSummaryLabel(autoItems[0])'),/10 стр/);
 c.run("changeDesign(0,'logo')");
 assert.equal(c.run('detected[0].agreed'),0);
});
test('3.6: ready artwork is not a paid design, mixed jobs use separate lines and required fields block add',async()=>{
 const c=await calculator();
 for(const t of ['Баннер 440 г 1000х1000 мм макет готов','Баннер 440 г 1000х1000 мм без дизайна','Печать баннера 1х1 м по готовому макету']){
   assert.equal((await c.recognize(t))[0].type,'banner',t);
 }
 for(const t of ['Дизайн','Макет листовки','Дизайн буклета А3','Дизайн баннера','Редизайн','Вёрстка','Дизайн календарь домик 13 месяцев']){
   await c.recognize(t);assert.equal(c.addAll().length,0,t);
 }
 const items=await c.recognize('Дизайн баннера текст\nБаннер 440 г 1000х1000 мм');
 assert.deepEqual(items.map(x=>x.type),['design','banner']);
 assert.equal(c.addAll().length,2);
 assert.equal(c.run('autoItems[0].price'),590);
});
test('design suggestions, manual choices and continuing the same specification',async()=>{
 const c=await calculator();
 await c.recognize('Макет');
 assert.match(c.elements.get('detected').innerHTML,/Услуга по прайсу/);
 assert.ok(c.run("quickCompletionChoices(quickSpecScope('Макет'),quickSpecContext('Макет')).some(v=>v.value==='визитки')"));
 c.run("changeDesign(0,'card')");
 await c.recognize('Макет 4+4');
 assert.equal(c.run('liveQuote(detected[0]).price'),599);
 await c.recognize('Макет буклета А4');
 assert.equal(c.run('liveQuote(detected[0]).price'),1590);
});
test('3.8 and 3.2: last reached tier, format and production',async()=>{
 const c=await calculator();
 for(const [t,price] of [['Блокнот А5 30 пустых листов 20 шт',3060],['Блокнот А5 50 листов ч/б 100 шт',12000],
  ['Блокноты А6 30 листов без печати 10 шт',1090],['Папка А4 4+0 свое производство 150 шт',12750],
  ['Папка А4 перезаказ 4+0 200 шт',22400],['Папка А4 4+4 100 шт',22400],
  ['Дисконтные карты 10 шт',330],['1000 дисконтных карт',31000]]){
   await c.recognize(t);assert.equal(c.run('liveQuote(detected[0]).price'),price,t);
 }
 for(const t of ['Блокнот А5 50 листов 20 шт','Блокнот А6 50 листов ч/б 100 шт','Папка А4 4+0 100 шт','Папка А5 4+4 100 шт','Блокнот А5 30 пустых листов 9 шт','Дисконтные карты 5 шт','Воблеры 100 шт Ø100 мм','Визитницы 100 шт','Термотрансферные этикетки 50х50 мм 100 шт']){
   await c.recognize(t);assert.ok(c.run('liveQuote(detected[0]).error'),t);
 }
 assert.equal(c.run("catalogIndex.filter(r=>r.sectionKey==='notepads').length"),12);
 assert.equal(c.run("catalogIndex.filter(r=>r.sectionKey==='wobblers').length"),0);
});
test('1.5: edging and mounting components cannot silently disappear from an estimate',async()=>{
 const c=await calculator(),line='Стенд 1000х1000 мм ПВХ 3 мм';
 await c.recognize(line);const base=c.run('liveQuote(detected[0]).price');
 for(const [addon,price] of [['багет Nelsen 6 п.м.',3630],['профиль ПВХ 2 п.м.',380],['брусок 4 п.м.',572],['комплект креплений для багета 1 шт',253],['трос 2 м',34]]){
   await c.recognize(line+', '+addon);
   assert.equal(c.run('liveQuote(detected[0]).price'),base+price,addon);
 }
 for(const addon of ['багет Nelsen','профиль ПВХ','тюбинг']){
   await c.recognize(line+', '+addon);assert.ok(c.run('liveQuote(detected[0]).error'),addon);
 }
});

test('specific tariff required instead of unrelated material or silent badge resizing',async()=>{
 const c=await calculator();
 for(const line of ['Значок 56 мм 100 шт','Оклейка авто 1000х500 мм','Бумажные этикетки Romayor 50х50 мм 100 шт']){
   const [x]=await c.recognize(line);
   assert.equal(x.type,'manual',line);
   assert.equal(c.addAll().length,0);
 }
 await c.recognize('Значок 55 мм 100 шт');
 assert.equal(c.run('liveQuote(detected[0]).price'),3300);
});

test('sticker draft requires an explicit technology. Text and manual edits keep dimensions',async()=>{
 const c=await calculator();
 for(const text of ['Наклейки','стикеры 50х90 мм 500 шт','Бумажные этикетки 50х50 мм 100 шт','Наклейки на бумаге А4 1000 шт']){
  const [x]=await c.recognize(text);
  assert.equal(x.type,'sticker');assert.equal(x.mode,'');
  assert.match(c.elements.get('detected').innerHTML,/Материал и печать/);
  assert.equal(c.addAll().length,0);
 }
 await c.recognize('Наклейки 50 на 90 мм 500 шт');
 c.run("stickerSet(0,'mode','digital')");
 assert.equal(c.run('liveQuote(detected[0]).price'),1386);
 c.run("stickerSet(0,'mode','offset')");
 assert.equal(c.run('liveQuote(detected[0]).price'),1170);
 assert.equal(c.run('detected[0].wmm'),50);assert.equal(c.run('detected[0].qty'),500);
 const html=c.elements.get('detected').innerHTML;
 assert.match(html,/Тираж из прайса/);assert.doesNotMatch(html,/Монтажная плёнка|Плоттер на А3|Скругление углов/);
 await c.recognize('стикеры');
 c.run("stickerSet(0,'mode','film');detected[0].dpi=360");
 await c.recognize('стикеры 90×50 мм 100 шт');
 assert.equal(c.run('detected[0].mode'),'film');
 assert.equal(c.run('detected[0].dpi'),360);
 assert.match(c.elements.get('detected').innerHTML,/Монтажная плёнка/);
});
test('Самоклей: shape, orientation, exact run and no substitution of other lists',async()=>{
 const c=await calculator();
 for(const [t,expected] of [['круг Ø50 мм 500 шт',1499],['круг 70 мм 1000 шт',3900],['д95 4000 шт',17000],
   ['Ø110 мм 5000 шт',23900],['треугольные 87х90 мм 1000 шт',5990],['А4 500 шт',8280],['А5 1000 шт',7110],
   ['А6 1 000 шт',4230],['90×50 мм 500 шт',1170],['25×40 мм 500 шт',700],['50х60 мм 2000 шт',2025]]){
  await c.recognize('Наклейки офсет '+t);
  assert.equal(c.run('liveQuote(detected[0]).price'),expected,t);
 }
 for(const t of ['Ø50 мм 750 шт','А4 499 шт','Ø60 мм 1000 шт','50х90 500 шт с ламинацией','А4 4+4 1000 шт','А3 500 шт','50х60 мм 6000 шт','овал 60х90 мм 500 шт']){
   await c.recognize('Стикеры офсет '+t);
   assert.ok(c.run('liveQuote(detected[0]).error'),t);
 }
 await c.recognize('Круглые наклейки 50 мм на бумаге офсет 750 шт');
 assert.match(c.elements.get('sticker-run-0').innerHTML,/750 шт. · нет в прайсе/);
 assert.match(c.elements.get('sticker-run-0').innerHTML,/1000 шт/);
 c.run("stickerSet(0,'qty',1000)");
 const [q]=c.addAll();
 assert.equal(q.price,2690);
 assert.match(q.source,/750/);
 assert.equal(JSON.parse(q.parsed).qty,1000);
});
test('digital adhesive paper is charged per actual sheet, plotter only on A3',async()=>{
 const c=await calculator();
 for(const [t,price] of [['А4 4+0 1 шт',100],['А3 4+0 1 шт',112],['50х50 мм 100 шт',255],['А4 100 шт',3300],['круг Ø50 мм 100 шт',990],['А3 12 шт плоттер',2400]]){
   await c.recognize('Этикетки на бумаге цифра '+t);
   const q=c.run('liveQuote(detected[0])');
   assert.equal(q.price,price,t);
   assert.ok(q.details.some(d=>/Самоклеящаяся бумага/.test(d)));
   if(/плоттер|Ø/.test(t))assert.ok(q.details.some(d=>/Плоттер А3/.test(d)));
 }
 assert.doesNotMatch(c.elements.get('detected').innerHTML,/Монтажная плёнка|Биговка|Люверс|Переплёт/);
 await c.recognize('Наклейки А3 101 шт цифра плоттер');
 assert.match(c.run('liveQuote(detected[0]).details.join(" ")'),/Плоттер А3 · 101 × 90/);
 for(const text of ['Наклейки цифра 4+4 10 шт А4','наклейки А4 0 шт цифра']){
   await c.recognize(text);assert.ok(c.run('liveQuote(detected[0]).error'),text);
 }
});
test('film: separate operations use the current individual tariffs rather than bundle prices',async()=>{
 const c=await calculator();
 await c.recognize('Стикеры плёнка 1000х1000 мм 1 шт + ламинация + контурная резка');
 const quote=()=>c.run('liveQuote(detected[0])');
 const q=quote();
 assert.equal(q.price,1868);
 for(const term of ['печать ','ламинация ','контурная резка '])assert.equal(q.details.filter(d=>d.startsWith(term)).length,1);
 c.run("catalogData.sections.plotter_cut.work.find(v=>v.name.startsWith('Контурная резка')).price=1000");
 assert.equal(quote().price,1878);
 c.run("catalogData.sections.plotter_cut.standard[3].price=1");
 assert.equal(quote().price,1878);
 await c.recognize('Наклейки плёнка 50х50 100 шт по контуру');
 close(quote().price,299+399);
 await c.recognize('Наклейки на плёнке 1200х1400 мм по контуру');
 assert.ok(quote().error);
});
test('special labels, vehicle graphics, and design do not fall back to paper stickers',async()=>{
 const c=await calculator();
 for(const [t,v] of [['Термотрансферные этикетки 29х19 мм 1000 шт',600],['Наклейки на авто 1000х500 мм',603.9],
   ['Наклейка на авто перфорированная 720 dpi 1х1 м',537.9],['Макет этикетки',990]]){
   await c.recognize(t);close(c.run('liveQuote(detected[0]).price'),v);
 }
 for(const t of ['Этикетка Romayor 145х85 мм 500 шт','Термотрансферные этикетки 50х50 мм 1000 шт','Наклейки на авто 1х1м с монтажом']){
   await c.recognize(t);assert.ok(c.run('liveQuote(detected[0]).error'),t);
 }
});
test('sticker card adds edited sizes as independent lines with production details',async()=>{
 const c=await calculator();
 await c.recognize('Наклейки на плёнке 100х100 мм 100 шт контурная резка');
 c.addAll();c.addAll();
 assert.equal(c.run('autoItems.length'),1);
 c.run('detected[0].wmm=150;addDetected(0)');
 assert.equal(c.run('autoItems.length'),2);
 assert.match(c.run('autoSummaryLabel(autoItems[0])'),/100×100 мм.*контурная резка/);
 assert.match(c.run('autoSummaryLabel(autoItems[1])'),/150×100 мм/);
});

test('sticker shortcuts and count recognition never read the diameter or colour code as a run',async()=>{
 const c=await calculator();
 for(const [t,n] of [['Стикеры 4+0 А4, цифра 1 шт',1],['Наклейки офсет д50 1000',1000],
   ['Наклейки 50х50 100 шт пленка',100],['Наклейки А4 4+0 цифра',0],['Этикетки 50х50 мм без ламинации цифра 100 шт',100]]){
   const [x]=await c.recognize(t);assert.equal(x.qty,n,t);
 }
 await c.recognize('Макет наклейки');
 assert.equal(c.run('liveQuote(detected[0]).price'),990);
});

test('offset sticker run survives bubbling input before the select change handler',async()=>{
 const c=await calculator();
 await c.recognize('Круглые наклейки 50 мм на бумаге офсет 750 шт');
 const root=c.elements.get('detected'),select=c.elements.get('sticker-run-0');
 const handler=root.innerHTML.match(/id="sticker-run-0" onchange="([^"]+)"/)[1];
 const card={};
 root.children=[card];
 select.tagName='SELECT';
 select.closest=()=>card;
 let html=select.innerHTML;
 Object.defineProperty(select,'innerHTML',{get(){return html},set(v){
   html=v;
   this.value=v.match(/value="(\d+)" selected/)?.[1]||'';
 }});
 for(const [qty,total] of [[500,1499],[1000,2690]]){
   select.value=String(qty);
   root.listeners.input({type:'input',target:select});
   assert.equal(select.value,String(qty));
   c.run("(function(){"+handler+"}).call(document.getElementById('sticker-run-0'))");
   assert.equal(c.run('liveQuote(detected[0]).price'),total);
   assert.equal(c.elements.get('add-0').disabled,false);
 }
});

test('2.3: plain cutting, rotation, area, explicit blade length and width limits',async()=>{
 const c=await calculator();
 for(const [t,v] of [['1х1 м',990],['8500х1000 мм',8415],['1000х641 мм',634.59],['3х1,15 м',3415.5],['материал заказчика 2 м²',1980],
  ['1000х500 мм 2 шт',990],['10 пог. м',399],['проход ножа 10 м',399],['100 м.п.',990],['1х1 м без выборки и монтажки',990]]){
  await c.recognize('Плоттерная резка '+t);
  const q=c.run('liveQuote(detected[0])');
  assert.equal(q.price,v,t);
  if(v===399)assert.match(q.details.join(' '),/Применена минимальная стоимость.*399/);
 }
 for(const t of ['','1160х1400 мм','1х1 м 0 шт','проход ножа 10 м с выборкой','1х1 м с монтажом']){
  await c.recognize('Плоттерная резка '+t);assert.ok(c.run('liveQuote(detected[0]).error'),t);
 }
});
test('2.3: only individual material and service rates apply, each operation has its own minimum',async()=>{
 const c=await calculator();
 for(const [t,v] of [['Oracal 641',3279],['Oracal 8500',5079],...['золото','хром','серебро','бронза'].map(t=>['Оракал 641 '+t,3419])]){
   await c.recognize('Плоттерная нарезка '+t+' 1х1 м + выборка + монтажка');
   assert.equal(c.run('detected.length'),1);
   assert.equal(c.run('liveQuote(detected[0]).price'),v,t);
 }
 c.run('catalogData.sections.plotter_cut.standard[0].price=3');
 await c.recognize('Плоттерная резка Oracal 641 800х500 мм с выборкой и монтажкой');
 const [q]=c.addAll();close(q.price,560+3*399);
 assert.equal(q.details.filter(d=>d.includes('Применена минимальная стоимость')).length,3);
 assert.match(q.name,/выборка.*монтажка/i);
});
test('2.3: supplier rates, area independent of total blade length, no stale supplier quote',async()=>{
 const c=await calculator();
 for(const t of ['флуоресцентная плёнка','светоотражающая 5200','термовинил','пескоструйная','напольная ламинация']){
  await c.recognize('Плоттерная резка '+t+' 0,4 м2 с выборкой и монтажкой');
  assert.match(c.run('liveQuote(detected[0]).error'),/поставщика/);
  c.run('detected[0].supplier=500');close(c.run('liveQuote(detected[0]).price'),400+3*399);
  c.run("plotChange(0,'film','cut')");
  assert.equal(c.run('detected[0].supplier'),0);
 }
 await c.recognize('Плоттерная резка 10 пог. м, 2 м², 5 шт, выборка');
 assert.equal(c.run('liveQuote(detected[0]).price'),399+2*399);
});
test('2.3: incomplete draft and changes work without intercepting printed stickers',async()=>{
 const c=await calculator();
 await c.recognize('Плоттерная резка');assert.equal(c.elements.get('add-0').disabled,true);
 assert.match(c.elements.get('detected').innerHTML,/Материал заказчика/);
 c.run("plotChange(0,'film','std');plotChange(0,'weed',true)");
 await c.recognize('Плоттерная резка 1х1 м');
 assert.equal(c.run('liveQuote(detected[0]).price'),2789);
 await c.recognize('Наклейки А3 цифра 12 шт плоттер');assert.equal(c.run('liveQuote(detected[0]).price'),2400);
 await c.recognize('Наклейки на плёнке 1х1 м 720 dpi плоттерная резка');assert.equal(c.run('liveQuote(detected[0]).price'),1594);
});
test('1.7: vehicle work without print, separate minima and price above threshold',async()=>{
 const c=await calculator();
 for(const [t,v] of [['Плёнка на авто 1000х500 мм 720 dpi монтаж в цехе',4603.9],['Монтаж пленки на авто 2х1 м в цехе',4000],['Демонтаж наклеек с машины 1 м² на выезде',5500],
   ['Монтаж и демонтаж на авто 1х1 м в цехе',8000],['Монтаж и демонтаж на авто 1х1 м на выезде',11000],
   ['Монтаж пленки на авто 3х1 м на выезде',5970]]){
  await c.recognize(t);assert.equal(c.run('liveQuote(detected[0]).price'),v,t);
 }
});
test('1.7: place required, print charged once, combined sizes share a work minimum',async()=>{
 const c=await calculator();
 await c.recognize('Наклейки на авто 1х1 м + монтаж + демонтаж');
 assert.match(c.run('liveQuote(detected[0]).error'),/место/);
 assert.match(c.elements.get('detected').innerHTML,/Место работ/);
 c.run("stickerSet(0,'location','site')");close(c.run('liveQuote(detected[0]).price'),11603.9);
 const [q]=c.addAll();assert.match(c.run('autoSummaryLabel(autoItems[0])'),/монтаж.*демонтаж.*выезде/);
 assert.equal(q.details.filter(l=>l.includes('Применена минимальная стоимость')).length,2);
 await c.recognize('Наклейки на авто 1000х500мм 1 шт, 1000х500мм 1 шт монтаж в цехе');
 close(c.run('liveQuote(detected[0]).price'),4603.9);
 await c.recognize('Наклейки на авто 1х1 м без монтажа и демонтажа');
 close(c.run('liveQuote(detected[0]).price'),603.9);
});

test('3.4 — все 28 полных тиражей из прайса, без повторного умножения',async()=>{
 const c=await calculator();
 const tiers=[500,1000,2000,3000,5000,10000,20000];
 for(const [paper,prices] of [
   ['Газетная 1+0',[1081,1665,3230,4845,7924,15746,15905]],
   ['Офсетная 80 гр 1+0',[1341,2581,5061,7591,12501,24901,34214]],
   ['Офсетная 80 г 4+0',[3402,5044,8328,11612,16362,31140,60696]],
   ['Меловка глянец 90 гр 4+0',[4250,6740,11721,15031,23996,46408,91233]]
 ])for(const [i,q] of tiers.entries()){
   const t='Плейсметы А3 '+paper+' '+q+' шт';
   await c.recognize(t);assert.equal(c.run('liveQuote(detected[0]).price'),prices[i],t);
 }
 assert.equal(c.run('managerPriceRows(catalogData.sections.placemats,"placemats").length'),28);
});

test('3.4 — выбор в карточке сохраняется при дописывании ТЗ, новая бумага в ТЗ приоритетна',async()=>{
 const c=await calculator();
 await c.recognize('Плейсмет');
 assert.ok(c.run('liveQuote(detected[0]).error'));
 c.run('printChange(0,"variant","full")');
 await c.recognize('Плейсмет 750 шт');
 assert.equal(c.run('liveQuote(detected[0]).price'),5103);
 await c.recognize('Плейсмет 750 шт газетная');
 assert.equal(c.run('liveQuote(detected[0]).price'),1622);
 assert.match(c.addAll()[0].name,/Газетная.*750/);
 assert.equal(c.run("printSuggestions('плейсмат').length"),4);
});

test('3.4 и 3.10 — не экстраполировать за сетку, не подменять материал и формат',async()=>{
 for(const t of ['Плейсметы А4 газетная 1000 шт','Плейсмат А3 4+4 80 г 500 шт','Плейсметы 80 г 4+0 499 шт','Плейсметы газетная 20001 шт','Плейсметы А3 750 шт','Дорхенгер 100 шт','Дорхенгер ПЭТ 9 шт','Дорхенгер ПЭТ 501 шт','Дорхенгер ПЭТ 70×170 50 шт','Дорхенгер ПЭТ 4+0 50 шт','Дорхенгер Евро 100 шт','Дорхенгер бумажный 300 г 500 шт','Крючки на дверь гирька А5 100 шт']){
   const c=await calculator();await c.recognize(t);
   assert.ok(c.run('liveQuote(detected[0]).error'),t);assert.equal(c.addAll().length,0,t);
 }
});

test('3.10 — ПЭТ 75×170 с белым, промежуточный тираж по предыдущей ставке',async()=>{
 const c=await calculator();
 for(const [q,price] of [[10,4480],[25,11200],[50,7500],[75,11250],[100,13900],[500,59500]]){
   await c.recognize('Крючки на дверь ПЭТ 75×170 мм 4+4 '+q+' шт');
   assert.equal(c.run('liveQuote(detected[0]).price'),price);
 }
 assert.match(c.addAll()[0].name,/белым/);
 assert.equal(c.run('managerPriceRows(catalogData.sections.doorhangers,"doorhangers").length'),4);
 assert.equal(c.run('managerPriceRows(catalogData.sections.paper_labels,"paper_labels").length'),0);
 await c.recognize('Бумажные этикетки 65 г 145×85 мм 500 шт');
 assert.match(c.run('liveQuote(detected[0]).error'),/устарел/);
});

test('3.5 и 3.7 — металлическая пружина, сканирование и блоки БСО имеют разные единицы',async()=>{
 for(const [t,price] of [
   ['Переплет на пружину А4 100 листов',66],['Переплёт на пружину А4 100 листов 3 шт',198],
   ['Переплёт на пружину А3 2 шт',220],['Переплёт на пружину А5 2 шт',66],['Пружина А6 1 шт',22],
   ['Сканирование А4 2 листа с двух сторон',132],['Сканирование А3 10 страниц',550],
   ['Склейка 10 блоков БСО',320],['Склейка блоков БСО 11 шт',231],['Склейка блоков БСО 100 шт',2100]
 ]){
   const c=await calculator();await c.recognize(t);
   assert.equal(c.addAll()[0]?.price,price,t);
 }
 for(const t of ['Пружина А3 по длинной стороне','Переплёт пластиковой пружиной А4','Сканирование А2','Склейка блоков БСО 101 шт']){
   const c=await calculator();await c.recognize(t);assert.ok(c.run('liveQuote(detected[0]).error'),t);
 }
});

test('Офсет — точный круг, прямоугольник с поворотом по вмещающему размеру',async()=>{
 const c=await calculator();
 for(const t of ['Круглые наклейки офсет 60 мм 500 шт','Офсет наклейки круг 60 1000 шт','Этикетка офсет Ø60 500 шт']){
   await c.recognize(t);
   assert.match(c.run('liveQuote(detected[0]).error'),/Такого штанца нет.*Ø60.*Ø50.*Ø70.*Ø95.*Ø110/);
   assert.equal(c.addAll().length,0);
 }
 await c.recognize('Круглые наклейки офсет 70 мм 500 шт');
 assert.equal(c.run('liveQuote(detected[0]).price'),2390);
 for(const size of ['88х48 мм','48х88 мм','8,8×4,8 см']){
   await c.recognize('Наклейки офсет прямоугольные '+size+' 500 шт');
   assert.equal(c.run('liveQuote(detected[0]).price'),1170);
   assert.match(c.run('liveQuote(detected[0]).details[0]'),/50×90/);
 }
});

test('Рабочий прайс без тиснения, бумажных дорхенгеров и устаревшего листа',async()=>{
 const c=await calculator();
 assert.equal(c.run('catalogIndex.some(r=>["foil_stamping","paper_labels"].includes(r.sectionKey)||r.sectionKey==="doorhangers"&&!r.name.includes("ПЭТ"))'),false);
 await c.recognize('Тиснение фольгой А6 100 шт');
 assert.match(c.run('liveQuote(detected[0]).error'),/исключено/);
 await c.recognize('Дорхенгер ПЭТ 25 шт');
 assert.match(c.run('liveQuote(detected[0]).details[1]'),/Выгоднее заказать 50/);
 assert.equal(c.run('liveQuote(detected[0]).price'),11200);
 await c.recognize('Плейсмет А3 80 г 4 + 0 750');
 assert.equal(c.run('liveQuote(detected[0]).price'),5103);
 await c.recognize('Сканирование А4 100 листов 2 стороны');
 assert.equal(c.run('liveQuote(detected[0]).price'),6600);
});

test('Вывески открывают смету и не добавляют ориентир как цену',async()=>{
 const c=await calculator();
 for(const [s,kind] of [['Световой короб 1000х500 мм','box'],['Двусторонний лайтбокс 2х1 м','double'],['Короб напрорез 1000х600','slot'],['Буквы на раме','frame'],['Световые буквы на подложке','base'],['Контражур','halo'],['Несветовые буквы на раме','plain'],['Аптечный крест 500х500 мм','cross'],['Неоновая вывеска','neon']]){
   const [x]=await c.recognize(s);
   assert.equal(x.kind,kind,s);
   assert.match(c.elements.get('detected').innerHTML,/Открыть смету и ТЗ/);
   assert.equal(c.addAll().length,0);
 }
});
test('Карточка вывески показывает размеры без цены из общего прайса',async()=>{
 const c=await calculator();
 for(const s of ['Световой короб 1000х500 мм + монтаж','Объёмные буквы 300 мм 5 шт','Аптечный крест 500х500 мм двухсторонний']){
  const [x,...rest]=await c.recognize(s);
  assert.equal(rest.length,0);
  assert.doesNotMatch(c.run('signGuide(detected[0])'),/₽|Ориентир/);
  if(x.kind==='box')assert.equal(c.run('signGuide(detected[0])'),'1000 × 500 мм · с монтажом');
 }
});

test('Минимум печати один раз на все размеры и отдельно на каждую карточку',async()=>{
 const c=await calculator();
 await c.recognize('Баннер 300 г 1000х600 мм 1 шт, 1000х600 мм 1 шт');
 assert.equal(c.run('detected[0].sizes.length'),2);
 c.run('wideProduct(detected[0].productId).prices[String(detected[0].dpi)]=200');
 const q=c.run('liveQuote(detected[0])');
 assert.equal(q.details.filter(s=>s.includes('минимальная стоимость')).length,0);
 const waste=c.run('bannerLayout(1,.6).overflow*2*wideProduct(detected[0].productId).material_cost_per_m2');
 close(q.price,240+waste);
 await c.recognize('Плёнка 720 dpi 100х100 мм 1 шт, 200х200 мм 1 шт ламинация');
 const [item]=c.addAll();close(item.price,299+199);
 assert.equal(item.details.filter(s=>s.includes('минимальная стоимость')).length,2);
 assert.match(c.elements.get('minimum-0').textContent,/299 ₽.*\n.*199 ₽/);
 for(const id of ['autoRows','autoSummaryItems'])assert.match(c.elements.get(id).innerHTML,/Применена минимальная стоимость/);
 await c.recognize('Плёнка 720 dpi 100х100 мм');
 close(c.run('liveQuote(detected[0]).price'),299);
});
test('Порог по работе не меняет себестоимость и исчезает при увеличении объёма',async()=>{
 const c=await calculator();
 await c.recognize('Плёнка 720 dpi 100х100 мм');
 const q=c.run('liveQuote(detected[0])');
 assert.match(c.elements.get('minimum-0').textContent,/299 ₽/);
 c.run("catalogData.sections.wide_format.minimums_rub.film=1");
 close(c.run('liveQuote(detected[0]).cost'),q.cost);
 c.run("catalogData.sections.wide_format.minimums_rub.film=299;detected[0].w=1;detected[0].h=1;updateQuote(0)");
 assert.equal(c.elements.get('minimum-0').textContent,'');
 assert.equal(c.run("minimumDelta([], 'печати',199,199)"),0);
});
test('Минимум таблички на штуку, тираж, аппликацию и УФ',async()=>{
 const c=await calculator();
 for(const [line,expected] of [['720 dpi 2 шт',990],['720 dpi 5 шт',5*249],['аппликация оракал 1 шт',1490],['УФ 1 шт',1999]]){
  await c.recognize('Табличка ПВХ 3 мм 100х100 мм '+line);
  close(c.run('liveQuote(detected[0]).price'),expected);
 }
});
test('Наклейки разных размеров — общие минимумы для печати и обработки',async()=>{
 const c=await calculator();
 await c.recognize('Наклейки плёнка 100х100 мм 1 шт, 200х200 мм 1 шт контурная резка');
 const q=c.run('liveQuote(detected[0])');close(q.price,299+399);
 assert.equal(q.details.filter(s=>s.includes('Применена минимальная стоимость')).length,2);
 await c.recognize('Наклейки на бумаге цифра 100х100 мм 1 шт, 150х150 мм 1 шт');
 close(c.run('liveQuote(detected[0]).price'),102);
 await c.recognize('Монтаж пленки 100х100 мм 1 шт, 200х200 мм 1 шт');
 close(c.run('liveQuote(detected[0]).price'),5500);
});

test('Свой спуск из ТЗ и из карточки — одинаковая ставка А3, наценка только этой позиции',async()=>{
 const c=await calculator(),q=()=>c.run('liveQuote(detected[0])');
 await c.recognize('416 А3 4+0 130 гр');
 c.run("detected[0].technology='offset-custom';renderDetected()");
 assert.equal(Math.ceil(q().price),4966);
 assert.match(c.elements.get('detected').innerHTML,/Наценка, %.*value="100"/);
 const base=q().cost;
 assert.ok(Math.abs(base-(466*(3.13897+.3)+4*220))<1e-6);
 c.run("detected[0].markupPct='80'");
 assert.equal(q().price,base*1.8);
 c.run("detected[0].markupPct='0'");
 assert.equal(q().price,base);
 for(const bad of ['','-1','Infinity']){c.run('detected[0].markupPct='+JSON.stringify(bad));assert.match(q().error,/наценку/)}
 await c.recognize('416 А3 4+0 130 гр офсет');
 assert.equal(q().price,base*2);
 c.run("setSheetPaper(0,'300')");
 assert.equal(q().price,10847);
 assert.equal(q().cost,5423.5);
 assert.match(q().details.join(' '),/466 × 9,45/);
});
test('Сборный прайс и свой спуск считаются отдельно, 157 г требует выбора поверхности',async()=>{
 const c=await calculator(),q=()=>c.run('liveQuote(detected[0])');
 await c.recognize('А3 4+0 500 шт 130 г офсет');
 assert.equal(q().price,6437);
 assert.doesNotMatch(c.elements.get('detected').innerHTML,/Наценка, %/);
 await c.recognize('А3 4+0 500 шт 130 г офсет свой спуск');
 assert.equal(Math.ceil(q().price),5543);
 await c.recognize('А3 4+0 500 шт 157 г офсет');
 assert.match(q().error,/глянцевую/);
 c.run("setSheetPaper(0,'157_gloss')");
 const gloss=q().cost;
 c.run("setSheetPaper(0,'157_matte')");
 assert.ok(q().cost>gloss);
 await c.recognize('А3 4+4 500 шт 300 г офсет');
 assert.equal(q().cost,7790);
 await c.recognize('249 А3 4+0 300 г офсет');
 assert.match(q().error,/250/);
});
test('Журнал 60 — тираж по видам, переплёт добавляется только по выбору',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('9 видов по 13 шт. листовок А4 4+0 170 гр.');
 assert.equal(x.qty,117);
 assert.equal(c.run('liveQuote(detected[0]).price'),2596);
 c.run("detected[0].post.binding='A4'");
 const [item]=c.addAll();
 assert.equal(item.price,3190);
 assert.match(item.details.join(' '),/Переплёт A4 × 9/);
});
test('Журнал 61 — у листовки без размера открывается карточка, добавление после выбора формата',async()=>{
 const c=await calculator();
 await c.recognize('Листовка, 300 гр, 4+0 500 шт, резка в край');
 assert.match(c.run('liveQuote(detected[0]).error'),/формат/);
 assert.match(c.elements.get('detected').innerHTML,/Выберите формат/);
 c.run("setSheetFormat(0,'A4')");
 const [item]=c.addAll();
 assert.equal(item.price,10772);
 assert.match(item.details.join(' '),/Резка/);
});
test('Журнал 62 — визиточный картон, 416 листов под плоттер и ламинацию, без приладки в обработке',async()=>{
 const c=await calculator();
 const [x]=await c.recognize('416 шт., А3 визиточный картон с ламинацией глянец, офсетная печать+плоттер');
 assert.equal(x.technology,'offset-custom');
 const q=()=>c.run('liveQuote(detected[0])');
 assert.equal(q().price,10847+416*(37+90));
 assert.match(q().details.join(' '),/Плоттер А3 · 416 × 90/);
 c.run("detected[0].markupPct='50'");
 assert.equal(q().price,5423.5*1.5+416*(37+90));
 c.run("detected[0].technology='digital'");
 assert.match(q().details.join(' '),/Плоттер А3 · 416 × 90/);
 assert.equal((await c.recognize('Визитки 90х50 мм 100 шт'))[0].type,'business_card');
});

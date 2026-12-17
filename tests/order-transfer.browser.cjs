// Optional full-page regression: node tests/order-transfer.browser.cjs (Playwright and Chromium).
// Only local repository files and an isolated browser profile. No live data or remote submissions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=path.resolve(__dirname,'..');
async function test(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 try {
  const p=await browser.newPage({viewport:{width:1440,height:960}});
  const errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  p.setDefaultTimeout(5000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url()),file=u.pathname.slice(1);
   if(u.hostname!=='localhost'||!['orders-demo.html','orders-demo.css','orders-model.js','orders-demo.js','index.html','data/catalog_v1.json','data/synonyms.json'].includes(file))return r.abort();
   return r.fulfill({path:path.join(base,file)});
  });
  await p.goto('http://localhost/index.html?view=auto');
  await p.locator('#orderText').waitFor();
  assert.equal(await p.locator('#useOrderPositions').isVisible(),false);
  const input=p.locator('#orderText'),button=p.locator('#add-0');
  const quote=async value=>assert.equal((await p.locator('#quote-0').innerText()).replace(/\s+/g,''),value+'₽');
  await input.fill('Плоттерная резка 1х1 м');
  await quote(990);
  await p.locator('.detected-card').getByRole('combobox',{name:'Материал',exact:true}).selectOption('std');
  await p.getByRole('checkbox',{name:'Выборка',exact:true}).check();
  await p.getByRole('checkbox',{name:'Монтажная плёнка',exact:true}).check();
  await quote(3279);
  await p.locator('.detected-card').getByRole('combobox',{name:'Материал',exact:true}).selectOption('fluor');
  assert.equal(await button.isEnabled(),false);
  await p.getByRole('spinbutton',{name:/Цена поставщика/}).fill('500');
  await quote(2879);
  await input.fill('Наклейки на авто 1х1 м с монтажом');
  assert.equal(await button.isEnabled(),false);
  await p.getByRole('combobox',{name:'Место работ',exact:true}).selectOption('shop');
  await quote(4604);
  await p.getByRole('checkbox',{name:'Демонтаж',exact:true}).check();
  await quote(8604);
  await p.getByRole('combobox',{name:'Место работ',exact:true}).selectOption('site');
  await quote(11604);
  await p.goto('http://localhost/orders-demo.html#manager/0');
  await p.click('#newOrder');
  await p.fill('[name=client]','Кофейня «Зерно»');
  await p.click('#editorSubmit');
  await p.getByText('Из калькулятора',{exact:true}).click();
  const f=p.frameLocator('#calculatorFrame'),spec=f.locator('#orderText'),transfer=f.locator('#useOrderPositions');
  await f.locator('body').waitFor();
  await spec.waitFor({state:'attached'});
  assert.deepEqual(errors,[]);
  await spec.waitFor();
  await transfer.waitFor();
  assert.equal(await transfer.isEnabled(),false);
  for(const text of ['Баннер 3х1 м, 440 г, люверсы через 50 см','Стенд 90х60 см, ПВХ 3 мм, 2 кармана А4, 1 карман А5, 1 шт','Наклейки 50х90 мм 500 шт, на бумаге цифра']){
   await spec.fill(text);
   await f.locator('#add-0').click();
  }
  const clean=s=>s.replace(/\s+/g,'');
  assert.equal(clean(await f.locator('#autoFinal').innerText()),'4579₽');
  await transfer.click();
  await p.locator('#calculatorDialog').waitFor({state:'hidden'});
  const card=p.locator('#details');
  await card.getByText('Позиции (3)',{exact:true}).waitFor();
  const view=clean(await card.innerText());
  for(const term of ['Баннер','3×1м','Стенд','A4','A5','Наклейки','500шт','1093₽','2100₽','1386₽','4579₽'])assert.ok(view.includes(term),term);
  await p.getByText('Передать в цех',{exact:true}).first().click();
  assert.match(await p.inputValue('[name=spec]'),/люверс/);
  await p.selectOption('[name=route]',{index:1});
  await p.click('#editorSubmit');
  await p.locator('#editor').waitFor({state:'hidden'});
  await p.click('[data-close=details]');
  await p.click('#workers');
  const job=p.locator('#rows tr').filter({hasText:'440 гр.'}).filter({hasText:'3×1 м'});
  await job.getByRole('button',{name:'Делаю'}).click();
  await job.getByRole('button',{name:'Готов'}).click();
  await job.waitFor({state:'hidden'});
  await p.click('#archive');
  await job.waitFor();
  assert.deepEqual(errors,[]);
  console.log('OK: 3 positions, 4579 RUB, workshop and worker archive');
 } finally {await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});

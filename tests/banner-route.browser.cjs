// Optional full-page regression: node tests/banner-route.browser.cjs (Playwright and Chromium).
// Only local repository files and an isolated browser profile. No live data or remote submissions.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const base=path.resolve(__dirname,'..');
async function test(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined});
 try {
  const context=await browser.newContext({viewport:{width:1440,height:960}});
  context.setDefaultTimeout(10000);
  const p=await context.newPage(), shop=await context.newPage();
  const errors=[];
  for(const tab of [p,shop]) tab.on('pageerror',err=>errors.push(err.message));
  await context.route('**/*',r=>{
   const u=new URL(r.request().url()),file=u.pathname.slice(1);
   if(u.hostname!=='localhost'||!['assets/printirk-logo.jpg','orders-demo.html','orders-demo.css','orders-model.js','orders-demo.js','signs.js','index.html','data/catalog_v1.json','data/synonyms.json'].includes(file))return r.abort();
   return r.fulfill({path:path.join(base,file)});
  });
  const url='http://localhost/orders-demo.html#';
  const clean=s=>s.replace(/\s+/g,'');
  const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('printirk.orders-demo.irk.v4')).orders[0]);
  const save=async()=>{
    await p.click('#saveOrder');
    await p.waitForSelector('#saveOrder',{state:'hidden'});
  };
  const field=name=>p.locator('#orderFields [name='+name+']');
  const close=tab=>tab.click('[data-close=details]');
  for(const count of [1,2]){
    await p.goto(url+'manager/0');
    await p.click('#newOrder');
    await p.fill('[name=client]','utro@example.test');
    await p.click('#choices button');
    await p.waitForSelector('#orderFields');
    await p.locator('#cardContacts a[href="mailto:utro@example.test"]').waitFor();
    await p.locator('#cardContacts a[href="tel:+70000000001"]').waitFor();
    const number=(await state()).number;
    const row=tab=>tab.locator('#rows tr').filter({has:tab.getByText(number,{exact:true})});
    await field('due').fill('2028-02-15');
    await field('pickupOffice').selectOption('Ангарский цех');
    await field('paid').fill('500');
    await field('paymentMethod').selectOption('По счёту');
    await save();
    await p.click('[data-action=calculate]');
    const calc=p.frameLocator('#calculatorFrame');
    for(let i=0;i<count;i++){
      await calc.locator('#orderText').fill(i?'Баннер 3х1 м, 440 г, люверсы через 50 см':'Баннер 300 г 3000х2000 мм 1 шт 240 dpi без люверсов');
      await calc.locator('#add-0').click();
    }
    const total=count===1?1182:2275;
    assert.equal(clean(await calc.locator('#autoFinal').innerText()),total+'₽');
    await calc.locator('#useOrderPositions').click();
    await p.waitForSelector('#calculatorDialog',{state:'hidden'});
    const order=await state();
    assert.equal(order.positions.length,count);
    assert.equal(order.positions[0].amount,118200);
    assert.equal(clean(await p.innerText('#balance')),(total-500)+'₽');
    const mockup=i=>'https://example.test/banner-'+i+'.pdf';
    for(let i=0;i<count;i++){
      const pos=p.locator('#orderCard article').nth(i);
      await pos.locator('[data-action=send]').click();
      await p.selectOption('[name=route]',{index:i+1});
      await p.fill('[name=mockup]',mockup(i));
      await p.click('#editorSubmit');
      await p.waitForSelector('#editor',{state:'hidden'});
      assert.equal(await pos.locator('[data-action=send]').count(),0);
    }
    await close(p);
    assert.equal(new Set((await state()).positions.map(pos=>pos.job.id)).size,count);
    for(let i=0;i<count;i++){
      await shop.goto(url+'worker/'+i);
      const job=row(shop);
      await job.waitFor();
      assert.equal(await job.count(),1);
      const line=await job.innerText();
      assert.match(line,/1 шт\./);
      assert.match(clean(line),i?/3×1м.*люверсами(через)?500мм/i:/3×2м.*240dpi.*безлюверсов/i);
      assert.doesNotMatch(line,/Кофейня|utro@|70000000001|₽|наценк|себестоим/i);
      assert.equal(await job.locator('a').getAttribute('href'),mockup(i));
      assert.match(line,/15 февр?.? 2028/);
      assert.match(line,i?/440/:/300/);
      assert.ok(order.positions[i].calculator);
      await job.getByRole('button',{name:'Делаю'}).click();
      await job.locator('[data-start]').waitFor();
      const start=(await state()).positions[i].job.startedAt;
      await shop.reload();
      await job.getByRole('button',{name:'Готов'}).click();
      await job.waitFor({state:'hidden'});
      await shop.click('#archive');
      await job.waitFor();
      assert.equal(await job.count(),1);
      const result=(await state()).positions[i].job;
      assert.equal(result.startedAt,start);
      assert.ok(result.finishedAt>=start);
      if(i+1<count){
        await shop.goto(url+'admin/0/pickup');
        await row(shop).click();
        assert.equal(await shop.locator('#issueForm').count(),0);
        await close(shop);
      }
    }
    await row(p).locator('[data-action=to-pickup]').waitFor();
    await shop.goto(url+'manager/1/pickup');
    await shop.fill('#search','№ '+number.replace('I','И'));
    await row(shop).click();
    assert.match(await shop.innerText('#details'),/Ангарский цех/);
    assert.equal(await shop.locator('#issueForm,#changePoint,#orderFields').count(),0);
    await close(shop);
    await shop.goto(url+'admin/0/pickup');
    await row(shop).click();
    assert.equal(await shop.isChecked('#issueForm [name=signed]'),false);
    await shop.click('#issueForm [data-action=issue]');
    await shop.waitForSelector('.receipt');
    await close(shop);
    await row(p).getByText(/Доплата/).waitFor();
    const reason=clean(await row(p).innerText());
    assert.ok(reason.includes('Доплата'+(total-500)+'₽')&&reason.includes('Нетподписи'),reason);
    const receipt=await state();
    assert.equal(receipt.issuedOffice,'Ангарский цех');
    assert.equal(receipt.issuedBy,'Дарья Н.');
    assert.ok(receipt.completedAt && !receipt.archivedAt);
    await shop.goto(url+'manager/1/pickup/archive');
    await row(shop).getByText('Дарья Н.',{exact:true}).waitFor();
    assert.equal(await row(shop).count(),1);
    await row(p).click();
    await field('paid').fill(String(total));
    await save();
    assert.ok(!(await state()).archivedAt);
    await field('signed').check();
    await save();
    await row(p).waitFor({state:'hidden'});
    await p.click('#archive');
    await row(p).waitFor();
    assert.equal(await row(p).count(),1);
    assert.equal(await row(shop).count(),1);
    const final=await state();
    assert.equal(final.id,receipt.id);
    assert.equal(final.completedAt,receipt.completedAt);
    assert.ok(final.archivedAt && final.signed && final.paid===total*100);
    console.log('OK',number,count,'positions',total,'RUB, both archives');
  }
  assert.deepEqual(errors,[]);
 } finally {await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});

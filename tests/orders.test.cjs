const {test} = require('node:test');
const assert = require('node:assert/strict');
const {dateIn,nextNumber,mine,assigned,ready,advance,elapsed,complete,closeOrder,missing} = require('../orders-model.js');

function sample() {
  return {office:'Иркутск', manager:'А', number:'271I', created:'2027-01-01', signed:false, paid:200,
    positions:[{amount:500,job:{worker:'Б',phase:'Готово'}}]};
}

test('Смена года в Иркутске, общая последовательность включая архив',()=>{
  const end = Date.parse('2026-12-31T15:59:59Z');
  assert.equal(nextNumber([],dateIn(0,end)),'261I');
  assert.equal(nextNumber([],dateIn(0,end+1000)),'271I');
  const list = [sample(),{...sample(),office:'Ангарск',number:'2799A'},
    {...sample(),manager:'В',number:'27124I',archivedAt:123}];
  assert.equal(nextNumber(list,'2027-12-31'),'27125I');
  assert.equal(nextNumber(list,'2028-01-01'),'281I');
});

test('Личные списки учитывают офис и исполнителя каждой позиции',()=>{
  const a = sample(), b = {...sample(),manager:'В'}, c = {...sample(),office:'Ангарск'};
  b.positions.push({job:{worker:'Г'}});
  assert.deepEqual(mine([a,b,c],'А'),[a]);
  assert.equal(assigned([a,b,c],'Б').length,2);
  assert.equal(assigned([a,b,c],'Г')[0].position,b.positions[1]);
});

test('Таймер выдерживает повторное нажатие, перезагрузку и переход через сутки',()=>{
  const j = {phase:'Передано',worker:'А'};
  assert.equal(advance(j,'Б','Передано',1000),false);
  assert.ok(advance(j,'А','Передано',1000));
  assert.equal(advance(j,'А','Передано',5000),false);
  const restored = JSON.parse(JSON.stringify(j));
  assert.equal(elapsed(restored,61000),'00:01:00');
  assert.ok(advance(restored,'А','Делаю',90062000));
  assert.equal(advance(restored,'А','Делаю',90072000),false);
  assert.equal(elapsed(restored,90080000),'25:01:01');
});

test('Нет выдачи пустого заказа или заказа с незавершённой позицией',()=>{
  const o=sample();
  o.positions.push({amount:100});
  assert.equal(complete(o),false);
  o.positions[1].job={phase:'Делаю'};
  assert.equal(ready(o),false);
  assert.equal(complete({...o,positions:[]}),false);
});

test('Архив цеха и завершение заказа независимы, доплата и подпись в любом порядке',()=>{
  for (const signedFirst of [true,false]) {
    const o=sample();
    assert.equal(!!o.archivedAt,false);
    assert.ok(complete(o,10));
    assert.equal(missing(o).length,2);
    if (signedFirst) o.signed=true; else o.paid=500;
    assert.equal(closeOrder(o),false);
    assert.equal(missing(o).length,1);
    o.paid=500;
    o.signed=true;
    assert.ok(closeOrder(o,30));
    assert.ok(closeOrder(o,40));
    assert.equal(o.archivedAt,30);
  }
});

test('Полная оплата и подпись без выдачи не закрывают заказ',()=>{
  const o={...sample(),paid:500,signed:true};
  assert.equal(closeOrder(o),false);
  assert.ok(complete(o,20));
  assert.equal(o.archivedAt,20);
  assert.equal(complete(o,30),false);
});

const {importClients,clientStats,groupByClient,matchesClient,setAssignment,confirmPickup}=require('../orders-model.js');

test('Перенос v2 сохраняет номера, различает однофамильцев и объединяет форматы одного телефона',()=>{
  const a={...sample(),client:'Тест',contact:'8 (900) 000-00-00'};
  const b={...a,manager:'В',client:'  тест ',contact:'+7 900 000 00 00',number:'272I'};
  const c={...a,contact:'79000000001'};
  let n=0;
  const list=importClients([a,b,c],()=>String(++n));
  assert.equal(list.length,2);
  assert.equal(list[0].owner,'А');
  assert.equal(a.clientId,b.clientId);
  assert.notEqual(a.clientId,c.clientId);
  assert.equal(b.credited,'В');
  assert.equal(b.number,'272I');
  assert.ok(matchesClient(list[0],'8(900)0000000'));
  assert.ok(matchesClient(list[0],'ТЕСТ'));
});

test('Клиент видит историю всего Иркутска без повторного счёта позиций и черновиков',()=>{
  const a={...sample(),clientId:'c',created:'2026-11-30',positions:[{amount:110},{amount:190}],archivedAt:55};
  const b={...a,created:'2026-12-30',archivedAt:null,manager:'В'};
  const c={...b,created:'2027-01-15',positions:[{amount:600}]};
  const blank={...c,created:'2027-01-16',positions:[]};
  const by=groupByClient([blank,b,a,c,{...a,office:'Ангарск'},{...a,clientId:'d'}]);
  const s=clientStats(by.get('c'),'2027-01-17');
  assert.equal(s.byDate.length,4);
  assert.equal(s.count,3);
  assert.equal(s.sum,1200);
  assert.equal(s.paid,600);
  assert.equal(s.average,400);
  assert.equal(s.since,2);
  assert.equal(s.interval,23);
  assert.equal(s.credits.get('В'),900);
  assert.deepEqual(s.months.map(m=>m.amount),[0,0,0,300,300,600]);
  assert.equal(clientStats([blank]).since,null);
  assert.equal(clientStats([a]).interval,null);
  assert.equal(clientStats([a,{...a}]).interval,0);
});

test('Передача меняет зачёт суммы, замещение оставляет её владельцу, архив неизменен',()=>{
  const o={...sample(),clientId:'c'};
  const client={id:'c',owner:'А'};
  assert.equal(setAssignment(o,client,'Б',''),false);
  assert.ok(setAssignment(o,client,'Б','cover'));
  assert.equal(mine([o],'А').length,0);
  assert.equal(mine([o],'Б').length,1);
  assert.equal(clientStats([o]).credits.get('А'),500);
  assert.ok(setAssignment(o,client,'Б','transfer'));
  assert.equal(clientStats([o]).credits.get('Б'),500);
  assert.equal(client.owner,'А');
  o.archivedAt=1;
  assert.equal(setAssignment(o,client,'А','owner'),false);
  assert.equal(o.credited,'Б');
});

test('Межгород: только готовые позиции с выдачей в Иркутске. Факт выдачи не переносит продажу',()=>{
  const o={...sample(),office:'Шелехов',pickupOffice:'Ангарск',credited:'А'};
  assert.equal(confirmPickup(o,'Б'),false);
  o.pickupOffice='Иркутск';
  o.positions[0].job.phase='Делаю';
  assert.equal(confirmPickup(o,'Б'),false);
  o.positions[0].job.phase='Готово';
  assert.ok(confirmPickup(o,'Б',123));
  assert.equal(confirmPickup(o,'В',124),false);
  assert.equal(o.issuedBy,'Б');
  assert.equal(o.completedAt,123);
  assert.equal(o.credited,'А');
  assert.equal(o.manager,'А');
  assert.equal(o.office,'Шелехов');
  assert.equal(o.archivedAt,undefined);
  assert.equal(o.issuedOffice,'Иркутск');
});

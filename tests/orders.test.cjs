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

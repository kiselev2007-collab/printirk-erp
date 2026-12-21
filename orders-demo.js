'use strict';

const {dateIn, totalOf, paidInFull, ready, mine, assigned, nextNumber, missing, closeOrder, complete, advance, elapsed} = IrkutskOrders;
const managers = ['Анна К.', 'Иван М.'];
const routes = ['Алексей · Infinity', 'Олег · Infinity', 'Мария · Цифровая печать', 'Сергей · Phaeton', 'Денис · Наружная реклама'];
const {normalize,phoneDigits,importClients,matchesClient,setAssignment,groupByClient,clientSummary,clientStats} = IrkutskOrders;
const storageKey = 'printirk.orders-demo.irk.v3';
const oldKey = 'printirk.orders-demo.irk.v2';
const clientStates = ['Нужно связаться','Закрылся','Нужно переименовать','Заказывает не чаще раза в год','Заказывает не чаще раза в полгода','Больше не работает'];
const {forPickup,confirmPickup} = IrkutskOrders;
const currency = new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', minimumFractionDigits:0, maximumFractionDigits:2});
const dateFormat = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short', year:'numeric'});
const get = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const uid = () => window.crypto.randomUUID();
const money = cents => currency.format(cents / 100);
const displayDate = value => value ? dateFormat.format(new Date(value.slice(0, 10) + 'T12:00:00')) : '—';


const stamp = value => new Date(value).toLocaleString('ru-RU',{timeZone:'Asia/Irkutsk', dateStyle:'short', timeStyle:'medium'});
const numberOf = order => esc(order.number);
function fixture() {
  const list = [];
  const now = Date.now();
  function item(name,quantity,amount,spec,worker,done=false) {
    const p = {id:uid(), name, quantity, amount:amount*100, spec};
    if (worker != null) {
      p.job = {id:uid(), worker:routes[worker], spec, phase:'Передано'};
      if (done) {
        advance(p.job,p.job.worker,'Передано',now-3750000);
        advance(p.job,p.job.worker,'Делаю',now-2100000);
      }
    }
    return p;
  }
  function add(manager,client,days,paid,signed,...positions) {
    const created = dateIn(0);
    const order = {id:uid(), number:nextNumber(list,created), manager:managers[manager], office:'Иркутск',
      client, created, due:dateIn(days), paid:paid*100, signed, delivery:'Самовывоз', positions};
    list.push(order);
    return order;
  }
  add(0,'Студия «Маяк»',0,1500,false,item('Баннер с люверсами',1,4200,'Баннер 300 г, 3 × 2 м, 360 dpi, люверсы через 30 см',0));
  add(0,'Кофейня «Утро»',0,900,false,item('Визитки',500,3400,'90 × 50 мм, 300 г, 4+4, матовая ламинация',2,true));
  add(0,'Бюро «Север»',1,5200,true,item('Таблички ПВХ',4,5200,'ПВХ 3 мм, 300 × 400 мм, УФ-печать, отверстия по углам',4,true));
  add(0,'Фестиваль «Волна»',1,0,false,item('Баннер',2,6500,'440 г, 3 × 1 м, 240 dpi, проклейка'),item('Флаеры А6',1000,3800,'130 г, 4+0, резка'));
  add(0,'Мастерская «Лён»',2,3600,false,item('Постеры А2',8,3600,'Матовая бумага, 1440 dpi, резка в край',3));
  add(0,'Клуб «Вектор»',3,0,false,item('Стойка Roll-up',1,4900,'850 × 2000 мм, полотно с установкой'));
  add(1,'Кафе «Лес»',1,1600,true,item('Баннер на фасад',1,1600,'2 × 1 м, 440 г, люверсы через 50 см',0));
  add(1,'Школа танцев',2,3000,false,item('Пресс-волл',1,5100,'3 × 2 м, 440 г, карманы сверху и снизу',1));
  complete(add(0,'Арт-пространство',0,2100,true,item('Баннер',1,2100,'440 г, 2 × 2 м, обрезать в размер',0,true)),now-600000);
  // Synthetic history for the first visit only. Do not append it to existing orders.
  for (const [days,price,title,owner] of [[96,2700,'Афиши',0],[62,6800,'Баннер',1],[29,3500,'Листовки',0],[8,2400,'Табличка',0]]) {
    const created=dateIn(-days);
    const at=now-days*86400000;
    const p=item(title,1,price,'Тестовый заказ',null);
    p.job={id:uid(),worker:routes[2],spec:p.spec,phase:'Готово',startedAt:at-3000000,finishedAt:at-1000000};
    const o={id:uid(),number:nextNumber(list,created),manager:managers[owner],office:'Иркутск',
      client:'Студия «Маяк»',created,due:created,paid:price*100,signed:true,delivery:'Самовывоз',positions:[p]};
    complete(o,at);
    list.push(o);
  }
  return list;
}

let orders, clients;
let localOnly = false;
let selectedId, profileId, editing, calculatorRequest, worker, person, archive, directory, pickup;
const clientById = id => clients.find(c=>c.id===id);
function storageWarning() {
  localOnly = true;
  get('pageCaption').textContent = 'Хранилище недоступно. Изменения сохранятся только до перезагрузки.';
}
function readSaved() {
  if (localOnly) return false;
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw===null) return false;
    const data=JSON.parse(raw);
    if (!Array.isArray(data.orders) || !Array.isArray(data.clients) ||
        !data.orders.every(o=>o && Array.isArray(o.positions))) throw new Error();
    ({orders,clients}=data);
    return true;
  } catch {
    storageWarning();
    return false;
  }
}
function persist() {
  if (localOnly) return;
  try { localStorage.setItem(storageKey, JSON.stringify({orders,clients})); }
  catch { storageWarning(); }
}
function initialize() {
  if (!localOnly) {
    try {
      const raw=localStorage.getItem(oldKey);
      if (raw!==null) {
        const data=JSON.parse(raw);
        if (!Array.isArray(data) || !data.every(o=>o && Array.isArray(o.positions))) throw new Error();
        orders=data;
      }
    } catch { storageWarning(); }
  }
  orders ??= fixture();
  clients=importClients(orders,uid);
  orders.push(...pickupExamples());
  persist();
}
function change(fn) {
  const run = () => { readSaved(); fn(); };
  if (navigator.locks) return navigator.locks.request(storageKey,run);
  run();
}

const findOrder = id => mine(orders,person).find(o => o.id === id);
const selected = () => !worker && orders.find(o=>o.id===selectedId &&
  (pickup ? forPickup(o) : o.office==='Иркутск' && (o.manager===person || (get('profile').open && o.clientId===profileId))));
const findPosition = (order, id) => order?.positions.find(p => p.id === id);
function orderState(order) {
  if (order.completedAt) return 'Выполнен';
  if (ready(order)) return 'Готов';
  if (order.positions.some(p => p.job && p.job.phase !== 'Передано')) return 'В работе';
  return order.positions.some(p => p.job) ? 'В очереди' : 'Новый';
}
function paymentState(order) {
  if (!order.paid) return 'Без оплаты';
  return paidInFull(order) ? 'Оплачен' : 'Частично оплачен';
}

const pill = state => '<span class="pill" data-state="' + esc(state) + '">' + esc(state) + '</span>';
const action = (label, name, id, className = '') =>
  '<button type="button" class="' + className + '" data-action="' + name + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';
const options = (values, selectedValue = '') => values.map(value =>
  '<option' + (value === selectedValue ? ' selected' : '') + '>' + esc(value) + '</option>').join('');
const textField = (name, label, value = '', attrs = '', cls = '') =>
  '<label class="' + cls + '">' + label + '<input name="' + name + '" value="' + esc(value) + '" ' + attrs + '></label>';
const selectField = (name, label, values, value, prefix = '') =>
  '<label>' + label + '<select name="' + name + '" required>' + prefix + options(values, value) + '</select></label>';
const textarea = (name, label, value = '', attrs = '') =>
  '<label class="full">' + label + '<textarea name="' + name + '" maxlength="1600" ' + attrs + '>' + esc(value) + '</textarea></label>';

function testLink(raw) {
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch { /* invalid URL */ }
  return '';
}


function notify(text) {
  for (const id of ['feedback','cardFeedback']) {
    get(id).textContent = text;
    get(id).hidden = !text;
  }
}

function navigate(isWorker, index, past=false) {
  location.hash = (isWorker ? 'worker' : 'manager') + '/' + index + (past===true ? '/archive' : past ? '/'+past : '');
}
function choose() {
  const [,role,idx,past] = location.hash.match(/^#(worker|manager)\/(\d+)(\/(?:archive|clients|pickup))?$/) || [];
  worker = role === 'worker';
  const people = worker ? routes : managers;
  person = people[Number(idx)] || people[0];
  archive = past==='/archive';
  directory = !worker && past==='/clients';
  pickup = !worker && past==='/pickup';
  profileId=null;
  editing=null;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  get('orderCard').replaceChildren();
  get('profileBody').replaceChildren();
  get('profileTitle').textContent='';
  selectedId = null;
  get('person').innerHTML = options(people, person);
  get('avatar').textContent = person[0];
  get('managers').setAttribute('aria-pressed', !worker);
  get('workers').setAttribute('aria-pressed', worker);
  get('newOrder').hidden = worker || archive || pickup;
  get('newClient').hidden = !directory;
  get('archiveHint').hidden = worker || !archive;
  get('pageTitle').textContent = worker ? 'Мои задания' : directory ? 'Клиенты Иркутска' : pickup ? 'Выдача в Иркутске' : archive ? 'Архив заказов' : 'Мои заказы';
  get('search').value = '';
  get('search').placeholder = directory ? 'Клиент, телефон или почта' : pickup ? 'Номер, клиент или офис' : worker ? 'Номер, позиция или ТЗ' : 'Номер, клиент или позиция';
  get('statusFilter').hidden = archive || directory;
  get('statusFilter').innerHTML = '<option value="">Все статусы</option>' +
    options(pickup ? ['К выдаче','Выдан','В работе'] : worker ? ['Передано','Делаю'] : ['Новый','В очереди','В работе','Готов','Выполнен','Не оплачено полностью','Нет подписи']);
  notify('');
  render();
}
function due(o) {
  const today = dateIn(0);
  const date = archive ? displayDate(o.due) : o.due === today ? 'Сегодня' : o.due === dateIn(1) ? 'Завтра' : displayDate(o.due);
  return o.due < today && !archive && !o.completedAt ? '<span class="warning">'+date+'</span>' : date;
}
function reason(o) {
  return missing(o).map(s => s === 'Остаток к оплате' ? 'Доплата '+money(totalOf(o)-o.paid) : s).join(' · ');
}
function check(o) {
  return '<input type="checkbox" aria-label="Документы подписаны '+numberOf(o)+'" data-sign="'+esc(o.id)+'" '+
    (o.signed?'checked ':'')+(o.archivedAt?'disabled':'')+'>';
}
function finish(o) {
  return ready(o) && !o.completedAt ? action('Выполнен','complete',o.id,'go') : action('Открыть ›','open',o.id,'link');
}
function managerRow({order:o}) {
  const pos = o.positions;
  return '<tr data-id="'+esc(o.id)+'"><td>'+action(o.number,'open',o.id,'link')+'</td><td class="wrap">'+
    (archive?action(o.client,'profile',o.clientId,'link client-link'):'<strong>'+esc(o.client)+'</strong>')+
    (assignmentLabel(o)?'<small>'+assignmentLabel(o)+' · зачёт '+esc(o.credited)+'</small>':'')+'</td>'+
    '<td class="wrap">'+(pos.map(p=>esc(p.name)).join('<br>') || 'Без позиций')+'</td><td>'+(pos.map(p=>esc(p.quantity)+' шт.').join('<br>') || '—')+'</td>'+
    '<td>'+due(o)+'</td><td><strong>'+money(totalOf(o))+'</strong></td><td>'+pill(paymentState(o))+
    (o.paid && !paidInFull(o)?'<small>Внесено '+money(o.paid)+'</small>':'')+'</td><td class="control">'+check(o)+'</td><td>'+
    pill(orderState(o))+(o.completedAt && !o.archivedAt?'<small class="warning">'+reason(o)+'</small>':'')+'</td>'+
    (archive?'<td>'+stamp(o.archivedAt)+'</td>':'')+'<td class="control">'+finish(o)+'</td></tr>';
}
function workerRow({order:o,position:p}) {
  const j = p.job, url = testLink(j.mockup);
  return '<tr><td><strong>'+numberOf(o)+'</strong><small>'+esc(o.manager)+'</small></td><td class="wrap"><strong>'+esc(p.name)+
    '</strong></td><td class="wrap spec">'+esc(j.spec)+'</td><td>'+esc(p.quantity)+' шт.</td><td>'+due(o)+'</td><td>'+
    (url?'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">Макет ↗</a>':'—')+'</td><td>'+
    (j.phase==='Делаю'?'<strong data-start="'+Number(j.startedAt)+'">'+elapsed(j)+'</strong>':elapsed(j))+'</td>'+
    (archive?'<td>'+stamp(j.startedAt)+'</td><td>'+stamp(j.finishedAt)+'</td>':'<td class="control">'+
      (j.phase==='Делаю'?action('Готов','stop',j.id,'go'):action('Делаю','start',j.id,'primary'))+'</td>')+'</tr>';
}

function daysText(n) {
  const unit = n%100>=11 && n%100<=14 ? 'дней' : n%10===1 ? 'день' : n%10>=2 && n%10<=4 ? 'дня' : 'дней';
  return n+' '+unit;
}
const ageLabel = n => n==null ? '—' : n===0 ? 'Сегодня' : n===1 ? 'Вчера' : daysText(n)+' назад';
const intervalLabel = n => n==null ? '—' : n===0 ? 'В один день' : n<1 ? '< 1 дня' : daysText(Math.round(n));
const contacts = c => [c.contact,c.phone,c.email].filter(Boolean).join(' · ');
const assignmentLabel = o => o.assignment==='cover' ? 'Замещение' : o.assignment==='transfer' ? 'Передача' : '';
const contactInfo = c => [contacts(c),c.status,c.lastContact ? 'Контакт '+displayDate(c.lastContact) : ''].filter(Boolean).join(' · ');
function renderDirectory(grouped) {
  const q=get('search').value;
  const today=dateIn(0);
  const list=clients.filter(c=>matchesClient(c,q)).map(c=>({c,stats:clientSummary(grouped.get(c.id),today)}))
    .sort((a,b)=>(b.stats.latest||'').localeCompare(a.stats.latest||'')||a.c.name.localeCompare(b.c.name,'ru'));
  get('head').innerHTML='<tr>'+['Клиент','Контакты','Менеджер','Заказов','Сумма','Последний заказ','Статус',''].map(t=>'<th scope="col">'+t+'</th>').join('')+'</tr>';
  get('rows').innerHTML=list.map(({c,stats})=>
    '<tr data-action="profile" data-id="'+esc(c.id)+'"><td class="wrap">'+action(c.name,'profile',c.id,'link client-link')+
    (c.contact?'<small>'+esc(c.contact)+'</small>':'')+'</td><td class="wrap">'+esc(c.phone||c.email||'—')+
    (c.phone && c.email?'<small>'+esc(c.email)+'</small>':'')+'</td><td>'+esc(c.owner)+'</td><td>'+stats.count+'</td><td><strong>'+
    money(stats.sum)+'</strong></td><td>'+displayDate(stats.latest)+'<small>'+ageLabel(stats.since)+'</small></td><td class="wrap">'+
    esc(c.status||'—')+(c.lastContact?'<small>Контакт '+displayDate(c.lastContact)+'</small>':'')+'</td><td class="control">'+
    action('+ Заказ','order-for',c.id)+'</td></tr>').join('') ||
    '<tr><td class="empty" colspan="8">Клиент не найден. '+action('Добавить клиента','new-client','','link')+'</td></tr>';
  get('summary').textContent='Клиентов в списке: '+list.length+' · Иркутск · Нажмите на имя для просмотра истории';
}

const orderNoun = n => n%100>=11 && n%100<=14 ? 'заказов' : n%10===1 ? 'заказ' : n%10>=2 && n%10<=4 ? 'заказа' : 'заказов';
function historyChart(stats) {
  const max=Math.max(...stats.months.map(m=>m.amount),1);
  const months=['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const current=stats.months[5].key;
  return '<figure class="activity"><figcaption>Суммы и количество заказов за 6 месяцев</figcaption><div class="chart">'+stats.months.map(m=>{
    const label=months[Number(m.key.slice(5))-1]+' '+m.key.slice(2,4);
    const caption=label+' · '+money(m.amount)+' · заказов '+m.count;
    return '<div class="month" title="'+esc(caption)+'"><b>'+money(m.amount)+'</b><div class="track"><span class="'+
      (m.key===current?'latest':'')+'" style="height:'+(m.amount?Math.max(4,100*m.amount/max):0)+'%"></span></div><span>'+label+
      '</span><small>'+m.count+' '+orderNoun(m.count)+'</small></div>';
  }).join('')+'</div></figure>';
}
function renderProfile() {
  const c=clientById(profileId);
  if (!c || worker) return get('profile').close();
  const stat=clientStats(groupByClient(orders).get(c.id));
  const metrics=[
    ['Сумма заказов',money(stat.sum),'Оплачено '+money(stat.paid)],
    ['Заказов',stat.count,'Средний чек '+(stat.count?money(stat.average):'—')],
    ['Средний интервал',intervalLabel(stat.interval),stat.count<2?'Нужно 2 заказа':'Между заказами'],
    ['Последний заказ',ageLabel(stat.since),displayDate(stat.latest)]
  ];
  get('profileTitle').textContent=c.name;
  const credited=Array.from(stat.credits,([name,value])=>esc(name)+' '+money(value)).join(' · ');
  get('profileBody').innerHTML='<div class="profile-intro"><div><strong>Менеджер клиента · '+esc(c.owner)+'</strong><p class="muted">'+
    esc(contactInfo(c))+'</p></div><div class="actions">'+action('Изменить клиента','edit-client',c.id)+action('+ Новый заказ','order-for',c.id,'primary')+
    '</div></div>'+(c.comment?'<p class="notes">'+esc(c.comment)+'</p>':'')+
    '<dl class="metrics">'+metrics.map(([label,v,desc])=>'<div><dt>'+label+'</dt><dd>'+v+'</dd><small>'+desc+'</small></div>').join('')+'</dl>'+
    (stat.count?historyChart(stat):'')+
    '<h3>Все заказы · Иркутск</h3><p class="muted legend">За всё время по дате приёма. Черновики без позиций в статистику не входят.</p>'+
    (credited?'<p class="credits">Суммы по менеджерам · '+credited+'</p>':'')+
    '<div class="scroll history"><table><thead><tr><th>Заказ</th><th>Принят</th><th>Позиции</th><th>Ведёт</th><th>Зачёт суммы</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>'+
    stat.byDate.map(o=>'<tr data-action="history-order" data-id="'+esc(o.id)+'"><td>'+action(o.number,'history-order',o.id,'link')+'</td><td>'+
    displayDate(o.created)+'</td><td class="wrap">'+(o.positions.map(p=>esc(p.name)).join(', ')||'Без позиций')+'</td><td>'+esc(o.manager)+
    '<small>'+assignmentLabel(o)+'</small></td><td>'+esc(o.credited||o.manager)+'</td><td>'+money(totalOf(o))+'</td><td>'+
    pill(!o.positions.length?'Черновик':o.archivedAt?'В архиве':orderState(o))+'</td></tr>').join('')+
    '</tbody></table></div>'+(!stat.byDate.length?'<p class="empty">Заказов пока нет.</p>':'');
}
function showProfile(id) {
  if (worker || !clientById(id)) return;
  profileId=id;
  renderProfile();
  get('profile').showModal();
  get('profile').scrollTop=0;
}

// These examples only model the receiving office. They never enter local turnover.
function pickupExamples() {
  const year=dateIn(0).slice(2,4);
  return [['Ангарск','17A','Кинотеатр «Искра»','Билеты',300,6200,true],
    ['Шелехов','24Ш','Клуб «Орион»','Афиши А3',40,3200,true],
    ['Усолье','31У','Секция «Старт»','Дипломы',25,1500,false]].map(([office,num,client,name,quantity,amount,done])=>({
      id:uid(), number:year+num, office, pickupOffice:'Иркутск',client,manager:'Менеджер · '+office,
      created:dateIn(-2),due:dateIn(done?0:1),delivery:'Самовывоз',paid:amount*100,signed:true,
      positions:[{id:uid(),name,quantity,amount:amount*100,spec:name,job:{worker:office,phase:done?'Готово':'Передано',spec:name}}]
    }));
}
const pickupState = o => o.completedAt ? 'Выдан' : ready(o) ? 'К выдаче' : 'В работе';
// Accept an order number copied with № or typed in the other keyboard layout.
function orderQuery() {
  return normalize(get('search').value).replace(/^№\s*/,'')
    .replace(/^(\d+)\s*([аaиiшу])$/,(_,digits,code)=>digits+({а:'a',и:'i'}[code]||code));
}
function renderPickups() {
  const q=orderQuery();
  const status=get('statusFilter').value;
  const list=orders.filter(o=>forPickup(o) && (!status || pickupState(o)===status) &&
    normalize([o.number,o.client,o.office,o.issuedBy,...o.positions.map(p=>p.name)].join(' ')).includes(q))
    .sort((a,b)=>Number(!!a.completedAt)-Number(!!b.completedAt)||a.due.localeCompare(b.due));
  get('head').innerHTML='<tr>'+['№','Клиент','Откуда','Где выдать','Позиции','Срок','Статус','Кто выдал',''].map(t=>'<th>'+t+'</th>').join('')+'</tr>';
  get('rows').innerHTML=list.map(o=>'<tr data-action="view-pickup" data-id="'+esc(o.id)+'"><td>'+
    action(o.number,'view-pickup',o.id,'link')+'</td><td class="wrap">'+esc(o.client)+'</td><td>'+esc(o.office)+
    '</td><td>'+esc(o.pickupOffice)+'</td><td class="wrap">'+o.positions.map(p=>esc(p.name)+' × '+esc(p.quantity)).join('<br>')+
    '</td><td>'+due(o)+'</td><td>'+pill(pickupState(o))+'</td><td>'+esc(o.issuedBy||'—')+
    (o.completedAt?'<small>'+stamp(o.completedAt)+'</small>':'')+'</td><td>'+action('Открыть','view-pickup',o.id,'link')+'</td></tr>').join('') ||
    '<tr><td colspan="9" class="empty">Нет подходящих заказов на выдачу в Иркутске</td></tr>';
  get('summary').textContent='Заказы других офисов с выдачей в Иркутске · Показано '+list.length+' · Тестовые примеры';
}
function showDetails(order) {
  if (!order) return;
  selectedId=order.id;
  notify('');
  renderCard(order);
  if (!get('details').open) get('details').showModal();
  get('details').scrollTop=0;
}
function renderTable() {
  get('clients').hidden=get('pickup').hidden=worker;
  get('clients').setAttribute('aria-pressed',directory);
  get('pickup').setAttribute('aria-pressed',pickup);
  get('clients').querySelector('span').textContent=worker?'':clients.length;
  get('pickup').querySelector('span').textContent=worker?'':orders.filter(o=>forPickup(o)&&!o.completedAt).length;
  if (directory) return renderDirectory(groupByClient(orders));
  if (pickup) return renderPickups();
  renderOrders();
}
function render() {
  const rows=worker ? assigned(orders,person) : mine(orders,person).map(order=>({order}));
  for (const id of ['current','archive']) {
    const past=id==='archive';
    get(id).setAttribute('aria-pressed',!directory && !pickup && past===archive);
    get(id).querySelector('span').textContent=rows.filter(r=>!!(worker?r.position.job.finishedAt:r.order.archivedAt)===past).length;
  }
  renderTable();
  if (get('profile').open) renderProfile();
  if (get('details').open) {
    const o=selected();
    if (o) renderCard(o);
    else get('details').close();
  }
  if (get('editor').open && editing?.mode==='new-order') renderPicker();
}
function renderOrders() {
  const rows = worker ? assigned(orders,person) : mine(orders,person).map(order=>({order}));
  const end = r => worker ? r.position.job.finishedAt : r.order.archivedAt;
  const q = orderQuery();
  const status = get('statusFilter').value;
  const shown = rows.filter(r => {
    const {order:o,position:p} = r;
    if (!!end(r)!==archive) return false;
    const fields = worker ? [o.number,p.name,p.job.spec] : [o.number,o.client,...o.positions.map(x=>x.name)];
    if (!fields.join(' ').toLowerCase().includes(q)) return false;
    if (!status) return true;
    if (worker) return p.job.phase===status;
    if (status==='Не оплачено полностью') return !paidInFull(o);
    if (status==='Нет подписи') return !o.signed;
    return orderState(o)===status;
  }).sort((a,b)=>archive ? end(b)-end(a) : a.order.due.localeCompare(b.order.due));
  const headers = worker ? ['№','Позиция','Техническое задание','Тираж','Срок','Макет','Время',...(archive?['Начало','Готово']:['Действие'])] :
    ['№','Клиент','Позиция','Тираж','Срок','Сумма','Оплата','Док. подписаны','Статус',...(archive?['Закрыт']:[]),'Действие'];
  get('head').innerHTML='<tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+'</tr>';
  get('rows').innerHTML=shown.map(worker ? workerRow : managerRow).join('') ||
    '<tr><td class="empty" colspan="'+headers.length+'">'+(q || status?'Совпадений нет':archive?'Архив пока пуст':worker?'Нет текущих заданий':'Нет текущих заказов')+'</td></tr>';
  get('summary').textContent = 'Показано '+shown.length+' · '+person+(worker?'':' · Нажмите на строку, чтобы открыть заказ');
}
function renderPosition(order, position, readonly) {
  const job = position.job;
  const mockup = testLink(job?.mockup || position.mockup);
  const link = mockup ? ' · <a href="' + esc(mockup) + '" target="_blank" rel="noopener noreferrer">Макет</a>' : '';
  const spec = job?.spec || position.spec;
  return '<article class="position"><div class="row-head"><h3>' + esc(position.name) + '</h3><strong>' +
    money(position.amount) + '</strong></div><p class="muted">' + esc(position.quantity) + ' шт.' +
    (position.calculator ? ' · Расчёт ' + esc(position.calculator) : '') + '</p><p>' + esc(spec || 'ТЗ не заполнено') +
    '</p><div class="actions">' + (job
      ? pill(job.phase) + '<span class="state-line">' + esc(job.worker) + (job.finishedAt ? ' · ' + elapsed(job) : '') + link + '</span>'
      : readonly || order.completedAt ? '' : action('Передать в цех', 'send', position.id) + action('Изменить', 'edit-position', position.id) + link) +
    '</div></article>';
}

function renderCard(order) {
  const card = get('orderCard');
  if (!order) {
    card.innerHTML = '<p class="empty">Выберите заказ из списка.</p>';
    return;
  }
  const readonly=order.manager!==person || !!order.archivedAt || forPickup(order);
  const info = [['Офис',order.office], ['Менеджер',order.manager], ['Принят',displayDate(order.created)],
    ['Срок выдачи',displayDate(order.due)], ['Документы',order.signed ? 'Подписаны' : 'Нет подписи'], ['Получение',order.delivery]];
  if (order.pickupOffice) info.push(['Офис выдачи',order.pickupOffice]);
  if (order.issuedBy) info.push(['Выдал',order.issuedBy],['Дата выдачи',stamp(order.completedAt)]);
  if (readonly && order.credited) info.push(['Зачёт суммы',order.credited]);
  if (order.contact) info.push(['Контакт',order.contact]);
  get('detailTitle').textContent = 'Заказ ' + order.number;
  if (order.archivedAt) info.push(['В архиве с',stamp(order.archivedAt)]);
  const sum = totalOf(order);
  card.innerHTML = '<div class="card-actions"><div><h2>' + esc(order.client) +
    '</h2></div><div class="actions">' + pill(forPickup(order)?pickupState(order):orderState(order)) + (readonly ? '' : action('Изменить заказ', 'edit-order', order.id)) +
    (!readonly && ready(order) && !order.completedAt ? finish(order) : '') + '</div></div><dl class="meta-grid">' +
    info.map(([label,value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
    '</dl>' + assignmentPanel(order) + (order.notes ? '<p class="notes">' + esc(order.notes) + '</p>' : '') +
    '<div class="position-heading"><h2>Позиции (' + order.positions.length + ')</h2><div class="actions">' +
    (!readonly && !order.completedAt && order.assignment!=='pending' ? action('+ Вручную', 'add-position', order.id) + action('Из калькулятора', 'calculate', order.id, 'primary') : '') +
    '</div></div>' + (order.positions.map(position => renderPosition(order, position, readonly)).join('') ||
      '<p class="empty">Позиции появятся здесь после добавления.</p>') +
    '<dl class="order-total"><div><dt>Сумма заказа</dt><dd>' + money(sum) + '</dd></div><div><dt>Оплата</dt><dd>' +
    money(order.paid) + ' ' + pill(paymentState(order)) + '</dd></div><div><dt>К оплате</dt><dd>' +
    money(Math.max(0, sum - order.paid)) + '</dd></div></dl>' + (readonly ? '' : '<div class="notes">' +
      '<label class="check">'+check(order)+' Документы подписаны</label>' +
      (ready(order) && !order.completedAt ? 'Нажмите «Выполнен» после выдачи заказа. ' : '') +
      (order.completedAt ? 'Для архива осталось — '+reason(order) : '') + '</div>')+
    (forPickup(order) && !order.completedAt ? '<div class="assignment row-head"><span>'+(ready(order)?
      'Выдаёт '+esc(person)+' · Иркутск':'Сначала нужно изготовить все позиции')+'</span>'+
      (ready(order)?action('Подтвердить выдачу','issue',order.id,'go'):'')+'</div>':'');
}


function save(message) {
  persist();
  render();
  notify(message);
}
function saveOrder(o,msg) {
  if (closeOrder(o)) {
    get('details').close();
    msg = 'Заказ '+o.number+' перемещён в архив.';
  } else if (o.completedAt) msg = 'Заказ '+o.number+' остаётся в текущих — '+reason(o)+'.';
  save(msg);
}
function clientFields(c={}) {
  return textField('name','Компания или ФИО для розницы',c.name,'maxlength="100" required','full')+
    textField('contact','Имя клиента',c.contact,'maxlength="100"')+
    selectField('owner','Менеджер клиента',managers,c.owner||person)+
    textField('phone','Телефон',c.phone,'type="tel" maxlength="24" placeholder="+7 (___) ___-__-__"')+
    textField('email','Почта заказчика',c.email,'type="email" maxlength="150"')+
    textField('lastContact','Дата последнего контакта',c.lastContact,'type="date" max="'+dateIn(0)+'"')+
    '<label>Статус клиента<select name="status"><option value="">Не указан</option>'+options(clientStates,c.status)+'</select></label>'+
    textarea('comment','Комментарий',c.comment)+
    '<p class="full muted">Для теста используйте вымышленные данные.</p>';
}
function startClient(c,forOrder=false,seed='') {
  const digits=phoneDigits(seed);
  const phone=/^[+() 0-9-]+$/.test(seed) && /^7\d{10}$/.test(digits) ? digits : '';
  const email=seed.includes('@')?seed:'';
  editing={mode:c?'edit-client':'new-client',clientId:c?.id,forOrder};
  get('editorTitle').textContent=c?'Изменить клиента':'Новый клиент';
  get('editorFields').innerHTML=clientFields(c || {name:phone||email?'':seed.slice(0,100),phone,email,lastContact:dateIn(0)});
  get('editorSubmit').textContent=forOrder?'Создать клиента и заказ':'Сохранить';
  get('editorSubmit').hidden=false;
  get('editorError').hidden=true;
  if (!get('editor').open) get('editor').showModal();
  get('editorForm').elements.namedItem('name').focus();
}
function renderPicker() {
  const query=get('editorForm').elements.namedItem('client').value.trim();
  const list=clients.filter(c=>matchesClient(c,query)).sort((a,b)=>
    Number(b.owner===person)-Number(a.owner===person) || a.name.localeCompare(b.name,'ru'));
  get('choices').innerHTML=list.slice(0,40).map(c=>'<button type="button" data-action="order-for" data-id="'+esc(c.id)+'">'+
    '<span><strong>'+esc(c.name)+'</strong><small>'+esc(contacts(c))+'</small></span><small>'+esc(c.owner)+'</small></button>').join('') ||
    '<p class="empty">Клиент не найден. Добавьте его в справочник.</p>';
  if (list.length>40) get('choices').innerHTML+='<p class="empty">Уточните запрос, чтобы увидеть остальные совпадения.</p>';
  get('editorSubmit').textContent='＋ Новый клиент';
  get('editorError').hidden=true;
}
function startPicker() {
  editing={mode:'new-order'};
  get('editorTitle').textContent='Новый заказ';
  get('editorFields').innerHTML=textField('client','Выберите клиента',directory?get('search').value:'',
    'type="search" autocomplete="off" placeholder="Компания, ФИО, телефон или почта" maxlength="150"','full')+
    '<div class="choices full" id="choices"></div>';
  get('editorSubmit').hidden=false;
  get('editorForm').elements.namedItem('client').oninput=renderPicker;
  get('editorForm').elements.namedItem('client').onkeydown=e=>{
    if (e.key!=='Enter' || e.isComposing) return;
    const choices=get('choices').querySelectorAll('[data-action="order-for"]');
    if (!choices.length) return;
    e.preventDefault();
    if (choices.length===1) choices[0].click();
    else choices[0].focus();
  };
  renderPicker();
  get('editor').showModal();
  get('editorForm').elements.namedItem('client').focus();
}
function startOrder(c) {
  if (worker || !c) return;
  const created=dateIn(0);
  const o={id:uid(),number:nextNumber(orders,created),created,positions:[],office:'Иркутск',manager:person,
    clientId:c.id,client:c.name,contact:contacts(c),due:dateIn(2),delivery:'Самовывоз',paid:0,signed:false};
  if (person===c.owner) setAssignment(o,c,person,'owner');
  else o.assignment='pending';
  orders.unshift(o);
  editing=null;
  for (const d of ['editor','profile']) get(d).close();
  for (const field of ['search','statusFilter']) get(field).value='';
  // Stay in this tab and show the current order immediately even when opened from history.
  if (archive || directory || pickup) {
    history.replaceState(null,'','#manager/'+managers.indexOf(person));
    choose();
  }
  persist();
  render();
  showDetails(o);
}
function saveClient(value) {
  const phone=phoneDigits(value('phone'));
  if (!value('name')) return editorError('Укажите компанию или ФИО.');
  if (value('phone') && (!/^[+() \d-]+$/.test(value('phone')) || !/^7\d{10}$/.test(phone))) {
    return editorError('Проверьте телефон. Пример ввода 79000000000.');
  }
  const data={name:value('name'),owner:value('owner'),contact:value('contact'),email:value('email'),phone,
    lastContact:value('lastContact'),status:value('status'),comment:value('comment')};
  if (!managers.includes(data.owner)) return editorError('Выберите менеджера.');
  const conflict=clients.find(c=>c.id!==editing.clientId && normalize(c.name)===normalize(data.name) &&
    !((phone && c.phone && c.phone!==phone) || (!phone && !c.phone && data.email && c.email && normalize(c.email)!==normalize(data.email))));
  if (conflict) {
    editorError('Такой клиент уже есть. ');
    if (editing.forOrder) get('editorError').insertAdjacentHTML('beforeend',action('Выбрать для заказа','order-for',conflict.id,'link'));
    return;
  }
  const current=clientById(editing.clientId);
  if (editing.clientId && !current) return editorError('Не удалось найти клиента.');
  const c=current || {id:uid(),created:dateIn(0)};
  Object.assign(c,data);
  if (!current) clients.push(c);
  if (editing.forOrder) return startOrder(c);
  get('editor').close();
  if (!current) get('search').value='';
  save('Клиент сохранён.');
  if (!current) showProfile(c.id);
}
function assignmentPanel(o) {
  const c=clientById(o.clientId);
  if (!c || o.manager!==person || o.completedAt || o.archivedAt) return '';
  if (o.assignment==='pending') {
    return '<div class="assignment"><h3>Клиент менеджера '+esc(c.owner)+'</h3><p>Вы ведёте заказ. Кому засчитать сумму?</p><div class="actions">'+
      action('Передача · '+person,'transfer',o.id)+action('Замещение · '+c.owner,'cover',o.id)+'</div></div>';
  }
  return '<div class="row-head assignment"><span>Сумма засчитывается · <strong>'+esc(o.credited||o.manager)+'</strong>'+
    (assignmentLabel(o)?' · '+assignmentLabel(o):'')+'</span>'+action('Сменить менеджера','assign',o.id,'link')+'</div>';
}
function startAssignment(o) {
  const c=clientById(o.clientId);
  editing={mode:'assign',id:o.id};
  get('editorTitle').textContent='Кто ведёт заказ '+o.number;
  get('editorFields').innerHTML=selectField('manager','Менеджер заказа',managers,o.manager)+
    '<label>Как засчитать сумму<select name="mode"><option value="transfer">Передача</option><option value="cover">Замещение на время отпуска</option></select></label>'+
    '<p class="full muted">При передаче сумму получает менеджер заказа. При замещении сумма остаётся у менеджера клиента ('+esc(c.owner)+').</p>'+
    '<strong class="full" id="creditPreview"></strong>';
  const f=get('editorForm').elements;
  f.namedItem('mode').value=o.assignment==='cover'?'cover':'transfer';
  const preview=()=>{
    const m=f.namedItem('manager').value;
    f.namedItem('mode').disabled=m===c.owner;
    get('creditPreview').textContent='Сумма засчитывается · '+(f.namedItem('mode').value==='cover'?c.owner:m);
  };
  f.namedItem('manager').onchange=preview;
  f.namedItem('mode').onchange=preview;
  preview();
  get('editorError').hidden=true;
  get('editorSubmit').textContent='Сохранить';
  get('editor').showModal();
}

function openEditor(mode, order, position) {
  editing = {mode, id:order?.id, positionId:position?.id};
  const titles = {'edit-order':'Изменить заказ',
    'add-position':'Новая позиция', 'edit-position':'Изменить позицию', send:'Передать позицию в цех'};
  get('editorTitle').textContent = titles[mode];
  get('editorSubmit').textContent = mode === 'send' ? 'Передать' : 'Сохранить';
  get('editorError').hidden = true;
  if (mode==='edit-order') {
    get('editorFields').innerHTML = '<p class="full"><strong>'+esc(order.client)+'</strong> · '+esc(person)+'</p>'+
      textField('contact','Контакт для заказа',order.contact,'maxlength="350"','full') +
      textField('due','Срок выдачи',order?.due || dateIn(2),'required type="date"') +
      textField('paid','Оплачено, ₽',(order?.paid || 0) / 100,'type="number" min="0" max="100000000" step=".01" required') +
      '<label class="check"><input type="checkbox" name="signed" '+(order?.signed?'checked':'')+'>Документы подписаны</label>' +
      selectField('delivery','Получение',['Самовывоз','Доставка','Доставка и монтаж'],order?.delivery) +
      textarea('notes','Комментарий',order?.notes);
  } else if (mode === 'send') {
    get('editorFields').innerHTML = '<p class="full"><strong>' + esc(position.name) + '</strong> · ' +
      esc(position.quantity) + ' шт. · ' + numberOf(order) + '</p>' +
      selectField('route','Изготовитель и участок',routes,'','<option value="">Выберите сотрудника</option>') +
      textField('mockup','Ссылка на макет',position.mockup,'type="url" maxlength="500"') +
      textarea('spec','ТЗ для цеха',position.spec,'required');
  } else {
    get('editorFields').innerHTML = textField('name','Название позиции',position?.name,'required maxlength="140"','full') +
      textField('quantity','Количество, шт.',position?.quantity || 1,'type="number" min="1" max="1000000" step="1" required') +
      textField('amount','Стоимость всей позиции, ₽',(position?.amount || 0) / 100,'type="number" min="0" max="100000000" step=".01" required') +
      textarea('spec','Техническое задание',position?.spec) +
      textField('mockup','Ссылка на макет',position?.mockup,'type="url" maxlength="500"','full');
  }
  get('editor').showModal();
}

function editorError(message) {
  const el = get('editorError');
  el.textContent = message;
  el.hidden = false;
}

function priceFromForm(value) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= 100000000 ? Math.round(amount * 100) : null;
}

get('editorForm').addEventListener('submit', event => {
  event.preventDefault();
  if (!editing) return;
  const fields = new FormData(event.currentTarget);
  const value = name => String(fields.get(name) || '').trim();
  const request=editing;
  if (request.mode==='new-order') {
    return startClient(null,true,value('client'));
  }
  change(() => { if (editing===request && !worker) submitEdit(value); });
});

function submitEdit(value) {
  if (editing.mode==='new-client' || editing.mode==='edit-client') return saveClient(value);
  let order = findOrder(editing.id);
  const position = findPosition(order, editing.positionId);
  if (order?.archivedAt) return editorError('Заказ уже в архиве.');
  let message = 'Изменения сохранены.';
  if (editing.mode==='assign') {
    if (!order || !managers.includes(value('manager')) || !setAssignment(order,clientById(order.clientId),value('manager'),value('mode'))) return editorError('Назначение устарело. Откройте заказ заново.');
    get('editor').close();
    if (order.manager!==person) get('details').close();
    return save('Заказ '+order.number+' ведёт '+order.manager+'. Сумма засчитывается · '+order.credited+'.');
  }
  if (editing.mode==='edit-order') {
    const paid = priceFromForm(value('paid'));
    if (paid === null) return editorError('Проверьте сумму оплаты.');
    if (!order) return editorError('Заказ уже недоступен.');
    Object.assign(order, {contact:value('contact'), due:value('due'),
      paid, signed:!!value('signed'), delivery:value('delivery'), notes:value('notes')});
  } else {
    if (!order || order.completedAt) return editorError('Заказ недоступен для изменений.');
    const mockup = testLink(value('mockup'));
    if (value('mockup') && !mockup) return editorError('Укажите ссылку на макет с http:// или https://.');
    if (editing.mode === 'send') {
      if (!position) return editorError('Позиция уже недоступна.');
      if (position.job) {
        get('editor').close();
        return save('Задание уже есть в очереди цеха.');
      }
      if (!routes.includes(value('route')) || !value('spec')) return editorError('Выберите участок и заполните ТЗ.');
      position.job = {id:uid(), worker:value('route'), spec:value('spec'), mockup, phase:'Передано'};
      message = 'Позиция передана — ' + value('route') + '.';
    } else {
      if (editing.mode === 'edit-position' && (!position || position.job)) return editorError('Позиция уже передана или недоступна.');
      const quantity = Number(value('quantity'));
      const amount = priceFromForm(value('amount'));
      if (!value('name') || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000000 || amount === null) {
        return editorError('Укажите название, количество и стоимость.');
      }
      const values = {name:value('name'), quantity, amount, spec:value('spec'), mockup};
      if (position) Object.assign(position, values);
      else order.positions.push({id:uid(), ...values});
    }
  }
  selectedId = order.id;
  get('editor').close();
  saveOrder(order,message);
  if (!order.archivedAt && !get('details').open) get('details').showModal();
  if (!order.archivedAt) renderCard(order);
}

function openCalculator(order) {
  calculatorRequest = {orderId:order.id, token:uid()};
  get('calculatorFrame').src = './index.html?ordersDemo=' + encodeURIComponent(calculatorRequest.token);
  get('calculatorDialog').showModal();
}

get('calculatorDialog').addEventListener('close', () => {
  calculatorRequest = null;
  get('calculatorFrame').removeAttribute('src');
});

window.addEventListener('message', event => {
  const request = calculatorRequest;
  const payload = event.data;
  if (!request || event.origin !== window.location.origin || event.source !== get('calculatorFrame').contentWindow ||
      !payload || payload.type !== 'printirk:orders-positions' || payload.token !== request.token ||
      !Array.isArray(payload.positions) || !payload.positions.length || payload.positions.length > 100 ||
      typeof payload.version !== 'string' || payload.version.length > 100) return;

  const positions = [];
  for (const item of payload.positions) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || typeof item.spec !== 'string' ||
        !Number.isSafeInteger(item.amount) || item.amount < 0 || item.amount > 10000000000 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) return;
    positions.push({id:uid(), name:item.name.slice(0, 140), spec:item.spec.slice(0, 1600),
      quantity:item.quantity, amount:item.amount, calculator:payload.version});
  }
  change(() => {
    const order = findOrder(request.orderId);
    if (!order || order.completedAt || calculatorRequest !== request) return;
    order.positions.push(...positions);
    selectedId = order.id;
    calculatorRequest = null;
    get('calculatorDialog').close();
    save('Позиции из калькулятора добавлены: ' + positions.length + '.');
  });
});


document.addEventListener('change', event => {
  const id = event.target.dataset.sign;
  if (!id || worker) return;
  const signed = event.target.checked;
  change(() => {
    const o = findOrder(id);
    if (!o || o.archivedAt) return render();
    o.signed = signed;
    saveOrder(o,signed ? 'Документы подписаны.' : 'Отметка о подписи снята.');
  });
});

document.addEventListener('click', event => {
  if (event.target.closest('input,label,select,a')) return;
  const button = event.target.closest('button');
  const row = event.target.closest('tr[data-id]');
  if (!button && !row) return;
  const {close, action:name, id} = (button || row).dataset;
  if (close) return get(close).close();
  if (worker && (name==='start' || name==='stop')) {
    return change(() => {
      const entry = assigned(orders,person).find(r=>r.position.job.id===id);
      const j = entry?.position.job;
      if (!advance(j,person,name==='start'?'Передано':'Делаю')) return render();
      save(name==='start'?'Таймер запущен.':'Задание '+entry.order.number+' в архиве · '+elapsed(j)+'. Статус передан менеджеру.');
    });
  }
  if (worker) return;
  if (name==='profile') return showProfile(id);
  if (name==='new-client') return startClient(null,false,get('search').value.trim());
  if (name==='edit-client') return startClient(clientById(id));
  if (name==='order-for') {
    const trigger=button;
    trigger.disabled=true;
    return change(()=>{
      if (!worker && trigger.isConnected && (get('editor').open || get('profile').open || directory)) {
        startOrder(clientById(id));
      }
      trigger.disabled=false;
    });
  }
  if (name==='history-order' && get('profile').open) {
    return showDetails(orders.find(o=>o.id===id && o.clientId===profileId && o.office==='Иркутск'));
  }
  if (name==='view-pickup' && pickup) return showDetails(orders.find(o=>o.id===id && forPickup(o)));
  if (name==='issue' && pickup && selectedId===id) {
    const employee=person;
    return change(()=>{
      const o=orders.find(o=>o.id===id);
      if (employee!==person || worker || !pickup || !confirmPickup(o,employee)) return render();
      save('Заказ '+o.number+' выдан. Сотрудник · '+employee+'.');
    });
  }
  if (name==='open' || (!name && !button && row)) return showDetails(findOrder(id));
  if (pickup) return;
  if (name==='assign' && findOrder(id)) return startAssignment(findOrder(id));
  if (name==='cover' || name==='transfer') {
    return change(()=>{
      const o=findOrder(id);
      if (o?.assignment!=='pending' || !setAssignment(o,clientById(o.clientId),person,name)) return render();
      save('Сумма заказа засчитывается · '+o.credited+'.');
    });
  }
  if (name==='complete') {
    return change(() => {
      const target = findOrder(id);
      if (target && complete(target)) saveOrder(target,'Заказ выполнен.');
      else render();
    });
  }
  const order = findOrder(selectedId);
  if (!order || order.archivedAt) return;
  const position = findPosition(order,id);
  if (name==='edit-order') return openEditor(name,order);
  if (order.completedAt) return;
  if (name==='add-position') return openEditor(name,order);
  if (name==='calculate') return openCalculator(order);
  if (['edit-position','send'].includes(name) && position && !position.job) openEditor(name,order,position);
});

get('managers').onclick = () => { if (worker) navigate(false,0); };
get('workers').onclick = () => { if (!worker) navigate(true,0); };
get('person').onchange = e => navigate(worker,e.target.selectedIndex,directory?'clients':pickup?'pickup':archive);
get('current').onclick = () => navigate(worker,get('person').selectedIndex);
get('archive').onclick = () => navigate(worker,get('person').selectedIndex,true);
get('newOrder').onclick = startPicker;
get('clients').onclick = () => navigate(false,get('person').selectedIndex,'clients');
get('pickup').onclick = () => navigate(false,get('person').selectedIndex,'pickup');
get('newClient').onclick = () => startClient(null,false,get('search').value.trim());
get('editor').addEventListener('close',()=>{
  if (!get('editor').open) {
    get('editorFields').replaceChildren();
    editing=null;
  }
});
get('search').oninput = render;
get('statusFilter').onchange = render;
window.addEventListener('hashchange',choose);
window.addEventListener('storage',e => {
  if (e.key !== storageKey) return;
  const finished = new Set(orders?.flatMap(o => o.positions.filter(p=>p.job?.finishedAt).map(p=>p.id)));
  readSaved();
  render();
  if (!worker && !archive) {
    const updates = mine(orders,person).flatMap(o => o.positions
      .filter(p => p.job?.finishedAt && !finished.has(p.id))
      .map(p => o.number + ' · ' + p.name));
    if (updates.length) notify('Готово — ' + updates.join(', '));
  }
});
setInterval(() => {
  for (const el of document.querySelectorAll('[data-start]')) el.textContent = elapsed({startedAt:Number(el.dataset.start)});
},1000);
change(() => {
  if (!orders) initialize();
  choose();
});

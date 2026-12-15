'use strict';

const {dateIn, totalOf, paidInFull, ready, mine, assigned, nextNumber, missing, closeOrder, complete, advance, elapsed} = IrkutskOrders;
const managers = ['Анна К.', 'Иван М.'];
const routes = ['Алексей · Infinity', 'Олег · Infinity', 'Мария · Цифровая печать', 'Сергей · Phaeton', 'Денис · Наружная реклама'];
const storageKey = 'printirk.orders-demo.irk.v2';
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
  return list;
}

let localOnly = false;
function readSaved() {
  if (localOnly) return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (Array.isArray(data) && data.every(o => o && Array.isArray(o.positions))) return data;
    throw new Error();
  } catch {
    localOnly = true;
    get('pageCaption').textContent = 'Хранилище недоступно. Изменения сохранятся только до перезагрузки.';
    return null;
  }
}

let orders = readSaved();
let selectedId, editing, calculatorRequest, worker, person, archive;
function persist() {
  if (localOnly) return;
  try { localStorage.setItem(storageKey, JSON.stringify(orders)); }
  catch {
    localOnly = true;
    get('pageCaption').textContent = 'Хранилище недоступно. Изменения сохранятся только до перезагрузки.';
  }
}
function change(fn) {
  const run = () => { orders = readSaved() ?? orders; fn(); };
  if (navigator.locks) return navigator.locks.request(storageKey,run);
  run();
}

const findOrder = id => mine(orders,person).find(o => o.id === id);
const selected = () => findOrder(selectedId);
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
  location.hash = (isWorker ? 'worker' : 'manager') + '/' + index + (past ? '/archive' : '');
}
function choose() {
  const [,role,idx,past] = location.hash.match(/^#(worker|manager)\/(\d+)(\/archive)?$/) || [];
  worker = role === 'worker';
  const people = worker ? routes : managers;
  person = people[Number(idx)] || people[0];
  archive = !!past;
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  get('orderCard').replaceChildren();
  selectedId = null;
  get('person').innerHTML = options(people, person);
  get('avatar').textContent = person[0];
  get('managers').setAttribute('aria-pressed', !worker);
  get('workers').setAttribute('aria-pressed', worker);
  get('newOrder').hidden = worker || archive;
  get('pageTitle').textContent = worker ? 'Мои задания' : 'Мои заказы';
  get('search').value = '';
  get('search').placeholder = worker ? 'Номер, позиция или ТЗ' : 'Номер, клиент или позиция';
  get('statusFilter').hidden = archive;
  get('statusFilter').innerHTML = '<option value="">Все статусы</option>' +
    options(worker ? ['Передано','Делаю'] : ['Новый','В очереди','В работе','Готов','Выполнен','Не оплачено полностью','Нет подписи']);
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
  return '<tr data-id="'+esc(o.id)+'"><td>'+action(o.number,'open',o.id,'link')+'</td><td class="wrap"><strong>'+esc(o.client)+'</strong></td>'+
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

function render() {
  const rows = worker ? assigned(orders,person) : mine(orders,person).map(order=>({order}));
  const end = r => worker ? r.position.job.finishedAt : r.order.archivedAt;
  for (const id of ['current','archive']) {
    const past = id === 'archive';
    get(id).setAttribute('aria-pressed',past === archive);
    get(id).querySelector('span').textContent = rows.filter(r=>!!end(r)===past).length;
  }
  const q = get('search').value.trim().toLowerCase();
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
  if (get('details').open && selected()) renderCard(selected());
}
function renderPosition(order, position) {
  const job = position.job;
  const mockup = testLink(job?.mockup || position.mockup);
  const link = mockup ? ' · <a href="' + esc(mockup) + '" target="_blank" rel="noopener noreferrer">Макет</a>' : '';
  const spec = job?.spec || position.spec;
  return '<article class="position"><div class="row-head"><h3>' + esc(position.name) + '</h3><strong>' +
    money(position.amount) + '</strong></div><p class="muted">' + esc(position.quantity) + ' шт.' +
    (position.calculator ? ' · Расчёт ' + esc(position.calculator) : '') + '</p><p>' + esc(spec || 'ТЗ не заполнено') +
    '</p><div class="actions">' + (job
      ? pill(job.phase) + '<span class="state-line">' + esc(job.worker) + (job.finishedAt ? ' · ' + elapsed(job) : '') + link + '</span>'
      : order.completedAt ? '' : action('Передать в цех', 'send', position.id) + action('Изменить', 'edit-position', position.id) + link) +
    '</div></article>';
}

function renderCard(order) {
  const card = get('orderCard');
  if (!order) {
    card.innerHTML = '<p class="empty">Выберите заказ из списка.</p>';
    return;
  }
  const info = [['Офис',order.office], ['Менеджер',order.manager], ['Принят',displayDate(order.created)],
    ['Срок выдачи',displayDate(order.due)], ['Документы',order.signed ? 'Подписаны' : 'Нет подписи'], ['Получение',order.delivery]];
  if (order.contact) info.push(['Контакт',order.contact]);
  get('detailTitle').textContent = 'Заказ ' + order.number;
  if (order.archivedAt) info.push(['В архиве с',stamp(order.archivedAt)]);
  const sum = totalOf(order);
  card.innerHTML = '<div class="card-actions"><div><h2>' + esc(order.client) +
    '</h2></div><div class="actions">' + pill(orderState(order)) + (order.archivedAt ? '' : action('Изменить заказ', 'edit-order', order.id)) +
    (ready(order) && !order.completedAt ? finish(order) : '') + '</div></div><dl class="meta-grid">' +
    info.map(([label,value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
    '</dl>' + (order.notes ? '<p class="notes">' + esc(order.notes) + '</p>' : '') +
    '<div class="position-heading"><h2>Позиции (' + order.positions.length + ')</h2><div class="actions">' +
    (!order.completedAt ? action('+ Вручную', 'add-position', order.id) + action('Из калькулятора', 'calculate', order.id, 'primary') : '') +
    '</div></div>' + (order.positions.map(position => renderPosition(order, position)).join('') ||
      '<p class="empty">Позиции появятся здесь после добавления.</p>') +
    '<dl class="order-total"><div><dt>Сумма заказа</dt><dd>' + money(sum) + '</dd></div><div><dt>Оплата</dt><dd>' +
    money(order.paid) + ' ' + pill(paymentState(order)) + '</dd></div><div><dt>К оплате</dt><dd>' +
    money(Math.max(0, sum - order.paid)) + '</dd></div></dl>' + (order.archivedAt ? '' : '<div class="notes">' +
      '<label class="check">'+check(order)+' Документы подписаны</label>' +
      (ready(order) && !order.completedAt ? 'Нажмите «Выполнен» после выдачи заказа. ' : '') +
      (order.completedAt ? 'Для архива осталось — '+reason(order) : '') + '</div>');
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
function openEditor(mode, order, position) {
  editing = {mode, id:order?.id, positionId:position?.id};
  const titles = {'new-order':'Новый заказ', 'edit-order':'Изменить заказ',
    'add-position':'Новая позиция', 'edit-position':'Изменить позицию', send:'Передать позицию в цех'};
  get('editorTitle').textContent = titles[mode];
  get('editorSubmit').textContent = mode === 'send' ? 'Передать' : 'Сохранить';
  get('editorError').hidden = true;
  if (mode.endsWith('-order')) {
    get('editorFields').innerHTML = textField('client','Клиент',order?.client,'required maxlength="100"','full') +
      '<p class="full">Иркутск · '+esc(person)+'</p>' +
      textField('contact','Тестовый контакт',order?.contact,'maxlength="100"') +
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
  change(() => submitEdit(value));
});

function submitEdit(value) {
  let order = findOrder(editing.id);
  const position = findPosition(order, editing.positionId);
  if (order?.archivedAt) return editorError('Заказ уже в архиве.');
  let message = 'Изменения сохранены.';
  if (editing.mode.endsWith('-order')) {
    if (!value('client')) return editorError('Укажите клиента.');
    const paid = priceFromForm(value('paid'));
    if (paid === null) return editorError('Проверьте сумму оплаты.');
    if (editing.mode === 'new-order') {
      const created = dateIn(0);
      order = {id:uid(), number:nextNumber(orders,created), created, positions:[]};
      orders.unshift(order);
      for (const id of ['search','statusFilter']) get(id).value = '';
      message = 'Тестовый заказ создан.';
    }
    if (!order) return editorError('Заказ уже недоступен.');
    Object.assign(order, {client:value('client'), office:'Иркутск', manager:person, contact:value('contact'), due:value('due'),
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
  if (name==='open' || (!button && row)) {
    selectedId = id;
    if (!selected()) return;
    notify('');
    renderCard(selected());
    get('details').showModal();
    return;
  }
  if (archive) return;
  if (name==='complete') {
    return change(() => {
      const target = findOrder(id);
      if (target && complete(target)) saveOrder(target,'Заказ выполнен.');
      else render();
    });
  }
  const order = selected();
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
get('person').onchange = e => navigate(worker,e.target.selectedIndex,archive);
get('current').onclick = () => navigate(worker,get('person').selectedIndex);
get('archive').onclick = () => navigate(worker,get('person').selectedIndex,true);
get('newOrder').onclick = () => openEditor('new-order');
get('search').oninput = render;
get('statusFilter').onchange = render;
window.addEventListener('hashchange',choose);
window.addEventListener('storage',e => {
  if (e.key !== storageKey) return;
  const finished = new Set(orders?.flatMap(o => o.positions.filter(p=>p.job?.finishedAt).map(p=>p.id)));
  orders = readSaved() ?? orders;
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
  if (!orders) { orders = fixture(); persist(); }
  choose();
});

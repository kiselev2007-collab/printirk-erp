'use strict';

const offices = ['Иркутск', 'Ангарск', 'Шелехов', 'Усолье'];
const routes = ['Широкоформатка · Иркутск', 'Широкоформатка · Ангарск', 'Цифровая печать · Иркутск', 'Наружная реклама · Иркутск'];
const phases = ['Передано', 'Принято', 'Готово'];
const documentStates = ['Не оформлены', 'Подготовлены', 'Закрыты'];
const storageKey = 'printirk.orders-demo.v1';
const currency = new Intl.NumberFormat('ru-RU', {style:'currency', currency:'RUB', maximumFractionDigits:2});
const dateFormat = new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'short', year:'numeric'});
const get = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);
const uid = () => window.crypto.randomUUID();
const money = cents => currency.format(cents / 100);
const displayDate = value => value ? dateFormat.format(new Date(value.slice(0, 10) + 'T12:00:00')) : '—';

function dateIn(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function fixture() {
  const banner = {id:'p-41a', name:'Баннер 440 г · 3 × 2 м', quantity:1, amount:435000,
    spec:'Баннер 440 г, 240 dpi, 3000 × 2000 мм, 1 шт., люверсы через 300 мм'};
  const cards = {id:'p-41b', name:'Визитки 90 × 50 мм', quantity:100, amount:182000,
    spec:'Визитки 90 × 50 мм, 300 г, 4+4, 100 шт.'};
  const plate = {id:'p-42a', name:'Табличка из ПВХ', quantity:2, amount:320000,
    spec:'Табличка ПВХ 3 мм, УФ-печать, 300 × 400 мм, 2 шт.', job:{
      id:'ЗД-1042-01', route:routes[3], phase:'Принято', spec:'Табличка ПВХ 3 мм, УФ-печать, 300 × 400 мм, 2 шт.', mockup:''
    }};
  const posters = {id:'p-43a', name:'Постеры А2', quantity:8, amount:376000, spec:'Постер А2, 1440 dpi, 8 шт., резка в край',
    job:{id:'ЗД-1043-01', route:routes[1], phase:'Готово', spec:'Постер А2, 1440 dpi, 8 шт., резка в край', mockup:''}};
  return [
    {id:'demo-1041', number:1041, client:'Демо-клиент А', office:offices[0], manager:'Менеджер 1',
      created:dateIn(-1), due:dateIn(2), paid:300000, documents:'Не оформлены', delivery:'Самовывоз',
      notes:'Две позиции для проверки раздельной отправки.', positions:[banner, cards]},
    {id:'demo-1042', number:1042, client:'Демо-клиент Б', office:offices[0], manager:'Менеджер 2',
      created:dateIn(-2), due:dateIn(1), paid:320000, documents:'Подготовлены', delivery:'Доставка', notes:'', positions:[plate]},
    {id:'demo-1043', number:1043, client:'Демо-клиент В', office:offices[1], manager:'Менеджер 3',
      created:dateIn(-3), due:dateIn(0), paid:376000, documents:'Закрыты', delivery:'Самовывоз', notes:'', positions:[posters]},
    {id:'demo-1044', number:1044, client:'Демо-клиент Г', office:offices[2], manager:'Менеджер 4',
      created:dateIn(0), due:dateIn(4), paid:0, documents:'Не оформлены', delivery:'Самовывоз', notes:'', positions:[]},
    {id:'demo-1045', number:1045, client:'Демо-клиент Д', office:offices[3], manager:'Менеджер 5',
      created:dateIn(0), due:dateIn(5), paid:0, documents:'Не оформлены', delivery:'Доставка', notes:'', positions:[]}
  ];
}

function readSaved() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(parsed) && parsed.every(order => order && Array.isArray(order.positions))) return parsed;
  } catch { /* use a fresh demo if storage is unavailable */ }
  return null;
}

let orders = readSaved() ?? fixture();
let selectedId = orders[0]?.id;
let view = 'orders';
let editing = null;
let calculatorRequest = null;

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(orders));
  } catch {
    get('pageCaption').textContent = 'Данные доступны до закрытия страницы. Хранилище браузера недоступно.';
  }
}

const numberOf = order => 'ДЕМО-' + order.number;
const totalOf = order => order.positions.reduce((sum, position) => sum + position.amount, 0);
const findOrder = id => orders.find(order => order.id === id);
const selected = () => findOrder(selectedId);
const findPosition = (order, id) => order?.positions.find(position => position.id === id);

function orderState(order) {
  if (order.issued) return 'Выдан';
  if (order.positions.length && order.positions.every(position => position.job?.phase === 'Готово')) return 'Готов';
  return order.positions.some(position => position.job) ? 'В работе' : 'Новый';
}

function paymentState(order) {
  if (!order.paid) return 'Без оплаты';
  return order.paid >= totalOf(order) ? 'Оплачен' : 'Частично оплачен';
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
  get('feedback').textContent = text;
  get('feedback').hidden = !text;
}

function setView(next) {
  view = next;
  get('ordersView').hidden = next !== 'orders';
  get('productionView').hidden = next !== 'production';
  get('newOrder').hidden = next !== 'orders';
  get('pageTitle').textContent = next === 'orders' ? 'Текущие заказы' : 'Очередь цеха';
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === next) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  render();
}

function filteredOrders() {
  const query = get('search').value.trim().toLocaleLowerCase('ru');
  const office = get('officeFilter').value;
  const status = get('statusFilter').value;
  return orders.filter(order => (!office || office === order.office) && (!status || status === orderState(order))
    && (!query || [numberOf(order), order.client, order.manager, ...order.positions.map(p => p.name)]
      .join(' ').toLocaleLowerCase('ru').includes(query)));
}

function renderOrders() {
  const visible = filteredOrders();
  get('orderCount').textContent = visible.length + ' / ' + orders.length;
  get('orderList').innerHTML = visible.map(order => {
    const count = order.positions.length;
    return '<button class="order-row" type="button" data-action="select" data-id="' + esc(order.id) +
      '" aria-pressed="' + (order.id === selectedId) + '"><span class="row-head"><strong>' + numberOf(order) + '</strong>' +
      pill(orderState(order)) + '</span><span>' + esc(order.client) + '</span><span class="row-meta"><span>' +
      esc(order.office) + ' · ' + count + ' поз.</span><span>' + money(totalOf(order)) + '</span></span></button>';
  }).join('') || '<p class="empty">По этому фильтру заказов нет.</p>';
  renderCard(selected());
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
      ? pill(job.phase) + '<span class="state-line">' + esc(job.route) + ' · ' + esc(job.id) + link + '</span>'
      : order.issued ? '' : action('Передать в цех', 'send', position.id) + action('Изменить', 'edit-position', position.id) + link) +
    '</div></article>';
}

function renderCard(order) {
  const card = get('orderCard');
  if (!order) {
    card.innerHTML = '<p class="empty">Выберите заказ из списка.</p>';
    return;
  }
  const info = [['Офис',order.office], ['Менеджер',order.manager], ['Принят',displayDate(order.created)],
    ['Срок выдачи',displayDate(order.due)], ['Документы',order.documents], ['Получение',order.delivery]];
  if (order.contact) info.push(['Контакт',order.contact]);
  const ready = orderState(order) === 'Готов';
  const sum = totalOf(order);
  card.innerHTML = '<div class="card-actions"><div><p class="muted">' + numberOf(order) + '</p><h2>' + esc(order.client) +
    '</h2></div><div class="actions">' + pill(orderState(order)) + action('Изменить заказ', 'edit-order', order.id) +
    (ready ? action('Выдать заказ', 'issue', order.id, 'primary') : '') + '</div></div><dl class="meta-grid">' +
    info.map(([label,value]) => '<div><dt>' + label + '</dt><dd>' + esc(value) + '</dd></div>').join('') +
    '</dl>' + (order.notes ? '<p class="notes">' + esc(order.notes) + '</p>' : '') +
    '<div class="position-heading"><h2>Позиции (' + order.positions.length + ')</h2><div class="actions">' +
    (!order.issued ? action('+ Вручную', 'add-position', order.id) + action('Из калькулятора', 'calculate', order.id, 'primary') : '') +
    '</div></div>' + (order.positions.map(position => renderPosition(order, position)).join('') ||
      '<p class="empty">Позиции появятся здесь после добавления.</p>') +
    '<dl class="order-total"><div><dt>Сумма заказа</dt><dd>' + money(sum) + '</dd></div><div><dt>Оплата</dt><dd>' +
    money(order.paid) + ' ' + pill(paymentState(order)) + '</dd></div><div><dt>К оплате</dt><dd>' +
    money(Math.max(0, sum - order.paid)) + '</dd></div></dl>';
}

function renderQueue() {
  const route = get('routeFilter').value;
  const jobs = orders.flatMap(order => order.positions.filter(p => p.job && (!route || p.job.route === route))
    .map(position => ({order, position})));
  get('productionList').innerHTML = jobs.map(({order, position}) => {
    const job = position.job, next = phases[phases.indexOf(job.phase) + 1];
    const mockup = testLink(job.mockup);
    return '<article class="position"><div class="row-head"><h3>' + esc(position.name) + '</h3>' + pill(job.phase) +
      '</div><p class="muted">' + esc(job.id) + ' · ' + numberOf(order) + ' · ' + esc(job.route) + ' · ' +
      esc(position.quantity) + ' шт. · Срок ' + displayDate(order.due) + '</p><p>' + esc(job.spec) +
      '</p><div class="actions">' + (next ? action(next === 'Принято' ? 'Принять' : 'Отметить готовым', 'advance', job.id, 'primary') : '') +
      action('Открыть заказ', 'open-order', order.id) +
      (mockup ? '<a href="' + esc(mockup) + '" target="_blank" rel="noopener noreferrer">Открыть макет</a>' : '') + '</div></article>';
  }).join('') || '<p class="empty">По этому участку заданий пока нет.</p>';
}

function render() {
  renderOrders();
  renderQueue();
}

function save(message) {
  persist();
  render();
  notify(message);
}

function selectOrder(id, scroll = false) {
  if (!findOrder(id)) return;
  selectedId = id;
  setView('orders');
  if (scroll && window.matchMedia('(max-width: 720px)').matches) get('orderCard').scrollIntoView({block:'start'});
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
      selectField('office','Офис',offices,order?.office) +
      textField('manager','Менеджер',order?.manager,'required maxlength="80"') +
      textField('contact','Тестовый контакт',order?.contact,'maxlength="100"') +
      textField('due','Срок выдачи',order?.due || dateIn(2),'required type="date"') +
      textField('paid','Оплачено, ₽',(order?.paid || 0) / 100,'type="number" min="0" max="100000000" step=".01" required') +
      selectField('documents','Документы',documentStates,order?.documents) +
      selectField('delivery','Получение',['Самовывоз','Доставка','Доставка и монтаж'],order?.delivery) +
      textarea('notes','Комментарий',order?.notes);
  } else if (mode === 'send') {
    get('editorFields').innerHTML = '<p class="full"><strong>' + esc(position.name) + '</strong> · ' +
      esc(position.quantity) + ' шт. · ' + numberOf(order) + '</p>' +
      selectField('route','Участок',routes,'','<option value="">Выберите участок</option>') +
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
  orders = readSaved() ?? orders;
  let order = findOrder(editing.id);
  const position = findPosition(order, editing.positionId);
  let message = 'Изменения сохранены.';
  if (editing.mode.endsWith('-order')) {
    if (!value('client') || !value('manager')) return editorError('Укажите клиента и менеджера.');
    const paid = priceFromForm(value('paid'));
    if (paid === null) return editorError('Проверьте сумму оплаты.');
    if (editing.mode === 'new-order') {
      order = {id:uid(), number:Math.max(1040, ...orders.map(x => x.number)) + 1, created:dateIn(0), positions:[]};
      orders.unshift(order);
      for (const id of ['search','officeFilter','statusFilter']) get(id).value = '';
      message = 'Тестовый заказ создан.';
    }
    if (!order) return editorError('Заказ уже недоступен.');
    Object.assign(order, {client:value('client'), office:value('office'), manager:value('manager'), contact:value('contact'), due:value('due'),
      paid, documents:value('documents'), delivery:value('delivery'), notes:value('notes')});
  } else {
    if (!order || order.issued) return editorError('Заказ недоступен для изменений.');
    const mockup = testLink(value('mockup'));
    if (value('mockup') && !mockup) return editorError('Укажите ссылку на макет с http:// или https://.');
    if (editing.mode === 'send') {
      if (!position) return editorError('Позиция уже недоступна.');
      if (position.job) {
        get('editor').close();
        return save('Задание уже есть в очереди цеха.');
      }
      if (!routes.includes(value('route')) || !value('spec')) return editorError('Выберите участок и заполните ТЗ.');
      position.job = {id:'ЗД-' + order.number + '-' + String(order.positions.indexOf(position) + 1).padStart(2, '0'),
        route:value('route'), spec:value('spec'), mockup, phase:'Передано'};
      message = 'Позиция передана в тестовую очередь цеха.';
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
  save(message);
});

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
  orders = readSaved() ?? orders;
  const order = findOrder(request.orderId);
  if (!order || order.issued) return;
  const positions = [];
  for (const item of payload.positions) {
    if (!item || typeof item.name !== 'string' || !item.name.trim() || typeof item.spec !== 'string' ||
        !Number.isSafeInteger(item.amount) || item.amount < 0 || item.amount > 10000000000 ||
        !Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) return;
    positions.push({id:uid(), name:item.name.slice(0, 140), spec:item.spec.slice(0, 1600),
      quantity:item.quantity, amount:item.amount, calculator:payload.version});
  }
  order.positions.push(...positions);
  selectedId = order.id;
  calculatorRequest = null;
  get('calculatorDialog').close();
  save('Позиции из калькулятора добавлены: ' + positions.length + '.');
});

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  const {view:next, close, action:name, id} = button.dataset;
  if (next) return setView(next);
  if (close) return get(close).close();
  if (name === 'select' || name === 'open-order') return selectOrder(id, true);
  const order = selected();
  const position = findPosition(order, id);
  if (name === 'edit-order') return openEditor('edit-order', findOrder(id));
  if (name === 'add-position' && order && !order.issued) return openEditor('add-position', order);
  if (name === 'edit-position' && position && !position.job) return openEditor('edit-position', order, position);
  if (name === 'send' && position && !position.job) return openEditor('send', order, position);
  if (name === 'calculate' && order && !order.issued) return openCalculator(order);
  if (name === 'issue' || name === 'advance') {
    orders = readSaved() ?? orders;
    if (name === 'issue') {
      const target = findOrder(id);
      if (target && orderState(target) === 'Готов') {
        target.issued = true;
        save('Заказ отмечен выданным.');
      }
      return;
    }
    const job = orders.flatMap(item => item.positions).find(item => item.job?.id === id)?.job;
    const phase = job && phases[phases.indexOf(job.phase) + 1];
    if (phase) {
      job.phase = phase;
      save('Статус задания обновлён: ' + phase + '.');
    }
  }
});

get('officeFilter').insertAdjacentHTML('beforeend', options(offices));
get('routeFilter').insertAdjacentHTML('beforeend', options(routes));
get('newOrder').addEventListener('click', () => openEditor('new-order'));
get('search').addEventListener('input', renderOrders);
for (const id of ['officeFilter','statusFilter']) get(id).addEventListener('change', renderOrders);
get('routeFilter').addEventListener('change', renderQueue);
window.addEventListener('storage', event => {
  if (event.key !== storageKey) return;
  orders = readSaved() ?? fixture();
  if (!selected()) selectedId = orders[0]?.id;
  render();
});
render();

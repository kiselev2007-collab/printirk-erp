'use strict';

const IrkutskOrders = (() => {
  const day = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Irkutsk', year:'numeric', month:'2-digit', day:'2-digit'});
  const dateIn = (days, now = Date.now()) => day.format(now + days * 86400000);
  const totalOf = order => order.positions.reduce((sum,p) => sum + p.amount, 0);
  const paidInFull = order => totalOf(order) > 0 && order.paid >= totalOf(order);
  const ready = order => order.positions.length > 0 && order.positions.every(p => p.job?.phase === 'Готово');
  const mine = (orders, manager) => orders.filter(o => o.office === 'Иркутск' && o.manager === manager);
  const assigned = (orders, worker) => orders.filter(o => o.office === 'Иркутск')
    .flatMap(order => order.positions.filter(p => p.job?.worker === worker).map(position => ({order, position})));

  function nextNumber(orders, created) {
    const year = created.slice(0,4);
    const n = orders.reduce((last,order) => {
      if (order.office !== 'Иркутск' || !order.created.startsWith(year)) return last;
      return Math.max(last, Number(order.number.slice(2,-1)));
    }, 0);
    return year.slice(-2) + (n + 1) + 'I';
  }

  const offices = ['Иркутск','Ангарск','Шелехов','Усолье'];
  const workshops = ['Ангарский цех','Иркутский цех'];
  const points = [...offices,...workshops];
  const paymentMethods = ['Наличные','Терминал','По счёту','ЮKassa','Перевод'];
  const needsSignature = o => o.paymentMethod === 'По счёту';
  const destination = o => o.pickupOffice || o.office;
  const selfPickup = o => !o.delivery || o.delivery==='Самовывоз';
  const forPickup = o => offices.includes(o.office) && points.includes(o.pickupOffice) &&
    o.pickupOffice !== o.office && selfPickup(o);
  const issued = o => !!(o.completedAt || o.archivedAt);
  function canIssue(o,actor) {
    if (!o || !actor?.name || !offices.includes(o.office) || issued(o)) return false;
    if (actor.role==='admin') return forPickup(o) && workshops.includes(actor.point) && destination(o)===actor.point;
    if (actor.role!=='manager' || !offices.includes(actor.point)) return false;
    if (!selfPickup(o)) return o.office===actor.point && o.manager===actor.name && destination(o)===actor.point;
    return destination(o)===actor.point;
  }

  function canChangePoint(o,actor) {
    return !!o && selfPickup(o) && !issued(o) && actor?.role==='manager' && !!actor.name &&
      o.office===actor.point && offices.includes(o.office) && actor.name===o.manager;
  }
  function changePoint(o,actor,point) {
    if (!canChangePoint(o,actor) || !points.includes(point)) return false;
    if (point===o.office) delete o.pickupOffice;
    else o.pickupOffice=point;
    return true;
  }

  // Managers share the original order. A workshop only sees its own collection point.
  function inRegister(o,actor) {
    if (!actor?.name || !offices.includes(o.office)) return false;
    if (actor.role==='manager') return offices.includes(actor.point);
    return actor.role==='admin' && workshops.includes(actor.point) &&
      forPickup(o) && destination(o)===actor.point;
  }

  function orderQuery(value) {
    const query=normalize(value).replace(/^№\s*/,'');
    const number=query.match(/^(\d+)[\s-]*([аaиiшsyуu])?$/);
    if (!number) return query;
    const code=number[2]||'';
    return number[1]+({а:'a',и:'i',s:'ш',u:'у',y:'у'}[code]||code);
  }
  function matchesOrder(o,query) {
    const q=orderQuery(query);
    if (!q) return true;
    const number=orderQuery(o.number);
    if (/^\d+\D$/.test(q)) return number===q;
    if (/^\d+$/.test(q)) return number.includes(q);
    return normalize([o.client,o.office,o.delivery,destination(o),o.manager,o.issuedBy,o.issuedOffice,
      ...o.positions.map(p=>p.name)].join(' ')).includes(q);
  }

  function missing(order) {
    const reasons = [];
    if (!ready(order)) reasons.push('Изготовление не завершено');
    if (!order.completedAt) reasons.push('Подтвердите выдачу');
    if (!totalOf(order)) reasons.push('Укажите стоимость');
    else if (!paidInFull(order)) reasons.push('Остаток к оплате');
    if (!paymentMethods.includes(order.paymentMethod)) reasons.push('Укажите способ оплаты');
    if (needsSignature(order) && !order.signed) reasons.push('Нет подписи');
    return reasons;
  }

  function closeOrder(order, now = Date.now()) {
    if (!order.archivedAt && !missing(order).length) order.archivedAt = now;
    return !!order.archivedAt;
  }

  // An issue is one event on the original order. Financial closure can happen later.
  function confirmPickup(order,actor,method,signed=false,now=Date.now()) {
    if (!canIssue(order,actor) || !ready(order) || !paymentMethods.includes(method)) return false;
    const own=order.manager===actor.name && order.office===actor.point;
    if (!own && paymentMethods.includes(order.paymentMethod) && order.paymentMethod!==method) return false;
    if (!own && needsSignature(order) && order.signed && !signed) return false;
    order.paymentMethod=method;
    order.signed=needsSignature(order) && !!signed;
    order.issuedBy=actor.name;
    order.issuedOffice=actor.point;
    order.issuedRole=actor.role;
    order.completedAt=now;
    closeOrder(order,now);
    return true;
  }

  function complete(order, now = Date.now()) {
    // Local orders only. Remote orders must be issued by the employee at the destination.
    if (destination(order)!==order.office) return false;
    return confirmPickup(order,{point:order.office,role:'manager',name:order.manager},
      order.paymentMethod,order.signed,now);
  }

  function advance(job, worker, phase, now = Date.now()) {
    if (!job || job.worker !== worker || job.phase !== phase) return false;
    if (phase === 'Передано') {
      job.startedAt = now;
      job.phase = 'Делаю';
    } else if (phase === 'Делаю' && now >= job.startedAt) {
      job.finishedAt = now;
      job.phase = 'Готово';
    } else return false;
    return true;
  }

  function elapsed(job, now = Date.now()) {
    if (job.startedAt == null) return '—';
    const seconds = Math.max(0, Math.floor(((job.finishedAt ?? now) - job.startedAt) / 1000));
    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(v => String(v).padStart(2,'0')).join(':');
  }

  const normalize = value => String(value || '').trim().replace(/\s+/g,' ').toLowerCase();
  function phoneDigits(value) {
    const digits = String(value || '').replace(/\D/g,'');
    if (digits.length === 10) return '7' + digits;
    return digits.replace(/^8(?=\d{10}$)/,'7');
  }

  // Preserve v2 order IDs, the original contact and price. Only match known equal identities.
  function importClients(orders, makeId) {
    const clients = [], identities = new Map();
    for (const o of [...orders].sort((a,b)=>a.created.localeCompare(b.created))) {
      if (o.office !== 'Иркутск') continue;
      const contact = (o.contact || '').trim();
      const phone = /^[- +()\d]+$/.test(contact) && /^7\d{10}$/.test(phoneDigits(contact)) ? phoneDigits(contact) : '';
      const email = /^[^\s@]+@[^\s@]+$/.test(contact) ? contact : '';
      const key = JSON.stringify([normalize(o.client),phone || normalize(contact)]);
      if (!identities.has(key)) {
        const client = {id:makeId(),name:o.client,owner:o.manager,phone,email,
          contact:phone || email ? '' : contact,created:o.created};
        identities.set(key,client);
        clients.push(client);
      }
      o.clientId = identities.get(key).id;
      o.credited = o.manager;
    }
    return clients;
  }

  function matchesClient(c,query) {
    const q = normalize(query);
    const digits = q.replace(/\D/g,'');
    return [c.name,c.contact,c.phone,c.email].some(v=>normalize(v).includes(q)) ||
      (!!digits && /^[+() \d-]+$/.test(q) && !!c.phone && c.phone.includes(phoneDigits(q)));
  }

  function setAssignment(order,client,manager,mode) {
    if (order.archivedAt || order.completedAt || !manager || !client || client.id!==order.clientId) return false;
    if (manager === client.owner) mode='owner';
    else if (!['transfer','cover'].includes(mode)) return false;
    order.manager=manager;
    order.assignment=mode;
    order.credited=mode==='cover' ? client.owner : manager;
    return true;
  }

  function groupByClient(orders) {
    const grouped=new Map();
    for (const order of orders) {
      if (order.office!=='Иркутск' || !order.clientId) continue;
      if (!grouped.has(order.clientId)) grouped.set(order.clientId,[]);
      grouped.get(order.clientId).push(order);
    }
    return grouped;
  }

  // Date-only values are already Irkutsk dates. Do not use the user's local midnight.
  const days = (from,to) => (Date.parse(to)-Date.parse(from))/86400000;
  // Search needs only the latest order and headline totals, not a chart per client.
  function clientSummary(history=[], today=dateIn(0)) {
    let count=0, sum=0, latest;
    for (const o of history) {
      if (!o.positions.length) continue;
      count++;
      sum+=totalOf(o);
      if (!latest || o.created>latest) latest=o.created;
    }
    return {count,sum,latest,since:count ? days(latest,today) : null};
  }

  function clientStats(history=[], today=dateIn(0)) {
    const byDate = [...history].sort((a,b)=>b.created.localeCompare(a.created) ||
      Number(b.number.slice(2,-1))-Number(a.number.slice(2,-1)));
    const booked=byDate.filter(o=>o.positions.length);
    const {count,latest,sum,since}=clientSummary(booked,today);
    const paid=booked.reduce((v,o)=>v+o.paid,0);
    const interval=count>1 ? days(booked[count-1].created,latest)/(count-1) : null;
    const credits=new Map();
    const months=Array.from({length:6},(_,i)=>{
      const d=new Date(today.slice(0,7)+'-01T00:00:00Z');
      d.setUTCMonth(d.getUTCMonth()+i-5);
      return {key:d.toISOString().slice(0,7),amount:0,count:0};
    });
    for (const o of booked) {
      const amount=totalOf(o);
      const month=months.find(m=>m.key===o.created.slice(0,7));
      if (month) { month.amount+=amount; month.count++; }
      const name=o.credited || o.manager;
      credits.set(name,(credits.get(name)||0)+amount);
    }
    return {byDate,count,latest,sum,paid,interval,since,months,credits,average:count ? Math.round(sum/count) : 0};
  }

  return {offices,workshops,points,paymentMethods,needsSignature,destination,canIssue,canChangePoint,changePoint,inRegister,issued,selfPickup,orderQuery,matchesOrder,
    forPickup,confirmPickup,normalize,phoneDigits,importClients,matchesClient,setAssignment,groupByClient,clientSummary,clientStats,dateIn, totalOf, paidInFull, ready, mine, assigned, nextNumber, missing, closeOrder, complete, advance, elapsed};
})();
if (typeof module !== 'undefined') module.exports = IrkutskOrders;

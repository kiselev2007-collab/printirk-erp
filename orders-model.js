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

  function missing(order) {
    const reasons = [];
    if (!ready(order)) reasons.push('Изготовление не завершено');
    if (!order.completedAt) reasons.push('Подтвердите выдачу');
    if (!totalOf(order)) reasons.push('Укажите стоимость');
    else if (!paidInFull(order)) reasons.push('Остаток к оплате');
    if (!order.signed) reasons.push('Нет подписи');
    return reasons;
  }

  function closeOrder(order, now = Date.now()) {
    if (!order.archivedAt && !missing(order).length) order.archivedAt = now;
    return !!order.archivedAt;
  }

  function complete(order, now = Date.now()) {
    if (!ready(order) || order.completedAt) return false;
    order.completedAt = now;
    closeOrder(order,now);
    return true;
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
  return {dateIn, totalOf, paidInFull, ready, mine, assigned, nextNumber, missing, closeOrder, complete, advance, elapsed};
})();
if (typeof module !== 'undefined') module.exports = IrkutskOrders;

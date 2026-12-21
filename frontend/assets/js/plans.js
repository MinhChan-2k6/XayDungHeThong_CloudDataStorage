/** Public plan list and authenticated upgrade flow; price/quota are never hardcoded. */
(() => {
  'use strict';
  const app = window.CloudDS, ui = app.ui;
  const $ = selector => document.querySelector(selector);
  let pending = null;
  let submitting = false;
  const checkoutUrl = id => 'checkout.html?order_id=' + encodeURIComponent(id);

  function showPending(order) {
    const panel = $('#pending-order');
    panel.hidden = !order;
    if (!order) return;
    const text = ui.el('div');
    text.append(ui.el('h2', '', 'Đơn đang mở · ' + order.plan_name),
      ui.el('p', '', order.payment_state === 'not_started'
        ? 'Bạn có thể tiếp tục thanh toán hoặc đổi gói trên cùng đơn này.'
        : 'Bạn đã mở phiên VNPay. Kiểm tra đơn hiện tại trước khi mua gói khác.'));
    const link = ui.el('a', 'btn btn-brand', 'Xem đơn hàng');
    link.href = checkoutUrl(order.id);
    const actions = ui.el('div','billing-actions');
    actions.append(link);
    app.billingUI.addCancel(actions, order, () => location.reload());
    panel.replaceChildren(text, actions);
  }

  function planButton(plan, currentCode) {
    const same = pending?.plan_id === plan.id;
    const current = currentCode === plan.code;
    const free = plan.code === 'free';
    const locked = pending && pending.payment_state !== 'not_started';
    let label = 'Chọn gói';
    if (same) label = 'Tiếp tục đơn hàng';
    else if (current) label = 'Đang sử dụng';
    else if (free) label = 'Gói mặc định';
    else if (locked) label = 'Đã có đơn đang mở';
    else if (pending) label = 'Đổi sang gói này';

    const button = ui.el('button', 'btn btn-brand mt-3 w-100', label);
    button.type = 'button';
    button.disabled = !same && Boolean(current || free || locked);
    button.addEventListener('click', async () => {
      if (button.disabled || submitting) return;
      if (same) { location.href = checkoutUrl(pending.id); return; }
      const question = pending
        ? 'Đổi đơn đang mở từ ' + pending.plan_name + ' sang ' + plan.name + '?'
        : 'Tạo đơn hàng nâng cấp lên gói ' + plan.name + '?';
      if (!confirm(question)) return;
      submitting = button.disabled = true;
      button.textContent = 'Đang xử lý…';
      try {
        const body = {plan_id: plan.id};
        const order = pending
          ? await app.api.patch('/billing/orders/' + encodeURIComponent(pending.id), body)
          : await app.api.post('/billing/orders', body);
        if (!order?.id) throw new Error('Chưa nhận được mã đơn hàng.');
        location.href = checkoutUrl(order.id);
      } catch (error) {
        if (error.status === 409) {
          await loadPage();
          ui.notice(ui.errorMessage(error), 'warning', '#plan-message');
        } else ui.notice(ui.errorMessage(error), 'danger', '#plan-message');
        submitting = button.disabled = false;
        button.textContent = label;
      }
    });
    return button;
  }

  function makePlan(plan, currentCode, inDashboard) {
    const col = ui.el('div', inDashboard ? 'col-md-4' : 'col-lg-4 col-md-6');
    const card = ui.el('article', `plan-card${plan.code==='basic'?' featured':''} h-100`);
    const label = ui.el('div','plan-label'); label.append(ui.el('h3','plan-name',plan.name || plan.code),ui.el('span','plan-tag',plan.code === 'free' ? 'MIỄN PHÍ' : 'LƯU TRỮ ĐÁM MÂY'));
    card.append(label, ui.el('p','plan-description','Dữ liệu được bảo vệ trong không gian riêng của tài khoản.'));
    const cap = ui.el('div','plan-capacity'); cap.append(ui.el('strong','',ui.fmtBytes(plan.quota_bytes))); card.append(cap);
    const price = ui.el('div','plan-price',ui.fmtPrice(plan.price_vnd)); price.append(ui.el('span','price-period',plan.price_vnd===0 ? ' / miễn phí' : plan.duration_days ? ` / ${plan.duration_days} ngày` : '')); card.append(price);
    const divider=ui.el('div','plan-divider'); card.append(divider);
    const items=ui.el('ul','check-list'); ['Tải tệp lên và tải xuống','Thư mục cá nhân','Theo dõi dung lượng sử dụng'].forEach(value=>{const li=ui.el('li'); li.append(ui.el('span','text-success','✓'),ui.el('span','',value)); items.append(li);}); card.append(items);
    if (inDashboard) {
      card.append(planButton(plan, currentCode));
    } else {
      const link = ui.el('a','btn btn-brand mt-3 w-100',plan.code==='free'?'Tạo tài khoản miễn phí':'Xem gói dịch vụ');
      link.href = plan.code==='free' ? 'pages/register.html' : 'pages/plans.html'; card.append(link);
    }
    col.append(card); return col;
  }
  async function loadHome() {
    const root = $('#home-plans'); if (!root) return;
    try {
      const list = await app.api.get('/plans');
      if (!Array.isArray(list)) throw new Error('Danh sách gói từ API không hợp lệ.');
      root.replaceChildren(...list.filter(p=>p.is_active!==false).map(p=>makePlan(p,null,false)));
      if (!root.childElementCount) root.append(ui.el('p','content-muted','Chưa có gói lưu trữ nào đang được mở bán.'));
    } catch(error) {
      root.replaceChildren(ui.el('p','content-error','Không tải được gói dịch vụ. Hãy tải lại trang.'));
    }
  }
  async function loadPage() {
    if (document.body.dataset.page!=='plans') return;
    const user = await ui.initWorkspace(); if (!user) return;
    let code = null;
    try {
      const [subscription, order] = await Promise.all([
        app.api.get('/billing/subscription'), app.api.get('/billing/orders/pending')
      ]);
      pending = order;
      showPending(pending);
      code=subscription.plan?.code || subscription.plan_code;
      $('#current-plan').querySelector('p').textContent=`${subscription.plan?.name || code || '—'} · ${ui.fmtBytes(subscription.used_bytes)} / ${ui.fmtBytes(subscription.quota_bytes)} · ${subscription.expires_at ? 'Hết hạn '+ui.fmtDate(subscription.expires_at):'Không giới hạn thời hạn'}`;
    } catch(error) {
      ui.notice(ui.errorMessage(error),'danger','#plan-message');
      $('#plan-grid').replaceChildren(ui.el('p','content-muted','Hãy tải lại trang để kiểm tra đơn đang mở.'));
      return;
    }
    try {
      const list = await app.api.get('/plans');
      if (!Array.isArray(list)) throw new Error('API không trả mảng gói.');
      $('#plan-grid').replaceChildren(...list.filter(p=>p.is_active!==false).map(p=>makePlan(p,code,true)));
      if (!$('#plan-grid').childElementCount) $('#plan-grid').append(ui.el('p','content-muted','Chưa có gói dịch vụ.'));
    } catch(error) { ui.notice(ui.errorMessage(error),'danger','#plan-message'); $('#plan-grid').replaceChildren(); }
  }
  loadHome(); loadPage();
  if (document.body.dataset.page === 'plans') {
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  }
})();

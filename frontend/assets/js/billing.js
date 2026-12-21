/** Shared order labels, receipt dialog and billing history. */
(() => {
  'use strict';
  const {api, ui} = window.CloudDS;
  const {$, el, fmtPrice, fmtDate, fmtBytes} = ui;
  const states = {
    not_started: ['Chưa thanh toán', 'Đơn đã tạo. Bạn có thể tiếp tục thanh toán qua VNPay.', 'Thanh toán'],
    waiting: ['Đang chờ xác nhận', 'Đã mở phiên VNPay. Nếu đã trả tiền, hãy chờ xác nhận và không thanh toán lần nữa.', 'Mở lại phiên VNPay'],
    failed: ['Thanh toán thất bại', 'Lần thanh toán gần nhất không thành công. Bạn có thể thử lại trên cùng đơn hàng.', 'Thử lại'],
    unconfirmed: ['Chưa nhận được xác nhận', 'Phiên VNPay đã hết hạn. Nếu đã bị trừ tiền, hãy liên hệ quản trị viên để đối soát trước khi thanh toán lại.', 'Xem cách xử lý'],
    paid: ['Đã thanh toán', 'Thanh toán thành công. Gói dịch vụ đã được cập nhật.'],
    archived: ['Đã lưu trữ', 'Đơn cũ đã được lưu vào lịch sử và không thể thanh toán thêm.'],
    cancelled: ['Đã hủy', 'Đơn này đã bị hủy. Bạn có thể chọn gói khác.']
  };
  function describe(order) {
    const state = order.payment_state || order.status;
    const [label, hint, action] = states[state] || ['Chưa rõ trạng thái', 'Hãy kiểm tra lại trạng thái đơn hàng.'];
    return {state, label, hint, action: order.status === 'pending' ? action : null};
  }
  function line(label, value) {
    const row = el('div', 'checkout-line');
    row.append(el('span', '', label), el('strong', '', value || '—'));
    return row;
  }
  function link(text, href, primary = false) {
    const a = el('a', 'btn ' + (primary ? 'btn-brand' : 'btn-light-outline'), text);
    a.href = href;
    return a;
  }
  function receiptButton(id) {
    const button = el('button', 'btn btn-brand', 'Xem biên nhận');
    button.type = 'button';
    button.onclick = async () => {
      button.disabled = true;
      const dialog = el('dialog', 'receipt-dialog');
      dialog.setAttribute('aria-label', 'Biên nhận CloudDS');
      const body = el('div', '', 'Đang tải biên nhận…');
      const close = el('button', 'btn btn-light-outline', 'Đóng');
      close.type = 'button';
      close.onclick = () => dialog.close();
      dialog.onclose = () => { dialog.remove(); button.disabled = false; button.focus(); };
      dialog.append(el('h2', '', 'Biên nhận CloudDS'), body, close);
      document.body.append(dialog);
      dialog.showModal();
      try {
        const invoice = await api.billing.invoice(id);
        body.replaceChildren(line('Số biên nhận', invoice.invoice_no), line('Mã đơn', invoice.order_code),
          line('Gói dịch vụ', invoice.plan_name), line('Số tiền', fmtPrice(invoice.amount_vnd)),
          line('Ngày lập', fmtDate(invoice.issued_at)),
          line('Trạng thái', invoice.status === 'issued' ? 'Đã phát hành' : invoice.status));
      } catch (error) {
        body.replaceChildren(el('p', 'content-error', ui.errorMessage(error)));
      }
    };
    return button;
  }
  function addCancel(actions, order, done) {
    if (order.status !== 'pending' || order.invoice_id || order.paid_at) return;
    const button = el('button', 'btn btn-light-outline text-danger', 'Hủy thanh toán');
    button.type = 'button';
    if (order.payment_state === 'waiting') {
      button.textContent = 'Khi nào có thể hủy?';
      button.className = 'btn btn-light-outline';
      button.onclick = () => window.alert('Phiên VNPay còn hiệu lực tối đa 15 phút. Nếu chưa trả tiền, hãy hủy trên VNPay hoặc đợi hết phiên rồi kiểm tra lại trạng thái đơn.');
    } else {
      button.onclick = async () => {
        const warning = order.payment_state === 'unconfirmed'
          ? 'Chỉ hủy nếu bạn chưa bị trừ tiền. Nếu VNPay xác nhận đã thu tiền sau đó, hệ thống vẫn ghi nhận giao dịch. ' : '';
        if (button.disabled || !confirm(warning+'Hủy đơn '+order.order_code+' cho gói '+order.plan_name+'?')) return;
        const pay = $('#pay-button');
        if (pay?.disabled) return;
        button.disabled = true;
        if (pay) pay.disabled = true;
        button.textContent = 'Đang hủy…';
        try {
          await api.post('/billing/orders/'+encodeURIComponent(order.id)+'/cancel', {});
          ui.toast('Đã hủy đơn hàng.');
          await done();
        } catch (error) {
          button.disabled = false;
          button.textContent = 'Hủy thanh toán';
          if (pay) pay.disabled = false;
          ui.notice(ui.errorMessage(error));
          if (error.status === 409) await done();
        }
      };
    }
    actions.append(button);
  }
  window.CloudDS.billingUI = {describe, line, link, receiptButton, addCancel};
  if (document.body.dataset.page !== 'billing') return;

  function entry(item, kind) {
    const invoice = kind === 'invoices';
    const info = invoice ? {state:'issued', label:'Đã phát hành'} : describe(item);
    const wrap = el('article', 'billing-entry');
    const head = el('div', 'billing-head');
    head.append(el('strong', '', item.plan_name), el('span', 'status-pill status-' + info.state, info.label));
    const actions = el('div', 'billing-actions');
    const orderId = encodeURIComponent(invoice ? item.order_id : item.id);
    if (invoice) {
      actions.append(receiptButton(item.id));
    } else if (item.invoice_id) {
      actions.append(receiptButton(item.invoice_id));
    } else if (info.action) {
      actions.append(link(info.action, 'checkout.html?order_id=' + orderId, true));
    }
    actions.append(link(invoice ? 'Xem đơn hàng' : 'Xem trạng thái', 'payment-result.html?order_id=' + orderId));
    if (!invoice) addCancel(actions, item, () => loadList('orders'));
    wrap.append(head, el('p', '', fmtPrice(item.amount_vnd) + ' · ' + fmtDate(item.issued_at || item.created_at)),
      el('p', 'billing-code', invoice ? item.invoice_no : item.order_code), actions);
    return wrap;
  }
  const pages = {orders:1, invoices:1};
  async function loadList(kind, page = pages[kind]) {
    const root = $('#' + kind + '-list');
    const pager = $('#' + kind + '-pager');
    const prev = $('[data-pager="' + kind + '-prev"]');
    const next = $('[data-pager="' + kind + '-next"]');
    prev.disabled = next.disabled = true;
    root.setAttribute('aria-busy', 'true');
    root.replaceChildren(el('p', 'content-muted', 'Đang tải…'));
    try {
      const {data, meta} = await api.page('/billing/' + kind + '?' + api.qs({page, page_size:10}));
      const count = Math.max(1, Math.ceil(meta.total / 10));
      if (page > count) return await loadList(kind, count);
      pages[kind] = page;
      root.replaceChildren(...data.map(item => entry(item, kind)));
      if (!data.length) {
        if (kind === 'orders') root.append(el('p','content-muted','Chưa có đơn hàng.'), link('Chọn gói dịch vụ','plans.html'));
        else root.append(el('p','content-muted','Biên nhận sẽ xuất hiện sau khi VNPay xác nhận thanh toán thành công.'));
      }
      pager.hidden = count <= 1;
      $('#' + kind + '-page').textContent = 'Trang ' + page + ' / ' + count;
      prev.disabled = page <= 1;
      next.disabled = page >= count;
    } catch (error) {
      pager.hidden = true;
      const retry = el('button', 'btn btn-light-outline', 'Thử lại');
      retry.onclick = () => loadList(kind, page);
      root.replaceChildren(el('p', 'content-error', ui.errorMessage(error)), retry);
    } finally {
      root.removeAttribute('aria-busy');
    }
  }
  async function loadSubscription() {
    const text = $('#billing-subscription p');
    try {
      const s = await api.billing.subscription();
      text.textContent = [s.plan.name, fmtBytes(s.used_bytes) + ' / ' + fmtBytes(s.quota_bytes),
        s.expires_at ? 'Hết hạn ' + fmtDate(s.expires_at) : 'Không giới hạn thời hạn'].join(' · ');
      ui.updateQuota(s, s.plan.name);
    } catch (error) { text.textContent = ui.errorMessage(error); }
  }
  async function refresh() {
    const button = $('#reload-billing');
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = 'Đang tải…';
    await Promise.all([loadSubscription(), loadList('orders'), loadList('invoices')]);
    button.textContent = 'Làm mới';
    button.disabled = false;
    $('#billing-updated').textContent = 'Đã kiểm tra lúc ' + new Date().toLocaleTimeString('vi-VN');
  }
  (async () => {
    if (!await ui.initWorkspace()) return;
    document.querySelectorAll('[data-pager]').forEach(button => {
      button.onclick = () => {
        const [kind, dir] = button.dataset.pager.split('-');
        loadList(kind, pages[kind] + (dir === 'next' ? 1 : -1));
      };
    });
    $('#reload-billing').onclick = refresh;
    await refresh();
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  })();
})();

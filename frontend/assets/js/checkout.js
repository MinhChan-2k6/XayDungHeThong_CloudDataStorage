/** Only the owner's stored order determines the outcome. */
(() => {
  'use strict';
  const {api, ui, billingUI} = window.CloudDS;
  const {$, el, fmtPrice, fmtDate, errorMessage} = ui;
  const {describe, line, link, receiptButton} = billingUI;
  const orderId = new URLSearchParams(location.search).get('order_id');
  const resultPage = document.body.dataset.page === 'payment-result';
  const historyLink = () => link('Lịch sử thanh toán', 'billing.html');
  const resultUrl = 'payment-result.html?order_id=' + encodeURIComponent(orderId);
  function details(order) {
    const rows = [line('Gói dịch vụ', order.plan_name), line('Số tiền', fmtPrice(order.amount_vnd)),
      line('Mã đơn hàng', order.order_code), line('Ngày tạo', fmtDate(order.created_at))];
    if (order.paid_at) rows.push(line('Ngày thanh toán', fmtDate(order.paid_at)));
    return rows;
  }
  // Validate the destination without modifying the signed query or displaying it in errors.
  function checkoutUrl(raw) {
    let url;
    try { url = new URL(raw); }
    catch { throw new Error('[VNP01] Máy chủ chưa trả về đường dẫn thanh toán hợp lệ.'); }
    const sandboxOrigins = ['https://sandbox.vnpaytest.vn', 'https://sandbox.vnpayment.vn'];
    if (!sandboxOrigins.includes(url.origin) || url.username || url.password) {
      throw new Error('[VNP02] Hãy kiểm tra giao thức HTTPS và tên miền Sandbox trong CLOUDDS_VNPAY_PAYMENT_URL.');
    }
    if (url.pathname !== '/paymentv2/vpcpay.html' || url.hash) {
      throw new Error('[VNP03] Đường dẫn cổng thanh toán phải kết thúc bằng /paymentv2/vpcpay.html trước dấu hỏi.');
    }
    if (!url.searchParams.get('vnp_TxnRef')) {
      throw new Error('[VNP04] Đường dẫn thiếu mã giao dịch vnp_TxnRef. Kiểm tra backend CloudDS.');
    }
    if (!url.searchParams.get('vnp_SecureHash')) {
      throw new Error('[VNP05] Đường dẫn thiếu chữ ký vnp_SecureHash. Kiểm tra backend CloudDS.');
    }
    return url;
  }
  async function checkout() {
    const pay = $('#pay-button');
    const summary = $('#checkout-summary');
    const actions = $('#checkout-actions');
    actions.replaceChildren(historyLink());
    try {
      const order = await api.billing.order(orderId);
      const info = describe(order);
      summary.replaceChildren(...details(order), line('Trạng thái', info.label), el('p','payment-hint', info.hint));
      if (order.invoice_id) actions.prepend(receiptButton(order.invoice_id));
      if (!info.action) return;
      pay.disabled = false;
      const original = info.state === 'waiting' ? 'Mở lại phiên VNPay' : 'Thanh toán bằng VNPay Sandbox';
      pay.textContent = original;
      actions.prepend(pay, link('Xem trạng thái', resultUrl));
      billingUI.addCancel(actions, order, () => location.replace(resultUrl));
      pay.onclick = async () => {
        if (pay.disabled) return;
        if (info.state === 'unconfirmed' &&
            !confirm('Chỉ tạo phiên mới nếu bạn đã kiểm tra và chưa bị trừ tiền. Bạn muốn tiếp tục?')) return;
        ui.notice('', 'danger', '#checkout-error');
        pay.disabled = true;
        pay.textContent = 'Đang kết nối VNPay…';
        try {
          const response = await api.billing.checkout({order_id:order.id, plan_id:order.plan_id, amount_vnd:order.amount_vnd});
          const url = checkoutUrl(response?.checkout_url);
          location.assign(url.href);
        } catch (error) {
          if (error.code === 'ORDER_CHANGED') { location.reload(); return; }
          if (error.status === 409) { location.replace(resultUrl); return; }
          ui.notice(errorMessage(error), 'danger', '#checkout-error');
          pay.disabled = false;
          pay.textContent = original;
        }
      };
    } catch (error) {
      summary.replaceChildren(el('p','content-error',errorMessage(error)));
      actions.prepend(link('Thử lại', location.href));
    }
  }
  let timer, checking = false, remaining = 6;
  async function refresh(manual = false) {
    if (checking) return;
    checking = true;
    clearTimeout(timer);
    const root = $('#payment-result-status');
    const actions = $('#result-actions');
    const button = $('#refresh-order');
    const note = $('#result-updated');
    button.disabled = true;
    button.textContent = 'Đang kiểm tra…';
    note.textContent = 'Đang lấy trạng thái mới nhất…';
    try {
      const order = await api.billing.order(orderId);
      const info = describe(order);
      root.replaceChildren(el('h2', '', info.label), el('p', 'payment-hint', info.hint), ...details(order));
      actions.replaceChildren();
      if (order.invoice_id) actions.append(receiptButton(order.invoice_id));
      if (info.action) actions.append(link(info.action, 'checkout.html?order_id=' + encodeURIComponent(order.id), true));
      actions.append(historyLink());
      billingUI.addCancel(actions, order, () => location.reload());
      const time = new Date().toLocaleTimeString('vi-VN');
      note.textContent = 'Đã kiểm tra lúc ' + time + ' · ' + info.label;
      if (manual) ui.toast('Đã kiểm tra lúc ' + time + '. ' + info.label + '.');
      if (info.state === 'paid') ui.refreshQuota().catch(() => {});
      if (info.state === 'waiting' && remaining > 0) {
        remaining--;
        note.textContent += '. Tự kiểm tra lại sau 5 giây.';
        timer = setTimeout(() => refresh(), 5000);
      }
    } catch (error) {
      root.replaceChildren(el('h2', '', 'Chưa thể kiểm tra đơn hàng'), el('p','content-error',errorMessage(error)));
      actions.replaceChildren(historyLink());
      note.textContent = 'Hãy thử lại hoặc mở lịch sử thanh toán.';
    } finally {
      button.disabled = false;
      button.textContent = 'Kiểm tra lại trạng thái';
      checking = false;
    }
  }
  (async () => {
    if (!await ui.initWorkspace()) return;
    if (!orderId) {
      const root = $(resultPage ? '#payment-result-status' : '#checkout-summary');
      root.replaceChildren(el('h2', '', 'Không xác định được đơn hàng'),
        el('p', '', 'Mở lịch sử thanh toán và chọn đơn hàng cần kiểm tra.'));
      $(resultPage ? '#result-actions' : '#checkout-actions').replaceChildren(historyLink());
      if (resultPage) $('#refresh-order').hidden = true;
      return;
    }
    if (resultPage) {
      $('#refresh-order').onclick = () => refresh(true);
      await refresh();
    } else await checkout();
    window.addEventListener('pagehide', () => clearTimeout(timer));
    window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  })();
})();

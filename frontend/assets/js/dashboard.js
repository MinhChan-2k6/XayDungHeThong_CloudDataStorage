(() => {
  'use strict';
  const app = window.CloudDS, ui = app.ui;
  const { $, el, svg, fmtBytes } = ui;
  const accessTime = new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
  });
  async function loadRecentFiles() {
    const list = $('#recent-files');
    try {
      const files = await app.api.get('/files/recent');
      if (!files.length) {
        list.replaceChildren(el('p','content-muted','Chưa có tệp nào được truy cập. Tệp bạn xem thông tin hoặc tải xuống sẽ hiện ở đây.'));
        return;
      }
      const table = el('table','file-table');
      const head = el('thead'), row = el('tr');
      for (const title of ['Tên tệp', 'Truy cập lần cuối', 'Dung lượng']) {
        row.append(el('th', '', title));
      }
      head.append(row);
      const body = el('tbody');
      for (const file of files) {
        const tr = el('tr'), td = el('td');
        const link = el('a','file-name');
        link.href = 'files.html?parent_id=' + encodeURIComponent(file.parent_id || 'root');
        link.title = 'Mở thư mục chứa ' + file.name;
        link.append(svg('file'), el('strong','',file.name));
        td.append(link);
        const when = el('time','',accessTime.format(new Date(file.last_accessed_at)));
        when.dateTime = file.last_accessed_at;
        const timeCell = el('td');
        timeCell.append(when);
        tr.append(td, timeCell, el('td','',fmtBytes(file.size_bytes)));
        body.append(tr);
      }
      table.append(head,body);
      list.replaceChildren(table);
    } catch (error) {
      list.replaceChildren(el('p','content-error',ui.errorMessage(error)));
    }
  }
  (async () => {
    const user = await ui.initWorkspace(); if (!user) return;
    $('#greeting').textContent = `Xin chào ${user.full_name || user.email}! Không gian CloudDS của bạn đang sẵn sàng.`;
    try {
      const data = await ui.refreshQuota();
      $('#summary-used').textContent = fmtBytes(data.storage?.used_bytes);
      $('#summary-total').textContent = fmtBytes(data.storage?.quota_bytes);
      $('#summary-files').textContent = data.counts?.files ?? '—';
      $('#summary-folders').textContent = data.counts?.folders ?? '—';
    } catch (error) { ui.notice(ui.errorMessage(error)); }
    await loadRecentFiles();
    window.addEventListener('pageshow', event => {
      if (event.persisted) loadRecentFiles();
    });
  })();
})();

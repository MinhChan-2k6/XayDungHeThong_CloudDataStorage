(() => {
  'use strict';
  const app = window.CloudDS = window.CloudDS || {};
  const api = app.api;

  let currentFolderId = 'root';
  let currentSort = 'created_at:desc';
  let currentPage = 1;
  const pageSize = 10;
  let modalMode = 'create-folder';

  const qs = (sel) => document.querySelector(sel);

  function buildQuery(params = {}) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') search.append(k, v);
    });
    const str = search.toString();
    return str ? `?${str}` : '';
  }

  function notify(msg) {
    if (app.ui && typeof app.ui.toast === 'function') {
      app.ui.toast(msg);
      return;
    }
    const toast = qs('#toast');
    const toastMsg = qs('#toast-message');
    if (toast && toastMsg) {
      toastMsg.textContent = msg;
      toast.hidden = false;
      setTimeout(() => { toast.hidden = true; }, 3500);
    } else {
      alert(msg);
    }
  }

  function showError(msg) {
    const box = qs('#file-error');
    if (!box) return;
    if (!msg) {
      box.hidden = true;
      box.textContent = '';
    } else {
      box.hidden = false;
      box.textContent = msg;
    }
  }

  function formatBytes(bytes = 0) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  function escapeHtml(str = '') {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[m]));
  }

  function openModal(title, label, defaultValue = '') {
    const modal = qs('#item-modal');
    if (!modal) return;
    qs('#item-modal-title').textContent = title;
    qs('#item-name-label').textContent = label;
    const input = qs('#item-name');
    input.value = defaultValue;
    qs('#item-modal-error').textContent = '';

    const confirmBtn = qs('#item-confirm');
    if (confirmBtn) {
      confirmBtn.style.backgroundColor = '#173b35';
      confirmBtn.style.color = '#ffffff';
      confirmBtn.style.borderColor = '#173b35';
    }

    modal.style.display = 'block';
    modal.classList.add('show');
    modal.removeAttribute('aria-hidden');
    setTimeout(() => input.focus(), 50);
  }

  function closeModal() {
    const modal = qs('#item-modal');
    if (!modal) return;
    modal.style.display = 'none';
    modal.classList.remove('show');
    modal.setAttribute('aria-hidden', 'true');
  }

function updatePagination(totalItems) {
    const pager = qs('#files-pagination');
    const prevBtn = qs('#page-prev');
    const nextBtn = qs('#page-next');
    const indicator = qs('#page-indicator');
    if (!pager) return;

    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

    pager.hidden = false;
    pager.style.display = 'flex';
    pager.style.alignItems = 'center';
    pager.style.justifyContent = 'center';
    pager.style.gap = '12px';

    if (indicator) indicator.textContent = `Trang ${currentPage} / ${totalPages}`;
    if (prevBtn) {
      prevBtn.disabled = currentPage <= 1;
      prevBtn.style.opacity = currentPage <= 1 ? '0.5' : '1';
      prevBtn.style.cursor = currentPage <= 1 ? 'not-allowed' : 'pointer';
    }
    if (nextBtn) {
      nextBtn.disabled = currentPage >= totalPages;
      nextBtn.style.opacity = currentPage >= totalPages ? '0.5' : '1';
      nextBtn.style.cursor = currentPage >= totalPages ? 'not-allowed' : 'pointer';
    }
  }

  async function loadWorkspace() {
    showError('');
    const listEl = qs('#file-list');
    const emptyEl = qs('#empty-state');
    const countEl = qs('#result-count');
    if (!listEl) return;

    listEl.innerHTML = '<p class="content-muted">Đang tải dữ liệu…</p>';
    try {
      const [sortField, sortOrder] = (currentSort || 'created_at:desc').split(':');
      const [foldersRes, filesRes] = await Promise.all([
        api.get(`/folders${buildQuery({ parent_id: currentFolderId })}`),
        api.get(`/files${buildQuery({ parent_id: currentFolderId, sort: sortField, order: sortOrder, page: 1, page_size: 50 })}`)
      ]);

      const folderItems = Array.isArray(foldersRes) ? foldersRes : (foldersRes?.items || []);
      const fileItems = Array.isArray(filesRes) ? filesRes : (filesRes?.items || []);
      const total = folderItems.length + fileItems.length;

      if (countEl) countEl.textContent = `${total} mục`;

      if (total === 0) {
        listEl.innerHTML = '';
        if (emptyEl) emptyEl.hidden = false;
        updatePagination(0);
        return;
      }
      if (emptyEl) emptyEl.hidden = true;

      // Gộp chung thư mục và tệp để phân trang mượt mà
      const allItems = [
        ...folderItems.map((f) => ({ kind: 'folder', data: f })),
        ...fileItems.map((file) => ({ kind: 'file', data: file }))
      ];

      const totalPages = Math.max(1, Math.ceil(allItems.length / pageSize));
      if (currentPage > totalPages) currentPage = totalPages;
      const start = (currentPage - 1) * pageSize;
      const visibleItems = allItems.slice(start, start + pageSize);

      listEl.innerHTML = visibleItems.map((item) => {
        if (item.kind === 'folder') {
          const f = item.data;
          return `
            <div class="file-row" data-type="folder" data-id="${f.id}">
              <div class="file-main" style="cursor:pointer" data-open-folder="${f.id}" data-folder-name="${escapeHtml(f.name)}">
                <svg class="icon" aria-hidden="true"><use href="#icon-folder"></use></svg>
                <span class="file-name">${escapeHtml(f.name)}</span>
              </div>
              <div class="file-meta">Thư mục</div>
              <div class="file-actions">
                <button class="btn btn-light-outline btn-sm" type="button" data-delete-folder="${f.id}">Xóa</button>
              </div>
            </div>
          `;
        }
        const file = item.data;
        return `
          <div class="file-row" data-type="file" data-id="${file.id}">
            <div class="file-main">
              <svg class="icon" aria-hidden="true"><use href="#icon-file"></use></svg>
              <span class="file-name">${escapeHtml(file.name || file.original_name)}</span>
            </div>
            <div class="file-meta">${formatBytes(file.size_bytes)}</div>
            <div class="file-actions">
              <a class="btn btn-light-outline btn-sm" href="/api/v1/files/${file.id}/download">Tải xuống</a>
              <button class="btn btn-light-outline btn-sm" type="button" data-delete-file="${file.id}">Xóa</button>
            </div>
          </div>
        `;
      }).join('');

      updatePagination(allItems.length);
    } catch (err) {
      listEl.innerHTML = '';
      updatePagination(0);
      showError(err.message || 'Không thể tải danh sách tệp.');
    }
  }

  async function handleFilesUpload(fileList) {
    if (!fileList || fileList.length === 0) return;
    const statusEl = qs('#upload-status');
    if (statusEl) {
      statusEl.hidden = false;
      statusEl.textContent = `Đang tải lên ${fileList.length} tệp…`;
    }

    try {
      for (const file of fileList) {
        const fd = new FormData();
        fd.append('file', file);
        if (currentFolderId && currentFolderId !== 'root') {
          fd.append('parent_id', currentFolderId);
        }
        await api.upload('/files', fd);
      }
      notify('Tải tệp lên thành công!');
      currentPage = 1;
      await loadWorkspace();
    } catch (err) {
      showError(err.message || 'Tải tệp lên thất bại.');
    } finally {
      if (statusEl) statusEl.hidden = true;
      const input = qs('#upload-input');
      if (input) input.value = '';
    }
  }

  function bindEvents() {
    const uploadBtn = qs('#upload-button');
    const uploadInput = qs('#upload-input');
    const createFolderBtn = qs('#create-folder');
    const itemForm = qs('#item-form');
    const cancelBtn = qs('#item-cancel');
    const closeX = qs('#item-modal-x');
    const sortSelect = qs('#sort');
    const fileList = qs('#file-list');
    const prevBtn = qs('#page-prev');
    const nextBtn = qs('#page-next');

    if (uploadBtn) {
      uploadBtn.style.backgroundColor = '#173b35';
      uploadBtn.style.color = '#ffffff';
      uploadBtn.style.borderColor = '#173b35';
    }

    if (uploadBtn && uploadInput) {
      uploadBtn.addEventListener('click', () => uploadInput.click());
      uploadInput.addEventListener('change', (e) => handleFilesUpload(e.target.files));
    }

    if (createFolderBtn) {
      createFolderBtn.addEventListener('click', () => {
        modalMode = 'create-folder';
        openModal('Tạo thư mục mới', 'Tên thư mục', '');
      });
    }

    if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
    if (closeX) closeX.addEventListener('click', closeModal);

    if (prevBtn) {
      prevBtn.addEventListener('click', () => {
        if (currentPage > 1) {
          currentPage -= 1;
          loadWorkspace();
        }
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener('click', () => {
        currentPage += 1;
        loadWorkspace();
      });
    }

    if (itemForm) {
      itemForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = qs('#item-name').value.trim();
        const errEl = qs('#item-modal-error');
        if (!name) {
          errEl.textContent = 'Vui lòng nhập tên.';
          return;
        }
        try {
          if (modalMode === 'create-folder') {
            await api.post('/folders', { name, parent_id: currentFolderId });
            notify('Đã tạo thư mục mới.');
          }
          closeModal();
          currentPage = 1;
          await loadWorkspace();
        } catch (err) {
          errEl.textContent = err.message || 'Thao tác thất bại.';
        }
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        currentSort = e.target.value;
        currentPage = 1;
        loadWorkspace();
      });
    }

    if (fileList) {
      fileList.addEventListener('click', async (e) => {
        const openFolderEl = e.target.closest('[data-open-folder]');
        if (openFolderEl) {
          currentFolderId = openFolderEl.getAttribute('data-open-folder');
          currentPage = 1;
          const folderName = openFolderEl.getAttribute('data-folder-name');
          const pageTitle = qs('#page-title');
          if (pageTitle) pageTitle.textContent = folderName;

          const toolbar = qs('.workspace-toolbar');
          if (toolbar) toolbar.style.display = 'flex';
          const bc = qs('#folder-breadcrumb');
          if (bc) {
            bc.style.display = 'block';
            bc.innerHTML = `<a href="files.html" style="color:#173b35;font-weight:600;text-decoration:underline;">← Quay lại Tệp của tôi</a> / <span>${escapeHtml(folderName)}</span>`;
          }
          await loadWorkspace();
          return;
        }

        const delFileBtn = e.target.closest('[data-delete-file]');
        if (delFileBtn) {
          const id = delFileBtn.getAttribute('data-delete-file');
          try {
            await api.delete(`/files/${id}`);
            notify('Đã chuyển tệp vào thùng rác.');
            await loadWorkspace();
          } catch (err) {
            showError(err.message || 'Xóa tệp thất bại.');
          }
          return;
        }

        const delFolderBtn = e.target.closest('[data-delete-folder]');
        if (delFolderBtn) {
          const id = delFolderBtn.getAttribute('data-delete-folder');
          try {
            await api.delete(`/folders/${id}`);
            notify('Đã xóa thư mục.');
            await loadWorkspace();
          } catch (err) {
            showError(err.message || 'Xóa thư mục thất bại.');
          }
        }
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    loadWorkspace();

    const params = new URLSearchParams(window.location.search);
    if (params.get('upload') === '1') {
      const uploadInput = qs('#upload-input');
      if (uploadInput) uploadInput.click();
    }
  });
})();
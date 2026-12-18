
(() => {
  'use strict';

  if (document.body.dataset.page !== 'profile') return;

  const api = window.CloudDS.api;
  const ui = window.CloudDS.ui;
  const $ = ui.$;

  (async () => {

    const user = await ui.initWorkspace();
    if (!user) return;

    $('#profile-name').value = user.preview
      ? '' : (user.full_name || '');

    $('#profile-email').value = user.preview
      ? '' : (user.email || '');

    $('#profile-role').value = user.role || '—';

    if (user.preview) {
      document.querySelectorAll(
        '#profile-form input, #password-form input, ' +
        '#profile-form button, #password-form button'
      ).forEach(input => input.disabled = true);

      return;
    }

    // ===== XỬ LÝ ẢNH ĐẠI DIỆN =====

    const avatarInput = document.getElementById('avatar-input');
    const avatarPreview = document.getElementById('avatar-preview');
    const avatarMessage = document.getElementById('avatar-message');
    const avatarSave = document.getElementById('avatar-save');
    const avatarRemove = document.getElementById('avatar-remove');

    let selectedAvatar = null;

    if (avatarInput && avatarPreview && avatarMessage
        && avatarSave && avatarRemove) {

      const initials = (user.full_name || user.email || '?')
        .trim()
        .split(/\s+/)
        .slice(-2)
        .map(w => w[0]?.toUpperCase() || '')
        .join('') || '?';

      avatarPreview.textContent = initials;

      function showAvatar(src) {
        const img = document.createElement('img');

        img.alt = 'Ảnh đại diện';
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'cover';
        img.style.borderRadius = '50%';

        img.onload = () => {
          avatarPreview.replaceChildren(img);
        };

        img.onerror = () => {
          avatarPreview.textContent = initials;
          avatarMessage.textContent = 'Không thể hiển thị ảnh.';
        };

        img.src = src;
      }

      function restoreAvatar() {
        avatarPreview.textContent = initials;

        if (user.has_avatar) {
          showAvatar('/api/v1/users/me/avatar');
        }
      }

      restoreAvatar();

      // Chọn ảnh và xem trước bằng FileReader
      avatarInput.addEventListener('change', function () {

        const file = this.files[0];
        selectedAvatar = null;

        if (!file) return;

        if (!['image/jpeg', 'image/png', 'image/webp']
            .includes(file.type)) {

          avatarMessage.style.color = 'red';
          avatarMessage.textContent = 'Định dạng ảnh không hợp lệ.';
          this.value = '';
          restoreAvatar();
          return;
        }

        if (file.size > 2 * 1024 * 1024) {
          avatarMessage.style.color = 'red';
          avatarMessage.textContent = 'Ảnh không được vượt quá 2 MB.';
          this.value = '';
          restoreAvatar();
          return;
        }

        const reader = new FileReader();

        reader.onload = function (event) {
          if (avatarInput.files[0] !== file) return;

          selectedAvatar = file;
          showAvatar(event.target.result);

          avatarMessage.style.color = 'green';
          avatarMessage.textContent =
            'Đã chọn ảnh. Nhấn Lưu ảnh để cập nhật.';
        };

        reader.onerror = function () {
          selectedAvatar = null;
          avatarMessage.style.color = 'red';
          avatarMessage.textContent = 'Không thể đọc ảnh.';
        };

        reader.readAsDataURL(file);
      });

      // Lưu ảnh đại diện
      avatarSave.addEventListener('click', async () => {

        if (!selectedAvatar) {
          avatarMessage.style.color = 'red';
          avatarMessage.textContent = 'Vui lòng chọn ảnh trước.';
          return;
        }

        const formData = new FormData();
        formData.append('avatar', selectedAvatar);

        try {
          avatarSave.disabled = true;
          avatarRemove.disabled = true;
          avatarInput.disabled = true;

          avatarMessage.style.color = 'green';
          avatarMessage.textContent = 'Đang lưu ảnh...';

          await api.upload('/users/me/avatar', formData);

          alert('Đổi ảnh đại diện thành công!');
          location.reload();

        } catch (error) {
          avatarMessage.style.color = 'red';
          avatarMessage.textContent = ui.errorMessage(error);

        } finally {
          avatarSave.disabled = false;
          avatarRemove.disabled = false;
          avatarInput.disabled = false;
        }
      });

      // Xóa ảnh đại diện
      avatarRemove.addEventListener('click', async () => {

        if (!confirm('Bạn có muốn xóa ảnh đại diện?')) return;

        try {
          avatarSave.disabled = true;
          avatarRemove.disabled = true;
          avatarInput.disabled = true;

          await api.delete('/users/me/avatar');

          alert('Đã xóa ảnh đại diện!');
          location.reload();

        } catch (error) {
          avatarMessage.style.color = 'red';
          avatarMessage.textContent = ui.errorMessage(error);

        } finally {
          avatarSave.disabled = false;
          avatarRemove.disabled = false;
          avatarInput.disabled = false;
        }
      });
    }

    // ===== CẬP NHẬT HỌ VÀ TÊN =====

    $('#profile-form').addEventListener('submit', async ev => {

      ev.preventDefault();

      const msg = $('#profile-message');
      msg.textContent = 'Đang lưu…';

      try {
        const result = await api.patch('/users/me', {
          full_name: $('#profile-name').value.trim()
        });

        msg.className = 'small mb-3 text-success';
        msg.textContent = 'Đã lưu thông tin tài khoản.';

        if ($('#workspace-status')) {
          $('#workspace-status').textContent =
            result.full_name || $('#profile-name').value;
        }

      } catch (error) {
        msg.className = 'small mb-3 text-danger';
        msg.textContent = ui.errorMessage(error);
      }
    });

    // ===== ĐỔI MẬT KHẨU =====

    $('#password-form').addEventListener('submit', async ev => {

      ev.preventDefault();

      const old = $('#current-password').value;
      const one = $('#new-password').value;
      const two = $('#confirm-password').value;
      const msg = $('#password-message');

      if (one !== two) {
        msg.className = 'small mb-3 text-danger';
        msg.textContent = 'Mật khẩu nhập lại không khớp.';
        return;
      }

      if (one.length < 8) {
        msg.className = 'small mb-3 text-danger';
        msg.textContent = 'Mật khẩu mới phải có ít nhất 8 ký tự.';
        return;
      }

      msg.textContent = 'Đang cập nhật…';

      try {
        await api.post('/users/me/change-password', {
          current_password: old,
          new_password: one
        });

        $('#password-form').reset();

        msg.className = 'small mb-3 text-success';
        msg.textContent = 'Đổi mật khẩu thành công.';

      } catch (error) {
        msg.className = 'small mb-3 text-danger';
        msg.textContent = ui.errorMessage(error);
      }
    });

  })();
})();

// Các hàm dùng chung cho trang quản trị. Ngày báo cáo tính theo giờ Việt Nam.
(() => {
  'use strict';
  const app = window.CloudDS = window.CloudDS || {};
  const MB = 1024 * 1024;
  const day = (date = new Date()) => new Date(+new Date(date) + 7 * 3600000).toISOString().slice(0, 10);
  const shift = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);

  async function allRows(path) {
    const rows = [];
    for (let page=1; ; page++) {
      const result = await app.api.page(path+'?page='+page+'&page_size=100');
      rows.push(...result.data);
      if (result.data.length<100 || rows.length >= result.meta.total) return rows;
    }
  }

  // Backend kiểm tra quyền trên từng API quản trị.
  async function load() {
    const {user:me} = await app.api.get('/auth/me');
    if (me?.role !== 'admin' || me.status !== 'active') {
      throw new app.api.ApiError('Tài khoản không có quyền quản trị.',403);
    }
    const [metrics,plans,users,payments] = await Promise.all([
      app.api.get('/admin/metrics'), app.api.get('/admin/plans'),
      allRows('/admin/users'), allRows('/admin/payments')
    ]);
    return {me,metrics,users,plans,payments};
  }

  app.adminData = {
    day, shift, MB, load,
    changeStatus(user,status) {
      return app.api.patch('/admin/users/'+encodeURIComponent(user.id),{status});
    },
    savePlan(plan,fields) {
      return plan ? app.api.patch('/admin/plans/'+encodeURIComponent(plan.id),fields)
                  : app.api.post('/admin/plans',fields);
    },
    deletePlan(id) {
      return app.api.delete('/admin/plans/'+encodeURIComponent(id));
    },
    createAdmin(full_name,email,password) {
      return app.api.post('/admin/admins',{full_name,email,password});
    }
  };
})();

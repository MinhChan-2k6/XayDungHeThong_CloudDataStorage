/* CloudDS — khu vực quản trị. Không phụ thuộc thư viện biểu đồ hay framework. */
(() => {
  'use strict';
  const {api,adminData:service} = window.CloudDS;
  const {day,shift,MB} = service;
  if (location.search) history.replaceState(null,'',location.pathname+location.hash);
  const $ = selector => document.querySelector(selector);
  const el = id => document.getElementById(id);
  const icons = {
    cloud:'M6 19h12a4.5 4.5 0 0 0 .4-9 6.6 6.6 0 0 0-12.8-1A5 5 0 0 0 6 19Z',
    overview:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    users:'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 4a4 4 0 0 1 0 8m2 3a5 5 0 0 1 4 5v1',
    admins:'M12 2 3.5 5.5v6c0 5 4.5 9 8.5 10.5 4-1.5 8.5-5.5 8.5-10.5v-6ZM8 12l2.7 2.7 5.6-6',
    plans:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    payments:'M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM2 10h20M6 15h4',
    revenue:'M3 3v17q0 1 1 1h17M7 16v-4m5 4V5m5 11V9',
    wallet:'M20 9V7a1 1 0 0 0-1-1H5a2 2 0 1 1 0-4h12v4M3 4v14a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-4m1-5h-5a2.5 2.5 0 0 0 0 5h5z',
    files:'M14 2H6a2 2 0 0 0-2 2v16q0 2 2 2h12q2 0 2-2V8Zm0 0v6h6M8 13h8m-8 4h5',
    storage:'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0Zm0 0v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0',
    download:'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
    logout:'M10 3H5q-2 0-2 2v14q0 2 2 2h5M8 12h13m-5-5 5 5-5 5',
    back:'M21 12H3m7-7-7 7 7 7', next:'m9 6 6 6-6 6', prev:'m15 6-6 6 6 6', down:'m6 9 6 6 6-6',
    arrow:'M4 12h16m-6-6 6 6-6 6', close:'M6 6l12 12M6 18 18 6', menu:'M3 5h18M3 12h18M3 19h18',
    panels:'M4 3h16q1.5 0 1.5 1.5v15Q21.5 21 20 21H4q-1.5 0-1.5-1.5v-15Q2.5 3 4 3ZM9 3v18',
    refresh:'M20 11a8 8 0 1 0-2 6M20 4v7h-7',
    search:'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 1 0 0 15ZM16 16l5 5',
    calendar:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
    plus:'M12 4v16M4 12h16', check:'m4 12 5 5L20 6',
    edit:'m4 15 12-12 5 5-12 12-6 1Zm9-9 5 5',
    lock:'M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1Zm2 0V7a5 5 0 0 1 10 0v3m-5 4v3',
    unlock:'M5 10h14q1 0 1 1v9q0 1-1 1H5q-1 0-1-1v-9q0-1 1-1Zm2 0V7a5 5 0 0 1 10 0m-5 7v3',
    info:'M12 22a10 10 0 1 0 0-20 10 10 0 1 0 0 20ZM12 11v5m0-9v.2',
    rise:'m3 17 6-6 4 4 8-9m-7 0h7v7'
  };
  function icon(name) {
    return '<svg class="ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  }
  document.querySelectorAll('[data-icon]').forEach(node=>node.innerHTML=icon(node.dataset.icon));
  const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalize = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replaceAll('đ','d');
  const num = n => Number(n).toLocaleString('vi-VN',{maximumFractionDigits:2});
  const money = n => num(n)+' ₫';
  const bytes = n => n>=1024*MB ? num(n/1024/MB)+' GB' : n>=MB ? num(n/MB)+' MB' : n>=1024 ? num(n/1024)+' KB' : num(n)+' B';
  const date = iso => iso.split('-').reverse().join('/');
  const time = iso => new Date(iso).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
  const stamp = iso => date(day(iso))+' · '+time(iso);
  const label = {active:'Hoạt động',disabled:'Đã khóa',paid:'Thành công',pending:'Chờ xử lý',failed:'Thất bại'};
  const pages = {
    overview:['Tổng quan','Theo dõi hoạt động của hệ thống CloudDS.'],
    users:['Người dùng','Tra cứu tài khoản và quản lý quyền truy cập.'],
    admins:['Quản trị viên','Quản lý các tài khoản có quyền quản trị CloudDS.'],
    plans:['Gói dịch vụ','Thiết lập dung lượng, thời hạn và giá bán.'],
    payments:['Thanh toán','Tra cứu giao dịch VNPay và đối chiếu biên nhận.'],
    revenue:['Doanh thu','Chỉ tính những giao dịch đã thanh toán thành công.']
  };
  const size = 8;
  let data, page, busy=false, timer, query='', status='', planId='', current=1;
  let period='7', from='', to='';
  function avatar(user) {
    const initials=user.full_name.trim().split(/\s+/).slice(-2).map(x=>x[0]).join('').toUpperCase();
    const hue=[...user.id].reduce((n,v)=>n+v.charCodeAt(0),0)%5;
    return `<span class="avatar hue${hue}">${esc(initials)}</span>`;
  }
  function person(u,small=false) {
    return `<span class="person">${avatar(u)}<span><b>${esc(u.full_name)}</b>${small?'':'<small>'+esc(u.email)+'</small>'}</span></span>`;
  }
  const badge = s => `<span class="badge ${s}">${label[s]}</span>`;
  const byId = (rows,id) => rows.find(x=>x.id===id);
  const userOf = tx => byId(data.users,tx.user_id) || {id:tx.user_id,full_name:'Chưa tải tài khoản',email:''};
  const planName = user => byId(data.plans,user.plan_id)?.name || '—';
  const key = row => `data-id="${esc(row.id)}"`;
  function button(action,text,symbol,cls='',extra='') {
    return `<button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${symbol?icon(symbol):''}${esc(text)}</button>`;
  }
  function link(id,text) {
    return `<a class="link" href="#${id}">${text}${icon('arrow')}</a>`;
  }
  function toast(message) {
    el('toast').textContent=message; el('toast').hidden=false;
    clearTimeout(timer);timer=setTimeout(()=>el('toast').hidden=true,3500);
  }
  function menu(open) {
    el('sidebar').classList.toggle('open',open);
    el('shade').hidden=!open;
    el('openMenu').setAttribute('aria-expanded',String(open));
    if(open) $('#sidebar .mobile').focus();
    el('main').inert=open;
    document.querySelector('header').inert=open;
  }
  function shell() {
    const links=ids=>ids.map(id=>`<a href="#${id}" id="nav-${id}">${icon(id)}${pages[id][0]}</a>`).join('');
    el('nav').innerHTML='<small>Quản lý</small>'+links(['overview','users','admins'])+
      '<small>Kinh doanh</small>'+links(['plans','payments','revenue']);
    el('side-bottom').innerHTML=
      `<a href="profile.html#password-form">${icon('lock')}Đổi mật khẩu</a>`+
      `<a href="dashboard.html">${icon('back')}Về trang cá nhân</a><button data-action="logout">${icon('logout')}Đăng xuất</button>`;
    el('identity').innerHTML=avatar(data.me)+`<div><b>${esc(data.me.full_name)}</b><small>Quản trị viên</small></div>`;

    const refresh=el('refresh');
    refresh.title='Tải lại dữ liệu';
    refresh.setAttribute('aria-label',refresh.title);
    el('gate').hidden=true;el('shell').hidden=false;
  }
  async function init() {
    el('gate').hidden=false;el('shell').hidden=true;
    data=null;
    el('content').replaceChildren();
    el('identity').replaceChildren();
    el('gate').textContent='Đang tải trang quản trị…';
    try {
      data=await service.load();
      shell();navigate();
    } catch(err) {
      el('shell').hidden=true;el('gate').hidden=false;
      data=null;
      if(err.status===401){location.replace('login.html?v=9');return;}
      if(err.status===403){location.replace('dashboard.html');return;}
      el('gate').innerHTML=`<div class="panel gate-box">${icon('admins')}<h2>Không mở được trang quản trị</h2>
        <p>${esc(err.message)}</p><a class="btn primary" href="admin.html" id="retry-admin">Thử lại</a></div>`;
      if(location.hash==='#plans') {
        el('retry-admin').onclick=event=>{event.preventDefault();return init();};
      }
    }
  }
  function navigate() {
    menu(false);
    const id=location.hash.slice(1);
    page=Object.keys(pages).includes(id)?id:'overview';
    query=status=planId=''; current=1;
    if(el('dialog').open && !busy)el('dialog').close();
    document.querySelectorAll('#nav a').forEach(a=>{
      if(a.id==='nav-'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    el('title').textContent=el('crumb').textContent=pages[page][0];
    el('subtitle').textContent=pages[page][1];
    document.title=pages[page][0]+' · Quản trị CloudDS';
    render();window.scrollTo(0,0);
  }

  function render() {
    let actions='', body='';
    const finance=['payments','revenue','overview'].includes(page);
    if (finance) actions=rangeControls()+button('csv','Xuất CSV','download','primary');
    if(page==='admins') actions=button('new-admin','Thêm quản trị viên','plus','primary');
    if(page==='plans') actions=button('new-plan','Thêm gói','plus','primary');
    el('actions').innerHTML=actions;
    if(page==='overview') body=overview();
    if(page==='revenue') body=report();
    if(page==='plans') body=plans();
    if(['users','admins','payments'].includes(page)) body=listing();
    el('content').innerHTML=body;
    if(el('results')) drawRows();
    if(el('chart')) drawChart();
  }

  // Mốc thời gian dùng chung cho biểu đồ, danh sách và CSV.
  function range() {
    if(period==='custom')return [from,to];
    return [shift(day(),1-Number(period)),day()];
  }
  function rangeControls() {
    const caption=period==='custom'?date(from)+' – '+date(to):period+' ngày qua';
    return `<button class="btn" data-action="period">${icon('calendar')}${caption}${icon('down')}</button>`;
  }
  const txDay = tx => day(tx.status==='paid'?tx.paid_at:tx.created_at);
  function transactions() {
    const [start,end]=range();
    return data.payments.filter(t=>txDay(t)>=start && txDay(t)<=end);
  }
  const paid = rows => rows.filter(t=>t.status==='paid');
  const sum = rows => paid(rows).reduce((n,t)=>n+t.amount_vnd,0);
  function stat(name,value,symbol,hint,tone) {
    return `<article class="stat panel"><div><span class="tile ${tone}">${icon(symbol)}</span>${name}</div>
      <strong>${esc(value)}</strong><small>${hint}</small></article>`;
  }
  function overview() {
    const m=data.metrics;
    const all=stat('Tài khoản',num(m.users),'users',num(data.users.filter(u=>u.status==='active').length)+' đang hoạt động','mint')+
      stat('Tệp lưu trữ',num(m.files),'files','Trên toàn hệ thống','sky')+
      stat('Đã sử dụng',bytes(m.storage_bytes),'storage','Dung lượng lưu trữ','lilac');

    const rows=transactions();
    return `<div class="stats">${stat('Doanh thu',money(sum(rows)),'wallet',paid(rows).length+' giao dịch thành công','peach')}${all}</div>
      <div class="plots">${chartPanel()}${donut(rows)}</div>
      <section class="panel"><div class="section-head"><h2>Giao dịch gần đây</h2>${link('payments','Xem tất cả')}</div>
      ${txTable(rows.slice(0,5))}</section>`;
  }
  function report() {
    const rows=transactions(), ok=paid(rows), total=sum(rows);
    const groups=data.plans.map(p=>{
      const items=ok.filter(t=>t.plan_id===p.id);
      return {name:p.name,count:items.length,amount:sum(items)};
    }).filter(group=>group.count).sort((a,b)=>b.amount-a.amount);
    const perPlan=groups.map(g=>`<tr><td><b>${esc(g.name)}</b></td><td>${g.count}</td><td>${money(g.amount)}</td>
      <td><div class="share"><progress value="${g.amount}" max="${total}"></progress>${num(100*g.amount/total)}%</div></td></tr>`).join('');
    return `<div class="stats">
      ${stat('Doanh thu',money(total),'wallet','Tổng tiền đã thu','mint')}
      ${stat('Thành công',ok.length,'check','Trên '+rows.length+' giao dịch','sky')}
      ${stat('Tỷ lệ thành công',rows.length?num(ok.length/rows.length*100)+'%':'—','rise','Theo số giao dịch','lilac')}
      ${stat('Trung bình',ok.length?money(Math.round(total/ok.length)):'—','payments','Mỗi giao dịch thành công','peach')}
      </div><div class="plots">${chartPanel()}${donut(rows)}</div>
      <section class="panel"><div class="section-head"><h2>Doanh thu theo gói</h2>${link('payments','Xem giao dịch')}</div>
      ${perPlan?table(['Gói dịch vụ','Giao dịch','Doanh thu','Tỷ trọng'],perPlan):empty('Chưa có giao dịch thành công.')}</section>`;
  }

  function donut(rows) {
    const parts=['paid','pending','failed'].map(status=>({status,count:rows.filter(t=>t.status===status).length}));
    let start=0;
    const arcs=parts.map(({status,count})=>{
      if(!count)return '';
      const percent=count/rows.length*100, offset=start;
      start+=percent;
      return `<circle cx="60" cy="60" r="50" pathLength="100" stroke="var(--${status})"
        stroke-dasharray="${count===rows.length?100:Math.max(0.1,percent-0.7)} 100" stroke-dashoffset="-${offset}"/>`;
    }).join('');
    return `<section class="panel breakdown"><h2>Trạng thái giao dịch</h2>
      <div class="ring"><svg aria-hidden="true" viewBox="0 0 120 120" fill="none" stroke-width="15">
      <circle cx="60" cy="60" r="50" stroke="#eff3f1"/>${arcs}</svg>
      <strong>${rows.length}</strong><span>Giao dịch</span></div>
      <ul>${parts.map(p=>`<li><i style="background:var(--${p.status})"></i>${label[p.status]}<b>${p.count}</b></li>`).join('')}</ul></section>`;
  }
  function chartPanel() {
    const [start,end]=range();
    return `<section class="panel line-panel"><div class="section-head"><h2>Biểu đồ doanh thu</h2><span class="unit">Đơn vị: VNĐ</span></div>
      <p>${date(start)} – ${date(end)}</p><div id="chart"></div></section>`;
  }
  // SVG tuyến tính: không nội suy các đỉnh vượt số tiền thực thu.
  function drawChart() {
    const root=el('chart');
    if(!root)return;
    root.onpointerdown=root.onpointermove=root.onpointerleave=null;
    const [start,end]=range(), rows=paid(transactions());
    const groups={};
    const monthly=(Date.parse(end)-Date.parse(start))/86400000>=60;
    const group=d=>monthly?d.slice(0,7):d;
    for(let d=start;d<=end;d=shift(d,1))groups[group(d)]=0;
    for(const tx of rows)groups[group(txDay(tx))]+=tx.amount_vnd;
    const keys=Object.keys(groups), values=Object.values(groups);
    const max=Math.max(...values);
    if(!max){root.innerHTML=empty('Chưa có doanh thu trong khoảng này.');return;}
    const width=Math.max(245,root.clientWidth),height=225;
    const step=Math.max(5000,Math.ceil(max/4/5000)*5000);
    const left=num(step*4).length*7+13, span=width-left-21;
    const x=i=>left+span*(keys.length===1?0.5:i/(keys.length-1));
    const y=n=>12+178*(1-n/(4*step));
    const grid=Array.from({length:5},(_,i)=>`<path d="M${left} ${y(i*step)}h${span}" stroke="#dde5e2" stroke-dasharray="4 4"/>
      <text x="${left-10}" y="${y(i*step)+4}" text-anchor="end">${num(step*i)}</text>`).join('');
    const points=values.map((val,i)=>x(i)+','+y(val)).join(' ');
    const dates=keys.map(d=>monthly?d.slice(5)+'/'+d.slice(2,4):date(d).slice(0,5));
    const ticks=Math.max(2,Math.floor(span/50)+1);
    const tickSet=new Set(Array.from({length:ticks},(_,i)=>Math.round(i*(keys.length-1)/(ticks-1))));
    const labels=dates.map((d,i)=>tickSet.has(i)?`<text x="${x(i)}" y="216" text-anchor="middle">${d}</text>`:'').join('');
    const dots=values.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="${values.length>15?2.8:4.7}" fill="#fff" stroke="#167966" stroke-width="2.5"/>`).join('');
    root.innerHTML=`<svg role="img" aria-label="Doanh thu theo ${monthly?'tháng':'ngày'}" width="100%" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#50bc9c" stop-opacity=".32"/><stop offset="1" stop-color="#50bc9c" stop-opacity=".02"/></linearGradient></defs>
      ${grid}<polygon points="${x(0)},190 ${points} ${x(keys.length-1)},190" fill="url(#area)"/>
      <polyline points="${points}" stroke="#167966" fill="none" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>
      ${dots}${labels}</svg><output hidden></output>
      <div class="sr">${dates.map((d,i)=>d+': '+money(values[i])).join('. ')}</div>`;
    const tip=root.querySelector('output');
    root.onpointermove=root.onpointerdown=e=>{
      const fraction=(e.clientX-root.getBoundingClientRect().left-left)/span;
      const i=Math.max(0,Math.min(values.length-1,Math.round(fraction*(values.length-1))));
      tip.hidden=false;tip.textContent=dates[i]+' · '+money(values[i]);
      tip.style.left=Math.max(74,Math.min(width-74,x(i)))+'px';
      tip.style.top=y(values[i])-9+'px';
    };
    root.onpointerleave=()=>tip.hidden=true;
  }
  let resizeTimer;
  window.addEventListener('resize',()=>{
    clearTimeout(resizeTimer);resizeTimer=setTimeout(drawChart,100);
    if(innerWidth>940)menu(false);
  });

  // Bảng, bộ lọc và phân trang.
  const empty = msg => `<div class="empty">${icon('search')}${msg}</div>`;
  const table=(headers,rows)=>`<div class="scroll"><table><thead><tr>${headers.map(h=>'<th scope="col">'+h+'</th>').join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  function select(id,name,options,value) {
    return `<select id="${id}" aria-label="${name}"><option value="">${name}</option>${options.map(([val,text])=>
      `<option value="${esc(val)}" ${value===val?'selected':''}>${esc(text)}</option>`).join('')}</select>`;
  }
  function listing() {
    const tx=page==='payments';
    const states=tx?['paid','pending','failed']:['active','disabled'];
    const placeholder=tx?'Tìm mã đơn, giao dịch, tên, email…':'Tìm theo tên hoặc email…';

    const plans=data.plans.filter(p=>data.payments?.some(t=>t.plan_id===p.id));
    return `<section class="panel">
      <div class="filters"><label class="search">${icon('search')}<input type="search" id="query" aria-label="${placeholder}" placeholder="${placeholder}" value="${esc(query)}"></label>
      ${tx?select('package','Tất cả gói',plans.map(p=>[p.id,p.name]),planId):''}
      ${select('status','Tất cả trạng thái',states.map(s=>[s,label[s]]),status)}
      ${button('clear','Đặt lại','','plain')}</div>
      <div id="results"></div></section>`;
  }
  function filtered() {
    const tx=page==='payments', term=normalize(query.trim());
    const rows=tx?transactions():data.users.filter(u=>u.role===(page==='admins'?'admin':'user'));
    return rows.filter(row=>{
      if(status && row.status!==status)return false;
      if(tx && planId && row.plan_id!==planId)return false;
      const u=tx?userOf(row):row;
      const text=[u.full_name,u.email,row.order_code,row.txn_ref,row.provider_txn_no,row.invoice_no].join(' ');
      return normalize(text).includes(term);
    });
  }
  function drawRows() {
    const rows=filtered(), n=rows.length, pagesCount=Math.max(1,Math.ceil(n/size));
    current=Math.max(1,Math.min(current,pagesCount));
    const start=(current-1)*size;
    const subset=rows.slice(start,start+size);
    const body=page==='payments'?txTable(subset):accountTable(subset);
    el('results').innerHTML=body+(n?`<div class="pager"><span>${start+1}–${start+subset.length} / ${n} kết quả</span>
      <div>${button('prev','','prev','compact','aria-label="Trang trước" '+(current===1?'disabled':''))}
      <b>Trang ${current} / ${pagesCount}</b>${button('next','','next','compact','aria-label="Trang tiếp" '+(current===pagesCount?'disabled':''))}</div></div>`:'');
  }
  function accountTable(rows) {
    if(!rows.length)return empty('Không tìm thấy tài khoản.');
    const usage=page==='users';
    return table(['Tài khoản',usage?'Gói dịch vụ':'Vai trò','Ngày tạo','Trạng thái','Thao tác'],rows.map(u=>
      `<tr><td><button class="cell-btn" data-action="person" ${key(u)}>${person(u)}</button></td>
      <td>${usage?esc(planName(u)):u.role==='admin'?'Quản trị viên':'Người dùng'}</td>
      <td>${date(day(u.created_at))}</td><td>${badge(u.status)}</td>
      <td>${button('person','Chi tiết','','compact',key(u))}</td></tr>`).join(''));
  }
  function txTable(rows) {
    if(!rows.length)return empty('Không có giao dịch phù hợp.');
    return table(['Mã đơn','Khách hàng','Gói','Số tiền','Trạng thái','Thời gian','<span class="sr">Chi tiết</span>'],rows.map(t=>
      `<tr data-action="transaction" ${key(t)}><td><button class="cell-btn code">${esc(t.order_code)}</button></td>
        <td>${person(userOf(t),true)}</td><td>${esc(t.plan)}</td><td><b>${money(t.amount_vnd)}</b></td>
        <td>${badge(t.status)}</td><td>${stamp(t.paid_at||t.created_at)}</td><td>${icon('next')}</td></tr>`).join(''));
  }
  const isHiddenCustomPlan = p => p && p.is_active===false && !['free','basic','vip'].includes(p.code);
  function deleteControl(p) {
    if(!isHiddenCustomPlan(p))return '';
    if(p.can_delete===true)return button('delete-plan','Xóa gói','','warn',key(p));
    const reason=p.delete_reason || 'Chưa kiểm tra được điều kiện xóa.';
    const retry=p.delete_reason?'':button('refresh','Thử lại','','plain');
    return button('delete-plan','Xóa gói','','warn',key(p)+' disabled')+
      '<p>'+esc(reason)+'</p>'+retry;
  }
  function plans() {
    return `<div class="plan-grid">${data.plans.map(p=>`<article class="panel plan">
      <div class="between"><span class="tile mint">${icon('plans')}</span>
      <span class="badge ${p.is_active?'active':'disabled'}">${p.is_active?'Đang hiển thị':'Đã ẩn'}</span></div>
      <h2>${esc(p.name)}</h2><small>Mã gói · ${esc(p.code)}</small>
      <strong>${money(p.price_vnd)}</strong>
      <p>${bytes(p.quota_bytes)} · ${p.duration_days?p.duration_days+' ngày':'Không thời hạn'}</p>
      <div class="actions">${button('edit-plan','Chỉnh sửa','edit','',key(p))}
      ${p.code==='free'?'':button('toggle-plan',p.is_active?'Ẩn gói':'Hiện gói','','plain',key(p))}
      ${deleteControl(p)}</div></article>`).join('')}</div>
      <p class="info">Giá và dung lượng mới áp dụng cho đơn hàng mới. Các giao dịch đã ghi nhận giữ nguyên giá trị.</p>`;
  }

  // Một hộp thoại dùng chung. Không cho gửi hai lần khi đang đợi máy chủ.
  const dialog=el('dialog');
  function modal(title,body,footer='') {
    dialog.innerHTML=`<div class="dialog-head"><h2 id="dialog-title">${esc(title)}</h2>
      <button class="iconbtn" type="button" data-action="close" aria-label="Đóng">${icon('close')}</button></div>
      <form id="form" method="dialog" autocomplete="off"><div class="dialog-body">${body}<p role="alert" id="error" hidden></p></div>
      <div class="dialog-actions">${footer||button('close','Đóng')}</div></form>`;
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    (dialog.querySelector('input:not([disabled])')||dialog.querySelector('button')).focus();
  }
  function form(title,body,submit,save,danger=false,cancelLabel='Hủy') {
    modal(title,body,button('close',cancelLabel)+`<button class="btn ${danger?'danger':'primary'}" type="submit">${submit}</button>`);
    el('form').onsubmit=async e=>{
      e.preventDefault();
      if(busy)return;
      busy=true;
      const fields=Object.fromEntries(new FormData(e.target));
      const btn=e.target.querySelector('[type=submit]');
      btn.disabled=true;btn.textContent='Đang xử lý…';
      try {
        const message=await save(fields);
        dialog.close();
        if(message){render();toast(message);}
      } catch(err) {
        if(err.status===401||err.status===403){
          dialog.close();await init();return;
        }
        el('error').hidden=false;el('error').textContent=err.message;
        btn.disabled=false;btn.textContent=submit;
      } finally {busy=false;}
    };
  }
  const item=(name,value)=>`<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`;
  function account(u) {
    const self=u.id===data.me.id, active=u.status==='active';
    const role=u.role==='admin'?'Quản trị viên':'Người dùng';
    const actions=self?button('close','Đóng'):button('toggle-user',active?'Khóa tài khoản':'Mở khóa',active?'lock':'unlock',active?'warn':'primary',key(u));

    modal('Chi tiết tài khoản',`${person(u)}<dl>${item('Vai trò',role)}${item('Trạng thái',label[u.status])}
      ${item('Ngày tạo',stamp(u.created_at))}
      ${item('Gói dịch vụ',planName(u))}${item('Đã sử dụng',bytes(u.used_bytes))}${item('Số tệp',u.files)}</dl>
      ${self?'<p class="info">Bạn đang sử dụng tài khoản này.</p>':''}`,actions);
  }
  function toggleUser(u) {
    if(!u || u.id===data.me.id)return;
    const lock=u.status==='active', status=lock?'disabled':'active';
    form(lock?'Khóa tài khoản?':'Mở khóa tài khoản?',
      person(u)+`<p>${lock?'Tài khoản sẽ mất quyền truy cập đến khi được mở khóa. Dữ liệu vẫn được giữ lại.':'Tài khoản có thể đăng nhập và sử dụng lại dịch vụ.'}</p>`,
      lock?'Xác nhận khóa':'Mở khóa',async()=>{
        Object.assign(u,await service.changeStatus(u,status));
        return lock?'Đã khóa tài khoản.':'Đã mở khóa tài khoản.';
      },lock);
  }
  function addAdmin() {
    form('Thêm quản trị viên',`<p class="info">Quản trị viên mới sẽ đăng nhập bằng email và mật khẩu dưới đây.</p>
      <label>Họ và tên<input name="name" required minlength="2" maxlength="80" autocomplete="off" placeholder="Ví dụ: Trần Ngọc Anh"></label>
      <label>Email<input type="email" required name="email" maxlength="254" autocomplete="off" placeholder="admin@example.com"></label>
      <label>Mật khẩu<input type="password" required name="password" minlength="8" maxlength="128" autocomplete="new-password">
      <small>Tối thiểu 8 ký tự, có chữ và số.</small></label>
      <label>Nhập lại mật khẩu<input name="confirm" type="password" required autocomplete="new-password"></label>`,
      'Tạo quản trị viên',async fields=>{
        const name=fields.name.trim(), email=fields.email.toLowerCase().trim();
        if(name.length<2 || /[\\/]/.test(name))throw new Error('Họ tên không hợp lệ.');
        if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))throw new Error('Email không hợp lệ.');
        if(data.users.some(u=>u.email.toLowerCase()===email))throw new Error('Email đã được sử dụng.');
        if(!/\p{L}/u.test(fields.password)||!/[0-9]/.test(fields.password))throw new Error('Mật khẩu cần có chữ và số.');
        if(fields.password!==fields.confirm)throw new Error('Mật khẩu xác nhận chưa khớp.');
        const admin=await service.createAdmin(name,email,fields.password);
        const free=data.plans.find(plan=>plan.code==='free');
        data.users.unshift({...admin,used_bytes:0,files:0,plan_id:free?.id});
        data.metrics.users=data.users.length;
        query=status='';current=1;
        return 'Đã thêm quản trị viên.';
      });
  }

  function transaction(t) {
    modal('Chi tiết giao dịch',`${person(userOf(t))}<dl>${item('Mã đơn',t.order_code)}${item('Gói dịch vụ',t.plan)}
      ${item('Số tiền',money(t.amount_vnd))}${item('Trạng thái',label[t.status])}${item('Cổng thanh toán',t.provider)}
      ${item('Mã tham chiếu',t.txn_ref)}${item('Mã giao dịch VNPay',t.provider_txn_no||'Chưa có')}
      ${item('Tạo lúc',stamp(t.created_at))}${t.paid_at?item('Thanh toán lúc',stamp(t.paid_at))+item('Số biên nhận',t.invoice_no):''}</dl>
      <p class="info">Trạng thái do VNPay xác nhận. Quản trị viên chỉ tra cứu và đối chiếu giao dịch.</p>`);
  }
  function editPlan(p) {
    const free=p?.code==='free';
    form(p?'Chỉnh sửa gói':'Thêm gói dịch vụ',`
      <label>Tên gói<input name="name" required maxlength="80" value="${esc(p?.name)}" placeholder="Ví dụ: Plus"></label>
      <label>Mã gói<input name="code" required maxlength="32" pattern="[a-z][a-z0-9_]*" ${p?'readonly':''} value="${esc(p?.code)}" placeholder="plus">
        <small>Mã bắt đầu bằng chữ thường, dùng chữ thường, số hoặc dấu gạch dưới.</small></label>
      <label>Dung lượng (MB)<input name="quota" type="number" min="1" step="1" max="1048576" required value="${p?p.quota_bytes/MB:1024}"></label>
      ${free?'<p class="info">Gói Free luôn được hiển thị, không thu phí và không có thời hạn.</p>':
      `<div class="pair"><label>Giá (VNĐ)<input name="price" type="number" min="1" max="999999999" required value="${p?.price_vnd??10000}"></label>
      <label>Thời hạn (ngày)<input name="days" type="number" min="1" max="3650" required value="${p?.duration_days??30}"></label></div>
      <label class="check"><input name="active" type="checkbox" ${!p||p.is_active?'checked':''}> Hiển thị cho khách hàng</label>`}
      <p class="info">Sau khi lưu, thay đổi sẽ áp dụng cho danh sách gói dịch vụ.</p>`,p?'Lưu thay đổi':'Tạo gói',async f=>{
        if(!f.name.trim())throw new Error('Hãy nhập tên gói.');
        if(!p && data.plans.some(plan=>plan.code===f.code))throw new Error('Mã gói đã tồn tại.');
        const fields={name:f.name.trim(),quota_bytes:Number(f.quota)*MB};
        if(!p)fields.code=f.code;
        if(!free)Object.assign(fields,{price_vnd:Number(f.price),duration_days:Number(f.days),is_active:!!f.active});
        const saved=await service.savePlan(p,fields);
        if(p)Object.assign(p,saved);else data.plans.push(saved);
        data.plans.sort((a,b)=>a.price_vnd-b.price_vnd);
        return 'Đã lưu gói dịch vụ.';
      });
  }
  function togglePlan(p) {
    if(p.code==='free')return;
    const action=p.is_active?'Ẩn gói':'Hiện gói';
    form(action+' '+p.name+'?',`<p>${p.is_active?'Người dùng sẽ không thể mua mới gói này. Các đăng ký hiện tại vẫn có hiệu lực.':'Người dùng có thể chọn mua gói này.'}</p>`,
      action,async()=>{
        Object.assign(p,await service.savePlan(p,{is_active:!p.is_active}));
        return 'Đã cập nhật trạng thái gói.';
      },p.is_active);
  }
  function confirmDeletePlan(p) {
    if(!isHiddenCustomPlan(p) || p.can_delete!==true)return;
    form('Xác nhận xóa gói dịch vụ',
      '<p>Bạn có chắc chắn muốn xóa vĩnh viễn gói <b>'+esc(p.name)+' ('+esc(p.code)+')</b>?</p>'+
      '<p>Không có lượt đăng ký hoặc đơn hàng liên quan.</p>'+
      '<p>Hành động này không thể hoàn tác.</p>',
      'Xóa vĩnh viễn',async()=>{
        try {
          await service.deletePlan(p.id);
        } catch(err) {
          // Reload eligibility after a conflict or an uncertain network response.
          dialog.close();
          await init();
          toast(err.message);
          return;
        }
        data.plans=data.plans.filter(plan=>plan.id!==p.id);
        return 'Đã xóa gói '+p.name+'.';
      },true,'Hủy bỏ');
  }
  function choosePeriod() {
    const [a,b]=range();
    form('Khoảng thời gian',`<div class="choices">${['7','30','90'].map(n=>button('preset',n+' ngày','',n===period?'selected':'','data-days="'+n+'"')).join('')}</div>
      <div class="pair"><label>Từ ngày<input type="date" name="start" value="${a}" required max="${day()}"></label>
      <label>Đến ngày<input type="date" name="end" value="${b}" required max="${day()}"></label></div>
      <small>Giờ Việt Nam (UTC+7). Thống kê doanh thu theo ngày thanh toán thành công.</small>`,
      'Áp dụng', f=>{
        if(f.start>f.end)throw new Error('Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.');
        if(Date.parse(f.end)-Date.parse(f.start)>365*86400000)throw new Error('Chọn tối đa 366 ngày.');
        from=f.start;to=f.end;
        period=['7','30','90'].find(n=>to===day()&&from===shift(to,1-Number(n)))||'custom';
        current=1;return 'Đã cập nhật thời gian.';
      });
    el('form').oninput=()=>dialog.querySelectorAll('.choices button').forEach(b=>b.classList.remove('selected'));
  }
  function csv() {
    const rows=page==='payments'?filtered():page==='revenue'?paid(transactions()):transactions();
    if(!rows.length)return toast('Không có dữ liệu để xuất.');
    const lines=[['Mã đơn','Mã tham chiếu','Tên khách hàng','Email','Gói','Số tiền (VNĐ)','Trạng thái','Thời gian (UTC+7)','Biên nhận']];
    rows.forEach(t=>lines.push([t.order_code,t.txn_ref,userOf(t).full_name,userOf(t).email,t.plan,t.amount_vnd,
      label[t.status],stamp(t.paid_at||t.created_at),t.invoice_no]));
    const quote=x=>'"'+String(x ?? '').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
    const blob=new Blob(['\uFEFF'+lines.map(row=>row.map(quote).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='CloudDS_'+(page==='revenue'?'doanh_thu':'giao_dich')+'_'+range().join('_')+'.csv';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),15000);
  }

  document.addEventListener('click',event=>{
    const target=event.target.closest('[data-action]');
    if(!target||busy)return;
    const {action,id,days}=target.dataset;
    if (!data) return;
    const u=byId(data.users,id), p=byId(data.plans,id);
    switch(action) {
      case 'menu':
        menu(el('shade').hidden);
        if(el('shade').hidden)el('openMenu').focus();
        break;
      case 'close': dialog.close();break;
      case 'period': choosePeriod();break;
      case 'preset':
        el('form').elements.start.value=shift(day(),1-Number(days));el('form').elements.end.value=day();
        dialog.querySelectorAll('.choices button').forEach(b=>b.classList.toggle('selected',b===target));break;
      case 'clear': query=status=planId='';current=1;render();break;
      case 'prev': current--;drawRows();break;
      case 'next': current++;drawRows();break;
      case 'person': account(u);break;
      case 'transaction': transaction(byId(data.payments,id));break;
      case 'toggle-user': toggleUser(u);break;

      case 'new-admin': addAdmin();break;
      case 'new-plan': editPlan();break;
      case 'edit-plan': editPlan(p);break;
      case 'toggle-plan': togglePlan(p);break;
      case 'delete-plan': confirmDeletePlan(p);break;
      case 'csv': csv();break;
      case 'refresh':
        init();
        break;
      case 'logout':
        form('Đăng xuất?','<p>Bạn sẽ rời khỏi khu vực quản trị.</p>','Đăng xuất',async()=>{
          await api.post('/auth/logout',{});location.replace('login.html?v=9');
        });break;
    }
  });
  document.addEventListener('input',e=>{
    if(e.target.id==='query'){query=e.target.value;current=1;drawRows();}
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='status')status=e.target.value;
    else if(e.target.id==='package')planId=e.target.value;
    else return;
    current=1;drawRows();
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!el('shade').hidden)menu(false);});
  dialog.addEventListener('close',()=>{
    if(!dialog.open)dialog.replaceChildren();
  });
  dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
  el('nav').addEventListener('click',e=>{if(e.target.closest('a'))menu(false);});
  window.addEventListener('hashchange',()=>{if(data)navigate();});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
  init();
})();

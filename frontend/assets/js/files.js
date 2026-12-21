/** Files + trash real operations over /api/v1; no fake local Blob data. */
(() => {
  'use strict';
  const app = window.CloudDS, api=app.api, ui=app.ui, $=ui.$;
  const PAGE_SIZE = 20;
  const query=new URLSearchParams(location.search);
  const isTrash=document.body.dataset.page==='trash';
  if (!['files','trash'].includes(document.body.dataset.page)) return;
  let parentId=query.get('parent_id') || 'root';
  let term=(query.get('search') || '').trim();
  let page=1;
  let state=null, revision=0, accountId;
  let busy=false;
  const errorBox=isTrash?'#trash-error':'#file-error';
  const list=$(isTrash?'#trash-list':'#file-list');
  let modalAction=null;
  function showError(message, selector=errorBox) {
    ui.notice(message,'danger',selector);
  }
  function button(label, iconName, action, danger=false) {
    const b=ui.el('button',`small-action${danger?' danger':''}`);
    b.type='button'; b.title=label; b.setAttribute('aria-label',label); b.append(ui.svg(iconName),ui.el('span','',label));
    b.addEventListener('click',action); return b;
  }
  const folderUrl=id=>id==='root'?'files.html':'files.html?parent_id='+encodeURIComponent(id);
  function row(item,kind) {
    const folder=kind==='folder';
    const image=!folder && item.mime_type?.startsWith('image/');
    const entry=ui.el('div','storage-row');
    const left=ui.el(folder&&!isTrash?'a':'div','storage-row-main');
    if(folder&&!isTrash) left.href=folderUrl(item.id);
    const mark=ui.el('span','file-badge '+(folder?'folder':image?'image':'document'));
    mark.append(ui.svg(folder?'folder':image?'image':'file'));
    const names=ui.el('div','storage-file-info');
    names.append(ui.el('strong','storage-name',item.name));
    if(isTrash) names.append(ui.el('span','storage-subtitle',(folder?'Thư mục':'Tệp')+' · Đã xóa '+ui.fmtDate(item.deleted_at)));
    else if(term && !folder) {
      const link=ui.el('a','storage-subtitle','Mở thư mục chứa tệp');
      link.href=folderUrl(item.parent_id);
      names.append(link);
    }
    left.append(mark,names);
    entry.append(left);
    const actions=ui.el('div','storage-actions');
    if(isTrash) {
      actions.append(button('Khôi phục','clock',()=>removeRow(item,kind,'restore')),
        button('Xóa vĩnh viễn','trash',()=>removeRow(item,kind,'purge'),true));
    } else {
      entry.append(ui.el('span','file-size',folder?'Thư mục':ui.fmtBytes(item.size_bytes)),
        ui.el('span','file-date',ui.fmtDate(item.updated_at||item.created_at)));
      if(folder) {
        const open=ui.el('a','small-action');
        open.href=folderUrl(item.id);
        open.title='Mở thư mục';
        open.setAttribute('aria-label','Mở thư mục '+item.name);
        open.append(ui.svg('arrow'),ui.el('span','','Mở'));
        actions.append(open);
      } else actions.append(button('Tải xuống','download',()=>perform(()=>api.download('/files/'+encodeURIComponent(item.id)+'/download',item.name),'Đã gửi yêu cầu tải xuống.')));
      const details=ui.el('details','item-actions');
      const toggle=ui.el('summary','small-action');
      toggle.title='Thao tác với '+item.name;
      toggle.setAttribute('aria-label',toggle.title);
      toggle.append(ui.svg('more'));
      const menu=ui.el('div','action-menu');
      menu.append(button('Đổi tên','file',()=>openNameDialog(item,kind)),
        button('Di chuyển','folder',()=>openMoveDialog(item,kind)));
      if(!folder) menu.append(button('Thông tin','info',()=>showFileInfo(item)));
      menu.append(button('Xóa','trash',()=>removeRow(item,kind,'trash'),true));
      details.append(toggle,menu);
      details.addEventListener('toggle',()=>{
        if(!details.open) return;
        const rect=toggle.getBoundingClientRect();
        menu.classList.toggle('above',rect.bottom+menu.offsetHeight+16>window.innerHeight && rect.top>menu.offsetHeight);
      });
      actions.append(details);
    }
    entry.append(actions);
    return entry;
  }
  function closeActions(except) {
    document.querySelectorAll('.item-actions[open]').forEach(menu=>{if(menu!==except)menu.open=false;});
  }
  document.addEventListener('click',event=>closeActions(event.target.closest('summary')?.parentElement));
  document.addEventListener('keydown',event=>{if(event.key==='Escape')closeActions();});
  async function perform(callback, message) {
    try { await callback(); if(message) ui.toast(message); }
    catch(error) {showError(ui.errorMessage(error));}
  }
  // Retry only when the CSRF guard rejected the request before it ran.
  async function write(request) {
    try { return await request(); }
    catch(error) {
      if(error.status!==403 || error.code!=='CSRF_INVALID') throw error;
      await api.csrf(true);
      const data=await api.get('/auth/me');
      if((data.user||data).id!==accountId) {
        api.clearCsrf();
        throw new api.ApiError('Tài khoản đã thay đổi. Vui lòng tải lại trang.',403);
      }
      return request();
    }
  }
  function setBusy(value) {
    busy=value;
    for(const control of document.querySelectorAll('.storage-actions button, #empty-trash, #upload-button, #create-folder, #sort')) {
      control.disabled=value;
    }
    $('.new-button')?.setAttribute('aria-disabled',String(value));
    if(state) updatePager();
  }
  function updatePager() {
    const pages=Math.max(1,Math.ceil(state.total/PAGE_SIZE));
    $(isTrash?'#trash-pagination':'#files-pagination').hidden=pages<=1;
    $(isTrash?'#trash-page':'#page-indicator').textContent='Trang '+page+' / '+pages;
    $(isTrash?'#trash-prev':'#page-prev').disabled=busy || page<=1;
    $(isTrash?'#trash-next':'#page-next').disabled=busy || page>=pages;
  }
  function render() {
    list.replaceChildren();
    if(isTrash) {
      state.files.forEach(item=>list.append(row(item,item.type)));
      $('#trash-empty').hidden=state.files.length>0;
    } else {
      const folders=term && page!==1?[]:state.folders;
      if($('#sort').value==='name:desc') folders.slice().reverse().forEach(folder=>list.append(row(folder,'folder')));
      else folders.forEach(folder=>list.append(row(folder,'folder')));
      state.files.forEach(file=>list.append(row(file,'file')));
      const count=state.files.length+folders.length;
      $('#result-count').textContent=count+' mục';
      $('#empty-state').hidden=count>0;
    }
    updatePager();
    if(busy) list.querySelectorAll('button').forEach(button=>{button.disabled=true;});
  }
  async function reload() {
    const ticket=++revision;
    $(errorBox).hidden=true;
    list.replaceChildren(ui.el('p','content-muted','Đang tải danh sách…'));
    state=null;
    $(isTrash?'#trash-empty':'#empty-state').hidden=true;
    $(isTrash?'#trash-pagination':'#files-pagination').hidden=true;
    const args={page,page_size:PAGE_SIZE};
    if(!isTrash) {
      $('#files-title').textContent=term?'Tệp tìm thấy: “'+term+'”':parentId==='root'?'Tệp và thư mục ở gốc':'Nội dung thư mục';
      [args.sort,args.order]=$('#sort').value.split(':');
      if(term) args.search=term;
      else args.parent_id=parentId;
    }
    try {
      const [response,folders]=await Promise.all([
        api.page((isTrash?'/trash?':'/files?')+api.qs(args)),
        isTrash?[]:app.folders.list(parentId)
      ]);
      if(ticket!==revision) return;
      if(!Array.isArray(response.data) || !Array.isArray(folders)) throw new Error('Không đọc được danh sách.');
      const total=response.meta?.total??response.data.length;
      const pages=Math.max(1,Math.ceil(total/PAGE_SIZE));
      if(page>pages) { page=pages; return reload(); }
      state={files:response.data,total,
        folders:term?folders.filter(f=>f.name.toLocaleLowerCase('vi').includes(term.toLocaleLowerCase('vi'))):folders};
      render();
    } catch(error) {
      if(ticket!==revision) return;
      state=null;
      const retry=ui.el('button','btn btn-light-outline','Thử lại');
      retry.type='button';
      retry.onclick=reload;
      list.replaceChildren(retry);
      showError(ui.errorMessage(error));
    }
  }
  function refreshQuota() {
    ui.refreshQuota().catch(error=>ui.notice('Không thể cập nhật dung lượng. '+ui.errorMessage(error)));
  }
  async function emptyTrash() {
    if(busy || !confirm('Xóa VĨNH VIỄN mọi tệp và thư mục trong thùng rác? Không thể khôi phục dữ liệu.')) return;
    const control=$('#empty-trash'), label=control.textContent;
    setBusy(true);
    control.textContent='Đang xóa…';
    let failure;
    try {
      const snapshot=[];
      for(let batch=1;;batch++) {
        const data=await api.get('/trash?page='+batch+'&page_size=100');
        snapshot.push(...data);
        if(data.length<100) break;
      }
      for(const [index,item] of snapshot.entries()) {
        control.textContent='Đang xóa '+(index+1)+'/'+snapshot.length+'…';
        const kind=item.type==='folder'?'folders':'files';
        await write(()=>api.delete('/trash/'+kind+'/'+encodeURIComponent(item.id)));
      }
      ui.toast('Đã dọn thùng rác.');
    } catch(error) { failure=error; }
    finally {
      page=1;
      refreshQuota();
      await reload();
      control.textContent=label;
      setBusy(false);
      if(failure) showError(ui.errorMessage(failure));
    }
  }
  // Breadcrumb is resolved server-side: the list API returns only immediate children,
  // so traversing every directory from the browser would be slow and incomplete.
  async function loadBreadcrumb() {
    const container = $('#folder-breadcrumb');
    if (!container) return null;
    let loadError = null;
    container.setAttribute('role', 'navigation');
    container.setAttribute('aria-label', 'Đường dẫn thư mục');
    const parts = [{ id: 'root', name: 'Tệp của tôi' }];
    try {
      if (parentId !== 'root') {
        const ancestors = await api.get(`/folders/${encodeURIComponent(parentId)}/breadcrumb`);
        if (!Array.isArray(ancestors) || !ancestors.length || ancestors.at(-1)?.id !== parentId) {
          throw new Error('Máy chủ chưa trả về đường dẫn thư mục hợp lệ.');
        }
        const visited = new Set(['root']);
        for (const item of ancestors) {
          if (typeof item.id !== 'string' || typeof item.name !== 'string' || !item.name.trim() || visited.has(item.id)) {
            throw new Error('Đường dẫn thư mục không hợp lệ.');
          }
          visited.add(item.id);
          parts.push({ id: item.id, name: item.name });
        }
      }
      currentPath=parts;
      container.replaceChildren();
      parts.forEach((item, index) => {
        if (index) container.append(ui.el('span', 'breadcrumb-divider', '/'));
        const link = ui.el('a', '', item.name);
        link.href = item.id === 'root' ? 'files.html' : `files.html?parent_id=${encodeURIComponent(item.id)}`;
        if (index === parts.length - 1 && !term) link.setAttribute('aria-current', 'page');
        container.append(link);
      });
      if (term) {
        container.append(ui.el('span', 'breadcrumb-divider', '/'), ui.el('span', '', 'Kết quả tìm kiếm'));
      }
    } catch (error) {
      // Never pretend we know the folder path if ownership, deletion or lookup fails.
      container.replaceChildren();
      const root = ui.el('a', '', 'Tệp của tôi'); root.href = 'files.html';
      container.append(root, ui.el('span', 'breadcrumb-divider', '/'),
        ui.el('span', 'breadcrumb-error', 'Không thể tải đường dẫn thư mục'));
      loadError = 'Không thể tải đường dẫn thư mục: ' + ui.errorMessage(error);
    } finally {
      container.setAttribute('data-breadcrumb-ready', 'true');
      container.scrollLeft=container.scrollWidth;
    }
    return loadError;
  }
  async function showFileInfo(item){
    try {
      const detail=await api.get(`/files/${encodeURIComponent(item.id)}`);
      alert(`THÔNG TIN TỆP\nTên: ${detail.name}\nDung lượng: ${ui.fmtBytes(detail.size_bytes)}\nLoại: ${detail.mime_type||'Không rõ'}\nTải lên: ${ui.fmtDate(detail.created_at)}\nCập nhật: ${ui.fmtDate(detail.updated_at)}`);
    }catch(error){showError(ui.errorMessage(error));}
  }
  async function removeRow(item,kind,action) {
    if(busy) return;
    const name=kind==='folder'?'thư mục':'tệp';
    if(action==='trash' && !confirm('Chuyển '+name+' “'+item.name+'” vào thùng rác?')) return;
    if(action==='purge' && !confirm('Xóa vĩnh viễn “'+item.name+'”'+(kind==='folder'?' và toàn bộ nội dung':'')+'? Không thể hoàn tác.')) return;
    const path=(isTrash?'/trash':'')+(kind==='folder'?'/folders/':'/files/')+encodeURIComponent(item.id);
    $(errorBox).hidden=true;
    setBusy(true);
    const ticket=revision;
    ui.toast(action==='restore'?'Đang khôi phục…':'Đang xóa…');
    try {
      await write(()=>action==='restore'?api.post(path+'/restore',{}):api.delete(path));
      if(action==='purge') refreshQuota();
      ui.toast({trash:'Đã chuyển vào thùng rác.',restore:'Đã khôi phục.',purge:'Đã xóa vĩnh viễn.'}[action]);
      // A restored folder can reveal other deleted children. Refresh those results.
      if(!state || ticket!==revision || kind==='folder' && (isTrash || term)) {
        await reload();
        return;
      }
      if(!isTrash && kind==='folder') {
        state.folders=state.folders.filter(x=>x.id!==item.id);
      } else {
        const refill=state.total>page*PAGE_SIZE;
        state.files=state.files.filter(x=>x.id!==item.id);
        state.total--;
        if(!state.files.length && page>1 && !refill) { page--; await reload(); return; }
        if(refill) { render(); await reload(); return; }
      }
      render();
    } catch(error) {
      showError(ui.errorMessage(error));
      ui.toast('Chưa hoàn tất thao tác.');
    } finally { setBusy(false); }
  }
  function showModal(title,label,initial,action){
    modalAction=action;
    $('#item-name').maxLength=255;
    $('#item-name').placeholder='';
    $('#item-confirm').textContent='Lưu';
    $('#item-confirm').disabled=false;
    $('#item-modal-title').textContent=title;$('#item-name-label').textContent=label;
    const input=$('#item-name');input.value=initial;input.hidden=false;input.required=true;
    $('#item-modal-error').textContent='';$('#item-modal').classList.add('is-visible');
    $('#item-modal').setAttribute('aria-hidden','false');setTimeout(()=>{if(!input.hidden) input.focus();},20);
  }
  function closeModal(){
    modalAction=null;
    $('#item-modal').classList.remove('is-visible');$('#item-modal').setAttribute('aria-hidden','true');
    const select=$('#destination-select');if(select)select.remove();
    $('#item-name').hidden=false;
  }
  function openNameDialog(item,kind){
    showModal('Đổi tên '+(kind==='folder'?'thư mục':'tệp'),'Tên mới',item.name,async name=>{
      await write(()=>api.patch(`/${kind==='folder'?'folders':'files'}/${encodeURIComponent(item.id)}`,{name}));
      await reload();ui.toast('Đã đổi tên.');
    });
  }
  let currentPath=[];
  function openPath() {
    const initial='/'+currentPath.slice(1).map(f=>f.name).join('/');
    showModal('Đi đến thư mục','Đường dẫn từ thư mục gốc',initial,async value=>{
      const folder=await write(()=>api.post('/folders/resolve',{path:value}));
      location.href=folderUrl(folder.id);
    });
    $('#item-name').removeAttribute('maxlength');
    $('#item-name').placeholder='/Tài liệu/Học kỳ 1';
    $('#item-confirm').textContent='Đi đến';
  }
  function openMoveDialog(item,kind) {
    let target=null, ticket=0;
    const submit=$('#item-confirm');
    showModal('Di chuyển '+item.name,'Thư mục đích','',async ()=>{
      if(!target || target===item.parent_id) throw new Error('Hãy chọn một thư mục khác.');
      await write(()=>api.patch('/'+kind+'s/'+encodeURIComponent(item.id),{parent_id:target}));
      await reload();
      ui.toast('Đã di chuyển.');
    });
    const input=$('#item-name');
    input.hidden=true;
    input.required=false;
    submit.textContent='Di chuyển đến đây';
    const box=ui.el('div','move-browser');
    box.id='destination-select';
    input.after(box);
    async function browse(parts) {
      const id=parts.at(-1).id, load=++ticket;
      target=null; box.value=''; submit.disabled=true;
      $('#item-modal-error').textContent='';
      const path=ui.el('div','move-path');
      parts.forEach((part,i)=>{
        if(i) path.append(ui.el('span','','/'));
        const crumb=ui.el('button','',part.name);
        crumb.type='button';
        crumb.onclick=()=>browse(parts.slice(0,i+1));
        path.append(crumb);
      });
      const options=ui.el('div','move-options');
      options.textContent='Đang tải thư mục…';
      box.replaceChildren(path,options);
      try {
        const dirs=await app.folders.list(id);
        if(load!==ticket || !box.isConnected) return;
        options.replaceChildren();
        for(const dir of dirs) {
          if(kind==='folder' && dir.id===item.id) continue;
          const next=button(dir.name,'folder',()=>browse([...parts,dir]));
          next.append(ui.svg('chevron'));
          options.append(next);
        }
        if(!options.childElementCount) options.textContent='Không có thư mục con.';
        box.value=target=id;
        submit.disabled=id===item.parent_id;
      } catch(error) {
        if(load===ticket && box.isConnected) options.textContent=ui.errorMessage(error);
      }
    }
    browse([{id:'root',name:'Tệp của tôi'}]);
  }
  async function createFolder(){
    showModal('Tạo thư mục mới','Tên thư mục','',async name=>{
      await write(()=>app.folders.create(name,parentId));await reload();ui.toast('Đã tạo thư mục.');
    });
  }
  async function uploadSelected(files) {
    const selected=Array.from(files||[]);
    if(!selected.length || busy) return;
    const status=$('#upload-status');
    status.hidden=false;
    $(errorBox).hidden=true;
    setBusy(true);
    const failed=[];
    let count=0, refresh=!state || term || page!==1 || $('#sort').value!=='created_at:desc';
    const ticket=revision;
    try {
      for(const [index,file] of selected.entries()) {
        status.textContent='Đang tải '+(index+1)+'/'+selected.length+' · '+file.name;
        if(file.size>100*1024*1024) { failed.push(file.name+' vượt giới hạn 100 MB.'); continue; }
        const form=new FormData();
        form.append('file',file,file.name);
        form.append('parent_id',parentId);
        try {
          const created=await write(()=>api.upload('/files',form));
          count++;
          if(!refresh && ticket===revision && created?.id && state) {
            state.files=[created,...state.files].slice(0,PAGE_SIZE);
            state.total++;
            render();
          } else refresh=true;
        } catch(error) {
          failed.push(file.name+' — '+ui.errorMessage(error));
          if(!error.status || [401,403,429].includes(error.status) || error.status>=500) {
            if(index+1<selected.length) failed.push('Chưa gửi '+(selected.length-index-1)+' tệp còn lại.');
            break;
          }
        }
      }
      status.textContent='Đã tải lên '+count+'/'+selected.length+' tệp.';
      if(count) {
        refreshQuota();
        if(refresh || ticket!==revision) await reload();
      }
      if(failed.length) showError(failed.join(' · '));
    } finally { setBusy(false); }
  }
  (async()=>{
    const user=await ui.initWorkspace();
    if(!user) { list.replaceChildren(); return; }
    accountId=user.id;
    const previous=$(isTrash?'#trash-prev':'#page-prev'), next=$(isTrash?'#trash-next':'#page-next');
    previous.addEventListener('click',()=>{if(!busy && page>1){page--;reload();}});
    next.addEventListener('click',()=>{if(!busy && state && page*PAGE_SIZE<state.total){page++;reload();}});
    if(isTrash) {
      $('#empty-trash').addEventListener('click',emptyTrash);
      await reload();
      return;
    }
    $('#sort').addEventListener('change',()=>{page=1;reload();});
    $('#create-folder').addEventListener('click',createFolder);
    const input=$('#upload-input');
    const pick=event=>{ event.preventDefault(); if(!busy) input.click(); };
    $('#upload-button').addEventListener('click',pick);
    $('.new-button')?.addEventListener('click',pick);
    input.addEventListener('change',()=>{uploadSelected(input.files);input.value='';});
    if(query.has('upload')) {
      $('#upload-status').hidden=false;
      $('#upload-status').textContent='Nhấn “Tải lên” hoặc kéo tệp vào danh sách bên dưới.';
      $('#upload-button').focus();
    }
    $('#open-path').addEventListener('click',openPath);
    const zone=$('#files-zone');
    zone.addEventListener('dragover',event=>{event.preventDefault();if(!busy)zone.classList.add('drag-over');});
    zone.addEventListener('dragleave',()=>zone.classList.remove('drag-over'));
    zone.addEventListener('drop',event=>{event.preventDefault();zone.classList.remove('drag-over');uploadSelected(event.dataTransfer.files);});
    $('#item-cancel').addEventListener('click',closeModal);$('#item-modal-x').addEventListener('click',closeModal);
    $('#item-modal').addEventListener('click',ev=>{if(ev.target.id==='item-modal')closeModal();});
    document.addEventListener('keydown',ev=>{if(ev.key==='Escape')closeModal();});
    $('#item-form').addEventListener('submit',async ev=>{
      ev.preventDefault();if(!modalAction || $('#item-confirm').disabled)return;
      const value=($('#destination-select')?.value??$('#item-name').value).trim();
      if(!value){$('#item-modal-error').textContent='Vui lòng nhập/chọn thông tin hợp lệ.';return;}
      const submit=$('#item-confirm');submit.disabled=true;
      try{await modalAction(value);closeModal();}
      catch(error){$('#item-modal-error').textContent=ui.errorMessage(error);}
      finally{submit.disabled=false;}
    });
    if(term){$('#file-error').hidden=true;$('#page-subtitle').textContent='Tìm toàn bộ tệp theo tên; thư mục được lọc trong vị trí đang mở.';}
    const [breadcrumbError] = await Promise.all([loadBreadcrumb(),reload()]);
    if (breadcrumbError && $('#file-error').hidden) showError(breadcrumbError);
  })().catch(error=>{list.replaceChildren();showError(ui.errorMessage(error));});
})();

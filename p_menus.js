// ===================================================
// p_menus.js — Menu page (i18n + formatPrice + Tax)
// ===================================================

// ---- Tag (category) ordering: optional numeric `sortOrder`, others keep original order after ----
function getCatsSorted() {
  const all = DB.getAll('categories');
  const idx = new Map(all.map((c, i) => [c.id, i]));
  return all.slice().sort((a, b) => {
    const sa = typeof a.sortOrder === 'number' ? a.sortOrder : Infinity;
    const sb = typeof b.sortOrder === 'number' ? b.sortOrder : Infinity;
    if (sa === sb) return idx.get(a.id) - idx.get(b.id);
    return sa < sb ? -1 : 1;
  });
}

(function bindTagDrag() {
  if (window._tagDragBound) return;
  window._tagDragBound = true;
  let dragId = null;
  const rowOf = el => (el && el.closest ? el.closest('[data-cid]') : null);
  document.addEventListener('dragstart', e => {
    const row = rowOf(e.target); if (!row) return;
    dragId = parseInt(row.dataset.cid);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragId)); } catch (_) {}
    setTimeout(() => row.style.opacity = '0.4', 0);
  });
  document.addEventListener('dragend', () => {
    dragId = null;
    document.querySelectorAll('[data-cid]').forEach(x => { x.style.opacity = ''; x.style.outline = ''; });
  });
  document.addEventListener('dragover', e => {
    if (dragId === null) return;
    const row = rowOf(e.target); if (!row) return;
    e.preventDefault();
    document.querySelectorAll('[data-cid]').forEach(x => x.style.outline = '');
    if (parseInt(row.dataset.cid) !== dragId) row.style.outline = '2px dashed var(--primary)';
  });
  document.addEventListener('drop', e => {
    if (dragId === null) return;
    const row = rowOf(e.target); if (!row) return;
    e.preventDefault();
    const from = dragId, to = parseInt(row.dataset.cid);
    dragId = null;
    if (from === to) return;
    const before = getCatsSorted().map(c => c.id);
    const fi = before.indexOf(from), ti0 = before.indexOf(to);
    const order = before.filter(id => id !== from);
    let ti = order.indexOf(to);
    if (ti0 > fi) ti += 1;
    order.splice(ti, 0, from);
    order.forEach((id, i) => {
      const c = DB.getById('categories', id);
      if (c && c.sortOrder !== i) DB.update('categories', id, { sortOrder: i });
    });
    Router.render();
    openTagManagerModal();
  });
})();

// ---- Recipe ingredient ordering (drag & drop) ----
// Uses an optional `sortOrder` field on recipe rows; rows without it keep insertion order (placed last).
function sortRecipesList(list) {
  const idx = new Map(DB.getAll('recipes').map((x, i) => [x.id, i]));
  return list.slice().sort((a, b) => {
    const sa = typeof a.sortOrder === 'number' ? a.sortOrder : Infinity;
    const sb = typeof b.sortOrder === 'number' ? b.sortOrder : Infinity;
    if (sa === sb) return idx.get(a.id) - idx.get(b.id);
    return sa < sb ? -1 : 1;
  });
}

function bindRecipeDrag(host, getMenuId, redraw) {
  if (!host || host._recipeDragBound) return;
  host._recipeDragBound = true;
  let dragId = null;
  const rowOf = el => (el && el.closest ? el.closest('[data-rid]') : null);
  host.addEventListener('dragstart', e => {
    const row = rowOf(e.target); if (!row) return;
    dragId = parseInt(row.dataset.rid);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragId)); } catch (_) {}
    setTimeout(() => row.style.opacity = '0.4', 0);
  });
  host.addEventListener('dragend', () => {
    dragId = null;
    host.querySelectorAll('[data-rid]').forEach(x => { x.style.opacity = ''; x.style.outline = ''; });
  });
  host.addEventListener('dragover', e => {
    if (dragId === null) return;
    const row = rowOf(e.target); if (!row) return;
    e.preventDefault();
    host.querySelectorAll('[data-rid]').forEach(x => x.style.outline = '');
    if (parseInt(row.dataset.rid) !== dragId) row.style.outline = '2px dashed var(--primary)';
  });
  host.addEventListener('drop', e => {
    if (dragId === null) return;
    const row = rowOf(e.target); if (!row) return;
    e.preventDefault();
    const from = dragId, to = parseInt(row.dataset.rid);
    dragId = null;
    if (from !== to) {
      const menuId = getMenuId();
      const before = sortRecipesList(DB.getAll('recipes').filter(x => x.menuId === menuId)).map(x => x.id);
      const fi = before.indexOf(from), ti0 = before.indexOf(to);
      const order = before.filter(id => id !== from);
      let ti = order.indexOf(to);
      if (ti0 > fi) ti += 1;
      order.splice(ti, 0, from);
      order.forEach((id, i) => {
        const rec = DB.getById('recipes', id);
        if (rec && rec.sortOrder !== i) DB.update('recipes', id, { sortOrder: i });
      });
    }
    redraw();
  });
}

function getMenuSortMode() { return localStorage.getItem('fc_sort_menus') || 'custom'; }

function sortMenusList(list, mode) {
  const arr = list.slice();
  const idx = new Map(DB.getAll('menus').map((m, i) => [m.id, i]));
  const byOrig = (a, b) => (idx.get(a.id) ?? 0) - (idx.get(b.id) ?? 0);
  const gpOf = m => {
    if (!m.sellingPrice) return -Infinity;
    const c = DB.menuCost(m.id);
    return (m.sellingPrice - c) / m.sellingPrice;
  };
  const num = (fn, dir) => (a, b) => (dir * (fn(a) - fn(b))) || byOrig(a, b);
  switch (mode) {
    case 'name': return arr.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th') || byOrig(a, b));
    case 'cost_asc': return arr.sort(num(m => DB.menuCost(m.id), 1));
    case 'cost_desc': return arr.sort(num(m => DB.menuCost(m.id), -1));
    case 'price_asc': return arr.sort(num(m => m.sellingPrice || 0, 1));
    case 'price_desc': return arr.sort(num(m => m.sellingPrice || 0, -1));
    case 'gp_asc': return arr.sort(num(gpOf, 1));
    case 'gp_desc': return arr.sort(num(gpOf, -1));
    default: // custom: menus never ordered keep original order and go after ordered ones
      return arr.sort((a, b) => {
        const sa = typeof a.sortOrder === 'number' ? a.sortOrder : Infinity;
        const sb = typeof b.sortOrder === 'number' ? b.sortOrder : Infinity;
        if (sa === sb) return byOrig(a, b);
        return sa < sb ? -1 : 1;
      });
  }
}

// Persist filter/search across re-renders (Firestore snapshots call Router.render())
// Grid/List view toggle (shared by menus & sets pages)
window.toggleViewMode = window.toggleViewMode || ((page, mode) => {
  localStorage.setItem(`fc_view_mode_${page}`, mode);
  Router.render();
});

// Open the ingredient editor with a "back" button that returns to the caller
window.openIngredientWithBack = function (ingId, label, backFn) {
  const orig = Modal.close;
  Modal.close = function () { Modal.close = orig; orig.call(Modal); if (backFn) setTimeout(backFn, 60); };
  openIngredientModal(ingId);
  const body = document.getElementById('modalBody');
  if (body) body.insertAdjacentHTML('afterbegin', `<button type="button" class="btn btn-ghost btn-sm" style="margin-bottom:12px;border:1px solid var(--border)" onclick="Modal.close()">← กลับ${label || ''}</button>`);
};

let _menuFilterCatId = 0, _menuSearch = '';

function renderMenus(container) {
  let filterCatId = _menuFilterCatId, search = _menuSearch;
  if (filterCatId > 0 && !DB.getAll('categories').some(c => c.id === filterCatId)) filterCatId = _menuFilterCatId = 0;
  // State for bulk selection
  const selectedMenus = new Set();

  window.toggleSelectMenu = (id, checked) => {
    if (checked) selectedMenus.add(id);
    else selectedMenus.delete(id);
    const toolbar = document.getElementById('menuBulkToolbar');
    if (toolbar) toolbar.style.display = selectedMenus.size > 0 ? 'flex' : 'none';
    const countEl = document.getElementById('menuSelectedCount');
    if (countEl) countEl.textContent = `${selectedMenus.size} ${t('cat_menus')}`;
    const btn = document.getElementById('menuBulkBtn');
    if (btn) btn.querySelector('span').textContent = `${t('menu_bulk_cat')} (${selectedMenus.size})`;
    const delBtn = document.getElementById('menuBulkDelBtn');
    if (delBtn) delBtn.querySelector('span').textContent = `ลบที่เลือก (${selectedMenus.size})`;

    // Update visual
    const row = document.getElementById('mcard-' + id);
    if (row) {
      if (checked) row.classList.add('selected-row'); else row.classList.remove('selected-row');
    }
  };

  window.menuSelectAll = (checked) => {
    const menus = DB.getAll('menus');
    let mList = menus;
    if (filterCatId === -1) mList = mList.filter(m => m.flagged); else if (filterCatId) mList = mList.filter(m => m.categoryId === filterCatId);
    if (search) mList = mList.filter(m => m.name.includes(search));

    mList.forEach(m => {
      toggleSelectMenu(m.id, checked);
      const cb = document.getElementById('mcb-' + m.id);
      if (cb) cb.checked = checked;
    });
  };

  function draw() {
    const cats = getCatsSorted();
    let menus = DB.getAll('menus');
    const viewMode = localStorage.getItem('fc_view_mode_menus') || 'grid';

    if (filterCatId === -1) menus = menus.filter(m => m.flagged); else if (filterCatId) menus = menus.filter(m => m.categoryId === filterCatId);
    if (search) menus = menus.filter(m => m.name.includes(search));
    const sortMode = getMenuSortMode();
    menus = sortMenusList(menus, sortMode);
    const canDrag = sortMode === 'custom';

    const gridEl = document.getElementById('menuGrid');
    gridEl.className = viewMode === 'grid' ? 'grid-3' : 'list-container';

    gridEl.innerHTML = menus.map(m => {
      const cat = cats.find(c => c.id === m.categoryId);
      const cost = DB.menuCost(m.id);
      const gp = m.sellingPrice ? (_settings.calcMethod === 'markup' ? (m.sellingPrice > 0 ? ((cost / m.sellingPrice) * 100).toFixed(1) : 0) : (((m.sellingPrice - cost) / m.sellingPrice) * 100).toFixed(1)) : null;
      let gpColor = 'var(--text-muted)';
      if (gp) {
        if (_settings.calcMethod === 'markup') {
          gpColor = gp <= 40 ? 'var(--success)' : gp <= 60 ? 'var(--warning)' : 'var(--danger)';
        } else {
          gpColor = gp >= 60 ? 'var(--success)' : gp >= 40 ? 'var(--warning)' : 'var(--danger)';
        }
      }
      const gpLabel = _settings.calcMethod === 'markup' ? 'Cost' : 'Margin';

      if (viewMode === 'list') {
        return `<div class="menu-list-row ${selectedMenus.has(m.id) ? 'selected-row' : ''}" id="mcard-${m.id}" data-mid="${m.id}" ${canDrag ? 'draggable="true"' : ''} style="position:relative; padding-left:45px;${m.flagged ? 'outline:2px solid #facc15;background:rgba(250,204,21,.08);' : ''}${canDrag ? 'cursor:grab' : ''}">
          <div style="position:absolute;left:14px;top:50%;transform:translateY(-50%)">
             <input type="checkbox" class="form-checkbox" id="mcb-${m.id}" ${selectedMenus.has(m.id) ? 'checked' : ''} onchange="toggleSelectMenu(${m.id},this.checked)" />
          </div>
          <div class="menu-list-details">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">
              <div style="font-size:16px;font-weight:700">${m.menuType === 'set' ? '🍱 ' : ''}${m.name}</div>
              ${cat ? `<span class="badge badge-cat" style="background:${cat.color}22;color:${cat.color};padding:2px 8px;font-size:11px">${cat.icon} ${cat.name}</span>` : ''}
              ${m.menuType === 'set' ? `<span class="badge" style="background:#7c3aed22;color:#7c3aed;padding:2px 6px;font-size:10px">SET</span>` : ''}
            </div>
            <div style="font-size:12px;color:var(--text-muted)">${m.description || t('menu_no_desc')}</div>
            <button class="btn btn-ghost btn-sm mt-2" onclick="Router.navigate('recipes');setTimeout(()=>setRecipeMenu(${m.id}),80)" style="padding:4px 8px;font-size:11px">
              ${t('menu_view_recipe')}
            </button>
          </div>
          <div class="menu-list-stats">
            <div style="text-align:right">
              <div style="font-size:11px;color:var(--text-faint)">${t('menu_cost')}</div>
              <div style="font-size:18px;font-weight:800;color:var(--primary)">${formatPrice(cost)}</div>
            </div>
            <div style="text-align:right">
              <div style="font-size:11px;color:var(--text-faint)">${t('menu_selling')}</div>
              <div style="font-weight:600">${m.sellingPrice ? formatPrice(m.sellingPrice) : '-'}</div>

              ${cost > 0 ? `<div style="font-size:11px;color:var(--warning);margin-top:2px">${_settings.calcMethod === 'markup' ? t('suggested_price_markup') : t('suggested_price')} <strong>${formatPrice(cost / 0.3)}</strong></div>` : ''}
            </div>
            ${m.sellingPrice ? `<div style="text-align:right">
              <div style="font-size:11px;color:var(--text-muted)">Tax ${_settings.taxTakeOut}%: <b style="color:var(--text)">${formatPrice(m.sellingPrice * (1 + _settings.taxTakeOut / 100))}</b></div>
              <div style="font-size:11px;color:var(--text-muted)">${_settings.taxDineIn}%: <b style="color:var(--text)">${formatPrice(m.sellingPrice * (1 + _settings.taxDineIn / 100))}</b></div>
            </div>` : ''}
          </div>
          <div class="menu-list-actions">
            <button class="btn btn-icon btn-ghost btn-sm" onclick="toggleMenuFlag(${m.id})" title="ไฮไลท์" style="color:${m.flagged ? '#facc15' : 'var(--text-faint)'}">${m.flagged ? '★' : '☆'}</button>
          <button class="btn btn-ghost btn-icon btn-sm" onclick="duplicateMenu(${m.id})" title="คัดลอก" style="color:var(--accent)">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
            <button class="btn btn-icon btn-ghost btn-sm" onclick="openMenuModal(${m.id})" title="${t('btn_edit')}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
            </button>
            <button class="btn btn-icon btn-sm" style="background:transparent;border:none;color:var(--danger)" onclick="deleteMenu(${m.id})" title="${t('btn_delete')}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
            </button>
          </div>
        </div>`;
      }

      return `<div class="card ${selectedMenus.has(m.id) ? 'selected-row' : ''}" id="mcard-${m.id}" data-mid="${m.id}" ${canDrag ? 'draggable="true"' : ''} style="position:relative; transition: all 0.2s;${m.flagged ? 'outline:2px solid #facc15;background:rgba(250,204,21,.08);' : ''}${canDrag ? 'cursor:grab' : ''}" onmouseenter="this.style.transform='translateY(-3px)'" onmouseleave="this.style.transform=''">
        <div style="position:absolute;top:14px;left:14px;z-index:10">
           <input type="checkbox" class="form-checkbox" id="mcb-${m.id}" ${selectedMenus.has(m.id) ? 'checked' : ''} onchange="toggleSelectMenu(${m.id},this.checked)" />
        </div>
        <div style="position:absolute;top:12px;right:12px;display:flex;gap:6px">
          <button class="btn btn-icon btn-ghost btn-sm" onclick="toggleMenuFlag(${m.id})" title="ไฮไลท์" style="color:${m.flagged ? '#facc15' : 'var(--text-faint)'}">${m.flagged ? '★' : '☆'}</button>
          <button class="btn btn-icon btn-ghost btn-sm" onclick="duplicateMenu(${m.id})" title="คัดลอก" style="color:var(--accent)">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
          </button>
          <button class="btn btn-icon btn-ghost btn-sm" onclick="openMenuModal(${m.id})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="btn btn-icon btn-sm" style="background:transparent;border:none;color:var(--danger)" onclick="deleteMenu(${m.id})">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
        </div>
        ${cat ? `<span class="badge badge-cat" style="background:${cat.color}22;color:${cat.color};margin-bottom:8px">${cat.icon} ${cat.name}</span>` : ''}
        ${m.menuType === 'set' ? `<span class="badge" style="background:#7c3aed22;color:#7c3aed;margin-bottom:8px;margin-left:4px">🍱 SET</span>` : ''}
        <div style="font-size:18px;font-weight:700;margin-bottom:4px">${m.name}</div>
        <div style="font-size:13px;color:var(--text-muted);margin-bottom:16px">${m.description || t('menu_no_desc')}</div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-top:1px solid var(--border);padding-top:12px">
          <div>
            <div style="font-size:11px;color:var(--text-faint)">${t('menu_cost')}</div>
            <div style="font-size:22px;font-weight:800;color:var(--primary)">${formatPrice(cost)}</div>
          </div>
          <div style="text-align:right">
            <div style="font-size:11px;color:var(--text-faint)">${t('menu_selling')}</div>
            <div style="font-weight:600">${m.sellingPrice ? formatPrice(m.sellingPrice) : '-'}</div>

            ${cost > 0 ? `<div style="font-size:11px;color:var(--warning);margin-top:2px">${_settings.calcMethod === 'markup' ? t('suggested_price_markup') : t('suggested_price')} <strong>${formatPrice(cost / 0.3)}</strong></div>` : ''}
            ${m.sellingPrice ? `<div style="font-size:11px;color:var(--text-muted);margin-top:2px">Tax ${_settings.taxTakeOut}%: <b style="color:var(--text)">${formatPrice(m.sellingPrice * (1 + _settings.taxTakeOut / 100))}</b> | ${_settings.taxDineIn}%: <b style="color:var(--text)">${formatPrice(m.sellingPrice * (1 + _settings.taxDineIn / 100))}</b></div>` : ''}
          </div>
        </div>
        <button class="btn btn-ghost btn-sm w-full mt-4" onclick="Router.navigate('recipes');setTimeout(()=>setRecipeMenu(${m.id}),80)">
          ${t('menu_view_recipe')}
        </button>
      </div>`;
    }).join('') || `<div class="empty-state" style="grid-column:1/-1">
      <div class="empty-icon">🍽️</div><div class="empty-title">${t('menu_empty')}</div>
      <button class="btn btn-primary" onclick="openMenuModal()">${t('menu_add_first')}</button>
    </div>`;
  }

  const cats = getCatsSorted();
  const viewMode = localStorage.getItem('fc_view_mode_menus') || 'grid';

  const viewToggleHtml = `
    <div id="menuBulkToolbar" style="display:${selectedMenus.size > 0 ? 'flex' : 'none'}; align-items:center; gap:8px; margin-right:12px;">
      <span style="font-size:12px;color:var(--text-muted);white-space:nowrap" id="menuSelectedCount">${selectedMenus.size} ${t('cat_menus')}</span>
      <button class="btn btn-primary btn-sm" id="menuBulkBtn" onclick="bulkChangeCat()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 7h10M7 12h10M7 17h6"/><circle cx="19" cy="17" r="3"/><path d="M17 17h.01"/></svg>
        <span>${t('menu_bulk_cat')} (${selectedMenus.size})</span>
      </button>
      <button class="btn btn-sm" id="menuBulkDelBtn" style="border-color:var(--danger);color:var(--danger)" onclick="bulkDeleteMenu()">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        <span>ลบที่เลือก (${selectedMenus.size})</span>
      </button>
    </div>
    <div class="view-toggle">
      <button class="view-btn ${viewMode === 'grid' ? 'active' : ''}" onclick="toggleViewMode('menus', 'grid')" title="${t('view_grid')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
      </button>
      <button class="view-btn ${viewMode === 'list' ? 'active' : ''}" onclick="toggleViewMode('menus', 'list')" title="${t('view_list')}">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>
      </button>
    </div>
  `;

  container.innerHTML = `
    <div class="page-header" style="align-items:flex-start">
      <div style="flex:1"><div class="page-title">🍜 ${t('menu_title')}</div><div class="page-subtitle">${t('menu_sub')}</div></div>
      <div style="display:flex;gap:12px;align-items:center">
        ${viewToggleHtml}
        <button class="btn btn-secondary" onclick="importAirregiCSV()" title="${t('menu_import_airregi')}" style="padding:6px 12px;background:var(--bg);color:var(--text);border-color:var(--border)">
          <span style="font-size:16px;margin-right:6px">📥</span> <span class="nav-label" style="font-size:13px;font-weight:600">Airregi</span>
        </button>
        <button class="btn btn-primary" onclick="openMenuModal()">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          ${t('menu_add')}
        </button>
      </div>
    </div>
    <div style="display:flex;gap:12px;margin-bottom:20px;flex-wrap:wrap;align-items:center">
      <div style="display:flex;align-items:center;gap:8px;margin-right:8px;background:var(--bg);padding:6px 10px;border-radius:var(--r-md)">
        <input type="checkbox" class="form-checkbox" onchange="menuSelectAll(this.checked)" title="Select All" />
      </div>
      <style>#menuTabsRow{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin;padding-bottom:6px;flex:1 1 0;min-width:0}#menuTabsRow .filter-tab{flex-shrink:0;white-space:nowrap}.menu-tabs-wrap .filter-tab{flex-shrink:0;white-space:nowrap}</style>
      <div class="menu-tabs-wrap" style="display:flex;align-items:flex-start;gap:8px;flex:1 1 280px;min-width:0">
        <button class="filter-tab ${!filterCatId ? 'active' : ''}" onclick="menuFilterCat(0,this)">${t('menu_all')}</button>
        <div id="menuTabsRow" class="filter-tabs" style="margin-bottom:0">
          <button class="filter-tab ${filterCatId === -1 ? 'active' : ''}" onclick="menuFilterCat(-1,this)">★ ไฮไลท์ (${DB.getAll('menus').filter(m => m.flagged).length})</button>
          ${cats.map(c => `<button class="filter-tab ${filterCatId === c.id ? 'active' : ''}" onclick="menuFilterCat(${c.id},this)">${c.icon} ${c.name}</button>`).join('')}
        </div>
        <button class="btn btn-sm btn-ghost" style="flex-shrink:0;padding:6px 12px;font-size:12px;border:1px dashed var(--border);color:var(--text-muted);white-space:nowrap" onclick="openTagManagerModal()">⚙️ จัดการ Tag</button>
      </div>
      <select class="form-select" id="menuSortSelect" style="width:auto;min-height:38px;padding:4px 10px;font-size:13px" onchange="menuChangeSort(this.value)" title="จัดอันดับการแสดง">
        ${[['custom','↕️ เรียงเอง (ลากวาง)'],['name','ชื่อ ก-ฮ'],['cost_desc','ต้นทุน มาก→น้อย'],['cost_asc','ต้นทุน น้อย→มาก'],['price_desc','ราคาขาย มาก→น้อย'],['price_asc','ราคาขาย น้อย→มาก'],['gp_desc','GP มาก→น้อย'],['gp_asc','GP น้อย→มาก']].map(([v, l]) => `<option value="${v}" ${getMenuSortMode() === v ? 'selected' : ''}>${l}</option>`).join('')}
      </select>
      <div class="search-wrap" style="max-width:240px">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input class="search-input" placeholder="${t('menu_search')}" value="${search.replace(/"/g, '&quot;')}" oninput="menuSearch(this.value)" />
      </div>
    </div>
    <div id="menuGrid" class="${viewMode === 'grid' ? 'grid-3' : 'list-container'}"></div>`;

  window.menuFilterCat = (cid, btn) => { filterCatId = _menuFilterCatId = cid; search = _menuSearch = ''; selectedMenus.clear(); document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active')); btn.classList.add('active'); draw(); };
  window.toggleMenuFlag = (id) => { const m = DB.getById('menus', id); if (m) { DB.update('menus', id, { flagged: !m.flagged }); Router.render(); } };
  window.menuSearch = (v) => { search = _menuSearch = v; draw(); };
  window.menuChangeSort = (v) => { localStorage.setItem('fc_sort_menus', v); draw(); };

  // Drag & drop reorder (custom mode). Only writes the new `sortOrder` field;
  // no existing menu data is changed or removed.
  const gridHost = document.getElementById('menuGrid');
  let dragId = null;
  const cardOf = (el) => el && el.closest ? el.closest('[data-mid]') : null;
  gridHost.addEventListener('dblclick', e => {
    if (e.target.closest('button, input, a, select, label')) return;
    const card = e.target.closest('[data-mid]');
    if (!card) return;
    if (window.getSelection) window.getSelection().removeAllRanges();
    openMenuModal(parseInt(card.dataset.mid));
  });
  gridHost.addEventListener('dragstart', e => {
    const c = cardOf(e.target);
    if (!c || getMenuSortMode() !== 'custom') return;
    dragId = parseInt(c.dataset.mid);
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', String(dragId)); } catch (_) {}
    setTimeout(() => c.style.opacity = '0.4', 0);
  });
  gridHost.addEventListener('dragend', () => {
    dragId = null;
    gridHost.querySelectorAll('[data-mid]').forEach(c => { c.style.opacity = ''; c.style.outline = ''; });
  });
  gridHost.addEventListener('dragover', e => {
    if (dragId === null) return;
    const c = cardOf(e.target);
    if (!c) return;
    e.preventDefault();
    gridHost.querySelectorAll('[data-mid]').forEach(x => x.style.outline = '');
    if (parseInt(c.dataset.mid) !== dragId) c.style.outline = '2px dashed var(--primary)';
  });
  gridHost.addEventListener('drop', e => {
    if (dragId === null) return;
    const c = cardOf(e.target);
    if (!c) return;
    e.preventDefault();
    const targetId = parseInt(c.dataset.mid);
    const from = dragId;
    dragId = null;
    if (from === targetId) { draw(); return; }
    const order = sortMenusList(DB.getAll('menus'), 'custom').map(m => m.id);
    const fi = order.indexOf(from);
    order.splice(fi, 1);
    let ti = order.indexOf(targetId);
    // dragging forward -> land after target, backward -> before target
    const origTi = sortMenusList(DB.getAll('menus'), 'custom').findIndex(m => m.id === targetId);
    if (origTi > fi) ti += 1;
    order.splice(ti, 0, from);
    order.forEach((id, idx) => {
      const m = DB.getById('menus', id);
      if (m && m.sortOrder !== idx) DB.update('menus', id, { sortOrder: idx });
    });
    draw();
  });

  window.bulkChangeCat = () => {
    if (selectedMenus.size === 0) return;
    const cats = getCatsSorted();
    Modal.open({
      title: t('menu_bulk_cat_title').replace('{n}', selectedMenus.size),
      body: `<div class="form-group"><label class="form-label">${t('menu_category')}</label>
             <select class="form-select" id="bulkCatSelect">
             <option value="">${t('menu_cat_select')}</option>
             ${cats.map(c => `<option value="${c.id}">${c.icon} ${c.name}</option>`).join('')}
             </select></div>`,
      onConfirm: () => {
        const val = document.getElementById('bulkCatSelect').value;
        if (!val) { Toast.show(t('cat_name_required'), 'error'); return; }
        const catId = parseInt(val);
        if (isNaN(catId)) { Toast.show(t('cat_name_required'), 'error'); return; }

        let updateCount = 0;
        selectedMenus.forEach(id => {
          DB.update('menus', id, { categoryId: catId });
          updateCount++;
        });

        selectedMenus.clear();
        Modal.close();
        Toast.show(t('menu_bulk_cat_ok').replace('{n}', updateCount), 'success');
        Router.render();
      }
    });
  };

  window.bulkDeleteMenu = () => {
    if (selectedMenus.size === 0) return;
    if (confirm(`คุณต้องการลบเมนูที่เลือกทั้งหมด ${selectedMenus.size} รายการ พร้อมสูตรอาหารใช่ไหม?\nการกระทำนี้ไม่สามารถย้อนกลับได้`)) {
      let delCount = 0;
      const allRecipes = DB.getAll('recipes');

      selectedMenus.forEach(id => {
        const recipes = allRecipes.filter(r => r.menuId === id);
        recipes.forEach(r => DB.delete('recipes', r.id));
        DB.delete('menus', id);
        delCount++;
      });

      selectedMenus.clear();
      Toast.show(`ลบสำเร็จ ${delCount} รายการ`, 'success');
      Router.render();
    }
  };

  draw();
}

window.openMenuModal = function (id = null) {
  const m = id ? DB.getById('menus', id) : null;
  const cats = getCatsSorted();
  const ings = DB.getAll('ingredients');
  let cost = m ? DB.menuCost(m.id) : 0;

  function calcPreview() {
    cost = m ? DB.menuCost(m.id) : 0;
    const sp = parseFloat(document.getElementById('mPrice')?.value) || 0;
    const el = document.getElementById('mTaxPreview');
    if (el) {
      let html = '';
      if (sp > 0) {
        const gp = _settings.calcMethod === 'markup' ? (sp > 0 ? ((cost / sp) * 100).toFixed(1) : 0) : (((sp - cost) / sp) * 100).toFixed(1);
        let gpColor = 'var(--text-muted)';
        if (_settings.calcMethod === 'markup') {
          gpColor = gp <= 40 ? 'var(--success)' : gp <= 60 ? 'var(--warning)' : 'var(--danger)';
        } else {
          gpColor = gp >= 60 ? 'var(--success)' : gp >= 40 ? 'var(--warning)' : 'var(--danger)';
        }
        const gpLabel = _settings.calcMethod === 'markup' ? 'Cost' : 'Margin';
        html += `${gpLabel} <strong style="color:${gpColor}">${gp}%</strong> &nbsp;|&nbsp; Tax ${_settings.taxTakeOut}%: <strong style="color:var(--text)">${formatPrice(sp * (1 + _settings.taxTakeOut / 100))}</strong> &nbsp;|&nbsp; ${_settings.taxDineIn}%: <strong style="color:var(--text)">${formatPrice(sp * (1 + _settings.taxDineIn / 100))}</strong><br>`;
      }
      if (cost > 0) {
        html += `<span style="color:var(--warning);font-size:12px">${_settings.calcMethod === 'markup' ? t('suggested_price_markup') : t('suggested_price')} <strong>${formatPrice(cost / 0.3)}</strong></span>`;
      }
      el.innerHTML = html;
    }
    const costEl = document.getElementById('mRecipeCostVal');
    if (costEl) costEl.textContent = formatPrice(cost);
  }

  function drawRecipeRows() {
    if (!m) return;
    const recipes = sortRecipesList(DB.getAll('recipes').filter(r => r.menuId === m.id));
    cost = DB.menuCost(m.id);
    const tbody = document.getElementById('mRecipeBody');
    if (!tbody) return;
    bindRecipeDrag(tbody, () => m.id, drawRecipeRows);
    if (!tbody._dblBound) {
      tbody._dblBound = true;
      tbody.addEventListener('dblclick', e => {
        if (e.target.closest('button')) return;
        const row = e.target.closest('[data-rid]');
        if (!row) return;
        const rec = DB.getById('recipes', parseInt(row.dataset.rid));
        if (!rec) return;
        if (window.getSelection) window.getSelection().removeAllRanges();
        const mid = m.id;
        openIngredientWithBack(rec.ingredientId, 'ไปแก้ไขเมนู', () => openMenuModal(mid));
      });
    }
    tbody.innerHTML = recipes.map(r => {
      const ing = DB.getById('ingredients', r.ingredientId);
      if (!ing) return '';
      const price = DB.effectivePrice(ing);
      const line = price * r.quantity;
      const pct = cost > 0 ? ((line / cost) * 100).toFixed(1) : 0;
      return `<div class="m-recipe-row" data-rid="${r.id}" draggable="true" style="cursor:grab" title="ดับเบิลคลิกเพื่อแก้ไขวัตถุดิบ · ลากเพื่อจัดลำดับ">
        <div class="m-recipe-name"><strong>${ing.name}</strong><small class="text-muted">${ing.group || ''}</small></div>
        <div class="m-recipe-detail">
          <span class="m-recipe-qty" onclick="mEditQty(${r.id},'${ing.name.replace(/'/g, "\\'")}',${r.quantity})" title="กดเพื่อแก้ไข" style="cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px">${r.quantity}</span>
          <span class="m-recipe-unit">${ing.recipeUnit || ing.buyUnit}</span>
        </div>
        <div class="m-recipe-cost"><strong style="color:var(--primary)">${formatPrice(line)}</strong><small style="color:var(--text-faint)">${pct}%</small></div>
        <button class="btn btn-icon btn-sm" style="background:transparent;border:none;color:var(--danger);flex-shrink:0;min-height:32px;min-width:32px;padding:4px" onclick="mDelRecipe(${r.id})" title="ลบ">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        </button>
      </div>`;
    }).join('') || `<div style="text-align:center;padding:16px;color:var(--text-faint);font-size:13px">ยังไม่มีวัตถุดิบในสูตร</div>`;
    const costEl = document.getElementById('mRecipeCostVal');
    if (costEl) costEl.textContent = formatPrice(cost);
    calcPreview();
  }

  // Sub-menu management for SET type
  let _subMenus = m ? (m.subMenus || []).map(sm => ({ ...sm })) : [];

  function calcSetCost() {
    const allMenus = DB.getAll('menus');
    let total = 0;
    for (const sm of _subMenus) {
      const menu = allMenus.find(x => x.id === sm.menuId);
      if (menu) total += DB.menuCost(menu.id) * Number(sm.portion || 1);
    }
    return Math.round(total * 10000) / 10000;
  }

  function drawSubMenuRows() {
    const allMenus = DB.getAll('menus');
    const allCats = getCatsSorted();
    const body = document.getElementById('mSubMenuBody');
    if (!body) return;
    const setCost = calcSetCost();
    body.innerHTML = _subMenus.map((sm, idx) => {
      const menu = allMenus.find(x => x.id === sm.menuId);
      if (!menu) return '';
      const cat = allCats.find(c => c.id === menu.categoryId);
      const baseCost = DB.menuCost(menu.id);
      const lineCost = baseCost * Number(sm.portion || 1);
      const pct = setCost > 0 ? ((lineCost / setCost) * 100).toFixed(1) : 0;
      return `<div class="m-recipe-row">
        <div class="m-recipe-name"><strong>${cat ? cat.icon + ' ' : ''}${menu.name}</strong><small class="text-muted">ต้นทุนเต็ม: ${formatPrice(baseCost)}</small></div>
        <div class="m-recipe-detail" style="min-width:90px">
          <input type="number" class="inline-input" value="${sm.portion}" step="0.1" min="0.1" max="10" style="width:55px;font-size:13px;text-align:center;padding:4px;min-height:30px" onchange="mSetPortion(${idx},this.value)" title="โพชั่น" />
          <span class="m-recipe-unit">โพชั่น</span>
        </div>
        <div class="m-recipe-cost"><strong style="color:var(--primary)">${formatPrice(lineCost)}</strong><small style="color:var(--text-faint)">${pct}%</small></div>
        <button class="btn btn-icon btn-sm" style="background:transparent;border:none;color:var(--danger);flex-shrink:0;min-height:32px;min-width:32px;padding:4px" onclick="mDelSubMenu(${idx})" title="ลบ">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        </button>
      </div>`;
    }).join('') || `<div style="text-align:center;padding:16px;color:var(--text-faint);font-size:13px">ยังไม่มีเมนูย่อยในเซต</div>`;
    const costEl = document.getElementById('mSubMenuCostVal');
    if (costEl) costEl.textContent = formatPrice(setCost);
    calcSetPreview();
  }

  function calcSetPreview() {
    const setCost = calcSetCost();
    const sp = parseFloat(document.getElementById('mPrice')?.value) || 0;
    const el = document.getElementById('mTaxPreview');
    if (el) {
      let html = '';
      if (sp > 0) {
        const gp = _settings.calcMethod === 'markup' ? (sp > 0 ? ((setCost / sp) * 100).toFixed(1) : 0) : (((sp - setCost) / sp) * 100).toFixed(1);
        let gpColor = 'var(--text-muted)';
        if (_settings.calcMethod === 'markup') {
          gpColor = gp <= 40 ? 'var(--success)' : gp <= 60 ? 'var(--warning)' : 'var(--danger)';
        } else {
          gpColor = gp >= 60 ? 'var(--success)' : gp >= 40 ? 'var(--warning)' : 'var(--danger)';
        }
        const gpLabel = _settings.calcMethod === 'markup' ? 'Cost' : 'Margin';
        html += `${gpLabel} <strong style="color:${gpColor}">${gp}%</strong> &nbsp;|&nbsp; Tax ${_settings.taxTakeOut}%: <strong style="color:var(--text)">${formatPrice(sp * (1 + _settings.taxTakeOut / 100))}</strong> &nbsp;|&nbsp; ${_settings.taxDineIn}%: <strong style="color:var(--text)">${formatPrice(sp * (1 + _settings.taxDineIn / 100))}</strong><br>`;
      }
      if (setCost > 0) {
        html += `<span style="color:var(--warning);font-size:12px">${_settings.calcMethod === 'markup' ? t('suggested_price_markup') : t('suggested_price')} <strong>${formatPrice(setCost / 0.3)}</strong></span>`;
      }
      el.innerHTML = html;
    }
    const costEl = document.getElementById('mSubMenuCostVal');
    if (costEl) costEl.textContent = formatPrice(setCost);
  }

  const currentType = m?.menuType || 'single';

  // Recipe section (single type) — also shown for new menus as placeholder
  const recipeHtml = m ? `
    <div id="mRecipeSection" style="margin-top:4px;margin-bottom:16px;${currentType === 'set' ? 'display:none' : ''}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-weight:700;font-size:14px;color:var(--accent);display:flex;align-items:center;gap:6px">
          📋 สูตรอาหาร
          <span style="background:var(--primary);color:white;font-size:11px;font-weight:700;padding:2px 8px;border-radius:var(--r-full)">${t('rec_total_cost')}: <span id="mRecipeCostVal">${formatPrice(cost)}</span></span>
        </div>
      </div>
      <div id="mRecipeBody" style="max-height:240px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg)"></div>
      <div style="display:flex;gap:8px;margin-top:8px;align-items:flex-end">
        <div style="flex:1;position:relative" id="mIngContainer">
          <input type="text" class="form-input" id="mAddIngSearch" placeholder="+ เพิ่มวัตถุดิบ..." autocomplete="off" style="font-size:13px;min-height:40px" onfocus="mShowIngDD()" oninput="mFilterIngDD()" />
          <input type="hidden" id="mAddIngId" value="" />
          <div id="mIngDD" style="display:none;position:absolute;left:0;right:0;top:100%;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-md);max-height:180px;overflow-y:auto;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,0.6)">
            ${ings.map(i => `<div class="dropdown-item" data-id="${i.id}" data-name="${i.name.toLowerCase()}" onclick="mSelectIng(${i.id},'${i.name.replace(/'/g, "\\'")}')" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--border-light);font-size:13px">
              <div style="font-weight:600">${i.name}</div>
              <div style="font-size:11px;color:var(--text-muted)">${i.group || ''} · ${i.recipeUnit || i.buyUnit}</div>
            </div>`).join('')}
          </div>
        </div>
        <input class="form-input" id="mAddQty" type="number" placeholder="จำนวน" step="0.001" min="0" style="width:80px;font-size:13px;min-height:40px" />
        <button class="btn btn-primary btn-sm" onclick="mAddRecipeItem()" style="min-height:40px;padding:0 14px;white-space:nowrap">+ เพิ่ม</button>
      </div>
    </div>` : `
    <div id="mRecipeSection" style="margin-top:4px;margin-bottom:16px;${currentType === 'set' ? 'display:none' : ''}">
      <div style="font-weight:700;font-size:14px;color:var(--accent);margin-bottom:8px">📋 สูตรอาหาร</div>
      <div style="padding:14px 16px;border:1px dashed var(--border);border-radius:var(--r-md);background:var(--bg);color:var(--text-muted);font-size:13px;text-align:center;line-height:1.8">
        กด <strong style="color:var(--primary)">"💾 บันทึก &amp; เพิ่มสูตร"</strong> เพื่อบันทึกเมนูแล้วเพิ่มวัตถุดิบในสูตรได้ทันที
      </div>
    </div>`;

  // Sub-menu section (set type) — also shown for new menus
  const allMenusForSet = DB.getAll('menus').filter(x => !m || x.id !== m.id);
  const subMenuHtml = `
    <div id="mSubMenuSection" style="margin-top:4px;margin-bottom:16px;${currentType === 'single' ? 'display:none' : ''}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
        <div style="font-weight:700;font-size:14px;color:#7c3aed;display:flex;align-items:center;gap:6px">
          🍱 เมนูย่อยในเซต
          <span style="background:#7c3aed;color:white;font-size:11px;font-weight:700;padding:2px 8px;border-radius:var(--r-full)">${t('rec_total_cost')}: <span id="mSubMenuCostVal">${formatPrice(calcSetCost())}</span></span>
        </div>
      </div>
      <div id="mSubMenuBody" style="max-height:260px;overflow-y:auto;border:1px solid var(--border);border-radius:var(--r-md);background:var(--bg)"></div>
      <div style="display:flex;gap:8px;margin-top:8px;align-items:flex-end">
        <div style="flex:1;position:relative" id="mSubMenuContainer">
          <input type="text" class="form-input" id="mAddSubMenuSearch" placeholder="+ เพิ่มเมนูย่อย..." autocomplete="off" style="font-size:13px;min-height:40px" onfocus="mShowSubMenuDD()" oninput="mFilterSubMenuDD()" />
          <input type="hidden" id="mAddSubMenuId" value="" />
          <div id="mSubMenuDD" style="display:none;position:absolute;left:0;right:0;top:100%;background:var(--bg);border:1px solid var(--border);border-radius:var(--r-md);max-height:180px;overflow-y:auto;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,0.6)">
            ${allMenusForSet.map(x => {
    const cat = cats.find(c => c.id === x.categoryId);
    const xCost = DB.menuCost(x.id);
    return `<div class="dropdown-item" data-id="${x.id}" data-name="${x.name.toLowerCase()}" onclick="mSelectSubMenu(${x.id},'${x.name.replace(/'/g, "\\'")}')" style="padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--border-light);font-size:13px">
                <div style="font-weight:600">${cat ? cat.icon + ' ' : ''}${x.name}</div>
                <div style="font-size:11px;color:var(--text-muted)">ต้นทุน: ${formatPrice(xCost)}</div>
              </div>`;
  }).join('')}
          </div>
        </div>
        <input class="form-input" id="mAddSubMenuPortion" type="number" placeholder="โพชั่น" step="0.1" min="0.1" value="1" style="width:80px;font-size:13px;min-height:40px" />
        <button class="btn btn-sm" style="min-height:40px;padding:0 14px;white-space:nowrap;background:#7c3aed;color:white;border-color:#7c3aed" onclick="mAddSubMenuItem()">+ เพิ่ม</button>
      </div>
    </div>`;

  const typeToggleHtml = `
    <div class="form-group" style="margin-bottom:12px">
      <label class="form-label">ประเภทเมนู</label>
      <div style="display:flex;gap:0;border:1px solid var(--border);border-radius:var(--r-md);overflow:hidden">
        <button type="button" id="mTypeBtn_single" class="btn btn-sm" style="flex:1;border:none;border-radius:0;min-height:38px;font-weight:600;${currentType === 'single' ? 'background:var(--primary);color:white' : 'background:var(--bg);color:var(--text-muted)'}" onclick="mSwitchType('single')">🍜 เมนูปกติ</button>
        <button type="button" id="mTypeBtn_set" class="btn btn-sm" style="flex:1;border:none;border-radius:0;border-left:1px solid var(--border);min-height:38px;font-weight:600;${currentType === 'set' ? 'background:#7c3aed;color:white' : 'background:var(--bg);color:var(--text-muted)'}" onclick="mSwitchType('set')">🍱 เมนูเซต</button>
      </div>
    </div>`;

  Modal.open({
    title: m ? `✏️ ${t('menu_edit')}` : `➕ ${t('menu_add')}`,
    body: `<div class="form-group"><label class="form-label">${t('menu_name')} <span>*</span></label>
      <input class="form-input" id="mName" value="${m?.name || ''}" placeholder="เช่น ผัดกะเพราหมูสับ / เซต A" /></div>
      ${typeToggleHtml}
      <div class="form-row">
        <div class="form-group"><label class="form-label">${t('menu_category')}</label>
          <select class="form-select" id="mCat"><option value="">${t('menu_cat_select')}</option>
          ${cats.map(c => `<option value="${c.id}" ${m?.categoryId === c.id ? 'selected' : ''}>${c.icon} ${c.name}</option>`).join('')}</select></div>
        <div class="form-group"><label class="form-label">${t('menu_selling_price')}</label>
          <input class="form-input" id="mPrice" type="number" value="${m?.sellingPrice || ''}" placeholder="0" oninput="calcMenuPreview()" />
          <div id="mTaxPreview" style="font-size:11px;color:var(--text-muted);margin-top:4px;text-align:right"></div>
        </div>
      </div>
      ${recipeHtml}
      ${subMenuHtml}
      <input type="hidden" id="mMenuType" value="${currentType}" />
      <div class="form-group"><label class="form-label">${t('menu_description')}</label>
        <textarea class="form-textarea" id="mDesc">${m?.description || ''}</textarea></div>`,
    footerHtml: m
      ? `<button class="btn btn-secondary" onclick="Modal.close()">${t('btn_cancel')}</button>
         <button class="btn btn-primary" id="modalConfirmBtn">${t('btn_save')}</button>`
      : `<button class="btn btn-secondary" onclick="Modal.close()">${t('btn_cancel')}</button>
         <button class="btn btn-primary" id="modalConfirmBtn">💾 บันทึก &amp; เพิ่มสูตร →</button>`,
    onConfirm() {
      const name = document.getElementById('mName').value.trim();
      if (!name) { Toast.show(t('menu_name_req'), 'error'); return; }
      const menuType = document.getElementById('mMenuType').value;
      const data = {
        name, categoryId: parseInt(document.getElementById('mCat').value) || null,
        sellingPrice: parseFloat(document.getElementById('mPrice').value) || null,
        description: document.getElementById('mDesc').value.trim(),
        menuType: menuType,
        subMenus: menuType === 'set' ? _subMenus : (m?.subMenus || [])
      };
      if (id) {
        DB.update('menus', id, data);
        Modal.close(); Toast.show(t('menu_updated')); Router.render();
      } else {
        // For new menus: save first, then reopen with recipe section unlocked
        const newMenu = DB.insert('menus', data);
        Modal.close();
        Toast.show(t('menu_saved'));
        // Reopen immediately with the new id so user can add recipes
        setTimeout(() => openMenuModal(newMenu.id), 80);
      }
    }
  });

  // Type switching
  window.mSwitchType = function (type) {
    document.getElementById('mMenuType').value = type;
    const singleBtn = document.getElementById('mTypeBtn_single');
    const setBtn = document.getElementById('mTypeBtn_set');
    if (singleBtn) singleBtn.style.cssText = `flex:1;border:none;border-radius:0;min-height:38px;font-weight:600;${type === 'single' ? 'background:var(--primary);color:white' : 'background:var(--bg);color:var(--text-muted)'}`;
    if (setBtn) setBtn.style.cssText = `flex:1;border:none;border-radius:0;border-left:1px solid var(--border);min-height:38px;font-weight:600;${type === 'set' ? 'background:#7c3aed;color:white' : 'background:var(--bg);color:var(--text-muted)'}`;
    const recSec = document.getElementById('mRecipeSection');
    const subSec = document.getElementById('mSubMenuSection');
    if (recSec) recSec.style.display = type === 'single' ? '' : 'none';
    if (subSec) subSec.style.display = type === 'set' ? '' : 'none';
    if (type === 'set') calcSetPreview(); else calcPreview();
  };

  window.calcMenuPreview = function () {
    const type = document.getElementById('mMenuType')?.value || 'single';
    if (type === 'set') calcSetPreview(); else calcPreview();
  };
  setTimeout(() => {
    window.calcMenuPreview();
    if (!m && _settings.tutorialMode) {
      setTimeout(() => {
        Tutorial.start([
          { target: '#mName', title: '1. ชื่อเมนู', text: 'ใส่ชื่ออาหาร เช่น ผัดกะเพราหมูสับ', position: 'bottom' },
          { target: '#mTypeBtn_single', title: '2. ประเภทเมนู', text: 'เลือกว่าเป็นเมนูปกติ หรือ เมนูเซต (รวมหลายเมนู)', position: 'bottom' },
          { target: '#mPrice', title: '3. ราคาขาย', text: 'ใส่ราคาที่คุณขายหน้าร้าน (ถ้ายังไม่ทราบ ข้ามได้)', position: 'bottom' },
          { target: '#modalConfirmBtn', title: '4. บันทึกและทำสูตร', text: 'เมื่อกรอกเสร็จ กดปุ่มนี้เพื่อไปหน้าจัดทำสูตรวัตถุดิบต่อ', position: 'top' }
        ]);
      }, 300);
    }
  }, 50);

  // Inline recipe/sub-menu editing functions
  if (m) {
    if (currentType !== 'set') setTimeout(drawRecipeRows, 80);
    if (currentType === 'set') setTimeout(drawSubMenuRows, 80);

    window.mShowIngDD = function () { const dd = document.getElementById('mIngDD'); if (dd) { dd.style.display = 'block'; mFilterIngDD(); } };
    window.mFilterIngDD = function () {
      const term = (document.getElementById('mAddIngSearch')?.value || '').toLowerCase();
      document.querySelectorAll('#mIngDD .dropdown-item').forEach(el => { el.style.display = el.dataset.name.includes(term) ? 'block' : 'none'; });
    };
    window.mSelectIng = function (ingId, name) {
      document.getElementById('mAddIngId').value = ingId;
      document.getElementById('mAddIngSearch').value = name;
      document.getElementById('mIngDD').style.display = 'none';
      document.getElementById('mAddQty').focus();
    };
    window.mAddRecipeItem = function () {
      const ingId = parseInt(document.getElementById('mAddIngId').value);
      const qty = parseFloat(document.getElementById('mAddQty').value);
      if (!ingId) { Toast.show(t('rec_ing_req'), 'error'); return; }
      if (!qty || qty <= 0) { Toast.show(t('rec_qty_req'), 'error'); return; }
      if (DB.getAll('recipes').some(r => r.menuId === m.id && r.ingredientId === ingId)) { Toast.show(t('rec_duplicate'), 'warning'); return; }

      // Update DB and instantly draw
      DB.insert('recipes', { menuId: m.id, ingredientId: ingId, quantity: qty });

      document.getElementById('mAddIngSearch').value = '';
      document.getElementById('mAddIngId').value = '';
      document.getElementById('mAddQty').value = '';

      drawRecipeRows();
      setTimeout(() => Router.render(), 10); // Refresh the background list lightly
    };

    window.mEditQty = function (recipeId, name, currentQty) {
      const val = prompt(`${t('rec_edit_qty')} "${name}":`, currentQty);
      if (val !== null && !isNaN(parseFloat(val)) && parseFloat(val) > 0) {
        DB.update('recipes', recipeId, { quantity: parseFloat(val) });
        drawRecipeRows();
        setTimeout(() => Router.render(), 10);
      }
    };

    window.mDelRecipe = function (recipeId) {
      DB.delete('recipes', recipeId);
      drawRecipeRows();
      setTimeout(() => Router.render(), 10);
    };

    // Sub-menu functions (set type)
    window.mShowSubMenuDD = function () { const dd = document.getElementById('mSubMenuDD'); if (dd) { dd.style.display = 'block'; mFilterSubMenuDD(); } };
    window.mFilterSubMenuDD = function () {
      const term = (document.getElementById('mAddSubMenuSearch')?.value || '').toLowerCase();
      document.querySelectorAll('#mSubMenuDD .dropdown-item').forEach(el => { el.style.display = el.dataset.name.includes(term) ? 'block' : 'none'; });
    };
    window.mSelectSubMenu = function (menuId, name) {
      document.getElementById('mAddSubMenuId').value = menuId;
      document.getElementById('mAddSubMenuSearch').value = name;
      document.getElementById('mSubMenuDD').style.display = 'none';
      document.getElementById('mAddSubMenuPortion').focus();
    };
    window.mAddSubMenuItem = function () {
      const menuId = parseInt(document.getElementById('mAddSubMenuId').value);
      const portion = parseFloat(document.getElementById('mAddSubMenuPortion').value) || 1;
      if (!menuId) { Toast.show('กรุณาเลือกเมนูก่อน', 'error'); return; }
      if (_subMenus.some(sm => sm.menuId === menuId)) { Toast.show('เมนูนี้ถูกเพิ่มแล้ว', 'warning'); return; }
      _subMenus.push({ menuId, portion });
      Toast.show('เพิ่มเมนูย่อยแล้ว');
      document.getElementById('mAddSubMenuSearch').value = ''; document.getElementById('mAddSubMenuId').value = ''; document.getElementById('mAddSubMenuPortion').value = '1';
      drawSubMenuRows();
    };
    window.mSetPortion = function (idx, val) {
      const portion = parseFloat(val);
      if (portion > 0 && idx >= 0 && idx < _subMenus.length) { _subMenus[idx].portion = portion; drawSubMenuRows(); }
    };
    window.mDelSubMenu = function (idx) {
      if (idx >= 0 && idx < _subMenus.length) { _subMenus.splice(idx, 1); Toast.show('ลบเมนูย่อยแล้ว', 'info'); drawSubMenuRows(); }
    };

    // Close dropdowns on outside click
    setTimeout(() => {
      document.getElementById('modalBody')?.addEventListener('click', (e) => {
        const c1 = document.getElementById('mIngContainer');
        if (c1 && !c1.contains(e.target)) { const dd = document.getElementById('mIngDD'); if (dd) dd.style.display = 'none'; }
        const c2 = document.getElementById('mSubMenuContainer');
        if (c2 && !c2.contains(e.target)) { const dd = document.getElementById('mSubMenuDD'); if (dd) dd.style.display = 'none'; }
      });
    }, 100);
  }
};

window.deleteMenu = function (id) {
  const recipes = DB.getAll('recipes').filter(r => r.menuId === id);
  if (recipes.length > 0) { if (!confirm(t('menu_delete_confirm').replace('{n}', recipes.length))) return; recipes.forEach(r => DB.delete('recipes', r.id)); }
  DB.delete('menus', id); Toast.show(t('menu_deleted'), 'info'); Router.render();
};

window.duplicateMenu = function (id) {
  const src = DB.getById('menus', id);
  if (!src) return;
  const newMenu = DB.insert('menus', {
    name: src.name + ' (copy)',
    categoryId: src.categoryId,
    sellingPrice: src.sellingPrice,
    description: src.description || '',
    menuType: src.menuType || 'single',
    subMenus: src.subMenus ? src.subMenus.map(sm => ({ ...sm })) : []
  });
  // Copy recipe items too
  const recipes = DB.getAll('recipes').filter(r => r.menuId === id);
  recipes.forEach(r => DB.insert('recipes', { menuId: newMenu.id, ingredientId: r.ingredientId, quantity: r.quantity }));
  Toast.show('คัดลอกเมนู "' + src.name + '" แล้ว (รวมสูตรด้วย)', 'success');
  Router.render();
};

window.importAirregiCSV = function () {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.csv';

  // A helper function to parse a CSV row, handling quotes
  const parseCSVRow = (text) => {
    let result = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      let char = text[i];
      if (inQuotes) {
        if (char === '"') {
          if (i + 1 < text.length && text[i + 1] === '"') {
            cur += '"'; i++;
          } else {
            inQuotes = false;
          }
        } else {
          cur += char;
        }
      } else {
        if (char === '"') {
          inQuotes = true;
        } else if (char === ',') {
          result.push(cur);
          cur = '';
        } else {
          cur += char;
        }
      }
    }
    result.push(cur);
    return result;
  };

  input.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    Toast.show('กำลังอ่านไฟล์ CSV...', 'info');

    try {
      const buffer = await file.arrayBuffer();
      // Try to read as Shift_JIS, if that fails, try UTF-8
      let text = '';
      try {
        text = new TextDecoder('shift_jis', { fatal: true }).decode(buffer);
      } catch (e) {
        text = new TextDecoder('utf-8').decode(buffer);
      }

      const rows = text.split(/\r?\n/);
      if (rows.length < 2) {
        Toast.show('ไม่พบข้อมูลในไฟล์ CSV (พบ ' + rows.length + ' แถว)', 'error');
        return;
      }

      let updatedCount = 0;
      let addedCount = 0;
      let skippedCount = 0;
      const menus = DB.getAll('menus');

      let airregiCat = DB.getAll('categories').find(c => c.name === 'Airregi Import');
      if (!airregiCat) {
        DB.insert('categories', { name: 'Airregi Import', icon: '📥', color: '#f59e0b' });
        airregiCat = DB.getAll('categories').find(c => c.name === 'Airregi Import');
      }

      const headers = parseCSVRow(rows[0]);
      // Attempt to auto-detect columns if standard indexes fail
      let nameColIdx = 4;  // E
      let priceColIdx = 14; // O

      // Fallbacks just in case the format changed slightly
      const headNameIdx = headers.findIndex(h => h && h.includes('商品名'));
      const headPriceIdx = headers.findIndex(h => h && h.includes('価格') && !h.includes('税'));
      if (headNameIdx >= 0) nameColIdx = headNameIdx;
      if (headPriceIdx >= 0) priceColIdx = headPriceIdx;

      for (let i = 1; i < rows.length; i++) {
        const rowText = rows[i].trim();
        if (!rowText) continue;

        const cols = parseCSVRow(rowText);

        if (cols.length > Math.max(nameColIdx, priceColIdx)) {
          let name = cols[nameColIdx].trim();
          let priceStr = cols[priceColIdx].trim();
          let price = parseFloat(priceStr);

          if (name && name !== '商品名' && !isNaN(price)) {
            const existing = menus.find(m => m.name === name);
            if (existing) {
              DB.update('menus', existing.id, { sellingPrice: price });
              updatedCount++;
            } else {
              DB.insert('menus', { name, categoryId: airregiCat.id, sellingPrice: price, description: '' });
              addedCount++;
            }
          } else {
            skippedCount++;
          }
        }
      }

      if (updatedCount === 0 && addedCount === 0) {
        Toast.show(`ไม่พบเมนูที่นำเข้าได้ (ข้ามข้อมูลที่อ่านไม่ได้ ${skippedCount} รายการ, ตรวจสอบคอลัมน์)`, 'warning', 5000);
      } else {
        Toast.show(t('menu_import_success').replace('{u}', updatedCount).replace('{i}', addedCount));
      }

      Router.render();

    } catch (err) {
      Toast.show(t('menu_import_err'), 'error');
      console.error('Airregi CSV Error:', err);
    }
  };

  // ensure input triggers in all environments
  document.body.appendChild(input);
  input.style.display = 'none';
  input.click();
  setTimeout(() => input.remove(), 1000);
};

// ===================================================
// TAG MANAGER (Formerly Categories)
// ===================================================
const CAT_COLORS = ['#f97316', '#0ea5e9', '#22c55e', '#8b5cf6', '#ef4444', '#f59e0b', '#ec4899', '#14b8a6'];

window.openTagManagerModal = function() {
  const cats = getCatsSorted();
  const body = `
    <div class="list-container" style="max-height:60vh;overflow-y:auto;padding-right:8px;margin-top:12px;">
      ${cats.map(c => {
        const cnt = DB.getAll('menus').filter(m => m.categoryId === c.id).length;
        return `<div class="category-list-row" data-cid="${c.id}" draggable="true" title="ลากเพื่อจัดลำดับ" style="position:relative;border:1px solid var(--border);border-radius:var(--r-md);margin-bottom:8px;padding:12px;background:var(--bg);cursor:grab">
          <div style="display:flex;align-items:center;gap:12px">
            <span style="color:var(--text-faint);font-size:16px;user-select:none">⋮⋮</span>
            <div class="category-list-icon" style="background:${c.color}22;width:40px;height:40px;display:flex;align-items:center;justify-content:center;border-radius:12px;font-size:20px"><span>${c.icon}</span></div>
            <div style="flex:1">
              <div style="font-weight:700;font-size:15px">${c.name}</div>
              <div style="font-size:12px;color:var(--text-muted)">${cnt} ${t('cat_menus')}</div>
            </div>
            <div style="display:flex;gap:4px">
              <button class="btn btn-icon btn-ghost btn-sm" onclick="openCategoryModal(${c.id})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn btn-icon btn-sm" style="background:transparent;border:none;color:var(--danger)" onclick="deleteCategory(${c.id})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              </button>
            </div>
          </div>
        </div>`;
      }).join('')}
      ${cats.length === 0 ? `<div class="empty-state"><div class="empty-title">ยังไม่มี Tag</div></div>` : ''}
    </div>
  `;
  
  Modal.open({
    title: '🏷️ จัดการ Tag',
    body: body,
    footerHtml: `
      <button class="btn btn-secondary" onclick="Modal.close()">${t('sys_close')}</button>
      <button class="btn btn-primary" onclick="openCategoryModal()">${t('cat_add')}</button>
    `
  });
};

window.openCategoryModal = function (id = null) {
  const cat = id ? DB.getById('categories', id) : null;
  const sw = CAT_COLORS.map(c => `<div class="color-swatch" style="background:${c};${cat?.color === c ? 'border-color:white;transform:scale(1.2)' : ''}"
    onclick="document.getElementById('catColor').value='${c}';document.querySelectorAll('.color-swatch').forEach(s=>{s.style.borderColor='var(--border)';s.style.transform=''});this.style.borderColor='white';this.style.transform='scale(1.2)'"></div>`).join('');
  Modal.open({
    title: cat ? `✏️ ${t('cat_edit')}` : `➕ ${t('cat_add_modal')}`,
    body: `<div class="form-group"><label class="form-label">${t('cat_name')} <span>*</span></label>
      <input class="form-input" id="catName" value="${cat?.name || ''}" placeholder="เช่น อาหารจานเดียว, ต้ม, ยำ..." autocomplete="off" /></div>
      <div class="form-group"><label class="form-label">${t('cat_icon')} <span style="font-size:12px; font-weight:normal; color:var(--text-muted);">(แนะนำอัตโนมัติตามชื่อ)</span></label>
      <div style="display:flex; gap:10px; align-items:center;">
        <input class="form-input" id="catIcon" value="${cat?.icon || '🏷️'}" maxlength="4" style="font-size:24px;text-align:center;width:80px" />
        <span style="font-size:12px; color:var(--text-muted); line-height:1.4;">พิมพ์ชื่อ Tag ที่ต้องการ<br>ระบบจะเลือก EMOJI ให้โดยอัตโนมัติ</span>
      </div></div>
      <div class="form-group"><label class="form-label">${t('cat_color')}</label>
      <input type="hidden" id="catColor" value="${cat?.color || CAT_COLORS[0]}" /><div class="color-row">${sw}</div></div>`,
    footerHtml: `
      <button class="btn btn-secondary" onclick="openTagManagerModal()">${t('btn_cancel')}</button>
      <button class="btn btn-primary" id="modalConfirmBtn">${t('btn_save')}</button>
    `,
    onConfirm() {
      const name = document.getElementById('catName').value.trim();
      if (!name) { Toast.show(t('cat_name_required'), 'error'); return; }
      const data = { name, icon: document.getElementById('catIcon').value.trim() || '🏷️', color: document.getElementById('catColor').value };
      if (id) DB.update('categories', id, data); else DB.insert('categories', data);
      Toast.show(id ? t('cat_updated') : t('cat_saved')); 
      Router.render(); // update menu page backgrounds
      openTagManagerModal(); // reopen the tag manager
    }
  });

  // Auto-Suggest EMOJI Logic
  const catNameInput = document.getElementById('catName');
  const catIconInput = document.getElementById('catIcon');
  let userChangedIcon = false;

  if (catIconInput) {
    catIconInput.addEventListener('input', () => { userChangedIcon = true; });
  }

  if (catNameInput && catIconInput) {
    catNameInput.addEventListener('input', (e) => {
      if (userChangedIcon) return;
      const val = e.target.value.toLowerCase();
      const emojiMap = [
        { keys: ['ต้ม', 'ซุป', 'soup'], emoji: '🍲' },
        { keys: ['ผัด', 'stir'], emoji: '🥘' },
        { keys: ['แกง', 'curry'], emoji: '🍛' },
        { keys: ['ทอด', 'fried', 'กรอบ'], emoji: '🍳' },
        { keys: ['ยำ', 'ตำ', 'สลัด', 'salad'], emoji: '🥗' },
        { keys: ['น้ำ', 'เครื่องดื่ม', 'drink', 'beverage', 'ชง'], emoji: '🧃' },
        { keys: ['หวาน', 'ขนม', 'dessert', 'cake', 'เค้ก'], emoji: '🍮' },
        { keys: ['เนื้อ', 'สเต็ก', 'meat', 'beef'], emoji: '🥩' },
        { keys: ['หมู', 'pork'], emoji: '🐷' },
        { keys: ['ไก่', 'chicken'], emoji: '🍗' },
        { keys: ['ปลา', 'fish'], emoji: '🐟' },
        { keys: ['ทะเล', 'seafood', 'กุ้ง', 'หมึก', 'หอย', 'ปู'], emoji: '🦐' },
        { keys: ['เส้น', 'ก๋วยเตี๋ยว', 'noodle', 'พาสต้า', 'สปาเก็ตตี้', 'มาม่า'], emoji: '🍜' },
        { keys: ['ข้าว', 'rice', 'อาหารจานเดียว'], emoji: '🍚' },
        { keys: ['ย่าง', 'ปิ้ง', 'grill', 'หมูกระทะ', 'บาร์บีคิว', 'สเต๊ะ'], emoji: '🍢' },
        { keys: ['ผลไม้', 'fruit'], emoji: '🍉' },
        { keys: ['กาแฟ', 'coffee'], emoji: '☕' },
        { keys: ['ชา', 'tea'], emoji: '🍵' },
        { keys: ['เบียร์', 'เหล้า', 'แอลกอฮอล์', 'alcohol', 'beer', 'wine', 'ค็อกเทล'], emoji: '🍺' },
        { keys: ['ไอศกรีม', 'ไอติม', 'ice cream', 'บิงซู'], emoji: '🍦' },
        { keys: ['อบ', 'bake', 'เบเกอรี่', 'ขนมปัง'], emoji: '🥐' },
        { keys: ['พิซซ่า', 'pizza'], emoji: '🍕' },
        { keys: ['เบอร์เกอร์', 'burger', 'แฮมเบอร์เกอร์'], emoji: '🍔' },
        { keys: ['ญี่ปุ่น', 'ซูชิ', 'sushi', 'ซาซิมิ'], emoji: '🍣' },
        { keys: ['เกาหลี', 'korean'], emoji: '🍱' },
        { keys: ['มังสวิรัติ', 'เจ', 'vegan', 'vegetarian', 'ผัก'], emoji: '🥦' },
        { keys: ['พิเศษ', 'แนะนำ', 'special', 'recommend', 'ซิกเนเจอร์'], emoji: '⭐' }
      ];

      for (const item of emojiMap) {
        if (item.keys.some(k => val.includes(k))) {
          catIconInput.value = item.emoji;
          break;
        }
      }
    });
  }
};

window.deleteCategory = function (id) {
  if (DB.getAll('menus').some(m => m.categoryId === id)) { Toast.show(t('cat_delete_warn'), 'warning'); return; }
  if (confirm(t('cat_delete_confirm'))) { 
    DB.delete('categories', id); 
    Toast.show(t('cat_deleted'), 'info'); 
    Router.render(); 
    openTagManagerModal();
  }
};


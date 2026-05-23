/* =============================================
   WishBoard — Application Logic
   ============================================= */
(function () {
    'use strict';

    // ─── Constants ───────────────────────────
    const STORAGE_KEY  = 'wishboard_items';
    const CAT_KEY      = 'wishboard_categories';
    const PREFS_KEY    = 'wishboard_prefs';

    const PRIORITY_MAP = {
        'must-have':    { label: '🔥 Must-Have',   weight: 1 },
        'nice-to-have': { label: '⭐ Nice-to-Have', weight: 2 },
        'maybe':        { label: '💭 Maybe',        weight: 3 },
    };

    const DEFAULT_CATEGORIES = [
        { id: 'electronics', name: 'Electronics', emoji: '📱', color: 'blue'   },
        { id: 'fashion',     name: 'Fashion',     emoji: '👗', color: 'pink'   },
        { id: 'home',        name: 'Home',        emoji: '🏠', color: 'yellow' },
        { id: 'books',       name: 'Books',       emoji: '📚', color: 'brown'  },
        { id: 'gaming',      name: 'Gaming',      emoji: '🎮', color: 'purple' },
        { id: 'beauty',      name: 'Beauty',      emoji: '✨', color: 'red'    },
        { id: 'sports',      name: 'Sports',      emoji: '⚽', color: 'green'  },
        { id: 'other',       name: 'Other',       emoji: '📦', color: 'gray'   },
    ];

    // ─── State ───────────────────────────────
    const state = {
        items:       [],
        categories:  [],
        view:        'all',        // all | active | purchased | cat:<id>
        layout:      'grid',       // grid | list
        sort:        'date-desc',
        search:      '',
        filterPriority: 'all',
        filterPriceMin: null,
        filterPriceMax: null,
        filterOpen:  false,
    };

    // ─── Helpers ─────────────────────────────
    function uid() {
        return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    }

    function save() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.items));
        localStorage.setItem(CAT_KEY,     JSON.stringify(state.categories));
    }

    function savePrefs() {
        localStorage.setItem(PREFS_KEY, JSON.stringify({
            layout: state.layout,
            sort:   state.sort,
        }));
    }

    async function load() {
        let hasStoredItems = false;
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            const items = raw ? JSON.parse(raw) : null;
            if (Array.isArray(items)) {
                state.items = items;
                hasStoredItems = raw !== null;
            }
        } catch (_) {}

        let hasStoredCats = false;
        try {
            const raw = localStorage.getItem(CAT_KEY);
            const cats = raw ? JSON.parse(raw) : null;
            if (Array.isArray(cats) && cats.length) {
                state.categories = cats;
                hasStoredCats = true;
            }
        } catch (_) {}

        // Seed from data.json if localStorage is empty (first visit / hosted site)
        if (!hasStoredItems) {
            try {
                const res = await fetch('data.json', { cache: 'no-cache' });
                if (res.ok) {
                    const seed = await res.json();
                    if (seed && Array.isArray(seed.items)) {
                        state.items = seed.items;
                    }
                    if (!hasStoredCats && seed && Array.isArray(seed.categories) && seed.categories.length) {
                        state.categories = seed.categories;
                        hasStoredCats = true;
                    }
                    save();
                }
            } catch (_) {}
        }

        if (!hasStoredCats && !state.categories.length) {
            state.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES));
            save();
        }

        try {
            const prefs = JSON.parse(localStorage.getItem(PREFS_KEY));
            if (prefs) {
                if (prefs.layout) state.layout = prefs.layout;
                if (prefs.sort)   state.sort   = prefs.sort;
            }
        } catch (_) {}
    }

    function fmtPrice(n) {
        if (n == null || isNaN(n)) return '';
        return '$' + Number(n).toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        });
    }

    function fmtDate(ts) {
        const d = new Date(ts);
        const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
        return months[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear();
    }

    function escHtml(s) {
        const d = document.createElement('div');
        d.textContent = s;
        return d.innerHTML;
    }

    // ─── DOM Cache ───────────────────────────
    const $ = (sel) => document.querySelector(sel);
    const $$ = (sel) => document.querySelectorAll(sel);

    let dom = {};

    function cacheDom() {
        dom = {
            sidebar:         $('#sidebar'),
            sidebarCollapse: $('#sidebar-collapse-btn'),
            mobileSidebar:   $('#mobile-sidebar-btn'),
            searchInput:     $('#search-input'),
            categoryNav:     $('#category-nav-list'),
            addCategoryBtn:  $('#add-category-btn'),
            countAll:        $('#count-all'),
            countActive:     $('#count-active'),
            countPurchased:  $('#count-purchased'),
            statTotal:       $('#stat-total'),
            statSpent:       $('#stat-spent'),
            pageTitle:       $('#page-title'),
            filterToggle:    $('#filter-toggle-btn'),
            filterPanel:     $('#filter-panel'),
            priorityChips:   $('#filter-priority-chips'),
            priceMin:        $('#price-min'),
            priceMax:        $('#price-max'),
            priceApply:      $('#price-apply-btn'),
            sortSelect:      $('#sort-select'),
            viewSwitcher:    $('#view-switcher'),
            newItemBtn:      $('#new-item-btn'),
            itemsArea:       $('#items-area'),
            itemsGrid:       $('#items-grid'),
            emptyState:      $('#empty-state'),
            emptyCta:        $('#empty-cta-btn'),
            // Item modal
            itemBackdrop:    $('#item-modal-backdrop'),
            itemModal:       $('#item-modal'),
            itemForm:        $('#item-form'),
            modalHeading:    $('#modal-heading'),
            editItemId:      $('#edit-item-id'),
            fieldName:       $('#field-name'),
            fieldPrice:      $('#field-price'),
            fieldPriority:   $('#field-priority'),
            fieldCategory:   $('#field-category'),
            fieldLink:       $('#field-link'),
            fieldImage:      $('#field-image'),
            fieldNotes:      $('#field-notes'),
            imgPreview:      $('#img-preview'),
            imgPreviewEl:    $('#img-preview-el'),
            imgClearBtn:     $('#img-clear-btn'),
            itemModalClose:  $('#item-modal-close'),
            itemModalCancel: $('#item-modal-cancel'),
            itemModalSave:   $('#item-modal-save'),
            // Category modal
            catBackdrop:     $('#cat-modal-backdrop'),
            catForm:         $('#cat-form'),
            catName:         $('#cat-name'),
            catEmoji:        $('#cat-emoji'),
            catColorDots:    $('#cat-color-dots'),
            catModalClose:   $('#cat-modal-close'),
            catModalCancel:  $('#cat-modal-cancel'),
            // Delete modal
            delBackdrop:     $('#delete-modal-backdrop'),
            delItemName:     $('#delete-item-name'),
            delCancel:       $('#delete-cancel'),
            delConfirm:      $('#delete-confirm'),
            delModalClose:   $('#delete-modal-close'),
            // Toast
            toastRack:       $('#toast-rack'),
            // Data
            exportBtn:       $('#export-btn'),
            importBtn:       $('#import-btn'),
            importFile:      $('#import-file-input'),
        };
    }

    // ─── Toast ───────────────────────────────
    function toast(msg) {
        const el = document.createElement('div');
        el.className = 'toast';
        el.textContent = msg;
        dom.toastRack.appendChild(el);
        setTimeout(() => { if (el.parentNode) el.remove(); }, 3200);
    }

    // ─── Filtering & Sorting ─────────────────
    function getFiltered() {
        let list = state.items;

        // View filter
        if (state.view === 'active') {
            list = list.filter(i => !i.purchased);
        } else if (state.view === 'purchased') {
            list = list.filter(i => i.purchased);
        } else if (state.view.startsWith('cat:')) {
            const catId = state.view.slice(4);
            list = list.filter(i => i.category === catId);
        }

        // Priority
        if (state.filterPriority !== 'all') {
            list = list.filter(i => i.priority === state.filterPriority);
        }

        // Price range
        if (state.filterPriceMin != null) {
            list = list.filter(i => (i.price || 0) >= state.filterPriceMin);
        }
        if (state.filterPriceMax != null) {
            list = list.filter(i => (i.price || 0) <= state.filterPriceMax);
        }

        // Search
        if (state.search.trim()) {
            const q = state.search.toLowerCase().trim();
            list = list.filter(i =>
                (i.name || '').toLowerCase().includes(q) ||
                (i.notes || '').toLowerCase().includes(q) ||
                getCategoryName(i.category).toLowerCase().includes(q)
            );
        }

        // Sort
        list = [...list];
        switch (state.sort) {
            case 'date-desc':
                list.sort((a, b) => b.createdAt - a.createdAt);
                break;
            case 'date-asc':
                list.sort((a, b) => a.createdAt - b.createdAt);
                break;
            case 'price-asc':
                list.sort((a, b) => (a.price || 0) - (b.price || 0));
                break;
            case 'price-desc':
                list.sort((a, b) => (b.price || 0) - (a.price || 0));
                break;
            case 'name-asc':
                list.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
                break;
            case 'name-desc':
                list.sort((a, b) => (b.name || '').localeCompare(a.name || ''));
                break;
            case 'priority':
                list.sort((a, b) => (PRIORITY_MAP[a.priority]?.weight || 9) - (PRIORITY_MAP[b.priority]?.weight || 9));
                break;
        }

        return list;
    }

    // ─── Category Helpers ────────────────────
    function getCat(id) {
        return state.categories.find(c => c.id === id);
    }

    function getCategoryName(id) {
        const c = getCat(id);
        return c ? c.name : '';
    }

    // ─── Render ──────────────────────────────
    function render() {
        renderSidebarNav();
        renderStats();
        renderItems();
        updateToolbar();
    }

    function renderSidebarNav() {
        // View counts
        const all       = state.items.length;
        const active    = state.items.filter(i => !i.purchased).length;
        const purchased = state.items.filter(i => i.purchased).length;
        dom.countAll.textContent       = all;
        dom.countActive.textContent    = active;
        dom.countPurchased.textContent = purchased;

        // View buttons active state
        $$('.nav-item[data-view]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.view === state.view);
        });

        // Categories
        dom.categoryNav.innerHTML = '';
        state.categories.forEach(cat => {
            const count = state.items.filter(i => i.category === cat.id).length;
            const btn = document.createElement('button');
            btn.className = 'nav-item' + (state.view === 'cat:' + cat.id ? ' active' : '');
            btn.dataset.view = 'cat:' + cat.id;
            btn.innerHTML = `
                <span class="nav-emoji">${escHtml(cat.emoji)}</span>
                <span class="nav-label">${escHtml(cat.name)}</span>
                <span class="nav-badge">${count}</span>
                <button class="nav-category-delete" data-cat-id="${cat.id}" title="Remove category">×</button>
            `;
            btn.addEventListener('click', (e) => {
                if (e.target.closest('.nav-category-delete')) return;
                state.view = 'cat:' + cat.id;
                render();
                closeMobileSidebar();
            });
            dom.categoryNav.appendChild(btn);
        });

        // Delete category handlers
        dom.categoryNav.querySelectorAll('.nav-category-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const catId = btn.dataset.catId;
                state.categories = state.categories.filter(c => c.id !== catId);
                // Move items in that category to 'other'
                state.items.forEach(item => {
                    if (item.category === catId) item.category = 'other';
                });
                if (state.view === 'cat:' + catId) state.view = 'all';
                save();
                render();
                toast('Category removed');
            });
        });
    }

    function renderStats() {
        const active    = state.items.filter(i => !i.purchased);
        const purchased = state.items.filter(i => i.purchased);
        const totalVal  = active.reduce((s, i) => s + (i.price || 0), 0);
        const spentVal  = purchased.reduce((s, i) => s + (i.price || 0), 0);
        dom.statTotal.textContent = fmtPrice(totalVal);
        dom.statSpent.textContent = fmtPrice(spentVal);
    }

    function renderItems() {
        const items = getFiltered();
        const grid  = dom.itemsGrid;

        // Page title
        if (state.view === 'all') {
            dom.pageTitle.textContent = 'All Items';
        } else if (state.view === 'active') {
            dom.pageTitle.textContent = 'Active';
        } else if (state.view === 'purchased') {
            dom.pageTitle.textContent = 'Purchased';
        } else if (state.view.startsWith('cat:')) {
            const cat = getCat(state.view.slice(4));
            dom.pageTitle.textContent = cat ? cat.emoji + ' ' + cat.name : 'Category';
        }

        // Empty state
        if (items.length === 0) {
            grid.innerHTML = '';
            dom.emptyState.classList.add('visible');
            dom.itemsArea.style.display = 'none';
        } else {
            dom.emptyState.classList.remove('visible');
            dom.itemsArea.style.display = '';
            grid.className = 'items-grid' + (state.layout === 'list' ? ' list-layout' : '');
            grid.innerHTML = items.map(item => cardHTML(item)).join('');
            bindCardEvents();
        }
    }

    function cardHTML(item) {
        const cat = getCat(item.category);
        const catColor = cat ? cat.color : 'gray';
        const catLabel = cat ? (cat.emoji + ' ' + cat.name) : '';
        const prioLabel = PRIORITY_MAP[item.priority]?.label || '';
        const purchased = item.purchased ? ' purchased' : '';

        const coverHtml = item.imageUrl
            ? `<div class="card-cover"><img src="${escHtml(item.imageUrl)}" alt="${escHtml(item.name)}" loading="lazy" onerror="this.parentElement.innerHTML='<div class=card-no-image>🛍️</div>'"></div>`
            : '';

        const priceHtml = item.price
            ? `<div class="card-price">${fmtPrice(item.price)}</div>`
            : '';

        const notesHtml = item.notes
            ? `<div class="card-notes">${escHtml(item.notes)}</div>`
            : '';

        const linkHtml = item.url
            ? `<a href="${escHtml(item.url)}" target="_blank" rel="noopener" class="card-link-btn" title="Open store link">
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M6 3H3v10h10v-3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 2h5v5M14 2L7 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
                Link
               </a>`
            : '';

        return `
        <div class="item-card${purchased}" data-id="${item.id}">
            ${coverHtml}
            <div class="card-body">
                <div class="card-top-row">
                    <label class="card-checkbox">
                        <input type="checkbox" ${item.purchased ? 'checked' : ''} data-action="toggle" data-id="${item.id}">
                        <div class="check-box">
                            <svg width="12" height="12" viewBox="0 0 16 16" fill="none"><path d="M3 8.5l3.5 3.5 6.5-8" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                        </div>
                    </label>
                    <span class="card-name">${escHtml(item.name)}</span>
                </div>
                ${priceHtml}
                <div class="card-tags">
                    ${catLabel ? `<span class="tag tag-${catColor}">${escHtml(catLabel)}</span>` : ''}
                    ${prioLabel ? `<span class="tag tag-priority">${prioLabel}</span>` : ''}
                </div>
                ${notesHtml}
                <div class="card-meta">
                    <span class="card-date">${fmtDate(item.createdAt)}</span>
                    <div style="display:flex;align-items:center;gap:4px;">
                        ${linkHtml}
                        <div class="card-actions">
                            <button class="card-action-btn action-edit" data-action="edit" data-id="${item.id}" title="Edit">
                                <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M11.5 2.5l2 2-8 8H3.5v-2l8-8z" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            </button>
                            <button class="card-action-btn action-delete" data-action="delete" data-id="${item.id}" title="Delete">
                                <svg width="14" height="14" viewBox="0 0 16 16" fill="none"><path d="M3 5h10M5 5V3.5a1 1 0 011-1h4a1 1 0 011 1V5m1 0v8a1 1 0 01-1 1H5a1 1 0 01-1-1V5" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>`;
    }

    function bindCardEvents() {
        // Toggle purchased
        dom.itemsGrid.querySelectorAll('[data-action="toggle"]').forEach(input => {
            input.addEventListener('change', (e) => {
                const id = input.dataset.id;
                const item = state.items.find(i => i.id === id);
                if (!item) return;
                item.purchased = input.checked;
                item.updatedAt = Date.now();
                save();
                render();
                toast(item.purchased ? '✅ Marked as purchased' : 'Moved back to active');
            });
        });

        // Edit
        dom.itemsGrid.querySelectorAll('[data-action="edit"]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openEditModal(btn.dataset.id);
            });
        });

        // Delete
        dom.itemsGrid.querySelectorAll('[data-action="delete"]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                openDeleteModal(btn.dataset.id);
            });
        });
    }

    function updateToolbar() {
        // Sort select
        dom.sortSelect.value = state.sort;

        // View buttons
        $$('.view-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.layout === state.layout);
        });

        // Filter toggle
        dom.filterToggle.classList.toggle('active', state.filterOpen);
    }

    // ─── Modals ──────────────────────────────
    function populateCategorySelect() {
        dom.fieldCategory.innerHTML = state.categories.map(c =>
            `<option value="${c.id}">${c.emoji} ${escHtml(c.name)}</option>`
        ).join('');
    }

    function openAddModal() {
        dom.editItemId.value = '';
        dom.itemForm.reset();
        dom.imgPreview.classList.remove('visible');
        dom.modalHeading.textContent = 'New item';
        dom.itemModalSave.textContent = 'Add item';
        populateCategorySelect();
        dom.itemBackdrop.classList.add('open');
        dom.fieldName.focus();
    }

    function openEditModal(id) {
        const item = state.items.find(i => i.id === id);
        if (!item) return;
        populateCategorySelect();
        dom.editItemId.value    = id;
        dom.fieldName.value     = item.name;
        dom.fieldPrice.value    = item.price || '';
        dom.fieldPriority.value = item.priority;
        dom.fieldCategory.value = item.category;
        dom.fieldLink.value     = item.url || '';
        dom.fieldImage.value    = item.imageUrl || '';
        dom.fieldNotes.value    = item.notes || '';
        dom.modalHeading.textContent = 'Edit item';
        dom.itemModalSave.textContent = 'Save changes';

        if (item.imageUrl) {
            dom.imgPreviewEl.src = item.imageUrl;
            dom.imgPreview.classList.add('visible');
        } else {
            dom.imgPreview.classList.remove('visible');
        }

        dom.itemBackdrop.classList.add('open');
        dom.fieldName.focus();
    }

    function closeItemModal() {
        dom.itemBackdrop.classList.remove('open');
    }

    function handleItemSubmit(e) {
        e.preventDefault();
        const name = dom.fieldName.value.trim();
        if (!name) {
            dom.fieldName.focus();
            return;
        }

        const data = {
            name,
            price:    dom.fieldPrice.value ? parseFloat(dom.fieldPrice.value) : null,
            priority: dom.fieldPriority.value,
            category: dom.fieldCategory.value,
            url:      dom.fieldLink.value.trim(),
            imageUrl: dom.fieldImage.value.trim(),
            notes:    dom.fieldNotes.value.trim(),
        };

        const editId = dom.editItemId.value;
        if (editId) {
            // Update
            const item = state.items.find(i => i.id === editId);
            if (item) {
                Object.assign(item, data);
                item.updatedAt = Date.now();
                toast('Item updated');
            }
        } else {
            // Create
            state.items.push({
                id: uid(),
                ...data,
                purchased: false,
                createdAt: Date.now(),
                updatedAt: Date.now(),
            });
            toast('Item added to wishlist');
        }

        save();
        closeItemModal();
        render();
    }

    // Category Modal
    function openCategoryModal() {
        dom.catForm.reset();
        dom.catColorDots.querySelectorAll('.dot').forEach((d, i) => {
            d.classList.toggle('active', i === 0);
        });
        dom.catBackdrop.classList.add('open');
        dom.catName.focus();
    }

    function closeCategoryModal() {
        dom.catBackdrop.classList.remove('open');
    }

    function handleCategorySubmit(e) {
        e.preventDefault();
        const name  = dom.catName.value.trim();
        if (!name) return;
        const emoji = dom.catEmoji.value.trim() || '📂';
        const activeDot = dom.catColorDots.querySelector('.dot.active');
        const color = activeDot ? activeDot.dataset.color : 'gray';

        state.categories.push({
            id: name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + uid(),
            name,
            emoji,
            color,
        });

        save();
        closeCategoryModal();
        render();
        toast('Category added');
    }

    // Delete Modal
    let pendingDeleteId = null;

    function openDeleteModal(id) {
        const item = state.items.find(i => i.id === id);
        if (!item) return;
        pendingDeleteId = id;
        dom.delItemName.textContent = item.name;
        dom.delBackdrop.classList.add('open');
    }

    function closeDeleteModal() {
        dom.delBackdrop.classList.remove('open');
        pendingDeleteId = null;
    }

    function confirmDelete() {
        if (!pendingDeleteId) return;
        state.items = state.items.filter(i => i.id !== pendingDeleteId);
        save();
        closeDeleteModal();
        render();
        toast('Item removed');
    }

    // ─── Sidebar Toggle ──────────────────────
    function toggleSidebar() {
        dom.sidebar.classList.toggle('collapsed');
    }

    function openMobileSidebar() {
        dom.sidebar.classList.add('mobile-open');
        // Create overlay
        let overlay = document.querySelector('.sidebar-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.className = 'sidebar-overlay';
            document.body.appendChild(overlay);
        }
        overlay.classList.add('visible');
        overlay.onclick = closeMobileSidebar;
    }

    function closeMobileSidebar() {
        dom.sidebar.classList.remove('mobile-open');
        const overlay = document.querySelector('.sidebar-overlay');
        if (overlay) overlay.classList.remove('visible');
    }

    // ─── Image Preview ───────────────────────
    function handleImageInput() {
        const url = dom.fieldImage.value.trim();
        if (url) {
            dom.imgPreviewEl.src = url;
            dom.imgPreviewEl.onload = () => {
                dom.imgPreview.classList.add('visible');
            };
            dom.imgPreviewEl.onerror = () => {
                dom.imgPreview.classList.remove('visible');
            };
        } else {
            dom.imgPreview.classList.remove('visible');
        }
    }

    // ─── Event Bindings ──────────────────────
    // ─── Export / Import ─────────────────────
    function exportData() {
        const payload = {
            version:    1,
            exportedAt: new Date().toISOString(),
            items:      state.items,
            categories: state.categories,
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url  = URL.createObjectURL(blob);
        const a    = document.createElement('a');
        const stamp = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `wishboard-${stamp}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast(`Exported ${state.items.length} item${state.items.length === 1 ? '' : 's'}`);
    }

    function importData(file) {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const data = JSON.parse(e.target.result);
                const items = Array.isArray(data.items) ? data.items : (Array.isArray(data) ? data : null);
                if (!items) {
                    toast('Invalid file — no items found');
                    return;
                }
                state.items = items;
                if (Array.isArray(data.categories) && data.categories.length) {
                    state.categories = data.categories;
                }
                save();
                render();
                toast(`Imported ${items.length} item${items.length === 1 ? '' : 's'}`);
            } catch (err) {
                toast('Could not read file — invalid JSON');
            }
        };
        reader.readAsText(file);
    }

    function bindEvents() {
        // Sidebar nav views
        $$('.nav-item[data-view]').forEach(btn => {
            btn.addEventListener('click', () => {
                state.view = btn.dataset.view;
                render();
                closeMobileSidebar();
            });
        });

        // Sidebar collapse
        dom.sidebarCollapse.addEventListener('click', toggleSidebar);
        dom.mobileSidebar.addEventListener('click', openMobileSidebar);

        // Search
        let searchTimer;
        dom.searchInput.addEventListener('input', () => {
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                state.search = dom.searchInput.value;
                render();
            }, 200);
        });

        // Sort
        dom.sortSelect.addEventListener('change', () => {
            state.sort = dom.sortSelect.value;
            savePrefs();
            render();
        });

        // View toggle
        $$('.view-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                state.layout = btn.dataset.layout;
                savePrefs();
                render();
            });
        });

        // Filter toggle
        dom.filterToggle.addEventListener('click', () => {
            state.filterOpen = !state.filterOpen;
            dom.filterPanel.classList.toggle('open', state.filterOpen);
            dom.filterToggle.classList.toggle('active', state.filterOpen);
        });

        // Priority chips
        dom.priorityChips.addEventListener('click', (e) => {
            const chip = e.target.closest('.chip');
            if (!chip) return;
            dom.priorityChips.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            state.filterPriority = chip.dataset.priority;
            render();
        });

        // Price filter
        dom.priceApply.addEventListener('click', () => {
            state.filterPriceMin = dom.priceMin.value ? parseFloat(dom.priceMin.value) : null;
            state.filterPriceMax = dom.priceMax.value ? parseFloat(dom.priceMax.value) : null;
            render();
        });

        // New item buttons
        dom.newItemBtn.addEventListener('click', openAddModal);
        dom.emptyCta.addEventListener('click', openAddModal);

        // Item modal
        dom.itemModalClose.addEventListener('click', closeItemModal);
        dom.itemModalCancel.addEventListener('click', closeItemModal);
        dom.itemForm.addEventListener('submit', handleItemSubmit);
        dom.itemBackdrop.addEventListener('click', (e) => {
            if (e.target === dom.itemBackdrop) closeItemModal();
        });

        // Image preview
        dom.fieldImage.addEventListener('input', handleImageInput);
        dom.fieldImage.addEventListener('change', handleImageInput);
        dom.imgClearBtn.addEventListener('click', () => {
            dom.fieldImage.value = '';
            dom.imgPreview.classList.remove('visible');
        });

        // Category modal
        dom.addCategoryBtn.addEventListener('click', openCategoryModal);
        dom.catModalClose.addEventListener('click', closeCategoryModal);
        dom.catModalCancel.addEventListener('click', closeCategoryModal);
        dom.catForm.addEventListener('submit', handleCategorySubmit);
        dom.catBackdrop.addEventListener('click', (e) => {
            if (e.target === dom.catBackdrop) closeCategoryModal();
        });

        // Color dots
        dom.catColorDots.addEventListener('click', (e) => {
            const dot = e.target.closest('.dot');
            if (!dot) return;
            dom.catColorDots.querySelectorAll('.dot').forEach(d => d.classList.remove('active'));
            dot.classList.add('active');
        });

        // Delete modal
        dom.delModalClose.addEventListener('click', closeDeleteModal);
        dom.delCancel.addEventListener('click', closeDeleteModal);
        dom.delConfirm.addEventListener('click', confirmDelete);
        dom.delBackdrop.addEventListener('click', (e) => {
            if (e.target === dom.delBackdrop) closeDeleteModal();
        });

        // Export / Import
        if (dom.exportBtn) dom.exportBtn.addEventListener('click', exportData);
        if (dom.importBtn) dom.importBtn.addEventListener('click', () => dom.importFile.click());
        if (dom.importFile) dom.importFile.addEventListener('change', (e) => {
            const file = e.target.files && e.target.files[0];
            if (file) importData(file);
            e.target.value = '';
        });

        // Global keyboard
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeItemModal();
                closeCategoryModal();
                closeDeleteModal();
            }
        });
    }

    // ─── Init ────────────────────────────────
    async function init() {
        cacheDom();
        await load();
        bindEvents();
        render();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();

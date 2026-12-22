(function () {
  const TOKEN_KEY = 'findit_token';
  const USER_KEY = 'findit_user';

  let cachedMeta = null;

  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  function getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function setSession(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr.length === 10 ? `${dateStr}T00:00:00` : dateStr);
    if (Number.isNaN(d.getTime())) return escapeHtml(dateStr);
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  }

  function formatDateTime(ts) {
    if (!ts) return '—';
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return escapeHtml(ts);
    return d.toLocaleString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(url, {
      ...options,
      headers,
    });

    let data = {};
    try {
      data = await res.json();
    } catch {
      data = {};
    }

    if (res.status === 401 && token && !url.includes('/api/auth/login')) {
      clearSession();
    }

    if (!res.ok) {
      const err = new Error(data.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  function ensureToastContainer() {
    let el = document.getElementById('toastContainer');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toastContainer';
      el.className = 'toast-container';
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(message, type = 'info') {
    const container = ensureToastContainer();
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.remove();
    }, 3600);
  }

  function ensureModal() {
    let backdrop = document.getElementById('appModal');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'appModal';
      backdrop.className = 'modal-backdrop hidden';
      backdrop.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
          <div class="modal-head">
            <h2 class="modal-title" id="modalTitle"></h2>
            <button type="button" class="modal-close" id="modalCloseBtn" aria-label="Close modal">&times;</button>
          </div>
          <div id="modalBody"></div>
          <div class="modal-foot hidden" id="modalFoot"></div>
        </div>
      `;
      document.body.appendChild(backdrop);

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
      });
      backdrop.querySelector('#modalCloseBtn').addEventListener('click', closeModal);
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) {
          closeModal();
        }
      });
    }
    return backdrop;
  }

  function openModal({ title, bodyHtml, footerHtml = '' }) {
    const backdrop = ensureModal();
    backdrop.querySelector('#modalTitle').textContent = title;
    backdrop.querySelector('#modalBody').innerHTML = bodyHtml;
    const foot = backdrop.querySelector('#modalFoot');
    if (footerHtml) {
      foot.innerHTML = footerHtml;
      foot.classList.remove('hidden');
    } else {
      foot.innerHTML = '';
      foot.classList.add('hidden');
    }
    backdrop.classList.remove('hidden');
    return backdrop;
  }

  function closeModal() {
    const backdrop = document.getElementById('appModal');
    if (backdrop) {
      backdrop.classList.add('hidden');
    }
  }

  function typeBadge(type) {
    const safe = escapeHtml(type);
    const cls = type === 'lost' ? 'badge-lost' : 'badge-found';
    return `<span class="badge ${cls}">${safe}</span>`;
  }

  function statusBadge(status) {
    const safe = escapeHtml(status);
    return `<span class="badge badge-${safe}">${safe}</span>`;
  }

  function renderNavLinks(activePage, user) {
    const links = [
      { id: 'dashboard', href: 'index.html', label: 'Dashboard' },
      { id: 'browse', href: 'browse.html', label: 'Browse Items' },
      { id: 'report', href: 'report.html', label: 'Report Item' },
      { id: 'claims', href: 'claims.html', label: 'Claims' },
    ];
    if (user && user.role === 'admin') {
      links.push({ id: 'admin', href: 'admin.html', label: 'Admin' });
    }
    return links
      .map(
        (l) =>
          `<a class="nav-link ${activePage === l.id ? 'active' : ''}" href="${l.href}">${l.label}</a>`
      )
      .join('');
  }

  function renderAuthControls(user) {
    if (!user) {
      return `
        <a class="btn btn-ghost btn-sm" href="login.html">Sign In</a>
        <a class="btn btn-primary btn-sm" href="register.html">Register</a>
      `;
    }
    const initials = (user.name || 'U')
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join('');
    const roleTag = user.role === 'admin' ? '<span class="user-role-tag">Admin</span>' : '';
    return `
      <div class="user-pill">
        <span class="user-avatar">${escapeHtml(initials)}</span>
        <span>${escapeHtml(user.name)}</span>
        ${roleTag}
      </div>
      <button type="button" class="btn btn-secondary btn-sm logout-trigger">Log Out</button>
    `;
  }

  async function initNav(activePage) {
    let user = getUser();
    const header = document.getElementById('siteHeader');
    if (!header) return user;

    if (getToken()) {
      try {
        const res = await apiFetch('/api/auth/me');
        user = res.user;
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      } catch {
        clearSession();
        user = null;
      }
    }

    const navHtml = renderNavLinks(activePage, user);
    const authHtml = renderAuthControls(user);

    header.innerHTML = `
      <div class="container nav-bar">
        <a class="brand" href="index.html">
          <span class="brand-mark">F</span>
          <span class="brand-text">
            <span class="brand-name">FindIt</span>
            <span class="brand-sub">Campus Lost &amp; Found</span>
          </span>
        </a>
        <nav class="nav-links desktop-only" aria-label="Primary navigation">
          ${navHtml}
        </nav>
        <div class="nav-auth desktop-only">
          ${authHtml}
        </div>
        <button type="button" class="nav-toggle" id="navToggleBtn" aria-expanded="false">Menu</button>
      </div>
      <div class="mobile-drawer" id="mobileDrawer">
        <nav class="nav-links" aria-label="Mobile navigation">
          ${navHtml}
        </nav>
        <div class="nav-auth">
          ${authHtml}
        </div>
      </div>
    `;

    const toggleBtn = document.getElementById('navToggleBtn');
    const drawer = document.getElementById('mobileDrawer');
    if (toggleBtn && drawer) {
      toggleBtn.addEventListener('click', () => {
        const open = drawer.classList.toggle('open');
        toggleBtn.setAttribute('aria-expanded', String(open));
      });
    }

    header.querySelectorAll('.logout-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        clearSession();
        showToast('You have been logged out.', 'info');
        window.location.href = 'index.html';
      });
    });

    return user;
  }

  async function loadMeta() {
    if (cachedMeta) return cachedMeta;
    cachedMeta = await apiFetch('/api/meta');
    return cachedMeta;
  }

  function renderItemCard(item, currentUser) {
    const canClaim = item.item_type === 'found' && item.status === 'open';
    const isOwnerOrAdmin =
      currentUser && (currentUser.role === 'admin' || currentUser.user_id === item.user_id);

    return `
      <article class="item-card" data-item-id="${item.item_id}">
        <div class="card-badges">
          ${typeBadge(item.item_type)}
          ${statusBadge(item.status)}
        </div>
        <h3 class="item-title">${escapeHtml(item.item_name)}</h3>
        <p class="item-desc">${escapeHtml(item.description || 'No description provided.')}</p>
        <div class="item-meta">
          <div class="meta-pair">
            <span class="meta-k">Category</span>
            <span class="meta-v">${escapeHtml(item.category_name)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Location</span>
            <span class="meta-v">${escapeHtml(item.location_name)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Incident Date</span>
            <span class="meta-v">${formatDate(item.item_date)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Reported By</span>
            <span class="meta-v">${escapeHtml(item.reporter_name)}</span>
          </div>
        </div>
        <div class="card-actions">
          <button type="button" class="btn btn-secondary btn-sm view-item-btn" data-item-id="${item.item_id}">
            View Details
          </button>
          ${
            canClaim
              ? `<a class="btn btn-primary btn-sm" href="claims.html?itemId=${item.item_id}">Claim Item</a>`
              : isOwnerOrAdmin
              ? `<span class="meta-k">${item.pending_claims_count ? `${item.pending_claims_count} pending claim(s)` : 'Your report'}</span>`
              : ''
          }
        </div>
      </article>
    `;
  }

  async function openItemModal(itemId, currentUser, onDeleted) {
    openModal({
      title: 'Loading item details...',
      bodyHtml: '<div class="loading-box"><div class="spinner"></div>Loading record...</div>',
    });

    try {
      const { item } = await apiFetch(`/api/items/${itemId}`);
      const canClaim = item.item_type === 'found' && item.status === 'open';
      const canDelete =
        currentUser && (currentUser.role === 'admin' || currentUser.user_id === item.user_id);

      const bodyHtml = `
        <div style="display:flex; gap:8px; margin-bottom:14px;">
          ${typeBadge(item.item_type)}
          ${statusBadge(item.status)}
        </div>
        <p style="margin:0 0 16px; color:var(--ink-secondary); white-space:pre-line;">${escapeHtml(
          item.description || 'No description provided.'
        )}</p>
        <div class="item-meta">
          <div class="meta-pair">
            <span class="meta-k">Category</span>
            <span class="meta-v">${escapeHtml(item.category_name)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Location</span>
            <span class="meta-v">${escapeHtml(item.location_name)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Incident Date</span>
            <span class="meta-v">${formatDate(item.item_date)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Reported By</span>
            <span class="meta-v">${escapeHtml(item.reporter_name)}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Report ID</span>
            <span class="meta-v">#${item.item_id}</span>
          </div>
          <div class="meta-pair">
            <span class="meta-k">Pending Claims</span>
            <span class="meta-v">${Number(item.pending_claims_count || 0)}</span>
          </div>
        </div>
      `;

      const footerButtons = [];
      if (canDelete) {
        footerButtons.push(
          `<button type="button" class="btn btn-danger btn-sm" id="modalDeleteItemBtn">Delete Report</button>`
        );
      }
      if (canClaim) {
        footerButtons.push(
          `<a class="btn btn-primary btn-sm" href="claims.html?itemId=${item.item_id}">Submit Ownership Claim</a>`
        );
      }
      footerButtons.push(
        `<button type="button" class="btn btn-secondary btn-sm" id="modalDoneBtn">Close</button>`
      );

      openModal({
        title: item.item_name,
        bodyHtml,
        footerHtml: footerButtons.join(''),
      });

      const doneBtn = document.getElementById('modalDoneBtn');
      if (doneBtn) doneBtn.addEventListener('click', closeModal);

      const delBtn = document.getElementById('modalDeleteItemBtn');
      if (delBtn) {
        delBtn.addEventListener('click', async () => {
          delBtn.disabled = true;
          delBtn.textContent = 'Deleting...';
          try {
            await apiFetch(`/api/items/${item.item_id}`, { method: 'DELETE' });
            closeModal();
            showToast('Item report deleted.', 'success');
            if (typeof onDeleted === 'function') onDeleted();
          } catch (err) {
            showToast(err.message, 'error');
            delBtn.disabled = false;
            delBtn.textContent = 'Delete Report';
          }
        });
      }
    } catch (err) {
      openModal({
        title: 'Unable to load item',
        bodyHtml: `<div class="form-error">${escapeHtml(err.message)}</div>`,
      });
    }
  }

  window.FindIt = {
    getToken,
    getUser,
    setSession,
    clearSession,
    escapeHtml,
    formatDate,
    formatDateTime,
    apiFetch,
    showToast,
    openModal,
    closeModal,
    typeBadge,
    statusBadge,
    initNav,
    loadMeta,
    renderItemCard,
    openItemModal,
  };
})();

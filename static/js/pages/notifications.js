(function () {
  'use strict';

  const { escapeHtml, formatRelative } = Stockly.core.format;

  // ── State ───────────────────────────────────────────
  let allNotifications   = [];
  let filteredNotifications = [];
  let activeType         = '';
  let activeStatus       = '';
  let pollInterval       = null;
  let lastKnownIds       = new Set();
  let isFirstLoad        = true;
  let currentOffset      = 0;
  const PAGE_SIZE        = 10;
  let hasMoreNotifications = true;
  let activeToast        = null;

  // ── Icons per type ──────────────────────────────────
  const ICONS = {
    info: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    success: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`,
    warning: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    error: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
  };

  // ── DOM refs ────────────────────────────────────────
  const listEl      = document.getElementById('page-notifications-list');
  const emptyEl     = document.getElementById('empty-state');
  const loadingEl   = document.getElementById('loading-state');
  const hdrCount    = document.getElementById('hdr-count');
  const hdrUnread   = document.getElementById('hdr-unread');
  const liveDot     = document.getElementById('live-dot');
  const liveLabel   = document.getElementById('live-label');

  // ── Init ────────────────────────────────────────────
  document.addEventListener('DOMContentLoaded', function () {
    loadNotifications();
    setupFilters();
    setupMarkAll();
  });

  // ── Fetch initial state ──────────────────────────────
  async function loadNotifications(silent = false) {
    try {
      currentOffset = 0;
      const data = await Stockly.core.http.get(`/api/notifications/all?limit=${PAGE_SIZE}&offset=0`);

      const incoming = Array.isArray(data) ? data : [];

      lastKnownIds = new Set(incoming.map(n => n.id));
      allNotifications = incoming;
      hasMoreNotifications = incoming.length >= PAGE_SIZE;
      isFirstLoad = false;
      currentOffset = PAGE_SIZE;

      setLive(true);
      updateHeader();
      applyFilters(silent);
    } catch (e) {
      console.error('Error cargando notificaciones:', e);
      setLive(false);
      if (!silent) showError();
    }
  }

  // ── Load more notifications ─────────────────────────
  async function loadMoreNotifications() {
    try {
      const loadMoreBtn = document.getElementById('load-more-btn');
      const loadMoreWrap = document.getElementById('load-more-wrap');
      loadMoreBtn.disabled = true;
      loadMoreBtn.textContent = 'Cargando...';

      const data = await Stockly.core.http.get(`/api/notifications/all?limit=${PAGE_SIZE}&offset=${currentOffset}`);

      const incoming = Array.isArray(data) ? data : [];

      // Filtrar solo nuevas notificaciones que no hemos visto (evitar duplicados)
      const newNotifs = incoming.filter(n => !lastKnownIds.has(n.id));

      // Agregar solo las nuevas notificaciones al final
      allNotifications.push(...newNotifs);
      newNotifs.forEach(n => lastKnownIds.add(n.id));

      // Verificar si hay más (basado en si obtuvimos menos de PAGE_SIZE)
      hasMoreNotifications = incoming.length >= PAGE_SIZE && newNotifs.length > 0;
      currentOffset += PAGE_SIZE;

      // Re-renderizar
      applyFilters();

      // Actualizar estado del botón
      if (!hasMoreNotifications) {
        loadMoreWrap.hidden = true;
      } else {
        loadMoreBtn.disabled = false;
        loadMoreBtn.textContent = 'Cargar más';
      }
    } catch (e) {
      console.error('Error cargando más notificaciones:', e);
      const loadMoreBtn = document.getElementById('load-more-btn');
      loadMoreBtn.disabled = false;
      loadMoreBtn.textContent = 'Error al cargar';
    }
  }

  // ── Server-Sent Events (push real, sin polling) ─────
  let eventSource = null;

  // ── Render ──────────────────────────────────────────
  function applyFilters(silent = false) {
    filteredNotifications = allNotifications.filter(n => {
      const typeOk   = !activeType   || n.type === activeType;
      const statusOk = !activeStatus ||
        (activeStatus === 'read'   && n.is_read) ||
        (activeStatus === 'unread' && !n.is_read);
      return typeOk && statusOk;
    });

    if (!silent) render();
    else render();
  }

  function render() {
    loadingEl.hidden = true;

    if (filteredNotifications.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      document.getElementById('load-more-wrap').hidden = true;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    // Mostrar botón "Cargar más" solo si hay más notificaciones y sin filtros activos
    const loadMoreWrap = document.getElementById('load-more-wrap');
    loadMoreWrap.hidden = !(hasMoreNotifications && !activeType && !activeStatus);

    listEl.innerHTML = filteredNotifications.map((n, i) => {
      const type     = n.type || 'info';
      const isUnread = !n.is_read;
      const time     = formatRelative(n.created_at);
      const delayClass = `notif-card--delay-${Math.min(i, 8)}`;

      return `
        <div class="notif-card ${isUnread ? 'unread' : ''} type-${type} ${delayClass}"
             data-id="${n.id}">

          <div class="notif-card__icon notif-card__icon--${type}">
            ${ICONS[type] || ICONS.info}
          </div>

          <div class="notif-card__body">
            <div class="notif-card__top">
              <h3 class="notif-card__title">${escapeHtml(n.title)}</h3>
              <span class="notif-card__badge badge--${type}">${type}</span>
              ${isUnread ? '<span class="notif-card__unread-dot"></span>' : ''}
            </div>
            ${n.message ? `<p class="notif-card__msg">${escapeHtml(n.message)}</p>` : ''}
            <p class="notif-card__time">${time}</p>
          </div>

          <div class="notif-card__actions">
            ${isUnread
              ? `<button class="notif-action-btn" data-action="mark-read" data-id="${n.id}">Marcar leída</button>`
              : `<span class="notif-read-check">✓ Leída</span>`
            }
            ${n.action_url
              ? `<a href="${n.action_url}" class="notif-action-btn">Ver →</a>`
              : ''
            }
            <button class="notif-delete-btn" data-action="delete" data-id="${n.id}">✕</button>
          </div>

        </div>
      `;
    }).join('');
  }

  // ── Header counters ─────────────────────────────────
  function updateHeader() {
    const total  = allNotifications.length;
    const unread = allNotifications.filter(n => !n.is_read).length;
    hdrCount.textContent  = total;
    hdrUnread.textContent = unread;
  }

  // ── Live indicator ──────────────────────────────────
  function setLive(ok) {
    if (ok) {
      liveDot.className   = 'notif-page__live-dot';
      liveLabel.textContent = 'En vivo';
    } else {
      liveDot.className   = 'notif-page__live-dot stale';
      liveLabel.textContent = 'Sin conexión';
    }
  }

  // ── Toast ───────────────────────────────────────────
  function showNewNotifToast(count) {
    const message = count === 1
      ? 'Hay 1 notificación nueva'
      : `Hay ${count} notificaciones nuevas`;
    activeToast = Stockly.ui.toast.info(message, { duration: 6000 });
  }

  window.dismissToast = function () {
    if (activeToast && typeof activeToast.dismiss === 'function') {
      activeToast.dismiss();
    }
    activeToast = null;
  };

  // ── Filters setup ───────────────────────────────────
  function setupFilters() {
    // Type tabs
    document.getElementById('type-tabs').addEventListener('click', function (e) {
      const btn = e.target.closest('.notif-tab');
      if (!btn) return;
      document.querySelectorAll('.notif-tab').forEach(b => b.classList.remove('notif-tab--active'));
      btn.classList.add('notif-tab--active');
      activeType = btn.dataset.type;
      applyFilters();
    });

    // Status toggle
    document.getElementById('status-toggle').addEventListener('click', function (e) {
      const btn = e.target.closest('.notif-toggle');
      if (!btn) return;
      document.querySelectorAll('.notif-toggle').forEach(b => b.classList.remove('notif-toggle--active'));
      btn.classList.add('notif-toggle--active');
      activeStatus = btn.dataset.status;
      applyFilters();
    });
  }

  function setupMarkAll() {
    // Usar delegación de eventos para evitar null reference errors
    // Los botones pueden no existir inicialmente (load-more-btn está oculto)
    document.addEventListener('click', (e) => {
      if (e.target.closest('#mark-all-read-btn')) {
        console.log('[setupMarkAll] Clic detectado en mark-all-read-btn');
        markAllAsRead();
      }
      if (e.target.closest('#load-more-btn')) {
        console.log('[setupMarkAll] Clic detectado en load-more-btn');
        loadMoreNotifications();
      }
      const actionEl = e.target.closest('[data-action]');
      if (actionEl) {
        const action = actionEl.dataset.action;
        if (action === 'clear-filters') {
          window.clearFilters();
        } else if (action === 'mark-read') {
          window.markAsReadN(Number(actionEl.dataset.id));
        } else if (action === 'delete') {
          window.deleteNotification(Number(actionEl.dataset.id));
        }
      }
    });
  }

  window.clearFilters = function () {
    activeType = ''; activeStatus = '';
    document.querySelectorAll('.notif-tab').forEach((b, i) => b.classList.toggle('notif-tab--active', i === 0));
    document.querySelectorAll('.notif-toggle').forEach((b, i) => b.classList.toggle('notif-toggle--active', i === 0));
    applyFilters();
  };

  // ── Actions ─────────────────────────────────────────
  // Es markAsReadN porque sino se sobrescribe con el markAsRead global del header del base.html
  window.markAsReadN = async function (id) {
    try {
      await Stockly.core.http.post(`/api/notifications/${id}/read`);
      const n = allNotifications.find(x => x.id === id);
      if (n) {
        n.is_read = 1;
        updateHeader();
        applyFilters();
        console.log('[markAsReadN] Notificación ' + id + ' marcada como leída');
      }
    } catch (e) {
      console.error('[markAsReadN] Error:', e);
      alert('Error al marcar notificación como leída');
    }
  };

  async function markAllAsRead() {
    const btn = document.getElementById('mark-all-read-btn');
    const originalText = btn.innerHTML;

    try {
      // Deshabilitar botón y mostrar estado
      btn.disabled = true;
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="notif-spin">
          <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
        </svg>
        Marcando...
      `;
      btn.classList.add('is-busy');

      const data = await Stockly.core.http.post('/api/notifications/read-all');
      console.log('[markAllAsRead] Respuesta:', data);

      // Actualizar estado local
      allNotifications.forEach(n => (n.is_read = 1));
      updateHeader();
      applyFilters();

      // Restaurar botón con confirmación
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
        ✓ Listo
      `;
      btn.classList.remove('is-busy');

      // Volver al estado normal después de 2s
      setTimeout(() => {
        btn.disabled = false;
        btn.innerHTML = originalText;
      }, 2000);

    } catch (e) {
      console.error('[markAllAsRead] Error:', e);
      btn.disabled = false;
      btn.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
        </svg>
        Error
      `;
      setTimeout(() => {
        btn.innerHTML = originalText;
      }, 3000);
      Stockly.ui.toast.error('Error al marcar todas las notificaciones como leídas. Intenta de nuevo.');
    }
  }

  window.deleteNotification = async function (id) {
    try {
      await Stockly.core.http.del(`/api/notifications/${id}/delete`);
      allNotifications = allNotifications.filter(n => n.id !== id);
      updateHeader();

      if (allNotifications.length < PAGE_SIZE && hasMoreNotifications) {
        await loadMoreNotifications();
      } else {
        applyFilters();
      }

      Stockly.ui.toast.success(' Notificación eliminada');
    } catch (e) {
      console.error('[deleteNotification] Error:', e);
      Stockly.ui.toast.error('Error al eliminar notificación');
    }
  };

  function showError() {
    loadingEl.hidden = true;
    listEl.hidden    = true;
    emptyEl.hidden   = false;
    emptyEl.querySelector('.notif-empty__title').textContent = 'Error al cargar';
    emptyEl.querySelector('.notif-empty__sub').textContent   = 'No se pudieron obtener las notificaciones';
  }

})();

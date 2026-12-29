/**
 * users-management.js — Gestión de usuarios y solicitudes de registro.
 * Todo el texto que viene del servidor se inserta con textContent.
 */
(function () {
  'use strict';

  const http = Stockly.core.http;
  const format = Stockly.core.format;
  const toast = Stockly.ui.toast;
  const openModal = Stockly.ui.modal;

  const $ = id => document.getElementById(id);
  const LIMIT = 10;
  let page = 1;
  let pages = 1;
  let status = '';
  let requestSeq = 0;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function button(text, onClick, className) {
    const node = el('button', className || 'us-action', text);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  const roleLabel = role => ({
    [window.ROLES.ROOT]: 'Root', [window.ROLES.ADMIN]: 'Admin', [window.ROLES.VENDOR]: 'Vendedor'
  }[role] || role);

  async function run(action, success) {
    try {
      const data = await action();
      toast.success(success || (data && data.message) || 'Listo');
      refresh();
      return true;
    } catch (error) {
      toast.error(error.message || 'No se pudo completar la acción. Probá de nuevo.');
      return false;
    }
  }

  /* ── Lista de usuarios ──────────────────────────────── */
  function userRow(user) {
    const row = el('tr');
    const cell = content => {
      const td = el('td');
      td.append(content);
      row.append(td);
    };

    const identity = el('div', 'us-user');
    const names = el('div');
    names.append(el('strong', '', user.username), el('small', '', user.email));
    identity.append(el('span', 'us-avatar', user.username.charAt(0).toUpperCase()), names);
    cell(identity);
    cell(el('span', 'us-badge', roleLabel(user.role)));
    cell(el('span', 'us-badge us-badge--' + (user.status ? 'on' : 'off'), user.status ? 'Activo' : 'Inactivo'));
    cell(format.formatDate(user.created_at));

    const actions = el('div', 'us-actions');
    actions.append(
      button('Editar', () => editUser(user.id)),
      button('Actividad', () => showActivity(user)),
      user.status
        ? button('Dar de baja', () => deactivate(user), 'us-action us-action--danger')
        : button('Reactivar', () => run(() => http.put('/api/users/' + user.id, { status: 1 }), 'Usuario reactivado'))
    );
    cell(actions);
    return row;
  }

  async function loadUsers() {
    const seq = ++requestSeq;
    const message = $('usersMessage');
    const params = new URLSearchParams({ page, limit: LIMIT });
    const search = $('searchInput').value.trim();
    if (search) params.set('search', search);
    if (status) params.set('status', status);

    try {
      const data = await http.get('/api/users?' + params);
      if (seq !== requestSeq) return;
      pages = data.pages;
      $('usersTableBody').replaceChildren(...data.data.map(userRow));
      message.classList.remove('is-error');
      message.classList.toggle('is-hidden', data.data.length > 0);
      message.textContent = 'No hay usuarios con estos filtros.';
      $('pageInfo').textContent = data.total + ' usuarios';
      Stockly.ui.pagination($('usersPages'), page, pages, next => { page = next; loadUsers(); });
    } catch (error) {
      if (seq !== requestSeq) return;
      $('usersTableBody').replaceChildren();
      message.className = 'us-message is-error';
      message.textContent = 'No se pudo cargar la lista. Recargá la página para reintentar.';
    }
  }

  async function loadCounts() {
    await Promise.allSettled(Array.from(document.querySelectorAll('.us-chip'), async chip => {
      const value = chip.dataset.status;
      const data = await http.get('/api/users?limit=1' + (value ? '&status=' + value : ''));
      chip.querySelector('[data-count]').textContent = data.total;
    }));
  }

  /* ── Crear y editar ─────────────────────────────────── */
  function openUserForm(user) {
    const form = $('userFormTemplate').content.firstElementChild.cloneNode(true);
    const fields = form.elements;

    form.querySelector('[data-status-field]').classList.toggle('is-hidden', !user);
    form.querySelector('[data-toggle-password]').addEventListener('click', event => {
      const show = fields.password.type === 'password';
      fields.password.type = show ? 'text' : 'password';
      event.currentTarget.textContent = show ? 'Ocultar' : 'Mostrar';
      event.currentTarget.setAttribute('aria-pressed', String(show));
    });

    if (user) {
      fields.username.value = user.username;
      fields.email.value = user.email;
      fields.role.value = user.role;
      fields.status.value = String(user.status);
      form.querySelector('[data-password-label]').textContent = 'Contraseña (en blanco para no cambiarla)';
      const self = user.username === window.CURRENT_USER;
      fields.role.disabled = fields.status.disabled = self;
    }

    async function save() {
      const payload = { username: fields.username.value.trim(), email: fields.email.value.trim() };
      const password = fields.password.value;
      if (!payload.username || !payload.email) { toast.warning('Completá nombre y correo'); return false; }
      if (!user && !password) { toast.warning('La contraseña es obligatoria'); return false; }
      if (password && password.length < 6) { toast.warning('La contraseña necesita al menos 6 caracteres'); return false; }
      if (password) payload.password = password;
      if (!fields.role.disabled) payload.role = fields.role.value;
      if (user && !fields.status.disabled) payload.status = Number(fields.status.value);
      return run(() => user ? http.put('/api/users/' + user.id, payload) : http.post('/api/users', payload));
    }

    openModal({
      title: user ? 'Editar usuario' : 'Nuevo usuario',
      content: form,
      actions: [
        { label: 'Cancelar', variant: 'ghost', close: true },
        { label: 'Guardar', variant: 'primary', close: true, onClick: save }
      ]
    });
  }

  async function editUser(id) {
    try {
      openUserForm(await http.get('/api/users/' + id));
    } catch (error) {
      toast.error('No se pudo cargar el usuario');
    }
  }

  async function deactivate(user) {
    const ok = await Stockly.ui.confirm(user.username + ' no podrá iniciar sesión hasta ser reactivado.',
      { title: '¿Dar de baja al usuario?', confirmText: 'Dar de baja', danger: true });
    if (ok) run(() => http.del('/api/users/' + user.id));
  }

  /* ── Actividad ──────────────────────────────────────── */
  function showActivity(user) {
    const body = el('div');
    const list = el('ul', 'us-activity');
    const info = el('p', 'us-message', 'Cargando actividad…');
    let offset = 0;
    const more = button('Ver más', load, 'btn btn-ghost is-hidden');
    body.append(list, info, more);
    openModal({ title: 'Actividad de ' + user.username, content: body, size: 'lg' });

    async function load() {
      try {
        const data = await http.get('/api/user/' + user.id + '?limit=' + LIMIT + '&offset=' + offset);
        const records = Array.isArray(data) ? data : (data.records || data.changes || data.data || []);
        records.forEach(record => {
          const item = el('li');
          item.append(
            el('strong', '', record.action || record.type || 'Acción'),
            el('small', '', [format.formatDate(record.timestamp || record.date || record.created_at),
              record.entity_type, record.description || record.status].filter(Boolean).join(' · '))
          );
          list.append(item);
        });
        offset += records.length;
        info.textContent = offset ? '' : 'Sin actividad registrada';
        more.classList.toggle('is-hidden', records.length < LIMIT || offset >= (data.total || Infinity));
      } catch (error) {
        info.textContent = 'No se pudo cargar la actividad. Cerrá e intentá de nuevo.';
      }
    }
    load();
  }

  /* ── Solicitudes de registro ────────────────────────── */
  async function loadApplications() {
    let data;
    try {
      data = await http.get('/api/applications?page=1&limit=100');
    } catch (error) {
      console.warn('No se pudieron cargar las solicitudes:', error.message);
      return;
    }
    $('pendingCount').textContent = data.total;
    $('applicationsSection').classList.toggle('is-hidden', !data.total);
    $('applicationsList').replaceChildren(...data.data.map(request => {
      const item = el('li');
      const who = el('div');
      who.append(el('strong', '', request.username),
        el('small', '', request.email + ' · ' + format.formatDate(request.created_at) + ' · entra como Vendedor'));
      const actions = el('div', 'us-actions');
      actions.append(
        button('Aprobar', () => run(() => http.post('/api/applications/' + request.id + '/approve'), 'Solicitud aprobada')),
        button('Rechazar', async () => {
          const ok = await Stockly.ui.confirm('Esta acción no se puede deshacer.',
            { title: '¿Rechazar la solicitud de ' + request.username + '?', confirmText: 'Rechazar', danger: true });
          if (ok) run(() => http.post('/api/applications/' + request.id + '/reject'), 'Solicitud rechazada');
        }, 'us-action us-action--danger')
      );
      item.append(who, actions);
      return item;
    }));
  }

  function refresh() {
    loadUsers();
    loadCounts();
    loadApplications();
  }

  /* ── Eventos ────────────────────────────────────────── */
  $('newUserBtn').addEventListener('click', () => openUserForm());
  $('searchInput').addEventListener('input', Stockly.core.debounce(() => { page = 1; loadUsers(); }, 350));
  document.querySelectorAll('.us-chip').forEach(chip => chip.addEventListener('click', () => {
    document.querySelectorAll('.us-chip').forEach(c => c.setAttribute('aria-pressed', String(c === chip)));
    status = chip.dataset.status;
    page = 1;
    loadUsers();
  }));

  refresh();
})();

/* Panel de notificaciones del header: render seguro con DOM/textContent. */
(function () {
  'use strict';

  function initNotificationsPanel() {
    var notifContainer = document.getElementById('notifications-container');
    var notifBtn = document.getElementById('notifications-btn');
    var notifPanel = document.getElementById('notifications-panel');
    var notifList = document.getElementById('notifications-list');
    var badge = document.getElementById('notif-badge');
    var markAllReadBtn = document.getElementById('notif-mark-all-read-btn');

    if (!notifContainer || !notifBtn || !notifPanel || !notifList || !badge) {
      return;
    }

    var eventSource = null;

    function updateBadge(count) {
      var total = Number(count) || 0;
      badge.textContent = total > 9 ? '9+' : String(total);
      badge.hidden = total <= 0;
    }

    function formatNotificationDate(value) {
      var date = new Date(value);
      if (Number.isNaN(date.getTime())) {
        return value ? String(value) : '';
      }
      return date.toLocaleString('es-ES');
    }

    function buildNotificationItem(notif) {
      var item = document.createElement('button');
      item.type = 'button';
      item.className = 'notif-panel__item';

      var dot = document.createElement('span');
      dot.className = 'notif-panel__item-dot';
      dot.setAttribute('aria-hidden', 'true');

      var body = document.createElement('span');
      body.className = 'notif-panel__item-body';

      var title = document.createElement('span');
      title.className = 'notif-panel__item-title';
      title.textContent = notif.title == null ? '' : String(notif.title);

      var message = document.createElement('span');
      message.className = 'notif-panel__item-message';
      message.textContent = notif.message == null ? '' : String(notif.message);

      var date = document.createElement('span');
      date.className = 'notif-panel__item-date';
      date.textContent = formatNotificationDate(notif.created_at);

      body.appendChild(title);
      body.appendChild(message);
      body.appendChild(date);
      item.appendChild(dot);
      item.appendChild(body);

      item.addEventListener('click', function () {
        markAsRead(notif.id);
      });

      return item;
    }

    function renderNotifications(notifications) {
      notifList.replaceChildren();

      if (!Array.isArray(notifications) || notifications.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'notif-panel__empty';
        empty.textContent = 'No hay notificaciones';
        notifList.appendChild(empty);
        return;
      }

      notifications.forEach(function (notif) {
        notifList.appendChild(buildNotificationItem(notif));
      });
    }

    function setPanelOpen(isOpen) {
      notifPanel.hidden = !isOpen;
      notifBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }

    function isPanelOpen() {
      return !notifPanel.hidden;
    }

    async function reloadUnreadList() {
      var res = await fetch('/api/notifications/unread');
      var data = await res.json();
      updateBadge(data.unread_count || 0);
      if (isPanelOpen()) {
        renderNotifications(data.notifications || []);
      }
    }

    async function markAsRead(notificationId) {
      try {
        await fetch('/api/notifications/' + encodeURIComponent(notificationId) + '/read', {
          method: 'POST'
        });
        await reloadUnreadList();
      } catch (error) {
        console.error('Error marcando notificación como leída:', error);
      }
    }

    async function markAllAsRead() {
      try {
        await fetch('/api/notifications/read-all', { method: 'POST' });
        var res = await fetch('/api/notifications/unread');
        var data = await res.json();
        updateBadge(data.unread_count || 0);
        renderNotifications(data.notifications || []);
      } catch (error) {
        console.error('Error marcando notificaciones como leídas:', error);
      }
    }

    function connectSSE() {
      eventSource = new EventSource('/api/notifications/stream');

      eventSource.addEventListener('init', function (event) {
        var data = JSON.parse(event.data);
        updateBadge(data.count || 0);
        if (isPanelOpen()) {
          renderNotifications(data.notifications || []);
        }
      });

      eventSource.addEventListener('update', function (event) {
        var data = JSON.parse(event.data);
        updateBadge(data.count || 0);
        if (isPanelOpen()) {
          renderNotifications(data.notifications || []);
        }
      });

      eventSource.onerror = function () {
        eventSource.close();
        setTimeout(connectSSE, 5000);
      };
    }

    notifBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      var willOpen = !isPanelOpen();
      setPanelOpen(willOpen);
      if (willOpen) {
        fetch('/api/notifications/unread')
          .then(function (res) { return res.json(); })
          .then(function (data) { renderNotifications(data.notifications || []); })
          .catch(function (err) { console.error('Error cargando notificaciones:', err); });
      }
    });

    notifPanel.addEventListener('click', function (event) {
      event.stopPropagation();
    });

    document.addEventListener('click', function () {
      if (isPanelOpen()) {
        setPanelOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && isPanelOpen()) {
        setPanelOpen(false);
        notifBtn.focus();
      }
    });

    if (markAllReadBtn) {
      markAllReadBtn.addEventListener('click', function (event) {
        event.preventDefault();
        markAllAsRead();
      });
    }

    window.markAsRead = markAsRead;

    fetch('/api/notifications/unread')
      .then(function (res) { return res.json(); })
      .then(function (data) { updateBadge(data.unread_count || 0); })
      .catch(function (err) { console.error('Error cargando notificaciones iniciales:', err); });

    connectSSE();

    window.addEventListener('beforeunload', function () {
      if (eventSource) {
        eventSource.close();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initNotificationsPanel);
  } else {
    initNotificationsPanel();
  }
})();

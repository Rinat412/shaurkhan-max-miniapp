/**
 * MAX Bridge / WebApp SDK Adapter для Mini App «Клевер Кидс»
 * Поддерживает нативный MAX WebView (window.MaxWebApp / window.WebApp)
 * и автономный режим в обычном браузере.
 */
(function (window) {
  const nativeWebApp =
    window.MaxWebApp ||
    (window.Telegram && window.Telegram.WebApp) ||
    window.WebApp ||
    null;

  const MaxBridge = {
    isNative: Boolean(nativeWebApp),
    version: (nativeWebApp && nativeWebApp.version) || '1.0',
    platform: (nativeWebApp && nativeWebApp.platform) || 'max-web',

    init() {
      if (nativeWebApp) {
        try {
          if (typeof nativeWebApp.ready === 'function') nativeWebApp.ready();
          if (typeof nativeWebApp.expand === 'function') nativeWebApp.expand();
          if (typeof nativeWebApp.setHeaderColor === 'function') {
            nativeWebApp.setHeaderColor('#0F766E');
          }
          if (typeof nativeWebApp.setBackgroundColor === 'function') {
            nativeWebApp.setBackgroundColor('#F4F7F6');
          }
        } catch (err) {
          console.warn('[MaxBridge Klever] Init warning:', err);
        }
      }
      return this;
    },

    getUser() {
      if (
        nativeWebApp &&
        nativeWebApp.initDataUnsafe &&
        nativeWebApp.initDataUnsafe.user
      ) {
        return nativeWebApp.initDataUnsafe.user;
      }
      return {
        id: 74910283,
        first_name: 'Екатерина',
        last_name: 'Смирнова',
        username: 'klever_parent',
        phone: '+7 (917) 000-12-34',
        language_code: 'ru'
      };
    },

    haptic(type = 'light') {
      try {
        if (nativeWebApp && nativeWebApp.HapticFeedback) {
          if (type === 'success' || type === 'warning' || type === 'error') {
            nativeWebApp.HapticFeedback.notificationOccurred(type);
          } else {
            nativeWebApp.HapticFeedback.impactOccurred(type);
          }
        } else if (navigator.vibrate) {
          navigator.vibrate(type === 'success' ? [16, 30, 16] : 10);
        }
      } catch (_) {}
    },

    async sendAction(actionPayload) {
      this.haptic('success');

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: 'klever',
            user: this.getUser(),
            order: actionPayload,
            source: 'max_mini_app_klever',
            createdAt: new Date().toISOString()
          })
        });
        if (res.ok) {
          return await res.json();
        }
      } catch (_) {
        // Автономный режим (file:// или статический хостинг)
      }

      if (nativeWebApp && typeof nativeWebApp.sendData === 'function') {
        try {
          nativeWebApp.sendData(JSON.stringify(actionPayload));
        } catch (_) {}
      }

      return { ok: true, orderId: 'KL-' + Math.floor(1000 + Math.random() * 9000) };
    }
  };

  window.MaxBridge = MaxBridge;
})(window);

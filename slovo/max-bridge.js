/**
 * MAX Bridge / WebApp SDK Adapter для Mini App «Детский центр СЛОВО» (slovoufa.ru, г. Уфа)
 * Поддерживает нативный MAX WebView (window.MaxWebApp / window.WebApp)
 * и автономный режим демонстрации в обычном браузере.
 */
(function (window) {
  const nativeWebApp =
    window.MaxWebApp ||
    (window.Telegram && window.Telegram.WebApp) ||
    window.WebApp ||
    null;

  const MaxBridge = {
    isNative: Boolean(nativeWebApp),
    version: (nativeWebApp && nativeWebApp.version) || '1.0-demo',
    platform: (nativeWebApp && nativeWebApp.platform) || 'max-web-demo',

    init() {
      if (nativeWebApp) {
        try {
          if (typeof nativeWebApp.ready === 'function') nativeWebApp.ready();
          if (typeof nativeWebApp.expand === 'function') nativeWebApp.expand();
          if (typeof nativeWebApp.setHeaderColor === 'function') {
            nativeWebApp.setHeaderColor('#1E293B');
          }
          if (typeof nativeWebApp.setBackgroundColor === 'function') {
            nativeWebApp.setBackgroundColor('#F5F7FB');
          }
        } catch (err) {
          console.warn('[MaxBridge Slovo] Init warning:', err);
        }
      }
      console.log('[MaxBridge Slovo] Initialized. Mode:', this.isNative ? 'Native MAX WebView' : 'Demo Showcase');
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
        id: 88241095,
        first_name: 'Алина',
        last_name: 'Сафина',
        username: 'slovo_parent_demo',
        phone: '+7 (962) 532-00-11',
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
          navigator.vibrate(type === 'success' ? [18, 35, 18] : 10);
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
            client: 'slovo',
            user: this.getUser(),
            order: actionPayload,
            source: 'max_mini_app_slovo',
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
        } catch (e) {
          console.warn('[MaxBridge Slovo] sendData error:', e);
        }
      }

      return { ok: true, mode: 'local_demo', orderId: 'SL-' + Math.floor(100 + Math.random() * 900) };
    }
  };

  window.MaxBridge = MaxBridge;
})(window);

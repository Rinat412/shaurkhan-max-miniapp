/**
 * MAX Bridge / WebApp SDK Adapter для Mini App «Аппетит Уфа» (ufa.appetitfood.ru)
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
            nativeWebApp.setHeaderColor('#18181B');
          }
          if (typeof nativeWebApp.setBackgroundColor === 'function') {
            nativeWebApp.setBackgroundColor('#F8F7F4');
          }
        } catch (err) {
          console.warn('[MaxBridge Appetit] Init warning:', err);
        }
      }
      console.log('[MaxBridge Appetit] Initialized. Mode:', this.isNative ? 'Native MAX WebView' : 'Demo Showcase');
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
        id: 70941288,
        first_name: 'Алина',
        last_name: 'Сафина',
        username: 'appetit_ufa_guest',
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

    async sendOrder(orderPayload) {
      this.haptic('success');

      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: 'appetit',
            user: this.getUser(),
            order: orderPayload,
            source: 'max_mini_app_appetit',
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
          nativeWebApp.sendData(JSON.stringify(orderPayload));
        } catch (e) {
          console.warn('[MaxBridge Appetit] sendData error:', e);
        }
      }

      return { ok: true, mode: 'local_demo', orderId: orderPayload.id };
    }
  };

  window.MaxBridge = MaxBridge;
})(window);

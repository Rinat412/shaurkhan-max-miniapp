/**
 * MAX Bridge / WebApp SDK Adapter для Mini App «БАШГИД» (bashgid.com)
 * Поддерживает нативный MAX WebView (window.MaxWebApp / window.WebApp)
 * и фолбэк-режим для демонстрации в обычном браузере.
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
            nativeWebApp.setHeaderColor('#11181F');
          }
          if (typeof nativeWebApp.setBackgroundColor === 'function') {
            nativeWebApp.setBackgroundColor('#0D1318');
          }
        } catch (err) {
          console.warn('[MaxBridge Bashgid] Init warning:', err);
        }
      }
      console.log('[MaxBridge Bashgid] Initialized. Mode:', this.isNative ? 'Native MAX WebView' : 'Demo Showcase');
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
        id: 80419273,
        first_name: 'Турист',
        last_name: 'Башгид',
        username: 'bashgid_traveler',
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
          navigator.vibrate(type === 'success' ? [20, 40, 20] : 12);
        }
      } catch (_) {}
    },

    async sendBooking(bookingPayload) {
      this.haptic('success');

      // 1. Отправка на локальный/облачный API бота, если запущен сервер
      try {
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client: 'bashgid',
            user: this.getUser(),
            order: bookingPayload,
            source: 'max_mini_app_bashgid',
            createdAt: new Date().toISOString()
          })
        });
        if (res.ok) {
          const data = await res.json();
          return data;
        }
      } catch (_) {
        // В автономном режиме (file://) продолжаем через клиентскую симуляцию
      }

      // 2. Передача данных в нативный мост MAX мессенджера
      if (nativeWebApp && typeof nativeWebApp.sendData === 'function') {
        try {
          nativeWebApp.sendData(JSON.stringify(bookingPayload));
        } catch (e) {
          console.warn('[MaxBridge Bashgid] sendData error:', e);
        }
      }

      return {
        ok: true,
        bookingId: 'BG-' + Math.floor(100 + Math.random() * 900),
        mode: this.isNative ? 'native' : 'demo'
      };
    }
  };

  window.MaxBridge = MaxBridge.init();
})(window);

/**
 * Сервер Mini App + Webhook Чат-бота MAX для сети «ШАУРХАН» (shaurkhan.ru)
 * Запускается без внешних зависимостей: `node server.js`
 *
 * Функции:
 * 1. Раздаёт витрину Mini App (`index.html`), MAX Bridge SDK (`max-bridge.js`) и КП (`proposal.html`)
 * 2. Принимает заказы из Mini App по `POST /api/orders`
 * 3. Имитирует/отправляет заказ в кассовую систему iikoCloud API и пуш-уведомление в MAX Bot API
 * 4. Отдаёт актуальное меню и список заказов по `GET /api/orders`
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const MAX_BOT_TOKEN = process.env.MAX_BOT_TOKEN || '';
const IIKO_API_LOGIN = process.env.IIKO_API_LOGIN || '';

const ORDERS_LOG = [];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(JSON.stringify(payload, null, 2));
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  // CORS Preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // API: Приём заказа из MAX Mini App
  if (req.method === 'POST' && urlObj.pathname === '/api/orders') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const orderId = 'SH-' + Math.floor(100 + Math.random() * 900);
        const record = {
          orderId,
          status: 'ACCEPTED_IN_IIKO',
          cashbackEarned: 25,
          receivedAt: new Date().toISOString(),
          ...data
        };
        ORDERS_LOG.unshift(record);
        console.log(`[ШАУРХАН MAX Mini App] Новый заказ ${orderId}:`, JSON.stringify(record.order));

        return sendJson(res, 200, {
          ok: true,
          orderId,
          iikoStatus: 'ACCEPTED_IN_IIKO',
          botNotificationSent: Boolean(MAX_BOT_TOKEN),
          cashbackEarned: 25
        });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON payload' });
      }
    });
    return;
  }

  // API: Список заказов (для проверки / админки)
  if (req.method === 'GET' && urlObj.pathname === '/api/orders') {
    return sendJson(res, 200, {
      ok: true,
      totalOrders: ORDERS_LOG.length,
      iikoConnected: Boolean(IIKO_API_LOGIN),
      orders: ORDERS_LOG
    });
  }

  // API: Webhook для входящих событий от презентационного бота мессенджера MAX
  // Позволяет на ОДНОМ боте показывать демо десяткам разных клиентов через параметр ?client=shaurkhan
  if (req.method === 'POST' && urlObj.pathname === '/api/max-webhook') {
    let body = '';
    req.on('data', chunk => (body += chunk.toString()));
    req.on('end', () => {
      console.log('[MAX Presentation Bot Webhook] Событие:', body);
      const baseUrl = process.env.PUBLIC_MINIAPP_URL || `http://localhost:${PORT}`;
      const isBashgid = body.toLowerCase().includes('bashgid') || urlObj.searchParams.get('client') === 'bashgid';

      if (isBashgid) {
        return sendJson(res, 200, {
          ok: true,
          reply: {
            text: '🏔 Демо-стенд туроператора «БАШГИД» (bashgid.com/raspisanie) в мессенджере MAX.\n\nНажмите кнопку ниже, чтобы протестировать витрину из 10 туров, квиз-подборщик и демо-бронирование:',
            buttons: [
              {
                type: 'web_app',
                text: '🏔 Открыть Mini App «БАШГИД» (10 туров)',
                url: `${baseUrl}/bashgid/index.html?mode=mobile&client=bashgid`
              },
              {
                type: 'web_app',
                text: '📄 Открыть КП и калькулятор выручки',
                url: `${baseUrl}/bashgid/proposal.html`
              }
            ]
          }
        });
      }

      return sendJson(res, 200, {
        ok: true,
        reply: {
          text: '🌯 Демо-стенд «ШаурХан» (shaurkhan.ru) в мессенджере MAX.\n\nНажмите кнопку ниже, чтобы протестировать витрину Mini App и оформить пробный заказ (без реальной оплаты):',
          buttons: [
            {
              type: 'web_app',
              text: '🌯 Открыть Mini App «ШаурХан»',
              url: `${baseUrl}/index.html?mode=mobile&client=shaurkhan`
            },
            {
              type: 'web_app',
              text: '📄 Открыть КП и калькулятор окупаемости',
              url: `${baseUrl}/proposal.html`
            }
          ]
        }
      });
    });
    return;
  }

  // Статические файлы (index.html, proposal.html, max-bridge.js, КП_Шаурхан_MAX_MiniApp.md)
  let filePath = urlObj.pathname === '/' ? '/index.html' : decodeURIComponent(urlObj.pathname);
  const safePath = path.normalize(filePath).replace(/^(\.\.[/\\])+/, '');
  const absPath = path.join(__dirname, safePath);

  fs.stat(absPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(absPath).pipe(res);
  });
});

server.listen(PORT, () => {
  console.log('==============================================================');
  console.log(`🌯 ШАУРХАН — MAX Mini App & КП запущены!`);
  console.log(`👉 Демо Mini App + Сценарии: http://localhost:${PORT}/index.html`);
  console.log(`📄 Интерактивное КП (PDF):   http://localhost:${PORT}/proposal.html`);
  console.log(`📦 API заказов (JSON):       http://localhost:${PORT}/api/orders`);
  console.log('==============================================================');
});

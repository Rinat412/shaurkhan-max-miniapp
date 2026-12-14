/**
 * Мультитенантный сервер-песочница MAX Mini App (для 100+ клиентских демо на одном боте MAX)
 * Работает на Timeweb VPS (https://demo.72.56.12.253.sslip.io) и синхронизирован с GitHub Pages.
 *
 * Как работает:
 * 1. Слушает события бота MAX (@id023601751835_bot) по Long Polling.
 * 2. Если директор клиента переходит по ссылке `https://max.ru/id023601751835_bot?start=bashgid`
 *    или пишет в чат `/bashgid`, `/shaurkhan` (или любой другой код из 100 клиентов),
 *    сервер запоминает связку `user_id -> client_slug` (и последний глобальный активный проект).
 * 3. Бот отправляет чистое приветственное сообщение этого клиента (без лишних ссылок).
 * 4. Когда клиент нажимает синюю кнопку `[ 吅 Открыть ]` внизу бота, открывается Mini App именно этого клиента!
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8095;
const MAX_BOT_TOKEN =
  process.env.MAX_BOT_TOKEN ||
  'f9LHodD0cOII6o7WGtxoByjomN4RKQgQ9s7HctJr_ukZ6Wp6h3XMloNMp3IXSDCfg4NkgGUDW8t9FZWUlds-';

const API_HOST = 'platform-api.max.ru';
const SESSIONS_FILE = path.join(__dirname, 'sessions.json');

// Реестр демо-клиентов (легко пополняется до 100+ клиентов)
const CLIENTS_REGISTRY = {
  bashgid: {
    slug: 'bashgid',
    name: 'Туроператор «БАШГИД» (bashgid.com)',
    welcomeText:
      '🏔 Добро пожаловать в «БАШГИД» — туры и экскурсии по Башкирии!\n\n' +
      'Нажмите кнопку ниже, чтобы открыть расписание туров и забронировать место:',
    appPath: '/bashgid/index.html',
    proposalPath: '/bashgid/proposal.html'
  },
  shaurkhan: {
    slug: 'shaurkhan',
    name: 'Сеть халяль-бистро «ШАУРХАН» (shaurkhan.ru)',
    welcomeText:
      '🌯 Салям! Добро пожаловать в «ШаурХан» — доставка и предзаказ без очереди!\n\n' +
      '🎁 Вам начислено 350 приветственных бонусов.\n' +
      'Нажмите синюю кнопку «Открыть» ниже, чтобы открыть меню и заказать:',
    appPath: '/shaurkhan.html',
    proposalPath: '/proposal.html'
  },
  aclinic: {
    slug: 'aclinic',
    name: 'Сеть медцентров «А-Клиник» (aclinic.ru, г. Уфа)',
    welcomeText:
      '🏥 Добро пожаловать в «А-Клиник» — сеть медицинских центров в Уфе!\n\n' +
      'Запишитесь к врачу, на УЗИ, анализы или Check-up за 30 секунд без звонка.\n' +
      'Нажмите кнопку «Открыть» ниже:',
    appPath: '/aclinic/index.html',
    proposalPath: '/aclinic/index.html'
  },
  dentalhall: {
    slug: 'dentalhall',
    name: 'Стоматология «Dental Hall» (dentalhall.ru, г. Уфа)',
    welcomeText:
      '🦷 Добро пожаловать в стоматологию «Dental Hall» (ул. Комсомольская, 107)!\n\n' +
      'Первичная консультация и план лечения — 0 ₽. Запишитесь на удобное время за 30 секунд.\n' +
      'Нажмите кнопку «Открыть» ниже:',
    appPath: '/dentalhall/index.html',
    proposalPath: '/dentalhall/index.html'
  },
  appetit: {
    slug: 'appetit',
    name: 'Доставка роллов, пиццы и WOK «Аппетит Уфа» (ufa.appetitfood.ru)',
    welcomeText:
      '🍣 Добро пожаловать в «АППЕТИТ Уфа» — роллы, пицца и WOK с доставкой за 60 минут!\n\n' +
      '🎁 Вам начислено 300 приветственных бонусов и доступен промокод ПЕРВЫЙ (−15%).\n' +
      'Нажмите синюю кнопку «Открыть» ниже, чтобы выбрать блюда:',
    appPath: '/appetit/index.html',
    proposalPath: '/appetit/index.html'
  },
  slovo: {
    slug: 'slovo',
    name: 'Детский центр развития «СЛОВО» (slovoufa.ru, г. Уфа)',
    welcomeText:
      '🎓 Добро пожаловать в Детский центр «СЛОВО» (г. Уфа, Инорс)!\n\n' +
      'Личный кабинет родителя: расписание, трекер продлёнки, перенос занятий, оплата абонементов по СБП (−5%) и запись на диагностику 0 ₽.\n' +
      'Нажмите кнопку «Открыть» ниже:',
    appPath: '/slovo/index.html',
    proposalPath: '/slovo/proposal.html'
  },
  klever: {
    slug: 'klever',
    name: 'Детский центр «Клевер Кидс» (чистое демо 1-1-1-1-1)',
    welcomeText:
      '🍀 Добро пожаловать в Детский центр «Клевер Кидс»!\n\n' +
      'Личный кабинет родителя: расписание детей, статус продлёнки, перенос занятий и справки в 1 клик, покупка абонементов (скидки на пакеты до −20%) и запись на бесплатное пробное.\n' +
      'Нажмите кнопку «Открыть» ниже:',
    appPath: '/klever/index.html',
    proposalPath: '/klever/index.html'
  }
};

function loadSessions() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
    }
  } catch (_) {}
  return {
    defaultClient: 'bashgid',
    users: {},
    ips: {}
  };
}

function saveSessions(state) {
  try {
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Sandbox] Save sessions warning:', e.message);
  }
}

const SESSION_STATE = loadSessions();
const ORDERS_LOG = [];

function getAvailableClients() {
  const result = { ...CLIENTS_REGISTRY };
  // Автоматически подхватываем любые новые папки клиентов в директории
  try {
    const entries = fs.readdirSync(__dirname, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory() && !entry.name.startsWith('.') && !result[entry.name]) {
        const idxFile = path.join(__dirname, entry.name, 'index.html');
        if (fs.existsSync(idxFile)) {
          result[entry.name] = {
            slug: entry.name,
            name: `Демо-проект «${entry.name.toUpperCase()}»`,
            welcomeText:
              `🚀 Добро пожаловать в демо-сервис «${entry.name.toUpperCase()}» в мессенджере MAX!\n\n` +
              `Нажмите кнопку ниже, чтобы открыть Mini App:`,
            appPath: `/${entry.name}/index.html`,
            proposalPath: `/${entry.name}/proposal.html`
          };
        }
      }
    }
  } catch (_) {}
  return result;
}

function detectClientFromText(rawText) {
  const t = (rawText || '').trim().toLowerCase().replace(/^\//, '');
  if (!t) return null;
  const clients = getAvailableClients();
  if (clients[t]) return t;
  if (t.includes('шаурхан') || t.includes('shaur')) return 'shaurkhan';
  if (t.includes('башгид') || t.includes('bashgid')) return 'bashgid';
  if (t.includes('аклиник') || t.includes('а-клиник') || t.includes('aclinic') || t.includes('клиник')) return 'aclinic';
  if (t.includes('дентал') || t.includes('dental') || t.includes('стомат')) return 'dentalhall';
  if (t.includes('аппетит') || t.includes('appetit') || t.includes('ролл')) return 'appetit';
  if (t.includes('слово') || t.includes('slovo') || t.includes('детск')) return 'slovo';
  return null;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml'
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(JSON.stringify(payload, null, 2));
}

// HTTP Сервер песочницы
const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  // API: Получить активного клиента для конкретного user_id из MAX WebApp
  if (req.method === 'GET' && urlObj.pathname === '/api/active-client') {
    const userId = urlObj.searchParams.get('user_id') || '';
    const clientSlug =
      (userId && SESSION_STATE.users[userId]) ||
      SESSION_STATE.defaultClient ||
      'bashgid';
    const clients = getAvailableClients();
    return sendJson(res, 200, {
      ok: true,
      userId: userId || null,
      client: clientSlug,
      info: clients[clientSlug] || clients.bashgid,
      availableClients: Object.keys(clients)
    });
  }

  // API: Переключить клиента программно (или через панель управления песочницей)
  if (req.method === 'POST' && urlObj.pathname === '/api/switch-client') {
    let body = '';
    req.on('data', chunk => (body += chunk.toString()));
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const slug = detectClientFromText(data.client) || 'bashgid';
        SESSION_STATE.defaultClient = slug;
        if (data.userId) {
          SESSION_STATE.users[String(data.userId)] = slug;
        }
        saveSessions(SESSION_STATE);
        return sendJson(res, 200, { ok: true, activeClient: slug });
      } catch (e) {
        return sendJson(res, 400, { ok: false, error: e.message });
      }
    });
    return;
  }

  // API: Приём заказов/броней из любого демо Mini App
  if (req.method === 'POST' && urlObj.pathname === '/api/orders') {
    let body = '';
    req.on('data', chunk => (body += chunk.toString()));
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const prefix =
          data.client === 'bashgid'
            ? 'BG-'
            : data.client === 'appetit'
            ? 'AP-'
            : data.client === 'aclinic'
            ? 'AC-'
            : data.client === 'dentalhall'
            ? 'DH-'
            : data.client === 'slovo'
            ? 'SL-'
            : 'SH-';
        const orderId = prefix + Math.floor(100 + Math.random() * 900);
        const record = {
          orderId,
          receivedAt: new Date().toISOString(),
          ...data
        };
        ORDERS_LOG.unshift(record);
        return sendJson(res, 200, { ok: true, orderId });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      }
    });
    return;
  }

  if (req.method === 'GET' && urlObj.pathname === '/api/orders') {
    return sendJson(res, 200, {
      ok: true,
      totalOrders: ORDERS_LOG.length,
      orders: ORDERS_LOG
    });
  }

  // Панель управления песочницей всех 100 демо-проектов: /sandbox
  if (req.method === 'GET' && urlObj.pathname === '/sandbox') {
    const clients = getAvailableClients();
    const cardsHtml = Object.values(clients)
      .map(
        c => `
        <div style="background:#17212B;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:18px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <span style="font-size:11px;background:rgba(16,185,129,0.18);color:#34D399;padding:3px 8px;border-radius:6px;font-weight:700;">Код: /${c.slug}</span>
              <h3 style="margin:6px 0 4px;font-size:17px;">${c.name}</h3>
              <div style="font-size:12px;color:#9CA3AF;">Ссылка для отправки директору в MAX: <code>https://max.ru/id023601751835_bot?start=${c.slug}</code></div>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <a href="${c.appPath}?mode=mobile" target="_blank" style="background:#059669;color:#fff;text-decoration:none;padding:8px 14px;border-radius:9px;font-size:12.5px;font-weight:700;">📱 Mini App</a>
              <a href="${c.proposalPath}" target="_blank" style="background:#1F2C3A;color:#fff;text-decoration:none;padding:8px 14px;border-radius:9px;font-size:12.5px;font-weight:700;">📄 КП</a>
            </div>
          </div>
        </div>`
      )
      .join('');

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>Песочница MAX Mini App — Управление демо-проектами</title>
      </head>
      <body style="font-family:Inter,-apple-system,sans-serif;background:#0E151C;color:#fff;padding:28px;max-width:860px;margin:0 auto;">
        <h1 style="font-size:24px;margin-bottom:6px;">🚀 Песочница MAX Mini App (@id023601751835_bot)</h1>
        <p style="color:#9CA3AF;font-size:13.5px;margin-bottom:20px;">
          Активный проект по умолчанию для кнопки «Открыть»: <strong style="color:#34D399;">${SESSION_STATE.defaultClient.toUpperCase()}</strong>.
          Вы также можете переключать проект прямо в чате бота командами <code>/bashgid</code> или <code>/shaurkhan</code>.
        </p>
        ${cardsHtml}
      </body>
      </html>`);
  }

  // Главная точка входа `/` для синей кнопки «Открыть» в MAX
  // Всегда отдаём умный роутер `/index.html` с MAX WebApp SDK, чтобы каждый user_id
  // видел СТРОГО своего клиента и разные аккаунты не перебивали друг друга!
  let filePath = urlObj.pathname;
  if (filePath === '/' || filePath === '/index.html') {
    const explicitClient = urlObj.searchParams.get('client');
    if (explicitClient) {
      const clients = getAvailableClients();
      const targetClient = clients[explicitClient] || clients.bashgid;
      filePath = targetClient.appPath;
    } else {
      filePath = '/index.html';
    }
  }

  const safePath = path.normalize(decodeURIComponent(filePath)).replace(/^(\.\.[/\\])+/, '');
  const absPath = path.join(__dirname, safePath);

  fs.stat(absPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('404 Not Found');
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache, no-store, must-revalidate'
    });
    fs.createReadStream(absPath).pipe(res);
  });
});

// ================= MAX BOT LONG POLLING =================

function maxApiRequest(method, apiPath, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const options = {
      hostname: API_HOST,
      port: 443,
      path: apiPath,
      method,
      headers: {
        Authorization: MAX_BOT_TOKEN,
        Accept: 'application/json',
        ...(payload
          ? {
              'Content-Type': 'application/json; charset=utf-8',
              'Content-Length': payload.length
            }
          : {})
      }
    };

    const req = https.request(options, res => {
      let data = '';
      res.on('data', chunk => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: data ? JSON.parse(data) : {} });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', err => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

async function handleBotUpdate(update) {
  try {
    const type = update.update_type;
    let chatId = null;
    let userId = null;
    let text = '';

    if (type === 'message_created' && update.message) {
      chatId = update.message.recipient && update.message.recipient.chat_id;
      userId = update.message.sender && update.message.sender.user_id;
      text = (update.message.body && update.message.body.text) || '';
    } else if (type === 'bot_started') {
      chatId = update.chat_id;
      userId = update.user && update.user.user_id;
      text = update.payload || '';
    }

    const queryTarget = chatId ? `chat_id=${chatId}` : userId ? `user_id=${userId}` : null;
    if (!queryTarget) return;

    const clients = getAvailableClients();

    // Команда /list или /sandbox — показать список всех демо в песочнице
    if (text.trim().toLowerCase() === '/list' || text.trim().toLowerCase() === '/sandbox') {
      const listStr = Object.values(clients)
        .map(c => `• /${c.slug} — ${c.name}`)
        .join('\n');
      await maxApiRequest('POST', `/messages?${queryTarget}`, {
        text:
          `🧪 Песочница MAX Mini App (${Object.keys(clients).length} проектов):\n\n` +
          `${listStr}\n\n` +
          `Отправьте команду нужного клиента (например /bashgid или /shaurkhan), и синяя кнопка «Открыть» мгновенно переключится на его Mini App!`
      });
      return;
    }

    // Проверяем, переключил ли пользователь клиента командой (/bashgid, /shaurkhan) или deep-link параметром
    const requestedSlug = detectClientFromText(text);
    if (requestedSlug && clients[requestedSlug]) {
      SESSION_STATE.defaultClient = requestedSlug;
      if (userId) {
        SESSION_STATE.users[String(userId)] = requestedSlug;
      }
      saveSessions(SESSION_STATE);
      console.log(`[Sandbox Bot] Пользователь ${userId} активировал демо: ${requestedSlug}`);
    }

    const activeSlug =
      (userId && SESSION_STATE.users[String(userId)]) ||
      SESSION_STATE.defaultClient ||
      'bashgid';
    const activeClient = clients[activeSlug] || clients.bashgid;

    // Отправляем чистое приветственное сообщение активного клиента (без лишних ссылок)
    await maxApiRequest('POST', `/messages?${queryTarget}`, {
      text: activeClient.welcomeText
    });
  } catch (err) {
    console.error('[Sandbox Bot] Update error:', err.message);
  }
}

async function startBotPolling() {
  const me = await maxApiRequest('GET', '/me');
  console.log('==============================================================');
  console.log('🤖 MAX Бот Песочницы активен:', me.data && me.data.name, `(@${me.data && me.data.username})`);
  console.log('🌐 Домен песочницы: https://demo.72.56.12.253.sslip.io');
  console.log('📋 Панель всех проектов: https://demo.72.56.12.253.sslip.io/sandbox');
  console.log('==============================================================');

  let marker = null;
  while (true) {
    try {
      const apiPath = `/updates?timeout=25&types=message_created,bot_started${
        marker ? `&marker=${marker}` : ''
      }`;
      const res = await maxApiRequest('GET', apiPath);
      if (res.data && Array.isArray(res.data.updates)) {
        for (const upd of res.data.updates) {
          await handleBotUpdate(upd);
        }
      }
      if (res.data && res.data.marker) {
        marker = res.data.marker;
      }
    } catch (err) {
      await new Promise(r => setTimeout(r, 3000));
    }
  }
}

server.listen(PORT, () => {
  console.log(`🚀 Сервер песочницы запущен на порту ${PORT}`);
  startBotPolling();
});

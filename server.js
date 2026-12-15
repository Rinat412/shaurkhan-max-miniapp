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
const ANALYTICS_FILE = path.join(__dirname, 'analytics.json');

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

function loadAnalytics() {
  try {
    if (fs.existsSync(ANALYTICS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(ANALYTICS_FILE, 'utf8'));
      return {
        adminTargets: Array.isArray(parsed.adminTargets) ? parsed.adminTargets : [],
        visitors: parsed.visitors && typeof parsed.visitors === 'object' ? parsed.visitors : {},
        eventsLog: Array.isArray(parsed.eventsLog) ? parsed.eventsLog : []
      };
    }
  } catch (_) {}
  return { adminTargets: [], visitors: {}, eventsLog: [] };
}

function saveAnalytics(state) {
  try {
    fs.writeFileSync(ANALYTICS_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (e) {
    console.warn('[Analytics] Save warning:', e.message);
  }
}

const ANALYTICS_STATE = loadAnalytics();

function detectDevice(ua = '') {
  const s = String(ua).toLowerCase();
  if (s.includes('iphone')) return 'iPhone';
  if (s.includes('ipad')) return 'iPad';
  if (s.includes('android')) return 'Android';
  if (s.includes('windows')) return 'Windows';
  if (s.includes('macintosh') || s.includes('mac os')) return 'Mac';
  return 'Устройство';
}

function getTodayKey() {
  // Екатеринбург/Уфа (UTC+5)
  const d = new Date(Date.now() + 5 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

function formatTimeUfa(iso) {
  const d = new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
  return d.toISOString().slice(11, 16);
}

function parseDeepLinkPayload(rawText) {
  const cleaned = (rawText || '').trim().replace(/^\//, '');
  if (!cleaned) return { slug: null, variant: null, lead: null };
  // Поддержка форматов: klever_A, klever_B_slovo, klever-V, klever
  const parts = cleaned.split(/[_-]+/).filter(Boolean);
  const slug = detectClientFromText(parts[0]) || detectClientFromText(cleaned);
  let variant = null;
  let lead = null;
  if (parts.length >= 2 && slug) {
    variant = parts[1].toUpperCase().slice(0, 12);
  }
  if (parts.length >= 3 && slug) {
    lead = parts.slice(2).join('_').slice(0, 40);
  }
  return { slug, variant, lead };
}

function getUserMeta(userId) {
  if (!userId) return {};
  if (!SESSION_STATE.userMeta || typeof SESSION_STATE.userMeta !== 'object') {
    SESSION_STATE.userMeta = {};
  }
  return SESSION_STATE.userMeta[String(userId)] || {};
}

function setUserMeta(userId, patch) {
  if (!userId) return;
  if (!SESSION_STATE.userMeta || typeof SESSION_STATE.userMeta !== 'object') {
    SESSION_STATE.userMeta = {};
  }
  SESSION_STATE.userMeta[String(userId)] = {
    ...(SESSION_STATE.userMeta[String(userId)] || {}),
    ...patch
  };
}

function buildStatsSummary(clientFilter = 'klever') {
  const today = getTodayKey();
  const allVisitors = Object.values(ANALYTICS_STATE.visitors).filter(
    v => !clientFilter || v.client === clientFilter
  );
  const openedVisitors = allVisitors.filter(v => (v.opens || 0) > 0);
  const botStartedVisitors = allVisitors.filter(v => Array.isArray(v.events) && v.events.includes('bot_start'));
  const todayOpened = openedVisitors.filter(
    v => (v.firstOpenDay || v.firstSeenDay || '') === today || (v.lastOpenDay || v.lastSeenDay || '') === today
  );
  const totalOpens = openedVisitors.reduce((acc, v) => acc + (v.opens || 0), 0);

  const byVariant = {};
  const funnel = { courses: 0, subs: 0, messages: 0, actions: 0 };

  for (const v of openedVisitors) {
    const varKey = (v.variant || 'без метки').toUpperCase();
    byVariant[varKey] = (byVariant[varKey] || 0) + 1;
    const evs = Array.isArray(v.events) ? v.events : [];
    if (evs.includes('tab_courses')) funnel.courses++;
    if (evs.includes('tab_subs')) funnel.subs++;
    if (evs.includes('tab_messages')) funnel.messages++;
    if (evs.some(e => ['move_lesson', 'freeze_lesson', 'trial_booking', 'subscription_pay'].includes(e))) {
      funnel.actions++;
    }
  }

  const recent = [...allVisitors]
    .sort((a, b) => String(b.lastSeen || '').localeCompare(String(a.lastSeen || '')))
    .slice(0, 7);

  return {
    client: clientFilter || 'all',
    botStartedTotal: botStartedVisitors.length,
    uniqueTotal: openedVisitors.length,
    uniqueToday: todayOpened.length,
    totalOpens,
    byVariant,
    funnel,
    recent
  };
}

function formatStatsMessage(clientFilter = 'klever') {
  const st = buildStatsSummary(clientFilter);
  const varLines = Object.entries(st.byVariant)
    .sort((a, b) => b[1] - a[1])
    .map(([k, cnt]) => `• Вариант ${k}: ${cnt} чел.`)
    .join('\n');

  const recentLines = st.recent
    .map(v => {
      const label = [v.variant ? `вар.${v.variant}` : null, v.lead || null].filter(Boolean).join(' • ') || 'прямой';
      const who = v.maxUserName ? `${v.maxUserName} (${v.device})` : v.device;
      const stage = (v.opens || 0) > 0 ? `Mini App ✓ (${v.opens} откр.)` : 'только бот';
      return `• ${formatTimeUfa(v.lastSeen)} — ${who} [${label}] • ${stage}`;
    })
    .join('\n');

  return (
    `📊 Статистика демо «Клевер Кидс»:\n\n` +
    `🤖 Запустили бота: ${st.botStartedTotal}\n` +
    `📱 Открыли Mini App (уникальные): ${st.uniqueTotal}\n` +
    `📅 Открыли Mini App сегодня: ${st.uniqueToday}\n` +
    `👁 Всего открытий Mini App: ${st.totalOpens}\n\n` +
    `🧪 Открыли Mini App по вариантам:\n${varLines || '• Пока нет открытий'}\n\n` +
    `🔥 Вовлечённость (уникальные):\n` +
    `• Открыли «Занятия»: ${st.funnel.courses}\n` +
    `• Открыли «Абонементы»: ${st.funnel.subs}\n` +
    `• Открыли «Сообщения»: ${st.funnel.messages}\n` +
    `• Сделали действие (перенос/пробное/оплата): ${st.funnel.actions}\n\n` +
    `🕒 Последние посетители:\n${recentLines || '• Пока пусто'}\n\n` +
    `🌐 Веб-таблица: https://demo.72.56.12.253.sslip.io/stats`
  );
}

async function notifyAdmins(text) {
  if (!ANALYTICS_STATE.adminTargets.length) return;
  for (const target of ANALYTICS_STATE.adminTargets) {
    try {
      await maxApiRequest('POST', `/messages?${target}`, { text });
    } catch (e) {
      console.warn('[Analytics] Notify admin error:', e.message);
    }
  }
}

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
  if (t.includes('клевер') || t.includes('klever')) return 'klever';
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
    const meta = getUserMeta(userId);
    const clients = getAvailableClients();
    return sendJson(res, 200, {
      ok: true,
      userId: userId || null,
      client: clientSlug,
      variant: meta.variant || null,
      lead: meta.lead || null,
      userName: meta.name || null,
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

  // API: Трекинг открытий и действий внутри демо Mini App
  if (req.method === 'POST' && urlObj.pathname === '/api/track') {
    let body = '';
    req.on('data', chunk => (body += chunk.toString()));
    req.on('end', () => {
      try {
        const data = JSON.parse(body || '{}');
        const client = String(data.client || 'klever').toLowerCase();
        const event = String(data.event || 'open');
        const maxUserId = data.maxUserId ? String(data.maxUserId) : null;
        const meta = getUserMeta(maxUserId);
        const variant = String(data.variant || meta.variant || '').trim().slice(0, 20);
        const lead = String(data.lead || meta.lead || '').trim().slice(0, 60);
        const maxUserName = String(data.maxUserName || meta.name || '').trim().slice(0, 60) || null;
        const rawIp = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
        const vid = String(data.visitorId || rawIp || 'anon').slice(0, 64);
        const device = detectDevice(data.ua || req.headers['user-agent'] || '');
        const source = data.isNative ? 'MAX WebView' : 'Браузер';

        const key = `${client}:${maxUserId || vid}`;
        const nowIso = new Date().toISOString();
        const today = getTodayKey();
        const existing = ANALYTICS_STATE.visitors[key];
        const isFirstAppOpen = event === 'open' && (!existing || (existing.opens || 0) === 0);

        if (!existing) {
          ANALYTICS_STATE.visitors[key] = {
            key,
            visitorId: vid,
            client,
            variant: variant || null,
            lead: lead || null,
            maxUserId,
            maxUserName,
            device,
            source,
            firstSeen: nowIso,
            firstSeenDay: today,
            firstOpenDay: event === 'open' ? today : null,
            lastSeen: nowIso,
            lastSeenDay: today,
            lastOpenDay: event === 'open' ? today : null,
            opens: event === 'open' ? 1 : 0,
            events: [event]
          };
        } else {
          existing.lastSeen = nowIso;
          existing.lastSeenDay = today;
          if (event === 'open') {
            existing.opens = (existing.opens || 0) + 1;
            if (!existing.firstOpenDay) existing.firstOpenDay = today;
            existing.lastOpenDay = today;
            existing.device = device;
            existing.source = source;
          }
          if (variant && !existing.variant) existing.variant = variant;
          if (lead && !existing.lead) existing.lead = lead;
          if (maxUserName && !existing.maxUserName) existing.maxUserName = maxUserName;
          if (!Array.isArray(existing.events)) existing.events = [];
          if (!existing.events.includes(event)) existing.events.push(event);
        }

        ANALYTICS_STATE.eventsLog.unshift({
          at: nowIso,
          client,
          key,
          event,
          label: data.label || null,
          variant: variant || null,
          lead: lead || null,
          device
        });
        if (ANALYTICS_STATE.eventsLog.length > 300) {
          ANALYTICS_STATE.eventsLog.length = 300;
        }
        saveAnalytics(ANALYTICS_STATE);

        // Мгновенное уведомление в MAX при первом открытии Mini App новым уникальным человеком
        if (isFirstAppOpen) {
          const st = buildStatsSummary(client);
          const metaParts = [];
          if (variant) metaParts.push(`Вариант: ${variant.toUpperCase()}`);
          if (lead) metaParts.push(`Лид: ${lead}`);
          const metaLine = metaParts.length ? `• ${metaParts.join(' • ')}\n` : '';
          const whoLine = maxUserName ? `• Кто: ${maxUserName}\n` : '';
          notifyAdmins(
            `📱 Открыли Mini App «${client.toUpperCase()}»!\n` +
              whoLine +
              metaLine +
              `• Устройство: ${device} (${source})\n` +
              `• Открыли Mini App сегодня: ${st.uniqueToday} (всего: ${st.uniqueTotal}, бота: ${st.botStartedTotal})`
          );
        }

        return sendJson(res, 200, { ok: true, isNew: isFirstAppOpen });
      } catch (err) {
        return sendJson(res, 400, { ok: false, error: 'Invalid JSON' });
      }
    });
    return;
  }

  // API: Получить JSON статистики
  if (req.method === 'GET' && urlObj.pathname === '/api/stats') {
    const clientFilter = urlObj.searchParams.get('client') || 'klever';
    return sendJson(res, 200, {
      ok: true,
      ...buildStatsSummary(clientFilter === 'all' ? null : clientFilter)
    });
  }

  // Веб-страница статистики: /stats
  if (req.method === 'GET' && urlObj.pathname === '/stats') {
    const st = buildStatsSummary('klever');
    const varCards = Object.entries(st.byVariant)
      .sort((a, b) => b[1] - a[1])
      .map(
        ([k, cnt]) =>
          `<div style="background:#17212B;border:1px solid rgba(255,255,255,0.1);border-radius:12px;padding:12px 14px;">
            <div style="font-size:11px;color:#9CA3AF;">Вариант ${k}</div>
            <div style="font-size:22px;font-weight:800;color:#34D399;margin-top:3px;">${cnt}</div>
          </div>`
      )
      .join('');
    const rows = st.recent
      .map(
        v => `<tr style="border-bottom:1px solid rgba(255,255,255,0.08);">
          <td style="padding:10px 8px;">${formatTimeUfa(v.lastSeen)}</td>
          <td style="padding:10px 8px;">${v.maxUserName || 'Гость'} (${v.device})</td>
          <td style="padding:10px 8px;">${v.variant ? 'Вариант ' + v.variant.toUpperCase() : '—'} ${v.lead ? '• ' + v.lead : ''}</td>
          <td style="padding:10px 8px;">${v.opens || 1}</td>
          <td style="padding:10px 8px;color:#93C5FD;">${(v.events || []).join(', ')}</td>
        </tr>`
      )
      .join('');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return res.end(`<!DOCTYPE html>
      <html lang="ru">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width,initial-scale=1" />
        <title>Статистика демо «Клевер Кидс»</title>
      </head>
      <body style="font-family:Inter,-apple-system,sans-serif;background:#0E151C;color:#fff;padding:24px;max-width:860px;margin:0 auto;">
        <h1 style="font-size:22px;margin-bottom:6px;">📊 Аналитика демо «Клевер Кидс»</h1>
        <p style="color:#9CA3AF;font-size:13px;margin-bottom:18px;">Уведомления в MAX: напишите боту <code>/admin_on</code> • Сводка в боте: <code>/stats</code></p>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:18px;">
          <div style="background:#17212B;border-radius:14px;padding:14px;"><div style="font-size:11px;color:#9CA3AF;">Уникальных всего</div><div style="font-size:26px;font-weight:800;color:#34D399;">${st.uniqueTotal}</div></div>
          <div style="background:#17212B;border-radius:14px;padding:14px;"><div style="font-size:11px;color:#9CA3AF;">Уникальных сегодня</div><div style="font-size:26px;font-weight:800;color:#FBBF24;">${st.uniqueToday}</div></div>
          <div style="background:#17212B;border-radius:14px;padding:14px;"><div style="font-size:11px;color:#9CA3AF;">Всего открытий</div><div style="font-size:26px;font-weight:800;">${st.totalOpens}</div></div>
          <div style="background:#17212B;border-radius:14px;padding:14px;"><div style="font-size:11px;color:#9CA3AF;">Дошли до Абонементов</div><div style="font-size:26px;font-weight:800;color:#60A5FA;">${st.funnel.subs}</div></div>
        </div>
        <h3 style="font-size:15px;margin-bottom:10px;">🧪 Разбивка по вариантам теста (?v=A, ?v=B, ...)</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:22px;">${varCards || '<div style="color:#9CA3AF;font-size:13px;">Пока нет переходов</div>'}</div>
        <h3 style="font-size:15px;margin-bottom:10px;">🕒 Последние уникальные посетители</h3>
        <div style="overflow-x:auto;background:#17212B;border-radius:14px;padding:8px;">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left;">
            <thead><tr style="color:#9CA3AF;border-bottom:1px solid rgba(255,255,255,0.12);"><th style="padding:8px;">Время</th><th style="padding:8px;">Посетитель</th><th style="padding:8px;">Метка</th><th style="padding:8px;">Открытий</th><th style="padding:8px;">Действия</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="5" style="padding:14px;color:#9CA3AF;">Пока нет открытий</td></tr>'}</tbody>
          </table>
        </div>
      </body>
      </html>`);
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
    let userName = '';
    let text = '';

    if (type === 'message_created' && update.message) {
      chatId = update.message.recipient && update.message.recipient.chat_id;
      const sender = update.message.sender || {};
      userId = sender.user_id;
      userName = sender.name || [sender.first_name, sender.last_name].filter(Boolean).join(' ') || sender.username || '';
      text = (update.message.body && update.message.body.text) || '';
    } else if (type === 'bot_started') {
      chatId = update.chat_id;
      const u = update.user || {};
      userId = u.user_id;
      userName = u.name || [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || '';
      text = update.payload || '';
    }

    const queryTarget = chatId ? `chat_id=${chatId}` : userId ? `user_id=${userId}` : null;
    if (!queryTarget) return;

    const clients = getAvailableClients();
    const cmd = text.trim().toLowerCase();

    // Команда /admin_on — включить мгновенные уведомления в MAX об открытиях демо
    if (cmd === '/admin_on') {
      if (!ANALYTICS_STATE.adminTargets.includes(queryTarget)) {
        ANALYTICS_STATE.adminTargets.push(queryTarget);
        saveAnalytics(ANALYTICS_STATE);
      }
      await maxApiRequest('POST', `/messages?${queryTarget}`, {
        text:
          `✅ Уведомления об открытиях демо включены!\n\n` +
          `Теперь как только новый директор откроет «Клевер Кидс», я сразу пришлю сообщение сюда.\n\n` +
          `Полезные команды:\n` +
          `• /stats — подробная статистика и разбивка по А/Б/В/Г/Д\n` +
          `• /admin_off — выключить уведомления\n` +
          `• /stats_reset — обнулить счётчик после своих тестов`
      });
      return;
    }

    // Команда /admin_off — выключить уведомления
    if (cmd === '/admin_off') {
      ANALYTICS_STATE.adminTargets = ANALYTICS_STATE.adminTargets.filter(t => t !== queryTarget);
      saveAnalytics(ANALYTICS_STATE);
      await maxApiRequest('POST', `/messages?${queryTarget}`, {
        text: `🔕 Мгновенные уведомления выключены. Статистика продолжает считаться — в любой момент нажмите /stats.`
      });
      return;
    }

    // Команда /stats — сводка по открытиям демо
    if (cmd === '/stats' || cmd === '/стат' || cmd === '/статистика') {
      await maxApiRequest('POST', `/messages?${queryTarget}`, {
        text: formatStatsMessage('klever')
      });
      return;
    }

    // Команда /stats_reset — сбросить статистику (удобно после своего теста)
    if (cmd === '/stats_reset') {
      ANALYTICS_STATE.visitors = {};
      ANALYTICS_STATE.eventsLog = [];
      saveAnalytics(ANALYTICS_STATE);
      await maxApiRequest('POST', `/messages?${queryTarget}`, {
        text: `🧹 Счётчик аналитики обнулён! Готово к боевому запуску.`
      });
      return;
    }

    // Команда /list или /sandbox — показать список всех демо в песочнице
    if (cmd === '/list' || cmd === '/sandbox') {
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

    // Проверяем, переключил ли пользователь клиента командой (/klever, /klever_A) или deep-link параметром (?start=klever_A)
    const parsed = parseDeepLinkPayload(text);
    const requestedSlug = parsed.slug;
    if (requestedSlug && clients[requestedSlug]) {
      SESSION_STATE.defaultClient = requestedSlug;
      if (userId) {
        SESSION_STATE.users[String(userId)] = requestedSlug;
        setUserMeta(userId, {
          variant: parsed.variant || getUserMeta(userId).variant || null,
          lead: parsed.lead || getUserMeta(userId).lead || null,
          name: userName || getUserMeta(userId).name || null
        });
      }
      saveSessions(SESSION_STATE);
      console.log(`[Sandbox Bot] Пользователь ${userId} (${userName}) активировал демо: ${requestedSlug} (вар: ${parsed.variant || '-'})`);
    }

    const activeSlug =
      (userId && SESSION_STATE.users[String(userId)]) ||
      SESSION_STATE.defaultClient ||
      'bashgid';
    const activeClient = clients[activeSlug] || clients.bashgid;

    // Фиксируем запуск бота в аналитике (если это переход по ссылке bot_started или активация klever)
    if (userId && (type === 'bot_started' || requestedSlug === 'klever') && activeSlug === 'klever') {
      const key = `klever:${userId}`;
      const nowIso = new Date().toISOString();
      const today = getTodayKey();
      const existing = ANALYTICS_STATE.visitors[key];
      const meta = getUserMeta(userId);
      const isNewBotUser = !existing || !(existing.events || []).includes('bot_start');

      if (!existing) {
        ANALYTICS_STATE.visitors[key] = {
          key,
          visitorId: String(userId),
          client: 'klever',
          variant: parsed.variant || meta.variant || null,
          lead: parsed.lead || meta.lead || null,
          maxUserId: String(userId),
          maxUserName: userName || meta.name || null,
          device: 'MAX',
          source: 'MAX Bot',
          firstSeen: nowIso,
          firstSeenDay: today,
          lastSeen: nowIso,
          lastSeenDay: today,
          opens: 0,
          events: ['bot_start']
        };
      } else {
        existing.lastSeen = nowIso;
        existing.lastSeenDay = today;
        if (parsed.variant) existing.variant = parsed.variant;
        if (parsed.lead) existing.lead = parsed.lead;
        if (userName) existing.maxUserName = userName;
        if (!Array.isArray(existing.events)) existing.events = [];
        if (!existing.events.includes('bot_start')) existing.events.push('bot_start');
      }
      saveAnalytics(ANALYTICS_STATE);

      // Не шлём уведомление самому себе, если сам админ тестирует переключение
      const isSelfAdmin = ANALYTICS_STATE.adminTargets.includes(queryTarget);
      if (isNewBotUser && !isSelfAdmin) {
        const st = buildStatsSummary('klever');
        const varTxt = parsed.variant || meta.variant;
        const leadTxt = parsed.lead || meta.lead;
        const metaLine = [varTxt ? `Вариант: ${varTxt}` : null, leadTxt ? `Лид: ${leadTxt}` : null]
          .filter(Boolean)
          .join(' • ');
        notifyAdmins(
          `🤖 Запустили бота «Клевер Кидс»!\n` +
            `• Кто: ${userName || 'Пользователь MAX'} (id: ${userId})\n` +
            (metaLine ? `• ${metaLine}\n` : '') +
            `• Всего в боте: ${st.botStartedTotal} • Открыли Mini App: ${st.uniqueTotal}`
        );
      }
    }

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

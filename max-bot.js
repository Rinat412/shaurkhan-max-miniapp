/**
 * MAX Messenger Live Bot Runner — Туроператор «БАШГИД»
 * Отправляет клиенту только кнопку для открытия чистого Mini App «БАШГИД».
 */

const https = require('https');

const MAX_BOT_TOKEN =
  process.env.MAX_BOT_TOKEN ||
  'f9LHodD0cOII6o7WGtxoByjomN4RKQgQ9s7HctJr_ukZ6Wp6h3XMloNMp3IXSDCfg4NkgGUDW8t9FZWUlds-';

const MINI_APP_URL = 'https://rinat412.github.io/shaurkhan-max-miniapp/bashgid/index.html';
const API_HOST = 'platform-api.max.ru';

function maxApiRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body), 'utf8') : null;
    const options = {
      hostname: API_HOST,
      port: 443,
      path,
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

function buildBashgidMessage() {
  return {
    text:
      '🏔 Добро пожаловать в «БАШГИД» — туры и экскурсии по Башкирии!\n\n' +
      'Нажмите кнопку ниже, чтобы открыть расписание туров и забронировать место:',
    attachments: [
      {
        type: 'inline_keyboard',
        payload: {
          buttons: [
            [
              {
                type: 'link',
                text: '🏔 Открыть Mini App «БАШГИД»',
                url: MINI_APP_URL
              }
            ]
          ]
        }
      }
    ]
  };
}

async function replyToUpdate(update) {
  try {
    const type = update.update_type;
    let chatId = null;
    let userId = null;

    if (type === 'message_created' && update.message) {
      chatId = update.message.recipient && update.message.recipient.chat_id;
      userId = update.message.sender && update.message.sender.user_id;
    } else if (type === 'bot_started') {
      chatId = update.chat_id;
      userId = update.user && update.user.user_id;
    } else if (type === 'message_callback') {
      chatId =
        (update.message && update.message.recipient && update.message.recipient.chat_id) ||
        update.chat_id;
      userId = update.callback && update.callback.user && update.callback.user.user_id;
    }

    const queryTarget = chatId ? `chat_id=${chatId}` : userId ? `user_id=${userId}` : null;
    if (!queryTarget) return;

    const msgBody = buildBashgidMessage();
    const res = await maxApiRequest('POST', `/messages?${queryTarget}`, msgBody);
    console.log(`[MAX Bot] Отправлена кнопка Mini App БАШГИД -> ${queryTarget} (HTTP ${res.status})`);
  } catch (err) {
    console.error('[MAX Bot] Ошибка:', err.message);
  }
}

async function startPolling() {
  const me = await maxApiRequest('GET', '/me');
  console.log('==============================================================');
  console.log('🤖 MAX Бот активен:', me.data && me.data.name, `(@${me.data && me.data.username})`);
  console.log('🏔 Кнопка ведёт сразу в чистый Mini App «БАШГИД»:', MINI_APP_URL);
  console.log('==============================================================');

  let marker = null;

  while (true) {
    try {
      const path = `/updates?timeout=25&types=message_created,bot_started,message_callback${
        marker ? `&marker=${marker}` : ''
      }`;
      const res = await maxApiRequest('GET', path);
      if (res.data && Array.isArray(res.data.updates)) {
        for (const upd of res.data.updates) {
          await replyToUpdate(upd);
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

if (require.main === module) {
  startPolling();
}

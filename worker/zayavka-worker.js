// Cloudflare Worker: приём заявок с дом-фундамент.рф и пересылка в Telegram.
// Токен бота хранится здесь, в секретах Cloudflare, а не в коде страницы.
//
// Настройка (см. README-152fz.md):
//   1. Перевыпустите токен бота в @BotFather (/revoke → /token) — старый токен был виден всем в коде страницы.
//   2. Разверните воркер: npm i -g wrangler && wrangler deploy
//   3. Задайте секреты:  wrangler secret put BOT_TOKEN    (токен вида 123456:ABC...)
//                        wrangler secret put TG_CHAT     (ваш chat_id)
//   4. Впишите адрес воркера в FORM_ENDPOINT в zayavka.html и kviz.html.

export default {
  async fetch(request, env) {
    const cors = {
      'Access-Control-Allow-Origin': 'https://xn----8sbkbg2bdfec6cfm.xn--p1ai',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: cors });
    }

    let text = '';
    try {
      const data = await request.json();
      text = String(data.text || '').slice(0, 3500);
    } catch (e) { /* пустое тело */ }
    if (!text) {
      return new Response(JSON.stringify({ ok: false, error: 'empty' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const tg = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: env.TG_CHAT, text }),
    });
    const result = await tg.json().catch(() => ({ ok: false }));

    return new Response(JSON.stringify({ ok: !!result.ok }), {
      status: result.ok ? 200 : 502,
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  },
};

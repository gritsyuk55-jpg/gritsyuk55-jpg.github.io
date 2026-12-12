// Cloudflare Worker: приём заявок с дом-фундамент.рф и пересылка в Telegram.
// Токен бота хранится здесь, в секретах Cloudflare, а не в коде страницы.
//
// Поддерживает два формата запросов:
//   1. JSON { text: "..." }                      → sendMessage (текст заявки)
//   2. multipart/form-data (имя, контакт, файл)  → sendMessage/sendDocument
//
// Настройка (см. README-152fz.md):
//   wrangler deploy   (из папки worker, конфиг wrangler.toml)
//   wrangler secret put BOT_TOKEN
//   wrangler secret put TG_CHAT

const SITE_ORIGIN = 'https://xn----8sbkbg2bdfec6cfm.xn--p1ai';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': SITE_ORIGIN,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

async function sendText(env, text) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: env.TG_CHAT, text: text.slice(0, 4000) }),
  });
  return r.json().catch(() => ({ ok: false }));
}

async function sendDocument(env, text, file) {
  const fd = new FormData();
  fd.append('chat_id', env.TG_CHAT);
  if (text) fd.append('caption', text.slice(0, 1000));
  fd.append('document', file, file.name || 'proekt.pdf');
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, {
    method: 'POST',
    body: fd,
  });
  return r.json().catch(() => ({ ok: false }));
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || (body.ok ? 200 : 502),
    headers: { ...corsHeaders(), 'Content-Type': 'application/json' },
  });
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }
    if (request.method !== 'POST') {
      return new Response('Method Not Allowed', { status: 405, headers: corsHeaders() });
    }

    const ctype = request.headers.get('Content-Type') || '';

    // 1. JSON-заявка (текст): старые формы и квиз
    if (ctype.includes('application/json')) {
      let text = '';
      try {
        const data = await request.json();
        text = String(data.text || '').slice(0, 4000);
      } catch (e) { /* пустое тело */ }
      if (!text) return json({ ok: false, error: 'empty' }, 400);
      const result = await sendText(env, text);
      return json({ ok: !!result.ok });
    }

    // 2. Форма с полями и (опционально) файлом проекта
    if (ctype.includes('multipart/form-data')) {
      let name = '', contact = '', comment = '', source = '', way = '';
      let file = null;
      try {
        const form = await request.formData();
        name = String(form.get('name') || '').slice(0, 200);
        contact = String(form.get('contact') || '').slice(0, 200);
        comment = String(form.get('comment') || '').slice(0, 1500);
        source = String(form.get('source') || '').slice(0, 100);
        way = String(form.get('way') || '').slice(0, 40);
        const f = form.get('file');
        if (f && typeof f === 'object' && 'arrayBuffer' in f && f.size > 0) {
          // до 20 МБ — ограничение Telegram на документы-бота без Extra
          if (f.size <= 20 * 1024 * 1024) file = f;
        }
      } catch (e) {
        return json({ ok: false, error: 'form', detail: String(e && e.message || e).slice(0, 300) }, 400);
      }
      if (!contact) return json({ ok: false, error: 'contact' }, 400);

      const lines = ['Заявка с сайта Дома@Фундаменты'];
      if (source) lines.push(`Форма: ${source}`);
      if (name) lines.push(`Имя: ${name}`);
      lines.push(`Контакт: ${contact}`);
      if (way) lines.push(`Куда ответить: ${way}`);
      if (comment) lines.push(`Комментарий: ${comment}`);

      const result = file
        ? await sendDocument(env, lines.join('\n'), file)
        : await sendText(env, lines.join('\n'));
      return json({ ok: !!result.ok });
    }

    return json({ ok: false, error: 'unsupported content type' }, 400);
  },
};

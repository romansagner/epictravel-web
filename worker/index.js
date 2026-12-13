// Cloudflare Worker: statický web z ./dist + API pro blog (počítadlo zobrazení a komentáře).
// Data jsou v Durable Object (SQLite), nic se nemusí zakládat v Cloudflare ručně.
//   GET  /api/views/<slug>            -> {"views": n}
//   POST /api/views/<slug>            -> +1, {"views": n}
//   GET  /api/visits                  -> {"visits": n}  (návštěvy celého webu)
//   POST /api/visits                  -> +1, {"visits": n}
//   GET  /api/comments/<slug>         -> {"comments": [...]}
//   POST /api/comments/<slug>         -> přidá komentář (ochrana: honeypot, časová kontrola, limit odkazů, limit na IP)
//   DELETE /api/comments/<slug>/<id>  -> smaže komentář (hlavička Authorization: Bearer <COMMENTS_TOKEN>)
import { DurableObject } from 'cloudflare:workers';

export class ViewCounter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    sql.exec('CREATE TABLE IF NOT EXISTS views (slug TEXT PRIMARY KEY, n INTEGER NOT NULL)');
    sql.exec('CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL, ip TEXT)');
    sql.exec('CREATE INDEX IF NOT EXISTS comments_slug ON comments (slug, created)');
  }
  get(slug) {
    const r = this.ctx.storage.sql.exec('SELECT n FROM views WHERE slug = ?', slug).toArray();
    return r.length ? r[0].n : 0;
  }
  hit(slug) {
    this.ctx.storage.sql.exec('INSERT INTO views (slug, n) VALUES (?, 1) ON CONFLICT(slug) DO UPDATE SET n = n + 1', slug);
    return this.get(slug);
  }
  listComments(slug) {
    return this.ctx.storage.sql.exec('SELECT id, name, text, created FROM comments WHERE slug = ? ORDER BY created ASC LIMIT 500', slug).toArray();
  }
  recentFromIp(ip, sinceMs) {
    return this.ctx.storage.sql.exec('SELECT COUNT(*) AS c FROM comments WHERE ip = ? AND created > ?', ip, Date.now() - sinceMs).toArray()[0].c;
  }
  addComment(slug, name, text, ip) {
    this.ctx.storage.sql.exec('INSERT INTO comments (slug, name, text, created, ip) VALUES (?, ?, ?, ?, ?)', slug, name, text, Date.now(), ip);
    return this.listComments(slug);
  }
  deleteComment(slug, id) {
    this.ctx.storage.sql.exec('DELETE FROM comments WHERE slug = ? AND id = ?', slug, id);
    return this.listComments(slug);
  }
}

const json = (data, status = 200) => Response.json(data, { status, headers: { 'cache-control': 'no-store' } });

async function ipHash(request) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('et-' + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const stub = () => env.VIEWS.get(env.VIEWS.idFromName('blog'));

    if (/^\/api\/visits\/?$/.test(url.pathname)) {
      // klíč s podtržítkem nemůže kolidovat se slugem článku
      if (request.method === 'POST') return json({ visits: await stub().hit('_site') });
      if (request.method === 'GET') return json({ visits: await stub().get('_site') });
      return json({ error: 'method' }, 405);
    }

    let m = url.pathname.match(/^\/api\/views\/([a-z0-9-]{1,120})\/?$/);
    if (m) {
      if (request.method === 'POST') return json({ views: await stub().hit(m[1]) });
      if (request.method === 'GET') return json({ views: await stub().get(m[1]) });
      return json({ error: 'method' }, 405);
    }

    m = url.pathname.match(/^\/api\/comments\/([a-z0-9-]{1,120})(?:\/(\d+))?\/?$/);
    if (m) {
      const slug = m[1];
      if (request.method === 'GET') return json({ comments: await stub().listComments(slug) });
      if (request.method === 'DELETE' && m[2]) {
        const auth = request.headers.get('authorization') || '';
        if (!env.COMMENTS_TOKEN || auth !== `Bearer ${env.COMMENTS_TOKEN}`) return json({ error: 'auth' }, 401);
        return json({ comments: await stub().deleteComment(slug, Number(m[2])) });
      }
      if (request.method === 'POST') {
        let body;
        try { body = await request.json(); } catch { return json({ error: 'Neplatný požadavek.' }, 400); }
        const name = String(body.name || '').trim().slice(0, 60);
        const text = String(body.text || '').trim();
        const age = Date.now() - Number(body.t || 0);
        // ochrana proti robotům
        if (body.website) return json({ ok: true, comments: await stub().listComments(slug) }); // honeypot: tváříme se, že prošlo
        if (!(age > 4000 && age < 6 * 3600e3)) return json({ error: 'Zkuste to prosím znovu za pár vteřin.' }, 400);
        if (name.length < 2) return json({ error: 'Vyplňte prosím jméno.' }, 400);
        if (text.length < 3 || text.length > 2000) return json({ error: 'Komentář musí mít 3 až 2000 znaků.' }, 400);
        if ((text.match(/https?:\/\/|www\./gi) || []).length > 1) return json({ error: 'Komentář může obsahovat nejvýš jeden odkaz.' }, 400);
        if (/<\s*a\s|\[url=|\[link=/i.test(text)) return json({ error: 'Komentář nesmí obsahovat HTML.' }, 400);
        const ip = await ipHash(request);
        const s = stub();
        if ((await s.recentFromIp(ip, 10 * 60e3)) >= 3) return json({ error: 'Příliš mnoho komentářů za krátkou dobu. Zkuste to později.' }, 429);
        return json({ ok: true, comments: await s.addComment(slug, name, text, ip) });
      }
      return json({ error: 'method' }, 405);
    }

    return env.ASSETS.fetch(request);
  },
};

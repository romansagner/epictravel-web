// Cloudflare Worker: statický web z ./dist + počítadlo zobrazení článků blogu.
// GET  /api/views/<slug>  -> {"views": n}
// POST /api/views/<slug>  -> zvýší o 1 a vrátí {"views": n}
// Počty jsou v Durable Object (SQLite), nic se nemusí zakládat v Cloudflare ručně.
import { DurableObject } from 'cloudflare:workers';

export class ViewCounter extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS views (slug TEXT PRIMARY KEY, n INTEGER NOT NULL)');
  }
  get(slug) {
    const r = this.ctx.storage.sql.exec('SELECT n FROM views WHERE slug = ?', slug).toArray();
    return r.length ? r[0].n : 0;
  }
  hit(slug) {
    this.ctx.storage.sql.exec('INSERT INTO views (slug, n) VALUES (?, 1) ON CONFLICT(slug) DO UPDATE SET n = n + 1', slug);
    return this.get(slug);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/api\/views\/([a-z0-9-]{1,120})\/?$/);
    if (m) {
      const stub = env.VIEWS.get(env.VIEWS.idFromName('blog'));
      let views;
      if (request.method === 'POST') views = await stub.hit(m[1]);
      else if (request.method === 'GET') views = await stub.get(m[1]);
      else return new Response('Method not allowed', { status: 405 });
      return Response.json({ views }, { headers: { 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(request);
  },
};

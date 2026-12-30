// Pages Functions API: /api/play?slug=<slug>
// Records a play event for a game. Uses KV namespace bound as BOREDORY_KV.
// KV schema:
//   play:<slug>       -> number of plays (counter)
//   time:<slug>       -> total play seconds (counter)
//   comments:<slug>   -> JSON array of {name, text, ts} (max 100)
//   rank:day:<date>   -> JSON map slug->plays (daily leaderboard snapshot)

const MAX_COMMENTS = 100;

function json(data, init = {}) {
  return new Response(JSON.stringify(data), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'no-store',
    },
    ...init,
  });
}

function getKv(env) {
  return env.BOREDORY_KV;
}

async function bumpCounter(kv, key, delta) {
  // KV doesn't have atomic increment; use read-modify-write with short TTL.
  const cur = Number((await kv.get(key)) || 0);
  await kv.put(key, String(cur + delta));
  return cur + delta;
}

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const slug = (url.searchParams.get('slug') || '').replace(/[^a-z0-9-]/gi, '');
  if (!slug) return json({ error: 'missing slug' }, { status: 400 });

  const kv = getKv(env);
  if (!kv) return json({ plays: 0, seconds: 0, comments: [], note: 'KV not bound' });

  const plays = Number((await kv.get(`play:${slug}`)) || 0);
  const seconds = Number((await kv.get(`time:${slug}`)) || 0);
  const commentsRaw = (await kv.get(`comments:${slug}`)) || '[]';
  let comments = [];
  try { comments = JSON.parse(commentsRaw); } catch { comments = []; }

  return json({ slug, plays, seconds, comments });
}

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  const kv = getKv(env);
  if (!kv) return json({ error: 'KV not bound' }, { status: 500 });

  const body = await request.json().catch(() => ({}));
  const slug = (body.slug || '').replace(/[^a-z0-9-]/gi, '');
  if (!slug) return json({ error: 'missing slug' }, { status: 400 });

  // play event
  if (body.action === 'play') {
    const plays = await bumpCounter(kv, `play:${slug}`, 1);
    return json({ ok: true, plays });
  }

  // time event (report seconds played)
  if (body.action === 'time') {
    const secs = Math.min(600, Math.max(0, Number(body.seconds) || 0));
    const total = await bumpCounter(kv, `time:${slug}`, Math.round(secs));
    return json({ ok: true, total });
  }

  // comment event
  if (body.action === 'comment') {
    const name = String(body.name || 'Anon').slice(0, 40);
    const text = String(body.text || '').slice(0, 500);
    if (!text) return json({ error: 'empty comment' }, { status: 400 });
    const key = `comments:${slug}`;
    const raw = (await kv.get(key)) || '[]';
    let arr = [];
    try { arr = JSON.parse(raw); } catch { arr = []; }
    arr.unshift({ name, text, ts: Date.now() });
    if (arr.length > MAX_COMMENTS) arr = arr.slice(0, MAX_COMMENTS);
    await kv.put(key, JSON.stringify(arr));
    return json({ ok: true, count: arr.length });
  }

  return json({ error: 'unknown action' }, { status: 400 });
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}

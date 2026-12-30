// GET /api/leaderboard
// Returns top 10 games by total plays, plus daily snapshot if available.

function json(data) {
  return new Response(JSON.stringify(data), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=300',
    },
  });
}

export async function onRequestGet({ env }) {
  const kv = env.BOREDORY_KV;
  if (!kv) return json({ top: [], note: 'KV not bound' });

  // List all play: keys
  const keys = await kv.list({ prefix: 'play:' });
  const items = [];
  for (const k of keys.keys) {
    const slug = k.name.replace('play:', '');
    const plays = Number((await kv.get(k.name)) || 0);
    items.push({ slug, plays });
  }
  items.sort((a, b) => b.plays - a.plays);
  const top = items.slice(0, 10);

  const today = new Date().toISOString().slice(0, 10);
  const dailyRaw = (await kv.get(`rank:day:${today}`)) || null;
  let daily = [];
  if (dailyRaw) {
    try {
      const m = JSON.parse(dailyRaw);
      daily = Object.entries(m).map(([slug, plays]) => ({ slug, plays })).sort((a, b) => b.plays - a.plays).slice(0, 10);
    } catch { /* ignore */ }
  }

  return json({ top, daily, totalGames: items.length });
}

// Stats & comments widget for game pages.
// Loads play count, play time, comments; reports play event on start;
// tracks active seconds; provides comment form.

(function () {
  const slug = document.body.getAttribute('data-game');
  if (!slug) return;

  const API = '/api/play';
  const LB = '/api/leaderboard';

  // ---- Report play event once on page load ----
  fetch(API, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'play', slug }),
  }).catch(() => {});

  // ---- Track active time (only when tab visible) ----
  let activeSeconds = 0;
  let lastTick = Date.now();
  const timer = setInterval(() => {
    if (document.hidden) { lastTick = Date.now(); return; }
    const now = Date.now();
    activeSeconds += Math.floor((now - lastTick) / 1000);
    lastTick = now;
  }, 5000);

  // Report accumulated time every 30s and on unload
  setInterval(() => {
    if (activeSeconds >= 10) {
      fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'time', slug, seconds: activeSeconds }),
      }).catch(() => {});
      activeSeconds = 0;
    }
  }, 30000);

  window.addEventListener('beforeunload', () => {
    if (activeSeconds >= 5) {
      navigator.sendBeacon?.(API, new Blob([JSON.stringify({ action: 'time', slug, seconds: activeSeconds })], { type: 'application/json' }));
    }
  });

  // ---- Render stats + comments UI ----
  const stageWrap = document.querySelector('.stage-wrap');
  if (!stageWrap) return;

  const widget = document.createElement('div');
  widget.className = 'game-widget';
  widget.innerHTML = `
    <div class="game-widget__stats">
      <span class="stat">▶ <strong id="stat-plays">—</strong> plays</span>
      <span class="stat">⏱ <strong id="stat-time">—</strong> min</span>
    </div>
    <div class="game-widget__comments">
      <h3>Comments</h3>
      <div class="comment-list" id="comment-list"><p class="muted">Loading…</p></div>
      <form class="comment-form" id="comment-form">
        <input type="text" id="comment-name" placeholder="Name (optional)" maxlength="40" />
        <textarea id="comment-text" placeholder="Share your feedback…" maxlength="500" required></textarea>
        <button type="submit" class="btn btn--primary btn--sm">Post comment</button>
      </form>
    </div>
  `;
  stageWrap.insertAdjacentElement('afterend', widget);

  // ---- Load stats + comments ----
  fetch(`${API}?slug=${encodeURIComponent(slug)}`)
    .then(r => r.json())
    .then(data => {
      document.getElementById('stat-plays').textContent = (data.plays || 0).toLocaleString();
      const mins = Math.round((data.seconds || 0) / 60);
      document.getElementById('stat-time').textContent = mins > 0 ? mins : '0';
      renderComments(data.comments || []);
    })
    .catch(() => {
      document.getElementById('comment-list').innerHTML = '<p class="muted">Comments unavailable (backend not configured yet).</p>';
    });

  function renderComments(list) {
    const el = document.getElementById('comment-list');
    if (!list.length) {
      el.innerHTML = '<p class="muted">No comments yet. Be the first!</p>';
      return;
    }
    el.innerHTML = list.map(c => `
      <div class="comment">
        <div class="comment__head"><strong>${escapeHtml(c.name)}</strong> <span class="muted">${timeAgo(c.ts)}</span></div>
        <div class="comment__text">${escapeHtml(c.text)}</div>
      </div>
    `).join('');
  }

  // ---- Submit comment ----
  document.getElementById('comment-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('comment-name').value.trim() || 'Anon';
    const text = document.getElementById('comment-text').value.trim();
    if (!text) return;
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    btn.textContent = 'Posting…';
    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'comment', slug, name, text }),
      });
      if (r.ok) {
        document.getElementById('comment-text').value = '';
        const data = await fetch(`${API}?slug=${encodeURIComponent(slug)}`).then(x => x.json());
        renderComments(data.comments || []);
      } else {
        alert('Failed to post comment. Try again.');
      }
    } catch {
      alert('Network error. Try again.');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Post comment';
    }
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  }
  function timeAgo(ts) {
    const s = Math.floor((Date.now() - ts) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  }
})();

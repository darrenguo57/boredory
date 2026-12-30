import { networks, NETWORK_IDS } from '../../content/affiliates';
import type { NetworkId } from '../../content/types';

/* ------------------------------- theme ---------------------------------- */
function currentTheme(): 'light' | 'dark' {
  const attr = document.documentElement.dataset.theme;
  if (attr === 'dark' || attr === 'light') return attr;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function applyTheme(t: 'light' | 'dark') {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem('boredory:theme', t);
  } catch {
    /* ignore */
  }
  const btn = document.getElementById('theme-toggle');
  if (btn) btn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}
const themeBtn = document.getElementById('theme-toggle');
if (themeBtn) {
  themeBtn.addEventListener('click', () => applyTheme(currentTheme() === 'dark' ? 'light' : 'dark'));
  themeBtn.setAttribute('aria-label', currentTheme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
}

/* ----------------------------- mobile nav -------------------------------- */
const menuBtn = document.getElementById('menu-toggle');
const mobileNav = document.getElementById('mobile-nav');
if (menuBtn && mobileNav) {
  menuBtn.addEventListener('click', () => {
    const open = mobileNav.hidden;
    mobileNav.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  });
}

/* --------------------------- reveal on scroll ---------------------------- */
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
if (!reduceMotion && 'IntersectionObserver' in window) {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  document.querySelectorAll('.section, .game-card, .post-card, .cat-card, .product-card, .package, .why-card').forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
}

/* --------------------- affiliate geo link routing ------------------------ */
const GEO_KEY = 'boredory:geo';
const PREFERENCE: NetworkId[] = ['shopee', 'amazon', 'aliexpress', 'tiktok', 'direct'];

function preferredFor(loc: string): NetworkId | null {
  const l = loc.toUpperCase();
  if (networks.shopee.regions.includes(l)) return 'shopee';
  if (networks.amazon.regions.includes(l)) return 'amazon';
  return null;
}

async function detectCountry(): Promise<string> {
  try {
    const cached = sessionStorage.getItem(GEO_KEY);
    if (cached) return cached;
  } catch {
    /* ignore */
  }
  let loc = '';
  // only ask Cloudflare on real Cloudflare hosts; local previews have no /cdn-cgi/trace
  const onCloudflare = /(^|\.)pages\.dev$|(^|\.)boredory\.com$/i.test(location.hostname);
  if (onCloudflare) {
    try {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), 800);
      const res = await fetch('/cdn-cgi/trace', { signal: ctrl.signal });
      window.clearTimeout(timer);
      if (res.ok) {
        const text = await res.text();
        const m = /^loc=([A-Z]{2})$/m.exec(text);
        if (m) loc = m[1];
      }
    } catch {
      /* offline or blocked — fall through to timezone heuristic */
    }
  }

  if (!loc) {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      if (/Singapore|Kuala_Lumpur|Bangkok|Jakarta|Manila|Ho_Chi_Minh|Taipei|Sao_Paulo|Mexico_City|Bahia/i.test(tz)) loc = 'SG';
      else if (/New_York|Chicago|Los_Angeles|Denver|Phoenix|Toronto|Vancouver/i.test(tz)) loc = 'US';
      else if (/London|Dublin|Lisbon/i.test(tz)) loc = 'GB';
      else if (/Berlin|Paris|Madrid|Rome|Amsterdam|Brussels|Vienna|Stockholm|Warsaw/i.test(tz)) loc = 'DE';
    } catch {
      /* ignore */
    }
  }
  try {
    if (loc) sessionStorage.setItem(GEO_KEY, loc);
  } catch {
    /* ignore */
  }
  return loc;
}

function applyGeoLinks(loc: string) {
  const locPref = loc ? preferredFor(loc) : null;
  const order: NetworkId[] = [locPref, ...PREFERENCE].filter(Boolean) as NetworkId[];
  document.querySelectorAll<HTMLElement>('[data-links]').forEach((box) => {
    let links: Partial<Record<NetworkId, string>> = {};
    try {
      links = JSON.parse(box.dataset.links || '{}');
    } catch {
      return;
    }
    const chosen = order.find((n) => links[n] && NETWORK_IDS.includes(n));
    if (!chosen || !links[chosen]) return;
    const url = links[chosen] as string;
    box.querySelectorAll<HTMLAnchorElement>(`a[data-affiliate="${box.dataset.affiliate}"]`).forEach((a) => {
      a.href = url;
    });
    // also update the CTA label if it mentions a marketplace
    box.querySelectorAll<HTMLAnchorElement>('a.btn--buy').forEach((a) => {
      const cta = networks[chosen].cta;
      const svg = a.querySelector('svg');
      a.textContent = cta + ' ';
      if (svg) a.appendChild(svg);
    });
  });
}

if (document.querySelector('[data-links]')) {
  void detectCountry().then((loc) => {
    if (loc) applyGeoLinks(loc);
  });
}

/* ------------------------- video cards: lazy play ------------------------ */
const videos = document.querySelectorAll<HTMLVideoElement>('video.product-card__media, video.spotlight__media');
if (videos.length && 'IntersectionObserver' in window) {
  const vidObserver = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const v = e.target as HTMLVideoElement;
        if (e.isIntersecting) void v.play().catch(() => undefined);
        else v.pause();
      }
    },
    { threshold: 0.35 },
  );
  videos.forEach((v) => vidObserver.observe(v));
}

/* ------------------------------ footer year ------------------------------ */
document.querySelectorAll<HTMLElement>('[data-year]').forEach((el) => (el.textContent = String(new Date().getFullYear())));

export {};

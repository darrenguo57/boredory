import './common';

const grid = document.querySelector<HTMLElement>('.game-grid');
const cards = grid ? Array.from(grid.querySelectorAll<HTMLAnchorElement>('.game-card')) : [];
const chips = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-filter]'));
const search = document.getElementById('game-search') as HTMLInputElement | null;
const empty = document.getElementById('game-empty');

let activeCat = 'all';
let query = '';

function apply() {
  let visible = 0;
  const q = query.trim().toLowerCase();
  for (const card of cards) {
    const catOk = activeCat === 'all' || card.dataset.cat === activeCat;
    const qOk = !q || (card.dataset.name || '').includes(q);
    const show = catOk && qOk;
    card.hidden = !show;
    if (show) visible++;
  }
  if (empty) empty.hidden = visible > 0;
}

for (const chip of chips) {
  chip.addEventListener('click', () => {
    activeCat = chip.dataset.filter || 'all';
    chips.forEach((c) => c.classList.toggle('is-active', c === chip));
    apply();
  });
}

if (search) {
  const params = new URLSearchParams(location.search);
  if (params.get('q')) search.value = params.get('q') || '';
  query = search.value;
  search.addEventListener('input', () => {
    query = search.value;
    apply();
  });
  apply();
}

import './common';

const randomBtn = document.getElementById('random-game') as HTMLAnchorElement | null;
if (randomBtn) {
  randomBtn.addEventListener('click', (e) => {
    const hrefs = Array.from(document.querySelectorAll<HTMLAnchorElement>('.game-card')).map((a) => a.getAttribute('href') || '');
    const list = hrefs.filter(Boolean);
    if (!list.length) return;
    e.preventDefault();
    let pick = list[Math.floor(Math.random() * list.length)];
    for (let i = 0; i < 4 && list.length > 1 && pick === randomBtn.getAttribute('href'); i++) {
      pick = list[Math.floor(Math.random() * list.length)];
    }
    randomBtn.setAttribute('href', pick);
    window.location.href = pick;
  });
}

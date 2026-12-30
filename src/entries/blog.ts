import './common';

// reading progress bar for articles
const bar = document.createElement('div');
bar.className = 'read-progress';
bar.setAttribute('aria-hidden', 'true');
document.body.appendChild(bar);
const article = document.querySelector<HTMLElement>('.post__body');

function update() {
  if (!article) return;
  const rect = article.getBoundingClientRect();
  const total = rect.height - window.innerHeight * 0.6;
  const passed = Math.min(Math.max(-rect.top + window.innerHeight * 0.4, 0), Math.max(total, 1));
  bar.style.transform = `scaleX(${total > 0 ? passed / total : 1})`;
}
document.addEventListener('scroll', update, { passive: true });
update();

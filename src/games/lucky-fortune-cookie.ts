import type { GameApi, GameModule } from './types';
import { clamp, easeOutCubic, rand, randInt } from '../lib/math';

const FORTUNES = [
  'A smile is your best accessory today.',
  'Good things come to those who wait.',
  'Your creativity will open new doors.',
  'A surprise gift is heading your way.',
  'Trust your instincts, they are right.',
  'Today is your lucky day.',
  'An old friend will reconnect with you.',
  'Your hard work will soon pay off.',
  'Adventure is calling, answer it.',
  'Kindness returns to you multiplied.',
  'A new opportunity knocks this week.',
  'Your positive energy attracts luck.',
  'Dream big, start small.',
  'The best is yet to come.',
  'Fortune favors the brave.',
];

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;
    const P = () => api.palette();

    let state: 'idle' | 'cracking' | 'revealed' = 'idle';
    let crackT = 0;
    let fortuneIdx = 0;
    let fortuneText = '';
    let luckyNums: number[] = [];
    let particles: { x: number; y: number; vx: number; vy: number; life: number; hue: number }[] = [];
    let time = 0;

    function newFortune() {
      fortuneIdx = randInt(0, FORTUNES.length - 1);
      fortuneText = FORTUNES[fortuneIdx];
      luckyNums = Array.from({ length: 5 }, () => randInt(1, 69));
    }
    newFortune();

    function crackCookie() {
      if (state === 'cracking') return;
      state = 'cracking';
      crackT = 0;
      audio.play('crack');
      audio.play('success');
      newFortune();
      api.setScore('Fortune', fortuneText.slice(0, 18) + '…', luckyNums.join(','));
      // spawn crumbs
      const w = api.stage.width;
      const h = api.stage.height;
      for (let i = 0; i < 26; i++) {
        particles.push({
          x: w / 2 + rand(-30, 30),
          y: h / 2 + rand(-20, 20),
          vx: rand(-3, 3),
          vy: rand(-4, -1),
          life: 1,
          hue: 30 + rand(-15, 15),
        });
      }
    }

    const tryCrack = () => {
      if (state === 'idle' || state === 'revealed') {
        crackCookie();
      }
    };
    pointer.onDown = tryCrack;
    pointer.onUp = tryCrack;

    function drawCookie(cx: number, cy: number, scale: number, split: number) {
      // split: 0 = whole, 1 = fully open
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);

      // cookie body (two halves)
      const half = split * 30;
      // left half
      ctx.save();
      ctx.translate(-half, 0);
      ctx.rotate(-split * 0.3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 35, 0, 0, Math.PI * 2);
      const grad = ctx.createRadialGradient(-10, -10, 5, 0, 0, 50);
      grad.addColorStop(0, '#f5deb3');
      grad.addColorStop(1, '#d4a574');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#a0784a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // right half
      ctx.save();
      ctx.translate(half, 0);
      ctx.rotate(split * 0.3);
      ctx.beginPath();
      ctx.ellipse(0, 0, 50, 35, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    }

    function drawFortuneSlip(cx: number, cy: number, progress: number) {
      if (progress <= 0) return;
      ctx.save();
      ctx.translate(cx, cy);
      const w = 120 * progress;
      const h = 50 * progress;
      ctx.fillStyle = '#fff8dc';
      ctx.strokeStyle = '#d4a574';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.rect(-w / 2, -h / 2, w, h);
      ctx.fill();
      ctx.stroke();

      if (progress > 0.7) {
        ctx.fillStyle = '#8b4513';
        ctx.font = `${Math.round(8 * progress)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // wrap text
        const words = fortuneText.split(' ');
        let line = '';
        const lines: string[] = [];
        for (const word of words) {
          if ((line + word).length > 18) {
            lines.push(line);
            line = word + ' ';
          } else {
            line += word + ' ';
          }
        }
        lines.push(line);
        lines.slice(0, 3).forEach((l, i) => {
          ctx.fillText(l.trim(), 0, (i - 1) * 10 * progress);
        });
      }
      ctx.restore();
    }

    api.setScore('Fortune', fortuneText.slice(0, 20) + '...');

    function frame(dt: number) {
      time += dt;
      const w = api.stage.width;
      const h = api.stage.height;
      const cx = w / 2;
      const cy = h / 2;
      const pal = P();

      // background (warm golden gradient)
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#2c1810');
      bgGrad.addColorStop(1, '#4a2c1a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

        // ambient glow
        const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.min(w, h) * 0.6);
        glow.addColorStop(0, 'rgba(255, 200, 100, 0.15)');
        glow.addColorStop(1, 'rgba(255, 200, 100, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);

        // update state
        if (state === 'cracking') {
          crackT += dt;
          if (crackT > 1.0) {
            state = 'revealed';
          }
        }

        // draw cookie
        const split = state === 'idle' ? 0 : easeOutCubic(clamp(crackT / 0.35, 0, 1));
        const bob = state === 'idle' ? Math.sin(time * 2) * 5 : 0;
        drawCookie(cx, cy + bob, 1, split);

        // draw fortune slip
        if (state === 'cracking' || state === 'revealed') {
          const slipProgress = state === 'revealed' ? 1 : clamp((crackT - 0.2) / 0.5, 0, 1);
          drawFortuneSlip(cx, cy - 60, slipProgress);
        }

        // draw particles
        for (const p of particles) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.15;
          p.life -= dt * 0.8;
          if (p.life > 0) {
            ctx.fillStyle = `hsla(${p.hue}, 60%, 60%, ${p.life})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, 3 * p.life, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        particles = particles.filter((p) => p.life > 0);

        // draw lucky numbers
        if (state === 'revealed') {
          ctx.fillStyle = '#ffd700';
          ctx.font = 'bold 16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Lucky Numbers: ' + luckyNums.join('  '), cx, h - 40);

          ctx.fillStyle = pal.muted;
          ctx.font = '14px sans-serif';
          ctx.fillText('Click for another cookie', cx, h - 20);
        } else if (state === 'idle') {
          ctx.fillStyle = pal.muted;
          ctx.font = '16px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Click the cookie to crack it open', cx, h - 40);
        }
    }

    api.onFrame(frame);
    api.onCleanup(() => {
      pointer.onDown = undefined;
      pointer.onUp = undefined;
    });
  },
};

export default game;

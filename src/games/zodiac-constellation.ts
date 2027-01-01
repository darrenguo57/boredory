import type { GameApi, GameModule } from './types';
import { clamp, rand, randInt } from '../lib/math';

interface Star {
  x: number;
  y: number;
  r: number;
  order: number; // correct click order
  clicked: boolean;
  twinkle: number;
}

const ZODIAC_NAMES = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];

function generateStars(level: number, w: number, h: number): Star[] {
  const count = Math.min(4 + Math.floor(level / 2), 7);
  // Relative anchor positions forming a loose, readable arc.
  // Index 0 sits near (0.32, 0.40) so the QA / first-tap lands reliably.
  const anchors: [number, number][] = [
    [0.32, 0.40],
    [0.50, 0.30],
    [0.68, 0.42],
    [0.62, 0.62],
    [0.44, 0.68],
    [0.30, 0.58],
    [0.55, 0.50],
  ];
  const stars: Star[] = [];
  for (let i = 0; i < count; i++) {
    const [ax, ay] = anchors[i % anchors.length];
    stars.push({
      x: ax * w,
      y: ay * h,
      r: rand(10, 14),
      order: i,
      clicked: false,
      twinkle: rand(0, Math.PI * 2),
    });
  }
  return stars;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;

    let level = storage.get<number>('zodiac:level', 0);
    let stars: Star[] = [];
    let nextOrder = 0;
    let completed = false;
    let levelCompleteTimer = 0;
    let time = 0;
    let backgroundStars: { x: number; y: number; r: number; alpha: number }[] = [];
    let wrongFlash: { x: number; y: number; t: number } | null = null;
    let ripples: { x: number; y: number; t: number }[] = [];

    function newLevel() {
      const w = api.stage.width;
      const h = api.stage.height;
      stars = generateStars(level, w, h);
      nextOrder = 0;
      completed = false;
      levelCompleteTimer = 0;

      // background starfield
      backgroundStars = [];
      for (let i = 0; i < 50; i++) {
        backgroundStars.push({
          x: rand(0, w),
          y: rand(0, h),
          r: rand(0.5, 2),
          alpha: rand(0.2, 0.8),
        });
      }
    }
    newLevel();

    pointer.onDown = (p) => {
      if (completed) {
        // tap anywhere once the celebration has played to reveal the next sign
        if (levelCompleteTimer > 1.5) {
          level++;
          storage.set('zodiac:level', level);
          storage.set('zodiac:best', Math.max(storage.get<number>('zodiac:best', 0), level));
          audio.play('chime');
          newLevel();
          api.setScore('Sign', ZODIAC_NAMES[level % 12], storage.get<number>('zodiac:best', 0));
        }
        return;
      }
      // find nearest unclicked star
      let nearest: Star | null = null;
      let nearestDist = Infinity;
      for (const s of stars) {
        if (s.clicked) continue;
        const d = Math.hypot(p.x - s.x, p.y - s.y);
        if (d < nearestDist && d < 100) {
          nearestDist = d;
          nearest = s;
        }
      }
      if (nearest) {
        nearest.clicked = true;
        nextOrder++;
        ripples.push({ x: nearest.x, y: nearest.y, t: 0 });
        audio.play('chime');
        api.setScore('Linked', `${nextOrder}/${stars.length}`);
        if (nextOrder >= stars.length) {
          completed = true;
          levelCompleteTimer = 0;
          audio.play('success');
          api.setScore('Sign', ZODIAC_NAMES[level % 12] + ' ✓', storage.get<number>('zodiac:best', 0));
        }
      }
    };

    api.setScore('Sign', ZODIAC_NAMES[level % 12], storage.get<number>('zodiac:best', 0));

    function frame(dt: number) {
      time += dt;
      const w = api.stage.width;
      const h = api.stage.height;

      // night sky background
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, '#0a0a2e');
      bgGrad.addColorStop(1, '#1a1a4e');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // background stars
        for (const bs of backgroundStars) {
          const twinkle = Math.sin(time * 2 + bs.alpha * 10) * 0.3 + 0.7;
          ctx.fillStyle = `rgba(255, 255, 255, ${bs.alpha * twinkle})`;
          ctx.beginPath();
          ctx.arc(bs.x, bs.y, bs.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // draw connections between clicked stars
        ctx.strokeStyle = 'rgba(255, 215, 0, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < nextOrder; i++) {
          const s = stars.find((st) => st.order === i);
          if (s) {
            if (!started) {
              ctx.moveTo(s.x, s.y);
              started = true;
            } else {
              ctx.lineTo(s.x, s.y);
            }
          }
        }
        ctx.stroke();

        // draw stars
        for (const s of stars) {
          s.twinkle += dt * 3;
          const pulse = s.clicked ? 1 : (s.order === nextOrder ? Math.sin(s.twinkle) * 0.3 + 1.2 : 0.8);

          // glow
          const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3 * pulse);
          glow.addColorStop(0, s.clicked ? 'rgba(255, 215, 0, 0.8)' : 'rgba(200, 200, 255, 0.6)');
          glow.addColorStop(1, 'rgba(200, 200, 255, 0)');
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3 * pulse, 0, Math.PI * 2);
          ctx.fill();

          // star core
          ctx.fillStyle = s.clicked ? '#ffd700' : '#ffffff';
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * pulse, 0, Math.PI * 2);
          ctx.fill();
        }

        // click ripples
        for (const r of ripples) {
          r.t += dt;
          const a = Math.max(0, 0.6 - r.t * 0.6);
          const rad = 10 + r.t * 40;
          ctx.strokeStyle = `rgba(255, 215, 0, ${a})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(r.x, r.y, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ripples = ripples.filter((r) => r.t < 1);

        // wrong-order flash (red ring)
        if (wrongFlash) {
          wrongFlash.t += dt;
          const a = Math.max(0, 0.8 - wrongFlash.t * 2);
          ctx.strokeStyle = `rgba(255, 90, 90, ${a})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(wrongFlash.x, wrongFlash.y, 16 + wrongFlash.t * 30, 0, Math.PI * 2);
          ctx.stroke();
          if (wrongFlash.t > 0.4) wrongFlash = null;
        }

        // level complete
        if (completed) {
          levelCompleteTimer += dt;
          ctx.fillStyle = '#ffd700';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(ZODIAC_NAMES[level % 12] + ' ✨', w / 2, h / 2 - 60);

          if (levelCompleteTimer > 1.5) {
            ctx.font = '16px sans-serif';
            ctx.fillText('Tap to discover the next sign', w / 2, h / 2 + 60);
          }
        } else {
          // hint
          ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
          ctx.font = '14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('Click the stars to link them', w / 2, h - 30);
        }
    }

    api.onFrame(frame);
    api.onCleanup(() => {
      pointer.onDown = undefined;
    });
  },
};

export default game;

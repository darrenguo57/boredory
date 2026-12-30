import type { GameApi, GameModule } from './types';
import { clamp, rand, randInt } from '../lib/math';

interface Stroke {
  points: { x: number; y: number }[];
  tone: number; // 0..1 (light to dark)
  width: number;
}

interface Element {
  type: 'mountain' | 'bamboo' | 'mist';
  x: number;
  y: number;
  scale: number;
  alpha: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio } = api;

    let strokes: Stroke[] = [];
    let elements: Element[] = [];
    let currentStroke: Stroke | null = null;
    let currentTone = 0.5;
    let time = 0;
    let mistTimer = 0;
    const grain = Array.from({ length: 26 }, () => ({ x: Math.random(), y: Math.random(), s: 1 + Math.random() * 2 }));

    function addElement(type: Element['type'], x: number, y: number) {
      elements.push({
        type,
        x,
        y,
        scale: rand(0.6, 1.2),
        alpha: 0,
      });
      audio.play('chime');
    }

    pointer.onDown = (p) => {
      currentStroke = {
        points: [{ x: p.x, y: p.y }],
        tone: currentTone,
        width: rand(8, 20),
      };
    };

    pointer.onMove = (p) => {
      if (currentStroke) {
        currentStroke.points.push({ x: p.x, y: p.y });
      }
    };

    pointer.onUp = () => {
      if (currentStroke && currentStroke.points.length > 1) {
        strokes.push(currentStroke);
        if (strokes.length > 100) strokes.shift();
        audio.play('slice', { pitch: 0.8, gain: 0.08 });
        api.setScore('Strokes', strokes.length);
      }
      currentStroke = null;
    };

    // keyboard shortcuts for elements
    const onKey = (e: KeyboardEvent) => {
      const w = api.stage.width;
      const h = api.stage.height;
      if (e.key === 'm') addElement('mountain', rand(w * 0.2, w * 0.8), rand(h * 0.2, h * 0.5));
      if (e.key === 'b') addElement('bamboo', rand(w * 0.1, w * 0.9), rand(h * 0.6, h * 0.9));
      if (e.key === ' ') {
        e.preventDefault();
        addElement('mist', rand(w * 0.3, w * 0.7), rand(h * 0.3, h * 0.7));
      }
    };
    window.addEventListener('keydown', onKey);

    api.setScore('Strokes', strokes.length);

    function drawInkStroke(stroke: Stroke) {
      if (stroke.points.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // ink color: from a pale wash to deep near-black
      const gray = Math.round(250 - (0.35 + stroke.tone * 0.65) * 205);
      ctx.strokeStyle = `rgb(${gray}, ${gray}, ${gray + 5})`;
      ctx.lineWidth = stroke.width;
      ctx.globalAlpha = 0.7 + stroke.tone * 0.3;

      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length - 1; i++) {
        const xc = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
        const yc = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
        ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, xc, yc);
      }
      ctx.stroke();

      // add ink bleed effect (soft edge)
      ctx.globalAlpha = 0.15;
      ctx.lineWidth = stroke.width * 1.8;
      ctx.stroke();

      ctx.restore();
    }

    function drawMountain(el: Element) {
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.scale(el.scale, el.scale);
      ctx.globalAlpha = el.alpha * 0.6;
      ctx.fillStyle = '#7a8a9a';

      // layered mountains
      ctx.beginPath();
      ctx.moveTo(-60, 0);
      ctx.quadraticCurveTo(-30, -50, 0, -30);
      ctx.quadraticCurveTo(30, -60, 60, 0);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = el.alpha * 0.4;
      ctx.beginPath();
      ctx.moveTo(-40, 0);
      ctx.quadraticCurveTo(-20, -30, 10, -20);
      ctx.quadraticCurveTo(25, -40, 50, 0);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }

    function drawBamboo(el: Element) {
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.scale(el.scale, el.scale);
      ctx.globalAlpha = el.alpha;
      ctx.strokeStyle = '#4a6a4a';
      ctx.lineWidth = 4;

      // stalk
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -60);
      ctx.stroke();

      // segments
      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-3, -i * 15);
        ctx.lineTo(3, -i * 15);
        ctx.stroke();
      }

      // leaves
      ctx.fillStyle = '#5a7a5a';
      for (let i = 0; i < 5; i++) {
        const angle = -Math.PI / 3 + i * 0.3;
        const lx = Math.cos(angle) * 20;
        const ly = -60 + Math.sin(angle) * 10;
        ctx.beginPath();
        ctx.ellipse(lx, ly, 12, 3, angle, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    function drawMist(el: Element) {
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.globalAlpha = el.alpha * 0.3;
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 50);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    return {
      frame(dt: number) {
        time += dt;
        const w = api.stage.width;
        const h = api.stage.height;

        // rice paper background
        ctx.fillStyle = '#f5f0e8';
        ctx.fillRect(0, 0, w, h);

        // subtle paper texture (pre-generated, does not shimmer frame to frame)
        ctx.globalAlpha = 0.05;
        ctx.fillStyle = '#8b7355';
        for (const g of grain) {
          ctx.fillRect(g.x * w, g.y * h, g.s, g.s);
        }
        ctx.globalAlpha = 1;

        // draw strokes
        for (const s of strokes) drawInkStroke(s);
        if (currentStroke) drawInkStroke(currentStroke);

        // draw elements (fade in)
        for (const el of elements) {
          el.alpha = Math.min(1, el.alpha + dt * 0.5);
          if (el.type === 'mountain') drawMountain(el);
          else if (el.type === 'bamboo') drawBamboo(el);
          else if (el.type === 'mist') drawMist(el);
        }

        // auto mist spawn
        mistTimer += dt;
        if (mistTimer > 4) {
          mistTimer = 0;
          addElement('mist', rand(w * 0.2, w * 0.8), rand(h * 0.3, h * 0.7));
        }

        // UI hint
        ctx.fillStyle = '#8b7355';
        ctx.font = '14px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('Drag to paint • M=mountain • B=bamboo • Space=mist', 10, h - 15);
      },
      destroy() {
        window.removeEventListener('keydown', onKey);
        pointer.onDown = undefined;
        pointer.onMove = undefined;
        pointer.onUp = undefined;
      },
    };
  },
};

export default game;

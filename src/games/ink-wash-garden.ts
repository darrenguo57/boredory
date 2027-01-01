import type { GameApi, GameModule } from './types';
import { rand } from '../lib/math';

interface Stroke {
  points: { x: number; y: number }[];
  tone: number; // 0..1 (light to dark)
  width: number;
}

interface Element {
  type: 'mountain' | 'bamboo' | 'mist' | 'bird';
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
    let seed: Element[] = [];

    function addElement(type: Element['type'], x: number, y: number, instant = false) {
      elements.push({
        type,
        x,
        y,
        scale: rand(0.6, 1.2),
        alpha: instant ? 1 : 0,
      });
      audio.play('chime');
    }

    pointer.onDown = (p) => {
      currentStroke = {
        points: [{ x: p.x, y: p.y }],
        tone: currentTone,
        width: rand(28, 44),
      };
    };

    pointer.onMove = (p) => {
      if (currentStroke) {
        const last = currentStroke.points[currentStroke.points.length - 1];
        const d = Math.hypot(p.x - last.x, p.y - last.y);
        if (d > 3) currentStroke.points.push({ x: p.x, y: p.y });
      }
    };

    pointer.onUp = (p) => {
      if (currentStroke) {
        if (currentStroke.points.length === 1) {
          currentStroke.points.push({ x: p.x, y: p.y });
        }
        strokes.push(currentStroke);
        if (strokes.length > 120) strokes.shift();
        audio.play('slice', { pitch: 0.8, gain: 0.08 });
        api.setScore('Strokes', strokes.length);
      }
      currentStroke = null;
    };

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

    // Pre-render a serene default scene so the canvas is never blank.
    function seedScene() {
      const w = api.stage.width;
      const h = api.stage.height;
      seed = [
        { type: 'mountain', x: w * 0.25, y: h * 0.45, scale: 1.4, alpha: 1 },
        { type: 'mountain', x: w * 0.55, y: h * 0.40, scale: 1.8, alpha: 1 },
        { type: 'mountain', x: w * 0.80, y: h * 0.50, scale: 1.1, alpha: 1 },
        { type: 'bamboo', x: w * 0.15, y: h * 0.85, scale: 1.3, alpha: 1 },
        { type: 'bamboo', x: w * 0.88, y: h * 0.88, scale: 1.0, alpha: 1 },
        { type: 'mist', x: w * 0.40, y: h * 0.55, scale: 1.5, alpha: 1 },
        { type: 'mist', x: w * 0.65, y: h * 0.45, scale: 1.2, alpha: 1 },
        { type: 'bird', x: w * 0.45, y: h * 0.25, scale: 1, alpha: 1 },
        { type: 'bird', x: w * 0.58, y: h * 0.20, scale: 0.8, alpha: 1 },
      ];
    }
    seedScene();

    function drawInkStroke(stroke: Stroke) {
      if (stroke.points.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const gray = Math.round(180 - (0.6 + stroke.tone * 0.4) * 140);
      ctx.strokeStyle = `rgb(${gray}, ${gray}, ${gray + 4})`;
      ctx.lineWidth = stroke.width;
      ctx.globalAlpha = 0.9;

      ctx.beginPath();
      if (stroke.points.length === 2) {
        const p = stroke.points[0];
        ctx.arc(p.x, p.y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fillStyle = ctx.strokeStyle;
        ctx.fill();
      } else {
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length - 1; i++) {
          const xc = (stroke.points[i].x + stroke.points[i + 1].x) / 2;
          const yc = (stroke.points[i].y + stroke.points[i + 1].y) / 2;
          ctx.quadraticCurveTo(stroke.points[i].x, stroke.points[i].y, xc, yc);
        }
        ctx.stroke();

        ctx.globalAlpha = 0.18;
        ctx.lineWidth = stroke.width * 1.8;
        ctx.stroke();
      }

      ctx.restore();
    }

    function drawMountain(el: Element) {
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.scale(el.scale, el.scale);
      ctx.globalAlpha = el.alpha * 0.85;
      ctx.fillStyle = '#5a6a7a';

      ctx.beginPath();
      ctx.moveTo(-60, 0);
      ctx.quadraticCurveTo(-30, -50, 0, -30);
      ctx.quadraticCurveTo(30, -60, 60, 0);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = el.alpha * 0.6;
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
      ctx.strokeStyle = '#3a5a3a';
      ctx.lineWidth = 5;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -60);
      ctx.stroke();

      ctx.lineWidth = 2;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(-3, -i * 15);
        ctx.lineTo(3, -i * 15);
        ctx.stroke();
      }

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
      ctx.globalAlpha = el.alpha * 0.35;
      const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 60);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 60, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function drawBird(el: Element) {
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.scale(el.scale, el.scale);
      ctx.globalAlpha = el.alpha * 0.8;
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      // simple ink bird: two curved strokes
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.quadraticCurveTo(-4, -5, 0, 0);
      ctx.quadraticCurveTo(4, -5, 8, 0);
      ctx.stroke();
      ctx.restore();
    }

    function drawElement(el: Element) {
      if (el.type === 'mountain') drawMountain(el);
      else if (el.type === 'bamboo') drawBamboo(el);
      else if (el.type === 'mist') drawMist(el);
      else if (el.type === 'bird') drawBird(el);
    }

    function frame(dt: number) {
      time += dt;
      const w = api.stage.width;
      const h = api.stage.height;

      // rice paper background — warm beige so ink tones and elements read clearly
      ctx.fillStyle = '#ece3d4';
      ctx.fillRect(0, 0, w, h);

      // default seed scene (always visible — makes thumbnails rich)
      for (const el of seed) drawElement(el);

      // user-placed elements (fade in)
      for (const el of elements) {
        el.alpha = Math.min(1, el.alpha + dt * 0.5);
        drawElement(el);
      }

      // draw user ink strokes
      for (const s of strokes) drawInkStroke(s);
      if (currentStroke) drawInkStroke(currentStroke);

      // auto drifting mist
      mistTimer += dt;
      if (mistTimer > 5) {
        mistTimer = 0;
        addElement('mist', rand(w * 0.2, w * 0.8), rand(h * 0.3, h * 0.7));
      }

      // UI hint
      ctx.fillStyle = '#8b7355';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Drag to paint • M=mountain • B=bamboo • Space=mist', 10, h - 15);
    }

    api.onFrame(frame);
    api.onCleanup(() => {
      window.removeEventListener('keydown', onKey);
      pointer.onDown = undefined;
      pointer.onMove = undefined;
      pointer.onUp = undefined;
    });
  },
};

export default game;

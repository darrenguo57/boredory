import type { GameApi, GameModule } from './types';
import { clamp, lerp, rand, TAU, easeOutCubic, easeInOutSine, hexToRgba } from '../lib/math';
import { Particles } from '../lib/particles';

const PHASE_DUR = [4, 7, 8];
const PHASE_LABEL = ['Breathe in', 'Hold', 'Breathe out'];
const TOTAL_ROUNDS = 3;
const ROUND_DUR = PHASE_DUR[0] + PHASE_DUR[1] + PHASE_DUR[2];

interface Pulse {
  age: number;
  life: number;
  r0: number;
  r1: number;
  color: string;
  width: number;
}

interface Mote {
  x: number;
  y: number;
  r: number;
  sp: number;
  ph: number;
  drift: number;
}

const game: GameModule = {
  mount(api: GameApi) {
    const { ctx, pointer, audio, storage } = api;
    const P = () => api.palette();
    const parts = new Particles(140);
    const accent = api.accent || '#30d158';

    let layoutW = 0;
    let layoutH = 0;
    let unit = 30;
    let cx = 0;
    let cy = 0;
    let rMin = 60;
    let rMax = 130;
    let ringR = 170;
    let state: 'idle' | 'running' | 'done' = 'idle';
    let phase = 0;
    let phaseT = 0;
    let roundsDone = 0;
    let totalRounds = storage.get<number>('breathing-bubble:total', 0);
    let best = storage.get<number>('breathing-bubble:best', 0);
    let time = 0;
    let doneT = 0;
    let lastNudge = -10;
    let pulses: Pulse[] = [];
    let motes: Mote[] = [];

    function layout(w: number, h: number) {
      layoutW = w;
      layoutH = h;
      const s = Math.min(w, h);
      unit = s;
      cx = w * 0.5;
      cy = h * (h > w ? 0.44 : 0.47);
      rMin = s * 0.16;
      rMax = s * 0.3;
      ringR = rMax + clamp(s * 0.08, 16, 38);
      pulses = [];
      motes = [];
      for (let i = 0; i < 18; i++) {
        motes.push({
          x: rand(0, w),
          y: rand(0, h),
          r: rand(1, 2.6),
          sp: rand(6, 18),
          ph: rand(0, TAU),
          drift: rand(0.2, 0.7) * (Math.random() < 0.5 ? -1 : 1),
        });
      }
    }

    function bubbleRadius(t: number) {
      if (state === 'running') {
        const k = clamp(phaseT / PHASE_DUR[phase], 0, 1);
        if (phase === 0) return lerp(rMin, rMax, easeInOutSine(k));
        if (phase === 1) return rMax * (1 + 0.015 * Math.sin(t * 2.4));
        return lerp(rMax, rMin, easeInOutSine(k));
      }
      if (state === 'done') {
        const k = easeOutCubic(clamp(doneT / 0.9, 0, 1));
        return lerp(rMin, rMax * 0.94, k) + Math.sin(t * 1.6) * rMax * 0.01;
      }
      return rMin * (1 + 0.03 * Math.sin(t * 1.5));
    }

    function updateScore() {
      const suffix = best ? `${best} best` : undefined;
      if (state === 'running') api.setScore('Rounds', `${roundsDone} / ${TOTAL_ROUNDS}`, suffix);
      else api.setScore('Rounds', totalRounds, suffix);
    }

    function addPulse(r0: number, r1: number, color: string, life = 0.7, width = 3) {
      pulses.push({ age: 0, life, r0, r1, color, width });
      if (pulses.length > 10) pulses.shift();
    }

    function burstAtBubble(n: number) {
      parts.burst(cx, cy, {
        count: n,
        colors: [accent, '#ffffff', '#c8f7d6'],
        speed: unit * 0.42,
        life: 0.95,
        size: clamp(unit * 0.011, 2.2, 3.6),
        gravity: -unit * 0.09,
        drag: 0.94,
      });
    }

    function phaseSound(p: number) {
      if (p === 0) {
        audio.tone(261.63, 1.2, { type: 'sine', gain: 0.1, attack: 0.3, slideTo: 329.63 });
        audio.tone(130.81, 1.2, { type: 'sine', gain: 0.05, attack: 0.3 });
      } else if (p === 1) {
        audio.tone(329.63, 0.9, { type: 'sine', gain: 0.085, attack: 0.25 });
        audio.tone(493.88, 0.9, { type: 'sine', gain: 0.035, attack: 0.25 });
      } else {
        audio.tone(329.63, 1.6, { type: 'sine', gain: 0.1, attack: 0.3, slideTo: 196.0 });
        audio.tone(164.81, 1.6, { type: 'sine', gain: 0.045, attack: 0.3 });
      }
    }

    function startSession() {
      state = 'running';
      phase = 0;
      phaseT = 0;
      roundsDone = 0;
      doneT = 0;
      api.setProgress(0);
      phaseSound(0);
      addPulse(bubbleRadius(time) * 0.9, ringR * 1.06, accent, 0.8, 3.5);
      burstAtBubble(api.reducedMotion ? 5 : 12);
      updateScore();
      api.hint('In as the bubble grows, hold at the top, out as it shrinks');
    }

    function finishSession() {
      state = 'done';
      doneT = 0;
      api.setProgress(null);
      audio.play('success', { gain: 0.16 });
      audio.tone(659.25, 1.4, { type: 'sine', gain: 0.07, attack: 0.05 });
      addPulse(rMax * 0.9, ringR * 1.15, '#ffffff', 0.9, 3);
      burstAtBubble(api.reducedMotion ? 8 : 20);
      updateScore();
      api.hint('Well done — three rounds complete. Tap to breathe again.');
    }

    pointer.onDown = (p) => {
      if (state === 'idle' || state === 'done') {
        startSession();
        return;
      }
      // gentle nudge during a session — never interrupts the rhythm
      if (time - lastNudge > 0.35) {
        lastNudge = time;
        const r = bubbleRadius(time);
        addPulse(r * 1.02, r * 1.28, '#ffffff', 0.5, 2);
        audio.tone(392.0, 0.3, { type: 'sine', gain: 0.04, attack: 0.03 });
      }
    };

    api.onFrame((dt, t) => {
      time = t;
      const w = api.stage.width;
      const h = api.stage.height;
      if (w !== layoutW || h !== layoutH) layout(w, h);
      const pal = P();

      if (api.keys.consume('Space', 'Enter') && state !== 'running') startSession();

      // ---- state machine ----
      if (state === 'running') {
        phaseT += dt;
        while (state === 'running' && phaseT >= PHASE_DUR[phase]) {
          phaseT -= PHASE_DUR[phase];
          if (phase === 2) {
            roundsDone++;
            totalRounds++;
            storage.set('breathing-bubble:total', totalRounds);
            best = storage.best('breathing-bubble:best', totalRounds);
            audio.tone(523.25, 0.9, { type: 'sine', gain: 0.09, attack: 0.02 });
            audio.tone(783.99, 0.9, { type: 'sine', gain: 0.05, attack: 0.02 });
            addPulse(rMax * 0.85, ringR * 1.08, accent, 0.8, 3);
            burstAtBubble(api.reducedMotion ? 5 : 12);
            if (roundsDone >= TOTAL_ROUNDS) {
              finishSession();
              break;
            }
          }
          phase = (phase + 1) % 3;
          phaseSound(phase);
          const rb = bubbleRadius(t);
          addPulse(rb * 0.95, rb * 1.32, accent, 0.65, 2.5);
          updateScore();
        }
        if (state === 'running') {
          const before = phase === 0 ? 0 : phase === 1 ? PHASE_DUR[0] : PHASE_DUR[0] + PHASE_DUR[1];
          const within = (before + phaseT) / ROUND_DUR;
          api.setProgress(clamp((roundsDone + within) / TOTAL_ROUNDS, 0, 1));
        }
      } else if (state === 'done') {
        doneT += dt;
      }

      // ---- background ----
      const bg = ctx.createLinearGradient(0, 0, w * 0.3, h);
      if (pal.dark) {
        bg.addColorStop(0, '#061a20');
        bg.addColorStop(0.55, '#0a252b');
        bg.addColorStop(1, '#07161f');
      } else {
        bg.addColorStop(0, '#eefbf3');
        bg.addColorStop(0.55, '#dff6ea');
        bg.addColorStop(1, '#d2f0ea');
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // ambient drifting aura
      ctx.save();
      if (pal.dark) ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const ox = w * (0.22 + 0.28 * i) + Math.sin(t * 0.13 + i * 2.1) * w * 0.07;
        const oy = h * (0.28 + 0.22 * i) + Math.cos(t * 0.11 + i * 1.3) * h * 0.08;
        const orad = Math.max(w, h) * (0.32 + i * 0.05);
        const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, orad);
        og.addColorStop(0, hexToRgba(i === 1 ? '#64d2ff' : accent, pal.dark ? 0.1 : 0.14));
        og.addColorStop(1, hexToRgba(accent, 0));
        ctx.fillStyle = og;
        ctx.fillRect(ox - orad, oy - orad, orad * 2, orad * 2);
      }
      ctx.restore();

      // floating motes
      ctx.save();
      const exhaling = state === 'running' && phase === 2;
      for (const m of motes) {
        m.y -= m.sp * dt * (exhaling ? 1.9 : 1);
        m.x += Math.sin(t * m.drift + m.ph) * 10 * dt;
        if (m.y < -6) {
          m.y = h + 6;
          m.x = rand(0, w);
        }
        const tw = 0.5 + 0.5 * Math.sin(t * 1.4 + m.ph);
        ctx.fillStyle = pal.dark ? `rgba(190,245,220,${0.1 + 0.3 * tw})` : `rgba(34,140,100,${0.08 + 0.2 * tw})`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // ---- bubble ----
      const r = bubbleRadius(t);
      const ringRNow = ringR + Math.sin(t * 1.1) * 1.5;

      // outer glow
      const glowR = r * (1.6 + 0.08 * Math.sin(t * 1.8));
      const glow = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, glowR);
      glow.addColorStop(0, hexToRgba(accent, pal.dark ? 0.3 : 0.24));
      glow.addColorStop(1, hexToRgba(accent, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowR, 0, TAU);
      ctx.fill();

      // body
      const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.08, cx, cy, r);
      if (pal.dark) {
        body.addColorStop(0, 'rgba(190,255,220,0.3)');
        body.addColorStop(0.38, hexToRgba(accent, 0.2));
        body.addColorStop(0.82, 'rgba(12,52,62,0.6)');
        body.addColorStop(1, hexToRgba(accent, 0.62));
      } else {
        body.addColorStop(0, 'rgba(255,255,255,0.88)');
        body.addColorStop(0.4, hexToRgba(accent, 0.28));
        body.addColorStop(0.85, 'rgba(182,240,208,0.6)');
        body.addColorStop(1, hexToRgba(accent, 0.62));
      }
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fill();

      // rim + specular
      const rimW = clamp(r * 0.026, 1.6, 3.2);
      ctx.strokeStyle = pal.dark ? 'rgba(184,255,214,0.55)' : hexToRgba(accent, 0.8);
      ctx.lineWidth = rimW;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, r - rimW * 0.5), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = pal.dark ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.36, cy - r * 0.44, r * 0.2, r * 0.1, -0.65, 0, TAU);
      ctx.fill();

      // pulses
      for (let i = pulses.length - 1; i >= 0; i--) {
        const pu = pulses[i];
        pu.age += dt;
        if (pu.age >= pu.life) {
          pulses.splice(i, 1);
          continue;
        }
        const k = pu.age / pu.life;
        const rr = lerp(pu.r0, pu.r1, easeOutCubic(k));
        ctx.strokeStyle = hexToRgba(pu.color, (1 - k) * 0.55);
        ctx.lineWidth = pu.width * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.stroke();
      }

      // ---- progress ring ----
      const trackW = clamp(unit * 0.013, 4, 7);
      ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.12)' : 'rgba(24,84,64,0.15)';
      ctx.lineWidth = trackW;
      ctx.beginPath();
      ctx.arc(cx, cy, ringRNow, 0, TAU);
      ctx.stroke();

      let frac = -1;
      if (state === 'running') frac = clamp(phaseT / PHASE_DUR[phase], 0, 1);
      else if (state === 'done') frac = 1;
      if (frac > 0.001) {
        const a0 = -Math.PI / 2;
        const a1 = a0 + TAU * frac;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.strokeStyle = hexToRgba(accent, pal.dark ? 0.26 : 0.24);
        ctx.lineWidth = clamp(unit * 0.034, 10, 18);
        ctx.beginPath();
        ctx.arc(cx, cy, ringRNow, a0, a1);
        ctx.stroke();
        ctx.strokeStyle = accent;
        ctx.lineWidth = clamp(unit * 0.014, 4.5, 7.2);
        ctx.beginPath();
        ctx.arc(cx, cy, ringRNow, a0, a1);
        ctx.stroke();
        if (state === 'running') {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a1) * ringRNow, cy + Math.sin(a1) * ringRNow, clamp(unit * 0.0145, 4, 6.8), 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      // ---- canvas text ----
      const labelFs = clamp(unit * 0.046, 14, 24);
      const numFs = clamp(unit * 0.098, 26, 48);
      const smallFs = clamp(unit * 0.037, 11.5, 15);
      const font = (fs: number, weight = 600) => `${weight} ${fs}px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif`;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const topLabel =
        state === 'idle' ? '4-7-8 BREATHING' : state === 'done' ? 'SESSION COMPLETE' : `ROUND ${Math.min(TOTAL_ROUNDS, roundsDone + 1)} OF ${TOTAL_ROUNDS}`;
      ctx.font = font(smallFs, 700);
      ctx.fillStyle = pal.muted;
      ctx.fillText(topLabel, cx, cy - ringRNow - clamp(unit * 0.05, 13, 20));

      if (state === 'idle') {
        ctx.font = font(labelFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText('Tap to begin', cx, cy - labelFs * 0.42);
        ctx.font = font(smallFs, 600);
        ctx.fillStyle = pal.muted;
        ctx.fillText('4 in · 7 hold · 8 out', cx, cy + labelFs * 0.66);
      } else if (state === 'running') {
        const remain = Math.max(0, PHASE_DUR[phase] - phaseT);
        const secs = Math.max(1, Math.ceil(remain - 0.0001));
        ctx.font = font(labelFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(PHASE_LABEL[phase], cx, cy - numFs * 0.5);
        ctx.font = font(numFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(`${secs}`, cx, cy + numFs * 0.44);
      } else {
        ctx.font = font(labelFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText('Well done', cx, cy - labelFs * 0.42);
        ctx.font = font(smallFs, 600);
        ctx.fillStyle = pal.muted;
        ctx.fillText('Tap to breathe again', cx, cy + labelFs * 0.66);
      }

      // round dots
      const dotR = clamp(unit * 0.0135, 4.2, 6.6);
      const dotGap = dotR * 3.7;
      const dotY = cy + ringRNow + clamp(unit * 0.062, 19, 28);
      for (let i = 0; i < TOTAL_ROUNDS; i++) {
        const dx = cx + (i - (TOTAL_ROUNDS - 1) / 2) * dotGap;
        const doneDot = i < roundsDone || state === 'done';
        const activeDot = state === 'running' && i === roundsDone;
        if (doneDot) {
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(dx, dotY, dotR, 0, TAU);
          ctx.fill();
        } else if (activeDot) {
          const pr = dotR * (1 + 0.18 * Math.sin(t * 4));
          ctx.fillStyle = hexToRgba(accent, 0.55);
          ctx.beginPath();
          ctx.arc(dx, dotY, dotR * 0.55, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(dx, dotY, pr, 0, TAU);
          ctx.stroke();
        } else {
          ctx.strokeStyle = pal.dark ? 'rgba(255,255,255,0.32)' : 'rgba(20,70,55,0.32)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(dx, dotY, dotR, 0, TAU);
          ctx.stroke();
        }
      }
      ctx.restore();

      // particles
      parts.update(dt);
      ctx.save();
      parts.draw(ctx);
      ctx.restore();
    });

    updateScore();
    api.setProgress(null);
    api.hint('Tap the bubble to start a 3-round 4-7-8 breathing session');
    return {
      destroy() {
        pulses = [];
        motes = [];
        parts.clear();
      },
    };
  },
};

export default game;

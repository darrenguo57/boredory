export interface PtrState {
  id: number;
  x: number;
  y: number;
  px: number;
  py: number;
  /** position where the pointer went down */
  startX: number;
  startY: number;
  down: boolean;
  startT: number;
  moved: boolean;
  type: string;
}

export type PtrHandler = (p: PtrState, ev: PointerEvent) => void;

/** Unified mouse / touch / pen input with multi-pointer support, in canvas-local CSS pixels. */
export class Pointer {
  readonly states = new Map<number, PtrState>();
  onDown?: PtrHandler;
  onMove?: PtrHandler;
  onUp?: PtrHandler;
  onHover?: (x: number, y: number) => void;
  onWheel?: (dy: number, x: number, y: number) => void;
  /** last known cursor position (hover included) */
  hoverX = 0;
  hoverY = 0;

  private el: HTMLElement;
  private onDownB = (e: PointerEvent) => this.handleDown(e);
  private onMoveB = (e: PointerEvent) => this.handleMove(e);
  private onUpB = (e: PointerEvent) => this.handleUp(e);
  private onCancelB = (e: PointerEvent) => this.handleCancel(e);
  private onWheelB = (e: WheelEvent) => {
    e.preventDefault();
    if (this.onWheel) this.onWheel(e.deltaY, this.hoverX, this.hoverY);
  };
  private onLeaveB = () => {
    /* keep hover position */
  };

  constructor(el: HTMLElement) {
    this.el = el;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', this.onDownB);
    el.addEventListener('pointermove', this.onMoveB);
    el.addEventListener('pointerleave', this.onLeaveB);
    window.addEventListener('pointerup', this.onUpB);
    window.addEventListener('pointercancel', this.onCancelB);
    el.addEventListener('wheel', this.onWheelB, { passive: false });
  }

  destroy() {
    this.el.removeEventListener('pointerdown', this.onDownB);
    this.el.removeEventListener('pointermove', this.onMoveB);
    this.el.removeEventListener('pointerleave', this.onLeaveB);
    window.removeEventListener('pointerup', this.onUpB);
    window.removeEventListener('pointercancel', this.onCancelB);
    this.el.removeEventListener('wheel', this.onWheelB);
    this.states.clear();
  }

  private local(e: PointerEvent) {
    const r = this.el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private handleDown(e: PointerEvent) {
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    const { x, y } = this.local(e);
    this.hoverX = x;
    this.hoverY = y;
    const p: PtrState = {
      id: e.pointerId,
      x,
      y,
      px: x,
      py: y,
      startX: x,
      startY: y,
      down: true,
      startT: performance.now(),
      moved: false,
      type: e.pointerType,
    };
    this.states.set(e.pointerId, p);
    try {
      this.el.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
    this.onDown?.(p, e);
  }

  private handleMove(e: PointerEvent) {
    const { x, y } = this.local(e);
    this.hoverX = x;
    this.hoverY = y;
    const p = this.states.get(e.pointerId);
    if (p) {
      p.px = p.x;
      p.py = p.y;
      p.x = x;
      p.y = y;
      if (Math.hypot(x - p.startX, y - p.startY) > 6) p.moved = true;
      this.onMove?.(p, e);
    } else {
      this.onHover?.(x, y);
    }
  }

  private handleUp(e: PointerEvent) {
    const p = this.states.get(e.pointerId);
    if (!p) return;
    const { x, y } = this.local(e);
    p.px = p.x;
    p.py = p.y;
    p.x = x;
    p.y = y;
    p.down = false;
    this.onUp?.(p, e);
    this.states.delete(e.pointerId);
  }

  private handleCancel(e: PointerEvent) {
    const p = this.states.get(e.pointerId);
    if (!p) return;
    p.down = false;
    this.onUp?.(p, e);
    this.states.delete(e.pointerId);
  }

  /** true while at least one pointer is down */
  get isDown(): boolean {
    for (const p of this.states.values()) if (p.down) return true;
    return false;
  }
}

/** Keyboard state helper with one-shot presses. */
export class Keys {
  private downSet = new Set<string>();
  private pressedSet = new Set<string>();
  private kd = (e: KeyboardEvent) => this.handleDown(e);
  private ku = (e: KeyboardEvent) => this.handleUp(e);
  private blur = () => {
    this.downSet.clear();
    this.pressedSet.clear();
  };

  constructor() {
    window.addEventListener('keydown', this.kd);
    window.addEventListener('keyup', this.ku);
    window.addEventListener('blur', this.blur);
  }

  destroy() {
    window.removeEventListener('keydown', this.kd);
    window.removeEventListener('keyup', this.ku);
    window.removeEventListener('blur', this.blur);
  }

  private isTyping(e: KeyboardEvent) {
    const t = e.target as HTMLElement | null;
    return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
  }

  private handleDown(e: KeyboardEvent) {
    if (this.isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (PREVENT.has(e.code)) e.preventDefault();
    if (!e.repeat) this.pressedSet.add(e.code);
    this.downSet.add(e.code);
  }

  private handleUp(e: KeyboardEvent) {
    this.downSet.delete(e.code);
  }

  isDown(...codes: string[]): boolean {
    return codes.some((c) => this.downSet.has(c));
  }

  /** one-shot press: returns true once and clears it */
  consume(...codes: string[]): boolean {
    for (const c of codes) {
      if (this.pressedSet.has(c)) {
        this.pressedSet.delete(c);
        return true;
      }
    }
    return false;
  }

  clearPressed() {
    this.pressedSet.clear();
  }

  get left() {
    return this.isDown('ArrowLeft', 'KeyA');
  }
  get right() {
    return this.isDown('ArrowRight', 'KeyD');
  }
  get up() {
    return this.isDown('ArrowUp', 'KeyW');
  }
  get down() {
    return this.isDown('ArrowDown', 'KeyS');
  }
}

const PREVENT = new Set([
  'Space',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

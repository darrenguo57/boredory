const PREFIX = 'boredory:';

export class Store {
  private mem = new Map<string, unknown>();

  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return this.mem.has(key) ? (this.mem.get(key) as T) : fallback;
      return JSON.parse(raw) as T;
    } catch {
      return this.mem.has(key) ? (this.mem.get(key) as T) : fallback;
    }
  }

  set<T>(key: string, value: T): void {
    this.mem.set(key, value);
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      /* private mode / quota — memory fallback still works */
    }
  }

  /** read a number and write max(old, value) back */
  best(key: string, value: number): number {
    const prev = this.get<number>(key, 0);
    if (value > prev) {
      this.set(key, value);
      return value;
    }
    return prev;
  }

  remove(key: string): void {
    this.mem.delete(key);
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      /* ignore */
    }
  }
}

export const store = new Store();

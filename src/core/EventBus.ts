/** Mapa tipado de eventos. Novos sistemas estendem esta interface. */
export interface GameEvents {
  'renderer:resize': { width: number; height: number };
  'time:changed': { timeOfDay: number; sunElevation: number };
  'player:damaged': { amount: number; type: 'blunt' | 'slash' | 'pierce' | 'arcane' };
  'world:chunkLoaded': { cx: number; cz: number };
  'world:chunkUnloaded': { cx: number; cz: number };
}

type Handler<T> = (payload: T) => void;

export class EventBus<E extends object> {
  private handlers = new Map<keyof E, Set<Handler<any>>>();

  on<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(event);
    if (!set) { set = new Set(); this.handlers.set(event, set); }
    set.add(handler);
    return () => this.off(event, handler);
  }

  once<K extends keyof E>(event: K, handler: Handler<E[K]>): () => void {
    const off = this.on(event, (p) => { off(); handler(p); });
    return off;
  }

  off<K extends keyof E>(event: K, handler: Handler<E[K]>): void {
    this.handlers.get(event)?.delete(handler);
  }

  emit<K extends keyof E>(event: K, payload: E[K]): void {
    this.handlers.get(event)?.forEach((h) => h(payload));
  }

  clear(): void { this.handlers.clear(); }
}

export const bus = new EventBus<GameEvents>();
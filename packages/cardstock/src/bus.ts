/**
 * Kernel event bus — the runtime for the spec in `events.ts` (P1). Local-only, synchronous dispatch;
 * the bus has NO network transport of its own (all events fire on Sovereign hardware). Payloads carry
 * ids + cleared metadata only, never plaintext — that invariant is the caller's to uphold; the bus is
 * a pure typed emitter.
 */
import type { CardstockEventMap, CardstockEventName } from './events.js';

export type CardstockHandler<K extends CardstockEventName> = (payload: CardstockEventMap[K]) => void;

export interface CardstockBus {
  /** Subscribe; returns an unsubscribe fn. */
  on<K extends CardstockEventName>(name: K, handler: CardstockHandler<K>): () => void;
  off<K extends CardstockEventName>(name: K, handler: CardstockHandler<K>): void;
  emit<K extends CardstockEventName>(name: K, payload: CardstockEventMap[K]): void;
}

export function createBus(): CardstockBus {
  const handlers = new Map<CardstockEventName, Set<(payload: unknown) => void>>();

  const off: CardstockBus['off'] = (name, handler) => {
    handlers.get(name)?.delete(handler as (payload: unknown) => void);
  };

  const on: CardstockBus['on'] = (name, handler) => {
    let set = handlers.get(name);
    if (!set) {
      set = new Set();
      handlers.set(name, set);
    }
    set.add(handler as (payload: unknown) => void);
    return () => off(name, handler);
  };

  const emit: CardstockBus['emit'] = (name, payload) => {
    const set = handlers.get(name);
    if (!set) return;
    // Snapshot so a handler that (un)subscribes during dispatch doesn't mutate the live set.
    for (const handler of [...set]) handler(payload);
  };

  return { on, off, emit };
}

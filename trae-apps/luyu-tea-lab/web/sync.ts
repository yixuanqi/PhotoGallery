import type { Tasting, TastingInput } from '../shared/tasting.js';

export type State = { revision: number; sessionId: string; latestTasting?: Tasting | null };
export type SaveRequest = { expectedRevision: number; sessionId: string; tasting: TastingInput };
export type Phase = 'connecting' | 'connected' | 'saving' | 'saved' | 'retry' | 'login' |
  'offline' | 'conflict' | 'unbound' | 'invalid';
export type View = { phase: Phase; last: Tasting | null };
export type Port = { read(): Promise<State>; write(request: SaveRequest): Promise<State> };

export function unauthorized(error: unknown) {
  return !!error && typeof error === 'object' && 'status' in error && error.status === 401;
}

// Only the last successful server response is a receipt. Never show a local
// pour as synced. A retry stays pinned to its original account and revision.
export class TastingSync {
  private state: State | null = null;
  private queue: TastingInput[] = [];
  private running = false;
  private generation = 0;
  private closed = false;
  private phase: Phase = 'connecting';

  constructor(private io: Port, private draw: (view: View) => void,
              private onIdentityChange: () => void = () => {}) {}

  private show(phase: Phase) {
    this.phase = phase;
    if (!this.closed) this.draw({ phase, last: this.state?.latestTasting ?? null });
  }

  dispose() {
    this.closed = true;
    this.generation++;
    this.state = null;
    this.queue = [];
  }

  private clear() {
    const owned = this.state !== null;
    this.generation++;
    this.queue = [];
    this.state = null;
    this.running = false;
    if (owned) this.onIdentityChange();
  }

  disconnected(error: unknown) {
    if (this.closed) return;
    if (unauthorized(error)) {
      this.clear();
      this.show('login');
    } else this.show(this.queue.length ? 'retry' : 'offline');
  }

  accept(data: State) {
    if (this.closed) return;
    if (this.state && this.state.sessionId !== data.sessionId) this.clear();
    if (this.state && this.state.revision > data.revision) return;
    // Pending events must keep the original base until read-after-write
    // reconciliation. This also handles an early MCP notification.
    if (this.queue.length) return;
    this.state = data;
    this.show('connected');
  }

  async refresh() {
    if (this.running || this.closed) return;
    if (this.queue.length) return this.flush(true);
    const generation = ++this.generation;
    try {
      const state = await this.io.read();
      if (this.generation === generation) this.accept(state);
    } catch (error) {
      if (this.generation === generation) this.disconnected(error);
    }
  }

  async record(tasting: TastingInput) {
    if (this.closed) return;
    if (!this.state) {
      // There is no trusted owner for this pour. Do not send it after a login.
      this.show(this.phase === 'login' ? 'login' : 'unbound');
      return;
    }
    if (this.state.latestTasting?.eventId === tasting.eventId ||
        this.queue.some(t => t.eventId === tasting.eventId)) return;
    this.queue.push(tasting);
    // Keep in-flight request and newest pour if the session stays disconnected.
    if (this.queue.length > 2) this.queue.splice(1, this.queue.length - 2);
    return this.flush(this.phase === 'retry' || this.phase === 'offline');
  }

  private async flush(reconcile: boolean) {
    if (this.running || this.closed || !this.state) return;
    this.running = true;
    const generation = ++this.generation;
    try {
      while (this.queue.length && this.state) {
        const tasting = this.queue[0];
        const { sessionId, revision: expectedRevision } = this.state;
        this.show('saving');
        let next: State;
        if (reconcile) {
          next = await this.io.read();
        } else {
          try {
            next = await this.io.write({ sessionId, expectedRevision, tasting });
          } catch (error) {
            if (unauthorized(error)) throw error;
            if (this.generation !== generation) return;
            // Response may have been lost after the database committed.
            next = await this.io.read();
          }
        }
        if (this.generation !== generation) return;
        if (next.sessionId !== sessionId) {
          this.clear();
          this.accept(next);
          return;
        }
        if (next.latestTasting?.eventId === tasting.eventId && next.revision > expectedRevision) {
          this.state = next;
          this.queue.shift();
          reconcile = false;
          continue;
        }
        if (next.revision > expectedRevision) {
          this.queue = [];
          this.state = next;
          this.show('conflict');
          return;
        }
        if (reconcile && next.revision === expectedRevision) {
          reconcile = false;
          continue;
        }
        this.show('retry');
        return;
      }
      this.show('saved');
    } catch (error) {
      if (this.generation === generation) this.disconnected(error);
    } finally {
      if (this.generation === generation) this.running = false;
    }
  }
}

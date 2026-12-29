/* What sounds beside something else with a clock of its own. The metronome, a rhythm and a piece each have their own speed: when two of them are heard together, each goes on at the speed it was given, and a change of one does not
   move the other. They only begin at the same moment, and end together. */
export interface Beside {
  /** Makes the first sounds, so that it can begin exactly when it is told to. */
  warmUp(): Promise<unknown>;
  /** Begins at a moment on the clock of the sound. */
  begin(at: number): void;
  end(): void;
  /** The next moment at which something can join in: where a bar or a cycle begins. */
  nextBar(): number;
  readonly on: { readonly value: boolean };
}
/** The companions of one leader. They begin with its first note; one that is added while it plays comes in where its next bar begins. */
export class Company {
  private own = new Map<string, Beside>(); private lead: Pick<Beside, 'nextBar' | 'on'>;
  constructor(lead: Pick<Beside, 'nextBar' | 'on'>) { this.lead = lead; }
  get size(): number { return this.own.size; }
  put(name: string, b: Beside | null): void {
    const was = this.own.get(name); if ((was || null) === b) return; was?.end(); if (!b) { this.own.delete(name); return; } this.own.set(name, b);
    if (this.lead.on.value) b.warmUp().then(() => { if (this.own.get(name) === b && this.lead.on.value) b.begin(this.lead.nextBar()); });
  }
  warmUp(): Promise<unknown> { return Promise.all([...this.own.values()].map((b) => b.warmUp())); }
  begin(at: number): void { for (const b of this.own.values()) b.begin(at); }
  end(): void { for (const b of this.own.values()) b.end(); }
}

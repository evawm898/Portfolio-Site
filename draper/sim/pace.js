/* draper/sim/pace.js — how many iterations a frame has time for. Pure: no DOM, no clock of its own.

   Heavy cloth is solved well enough by ten. Light cloth that hardly stretches, silk and chiffon, is not: with ten it falls in
   slow motion and goes on creeping for over half a minute, with forty it falls as it should and hangs still after nine
   seconds. Cloth sliding on the body wants at least fifteen. Where the cloth comes to rest is the same either way (cpu.js).
   Four times as many cost at most twice the frame, so small cloth gets them and large cloth gives them up. */
export const PACE = { least: 10, start: 20, most: 40, step: 5, aim: 13 };      // aim: milliseconds to solve a frame, which leaves time to draw it at 60 a second

export class Pace {
  constructor() { this.iterations = PACE.start; this.ms = 0; this.seen = 0; }
  /* told how long the last frame took to solve, answers with the iterations for the next one */
  after(ms) {
    this.ms += (ms - this.ms) / Math.min(8, ++this.seen); if (this.seen < 8) return this.iterations;
    const to = this.ms > PACE.aim ? this.iterations - PACE.step : this.ms < 0.7 * PACE.aim ? this.iterations + PACE.step : this.iterations, next = Math.min(PACE.most, Math.max(PACE.least, to));
    if (next !== this.iterations) { this.iterations = next; this.seen = 0; this.ms = 0; } return this.iterations;
  }
}

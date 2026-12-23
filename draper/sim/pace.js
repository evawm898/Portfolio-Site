/* draper/sim/pace.js — how many iterations a frame has time for. Pure: no DOM, no clock of its own.

   Eight keep every cloth where it belongs: the lightest stays on the body and hangs in the folds it should (tools/draper/SIM-PLAN.md).
   What more of them buy is calm. Silk and chiffon go on trembling for a while at eight and hang still within seconds at
   twenty. Four times as many cost at most twice the frame, so small cloth gets them and large cloth gives them up. */
export const PACE = { least: 8, start: 20, most: 40, step: 4, aim: 13 };       // aim: milliseconds to solve a frame, which leaves time to draw it at 60 a second

export class Pace {
  constructor() { this.iterations = PACE.start; this.ms = 0; this.seen = 0; }
  /* told how long the last frame took to solve, answers with the iterations for the next one */
  after(ms) {
    this.ms += (ms - this.ms) / Math.min(8, ++this.seen); if (this.seen < 8) return this.iterations;
    const to = this.ms > PACE.aim ? this.iterations - PACE.step : this.ms < 0.7 * PACE.aim ? this.iterations + PACE.step : this.iterations, next = Math.min(PACE.most, Math.max(PACE.least, to));
    if (next !== this.iterations) { this.iterations = next; this.seen = 0; this.ms = 0; } return this.iterations;
  }
}

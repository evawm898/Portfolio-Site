/* draper/sim/pace.js — how many iterations a frame has time for. Pure: no DOM, no clock of its own.

   Eight are enough to keep the lightest cloth on the body, in the folds it should hang in (tools/draper/SIM-PLAN.md). What more
   of them buy is calm. Silk and chiffon go on creeping at eight, take ten seconds or more to come to rest at twenty and five
   at forty. Forty cost two to three times as much as eight, so small cloth gets them and large cloth gives them up. Cloth that
   hardly moves looks the same at thirty pictures a second as at sixty, so it gets twice the time, just when that lets it rest. */
export const PACE = { least: 8, start: 20, most: 40, step: 4, aim: 13, calm: 0.05 };      // aim: milliseconds to solve a frame, which leaves time to draw it at 60 a second; calm: metres a second

export class Pace {
  constructor() { this.iterations = PACE.start; this.ms = 0; this.seen = 0; }
  /* told how long the last frame took to solve and how fast the fastest point is, answers with the iterations for the next one */
  after(ms, speed = Infinity) {
    this.ms += (ms - this.ms) / Math.min(8, ++this.seen); if (this.seen < 8) return this.iterations;
    const aim = speed < PACE.calm ? 2 * PACE.aim : PACE.aim, to = this.ms > aim ? this.iterations - PACE.step : this.ms < 0.7 * aim ? this.iterations + PACE.step : this.iterations, next = Math.min(PACE.most, Math.max(PACE.least, to));
    if (next !== this.iterations) { this.iterations = next; this.seen = 0; this.ms = 0; } return this.iterations;
  }
}

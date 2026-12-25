/* draper/panels.js — the panels beyond the first six. Each module gives { id, title, panel(ctx) }: panel returns the nodes of
   the tab, and ctx is the page's own tools (draper.js, `ctx`): S (state), h, button, field, pick, act(step), attempt(fn),
   status(text), panel() to draw again, give(data, name, type), copy(text, say), local, view(), store(), open(project). */
import claude from './page-claude.js';
import reviewPanel from './page-review.js';
import blocks from './page-blocks.js';
import sew from './page-sew.js';
import fit from './page-fit.js';
import trace from './page-trace.js';
import layout from './page-layout.js';
export const EXTRA = [reviewPanel, claude, blocks, sew, fit, trace, layout];
import toile from './page-toile.js'; EXTRA.push(toile);
import body from './page-body.js'; EXTRA.push(body);
import fabric from './page-capture.js'; EXTRA.push(fabric);
import fromReference from './page-new.js'; EXTRA.push(fromReference);
import drape from './page-drape.js'; EXTRA.push(drape);

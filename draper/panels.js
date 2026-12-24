/* draper/panels.js — the panels beyond the first six. Each module gives { id, title, panel(ctx) }: panel returns the nodes of
   the tab, and ctx is the page's own tools (draper.js, `ctx`): S (state), h, button, field, pick, act(step), attempt(fn),
   status(text), panel() to draw again, give(data, name, type), copy(text, say), local, view(), store(), open(project). */
import claude from './page-claude.js';
export const EXTRA = [claude];

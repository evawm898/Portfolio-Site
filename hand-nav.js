/* hand-nav.js — the history bookkeeping behind /hand's up links (pure; no DOM).

   /hand is one document with hash routes. Each history entry this document makes is tagged with its index in
   `history.state` ({ handNav: i, doc }), and the hashes of the entries are kept in a STACK (sessionStorage, per
   document load). With that, an up link can do what the browser's back button would have done when that is where it
   is going:

     upStep(stack, i, target)   the parent is an EARLIER entry of the stack → { go: j - i } (history.go, so the in-app
                                back and the browser back agree and history does not grow); otherwise → { replace }
                                (a deep link or a launch from the icon: the current entry becomes the parent, so
                                browser back never returns to the page that was left).
     recordEntry(nav, hash, kind, at)   the stack after a navigation: 'push' (a link was followed: everything after
                                the current entry is dropped), 'replace' (our own replace), 'pop' (back / forward /
                                history.go: the entry's own index from history.state).

   docs/hand-navigation.md is the plan; tools/verify-hand.mjs S34 checks both functions. */

export const HOME = '#/';

/* A hash as the router reads it: '' and '#' are home. */
export function normHash(h) {
  const s = String(h || '');
  return s === '' || s === '#' ? HOME : s;
}

export function upStep(stack, i, target) {
  const t = normHash(target);
  for (let j = Math.min(i, stack.length) - 1; j >= 0; j--) {
    if (typeof stack[j] === 'string' && normHash(stack[j]) === t) return { go: j - i };
  }
  return { replace: t };
}

export function recordEntry(nav, hash, kind, at) {
  const h = normHash(hash);
  const stack = Array.isArray(nav && nav.stack) ? nav.stack.slice() : [];
  let i = nav && Number.isInteger(nav.i) ? nav.i : -1;
  if (kind === 'pop' && Number.isInteger(at) && at >= 0) { i = at; stack[i] = h; }
  else if (kind === 'replace' && i >= 0) stack[i] = h;
  else { stack.length = i + 1; stack.push(h); i = stack.length - 1; }
  return { stack, i };
}

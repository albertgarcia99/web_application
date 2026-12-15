// Soft "reveal on scroll" for the new website: as the visitor scrolls, things
// slide into place while they fade in. Titles and kickers come from the left,
// texts rise from below, and cards and photos come in from the sides, one from
// the left and the next from the right. Visual only: no element changes size or
// place in the layout, and once an element has appeared every class and style
// added here is removed, so it behaves exactly as before.
//
// Works for the page itself and for the home design inside its iframe: the
// iframe has no scroll of its own, so positions are measured against the
// parent window. Nothing happens when the visitor asks for reduced motion.

const HIDDEN = 'agc-rv';
const SIDE = 'agc-rv-side';
const RIGHT = 'agc-rv-right';
const SHOWN = 'agc-rv-in';
const DONE = 'agcRv';

const DURATION = 900;
const STEP = 80;
const MAX_STEPS = 6;

export const REVEAL_CSS = `
.${HIDDEN}{opacity:0;translate:0 40px}
.${HIDDEN}.${SIDE}{translate:-64px 0}
.${HIDDEN}.${RIGHT}{translate:64px 0}
.${HIDDEN}.${SHOWN}{opacity:1;translate:0 0;transition:opacity ${DURATION}ms ease,translate ${DURATION}ms cubic-bezier(.16,.84,.3,1)}
.agc-rv-root{overflow-x:clip}
@media (prefers-reduced-motion: reduce){.${HIDDEN}{opacity:1;translate:none}}
`;

/** Delay for the n-th element that appears in the same moment (a gentle cascade). */
export function staggerDelay(index) {
  return Math.min(Math.max(index, 0), MAX_STEPS) * STEP;
}

/** True when an element (top/bottom in window pixels) has entered the window. */
export function hasEntered(top, bottom, windowHeight) {
  return top < windowHeight * 0.92 && bottom > 0;
}

/** Odd-placed among its siblings comes from the right (left, right, left…). */
export function fromRight(el) {
  const siblings = el.parentElement ? Array.from(el.parentElement.children) : [el];
  return siblings.indexOf(el) % 2 === 1;
}

function addStyle(doc) {
  if (doc.getElementById('agc-reveal-style')) return;
  const style = doc.createElement('style');
  style.id = 'agc-reveal-style';
  style.textContent = REVEAL_CSS;
  doc.head.appendChild(style);
}

/**
 * Starts the reveal for `root`.
 * - doc: the document that holds the elements (the page, or the iframe's)
 * - win: the window that scrolls (always the page window)
 * - frame: the iframe element when the elements live inside it
 * - selector: what appears; only the outermost match of a group is used
 * - sideSelector: matches that slide in from the left
 * - pairSelector: matches that alternate: left, right, left… by their order
 * - exclude: elements inside these are left alone (forms, dialogs…)
 * Returns a function that stops it and shows everything still hidden.
 */
export function startReveal({ doc, win, frame = null, root, selector, sideSelector = '', pairSelector = '', exclude = '' }) {
  if (!doc || !win || !root || !doc.head) return () => {};
  if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return () => {};
  addStyle(doc);
  // Things sliding in from the sides must not widen the page on phones.
  root.classList.add('agc-rv-root');

  const pending = new Set();
  const timers = new Set();
  let frameId = 0;
  let stopped = false;

  const finish = (el) => {
    el.classList.remove(HIDDEN, SIDE, RIGHT, SHOWN);
    el.style.removeProperty('transition-delay');
  };

  const show = (el, index) => {
    pending.delete(el);
    const delay = staggerDelay(index);
    el.style.setProperty('transition-delay', `${delay}ms`);
    el.classList.add(SHOWN);
    const timer = win.setTimeout(() => {
      timers.delete(timer);
      finish(el);
    }, DURATION + delay + 120);
    timers.add(timer);
  };

  const check = () => {
    frameId = 0;
    if (stopped) return;
    const offset = frame ? frame.getBoundingClientRect().top : 0;
    const height = win.innerHeight;
    // At the very bottom nothing can scroll further up: show what is left.
    const page = win.document.documentElement;
    const atBottom = win.scrollY + height >= page.scrollHeight - 2;
    let index = 0;
    for (const el of pending) {
      if (!el.isConnected) {
        pending.delete(el);
        continue;
      }
      const rect = el.getBoundingClientRect();
      const top = rect.top + offset;
      const bottom = rect.bottom + offset;
      if (bottom <= 0) {
        // Already scrolled past (jump to an anchor): show it without a show.
        pending.delete(el);
        finish(el);
      } else if (hasEntered(top, bottom, height) || (atBottom && top < height)) {
        show(el, index);
        index += 1;
      }
    }
  };

  const schedule = () => {
    if (!frameId && !stopped) frameId = win.requestAnimationFrame(check);
  };

  const scan = () => {
    if (stopped) return;
    const matches = Array.from(root.querySelectorAll(selector));
    const chosen = new Set(matches);
    for (const el of matches) {
      if (el.dataset[DONE]) continue;
      if (exclude && el.closest(exclude)) continue;
      // Only the outermost: a card fades in as one piece, not title by title.
      let parent = el.parentElement;
      let nested = false;
      while (parent && parent !== root) {
        if (chosen.has(parent)) {
          nested = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (nested) continue;
      el.dataset[DONE] = '1';
      el.classList.add(HIDDEN);
      if (sideSelector && el.matches(sideSelector)) el.classList.add(SIDE);
      else if (pairSelector && el.matches(pairSelector)) el.classList.add(fromRight(el) ? RIGHT : SIDE);
      pending.add(el);
    }
    schedule();
  };

  // Content that arrives later (prices, camps, reviews) joins in.
  const View = doc.defaultView;
  const observer = View?.MutationObserver ? new View.MutationObserver(() => scan()) : null;
  observer?.observe(root, { childList: true, subtree: true });

  win.addEventListener('scroll', schedule, { passive: true });
  win.addEventListener('resize', schedule);
  scan();

  return () => {
    stopped = true;
    observer?.disconnect();
    win.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', schedule);
    if (frameId) win.cancelAnimationFrame(frameId);
    timers.forEach((timer) => win.clearTimeout(timer));
    for (const el of pending) finish(el);
    pending.clear();
    root.querySelectorAll(`.${HIDDEN}`).forEach(finish);
  };
}

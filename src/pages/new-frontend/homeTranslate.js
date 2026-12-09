// Translates the home page design (an iframe of agc-v28.html) into the chosen
// language. The design is written in English; every text node and photo
// description found in HOME_STRINGS is swapped, and the English original is
// kept so switching back to English restores it. Texts that the design's own
// scripts change later (carousel, photo shapes) are caught by an observer.

import { UI_LANGUAGE_ORDER } from './uiStrings';
import { HOME_STRINGS } from './homeStrings';

const ATTRS = ['alt', 'aria-label', 'title', 'placeholder'];
const SUFFIX = ' — AGC Padel Academy';
const SKIP = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT']);

const collapse = (text) => text.replace(/\s+/g, ' ').trim();

/** The text in `code` for an English text of the design; unknown texts stay as they are. */
export function translateHomeText(english, code) {
  const index = UI_LANGUAGE_ORDER.indexOf(code);
  if (index < 0) return english;
  const row = HOME_STRINGS[english];
  if (row) return row[index];
  if (english.endsWith(SUFFIX)) {
    const head = HOME_STRINGS[english.slice(0, -SUFFIX.length)];
    if (head) return head[index] + SUFFIX;
  }
  return english;
}

/**
 * Next value for one piece of text. `record` is what we wrote last time
 * ({ en, out }) or undefined; a value that differs from what we wrote was set
 * by the design's own script and becomes the new English original.
 * Returns the new record; record.out is the value the text must show.
 */
export function nextText(record, current, code) {
  const en = record && current === record.out ? record.en : current;
  const key = collapse(en);
  if (!key) return { en, out: en };
  const translated = translateHomeText(key, code);
  if (translated === key) return { en, out: en };
  const lead = en.match(/^\s*/)[0];
  const trail = en.match(/\s*$/)[0];
  return { en, out: lead + translated + trail };
}

const state = new WeakMap();

function stateOf(doc) {
  let st = state.get(doc);
  if (!st) {
    st = { texts: new WeakMap(), attrs: new WeakMap(), code: 'EN', observer: null };
    state.set(doc, st);
  }
  return st;
}

/** Puts the whole design in `code` (EN restores the English originals). */
export function translateHome(doc, code) {
  const view = doc?.defaultView;
  if (!doc?.body || !view) return;
  const st = stateOf(doc);
  st.code = code;
  doc.documentElement.lang = String(code).toLowerCase();

  const walker = doc.createTreeWalker(doc.body, view.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement || SKIP.has(node.parentElement.tagName)) continue;
    const record = nextText(st.texts.get(node), node.nodeValue, code);
    st.texts.set(node, record);
    if (node.nodeValue !== record.out) node.nodeValue = record.out;
  }

  doc.body.querySelectorAll(ATTRS.map((name) => `[${name}]`).join(',')).forEach((el) => {
    let records = st.attrs.get(el);
    if (!records) {
      records = {};
      st.attrs.set(el, records);
    }
    for (const name of ATTRS) {
      const current = el.getAttribute(name);
      if (current === null) continue;
      const record = nextText(records[name], current, code);
      records[name] = record;
      if (current !== record.out) el.setAttribute(name, record.out);
    }
  });

  if (st.observer) st.observer.takeRecords();
}

/** Keeps texts that the design's scripts change later in the chosen language. */
export function watchHome(doc) {
  const view = doc?.defaultView;
  if (!doc?.body || !view?.MutationObserver) return;
  const st = stateOf(doc);
  if (st.observer) return;
  st.observer = new view.MutationObserver(() => {
    if (st.code !== 'EN') translateHome(doc, st.code);
  });
  st.observer.observe(doc.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

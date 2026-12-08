// Fills the Instagram and reviews blocks of the home prototype (agc-v28.html)
// with real data (spec: 016-home-instagram-reviews). DOM only: every text from
// the database goes in through textContent, never innerHTML.

const STYLE_ID = 'agc-home-fill';

const STYLE = [
  '#instagram .genz-ig-tile a{display:block;width:100%;height:100%}',
  '#instagram .genz-ig-row.agc-ig-empty{display:flex;justify-content:center}',
  '#instagram .genz-ig-row.agc-ig-empty .genz-ig-center{width:min(100%,520px)}',
  '#instagram .genz-ig-row.agc-ig-partial{grid-template-columns:repeat(var(--agc-ig-cols),minmax(0,1fr))}',
  '@media(max-width:800px){#instagram .genz-ig-row.agc-ig-partial .genz-ig-tile{display:block}}',
  '#reviews .agc-review-write{display:inline-block;margin-top:28px;padding:14px 30px;border-radius:100px;background:#22c55e;color:#0f1a16;font-size:12px;font-weight:800;letter-spacing:.08em;text-decoration:none}',
].join('\n');

const ensureStyle = (doc) => {
  if (!doc.head || doc.getElementById?.(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = STYLE;
  doc.head.appendChild(style);
};

const isSafeUrl = (value, host) =>
  typeof value === 'string' && (host ? host.test(value) : /^https:\/\/[^\s"'<>]+$/i.test(value));

const INSTAGRAM_LINK = /^https:\/\/(www\.)?instagram\.com\/[^\s"'<>]*$/i;

// With 4 posts the tiles go left to right. With fewer, the ones next to the
// Instagram link are filled first so the row stays balanced.
const FILL_ORDER_FULL = [0, 1, 2, 3];
const FILL_ORDER_PARTIAL = [1, 2, 0, 3];

/** Puts up to 4 posts in the tiles around the Instagram link and removes the empty tiles. */
export function fillInstagram(doc, posts) {
  const row = doc.querySelector('#instagram .genz-ig-row');
  if (!row) return 0;
  ensureStyle(doc);
  const safe = (Array.isArray(posts) ? posts : [])
    .filter((p) => p && isSafeUrl(p.image_url) && isSafeUrl(p.permalink, INSTAGRAM_LINK))
    .slice(0, 4);
  const order = safe.length === 4 ? FILL_ORDER_FULL : FILL_ORDER_PARTIAL;
  const used = new Set(order.slice(0, safe.length));

  const tiles = Array.from(doc.querySelectorAll('#instagram .genz-ig-tile[data-ig]'));
  tiles.forEach((tile) => {
    const slot = Number(tile.getAttribute('data-ig'));
    if (!used.has(slot)) {
      tile.remove();
      return;
    }
    const post = safe[order.indexOf(slot)];
    const img = tile.querySelector('img');
    if (!img) {
      tile.remove();
      return;
    }
    img.setAttribute('src', post.image_url);
    img.setAttribute('alt', 'AGC Padel Academy on Instagram');
    img.removeAttribute('data-slot');
    img.setAttribute('referrerpolicy', 'no-referrer');
    const link = doc.createElement('a');
    link.setAttribute('href', post.permalink);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('aria-label', 'AGC Padel Academy on Instagram');
    tile.replaceChild(link, img);
    link.appendChild(img);
  });

  row.classList.remove('agc-ig-empty', 'agc-ig-partial');
  if (safe.length === 0) {
    row.classList.add('agc-ig-empty');
  } else if (safe.length < 4) {
    row.classList.add('agc-ig-partial');
    row.style.setProperty('--agc-ig-cols', String(safe.length + 1));
  }
  return safe.length;
}

const REVIEW_MAX = 220;

const clip = (text) => {
  const clean = String(text ?? '').trim();
  return clean.length > REVIEW_MAX ? `${clean.slice(0, REVIEW_MAX - 1).trimEnd()}…` : clean;
};

const stars = (rating) => {
  const n = Math.min(5, Math.max(1, Math.round(Number(rating) || 0)));
  return '★'.repeat(n);
};

/**
 * Builds up to 3 review cards. With 0 reviews the grid stays empty and the
 * prototype's CSS (#reviews:has(.reviews-grid:empty)) hides the whole section.
 */
export function fillReviews(doc, reviews, { writeHref, writeLabel, starsLabel } = {}) {
  const grid = doc.querySelector('#reviews .reviews-grid');
  if (!grid) return 0;
  ensureStyle(doc);
  while (grid.firstChild) grid.removeChild(grid.firstChild);
  doc.querySelectorAll('#reviews .agc-review-write').forEach((el) => el.remove());

  const list = (Array.isArray(reviews) ? reviews : []).filter((r) => r && r.body && r.display_name).slice(0, 3);
  list.forEach((review) => {
    const card = doc.createElement('div');
    card.className = 'review';
    const starRow = doc.createElement('div');
    starRow.className = 'stars';
    starRow.textContent = stars(review.rating);
    if (starsLabel) starRow.setAttribute('aria-label', starsLabel(Number(review.rating)));
    const body = doc.createElement('p');
    body.textContent = clip(review.body);
    const name = doc.createElement('small');
    name.textContent = String(review.display_name).trim();
    card.appendChild(starRow);
    card.appendChild(body);
    card.appendChild(name);
    grid.appendChild(card);
  });

  if (list.length > 0 && writeHref && writeLabel) {
    const write = doc.createElement('a');
    write.className = 'agc-review-write';
    write.setAttribute('href', writeHref);
    write.setAttribute('target', '_top');
    write.textContent = writeLabel;
    grid.parentNode.insertBefore(write, grid.nextSibling);
  }
  return list.length;
}

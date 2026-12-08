import { describe, expect, it } from 'vitest';
import { fillInstagram, fillReviews } from './homeFill';

// Vitest runs in node without a DOM library, so this is a tiny fake DOM with
// just what homeFill uses.
class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = {};
    this.children = [];
    this.parentNode = null;
    this.textContent = '';
    this.className = '';
    const classes = new Set();
    this.classList = {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      contains: (x) => classes.has(x),
    };
    this.styleProps = {};
    this.style = { setProperty: (k, v) => { this.styleProps[k] = v; } };
    this.removed = false;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  get firstChild() { return this.children[0] ?? null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const list = this.parentNode.children;
    return list[list.indexOf(this) + 1] ?? null;
  }
  appendChild(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  removeChild(child) {
    this.children = this.children.filter((c) => c !== child);
    child.parentNode = null;
    return child;
  }
  replaceChild(next, old) {
    const i = this.children.indexOf(old);
    this.children[i] = next;
    next.parentNode = this;
    old.parentNode = null;
    return old;
  }
  insertBefore(node, ref) {
    node.parentNode = this;
    const i = ref ? this.children.indexOf(ref) : -1;
    if (i < 0) this.children.push(node);
    else this.children.splice(i, 0, node);
    return node;
  }
  remove() {
    this.removed = true;
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  querySelector(sel) {
    if (sel === 'img') return this.children.find((c) => c.tagName === 'IMG') ?? null;
    return null;
  }
}

const makeHome = () => {
  const head = new El('head');
  const row = new El('div');
  const tiles = [0, 1, 2, 3].map((n) => {
    const tile = new El('div');
    tile.setAttribute('data-ig', n);
    const img = new El('img');
    img.setAttribute('data-slot', `instagram-${n + 1}`);
    tile.appendChild(img);
    return tile;
  });
  const center = new El('a');
  [tiles[0], tiles[1], center, tiles[2], tiles[3]].forEach((el) => row.appendChild(el));
  const section = new El('section');
  const grid = new El('div');
  section.appendChild(grid);
  const doc = {
    head,
    createElement: (tag) => new El(tag),
    getElementById: (id) => head.children.find((c) => c.id === id) ?? null,
    querySelector: (sel) => ({
      '#instagram .genz-ig-row': row,
      '#reviews .reviews-grid': grid,
    })[sel] ?? null,
    querySelectorAll: (sel) => {
      if (sel === '#instagram .genz-ig-tile[data-ig]') return row.children.filter((c) => c.getAttribute('data-ig') !== null);
      if (sel === '#reviews .agc-review-write') return section.children.filter((c) => c.className === 'agc-review-write');
      return [];
    },
  };
  return { doc, row, tiles, grid, section };
};

const post = (n) => ({
  id: String(n),
  image_url: `https://cdn.example/${n}.jpg`,
  permalink: `https://www.instagram.com/p/${n}/`,
});

describe('fillInstagram', () => {
  it('fills the 4 tiles left to right, each one a link to the post', () => {
    const { doc, row } = makeHome();
    expect(fillInstagram(doc, [post(1), post(2), post(3), post(4)])).toBe(4);
    const tiles = row.children.filter((c) => c.getAttribute('data-ig') !== null);
    expect(tiles).toHaveLength(4);
    tiles.forEach((tile, i) => {
      const link = tile.children[0];
      expect(link.tagName).toBe('A');
      expect(link.getAttribute('href')).toBe(`https://www.instagram.com/p/${i + 1}/`);
      expect(link.getAttribute('target')).toBe('_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
      const img = link.children[0];
      expect(img.getAttribute('src')).toBe(`https://cdn.example/${i + 1}.jpg`);
      expect(img.getAttribute('data-slot')).toBeNull();
    });
    expect(row.classList.contains('agc-ig-partial')).toBe(false);
  });

  it('with 2 posts keeps the two tiles next to the link and removes the rest', () => {
    const { doc, row } = makeHome();
    fillInstagram(doc, [post(1), post(2)]);
    const slots = row.children.filter((c) => c.getAttribute('data-ig') !== null).map((c) => c.getAttribute('data-ig'));
    expect(slots).toEqual(['1', '2']);
    expect(row.classList.contains('agc-ig-partial')).toBe(true);
    expect(row.styleProps['--agc-ig-cols']).toBe('3');
  });

  it('with no posts removes every tile and leaves only the link', () => {
    const { doc, row } = makeHome();
    expect(fillInstagram(doc, [])).toBe(0);
    expect(row.children).toHaveLength(1);
    expect(row.classList.contains('agc-ig-empty')).toBe(true);
  });

  it('ignores posts with links outside Instagram', () => {
    const { doc, row } = makeHome();
    fillInstagram(doc, [{ ...post(1), permalink: 'javascript:alert(1)' }, { ...post(2), image_url: 'http://x/y.jpg' }]);
    expect(row.children).toHaveLength(1);
  });

  it('adds its style only once', () => {
    const { doc } = makeHome();
    fillInstagram(doc, []);
    fillInstagram(doc, []);
    expect(doc.head.children).toHaveLength(1);
  });
});

describe('fillReviews', () => {
  const review = (n, extra = {}) => ({ id: String(n), rating: 5, body: `Review ${n}`, display_name: `Name ${n}`, ...extra });

  it('leaves the grid empty with no reviews, so the section stays hidden', () => {
    const { doc, grid, section } = makeHome();
    expect(fillReviews(doc, [], { writeHref: '/new/login', writeLabel: 'Write a review' })).toBe(0);
    expect(grid.children).toHaveLength(0);
    expect(section.children).toHaveLength(1);
  });

  it('builds up to 3 cards with stars, text and name, as plain text', () => {
    const { doc, grid } = makeHome();
    const html = '<img src=x onerror=alert(1)>';
    fillReviews(doc, [review(1, { rating: 3, body: html }), review(2), review(3), review(4)]);
    expect(grid.children).toHaveLength(3);
    const [stars, body, name] = grid.children[0].children;
    expect(grid.children[0].className).toBe('review');
    expect(stars.textContent).toBe('★★★');
    expect(body.textContent).toBe(html);
    expect(name.textContent).toBe('Name 1');
  });

  it('cuts long reviews at 220 characters', () => {
    const { doc, grid } = makeHome();
    fillReviews(doc, [review(1, { body: 'x'.repeat(400) })]);
    const text = grid.children[0].children[1].textContent;
    expect(text).toHaveLength(220);
    expect(text.endsWith('…')).toBe(true);
  });

  it('adds one "Write a review" link after the grid', () => {
    const { doc, section } = makeHome();
    fillReviews(doc, [review(1)], { writeHref: '/new/profile#review', writeLabel: 'Write a review' });
    fillReviews(doc, [review(1)], { writeHref: '/new/profile#review', writeLabel: 'Write a review' });
    const links = section.children.filter((c) => c.className === 'agc-review-write');
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute('href')).toBe('/new/profile#review');
    expect(links[0].textContent).toBe('Write a review');
  });
});

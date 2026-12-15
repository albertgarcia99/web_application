import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { TOURNAMENTS_ENABLED } from '@/lib/featureFlags';
import { fetchInstagramFeed } from '@/lib/instagramFeed';
import { listPublishedReviews } from '@/lib/siteReviews';
import { fillInstagram, fillReviews } from './homeFill';
import { translateHome, watchHome } from './homeTranslate';
import { startReveal } from './reveal';
import { COACH } from './newContent';
import { useNewLanguage, useTx } from './newLanguage';

const HomeAbout = () => {
  const { t } = useNewLanguage();
  const about = t.home;
  return (
    <section className="nf-page nf-about" aria-labelledby="home-about">
      <p className="nf-kicker">{about.kicker}</p>
      <div className="nf-block">
        <h2 id="home-about">{about.title}</h2>
        {about.paragraphs.map((line) => <p key={line} className="nf-lead">{line}</p>)}
      </div>
      <div className="nf-grid nf-grid-3">
        {about.points.map((point) => (
          <article key={point.title} className="nf-card">
            <h3>{point.title}</h3>
            <p>{point.text}</p>
          </article>
        ))}
      </div>
      <article className="nf-card nf-about-coach">
        <p className="nf-kicker">{about.coachKicker}</p>
        <b>{COACH}</b>
        <p>{about.coachRole}</p>
        <p>{about.coachText}</p>
      </article>
      <Link to="/new/contact" className="nf-pill">{about.cta}</Link>
    </section>
  );
};

// The home design's parts that appear softly on scroll. The top photos (#home)
// stay as they are; the moving photo shapes keep their own motion.
const HOME_REVEAL = [
  '#categories h2', '#categories p', '#categories .cat',
  '#kids h2', '#kids p', '#kids .agc-v25-kids-photo', '#kids .agc-v25-kids-link',
  '#adults .genz-adult-photo', '#adults h2', '#adults p', '#adults .genz-pill',
  '#moments h2', '#moments p', '#moments .agc-kine-stage',
  '#reviews h2', '#reviews p', '#reviews .review',
  '#instagram h2', '#instagram p', '#instagram .genz-pill', '#instagram .genz-ig-center', '#instagram .genz-ig-tile',
  '#join h2', '#join p', '#join .pill',
  'section:not(#home) .eyebrow',
].join(', ');

const NewHomePage = () => {
  const frameRef = useRef(null);
  const tx = useTx();
  const { code } = useNewLanguage();
  // The iframe loads once; read the language at load time from a ref.
  const codeRef = useRef(code);
  codeRef.current = code;
  const navigate = useNavigate();
  const { user } = useAuth();
  // The iframe loads once; read the session at click time, not at load time.
  const userRef = useRef(user);
  userRef.current = user;
  const stopRevealRef = useRef(null);
  useEffect(() => () => stopRevealRef.current?.(), []);

  const onLoad = () => {
    const frame = frameRef.current;
    const doc = frame?.contentDocument;
    const view = doc?.defaultView;
    if (!doc || !view || !doc.body) return;

    // No moving "AGC PADEL ACADEMY" title: keep the slogan, a little larger,
    // between the top bar and the photos.
    doc.querySelectorAll('.agc-v25-marquee').forEach((marquee) => marquee.remove());
    const slogan = doc.createElement('style');
    slogan.textContent = [
      'html body #home .agc-v25-marquee { display: none !important; }',
      'html body #home .agc-v23-kicker {',
      '  font-size: clamp(13px, 1.5vw, 20px) !important;',
      '  letter-spacing: 0.16em !important;',
      '  line-height: 1.5 !important;',
      '  margin: 0 !important;',
      '  padding: 0 5vw 6px !important;',
      '}',
    ].join('\n');
    doc.head.appendChild(slogan);

    if (!TOURNAMENTS_ENABLED) {
      doc.querySelectorAll('a[href="/new/tournaments"]').forEach((link) => link.remove());
      const threeCards = doc.createElement('style');
      threeCards.textContent = '@media (min-width: 1051px) { #categories .cat-grid { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; } }';
      doc.head.appendChild(threeCards);
      const walker = doc.createTreeWalker(doc.body, view.NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.nodeValue.includes('Kids, adults, trips and tournaments.')) {
          node.nodeValue = node.nodeValue.replace('Kids, adults, trips and tournaments.', 'Kids, adults and trips.');
        }
      }
    }

    // Soft appearance of each part while scrolling down the home page.
    stopRevealRef.current?.();
    stopRevealRef.current = startReveal({
      doc,
      win: window,
      frame,
      root: doc.body,
      selector: HOME_REVEAL,
      sideSelector: '.eyebrow, h2',
      pairSelector: '.cat, .review, .genz-ig-tile, .agc-v25-kids-photo, .genz-adult-photo, .agc-kine-stage',
    });

    // The design is written in English: show it in the chosen language.
    translateHome(doc, codeRef.current);
    watchHome(doc);

    // Real Instagram posts around the link; with none, only the link stays.
    fetchInstagramFeed()
      .then((posts) => fillInstagram(doc, posts))
      .catch(() => fillInstagram(doc, []));

    // Only reviews approved by the academy. With none, the section stays hidden.
    const writeHref = user ? '/new/profile#review' : '/new/login';
    listPublishedReviews(3).then((reviews) => {
      fillReviews(doc, reviews, {
        writeHref,
        writeLabel: user ? tx('Write a review') : tx('Sign in to write a review'),
        starsLabel: (n) => tx('{n} of 5 stars', { n }),
      });
      doc.querySelectorAll('#reviews .agc-review-write').forEach((link) => {
        link.addEventListener('click', (event) => {
          event.preventDefault();
          navigate(userRef.current ? '/new/profile#review' : '/new/login');
        });
      });
    });

    const fit = () => {
      const height = Math.max(
        ...Array.from(doc.body.children, (el) => {
          if (view.getComputedStyle(el).display === 'none') return 0;
          return el.offsetTop + el.offsetHeight;
        }),
      );
      if (height > 0) frame.style.height = `${height}px`;
    };

    fit();
    view.requestAnimationFrame(() => {
      fit();
      view.requestAnimationFrame(fit);
    });
    if (view.ResizeObserver) {
      const observer = new view.ResizeObserver(fit);
      const main = doc.querySelector('main');
      if (main) observer.observe(main);
    }
  };

  useEffect(() => {
    const doc = frameRef.current?.contentDocument;
    if (doc?.readyState === 'complete') translateHome(doc, code);
  }, [code]);

  return (
    <>
      <iframe
        ref={frameRef}
        title={tx('AGC Padel Academy new homepage')}
        src="/prototypes/agc-v28.html?embed=1"
        onLoad={onLoad}
        className="nf-home-frame w-full border-0 bg-[#c2cea5] block"
        scrolling="no"
        style={{ minHeight: '70vh' }}
      />
      <HomeAbout />
    </>
  );
};

export default NewHomePage;

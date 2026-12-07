import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { TOURNAMENTS_ENABLED } from '@/lib/featureFlags';
import { COACH } from './newContent';
import { useNewLanguage } from './newLanguage';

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

const NewHomePage = () => {
  const frameRef = useRef(null);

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

  return (
    <>
      <iframe
        ref={frameRef}
        title="AGC Padel Academy new homepage"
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

import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { gsap } from 'gsap';
import { ArrowRight, Compass, ScanLine, Sparkles } from 'lucide-react';
import { useHomeShowcaseData } from '../components/home/useHomeShowcaseData.js';
import PaintingCard from '../components/PaintingCard.jsx';
import MasonryGrid from '../components/MasonryGrid.jsx';

const HeroRotatingTitle = memo(function HeroRotatingTitle({ line1, themes }) {
  const [themeIdx, setThemeIdx] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setThemeIdx((idx) => (idx + 1) % themes.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [themes.length]);

  return (
    <>
      <h1 className="pin-hero__title pin-hero__reveal">
        {line1}
        <span key={themeIdx} className="pin-hero__rotating pin-hero__rotating-fade">
          {themes[themeIdx]}
        </span>
      </h1>

      <div className="pin-hero__dots pin-hero__reveal" role="tablist" aria-label="Featured themes">
        {themes.map((_, idx) => (
          <button
            key={idx}
            type="button"
            className={`pin-hero__dot ${idx === themeIdx ? 'is-active' : ''}`}
            onClick={() => setThemeIdx(idx)}
            aria-label={`Theme ${idx + 1}`}
          />
        ))}
      </div>
    </>
  );
});

export default function Home() {
  const { t } = useTranslation();
  const { paintings, movements } = useHomeShowcaseData();
  const [selectedStyle, setSelectedStyle] = useState('');
  const heroRef = useRef(null);

  const heroThemes = useMemo(
    () => [
      t('home_hero_line_2'),
      t('home_curated_title'),
      t('home_museum_title'),
      t('home_ai_title'),
    ],
    [t]
  );

  // One-shot lightweight entrance on mount
  useEffect(() => {
    if (!heroRef.current) return undefined;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.pin-hero__reveal',
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.45, stagger: 0.06, ease: 'power2.out' }
      );
    }, heroRef);
    return () => ctx.revert();
  }, []);

  // Split 10 paintings across 5 staggered columns for the Pinterest Hero Wall
  const heroColumns = useMemo(() => {
    const cols = [[], [], [], [], []];
    paintings.slice(0, 10).forEach((p, idx) => {
      cols[idx % 5].push(p);
    });
    return cols;
  }, [paintings]);

  // Cap initial Home feed to 16 artworks for fast decode & silky scrolling
  const feedPaintings = useMemo(() => {
    const list = selectedStyle
      ? paintings.filter((p) => p.style?.slug === selectedStyle)
      : paintings;
    return list.slice(0, 16);
  }, [paintings, selectedStyle]);

  return (
    <div className="home-page">
      {/* 1. Pinterest-Style Masonry Hero */}
      <section ref={heroRef} className="pin-hero" aria-label="Aurelis Discovery Hero">
        <div className="pin-hero__header">
          <div className="museum-eyebrow pin-hero__reveal">
            <Sparkles size={14} />
            <span>{t('home_hero_eyebrow')}</span>
          </div>

          <HeroRotatingTitle line1={t('home_hero_line_1')} themes={heroThemes} />

          <p className="pin-hero__sub pin-hero__reveal">{t('home_hero_desc')}</p>

          <div className="pin-hero__actions pin-hero__reveal">
            <a href="#discovery-feed" className="pin-hero__cta pin-hero__cta--primary">
              <span>{t('home_cta_explore')}</span>
              <ArrowRight size={16} />
            </a>
            <Link to="/virtual-gallery" className="pin-hero__cta pin-hero__cta--secondary">
              <Compass size={16} />
              <span>{t('home_cta_museum')}</span>
            </Link>
            <Link to="/ai-recognition" className="pin-hero__cta pin-hero__cta--secondary">
              <ScanLine size={16} />
              <span>{t('recognition')}</span>
            </Link>
          </div>
        </div>

        <div className="pin-hero__wall-wrap">
          <div className="pin-hero__wall">
            {heroColumns.map((col, colIdx) => {
              const offsetClass =
                colIdx === 1
                  ? 'pin-hero__col--offset-1'
                  : colIdx === 2
                  ? 'pin-hero__col--offset-2'
                  : colIdx === 3
                  ? 'pin-hero__col--offset-3'
                  : '';
              return (
                <div key={colIdx} className={`pin-hero__col ${offsetClass}`}>
                  {col.map((painting) => (
                    <Link
                      key={painting.id || painting.slug}
                      to={`/paintings/${painting.slug}`}
                      className="pin-hero__tile"
                      aria-label={painting.title}
                    >
                      <img
                        src={painting.thumbnailUrl || painting.imageUrl}
                        alt={painting.title}
                        loading="lazy"
                        decoding="async"
                      />
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Live Interactive Pinterest Masonry Discovery Feed */}
      <section id="discovery-feed" className="pin-feed-container" style={{ paddingTop: 12, paddingBottom: 64 }}>
        <div className="pin-pills-bar" role="tablist" aria-label={t('style')}>
          <button
            type="button"
            className={`pin-pill ${selectedStyle === '' ? 'is-active' : ''}`}
            onClick={() => setSelectedStyle('')}
          >
            {t('explore')}
          </button>
          {movements.map((m) => {
            const active = selectedStyle === m.slug;
            return (
              <button
                key={m.slug}
                type="button"
                className={`pin-pill ${active ? 'is-active' : ''}`}
                onClick={() => setSelectedStyle(active ? '' : m.slug)}
              >
                {m.name}
              </button>
            );
          })}
        </div>

        {/* Compact 2-Card Feature Spotlight (3D Museum & AI Lens) */}
        <div className="pin-feature-strip">
          <Link to="/virtual-gallery" className="pin-feature-card">
            <div>
              <div className="pin-feature-card__eyebrow">{t('home_museum_eyebrow')}</div>
              <h3>{t('virtual_gallery', { defaultValue: 'Virtual Museum' })}</h3>
              <p>{t('home_museum_title')}</p>
            </div>
            <div className="pin-feature-card__thumb">
              <img src={`${import.meta.env.BASE_URL}scene1-mobile.webp`} alt="" loading="lazy" decoding="async" />
            </div>
          </Link>

          <Link to="/ai-recognition" className="pin-feature-card">
            <div>
              <div className="pin-feature-card__eyebrow">{t('home_ai_rec_badge')}</div>
              <h3>{t('home_ai_rec_title')}</h3>
              <p>{t('home_ai_eyebrow')}</p>
            </div>
            <div className="pin-feature-card__thumb">
              <img src={`${import.meta.env.BASE_URL}scene2-mobile.webp`} alt="" loading="lazy" decoding="async" />
            </div>
          </Link>
        </div>

        {/* True Multi-Column Flexbox/Grid Masonry (Zero Column-Reflow Jank) */}
        <MasonryGrid
          items={feedPaintings}
          renderItem={(painting, idx) => <PaintingCard painting={painting} index={idx} />}
        />

        <div className="center" style={{ marginTop: 40 }}>
          <Link to="/gallery" className="pin-hero__cta pin-hero__cta--secondary">
            <span>{t('home_view_all')}</span>
            <ArrowRight size={16} />
          </Link>
        </div>
      </section>
    </div>
  );
}

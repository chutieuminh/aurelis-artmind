import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const TRACK_H = 200;
const THUMB_H = 44;
const CF_A = { s: 0.28, e: 0.37 };
const CF_B = { s: 0.67, e: 0.76 };
const SC = [
  { s: 0, e: 0.30, ss: 1.00, se: 1.35 },
  { s: 0.30, e: 0.70, ss: 1.10, se: 1.40 },
  { s: 0.70, e: 1.00, ss: 1.00, se: 1.30 },
];

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function inv(a, b, v) { return clamp((v - a) / (b - a), 0, 1); }
function lerp(a, b, t) { return a + (b - a) * t; }
function getActive(p) { return p < 0.35 ? 0 : p < 0.72 ? 1 : 2; }

export default function Home() {
  const { t } = useTranslation();

  const SCENES_DATA = [
    {
      tag: t('home_tag_1'),
      title: 'AURELIS',
      sub: t('home_sub_1'),
      image: import.meta.env.BASE_URL + 'scene0.webp',
      mobileImage: import.meta.env.BASE_URL + 'scene0-mobile.webp',
      width: 1672,
    },
    {
      tag: t('home_tag_2'),
      title: t('home_title_2'),
      sub: t('home_sub_2'),
      image: import.meta.env.BASE_URL + 'scene1.webp',
      mobileImage: import.meta.env.BASE_URL + 'scene1-mobile.webp',
      width: 1376,
      ctaLink: '/virtual-gallery',
      ctaLabel: t('enter_virtual_gallery', { defaultValue: 'Enter the Museum' }),
    },
    {
      tag: t('home_tag_3'),
      title: t('home_title_3'),
      sub: t('home_sub_3'),
      image: import.meta.env.BASE_URL + 'scene2.webp',
      mobileImage: import.meta.env.BASE_URL + 'scene2-mobile.webp',
      width: 1376,
      ctaLink: '/ai-search',
      ctaLabel: t('try_ai_search'),
    },
  ];

  const LABELS = [t('aurelis'), t('gallery'), t('library')];

  const navigate = useNavigate();
  const location = useLocation();
  const fromGallery = location.state?.fromGallery;
  const initialScene = fromGallery ? 2 : 0;
  const [activeIdx, setActiveIdx] = useState(initialScene);
  const [loadOtherScenes, setLoadOtherScenes] = useState(false);

  const rootRef = useRef(null);
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  const hintRef = useRef(null);
  const pctRef = useRef(null);
  const sceneRefs = useRef([]);
  const imgRefs = useRef([]);

  const scrollPctRef = useRef(fromGallery ? 1 : 0);
  const targetPctRef = useRef(fromGallery ? 1 : 0);
  const currentActiveRef = useRef(fromGallery ? 2 : 0);
  const animateToTargetRef = useRef(() => {});
  const loadRemainingScenes = () => setLoadOtherScenes(true);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    let lastPercent = -1;
    const lastOpacities = [];
    const lastScales = [];
    const renderSlider = (p) => {
      const o0 = p <= CF_A.s ? 1 : p <= CF_A.e ? 1 - inv(CF_A.s, CF_A.e, p) : 0;
      const o1 =
        p >= CF_A.s && p <= CF_A.e
          ? inv(CF_A.s, CF_A.e, p)
          : p > CF_A.e && p <= CF_B.s
          ? 1
          : p >= CF_B.s && p <= CF_B.e
          ? 1 - inv(CF_B.s, CF_B.e, p)
          : 0;
      const o2 = p >= CF_B.s && p <= CF_B.e ? inv(CF_B.s, CF_B.e, p) : p > CF_B.e ? 1 : 0;

      [o0, o1, o2].forEach((opacity, i) => {
        const scene = sceneRefs.current[i];
        if (scene && lastOpacities[i] !== opacity) {
          scene.style.opacity = opacity;
          lastOpacities[i] = opacity;
        }
        const { s, e, ss, se } = SC[i];
        const scale = lerp(ss, se, inv(s, e, p));
        if (imgRefs.current[i] && lastScales[i] !== scale) {
          imgRefs.current[i].style.transform = `scale(${scale})`;
          lastScales[i] = scale;
        }
      });

      if (thumbRef.current) {
        thumbRef.current.style.transform = `translateY(${p * (TRACK_H - THUMB_H)}px)`;
      }

      const active = getActive(p);
      if (active !== currentActiveRef.current) {
        currentActiveRef.current = active;
        setActiveIdx(active);
      }
      const percent = Math.round(p * 100);
      if (percent !== lastPercent) {
        if (hintRef.current) hintRef.current.style.opacity = p < 0.04 ? 1 : 0;
        if (pctRef.current) pctRef.current.textContent = `${percent}%`;
        lastPercent = percent;
      }
    };

    let animationFrameId = 0;
    let previousFrame = 0;

    const loop = (time) => {
      const elapsed = previousFrame ? Math.min(time - previousFrame, 64) : 1000 / 60;
      previousFrame = time;
      const easing = 1 - Math.pow(1 - 0.072, elapsed / (1000 / 60));
      scrollPctRef.current += (targetPctRef.current - scrollPctRef.current) * easing;
      const settled = Math.abs(targetPctRef.current - scrollPctRef.current) < 0.001;
      if (settled) {
        scrollPctRef.current = targetPctRef.current;
      }
      renderSlider(scrollPctRef.current);
      if (settled) {
        animationFrameId = 0;
        return;
      }
      animationFrameId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (animationFrameId || targetPctRef.current === scrollPctRef.current) return;
      loadRemainingScenes();
      previousFrame = 0;
      animationFrameId = requestAnimationFrame(loop);
    };
    animateToTargetRef.current = startLoop;

    const handleWheel = (e) => {
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? root.clientHeight : 1);
      if (targetPctRef.current === 1 && delta > 0) { navigate('/gallery'); return; }
      targetPctRef.current = clamp(targetPctRef.current + delta / 2000, 0, 1);
      startLoop();
    };

    let ts = 0, tp = 0;
    const handleTouchStart = (e) => { ts = e.touches[0].clientY; tp = targetPctRef.current; };
    const handleTouchMove = (e) => {
      const deltaY = ts - e.touches[0].clientY;
      if (targetPctRef.current === 1 && deltaY > 40) { navigate('/gallery'); return; }
      targetPctRef.current = clamp(tp + deltaY / 600, 0, 1);
      startLoop();
      if (e.cancelable) e.preventDefault();
    };

    let dr = false, dy0 = 0, dp0 = 0;
    const handleMouseDown = (e) => { dr = true; dy0 = e.clientY; dp0 = targetPctRef.current; };
    const handleMouseMove = (e) => {
      if (!dr) return;
      if (targetPctRef.current === 1 && e.clientY - dy0 < -60) { navigate('/gallery'); return; }
      targetPctRef.current = clamp(dp0 + (e.clientY - dy0) / 600, 0, 1);
      startLoop();
    };
    const handleMouseUp = () => { dr = false; };

    const handleKeyDown = (e) => {
      if (e.key === 'ArrowDown' || e.key === 's') {
        if (targetPctRef.current === 1) { navigate('/gallery'); return; }
        targetPctRef.current = clamp(targetPctRef.current + 0.05, 0, 1);
        startLoop();
      }
      if (e.key === 'ArrowUp' || e.key === 'w') {
        targetPctRef.current = clamp(targetPctRef.current - 0.05, 0, 1);
        startLoop();
      }
      if (e.key === '1') { targetPctRef.current = 0; startLoop(); }
      if (e.key === '2') { targetPctRef.current = 0.35; startLoop(); }
      if (e.key === '3') { targetPctRef.current = 0.72; startLoop(); }
    };

    root.addEventListener('wheel', handleWheel, { passive: false });
    root.addEventListener('touchstart', handleTouchStart, { passive: true });
    root.addEventListener('touchmove', handleTouchMove, { passive: false });
    root.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('keydown', handleKeyDown);

    renderSlider(fromGallery ? 1 : 0);

    return () => {
      cancelAnimationFrame(animationFrameId);
      root.removeEventListener('wheel', handleWheel);
      root.removeEventListener('touchstart', handleTouchStart);
      root.removeEventListener('touchmove', handleTouchMove);
      root.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleDotClick = (index) => {
    const targets = [0, 0.35, 0.72];
    targetPctRef.current = targets[index];
    animateToTargetRef.current();
  };

  const handleTrackClick = (e) => {
    if (!trackRef.current) return;
    const r = trackRef.current.getBoundingClientRect();
    targetPctRef.current = clamp((e.clientY - r.top) / r.height, 0, 1);
    animateToTargetRef.current();
  };

  return (
    <div className="slider-root" ref={rootRef}>
      {SCENES_DATA.map((scene, i) => (
        <div
          key={i}
          ref={(el) => (sceneRefs.current[i] = el)}
          className={`slider-scene ${activeIdx === i ? 'active-scene' : ''}`}
        >
          <img
            ref={(el) => (imgRefs.current[i] = el)}
            src={i === initialScene || loadOtherScenes ? scene.image : undefined}
            srcSet={i === initialScene || loadOtherScenes ? `${scene.mobileImage} 800w, ${scene.image} ${scene.width}w` : undefined}
            sizes="100vw"
            alt={scene.title}
            decoding="async"
            fetchPriority={i === initialScene ? 'high' : 'low'}
            onLoad={i === initialScene ? loadRemainingScenes : undefined}
            onError={i === initialScene ? loadRemainingScenes : undefined}
          />
          <div className="slider-overlay" />
          <div className="slider-label">
            <div className="tag">{scene.tag}</div>
            <div className="title">{scene.title}</div>
            <div className="sub">{scene.sub}</div>
            {scene.ctaLink && (
              <div className="slider-cta">
                <Link to={scene.ctaLink} className="btn">{scene.ctaLabel}</Link>
              </div>
            )}
          </div>
        </div>
      ))}

      <div id="progress-track" ref={trackRef} onClick={handleTrackClick}>
        <div id="progress-thumb" ref={thumbRef} />
      </div>

      <div id="scene-dots">
        {LABELS.map((_, i) => (
          <div
            key={i}
            className={`dot ${activeIdx === i ? 'active' : ''}`}
            onClick={() => handleDotClick(i)}
          />
        ))}
      </div>

      <div className="dot-label">{LABELS[activeIdx]}</div>

      <div id="scroll-hint" ref={hintRef}>
        <div className="arrow">&#8595;</div>
        <span>{t('scroll_to_explore')}</span>
      </div>

      <div id="pct-display" ref={pctRef}>0%</div>
    </div>
  );
}

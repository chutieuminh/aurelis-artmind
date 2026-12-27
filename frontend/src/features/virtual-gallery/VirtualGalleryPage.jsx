import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MuseumScene } from './MuseumScene.jsx';
import ArtworkDetailModal from './ArtworkDetailModal.jsx';
import GalleryControlsOverlay from './GalleryControlsOverlay.jsx';
import MuseumMinimap from './MuseumMinimap.jsx';
import { usePaintingsForMuseum } from './usePaintingsForMuseum.js';

function LoadingScreen() {
  const { t } = useTranslation();
  return (
    <div className="flex h-screen w-screen items-center justify-center" style={{ background: '#f7f4ee', color: '#1c1917' }}>
      <div className="text-center">
        <div
          className="mx-auto mb-6 h-10 w-10 animate-spin rounded-full border-2 border-t-transparent"
          style={{ borderColor: '#9e7838', borderTopColor: 'transparent' }}
        />
        <p className="text-xs font-semibold uppercase tracking-[0.28em]" style={{ color: '#9e7838' }}>
          {t('museum_loading_eyebrow')}
        </p>
        <h2 className="mt-3 font-serif text-2xl">{t('museum_loading_title')}</h2>
      </div>
    </div>
  );
}

function ErrorScreen({ onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="flex h-screen w-screen items-center justify-center p-4" style={{ background: '#f7f4ee', color: '#1c1917' }}>
      <div className="max-w-md text-center">
        <h2 className="font-serif text-2xl">{t('museum_error_title')}</h2>
        <p className="mt-2 text-sm" style={{ color: '#6b6359' }}>{t('museum_error_desc')}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 rounded-full px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.14em]"
          style={{ background: '#9e7838', color: '#fbf8f1', border: 0, cursor: 'pointer' }}
        >
          {t('museum_retry')}
        </button>
      </div>
    </div>
  );
}

function EmptyScreen() {
  const { t } = useTranslation();
  return (
    <div className="flex h-screen w-screen items-center justify-center p-4" style={{ background: '#f7f4ee', color: '#1c1917' }}>
      <p className="font-serif text-xl" style={{ color: '#6b6359' }}>{t('museum_empty')}</p>
    </div>
  );
}

export default function VirtualGalleryPage() {
  const { data, isLoading, isError, refetch } = usePaintingsForMuseum(16);
  const [selected, setSelected] = useState(null);
  const [nearest, setNearest] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [entered, setEntered] = useState(false);
  const [tourPlaying, setTourPlaying] = useState(false);
  const [glideTarget, setGlideTarget] = useState(null);
  const minimapRef = useRef(null);

  const paintings = data?.paintings || [];

  const handleSelectPainting = useCallback((painting) => {
    setTourPlaying(false);
    setSelected(painting);
  }, []);

  const glideToIndex = useCallback((index) => {
    if (!paintings.length) return;
    const wrapped = ((index % paintings.length) + paintings.length) % paintings.length;
    setEntered(true);
    setActiveIndex(wrapped);
    setNearest(paintings[wrapped]);
    setGlideTarget({ index: wrapped, nonce: Date.now() });
  }, [paintings]);

  const handleUserInteract = useCallback(() => {
    setTourPlaying(false);
  }, []);

  const handleNearestChange = useCallback((p, idx) => {
    setNearest(p);
    if (idx !== null) setActiveIndex(idx);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Escape') {
        setSelected(null);
        return;
      }
      if (!entered || selected) return;
      if (e.code === 'ArrowRight') {
        setTourPlaying(false);
        glideToIndex(activeIndex + 1);
      } else if (e.code === 'ArrowLeft') {
        setTourPlaying(false);
        glideToIndex(activeIndex - 1);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setTourPlaying((playing) => !playing);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [entered, selected, activeIndex, glideToIndex]);

  useEffect(() => {
    if (!tourPlaying || selected || !paintings.length) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => {
        const next = (prev + 1) % paintings.length;
        setNearest(paintings[next]);
        setGlideTarget({ index: next, nonce: Date.now() });
        return next;
      });
    }, 6500);
    return () => clearInterval(timer);
  }, [tourPlaying, selected, paintings]);

  const handleEnterFree = useCallback(() => {
    setEntered(true);
    setTourPlaying(false);
  }, []);

  const handleStartTour = useCallback(() => {
    setEntered(true);
    setTourPlaying(true);
    glideToIndex(0);
  }, [glideToIndex]);

  const handleToggleTour = useCallback(() => {
    setTourPlaying((playing) => {
      const next = !playing;
      if (next) glideToIndex(activeIndex);
      return next;
    });
  }, [activeIndex, glideToIndex]);

  const handlePrev = useCallback(() => {
    setTourPlaying(false);
    glideToIndex(activeIndex - 1);
  }, [activeIndex, glideToIndex]);

  const handleNext = useCallback(() => {
    setTourPlaying(false);
    glideToIndex(activeIndex + 1);
  }, [activeIndex, glideToIndex]);

  const handleFocusIndex = useCallback((idx) => {
    setTourPlaying(false);
    glideToIndex(idx);
  }, [glideToIndex]);

  if (isLoading) return <LoadingScreen />;
  if (isError || !data) return <ErrorScreen onRetry={() => refetch()} />;
  if (paintings.length === 0) return <EmptyScreen />;

  const activePainting = nearest || paintings[activeIndex] || null;

  return (
    <div className="relative h-screen w-screen overflow-hidden" style={{ background: '#14110e', touchAction: 'none' }}>
      <MuseumScene
        paintings={paintings}
        onSelect={handleSelectPainting}
        onFocusIndex={handleFocusIndex}
        onUserInteract={handleUserInteract}
        onNearestChange={handleNearestChange}
        glideTarget={glideTarget}
        poseRef={minimapRef}
      />

      {entered && (
        <MuseumMinimap
          ref={minimapRef}
          paintings={paintings}
          activeIndex={activeIndex}
          onSelectIndex={handleFocusIndex}
        />
      )}

      <GalleryControlsOverlay
        entered={entered}
        tourPlaying={tourPlaying}
        activePainting={activePainting}
        activeIndex={activeIndex}
        totalCount={paintings.length}
        onEnterFree={handleEnterFree}
        onStartTour={handleStartTour}
        onToggleTour={handleToggleTour}
        onPrev={handlePrev}
        onNext={handleNext}
        onInspectActive={() => activePainting && handleSelectPainting(activePainting)}
      />

      <ArtworkDetailModal painting={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

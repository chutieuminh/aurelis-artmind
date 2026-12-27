import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Pause,
  Play,
} from 'lucide-react';

export default function GalleryControlsOverlay({
  entered,
  tourPlaying,
  activePainting,
  activeIndex,
  totalCount,
  onEnterFree,
  onStartTour,
  onToggleTour,
  onPrev,
  onNext,
  onInspectActive,
}) {
  const { t } = useTranslation();

  return (
    <>
      {/* Subtle museum vignette */}
      <div
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 58%, rgba(16, 13, 10, 0.44) 100%)',
        }}
      />

      {/* Top-Left Exit Pill + Subtle Controls Hint */}
      {entered && (
        <div className="absolute left-4 top-4 z-20 flex flex-col items-start gap-2">
          <Link
            to="/gallery"
            className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold uppercase tracking-[0.12em] transition"
            style={{
              background: 'rgba(28, 25, 23, 0.86)',
              border: '1px solid rgba(196, 154, 82, 0.42)',
              color: '#f7f4ee',
            }}
          >
            <ArrowLeft size={14} />
            <span>{t('museum_exit')}</span>
          </Link>

          <div
            className="pointer-events-none hidden rounded-full px-3.5 py-1.5 text-[11px] lg:block"
            style={{
              background: 'rgba(28, 25, 23, 0.72)',
              color: 'rgba(247, 244, 238, 0.82)',
              border: '1px solid rgba(196, 154, 82, 0.24)',
            }}
          >
            {t('museum_controls_hint')}
          </div>
        </div>
      )}

      {/* Bottom Guided Tour & Artwork Navigation Dock */}
      {entered && (
        <div className="absolute bottom-5 left-1/2 z-20 w-[min(94vw,640px)] -translate-x-1/2">
          <div
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
            style={{
              background: 'rgba(28, 25, 23, 0.9)',
              border: '1px solid rgba(196, 154, 82, 0.42)',
              color: '#f7f4ee',
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4)',
            }}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: '#ebd08c' }}>
                {activeIndex != null ? `${activeIndex + 1} / ${totalCount}` : t('museum_eyebrow')}
              </div>
              <div className="truncate font-serif text-base font-medium">
                {activePainting ? activePainting.title : t('museum_enter_title')}
              </div>
              {activePainting?.artist && (
                <div className="truncate text-xs opacity-70">{activePainting.artist}</div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrev}
                aria-label={t('museum_prev')}
                title={t('museum_prev')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full transition"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(196, 154, 82, 0.35)',
                  color: '#f7f4ee',
                  cursor: 'pointer',
                }}
              >
                <ChevronLeft size={18} />
              </button>

              <button
                type="button"
                onClick={onToggleTour}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold uppercase tracking-[0.1em] transition"
                style={{
                  background: tourPlaying ? '#ebd08c' : '#9e7838',
                  color: tourPlaying ? '#1c1917' : '#fbf8f1',
                  border: 0,
                  cursor: 'pointer',
                }}
              >
                {tourPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>{tourPlaying ? t('museum_pause_tour') : t('museum_start_tour')}</span>
              </button>

              <button
                type="button"
                onClick={onNext}
                aria-label={t('museum_next')}
                title={t('museum_next')}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full transition"
                style={{
                  background: 'rgba(255,255,255,0.08)',
                  border: '1px solid rgba(196, 154, 82, 0.35)',
                  color: '#f7f4ee',
                  cursor: 'pointer',
                }}
              >
                <ChevronRight size={18} />
              </button>

              {activePainting && (
                <button
                  type="button"
                  onClick={onInspectActive}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition"
                  style={{
                    background: 'rgba(247, 244, 238, 0.12)',
                    border: '1px solid rgba(247, 244, 238, 0.3)',
                    color: '#fbf8f1',
                    cursor: 'pointer',
                  }}
                >
                  <Eye size={14} />
                  <span className="hidden sm:inline">{t('museum_inspect')}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Initial Welcome Card (Before Entering) */}
      {!entered && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center p-4"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(28, 25, 23, 0.58) 0%, rgba(12, 10, 8, 0.9) 100%)',
          }}
        >
          <div
            className="w-full max-w-lg rounded-3xl p-8 text-center sm:p-10"
            style={{
              background: '#f7f4ee',
              border: '1px solid #ddd5c7',
              color: '#1c1917',
              boxShadow: '0 30px 80px rgba(0, 0, 0, 0.55)',
            }}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.28em]" style={{ color: '#9e7838' }}>
              {t('museum_eyebrow')}
            </p>
            <h2 className="mt-3 font-serif text-3xl font-medium sm:text-4xl" style={{ color: '#1c1917' }}>
              {t('museum_enter_title')}
            </h2>
            <div
              className="mx-auto mt-4 h-px w-16"
              style={{ background: 'linear-gradient(to right, transparent, #9e7838, transparent)' }}
            />
            <p className="mt-4 text-sm leading-relaxed" style={{ color: '#6b6359' }}>
              {t('museum_enter_desc')}
            </p>

            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={onEnterFree}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold uppercase tracking-[0.14em] transition"
                style={{
                  background: 'linear-gradient(135deg, #9e7838 0%, #7d5d27 100%)',
                  color: '#fbf8f1',
                  border: 0,
                  cursor: 'pointer',
                }}
              >
                <Compass size={15} />
                <span>{t('museum_free_walk')}</span>
              </button>

              <button
                type="button"
                onClick={onStartTour}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold uppercase tracking-[0.14em] transition"
                style={{
                  background: '#ffffff',
                  border: '1px solid rgba(158, 120, 56, 0.5)',
                  color: '#1c1917',
                  cursor: 'pointer',
                }}
              >
                <Play size={15} />
                <span>{t('museum_start_tour')}</span>
              </button>
            </div>

            <div className="mt-5 flex items-center justify-center">
              <Link
                to="/gallery"
                className="text-xs font-semibold uppercase tracking-[0.14em] underline-offset-4 hover:underline"
                style={{ color: '#6b6359' }}
              >
                {t('museum_exit')}
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

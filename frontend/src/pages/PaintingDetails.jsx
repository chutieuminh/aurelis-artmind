import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { normalizeLanguage } from '../i18n';
import { motion } from 'framer-motion';
import { ArrowLeft, Download, Share2 } from 'lucide-react';
import { paintingApi, favoriteApi } from '../api/endpoints.js';
import { selectIsAdmin, selectIsAuthed } from '../features/auth/authSlice.js';
import PaintingCard from '../components/PaintingCard.jsx';
import MasonryGrid from '../components/MasonryGrid.jsx';
import BrandLogo from '../components/BrandLogo.jsx';

export default function PaintingDetails() {
  const { t, i18n } = useTranslation();
  const language = normalizeLanguage(i18n.resolvedLanguage || i18n.language);
  const { slug } = useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const authed = useSelector(selectIsAuthed);
  const isAdmin = useSelector(selectIsAdmin);
  const [favorited, setFavorited] = useState(false);
  const [shareNote, setShareNote] = useState('');

  const { data: painting, isLoading } = useQuery({
    queryKey: ['painting', slug],
    queryFn: () => paintingApi.detail(slug),
  });

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  const similar = useQuery({
    queryKey: ['painting', painting?.id, 'similar'],
    queryFn: () => paintingApi.similar(painting.id),
    enabled: Boolean(painting?.id),
  });

  const aiSummary = useQuery({
    queryKey: ['painting', slug, 'ai-summary', language],
    queryFn: ({ signal }) => paintingApi.aiSummary(slug, language, signal),
    enabled: false,
    retry: false,
  });

  useEffect(() => {
    if (painting) setFavorited(Boolean(painting.isFavorited));
  }, [painting?.id, painting?.isFavorited]);

  const favoriteMutation = useMutation({
    mutationFn: () => favoriteApi.toggle(painting.id),
    onSuccess: (res) => {
      setFavorited(res.favorited);
      qc.invalidateQueries({ queryKey: ['favorites'] });
      qc.invalidateQueries({ queryKey: ['painting', slug] });
    },
  });
  const pdf = useMutation({ mutationFn: downloadPdf });

  if (isLoading) return <div className="spinner" />;
  if (!painting) return <p className="center muted section">{t('painting_not_found')}</p>;

  const colors = painting.dominantColors || [];

  async function downloadPdf() {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 56;
    let y = margin;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(30, 58, 95);
    doc.text('AURELIS - GALLERY WALL LABEL', margin, y);
    y += 30;
    doc.setTextColor(45, 45, 45);
    doc.setFontSize(22);
    doc.text(doc.splitTextToSize(painting.title, 480), margin, y);
    y += 30;
    doc.setFontSize(12);
    doc.setTextColor(107, 107, 107);
    doc.text(`${painting.artist?.name || t('unknown_artist')}${painting.year ? `, ${painting.year}` : ''}`, margin, y);
    y += 28;

    const meta = [
      [t('style'), painting.style?.name],
      [t('category'), painting.category?.name],
      [t('medium'), painting.medium],
      [t('surface'), painting.surface],
      [t('dimensions'), painting.widthCm && painting.heightCm ? `${painting.heightCm} x ${painting.widthCm} cm` : null],
      [t('views'), painting.viewCount?.toLocaleString()],
    ].filter(([, v]) => v);

    doc.setFontSize(11);
    doc.setTextColor(45, 45, 45);
    meta.forEach(([k, v]) => {
      doc.text(`${k}:`, margin, y);
      doc.text(String(v), margin + 90, y);
      y += 18;
    });

    y += 12;
    doc.setTextColor(107, 107, 107);
    doc.setFontSize(10);
    doc.text(doc.splitTextToSize(painting.description || '', 480), margin, y);

    doc.save(`${painting.slug}.pdf`);
  }

  const share = async () => {
    const url = window.location.href;
    const shareData = { title: painting.title, text: `${painting.title} - ${painting.artist?.name}`, url };
    try {
      if (navigator.share) { await navigator.share(shareData); return; }
      await navigator.clipboard.writeText(url);
      setShareNote(t('link_copied'));
      setTimeout(() => setShareNote(''), 2500);
    } catch {
      setShareNote('');
    }
  };

  return (
    <>
      <div className="pin-detail-wrap">
        <button
          type="button"
          className="pin-pill"
          onClick={() => navigate(-1)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 18 }}
        >
          <ArrowLeft size={15} />
          <span>{t('gallery')}</span>
        </button>

        <motion.div
          className="pin-detail-card"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="pin-detail-media">
            <img src={painting.imageUrl} alt={painting.title} decoding="async" />
          </div>

          <div className="pin-detail-body">
            {/* Pinterest-style Top Action Bar inside Pin Detail */}
            <div className="pin-detail-topbar">
              <div className="pin-detail-topbar__icons">
                <button
                  type="button"
                  className="pin-circle-btn"
                  onClick={share}
                  aria-label={t('share')}
                  title={t('share')}
                >
                  <Share2 size={17} />
                </button>
                <button
                  type="button"
                  className="pin-circle-btn"
                  disabled={pdf.isPending}
                  onClick={() => pdf.mutate()}
                  aria-label={t('download_pdf')}
                  title={t('download_pdf')}
                >
                  <Download size={17} />
                </button>
              </div>

              {authed && !isAdmin ? (
                <button
                  type="button"
                  className={`pin-save-btn ${favorited ? 'is-saved' : ''}`}
                  style={{ height: 44, padding: '0 22px', fontSize: '0.84rem' }}
                  onClick={() => favoriteMutation.mutate()}
                  disabled={favoriteMutation.isPending || !painting?.id}
                  aria-pressed={favorited}
                >
                  <span>{favorited ? t('in_favorites') : t('add_to_favorites')}</span>
                </button>
              ) : !authed ? (
                <Link
                  to="/login"
                  state={{ from: `/paintings/${slug}` }}
                  className="pin-save-btn"
                  style={{ height: 44, padding: '0 22px', fontSize: '0.84rem' }}
                >
                  <span>{t('sign_in_to_favorite')}</span>
                </Link>
              ) : null}
            </div>

            {shareNote && <p className="muted" style={{ fontSize: '0.82rem', marginBottom: 10 }}>{shareNote}</p>}
            {pdf.isError && (
              <p className="form-error" role="alert">
                {t('download_pdf_error', { defaultValue: 'Could not download the PDF.' })}
              </p>
            )}

            <div className="museum-eyebrow" style={{ marginBottom: 6 }}>
              {painting.category?.name || t('artwork')}
            </div>
            <h1 className="detail-plaque__title">{painting.title}</h1>
            <p className="detail-plaque__artist">
              <Link to={`/gallery?artist=${painting.artist?.slug}`}>
                {painting.artist?.name}
              </Link>
              {painting.year ? `, ${painting.year}` : ''}
            </p>

            <p className="detail-plaque__desc">{painting.description}</p>

            <dl className="painting-specs" style={{ marginTop: 4 }}>
              <Spec label={t('style')} value={painting.style?.name} />
              <Spec label={t('medium')} value={painting.medium} />
              <Spec label={t('surface')} value={painting.surface} />
              {painting.widthCm && painting.heightCm && (
                <Spec label={t('dimensions')} value={`${painting.heightCm} x ${painting.widthCm} cm`} />
              )}
              <Spec label={t('views')} value={painting.viewCount?.toLocaleString()} />
            </dl>

            {colors.length > 0 && (
              <div style={{ marginTop: 22 }}>
                <div className="gallery-filter-group__label">{t('dominant_colors')}</div>
                <div className="painting-swatches">
                  {colors.map((hex, i) => (
                    <motion.div
                      key={hex}
                      title={hex}
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ scale: 1.18, y: -2 }}
                      transition={{ duration: 0.35, delay: 0.08 + i * 0.05 }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: hex,
                        border: '1px solid #d5ccbc',
                        cursor: 'default',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="detail-ai-box" style={{ borderRadius: 18 }}>
              <div className="museum-eyebrow">
                <BrandLogo variant="mark" size={18} />
                <span>{t('ai_summary')}</span>
              </div>
              {aiSummary.data ? (
                <p style={{ lineHeight: 1.75 }}>{aiSummary.data.summary}</p>
              ) : (
                <>
                  <p className="muted" style={{ fontSize: '0.88rem', marginBottom: 14 }}>
                    {t('ai_summary_intro')}
                  </p>
                  <button
                    type="button"
                    className="pin-pill"
                    onClick={() => aiSummary.refetch()}
                    disabled={aiSummary.isFetching}
                  >
                    {aiSummary.isFetching ? t('generating') : t('generate_summary')}
                  </button>
                  {aiSummary.isError && (
                    <p className="form-error" style={{ marginTop: 10 }} role="alert">
                      {t(aiSummary.error?.reason === 'quota_exceeded' ? 'ai_service_busy' : 'summary_unavailable')}
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Pinterest-style "More Like This" Masonry Waterfall */}
      <section className="pin-feed-container" style={{ paddingTop: 12, paddingBottom: 64 }}>
        <div className="center" style={{ marginBottom: 24 }}>
          <div className="museum-eyebrow">{t('you_may_also_like')}</div>
          <h2 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.2rem)' }}>{t('similar_works')}</h2>
        </div>

        {similar.isLoading ? (
          <div className="spinner" />
        ) : (
          <MasonryGrid
            items={similar.data || []}
            renderItem={(p, i) => <PaintingCard painting={p} index={i} />}
          />
        )}
      </section>
    </>
  );
}

function Spec({ label, value }) {
  if (!value) return null;
  return (
    <>
      <dt className="muted" style={{ textTransform: 'uppercase', fontSize: '0.72rem', letterSpacing: '0.12em', paddingTop: 2 }}>
        {label}
      </dt>
      <dd>{value}</dd>
    </>
  );
}

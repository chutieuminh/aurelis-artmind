
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Check, Heart, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { favoriteApi, recognitionApi } from '../api/endpoints.js';
import { selectUser } from '../features/auth/authSlice.js';
import PageHero from '../components/PageHero.jsx';
import RecognitionImage from '../components/RecognitionImage.jsx';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const EXTENSION_TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const STATUS_LABELS = {
  'visual-matching': 'recognition_visual_analysis',
  'category-hint': 'recognition_category_hint',
  'palette-only': 'recognition_palette_only',
  'model-unavailable': 'recognition_model_unavailable',
  legacy: 'recognition_legacy',
};
const ERROR_LABELS = {
  400: 'recognition_invalid_image',
  401: 'recognition_session_required',
  403: 'recognition_session_required',
  429: 'recognition_rate_limited',
};

export default function AIRecognition() {
  const { t } = useTranslation();
  const user = useSelector(selectUser);
  const [params, setParams] = useSearchParams();
  const resultId = params.get('result');
  const canSave = Boolean(user && user.role !== 'ADMIN');

  return (
    <>
      <PageHero
        eyebrow={t('recognition_page_eyebrow')}
        title={t('recognition_title')}
        description={t('recognition_intro')}
        rightSlot={<span className="museum-pill-badge">ArtMind Vision</span>}
      />
      {import.meta.env.VITE_DEMO_MODE === 'true' ? (
        <section className="section container">
          <p className="museum-surface recognition-notice" role="status">{t('recognition_demo_unavailable')}</p>
        </section>
      ) : resultId !== null ? (
        <SavedRecognition
          key={JSON.stringify([user?.id, resultId])}
          id={resultId}
          user={canSave ? user : null}
          onStart={() => setParams({}, { replace: true })}
        />
      ) : (
        <NewRecognition key={user?.id ?? 'guest'} user={user} canSave={canSave} />
      )}
    </>
  );
}
function SavedRecognition({ id, user, onStart }) {
  const { t } = useTranslation();
  const valid = /^\d+$/.test(id) && Number.isSafeInteger(Number(id)) && Number(id) > 0;
  const savedId = valid ? String(Number(id)) : null;
  const query = useQuery({
    queryKey: ['recognition', user?.id, savedId],
    queryFn: ({ signal }) => recognitionApi.result(savedId, signal),
    enabled: valid && Boolean(user),
    retry: false,
    staleTime: 0,
  });
  const result = query.isError || query.isFetching ? null : query.data;

  return (
    <>
      <section className="section container recognition-layout">
        <div>
          {result?.hasImage && (
            <div className="recognition-dropzone has-preview recognition-saved-image">
              <RecognitionImage id={savedId} alt={t('uploaded_artwork')} />
            </div>
          )}
          <div className="recognition-actions">
            <button className="btn btn--ghost" type="button" onClick={onStart}>{t('run_recognition')}</button>
            {!user && valid && (
              <Link className="btn btn--ghost" to="/login" state={{ from: '/ai-recognition?result=' + savedId }}>
                {t('login')}
              </Link>
            )}
          </div>
        </div>
        {result ? <RecognitionResult result={result} /> : (
          <p className="museum-surface recognition-notice" role={user && valid && query.isFetching ? 'status' : 'alert'}>
            {!valid ? t('recognition_history_error') : !user ? t('recognition_sign_in_for_history')
              : query.isError ? t('recognition_history_error') : t('recognition_loading')}
          </p>
        )}
      </section>
      <Recommendations result={result} userId={user?.id} />
    </>
  );
}

function NewRecognition({ user, canSave }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);
  const requestRef = useRef(null);
  const qc = useQueryClient();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const analyze = useMutation({
    mutationFn: ({ image, signal }) => recognitionApi.analyze(image, Boolean(user), signal),
    onSuccess: () => {
      if (canSave) qc.invalidateQueries({ queryKey: ['recognition-history', user.id] });
    },
  });

  useEffect(() => () => requestRef.current?.abort(), []);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  function pickFile(nextFile) {
    if (!nextFile || analyze.isPending) return;
    const type = nextFile.type || EXTENSION_TYPES[nextFile.name.split('.').pop()?.toLowerCase()];
    if (!ACCEPTED_TYPES.includes(type) || nextFile.size === 0) {
      setError(t('upload_file_type_error'));
      return;
    }
    if (nextFile.size > MAX_BYTES) {
      setError(t('recognition_file_size_error'));
      return;
    }
    const image = nextFile.type ? nextFile : new File([nextFile], nextFile.name, { type });
    setError('');
    analyze.reset();
    setFile(image);
    setPreview(URL.createObjectURL(image));
  }

  function removeFile() {
    analyze.reset();
    setFile(null);
    setPreview('');
    setError('');
    inputRef.current.value = '';
  }

  function analyzeFile() {
    if (!file || analyze.isPending || requestRef.current) return;
    setError('');
    const controller = new AbortController();
    requestRef.current = controller;
    analyze.mutate({ image: file, signal: controller.signal }, {
      onSettled: () => { requestRef.current = null; },
    });
  }

  const result = analyze.data;
  return (
    <>
      <section className="section container recognition-layout">
        <div>
          <div
            className={'recognition-dropzone' + (preview ? ' has-preview' : '')}
            onClick={() => !analyze.isPending && inputRef.current?.click()}
            onDragOver={event => event.preventDefault()}
            onDrop={event => {
              event.preventDefault();
              pickFile(event.dataTransfer.files?.[0]);
            }}
          >
            {analyze.isPending && <div className="recognition-scan-beam" aria-hidden="true" />}
            {preview ? (
              <img src={preview} alt={t('upload_preview')} />
            ) : (
              <div style={{ display: 'grid', justifyItems: 'center', gap: 10 }}>
                <p>{t('recognition_drop_image')}</p>
                <p className="muted">{t('recognition_browse_hint')}</p>
              </div>
            )}
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
            hidden
            onChange={event => {
              pickFile(event.target.files?.[0]);
              event.target.value = '';
            }}
          />
          <div className="recognition-actions">
            <button className="btn btn--ghost" type="button" onClick={() => inputRef.current?.click()} disabled={analyze.isPending}>
              {preview ? t('replace_image') : t('browse_image')}
            </button>
            {preview && (
              <button className="btn btn--ghost" type="button" onClick={removeFile} disabled={analyze.isPending}>
                {t('remove_image')}
              </button>
            )}
            <button className="btn" type="button" onClick={analyzeFile} disabled={analyze.isPending || !file}>
              {analyze.isPending ? t('analyzing') : t('analyze_artwork')}
            </button>
          </div>
          {file && <p className="muted recognition-filename" title={file.name}>{file.name}</p>}
          {error ? <p className="form-error" role="alert">{error}</p>
            : analyze.isError && (
              <p className="form-error" role="alert">
                {t(ERROR_LABELS[analyze.error?.status] || 'recognition_server_error')}
              </p>
            )}
          {!canSave && <p className="muted">{t('recognition_history_not_saved')}</p>}
          {analyze.isPending && (
            <div className="recognition-progress" role="status">
              <div className="spinner" aria-hidden="true" />
              <p className="muted">{t('recognition_analyzing_note')}</p>
            </div>
          )}
        </div>
        <RecognitionResult result={result} />
      </section>
      <Recommendations result={result} userId={canSave ? user.id : null} />
    </>
  );
}

function RecognitionResult({ result }) {
  const { t } = useTranslation();
  const [copiedHex, setCopiedHex] = useState('');

  if (!result) {
    return (
      <div className="recognition-result recognition-result--empty">
        <p className="muted">{t('recognition_empty_result')}</p>
      </div>
    );
  }

  const copyHex = async (hex) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      setTimeout(() => setCopiedHex((cur) => (cur === hex ? '' : cur)), 1600);
    } catch {
      /* ignore clipboard restriction */
    }
  };

  const breakdown = Array.isArray(result.styleBreakdown) ? result.styleBreakdown : [];
  const comp = result.composition;
  const searchPrompt = [result.style, result.category].filter(Boolean).join(' ');

  return (
    <div className="recognition-result" aria-live="polite">
      <div className="museum-eyebrow">{t('recognition_result_eyebrow')}</div>
      <h2>{t('detected_attributes')}</h2>
      {Boolean(result.colors?.length || result.category || result.style) && (
        <p className="muted recognition-status-line">
          {t(STATUS_LABELS[result.analysisStatus] || STATUS_LABELS.legacy)}
        </p>
      )}

      {(result.category || result.medium || result.mood) && (
        <div className="recognition-attr-grid">
          {result.category && (
            <div className="recognition-stat">
              <div className="muted">{t('recognition_category_estimate')}</div>
              <strong>{t('recognition_category_' + result.category.toLowerCase().replaceAll(' ', '_'), { defaultValue: result.category })}</strong>
            </div>
          )}
          {result.medium && (
            <div className="recognition-stat">
              <div className="muted">{t('recognition_medium_estimate')}</div>
              <strong>{result.medium}</strong>
            </div>
          )}
          {result.mood && (
            <div className="recognition-stat recognition-stat--wide">
              <div className="muted">{t('recognition_mood_estimate')}</div>
              <strong>{t(`recognition_mood_${result.mood}`, { defaultValue: result.mood })}</strong>
            </div>
          )}
        </div>
      )}

      {breakdown.length > 0 && (
        <div className="recognition-block">
          <div className="recognition-label">{t('recognition_style_breakdown')}</div>
          <div className="recognition-bars">
            {breakdown.map((item) => (
              <div key={item.name} className="recognition-bar-row">
                <div className="recognition-bar-row__head">
                  <span>{item.name}</span>
                  <strong>{item.percent}%</strong>
                </div>
                <div className="recognition-bar-track">
                  <div className="recognition-bar-fill" style={{ width: `${item.percent}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {comp && (
        <div className="recognition-block">
          <div className="recognition-label">{t('recognition_composition_title')}</div>
          <div className="recognition-metrics">
            <div className="recognition-metric-chip">
              <span>{t('recognition_tone_label')}</span>
              <strong>{t(`recognition_tone_${comp.tone}`, { defaultValue: comp.tone })}</strong>
            </div>
            <div className="recognition-metric-chip">
              <span>{t('recognition_lighting_label')}</span>
              <strong>
                {t(`recognition_lighting_${comp.lighting}`, { defaultValue: comp.lighting })}
                {comp.contrast ? ` · ${t(`recognition_contrast_${comp.contrast}`, { defaultValue: comp.contrast })}` : ''}
              </strong>
            </div>
            <div className="recognition-metric-chip">
              <span>{t('recognition_frame_label')}</span>
              <strong>
                {t(`recognition_orient_${comp.orientation}`, { defaultValue: comp.orientation })}
                {comp.aspectRatio ? ` (${comp.aspectRatio})` : ''}
              </strong>
            </div>
          </div>
        </div>
      )}

      <div className="recognition-colors">
        <div className="recognition-label-row">
          <span className="recognition-label">{t('dominant_colors')}</span>
          {copiedHex ? (
            <span className="recognition-copied-note">
              <Check size={12} /> {t('recognition_hex_copied', { hex: copiedHex })}
            </span>
          ) : (
            <span className="recognition-copy-hint">{t('recognition_copy_hex')}</span>
          )}
        </div>
        {result.colors?.length ? (
          <div className="recognition-swatches-pro" role="list" aria-label={t('dominant_colors')}>
            {result.colors.map(hex => (
              <button
                key={hex}
                type="button"
                role="listitem"
                className={`recognition-swatch-card ${copiedHex === hex ? 'is-copied' : ''}`}
                onClick={() => copyHex(hex)}
                title={`${t('recognition_copy_hex')}: ${hex}`}
              >
                <span className="recognition-swatch-card__color" style={{ background: hex }} />
                <span className="recognition-swatch-card__hex">{hex.toUpperCase()}</span>
              </button>
            ))}
          </div>
        ) : <p className="muted">{t('recognition_no_visible_colors')}</p>}
      </div>

      {searchPrompt && (
        <div className="recognition-result-footer">
          <Link to={`/ai-search?q=${encodeURIComponent(searchPrompt)}`} className="btn btn--ghost recognition-search-link">
            <Search size={14} />
            <span>{t('recognition_search_style')}</span>
          </Link>
        </div>
      )}
    </div>
  );
}

function Recommendations({ result, userId }) {
  const { t } = useTranslation();
  if (!result) return null;
  const paintings = result.recommendations || [];
  return (
    <section className="section--tight detail-similar-band">
      <div className="container recognition-similar-wrap">
        <div className="recognition-similar-head">
          <h2>{t('similar_artworks')}</h2>
          {paintings.length > 0 && (
            <p className="muted">
              {t(result.recommendationMode === 'visual' ? 'recognition_matches_visual' : 'recognition_matches_palette')}
            </p>
          )}
        </div>
        {paintings.length ? (
          <div className="recognition-similar-grid">
            {paintings.map(painting => <SimilarArtworkCard key={painting.id} painting={painting} userId={userId} />)}
          </div>
        ) : <p className="muted" role="status">{t(result.recommendationsAvailable === false
          ? 'recognition_recommendations_unavailable' : 'recognition_no_recommendations')}</p>}
      </div>
    </section>
  );
}

function SimilarArtworkCard({ painting, userId }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const favorite = useMutation({
    mutationFn: () => favoriteApi.toggle(painting.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['favorites'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['recognition', userId] });
    },
  });
  const favorited = favorite.data?.favorited ?? painting.isFavorited;
  return (
    <article className="recognition-art-card">
      <Link to={'/paintings/' + painting.slug} className="recognition-art-card__media">
        <img src={painting.thumbnailUrl || painting.imageUrl} alt={painting.title} loading="lazy" />
        <span className="recognition-art-card__badge">{painting.category?.name || t('artwork')}</span>
        {painting.matchScore != null && (
          <span className="recognition-art-card__match">
            {t('recognition_match_percent', { percent: painting.matchScore })}
          </span>
        )}
      </Link>
      <div className="recognition-art-card__body">
        <Link to={'/paintings/' + painting.slug} className="recognition-art-card__title">
          <h3>{painting.title}</h3>
        </Link>
        <p className="recognition-art-card__artist muted">{painting.artist?.name || t('unknown_artist')}</p>
      </div>
      <div className="recognition-art-card__actions">
        <Link className="btn btn--ghost recognition-art-card__detail" to={'/paintings/' + painting.slug}>
          {t('view_details')}
        </Link>
        {userId ? (
          <button
            className={`recognition-art-card__fav ${favorited ? 'is-active' : ''}`}
            type="button"
            aria-pressed={Boolean(favorited)}
            aria-label={favorited ? t('favorited') : t('favorite')}
            title={favorited ? t('favorited') : t('favorite')}
            onClick={() => favorite.mutate()}
            disabled={favorite.isPending}
          >
            <Heart size={16} fill={favorited ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <Link
            className="recognition-art-card__fav"
            to="/login"
            state={{ from: '/ai-recognition' }}
            aria-label={t('favorite')}
            title={t('favorite')}
          >
            <Heart size={16} />
          </Link>
        )}
      </div>
      {favorite.isError && <p className="form-error" role="alert">{t('recognition_favorite_error')}</p>}
    </article>
  );
}

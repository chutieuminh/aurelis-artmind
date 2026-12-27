import { Link, useNavigate } from 'react-router-dom';
import { memo, useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Check, Heart, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { favoriteApi } from '../api/endpoints.js';
import { selectIsAdmin, selectIsAuthed } from '../features/auth/authSlice.js';

function cloudinaryImage(url, width) {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/upload/')) return url;
  return url.replace('/upload/', `/upload/f_auto,q_auto,c_limit,w_${width}/`);
}

function PaintingCard({ painting, index = 0 }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const authed = useSelector(selectIsAuthed);
  const isAdmin = useSelector(selectIsAdmin);

  const [saved, setSaved] = useState(Boolean(painting.isFavorited));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setSaved(Boolean(painting.isFavorited));
  }, [painting.id, painting.isFavorited]);

  const toggleSave = useMutation({
    mutationFn: () => favoriteApi.toggle(painting.id),
    onSuccess: (res) => {
      setSaved(Boolean(res?.favorited));
      qc.invalidateQueries({ queryKey: ['favorites'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const handleSave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!authed) {
      navigate('/login', { state: { from: `/paintings/${painting.slug}` } });
      return;
    }
    if (isAdmin || toggleSave.isPending || !painting.id) return;
    toggleSave.mutate();
  };

  const handleShare = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const isDemo = import.meta.env.VITE_DEMO_MODE === 'true';
    const base = new URL(import.meta.env.BASE_URL, window.location.origin).href.replace(/\/$/, '');
    const url = isDemo
      ? `${base}/#/paintings/${painting.slug}`
      : `${base}/paintings/${painting.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard error */
    }
  };

  const tag = painting.style?.name || painting.category?.name;
  const source = painting.thumbnailUrl || painting.imageUrl;
  const image = cloudinaryImage(source, 520);
  const imageSet = source?.includes('res.cloudinary.com')
    ? `${cloudinaryImage(source, 360)} 360w, ${cloudinaryImage(source, 520)} 520w, ${cloudinaryImage(source, 720)} 720w`
    : undefined;
  const isPriority = index < 4;

  return (
    <article className="pin-card">
      <div className="pin-card__media">
        <Link to={`/paintings/${painting.slug}`} className="pin-card__img-link">
          <img
            src={image}
            srcSet={imageSet}
            onError={(event) => {
              const img = event.currentTarget;
              if (!img.dataset.usedFull && painting.imageUrl && painting.imageUrl !== source) {
                img.dataset.usedFull = '1';
                img.removeAttribute('srcset');
                img.src = painting.imageUrl;
              }
            }}
            sizes="(max-width: 720px) 48vw, (max-width: 1120px) 32vw, 24vw"
            alt={painting.title}
            loading={isPriority ? 'eager' : 'lazy'}
            decoding="async"
          />
        </Link>

        <div className="pin-card__overlay">
          <div className="pin-card__overlay-top">
            {!isAdmin && (
              <button
                type="button"
                className={`pin-save-btn ${saved ? 'is-saved' : ''}`}
                onClick={handleSave}
                disabled={toggleSave.isPending}
              >
                <Heart size={14} fill={saved ? 'currentColor' : 'none'} />
                <span>{saved ? t('favorited') : t('favorite')}</span>
              </button>
            )}
          </div>

          <div className="pin-card__overlay-bottom">
            {tag ? <span className="pin-card__pill-tag">{tag}</span> : <span />}
            <button
              type="button"
              className="pin-card__icon-btn"
              onClick={handleShare}
              aria-label={t('share')}
              title={copied ? t('link_copied') : t('share')}
            >
              {copied ? <Check size={15} /> : <Share2 size={15} />}
            </button>
          </div>
        </div>
      </div>

      <div className="pin-card__caption">
        <Link to={`/paintings/${painting.slug}`} className="pin-card__title">
          {painting.title}
        </Link>
        <div className="pin-card__artist">
          <span>{painting.artist?.name}</span>
          {painting.viewCount != null && (
            <span>{painting.viewCount.toLocaleString()} {t('views')}</span>
          )}
        </div>
      </div>
    </article>
  );
}

export default memo(PaintingCard);

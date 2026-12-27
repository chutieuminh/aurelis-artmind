import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { X, Heart, ExternalLink } from 'lucide-react';
import { favoriteApi } from '../../api/endpoints.js';
import { selectIsAdmin, selectIsAuthed } from '../../features/auth/authSlice.js';

export default function ArtworkDetailModal({ painting, onClose }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const authed = useSelector(selectIsAuthed);
  const isAdmin = useSelector(selectIsAdmin);

  const [liked, setLiked] = useState(false);

  // Fix Bug #3: Sync & reset favorite state cleanly per painting
  useEffect(() => {
    setLiked(Boolean(painting?.isFavorited));
  }, [painting?.id, painting?.isFavorited]);

  const favoriteMutation = useMutation({
    mutationFn: () => favoriteApi.toggle(painting.id),
    onSuccess: (res) => {
      setLiked(Boolean(res?.favorited));
      qc.invalidateQueries({ queryKey: ['favorites'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  if (!painting) return null;

  const detailHref = painting.slug ? `/paintings/${painting.slug}` : '/gallery';
  const canPersistFavorite = painting.source !== 'demo' && Boolean(painting.id);

  const handleToggleFavorite = () => {
    if (!authed) {
      navigate('/login', { state: { from: '/virtual-gallery' } });
      return;
    }
    if (isAdmin || favoriteMutation.isPending) return;
    if (canPersistFavorite) {
      favoriteMutation.mutate();
    } else {
      setLiked((v) => !v);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(20, 17, 14, 0.72)' }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative grid w-full max-w-5xl grid-cols-1 overflow-hidden rounded-3xl border md:grid-cols-[1.2fr,1fr]"
        style={{
          background: '#f7f4ee',
          borderColor: '#ddd5c7',
          boxShadow: '0 30px 80px rgba(0, 0, 0, 0.45)',
          color: '#1c1917',
          maxHeight: '90vh',
        }}
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full p-2 transition"
          style={{ background: 'rgba(28, 25, 23, 0.85)', color: '#fbf8f1', cursor: 'pointer' }}
        >
          <X size={18} />
        </button>

        <div className="flex items-center justify-center p-6" style={{ background: '#efeae0' }}>
          <img
            src={painting.imageUrl}
            alt={painting.title}
            className="max-h-[68vh] w-auto rounded-xl"
            style={{ boxShadow: '0 16px 40px rgba(28, 25, 23, 0.18)' }}
          />
        </div>

        <div className="overflow-y-auto p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em]" style={{ color: '#9e7838' }}>
            {painting.category || t('artwork')}
          </p>
          <h2 className="mt-2 font-serif text-3xl leading-tight" style={{ color: '#1c1917' }}>
            {painting.title}
          </h2>
          <p className="mt-1 text-sm" style={{ color: '#6b6359' }}>
            {painting.artist}
            {painting.year ? ` · ${painting.year}` : ''}
          </p>

          {painting.description && (
            <p className="mt-5 text-sm leading-relaxed" style={{ color: '#3d3730' }}>
              {painting.description}
            </p>
          )}

          <dl className="mt-6 grid grid-cols-2 gap-4 text-sm">
            <Field label={t('style')} value={painting.style} />
            <Field label={t('medium')} value={painting.medium} />
            <Field label={t('surface')} value={painting.surface} />
            <Field label={t('dimensions')} value={painting.dimensions} />
          </dl>

          <div className="mt-8 flex flex-wrap gap-3">
            {!isAdmin && (
              <button
                type="button"
                onClick={handleToggleFavorite}
                disabled={favoriteMutation.isPending}
                className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition"
                style={{
                  background: liked ? '#1c1917' : 'transparent',
                  color: liked ? '#ebd08c' : '#9e7838',
                  border: '1px solid #9e7838',
                  cursor: 'pointer',
                }}
              >
                <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
                <span>{liked ? t('favorited') : t('favorite')}</span>
              </button>
            )}
            <Link
              to={detailHref}
              className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition"
              style={{ background: '#9e7838', color: '#fbf8f1' }}
            >
              <ExternalLink size={16} />
              <span>{t('museum_view_full')}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, value }) {
  if (!value) return null;
  return (
    <div>
      <dt className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: '#9e7838' }}>
        {label}
      </dt>
      <dd className="mt-1" style={{ color: '#1c1917' }}>{value}</dd>
    </div>
  );
}

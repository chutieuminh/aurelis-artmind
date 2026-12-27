import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { favoriteApi, paintingApi, recognitionApi, userApi } from '../api/endpoints.js';
import { selectUser } from '../features/auth/authSlice.js';
import PaintingCard from '../components/PaintingCard.jsx';
import PageHero from '../components/PageHero.jsx';
import RecognitionImage from '../components/RecognitionImage.jsx';

const dashboardMenu = [
  ['overview', 'overview'],
  ['favorites', 'favorites'],
  ['recently-viewed', 'recently_viewed'],
  ['ai-recommendations', 'recommendations'],
  ['my-uploads', 'my_uploads'],
  ['recognition-history', 'recognition_history'],
];

export default function Dashboard({ embedded = false }) {
  const { t } = useTranslation();
  const user = useSelector(selectUser);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ['dashboard'], queryFn: userApi.dashboard });
  const uploads = useQuery({ queryKey: ['paintings', 'mine'], queryFn: paintingApi.mine });
  const recognitionHistory = useQuery({
    queryKey: ['recognition-history', user?.id],
    queryFn: ({ signal }) => recognitionApi.history(signal),
    enabled: Boolean(user?.id),
    retry: false,
  });
  const deleteRecognition = useMutation({
    mutationFn: (id) => recognitionApi.remove(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: ['recognition', user.id, String(id)] });
      qc.invalidateQueries({ queryKey: ['recognition-history', user.id] });
    },
  });
  const removeFavorite = useMutation({
    mutationFn: (paintingId) => favoriteApi.toggle(paintingId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['favorites'] });
    },
  });

  if (isLoading) return <div className="spinner" />;

  const {
    recentlyViewed = [],
    favorites = [],
    recommendations = [],
    collections = [],
    activity = [],
  } = data || {};
  const myUploads = uploads.data || [];

  return (
    <>
      {!embedded && (
        <PageHero
          eyebrow={t('your_space')}
          title={t('welcome_back_user', { name: user?.name?.split(' ')[0] || t('collector') })}
          rightSlot={
            <>
              <Link to="/profile?tab=upload" className="btn btn--ghost">
                <span>{t('upload')}</span>
              </Link>
              <Link to="/virtual-gallery" className="btn">
                <span>{t('virtual_gallery', { defaultValue: 'Virtual Museum' })}</span>
              </Link>
            </>
          }
        />
      )}

      <section className="section container dashboard-shell">
        <aside className="dashboard-menu" aria-label="Dashboard sections">
          {dashboardMenu.map(([id, label]) => (
            <a key={id} className="dashboard-menu__item" href={`#${id}`}>
              {t(label)}
            </a>
          ))}
        </aside>

        <div className="dashboard-content">
          <section id="overview" className="dashboard-section">
            <div className="dashboard-section__head">
              <h2>{t('overview')}</h2>
            </div>
            <div className="dashboard-stats">
              <Stat label={t('favorites')} value={favorites.length} index={0} />
              <Stat label={t('recently_viewed')} value={recentlyViewed.length} index={1} />
              <Stat label={t('recommendations')} value={recommendations.length} index={2} />
              <Stat label={t('my_uploads')} value={myUploads.length} index={3} />
            </div>

            <div className="dashboard-collections">
              <h3>{t('personal_collections')}</h3>
              {collections.length === 0 ? (
                <p className="muted">{t('no_collections')}</p>
              ) : (
                <div className="dashboard-collection-grid">
                  {collections.map((c) => (
                    <div key={c.id} className="dashboard-collection-card">
                      <h4 style={{ fontWeight: 500 }}>{c.name}</h4>
                      <p className="muted" style={{ fontSize: '0.85rem', marginTop: 4 }}>
                        {t('works_count', { count: c._count?.items ?? 0 })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section id="favorites" className="dashboard-section">
            <Row
              title={t('favorites')}
              items={favorites}
              empty={t('no_favorites_saved')}
              link="/favorites"
              linkLabel={t('view_all')}
              renderAction={(painting) => (
                <button
                  type="button"
                  className="btn btn--ghost favorite-card__remove"
                  onClick={() => removeFavorite.mutate(painting.id)}
                  disabled={removeFavorite.isPending}
                >
                  {t('remove_favorite')}
                </button>
              )}
            />
          </section>

          <section id="recently-viewed" className="dashboard-section">
            <Row title={t('recently_viewed')} items={recentlyViewed} empty={t('nothing_viewed_yet')} />
          </section>

          <section id="ai-recommendations" className="dashboard-section">
            <Row
              title={t('recommendations')}
              items={recommendations}
              empty={t('recommendations_empty')}
            />
          </section>

          <section id="my-uploads" className="dashboard-section">
            <Row
              title={t('my_uploads')}
              items={myUploads}
              empty={t('no_uploads_yet')}
              link="/upload"
              linkLabel={t('upload_artwork')}
            />
          </section>

          <section id="recognition-history" className="dashboard-section">
            <div className="dashboard-section__head">
              <h2>{t('recognition_history')}</h2>
              <Link to="/ai-recognition" className="home-text-link">
                <span>{t('run_recognition')}</span>
              </Link>
            </div>
            <RecognitionHistory
              items={recognitionHistory.data || []}
              isLoading={recognitionHistory.isLoading}
              loadFailed={recognitionHistory.isError}
              deleteFailed={deleteRecognition.isError}
              onRetry={() => recognitionHistory.refetch()}
              onDelete={(id) => deleteRecognition.mutate(id)}
              isDeleting={deleteRecognition.isPending}
            />
          </section>
        </div>

        <aside className="dashboard-activity">
          <div className="museum-eyebrow" style={{ marginBottom: 14 }}>{t('activity')}</div>
          {activity.length === 0 ? (
            <p className="muted" style={{ fontSize: '0.85rem' }}>{t('no_recent_activity')}</p>
          ) : (
            <ul style={{ listStyle: 'none', borderLeft: '1px solid rgba(212, 175, 95, 0.25)', paddingLeft: 18 }}>
              {activity.map((a) => (
                <li key={a.id} style={{ marginBottom: 18, position: 'relative' }}>
                  <span style={{
                    position: 'absolute',
                    left: -22,
                    top: 6,
                    width: 7,
                    height: 7,
                    background: 'var(--navy)',
                    borderRadius: '50%',
                  }}
                  />
                  <div style={{ fontSize: '0.88rem' }}>
                    {t('viewed_work')} <strong style={{ fontWeight: 500 }}>{a.painting?.title}</strong>
                  </div>
                  <div className="muted" style={{ fontSize: '0.74rem' }}>
                    {new Date(a.viewedAt).toLocaleString()}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>
    </>
  );
}

function Stat({ label, value, index = 0 }) {
  return (
    <motion.div
      className="dashboard-stat"
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: index * 0.06 }}
    >
      <span>{label}</span>
      <strong>{value}</strong>
    </motion.div>
  );
}

function RecognitionHistory({ items, isLoading, loadFailed, deleteFailed, onRetry, onDelete, isDeleting }) {
  const { t } = useTranslation();
  if (isLoading) return <div className="spinner" />;
  if (loadFailed) return (
    <div>
      <p className="form-error" role="alert">{t('recognition_history_error')}</p>
      <button className="btn btn--ghost" type="button" onClick={onRetry}>{t('recognition_retry')}</button>
    </div>
  );
  if (items.length === 0) return <p className="muted">{t('no_recognition_history')}</p>;

  return (
    <div className="recognition-history-list">
      {deleteFailed && <p className="form-error" role="alert">{t('recognition_delete_error')}</p>}
      {items.map((item) => (
        <article key={item.id} className="recognition-history-row museum-surface">
          {item.hasImage ? <RecognitionImage id={item.id} alt="" lazy />
            : <div className="recognition-image-placeholder">{t('recognition_image_unavailable')}</div>}
          <div>
            <h3>{t('recognition_result_eyebrow')}</h3>
            <p className="muted">{new Date(item.createdAt).toLocaleString()}</p>
          </div>
          <div>
            <span className="tag">{item.category
              ? t('recognition_category_' + item.category.toLowerCase().replaceAll(' ', '_'), { defaultValue: item.category })
              : t('unknown_category')}</span>
          </div>
          <div className="recognition-history-row__actions">
            <Link className="btn btn--ghost" to={`/ai-recognition?result=${item.id}`}>{t('view_result')}</Link>
            <button className="btn btn--ghost" type="button" onClick={() => onDelete(item.id)} disabled={isDeleting}>
              {t('delete')}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

function Row({ title, items, empty, link, linkLabel, renderAction }) {
  return (
    <div>
      <div className="dashboard-row-head">
        <h2>{title}</h2>
        {link && (
          <Link to={link} className="home-text-link">
            <span>{linkLabel}</span>
          </Link>
        )}
      </div>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <div className="grid grid--cards">
          {items.slice(0, 4).map((p, i) => (
            <div key={p.id} className={renderAction ? 'favorite-card' : undefined}>
              <PaintingCard painting={p} index={i} />
              {renderAction?.(p)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { favoriteApi } from '../api/endpoints.js';
import PaintingCard from '../components/PaintingCard.jsx';
import MasonryGrid from '../components/MasonryGrid.jsx';
import PageHero from '../components/PageHero.jsx';

export default function Favorites() {
  const { t } = useTranslation();
  const { data: favorites = [], isLoading } = useQuery({
    queryKey: ['favorites'],
    queryFn: favoriteApi.list,
  });

  return (
    <>
      <PageHero
        eyebrow={t('private_favorites')}
        title={t('favorites')}
        description={t('works_count', { count: favorites.length })}
        rightSlot={
          <Link to="/gallery" className="pin-pill">
            {t('gallery')}
          </Link>
        }
      />

      <section className="pin-feed-container" style={{ paddingTop: 28, paddingBottom: 64 }}>
        {isLoading ? (
          <div className="spinner" />
        ) : favorites.length === 0 ? (
          <div className="museum-empty-state" style={{ borderRadius: 22 }}>
            <Heart size={28} />
            <p className="muted">{t('no_favorites_saved')}</p>
            <Link to="/gallery" className="pin-hero__cta pin-hero__cta--primary">
              {t('home_cta_explore')}
            </Link>
          </div>
        ) : (
          <MasonryGrid
            items={favorites}
            renderItem={(p, i) => <PaintingCard painting={{ ...p, isFavorited: true }} index={i} />}
          />
        )}
      </section>
    </>
  );
}

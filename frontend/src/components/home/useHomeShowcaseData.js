import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { categoryApi, paintingApi } from '../../api/endpoints.js';
import catalogue from '../../demo/catalogue.json';

function resolveDemoAsset(url) {
  if (!url) return '';
  if (url.startsWith('/demo-images/') || url.startsWith('/uploads/')) {
    return `${import.meta.env.BASE_URL}${url.slice(1)}`;
  }
  return url;
}

const FALLBACK_PAINTINGS = (catalogue.paintings || []).map((p) => ({
  ...p,
  imageUrl: resolveDemoAsset(p.imageUrl),
  thumbnailUrl: resolveDemoAsset(p.thumbnailUrl),
}));

const FALLBACK_STYLES = catalogue.styles || [];

export function useHomeShowcaseData() {
  const paintingsQuery = useQuery({
    queryKey: ['home', 'featured-paintings'],
    queryFn: () => paintingApi.list({ limit: 30, sort: 'popular' }),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const stylesQuery = useQuery({
    queryKey: ['home', 'styles'],
    queryFn: categoryApi.styles,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  return useMemo(() => {
    const apiPaintings = paintingsQuery.data?.data;
    const paintings = Array.isArray(apiPaintings) && apiPaintings.length > 0
      ? apiPaintings
      : FALLBACK_PAINTINGS;

    const apiStyles = stylesQuery.data;
    const styles = Array.isArray(apiStyles) && apiStyles.length > 0
      ? apiStyles
      : FALLBACK_STYLES;

    const movements = styles.slice(0, 7).map((style, idx) => {
      const match =
        paintings.find((p) => p.style?.slug === style.slug || p.styleId === style.id) ||
        FALLBACK_PAINTINGS.find((p) => p.style?.slug === style.slug) ||
        paintings[idx % paintings.length];
      return {
        ...style,
        previewImage: match?.thumbnailUrl || match?.imageUrl || `${import.meta.env.BASE_URL}scene0.webp`,
        previewTitle: match?.title || style.name,
        previewArtist: match?.artist?.name || 'Aurelis Archive',
        count: style._count?.paintings || paintings.filter((p) => p.style?.slug === style.slug).length || 4,
      };
    });

    return {
      paintings: paintings.slice(0, 30),
      movements,
    };
  }, [paintingsQuery.data, stylesQuery.data]);
}

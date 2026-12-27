import { useCallback, useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { useInView } from 'react-intersection-observer';
import { SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paintingApi, categoryApi, artistApi } from '../api/endpoints.js';
import PaintingCard from '../components/PaintingCard.jsx';
import MasonryGrid from '../components/MasonryGrid.jsx';

const SORTS = [
  { value: 'newest', key: 'newest' },
  { value: 'popular', key: 'popular' },
  { value: 'trending', key: 'trending' },
];

const SURFACES = [
  { value: 'canvas', label: 'Canvas' },
  { value: 'panel', label: 'Panel' },
  { value: 'paper', label: 'Paper' },
  { value: 'linen', label: 'Linen' },
  { value: 'board', label: 'Board' },
];

const PAGE_SIZE = 16;
const TAXONOMY_STALE_TIME = 5 * 60 * 1000;

export default function Gallery() {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ category: '', style: '', artist: '', surface: '', color: '' });
  const [sort, setSort] = useState('newest');
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const { ref: loadMoreRef, inView } = useInView({ rootMargin: '240px' });

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const query = params.get('search') || '';
    setSearch(query);
    setSearchTerm(query.trim());
    setFilters({
      category: params.get('category') || '',
      style: params.get('style') || '',
      artist: params.get('artist') || '',
      surface: (params.get('surface') || '').toLowerCase(),
      color: params.get('color') || '',
    });
    const nextSort = params.get('sort');
    if (nextSort && SORTS.some((item) => item.value === nextSort)) setSort(nextSort);
  }, [location.search]);

  const categories = useQuery({ queryKey: ['categories'], queryFn: categoryApi.list, staleTime: TAXONOMY_STALE_TIME });
  const styles = useQuery({ queryKey: ['styles'], queryFn: categoryApi.styles, staleTime: TAXONOMY_STALE_TIME });
  const artists = useQuery({ queryKey: ['artists', 'all'], queryFn: () => artistApi.list({ limit: 50 }), staleTime: TAXONOMY_STALE_TIME });

  const queryParams = useMemo(() => {
    const p = { sort, limit: PAGE_SIZE };
    if (searchTerm) p.search = searchTerm;
    Object.entries(filters).forEach(([k, v]) => { if (v) p[k] = v; });
    return p;
  }, [sort, searchTerm, filters]);

  const {
    data, fetchNextPage, hasNextPage, isFetchingNextPage, isLoading,
  } = useInfiniteQuery({
    queryKey: ['gallery', queryParams],
    queryFn: ({ pageParam = 1, signal }) => paintingApi.list({ ...queryParams, page: pageParam }, signal),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const { page, totalPages } = lastPage.meta || {};
      return page < totalPages ? page + 1 : undefined;
    },
  });

  useEffect(() => {
    if (inView && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [inView, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const paintings = useMemo(() => data?.pages.flatMap((pg) => pg.data) || [], [data]);
  const total = data?.pages[0]?.meta?.total ?? 0;

  const activeFilterCount = useMemo(
    () => Object.values(filters).filter(Boolean).length + (searchTerm ? 1 : 0),
    [filters, searchTerm]
  );

  const updateFilter = useCallback((key, value) => {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? '' : value }));
  }, []);

  const clearAll = useCallback(() => {
    setFilters({ category: '', style: '', artist: '', surface: '', color: '' });
    setSearch('');
    setSearchTerm('');
    setSort('newest');
    navigate('/gallery', { replace: true });
  }, [navigate]);

  return (
    <section className="pin-feed-container" style={{ paddingTop: 12, paddingBottom: 64 }}>
      {/* Pinterest-style Horizontal Style & Category Pills */}
      <div className="pin-pills-bar" role="tablist" aria-label={t('style')}>
        <button
          type="button"
          className={`pin-pill ${!filters.style && !filters.category ? 'is-active' : ''}`}
          onClick={clearAll}
        >
          {t('gallery')} ({total.toLocaleString()})
        </button>

        {(styles.data || []).map((s) => (
          <button
            key={`style-${s.id}`}
            type="button"
            className={`pin-pill ${filters.style === s.slug ? 'is-active' : ''}`}
            onClick={() => updateFilter('style', s.slug)}
          >
            {s.name}
          </button>
        ))}

        {(categories.data || [])
          .filter((c) => {
            const nameLower = String(c.name || '').trim().toLowerCase();
            return !(styles.data || []).some(
              (s) => String(s.name || '').trim().toLowerCase() === nameLower
            );
          })
          .map((c) => (
            <button
              key={`cat-${c.id}`}
              type="button"
              className={`pin-pill ${filters.category === c.slug ? 'is-active' : ''}`}
              onClick={() => updateFilter('category', c.slug)}
            >
              {c.name}
            </button>
          ))}
      </div>

      {/* Compact Filter & Sort Controls Row */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`pin-pill ${moreFiltersOpen || activeFilterCount > 0 ? 'is-active' : ''}`}
            onClick={() => setMoreFiltersOpen((o) => !o)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}
          >
            <SlidersHorizontal size={14} />
            <span>
              {t('filters', { defaultValue: 'Filters' })}
              {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </span>
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              className="pin-pill"
              onClick={clearAll}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <X size={13} />
              <span>{t('clear_all')}</span>
            </button>
          )}
        </div>

        <div className="gallery-sort-wrap">
          <span className="muted" style={{ fontSize: '0.82rem' }}>{t('sort_by')}</span>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="gallery-sort-select"
            style={{ borderRadius: 999, padding: '7px 14px' }}
          >
            {SORTS.map((s) => <option key={s.value} value={s.value}>{t(s.key)}</option>)}
          </select>
        </div>
      </div>

      {/* Expandable Granular Filter Tray */}
      {moreFiltersOpen && (
        <div
          className="museum-surface"
          style={{
            borderRadius: 20,
            padding: 20,
            marginBottom: 24,
            display: 'grid',
            gap: 18,
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSearchTerm(search.trim());
            }}
            style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}
          >
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('title_or_description')}
              style={{
                flex: '1 1 240px',
                padding: '10px 16px',
                borderRadius: 999,
                border: '1px solid #d5ccbc',
                background: '#faf7f2',
                color: 'var(--dark-gray)',
              }}
            />
            <button type="submit" className="pin-login-pill" style={{ border: 0, cursor: 'pointer' }}>
              {t('search')}
            </button>
          </form>

          <div>
            <div className="gallery-filter-group__label">{t('artist')}</div>
            <div className="gallery-filter-chips">
              {(artists.data?.data || []).slice(0, 18).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`pin-pill ${filters.artist === a.slug ? 'is-active' : ''}`}
                  style={{ height: 32, padding: '0 13px', fontSize: '0.78rem' }}
                  onClick={() => updateFilter('artist', a.slug)}
                >
                  {a.name}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="gallery-filter-group__label">{t('surface')}</div>
            <div className="gallery-filter-chips">
              {SURFACES.map((s) => (
                <button
                  key={s.value}
                  type="button"
                  className={`pin-pill ${filters.surface === s.value ? 'is-active' : ''}`}
                  style={{ height: 32, padding: '0 13px', fontSize: '0.78rem' }}
                  onClick={() => updateFilter('surface', s.value)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Masonry Waterfall */}
      {isLoading ? (
        <div className="spinner" />
      ) : paintings.length === 0 ? (
        <div className="museum-empty-state" style={{ borderRadius: 22 }}>
          <p className="muted">{t('no_results')}</p>
          <button type="button" className="pin-pill is-active" onClick={clearAll}>
            {t('clear_all')}
          </button>
        </div>
      ) : (
        <>
          <MasonryGrid
            items={paintings}
            renderItem={(p, i) => <PaintingCard painting={p} index={i} />}
          />

          <div ref={loadMoreRef} className="center" style={{ marginTop: 32, minHeight: 40 }}>
            {isFetchingNextPage && <div className="spinner" />}
            {!isFetchingNextPage && hasNextPage && (
              <button type="button" className="pin-pill" onClick={() => fetchNextPage()}>
                {t('load_more')}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

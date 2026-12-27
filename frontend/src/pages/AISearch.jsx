import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { paintingApi, searchApi } from '../api/endpoints.js';
import PaintingCard from '../components/PaintingCard.jsx';
import MasonryGrid from '../components/MasonryGrid.jsx';
import PageHero from '../components/PageHero.jsx';

const FILTER_LABELS_VI = {
  category: 'Thể loại',
  style: 'Phong cách',
  artist: 'Họa sĩ',
  color: 'Màu sắc',
  surface: 'Chất liệu',
  sort: 'Sắp xếp',
  search: 'Từ khóa',
  mode: 'Chế độ',
};

const FILTER_LABELS_EN = {
  category: 'Category',
  style: 'Style',
  artist: 'Artist',
  color: 'Color',
  surface: 'Surface',
  sort: 'Sort',
  search: 'Keyword',
  mode: 'Mode',
};

const MODE_LABELS = {
  'clip-visual': { vi: 'Ngữ nghĩa hình ảnh CLIP', en: 'CLIP Visual' },
  'clip-hybrid': { vi: 'Kết hợp SQL + CLIP', en: 'Hybrid SQL + CLIP' },
};

const FALLBACK_PROMPT_KEYS = [
  'ai_fallback_blue_abstract',
  'ai_fallback_calm_paper',
  'ai_fallback_landscape',
];

export default function AISearch() {
  const { t, i18n } = useTranslation();
  const isVi = (i18n.resolvedLanguage || i18n.language || 'vi').startsWith('vi');
  const location = useLocation();
  const navigate = useNavigate();
  const activeQuery = useMemo(
    () => new URLSearchParams(location.search).get('q')?.trim() || '',
    [location.search],
  );
  const [query, setQuery] = useState(activeQuery);

  useEffect(() => {
    setQuery(activeQuery);
  }, [activeQuery]);

  const search = useQuery({
    queryKey: ['ai-search', 'results', activeQuery, isVi ? 'vi' : 'en'],
    queryFn: ({ signal }) => searchApi.nl(activeQuery, { limit: 12 }, signal),
    enabled: activeQuery.length >= 2,
    retry: false,
    staleTime: 60 * 1000,
  });

  const collection = useQuery({
    queryKey: ['ai-search', 'simple-prompts'],
    queryFn: () => paintingApi.list({ limit: 4, sort: 'popular' }),
    staleTime: 5 * 60 * 1000,
  });

  const suggestions = useMemo(() => {
    const paintings = collection.data?.data || [];
    const fromCollection = paintings.slice(0, 3).map((painting) => {
      const artist = painting.artist?.name;
      if (artist) return t('ai_prompt_artist', { artist });
      return t('ai_prompt_similar', { title: painting.title });
    });
    return fromCollection.length ? fromCollection : FALLBACK_PROMPT_KEYS.map((key) => t(key));
  }, [collection.data, t]);

  const run = (nextQuery) => {
    const value = (nextQuery ?? query).trim();
    if (value.length < 2) return;
    setQuery(value);
    if (value === activeQuery) {
      search.refetch();
    } else {
      navigate(`/ai-search?q=${encodeURIComponent(value)}`, { replace: true });
    }
  };

  const reset = () => {
    setQuery('');
    navigate('/ai-search', { replace: true });
  };

  const isLoading = activeQuery.length >= 2 && search.isFetching;
  const result = activeQuery.length >= 2 ? search.data : null;
  const lastQuery = activeQuery;
  const filters = result?.meta?.parsedFilters || {};
  const labelMap = isVi ? FILTER_LABELS_VI : FILTER_LABELS_EN;
  const activeFilters = Object.entries(filters)
    .filter(([key, value]) => value && key !== 'relaxedFrom')
    .map(([key, value]) => {
      const label = labelMap[key] || key;
      const formattedValue = key === 'mode' && MODE_LABELS[value]
        ? MODE_LABELS[value][isVi ? 'vi' : 'en']
        : String(value);
      return [key, label, formattedValue];
    });

  return (
    <>
      <PageHero
        eyebrow={t('ai_search')}
        title={t('ai_search_title')}
        description={t('ai_search_intro')}
        rightSlot={
          import.meta.env.VITE_DEMO_MODE === 'true' ? (
            <span className="museum-pill-badge">Demo Keyword Mode</span>
          ) : (
            <span className="museum-pill-badge">
              <span>ArtMind AI</span>
            </span>
          )
        }
      />

      <section className="section container ai-search-shell ai-search-shell--simple">
        <motion.div
          className="ai-search-panel ai-search-panel--simple"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <form className="ai-search-form" onSubmit={(e) => { e.preventDefault(); run(); }}>
            <div className="ai-search-box">
              <textarea
                className="ai-search-input"
                rows={1}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    run();
                  }
                }}
                placeholder={t('ai_search_placeholder')}
              />
              {query && (
                <button type="button" className="ai-search-clear" onClick={() => setQuery('')} aria-label={t('clear')}>
                  <X size={16} />
                </button>
              )}
            </div>

            <div className="ai-search-actions">
              <button className="btn" disabled={isLoading || query.trim().length < 2}>
                <span>{isLoading ? t('searching') : t('search')}</span>
              </button>
              {result && <button type="button" className="btn btn--ghost" onClick={reset}>{t('reset')}</button>}
            </div>
          </form>

          <div className="ai-search-simple-suggestions">
            <div className="ai-search-label">{t('suggestions')}</div>
            <div className="ai-search-chips">
              {suggestions.map((item) => (
                <button key={item} type="button" onClick={() => run(item)}>{item}</button>
              ))}
            </div>
          </div>
        </motion.div>

        {result?.meta?.parser === 'fallback' && (
          <p className="muted" role="status">{t('ai_search_parser_fallback')}</p>
        )}

        {result && (
          <motion.div
            className="ai-search-interpretation ai-search-interpretation--simple"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
          >
            <div>
              <div className="museum-eyebrow">{t('understood')}</div>
              <p className="muted">{lastQuery}</p>
            </div>
            <div className="ai-search-filter-list">
              {activeFilters.length === 0 ? (
                <span className="muted">{t('searching_titles')}</span>
              ) : activeFilters.map(([key, label, value]) => (
                <span key={key} className="tag">{label}: {value}</span>
              ))}
            </div>
          </motion.div>
        )}

        <div className="ai-search-results">
          {isLoading ? (
            <div className="ai-search-loading">
              {Array.from({ length: 6 }).map((_, index) => <span key={index} />)}
            </div>
          ) : result ? (
            result.data.length === 0 ? (
              <div className="ai-search-empty">
                <h2>{t('no_matching_works')}</h2>
                <p className="muted">{t('try_broader_search')}</p>
              </div>
            ) : (
              <>
                <div className="ai-search-result-head">
                  <div>
                    <div className="museum-eyebrow">{t('results')}</div>
                    <h2>{t('works_count', { count: result.meta.total })}</h2>
                  </div>
                </div>
                <MasonryGrid
                  items={result.data}
                  renderItem={(painting, index) => <PaintingCard painting={painting} index={index} />}
                />
              </>
            )
          ) : (
            <div className="ai-search-empty">
              <h2>{t('ai_search_empty_title')}</h2>
              <p className="muted">{t('ai_search_empty_example')}</p>
            </div>
          )}

          {search.isError && (
            <p className="form-error center">{t('ai_search_error')}</p>
          )}
        </div>
      </section>
    </>
  );
}

import { useEffect, useMemo, useState } from 'react';

function getColumnCount() {
  if (typeof window === 'undefined') return 4;
  const w = window.innerWidth;
  if (w <= 720) return 2;
  if (w <= 1120) return 3;
  if (w <= 1440) return 4;
  return 5;
}

export default function MasonryGrid({ items = [], renderItem, getKey }) {
  const [colCount, setColCount] = useState(getColumnCount);

  useEffect(() => {
    let rafId = 0;
    const onResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const next = getColumnCount();
        setColCount((prev) => (prev === next ? prev : next));
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const columns = useMemo(() => {
    const cols = Array.from({ length: colCount }, () => []);
    items.forEach((item, index) => {
      cols[index % colCount].push({ item, index });
    });
    return cols;
  }, [items, colCount]);

  return (
    <div
      className="pin-masonry-grid"
      style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
    >
      {columns.map((col, colIdx) => (
        <div key={colIdx} className="pin-masonry-col">
          {col.map(({ item, index }) => (
            <div key={getKey ? getKey(item, index) : item.id || item.slug || index}>
              {renderItem(item, index)}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

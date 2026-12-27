import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { recognitionApi } from '../api/endpoints.js';

export default function RecognitionImage({ id, alt, lazy = false }) {
  const { t } = useTranslation();
  const ref = useRef(null);
  const [visible, setVisible] = useState(!lazy);
  const [image, setImage] = useState(null);

  useEffect(() => {
    if (!lazy || visible) return undefined;
    if (!('IntersectionObserver' in window)) {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '150px' });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [lazy, visible]);

  useEffect(() => {
    if (!visible) return undefined;
    const controller = new AbortController();
    let url;
    recognitionApi.image(id, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ id, url });
    }).catch(() => {
      if (!controller.signal.aborted) setImage({ id, url: null });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, visible]);

  const current = image?.id === id ? image : null;
  if (current?.url) return <img src={current.url} alt={alt} />;
  return (
    <div ref={ref} className="recognition-image-placeholder" role="status">
      {current ? t('recognition_image_unavailable') : t('recognition_loading')}
    </div>
  );
}

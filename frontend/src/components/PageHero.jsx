import { motion } from 'framer-motion';

export default function PageHero({
  eyebrow,
  title,
  description,
  rightSlot,
  compact = false,
}) {
  return (
    <header className={`museum-hero ${compact ? 'museum-hero--compact' : ''}`}>
      <div className="museum-hero__glow" aria-hidden="true" />
      <div className="container museum-hero__inner">
        <motion.div
          className="museum-hero__main"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
        >
          {eyebrow && (
            <div className="museum-eyebrow">
              <span>{eyebrow}</span>
            </div>
          )}
          <h1 className="museum-hero__title">{title}</h1>
          {description && <p className="museum-hero__desc">{description}</p>}
        </motion.div>

        {rightSlot && (
          <motion.div
            className="museum-hero__right"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.72, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          >
            {rightSlot}
          </motion.div>
        )}
      </div>
    </header>
  );
}

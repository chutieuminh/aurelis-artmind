import { forwardRef, memo, useImperativeHandle, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ROOM, buildSlots } from './MuseumScene.jsx';

const MAP_W = 180;
const MAP_H = 112;
const PAD = 14;

function toMapX(x) {
  return PAD + ((x + ROOM.w / 2) / ROOM.w) * (MAP_W - PAD * 2);
}

function toMapY(z) {
  return PAD + ((z + ROOM.d / 2) / ROOM.d) * (MAP_H - PAD * 2);
}

const MuseumMinimap = forwardRef(function MuseumMinimap({ paintings, activeIndex, onSelectIndex }, ref) {
  const { t } = useTranslation();
  const slots = useMemo(() => buildSlots(paintings.length), [paintings.length]);
  const dotRef = useRef(null);
  const rayRef = useRef(null);

  // Imperative SVG DOM update — ZERO React re-renders during 3D movement!
  useImperativeHandle(ref, () => ({
    update(x, z, yaw) {
      const px = toMapX(x);
      const py = toMapY(z);
      const dx = Math.sin(yaw);
      const dy = Math.cos(yaw);
      if (dotRef.current) {
        dotRef.current.setAttribute('cx', px.toFixed(1));
        dotRef.current.setAttribute('cy', py.toFixed(1));
      }
      if (rayRef.current) {
        rayRef.current.setAttribute('x1', px.toFixed(1));
        rayRef.current.setAttribute('y1', py.toFixed(1));
        rayRef.current.setAttribute('x2', (px + dx * 14).toFixed(1));
        rayRef.current.setAttribute('y2', (py + dy * 14).toFixed(1));
      }
    },
  }), []);

  const initX = toMapX(0);
  const initY = toMapY(ROOM.d / 2 - 2.2);

  return (
    <div
      className="absolute right-4 top-4 z-20 select-none rounded-2xl p-3"
      style={{
        background: 'rgba(28, 25, 23, 0.88)',
        border: '1px solid rgba(196, 154, 82, 0.38)',
        color: '#f7f4ee',
        boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
      }}
    >
      <div
        className="mb-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em]"
        style={{ color: '#ebd08c' }}
      >
        <span>{t('museum_minimap')}</span>
        <span style={{ opacity: 0.7 }}>{paintings.length}</span>
      </div>

      <svg
        width={MAP_W}
        height={MAP_H}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="block"
        role="img"
        aria-label={t('museum_minimap')}
      >
        <rect
          x={PAD}
          y={PAD}
          width={MAP_W - PAD * 2}
          height={MAP_H - PAD * 2}
          rx={6}
          fill="#26201a"
          stroke="rgba(196, 154, 82, 0.45)"
          strokeWidth={1.2}
        />

        <rect
          x={MAP_W / 2 - 12}
          y={MAP_H / 2 - 4}
          width={24}
          height={8}
          rx={2}
          fill="rgba(196, 154, 82, 0.35)"
        />

        {slots.map((slot, idx) => {
          const cx = toMapX(slot.position[0]);
          const cy = toMapY(slot.position[2]);
          const isActive = idx === activeIndex;
          const painting = paintings[idx];
          return (
            <g
              key={painting?.id || idx}
              onClick={() => onSelectIndex(idx)}
              style={{ cursor: 'pointer' }}
            >
              <title>{painting ? `${idx + 1}. ${painting.title} — ${painting.artist}` : `#${idx + 1}`}</title>
              <circle
                cx={cx}
                cy={cy}
                r={isActive ? 5.5 : 3.6}
                fill={isActive ? '#ebd08c' : '#f7f4ee'}
                stroke="#1c1917"
                strokeWidth={1.2}
              />
            </g>
          );
        })}

        <line
          ref={rayRef}
          x1={initX}
          y1={initY}
          x2={initX}
          y2={initY - 14}
          stroke="#ebd08c"
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <circle
          ref={dotRef}
          cx={initX}
          cy={initY}
          r={4}
          fill="#9e7838"
          stroke="#fbf8f1"
          strokeWidth={1.5}
        />
      </svg>
    </div>
  );
});

export default memo(MuseumMinimap);

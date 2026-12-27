import CountUp from 'react-countup';
import Skeleton from 'react-loading-skeleton';
import { useInView } from 'react-intersection-observer';

import { cn } from '../../lib/cn';
import { colorMap } from '../../theme/dashboardTheme';

export default function MetricCard({ label, value, color = 'blue', trend, loading }) {
  const { ref, inView } = useInView({ triggerOnce: true });
  const c = colorMap[color] || colorMap.blue;

  return (
    <div ref={ref}>
      <div className="relative bg-[#121212] border border-[#242424] rounded-2xl p-4 shadow-sm overflow-hidden group cursor-default transition-transform duration-150 hover:-translate-y-0.5">
          <div
            className={cn(
              'absolute -top-6 -right-6 w-16 h-16 rounded-full opacity-20 bg-gradient-to-br',
              c.grad,
            )}
          />

          <div className="text-2xl font-bold text-[#f0e6c8] leading-none mb-1">
            {loading ? (
              <Skeleton width={60} />
            ) : inView && value != null ? (
              <CountUp end={Number(value)} duration={1.8} separator="," />
            ) : value != null ? (
              Number(value).toLocaleString()
            ) : (
              '—'
            )}
          </div>

          <div className="text-xs text-[#8a8a8a] mb-2">{label}</div>

          {trend != null && (
            <div
              className={cn(
                'text-xs font-medium',
                trend >= 0 ? 'text-[#6fbf73]' : 'text-[#e28b8b]',
              )}
            >
              {trend > 0 ? '+' : ''}
              {trend}% this month
            </div>
          )}
        </div>
    </div>
  );
}

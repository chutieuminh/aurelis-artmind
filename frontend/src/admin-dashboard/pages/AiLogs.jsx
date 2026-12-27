import { useQuery } from '@tanstack/react-query';

import { analyticsApi } from '../../api/endpoints';
import { truncate } from '../lib/cn';
import DataTable from '../components/ui/DataTable';
import StatusBadge from '../components/ui/StatusBadge';
import TableCell from '../components/ui/TableCell';
import TableRow from '../components/ui/TableRow';

const FEATURES = {
  chatbot: 'Chatbot',
  'painting-summary': 'Artwork summary',
  'search-parser': 'Search parser',
};
const REASONS = {
  not_configured: 'API key missing',
  invalid_config: 'Invalid configuration',
  credentials_rejected: 'Provider denied access',
  model_unavailable: 'Model unavailable',
  quota_exceeded: 'Quota or rate limit reached',
  timeout: 'Provider timed out',
  invalid_response: 'Incomplete or invalid response',
  provider_unavailable: 'Provider unavailable',
};

export default function AiLogs() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin', 'ailogs'],
    queryFn: analyticsApi.aiLogs,
  });
  const events = data?.events || [];
  const chats = Array.isArray(data) ? data : data?.chats || [];

  return (
    <div className="space-y-8">
    <DataTable
      title="AI provider activity"
      subtitle="Chatbot, artwork summaries, and AI search parsing"
      head={['Feature', 'Provider / model', 'Result', 'HTTP', 'Duration', 'When']}
      loading={isLoading}
      error={isError ? 'Could not load AI provider logs.' : undefined}
      rows={events.map((event, index) => {
        const meta = event.metadata || {};
        return (
          <TableRow key={event.id} i={index}>
            <TableCell>{FEATURES[meta.feature] || 'AI request'}</TableCell>
            <TableCell>{[meta.provider, meta.model].filter(Boolean).join(' / ') || '—'}</TableCell>
            <TableCell>
              <StatusBadge variant={meta.outcome === 'ok' ? 'emerald' : 'red'}>
                {meta.outcome === 'ok' ? 'Succeeded' : REASONS[meta.reason] || 'Failed'}
              </StatusBadge>
            </TableCell>
            <TableCell>{meta.upstreamStatus ?? '—'}</TableCell>
            <TableCell>{meta.durationMs == null ? '—' : `${meta.durationMs} ms`}</TableCell>
            <TableCell>{new Date(event.recordedAt).toLocaleString()}</TableCell>
          </TableRow>
        );
      })}
    />
    <DataTable
      title="Chatbot conversations"
      subtitle="Successful chatbot replies recorded by the application"
      head={['User', 'Prompt', 'Response', 'Tokens', 'When']}
      loading={isLoading}
      rows={chats.map((log, i) => (
        <TableRow key={log.id} i={i}>
          <TableCell>
            <span className="text-xs text-[#b8aa7a]">{log.user?.email || 'guest'}</span>
          </TableCell>
          <TableCell className="max-w-[200px]">
            <span className="text-xs font-mono text-[#b8aa7a] bg-[#0c0c0c] px-2 py-1 rounded-lg block truncate">
              {truncate(log.prompt, 80)}
            </span>
          </TableCell>
          <TableCell className="max-w-[240px]">
            <span className="text-xs text-[#8a8a8a] block truncate">
              {truncate(log.response, 100)}
            </span>
          </TableCell>
          <TableCell>
            <StatusBadge variant="emerald">{log.tokensUsed ?? '—'}</StatusBadge>
          </TableCell>
          <TableCell className="text-xs text-[#8a8a8a]">
            {new Date(log.createdAt).toLocaleString()}
          </TableCell>
        </TableRow>
      ))}
    />
    </div>
  );
}

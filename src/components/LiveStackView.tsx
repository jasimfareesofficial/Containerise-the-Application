import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  Plus,
  RefreshCw,
  Search,
  Server,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type { HealthInfo, ServiceRecord } from '../types';

interface LiveStackViewProps {
  health: HealthInfo | null;
  healthLoading: boolean;
  records: ServiceRecord[];
  recordsLoading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onCreateRecord: (payload: {
    service_name: string;
    image_tag: string;
    environment: string;
    notes: string;
  }) => Promise<void>;
  onUpdateStatus: (id: number, status: string) => Promise<void>;
  onDeleteRecord: (id: number) => Promise<void>;
}

const NEXT_STATUS: Record<string, string> = {
  healthy: 'active',
  active: 'restarting',
  restarting: 'healthy',
  degraded: 'healthy',
};

export function LiveStackView({
  health,
  healthLoading,
  records,
  recordsLoading,
  error,
  onRefresh,
  onCreateRecord,
  onUpdateStatus,
  onDeleteRecord,
}: LiveStackViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [envFilter, setEnvFilter] = useState<'all' | 'production' | 'compose' | 'staging'>('all');
  const [serviceName, setServiceName] = useState('');
  const [imageTag, setImageTag] = useState('redis:7-alpine');
  const [environment, setEnvironment] = useState('production');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const filteredRecords = records.filter((item) => {
    const matchesEnv = envFilter === 'all' || item.environment === envFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.service_name.toLowerCase().includes(q) ||
      item.image_tag.toLowerCase().includes(q) ||
      item.notes.toLowerCase().includes(q);
    return matchesEnv && matchesSearch;
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!serviceName.trim() || !imageTag.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onCreateRecord({
        service_name: serviceName.trim(),
        image_tag: imageTag.trim(),
        environment,
        notes: notes.trim() || 'Registered via HarborStack API',
      });
      setServiceName('');
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-sky-700">Live Full-Stack Runtime</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            Express API &amp; Database Persistence Console
          </h1>
          <p className="mt-2 text-base text-slate-600 leading-relaxed">
            Inspect the live <code className="text-sm text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">/api/health</code> endpoint and create, update, or remove container records through <code className="text-sm text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded">/api/records</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={healthLoading}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${healthLoading ? 'animate-spin' : ''}`} />
          <span>Probe Health</span>
        </button>
      </div>

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Database Engine</span>
            <Database className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 flex items-center gap-2">
            {health?.storageMode === 'postgres' ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-lg font-semibold text-slate-900">PostgreSQL 16</span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-lg font-semibold text-slate-900">Local File Store</span>
              </>
            )}
          </div>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {health?.storageMode === 'postgres'
              ? `Connected (${health.dbLatencyMs ?? 1} ms)`
              : 'Preview fallback (Postgres activates in Compose)'}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Runtime Target</span>
            <Server className="w-4 h-4 text-slate-400" />
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900 font-mono tabular-nums">
            {health ? `Node ${health.nodeVersion}` : 'Checking...'}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {health ? `${health.environment} · Port ${health.port}` : 'Loading environment'}
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Persisted Records</span>
            <span className="font-mono text-xs text-slate-400">SQL / JSON</span>
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900 font-mono tabular-nums">
            {records.length} services
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Survives container restarts via volume
          </p>
        </div>

        <div className="p-5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Server Uptime</span>
            <span className="font-mono text-xs text-slate-400">PID 1</span>
          </div>
          <div className="mt-2 text-lg font-semibold text-slate-900 font-mono tabular-nums">
            {health ? `${health.uptimeSeconds}s` : '—'}
          </div>
          <p className="mt-1 text-xs text-slate-500 truncate" title={health?.databaseTarget}>
            Target: {health?.databaseTarget ?? 'Loading...'}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main Split: Add Record Form + Persisted Registry Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Add Record Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-slate-900">Write Record to Database</h2>
            <p className="mt-1 text-xs text-slate-500 leading-relaxed">
              Submits a <code className="font-mono text-slate-700">POST /api/records</code> request to verify live persistence across page reloads and container restarts.
            </p>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="service-name" className="block text-xs font-medium text-slate-700 mb-1">
                Service Name
              </label>
              <input
                id="service-name"
                type="text"
                required
                placeholder="e.g. redis-cache"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label htmlFor="image-tag" className="block text-xs font-medium text-slate-700 mb-1">
                Container Image Tag
              </label>
              <input
                id="image-tag"
                type="text"
                required
                placeholder="e.g. redis:7-alpine"
                value={imageTag}
                onChange={(e) => setImageTag(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
              />
            </div>

            <div>
              <label htmlFor="env-select" className="block text-xs font-medium text-slate-700 mb-1">
                Environment
              </label>
              <select
                id="env-select"
                value={environment}
                onChange={(e) => setEnvironment(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
              >
                <option value="production">production</option>
                <option value="compose">compose</option>
                <option value="staging">staging</option>
              </select>
            </div>

            <div>
              <label htmlFor="service-notes" className="block text-xs font-medium text-slate-700 mb-1">
                Configuration Notes
              </label>
              <textarea
                id="service-notes"
                rows={2}
                placeholder="Port mapping, volume mount, or env vars..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-600/20 focus:border-sky-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !serviceName.trim() || !imageTag.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? 'Saving Record...' : 'Persist Service Record'}</span>
          </button>
        </form>

        {/* Right: Data Grid */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(['all', 'production', 'compose', 'staging'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setEnvFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    envFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab.charAt(0).toUpperCase() + tab.slice(1)}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Filter persisted records"
                placeholder="Search service or image..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-sky-600"
              />
            </div>
          </div>

          {recordsLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3].map((row) => (
                <div key={row} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No matching service records</p>
              <p className="mt-1 text-xs text-slate-500">
                Add a record on the left or clear your search filter to inspect database rows.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 bg-slate-50/70">
                    <th className="py-2.5 px-4">ID</th>
                    <th className="py-2.5 px-4">Service &amp; Image</th>
                    <th className="py-2.5 px-4">Environment</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredRecords.map((item) => {
                    const isNominal = item.status === 'healthy' || item.status === 'active';
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                          #{item.id}
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium text-slate-900">{item.service_name}</div>
                          <div className="text-xs font-mono text-slate-500 mt-0.5">
                            {item.image_tag}
                            {item.notes ? ` · ${item.notes}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-600">{item.environment}</td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStatus(item.id, NEXT_STATUS[item.status] ?? 'healthy')
                            }
                            title="Click to cycle status"
                            className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer whitespace-nowrap ${
                              isNominal ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isNominal ? (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{item.status}</span>
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => onDeleteRecord(item.id)}
                            aria-label={`Delete ${item.service_name}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Raw Health Payload Footer */}
          <div className="p-4 bg-slate-50 border-t border-slate-200">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
              <span className="font-medium text-slate-700">GET /api/health response</span>
              <span className="font-mono tabular-nums">{health?.timestamp ?? '—'}</span>
            </div>
            <pre className="text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded-lg p-3 overflow-x-auto">
              {JSON.stringify(health ?? { status: 'loading' }, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

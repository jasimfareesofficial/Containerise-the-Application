import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ComposeStudioView } from './components/ComposeStudioView';
import { LiveStackView } from './components/LiveStackView';
import { RunbookChecklistView } from './components/RunbookChecklistView';
import { TopologyLabView } from './components/TopologyLabView';
import type { HealthInfo, ServiceRecord } from './types';
import { downloadRepositoryZip } from './utils/dockerGenerators';

type ActiveView = 'live' | 'topology' | 'studio' | 'runbook';

const NAV_ITEMS: Array<{ id: ActiveView; label: string }> = [
  { id: 'live', label: 'Live Stack' },
  { id: 'topology', label: 'Topology Lab' },
  { id: 'studio', label: 'Compose Studio' },
  { id: 'runbook', label: 'Runbook' },
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('live');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(true);
  const [repoFiles, setRepoFiles] = useState<Record<string, string>>({});
  const [repoLoading, setRepoLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloadingPack, setDownloadingPack] = useState(false);

  const loadData = useCallback(async () => {
    setHealthLoading(true);
    setRecordsLoading(true);
    setError(null);
    try {
      const [healthRes, recordsRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/records'),
      ]);
      if (!healthRes.ok || !recordsRes.ok) {
        throw new Error('Unable to reach HarborStack API endpoints.');
      }
      const healthData = (await healthRes.json()) as HealthInfo;
      const recordsData = (await recordsRes.json()) as { records: ServiceRecord[] };
      setHealth(healthData);
      setRecords(recordsData.records ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stack state.');
    } finally {
      setHealthLoading(false);
      setRecordsLoading(false);
    }
  }, []);

  const loadRepoFiles = useCallback(async () => {
    setRepoLoading(true);
    try {
      const res = await fetch('/api/repo-files');
      if (res.ok) {
        const data = (await res.json()) as { files: Record<string, string> };
        setRepoFiles(data.files ?? {});
      }
    } catch {
      // fallback generator handles empty map cleanly
    } finally {
      setRepoLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    void loadRepoFiles();
  }, [loadData, loadRepoFiles]);

  async function handleCreateRecord(payload: {
    service_name: string;
    image_tag: string;
    environment: string;
    notes: string;
  }) {
    setError(null);
    const res = await fetch('/api/records', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? 'Failed to save record.');
      return;
    }
    const data = (await res.json()) as { record: ServiceRecord };
    setRecords((prev) => [data.record, ...prev]);
  }

  async function handleUpdateStatus(id: number, status: string) {
    setError(null);
    const res = await fetch(`/api/records/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setError('Failed to update service status.');
      return;
    }
    const data = (await res.json()) as { record: ServiceRecord };
    setRecords((prev) => prev.map((item) => (item.id === id ? data.record : item)));
  }

  async function handleDeleteRecord(id: number) {
    setError(null);
    const res = await fetch(`/api/records/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      setError('Failed to delete service record.');
      return;
    }
    setRecords((prev) => prev.filter((item) => item.id !== id));
  }

  async function handleHeaderDownload() {
    setDownloadingPack(true);
    try {
      if (Object.keys(repoFiles).length > 0) {
        await downloadRepositoryZip('harborstack-docker-pack.zip', repoFiles);
      } else {
        setActiveView('studio');
      }
    } finally {
      setDownloadingPack(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#live"
            onClick={(e) => {
              e.preventDefault();
              setActiveView('live');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            HarborStack
          </a>

          <nav
            aria-label="Primary sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-sky-600 text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleHeaderDownload}
              disabled={downloadingPack}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloadingPack ? 'Bundling...' : 'Download Pack'}</span>
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === item.id
                  ? 'bg-sky-50 text-sky-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
        {activeView === 'live' && (
          <LiveStackView
            health={health}
            healthLoading={healthLoading}
            records={records}
            recordsLoading={recordsLoading}
            error={error}
            onRefresh={loadData}
            onCreateRecord={handleCreateRecord}
            onUpdateStatus={handleUpdateStatus}
            onDeleteRecord={handleDeleteRecord}
          />
        )}

        {activeView === 'topology' && <TopologyLabView />}

        {activeView === 'studio' && (
          <ComposeStudioView repoFiles={repoFiles} repoLoading={repoLoading} />
        )}

        {activeView === 'runbook' && <RunbookChecklistView />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>HarborStack · Multi-stage Docker &amp; PostgreSQL Compose Reference</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('studio')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Dockerfile &amp; Compose
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveView('runbook')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              One-Command Runbook
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

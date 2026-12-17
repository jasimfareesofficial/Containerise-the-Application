import { useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import type { ComposeConfig } from '../types';
import {
  downloadRepositoryZip,
  estimateImageMetrics,
  generateDockerArtifacts,
} from '../utils/dockerGenerators';

interface ComposeStudioViewProps {
  repoFiles: Record<string, string>;
  repoLoading: boolean;
}

type FileTab =
  | 'Dockerfile'
  | '.dockerignore'
  | 'docker-compose.yml'
  | '.env.example'
  | 'README.md';

const FILE_TABS: FileTab[] = [
  'Dockerfile',
  '.dockerignore',
  'docker-compose.yml',
  '.env.example',
  'README.md',
];

export function ComposeStudioView({ repoFiles, repoLoading }: ComposeStudioViewProps) {
  const [sourceMode, setSourceMode] = useState<'disk' | 'customizer'>('disk');
  const [activeFile, setActiveFile] = useState<FileTab>('Dockerfile');
  const [copiedFile, setCopiedFile] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const [config, setConfig] = useState<ComposeConfig>({
    appName: 'harborstack',
    baseImage: 'node:22-alpine',
    appPort: 3000,
    dbEngine: 'postgres:16-alpine',
    dbName: 'harborstack',
    dbUser: 'harbor',
    dbPort: 5432,
    multiStage: true,
    nonRootUser: true,
    healthcheck: true,
  });

  const generated = generateDockerArtifacts(config);
  const metrics = estimateImageMetrics(config);

  const customFileMap: Record<FileTab, string> = {
    Dockerfile: generated.dockerfile,
    '.dockerignore': generated.dockerignore,
    'docker-compose.yml': generated.composeYml,
    '.env.example': generated.envExample,
    'README.md': generated.readmeMd,
  };

  const displayedContent =
    sourceMode === 'disk'
      ? repoFiles[activeFile] ?? (repoLoading ? 'Loading repository file...' : customFileMap[activeFile])
      : customFileMap[activeFile];

  async function handleCopy() {
    await navigator.clipboard.writeText(displayedContent);
    setCopiedFile(activeFile);
    window.setTimeout(() => setCopiedFile(null), 1600);
  }

  async function handleDownloadZip() {
    setDownloading(true);
    try {
      const filesToBundle =
        sourceMode === 'disk' && Object.keys(repoFiles).length > 0
          ? repoFiles
          : {
              Dockerfile: generated.dockerfile,
              '.dockerignore': generated.dockerignore,
              'docker-compose.yml': generated.composeYml,
              '.env.example': generated.envExample,
              'README.md': generated.readmeMd,
            };
      await downloadRepositoryZip(`${config.appName || 'harborstack'}-docker-pack.zip`, filesToBundle);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-sky-700">Repository &amp; Configurator</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            Dockerfile, Compose &amp; Environment Files
          </h1>
          <p className="mt-2 text-base text-slate-600 leading-relaxed">
            Inspect the actual containerization files saved in this repository or customize base images, ports, and database settings to export a tailored bundle.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start shrink-0">
          <button
            type="button"
            onClick={() => setSourceMode('disk')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sourceMode === 'disk'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Active Repo Files
          </button>
          <button
            type="button"
            onClick={() => setSourceMode('customizer')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              sourceMode === 'customizer'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Interactive Customizer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Controls or File Tree Summary */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {sourceMode === 'disk' ? (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Repository Deliverables</h2>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  These files are written directly in the workspace root and ready for GitHub submission and <code className="font-mono">docker compose up --build</code>.
                </p>
              </div>

              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {FILE_TABS.map((file) => (
                  <button
                    key={file}
                    type="button"
                    onClick={() => setActiveFile(file)}
                    className={`w-full py-3 px-2 text-left flex items-center justify-between transition-colors cursor-pointer ${
                      activeFile === file ? 'text-sky-700 font-semibold' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 text-sm font-mono">
                      <FileCode2 className="w-4 h-4 shrink-0" />
                      <span>{file}</span>
                    </span>
                    <span className="text-xs text-slate-400 font-mono tabular-nums">
                      {repoFiles[file] ? `${repoFiles[file].split('\n').length} lines` : '—'}
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Stack Parameters</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Adjust base image, ports, and security hardening to preview size and YAML changes live.
                </p>
              </div>

              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <label htmlFor="cfg-app-name" className="block text-xs font-medium text-slate-700 mb-1">
                    Project Name
                  </label>
                  <input
                    id="cfg-app-name"
                    type="text"
                    value={config.appName}
                    onChange={(e) => setConfig({ ...config, appName: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-sky-600"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-base-image" className="block text-xs font-medium text-slate-700 mb-1">
                      Base Image
                    </label>
                    <select
                      id="cfg-base-image"
                      value={config.baseImage}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          baseImage: e.target.value as ComposeConfig['baseImage'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="node:22-alpine">node:22-alpine</option>
                      <option value="node:20-alpine">node:20-alpine</option>
                      <option value="node:22-slim">node:22-slim</option>
                      <option value="node:22">node:22 (full)</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-app-port" className="block text-xs font-medium text-slate-700 mb-1">
                      App Port
                    </label>
                    <input
                      id="cfg-app-port"
                      type="number"
                      min={1024}
                      max={65535}
                      value={config.appPort}
                      onChange={(e) =>
                        setConfig({ ...config, appPort: Number(e.target.value) || 3000 })
                      }
                      className="w-full px-2.5 py-1.5 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cfg-db-engine" className="block text-xs font-medium text-slate-700 mb-1">
                      Database Image
                    </label>
                    <select
                      id="cfg-db-engine"
                      value={config.dbEngine}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          dbEngine: e.target.value as ComposeConfig['dbEngine'],
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="postgres:16-alpine">postgres:16-alpine</option>
                      <option value="postgres:15-alpine">postgres:15-alpine</option>
                      <option value="mysql:8.4">mysql:8.4</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="cfg-db-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Database Name
                    </label>
                    <input
                      id="cfg-db-name"
                      type="text"
                      value={config.dbName}
                      onChange={(e) => setConfig({ ...config, dbName: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="pt-2 space-y-2">
                  <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                    <span>Multi-stage build (smaller image)</span>
                    <input
                      type="checkbox"
                      checked={config.multiStage}
                      onChange={(e) => setConfig({ ...config, multiStage: e.target.checked })}
                      className="accent-sky-600 w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                    <span>Non-root runtime user</span>
                    <input
                      type="checkbox"
                      checked={config.nonRootUser}
                      onChange={(e) => setConfig({ ...config, nonRootUser: e.target.checked })}
                      className="accent-sky-600 w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                    <span>Service healthchecks</span>
                    <input
                      type="checkbox"
                      checked={config.healthcheck}
                      onChange={(e) => setConfig({ ...config, healthcheck: e.target.checked })}
                      className="accent-sky-600 w-4 h-4"
                    />
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-slate-500">Estimated Image Size</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {metrics.estimatedMb} MB ({metrics.savingsPct}% smaller)
                </span>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={downloading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
          >
            <Download className="w-4 h-4" />
            <span>{downloading ? 'Preparing ZIP...' : 'Download Container Bundle (.zip)'}</span>
          </button>
        </div>

        {/* Right: Code Viewer */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50">
            <div className="flex items-center gap-1 overflow-x-auto">
              {FILE_TABS.map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveFile(tab)}
                  className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeFile === tab
                      ? 'bg-white text-slate-900 font-semibold shadow-sm border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedFile === activeFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy File</span>
                </>
              )}
            </button>
          </div>

          <pre className="p-5 text-xs sm:text-sm font-mono text-slate-100 bg-slate-900 overflow-x-auto leading-relaxed min-h-[420px]">
            <code>{displayedContent}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}

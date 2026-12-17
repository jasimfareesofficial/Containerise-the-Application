import { useState, useEffect } from 'react';
import { Camera, Check, CheckSquare, Copy, RotateCcw, Square, Terminal } from 'lucide-react';
import type { ChecklistItem } from '../types';

const STORAGE_KEY = 'harborstack_passing_checklist_v1';

const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 'dockerfile-alpine',
    category: 'Step 1 · Dockerfile & .dockerignore',
    title: 'Multi-stage Dockerfile built on small base image (node:22-alpine)',
    detail: 'Separates Vite build tools from the lean production runner and runs as non-root appuser.',
    command: 'docker build -t harborstack-app .',
  },
  {
    id: 'dockerignore',
    category: 'Step 1 · Dockerfile & .dockerignore',
    title: '.dockerignore excludes node_modules, .env, .git, and build caches',
    detail: 'Prevents secret leaks and keeps build context upload fast.',
  },
  {
    id: 'compose-db',
    category: 'Step 2 · Multi-Service Compose',
    title: 'docker-compose.yml runs app and postgres:16-alpine together',
    detail: 'Connects services over app-network with pgdata persistent volume and pg_isready healthcheck.',
  },
  {
    id: 'env-vars',
    category: 'Step 2 · Multi-Service Compose',
    title: 'Settings and credentials passed via environment variables (.env.example)',
    detail: 'Uses POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB, PORT, and DATABASE_URL without hardcoding secrets.',
    command: 'cp .env.example .env',
  },
  {
    id: 'one-command',
    category: 'Step 3 · Runbook & Proof',
    title: 'Build and start the entire stack with one command',
    detail: 'Verify both containers build cleanly and report healthy status.',
    command: 'docker compose up --build',
  },
  {
    id: 'persistence-test',
    category: 'Step 3 · Runbook & Proof',
    title: 'Verify database persistence across container restarts',
    detail: 'Create a record in the UI, restart the app container, and confirm the record remains stored in Postgres.',
    command: 'docker compose restart app',
  },
  {
    id: 'screenshots',
    category: 'Step 3 · Runbook & Proof',
    title: 'Capture working screenshots and link them in README.md',
    detail: 'Include terminal output, docker compose ps, and the browser showing /api/health connected to postgres.',
  },
];

const ONE_COMMAND_STEPS = [
  {
    label: '1. Copy environment template',
    cmd: 'cp .env.example .env',
  },
  {
    label: '2. Build and start app + PostgreSQL in one command',
    cmd: 'docker compose up --build',
  },
  {
    label: '3. Verify both containers are healthy (second terminal)',
    cmd: 'docker compose ps',
  },
  {
    label: '4. Inspect live database health JSON',
    cmd: 'curl http://localhost:3000/api/health',
  },
  {
    label: '5. Stop containers while preserving database volume',
    cmd: 'docker compose down',
  },
];

export function RunbookChecklistView() {
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return ['dockerfile-alpine', 'dockerignore', 'compose-db', 'env-vars'];
  });
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(completed));
    } catch {
      // ignore storage errors
    }
  }, [completed]);

  function toggleItem(id: string) {
    setCompleted((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function copyCommand(cmd: string) {
    await navigator.clipboard.writeText(cmd);
    setCopiedCmd(cmd);
    window.setTimeout(() => setCopiedCmd(null), 1500);
  }

  const progressPct = Math.round((completed.length / CHECKLIST_ITEMS.length) * 100);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-sky-700">Submission Runbook</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            One-Command Setup &amp; Passing Checklist
          </h1>
          <p className="mt-2 text-base text-slate-600 leading-relaxed">
            Follow these exact terminal commands to build the multi-service stack locally, verify PostgreSQL persistence, and prepare your single repository submission link.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCompleted([])}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Reset Checklist</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Checklist */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Passing Requirements</h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {completed.length} of {CHECKLIST_ITEMS.length} verified ({progressPct}%)
              </p>
            </div>
            <div className="w-36 h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-sky-600 rounded-full transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {CHECKLIST_ITEMS.map((item) => {
              const checked = completed.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="p-4 sm:p-5 flex items-start gap-3.5 hover:bg-slate-50/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => toggleItem(item.id)}
                    aria-pressed={checked}
                    aria-label={`Mark ${item.title}`}
                    className="mt-0.5 text-sky-600 hover:text-sky-700 cursor-pointer shrink-0"
                  >
                    {checked ? (
                      <CheckSquare className="w-5 h-5" />
                    ) : (
                      <Square className="w-5 h-5 text-slate-400" />
                    )}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium text-slate-500">{item.category}</div>
                    <button
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className={`mt-0.5 text-left text-sm font-semibold cursor-pointer ${
                        checked ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </button>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{item.detail}</p>
                    {item.command && (
                      <div className="mt-2 inline-flex items-center gap-2 bg-slate-100 border border-slate-200 rounded-md px-2.5 py-1">
                        <code className="text-xs font-mono text-slate-800">{item.command}</code>
                        <button
                          type="button"
                          onClick={() => copyCommand(item.command!)}
                          aria-label={`Copy ${item.command}`}
                          className="text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          {copiedCmd === item.command ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Terminal Commands & Screenshot Guide */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-sky-600" />
              <h2 className="text-base font-semibold text-slate-900">Terminal Runbook</h2>
            </div>

            <div className="space-y-3 pt-1">
              {ONE_COMMAND_STEPS.map((step) => (
                <div key={step.cmd} className="space-y-1">
                  <div className="text-xs font-medium text-slate-600">{step.label}</div>
                  <div className="flex items-center justify-between gap-2 bg-slate-900 text-slate-100 rounded-lg px-3 py-2">
                    <code className="text-xs font-mono truncate">{step.cmd}</code>
                    <button
                      type="button"
                      onClick={() => copyCommand(step.cmd)}
                      aria-label={`Copy command ${step.cmd}`}
                      className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
                    >
                      {copiedCmd === step.cmd ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-sky-600" />
              <h2 className="text-base font-semibold text-slate-900">Screenshots to Include</h2>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Add these three screenshots to your GitHub <code className="font-mono">README.md</code> so reviewers can verify everything from one link:
            </p>
            <ol className="space-y-2 pt-1 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
              <li>
                <span className="font-semibold text-slate-900">Build &amp; startup logs</span> showing <code className="font-mono">docker compose up --build</code> with both containers starting cleanly.
              </li>
              <li>
                <span className="font-semibold text-slate-900">Healthy status output</span> from <code className="font-mono">docker compose ps</code> showing <code className="font-mono">harborstack-db (healthy)</code>.
              </li>
              <li>
                <span className="font-semibold text-slate-900">Browser proof</span> of <code className="font-mono">http://localhost:3000</code> showing PostgreSQL 16 connected and a newly persisted service record.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

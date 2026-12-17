import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  HardDrive,
  Layers,
  Network,
  Play,
  RotateCcw,
  Server,
  SkipForward,
} from 'lucide-react';

interface StageSpec {
  id: number;
  title: string;
  command: string;
  summary: string;
  activeNodes: Array<'host' | 'ignore' | 'app' | 'db' | 'network' | 'volume'>;
  envFocus: string[];
}

const STAGES: StageSpec[] = [
  {
    id: 1,
    title: 'Stage 1: Build Context Filter',
    command: 'Reading .dockerignore',
    summary:
      'Docker excludes node_modules, .env secrets, .git, and local data/ before sending the build context to the daemon.',
    activeNodes: ['host', 'ignore'],
    envFocus: ['Excluded: .env', 'Excluded: node_modules', 'Excluded: .git'],
  },
  {
    id: 2,
    title: 'Stage 2: Multi-Stage Alpine Build',
    command: 'docker build -t harborstack-app .',
    summary:
      'Stage 1 (builder) compiles the React bundle with Vite. Stage 2 (runner) copies only dist/, server.ts, and production dependencies onto node:22-alpine.',
    activeNodes: ['app'],
    envFocus: ['FROM node:22-alpine AS runner', 'NODE_ENV=production', 'USER appuser (non-root)'],
  },
  {
    id: 3,
    title: 'Stage 3: Network & Volume Provisioning',
    command: 'docker compose up --build',
    summary:
      'Compose creates the isolated bridge network app-network and mounts the named volume pgdata to /var/lib/postgresql/data so data survives restarts.',
    activeNodes: ['network', 'volume', 'db'],
    envFocus: ['Network: app-network (bridge)', 'Volume: pgdata -> /var/lib/postgresql/data'],
  },
  {
    id: 4,
    title: 'Stage 4: Database Healthcheck Gate',
    command: 'pg_isready -U harbor -d harborstack',
    summary:
      'The db container starts first. Compose waits until pg_isready passes (condition: service_healthy) before launching the Express app container.',
    activeNodes: ['db', 'network'],
    envFocus: ['POSTGRES_USER=harbor', 'POSTGRES_DB=harborstack', 'Healthcheck: passing'],
  },
  {
    id: 5,
    title: 'Stage 5: Live Multi-Service Traffic',
    command: 'GET http://localhost:3000/api/records',
    summary:
      'Browser requests hit localhost:3000, mapped into the app container. Express queries Postgres over internal DNS hostname db:5432 using DATABASE_URL.',
    activeNodes: ['host', 'network', 'app', 'db', 'volume'],
    envFocus: ['PORT=3000 -> 3000', 'DATABASE_URL=postgresql://harbor:••••@db:5432/harborstack'],
  },
];

const BASE_IMAGE_COMPARISON = [
  { label: 'node:22 (Full Debian)', sizeMb: 1090, note: 'Includes full Debian toolchain & compilers' },
  { label: 'node:22-slim', sizeMb: 225, note: 'Minimal Debian runtime without build tools' },
  { label: 'node:22-alpine (Single-Stage)', sizeMb: 320, note: 'Alpine Linux + devDependencies left in image' },
  { label: 'node:22-alpine (Multi-Stage)', sizeMb: 168, note: 'Target setup: dist + prod deps only' },
];

export function TopologyLabView() {
  const [stageIndex, setStageIndex] = useState(4);
  const [selectedNode, setSelectedNode] = useState<'app' | 'db' | 'network' | 'volume'>('app');
  const [isPlaying, setIsPlaying] = useState(false);

  const stage = STAGES[stageIndex];

  function handleStepForward() {
    setStageIndex((prev) => (prev + 1) % STAGES.length);
  }

  function handlePlayCycle() {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    let current = 0;
    setStageIndex(0);
    const timer = window.setInterval(() => {
      current += 1;
      if (current >= STAGES.length) {
        window.clearInterval(timer);
        setIsPlaying(false);
        return;
      }
      setStageIndex(current);
    }, 1100);
  }

  function isActive(node: 'host' | 'ignore' | 'app' | 'db' | 'network' | 'volume'): boolean {
    return stage.activeNodes.includes(node);
  }

  const nodeDetails: Record<
    'app' | 'db' | 'network' | 'volume',
    { title: string; subtitle: string; facts: string[] }
  > = {
    app: {
      title: 'app Service (harborstack-app)',
      subtitle: 'node:22-alpine · Non-root user · Port 3000',
      facts: [
        'Receives PORT, NODE_ENV, and DATABASE_URL via Compose environment block.',
        'Depends on db with condition: service_healthy to avoid startup race conditions.',
        'Runs built Vite frontend and Express API inside one lightweight container.',
      ],
    },
    db: {
      title: 'db Service (harborstack-db)',
      subtitle: 'postgres:16-alpine · Port 5432 · Healthchecked',
      facts: [
        'Configured dynamically via POSTGRES_USER, POSTGRES_PASSWORD, and POSTGRES_DB.',
        'Reachable from the app container by service DNS name `db` on port 5432.',
        'Runs pg_isready every 5s so dependent services know when TCP + SQL are ready.',
      ],
    },
    network: {
      title: 'Bridge Network (app-network)',
      subtitle: 'Docker Compose internal DNS & isolation',
      facts: [
        'Automatically maps container service names (`app`, `db`) to internal IP addresses.',
        'Eliminates hardcoded localhost references between separate containers.',
        'Only ports explicitly published in `ports:` are exposed to the host machine.',
      ],
    },
    volume: {
      title: 'Named Volume (pgdata)',
      subtitle: 'Mounted at /var/lib/postgresql/data',
      facts: [
        'Decouples database files from the ephemeral container filesystem.',
        'Persists rows across `docker compose restart`, `docker compose down`, and rebuilds.',
        'Only deleted if you explicitly run `docker compose down -v`.',
      ],
    },
  };

  return (
    <div className="space-y-8">
      <div className="max-w-2xl">
        <p className="text-sm font-medium text-sky-700">Interactive Container Simulation</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
          Multi-Service Compose Topology &amp; Layer Lab
        </h1>
        <p className="mt-2 text-base text-slate-600 leading-relaxed">
          Step through how Docker builds a small Alpine image, isolates secrets with <code className="text-sm font-mono bg-slate-100 px-1.5 py-0.5 rounded">.dockerignore</code>, and wires the app and database together over a Compose bridge network.
        </p>
      </div>

      {/* Two-Zone Sandbox Layout (65% Stage / 35% Control Deck) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive Topology Stage */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-semibold text-slate-900">{stage.title}</h2>
              <p className="text-xs font-mono text-slate-500 mt-0.5">{stage.command}</p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePlayCycle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-600 rounded-lg hover:bg-sky-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{isPlaying ? 'Playing...' : 'Play Lifecycle'}</span>
              </button>
              <button
                type="button"
                onClick={handleStepForward}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Step</span>
              </button>
              <button
                type="button"
                onClick={() => setStageIndex(0)}
                aria-label="Reset simulation"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Interactive Architecture Map */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-5">
            {/* Row 1: Host & .dockerignore Gate */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div
                className={`p-4 rounded-lg border transition-colors ${
                  isActive('host')
                    ? 'bg-white border-sky-500 shadow-sm'
                    : 'bg-white/60 border-slate-200 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Host Machine</span>
                  <span className="font-mono text-xs text-slate-600 tabular-nums">localhost:3000</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  Browser &amp; Docker CLI
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Injects <code className="font-mono">.env</code> variables into Compose and forwards port 3000.
                </p>
              </div>

              <div
                className={`p-4 rounded-lg border transition-colors ${
                  isActive('ignore')
                    ? 'bg-white border-sky-500 shadow-sm'
                    : 'bg-white/60 border-slate-200 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">Build Context Gate</span>
                  <span className="font-mono text-xs text-slate-600">.dockerignore</span>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900">
                  Excludes Local Secrets &amp; Caches
                </p>
                <p className="mt-1 text-xs font-mono text-slate-600">
                  node_modules · .env · .git · dist
                </p>
              </div>
            </div>

            {/* Bridge Network Band */}
            <button
              type="button"
              onClick={() => setSelectedNode('network')}
              className={`w-full text-left px-4 py-3 rounded-lg border transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-2 ${
                isActive('network')
                  ? 'bg-sky-50 border-sky-300 text-sky-950'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2">
                <Network className="w-4 h-4 text-sky-600 shrink-0" />
                <span className="text-xs font-semibold">Docker Bridge Network: app-network</span>
              </div>
              <span className="text-xs font-mono text-sky-800">
                Internal DNS: http://app:3000 ↔ postgresql://db:5432
              </span>
            </button>

            {/* Row 2: App Container -> DB Container -> Volume */}
            <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
              <button
                type="button"
                onClick={() => setSelectedNode('app')}
                className={`md:col-span-5 text-left p-4 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between ${
                  selectedNode === 'app' || isActive('app')
                    ? 'bg-white border-sky-500 shadow-sm'
                    : 'bg-white/70 border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Server className="w-3.5 h-3.5 text-sky-600" />
                      <span>Service: app</span>
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">:3000</span>
                  </div>
                  <p className="mt-2 text-base font-semibold text-slate-900">harborstack-app</p>
                  <p className="mt-1 text-xs font-mono text-slate-600">node:22-alpine · Multi-stage</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-600 space-y-1 font-mono">
                  <div>NODE_ENV=production</div>
                  <div>DATABASE_URL=...@db:5432</div>
                </div>
              </button>

              <div className="md:col-span-1 flex items-center justify-center py-1">
                <ArrowRight
                  className={`w-5 h-5 transition-transform md:rotate-0 rotate-90 ${
                    stageIndex === 4 ? 'text-sky-600 translate-x-0.5' : 'text-slate-300'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={() => setSelectedNode('db')}
                className={`md:col-span-5 text-left p-4 rounded-lg border transition-colors cursor-pointer flex flex-col justify-between ${
                  selectedNode === 'db' || isActive('db')
                    ? 'bg-white border-sky-500 shadow-sm'
                    : 'bg-white/70 border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                      <Database className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Service: db</span>
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums">:5432</span>
                  </div>
                  <p className="mt-2 text-base font-semibold text-slate-900">harborstack-db</p>
                  <p className="mt-1 text-xs font-mono text-slate-600">postgres:16-alpine</p>
                </div>
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>pg_isready healthy</span>
                  </span>
                  <span className="font-mono text-slate-500">pgdata</span>
                </div>
              </button>
            </div>

            {/* Volume Mount Bar */}
            <button
              type="button"
              onClick={() => setSelectedNode('volume')}
              className={`w-full text-left px-4 py-3 rounded-lg border transition-colors cursor-pointer flex flex-wrap items-center justify-between gap-2 ${
                selectedNode === 'volume' || isActive('volume')
                  ? 'bg-white border-emerald-400 text-slate-900'
                  : 'bg-white/70 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs font-semibold">Persistent Named Volume: pgdata</span>
              </div>
              <span className="text-xs font-mono text-slate-500">
                Mounted to /var/lib/postgresql/data
              </span>
            </button>
          </div>

          {/* Stage Timeline Selector */}
          <div className="grid grid-cols-5 gap-2">
            {STAGES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStageIndex(idx)}
                className={`p-2.5 text-left rounded-lg border transition-colors cursor-pointer ${
                  idx === stageIndex
                    ? 'bg-sky-50 border-sky-500 text-sky-950'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="text-xs font-mono font-semibold tabular-nums">0{item.id}</div>
                <div className="text-xs font-medium truncate mt-0.5">
                  {item.title.replace(/^Stage \d:\s*/, '')}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right: Concept & Size Inspector Deck */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">What Happens at This Step</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{stage.summary}</p>
            <div className="pt-3 border-t border-slate-100 space-y-1.5">
              <div className="text-xs font-medium text-slate-500">Active Variables &amp; Rules</div>
              {stage.envFocus.map((line) => (
                <div
                  key={line}
                  className="text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="text-xs font-medium text-sky-700">Selected Component</div>
            <h3 className="text-sm font-semibold text-slate-900">
              {nodeDetails[selectedNode].title}
            </h3>
            <p className="text-xs font-mono text-slate-500">{nodeDetails[selectedNode].subtitle}</p>
            <ul className="pt-2 border-t border-slate-100 space-y-2 text-xs text-slate-600 leading-relaxed">
              {nodeDetails[selectedNode].facts.map((fact) => (
                <li key={fact} className="flex items-start gap-2">
                  <span className="text-sky-600 font-semibold">·</span>
                  <span>{fact}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Base Image Footprint</h3>
              <Layers className="w-4 h-4 text-slate-400" />
            </div>
            <div className="space-y-3 pt-1">
              {BASE_IMAGE_COMPARISON.map((row) => {
                const widthPct = Math.round((row.sizeMb / 1090) * 100);
                const isOptimal = row.label.includes('Multi-Stage');
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className={isOptimal ? 'font-semibold text-slate-900' : 'text-slate-700'}>
                        {row.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600">{row.sizeMb} MB</span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isOptimal ? 'bg-sky-600' : 'bg-slate-400'
                        }`}
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import JSZip from 'jszip';
import type { ComposeConfig } from '../types';

export interface GeneratedBundle {
  dockerfile: string;
  dockerignore: string;
  composeYml: string;
  envExample: string;
  readmeMd: string;
  estimatedMb: number;
  layerCount: number;
}

export function estimateImageMetrics(config: ComposeConfig): {
  estimatedMb: number;
  baselineMb: number;
  savingsPct: number;
  layerCount: number;
} {
  const baseSizes: Record<ComposeConfig['baseImage'], number> = {
    'node:22-alpine': 135,
    'node:20-alpine': 128,
    'node:22-slim': 225,
    'node:22': 1090,
  };

  const base = baseSizes[config.baseImage];
  const devDepsOverhead = config.multiStage ? 34 : 185;
  const userLayer = config.nonRootUser ? 2 : 0;
  const estimatedMb = base + devDepsOverhead + userLayer;
  const baselineMb = 1275;
  const savingsPct = Math.max(0, Math.round(((baselineMb - estimatedMb) / baselineMb) * 100));
  const layerCount = (config.multiStage ? 7 : 6) + (config.nonRootUser ? 1 : 0) + (config.healthcheck ? 1 : 0);

  return { estimatedMb, baselineMb, savingsPct, layerCount };
}

export function generateDockerArtifacts(config: ComposeConfig): GeneratedBundle {
  const safeName = config.appName
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'harborstack';

  const isMysql = config.dbEngine.startsWith('mysql');
  const dbInternalPort = isMysql ? 3306 : 5432;
  const dbVolumePath = isMysql ? '/var/lib/mysql' : '/var/lib/postgresql/data';

  const dockerfile = config.multiStage
    ? `# Stage 1: Build client bundle
FROM ${config.baseImage} AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# Stage 2: Production runtime
FROM ${config.baseImage} AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=${config.appPort}

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/server.ts ./server.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
${
  config.nonRootUser
    ? `
RUN addgroup -S appgroup && adduser -S appuser -G appgroup && \\
    mkdir -p /app/data && chown -R appuser:appgroup /app
USER appuser`
    : ''
}

EXPOSE ${config.appPort}
${
  config.healthcheck
    ? `
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \\
  CMD wget -qO- http://127.0.0.1:${config.appPort}/api/health || exit 1`
    : ''
}

CMD ["npm", "run", "start"]`
    : `FROM ${config.baseImage}

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=${config.appPort}

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build
${
  config.nonRootUser
    ? `
RUN addgroup -S appgroup && adduser -S appuser -G appgroup && \\
    mkdir -p /app/data && chown -R appuser:appgroup /app
USER appuser`
    : ''
}

EXPOSE ${config.appPort}
${
  config.healthcheck
    ? `
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \\
  CMD wget -qO- http://127.0.0.1:${config.appPort}/api/health || exit 1`
    : ''
}

CMD ["npm", "run", "start"]`;

  const dockerignore = `# Dependencies and build outputs
node_modules
dist
server.js

# Secrets and local environment files
.env
.env.local
.env.*.local

# Version control and OS files
.git
.gitignore
.DS_Store
Thumbs.db

# Runtime data and logs
data/
*.log
npm-debug.log*`;

  const dbEnvBlock = isMysql
    ? `      MYSQL_ROOT_PASSWORD: \${DB_PASSWORD:-${safeName}_dev_password}
      MYSQL_DATABASE: \${DB_NAME:-${config.dbName}}
      MYSQL_USER: \${DB_USER:-${config.dbUser}}
      MYSQL_PASSWORD: \${DB_PASSWORD:-${safeName}_dev_password}`
    : `      POSTGRES_USER: \${POSTGRES_USER:-${config.dbUser}}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD:-${safeName}_dev_password}
      POSTGRES_DB: \${POSTGRES_DB:-${config.dbName}}`;

  const dbHealthcheckBlock = config.healthcheck
    ? isMysql
      ? `    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "localhost"]
      interval: 5s
      timeout: 5s
      retries: 10`
      : `    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \${POSTGRES_USER:-${config.dbUser}} -d \${POSTGRES_DB:-${config.dbName}}"]
      interval: 5s
      timeout: 5s
      retries: 10`
    : '';

  const connectionUri = isMysql
    ? `mysql://\${DB_USER:-${config.dbUser}}:\${DB_PASSWORD:-${safeName}_dev_password}@db:${dbInternalPort}/\${DB_NAME:-${config.dbName}}`
    : `postgresql://\${POSTGRES_USER:-${config.dbUser}}:\${POSTGRES_PASSWORD:-${safeName}_dev_password}@db:${dbInternalPort}/\${POSTGRES_DB:-${config.dbName}}`;

  const dependsOnBlock = config.healthcheck
    ? `    depends_on:
      db:
        condition: service_healthy`
    : `    depends_on:
      - db`;

  const composeYml = `services:
  db:
    image: ${config.dbEngine}
    container_name: ${safeName}-db
    restart: unless-stopped
    environment:
${dbEnvBlock}
    ports:
      - "\${DB_PORT:-${config.dbPort}}:${dbInternalPort}"
    volumes:
      - dbdata:${dbVolumePath}
${dbHealthcheckBlock ? `${dbHealthcheckBlock}\n` : ''}    networks:
      - app-network

  app:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: ${safeName}-app
    restart: unless-stopped
${dependsOnBlock}
    environment:
      NODE_ENV: \${NODE_ENV:-production}
      PORT: \${PORT:-${config.appPort}}
      DATABASE_URL: ${connectionUri}
    ports:
      - "\${PORT:-${config.appPort}}:${config.appPort}"
    networks:
      - app-network

volumes:
  dbdata:

networks:
  app-network:
    driver: bridge`;

  const envExample = isMysql
    ? `PORT=${config.appPort}
NODE_ENV=production
DB_USER=${config.dbUser}
DB_PASSWORD=${safeName}_dev_password
DB_NAME=${config.dbName}
DB_PORT=${config.dbPort}
DATABASE_URL=mysql://${config.dbUser}:${safeName}_dev_password@db:${dbInternalPort}/${config.dbName}`
    : `PORT=${config.appPort}
NODE_ENV=production
POSTGRES_USER=${config.dbUser}
POSTGRES_PASSWORD=${safeName}_dev_password
POSTGRES_DB=${config.dbName}
DB_PORT=${config.dbPort}
DATABASE_URL=postgresql://${config.dbUser}:${safeName}_dev_password@db:${dbInternalPort}/${config.dbName}`;

  const readmeMd = `# ${config.appName}

Containerized full-stack application packaged with Docker (\`${config.baseImage}\`) and orchestrated alongside \`${config.dbEngine}\` via Docker Compose.

## Run Everything in One Command

\`\`\`bash
cp .env.example .env
docker compose up --build
\`\`\`

Then open [http://localhost:${config.appPort}](http://localhost:${config.appPort}) and check [http://localhost:${config.appPort}/api/health](http://localhost:${config.appPort}/api/health).

## Verify & Tear Down

\`\`\`bash
docker compose ps
docker compose logs -f app
docker compose down
\`\`\`
`;

  const { estimatedMb, layerCount } = estimateImageMetrics(config);

  return {
    dockerfile,
    dockerignore,
    composeYml,
    envExample,
    readmeMd,
    estimatedMb,
    layerCount,
  };
}

export async function downloadRepositoryZip(
  filename: string,
  files: Record<string, string>
): Promise<void> {
  const zip = new JSZip();
  for (const [path, content] of Object.entries(files)) {
    zip.file(path, content);
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

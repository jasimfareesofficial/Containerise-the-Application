export interface HealthInfo {
  status: string;
  service: string;
  nodeVersion: string;
  environment: string;
  port: number;
  uptimeSeconds: number;
  storageMode: 'postgres' | 'local-file';
  databaseConfigured: boolean;
  databaseTarget: string;
  dbLatencyMs: number | null;
  fallbackReason: string | null;
  timestamp: string;
}

export interface ServiceRecord {
  id: number;
  service_name: string;
  image_tag: string;
  environment: string;
  status: string;
  notes: string;
  created_at: string;
}

export interface ComposeConfig {
  appName: string;
  baseImage: 'node:22-alpine' | 'node:20-alpine' | 'node:22-slim' | 'node:22';
  appPort: number;
  dbEngine: 'postgres:16-alpine' | 'postgres:15-alpine' | 'mysql:8.4';
  dbName: string;
  dbUser: string;
  dbPort: number;
  multiStage: boolean;
  nonRootUser: boolean;
  healthcheck: boolean;
}

export interface ChecklistItem {
  id: string;
  category: string;
  title: string;
  detail: string;
  command?: string;
}

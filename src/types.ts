export interface ModuleConfig {
  id: string;
  name: string;
  category: string;
  icon: string;
  description: string;
  url: string;
  mainPort: number;
  extraPorts: number[];
  cmd?: string;
  args?: string[];
  cwd?: string;
  shutdownUrl?: string;
  env?: Record<string, string>;
  startupTimeoutMs?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ModuleInput {
  id: string;
  name: string;
  category: string;
  icon?: string;
  description?: string;
  url: string;
  mainPort: number;
  extraPorts?: number[];
  cmd?: string;
  args?: string[];
  cwd?: string;
  shutdownUrl?: string;
  env?: Record<string, string>;
  startupTimeoutMs?: number;
}

export interface PortStatus {
  port: number;
  isMain: boolean;
  active: boolean;
}

export interface ModuleRuntimeStatus {
  module: ModuleConfig;
  mainActive: boolean;
  managedByLobby: boolean;
  managedPid: number | null;
  ports: PortStatus[];
}

export interface LobbyPreset {
  key: string;
  label: string;
  name: string;
  category: string;
  icon: string;
  description: string;
  url: string;
  mainPort: number;
  extraPorts: number[];
  cmd: string;
  args: string[];
}

export interface ManagedProcessInfo {
  moduleId: string;
  pid: number;
  startedAt: string;
}

'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';
import type {
  ApplicationEnvironmentDto,
  ApplicationWithEnvironmentsDto,
  DeveloperProfile,
  EnvironmentKind,
  WorkspaceSummary
} from '$lib/api/types';
import {
  applyApplicationSelection,
  applyApplications,
  applyDeveloper,
  applyEnvironmentSelection,
  applySecretReveal,
  applyWorkspaceSelection,
  applyWorkspaces,
  createInitialControlState,
  getActiveApplication,
  getActiveEnvironment,
  getActiveWorkspace,
  type ControlPlaneState,
  type OneTimeSecretReveal
} from '$lib/control/state';

export type { ControlPlaneState, OneTimeSecretReveal };

export interface ControlStoreSnapshot {
  developer: DeveloperProfile | null;
  isAuthenticated: boolean;
  workspaces: WorkspaceSummary[];
  applications: ApplicationWithEnvironmentsDto[];
  selectedWorkspaceId: string | null;
  selectedAppId: string | null;
  selectedEnvKind: EnvironmentKind;
  activeWorkspace: WorkspaceSummary | null;
  activeApplication: ApplicationWithEnvironmentsDto | null;
  activeEnvironment: ApplicationEnvironmentDto | null;
  revealedSecret: OneTimeSecretReveal | null;
}

const CONTROL_AUTH_CHANNEL = 'signet:control-auth';

function buildSnapshot(state: ControlPlaneState): ControlStoreSnapshot {
  return {
    developer: state.developer,
    isAuthenticated: state.developer !== null,
    workspaces: state.workspaces,
    applications: state.applications,
    selectedWorkspaceId: state.selectedWorkspaceId,
    selectedAppId: state.selectedAppId,
    selectedEnvKind: state.selectedEnvKind,
    activeWorkspace: getActiveWorkspace(state),
    activeApplication: getActiveApplication(state),
    activeEnvironment: getActiveEnvironment(state),
    revealedSecret: state.revealedSecret
  };
}

let _state: ControlPlaneState = createInitialControlState();
let _initialized = false;
let _snapshot = buildSnapshot(_state);
const SERVER_SNAPSHOT = buildSnapshot(createInitialControlState());
const listeners = new Set<() => void>();

function updateState(next: ControlPlaneState) {
  _state = next;
  _snapshot = buildSnapshot(_state);
  for (const listener of listeners) {
    listener();
  }
}

function broadcastControlAuth(developer: DeveloperProfile | null): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(CONTROL_AUTH_CHANNEL);
    channel.postMessage({ authenticated: developer !== null, developer });
    channel.close();
  } catch {
    return;
  }
}

export const InitialDeveloperContext = createContext<DeveloperProfile | null>(null);

export const controlStore = {
  get developer() {
    return _snapshot.developer;
  },
  get isAuthenticated() {
    return _snapshot.isAuthenticated;
  },
  get workspaces() {
    return _snapshot.workspaces;
  },
  get applications() {
    return _snapshot.applications;
  },
  get selectedWorkspaceId() {
    return _snapshot.selectedWorkspaceId;
  },
  get selectedAppId() {
    return _snapshot.selectedAppId;
  },
  get selectedEnvKind() {
    return _snapshot.selectedEnvKind;
  },
  get activeWorkspace() {
    return _snapshot.activeWorkspace;
  },
  get activeApplication() {
    return _snapshot.activeApplication;
  },
  get activeEnvironment() {
    return _snapshot.activeEnvironment;
  },
  get revealedSecret() {
    return _snapshot.revealedSecret;
  }
};

export function useControlStore(): ControlStoreSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => _snapshot,
    () => SERVER_SNAPSHOT
  );
}

export function useResolvedDeveloper(): DeveloperProfile | null {
  const initialDeveloper = useContext(InitialDeveloperContext);
  const store = useControlStore();
  if (_initialized) {
    return store.developer;
  }
  return initialDeveloper;
}

export function syncServerDeveloper(developer: DeveloperProfile | null | undefined): void {
  if (developer !== undefined) {
    _initialized = true;
    updateState(applyDeveloper(_state, developer));
  }
}

export function subscribeControlAuthChannel(
  onUpdate: (developer: DeveloperProfile | null) => void
): () => void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CONTROL_AUTH_CHANNEL);
    channel.onmessage = (event: MessageEvent<{ developer?: DeveloperProfile | null }>) => {
      const next = event.data?.developer ?? null;
      _initialized = true;
      updateState(applyDeveloper(_state, next));
      onUpdate(next);
    };
  } catch {
    return () => {};
  }
  return () => {
    channel?.close();
  };
}

export function setDeveloper(developer: DeveloperProfile | null): void {
  _initialized = true;
  updateState(applyDeveloper(_state, developer));
  broadcastControlAuth(developer);
}

export function resetControlStore(): void {
  _initialized = false;
  updateState(createInitialControlState());
}

export function setWorkspaces(workspaces: WorkspaceSummary[]): void {
  updateState(applyWorkspaces(_state, workspaces));
}

export function setApplications(apps: ApplicationWithEnvironmentsDto[]): void {
  updateState(applyApplications(_state, apps));
}

export function selectWorkspace(workspaceId: string): void {
  updateState(applyWorkspaceSelection(_state, workspaceId));
}

export function selectApplication(appId: string): void {
  updateState(applyApplicationSelection(_state, appId));
}

export function selectEnvironmentKind(kind: EnvironmentKind): void {
  updateState(applyEnvironmentSelection(_state, kind));
}

export function showOneTimeSecret(reveal: OneTimeSecretReveal): void {
  updateState(applySecretReveal(_state, reveal));
}

export function dismissOneTimeSecret(): void {
  updateState(applySecretReveal(_state, null));
}

import { useSyncExternalStore } from 'react';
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

export function setDeveloper(developer: DeveloperProfile | null): void {
  updateState(applyDeveloper(_state, developer));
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

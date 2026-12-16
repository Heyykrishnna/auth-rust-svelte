'use client';

import { createContext, useContext, useSyncExternalStore } from 'react';
import { authApi } from '$lib/api/auth';
import type { AuthTokens, AuthUser } from '$lib/api/types';
import { isAdmin } from '$lib/auth/session';

export interface AuthSnapshot {
  user: AuthUser | null;
  loading: boolean;
  initialized: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  roles: string[];
  permissions: string[];
}

const EMPTY_LIST: string[] = [];

function buildSnapshot(
  user: AuthUser | null,
  loading: boolean,
  initialized: boolean
): AuthSnapshot {
  return {
    user,
    loading,
    initialized,
    isAuthenticated: user !== null,
    isAdmin: isAdmin(user),
    roles: user?.roles ?? EMPTY_LIST,
    permissions: user?.permissions ?? EMPTY_LIST
  };
}

let _user: AuthUser | null = null;
let _loading = false;
let _initialized = false;
let _snapshot = buildSnapshot(_user, _loading, _initialized);
const SERVER_SNAPSHOT = buildSnapshot(null, false, false);
const listeners = new Set<() => void>();

function emit() {
  _snapshot = buildSnapshot(_user, _loading, _initialized);
  for (const listener of listeners) {
    listener();
  }
}

export const InitialAuthContext = createContext<AuthUser | null>(null);

export const authStore = {
  get user() {
    return _snapshot.user;
  },
  get loading() {
    return _snapshot.loading;
  },
  get initialized() {
    return _snapshot.initialized;
  },
  get isAuthenticated() {
    return _snapshot.isAuthenticated;
  },
  get isAdmin() {
    return _snapshot.isAdmin;
  },
  get roles() {
    return _snapshot.roles;
  },
  get permissions() {
    return _snapshot.permissions;
  }
};

export function useAuthStore(): AuthSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => _snapshot,
    () => SERVER_SNAPSHOT
  );
}

export function useResolvedAuth(): AuthSnapshot {
  const initialUser = useContext(InitialAuthContext);
  const store = useAuthStore();
  if (store.initialized) {
    return store;
  }
  return buildSnapshot(initialUser, false, initialUser !== null);
}

export function syncServerUser(user: AuthUser | null | undefined): void {
  if (user !== undefined) {
    _user = user;
    _initialized = true;
    emit();
  }
}

export async function initAuth(): Promise<void> {
  if (typeof window === 'undefined') return;

  if (!_user) {
    _loading = true;
    emit();
  }

  try {
    const user = await authApi.me();
    _user = user;
  } catch {
    try {
      await authApi.refresh();
      const user = await authApi.me();
      _user = user;
    } catch {
      _user = null;
    }
  } finally {
    _loading = false;
    _initialized = true;
    emit();
  }
}

export function setAuth(user: AuthUser, _tokens?: AuthTokens): void {
  _user = user;
  _initialized = true;
  emit();
}

export function clearAuth(): void {
  _user = null;
  emit();
}

export async function tryRefresh(): Promise<boolean> {
  try {
    await authApi.refresh();
    const user = await authApi.me();
    _user = user;
    emit();
    return true;
  } catch {
    clearAuth();
    return false;
  }
}

export async function logout(): Promise<void> {
  _loading = true;
  emit();
  try {
    await authApi.logout();
  } finally {
    _user = null;
    _loading = false;
    emit();
  }
}

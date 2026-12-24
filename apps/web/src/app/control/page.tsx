'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { controlApi } from '$lib/api/control';
import type { CreatedApplicationResponse, WorkspaceSummary } from '$lib/api/types';
import { addToast } from '$lib/components/Toast';
import { ApplicationConsole } from '$lib/components/control/ApplicationConsole';
import { CreateWorkspaceResource } from '$lib/components/control/CreateWorkspaceResource';
import { WorkspaceHome } from '$lib/components/control/WorkspaceHome';
import { workspaceHref, type WorkspaceView } from '$lib/control/navigation';
import { canMutateEnvironment } from '$lib/control/permissions';
import {
  selectApplication,
  selectEnvironmentKind,
  selectWorkspace,
  setApplications,
  setDeveloper,
  setWorkspaces,
  showOneTimeSecret,
  useControlStore
} from '$lib/stores/control';

function ControlPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const controlState = useControlStore();

  const [create, setCreate] = useState<'workspace' | 'application' | null>(null);
  const [loadedWorkspace, setLoadedWorkspace] = useState<string>();
  const [loadingApplications, setLoadingApplications] = useState(true);
  const [applicationsError, setApplicationsError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const loadRequestRef = useRef(0);

  const requestedWorkspace = searchParams.get('workspace');
  const requestedApp = searchParams.get('app');
  const requestedSection = searchParams.get('section');
  const requestedView = searchParams.get('view');

  const workspace = requestedWorkspace
    ? controlState.workspaces.find(({ id }) => id === requestedWorkspace)
    : (controlState.activeWorkspace ?? undefined);
  const workspaceId = workspace?.id;

  const view: WorkspaceView =
    requestedView === 'team' || (!requestedApp && requestedSection === 'team')
      ? 'team'
      : requestedView === 'security' || (!requestedApp && requestedSection === 'security')
        ? 'security'
        : requestedView === 'settings'
          ? 'settings'
          : 'applications';

  const apps = workspaceId && loadedWorkspace === workspaceId ? controlState.applications : [];

  const app =
    view !== 'applications'
      ? undefined
      : requestedApp
        ? apps.find(({ application }) => application.id === requestedApp)
        : requestedSection
          ? apps[0]
          : undefined;
  const appId = app?.application.id;

  const unavailableApp = Boolean(
    requestedApp && !app && workspaceId && loadedWorkspace === workspaceId && !applicationsError
  );

  const loadApplications = useCallback(async (id: string) => {
    const request = ++loadRequestRef.current;
    setLoadingApplications(true);
    setApplicationsError('');
    try {
      const result = await controlApi.listApplications(id);
      if (request !== loadRequestRef.current) return;
      setApplications(result);
      setLoadedWorkspace(id);
    } catch (err) {
      if (request !== loadRequestRef.current) return;
      setApplicationsError(err instanceof Error ? err.message : 'Could not load applications.');
    } finally {
      if (request === loadRequestRef.current) setLoadingApplications(false);
    }
  }, []);

  useEffect(() => {
    if (!workspaceId) return;
    let active = true;
    const request = ++loadRequestRef.current;
    selectWorkspace(workspaceId);

    async function run() {
      setApplications([]);
      setLoadedWorkspace(undefined);
      setLoadingApplications(true);
      setApplicationsError('');
      try {
        const result = await controlApi.listApplications(workspaceId!);
        if (!active || request !== loadRequestRef.current) return;
        setApplications(result);
        setLoadedWorkspace(workspaceId);
      } catch (err) {
        if (!active || request !== loadRequestRef.current) return;
        setApplicationsError(err instanceof Error ? err.message : 'Could not load applications.');
      } finally {
        if (active && request === loadRequestRef.current) setLoadingApplications(false);
      }
    }

    void run();
    return () => {
      active = false;
      loadRequestRef.current += 1;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!appId) return;
    selectApplication(appId);
    selectEnvironmentKind('development');
  }, [appId]);

  function updateWorkspace(updated: WorkspaceSummary) {
    setWorkspaces(controlState.workspaces.map((ws) => (ws.id === updated.id ? updated : ws)));
  }

  function handleWorkspaceCreated(created: WorkspaceSummary) {
    setCreate(null);
    setWorkspaces([...controlState.workspaces, created]);
    addToast('Workspace created', 'success');
    router.push(workspaceHref(created.id));
  }

  function handleApplicationCreated(created: CreatedApplicationResponse) {
    setCreate(null);
    const id = created.application.workspace_id;
    if (workspaceId === id) {
      loadRequestRef.current += 1;
      setLoadingApplications(false);
      setApplicationsError('');
      setApplications([
        ...apps,
        { application: created.application, environments: created.environments }
      ]);
      setLoadedWorkspace(id);
    }
    showOneTimeSecret({
      title: 'Save your development keys',
      publishableKey: created.development_publishable_key,
      secretKey: created.initial_development_secret_key
    });
    addToast('Application created', 'success');
    router.push(workspaceHref(id, 'applications', created.application.id));
    void loadApplications(id);
  }

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await controlApi.signOut();
      setDeveloper(null);
      router.replace('/control/login');
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Could not sign out.', 'error');
    } finally {
      setSigningOut(false);
    }
  }

  if (
    workspaceId &&
    requestedApp &&
    !applicationsError &&
    (!loadedWorkspace ||
      loadedWorkspace !== workspaceId ||
      (appId && controlState.selectedAppId !== appId))
  ) {
    return (
      <div
        role="status"
        className="flex min-h-dvh items-center justify-center gap-3 text-sm text-brand-text-secondary"
      >
        <span className="spinner" aria-hidden="true" />
        Opening application…
      </div>
    );
  }
  return (
    <>
      {appId &&
      controlState.selectedAppId === appId &&
      controlState.activeWorkspace?.id === workspaceId ? (
        <ApplicationConsole
          key={appId + controlState.selectedEnvKind}
          onCreateWorkspace={() => setCreate('workspace')}
          onCreateApplication={() => setCreate('application')}
          onSignOut={() => void signOut()}
          signingOut={signingOut}
          onRefreshApplications={async () => {
            if (workspaceId) await loadApplications(workspaceId);
          }}
        />
      ) : (
        <WorkspaceHome
          workspace={workspace}
          view={view}
          apps={apps}
          loadingApplications={loadingApplications}
          applicationsError={applicationsError}
          missingWorkspace={Boolean(requestedWorkspace && !workspace)}
          unavailableApp={unavailableApp}
          onRetryApplications={() => {
            if (workspaceId) void loadApplications(workspaceId);
          }}
          onCreateWorkspace={() => setCreate('workspace')}
          onCreateApplication={() => setCreate('application')}
          onWorkspaceUpdated={updateWorkspace}
          onSignOut={() => void signOut()}
          signingOut={signingOut}
        />
      )}

      <CreateWorkspaceResource
        open={
          create === 'workspace' ||
          Boolean(create === 'application' && workspace && canMutateEnvironment(workspace.role))
        }
        kind={create === 'workspace' ? 'workspace' : 'application'}
        workspaceId={workspaceId}
        onApplicationCreated={handleApplicationCreated}
        onWorkspaceCreated={handleWorkspaceCreated}
        onClose={() => setCreate(null)}
      />
    </>
  );
}

export default function ControlPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center bg-brand-surface text-sm text-brand-text-secondary">
          <span role="status" className="flex items-center gap-3">
            <span aria-hidden="true" className="spinner" />
            Loading your workspaces…
          </span>
        </div>
      }
    >
      <ControlPageContent />
    </Suspense>
  );
}

'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { ApplicationWithEnvironmentsDto, WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { Dropdown } from '$lib/components/Dropdown';
import { workspaceHref } from '$lib/control/navigation';
import { canMutateEnvironment } from '$lib/control/permissions';
import { SectionHeader } from './SectionHeader';
import { WorkspaceSearch } from './WorkspaceSearch';

interface WorkspaceApplicationsProps {
  workspace: WorkspaceSummary;
  apps: ApplicationWithEnvironmentsDto[];
  loading: boolean;
  error: string;
  unavailableApp: boolean;
  onRetry: () => void;
  onCreate: () => void;
}

const SORT_OPTIONS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'name', label: 'Name A–Z' }
] as const;

const DATE_FORMAT = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium'
});

function AppIcon() {
  return (
    <svg
      className="size-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.75 8.5 12 4l8.25 4.5L12 13 3.75 8.5ZM3.75 12.75 12 17.25l8.25-4.5M3.75 17 12 21.5l8.25-4.5" />
    </svg>
  );
}

export function WorkspaceApplications({
  workspace,
  apps,
  loading,
  error,
  unavailableApp,
  onRetry,
  onCreate
}: WorkspaceApplicationsProps) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<'updated' | 'name'>('updated');
  const canCreate = canMutateEnvironment(workspace.role);

  const query = search.trim().toLowerCase();
  const visibleApps = apps
    .filter(
      ({ application: { name, slug } }) =>
        name.toLowerCase().includes(query) || slug.includes(query)
    )
    .sort(({ application: first }, { application: second }) =>
      sort === 'name'
        ? first.name.localeCompare(second.name)
        : Date.parse(second.updated_at) - Date.parse(first.updated_at)
    );

  return (
    <>
      <SectionHeader
        title="Applications"
        description="Open an application to manage its authentication and environments."
      >
        {canCreate ? (
          <Button onClick={onCreate}>
            <span className="text-lg leading-none" aria-hidden="true">
              +
            </span>{' '}
            Create application
          </Button>
        ) : null}
      </SectionHeader>

      {unavailableApp ? (
        <p
          role="status"
          className="rounded-lg border border-brand-border bg-brand-surface-card px-4 py-3 text-sm text-brand-text-secondary"
        >
          The requested application is unavailable in this workspace.
        </p>
      ) : null}

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-brand-danger-border bg-brand-danger-soft p-4">
          <p role="alert" className="text-sm text-brand-danger-text">
            {error}
          </p>
          <Button size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading && apps.length === 0 ? (
        <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3" role="status">
          <span className="sr-only">Loading applications…</span>
          <div
            aria-hidden="true"
            className="col-span-full mb-2 flex flex-col justify-between gap-3 sm:flex-row"
          >
            <div className="h-10 w-full rounded-lg bg-brand-surface-raised sm:max-w-sm" />
            <div className="h-9 rounded-lg bg-brand-surface-raised sm:w-44" />
          </div>
          {[1, 2, 3].map((placeholder) => (
            <div
              key={placeholder}
              className="h-48 task-surface motion-safe:animate-pulse"
              aria-hidden="true"
            />
          ))}
        </div>
      ) : apps.length > 0 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="w-full min-w-0 sm:max-w-sm sm:flex-1">
              <WorkspaceSearch label="Search applications" value={search} onChange={setSearch} />
            </div>
            <Dropdown
              label="Sort applications"
              value={sort}
              onChange={setSort}
              options={SORT_OPTIONS}
              className="w-full sm:w-44"
            />
          </div>

          {visibleApps.length > 0 ? (
            <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 2xl:grid-cols-3">
              {visibleApps.map(({ application, environments }) => (
                <li key={application.id} className="min-w-0">
                  <Link
                    href={workspaceHref(workspace.id, 'applications', application.id)}
                    className="group flex h-full min-w-0 flex-col task-surface p-5 text-brand-text-primary no-underline transition-colors hover:border-brand-border-strong hover:bg-brand-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-lime"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-brand-success-border bg-brand-success-soft text-brand-lime">
                        <AppIcon />
                      </span>
                      <svg
                        className="size-4 shrink-0 text-brand-text-muted transition-colors group-hover:text-brand-lime"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        aria-hidden="true"
                      >
                        <path
                          d="M6 18 18 6M7 6h11v11"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </div>
                    <h2
                      className="mt-4 truncate font-heading text-lg font-bold"
                      title={application.name}
                    >
                      {application.name}
                    </h2>
                    <p className="mt-0.5 truncate font-mono text-xs text-brand-text-secondary">
                      {application.slug}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-brand-border pt-3 text-xs text-brand-text-secondary">
                      {environments.length > 0 ? (
                        environments.map((environment) => (
                          <span key={environment.id} className="capitalize">
                            {environment.kind}
                          </span>
                        ))
                      ) : (
                        <span>No environments</span>
                      )}
                      {application.status !== 'active' ? (
                        <span className="text-brand-warning-text capitalize">
                          {application.status}
                        </span>
                      ) : null}
                      <time className="ml-auto" dateTime={application.updated_at}>
                        {DATE_FORMAT.format(new Date(application.updated_at))}
                      </time>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <div
              className="grid justify-items-center gap-3 rounded-xl border border-dashed border-brand-border-hover p-9 text-center"
              role="status"
            >
              <p className="text-sm text-brand-text-secondary">
                No applications match your search.
              </p>
              <Button size="sm" onClick={() => setSearch('')}>
                Clear search
              </Button>
            </div>
          )}
        </>
      ) : !error ? (
        <div className="grid justify-items-center gap-3 rounded-xl border border-dashed border-brand-border-hover bg-brand-surface-card px-5 py-16 text-center">
          <span className="grid size-11 place-items-center rounded-lg border border-brand-success-border bg-brand-success-soft text-brand-lime">
            <AppIcon />
          </span>
          <h2 className="font-heading text-xl font-bold text-brand-text-primary">
            No applications yet
          </h2>
          <p className="max-w-sm text-sm leading-relaxed text-brand-text-secondary">
            {canCreate
              ? 'Create an application to get separate development and production environments.'
              : 'Applications will appear here when a workspace developer creates one.'}
          </p>
          {canCreate ? <Button onClick={onCreate}>Create your first application</Button> : null}
        </div>
      ) : null}
    </>
  );
}

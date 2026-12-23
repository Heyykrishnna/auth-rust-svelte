'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { ApplicationWithEnvironmentsDto, WorkspaceSummary } from '$lib/api/types';
import { Button } from '$lib/components/Button';
import { Dropdown } from '$lib/components/Dropdown';
import { workspaceHref } from '$lib/control/navigation';
import { canMutateEnvironment } from '$lib/control/permissions';
import { WorkspaceSummaryCards } from './WorkspaceSummaryCards';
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
      <SectionHeader title="Applications" description="Manage app access and environments.">
        {canCreate ? (
          <Button onClick={onCreate}>
            <svg
              aria-hidden="true"
              className="size-4 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M3 8h10M8 3v10" />
            </svg>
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
        <div className="grid gap-5 motion-safe:animate-pulse" role="status">
          <span className="sr-only">Loading applications…</span>
          <div aria-hidden="true" className="grid gap-4 md:grid-cols-[0.85fr_1.15fr]">
            <div className="h-48 rounded-2xl bg-brand-surface-alt" />
            <div className="h-48 rounded-2xl bg-brand-surface-card" />
          </div>
          <div aria-hidden="true" className="h-80 rounded-2xl bg-brand-surface-card" />
        </div>
      ) : apps.length > 0 || !error ? (
        <>
          <WorkspaceSummaryCards apps={apps} />
          <section
            aria-label="Application directory"
            className="min-w-0 rounded-2xl border border-brand-border bg-brand-surface-card"
          >
            <div className="flex flex-wrap items-center gap-3 p-4 sm:px-6 sm:py-5">
              <h2 className="mr-auto text-lg font-semibold">Application directory</h2>
              {apps.length > 0 && (
                <>
                  <div className="w-full min-w-0 sm:max-w-60 sm:flex-1 sm:basis-40">
                    <WorkspaceSearch
                      label="Search applications"
                      value={search}
                      onChange={setSearch}
                    />
                  </div>
                  <Dropdown
                    label="Sort applications"
                    value={sort}
                    onChange={setSort}
                    options={SORT_OPTIONS}
                    className="w-full sm:w-44"
                  />
                </>
              )}
            </div>
            {visibleApps.length > 0 ? (
              <>
                <div
                  aria-hidden="true"
                  className="hidden grid-cols-[minmax(0,1.5fr)_1fr_1fr_7rem_1rem] items-center gap-4 border-y border-brand-border bg-brand-surface-raised px-6 py-3 text-xs font-medium text-brand-text-secondary md:grid"
                >
                  <span>Application</span>
                  <span>Status</span>
                  <span>Environments</span>
                  <span>Updated</span>
                </div>
                <ul className="m-0 min-w-0 list-none divide-brand-border p-0 md:divide-y">
                  {visibleApps.map(({ application, environments }) => (
                    <li
                      key={application.id}
                      className="min-w-0 last:overflow-hidden last:rounded-b-2xl"
                    >
                      <Link
                        href={workspaceHref(workspace.id, 'applications', application.id)}
                        className="group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-t border-brand-border px-4 py-4 text-sm text-brand-text-primary transition-colors hover:bg-brand-surface-raised focus-visible:-outline-offset-2 md:grid-cols-[minmax(0,1.5fr)_1fr_1fr_7rem_1rem] md:gap-4 md:border-0 md:px-6"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-lime-soft text-brand-lime">
                            <AppIcon />
                          </span>
                          <div className="min-w-0">
                            <h3
                              className="truncate font-sans text-sm font-semibold tracking-normal group-hover:text-brand-lime"
                              title={application.name}
                            >
                              {application.name}
                            </h3>
                            <p className="mt-1 truncate font-mono text-xs">{application.slug}</p>
                          </div>
                        </div>
                        <span className="flex items-center gap-2 text-xs capitalize sm:text-sm">
                          <span
                            className={`size-2 rounded-full ${application.status === 'active' ? 'bg-emerald-500' : 'bg-amber-500'}`}
                          />
                          {application.status}
                        </span>
                        <span className="flex flex-wrap gap-x-2 gap-y-1 text-xs text-brand-text-secondary capitalize">
                          {environments.length
                            ? environments.map((env) => <span key={env.id}>{env.kind}</span>)
                            : 'No environments'}
                        </span>
                        <time
                          className="text-right text-xs text-brand-text-secondary md:text-left"
                          dateTime={application.updated_at}
                        >
                          {DATE_FORMAT.format(new Date(application.updated_at))}
                        </time>
                        <svg
                          aria-hidden="true"
                          className="hidden size-4 text-brand-text-muted group-hover:text-brand-lime motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5 md:block"
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                        >
                          <path d="m6 3 5 5-5 5" />
                        </svg>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : apps.length ? (
              <div
                className="grid justify-items-center gap-3 border-t border-brand-border p-9 text-center"
                role="status"
              >
                <p className="text-sm text-brand-text-secondary">
                  No applications match your search.
                </p>
                <Button size="sm" onClick={() => setSearch('')}>
                  Clear search
                </Button>
              </div>
            ) : (
              <div className="grid justify-items-center gap-3 border-t border-brand-border px-5 py-12 text-center">
                <span className="grid size-11 place-items-center rounded-lg bg-brand-lime-soft text-brand-lime">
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
                {canCreate ? (
                  <Button onClick={onCreate}>Create your first application</Button>
                ) : null}
              </div>
            )}
          </section>
        </>
      ) : null}
    </>
  );
}

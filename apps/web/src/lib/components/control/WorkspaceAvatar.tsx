'use client';

import { useState } from 'react';
import type { WorkspaceSummary } from '$lib/api/types';
import { getInitials } from '$lib/control/permissions';

interface WorkspaceAvatarProps {
  workspace: WorkspaceSummary;
  alt?: string;
  className?: string;
}

export function workspaceLogoSrc(
  workspace?: Pick<WorkspaceSummary, 'id' | 'logo_version'>
): string | undefined {
  return workspace?.logo_version
    ? `/v1/control/workspaces/${encodeURIComponent(workspace.id)}/logo?v=${encodeURIComponent(workspace.logo_version)}`
    : undefined;
}

export function WorkspaceAvatar({ workspace, alt = '', className = '' }: WorkspaceAvatarProps) {
  const [failedSource, setFailedSource] = useState<string | undefined>(undefined);
  const source = workspaceLogoSrc(workspace);

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-lg border border-blue-100 bg-brand-lime-soft font-heading font-bold text-brand-lime ${className}`}
    >
      {source && source !== failedSource ? (
        <img
          key={source}
          className="block size-full object-contain"
          src={source}
          alt={alt}
          onError={() => setFailedSource(source)}
        />
      ) : (
        <span aria-hidden="true">{getInitials(workspace.name, workspace.slug)}</span>
      )}
    </span>
  );
}

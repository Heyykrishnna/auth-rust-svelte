'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import type { DeviceInfo } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Card } from '$lib/components/Card';
import { DeleteButton } from '$lib/components/DeleteButton';
import { Modal } from '$lib/components/Modal';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return iso;
  }
}

export function DeviceManagement() {
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [deviceToDelete, setDeviceToDelete] = useState<DeviceInfo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const data = await securityApi.listDevices();
      setDevices(data);
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function run() {
      setLoading(true);
      try {
        const data = await securityApi.listDevices();
        if (active) setDevices(data);
      } catch (err) {
        if (active && err instanceof ApiError) {
          addToast(err.message, 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void run();
    return () => {
      active = false;
    };
  }, []);

  async function handleToggleTrust(device: DeviceInfo) {
    try {
      if (device.trusted) {
        await securityApi.untrustDevice(device.id);
        addToast('Device trust revoked', 'success');
      } else {
        await securityApi.trustDevice(device.id);
        addToast('Device marked as trusted for 30 days', 'success');
      }
      await loadDevices();
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to update device trust status', 'error');
      }
    }
  }

  async function executeRemoveDevice() {
    if (!deviceToDelete) return;
    setDeleting(true);
    try {
      await securityApi.removeDevice(deviceToDelete.id);
      addToast('Device removed from account', 'success');
      setDeviceToDelete(null);
      await loadDevices();
    } catch (err) {
      if (err instanceof ApiError) {
        addToast(err.message, 'error');
      } else {
        addToast('Failed to remove device', 'error');
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Card
        title="Device Management & Trusted Devices"
        subtitle="Manage recognized hardware profiles and bypass step-up challenges on trusted devices"
        headerActions={
          <RefreshButton
            onClick={() => void loadDevices()}
            loading={loading}
            label="Refresh recognized devices"
          />
        }
      >
        {loading && devices.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            Loading recognized devices...
          </div>
        ) : devices.length === 0 ? (
          <div className="py-8 text-center text-sm text-brand-text-muted">
            No devices recorded yet.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {devices.map((dev) => (
              <div
                key={dev.id}
                className="flex flex-col justify-between gap-4 rounded-xl border border-brand-border bg-brand-surface-card p-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-brand-lime/20 bg-brand-lime/10 text-brand-lime">
                    {dev.device_type === 'mobile' ? (
                      <svg
                        className="size-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
                        <line x1="12" y1="18" x2="12.01" y2="18" />
                      </svg>
                    ) : (
                      <svg
                        className="size-5"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                        <line x1="8" y1="21" x2="16" y2="21" />
                        <line x1="12" y1="17" x2="12" y2="21" />
                      </svg>
                    )}
                  </div>

                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-brand-text-primary">
                        {dev.device_name}
                      </span>
                      {dev.is_current ? (
                        <Badge variant="purple" size="sm">
                          This Device
                        </Badge>
                      ) : null}
                      {dev.trusted ? (
                        <Badge variant="success" size="sm" dot>
                          Trusted Device
                        </Badge>
                      ) : (
                        <Badge variant="neutral" size="sm">
                          Standard Trust
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-brand-text-muted">
                      <span>IP: {dev.last_ip || '127.0.0.1'}</span>
                      <span>•</span>
                      <span>Location: {dev.last_location || 'Localhost'}</span>
                      <span>•</span>
                      <span>Active: {formatTime(dev.last_active_at)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => void handleToggleTrust(dev)}
                    className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      dev.trusted
                        ? 'border border-white/10 bg-white/5 text-brand-text-secondary hover:bg-white/10 hover:text-brand-text-primary'
                        : 'border border-brand-lime bg-brand-lime text-brand-lime-ink hover:bg-brand-lime-hover'
                    }`}
                  >
                    {dev.trusted ? 'Revoke Trust' : 'Trust Device'}
                  </button>
                  {!dev.is_current ? (
                    <DeleteButton label="Remove device" onClick={() => setDeviceToDelete(dev)} />
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={deviceToDelete !== null}
        title="Remove Recognized Device?"
        description="Removing this device will revoke its trusted status and any associated active sessions."
        confirmText="Remove Device"
        variant="danger"
        loading={deleting}
        onConfirm={() => void executeRemoveDevice()}
        onCancel={() => setDeviceToDelete(null)}
      />
    </>
  );
}

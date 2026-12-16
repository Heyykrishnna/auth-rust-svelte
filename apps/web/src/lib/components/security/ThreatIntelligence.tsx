'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '$lib/api/client';
import { securityApi } from '$lib/api/security';
import type { ThreatIntelligenceReport } from '$lib/api/types';
import { Badge } from '$lib/components/Badge';
import { Card } from '$lib/components/Card';
import { RefreshButton } from '$lib/components/RefreshButton';
import { addToast } from '$lib/components/Toast';

function getAtoBadgeVariant(level: string): 'success' | 'warning' | 'danger' | 'neutral' {
  switch (level) {
    case 'low':
      return 'success';
    case 'guarded':
      return 'neutral';
    case 'elevated':
      return 'warning';
    case 'critical':
      return 'danger';
    default:
      return 'neutral';
  }
}

export function ThreatIntelligence() {
  const [report, setReport] = useState<ThreatIntelligenceReport | null>(null);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await securityApi.getThreatIntelligence();
      setReport(data);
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
        const data = await securityApi.getThreatIntelligence();
        if (active) setReport(data);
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

  return (
    <Card
      title="Real-Time Threat Intelligence & ATO Defense"
      subtitle="Automated anomaly detection, account takeover mitigation, and reputation heuristics"
      headerActions={
        <RefreshButton
          onClick={() => void loadReport()}
          loading={loading}
          label="Refresh threat telemetry"
        />
      }
    >
      {loading && !report ? (
        <div className="py-8 text-center text-sm text-brand-text-muted">
          Analyzing real-time security signals...
        </div>
      ) : report ? (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-6 rounded-xl border border-brand-border bg-brand-surface-card p-5 md:flex-row md:items-center">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5">
                <h3 className="m-0 text-base font-bold text-brand-text-primary">
                  Account Takeover (ATO) Threat Level
                </h3>
                <Badge variant={getAtoBadgeVariant(report.ato_risk_level)} size="sm">
                  {report.ato_risk_level.toUpperCase()} RISK
                </Badge>
              </div>
              <p className="m-0 max-w-xl text-xs text-brand-text-secondary">
                Synthesized from impossible travel velocity, IP reputation classification, device
                fingerprint divergence, and failed authentication bursts.
              </p>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex flex-col items-end">
                <span className="text-xs text-brand-text-muted">ATO Risk Index</span>
                <div className="flex items-baseline gap-1">
                  <span className="font-mono text-3xl font-extrabold text-brand-lime">
                    {report.ato_risk_score}
                  </span>
                  <span className="font-mono text-xs text-brand-text-muted">/100</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-3 rounded-xl border border-brand-border bg-brand-surface-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-emerald-400" />
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Brute Force Protection
                  </span>
                </div>
                <Badge variant="success" size="sm">
                  Enforced
                </Badge>
              </div>
              <p className="m-0 text-xs text-brand-text-secondary">
                Consecutive failed attempts:{' '}
                <span className="font-mono font-bold text-brand-text-primary">
                  {report.brute_force_status.consecutive_failures}
                </span>{' '}
                of {report.brute_force_status.max_attempts_threshold} maximum.
              </p>
              <div className="text-[11px] text-brand-text-muted">
                Lockout status:{' '}
                {report.brute_force_status.is_locked ? 'Account Locked' : 'Nominal (No Lockout)'}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-brand-border bg-brand-surface-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-emerald-400" />
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Credential Stuffing Defense
                  </span>
                </div>
                <Badge variant="success" size="sm">
                  Active
                </Badge>
              </div>
              <p className="m-0 text-xs text-brand-text-secondary">
                Monitoring distributed password-spraying and breached dictionary traffic across
                subnets.
              </p>
              <div className="text-[11px] text-brand-text-muted">
                Blocked velocity anomalies:{' '}
                {report.credential_stuffing_status.stuffing_events_blocked_7d} in past 7 days.
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-brand-border bg-brand-surface-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-emerald-400" />
                  <span className="text-sm font-semibold text-brand-text-primary">
                    Impossible Travel Detection
                  </span>
                </div>
                <Badge variant="purple" size="sm">
                  &gt;800 km/h Alert
                </Badge>
              </div>
              <p className="m-0 text-xs text-brand-text-secondary">
                Calculates geographic distance and velocity between consecutive logins via Haversine
                formula.
              </p>
              <div className="text-[11px] text-brand-text-muted">
                {report.impossible_travel_status.last_hop_description ||
                  'No geographic anomalies recorded.'}
              </div>
            </div>

            <div className="flex flex-col gap-3 rounded-xl border border-brand-border bg-brand-surface-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="size-2 rounded-full bg-emerald-400" />
                  <span className="text-sm font-semibold text-brand-text-primary">
                    IP Reputation Analysis
                  </span>
                </div>
                <Badge variant="neutral" size="sm">
                  {report.ip_reputation.classification.replace('_', ' ').toUpperCase()}
                </Badge>
              </div>
              <p className="m-0 text-xs text-brand-text-secondary">
                Current IP:{' '}
                <span className="font-mono text-brand-text-primary">{report.ip_reputation.ip}</span>{' '}
                (Risk Score: {report.ip_reputation.score}/100)
              </p>
              <div className="flex items-center gap-2 text-[11px] text-brand-text-muted">
                <span>
                  Location: {report.ip_reputation.city || 'Local'},{' '}
                  {report.ip_reputation.country || 'Network'}
                </span>
                <span>•</span>
                <span>
                  Proxy/Tor:{' '}
                  {report.ip_reputation.is_vpn_proxy || report.ip_reputation.is_tor
                    ? 'Detected'
                    : 'Clean'}
                </span>
              </div>
            </div>
          </div>

          {report.recommendations.length > 0 ? (
            <div className="flex flex-col gap-2 rounded-xl border border-brand-border bg-brand-surface-raised p-4">
              <span className="text-xs font-semibold tracking-wider text-brand-lime uppercase">
                Recommended Security Actions
              </span>
              <ul className="m-0 flex flex-col gap-1.5 pl-4 text-xs text-brand-text-secondary">
                {report.recommendations.map((rec) => (
                  <li key={rec}>{rec}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

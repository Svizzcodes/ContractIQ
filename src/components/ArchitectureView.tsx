import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, RefreshCw, Sliders } from 'lucide-react';
import { api } from '../api/client';
import type {
  ContractRecord,
  PlaybookConfig,
  ProviderSummary,
  ProviderTestResult,
} from '../types/clm';

interface ArchitectureViewProps {
  providerSummary: ProviderSummary | null;
  playbook: PlaybookConfig | null;
  activeContract: ContractRecord | null;
  onOpenProviders: () => void;
}

const API_ENDPOINTS = [
  {
    method: 'POST',
    path: '/api/pipeline/run',
    desc: 'Executes all 7 CLM stages with ordered multi-provider fallback and persists result.',
  },
  {
    method: 'POST',
    path: '/api/contracts/extract-file',
    desc: 'Multipart upload parser extracting UTF-8 text from PDF, DOCX, TXT, or Markdown.',
  },
  {
    method: 'PATCH',
    path: '/api/contracts/:id/redlines/:clauseId',
    desc: 'Applies accept/reject or custom counter-language, recomputing LCS diff & residual risk.',
  },
  {
    method: 'PATCH',
    path: '/api/contracts/:id/approvals/:roleId',
    desc: 'Records Legal, InfoSec, Finance, or GC gate approval and advances lifecycle stage.',
  },
  {
    method: 'POST',
    path: '/api/contracts/:id/execute',
    desc: 'Records party signature on execution ledger and emits final audit entry.',
  },
  {
    method: 'GET',
    path: '/api/obligations',
    desc: 'Aggregates dated renewal notices, payment schedules, and compliance deliverables.',
  },
];

export const ArchitectureView: React.FC<ArchitectureViewProps> = ({
  providerSummary,
  playbook,
  activeContract,
  onOpenProviders,
}) => {
  const [testing, setTesting] = useState(false);
  const [probeResults, setProbeResults] = useState<{
    testedAt: string;
    results: ProviderTestResult[];
    deterministicFallback: ProviderTestResult;
  } | null>(null);

  const runLiveProbe = async () => {
    setTesting(true);
    try {
      const res = await api.testProviders();
      setProbeResults(res);
    } finally {
      setTesting(false);
    }
  };

  return (
    <main className="page-shell">
      <div className="container">
        <header className="page-header-band">
          <div>
            <p className="eyebrow-tag">SYSTEM &amp; DEVELOPER CONSOLE</p>
            <h1>CLM Pipeline Architecture &amp; Fallback Router</h1>
            <p className="page-lead">
              Inspect live provider health, active corporate playbook rules, REST contracts, and
              the exact structured JSON produced by the 7-stage pipeline.
            </p>
          </div>
          <div className="toolbar-right">
            <button type="button" className="btn-secondary" onClick={onOpenProviders}>
              <Sliders size={15} /> Configure Keys
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={runLiveProbe}
              disabled={testing}
            >
              <RefreshCw size={15} className={testing ? 'spin' : ''} />
              <span>{testing ? 'Probing Endpoints...' : 'Run Live Provider Probe'}</span>
            </button>
          </div>
        </header>

        <div className="arch-grid">
          <section className="panel-card">
            <h3>Multi-Provider Fallback Order</h3>
            <p className="panel-subtext">
              Requests cascade down this ordered chain on 400/401/403/429/5xx or timeout until a
              valid structured CLM payload resolves.
            </p>
            <div className="trace-list">
              {(providerSummary?.order || ['gemini', 'openai', 'grok']).map((id, idx) => {
                const p = providerSummary?.providers.find((x) => x.id === id);
                const probe = probeResults?.results.find((r) => r.provider === id);
                return (
                  <div key={id} className="trace-row">
                    <div className="trace-left">
                      <span
                        className={`trace-dot ${
                          probe
                            ? probe.inferenceReady
                              ? 'status-succeeded'
                              : 'status-failed'
                            : p?.configured
                              ? 'status-succeeded'
                              : 'status-skipped'
                        }`}
                      />
                      <div>
                        <strong>
                          Tier {idx + 1} · {p?.label || id} (<code>{p?.model}</code>)
                        </strong>
                        <p>
                          {probe
                            ? `${probe.httpCode ? `HTTP ${probe.httpCode} · ` : ''}${probe.latencyMs}ms · ${probe.message}`
                            : p?.configured
                              ? `Key loaded (${p.maskedKey})`
                              : p?.hasPlaceholder
                                ? 'Masked placeholder key — skipped safely'
                                : 'No API key configured — skipped safely'}
                        </p>
                      </div>
                    </div>
                    {probe &&
                      (probe.inferenceReady ? (
                        <CheckCircle2 size={16} className="tone-ok" />
                      ) : (
                        <AlertTriangle size={16} className="tone-warn" />
                      ))}
                  </div>
                );
              })}
              <div className="trace-row">
                <div className="trace-left">
                  <span className="trace-dot status-succeeded" />
                  <div>
                    <strong>Tier 4 · ContractIQ Deterministic Legal Rule Engine</strong>
                    <p>
                      {probeResults
                        ? `HTTP 200 · ${probeResults.deterministicFallback.latencyMs}ms · ${probeResults.deterministicFallback.message}`
                        : 'Always-on local parser, LCS track-changes diff, and playbook scorer'}
                    </p>
                  </div>
                </div>
                <CheckCircle2 size={16} className="tone-ok" />
              </div>
            </div>
          </section>

          <section className="panel-card">
            <h3>Active Corporate Playbook</h3>
            <p className="panel-subtext">
              Current threshold parameters applied during Stage 03 Playbook Risk Scoring.
            </p>
            {playbook && (
              <dl className="playbook-dl">
                <div>
                  <dt>Policy Profile</dt>
                  <dd>{playbook.name}</dd>
                </div>
                <div>
                  <dt>Min Liability Cap</dt>
                  <dd>{playbook.minLiabilityMonths} months of fees</dd>
                </div>
                <div>
                  <dt>Max Renewal Notice</dt>
                  <dd>{playbook.maxRenewalNoticeDays} days</dd>
                </div>
                <div>
                  <dt>Evergreen Auto-Renewal</dt>
                  <dd>{playbook.allowAutoRenewal ? 'Permitted' : 'Prohibited'}</dd>
                </div>
                <div>
                  <dt>Payment Standard</dt>
                  <dd>Net {playbook.minPaymentNetDays} days</dd>
                </div>
                <div>
                  <dt>Breach SLA Ceiling</dt>
                  <dd>{playbook.maxBreachNotificationHours} hours</dd>
                </div>
                <div>
                  <dt>Preferred Governing Law</dt>
                  <dd>{playbook.preferredGoverningLaw}</dd>
                </div>
                <div>
                  <dt>CFO Escalation Threshold</dt>
                  <dd>${playbook.cfoApprovalThresholdUsd.toLocaleString()}</dd>
                </div>
              </dl>
            )}
          </section>
        </div>

        <section className="panel-card arch-endpoints-card">
          <h3>REST API Surface</h3>
          <div className="endpoint-list">
            {API_ENDPOINTS.map((ep) => (
              <div key={ep.path} className="endpoint-row">
                <span className={`method-pill method-${ep.method.toLowerCase()}`}>
                  {ep.method}
                </span>
                <code className="endpoint-path">{ep.path}</code>
                <span className="endpoint-desc">{ep.desc}</span>
              </div>
            ))}
          </div>
        </section>

        {activeContract && (
          <section className="panel-card arch-json-card">
            <div className="artifact-header">
              <h3>Live Structured Payload ({activeContract.id})</h3>
              <span className="mono-chip">
                Provider: {activeContract.activeProvider} · {activeContract.clauses.length} clauses
              </span>
            </div>
            <pre className="artifact-code">
              <code>
                {JSON.stringify(
                  {
                    id: activeContract.id,
                    title: activeContract.title,
                    docType: activeContract.docType,
                    overallRiskScore: activeContract.overallRiskScore,
                    residualRiskScore:
                      activeContract.residualRiskScore ?? activeContract.overallRiskScore,
                    activeProvider: activeContract.activeProvider,
                    providerTrace: activeContract.providerTrace,
                    stageTimings: activeContract.stageTimings,
                    approvalsCount: activeContract.approvals.length,
                    obligationsCount: activeContract.obligations.length,
                  },
                  null,
                  2
                )}
              </code>
            </pre>
          </section>
        )}
      </div>
    </main>
  );
};

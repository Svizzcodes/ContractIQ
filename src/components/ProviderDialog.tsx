import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  X,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api/client';
import type { ProviderSummary, ProviderTestResult } from '../types/clm';

interface ProviderDialogProps {
  open: boolean;
  onClose: () => void;
  summary: ProviderSummary | null;
  onUpdated: (summary: ProviderSummary) => void;
}

export const ProviderDialog: React.FC<ProviderDialogProps> = ({
  open,
  onClose,
  summary,
  onUpdated,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [order, setOrder] = useState<string[]>(['gemini', 'openai', 'grok']);
  const [models, setModels] = useState<Record<string, string>>({});
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [newKeys, setNewKeys] = useState<Record<string, string>>({});
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testResults, setTestResults] = useState<ProviderTestResult[] | null>(null);
  const [detResult, setDetResult] = useState<ProviderTestResult | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!summary) return;
    setOrder(summary.order);
    const m: Record<string, string> = {};
    const e: Record<string, boolean> = {};
    for (const p of summary.providers) {
      m[p.id] = p.model;
      e[p.id] = p.enabled;
    }
    setModels(m);
    setEnabled(e);
  }, [summary]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Light-dismiss fallback for browsers without <dialog closedby="any">
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const outside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = outside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const moveProvider = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payloadProviders: Record<
        string,
        { enabled?: boolean; model?: string; apiKey?: string }
      > = {};
      for (const id of order) {
        payloadProviders[id] = {
          enabled: enabled[id],
          model: models[id],
          ...(newKeys[id]?.trim() ? { apiKey: newKeys[id].trim() } : {}),
        };
      }
      const nextSummary = await api.updateProviders({
        order,
        providers: payloadProviders,
      });
      onUpdated(nextSummary);
      setNewKeys({});
      setFeedback('Fallback chain configuration saved to server runtime.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSaving(false);
    }
  };

  const handleRunDiagnostics = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await api.testProviders();
      setTestResults(res.results);
      setDetResult(res.deterministicFallback);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Diagnostics check failed.');
    } finally {
      setTesting(false);
    }
  };

  const providerMap = new Map(summary?.providers.map((p) => [p.id, p]) || []);

  return (
    <dialog
      ref={dialogRef}
      className="ciq-dialog"
      aria-labelledby="provider-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <div className="ciq-dialog-shell">
        <div className="ciq-dialog-header">
          <div>
            <p className="eyebrow-tag">RESILIENT EXECUTION ARCHITECTURE</p>
            <h1 id="provider-dialog-title">API Keys &amp; Multi-Provider Fallback Chain</h1>
          </div>
          <form method="dialog">
            <button type="submit" value="close" className="btn-icon-close" aria-label="Close">
              <X size={18} />
            </button>
          </form>
        </div>

        <p className="ciq-dialog-lead">
          ContractIQ executes clauses through your ordered model chain. If any key hits a quota
          limit, billing restriction, or HTTP error, execution drops cleanly to the next tier — and
          always resolves via the built-in Deterministic Legal Rule Engine.
        </p>

        <form onSubmit={handleSave} className="provider-form">
          <div className="provider-list">
            {order.map((id, idx) => {
              const info = providerMap.get(id as 'gemini' | 'openai' | 'grok');
              const diag = testResults?.find((r) => r.provider === id);
              return (
                <div key={id} className="provider-row">
                  <div className="provider-row-top">
                    <div className="provider-order-controls">
                      <span className="tier-badge">Tier {idx + 1}</span>
                      <button
                        type="button"
                        className="btn-mini-icon"
                        disabled={idx === 0}
                        onClick={() => moveProvider(idx, -1)}
                        aria-label={`Move ${id} up`}
                      >
                        <ArrowUp size={13} />
                      </button>
                      <button
                        type="button"
                        className="btn-mini-icon"
                        disabled={idx === order.length - 1}
                        onClick={() => moveProvider(idx, 1)}
                        aria-label={`Move ${id} down`}
                      >
                        <ArrowDown size={13} />
                      </button>
                    </div>

                    <div className="provider-title-block">
                      <strong>{info?.label || id}</strong>
                      <span className="mono-chip">
                        {info?.configured
                          ? `Configured (${info.maskedKey})`
                          : info?.hasPlaceholder
                            ? 'Masked placeholder detected'
                            : 'No secret key set'}
                      </span>
                    </div>

                    <label className="toggle-label">
                      <input
                        type="checkbox"
                        checked={enabled[id] ?? true}
                        onChange={(e) => setEnabled({ ...enabled, [id]: e.target.checked })}
                      />
                      <span>Enabled</span>
                    </label>
                  </div>

                  <div className="provider-fields">
                    <label className="field-group">
                      <span>Model ID</span>
                      <input
                        type="text"
                        value={models[id] || ''}
                        onChange={(e) => setModels({ ...models, [id]: e.target.value })}
                        placeholder="e.g. gemini-2.5-flash"
                      />
                    </label>
                    <label className="field-group">
                      <span>Replace API Key (stored server-side only)</span>
                      <input
                        type="password"
                        value={newKeys[id] || ''}
                        onChange={(e) => setNewKeys({ ...newKeys, [id]: e.target.value })}
                        placeholder={
                          info?.configured
                            ? 'Leave blank to keep existing key'
                            : 'Paste full secret key (e.g. sk-... or AIza...)'
                        }
                        autoComplete="off"
                      />
                    </label>
                  </div>

                  {diag && (
                    <div
                      className={`diag-banner ${diag.inferenceReady ? 'diag-ok' : 'diag-warn'}`}
                    >
                      {diag.inferenceReady ? (
                        <CheckCircle2 size={15} />
                      ) : (
                        <AlertTriangle size={15} />
                      )}
                      <span>
                        {diag.httpCode ? `HTTP ${diag.httpCode} · ` : ''}
                        {diag.latencyMs ? `${diag.latencyMs}ms · ` : ''}
                        {diag.message}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            <div className="provider-row provider-row-locked">
              <div className="provider-row-top">
                <div className="provider-order-controls">
                  <span className="tier-badge tier-badge-solid">Tier 4 · Safety Net</span>
                </div>
                <div className="provider-title-block">
                  <strong>ContractIQ Deterministic Legal Rule Engine</strong>
                  <span className="mono-chip">ContractIQ-RuleEngine-v4 · Zero external dependency</span>
                </div>
                <span className="status-pill-ok">
                  <ShieldCheck size={14} /> Always Ready
                </span>
              </div>
              {detResult && (
                <div className="diag-banner diag-ok">
                  <CheckCircle2 size={15} />
                  <span>
                    HTTP 200 · {detResult.latencyMs}ms · {detResult.message}
                  </span>
                </div>
              )}
            </div>
          </div>

          {feedback && <p className="dialog-feedback">{feedback}</p>}

          <div className="ciq-dialog-footer">
            <button
              type="button"
              className="btn-secondary"
              onClick={handleRunDiagnostics}
              disabled={testing}
            >
              <RefreshCw size={15} className={testing ? 'spin' : ''} />
              <span>{testing ? 'Probing Providers...' : 'Test Fallback Chain Live'}</span>
            </button>
            <div className="footer-right-actions">
              <button type="button" className="btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  );
};

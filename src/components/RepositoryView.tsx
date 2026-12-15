import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { exportContractPdf } from '../utils/exportContractPdf';
import type { ContractRecord } from '../types/clm';

interface RepositoryViewProps {
  contracts: ContractRecord[];
  onContractUpdated: (updated: ContractRecord) => void;
  onDeleteContract: (id: string) => void;
  onGoToWorkbench: () => void;
}

export const RepositoryView: React.FC<RepositoryViewProps> = ({
  contracts,
  onContractUpdated,
  onDeleteContract,
  onGoToWorkbench,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [signingId, setSigningId] = useState<string | null>(null);

  const inspectedContract = contracts.find((c) => c.id === inspectedId) || null;

  const filtered = contracts.filter((c) => {
    if (stageFilter !== 'ALL' && c.execution.stage !== stageFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        c.title.toLowerCase().includes(q) ||
        c.parties.counterparty.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const reviewContracts = contracts.filter(
    (c) => c.execution.stage === 'Redlining' || c.execution.stage === 'In Review'
  );
  const approvalContracts = contracts.filter((c) => c.execution.stage === 'Pending Approval');
  const executedContracts = contracts.filter((c) => c.execution.stage === 'Executed');

  const totalCount = Math.max(1, contracts.length);
  const executedCount = executedContracts.length;
  const approvalCount = approvalContracts.length;
  const reviewCount = reviewContracts.length;

  const totalValue = contracts.reduce((s, c) => s + (c.estimatedValue || 0), 0);
  const reviewValue = reviewContracts.reduce((s, c) => s + (c.estimatedValue || 0), 0);
  const approvalValue = approvalContracts.reduce((s, c) => s + (c.estimatedValue || 0), 0);
  const executedValue = executedContracts.reduce((s, c) => s + (c.estimatedValue || 0), 0);
  const filteredValue = filtered.reduce((s, c) => s + (c.estimatedValue || 0), 0);

  const handleQuickSignInVault = async (contract: ContractRecord) => {
    setSigningId(contract.id);
    try {
      const updated = await api.executeContract(contract.id, {
        reviewerName: 'Authorized Reviewer',
      });
      onContractUpdated(updated);
    } finally {
      setSigningId(null);
    }
  };

  return (
    <main className="repo-ledger-page">
      <div className="container">
        <header className="ledger-hero">
          <div>
            <p className="tag-lavender">CONTRACT VAULT</p>
            <h1>All Contracts ({contracts.length})</h1>
            <p className="ledger-sub">
              ${totalValue.toLocaleString()} total contracted value across active and signed
              agreements. Select any contract to inspect its terms, risk reduction, and export its
              Branded PDF.
            </p>
          </div>
          <button type="button" className="btn-white-pill" onClick={onGoToWorkbench}>
            + Review New Contract
          </button>
        </header>

        <div className="vault-kpi-grid">
          <article className="vault-kpi-card">
            <span>Total Portfolio Value</span>
            <strong>${totalValue.toLocaleString()}</strong>
            <small>{contracts.length} total agreements</small>
          </article>
          <article className="vault-kpi-card is-warn">
            <span>In Redlining &amp; Review</span>
            <strong>${reviewValue.toLocaleString()}</strong>
            <small>{reviewCount} contracts fixing traps</small>
          </article>
          <article className="vault-kpi-card is-violet">
            <span>Waiting Sign-Off</span>
            <strong>${approvalValue.toLocaleString()}</strong>
            <small>{approvalCount} contracts awaiting lock</small>
          </article>
          <article className="vault-kpi-card is-ok">
            <span>Signed &amp; Active</span>
            <strong>${executedValue.toLocaleString()}</strong>
            <small>{executedCount} executed contracts</small>
          </article>
        </div>

        <div className="portfolio-spectrum-wrap">
          <div className="spectrum-bar" aria-label="Contract lifecycle breakdown">
            <div
              className="seg-review"
              style={{ width: `${(reviewCount / totalCount) * 100}%` }}
            />
            <div
              className="seg-approval"
              style={{ width: `${(approvalCount / totalCount) * 100}%` }}
            />
            <div
              className="seg-executed"
              style={{ width: `${(executedCount / totalCount) * 100}%` }}
            />
          </div>
          <div className="spectrum-legend">
            <span>
              <i className="dot-review" /> In Review / Fixing ({reviewCount})
            </span>
            <span>
              <i className="dot-approval" /> Ready for Sign-Off ({approvalCount})
            </span>
            <span>
              <i className="dot-executed" /> Signed &amp; Active ({executedCount})
            </span>
          </div>
        </div>

        <div className="ledger-controls">
          <input
            type="search"
            className="ledger-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by contract name or partner..."
            aria-label="Search contracts"
          />

          <div className="ledger-filter-tabs">
            {['ALL', 'Redlining', 'In Review', 'Pending Approval', 'Executed'].map((st) => (
              <button
                key={st}
                type="button"
                className={stageFilter === st ? 'is-active' : ''}
                onClick={() => setStageFilter(st)}
              >
                {st === 'ALL' ? 'All' : st}
              </button>
            ))}
          </div>
        </div>

        <p className="ledger-filtered-total">
          Showing <strong>{filtered.length}</strong> contract{filtered.length === 1 ? '' : 's'} ·{' '}
          <strong>${filteredValue.toLocaleString()}</strong> combined value
        </p>

        {/* SELF-CONTAINED CONTRACT DOSSIER INSPECTOR (STAYS INSIDE CONTRACTS, IMMEDIATELY VISIBLE) */}
        {inspectedContract && (
          <section className="contract-dossier-panel" style={{ marginBlockStart: 0, marginBlockEnd: '2rem' }} aria-label="Contract Dossier">
            <div className="dossier-head">
              <div>
                <p className="tag-lavender">
                  {inspectedContract.docType} DOSSIER · {inspectedContract.execution.stage}
                </p>
                <h2>{inspectedContract.title}</h2>
                <p className="ledger-sub">
                  Counterparty: <strong>{inspectedContract.parties.counterparty}</strong> ·
                  Effective {inspectedContract.dates.effectiveDate} to{' '}
                  {inspectedContract.dates.expirationDate} · Governing Law:{' '}
                  {inspectedContract.governingLaw}
                </p>
              </div>
              <button
                type="button"
                className="btn-icon-close"
                onClick={() => setInspectedId(null)}
                aria-label="Close dossier"
              >
                <X size={16} />
              </button>
            </div>

            <div className="dossier-stats-row">
              <div className="dossier-stat-box">
                <span>Risk Reduction</span>
                <strong>
                  {inspectedContract.overallRiskScore} →{' '}
                  {inspectedContract.residualRiskScore ?? inspectedContract.overallRiskScore}/100
                </strong>
              </div>
              <div className="dossier-stat-box">
                <span>Clauses Fixed</span>
                <strong>
                  {inspectedContract.clauses.filter((cl) => cl.redlineStatus === 'accepted').length}{' '}
                  /{' '}
                  {
                    inspectedContract.clauses.filter((cl) => cl.redlineStatus !== 'not_needed')
                      .length
                  }
                </strong>
              </div>
              <div className="dossier-stat-box">
                <span>Obligations Tracked</span>
                <strong>{inspectedContract.obligations.length} Dates</strong>
              </div>
              <div className="dossier-action-btns">
                <button
                  type="button"
                  className="btn-story-white"
                  onClick={() => exportContractPdf(inspectedContract)}
                >
                  <Download size={15} />
                  <span>Download Branded PDF</span>
                </button>
                {inspectedContract.execution.stage !== 'Executed' && (
                  <button
                    type="button"
                    className="btn-accept"
                    disabled={signingId === inspectedContract.id}
                    onClick={() => handleQuickSignInVault(inspectedContract)}
                  >
                    <CheckCircle2 size={15} />
                    <span>
                      {signingId === inspectedContract.id ? 'Signing...' : 'Sign & Lock Now'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="dossier-columns">
              <div>
                <h3>Agreed Clauses &amp; Risk Notes</h3>
                <div className="dossier-clause-list">
                  {inspectedContract.clauses.map((cl) => {
                    const body =
                      cl.redlineStatus === 'accepted' ? cl.proposedText : cl.originalText;
                    return (
                      <article key={cl.id} className="dossier-clause-card">
                        <div className="wb-redline-head">
                          <strong>
                            {cl.sectionNumber}. {cl.heading}
                          </strong>
                          <span className={`redline-status-tag tag-${cl.redlineStatus}`}>
                            {cl.redlineStatus === 'accepted'
                              ? 'Fix Applied'
                              : cl.redlineStatus === 'pending'
                                ? 'Unresolved Risk'
                                : 'Standard'}
                          </span>
                        </div>
                        <p className="dossier-clause-body">{body}</p>
                      </article>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3>Audit Trail</h3>
                <div className="dossier-audit-list">
                  {inspectedContract.auditLog.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="dossier-audit-row">
                      <span className="dossier-audit-stage">{ev.stage}</span>
                      <strong>{ev.action}</strong>
                      <small>
                        {ev.actor} · {new Date(ev.timestamp).toLocaleString()}
                      </small>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="repo-table-caption"
          className="ledger-table-wrap"
        >
          <table className="ledger-table">
            <caption id="repo-table-caption" className="sr-only">
              Contract Portfolio Ledger
            </caption>
            <thead>
              <tr>
                <th>Contract</th>
                <th>Partner</th>
                <th>Value</th>
                <th>Risk</th>
                <th>Stage</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => {
                const risk = c.residualRiskScore ?? c.overallRiskScore;
                const isInspected = inspectedId === c.id;
                return (
                  <tr key={c.id} className={isInspected ? 'is-row-selected' : ''}>
                    <th>
                      <button
                        type="button"
                        className="ledger-name-btn"
                        onClick={() => setInspectedId(isInspected ? null : c.id)}
                      >
                        {c.title}
                      </button>
                      <span className="ledger-date">Expires {c.dates.expirationDate}</span>
                    </th>
                    <td>{c.parties.counterparty}</td>
                    <td className="mono-cell">
                      {c.estimatedValue > 0 ? `$${c.estimatedValue.toLocaleString()}` : '—'}
                    </td>
                    <td>
                      <span
                        className={`risk-pill ${
                          risk >= 70
                            ? 'risk-critical'
                            : risk >= 40
                              ? 'risk-high'
                              : 'risk-low'
                        }`}
                      >
                        {risk}/100
                      </span>
                    </td>
                    <td>
                      <span className="stage-state-badge">{c.execution.stage}</span>
                    </td>
                    <td>
                      <div className="table-row-actions">
                        <button
                          type="button"
                          className="btn-table-open"
                          onClick={() => setInspectedId(isInspected ? null : c.id)}
                        >
                          <Eye size={13} />
                          <span>{isInspected ? 'Hide' : 'Inspect'}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-table-open"
                          onClick={() => exportContractPdf(c)}
                          title="Download Branded Purple PDF"
                        >
                          <Download size={13} />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          className="btn-table-delete"
                          onClick={() => {
                            if (inspectedId === c.id) setInspectedId(null);
                            onDeleteContract(c.id);
                          }}
                          aria-label={`Delete ${c.title}`}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
};

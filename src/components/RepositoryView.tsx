import React, { useState } from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import type { ContractRecord } from '../types/clm';

interface RepositoryViewProps {
  contracts: ContractRecord[];
  onOpenContract: (id: string) => void;
  onDeleteContract: (id: string) => void;
  onGoToWorkbench: () => void;
}

export const RepositoryView: React.FC<RepositoryViewProps> = ({
  contracts,
  onOpenContract,
  onDeleteContract,
  onGoToWorkbench,
}) => {
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');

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

  const totalCount = Math.max(1, contracts.length);
  const executedCount = contracts.filter((c) => c.execution.stage === 'Executed').length;
  const approvalCount = contracts.filter((c) => c.execution.stage === 'Pending Approval').length;
  const reviewCount = contracts.length - executedCount - approvalCount;
  const totalValue = contracts.reduce((s, c) => s + (c.estimatedValue || 0), 0);

  return (
    <main className="repo-ledger-page">
      <div className="container">
        <header className="ledger-hero">
          <div>
            <p className="tag-lavender">PORTFOLIO REGISTER</p>
            <h1>All Contracts ({contracts.length})</h1>
            <p className="ledger-sub">
              ${totalValue.toLocaleString()} total contracted value across active and signed
              agreements. Click any row to walk it through the Workspace.
            </p>
          </div>
          <button type="button" className="btn-white-pill" onClick={onGoToWorkbench}>
            + Add Contract
          </button>
        </header>

        {/* PROPORTIONAL LIFECYCLE SPECTRUM BAR */}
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
              <i className="dot-approval" /> Waiting Sign-Off ({approvalCount})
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
            {['ALL', 'Redlining', 'Pending Approval', 'Executed'].map((st) => (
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

        {/* CLEAN BORDERLESS HAIRLINE TABLE */}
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
                return (
                  <tr key={c.id}>
                    <th>
                      <button
                        type="button"
                        className="ledger-name-btn"
                        onClick={() => onOpenContract(c.id)}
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
                          onClick={() => onOpenContract(c.id)}
                        >
                          Open <ArrowUpRight size={13} />
                        </button>
                        <button
                          type="button"
                          className="btn-table-delete"
                          onClick={() => onDeleteContract(c.id)}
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

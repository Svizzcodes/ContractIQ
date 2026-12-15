import React, { useState } from 'react';
import { Check, Copy, Download, FileSearch } from 'lucide-react';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import { exportContractPdf } from '../utils/exportContractPdf';
import type { ContractRecord, ObligationItem, ObligationStatus } from '../types/clm';

interface ObligationsViewProps {
  obligations: ObligationItem[];
  contracts: ContractRecord[];
  onToggleStatus: (contractId: string, obId: string, status: ObligationStatus) => void;
}

export const ObligationsView: React.FC<ObligationsViewProps> = ({
  obligations,
  contracts,
  onToggleStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObligationStatus>('ALL');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const filtered = obligations.filter(
    (o) => statusFilter === 'ALL' || o.status === statusFilter
  );

  const pendingCount = obligations.filter((o) => o.status === 'pending').length;
  const completedCount = obligations.filter((o) => o.status === 'completed').length;
  const atRiskCount = obligations.filter((o) => o.status === 'at_risk').length;

  const findContractAndClause = (ob: ObligationItem) => {
    const contract = contracts.find((c) => c.id === ob.contractId) || null;
    const clause =
      contract?.clauses.find((cl) => cl.sectionNumber === ob.sourceClause) || null;
    return { contract, clause };
  };

  const buildNoticeDraft = (ob: ObligationItem, contract: ContractRecord | null) => {
    const counterparty = contract?.parties.counterparty || ob.counterparty || 'Vendor';
    return `NOTICE REGARDING: ${ob.title}\nAgreement: ${ob.contractTitle}\nCounterparty: ${counterparty}\nRequired Action Deadline: ${ob.dueDate}\n\nDear ${counterparty} Legal & Account Team,\n\nPursuant to Section ${ob.sourceClause} of "${ob.contractTitle}", please treat this message as formal written record regarding our upcoming obligation (${ob.title}) due on ${ob.dueDate}.\n\n${ob.description}\n\nPlease confirm receipt in writing.\n\nSincerely,\nContractIQ Legal Operations`;
  };

  const handleCopyDraft = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2500);
    } catch {
      // clipboard fallback unavailable in headless environment
    }
  };

  return (
    <main className="deadlines-timeline-page">
      <StudioAuraCanvas variant="sunset-horizontal" />
      <div className="container deadlines-layer">
        <header className="timeline-hero">
          <div>
            <p className="tag-lavender">OBLIGATION &amp; RENEWAL COMMAND</p>
            <h1>Upcoming Deadlines &amp; Renewals</h1>
            <p className="ledger-sub">
              {pendingCount} pending · {atRiskCount} at risk · {completedCount} completed — inspect
              the source clause or copy an action notice directly without leaving this timeline.
            </p>
          </div>

          <div className="ledger-filter-tabs">
            {(['ALL', 'pending', 'at_risk', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                className={statusFilter === st ? 'is-active' : ''}
                onClick={() => setStatusFilter(st)}
              >
                {st === 'ALL' ? 'All' : st === 'completed' ? 'Done' : st.replace('_', ' ')}
              </button>
            ))}
          </div>
        </header>

        <div className="timeline-spine-wrap">
          <div className="timeline-spine-line" aria-hidden="true" />

          {filtered.map((ob) => {
            const key = `${ob.contractId}-${ob.id}`;
            const isExpanded = expandedKey === key;
            const { contract, clause } = findContractAndClause(ob);
            const noticeText = buildNoticeDraft(ob, contract);

            return (
              <div key={key} className="timeline-entry">
                <div className="timeline-date-col">
                  <span className={`timeline-node node-${ob.status}`} />
                  <time dateTime={ob.dueDate}>{ob.dueDate}</time>
                  <span className="timeline-cat">{ob.category}</span>
                </div>

                <div className="timeline-content-col">
                  <div className="timeline-entry-head">
                    <div>
                      <h3>{ob.title}</h3>
                      <p>{ob.description}</p>
                    </div>

                    <div className="ob-status-controls">
                      {(['pending', 'completed', 'at_risk'] as ObligationStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          className={`ob-status-btn ${ob.status === st ? `is-${st}` : ''}`}
                          onClick={() => ob.contractId && onToggleStatus(ob.contractId, ob.id, st)}
                        >
                          {st === 'completed' ? 'Done' : st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="timeline-entry-foot">
                    <span>
                      Contract: <strong>{ob.contractTitle}</strong> · Owner: {ob.owner}
                    </span>
                    <div className="wb-btn-row">
                      <button
                        type="button"
                        className="btn-link-accent"
                        onClick={() => setExpandedKey(isExpanded ? null : key)}
                      >
                        <FileSearch size={13} />
                        <span>{isExpanded ? 'Hide Clause & Notice' : 'Inspect Clause & Notice'}</span>
                      </button>
                      {contract && (
                        <button
                          type="button"
                          className="btn-link-accent"
                          onClick={() => exportContractPdf(contract)}
                        >
                          <Download size={13} />
                          <span>Contract PDF</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="deadline-action-drawer">
                      <div className="deadline-drawer-col">
                        <span className="split-col-label">
                          Source Clause (Section {ob.sourceClause})
                        </span>
                        <p className="deadline-source-quote">
                          {clause
                            ? clause.redlineStatus === 'accepted'
                              ? clause.proposedText
                              : clause.originalText
                            : ob.description}
                        </p>
                      </div>

                      <div className="deadline-drawer-col">
                        <div className="deadline-notice-head">
                          <span className="split-col-label">Ready-to-Send Notice Draft</span>
                          <button
                            type="button"
                            className="btn-wb-subtle"
                            onClick={() => handleCopyDraft(key, noticeText)}
                          >
                            {copiedKey === key ? <Check size={13} /> : <Copy size={13} />}
                            <span>{copiedKey === key ? 'Copied' : 'Copy Notice'}</span>
                          </button>
                        </div>
                        <pre className="deadline-notice-pre">{noticeText}</pre>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
};

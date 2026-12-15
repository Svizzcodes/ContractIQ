import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import type { ObligationItem, ObligationStatus } from '../types/clm';

interface ObligationsViewProps {
  obligations: ObligationItem[];
  onToggleStatus: (contractId: string, obId: string, status: ObligationStatus) => void;
  onOpenContract: (contractId: string) => void;
}

export const ObligationsView: React.FC<ObligationsViewProps> = ({
  obligations,
  onToggleStatus,
  onOpenContract,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | ObligationStatus>('ALL');

  const filtered = obligations.filter(
    (o) => statusFilter === 'ALL' || o.status === statusFilter
  );

  const pendingCount = obligations.filter((o) => o.status === 'pending').length;
  const completedCount = obligations.filter((o) => o.status === 'completed').length;
  const atRiskCount = obligations.filter((o) => o.status === 'at_risk').length;

  return (
    <main className="deadlines-timeline-page">
      <StudioAuraCanvas variant="sunset-horizontal" />
      <div className="container deadlines-layer">
        <header className="timeline-hero">
          <div>
            <p className="tag-lavender">CHRONOLOGICAL CALENDAR</p>
            <h1>Upcoming Deadlines &amp; Renewals</h1>
            <p className="ledger-sub">
              {pendingCount} pending · {atRiskCount} at risk · {completedCount} completed — every
              date extracted directly from your agreements.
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

        {/* VERTICAL CHRONOLOGICAL TIMELINE SPINE */}
        <div className="timeline-spine-wrap">
          <div className="timeline-spine-line" aria-hidden="true" />

          {filtered.map((ob) => (
            <div key={`${ob.contractId}-${ob.id}`} className="timeline-entry">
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
                  {ob.contractId && (
                    <button
                      type="button"
                      className="btn-link-accent"
                      onClick={() => onOpenContract(ob.contractId!)}
                    >
                      Open in Workspace <ArrowUpRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
};

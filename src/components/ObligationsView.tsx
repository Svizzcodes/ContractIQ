import React, { useState } from 'react';
import { BellRing, Check, Copy, Download, FileSearch, Mail } from 'lucide-react';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import { exportContractPdf } from '../utils/exportContractPdf';
import type { ContractRecord, ObligationItem, ObligationStatus } from '../types/clm';

interface ObligationsViewProps {
  obligations: ObligationItem[];
  contracts: ContractRecord[];
  onToggleStatus: (contractId: string, obId: string, status: ObligationStatus) => void;
}

type DeadlineFilter = 'COMING_SOON' | 'OPEN' | 'ALL' | ObligationStatus;

function getDaysUntil(dueDate: string): number {
  const due = new Date(`${dueDate}T00:00:00Z`).getTime();
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((due - todayUtc) / 86400000);
}

function formatCountdownLabel(days: number, status: ObligationStatus): string {
  if (status === 'completed') return 'Completed';
  if (days < 0) return `${Math.abs(days)}d overdue`;
  if (days === 0) return 'Due today';
  if (days === 1) return 'Due tomorrow';
  return `In ${days} days`;
}

export const ObligationsView: React.FC<ObligationsViewProps> = ({
  obligations,
  contracts,
  onToggleStatus,
}) => {
  const [statusFilter, setStatusFilter] = useState<DeadlineFilter>('COMING_SOON');
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recipientEmail, setRecipientEmail] = useState<string>('');
  const [emailPromptNote, setEmailPromptNote] = useState<string | null>(null);

  const openObligations = obligations.filter((o) => o.status !== 'completed');
  const nearestDeadline = openObligations[0] || obligations[0] || null;
  const nearestDays = nearestDeadline ? getDaysUntil(nearestDeadline.dueDate) : null;

  const nearWindow = openObligations.filter((o) => getDaysUntil(o.dueDate) <= 90);
  const comingSoonItems = nearWindow.length > 0 ? nearWindow : openObligations.slice(0, 4);

  const filtered =
    statusFilter === 'COMING_SOON'
      ? comingSoonItems
      : statusFilter === 'OPEN'
        ? openObligations
        : statusFilter === 'ALL'
          ? obligations
          : obligations.filter((o) => o.status === statusFilter);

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
      // clipboard fallback unavailable
    }
  };

  const handleEmailUpcomingDigest = () => {
    const cleanEmail = recipientEmail.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setEmailPromptNote('Enter an email address above first.');
      return;
    }
    setEmailPromptNote(null);
    const topItems = openObligations.slice(0, 6);
    const subject = encodeURIComponent(
      `ContractIQ Deadline Alert: Nearest due ${nearestDeadline?.dueDate || ''} (${topItems.length} upcoming)`
    );
    const body = encodeURIComponent(
      `Upcoming ContractIQ Deadlines & Renewal Cutoffs:\n\n` +
        topItems
          .map(
            (o) =>
              `• ${o.dueDate} (${formatCountdownLabel(getDaysUntil(o.dueDate), o.status)}) — ${o.title} [${o.owner}]\n  ${o.description}`
          )
          .join('\n\n')
    );
    if (nearestDeadline) {
      const { contract } = findContractAndClause(nearestDeadline);
      if (contract) exportContractPdf(contract);
    }
    window.location.href = `mailto:${encodeURIComponent(cleanEmail)}?subject=${subject}&body=${body}`;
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
              {pendingCount} pending · {atRiskCount} at risk · {completedCount} done — catches
              upcoming renewal cutoffs, invoice milestones, and compliance audits before they lock
              you in.
            </p>
          </div>

          <div className="ledger-filter-tabs">
            {(
              [
                { id: 'COMING_SOON', label: `Coming Soon (${comingSoonItems.length})` },
                { id: 'ALL', label: `All (${obligations.length})` },
                { id: 'pending', label: 'Pending' },
                { id: 'at_risk', label: 'At Risk' },
                { id: 'completed', label: 'Done' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={statusFilter === tab.id ? 'is-active' : ''}
                onClick={() => setStatusFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </header>

        {/* 4-CARD DEADLINES COMMAND TAB STRIP AT THE TOP */}
        <div className="vault-kpi-grid" role="tablist" aria-label="Deadline summary tabs">
          <button
            type="button"
            className={`vault-kpi-card deadline-kpi-btn ${statusFilter === 'COMING_SOON' ? 'is-selected' : 'is-warn'}`}
            onClick={() => setStatusFilter('COMING_SOON')}
          >
            <span>Nearest Deadline</span>
            <strong>{nearestDeadline ? nearestDeadline.dueDate : 'None'}</strong>
            <small>
              {nearestDeadline && nearestDays !== null
                ? `${formatCountdownLabel(nearestDays, nearestDeadline.status)} · ${nearestDeadline.category}`
                : 'No pending dates'}
            </small>
          </button>

          <button
            type="button"
            className={`vault-kpi-card deadline-kpi-btn ${statusFilter === 'COMING_SOON' ? 'is-selected' : 'is-violet'}`}
            onClick={() => setStatusFilter('COMING_SOON')}
          >
            <span>Coming Soon (≤90d)</span>
            <strong>{comingSoonItems.length}</strong>
            <small>Approaching obligations</small>
          </button>

          <button
            type="button"
            className={`vault-kpi-card deadline-kpi-btn ${statusFilter === 'OPEN' ? 'is-selected' : ''}`}
            onClick={() => setStatusFilter('OPEN')}
          >
            <span>Open &amp; At Risk</span>
            <strong>{pendingCount + atRiskCount}</strong>
            <small>{atRiskCount} flagged at risk</small>
          </button>

          <button
            type="button"
            className={`vault-kpi-card deadline-kpi-btn ${statusFilter === 'completed' ? 'is-selected' : 'is-ok'}`}
            onClick={() => setStatusFilter('completed')}
          >
            <span>Completed</span>
            <strong>{completedCount}</strong>
            <small>Settled &amp; archived</small>
          </button>
        </div>

        {/* NEAREST APPROACHING DEADLINE ALERT BANNER */}
        {nearestDeadline && nearestDays !== null && (
          <section className="nearest-deadline-banner" aria-label="Nearest Approaching Deadline">
            <div className="nearest-banner-left">
              <div className="nearest-kicker-row">
                <BellRing size={15} className="tone-warn" />
                <span>
                  NEAREST APPROACHING ·{' '}
                  {formatCountdownLabel(nearestDays, nearestDeadline.status).toUpperCase()} (
                  {nearestDeadline.dueDate})
                </span>
              </div>
              <h2>{nearestDeadline.title}</h2>
              <p>{nearestDeadline.description}</p>
            </div>
            <div className="nearest-banner-actions">
              <div className="deadline-email-row">
                <input
                  type="email"
                  className="wb-input deadline-email-input"
                  value={recipientEmail}
                  onChange={(e) => {
                    setRecipientEmail(e.target.value);
                    if (emailPromptNote) setEmailPromptNote(null);
                  }}
                  placeholder="Enter your email ID"
                  aria-label="Recipient email address"
                />
                <button
                  type="button"
                  className="btn-story-white"
                  onClick={handleEmailUpcomingDigest}
                >
                  <Mail size={15} />
                  <span>Email Digest &amp; PDF</span>
                </button>
              </div>
              {emailPromptNote && <span className="error-inline">{emailPromptNote}</span>}
              <button
                type="button"
                className="btn-wb-subtle"
                onClick={() => {
                  const key = `${nearestDeadline.contractId}-${nearestDeadline.id}`;
                  setExpandedKey(expandedKey === key ? null : key);
                }}
              >
                <FileSearch size={14} />
                <span>Inspect Action Notice</span>
              </button>
            </div>
          </section>
        )}

        <div className="timeline-spine-wrap">
          <div className="timeline-spine-line" aria-hidden="true" />

          {filtered.map((ob) => {
            const key = `${ob.contractId}-${ob.id}`;
            const isExpanded = expandedKey === key;
            const days = getDaysUntil(ob.dueDate);
            const isNear = ob.status !== 'completed' && days <= 90;
            const { contract, clause } = findContractAndClause(ob);
            const noticeText = buildNoticeDraft(ob, contract);

            return (
              <div key={key} className="timeline-entry">
                <div className="timeline-date-col">
                  <span className={`timeline-node node-${ob.status}`} />
                  <time dateTime={ob.dueDate}>{ob.dueDate}</time>
                  <span className={`countdown-chip ${isNear ? 'is-near' : ''}`}>
                    {formatCountdownLabel(days, ob.status)}
                  </span>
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

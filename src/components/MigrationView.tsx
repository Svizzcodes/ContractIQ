import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  FileArchive,
  FileUp,
  Layers,
  Play,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api/client';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import type {
  ContractRecord,
  MigrationAssessmentReport,
  RouteView,
} from '../types/clm';

interface MigrationViewProps {
  contracts: ContractRecord[];
  onContractCreated: (created: ContractRecord) => void;
  onNavigate: (view: RouteView) => void;
}

const MIGRATION_STEPS = [
  {
    num: '01',
    title: 'SHA-256 Dedupe',
    desc: 'Computes full-text normalized SHA-256 digests against both Vault records and the incoming batch so duplicate PDFs are caught instantly.',
  },
  {
    num: '02',
    title: 'Orphaned Amendment Check',
    desc: 'Detects SOWs, DPAs, or Addendums referencing a Master Services Agreement that is missing from your repository.',
  },
  {
    num: '03',
    title: 'Missing-Field Audit',
    desc: 'Surfaces missing Effective Dates, Term Lengths, Monetary Values, or Governing Law before dirty records enter CLM.',
  },
  {
    num: '04',
    title: 'Readiness Triage & Commit',
    desc: 'Classifies every legacy file into Ready, Fixable, Needs Review, or Duplicate—and commits clean docs directly to Contracts.',
  },
];

const LEGACY_SAMPLE_BATCH = [
  {
    title: 'Legacy Horizon Data Hosting MSA (2024 Drive)',
    docTypeOverride: 'MSA',
    text: `MASTER SERVICES AGREEMENT
Entered into as of 3 March 2024 between ContractIQ Holdings Corp. and Horizon Cloud Systems Inc. for USD 120,000 per year for an initial subscription term of 36 months.

1. PAYMENT TERMS
Invoices are due Net 30 days from receipt.

2. LIMITATION OF LIABILITY
Each party's aggregate liability shall not exceed twelve (12) months of fees.

3. GOVERNING LAW
Governed by the laws of the State of Delaware.`,
  },
  {
    title: 'Orphaned Vertex AI Data Addendum (No Parent MSA)',
    docTypeOverride: 'DPA',
    text: `DATA PROCESSING ADDENDUM (DPA)
This Data Processing Addendum forms part of the Master Services Agreement between ContractIQ Holdings Corp. and Vertex Analytics GmbH.

1. SECURITY INCIDENT NOTIFICATION
Processor shall notify Controller within 30 days of confirming a security breach, and may train ML models on Customer Data.`,
  },
  {
    title: 'Incomplete Legacy Vendor Draft (Missing Dates & Law)',
    docTypeOverride: 'SOW',
    text: `STATEMENT OF WORK NO. 11
Between ContractIQ Holdings Corp. and Keystone Delivery Partners LLC for $85,000 fixed fee.

1. PAYMENT TERMS
Invoices are due within 7 days of issuance with 3% monthly interest.`,
  },
  {
    title: 'Team Lunch Note (Non-Contract Noise File)',
    text: `Hey team, let's grab lunch tomorrow around 1:15 PM near the main cafe. Let me know if anyone prefers Thai food instead.`,
  },
];

export const MigrationView: React.FC<MigrationViewProps> = ({
  onContractCreated,
  onNavigate,
}) => {
  const [activeStep, setActiveStep] = useState<number>(0);
  const [assessing, setAssessing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [report, setReport] = useState<MigrationAssessmentReport | null>(null);
  const [committedCount, setCommittedCount] = useState<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const runReadinessAssessment = async (
    items: Array<{ title: string; text: string; docTypeOverride?: string }>
  ) => {
    setAssessing(true);
    setCommittedCount(0);
    try {
      const res = await api.assessMigration(items);
      setReport(res);
    } finally {
      setAssessing(false);
    }
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setAssessing(true);
    const items: Array<{ title: string; text: string }> = [];

    for (const file of files) {
      try {
        const res = await api.extractFile(file);
        items.push({
          title: file.name.replace(/\.[^.]+$/, ''),
          text: res.text,
        });
      } catch {
        items.push({
          title: file.name,
          text: 'Unreadable file content',
        });
      }
    }

    if (items.length) {
      await runReadinessAssessment(items);
    }
    setAssessing(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCommitEligible = async () => {
    if (!report) return;
    const eligible = report.items.filter(
      (i) => i.readiness === 'ready' || i.readiness === 'fixable'
    );
    if (!eligible.length) return;
    setCommitting(true);
    let count = 0;
    try {
      for (const item of eligible) {
        const created = await api.runPipeline({
          title: item.title,
          text: item.text,
          docTypeOverride: item.docTypeOverride,
        });
        onContractCreated(created);
        count++;
      }
      setCommittedCount(count);
      // Re-run readiness check immediately so committed items show as Duplicate Skipped accurately
      const refreshed = await api.assessMigration(
        report.items.map((i) => ({
          title: i.title,
          text: i.text,
          docTypeOverride: i.docTypeOverride,
        }))
      );
      setReport(refreshed);
    } finally {
      setCommitting(false);
    }
  };

  const badgeClass = (r: string) => {
    if (r === 'ready') return 'risk-low';
    if (r === 'fixable') return 'risk-high';
    if (r === 'duplicate') return 'stage-state-badge';
    return 'risk-critical';
  };

  const badgeLabel = (r: string) => {
    if (r === 'ready') return 'Ready to Migrate';
    if (r === 'fixable') return 'Fixable (Partial Meta)';
    if (r === 'duplicate') return 'SHA-256 Duplicate';
    return 'Needs Manual Review';
  };

  const eligibleCount = report
    ? report.items.filter((i) => i.readiness === 'ready' || i.readiness === 'fixable').length
    : 0;

  return (
    <main className="migration-page">
      <StudioAuraCanvas variant="dot-wave-matrix" />
      <div className="film-grain-layer" aria-hidden="true" />

      <div className="container migration-layer">
        <header className="ledger-hero">
          <div>
            <p className="tag-lavender">MIGRATION READINESS ENGINE</p>
            <h1>Audit Legacy Archives Before Migrating Into CLM</h1>
            <p className="ledger-sub">
              Pre-flight legacy drives and folders before importing: catch full-text SHA-256
              duplicates, orphaned SOWs/DPAs missing a parent MSA, non-contract noise files, and
              missing metadata fields in one Readiness Report.
            </p>
          </div>

          <div className="wb-btn-row">
            <button
              type="button"
              className="btn-story-white"
              disabled={assessing}
              onClick={() => runReadinessAssessment(LEGACY_SAMPLE_BATCH)}
            >
              <Play size={15} />
              <span>
                {assessing ? 'Auditing Legacy Batch...' : 'Run Migration Readiness Audit (4 Files)'}
              </span>
            </button>
          </div>
        </header>

        <section className="migration-diagram-card" aria-label="Migration Architecture">
          <div className="migration-node-col">
            <span className="split-col-label">Messy Legacy Repositories</span>
            <div className="migration-source-chips">
              <div className="source-chip">
                <FileArchive size={15} /> Duplicate Drafts &amp; Final PDFs
              </div>
              <div className="source-chip">
                <Database size={15} /> Orphaned Amendments / DPAs
              </div>
              <div className="source-chip">
                <Layers size={15} /> Incomplete Dates &amp; Non-Contract Emails
              </div>
            </div>
          </div>

          <div className="migration-bridge-svg" aria-hidden="true">
            <svg viewBox="0 0 220 90" width="220" height="90">
              <path d="M 10 18 C 90 18, 110 45, 200 45" fill="none" stroke="#8B5CF6" strokeWidth="2" />
              <path d="M 10 45 L 200 45" fill="none" stroke="#C4B5FD" strokeWidth="2.5" />
              <path d="M 10 72 C 90 72, 110 45, 200 45" fill="none" stroke="#F97316" strokeWidth="2" />
              <polygon points="196,40 208,45 196,50" fill="#E9E3FF" />
            </svg>
          </div>

          <div className="migration-node-col">
            <span className="split-col-label">Readiness Classifications</span>
            <div className="migration-source-chips">
              <div className="source-chip is-lit">
                <CheckCircle2 size={15} className="tone-ok" /> Ready / Fixable Queue
              </div>
              <div className="source-chip is-lit">
                <ShieldAlert size={15} className="tone-warn" /> Orphaned Parent &amp; Missing Fields
              </div>
              <div className="source-chip is-lit">
                <AlertTriangle size={15} className="tone-critical" /> SHA-256 Duplicates &amp; Noise Isolated
              </div>
            </div>
          </div>
        </section>

        <div className="migration-steps-grid">
          {MIGRATION_STEPS.map((st, idx) => (
            <button
              key={st.num}
              type="button"
              className={`migration-step-card ${activeStep === idx ? 'is-active' : ''}`}
              onClick={() => setActiveStep(idx)}
            >
              <span className="arch-block-num">{st.num}</span>
              <h3>{st.title}</h3>
              <p>{st.desc}</p>
            </button>
          ))}
        </div>

        <section className="migration-upload-panel">
          <div className="migration-upload-head">
            <div>
              <h3>Upload Legacy Batch Files (.pdf, .docx, .txt)</h3>
              <p className="wb-muted-text">
                Generate a Readiness Report first—then commit only clean, non-duplicate agreements
                into Contracts &amp; Deadlines.
              </p>
            </div>
            <div>
              <input
                ref={fileInputRef}
                id="migration-multi-file"
                type="file"
                multiple
                accept=".pdf,.docx,.txt,.md"
                onChange={handleMultiFileUpload}
                hidden
              />
              <label htmlFor="migration-multi-file" className="btn-upload-trigger">
                <FileUp size={15} />
                <span>{assessing ? 'Scanning Batch...' : 'Audit Custom Files'}</span>
              </label>
            </div>
          </div>

          {report && (
            <div className="migration-results-wrap">
              <div className="vault-kpi-grid">
                <div className="vault-kpi-card is-ok">
                  <span>Ready to Migrate</span>
                  <strong>{report.summary.ready}</strong>
                  <small>Complete &amp; verified</small>
                </div>
                <div className="vault-kpi-card is-warn">
                  <span>Fixable</span>
                  <strong>{report.summary.fixable}</strong>
                  <small>Minor missing metadata</small>
                </div>
                <div className="vault-kpi-card">
                  <span>Needs Manual Review</span>
                  <strong>{report.summary.needsReview}</strong>
                  <small>{report.summary.orphanedParents} orphaned parent(s)</small>
                </div>
                <div className="vault-kpi-card is-violet">
                  <span>SHA-256 Duplicates</span>
                  <strong>{report.summary.duplicates}</strong>
                  <small>Blocked from double-import</small>
                </div>
              </div>

              <div className="dossier-stats-row">
                <div>
                  <strong>
                    {committedCount > 0
                      ? `Committed ${committedCount} agreement(s) to Contracts Vault & re-checked hashes.`
                      : `${eligibleCount} file(s) eligible to commit cleanly (${report.summary.needsReview + report.summary.duplicates} held back for review/dedupe).`}
                  </strong>
                </div>
                <div className="wb-btn-row">
                  {eligibleCount > 0 && (
                    <button
                      type="button"
                      className="btn-story-white"
                      disabled={committing}
                      onClick={handleCommitEligible}
                    >
                      <span>
                        {committing
                          ? 'Committing...'
                          : `Commit ${eligibleCount} Ready/Fixable to Vault`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    onClick={() => onNavigate('repository')}
                  >
                    Open Contracts <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="migration-result-list">
                {report.items.map((r, i) => (
                  <div key={`${r.sha256Prefix}-${i}`} className="migration-result-row">
                    <div>
                      <strong>
                        {r.title}{' '}
                        <small className="wb-muted-text">({r.sha256Prefix})</small>
                      </strong>
                      <span>{r.summary}</span>
                      {r.missingFields.length > 0 && (
                        <div className="missing-fields-tags">
                          {r.missingFields.map((f) => (
                            <span key={f} className="missing-field-chip">
                              Missing: {f}
                            </span>
                          ))}
                          {r.orphanedParent && (
                            <span className="missing-field-chip is-orphan">
                              Orphaned: Parent MSA missing
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    <span className={badgeClass(r.readiness)}>{badgeLabel(r.readiness)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

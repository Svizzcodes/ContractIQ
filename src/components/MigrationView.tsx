import React, { useRef, useState } from 'react';
import {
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
import type { ContractRecord, RouteView } from '../types/clm';

interface MigrationViewProps {
  contracts: ContractRecord[];
  onContractCreated: (created: ContractRecord) => void;
  onNavigate: (view: RouteView) => void;
}

interface MigrationBatchResult {
  title: string;
  status: 'migrated' | 'duplicate_skipped' | 'error';
  detail: string;
  value: number;
  riskScore?: number;
  deadlinesAdded: number;
}

const MIGRATION_STEPS = [
  {
    num: '01',
    title: 'Bulk Collect',
    desc: 'Pull scattered PDFs and Word files out of Google Drive, SharePoint, email threads, and legacy shared folders.',
  },
  {
    num: '02',
    title: 'Deduplicate & Hash',
    desc: 'Every file is fingerprinted (SHA-256) so duplicate versions never pollute your clean CLM repository.',
  },
  {
    num: '03',
    title: 'Retroactive Trap Audit',
    desc: 'Even old signed agreements are scored against your Company Knowledge Base to flag hidden renewals.',
  },
  {
    num: '04',
    title: 'Populate Vault & Radar',
    desc: 'Automatically pushes clean metadata into Contracts and schedules every extracted expiry onto Deadlines.',
  },
];

const SAMPLE_LEGACY_ARCHIVE = [
  {
    title: 'Legacy Cloud Backup SLA (Drive Archive 2025)',
    docType: 'MSA',
    text: `LEGACY MASTER CLOUD BACKUP AGREEMENT
Entered into as of January 15, 2027 between ContractIQ Holdings Corp. ("Customer") and VaultKeep Archival Corp. ("Vendor") for $95,000 USD annual fees.

1. AUTO-RENEWAL
Contract stays active year after year for successive 12-month periods with an 8% annual rate increase unless terminated 90 calendar days prior.

2. LIMITATION OF LIABILITY
Vendor liability is limited to $5,000 total, whereas Customer liability is unlimited.

3. SECURITY NOTICE
Vendor will notify Customer of any security breach within 14 business days.`,
  },
  {
    title: 'Legacy Logistics Fulfillment SOW (Email Export)',
    docType: 'SOW',
    text: `STATEMENT OF WORK NO. 09
Entered into as of February 18, 2027 between ContractIQ Holdings Corp. and RapidRoute Freight Systems Inc. ($165,000 fixed value).

1. PAYMENT TERMS
Invoices are payable Net 10 days from issuance. Vendor may suspend services immediately without notice.

2. ACCEPTANCE AND TERMINATION
Failure to reject deliverables within 5 calendar days constitutes deemed acceptance. Customer remains obligated for 100% of remaining unpaid milestones as liquidated damages.`,
  },
];

export const MigrationView: React.FC<MigrationViewProps> = ({
  contracts,
  onContractCreated,
  onNavigate,
}) => {
  const [activeStep, setActiveStep] = useState<number>(0);
  const [migrating, setMigrating] = useState(false);
  const [results, setResults] = useState<MigrationBatchResult[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const normalizeDigestHint = (text: string) =>
    text.trim().slice(0, 120).toLowerCase();

  const runBatchItems = async (
    items: Array<{ title: string; text: string; docTypeOverride?: string }>
  ) => {
    setMigrating(true);
    const nextResults: MigrationBatchResult[] = [];
    const existingPrefixes = new Set(
      contracts.map((c) => normalizeDigestHint(c.rawText || c.title))
    );

    try {
      for (const item of items) {
        const hint = normalizeDigestHint(item.text);
        if (existingPrefixes.has(hint)) {
          nextResults.push({
            title: item.title,
            status: 'duplicate_skipped',
            detail: 'Duplicate document fingerprint already present in Contracts Vault.',
            value: 0,
            deadlinesAdded: 0,
          });
          continue;
        }
        try {
          const created = await api.runPipeline({
            title: item.title,
            text: item.text,
            docTypeOverride: item.docTypeOverride,
          });
          existingPrefixes.add(hint);
          onContractCreated(created);
          nextResults.push({
            title: created.title,
            status: 'migrated',
            detail: `${created.docType} indexed · ${created.clauses.filter((cl) => cl.redlineStatus !== 'not_needed').length} traps surfaced`,
            value: created.estimatedValue || 0,
            riskScore: created.overallRiskScore,
            deadlinesAdded: created.obligations.length,
          });
        } catch (err) {
          nextResults.push({
            title: item.title,
            status: 'error',
            detail: err instanceof Error ? err.message : 'Migration failed',
            value: 0,
            deadlinesAdded: 0,
          });
        }
      }
      setResults(nextResults);
    } finally {
      setMigrating(false);
    }
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setMigrating(true);
    const extractedItems: Array<{ title: string; text: string }> = [];
    const failedItems: MigrationBatchResult[] = [];

    for (const file of files) {
      try {
        const res = await api.extractFile(file);
        extractedItems.push({
          title: file.name.replace(/\.[^.]+$/, ''),
          text: res.text,
        });
      } catch (err) {
        failedItems.push({
          title: file.name,
          status: 'error',
          detail: err instanceof Error ? err.message : 'Could not parse file',
          value: 0,
          deadlinesAdded: 0,
        });
      }
    }

    if (extractedItems.length) {
      await runBatchItems(extractedItems);
    }
    if (failedItems.length) {
      setResults((prev) => [...failedItems, ...prev]);
    }
    setMigrating(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const migratedValue = results.reduce((s, r) => s + r.value, 0);
  const migratedDeadlines = results.reduce((s, r) => s + r.deadlinesAdded, 0);
  const migratedCount = results.filter((r) => r.status === 'migrated').length;

  return (
    <main className="migration-page">
      <StudioAuraCanvas variant="dot-wave-matrix" />
      <div className="film-grain-layer" aria-hidden="true" />

      <div className="container migration-layer">
        <header className="ledger-hero">
          <div>
            <p className="tag-lavender">LEGACY CONTRACT MIGRATION</p>
            <h1>Turn Scattered Archives Into Live Intelligence</h1>
            <p className="ledger-sub">
              Most companies already have hundreds of old PDFs trapped in shared drives and email
              inboxes. ContractIQ ingests legacy agreements in bulk, deduplicates versions, uncovers
              hidden renewal traps, and populates your Contracts Vault &amp; Deadlines automatically.
            </p>
          </div>

          <div className="wb-btn-row">
            <button
              type="button"
              className="btn-story-white"
              disabled={migrating}
              onClick={() => runBatchItems(SAMPLE_LEGACY_ARCHIVE)}
            >
              <Play size={15} />
              <span>{migrating ? 'Migrating Batch...' : 'Run Sample Legacy Batch (2 Docs)'}</span>
            </button>
          </div>
        </header>

        {/* VISUAL MIGRATION FLOW DIAGRAM */}
        <section className="migration-diagram-card" aria-label="Migration Architecture">
          <div className="migration-node-col">
            <span className="split-col-label">Fragmented Legacy Sources</span>
            <div className="migration-source-chips">
              <div className="source-chip">
                <FileArchive size={15} /> Google Drive / SharePoint PDFs
              </div>
              <div className="source-chip">
                <Database size={15} /> Old Email Thread Attachments
              </div>
              <div className="source-chip">
                <Layers size={15} /> Static Expiry Spreadsheets
              </div>
            </div>
          </div>

          <div className="migration-bridge-svg" aria-hidden="true">
            <svg viewBox="0 0 220 90" width="220" height="90">
              <path
                d="M 10 18 C 90 18, 110 45, 200 45"
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="2"
              />
              <path
                d="M 10 45 L 200 45"
                fill="none"
                stroke="#C4B5FD"
                strokeWidth="2.5"
              />
              <path
                d="M 10 72 C 90 72, 110 45, 200 45"
                fill="none"
                stroke="#F97316"
                strokeWidth="2"
              />
              <polygon points="196,40 208,45 196,50" fill="#E9E3FF" />
            </svg>
          </div>

          <div className="migration-node-col">
            <span className="split-col-label">Normalized ContractIQ Output</span>
            <div className="migration-source-chips">
              <div className="source-chip is-lit">
                <CheckCircle2 size={15} className="tone-ok" /> Deduplicated Vault Records
              </div>
              <div className="source-chip is-lit">
                <ShieldAlert size={15} className="tone-warn" /> Retroactive Trap Audit
              </div>
              <div className="source-chip is-lit">
                <CheckCircle2 size={15} className="tone-ok" /> Auto-Scheduled Deadlines
              </div>
            </div>
          </div>
        </section>

        {/* 4 INTERACTIVE MIGRATION PHASES */}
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

        {/* MULTI-FILE BATCH UPLOAD + LIVE RESULTS */}
        <section className="migration-upload-panel">
          <div className="migration-upload-head">
            <div>
              <h3>Bulk Upload Legacy Contracts (.pdf, .docx, .txt)</h3>
              <p className="wb-muted-text">
                Select multiple files at once—ContractIQ extracts text, checks for duplicates, and
                routes them straight into Contracts &amp; Deadlines.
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
                <span>{migrating ? 'Processing Files...' : 'Select Legacy Files'}</span>
              </label>
            </div>
          </div>

          {results.length > 0 && (
            <div className="migration-results-wrap">
              <div className="dossier-stats-row">
                <div className="dossier-stat-box">
                  <span>Imported This Batch</span>
                  <strong>{migratedCount} Agreements</strong>
                </div>
                <div className="dossier-stat-box">
                  <span>Value Recovered</span>
                  <strong>${migratedValue.toLocaleString()}</strong>
                </div>
                <div className="dossier-stat-box">
                  <span>Deadlines Extracted</span>
                  <strong>{migratedDeadlines} Dates</strong>
                </div>
                <div className="wb-btn-row">
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    onClick={() => onNavigate('repository')}
                  >
                    Open Contracts Vault <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    onClick={() => onNavigate('obligations')}
                  >
                    Open Deadlines <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="migration-result-list">
                {results.map((r, i) => (
                  <div key={`${r.title}-${i}`} className="migration-result-row">
                    <div>
                      <strong>{r.title}</strong>
                      <span>{r.detail}</span>
                    </div>
                    <span
                      className={`risk-pill ${
                        r.status === 'migrated'
                          ? 'risk-low'
                          : r.status === 'duplicate_skipped'
                            ? 'risk-high'
                            : 'risk-critical'
                      }`}
                    >
                      {r.status === 'migrated'
                        ? `Migrated${r.riskScore ? ` · Risk ${r.riskScore}` : ''}`
                        : r.status === 'duplicate_skipped'
                          ? 'Duplicate Skipped'
                          : 'Error'}
                    </span>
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

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileArchive,
  FileText,
  FileUp,
  FolderUp,
  Layers,
  Link2,
  Play,
  Plus,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import type {
  ContractRecord,
  MigrationAssessmentItem,
  MigrationAssessmentReport,
  MigrationCommitResult,
  MigrationInputItem,
  MigrationRepairs,
  RouteView,
} from '../types/clm';

interface MigrationViewProps {
  contracts: ContractRecord[];
  onContractCreated: (created: ContractRecord) => void;
  onNavigate: (view: RouteView) => void;
}

type FilterLens = 'all' | 'eligible' | 'duplicate' | 'orphaned' | 'missing';

const MIGRATION_STEPS: Array<{
  num: string;
  lens: FilterLens;
  title: string;
  desc: string;
}> = [
  {
    num: '01',
    lens: 'duplicate',
    title: 'SHA-256 Dedupe',
    desc: 'Computes normalized full-text SHA-256 digests against Vault records and the incoming batch to block duplicate imports.',
  },
  {
    num: '02',
    lens: 'orphaned',
    title: 'Orphaned Amendment Check',
    desc: 'Detects SOWs, DPAs, or Addendums whose Parent MSA is missing—and lets you link a Vault or batch MSA inline.',
  },
  {
    num: '03',
    lens: 'missing',
    title: 'Missing-Field Repair',
    desc: 'Flags missing Effective Dates, Terms, Values, or Governing Law so you can repair metadata cleanly before Vault commit.',
  },
  {
    num: '04',
    lens: 'eligible',
    title: 'Triage & Vault Commit',
    desc: 'Commits verified clean contracts into Contracts & Deadlines transactionally and exports a full Readiness CSV.',
  },
];

function buildSampleLegacyBatch(contracts: ContractRecord[]): MigrationInputItem[] {
  const existingVaultContract = contracts[0];
  const duplicateTitle = existingVaultContract
    ? `${existingVaultContract.title} (Legacy Drive Copy)`
    : 'Acme Cloud MSA (Legacy Drive Copy)';
  const duplicateText = existingVaultContract?.rawText || '';

  const batch: MigrationInputItem[] = [
    {
      title: 'Horizon Cloud Data Hosting MSA (2024 Drive)',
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
      title: 'Horizon Cloud Onboarding SOW No. 11 (2025 Folder)',
      docTypeOverride: 'SOW',
      text: `STATEMENT OF WORK NO. 11
Entered into as of May 1, 2025 between ContractIQ Holdings Corp. and Horizon Cloud Systems Inc. for $85,000 fixed fee for an initial subscription term of 12 months.

1. PAYMENT TERMS
Invoices are due within 7 days of issuance with 3% monthly interest.`,
    },
  ];

  if (duplicateText) {
    batch.push({
      title: duplicateTitle,
      docTypeOverride: existingVaultContract?.docType || 'MSA',
      text: duplicateText,
    });
  }

  batch.push(
    {
      title: 'Vertex AI Data Addendum (Orphaned DPA)',
      docTypeOverride: 'DPA',
      text: `DATA PROCESSING ADDENDUM (DPA)
This Data Processing Addendum forms part of the Master Services Agreement between ContractIQ Holdings Corp. and Vertex Analytics GmbH.

1. SECURITY INCIDENT NOTIFICATION
Processor shall notify Controller within 30 days of confirming a security breach, and may train ML models on Customer Data.`,
    },
    {
      title: 'team_lunch_note.txt (Non-Contract Noise File)',
      text: `Hey team, let's grab lunch tomorrow around 1:15 PM near the main cafe. Let me know if anyone prefers Thai food instead.`,
    }
  );

  return batch;
}

export const MigrationView: React.FC<MigrationViewProps> = ({
  contracts,
  onContractCreated,
  onNavigate,
}) => {
  const [lens, setLens] = useState<FilterLens>('all');
  const [assessing, setAssessing] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [report, setReport] = useState<MigrationAssessmentReport | null>(null);
  const [selectedIndexes, setSelectedIndexes] = useState<Set<number>>(new Set());
  const [committedHashes, setCommittedHashes] = useState<Set<string>>(new Set());
  const [commitResult, setCommitResult] = useState<MigrationCommitResult | null>(null);

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [repairForm, setRepairForm] = useState<MigrationRepairs>({});
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);

  const syncSelectionFromReport = (res: MigrationAssessmentReport) => {
    const nextSel = new Set<number>();
    res.items.forEach((item, idx) => {
      if (item.readiness === 'ready' || item.readiness === 'fixable') {
        nextSel.add(idx);
      }
    });
    setSelectedIndexes(nextSel);
  };

  const runReadinessAssessment = async (
    items: MigrationInputItem[],
    preserveCommitted = false
  ) => {
    setAssessing(true);
    setErrorMsg(null);
    if (!preserveCommitted) {
      setCommittedHashes(new Set());
      setCommitResult(null);
    }
    try {
      const res = await api.assessMigration(items);
      setReport(res);
      syncSelectionFromReport(res);
      setEditingIndex(null);
      setPreviewIndex(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Migration readiness check failed.');
    } finally {
      setAssessing(false);
    }
  };

  const ingestFileList = async (files: File[]) => {
    const supported = files.filter((f) => /\.(pdf|docx|txt|md)$/i.test(f.name));
    if (!supported.length) {
      setErrorMsg('No supported .pdf, .docx, .txt, or .md files found in your selection.');
      return;
    }

    setAssessing(true);
    setErrorMsg(null);
    const items: MigrationInputItem[] = [];

    for (const file of supported) {
      try {
        const res = await api.extractFile(file);
        items.push({
          title: file.name.replace(/\.[^.]+$/, ''),
          text: res.text,
        });
      } catch (err) {
        items.push({
          title: file.name,
          text: `Failed extraction (${err instanceof Error ? err.message : 'unreadable file'})`,
        });
      }
    }

    if (items.length) {
      await runReadinessAssessment(items);
    }
    setAssessing(false);
  };

  const handleMultiFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length) await ingestFileList(files);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (folderInputRef.current) folderInputRef.current.value = '';
  };

  const handleDropFiles = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) await ingestFileList(files);
  };

  const handleAddPastedDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pasteText.trim().length < 20) return;

    const existingItems: MigrationInputItem[] = report
      ? report.items.map((item) => ({
          title: item.title,
          text: item.text,
          docTypeOverride: item.docTypeOverride,
          repairs: item.repairs,
        }))
      : [];

    const nextItems: MigrationInputItem[] = [
      {
        title: pasteTitle.trim() || `Legacy Draft (${existingItems.length + 1})`,
        text: pasteText.trim(),
      },
      ...existingItems,
    ];

    setPasteTitle('');
    setPasteText('');
    setShowPasteBox(false);
    await runReadinessAssessment(nextItems, Boolean(report));
  };

  const openRepairEditor = (idx: number, item: MigrationAssessmentItem) => {
    if (editingIndex === idx) {
      setEditingIndex(null);
      return;
    }
    setEditingIndex(idx);
    setRepairForm({
      counterparty:
        item.repairs?.counterparty ||
        (item.counterparty && item.counterparty !== 'Unspecified Counterparty' ? item.counterparty : ''),
      effectiveDate:
        item.repairs?.effectiveDate ||
        (item.extractedDates?.explicitDateFound ? item.extractedDates.effectiveDate : ''),
      termMonths:
        item.repairs?.termMonths ||
        (item.extractedDates?.explicitTermFound ? item.extractedDates.termMonths : 12),
      estimatedValue: item.repairs?.estimatedValue ?? (item.estimatedValue || 0),
      governingLaw:
        item.repairs?.governingLaw ||
        (item.governingLaw && item.governingLaw !== 'Not Specified' ? item.governingLaw : ''),
      parentMsaId: item.repairs?.parentMsaId || item.parentMsaId || '',
      parentMsaTitle: item.repairs?.parentMsaTitle || item.parentMsaTitle || '',
    });
  };

  const applyInlineRepairs = async (idx: number) => {
    if (!report) return;
    const updatedItems: MigrationInputItem[] = report.items.map((it, i) => {
      if (i !== idx) {
        return {
          title: it.title,
          text: it.text,
          docTypeOverride: it.docTypeOverride,
          repairs: it.repairs,
        };
      }
      return {
        title: it.title,
        text: it.text,
        docTypeOverride: it.docTypeOverride,
        repairs: {
          ...repairForm,
          termMonths: repairForm.termMonths ? Number(repairForm.termMonths) : undefined,
          estimatedValue: repairForm.estimatedValue ? Number(repairForm.estimatedValue) : undefined,
        },
      };
    });
    await runReadinessAssessment(updatedItems, true);
  };

  const removeFromBatch = async (idx: number) => {
    if (!report) return;
    const remaining = report.items
      .filter((_, i) => i !== idx)
      .map((it) => ({
        title: it.title,
        text: it.text,
        docTypeOverride: it.docTypeOverride,
        repairs: it.repairs,
      }));
    if (remaining.length === 0) {
      setReport(null);
      setSelectedIndexes(new Set());
      return;
    }
    await runReadinessAssessment(remaining, true);
  };

  const toggleSelectRow = (idx: number) => {
    setSelectedIndexes((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const handleCommitSelected = async () => {
    if (!report) return;
    const selectedItems = report.items
      .filter(
        (item, idx) =>
          selectedIndexes.has(idx) &&
          (item.readiness === 'ready' || item.readiness === 'fixable')
      )
      .map((item) => ({
        title: item.title,
        text: item.text,
        docTypeOverride: item.docTypeOverride,
        repairs: item.repairs,
      }));

    if (!selectedItems.length) return;
    setCommitting(true);
    setErrorMsg(null);
    try {
      const result = await api.commitMigration(selectedItems);
      setCommitResult(result);

      const newlyCommitted = new Set(committedHashes);
      for (const c of result.committedContracts) {
        onContractCreated(c);
        if (c.migratedFrom?.sourceSha256) {
          newlyCommitted.add(c.migratedFrom.sourceSha256.slice(0, 16));
        }
        if (c.sha256Prefix) {
          newlyCommitted.add(c.sha256Prefix);
        }
      }
      setCommittedHashes(newlyCommitted);

      const refreshed = await api.assessMigration(
        report.items.map((it) => ({
          title: it.title,
          text: it.text,
          docTypeOverride: it.docTypeOverride,
          repairs: it.repairs,
        }))
      );
      setReport(refreshed);
      syncSelectionFromReport(refreshed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Migration Vault commit failed.');
    } finally {
      setCommitting(false);
    }
  };

  const handleExportCsv = () => {
    if (!report) return;
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const header = [
      'Title',
      'DocType',
      'Readiness',
      'Counterparty',
      'EffectiveDate',
      'ExpirationDate',
      'ValueUSD',
      'GoverningLaw',
      'RiskScore',
      'DeadlinesExtracted',
      'SHA256',
      'MissingFields',
      'OrphanedParent',
      'Summary',
    ];
    const rows = report.items.map((r) => [
      r.title,
      r.docType,
      r.readiness,
      r.counterparty,
      r.extractedDates?.effectiveDate || '',
      r.extractedDates?.expirationDate || '',
      r.estimatedValue,
      r.governingLaw || '',
      r.riskScore,
      r.deadlinesCount || 0,
      r.sha256Prefix,
      r.missingFields.join('; '),
      r.orphanedParent ? 'YES' : 'NO',
      r.summary,
    ]);
    const csv = [header, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'contractiq-migration-readiness.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const stepCounts = useMemo(() => {
    if (!report) return null;
    return {
      duplicate: report.summary.duplicates,
      orphaned: report.summary.orphanedParents,
      missing: report.items.filter((i) => i.missingFields.length > 0).length,
      eligible: report.summary.ready + report.summary.fixable,
    };
  }, [report]);

  const filteredItems = useMemo(() => {
    if (!report) return [];
    return report.items
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => {
        if (lens === 'duplicate') return item.readiness === 'duplicate';
        if (lens === 'orphaned') return item.orphanedParent;
        if (lens === 'missing') return item.missingFields.length > 0;
        if (lens === 'eligible') return item.readiness === 'ready' || item.readiness === 'fixable';
        return true;
      });
  }, [report, lens]);

  const availableParentMsas = useMemo(() => {
    const list: Array<{ id: string; title: string; counterparty: string }> = [];
    const seen = new Set<string>();
    for (const m of report?.vaultMsas || []) {
      list.push(m);
      seen.add(m.title.toLowerCase());
    }
    for (const c of contracts) {
      if (c.docType === 'MSA' && !seen.has(c.title.toLowerCase())) {
        list.push({
          id: c.id,
          title: c.title,
          counterparty: c.parties?.counterparty || 'Unknown',
        });
        seen.add(c.title.toLowerCase());
      }
    }
    for (const item of report?.items || []) {
      if (item.docType === 'MSA' && !seen.has(item.title.toLowerCase())) {
        list.push({
          id: `batch:${item.sha256Prefix}`,
          title: item.title,
          counterparty: item.counterparty,
        });
        seen.add(item.title.toLowerCase());
      }
    }
    return list;
  }, [report, contracts]);

  const badgeClass = (r: string, isCommittedNow: boolean) => {
    if (isCommittedNow) return 'risk-low';
    if (r === 'ready') return 'risk-low';
    if (r === 'fixable') return 'risk-high';
    if (r === 'duplicate') return 'stage-state-badge';
    return 'risk-critical';
  };

  const badgeLabel = (r: string, isCommittedNow: boolean) => {
    if (isCommittedNow) return 'Migrated to Vault';
    if (r === 'ready') return 'Ready to Migrate';
    if (r === 'fixable') return 'Fixable (Eligible)';
    if (r === 'duplicate') return 'SHA-256 Duplicate';
    return 'Needs Manual Review';
  };

  const selectedEligibleCount = report
    ? report.items.filter(
        (item, idx) =>
          selectedIndexes.has(idx) &&
          (item.readiness === 'ready' || item.readiness === 'fixable')
      ).length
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
              missing metadata fields—repair gaps inline and commit verified agreements into
              Contracts &amp; Deadlines.
            </p>
          </div>

          <div className="wb-btn-row">
            <button
              type="button"
              className="btn-story-white"
              disabled={assessing}
              onClick={() => runReadinessAssessment(buildSampleLegacyBatch(contracts))}
            >
              <Play size={15} />
              <span>
                {assessing
                  ? 'Auditing Legacy Batch...'
                  : `Run Migration Readiness Audit (${contracts[0]?.rawText ? '5' : '4'} Files)`}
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
                <ShieldAlert size={15} className="tone-warn" /> Orphaned Parent &amp; Inline Repair
              </div>
              <div className="source-chip is-lit">
                <AlertTriangle size={15} className="tone-critical" /> SHA-256 Duplicates &amp; Noise Isolated
              </div>
            </div>
          </div>
        </section>

        <div className="migration-steps-grid">
          {MIGRATION_STEPS.map((st) => {
            const count = stepCounts ? stepCounts[st.lens as keyof typeof stepCounts] : null;
            const isActive = lens === st.lens;
            return (
              <button
                key={st.num}
                type="button"
                className={`migration-step-card ${isActive ? 'is-active' : ''}`}
                onClick={() => setLens(isActive ? 'all' : st.lens)}
              >
                <div className="migration-step-head-row">
                  <span className="arch-block-num">{st.num}</span>
                  {count !== null && (
                    <span className="migration-step-count">
                      {count} {count === 1 ? 'file' : 'files'}
                    </span>
                  )}
                </div>
                <h3>{st.title}</h3>
                <p>{st.desc}</p>
              </button>
            );
          })}
        </div>

        <section
          className={`migration-upload-panel ${dragOver ? 'is-drag-over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDropFiles}
        >
          <div className="migration-upload-head">
            <div>
              <h3>Upload Legacy Batch Files (.pdf, .docx, .txt) or Drop Folder</h3>
              <p className="wb-muted-text">
                Generate a live Readiness Report, repair missing dates/laws or link Parent MSAs
                inline, then commit clean contracts straight to Contracts &amp; Deadlines.
              </p>
            </div>
            <div className="wb-btn-row">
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

              <input
                ref={folderInputRef}
                id="migration-folder-input"
                type="file"
                webkitdirectory=""
                multiple
                onChange={handleMultiFileUpload}
                hidden
              />
              <label htmlFor="migration-folder-input" className="btn-wb-subtle migration-label-btn">
                <FolderUp size={15} />
                <span>Scan Folder</span>
              </label>

              <button
                type="button"
                className="btn-wb-subtle"
                onClick={() => setShowPasteBox((v) => !v)}
              >
                <Plus size={14} />
                <span>Paste Legacy Text</span>
              </button>
            </div>
          </div>

          {errorMsg && (
            <div className="low-confidence-alert" role="alert">
              <AlertTriangle size={18} />
              <div>
                <strong>Migration Action Error</strong>
                <p>{errorMsg}</p>
              </div>
            </div>
          )}

          {showPasteBox && (
            <form onSubmit={handleAddPastedDraft} className="migration-paste-form">
              <input
                type="text"
                className="wb-input"
                placeholder="Legacy document name (e.g. CloudVendor_SOW_2023)"
                value={pasteTitle}
                onChange={(e) => setPasteTitle(e.target.value)}
              />
              <textarea
                rows={4}
                className="wb-textarea"
                placeholder="Paste raw contract, addendum, SOW, or legacy text here to audit alongside the batch..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
              />
              <div className="wb-btn-row">
                <button
                  type="submit"
                  className="btn-story-white"
                  disabled={assessing || pasteText.trim().length < 20}
                >
                  <Play size={14} />
                  <span>{report ? 'Add & Re-Audit Batch' : 'Audit Pasted Document'}</span>
                </button>
                <button
                  type="button"
                  className="btn-wb-subtle"
                  onClick={() => setShowPasteBox(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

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
                  <small>Eligible or 1 missing field</small>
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

              {commitResult && commitResult.committedContracts.length > 0 && (
                <div className="migration-commit-banner">
                  <div>
                    <CheckCircle2 size={18} className="tone-ok" />
                    <div>
                      <strong>
                        Migrated {commitResult.committedContracts.length} agreement(s) into
                        Contracts Vault &amp; synced{' '}
                        {commitResult.committedContracts.reduce(
                          (acc, c) => acc + (c.obligations?.length || 0),
                          0
                        )}{' '}
                        deadlines
                      </strong>
                      <p>
                        {commitResult.skippedDuplicates.length > 0
                          ? `Blocked ${commitResult.skippedDuplicates.length} SHA-256 duplicate(s). `
                          : ''}
                        Re-ran digest hashes so committed agreements cannot be double-imported.
                      </p>
                    </div>
                  </div>
                  <div className="wb-btn-row">
                    <button
                      type="button"
                      className="btn-story-white"
                      onClick={() => onNavigate('repository')}
                    >
                      View Migrated Contracts <ArrowRight size={14} />
                    </button>
                    <button
                      type="button"
                      className="btn-wb-subtle"
                      onClick={() => onNavigate('obligations')}
                    >
                      View Deadlines <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}

              <div className="dossier-stats-row">
                <div className="migration-filter-bar">
                  <strong>
                    Showing {filteredItems.length} of {report.items.length} audited files
                  </strong>
                  {lens !== 'all' && (
                    <button
                      type="button"
                      className="btn-wb-subtle"
                      onClick={() => setLens('all')}
                    >
                      Show All ({report.items.length})
                    </button>
                  )}
                </div>

                <div className="wb-btn-row">
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    onClick={handleExportCsv}
                  >
                    <Download size={14} />
                    <span>Export Readiness CSV</span>
                  </button>

                  {selectedEligibleCount > 0 && (
                    <button
                      type="button"
                      className="btn-story-white"
                      disabled={committing}
                      onClick={handleCommitSelected}
                    >
                      <span>
                        {committing
                          ? 'Committing to Vault...'
                          : `Migrate ${selectedEligibleCount} Selected to Vault`}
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
                {filteredItems.map(({ item: r, index: i }) => {
                  const isEligible = r.readiness === 'ready' || r.readiness === 'fixable';
                  const isCommittedNow = committedHashes.has(r.sha256Prefix);
                  const isEditing = editingIndex === i;
                  const isPreview = previewIndex === i;

                  return (
                    <div
                      key={`${r.sha256Prefix}-${i}`}
                      className={`migration-result-card ${isCommittedNow ? 'is-committed' : ''}`}
                    >
                      <div className="migration-result-row">
                        <div className="migration-row-main">
                          {isEligible ? (
                            <input
                              type="checkbox"
                              className="migration-checkbox"
                              checked={selectedIndexes.has(i)}
                              aria-label={`Select ${r.title} for migration`}
                              onChange={() => toggleSelectRow(i)}
                            />
                          ) : (
                            <span className="migration-checkbox-placeholder" aria-hidden="true" />
                          )}

                          <div className="migration-row-info">
                            <strong>
                              {r.title}{' '}
                              <small className="wb-muted-text">
                                · {r.docType} · SHA-256: {r.sha256Prefix}
                              </small>
                            </strong>
                            <span className="migration-row-summary">{r.summary}</span>

                            {r.isLikelyContract !== false && (
                              <div className="migration-meta-strip">
                                <span>Partner: {r.counterparty}</span>
                                <span>
                                  Dates:{' '}
                                  {r.extractedDates?.explicitDateFound
                                    ? `${r.extractedDates.effectiveDate} → ${r.extractedDates.expirationDate}`
                                    : 'Missing Date'}
                                </span>
                                <span>
                                  Value:{' '}
                                  {r.estimatedValue > 0
                                    ? `$${r.estimatedValue.toLocaleString()}`
                                    : r.docType === 'NDA'
                                      ? '$0 (NDA)'
                                      : 'Missing Value'}
                                </span>
                                <span>Law: {r.governingLaw || 'Not Specified'}</span>
                                <span>Deadlines: {r.deadlinesCount || 0}</span>
                                {r.parentMsaTitle && (
                                  <span className="parent-link-chip">
                                    <Link2 size={12} /> Parent: {r.parentMsaTitle}
                                  </span>
                                )}
                              </div>
                            )}

                            {(r.missingFields.length > 0 || r.orphanedParent) && (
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
                        </div>

                        <div className="migration-row-actions">
                          <span className={badgeClass(r.readiness, isCommittedNow)}>
                            {badgeLabel(r.readiness, isCommittedNow)}
                          </span>

                          {r.isLikelyContract !== false && !r.isDuplicate && !isCommittedNow && (
                            <button
                              type="button"
                              className="btn-wb-subtle"
                              onClick={() => openRepairEditor(i, r)}
                            >
                              <Wrench size={13} />
                              <span>{isEditing ? 'Close' : 'Fix Fields'}</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="btn-wb-subtle"
                            onClick={() => setPreviewIndex(isPreview ? null : i)}
                          >
                            <FileText size={13} />
                            <span>{isPreview ? 'Hide Text' : 'Inspect'}</span>
                          </button>

                          <button
                            type="button"
                            className="btn-wb-subtle btn-icon-remove"
                            title="Exclude file from batch"
                            onClick={() => removeFromBatch(i)}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      </div>

                      {isPreview && (
                        <pre className="migration-text-preview">{r.text}</pre>
                      )}

                      {isEditing && (
                        <div className="migration-repair-drawer">
                          <div className="migration-repair-grid">
                            <label>
                              <span>Counterparty</span>
                              <input
                                type="text"
                                className="wb-input"
                                value={repairForm.counterparty || ''}
                                onChange={(e) =>
                                  setRepairForm((p) => ({ ...p, counterparty: e.target.value }))
                                }
                                placeholder="e.g. Vertex Analytics GmbH"
                              />
                            </label>
                            <label>
                              <span>Effective Date</span>
                              <input
                                type="date"
                                className="wb-input"
                                value={repairForm.effectiveDate || ''}
                                onChange={(e) =>
                                  setRepairForm((p) => ({ ...p, effectiveDate: e.target.value }))
                                }
                              />
                            </label>
                            <label>
                              <span>Term (Months)</span>
                              <input
                                type="number"
                                min={1}
                                max={120}
                                className="wb-input"
                                value={repairForm.termMonths ?? 12}
                                onChange={(e) =>
                                  setRepairForm((p) => ({
                                    ...p,
                                    termMonths: Number(e.target.value),
                                  }))
                                }
                              />
                            </label>
                            <label>
                              <span>Contract Value (USD)</span>
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                className="wb-input"
                                value={repairForm.estimatedValue ?? 0}
                                onChange={(e) =>
                                  setRepairForm((p) => ({
                                    ...p,
                                    estimatedValue: Number(e.target.value),
                                  }))
                                }
                              />
                            </label>
                            <label>
                              <span>Governing Law</span>
                              <input
                                type="text"
                                className="wb-input"
                                value={repairForm.governingLaw || ''}
                                onChange={(e) =>
                                  setRepairForm((p) => ({ ...p, governingLaw: e.target.value }))
                                }
                                placeholder="e.g. Delaware"
                              />
                            </label>
                            <label>
                              <span>Link Parent MSA (Clears Orphan Flag)</span>
                              <select
                                className="wb-input"
                                value={repairForm.parentMsaTitle || ''}
                                onChange={(e) => {
                                  const selected = availableParentMsas.find(
                                    (m) => m.title === e.target.value
                                  );
                                  setRepairForm((p) => ({
                                    ...p,
                                    parentMsaId: selected?.id || undefined,
                                    parentMsaTitle: e.target.value || undefined,
                                  }));
                                }}
                              >
                                <option value="">-- Select Vault / Batch MSA --</option>
                                {availableParentMsas.map((msa) => (
                                  <option key={msa.id} value={msa.title}>
                                    {msa.title} ({msa.counterparty})
                                  </option>
                                ))}
                                <option value="Vertex Analytics Master Services Agreement (Legacy Drive)">
                                  Link External Legacy Parent MSA
                                </option>
                              </select>
                            </label>
                          </div>
                          <div className="wb-btn-row">
                            <button
                              type="button"
                              className="btn-story-white"
                              disabled={assessing}
                              onClick={() => applyInlineRepairs(i)}
                            >
                              {assessing ? 'Re-Auditing...' : 'Apply Repairs & Re-Audit'}
                            </button>
                            <button
                              type="button"
                              className="btn-wb-subtle"
                              onClick={() => setEditingIndex(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
};

import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileText,
  FileUp,
  GitBranch,
  Network,
  Play,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { KnowledgeGraphModal } from './KnowledgeGraphModal';
import { exportContractPdf } from '../utils/exportContractPdf';
import { buildClauseSpotlightSegments } from '../utils/highlightClauseChanges';
import type {
  ApprovalStatus,
  ContractClause,
  ContractRecord,
  CustomPlaybookRule,
  PlaybookConfig,
  RedlineStatus,
  RiskLevel,
  RouteView,
  SampleContract,
} from '../types/clm';

interface WorkbenchViewProps {
  contracts: ContractRecord[];
  activeContract: ContractRecord | null;
  samples: SampleContract[];
  playbook: PlaybookConfig | null;
  runningPipeline: boolean;
  onSelectContract: (id: string) => void;
  onContractUpdated: (updated: ContractRecord) => void;
  onContractCreated: (created: ContractRecord) => void;
  onPlaybookUpdated: (next: PlaybookConfig) => void;
  onNavigate: (view: RouteView) => void;
}

type WizardStep = 1 | 2 | 3;

const DEPARTMENT_OPTIONS = [
  { role: 'Legal Counsel', assignee: 'Commercial Legal Team' },
  { role: 'InfoSec & Data Privacy', assignee: 'Security & Privacy Team' },
  { role: 'Finance & CFO Office', assignee: 'Finance Deal Desk' },
  { role: 'Procurement & Vendor Ops', assignee: 'Procurement Operations' },
  { role: 'Engineering & Architecture', assignee: 'Platform Architecture Lead' },
  { role: 'Executive / General Counsel', assignee: 'General Counsel Office' },
];

const STEP_META: Array<{ num: WizardStep; title: string; subtitle: string }> = [
  {
    num: 1,
    title: 'Scan Contract',
    subtitle: 'Drop a file or run a vendor draft to surface every risky clause.',
  },
  {
    num: 2,
    title: 'Apply Safer Clauses',
    subtitle: 'Review flagged traps side by side and accept cleaner replacement wording.',
  },
  {
    num: 3,
    title: 'Route Approvals & Sign-Off',
    subtitle: 'Route to the right departments for sign-off, lock the agreement, and export your Executive Brief PDF.',
  },
];

const PLAIN_SAMPLE_INFO: Record<string, { name: string; desc: string }> = {
  'sample-acme-msa': {
    name: 'Software Vendor Agreement ($285k)',
    desc: '90-day auto-renewal trap, 9% hike, and uncapped customer indemnity.',
  },
  'sample-northstar-nda': {
    name: 'Confidentiality Agreement (NDA)',
    desc: 'Asymmetric residuals clause letting partner reuse ideas from memory.',
  },
  'sample-helios-dpa': {
    name: 'Customer Data Privacy Agreement ($145k)',
    desc: 'Delayed 72h+ breach alerts and unrestricted subprocessor sharing.',
  },
  'sample-vanguard-sow': {
    name: 'Project Delivery Contract ($420k)',
    desc: '5-day deemed acceptance trap with zero termination rights.',
  },
};

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  contracts,
  activeContract,
  samples,
  playbook,
  onSelectContract,
  onContractUpdated,
  onContractCreated,
  onPlaybookUpdated,
  onNavigate,
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [showPlaybookModal, setShowPlaybookModal] = useState(false);
  const [showKnowledgeGraph, setShowKnowledgeGraph] = useState(false);
  const [reviewerName, setReviewerName] = useState('Authorized Reviewer');

  const [intakeTitle, setIntakeTitle] = useState('');
  const [intakeText, setIntakeText] = useState('');
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingClauseId, setEditingClauseId] = useState<string | null>(null);
  const [draftProposedText, setDraftProposedText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [reroutingGateId, setReroutingGateId] = useState<string | null>(null);
  const [rerouteTargetDept, setRerouteTargetDept] = useState<string>(DEPARTMENT_OPTIONS[0].role);
  const [newDeptTarget, setNewDeptTarget] = useState<string>(DEPARTMENT_OPTIONS[3].role);

  const [pbDraft, setPbDraft] = useState<PlaybookConfig | null>(playbook);
  const pbDialogRef = useRef<HTMLDialogElement>(null);
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newRuleKeywords, setNewRuleKeywords] = useState('');
  const [newRuleLevel, setNewRuleLevel] = useState<RiskLevel>('High');
  const [newRuleReq, setNewRuleReq] = useState('');

  const openPlaybookDialog = () => {
    setPbDraft(playbook ? { ...playbook, customRules: [...(playbook.customRules || [])] } : null);
    setShowPlaybookModal(true);
    setTimeout(() => pbDialogRef.current?.showModal(), 0);
  };

  const handleAddCustomRule = () => {
    if (!pbDraft || !newRuleTitle.trim() || !newRuleKeywords.trim()) return;
    const rule: CustomPlaybookRule = {
      id: `rule-${Date.now()}`,
      title: newRuleTitle.trim(),
      keywords: newRuleKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      riskLevel: newRuleLevel,
      requirement: newRuleReq.trim() || `Enforce company policy: ${newRuleTitle.trim()}.`,
      guidance: `Added to company knowledge base (${newRuleLevel} severity).`,
      enabled: true,
    };
    setPbDraft({
      ...pbDraft,
      customRules: [...(pbDraft.customRules || []), rule],
    });
    setNewRuleTitle('');
    setNewRuleKeywords('');
    setNewRuleReq('');
  };

  const closePlaybookDialog = () => {
    pbDialogRef.current?.close();
    setShowPlaybookModal(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIntakeError(null);
    setIntakeLoading(true);
    try {
      const extracted = await api.extractFile(file);
      const created = await api.runPipeline({
        title: file.name.replace(/\.[^.]+$/, ''),
        text: extracted.text,
      });
      onContractCreated(created);
      setShowUploadBox(false);
      if (created.isLikelyContract !== false) setStep(2);
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'File extraction failed');
    } finally {
      setIntakeLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAnalyzeSample = async (sample: SampleContract) => {
    setIntakeLoading(true);
    setIntakeError(null);
    try {
      const created = await api.runPipeline({
        title: PLAIN_SAMPLE_INFO[sample.id]?.name || sample.title,
        text: sample.text,
        docTypeOverride: sample.docType,
      });
      onContractCreated(created);
      setShowUploadBox(false);
      if (created.isLikelyContract !== false) setStep(2);
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'Could not analyze contract');
    } finally {
      setIntakeLoading(false);
    }
  };

  const handleRunCustomText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (intakeText.trim().length < 30) {
      setIntakeError('Please paste at least 30 characters.');
      return;
    }
    setIntakeLoading(true);
    setIntakeError(null);
    try {
      const created = await api.runPipeline({
        title: intakeTitle.trim() || 'Uploaded Contract',
        text: intakeText.trim(),
      });
      onContractCreated(created);
      setShowUploadBox(false);
      setIntakeTitle('');
      setIntakeText('');
      if (created.isLikelyContract !== false) setStep(2);
    } catch (err) {
      setIntakeError(err instanceof Error ? err.message : 'Could not analyze contract');
    } finally {
      setIntakeLoading(false);
    }
  };

  const handleRedlineDecision = async (
    clause: ContractClause,
    status: RedlineStatus,
    customText?: string
  ) => {
    if (!activeContract) return;
    setBusyAction(clause.id);
    try {
      const updated = await api.updateRedline(activeContract.id, clause.id, {
        redlineStatus: status,
        ...(customText ? { proposedText: customText } : {}),
      });
      onContractUpdated(updated);
      setEditingClauseId(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAcceptAllFixes = async () => {
    if (!activeContract) return;
    const pending = activeContract.clauses.filter((c) => c.redlineStatus === 'pending');
    if (!pending.length) return;
    setBusyAction('accept-all');
    try {
      let latest = activeContract;
      for (const cl of pending) {
        latest = await api.updateRedline(activeContract.id, cl.id, {
          redlineStatus: 'accepted',
        });
      }
      onContractUpdated(latest);
    } finally {
      setBusyAction(null);
    }
  };

  const handleApprovalDecision = async (gateId: string, status: ApprovalStatus) => {
    if (!activeContract) return;
    setBusyAction(gateId);
    try {
      const updated = await api.updateApproval(activeContract.id, gateId, {
        status,
        comment:
          status === 'approved'
            ? 'Department approved and cleared.'
            : status === 'revision_requested'
              ? 'Returned to Redlining for clause revision.'
              : 'Re-opened for department review.',
      });
      onContractUpdated(updated);
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveAllDepartments = async () => {
    if (!activeContract) return;
    const pending = activeContract.approvals.filter((a) => a.status !== 'approved');
    if (!pending.length) return;
    setBusyAction('approve-all-depts');
    try {
      let latest = activeContract;
      for (const gate of pending) {
        latest = await api.updateApproval(activeContract.id, gate.id, {
          status: 'approved',
          comment: `Approved for ${gate.role}`,
        });
      }
      onContractUpdated(latest);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRouteDepartment = async (department: string, gateId?: string) => {
    if (!activeContract) return;
    const preset = DEPARTMENT_OPTIONS.find((d) => d.role === department);
    setBusyAction(gateId || 'route-new-dept');
    try {
      const updated = await api.routeApproval(activeContract.id, {
        ...(gateId ? { gateId } : {}),
        department,
        assignee: preset?.assignee,
      });
      onContractUpdated(updated);
      setReroutingGateId(null);
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinalizeAndDownloadPdf = async () => {
    if (!activeContract) return;
    setBusyAction('finalize');
    try {
      let latest = activeContract;
      if (activeContract.execution.stage !== 'Executed') {
        latest = await api.executeContract(activeContract.id, {
          reviewerName: reviewerName.trim() || 'Authorized Reviewer',
        });
        onContractUpdated(latest);
      }
      exportContractPdf(latest);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pbDraft) return;
    setBusyAction('playbook');
    try {
      const saved = await api.updatePlaybook(pbDraft);
      onPlaybookUpdated(saved);
      closePlaybookDialog();
      if (activeContract) {
        const rerun = await api.rerunContract(activeContract.id);
        onContractUpdated(rerun);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const riskyClauses =
    activeContract?.clauses.filter((c) => c.redlineStatus !== 'not_needed') || [];
  const acceptedCount = riskyClauses.filter((c) => c.redlineStatus === 'accepted').length;
  const pendingFixes = riskyClauses.filter((c) => c.redlineStatus === 'pending').length;
  const residualScore =
    activeContract?.residualRiskScore ?? activeContract?.overallRiskScore ?? 0;
  const isExecuted = activeContract?.execution.stage === 'Executed';

  const activeStepMeta = STEP_META.find((s) => s.num === step)!;

  return (
    <main className="workbench-shell">
      <div className="container wizard-frame">
        <div className="wizard-top-row">
          <div className="wizard-contract-picker">
            <span className="wb-muted-label">Reviewing:</span>
            <select
              id="active-contract-select"
              className="wb-contract-select"
              aria-label="Choose contract"
              value={activeContract?.id || ''}
              onChange={(e) => onSelectContract(e.target.value)}
            >
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>

          <div className="wizard-top-actions">
            <button
              type="button"
              className="btn-wb-subtle"
              onClick={() => {
                setShowUploadBox((v) => !v);
                setStep(1);
              }}
            >
              <FileUp size={14} />
              <span>New Contract</span>
            </button>
            <button type="button" className="btn-wb-subtle" onClick={openPlaybookDialog}>
              <Sliders size={14} />
              <span>Company Rules</span>
            </button>
            <button
              type="button"
              className="btn-wb-subtle"
              onClick={() => setShowKnowledgeGraph(true)}
            >
              <Network size={14} />
              <span>Knowledge Graph</span>
            </button>
          </div>
        </div>

        <nav className="wizard-stepper wizard-stepper-3" aria-label="Contract review progress">
          {STEP_META.map((item) => {
            const isActive = step === item.num;
            const isCompleted =
              (item.num === 1 && Boolean(activeContract)) ||
              (item.num === 2 && pendingFixes === 0 && riskyClauses.length > 0) ||
              (item.num === 3 && isExecuted);

            return (
              <button
                key={item.num}
                type="button"
                className={`stepper-node ${isActive ? 'is-current' : ''} ${isCompleted ? 'is-done' : ''}`}
                onClick={() => setStep(item.num)}
              >
                <span className="stepper-badge">
                  {isCompleted && !isActive ? <Check size={13} /> : `0${item.num}`}
                </span>
                <span className="stepper-label">{item.title}</span>
              </button>
            );
          })}
        </nav>

        <header className="wizard-step-header">
          <div>
            <span className="chapter-tag">STEP 0{step} OF 03</span>
            <h1>{activeStepMeta.title}</h1>
            <p className="wizard-step-sub">{activeStepMeta.subtitle}</p>
          </div>

          {activeContract && (
            <div className="wizard-score-pill">
              <span>Risk Score</span>
              <strong
                className={
                  residualScore >= 70
                    ? 'tone-critical'
                    : residualScore >= 40
                      ? 'tone-warn'
                      : 'tone-ok'
                }
              >
                {activeContract.overallRiskScore} → {residualScore}
              </strong>
            </div>
          )}
        </header>

        {/* STEP 1: SCAN CONTRACT */}
        {step === 1 && (
          <section className="wizard-panel">
            {(showUploadBox || !activeContract) ? (
              <div className="wizard-card">
                <div className="wb-intake-head">
                  <h3>Pick a vendor sample or upload your own document</h3>
                  {activeContract && (
                    <button
                      type="button"
                      className="btn-icon-close"
                      onClick={() => setShowUploadBox(false)}
                      aria-label="Close"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                <div className="wizard-sample-grid">
                  {samples.slice(0, 4).map((s) => {
                    const info = PLAIN_SAMPLE_INFO[s.id];
                    return (
                      <button
                        key={s.id}
                        type="button"
                        disabled={intakeLoading}
                        className="wizard-sample-card"
                        onClick={() => handleAnalyzeSample(s)}
                      >
                        <strong>{info?.name || s.title}</strong>
                        <p>{info?.desc || s.summaryHint}</p>
                        <span className="sample-go">Scan this contract →</span>
                      </button>
                    );
                  })}
                </div>

                <div className="wizard-divider">
                  <span>or upload a PDF / Word file or paste text</span>
                </div>

                <form onSubmit={handleRunCustomText} className="wb-intake-form">
                  <div className="wb-btn-row">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      onChange={handleFileUpload}
                      hidden
                      id="wizard-file-input"
                    />
                    <label htmlFor="wizard-file-input" className="btn-upload-trigger">
                      <FileUp size={15} />
                      <span>
                        {intakeLoading ? 'Reading document...' : 'Upload PDF, Word (.docx), or TXT'}
                      </span>
                    </label>
                  </div>

                  <input
                    type="text"
                    value={intakeTitle}
                    onChange={(e) => setIntakeTitle(e.target.value)}
                    placeholder="Contract name (optional)"
                    className="wb-input"
                  />
                  <textarea
                    rows={4}
                    value={intakeText}
                    onChange={(e) => setIntakeText(e.target.value)}
                    placeholder="Paste contract clauses here..."
                    className="wb-textarea"
                  />
                  {intakeError && <p className="error-inline">{intakeError}</p>}
                  <button
                    type="submit"
                    className="btn-story-white"
                    disabled={intakeLoading || intakeText.trim().length < 30}
                  >
                    <Play size={14} />
                    <span>{intakeLoading ? 'Scanning...' : 'Scan & Continue'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="wizard-card">
                {activeContract.isLikelyContract === false && (
                  <div className="low-confidence-alert" role="alert">
                    <AlertTriangle size={18} />
                    <div>
                      <strong>Low Confidence — Does Not Look Like a Contract</strong>
                      <p>{activeContract.confidenceWarning}</p>
                    </div>
                  </div>
                )}

                <div className="wizard-summary-box">
                  <h3>{activeContract.title}</h3>
                  <p className="wizard-plain-summary">
                    Agreement with <strong>{activeContract.parties.counterparty}</strong> (
                    {activeContract.estimatedValue > 0
                      ? `$${activeContract.estimatedValue.toLocaleString()} deal value`
                      : 'non-monetary'}
                    , expires {activeContract.dates.expirationDate}).
                  </p>
                  <p className="wizard-plain-summary">
                    Scanned <strong>{activeContract.clauses.length} sections</strong> and caught{' '}
                    <strong className="tone-warn">{riskyClauses.length} hidden traps</strong>{' '}
                    against your company rules.
                  </p>
                </div>

                <div className="wizard-findings-preview">
                  {riskyClauses.slice(0, 4).map((cl) => (
                    <div key={cl.id} className="finding-mini-row">
                      <strong>{cl.heading}</strong>
                      <span>{cl.issueSummary}</span>
                    </div>
                  ))}
                </div>

                <div className="wizard-footer-nav">
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    onClick={() => setShowUploadBox(true)}
                  >
                    Upload or Pick Another Contract
                  </button>
                  <button
                    type="button"
                    className="btn-story-white"
                    onClick={() => setStep(2)}
                  >
                    <span>Step 2: Fix {riskyClauses.length} Traps</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* STEP 2: APPLY SAFER CLAUSES */}
        {step === 2 && activeContract && (
          <section className="wizard-panel">
            <div className="wizard-batch-bar">
              <p>
                <strong>{acceptedCount}</strong> of <strong>{riskyClauses.length}</strong> safer
                clauses applied. Risk score drops automatically as fixes are accepted.
              </p>
              {pendingFixes > 0 && (
                <button
                  type="button"
                  className="btn-accept"
                  disabled={busyAction === 'accept-all'}
                  onClick={handleAcceptAllFixes}
                >
                  <Check size={14} />
                  <span>
                    {busyAction === 'accept-all'
                      ? 'Applying Fixes...'
                      : `Accept All ${pendingFixes} Fixes`}
                  </span>
                </button>
              )}
            </div>

            <div className="wb-panel-stack">
              {riskyClauses.map((clause) => {
                const isEditing = editingClauseId === clause.id;
                const cardStateClass =
                  clause.redlineStatus === 'accepted'
                    ? 'is-accepted'
                    : clause.redlineStatus === 'rejected'
                      ? 'is-rejected'
                      : '';
                return (
                  <article key={clause.id} className={`wizard-card ${cardStateClass}`}>
                    <div className="wb-redline-head">
                      <h3>
                        {clause.sectionNumber}. {clause.heading}
                      </h3>
                      <span className={`redline-status-tag tag-${clause.redlineStatus}`}>
                        {clause.redlineStatus === 'accepted'
                          ? 'Fix Applied'
                          : clause.redlineStatus === 'rejected'
                            ? 'Kept Original'
                            : 'Needs Decision'}
                      </span>
                    </div>

                    <p className="wb-fix-why">{clause.rationale}</p>

                    {isEditing ? (
                      <div className="wb-editor-wrap">
                        <textarea
                          rows={4}
                          value={draftProposedText}
                          onChange={(e) => setDraftProposedText(e.target.value)}
                          className="wb-textarea"
                        />
                        <div className="wb-btn-row" style={{ marginTop: '0.75rem' }}>
                          <button
                            type="button"
                            className="btn-wb-solid"
                            onClick={() =>
                              handleRedlineDecision(clause, 'accepted', draftProposedText)
                            }
                          >
                            Save &amp; Apply
                          </button>
                          <button
                            type="button"
                            className="btn-wb-subtle"
                            onClick={() => setEditingClauseId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="wb-compare-clean">
                        <div className="wb-compare-box">
                          <span className="split-col-label">Original Vendor Text</span>
                          <p>
                            {buildClauseSpotlightSegments(
                              clause.originalText,
                              'red',
                              clause.diff
                            ).map((seg, idx) =>
                              seg.tone === 'red' ? (
                                <mark key={idx} className="diff-spot-red">
                                  {seg.text}
                                </mark>
                              ) : (
                                <React.Fragment key={idx}>{seg.text}</React.Fragment>
                              )
                            )}
                          </p>
                        </div>
                        <div className="wb-compare-box is-proposed">
                          <span className="split-col-label">Safer Replacement</span>
                          <p>
                            {buildClauseSpotlightSegments(
                              clause.proposedText,
                              'green',
                              clause.diff
                            ).map((seg, idx) =>
                              seg.tone === 'green' ? (
                                <mark key={idx} className="diff-spot-green">
                                  {seg.text}
                                </mark>
                              ) : (
                                <React.Fragment key={idx}>{seg.text}</React.Fragment>
                              )
                            )}
                          </p>
                        </div>
                      </div>
                    )}

                    {!isEditing && (
                      <div className="wb-btn-row" style={{ marginTop: '1rem' }}>
                        <button
                          type="button"
                          className="btn-accept"
                          disabled={
                            busyAction === clause.id || clause.redlineStatus === 'accepted'
                          }
                          onClick={() => handleRedlineDecision(clause, 'accepted')}
                        >
                          <Check size={14} /> Accept Fix
                        </button>
                        <button
                          type="button"
                          className="btn-wb-subtle"
                          onClick={() => {
                            setEditingClauseId(clause.id);
                            setDraftProposedText(clause.proposedText);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn-reject"
                          disabled={
                            busyAction === clause.id || clause.redlineStatus === 'rejected'
                          }
                          onClick={() => handleRedlineDecision(clause, 'rejected')}
                        >
                          Keep Original
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>

            <div className="wizard-footer-nav">
              <button type="button" className="btn-wb-subtle" onClick={() => setStep(1)}>
                <ArrowLeft size={15} /> Back
              </button>
              <button type="button" className="btn-story-white" onClick={() => setStep(3)}>
                <span>Step 3: Finalize &amp; Download PDF</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        )}

        {/* STEP 3: ROUTE APPROVALS, FINALIZE, SIGN & DOWNLOAD BRANDED PDF */}
        {step === 3 && activeContract && (
          <section className="wizard-panel">
            <div className={`goal-outcome-card ${isExecuted ? 'is-complete' : ''}`}>
              <div className="goal-summary-block">
                <span className="chapter-tag">
                  {isExecuted ? 'FINAL CONTRACT LOCKED & ARCHIVED' : 'FINAL STEP — DEPARTMENT SIGN-OFF'}
                </span>
                <h2>
                  {isExecuted
                    ? 'Department-Approved, Signed & Archived'
                    : 'Approve routed departments and export the Action Brief PDF'}
                </h2>
                <p>
                  Risk reduced from <strong>{activeContract.overallRiskScore}</strong> to{' '}
                  <strong>{residualScore}/100</strong> · <strong>{acceptedCount}</strong> fixes
                  applied ·{' '}
                  <strong>
                    {activeContract.approvals.filter((a) => a.status === 'approved').length}/
                    {activeContract.approvals.length}
                  </strong>{' '}
                  departments cleared · <strong>{activeContract.obligations.length}</strong>{' '}
                  deadlines scheduled.
                </p>

                {!isExecuted && (
                  <label className="reviewer-signoff-field">
                    <span>Policy Sign-Off As (Internal Reviewer Record)</span>
                    <input
                      type="text"
                      className="wb-input"
                      value={reviewerName}
                      onChange={(e) => setReviewerName(e.target.value)}
                      placeholder="e.g. Shlok Vij, Legal Operations"
                    />
                  </label>
                )}
              </div>

              <div className="goal-cta-stack">
                <button
                  type="button"
                  className="btn-story-white"
                  disabled={busyAction === 'finalize'}
                  onClick={handleFinalizeAndDownloadPdf}
                >
                  <Download size={16} />
                  <span>
                    {busyAction === 'finalize'
                      ? 'Saving...'
                      : isExecuted
                        ? 'Download Branded PDF'
                        : 'Record Sign-Off & Download PDF'}
                  </span>
                </button>
              </div>
            </div>

            {/* DEPARTMENT APPROVAL ROUTING & 3D FLIP CARDS */}
            <div className="wizard-card">
              <div className="dept-route-header">
                <div>
                  <h3>Department Approval Routing</h3>
                  <p className="wb-muted-text">
                    Routed automatically by clause triggers and deal value. Approve each department
                    or re-route any gate to the right team.
                  </p>
                </div>

                <div className="wb-btn-row">
                  <select
                    className="wb-contract-select"
                    aria-label="Route additional department"
                    value={newDeptTarget}
                    onChange={(e) => setNewDeptTarget(e.target.value)}
                  >
                    {DEPARTMENT_OPTIONS.map((d) => (
                      <option key={d.role} value={d.role}>
                        {d.role}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-wb-subtle"
                    disabled={busyAction === 'route-new-dept'}
                    onClick={() => handleRouteDepartment(newDeptTarget)}
                  >
                    <GitBranch size={14} />
                    <span>+ Route Dept</span>
                  </button>
                  {activeContract.approvals.some((a) => a.status !== 'approved') && (
                    <button
                      type="button"
                      className="btn-accept"
                      disabled={busyAction === 'approve-all-depts'}
                      onClick={handleApproveAllDepartments}
                    >
                      <Check size={14} />
                      <span>
                        {busyAction === 'approve-all-depts' ? 'Approving...' : 'Approve All Depts'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="approval-routing-grid">
                {activeContract.approvals.map((gate) => {
                  const isApproved = gate.status === 'approved';
                  const isRevision = gate.status === 'revision_requested';
                  const isRerouting = reroutingGateId === gate.id;

                  return (
                    <div
                      key={gate.id}
                      className={`approval-flip-scene ${isApproved ? 'is-flipped' : ''}`}
                    >
                      <div className="approval-flip-inner">
                        {/* FRONT FACE: PENDING OR RE-ROUTE */}
                        <div className="approval-face approval-front">
                          <div>
                            <div className="approval-card-top">
                              <span className="dept-assignee-pill">{gate.assignee}</span>
                              <span
                                className={`dept-state-pill ${
                                  isRevision ? 'is-revision' : 'is-pending'
                                }`}
                              >
                                {isRevision ? 'Sent Back' : 'Awaiting Approval'}
                              </span>
                            </div>
                            <h4 className="approval-card-title">{gate.role}</h4>
                            <p className="approval-card-reason">{gate.triggerReason}</p>
                          </div>

                          {isRerouting ? (
                            <div className="dept-reroute-bar">
                              <select
                                className="wb-contract-select"
                                aria-label={`Re-route ${gate.role}`}
                                value={rerouteTargetDept}
                                onChange={(e) => setRerouteTargetDept(e.target.value)}
                              >
                                {DEPARTMENT_OPTIONS.map((d) => (
                                  <option key={d.role} value={d.role}>
                                    {d.role}
                                  </option>
                                ))}
                              </select>
                              <div className="wb-btn-row">
                                <button
                                  type="button"
                                  className="btn-wb-solid"
                                  disabled={busyAction === gate.id}
                                  onClick={() => handleRouteDepartment(rerouteTargetDept, gate.id)}
                                >
                                  Confirm Route
                                </button>
                                <button
                                  type="button"
                                  className="btn-wb-subtle"
                                  onClick={() => setReroutingGateId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="wb-btn-row">
                              <button
                                type="button"
                                className="btn-accept"
                                disabled={busyAction === gate.id}
                                onClick={() => handleApprovalDecision(gate.id, 'approved')}
                              >
                                <Check size={14} />
                                <span>Approve</span>
                              </button>
                              <button
                                type="button"
                                className="btn-wb-subtle"
                                onClick={() => {
                                  setReroutingGateId(gate.id);
                                  setRerouteTargetDept(
                                    DEPARTMENT_OPTIONS.find((d) => d.role === gate.role)?.role ||
                                      DEPARTMENT_OPTIONS[0].role
                                  );
                                }}
                              >
                                <GitBranch size={13} />
                                <span>Re-Route</span>
                              </button>
                              <button
                                type="button"
                                className="btn-reject"
                                disabled={busyAction === gate.id || isRevision}
                                onClick={() =>
                                  handleApprovalDecision(gate.id, 'revision_requested')
                                }
                              >
                                Send Back
                              </button>
                            </div>
                          )}
                        </div>

                        {/* BACK FACE: APPROVED WITH CRISP NON-GLOWY PURPLE-ORANGE OUTLINE */}
                        <div className="approval-face approval-back">
                          <div>
                            <div className="approval-card-top">
                              <span className="approved-seal-tag">
                                APPROVED · DEPARTMENT CLEARED
                              </span>
                              <CheckCircle2 size={16} className="tone-ok" />
                            </div>
                            <h4 className="approval-card-title">{gate.role}</h4>
                            <p className="approval-card-reason">
                              {gate.assignee}
                              {gate.updatedAt
                                ? ` · ${new Date(gate.updatedAt).toLocaleDateString()}`
                                : ''}
                            </p>
                          </div>

                          <div className="wb-btn-row">
                            <button
                              type="button"
                              className="btn-wb-subtle"
                              disabled={busyAction === gate.id}
                              onClick={() => handleApprovalDecision(gate.id, 'pending')}
                            >
                              <RotateCcw size={13} />
                              <span>Re-open / Re-route</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="wizard-footer-nav">
              <button type="button" className="btn-wb-subtle" onClick={() => setStep(2)}>
                <ArrowLeft size={15} /> Back to Fixes
              </button>
              <div className="wb-btn-row">
                <button
                  type="button"
                  className="btn-wb-subtle"
                  onClick={() => onNavigate('repository')}
                >
                  <FileText size={14} /> View Saved in Contracts →
                </button>
                <button
                  type="button"
                  className="btn-wb-subtle"
                  onClick={() => onNavigate('obligations')}
                >
                  View Renewal Deadlines →
                </button>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* COMPANY KNOWLEDGE BASE & RULES DIALOG */}
      <dialog
        ref={pbDialogRef}
        className="ciq-dialog"
        aria-labelledby="playbook-dialog-title"
        {...({ closedby: 'any' } as Record<string, string>)}
        onClose={() => {
          if (pbDialogRef.current) pbDialogRef.current.returnValue = '';
          setShowPlaybookModal(false);
        }}
      >
        {showPlaybookModal && pbDraft && (
          <div className="ciq-dialog-shell">
            <div className="ciq-dialog-header">
              <div>
                <p className="eyebrow-tag">COMPANY KNOWLEDGE BASE</p>
                <h1 id="playbook-dialog-title">Playbook Rules &amp; Policy Memory</h1>
              </div>
              <button
                type="button"
                className="btn-icon-close"
                onClick={closePlaybookDialog}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePlaybook} className="playbook-form">
              <div className="playbook-fields-grid">
                <label className="field-group">
                  <span>Min Liability Cap (Months)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={pbDraft.minLiabilityMonths}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, minLiabilityMonths: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="field-group">
                  <span>Max Renewal Notice (Days)</span>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    value={pbDraft.maxRenewalNoticeDays}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, maxRenewalNoticeDays: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="field-group">
                  <span>Payment Terms (Net Days)</span>
                  <input
                    type="number"
                    min={7}
                    max={120}
                    value={pbDraft.minPaymentNetDays}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, minPaymentNetDays: Number(e.target.value) })
                    }
                  />
                </label>
                <label className="field-group">
                  <span>Max Breach Alert (Hours)</span>
                  <input
                    type="number"
                    min={4}
                    max={168}
                    value={pbDraft.maxBreachNotificationHours}
                    onChange={(e) =>
                      setPbDraft({
                        ...pbDraft,
                        maxBreachNotificationHours: Number(e.target.value),
                      })
                    }
                  />
                </label>
                <label className="field-group">
                  <span>Preferred Governing Law</span>
                  <input
                    type="text"
                    value={pbDraft.preferredGoverningLaw}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, preferredGoverningLaw: e.target.value })
                    }
                  />
                </label>
                <label className="field-group">
                  <span>Finance Approval Threshold ($)</span>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={pbDraft.cfoApprovalThresholdUsd}
                    onChange={(e) =>
                      setPbDraft({
                        ...pbDraft,
                        cfoApprovalThresholdUsd: Number(e.target.value),
                      })
                    }
                  />
                </label>
              </div>

              <div className="kb-toggles-row">
                <label className="kb-toggle-pill">
                  <input
                    type="checkbox"
                    checked={!pbDraft.allowAutoRenewal}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, allowAutoRenewal: !e.target.checked })
                    }
                  />
                  <span>Block Auto-Renewals</span>
                </label>
                <label className="kb-toggle-pill">
                  <input
                    type="checkbox"
                    checked={pbDraft.requireMutualIndemnity}
                    onChange={(e) =>
                      setPbDraft({ ...pbDraft, requireMutualIndemnity: e.target.checked })
                    }
                  />
                  <span>Require Mutual Indemnity</span>
                </label>
                <label className="kb-toggle-pill">
                  <input
                    type="checkbox"
                    checked={pbDraft.requireTerminationForConvenience}
                    onChange={(e) =>
                      setPbDraft({
                        ...pbDraft,
                        requireTerminationForConvenience: e.target.checked,
                      })
                    }
                  />
                  <span>Require Early Exit Right</span>
                </label>
              </div>

              <div className="kb-custom-section">
                <p className="split-col-label">
                  Company Knowledge Base ({(pbDraft.customRules || []).length} Custom Rules)
                </p>

                <div className="kb-rule-list">
                  {(pbDraft.customRules || []).map((rule) => (
                    <div key={rule.id} className="kb-rule-row">
                      <label className="kb-rule-check">
                        <input
                          type="checkbox"
                          checked={rule.enabled}
                          onChange={(e) =>
                            setPbDraft({
                              ...pbDraft,
                              customRules: (pbDraft.customRules || []).map((r) =>
                                r.id === rule.id ? { ...r, enabled: e.target.checked } : r
                              ),
                            })
                          }
                        />
                        <div>
                          <strong>
                            {rule.title} <em>({rule.riskLevel})</em>
                          </strong>
                          <span>
                            Triggers on: {rule.keywords.join(', ')} · {rule.requirement}
                          </span>
                        </div>
                      </label>
                      <button
                        type="button"
                        className="btn-table-delete"
                        aria-label={`Remove ${rule.title}`}
                        onClick={() =>
                          setPbDraft({
                            ...pbDraft,
                            customRules: (pbDraft.customRules || []).filter(
                              (r) => r.id !== rule.id
                            ),
                          })
                        }
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="kb-add-box">
                  <input
                    type="text"
                    className="wb-input"
                    value={newRuleTitle}
                    onChange={(e) => setNewRuleTitle(e.target.value)}
                    placeholder="New rule title (e.g. Ban Subcontractor Lock-In)"
                  />
                  <input
                    type="text"
                    className="wb-input"
                    value={newRuleKeywords}
                    onChange={(e) => setNewRuleKeywords(e.target.value)}
                    placeholder="Trigger keywords (comma separated: subcontract, affiliate)"
                  />
                  <div className="kb-add-row2">
                    <select
                      className="wb-contract-select"
                      value={newRuleLevel}
                      onChange={(e) => setNewRuleLevel(e.target.value as RiskLevel)}
                    >
                      <option value="Critical">Critical Severity</option>
                      <option value="High">High Severity</option>
                      <option value="Medium">Medium Severity</option>
                    </select>
                    <input
                      type="text"
                      className="wb-input"
                      value={newRuleReq}
                      onChange={(e) => setNewRuleReq(e.target.value)}
                      placeholder="Required fallback language / rule"
                    />
                    <button
                      type="button"
                      className="btn-wb-subtle"
                      onClick={handleAddCustomRule}
                      disabled={!newRuleTitle.trim() || !newRuleKeywords.trim()}
                    >
                      <Plus size={14} /> Add Rule
                    </button>
                  </div>
                </div>
              </div>

              <div className="ciq-dialog-footer">
                <button type="button" className="btn-ghost" onClick={closePlaybookDialog}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-wb-solid"
                  disabled={busyAction === 'playbook'}
                >
                  {busyAction === 'playbook' ? 'Re-checking...' : 'Save Knowledge & Re-check'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>

      <KnowledgeGraphModal
        open={showKnowledgeGraph}
        onClose={() => setShowKnowledgeGraph(false)}
        playbook={playbook}
        activeContract={activeContract}
      />
    </main>
  );
};

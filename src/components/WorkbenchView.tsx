import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  FileUp,
  Play,
  Sliders,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  ApprovalStatus,
  ContractClause,
  ContractRecord,
  ObligationStatus,
  PlaybookConfig,
  RedlineStatus,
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
  onOpenProviders: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

const STEP_META: Array<{ num: WizardStep; title: string; subtitle: string }> = [
  {
    num: 1,
    title: 'Upload & Read',
    subtitle: 'Start with a raw contract and break it into plain sections.',
  },
  {
    num: 2,
    title: 'Fix Hidden Traps',
    subtitle: 'Review the risky clauses we caught and apply safer wording.',
  },
  {
    num: 3,
    title: 'Team Sign-Off',
    subtitle: 'Collect approvals from the right reviewers before signing.',
  },
  {
    num: 4,
    title: 'Signed & Tracked',
    subtitle: 'Sign the final clean agreement and schedule renewal reminders.',
  },
];

const PLAIN_SAMPLE_INFO: Record<string, { name: string; desc: string }> = {
  'sample-acme-msa': {
    name: 'Software Vendor Agreement ($285k)',
    desc: 'Has a sneaky 90-day auto-renewal trap and unfair liability limit.',
  },
  'sample-northstar-nda': {
    name: 'Confidentiality Agreement (NDA)',
    desc: 'Contains a risky clause letting the partner reuse ideas from memory.',
  },
  'sample-helios-dpa': {
    name: 'Customer Data Privacy Agreement ($145k)',
    desc: 'Allows 72h+ delayed breach alerts and unrestricted data sharing.',
  },
  'sample-vanguard-sow': {
    name: 'Project Delivery Contract ($420k)',
    desc: 'Gives only 5 days to reject deliverables with zero exit rights.',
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
}) => {
  const [step, setStep] = useState<WizardStep>(1);
  const [showUploadBox, setShowUploadBox] = useState(false);
  const [showPlaybookModal, setShowPlaybookModal] = useState(false);

  const [intakeTitle, setIntakeTitle] = useState('');
  const [intakeText, setIntakeText] = useState('');
  const [intakeLoading, setIntakeLoading] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editingClauseId, setEditingClauseId] = useState<string | null>(null);
  const [draftProposedText, setDraftProposedText] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [pbDraft, setPbDraft] = useState<PlaybookConfig | null>(playbook);
  const pbDialogRef = useRef<HTMLDialogElement>(null);

  const openPlaybookDialog = () => {
    setPbDraft(playbook);
    setShowPlaybookModal(true);
    setTimeout(() => pbDialogRef.current?.showModal(), 0);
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
      setStep(2);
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
      setStep(2);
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
      setStep(2);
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

  const handleApprovalDecision = async (roleId: string, status: ApprovalStatus) => {
    if (!activeContract) return;
    setBusyAction(roleId);
    try {
      const updated = await api.updateApproval(activeContract.id, roleId, { status });
      onContractUpdated(updated);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSignAll = async () => {
    if (!activeContract) return;
    setBusyAction('sign');
    try {
      const updated = await api.executeContract(activeContract.id);
      onContractUpdated(updated);
    } finally {
      setBusyAction(null);
    }
  };

  const handleObligationStatus = async (obId: string, status: ObligationStatus) => {
    if (!activeContract) return;
    setBusyAction(obId);
    try {
      const updated = await api.updateObligation(activeContract.id, obId, status);
      onContractUpdated(updated);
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

  const handleExportCleanText = () => {
    if (!activeContract) return;
    const compiled = activeContract.clauses
      .map((c) => {
        const body = c.redlineStatus === 'accepted' ? c.proposedText : c.originalText;
        return `${c.sectionNumber}. ${c.heading}\n${body}`;
      })
      .join('\n\n');
    const blob = new Blob([`${activeContract.title}\n\n${compiled}`], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeContract.id}-final-clean.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const riskyClauses =
    activeContract?.clauses.filter((c) => c.redlineStatus !== 'not_needed') || [];
  const acceptedCount = riskyClauses.filter((c) => c.redlineStatus === 'accepted').length;
  const pendingFixes = riskyClauses.filter((c) => c.redlineStatus === 'pending').length;
  const approvedGates =
    activeContract?.approvals.filter((a) => a.status === 'approved').length ?? 0;
  const totalGates = activeContract?.approvals.length ?? 0;
  const residualScore =
    activeContract?.residualRiskScore ?? activeContract?.overallRiskScore ?? 0;
  const isExecuted = activeContract?.execution.stage === 'Executed';

  const activeStepMeta = STEP_META.find((s) => s.num === step)!;

  return (
    <main className="workbench-shell">
      <div className="container wizard-frame">
        {/* TOP CONTEXT ROW: SIMPLE CONTRACT PICKER + RULES */}
        <div className="wizard-top-row">
          <div className="wizard-contract-picker">
            <span className="wb-muted-label">Active Contract:</span>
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
              <span>Start New Contract</span>
            </button>
            <button type="button" className="btn-wb-subtle" onClick={openPlaybookDialog}>
              <Sliders size={14} />
              <span>Rules</span>
            </button>
          </div>
        </div>

        {/* LINEAR 4-STEP PROGRESS STEPPER */}
        <nav className="wizard-stepper" aria-label="Contract workflow progress">
          {STEP_META.map((item) => {
            const isActive = step === item.num;
            const isCompleted =
              (item.num === 1 && Boolean(activeContract)) ||
              (item.num === 2 && pendingFixes === 0 && riskyClauses.length > 0) ||
              (item.num === 3 && totalGates > 0 && approvedGates === totalGates) ||
              (item.num === 4 && isExecuted);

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

        {/* STEP HEADER (Clear 1-line explanation of where we are) */}
        <header className="wizard-step-header">
          <div>
            <span className="chapter-tag">STEP 0{step} OF 04</span>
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

        {/* ================================================================
            STEP 1: START / UPLOAD & READ SUMMARY
           ================================================================ */}
        {step === 1 && (
          <section className="wizard-panel">
            {(showUploadBox || !activeContract) ? (
              <div className="wizard-card">
                <div className="wb-intake-head">
                  <h3>Choose a contract to run through ContractIQ</h3>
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
                        <span className="sample-go">Analyze this contract →</span>
                      </button>
                    );
                  })}
                </div>

                <div className="wizard-divider">
                  <span>or upload your own file / paste text</span>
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
                        {intakeLoading ? 'Reading file...' : 'Upload PDF, Word (.docx), or TXT'}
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
                    <span>{intakeLoading ? 'Analyzing...' : 'Analyze & Continue'}</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="wizard-card">
                <div className="wizard-summary-box">
                  <h3>{activeContract.title}</h3>
                  <p className="wizard-plain-summary">
                    We read this agreement with{' '}
                    <strong>{activeContract.parties.counterparty}</strong> (
                    {activeContract.estimatedValue > 0
                      ? `$${activeContract.estimatedValue.toLocaleString()} deal value`
                      : 'non-monetary'}
                    , expiring {activeContract.dates.expirationDate}).
                  </p>
                  <p className="wizard-plain-summary">
                    Out of <strong>{activeContract.clauses.length} sections</strong>, we found{' '}
                    <strong className="tone-warn">{riskyClauses.length} hidden risks</strong> that
                    violate your company standards.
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
                    Pick or Upload Another Contract
                  </button>
                  <button
                    type="button"
                    className="btn-story-white"
                    onClick={() => setStep(2)}
                  >
                    <span>Step 2: Fix {riskyClauses.length} Risks</span>
                    <ArrowRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* ================================================================
            STEP 2: FIX HIDDEN TRAPS
           ================================================================ */}
        {step === 2 && activeContract && (
          <section className="wizard-panel">
            <div className="wizard-batch-bar">
              <p>
                <strong>{acceptedCount}</strong> of <strong>{riskyClauses.length}</strong> fixes
                applied. Accepting our safer wording drops your risk score automatically.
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
                return (
                  <article key={clause.id} className="wizard-card">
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
                          <p>{clause.originalText}</p>
                        </div>
                        <div className="wb-compare-box is-proposed">
                          <span className="split-col-label">Safer Replacement</span>
                          <p>{clause.proposedText}</p>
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
                <span>Step 3: Team Sign-Off</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        )}

        {/* ================================================================
            STEP 3: TEAM SIGN-OFF (3D Flip / Crisp Purple-Orange Hairline Border)
           ================================================================ */}
        {step === 3 && activeContract && (
          <section className="wizard-panel">
            <div className="wb-two-col">
              {activeContract.approvals.map((gate) => {
                const isApproved = gate.status === 'approved';
                return (
                  <div
                    key={gate.id}
                    className={`approval-flip-scene ${isApproved ? 'is-flipped' : ''}`}
                  >
                    <div className="approval-flip-inner">
                      {/* FRONT: Waiting / Revision */}
                      <article className="approval-face approval-front">
                        <div className="wb-redline-head">
                          <div>
                            <h3>{gate.role}</h3>
                            <p className="wb-muted-text">{gate.assignee}</p>
                          </div>
                          <span className={`approval-pill pill-${gate.status}`}>
                            {gate.status === 'revision_requested'
                              ? 'Changes Requested'
                              : 'Waiting'}
                          </span>
                        </div>
                        <p className="wb-body-text">{gate.triggerReason}</p>
                        <div className="wb-btn-row">
                          <button
                            type="button"
                            className="btn-accept"
                            disabled={busyAction === gate.id}
                            onClick={() => handleApprovalDecision(gate.id, 'approved')}
                          >
                            <CheckCircle2 size={14} /> Approve
                          </button>
                          <button
                            type="button"
                            className="btn-reject"
                            disabled={busyAction === gate.id}
                            onClick={() =>
                              handleApprovalDecision(gate.id, 'revision_requested')
                            }
                          >
                            Request Changes
                          </button>
                        </div>
                      </article>

                      {/* BACK: Flipped Approved Seal with Purple-Orange Architectural Border */}
                      <article className="approval-face approval-back">
                        <div className="wb-redline-head">
                          <div>
                            <span className="approved-seal-tag">SIGNED OFF</span>
                            <h3>{gate.role}</h3>
                          </div>
                          <CheckCircle2 size={22} className="tone-ok" />
                        </div>
                        <p className="wb-body-text">
                          Approved by <strong>{gate.assignee}</strong>
                          {gate.updatedAt
                            ? ` on ${new Date(gate.updatedAt).toLocaleDateString()}`
                            : ''}
                          .
                        </p>
                        <button
                          type="button"
                          className="btn-link-accent"
                          disabled={busyAction === gate.id}
                          onClick={() => handleApprovalDecision(gate.id, 'pending')}
                        >
                          Reopen sign-off
                        </button>
                      </article>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="wizard-footer-nav">
              <button type="button" className="btn-wb-subtle" onClick={() => setStep(2)}>
                <ArrowLeft size={15} /> Back
              </button>
              <button type="button" className="btn-story-white" onClick={() => setStep(4)}>
                <span>Step 4: Sign &amp; Track Deadlines</span>
                <ArrowRight size={16} />
              </button>
            </div>
          </section>
        )}

        {/* ================================================================
            STEP 4: SIGNATURES, END GOAL REACHED & RENEWAL REMINDERS
           ================================================================ */}
        {step === 4 && activeContract && (
          <section className="wizard-panel">
            {/* CLEAR END GOAL OUTCOME CARD */}
            <div className={`goal-outcome-card ${isExecuted ? 'is-complete' : ''}`}>
              <div>
                <span className="chapter-tag">
                  {isExecuted ? 'END GOAL ACHIEVED' : 'FINAL STEP'}
                </span>
                <h2>
                  {isExecuted
                    ? 'This contract is safe, signed, and tracked.'
                    : 'Sign to finalize and lock in your renewal reminders.'}
                </h2>
                <p>
                  Risk reduced from <strong>{activeContract.overallRiskScore}</strong> to{' '}
                  <strong>{residualScore}/100</strong> · <strong>{acceptedCount}</strong> fixes
                  applied · <strong>{activeContract.obligations.length}</strong> deadlines
                  scheduled.
                </p>
              </div>

              <div className="wb-btn-row">
                {!isExecuted && (
                  <button
                    type="button"
                    className="btn-story-white"
                    disabled={busyAction === 'sign'}
                    onClick={handleSignAll}
                  >
                    <CheckCircle2 size={16} />
                    <span>{busyAction === 'sign' ? 'Signing...' : 'Sign & Finalize Now'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn-wb-subtle"
                  onClick={handleExportCleanText}
                >
                  <Download size={15} />
                  <span>Download Final Contract</span>
                </button>
              </div>
            </div>

            <div className="wizard-card">
              <h3>Scheduled Deadlines &amp; Renewal Reminders</h3>
              <p className="wb-muted-text" style={{ marginBottom: '1rem' }}>
                ContractIQ extracted these dates from the contract so your team never misses a
                cancellation cutoff.
              </p>
              <div className="wb-trace-list">
                {activeContract.obligations.map((ob) => (
                  <div key={ob.id} className="wb-reminder-item">
                    <div>
                      <strong>{ob.title}</strong>
                      <span className="wb-muted-text">
                        Due {ob.dueDate} · Owner: {ob.owner}
                      </span>
                    </div>
                    <div className="ob-status-controls">
                      {(['pending', 'completed', 'at_risk'] as ObligationStatus[]).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busyAction === ob.id}
                          className={`ob-status-btn ${ob.status === st ? `is-${st}` : ''}`}
                          onClick={() => handleObligationStatus(ob.id, st)}
                        >
                          {st === 'completed' ? 'Done' : st.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="wizard-footer-nav">
              <button type="button" className="btn-wb-subtle" onClick={() => setStep(3)}>
                <ArrowLeft size={15} /> Back
              </button>
              <button
                type="button"
                className="btn-wb-subtle"
                onClick={() => {
                  setShowUploadBox(true);
                  setStep(1);
                }}
              >
                Start Another Contract
              </button>
            </div>
          </section>
        )}
      </div>

      {/* COMPANY RULES DIALOG */}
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
                <p className="eyebrow-tag">COMPANY RULES</p>
                <h1 id="playbook-dialog-title">Set Your Contract Standards</h1>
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
                  {busyAction === 'playbook' ? 'Re-checking...' : 'Save & Re-check'}
                </button>
              </div>
            </form>
          </div>
        )}
      </dialog>
    </main>
  );
};

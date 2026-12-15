import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  FileText,
} from 'lucide-react';
import { BrandMark } from './BrandMark';
import { DotMatrixSphere } from './DotMatrixSphere';
import { StudioAuraCanvas } from './StudioAuraCanvas';
import type {
  RouteView,
  SampleContract,
} from '../types/clm';

interface LandingPageProps {
  samples: SampleContract[];
  onLaunchSample: (sample: SampleContract) => void;
  onNavigate: (view: RouteView) => void;
  onReplayPortal?: () => void;
  runningPipeline: boolean;
}

const CONVERGE_STREAMS = [
  {
    id: 'drafts',
    num: '01',
    label: 'PDF & Word Drafts',
    detail: 'Parses raw PDFs, Word attachments, or pasted drafts into structured sections.',
  },
  {
    id: 'terms',
    num: '02',
    label: 'Vendor Terms',
    detail: 'Isolates pricing, liability caps, auto-renewal windows, and indemnity clauses.',
  },
  {
    id: 'policy',
    num: '03',
    label: 'Policy Thresholds',
    detail: 'Scores every clause against your company rules and risk tolerances.',
  },
  {
    id: 'approvals',
    num: '04',
    label: 'Stakeholder Gates',
    detail: 'Triggers Legal, Finance, and Security sign-offs when thresholds are crossed.',
  },
  {
    id: 'deadlines',
    num: '05',
    label: 'Renewal Timelines',
    detail: 'Schedules notice cutoffs and obligations so nothing renews silently.',
  },
];

const ARCH_STAGES = [
  {
    num: '01',
    id: 'ingest',
    title: 'Ingest & Parse',
    tag: 'PDF / DOCX → AST',
    oneLiner: 'Extracts text, hashes SHA-256, and splits numbered sections cleanly.',
  },
  {
    num: '02',
    id: 'score',
    title: 'Risk Scoring',
    tag: 'Playbook 0–100',
    oneLiner: 'Checks liability caps, payment days, and renewal traps against policy.',
  },
  {
    num: '03',
    id: 'redline',
    title: 'Redline Diff',
    tag: 'Safe Rewrite',
    oneLiner: 'Synthesizes balanced counter-language with exact word-level diffs.',
  },
  {
    num: '04',
    id: 'approve',
    title: 'Route & Sign',
    tag: 'Decision Gate',
    oneLiner: 'Branches to Legal, Finance, or Security before dual-party signature.',
  },
  {
    num: '05',
    id: 'track',
    title: 'Obligation Radar',
    tag: 'Deadline Ledger',
    oneLiner: 'Emits renewal cutoffs and SLA audits onto a live timeline.',
  },
] as const;

const SPLIT_CASES = [
  {
    id: 'renewal',
    label: 'Auto-Renewal Trap',
    metric: '90 days → 30 days',
    before:
      'Automatically renews for 24 months with a 9% annual price hike unless cancelled via certified mail 90 days prior.',
    after:
      'Renews only upon written agreement signed by both parties at least 30 days before expiration, capped at 3%.',
  },
  {
    id: 'liability',
    label: 'Liability Imbalance',
    metric: 'Unlimited → 12-mo cap',
    before:
      "Vendor's maximum liability is capped at 3 months of fees, while Customer's indemnity liability is unlimited.",
    after:
      'Both parties share an equal liability cap equal to 12 months of fees paid or payable.',
  },
  {
    id: 'breach',
    label: 'Security Breach Notice',
    metric: '14 days → 24 hours',
    before:
      'Vendor will notify Customer within 14 business days after completing its internal forensic investigation.',
    after:
      'Vendor will notify Customer in writing within 24 hours of discovering any confirmed or suspected breach.',
  },
];

const PIPELINE_PHASES = [
  {
    num: '01',
    title: 'Intake & Document Fingerprint',
    whatWeDid:
      'Reads PDF, Word (.docx), or pasted text, detects document type (MSA/NDA/DPA/SOW), pulls parties & dollar value, and stamps a tamper-evident SHA-256 hash.',
    badge: 'Phase 01 · Ingestion',
  },
  {
    num: '02',
    title: 'Structured Clause Extraction',
    whatWeDid:
      'Splits long legal text into clean numbered sections and classifies each clause by topic—Liability, Indemnity, Renewal, Privacy, Payment, or IP.',
    badge: 'Phase 02 · Segmentation',
  },
  {
    num: '03',
    title: 'Playbook & Knowledge Audit',
    whatWeDid:
      'Scores every clause (0–100) against your Company Rules & growing Legal Knowledge Base, surfacing hidden traps and missing mandatory protections.',
    badge: 'Phase 03 · Policy Check',
  },
  {
    num: '04',
    title: 'Safer Rewrite & Live Risk Drop',
    whatWeDid:
      'Drafts balanced replacement clauses with exact word-level diffs so you can accept or edit fixes and watch your contract risk score drop in real time.',
    badge: 'Phase 04 · Redline Diff',
  },
  {
    num: '05',
    title: 'Sign-Off, Purple PDF & Deadlines',
    whatWeDid:
      'Records your final approval, exports a styled multi-page Purple Branded PDF Dossier, archives the agreement in Contracts, and locks renewal dates in Deadlines.',
    badge: 'Phase 05 · End Goal',
  },
] as const;

const StageSchematic: React.FC<{ id: string }> = ({ id }) => {
  if (id === 'ingest') {
    return (
      <svg viewBox="0 0 180 86" className="arch-figure-svg" aria-hidden="true">
        <rect x="14" y="14" width="44" height="58" rx="4" fill="none" stroke="#A78BFA" strokeWidth="1.25" />
        <line x1="23" y1="28" x2="49" y2="28" stroke="#E9E3FF" strokeWidth="1.5" />
        <line x1="23" y1="38" x2="45" y2="38" stroke="rgba(233,227,255,0.45)" strokeWidth="1.5" />
        <line x1="23" y1="48" x2="40" y2="48" stroke="rgba(233,227,255,0.45)" strokeWidth="1.5" />
        <line x1="64" y1="43" x2="96" y2="43" stroke="#8B5CF6" strokeWidth="1.25" strokeDasharray="3 3" />
        <polyline points="92,39 98,43 92,47" fill="none" stroke="#C4B5FD" strokeWidth="1.25" />
        <rect x="106" y="15" width="58" height="15" rx="3" fill="rgba(139,92,246,0.12)" stroke="rgba(196,181,253,0.4)" strokeWidth="1" />
        <rect x="106" y="36" width="58" height="15" rx="3" fill="rgba(139,92,246,0.12)" stroke="rgba(196,181,253,0.4)" strokeWidth="1" />
        <rect x="106" y="57" width="58" height="15" rx="3" fill="rgba(139,92,246,0.12)" stroke="rgba(196,181,253,0.4)" strokeWidth="1" />
      </svg>
    );
  }
  if (id === 'score') {
    return (
      <svg viewBox="0 0 180 86" className="arch-figure-svg" aria-hidden="true">
        <rect x="16" y="16" width="148" height="54" rx="4" fill="none" stroke="rgba(196,181,253,0.28)" strokeWidth="1" />
        <line x1="30" y1="31" x2="112" y2="31" stroke="#E9E3FF" strokeWidth="2" />
        <rect x="124" y="26" width="26" height="10" rx="2" fill="rgba(196,181,253,0.25)" stroke="#C4B5FD" strokeWidth="1" />
        <line x1="30" y1="45" x2="92" y2="45" stroke="rgba(233,227,255,0.5)" strokeWidth="2" />
        <rect x="124" y="40" width="26" height="10" rx="2" fill="rgba(196,181,253,0.14)" stroke="rgba(196,181,253,0.4)" strokeWidth="1" />
        <line x1="30" y1="59" x2="104" y2="59" stroke="rgba(233,227,255,0.35)" strokeWidth="2" />
        <rect x="124" y="54" width="26" height="10" rx="2" fill="rgba(196,181,253,0.14)" stroke="rgba(196,181,253,0.4)" strokeWidth="1" />
      </svg>
    );
  }
  if (id === 'redline') {
    return (
      <svg viewBox="0 0 180 86" className="arch-figure-svg" aria-hidden="true">
        <rect x="16" y="15" width="148" height="22" rx="3" fill="rgba(139,92,246,0.06)" stroke="rgba(196,181,253,0.32)" strokeWidth="1" />
        <line x1="26" y1="26" x2="128" y2="26" stroke="rgba(233,227,255,0.45)" strokeWidth="1.8" strokeDasharray="5 3" />
        <line x1="90" y1="37" x2="90" y2="49" stroke="#C4B5FD" strokeWidth="1.25" />
        <rect x="16" y="49" width="148" height="22" rx="3" fill="rgba(178,140,255,0.14)" stroke="#C4B5FD" strokeWidth="1.2" />
        <line x1="26" y1="60" x2="146" y2="60" stroke="#F3EFFD" strokeWidth="2" />
      </svg>
    );
  }
  if (id === 'approve') {
    return (
      <svg viewBox="0 0 180 86" className="arch-figure-svg" aria-hidden="true">
        <polygon points="44,23 66,43 44,63 22,43" fill="rgba(139,92,246,0.12)" stroke="#C4B5FD" strokeWidth="1.25" />
        <path d="M 66 43 H 96 M 96 20 V 66 M 96 20 H 116 M 96 43 H 116 M 96 66 H 116" fill="none" stroke="rgba(196,181,253,0.55)" strokeWidth="1.25" />
        <rect x="116" y="13" width="46" height="14" rx="2" fill="rgba(139,92,246,0.14)" stroke="rgba(196,181,253,0.45)" strokeWidth="1" />
        <rect x="116" y="36" width="46" height="14" rx="2" fill="rgba(139,92,246,0.14)" stroke="rgba(196,181,253,0.45)" strokeWidth="1" />
        <rect x="116" y="59" width="46" height="14" rx="2" fill="rgba(139,92,255,0.22)" stroke="#E9E3FF" strokeWidth="1" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 86" className="arch-figure-svg" aria-hidden="true">
      <line x1="20" y1="44" x2="160" y2="44" stroke="rgba(196,181,253,0.35)" strokeWidth="1.25" />
      <rect x="30" y="37" width="14" height="14" rx="2" fill="#1C1330" stroke="#C4B5FD" strokeWidth="1.25" />
      <rect x="83" y="37" width="14" height="14" rx="2" fill="#1C1330" stroke="#C4B5FD" strokeWidth="1.25" />
      <rect x="135" y="35" width="18" height="18" rx="2" fill="rgba(178,140,255,0.28)" stroke="#FFFFFF" strokeWidth="1.25" />
      <line x1="37" y1="22" x2="37" y2="37" stroke="rgba(196,181,253,0.35)" strokeWidth="1" />
      <line x1="90" y1="51" x2="90" y2="66" stroke="rgba(196,181,253,0.35)" strokeWidth="1" />
      <line x1="144" y1="18" x2="144" y2="35" stroke="#E9E3FF" strokeWidth="1" />
      <rect x="23" y="13" width="28" height="9" rx="2" fill="rgba(196,181,253,0.2)" />
      <rect x="76" y="66" width="28" height="9" rx="2" fill="rgba(196,181,253,0.2)" />
      <rect x="128" y="9" width="32" height="9" rx="2" fill="rgba(233,227,255,0.38)" />
    </svg>
  );
};

export const LandingPage: React.FC<LandingPageProps> = ({
  samples,
  onLaunchSample,
  onNavigate,
  onReplayPortal,
  runningPipeline,
}) => {
  const [hoveredStream, setHoveredStream] = useState<string>('policy');
  const [activeStageIdx, setActiveStageIdx] = useState<number>(0);
  const [activeSplitId, setActiveSplitId] = useState<string>('renewal');
  const [revealedCount, setRevealedCount] = useState<number>(0);
  const phasesSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setRevealedCount(PIPELINE_PHASES.length);
      return;
    }

    const updateProgress = () => {
      const sec = phasesSectionRef.current;
      if (!sec) return;
      const rect = sec.getBoundingClientRect();
      const scrollable = Math.max(1, sec.offsetHeight - window.innerHeight * 0.72);
      const passed = window.innerHeight * 0.36 - rect.top;
      if (passed <= 0) {
        setRevealedCount(0);
        return;
      }
      const progress = Math.max(0, Math.min(1, passed / scrollable));
      const count = Math.min(
        PIPELINE_PHASES.length,
        Math.ceil(progress * (PIPELINE_PHASES.length + 0.15))
      );
      setRevealedCount((prev) => (prev === count ? prev : count));
    };

    updateProgress();
    window.addEventListener('scroll', updateProgress, { passive: true });
    window.addEventListener('resize', updateProgress, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateProgress);
      window.removeEventListener('resize', updateProgress);
    };
  }, []);

  const activeStreamObj =
    CONVERGE_STREAMS.find((s) => s.id === hoveredStream) || CONVERGE_STREAMS[2];
  const activeStageObj = ARCH_STAGES[activeStageIdx] || ARCH_STAGES[0];
  const activeSplit = SPLIT_CASES.find((c) => c.id === activeSplitId) || SPLIT_CASES[0];

  return (
    <main id="top" className="landing-root">
      {/* ====================================================================
          SECTION 1: FLUID PURPLE + BURNT-ORANGE SILK HERO + INTERACTIVE SPHERE
         ==================================================================== */}
      <section className="hero-vivid-section">
        <StudioAuraCanvas variant="fluid-silk" />
        <div className="film-grain-layer" aria-hidden="true" />

        <div className="container hero-split-grid">
          <div className="hero-text-col">
            <div className="hero-keywords">
              <span>Upload</span>
              <span className="kw-sep" />
              <span>Score</span>
              <span className="kw-sep" />
              <span>Rewrite</span>
              <span className="kw-sep" />
              <span>Approve</span>
              <span className="kw-sep" />
              <span>Track</span>
            </div>

            <h1 className="hero-headline-vivid">
              Every agreement, <em className="serif-accent">governed</em> from draft to renewal.
            </h1>

            <p className="hero-sub-vivid">
              ContractIQ turns messy vendor PDFs into safe, signed contracts—spotting hidden traps,
              rewriting unfair clauses, routing approvals, and watching every renewal date.
            </p>

            <div className="hero-actions-row">
              <button
                type="button"
                className="btn-white-pill"
                onClick={() => onNavigate('workbench')}
              >
                <span>Open Workspace</span>
                <ArrowUpRight size={17} aria-hidden="true" />
              </button>
              <a href="#the-flow" className="btn-glass-pill">
                <span>See CLM Architecture</span>
                <ArrowDown size={16} aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="hero-sphere-col">
            <DotMatrixSphere />
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: SPACE ORBITAL CONVERGENCE + FLUID PURPLE-BLACK CANVAS
         ==================================================================== */}
      <section className="black-purple-merge-stage">
        <StudioAuraCanvas variant="fluid-purple-black" />
        <svg className="space-orbital-overlay" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <ellipse cx="660" cy="310" rx="490" ry="190" fill="none" stroke="rgba(196,181,253,0.1)" strokeWidth="1" transform="rotate(-8 660 310)" />
          <ellipse cx="660" cy="310" rx="340" ry="125" fill="none" stroke="rgba(196,181,253,0.14)" strokeWidth="1" strokeDasharray="4 8" transform="rotate(6 660 310)" />
          <circle cx="195" cy="110" r="1.5" fill="rgba(233,227,255,0.45)" />
          <circle cx="990" cy="95" r="1.5" fill="rgba(233,227,255,0.4)" />
          <circle cx="1070" cy="480" r="1.8" fill="rgba(233,227,255,0.35)" />
          <circle cx="120" cy="510" r="1.2" fill="rgba(233,227,255,0.4)" />
        </svg>
        <div className="film-grain-layer" aria-hidden="true" />

        <div className="container merge-stage-inner">
          <div className="merge-stage-head">
            <p className="tag-lavender">FROM FRAGMENTED INPUTS TO ONE SYSTEM</p>
            <h2>
              Five scattered inputs merge into <em className="serif-accent">one</em> clear path.
            </h2>
            <p>Select any contract input to trace how it feeds the unified governance stream.</p>
          </div>

          <div className="merge-interactive-diagram">
            <div className="stream-triggers-col">
              {CONVERGE_STREAMS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className={`stream-exec-btn ${hoveredStream === st.id ? 'is-lit' : ''}`}
                  onMouseEnter={() => setHoveredStream(st.id)}
                  onClick={() => setHoveredStream(st.id)}
                >
                  <span className="stream-num">{st.num}</span>
                  <span>{st.label}</span>
                </button>
              ))}
            </div>

            <div className="merge-svg-stage" aria-hidden="true">
              <svg viewBox="0 0 720 300" className="merge-stage-svg">
                <defs>
                  <linearGradient id="violetStream" gradientUnits="userSpaceOnUse" x1="0" y1="30" x2="360" y2="150">
                    <stop offset="0%" stopColor="#6D28D9" />
                    <stop offset="100%" stopColor="#C4B5FD" />
                  </linearGradient>
                  <linearGradient id="lilacStream" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="360" y2="150">
                    <stop offset="0%" stopColor="#8B5CF6" />
                    <stop offset="100%" stopColor="#E9E3FF" />
                  </linearGradient>
                  <linearGradient id="amberExit" gradientUnits="userSpaceOnUse" x1="489" y1="150" x2="710" y2="150">
                    <stop offset="0%" stopColor="#E9E3FF" />
                    <stop offset="55%" stopColor="#B28CFF" />
                    <stop offset="100%" stopColor="#E85D2A" />
                  </linearGradient>
                </defs>

                {[
                  { id: 'drafts', d: 'M 0 30 C 160 30, 210 150, 360 150', grad: 'url(#violetStream)' },
                  { id: 'terms', d: 'M 0 90 C 160 90, 220 150, 360 150', grad: 'url(#violetStream)' },
                  { id: 'policy', d: 'M 0 150 L 360 150', grad: 'url(#lilacStream)' },
                  { id: 'approvals', d: 'M 0 210 C 160 210, 220 150, 360 150', grad: 'url(#violetStream)' },
                  { id: 'deadlines', d: 'M 0 270 C 160 270, 210 150, 360 150', grad: 'url(#violetStream)' },
                ].map((path) => {
                  const active = hoveredStream === path.id;
                  return (
                    <path
                      key={path.id}
                      d={path.d}
                      fill="none"
                      stroke={path.grad}
                      strokeWidth={active ? 5 : 2}
                      strokeOpacity={active ? 1 : 0.34}
                      strokeLinecap="round"
                    />
                  );
                })}

                <rect
                  x="335"
                  y="122"
                  width="154"
                  height="56"
                  rx="28"
                  fill="#0B0516"
                  stroke="#B28CFF"
                  strokeWidth="1.5"
                />
                <text
                  x="412"
                  y="155"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="14"
                  fontWeight="700"
                  fontFamily="Plus Jakarta Sans"
                >
                  ContractIQ
                </text>

                <line
                  x1="489"
                  y1="150"
                  x2="710"
                  y2="150"
                  stroke="url(#amberExit)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div className="merge-outcome-pill">
              <span className="outcome-kicker">UNIFIED OUTCOME</span>
              <strong>Safe, Signed &amp; Tracked Contract</strong>
            </div>
          </div>

          <div className="stream-detail-readout" aria-live="polite">
            <span className="stream-num">{activeStreamObj.num}</span>
            <strong>{activeStreamObj.label}:</strong>
            <span>{activeStreamObj.detail}</span>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2B: PINNED SCROLL-UP PIPELINE PHASES (HIDDEN UNTIL SCROLL)
         ==================================================================== */}
      <section ref={phasesSectionRef} className="scroll-phases-section">
        <div className="scroll-phases-sticky">
          <div className="container scroll-phases-inner">
            <div className="arch-head-center">
              <p className="tag-lavender">HOW EACH PHASE WORKS</p>
              <h2>
                Five sequential phases—built to finish cleanly, step by{' '}
                <em className="serif-accent">step.</em>
              </h2>
            </div>

            <div className="scroll-phases-deck-stage">
              <div className="deck-status-pill">
                <span>
                  {revealedCount === 0
                    ? 'Scroll down to stack phases 01 → 05'
                    : `Phase 0${revealedCount} of 0${PIPELINE_PHASES.length}`}
                </span>
              </div>

              <div className="scroll-phases-stack">
                {PIPELINE_PHASES.map((phase, idx) => {
                  const isRevealed = idx < revealedCount;
                  const depth = isRevealed ? Math.max(0, revealedCount - 1 - idx) : 0;
                  const isTopCard = idx === revealedCount - 1;
                  const translateY = !isRevealed ? 110 : -depth * 14;
                  const scale = !isRevealed ? 0.96 : 1 - depth * 0.035;

                  return (
                    <article
                      key={phase.num}
                      style={{
                        zIndex: idx + 1,
                        opacity: !isRevealed ? 0 : 1,
                        transform: `translateY(${translateY}px) scale(${scale})`,
                      }}
                      className={`phase-scroll-card ${isRevealed ? 'is-revealed' : ''} ${
                        isTopCard ? 'is-top-card' : isRevealed ? 'is-under-card' : ''
                      }`}
                    >
                      <div className="phase-card-left">
                        <span className="phase-big-num">{phase.num}</span>
                        <span className="phase-badge-pill">{phase.badge}</span>
                      </div>
                      <div className="phase-card-body">
                        <h3>{phase.title}</h3>
                        <p>{phase.whatWeDid}</p>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3 (MAIN): HORIZONTAL 5-LAYER CLM SYSTEM ARCHITECTURE PIPELINE
          Each block has a custom SVG architectural schematic + shared data bus
         ==================================================================== */}
      <section id="the-flow" className="horiz-clm-arch-section">
        <div className="arch-grid-texture" aria-hidden="true" />
        <div className="container arch-main-inner">
          <div className="arch-head-center">
            <p className="tag-lavender">5-LAYER CLM ARCHITECTURE</p>
            <h2>
              One horizontal pipeline from <em className="serif-accent">raw</em> file to live
              ledger.
            </h2>
          </div>

          {/* 5 HORIZONTAL ARCHITECTURE BLOCKS CONNECTED BY SVG BUS ARROWS */}
          <div className="horiz-pipeline-grid" role="tablist" aria-label="5-stage CLM architecture">
            {ARCH_STAGES.map((stage, idx) => {
              const isSelected = idx === activeStageIdx;
              return (
                <React.Fragment key={stage.id}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`arch-block-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setActiveStageIdx(idx)}
                  >
                    <div className="arch-block-top">
                      <span className="arch-block-num">{stage.num}</span>
                      <span className="arch-block-tag">{stage.tag}</span>
                    </div>

                    <div className="arch-figure-frame">
                      <StageSchematic id={stage.id} />
                    </div>

                    <h3>{stage.title}</h3>
                  </button>

                  {idx < ARCH_STAGES.length - 1 && (
                    <div className="arch-connector-arrow" aria-hidden="true">
                      <svg viewBox="0 0 28 24" width="28" height="24">
                        <line x1="0" y1="12" x2="20" y2="12" stroke="#B28CFF" strokeWidth="1.8" />
                        <polygon points="18,7 27,12 18,17" fill="#B28CFF" />
                      </svg>
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>

          {/* ORTHOGONAL SYSTEM BUS LINES CONNECTING ALL 5 BLOCKS DOWN TO SHARED RUNTIME */}
          <div className="arch-pcb-bus-wrap" aria-hidden="true">
            <svg viewBox="0 0 1120 44" className="arch-pcb-svg" preserveAspectRatio="none">
              <line x1="100" y1="0" x2="100" y2="24" stroke="rgba(196,181,253,0.32)" strokeWidth="1.25" />
              <line x1="330" y1="0" x2="330" y2="24" stroke="rgba(196,181,253,0.32)" strokeWidth="1.25" />
              <line x1="560" y1="0" x2="560" y2="44" stroke="rgba(233,227,255,0.55)" strokeWidth="1.4" />
              <line x1="790" y1="0" x2="790" y2="24" stroke="rgba(196,181,253,0.32)" strokeWidth="1.25" />
              <line x1="1020" y1="0" x2="1020" y2="24" stroke="rgba(196,181,253,0.32)" strokeWidth="1.25" />
              <line x1="100" y1="24" x2="1020" y2="24" stroke="rgba(196,181,253,0.32)" strokeWidth="1.25" />
              <rect x="556" y="20" width="8" height="8" rx="1.5" fill="#C4B5FD" />
            </svg>
          </div>

          <div className="arch-shared-bus-bar">
            <div className="bus-stage-readout">
              <span className="arch-block-num">{activeStageObj.num}</span>
              <strong>{activeStageObj.title}:</strong>
              <span>{activeStageObj.oneLiner}</span>
            </div>

            <div className="bus-action-cluster">
              <span className="bus-runtime-label">
                Engine: Playbook Rules + Multi-LLM Fallback
              </span>
              <button
                type="button"
                className="btn-white-pill"
                disabled={runningPipeline}
                onClick={() =>
                  samples[0] ? onLaunchSample(samples[0]) : onNavigate('workbench')
                }
              >
                <span>Run Live Pipeline</span>
                <ArrowUpRight size={15} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 4: WHY STRUCTURED CLM MATTERS (Vibrance Fan + Fluted Prism)
         ==================================================================== */}
      <section className="vibrance-prism-section">
        <div className="vibrance-fan-backdrop" aria-hidden="true">
          <svg viewBox="0 0 1200 620" className="vibrance-svg" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="fanGrad" x1="0%" y1="100%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#3B1A96" stopOpacity="0.6" />
                <stop offset="52%" stopColor="#7C3AED" stopOpacity="0.48" />
                <stop offset="82%" stopColor="#D83B9E" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#FF6A3D" stopOpacity="0.24" />
              </linearGradient>
            </defs>
            {Array.from({ length: 34 }).map((_, i) => {
              const angle = -28 + i * 2.1;
              return (
                <rect
                  key={i}
                  x="420"
                  y="-160"
                  width="12"
                  height="960"
                  rx="4"
                  fill="url(#fanGrad)"
                  opacity={0.14 + (i % 4) * 0.05}
                  transform={`rotate(${angle} 960 320)`}
                />
              );
            })}
          </svg>
        </div>
        <div className="fluted-prism-left" aria-hidden="true" />

        <div className="container prism-grid">
          <div className="prism-stat-col">
            <p className="tag-lavender">WHY STRUCTURED CLM MATTERS</p>
            <div className="prism-big-figure">0→5</div>
            <p className="prism-figure-caption">
              Five deterministic governance stages anchor every review to clause-level evidence, your
              company rules, and extracted contract deadlines—never ungrounded chat guesses.
            </p>
          </div>

          <div className="prism-pillars-col">
            <article className="editorial-pillar">
              <span className="pillar-num">01</span>
              <div>
                <h3>Not a generic AI chat box</h3>
                <p>
                  Chat wrappers hallucinate summaries and lose track of section numbers. ContractIQ
                  anchors every risk score and rewrite to exact contract text.
                </p>
              </div>
            </article>

            <article className="editorial-pillar">
              <span className="pillar-num">02</span>
              <div>
                <h3>Your rules stay consistent</h3>
                <p>
                  Define liability floors, payment timing, and notice windows once—and apply them
                  uniformly across every agreement.
                </p>
              </div>
            </article>

            <article className="editorial-pillar">
              <span className="pillar-num">03</span>
              <div>
                <h3>Built-in resilient analysis</h3>
                <p>
                  Combines multi-model AI synthesis with a deterministic legal rule engine so every
                  review completes reliably without configuration.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 5: FULL-BLEED 50/50 DARKENED PLUM / OBSIDIAN-ORANGE SPLIT
         ==================================================================== */}
      <section className="split-contrast-chapter">
        <div className="split-pane-violet">
          <p className="split-kicker">ORIGINAL TRAP</p>
          <h2>What vendors slip in.</h2>
          <div className="split-selector-pills">
            {SPLIT_CASES.map((item) => (
              <button
                key={item.id}
                type="button"
                className={activeSplitId === item.id ? 'is-selected' : ''}
                onClick={() => setActiveSplitId(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <blockquote className="split-quote">“{activeSplit.before}”</blockquote>
        </div>

        <div className="split-pane-orange">
          <div className="split-orange-glow" aria-hidden="true" />
          <div className="split-orange-content">
            <span className="split-metric-tag">{activeSplit.metric}</span>
            <h2>What ContractIQ rewrites.</h2>
            <blockquote className="split-quote">“{activeSplit.after}”</blockquote>
            <div className="split-check-line">
              <Check size={16} />
              <span>Ready to accept in one click inside the Workspace</span>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 6: UNIFIED FLUID BLACK-PURPLE-ORANGE FINALE
         ==================================================================== */}
      <section className="finale-dotwave-section">
        <StudioAuraCanvas variant="fluid-silk" />
        <div className="film-grain-layer" aria-hidden="true" />
        <div className="finale-dotwave-scrim" aria-hidden="true" />

        <div className="container finale-content">
          <p className="tag-lavender">CONTRACT LIFECYCLE GOVERNANCE</p>
          <h2 className="horizon-title">
            Start with any contract.<br />
            Finish with <em className="serif-accent">zero</em> blind spots.
          </h2>
          <div className="horizon-actions">
            <button
              type="button"
              className="btn-white-pill"
              onClick={() => onNavigate('workbench')}
            >
              <span>Open Workspace</span>
              <ArrowUpRight size={17} />
            </button>
            <button
              type="button"
              className="btn-glass-pill"
              onClick={() => onNavigate('repository')}
            >
              <FileText size={15} />
              <span>View Contracts Vault</span>
            </button>
          </div>
        </div>
      </section>

      <footer className="minimal-footer">
        <div className="container minimal-footer-inner">
          <BrandMark size={24} />
          <div className="footer-nav-links">
            <button type="button" onClick={() => onNavigate('workbench')}>
              Workspace
            </button>
            <button type="button" onClick={() => onNavigate('repository')}>
              Contracts
            </button>
            <button type="button" onClick={() => onNavigate('obligations')}>
              Deadlines
            </button>
            <button type="button" onClick={() => onNavigate('migration')}>
              Migration
            </button>
            {onReplayPortal && (
              <button type="button" onClick={onReplayPortal}>
                Wormhole Intro
              </button>
            )}
          </div>
        </div>
      </footer>
    </main>
  );
};

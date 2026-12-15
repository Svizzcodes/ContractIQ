import React, { useMemo, useRef, useEffect, useState } from 'react';
import { Network, X } from 'lucide-react';
import type { ContractRecord, PlaybookConfig } from '../types/clm';

interface KnowledgeGraphModalProps {
  open: boolean;
  onClose: () => void;
  playbook: PlaybookConfig | null;
  activeContract: ContractRecord | null;
}

interface GraphNode {
  id: string;
  label: string;
  sub: string;
  kind: 'root' | 'core' | 'custom' | 'clause';
  severity?: string;
  x: number;
  y: number;
  detail: string;
}

interface GraphEdge {
  from: string;
  to: string;
  accent: 'purple' | 'orange' | 'green' | 'muted';
}

export const KnowledgeGraphModal: React.FC<KnowledgeGraphModalProps> = ({
  open,
  onClose,
  playbook,
  activeContract,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState<string>('root');

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setSelectedId('root');
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  const { nodes, edges } = useMemo(() => {
    const list: GraphNode[] = [];
    const links: GraphEdge[] = [];

    const CX = 430;
    const CY = 260;

    list.push({
      id: 'root',
      label: 'Company Knowledge Base',
      sub: playbook?.name || 'Corporate Playbook',
      kind: 'root',
      x: CX,
      y: CY,
      detail: `Central policy memory linking ${5 + (playbook?.customRules?.length || 0)} legal rules directly to live contract clause checks.`,
    });

    const coreRules = [
      {
        id: 'core-liab',
        label: `Min ${playbook?.minLiabilityMonths ?? 12}-Mo Liability`,
        sub: 'Core Policy',
        detail: `Requires mutual liability cap >= ${playbook?.minLiabilityMonths ?? 12} months and forbids uncapped client exposure.`,
        matchCat: 'Limitation of Liability',
      },
      {
        id: 'core-renew',
        label: `Max ${playbook?.maxRenewalNoticeDays ?? 30}d Notice`,
        sub: 'Core Policy',
        detail: `Blocks silent auto-renewals and caps advance non-renewal notice at ${playbook?.maxRenewalNoticeDays ?? 30} days.`,
        matchCat: 'Auto-Renewal & Term',
      },
      {
        id: 'core-pay',
        label: `Net-${playbook?.minPaymentNetDays ?? 30} Terms`,
        sub: 'Core Policy',
        detail: `Enforces minimum Net-${playbook?.minPaymentNetDays ?? 30} payment timing and cure period before suspension.`,
        matchCat: 'Payment & Invoicing',
      },
      {
        id: 'core-sec',
        label: `Max ${playbook?.maxBreachNotificationHours ?? 24}h Breach`,
        sub: 'Core Policy',
        detail: `Enforces <= ${playbook?.maxBreachNotificationHours ?? 24}h incident notice and blocks AI training on client data.`,
        matchCat: 'Data Privacy & Security',
      },
      {
        id: 'core-law',
        label: `${playbook?.preferredGoverningLaw || 'Delaware'} Law`,
        sub: 'Core Policy',
        detail: `Checks venue parity and flags non-standard governing law or one-sided indemnities.`,
        matchCat: 'Governing Law & Remedies',
      },
    ];

    const customRules = (playbook?.customRules || []).map((r) => ({
      id: r.id,
      label: r.title.length > 24 ? `${r.title.slice(0, 22)}...` : r.title,
      sub: `${r.riskLevel} Custom Rule`,
      detail: `Triggers on keywords [${r.keywords.join(', ')}] -> ${r.requirement}`,
      enabled: r.enabled,
      fullTitle: r.title,
    }));

    const ring1 = [
      ...coreRules.map((c) => ({ ...c, kind: 'core' as const })),
      ...customRules.map((c) => ({ ...c, kind: 'custom' as const })),
    ];

    ring1.forEach((item, idx) => {
      const angle = (idx / Math.max(1, ring1.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = 205;
      const ry = 148;
      const nx = CX + Math.cos(angle) * rx;
      const ny = CY + Math.sin(angle) * ry;

      list.push({
        id: item.id,
        label: item.label,
        sub: item.sub,
        kind: item.kind,
        x: nx,
        y: ny,
        detail: item.detail,
      });

      links.push({
        from: 'root',
        to: item.id,
        accent: item.kind === 'custom' ? 'orange' : 'purple',
      });
    });

    // Outer Ring: Matched Clauses from Active Contract
    const flaggedClauses = (activeContract?.clauses || [])
      .filter((c) => c.redlineStatus !== 'not_needed')
      .slice(0, 6);

    flaggedClauses.forEach((cl, idx) => {
      const angle = (idx / Math.max(1, flaggedClauses.length)) * Math.PI * 2 - Math.PI / 3;
      const nx = CX + Math.cos(angle) * 355;
      const ny = CY + Math.sin(angle) * 212;

      const nodeId = `cl-${cl.id}`;
      list.push({
        id: nodeId,
        label: `Sec ${cl.sectionNumber}: ${cl.heading.slice(0, 18)}`,
        sub: cl.redlineStatus === 'accepted' ? 'Fixed' : cl.riskLevel,
        kind: 'clause',
        severity: cl.redlineStatus === 'accepted' ? 'ok' : cl.riskLevel,
        x: nx,
        y: ny,
        detail: `${cl.issueSummary} (${cl.rationale})`,
      });

      // Connect clause to matching core or custom rule node
      const customMatch = customRules.find((cr) => cl.ruleViolated === cr.fullTitle);
      const coreMatch = coreRules.find((cr) => cr.matchCat === cl.category);
      const parentId = customMatch?.id || coreMatch?.id || 'core-liab';

      links.push({
        from: parentId,
        to: nodeId,
        accent: cl.redlineStatus === 'accepted' ? 'green' : 'orange',
      });
    });

    return { nodes: list, edges: links };
  }, [playbook, activeContract]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];

  return (
    <dialog
      ref={dialogRef}
      className="ciq-dialog ciq-graph-dialog"
      aria-labelledby="kg-dialog-title"
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
    >
      <div className="ciq-dialog-shell">
        <div className="ciq-dialog-header">
          <div>
            <p className="eyebrow-tag">VISUAL POLICY MEMORY</p>
            <h1 id="kg-dialog-title">Company Knowledge Graph</h1>
          </div>
          <button
            type="button"
            className="btn-icon-close"
            onClick={onClose}
            aria-label="Close knowledge graph"
          >
            <X size={18} />
          </button>
        </div>

        <div className="kg-legend-bar">
          <span><i className="kg-dot dot-root" /> Playbook Core</span>
          <span><i className="kg-dot dot-core" /> Policy Rules</span>
          <span><i className="kg-dot dot-custom" /> Custom Rules</span>
          <span><i className="kg-dot dot-clause" /> Active Contract Flags</span>
          <span><i className="kg-dot dot-fixed" /> Fixed Clauses</span>
        </div>

        <div className="kg-canvas-wrap">
          <svg viewBox="0 0 860 520" className="kg-svg" role="img" aria-label="Knowledge graph visualization">
            <defs>
              <radialGradient id="kgGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(124, 58, 237, 0.25)" />
                <stop offset="100%" stopColor="rgba(9, 4, 17, 0)" />
              </radialGradient>
            </defs>

            <rect width="860" height="520" fill="url(#kgGlow)" rx="14" />

            {/* EDGES */}
            {edges.map((edge, i) => {
              const a = nodes.find((n) => n.id === edge.from);
              const b = nodes.find((n) => n.id === edge.to);
              if (!a || !b) return null;
              const stroke =
                edge.accent === 'green'
                  ? 'rgba(74, 222, 128, 0.55)'
                  : edge.accent === 'orange'
                    ? 'rgba(249, 115, 22, 0.58)'
                    : 'rgba(178, 140, 255, 0.45)';
              return (
                <line
                  key={`${edge.from}-${edge.to}-${i}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={stroke}
                  strokeWidth={selectedId === a.id || selectedId === b.id ? 2.4 : 1.3}
                  strokeDasharray={edge.accent === 'green' ? undefined : '4 3'}
                />
              );
            })}

            {/* NODES */}
            {nodes.map((node) => {
              const isSelected = selectedId === node.id;
              const fill =
                node.kind === 'root'
                  ? '#5B2CD6'
                  : node.kind === 'custom'
                    ? '#2A124C'
                    : node.kind === 'clause'
                      ? node.severity === 'ok'
                        ? '#112E22'
                        : '#2E1128'
                      : '#160B2E';
              const stroke =
                node.kind === 'root'
                  ? '#E9E3FF'
                  : node.kind === 'custom'
                    ? '#F97316'
                    : node.kind === 'clause'
                      ? node.severity === 'ok'
                        ? '#4ADE80'
                        : '#FB7185'
                      : '#A78BFA';
              const r = node.kind === 'root' ? 40 : node.kind === 'clause' ? 24 : 28;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="kg-node-group"
                  onClick={() => setSelectedId(node.id)}
                  style={{ cursor: 'pointer' }}
                >
                  {isSelected && (
                    <circle r={r + 6} fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeOpacity="0.65" />
                  )}
                  <circle r={r} fill={fill} stroke={stroke} strokeWidth={isSelected ? 2.2 : 1.4} />
                  {node.kind === 'root' && (
                    <Network x={-8} y={-22} width={16} height={16} color="#EFEBF8" />
                  )}
                  <rect
                    x={-68}
                    y={r + 5}
                    width="136"
                    height="26"
                    rx="6"
                    fill="rgba(9, 4, 17, 0.88)"
                    stroke={isSelected ? '#C4B5FD' : 'rgba(178,140,255,0.22)'}
                    strokeWidth="1"
                  />
                  <text
                    x="0"
                    y={r + 17}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="9.5"
                    fontWeight="600"
                    fontFamily="Plus Jakarta Sans"
                  >
                    {node.label}
                  </text>
                  <text
                    x="0"
                    y={r + 27}
                    textAnchor="middle"
                    fill="#C4B5FD"
                    fontSize="7.5"
                    fontFamily="JetBrains Mono"
                  >
                    {node.sub}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="kg-detail-bar" aria-live="polite">
          <div>
            <strong>{selectedNode?.label}</strong>
            <span className="kg-detail-sub">{selectedNode?.sub}</span>
          </div>
          <p>{selectedNode?.detail}</p>
        </div>
      </div>
    </dialog>
  );
};

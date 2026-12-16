import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Search, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { ContractRecord, PlaybookConfig } from '../types/clm';

interface KnowledgeGraphModalProps {
  open: boolean;
  onClose: () => void;
  playbook: PlaybookConfig | null;
  activeContract: ContractRecord | null;
}

type NodeType = 'root' | 'rule' | 'custom' | 'keyword' | 'clause' | 'deadline';

interface GraphNode {
  id: string;
  label: string;
  type: NodeType;
  sub: string;
  detail: string;
  statusTone?: 'critical' | 'high' | 'medium' | 'ok' | 'neutral';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  predicate: 'GOVERNS' | 'WATCHES' | 'FLAGS' | 'REMEDIATED' | 'SCHEDULES';
}

const NODE_COLORS: Record<NodeType, { fill: string; stroke: string; glow: string }> = {
  root: { fill: '#5B2CD6', stroke: '#F3EFFD', glow: 'rgba(139, 92, 246, 0.45)' },
  rule: { fill: '#1B1038', stroke: '#A78BFA', glow: 'rgba(167, 139, 250, 0.28)' },
  custom: { fill: '#2B1447', stroke: '#F97316', glow: 'rgba(249, 115, 22, 0.34)' },
  keyword: { fill: '#121933', stroke: '#38BDF8', glow: 'rgba(56, 189, 248, 0.25)' },
  clause: { fill: '#2F1028', stroke: '#FB7185', glow: 'rgba(251, 113, 133, 0.34)' },
  deadline: { fill: '#1E1A10', stroke: '#FBBF24', glow: 'rgba(251, 191, 36, 0.28)' },
};

export const KnowledgeGraphModal: React.FC<KnowledgeGraphModalProps> = ({
  open,
  onClose,
  playbook,
  activeContract,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedId, setSelectedId] = useState<string>('root');
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<'ALL' | 'rule' | 'keyword' | 'clause'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setSelectedId('root');
      setZoom(1);
    } else if (!open && d.open) {
      d.close();
    }
  }, [open]);

  const { nodes, edges } = useMemo(() => {
    const W = 1100;
    const H = 640;
    const CX = W / 2;
    const CY = H / 2;

    const rawNodes: GraphNode[] = [];
    const rawEdges: GraphEdge[] = [];
    const nodeIds = new Set<string>();

    const addNode = (n: Omit<GraphNode, 'vx' | 'vy'>) => {
      if (nodeIds.has(n.id)) return;
      nodeIds.add(n.id);
      rawNodes.push({ ...n, vx: 0, vy: 0 });
    };

    const addEdge = (
      source: string,
      target: string,
      predicate: GraphEdge['predicate']
    ) => {
      if (!nodeIds.has(source) || !nodeIds.has(target)) return;
      const id = `${source}->${target}`;
      if (rawEdges.some((e) => e.id === id)) return;
      rawEdges.push({ id, source, target, predicate });
    };

    // 1. Center Ontology Root
    addNode({
      id: 'root',
      label: 'Playbook Brain',
      sub: playbook?.name || 'Legal Playbook v4.2',
      type: 'root',
      detail: `Central contract intelligence graph linking core rules, keyword detectors, contract risk clauses, and scheduled obligations.`,
      x: CX,
      y: CY,
      radius: 26,
    });

    // 2. Core Policy Rules + Trigger Keywords
    const coreSpecs = [
      {
        id: 'rule-liab',
        label: `Liability >= ${playbook?.minLiabilityMonths ?? 12}m`,
        sub: 'Core Policy',
        cat: 'Limitation of Liability',
        keywords: ['unlimited', 'capped at', 'aggregate liability'],
        detail: `Requires mutual cap >= ${playbook?.minLiabilityMonths ?? 12} months of fees.`,
      },
      {
        id: 'rule-indem',
        label: 'Mutual Indemnity',
        sub: 'Core Policy',
        cat: 'Indemnification',
        keywords: ['indemnify', 'without limitation'],
        detail: `Requires mutual Vendor IP & security indemnity alongside Customer obligations.`,
      },
      {
        id: 'rule-renew',
        label: `Notice <= ${playbook?.maxRenewalNoticeDays ?? 30}d`,
        sub: 'Core Policy',
        cat: 'Auto-Renewal & Term',
        keywords: ['automatically renew', '90 days prior'],
        detail: `Blocks evergreen traps and enforces <= ${playbook?.maxRenewalNoticeDays ?? 30}-day renewal notice.`,
      },
      {
        id: 'rule-pay',
        label: `Pay Net-${playbook?.minPaymentNetDays ?? 30}`,
        sub: 'Core Policy',
        cat: 'Payment & Invoicing',
        keywords: ['net 15', 'suspend immediately'],
        detail: `Minimum Net-${playbook?.minPaymentNetDays ?? 30} invoice terms with 30-day cure period.`,
      },
      {
        id: 'rule-sec',
        label: `Breach <= ${playbook?.maxBreachNotificationHours ?? 24}h`,
        sub: 'Core Policy',
        cat: 'Data Privacy & Security',
        keywords: ['security breach', 'ml training'],
        detail: `Requires <= ${playbook?.maxBreachNotificationHours ?? 24}h breach alert and GDPR safeguards.`,
      },
      {
        id: 'rule-law',
        label: `${playbook?.preferredGoverningLaw || 'Delaware'} Law`,
        sub: 'Core Policy',
        cat: 'Governing Law & Remedies',
        keywords: ['governing law'],
        detail: `Preferred jurisdiction: ${playbook?.preferredGoverningLaw || 'Delaware'}.`,
      },
    ];

    coreSpecs.forEach((spec, idx) => {
      const a = (idx / coreSpecs.length) * Math.PI * 2 - Math.PI / 2;
      const rx = 175;
      const ry = 135;
      addNode({
        id: spec.id,
        label: spec.label,
        sub: spec.sub,
        type: 'rule',
        detail: spec.detail,
        x: CX + Math.cos(a) * rx,
        y: CY + Math.sin(a) * ry,
        radius: 17,
      });
      addEdge('root', spec.id, 'GOVERNS');

      spec.keywords.forEach((kw, kIdx) => {
        const kwId = `kw-${kw.replace(/[^a-z0-9]/g, '-')}`;
        const spread = a + (kIdx - 0.5) * 0.28;
        addNode({
          id: kwId,
          label: `"${kw}"`,
          sub: 'Trigger Concept',
          type: 'keyword',
          detail: `Semantic/regex trigger monitored across uploaded contracts for ${spec.label}.`,
          x: CX + Math.cos(spread) * 305,
          y: CY + Math.sin(spread) * 215,
          radius: 12,
        });
        addEdge(spec.id, kwId, 'WATCHES');
      });
    });

    // 3. Custom Knowledge Rules from Knowledge Base
    const customRules = playbook?.customRules || [];
    customRules.forEach((cr, idx) => {
      const a = ((idx + 0.5) / Math.max(1, customRules.length)) * Math.PI * 2 + 0.4;
      addNode({
        id: cr.id,
        label: cr.title.length > 22 ? `${cr.title.slice(0, 20)}..` : cr.title,
        sub: `${cr.riskLevel} Knowledge Rule`,
        type: 'custom',
        detail: `${cr.requirement} (Triggers: ${cr.keywords.join(', ')})`,
        x: CX + Math.cos(a) * 230,
        y: CY + Math.sin(a) * 170,
        radius: 16,
      });
      addEdge('root', cr.id, 'GOVERNS');

      const firstKw = cr.keywords[0];
      if (firstKw) {
        const kwId = `kw-${firstKw.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        addNode({
          id: kwId,
          label: `"${firstKw.slice(0, 18)}"`,
          sub: 'Custom Trigger',
          type: 'keyword',
          detail: `Custom rule keyword monitored by "${cr.title}".`,
          x: CX + Math.cos(a) * 345,
          y: CY + Math.sin(a) * 235,
          radius: 11,
        });
        addEdge(cr.id, kwId, 'WATCHES');
      }
    });

    // 4. Active Contract Flagged Clauses & Resulting Deadlines
    const flagged = (activeContract?.clauses || [])
      .filter((c) => c.redlineStatus !== 'not_needed')
      .slice(0, 6);

    flagged.forEach((cl, idx) => {
      const a = (idx / Math.max(1, flagged.length)) * Math.PI * 2 - 0.35;
      const clId = `cl-${cl.id}`;
      const isFixed = cl.redlineStatus === 'accepted';
      addNode({
        id: clId,
        label: `§${cl.sectionNumber} ${cl.heading.slice(0, 16)}`,
        sub: isFixed ? 'Fixed Clause' : `${cl.riskLevel} Risk`,
        type: 'clause',
        statusTone: isFixed
          ? 'ok'
          : cl.riskLevel === 'Critical'
            ? 'critical'
            : 'high',
        detail: `${cl.issueSummary} → ${cl.rationale}`,
        x: CX + Math.cos(a) * 440,
        y: CY + Math.sin(a) * 250,
        radius: 15,
      });

      const customHit = customRules.find((cr) => cl.ruleViolated === cr.title);
      const coreHit = coreSpecs.find((cs) => cs.cat === cl.category);
      const targetParent = customHit?.id || coreHit?.id || 'rule-liab';
      addEdge(targetParent, clId, isFixed ? 'REMEDIATED' : 'FLAGS');

      // Cross-link to matching keyword node if present
      const kwSource = customHit
        ? `kw-${(customHit.keywords[0] || '').toLowerCase().replace(/[^a-z0-9]/g, '-')}`
        : coreHit
          ? `kw-${coreHit.keywords[0].replace(/[^a-z0-9]/g, '-')}`
          : '';
      if (kwSource && nodeIds.has(kwSource)) {
        addEdge(kwSource, clId, isFixed ? 'REMEDIATED' : 'FLAGS');
      }
    });

    // Link Renewal Deadline Node if obligations exist
    const topOb = activeContract?.obligations?.[0];
    if (topOb) {
      const obNodeId = `ob-${topOb.id}`;
      addNode({
        id: obNodeId,
        label: `Due ${topOb.dueDate}`,
        sub: topOb.category,
        type: 'deadline',
        detail: `${topOb.title} — ${topOb.description}`,
        x: CX + 455,
        y: CY + 125,
        radius: 15,
      });
      const srcClauseId = flagged.find((c) => c.sectionNumber === topOb.sourceClause)?.id;
      addEdge(srcClauseId ? `cl-${srcClauseId}` : 'rule-renew', obNodeId, 'SCHEDULES');
    }

    // 5. Run deterministic force-directed relaxation so labels/nodes never overlap
    for (let iter = 0; iter < 130; iter++) {
      // Repulsion between every pair
      for (let i = 0; i < rawNodes.length; i++) {
        for (let j = i + 1; j < rawNodes.length; j++) {
          const n1 = rawNodes[i];
          const n2 = rawNodes[j];
          const dx = n2.x - n1.x || 0.5;
          const dy = n2.y - n1.y || 0.5;
          const dist = Math.hypot(dx, dy) || 1;
          const minDist = 115; // keeps labels completely separated!
          if (dist < minDist) {
            const force = ((minDist - dist) / minDist) * 2.4;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            if (n1.id !== 'root') {
              n1.vx -= fx;
              n1.vy -= fy;
            }
            if (n2.id !== 'root') {
              n2.vx += fx;
              n2.vy += fy;
            }
          }
        }
      }

      // Spring attraction along edges
      for (const e of rawEdges) {
        const a = rawNodes.find((n) => n.id === e.source);
        const b = rawNodes.find((n) => n.id === e.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ideal = e.predicate === 'GOVERNS' ? 165 : e.predicate === 'WATCHES' ? 135 : 155;
        const force = (dist - ideal) * 0.015;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (a.id !== 'root') {
          a.vx += fx;
          a.vy += fy;
        }
        if (b.id !== 'root') {
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      // Apply velocities + enforce hierarchical outer ring separation + boundary clamp
      for (const n of rawNodes) {
        if (n.id === 'root') {
          n.x = CX;
          n.y = CY;
          continue;
        }
        n.vx *= 0.72;
        n.vy *= 0.72;
        let nx = n.x + n.vx;
        let ny = n.y + n.vy;

        const minR =
          n.type === 'rule' || n.type === 'custom'
            ? 140
            : n.type === 'keyword'
              ? 235
              : 270;
        const distFromRoot = Math.hypot(nx - CX, ny - CY) || 1;
        if (distFromRoot < minR) {
          nx = CX + ((nx - CX) / distFromRoot) * minR;
          ny = CY + ((ny - CY) / distFromRoot) * minR;
        }

        n.x = Math.max(92, Math.min(W - 92, nx));
        n.y = Math.max(54, Math.min(H - 64, ny));
      }
    }

    return { nodes: rawNodes, edges: rawEdges };
  }, [playbook, activeContract]);

  const activeFocusId = hoveredId || selectedId;

  const connectedToFocus = useMemo(() => {
    const set = new Set<string>([activeFocusId]);
    edges.forEach((e) => {
      if (e.source === activeFocusId) set.add(e.target);
      if (e.target === activeFocusId) set.add(e.source);
    });
    return set;
  }, [activeFocusId, edges]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];
  const relatedEdges = edges.filter(
    (e) => e.source === selectedNode?.id || e.target === selectedNode?.id
  );

  const nodePassesFilter = (n: GraphNode) => {
    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      if (!n.label.toLowerCase().includes(q) && !n.sub.toLowerCase().includes(q)) return false;
    }
    if (filterType === 'ALL') return true;
    if (n.id === 'root') return true;
    if (filterType === 'rule') return n.type === 'rule' || n.type === 'custom';
    if (filterType === 'keyword') return n.type === 'keyword';
    if (filterType === 'clause') return n.type === 'clause' || n.type === 'deadline';
    return true;
  };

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
            <p className="eyebrow-tag">INTERACTIVE POLICY &amp; CLAUSE ONTOLOGY</p>
            <h1 id="kg-dialog-title">ContractIQ Knowledge Graph</h1>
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

        {/* GRAPH TOOLBAR: FILTER, SEARCH & ZOOM */}
        <div className="kg-toolbar">
          <div className="ledger-filter-tabs">
            {(
              [
                { id: 'ALL', label: `Full Graph (${nodes.length})` },
                { id: 'rule', label: 'Rules' },
                { id: 'keyword', label: 'Trigger Concepts' },
                { id: 'clause', label: 'Flags & Deadlines' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                className={filterType === f.id ? 'is-active' : ''}
                onClick={() => setFilterType(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="kg-tools-right">
            <label className="kg-search-box">
              <Search size={13} />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Find node..."
                aria-label="Find graph node"
              />
            </label>
            <button
              type="button"
              className="btn-wb-subtle"
              aria-label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.15).toFixed(2)))}
            >
              <ZoomOut size={14} />
            </button>
            <button
              type="button"
              className="btn-wb-subtle"
              aria-label="Zoom in"
              onClick={() => setZoom((z) => Math.min(1.45, +(z + 0.15).toFixed(2)))}
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              className="btn-wb-subtle"
              aria-label="Reset view"
              onClick={() => {
                setZoom(1);
                setFilterType('ALL');
                setSearchTerm('');
                setSelectedId('root');
              }}
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        <div className="kg-legend-bar">
          <span><i className="kg-dot dot-root" /> Playbook Root</span>
          <span><i className="kg-dot dot-core" /> Policy Rules</span>
          <span><i className="kg-dot dot-custom" /> Custom Rules</span>
          <span><i className="kg-dot dot-kw" /> Trigger Concepts</span>
          <span><i className="kg-dot dot-clause" /> Flagged Clauses</span>
          <span><i className="kg-dot dot-deadline" /> Scheduled Deadline</span>
        </div>

        <div className="kg-canvas-wrap">
          <svg
            viewBox="0 0 1100 640"
            className="kg-svg"
            role="img"
            aria-label="Interactive ContractIQ Knowledge Graph"
          >
            <defs>
              <pattern id="kgDotGrid" width="28" height="28" patternUnits="userSpaceOnUse">
                <circle cx="14" cy="14" r="1" fill="rgba(196, 181, 253, 0.13)" />
              </pattern>
              <marker
                id="arrowPurple"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(196, 181, 253, 0.72)" />
              </marker>
              <marker
                id="arrowOrange"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(251, 146, 60, 0.8)" />
              </marker>
              <marker
                id="arrowGreen"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="rgba(74, 222, 128, 0.8)" />
              </marker>
            </defs>

            <rect width="1100" height="640" fill="#06020d" />
            <rect width="1100" height="640" fill="url(#kgDotGrid)" />

            <g transform={`translate(550 320) scale(${zoom}) translate(-550 -320)`}>
              {/* CURVED GRAPH EDGES + PREDICATES */}
              {edges.map((edge) => {
                const a = nodes.find((n) => n.id === edge.source);
                const b = nodes.find((n) => n.id === edge.target);
                if (!a || !b) return null;
                if (!nodePassesFilter(a) || !nodePassesFilter(b)) return null;

                const isHighlighted =
                  edge.source === activeFocusId || edge.target === activeFocusId;
                const mx = (a.x + b.x) / 2;
                const my = (a.y + b.y) / 2 - 14;

                // Stop path slightly before node radius so arrowhead sits crisp
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const dist = Math.hypot(dx, dy) || 1;
                const endX = b.x - (dx / dist) * (b.radius + 4);
                const endY = b.y - (dy / dist) * (b.radius + 4);

                const isWarn = edge.predicate === 'FLAGS';
                const isOk = edge.predicate === 'REMEDIATED';
                const stroke = isOk
                  ? 'rgba(74, 222, 128, 0.72)'
                  : isWarn
                    ? 'rgba(251, 146, 60, 0.72)'
                    : 'rgba(178, 140, 255, 0.5)';
                const marker = isOk
                  ? 'url(#arrowGreen)'
                  : isWarn
                    ? 'url(#arrowOrange)'
                    : 'url(#arrowPurple)';

                return (
                  <g
                    key={edge.id}
                    opacity={isHighlighted ? 0.98 : 0.24}
                    style={{ transition: 'opacity 0.2s ease' }}
                  >
                    <path
                      d={`M ${a.x} ${a.y} Q ${mx} ${my} ${endX} ${endY}`}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isHighlighted ? 2.1 : 1.15}
                      markerEnd={marker}
                    />
                    {isHighlighted && (
                      <text
                        x={mx}
                        y={my - 2}
                        textAnchor="middle"
                        fill="#E9E3FF"
                        fontSize="7.5"
                        fontFamily="JetBrains Mono"
                      >
                        {edge.predicate}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* GRAPH NODES */}
              {nodes.map((node) => {
                if (!nodePassesFilter(node)) return null;
                const palette = NODE_COLORS[node.type];
                const isFixed = node.statusTone === 'ok';
                const fill = isFixed ? '#102C20' : palette.fill;
                const stroke = isFixed ? '#4ADE80' : palette.stroke;
                const isSelected = selectedId === node.id;
                const isDimmed = !connectedToFocus.has(node.id);

                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x}, ${node.y})`}
                    opacity={isDimmed ? 0.28 : 1}
                    style={{ cursor: 'pointer', transition: 'opacity 0.2s ease' }}
                    onClick={() => setSelectedId(node.id)}
                    onMouseEnter={() => setHoveredId(node.id)}
                    onMouseLeave={() => setHoveredId(null)}
                  >
                    {(isSelected || node.id === activeFocusId) && (
                      <circle r={node.radius + 7} fill={palette.glow} />
                    )}
                    <circle
                      r={node.radius}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.5 : 1.6}
                    />
                    <circle r={Math.max(3, node.radius * 0.28)} fill={stroke} opacity={0.9} />

                    <text
                      x="0"
                      y={node.radius + 14}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize={node.type === 'root' ? '11.5' : '10'}
                      fontWeight={node.type === 'root' || isSelected ? '700' : '600'}
                      fontFamily="Plus Jakarta Sans"
                      paintOrder="stroke"
                      stroke="#06020d"
                      strokeWidth="3.5"
                    >
                      {node.label}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        <div className="kg-detail-bar" aria-live="polite">
          <div className="kg-detail-top">
            <div>
              <strong>{selectedNode?.label}</strong>
              <span className="kg-detail-sub">{selectedNode?.sub}</span>
            </div>
            <span className="kg-edge-count">{relatedEdges.length} graph connection(s)</span>
          </div>
          <p>{selectedNode?.detail}</p>
        </div>
      </div>
    </dialog>
  );
};

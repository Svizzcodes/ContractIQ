import { jsPDF } from 'jspdf';
import type { ContractRecord } from '../types/clm';

const PAGE_W = 210; // A4 mm
const PAGE_H = 297;
const MARGIN = 16;
const CONTENT_W = PAGE_W - MARGIN * 2;

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/**
 * Pure deep royal-purple -> obsidian-indigo gradient backdrop (zero pink/rose hues)
 * with a clean purple-to-lilac-white accent bar at the top edge.
 */
function paintPurplePageBackdrop(doc: jsPDF) {
  const steps = 64;
  const bandH = PAGE_H / steps + 0.3;

  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    let r: number;
    let g: number;
    let b: number;
    if (t < 0.4) {
      const k = t / 0.4;
      r = lerp(49, 30, k);
      g = lerp(22, 12, k);
      b = lerp(110, 74, k);
    } else {
      const k = (t - 0.4) / 0.6;
      r = lerp(30, 14, k);
      g = lerp(12, 6, k);
      b = lerp(74, 34, k);
    }
    doc.setFillColor(r, g, b);
    doc.rect(0, i * bandH, PAGE_W, bandH + 0.5, 'F');
  }

  // Crisp top purple -> soft lilac-white gradient bar
  const topStripSteps = 32;
  const stripW = PAGE_W / topStripSteps;
  for (let i = 0; i < topStripSteps; i++) {
    const t = i / (topStripSteps - 1);
    doc.setFillColor(lerp(109, 245, t), lerp(40, 243, t), lerp(217, 255, t));
    doc.rect(i * stripW, 0, stripW + 0.4, 3, 'F');
  }

  doc.setDrawColor(124, 92, 214);
  doc.setLineWidth(0.25);
  doc.rect(8, 8, PAGE_W - 16, PAGE_H - 16);
}

/**
 * Renders the exact ContractIQ dual-arc mark from BrandMark.tsx using Path2D onto
 * an offscreen high-DPI canvas and embeds it crisply in the PDF.
 */
function createBrandLogoPngDataUrl(): string | null {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 192;
    canvas.height = 192;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(3, 3); // 64x64 SVG space -> 192x192 crisp PNG
    ctx.fillStyle = '#EFEBF8';
    const arcTop = new Path2D('M22 4H38C38 22.7777 22.7777 38 4 38V22C13.9411 22 22 13.9411 22 4Z');
    const arcBot = new Path2D('M42 60H26C26 41.2223 41.2223 26 60 26V42C50.0589 42 42 50.0589 42 60Z');
    ctx.fill(arcTop);
    ctx.fill(arcBot);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

function drawGradientPill(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  leftRgb: [number, number, number],
  rightRgb: [number, number, number]
) {
  const segs = 20;
  const sw = w / segs;
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    doc.setFillColor(
      lerp(leftRgb[0], rightRgb[0], t),
      lerp(leftRgb[1], rightRgb[1], t),
      lerp(leftRgb[2], rightRgb[2], t)
    );
    doc.rect(x + i * sw, y, sw + 0.25, h, 'F');
  }
}

export function exportContractPdf(contract: ContractRecord) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const residualScore = contract.residualRiskScore ?? contract.overallRiskScore;
  const riskyClauses = contract.clauses.filter((c) => c.redlineStatus !== 'not_needed');
  const acceptedCount = riskyClauses.filter((c) => c.redlineStatus === 'accepted').length;
  const logoPng = createBrandLogoPngDataUrl();

  paintPurplePageBackdrop(doc);

  let y = 17;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_H - 18) {
      doc.addPage();
      paintPurplePageBackdrop(doc);
      y = 18;
    }
  };

  // HEADER: Exact ContractIQ Dual-Arc Logo + Brief Badge
  if (logoPng) {
    doc.addImage(logoPng, 'PNG', MARGIN, y - 6.2, 8.5, 8.5);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text('ContractIQ', MARGIN + (logoPng ? 11 : 0), y - 0.5);

  drawGradientPill(doc, PAGE_W - MARGIN - 54, y - 5.5, 54, 6.5, [124, 58, 237], [233, 213, 255]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(20, 8, 48);
  doc.text('30-SEC ACTION BRIEF', PAGE_W - MARGIN - 27, y - 1.1, { align: 'center' });

  y += 9;

  // CONTRACT TITLE & KEY META
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(255, 255, 255);
  for (const line of doc.splitTextToSize(contract.title, CONTENT_W) as string[]) {
    doc.text(line, MARGIN, y);
    y += 7;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(221, 214, 254);
  doc.text(
    `${contract.docType}  ·  ${contract.parties.counterparty}  ·  Expires ${contract.dates.expirationDate}  ·  Status: ${contract.execution.stage}`,
    MARGIN,
    y
  );
  y += 7;

  // 4 CONCISE KPI BOXES + COMPLIANCE GAUGE
  const totalClauses = Math.max(1, contract.clauses.length);
  const safeClauses = contract.clauses.filter(
    (c) => c.redlineStatus === 'not_needed' || c.redlineStatus === 'accepted'
  ).length;
  const compliancePct = Math.round((safeClauses / totalClauses) * 100);
  const riskReductionPct =
    contract.overallRiskScore > 0
      ? Math.max(0, Math.round(((contract.overallRiskScore - residualScore) / contract.overallRiskScore) * 100))
      : 0;

  const boxW = (CONTENT_W - 9) / 4;
  const nextOb = contract.obligations[0]?.dueDate || contract.dates.expirationDate;
  const metrics = [
    {
      label: 'RISK REDUCTION',
      val: `${contract.overallRiskScore} -> ${residualScore}`,
      sub: riskReductionPct > 0 ? `-${riskReductionPct}% lower risk` : 'Playbook scored',
    },
    {
      label: 'CLAUSE SAFETY',
      val: `${compliancePct}% Safe`,
      sub: `${acceptedCount} of ${riskyClauses.length} traps fixed`,
    },
    {
      label: 'DEAL VALUE',
      val: contract.estimatedValue > 0 ? `$${contract.estimatedValue.toLocaleString()}` : 'NDA',
      sub: `${contract.docType} agreement`,
    },
    {
      label: 'NEXT DEADLINE',
      val: nextOb,
      sub: `${contract.obligations.length} dates tracked`,
    },
  ];

  metrics.forEach((m, i) => {
    const bx = MARGIN + i * (boxW + 3);
    drawGradientPill(doc, bx, y, boxW, 21, [64, 28, 128], [41, 16, 86]);
    doc.setDrawColor(167, 139, 250);
    doc.setLineWidth(0.25);
    doc.rect(bx, y, boxW, 21);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(216, 198, 255);
    doc.text(m.label, bx + 3.2, y + 5.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(m.val, bx + 3.2, y + 12.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(196, 181, 253);
    doc.text(m.sub, bx + 3.2, y + 17.5);
  });
  y += 25;

  // VISUAL COMPLIANCE PROGRESS BAR ELEMENT
  doc.setFillColor(29, 13, 62);
  doc.setDrawColor(109, 40, 217);
  doc.roundedRect(MARGIN, y, CONTENT_W, 11, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(233, 227, 255);
  doc.text(`OVERALL COMPLIANCE HEALTH: ${compliancePct}% (${safeClauses}/${totalClauses} CLAUSES SAFE)`, MARGIN + 4, y + 4.8);

  const trackX = MARGIN + 4;
  const trackY = y + 7;
  const trackW = CONTENT_W - 8;
  doc.setFillColor(17, 7, 36);
  doc.roundedRect(trackX, trackY, trackW, 2.2, 1, 1, 'F');
  const fillW = Math.max(4, (trackW * compliancePct) / 100);
  drawGradientPill(doc, trackX, trackY, fillW, 2.2, [124, 58, 237], [167, 243, 208]);
  y += 16;

  // QUICK HIGHLIGHTS: WHAT NEEDS ACTION / WHAT WAS FIXED
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('Key Highlights & Required Actions', MARGIN, y);
  y += 5;

  if (riskyClauses.length === 0) {
    doc.setFillColor(29, 13, 62);
    doc.setDrawColor(139, 92, 246);
    doc.roundedRect(MARGIN, y, CONTENT_W, 12, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(245, 243, 255);
    doc.text('All clauses align with your company rules. Ready to finalize.', MARGIN + 4, y + 7.5);
    y += 16;
  } else {
    for (const clause of riskyClauses) {
      const actionTag =
        clause.redlineStatus === 'accepted'
          ? 'FIXED'
          : clause.redlineStatus === 'rejected'
            ? 'KEPT ORIGINAL'
            : 'ACTION NEEDED';
      const summaryLine = `${clause.issueSummary}  ->  ${clause.rationale}`;
      const wrapped = doc.splitTextToSize(summaryLine, CONTENT_W - 10) as string[];
      const cardH = 10 + wrapped.length * 4;
      ensureSpace(cardH + 3);

      doc.setFillColor(29, 13, 62);
      doc.setDrawColor(clause.redlineStatus === 'accepted' ? 167 : 139, 139, 250);
      doc.roundedRect(MARGIN, y, CONTENT_W, cardH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(255, 255, 255);
      doc.text(`Sec ${clause.sectionNumber} · ${clause.heading}`, MARGIN + 4, y + 5.3);

      doc.setFontSize(7.2);
      doc.setTextColor(
        clause.redlineStatus === 'accepted' ? 167 : 253,
        clause.redlineStatus === 'accepted' ? 243 : 224,
        clause.redlineStatus === 'accepted' ? 208 : 138
      );
      doc.text(`${actionTag} · ${clause.riskLevel.toUpperCase()}`, PAGE_W - MARGIN - 4, y + 5.3, {
        align: 'right',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(233, 227, 255);
      let lineY = y + 9.6;
      for (const l of wrapped) {
        doc.text(l, MARGIN + 4, lineY);
        lineY += 4;
      }
      y += cardH + 2.8;
    }
    y += 4;
  }

  // ACTIONABLE DEADLINES CHECKLIST (CONCISE 1-LINERS)
  if (contract.obligations.length > 0) {
    ensureSpace(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text('Deadlines & Owner Checklist', MARGIN, y);
    y += 5;

    for (const ob of contract.obligations) {
      ensureSpace(11);
      doc.setFillColor(35, 16, 74);
      doc.setDrawColor(124, 58, 237);
      doc.roundedRect(MARGIN, y, CONTENT_W, 8.8, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(`${ob.dueDate}  ·  ${ob.title}`, MARGIN + 3.5, y + 5.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.6);
      doc.setTextColor(216, 198, 255);
      doc.text(`${ob.owner} · ${ob.status.toUpperCase()}`, PAGE_W - MARGIN - 3.5, y + 5.6, {
        align: 'right',
      });
      y += 10.5;
    }
    y += 4;
  }

  // SIGN-OFF STAMP
  ensureSpace(18);
  const signer = contract.execution.signers[0];
  doc.setFillColor(44, 18, 92);
  doc.setDrawColor(167, 139, 250);
  doc.roundedRect(MARGIN, y, CONTENT_W, 13, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `Verification: ${signer?.signerName || 'Authorized Reviewer'} · Stage: ${contract.execution.stage}`,
    MARGIN + 4,
    y + 5.5
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(216, 198, 255);
  doc.text(
    `Document Hash: ${contract.sha256Prefix}  ·  Governing Law: ${contract.governingLaw}`,
    MARGIN + 4,
    y + 10.2
  );

  // PAGE NUMBERS FOOTER
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(216, 198, 255);
    doc.text(
      `ContractIQ Action Brief  ·  ${contract.sha256Prefix}  ·  Page ${p} of ${pageCount}`,
      PAGE_W / 2,
      PAGE_H - 10,
      { align: 'center' }
    );
  }

  const safeSlug = contract.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  doc.save(`${safeSlug || contract.id}-contractiq-brief.pdf`);
}

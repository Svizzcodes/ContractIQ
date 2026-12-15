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
 * Paints a smooth purple-to-deep-indigo background with a soft purple-to-white
 * luminous top accent gradient and crisp white margin frame on the active page.
 */
function paintPurplePageBackdrop(doc: jsPDF) {
  const steps = 64;
  const bandH = PAGE_H / steps + 0.3;

  // Deep violet-purple top -> royal purple mid -> obsidian plum bottom
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    let r: number;
    let g: number;
    let b: number;
    if (t < 0.35) {
      const k = t / 0.35;
      r = lerp(66, 40, k);
      g = lerp(24, 14, k);
      b = lerp(128, 86, k);
    } else {
      const k = (t - 0.35) / 0.65;
      r = lerp(40, 16, k);
      g = lerp(14, 6, k);
      b = lerp(86, 34, k);
    }
    doc.setFillColor(r, g, b);
    doc.rect(0, i * bandH, PAGE_W, bandH + 0.5, 'F');
  }

  // Subtle top purple -> soft lilac-white gradient bar for crisp editorial accent
  const topStripSteps = 32;
  const stripW = PAGE_W / topStripSteps;
  for (let i = 0; i < topStripSteps; i++) {
    const t = i / (topStripSteps - 1);
    const r = lerp(124, 244, t);
    const g = lerp(58, 238, t);
    const b = lerp(237, 255, t);
    doc.setFillColor(r, g, b);
    doc.rect(i * stripW, 0, stripW + 0.4, 3.2, 'F');
  }

  // Soft translucent lilac-purple frame hairline
  doc.setDrawColor(139, 92, 246);
  doc.setLineWidth(0.25);
  doc.rect(8, 8, PAGE_W - 16, PAGE_H - 16);
}

function drawBrandBadge(doc: jsPDF, x: number, y: number) {
  // White dual-arc geometric emblem inspired by ContractIQ logo
  doc.setFillColor(246, 243, 254);
  doc.roundedRect(x, y, 8.5, 8.5, 2, 2, 'F');
  doc.setFillColor(56, 22, 112);
  doc.circle(x + 1.8, y + 1.8, 1.35, 'F');
  doc.circle(x + 6.7, y + 6.7, 1.35, 'F');
  doc.setFillColor(139, 92, 246);
  doc.roundedRect(x + 2.7, y + 2.7, 3.1, 3.1, 0.9, 0.9, 'F');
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

function addWrappedText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const lines = doc.splitTextToSize(text, maxWidth) as string[];
  for (const line of lines) {
    doc.text(line, x, y);
    y += lineHeight;
  }
  return y;
}

export function exportContractPdf(contract: ContractRecord) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const residualScore = contract.residualRiskScore ?? contract.overallRiskScore;
  const riskyClauses = contract.clauses.filter((c) => c.redlineStatus !== 'not_needed');
  const acceptedCount = riskyClauses.filter((c) => c.redlineStatus === 'accepted').length;

  paintPurplePageBackdrop(doc);

  let y = 17;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > PAGE_H - 18) {
      doc.addPage();
      paintPurplePageBackdrop(doc);
      y = 18;
    }
  };

  // HEADER: ContractIQ lockup & gradient dossier pill
  drawBrandBadge(doc, MARGIN, y - 5.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('ContractIQ', MARGIN + 11.5, y);

  drawGradientPill(doc, PAGE_W - MARGIN - 54, y - 5.2, 54, 6.5, [139, 92, 246], [233, 213, 255]);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(22, 8, 48);
  doc.text('GOVERNANCE DOSSIER', PAGE_W - MARGIN - 27, y - 0.8, { align: 'center' });

  y += 9;

  // CONTRACT TITLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(255, 255, 255);
  y = addWrappedText(doc, contract.title, MARGIN, y, CONTENT_W, 7.2);
  y += 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(224, 214, 255);
  doc.text(
    `${contract.docType}  |  Counterparty: ${contract.parties.counterparty}  |  Stage: ${contract.execution.stage}`,
    MARGIN,
    y
  );
  y += 7;

  // 4-METRIC PURPLE GRADIENT SUMMARY STRIP
  const boxW = (CONTENT_W - 9) / 4;
  const metrics = [
    { label: 'RISK SCORE', val: `${contract.overallRiskScore} -> ${residualScore}/100` },
    { label: 'FIXES APPLIED', val: `${acceptedCount} of ${riskyClauses.length}` },
    {
      label: 'CONTRACT VALUE',
      val: contract.estimatedValue > 0 ? `$${contract.estimatedValue.toLocaleString()}` : 'Non-Monetary',
    },
    { label: 'DEADLINES', val: `${contract.obligations.length} Tracked` },
  ];

  metrics.forEach((m, i) => {
    const bx = MARGIN + i * (boxW + 3);
    drawGradientPill(doc, bx, y, boxW, 18, [74, 29, 150], [49, 17, 102]);
    doc.setDrawColor(167, 139, 250);
    doc.setLineWidth(0.25);
    doc.rect(bx, y, boxW, 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(216, 180, 254);
    doc.text(m.label, bx + 3.5, y + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(m.val, bx + 3.5, y + 13.5);
  });
  y += 25;

  // EXECUTIVE SUMMARY & METADATA CARD
  const summaryLines = doc.splitTextToSize(contract.executiveSummary, CONTENT_W - 10) as string[];
  const cardH = 22 + summaryLines.length * 4.5;
  doc.setFillColor(34, 14, 72);
  doc.setDrawColor(139, 92, 246);
  doc.roundedRect(MARGIN, y, CONTENT_W, cardH, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(233, 213, 255);
  doc.text('EXECUTIVE SUMMARY & METADATA', MARGIN + 5, y + 6.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(210, 198, 248);
  doc.text(
    `Effective: ${contract.dates.effectiveDate}   |   Expires: ${contract.dates.expirationDate}   |   Law: ${contract.governingLaw}   |   SHA-256: ${contract.sha256Prefix}`,
    MARGIN + 5,
    y + 12.2
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(255, 255, 255);
  addWrappedText(doc, contract.executiveSummary, MARGIN + 5, y + 18.2, CONTENT_W - 10, 4.5);
  y += cardH + 8;

  // GOVERNANCE & SIGNATORIES SECTION
  ensureSpace(34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(255, 255, 255);
  doc.text('Governance Sign-Off & Execution Ledger', MARGIN, y);
  y += 5;

  for (const signer of contract.execution.signers) {
    ensureSpace(11);
    doc.setFillColor(46, 20, 96);
    doc.rect(MARGIN, y, CONTENT_W, 8.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(255, 255, 255);
    doc.text(`${signer.party} (${signer.signerName})`, MARGIN + 3.5, y + 5.6);

    doc.setTextColor(signer.signed ? 167 : 253, signer.signed ? 243 : 224, signer.signed ? 208 : 71);
    doc.text(
      signer.signed && signer.signedAt
        ? `SIGNED (${new Date(signer.signedAt).toLocaleDateString()})`
        : 'PENDING SIGNATURE',
      PAGE_W - MARGIN - 3.5,
      y + 5.6,
      { align: 'right' }
    );
    y += 10.2;
  }
  y += 4;

  // SCHEDULED DEADLINES & OBLIGATIONS
  if (contract.obligations.length > 0) {
    ensureSpace(30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text('Scheduled Renewal & Compliance Deadlines', MARGIN, y);
    y += 5;

    for (const ob of contract.obligations) {
      const descLines = doc.splitTextToSize(ob.description, CONTENT_W - 10) as string[];
      const rowH = 12 + descLines.length * 4;
      ensureSpace(rowH + 3);

      doc.setFillColor(38, 16, 80);
      doc.setDrawColor(124, 58, 237);
      doc.roundedRect(MARGIN, y, CONTENT_W, rowH, 1.8, 1.8, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(255, 255, 255);
      doc.text(`${ob.dueDate}  ·  ${ob.title}`, MARGIN + 4, y + 5.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(221, 214, 254);
      doc.text(`${ob.category.toUpperCase()} · ${ob.status.toUpperCase()}`, PAGE_W - MARGIN - 4, y + 5.5, {
        align: 'right',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(232, 224, 255);
      addWrappedText(doc, ob.description, MARGIN + 4, y + 10.5, CONTENT_W - 8, 4);
      y += rowH + 3;
    }
    y += 4;
  }

  // CLAUSE-BY-CLAUSE REVIEW & FINAL AGREED WORDING
  ensureSpace(24);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(255, 255, 255);
  doc.text('Clean Clauses & Applied Risk Remediations', MARGIN, y);
  y += 6;

  for (const clause of contract.clauses) {
    const finalBody =
      clause.redlineStatus === 'accepted' ? clause.proposedText : clause.originalText;
    const finalLines = doc.splitTextToSize(finalBody, CONTENT_W - 10) as string[];
    const reasonLines =
      clause.redlineStatus !== 'not_needed'
        ? (doc.splitTextToSize(`Resolution Note: ${clause.rationale}`, CONTENT_W - 10) as string[])
        : [];
    const blockH = 14 + reasonLines.length * 3.8 + finalLines.length * 4.2;

    ensureSpace(Math.min(blockH + 6, PAGE_H - 40));

    doc.setFillColor(30, 12, 64);
    doc.setDrawColor(139, 92, 246);
    doc.roundedRect(MARGIN, y, CONTENT_W, blockH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(`${clause.sectionNumber}. ${clause.heading}`, MARGIN + 4.5, y + 6);

    const badgeText =
      clause.redlineStatus === 'accepted'
        ? 'FIX APPLIED'
        : clause.redlineStatus === 'rejected'
          ? 'KEPT ORIGINAL'
          : clause.redlineStatus === 'pending'
            ? 'NEEDS REVIEW'
            : 'COMPLIANT';
    doc.setFontSize(7.5);
    doc.setTextColor(233, 213, 255);
    doc.text(`${badgeText} · ${clause.riskLevel.toUpperCase()}`, PAGE_W - MARGIN - 4.5, y + 6, {
      align: 'right',
    });

    let innerY = y + 11.2;
    if (reasonLines.length > 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(8);
      doc.setTextColor(216, 180, 254);
      for (const line of reasonLines) {
        doc.text(line, MARGIN + 4.5, innerY);
        innerY += 3.8;
      }
      innerY += 1;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(255, 255, 255);
    for (const line of finalLines) {
      if (innerY > PAGE_H - 18) {
        doc.addPage();
        paintPurplePageBackdrop(doc);
        innerY = 18;
      }
      doc.text(line, MARGIN + 4.5, innerY);
      innerY += 4.2;
    }

    y += blockH + 4;
  }

  // PAGE NUMBERS FOOTER ON ALL PAGES
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(216, 198, 255);
    doc.text(
      `ContractIQ Executive Governance PDF  ·  ${contract.sha256Prefix}  ·  Page ${p} of ${pageCount}`,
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
  doc.save(`${safeSlug || contract.id}-contractiq-dossier.pdf`);
}

import { jsPDF } from 'jspdf';
import type { ContractRecord } from '../types/clm';

const PAGE_W = 210; // A4 mm
const PAGE_H = 297;
const MARGIN = 22;
const CONTENT_W = PAGE_W - MARGIN * 2;

function lerp(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

/**
 * Clean pure-white editorial page framed by a thick royal-purple border band
 * and subtle lilac inner rule, preserving generous negative space.
 */
function paintPurpleFramedPage(doc: jsPDF) {
  // Pure white sheet
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, PAGE_W, PAGE_H, 'F');

  // Bold royal purple perimeter border (gradient top/bottom accents + solid side frame)
  doc.setDrawColor(91, 44, 214); // #5B2CD6
  doc.setLineWidth(5.5);
  doc.rect(2.75, 2.75, PAGE_W - 5.5, PAGE_H - 5.5);

  // Top & bottom subtle purple-to-lilac accent strips just inside outer border
  const segs = 36;
  const segW = (PAGE_W - 11) / segs;
  for (let i = 0; i < segs; i++) {
    const t = i / (segs - 1);
    doc.setFillColor(lerp(91, 167, t), lerp(44, 139, t), lerp(214, 250, t));
    doc.rect(5.5 + i * segW, 5.5, segW + 0.3, 1.4, 'F');
    doc.rect(5.5 + i * segW, PAGE_H - 6.9, segW + 0.3, 1.4, 'F');
  }

  // Crisp delicate lilac inner hairline frame for editorial margin breathing room
  doc.setDrawColor(221, 214, 254); // #DDD6FE
  doc.setLineWidth(0.35);
  doc.rect(12, 12, PAGE_W - 24, PAGE_H - 24);
}

/**
 * Renders the exact ContractIQ dual-arc mark in royal purple onto a crisp high-DPI PNG.
 */
function createBrandLogoPngDataUrl(): string | null {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(4, 4); // 64x64 SVG space -> 256x256 PNG
    ctx.fillStyle = '#5B2CD6';
    const arcTop = new Path2D('M22 4H38C38 22.7777 22.7777 38 4 38V22C13.9411 22 22 13.9411 22 4Z');
    const arcBot = new Path2D('M42 60H26C26 41.2223 41.2223 26 60 26V42C50.0589 42 42 50.0589 42 60Z');
    ctx.fill(arcTop);
    ctx.fill(arcBot);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function exportContractPdf(contract: ContractRecord) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
  const residualScore = contract.residualRiskScore ?? contract.overallRiskScore;
  const riskyClauses = contract.clauses.filter((c) => c.redlineStatus !== 'not_needed');
  const acceptedCount = riskyClauses.filter((c) => c.redlineStatus === 'accepted').length;
  const totalClauses = Math.max(1, contract.clauses.length);
  const safeClauses = contract.clauses.filter(
    (c) => c.redlineStatus === 'not_needed' || c.redlineStatus === 'accepted'
  ).length;
  const compliancePct = Math.round((safeClauses / totalClauses) * 100);
  const logoPng = createBrandLogoPngDataUrl();

  paintPurpleFramedPage(doc);

  let y = 26;

  // 1. LARGE CENTERED CONTRACTIQ LOGO & LOCKUP
  const logoSize = 13.5;
  const wordWidth = 38;
  const lockupStartX = PAGE_W / 2 - (logoSize + 4 + wordWidth) / 2;

  if (logoPng) {
    doc.addImage(logoPng, 'PNG', lockupStartX, y - 9.5, logoSize, logoSize);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(17, 10, 36); // deep black-plum ink
  doc.text('ContractIQ', lockupStartX + (logoPng ? logoSize + 4 : 8), y - 0.5);

  y += 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(91, 44, 214);
  doc.text('EXECUTIVE GOVERNANCE BRIEF', PAGE_W / 2, y, { align: 'center' });

  // Soft centered purple rule
  y += 5;
  doc.setDrawColor(221, 214, 254);
  doc.setLineWidth(0.5);
  doc.line(PAGE_W / 2 - 28, y, PAGE_W / 2 + 28, y);

  y += 11;

  // 2. AGREEMENT TITLE & CLEAN METADATA (AIRY NEGATIVE SPACE)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(17, 10, 36);
  for (const line of doc.splitTextToSize(contract.title, CONTENT_W) as string[]) {
    doc.text(line, PAGE_W / 2, y, { align: 'center' });
    y += 7;
  }

  y += 1;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(88, 76, 118);
  doc.text(
    `${contract.parties.counterparty}  ·  ${contract.docType}  ·  Expires ${contract.dates.expirationDate}`,
    PAGE_W / 2,
    y,
    { align: 'center' }
  );

  y += 12;

  // 3. CLEAN WHITE & PURPLE-BORDERED 4 KPI CARDS (NO BLACK BOXES)
  const boxW = (CONTENT_W - 9) / 4;
  const nextOb = contract.obligations[0]?.dueDate || contract.dates.expirationDate;
  const kpis = [
    { label: 'RISK SCORE', val: `${contract.overallRiskScore} -> ${residualScore}` },
    { label: 'CLAUSE SAFETY', val: `${compliancePct}%` },
    {
      label: 'CONTRACT VALUE',
      val: contract.estimatedValue > 0 ? `$${contract.estimatedValue.toLocaleString()}` : 'NDA',
    },
    { label: 'NEXT DEADLINE', val: nextOb },
  ];

  kpis.forEach((k, i) => {
    const bx = MARGIN + i * (boxW + 3);
    doc.setFillColor(248, 246, 255); // airy soft lilac-white
    doc.setDrawColor(167, 139, 250);
    doc.setLineWidth(0.35);
    doc.roundedRect(bx, y, boxW, 19, 2.2, 2.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(91, 44, 214);
    doc.text(k.label, bx + boxW / 2, y + 6.5, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(17, 10, 36);
    doc.text(k.val, bx + boxW / 2, y + 14, { align: 'center' });
  });

  y += 28;

  // 4. TOP PRIORITY HIGHLIGHTS ONLY (CAPPED AT 4 CRISP BULLETS FOR 20-SECOND READ)
  const topRisks = [...riskyClauses]
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 4);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(17, 10, 36);
  doc.text('Key Actions & Fixes', MARGIN, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(91, 44, 214);
  doc.text(`${acceptedCount} of ${riskyClauses.length} traps resolved`, PAGE_W - MARGIN, y, {
    align: 'right',
  });

  y += 4;
  doc.setDrawColor(233, 227, 255);
  doc.setLineWidth(0.35);
  doc.line(MARGIN, y, PAGE_W - MARGIN, y);
  y += 8;

  if (topRisks.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(55, 48, 82);
    doc.text('No high-risk policy deviations detected. Agreement is clear to finalize.', MARGIN, y);
    y += 12;
  } else {
    for (const cl of topRisks) {
      const statusText =
        cl.redlineStatus === 'accepted'
          ? 'FIXED'
          : cl.redlineStatus === 'rejected'
            ? 'KEPT'
            : 'REVIEW';

      // Purple dot bullet
      doc.setFillColor(91, 44, 214);
      doc.circle(MARGIN + 2, y - 1.2, 1.3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(17, 10, 36);
      doc.text(`Sec ${cl.sectionNumber} · ${cl.heading}`, MARGIN + 6.5, y);

      doc.setFontSize(7.5);
      doc.setTextColor(cl.redlineStatus === 'accepted' ? 22 : 91, cl.redlineStatus === 'accepted' ? 128 : 44, cl.redlineStatus === 'accepted' ? 68 : 214);
      doc.text(statusText, PAGE_W - MARGIN, y, { align: 'right' });

      y += 4.8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(68, 58, 96);
      const shortLine = cl.redlineStatus === 'accepted' ? cl.rationale : cl.issueSummary;
      const lines = doc.splitTextToSize(shortLine, CONTENT_W - 8) as string[];
      for (const l of lines.slice(0, 2)) {
        doc.text(l, MARGIN + 6.5, y);
        y += 4.4;
      }
      y += 5.5; // generous breathing space
    }
  }

  y += 6;

  // 5. TOP 3 NEAREST DEADLINES (CLEAN AIRY ROWS)
  const topDeadlines = contract.obligations.slice(0, 3);
  if (topDeadlines.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(17, 10, 36);
    doc.text('Key Upcoming Deadlines', MARGIN, y);

    y += 4;
    doc.setDrawColor(233, 227, 255);
    doc.line(MARGIN, y, PAGE_W - MARGIN, y);
    y += 8;

    for (const ob of topDeadlines) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(91, 44, 214);
      doc.text(ob.dueDate, MARGIN, y);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(17, 10, 36);
      const cleanTitle = ob.title.length > 64 ? `${ob.title.slice(0, 62)}..` : ob.title;
      doc.text(cleanTitle, MARGIN + 25, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(100, 88, 132);
      doc.text(ob.owner, PAGE_W - MARGIN, y, { align: 'right' });

      y += 8.5;
    }
  }

  // 6. CLEAN MINIMAL VERIFICATION FOOTER ANCHORED NEAR BOTTOM BORDER
  const signer = contract.execution.signers[0];
  const footerY = PAGE_H - 25;
  doc.setDrawColor(221, 214, 254);
  doc.line(MARGIN, footerY - 5, PAGE_W - MARGIN, footerY - 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(17, 10, 36);
  doc.text(
    `Status: ${contract.execution.stage}  ·  Reviewer: ${signer?.signerName || 'Authorized Reviewer'}`,
    MARGIN,
    footerY
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(105, 92, 138);
  doc.text(
    `Law: ${contract.governingLaw}  ·  SHA-256: ${contract.sha256Prefix}`,
    PAGE_W - MARGIN,
    footerY,
    { align: 'right' }
  );

  const safeSlug = contract.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  doc.save(`${safeSlug || contract.id}-contractiq-brief.pdf`);
}

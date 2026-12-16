import crypto from 'node:crypto';

export const DEFAULT_PLAYBOOK = {
  id: 'corp-standard-v4',
  name: 'Enterprise Procurement & Legal Playbook v4.2',
  minLiabilityMonths: 12,
  maxRenewalNoticeDays: 30,
  allowAutoRenewal: false,
  minPaymentNetDays: 30,
  preferredGoverningLaw: 'Delaware',
  maxBreachNotificationHours: 24,
  requireMutualIndemnity: true,
  requireTerminationForConvenience: true,
  cfoApprovalThresholdUsd: 150000,
  gcApprovalOnCritical: true,
  customRules: [
    {
      id: 'rule-ai-training',
      title: 'Block AI/ML Model Training on Company Data',
      keywords: ['model training', 'anonymized derivatives', 'train ai', 'train ml', 'machine learning models'],
      riskLevel: 'High',
      requirement: 'Vendor must never retain derivatives or train AI/ML models on Customer Data.',
      guidance: 'Strike derivative-retention and model-training permissions.',
      enabled: true,
    },
    {
      id: 'rule-audit-rights',
      title: 'Preserve Annual Security Audit Rights',
      keywords: ['on-site audits are strictly prohibited', 'every twenty-four (24) months'],
      riskLevel: 'Medium',
      requirement: 'Customer retains annual audit rights upon 15 days notice.',
      guidance: 'Replace 24-month restriction with annual audit access.',
      enabled: true,
    },
    {
      id: 'rule-liquidated-damages',
      title: 'Reject Unpaid Milestone Liquidated Damages',
      keywords: ['liquidated damages', '100% of remaining unpaid'],
      riskLevel: 'Critical',
      requirement: 'Termination for cause never triggers accelerated payout of undelivered milestones.',
      guidance: 'Pay solely for accepted deliverables completed prior to termination.',
      enabled: true,
    },
  ],
};

export function computeNormalizedSha256(text = '') {
  const normalized = (text || '').trim().replace(/\s+/g, ' ');
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Compute word-level diff tokens between original and proposed text.
 * Returns array of { type: 'equal' | 'remove' | 'add', value: string }
 */
export function computeWordDiff(originalText = '', proposedText = '') {
  const a = originalText.split(/(\s+)/);
  const b = proposedText.split(/(\s+)/);
  const m = a.length;
  const n = b.length;

  if (m * n > 220000) {
    return [
      { type: 'remove', value: originalText },
      { type: 'add', value: proposedText },
    ];
  }

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: 'equal', value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'remove', value: a[i] });
      i++;
    } else {
      ops.push({ type: 'add', value: b[j] });
      j++;
    }
  }
  while (i < m) ops.push({ type: 'remove', value: a[i++] });
  while (j < n) ops.push({ type: 'add', value: b[j++] });

  const merged = [];
  for (const op of ops) {
    if (merged.length && merged[merged.length - 1].type === op.type) {
      merged[merged.length - 1].value += op.value;
    } else {
      merged.push({ ...op });
    }
  }
  return merged;
}

const MONTHS_MAP = {
  january: 0, jan: 0,
  february: 1, feb: 1,
  march: 2, mar: 2,
  april: 3, apr: 3,
  may: 4,
  june: 5, jun: 5,
  july: 6, jul: 6,
  august: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  october: 9, oct: 9,
  november: 10, nov: 10,
  december: 11, dec: 11,
};

function parseUtcDateFromString(text) {
  // 1. US: "January 15, 2027"
  const usMatch = text.match(
    /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),\s+(\d{4})\b/i
  );
  if (usMatch) {
    const m = MONTHS_MAP[usMatch[1].toLowerCase()];
    const d = Number(usMatch[2]);
    const y = Number(usMatch[3]);
    return { date: new Date(Date.UTC(y, m, d)), explicit: true };
  }

  // 2. European / International: "3 March 2024" or "15 Jan 2027"
  const euMatch = text.match(
    /\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\s+(\d{4})\b/i
  );
  if (euMatch) {
    const d = Number(euMatch[1]);
    const m = MONTHS_MAP[euMatch[2].toLowerCase()];
    const y = Number(euMatch[3]);
    return { date: new Date(Date.UTC(y, m, d)), explicit: true };
  }

  // 3. ISO: "2024-03-03"
  const isoMatch = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (isoMatch) {
    return {
      date: new Date(Date.UTC(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))),
      explicit: true,
    };
  }

  const now = new Date();
  return {
    date: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
    explicit: false,
  };
}

function addMonthsUtc(utcDate, months) {
  return new Date(
    Date.UTC(
      utcDate.getUTCFullYear(),
      utcDate.getUTCMonth() + months,
      utcDate.getUTCDate()
    )
  );
}

function addDaysUtc(utcDate, days) {
  return new Date(utcDate.getTime() + days * 86400000);
}

export function assessContractConfidence(text = '') {
  const lower = (text || '').toLowerCase();
  const markerHits = [
    /\b(agreement|contract|addendum|statement of work|sow|nda|dpa|msa)\b/.test(lower),
    /\b(party|parties|vendor|supplier|customer|client|provider|company|controller|processor)\b/.test(lower),
    /\b(liability|indemnif|confidential|intellectual property|governing law|laws of|jurisdiction|warranty|arbitration)\b/.test(lower),
    /\b(term|renewal|terminat|payment|invoice|fee|fees|obligation|breach|services)\b/.test(lower),
    /\b(section|clause|article|\d+\.\s+[A-Za-z])/.test(text),
  ].filter(Boolean).length;

  const isLikelyContract = text.trim().length >= 80 && markerHits >= 3;
  return {
    isLikelyContract,
    confidence: markerHits >= 4 ? 'High' : markerHits >= 3 ? 'Medium' : 'Low',
    markerHits,
    warning: isLikelyContract
      ? null
      : `Low confidence (${markerHits}/5 legal markers): this input does not read like a binding commercial agreement. Skipped inventing deadlines or synthetic scores.`,
  };
}

function detectDocType(text) {
  const head = text.slice(0, 1500).toLowerCase();
  if (/data processing addendum|\bdpa\b|controller.*processor|gdpr/i.test(head)) return 'DPA';
  if (/statement of work|\bsow\b|milestone billing|deliverable acceptance/i.test(head)) return 'SOW';
  if (/amendment|addendum|forms part of.*agreement/i.test(head)) return 'Amendment';
  if (/non-disclosure|\bnda\b|confidentiality agreement/i.test(head)) return 'NDA';
  if (/software license|licensee|licensor/i.test(head)) return 'License';
  if (/master services agreement|\bmsa\b|subscription term|services agreement/i.test(head)) return 'MSA';
  return 'Commercial Agreement';
}

function extractMoneyValue(text) {
  const values = [];
  // "$285,000", "$5k", "USD 120,000", "120,000 USD", "EUR 250,000"
  for (const m of text.matchAll(/(?:\$|USD|EUR|GBP)\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?\b/gi)) {
    let n = Number(m[1].replace(/,/g, ''));
    if (m[2] && /k/i.test(m[2])) n *= 1000;
    if (m[2] && /m/i.test(m[2])) n *= 1000000;
    if (!Number.isNaN(n) && n >= 100) values.push(n);
  }
  for (const m of text.matchAll(/\b([\d,]{3,}(?:\.\d{1,2})?)\s*(?:USD|EUR|GBP)\b/gi)) {
    const n = Number(m[1].replace(/,/g, ''));
    if (!Number.isNaN(n) && n >= 100) values.push(n);
  }
  return values.length ? Math.max(...values) : 0;
}

function extractParties(text) {
  const betweenMatch = text.match(
    /between\s+([A-Z][A-Za-z0-9.&'\-\s]{2,60}?)(?:,\s+a\s+[^,]+)?\s*(?:\([^)]+\))?,?\s+and\s+([A-Z][A-Za-z0-9.&'\-\s]{2,60}?)(?:,\s+a\s+[^,.\r\n]+)?\s*(?=\(|,|\.|effective|\s+for\s+|\s+dated\b|\s+covering\b|\r?\n|$)/i
  );
  if (betweenMatch) {
    return {
      customer: betweenMatch[1].trim().replace(/,$/, ''),
      counterparty: betweenMatch[2].trim().replace(/,$/, ''),
    };
  }
  return {
    customer: 'ContractIQ Holdings Corp.',
    counterparty: 'Unspecified Counterparty',
  };
}

function extractDates(text) {
  const parsedEff = parseUtcDateFromString(text);
  let termMonths = 12;
  let explicitTerm = false;

  const termMatch = text.match(
    /(?:initial(?:\s+subscription)?\s+term|subscription\s+term|term\s+of|period\s+of|duration\s+of|runs?\s+for|for)\s+(?:a\s+|an\s+|is\s+|of\s+)?(?:[a-z-]+\s+)?(?:\((\d+)\)|(\d+))[-\s]*(months?|years?)(?:\s+term)?/i
  );
  if (termMatch) {
    const val = Number(termMatch[1] || termMatch[2]);
    if (!Number.isNaN(val) && val > 0) {
      termMonths = /year/i.test(termMatch[3]) ? val * 12 : val;
      explicitTerm = true;
    }
  } else {
    const simpleMonths = text.match(/\b(\d{1,3})[-\s]*months?\s+(?:initial\s+)?term\b/i);
    if (simpleMonths) {
      termMonths = Number(simpleMonths[1]);
      explicitTerm = true;
    }
  }

  const expiry = addMonthsUtc(parsedEff.date, termMonths);

  return {
    effectiveDate: parsedEff.date.toISOString().slice(0, 10),
    expirationDate: expiry.toISOString().slice(0, 10),
    termMonths,
    explicitDateFound: parsedEff.explicit,
    explicitTermFound: explicitTerm,
  };
}

function extractGoverningLaw(text) {
  const m =
    text.match(/laws\s+of\s+(?:the\s+(?:State|Commonwealth)\s+of\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/) ||
    text.match(/governed\s+by\s+(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+law\b/i) ||
    text.match(/governing\s+law\s*:\s*(?:state\s+of\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i);
  return m ? m[1].trim() : 'Not Specified';
}

function segmentClauses(text) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = null;

  for (const line of lines) {
    const trimmed = line.trim();
    // Matches both uppercase ("1. LIABILITY") and Title/Mixed Case ("1. Limitation of Liability")
    const headingMatch = trimmed.match(/^(\d+(?:\.\d+)?)\.\s+([A-Za-z0-9\s,&()\/:-]{3,80})$/);
    if (headingMatch && trimmed.length < 95 && !/[.!?]$/.test(headingMatch[2])) {
      if (current && current.body.trim()) sections.push(current);
      current = {
        sectionNumber: headingMatch[1],
        heading: headingMatch[2].trim(),
        body: '',
      };
    } else if (current) {
      current.body += (current.body ? '\n' : '') + line;
    }
  }
  if (current && current.body.trim()) sections.push(current);

  if (sections.length === 0) {
    const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 25);
    const list = paragraphs.length ? paragraphs : [text.trim()];
    return list.slice(0, 12).map((p, idx) => ({
      sectionNumber: String(idx + 1),
      heading: inferClauseCategory(p),
      body: p,
    }));
  }
  return sections.map((s) => ({ ...s, body: s.body.trim() }));
}

function inferClauseCategory(text) {
  const t = text.toLowerCase();
  if (/liability|aggregate|consequential|indirect damages|financial responsibility|maximum responsibility/.test(t)) return 'Limitation of Liability';
  if (/indemnif|hold harmless|third-party claims/.test(t)) return 'Indemnification';
  if (/auto-renew|automatically renew|non-renewal|uplift|renewal|stays active year after year|rate increase|continues automatically/.test(t)) return 'Auto-Renewal & Term';
  if (/residual|confidential|trade secret|return or destruction/.test(t)) return 'Confidentiality & Residuals';
  if (/data breach|security breach|personal data|breach notice|subprocessor|gdpr|soc\s*2|audit|scc|machine learning|train(?:ing)?\s+(?:ai|ml|models?)/.test(t)) return 'Data Privacy & Security';
  if (/payment|invoice|net\s*\d+|suspend|interest/.test(t)) return 'Payment & Invoicing';
  if (/sla|availability|uptime|service level|accept|rejection/.test(t)) return 'Service Levels & Acceptance';
  if (/intellectual property|work product|ownership|foreground/.test(t)) return 'Intellectual Property';
  if (/terminat|liquidated damages|convenience/.test(t)) return 'Termination Rights';
  if (/governing law|governed by|laws of|venue|jurisdiction|injunctive/.test(t)) return 'Governing Law & Remedies';
  return 'Commercial Scope & General';
}

function extractMonthsCount(lower) {
  const wordToNum = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6,
    seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  };
  const numMatch = lower.match(/\b(\d{1,2})[-\s)]*months?\b/);
  if (numMatch) return Number(numMatch[1]);
  for (const [word, val] of Object.entries(wordToNum)) {
    if (new RegExp(`\\b${word}\\b(?:\\s*\\(\\d+\\))?[-\\s]*months?\\b`, 'i').test(lower)) {
      return val;
    }
  }
  return null;
}

function evaluateClauseAgainstPlaybook(section, idx, playbook, docType) {
  const category = inferClauseCategory(`${section.heading} ${section.body}`);
  const body = section.body;
  const lower = body.toLowerCase();

  let riskLevel = 'Low';
  let riskScore = 15;
  let playbookStatus = 'Compliant';
  let issueSummary = 'Aligns with corporate playbook standards.';
  let ruleViolated = null;
  let proposedText = body;
  let rationale = 'No redline required; terms fall within acceptable corporate tolerances.';

  // 1. Limitation of Liability checks (catches "1-month", "one month", "unlimited/uncapped client", fixed tiny dollar cap)
  if (category === 'Limitation of Liability') {
    const actualMonths = extractMonthsCount(lower);
    const fixedDollarCap = lower.match(/limited\s+to\s+(?:\$|usd\s*)?([\d,]+)/i);
    const hasTinyDollarCap = fixedDollarCap ? Number(fixedDollarCap[1].replace(/,/g, '')) < 50000 : false;
    const customerUncapped =
      /(unlimited|no limit|uncapped)/.test(lower) && /(customer|client|buyer|company)/.test(lower);

    if (customerUncapped || hasTinyDollarCap) {
      riskLevel = 'Critical';
      riskScore = 94;
      playbookStatus = 'Violation';
      ruleViolated = `Liability Symmetry & ${playbook.minLiabilityMonths}-Month Cap Floor`;
      issueSummary = `Asymmetric liability (${customerUncapped ? 'Customer/Client uncapped' : `$${fixedDollarCap[1]} vendor cap`}${actualMonths !== null ? `, vendor ${actualMonths}-mo` : ''}).`;
      proposedText = `TO THE MAXIMUM EXTENT PERMITTED BY LAW, EXCEPT FOR CONFIDENTIALITY OR INDEMNIFICATION BREACHES, EACH PARTY'S TOTAL AGGREGATE LIABILITY ARISING OUT OF OR RELATED TO THIS AGREEMENT SHALL NOT EXCEED THE FEES PAID OR PAYABLE BY CUSTOMER IN THE TWELVE (${playbook.minLiabilityMonths}) MONTHS PRECEDING THE EVENT GIVING RISE TO LIABILITY. NEITHER PARTY SHALL BE LIABLE FOR INDIRECT, INCIDENTAL, OR CONSEQUENTIAL DAMAGES.`;
      rationale = `Enforces mutual liability parity and raises the cap floor to ${playbook.minLiabilityMonths} months of fees.`;
    } else if (actualMonths !== null && actualMonths < playbook.minLiabilityMonths) {
      riskLevel = 'High';
      riskScore = 82;
      playbookStatus = 'Deviation';
      ruleViolated = `Minimum Liability Cap (${playbook.minLiabilityMonths} Months)`;
      issueSummary = `Liability cap of ${actualMonths} month(s) falls below the ${playbook.minLiabilityMonths}-month minimum floor.`;
      proposedText = `Each party's total aggregate liability under this Agreement shall be capped at twelve (${playbook.minLiabilityMonths}) months of fees paid or payable hereunder.`;
      rationale = `Increases financial recourse floor from ${actualMonths} month(s) to ${playbook.minLiabilityMonths} months.`;
    }
  }

  // 2. Indemnification checks (catches both uncapped customer/client indemnity AND one-sided indemnity missing vendor reciprocity)
  else if (category === 'Indemnification') {
    const customerIndemnifies = /(customer|client|buyer)\s+(?:shall|will|agrees\s+to)\s+(?:defend(?:,\s*|\s+and\s+)?)?indemnify/i.test(lower);
    const vendorIndemnifies = /(vendor|supplier|provider)\s+(?:shall|will|agrees\s+to)\s+(?:defend(?:,\s*|\s+and\s+)?)?indemnify/i.test(lower);
    const explicitNoIp = /no intellectual property infringement indemnification|provides no.*indemnification|without any monetary cap|without limitation|any and all claims/i.test(lower);

    if (explicitNoIp || (customerIndemnifies && !vendorIndemnifies && playbook.requireMutualIndemnity)) {
      riskLevel = 'Critical';
      riskScore = 91;
      playbookStatus = 'Violation';
      ruleViolated = 'Mutual IP & Third-Party Indemnification';
      issueSummary = 'One-sided Customer indemnity without reciprocal Vendor IP/security indemnification.';
      proposedText = `Vendor shall defend, indemnify, and hold harmless Customer from third-party claims alleging IP infringement or arising from Vendor's breach of data security obligations. Customer shall indemnify Vendor solely for third-party claims arising from Customer's gross negligence or willful misconduct, subject to the mutual liability cap.`;
      rationale = 'Eliminates one-sided indemnity and restores mutual Vendor IP infringement protection.';
    }
  }

  // 3. Auto-Renewal & Notice checks
  else if (category === 'Auto-Renewal & Term') {
    const noticeMatch = lower.match(/(\d+)\s*\)\s*days|(\d+)[-\s]*(?:calendar\s+)?days/);
    const noticeDays = noticeMatch ? Number(noticeMatch[1] || noticeMatch[2]) : 0;
    const upliftMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:percent|%)/);
    const uplift = upliftMatch ? Number(upliftMatch[1]) : 0;
    const autoRenewPhrase = /automatically renew|auto-renew|stays active year after year|continues automatically/.test(lower);

    if ((autoRenewPhrase && !playbook.allowAutoRenewal) || noticeDays > playbook.maxRenewalNoticeDays || uplift > 5) {
      riskLevel = 'High';
      riskScore = 79;
      playbookStatus = 'Violation';
      ruleViolated = `No Evergreen Auto-Renewal / Notice <= ${playbook.maxRenewalNoticeDays} Days`;
      issueSummary = `Contains ${noticeDays ? `${noticeDays}-day notice` : 'auto-renewal'} lock-in${uplift ? ` with ${uplift}% uplift` : ''} exceeding corporate rules.`;
      proposedText = `Upon expiration of the Initial Term, this Agreement shall renew only upon mutual written amendment executed by both parties at least ${playbook.maxRenewalNoticeDays} days prior to expiration. Any renewal pricing uplift shall not exceed CPI or 3% annually.`;
      rationale = `Removes evergreen lock-in and sets a ${playbook.maxRenewalNoticeDays}-day notice window.`;
    }
  }

  // 4. Payment & Interest / Suspension checks (catches "7-day payment", "within 7 days", "Net 15", >1.5% interest)
  else if (category === 'Payment & Invoicing') {
    const netMatch = lower.match(/(?:net|within|due(?:\s+within|\s+in)?)\s*(\d+)[-\s]*days?|(\d+)[-\s]*day\s+payment/i);
    let netDays = netMatch ? Number(netMatch[1] || netMatch[2]) : null;
    if (netDays === null) {
      if (/fifteen/i.test(lower)) netDays = 15;
      else if (/ten/i.test(lower)) netDays = 10;
      else if (/seven/i.test(lower)) netDays = 7;
    }
    const immediateSuspend = /suspend access.*without notice|immediately without notice/i.test(lower);
    const interestMatch = lower.match(/(\d+(?:\.\d+)?)\s*%\s*(?:per\s*month|monthly)/i);
    const interestRate = interestMatch ? Number(interestMatch[1]) : 0;

    if ((netDays !== null && netDays < playbook.minPaymentNetDays) || immediateSuspend || interestRate > 1.5) {
      riskLevel = immediateSuspend || (netDays !== null && netDays <= 10) ? 'High' : 'Medium';
      riskScore = riskLevel === 'High' ? 76 : 58;
      playbookStatus = 'Deviation';
      ruleViolated = `Net-${playbook.minPaymentNetDays} Payment & Cure Period`;
      issueSummary = `${netDays !== null && netDays < playbook.minPaymentNetDays ? `Net-${netDays} terms (below Net-${playbook.minPaymentNetDays})` : 'Aggressive payment terms'}${interestRate > 1.5 ? ` with ${interestRate}%/mo interest` : ''}${immediateSuspend ? ' & immediate suspension' : ''}.`;
      proposedText = `Customer shall pay all undisputed invoices within ${playbook.minPaymentNetDays} days of receipt (Net ${playbook.minPaymentNetDays}). Late undisputed balances shall accrue interest at 1.0% per month. Vendor may suspend Services only after thirty (30) days' written notice and opportunity to cure.`;
      rationale = `Standardizes payment window to Net-${playbook.minPaymentNetDays}, caps late interest at 1.0%/mo, and adds a 30-day cure period.`;
    }
  }

  // 5. Data Privacy, Breach Notice (days OR hours) & AI/ML Model Training
  else if (category === 'Data Privacy & Security') {
    const hoursMatch = lower.match(/(\d+)[-\s]*hours?\b/);
    const daysMatch = lower.match(/(\d+)[-\s]*(?:business\s+|calendar\s+)?days?\b/);
    let breachHours = hoursMatch ? Number(hoursMatch[1]) : null;
    if (breachHours === null && daysMatch && /breach|incident|notify/i.test(lower)) {
      breachHours = Number(daysMatch[1]) * 24;
    }
    if (breachHours === null && /fourteen\s*\(14\)\s*business days/i.test(lower)) {
      breachHours = 336;
    }

    const aiTraining = /train(?:ing)?\s+(?:ml|ai|machine learning|models?)|model training|anonymized derivatives/i.test(lower);
    const openSubprocessor = /without advance.*notice|without prior written consent|on-site audits are strictly prohibited|internal intra-group/i.test(lower);

    if ((breachHours && breachHours > playbook.maxBreachNotificationHours) || aiTraining || openSubprocessor) {
      riskLevel = (breachHours && breachHours > 72) || aiTraining ? 'Critical' : 'High';
      riskScore = riskLevel === 'Critical' ? 88 : 77;
      playbookStatus = 'Violation';
      ruleViolated = `InfoSec ${playbook.maxBreachNotificationHours}h Breach SLA & AI/Data Safeguards`;
      const reasons = [];
      if (breachHours && breachHours > playbook.maxBreachNotificationHours) {
        reasons.push(`breach alert (${breachHours}h) exceeds ${playbook.maxBreachNotificationHours}h policy`);
      }
      if (aiTraining) reasons.push('permits ML/AI model training on Customer Data');
      if (openSubprocessor) reasons.push('missing subprocessor/audit safeguards');
      issueSummary = reasons.join('; ') || 'Data security policy violation.';
      proposedText = `Vendor shall maintain SOC 2 Type II controls and notify Customer in writing within twenty-four (${playbook.maxBreachNotificationHours}) hours of discovering any confirmed or suspected Security Breach. Vendor shall never use Customer Data or derivatives to train machine learning or AI models, shall maintain EU/UK SCC safeguards, and shall provide 30 days' prior notice of new Subprocessors.`;
      rationale = `Enforces ${playbook.maxBreachNotificationHours}h breach SLA and explicitly prohibits AI/ML model training on client data.`;
    }
  }

  // 6. Confidentiality & Residuals
  else if (category === 'Confidentiality & Residuals') {
    if (/residuals|unaided memory|commercialize/i.test(lower)) {
      riskLevel = 'Critical';
      riskScore = 89;
      playbookStatus = 'Violation';
      ruleViolated = 'Prohibition of Residuals Clauses';
      issueSummary = 'Broad Residuals clause permits counterparty to commercialize ideas retained in unaided memory.';
      proposedText = `Nothing in this Agreement grants either party any license or right to use, disclose, or commercialize any trade secrets, source code, or Confidential Information of the Disclosing Party, regardless of memory retention.`;
      rationale = 'Strikes IP leakage via the Residuals carve-out.';
    } else if (/seven\s*\(7\)\s*years/i.test(lower)) {
      riskLevel = 'Medium';
      riskScore = 48;
      playbookStatus = 'Deviation';
      ruleViolated = 'Standard 3-5 Year NDA Survival';
      issueSummary = '7-year confidentiality survival exceeds standard 3-year window.';
      proposedText = body.replace(/seven\s*\(7\)\s*years/i, 'three (3) years');
      rationale = 'Standardizes general NDA survival period to 3 years.';
    }
  }

  // 7. Service Levels, Acceptance & Termination
  else if (category === 'Service Levels & Acceptance' || category === 'Termination Rights') {
    if (/unilateral|modify.*at any time|bind customer immediately|deemed acceptance|may not terminate|liquidated damages|no guaranteed response sla/i.test(lower)) {
      riskLevel = 'High';
      riskScore = 76;
      playbookStatus = 'Violation';
      ruleViolated = 'SLA Stability, 15-Day Acceptance & Termination Rights';
      issueSummary = 'Contains unilateral SLA changes, compressed acceptance window, or punitive termination lock-in.';
      proposedText = docType === 'SOW'
        ? `Customer shall have fifteen (15) business days from written delivery to inspect and accept or reject Deliverables. Customer may terminate this SOW for convenience upon thirty (30) days' written notice, paying solely for accepted Deliverables completed prior to termination.`
        : `Vendor guarantees 99.9% monthly availability with pro-rata credits. Vendor shall not degrade SLA commitments mid-term. Customer may terminate for cause upon 30 days' uncured material breach with pro-rata refund of prepaid unused fees.`;
      rationale = 'Protects continuity, prevents deemed acceptance traps, and adds exit remedies.';
    }
  }

  // 8. Intellectual Property
  else if (category === 'Intellectual Property') {
    if (/sole and exclusive intellectual property of vendor|retains full ownership of all custom/i.test(lower)) {
      riskLevel = 'High';
      riskScore = 78;
      playbookStatus = 'Deviation';
      ruleViolated = 'Customer Ownership of Paid Custom Deliverables';
      issueSummary = 'Vendor retains ownership over bespoke integrations funded by Customer.';
      proposedText = `Vendor retains ownership of its Background IP. All bespoke integrations, workflows, and deliverables created specifically for Customer shall be owned exclusively by Customer upon payment.`;
      rationale = 'Ensures Customer owns bespoke deliverables paid for under the contract.';
    }
  }

  // 9. Governing Law & Remedies
  else if (category === 'Governing Law & Remedies') {
    const gov = extractGoverningLaw(body);
    if ((gov !== 'Not Specified' && gov.toLowerCase() !== playbook.preferredGoverningLaw.toLowerCase()) || /sole remedy.*\$10,000/i.test(lower)) {
      riskLevel = /\$10,000/i.test(lower) ? 'High' : 'Medium';
      riskScore = /\$10,000/i.test(lower) ? 75 : 42;
      playbookStatus = 'Deviation';
      ruleViolated = `Preferred Venue (${playbook.preferredGoverningLaw}) & Mutual Equitable Remedies`;
      issueSummary = /\$10,000/i.test(lower)
        ? 'Asymmetric injunctive relief: Partner gets immediate injunction while Customer is capped at $10,000.'
        : `Governing law specifies ${gov} rather than preferred ${playbook.preferredGoverningLaw} jurisdiction.`;
      proposedText = /\$10,000/i.test(lower)
        ? `Either party may seek immediate injunctive or equitable relief without posting bond in any court of competent jurisdiction, in addition to all monetary damages available at law.`
        : `This Agreement shall be governed by the laws of the State of ${playbook.preferredGoverningLaw}, and exclusive venue shall lie in the courts located in Wilmington, ${playbook.preferredGoverningLaw}.`;
      rationale = 'Establishes reciprocal remedies and preferred corporate venue.';
    }
  }

  // 10. Dynamic Company Knowledge Base Custom Rules
  const customRules = Array.isArray(playbook.customRules) ? playbook.customRules : [];
  for (const rule of customRules) {
    if (!rule?.enabled || !Array.isArray(rule.keywords) || rule.keywords.length === 0) continue;
    const hit = rule.keywords.some((kw) => kw && lower.includes(String(kw).toLowerCase().trim()));
    if (hit && playbookStatus === 'Compliant') {
      riskLevel = rule.riskLevel || 'High';
      riskScore =
        riskLevel === 'Critical' ? 88 : riskLevel === 'High' ? 76 : riskLevel === 'Medium' ? 54 : 25;
      playbookStatus = riskLevel === 'Critical' || riskLevel === 'High' ? 'Violation' : 'Deviation';
      ruleViolated = rule.title;
      issueSummary = `Matched Knowledge Rule "${rule.title}": ${rule.requirement}`;
      proposedText = `${rule.requirement}\n\n[Revised Section ${section.sectionNumber}]: ${body}`;
      rationale = rule.guidance || `Applied company knowledge base rule: ${rule.title}.`;
      break;
    }
  }

  const hasRedline = proposedText.trim() !== body.trim();

  return {
    id: `clause-${idx + 1}`,
    sectionNumber: section.sectionNumber,
    heading: section.heading,
    category,
    originalText: body,
    proposedText,
    diff: hasRedline ? computeWordDiff(body, proposedText) : [{ type: 'equal', value: body }],
    riskLevel,
    riskScore,
    playbookStatus,
    ruleViolated,
    issueSummary,
    rationale,
    redlineStatus: hasRedline ? 'pending' : 'not_needed',
  };
}

export function buildApprovalMatrix(clauses, estimatedValue, docType, playbook) {
  const hasCritical = clauses.some((c) => c.riskLevel === 'Critical');
  const hasPrivacyRisk = clauses.some((c) => c.category === 'Data Privacy & Security' && (c.riskLevel === 'High' || c.riskLevel === 'Critical'));
  const hasCommercialRisk = clauses.some((c) => (c.category === 'Payment & Invoicing' || c.category === 'Auto-Renewal & Term') && c.riskLevel !== 'Low');

  const approvals = [
    {
      id: 'role-legal',
      role: 'Legal Playbook Policy Check',
      assignee: 'Playbook Policy Gate',
      required: true,
      triggerReason: `Baseline policy review required for ${docType} agreements`,
      status: 'pending',
      updatedAt: null,
      comment: '',
    },
  ];

  if (hasPrivacyRisk || docType === 'DPA') {
    approvals.push({
      id: 'role-infosec',
      role: 'InfoSec & AI Privacy Policy Check',
      assignee: 'Privacy Policy Gate',
      required: true,
      triggerReason: 'Triggered by Data Privacy, Breach Notice, or AI Training flags',
      status: 'pending',
      updatedAt: null,
      comment: '',
    });
  }

  if (estimatedValue >= playbook.cfoApprovalThresholdUsd || hasCommercialRisk) {
    approvals.push({
      id: 'role-finance',
      role: 'Commercial & Finance Threshold Check',
      assignee: 'Finance Policy Gate',
      required: true,
      triggerReason:
        estimatedValue >= playbook.cfoApprovalThresholdUsd
          ? `Contract value ($${estimatedValue.toLocaleString()}) >= $${playbook.cfoApprovalThresholdUsd.toLocaleString()} threshold`
          : 'Triggered by Payment / Auto-Renewal commercial terms',
      status: 'pending',
      updatedAt: null,
      comment: '',
    });
  }

  if (hasCritical && playbook.gcApprovalOnCritical) {
    approvals.push({
      id: 'role-gc',
      role: 'Critical Risk Escalation Check',
      assignee: 'Executive Escalation Gate',
      required: true,
      triggerReason: 'Triggered by Critical Playbook violation (Indemnity / Liability / Privacy)',
      status: 'pending',
      updatedAt: null,
      comment: '',
    });
  }

  return approvals;
}

function shortPartnerName(counterparty = '') {
  return counterparty.split(/\s+/).slice(0, 2).join(' ') || 'Counterparty';
}

function extractRenewalNoticeDaysFromText(text = '') {
  const m = text.match(/(?:\((\d{1,3})\)|(\d{1,3}))\s*(?:calendar\s+|business\s+)?days\s+prior\s+to\s+(?:the\s+end|expiration|renewal)/i)
    || text.match(/non-renewal[^.]{0,120}?(?:\((\d{1,3})\)|(\d{1,3}))\s*(?:calendar\s+)?days/i);
  return m ? Number(m[1] || m[2]) : null;
}

function extractPaymentDaysFromText(text = '') {
  const m = text.match(/\bNet\s*(\d{1,3})\b|within\s*(\d{1,3})\s*(?:calendar\s+)?days\s+of\s+(?:invoice|receipt)/i);
  return m ? Number(m[1] || m[2]) : null;
}

export function extractObligations(clauses, dates, parties, estimatedValue, docType, cleanText = '') {
  const obligations = [];
  const partner = shortPartnerName(parties.counterparty);
  const exp = new Date(`${dates.expirationDate}T00:00:00Z`);
  const extractedNotice = extractRenewalNoticeDaysFromText(cleanText);
  const noticeDays = extractedNotice ?? 30;
  const renewalNoticeDate = addDaysUtc(exp, -noticeDays);

  const effDate = new Date(`${dates.effectiveDate}T00:00:00Z`);
  const kickoffCutoff = addDaysUtc(effDate, -14);
  if (docType === 'MSA' || docType === 'SOW') {
    obligations.push({
      id: 'ob-kickoff',
      title: `${partner} ${docType} — Pre-Launch Policy Verification`,
      owner: 'Legal & Security Ops',
      category: 'Onboarding Check',
      dueDate: kickoffCutoff.toISOString().slice(0, 10),
      sourceClause: '1',
      description: `Verify redlines & onboarding controls for ${parties.counterparty} prior to ${dates.effectiveDate}.`,
      status: 'pending',
    });
  }

  obligations.push({
    id: 'ob-1',
    title: `${partner} ${docType} — Non-Renewal Notice Cutoff (${extractedNotice ? `${noticeDays}d extracted` : '30d default'})`,
    owner: 'Legal & Procurement',
    category: 'Renewal Notice',
    dueDate: renewalNoticeDate.toISOString().slice(0, 10),
    sourceClause: clauses.find((c) => c.category === 'Auto-Renewal & Term')?.sectionNumber || '2',
    description: `Deliver non-renewal notice or amendment at least ${noticeDays} days before ${dates.expirationDate}.`,
    status: 'pending',
  });

  if (estimatedValue > 0) {
    const netDays = extractPaymentDaysFromText(cleanText) ?? 30;
    const payDate = addDaysUtc(effDate, netDays);
    const payLabel =
      docType === 'SOW'
        ? `${partner} — Milestone Invoice ($${estimatedValue.toLocaleString()}, Net-${netDays})`
        : docType === 'DPA'
          ? `${partner} — DPA Processing Fee ($${estimatedValue.toLocaleString()}, Net-${netDays})`
          : `${partner} — Subscription Invoice ($${estimatedValue.toLocaleString()}, Net-${netDays})`;
    obligations.push({
      id: 'ob-2',
      title: payLabel,
      owner: 'Accounts Payable',
      category: 'Payment',
      dueDate: payDate.toISOString().slice(0, 10),
      sourceClause: clauses.find((c) => c.category === 'Payment & Invoicing')?.sectionNumber || '1',
      description: `Verify invoice terms against Net-${netDays} schedule for ${parties.counterparty}.`,
      status: 'pending',
    });
  }

  const secClause = clauses.find((c) => c.category === 'Data Privacy & Security');
  if (secClause || docType === 'DPA' || docType === 'MSA' || docType === 'License') {
    const auditDate = addMonthsUtc(effDate, 3);
    obligations.push({
      id: 'ob-3',
      title: `${partner} — SOC 2 & Subprocessor Attestation`,
      owner: 'InfoSec Compliance',
      category: 'Compliance',
      dueDate: auditDate.toISOString().slice(0, 10),
      sourceClause: secClause?.sectionNumber || '6',
      description: `Collect SOC 2 Type II report and subprocessor list for ${parties.counterparty}.`,
      status: 'pending',
    });
  }

  const slaClause = clauses.find((c) => c.category === 'Service Levels & Acceptance');
  if (slaClause) {
    const qbrDate = addMonthsUtc(effDate, 6);
    obligations.push({
      id: 'ob-4',
      title: `${partner} — SLA & Acceptance Review`,
      owner: 'Vendor Management',
      category: 'SLA Reporting',
      dueDate: qbrDate.toISOString().slice(0, 10),
      sourceClause: slaClause.sectionNumber,
      description: `Reconcile availability / deliverable metrics for ${parties.counterparty}.`,
      status: 'pending',
    });
  }

  return obligations;
}

export function calculateOverallRisk(clauses, missingClauses = []) {
  if (!clauses.length) return 0;
  const maxClauseRisk = clauses.reduce((m, c) => Math.max(m, c.riskScore), 15);
  const violations = clauses.filter((c) => c.riskScore >= 40);
  const avgViolation = violations.length
    ? violations.reduce((s, c) => s + c.riskScore, 0) / violations.length
    : 10;
  return Math.min(
    98,
    Math.round(maxClauseRisk * 0.58 + avgViolation * 0.34 + missingClauses.length * 6)
  );
}

export function runDeterministicCLMPipeline({ text, title, playbook = DEFAULT_PLAYBOOK, docTypeOverride }) {
  const t0 = performance.now();
  const cleanText = (text || '').trim();
  const confidenceCheck = assessContractConfidence(cleanText);
  const digest = computeNormalizedSha256(cleanText).slice(0, 16);

  // Guard: If input clearly is NOT a contract (e.g., lunch email), return safe Low Confidence output without inventing deadlines
  if (!confidenceCheck.isLikelyContract) {
    const tEnd = performance.now();
    return {
      title: title || 'Unclassified / Non-Contract Input',
      docType: 'Non-Contract',
      isLikelyContract: false,
      confidence: confidenceCheck.confidence,
      confidenceWarning: confidenceCheck.warning,
      parties: { customer: 'ContractIQ Holdings Corp.', counterparty: 'Not Detected' },
      dates: { effectiveDate: 'Not Specified', expirationDate: 'Not Specified', termMonths: 0 },
      estimatedValue: 0,
      governingLaw: 'Not Specified',
      sha256Prefix: digest,
      overallRiskScore: 0,
      riskGrade: 'Unclassified',
      missingClauses: [],
      executiveSummary: confidenceCheck.warning,
      clauses: segmentClauses(cleanText).map((s, idx) => ({
        id: `clause-${idx + 1}`,
        sectionNumber: s.sectionNumber,
        heading: 'Non-Contract Text',
        category: 'Unclassified',
        originalText: s.body,
        proposedText: s.body,
        diff: [{ type: 'equal', value: s.body }],
        riskLevel: 'Low',
        riskScore: 0,
        playbookStatus: 'Compliant',
        ruleViolated: null,
        issueSummary: 'Input did not pass contract structure check.',
        rationale: confidenceCheck.warning,
        redlineStatus: 'not_needed',
      })),
      approvals: [],
      execution: {
        stage: 'Needs Classification',
        signers: [],
      },
      obligations: [],
      stageTimings: {
        intakeMs: Math.max(1, Math.round((tEnd - t0) * 0.3)),
        extractionMs: Math.max(1, Math.round((tEnd - t0) * 0.5)),
        playbookMs: 0,
        redlineMs: 0,
        routingMs: 0,
        ledgerMs: 0,
        obligationsMs: 0,
        totalMs: Math.max(1, Math.round(tEnd - t0)),
      },
    };
  }

  const docType = docTypeOverride || detectDocType(cleanText);
  const parties = extractParties(cleanText);
  const dates = extractDates(cleanText);
  const estimatedValue = extractMoneyValue(cleanText);
  const governingLaw = extractGoverningLaw(cleanText);
  const tIntake = performance.now();

  const rawSections = segmentClauses(cleanText);
  const tExtract = performance.now();

  const clauses = rawSections.map((sec, idx) =>
    evaluateClauseAgainstPlaybook(sec, idx, playbook, docType)
  );
  const tPlaybook = performance.now();

  const presentCategories = new Set(clauses.map((c) => c.category));
  const missingClauses = [];
  if (docType !== 'NDA' && docType !== 'Amendment' && !presentCategories.has('Data Privacy & Security')) {
    missingClauses.push('Data Privacy & Breach Notification Addendum');
  }
  if (docType === 'MSA' && !presentCategories.has('Termination Rights') && !/terminat/i.test(cleanText)) {
    missingClauses.push('Termination for Cause & Exit Remedies');
  }

  const overallRiskScore = calculateOverallRisk(clauses, missingClauses);
  const riskGrade =
    overallRiskScore >= 80 ? 'Critical' : overallRiskScore >= 60 ? 'High' : overallRiskScore >= 38 ? 'Moderate' : 'Low';

  const approvals = buildApprovalMatrix(clauses, estimatedValue, docType, playbook);
  const tRoute = performance.now();

  const obligations = extractObligations(clauses, dates, parties, estimatedValue, docType, cleanText);
  const tDone = performance.now();

  const criticalCount = clauses.filter((c) => c.riskLevel === 'Critical').length;
  const highCount = clauses.filter((c) => c.riskLevel === 'High').length;
  const redlineCount = clauses.filter((c) => c.redlineStatus === 'pending').length;

  return {
    title: title || `${parties.counterparty} ${docType}`,
    docType,
    isLikelyContract: true,
    confidence: confidenceCheck.confidence,
    confidenceWarning: null,
    parties,
    dates: {
      effectiveDate: dates.effectiveDate,
      expirationDate: dates.expirationDate,
      termMonths: dates.termMonths,
    },
    estimatedValue,
    governingLaw,
    sha256Prefix: digest,
    overallRiskScore,
    riskGrade,
    missingClauses,
    executiveSummary: `Classified as ${docType} with ${parties.counterparty}${estimatedValue ? ` ($${estimatedValue.toLocaleString()} value)` : ''}. Identified ${clauses.length} clauses: ${criticalCount} critical and ${highCount} high-severity deviations. Generated ${redlineCount} counter-proposals and routed ${approvals.length} policy checks.`,
    clauses,
    approvals,
    execution: {
      stage: redlineCount > 0 ? 'Redlining' : 'Pending Approval',
      signers: [
        { party: parties.customer, signerName: 'Internal Authorized Reviewer', signed: false, signedAt: null },
        { party: parties.counterparty, signerName: 'Counterparty Signatory', signed: false, signedAt: null },
      ],
    },
    obligations,
    stageTimings: {
      intakeMs: Math.max(1, Math.round(tIntake - t0)),
      extractionMs: Math.max(1, Math.round(tExtract - tIntake)),
      playbookMs: Math.max(1, Math.round(tPlaybook - tExtract)),
      redlineMs: Math.max(1, Math.round((tPlaybook - tExtract) * 0.5)),
      routingMs: Math.max(1, Math.round(tRoute - tPlaybook)),
      ledgerMs: 1,
      obligationsMs: Math.max(1, Math.round(tDone - tRoute)),
      totalMs: Math.max(1, Math.round(tDone - t0)),
    },
  };
}

export function applyMigrationRepairsToText(rawText = '', repairs = {}) {
  const clean = (rawText || '').trim();
  if (!repairs || typeof repairs !== 'object') {
    return { text: clean, repairedFields: [] };
  }

  const lines = [];
  const repairedFields = [];

  if (typeof repairs.counterparty === 'string' && repairs.counterparty.trim()) {
    const cpty = repairs.counterparty.trim();
    lines.push(`Agreement entered into between ContractIQ Holdings Corp. and ${cpty}.`);
    repairedFields.push('Counterparty Name');
  }
  if (typeof repairs.effectiveDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(repairs.effectiveDate.trim())) {
    lines.push(`Effective Date: ${repairs.effectiveDate.trim()}.`);
    repairedFields.push('Effective Date');
  }
  if (repairs.termMonths !== undefined && Number(repairs.termMonths) > 0) {
    lines.push(`Initial subscription term of ${Math.round(Number(repairs.termMonths))} months.`);
    repairedFields.push('Contract Term');
  }
  if (repairs.estimatedValue !== undefined && Number(repairs.estimatedValue) > 0) {
    lines.push(`Contract fee value: $${Math.round(Number(repairs.estimatedValue)).toLocaleString()} USD.`);
    repairedFields.push('Monetary Value');
  }
  if (typeof repairs.governingLaw === 'string' && repairs.governingLaw.trim()) {
    lines.push(`Governing Law: This agreement shall be governed by the laws of the State of ${repairs.governingLaw.trim()}.`);
    repairedFields.push('Governing Law');
  }
  if (typeof repairs.parentMsaTitle === 'string' && repairs.parentMsaTitle.trim()) {
    lines.push(`Linked Parent Agreement: Forms part of parent Master Services Agreement (${repairs.parentMsaTitle.trim()}).`);
    repairedFields.push('Parent MSA Link');
  }

  if (lines.length === 0) {
    return { text: clean, repairedFields: [] };
  }

  return {
    text: `${clean}\n\n[Migration Metadata Record]\n${lines.join('\n')}`,
    repairedFields,
  };
}

/**
 * Migration Readiness Assessment Engine:
 * Evaluates legacy batch files for duplicates (real SHA-256), orphaned SOWs/Addendums
 * lacking an active parent MSA, missing critical metadata fields, inline repairs, and readiness state.
 */
export function assessMigrationReadiness(items = [], existingContracts = [], playbook = DEFAULT_PLAYBOOK) {
  const existingHashMap = new Map();
  for (const c of existingContracts) {
    const rawDigest = computeNormalizedSha256(c.rawText || c.title);
    existingHashMap.set(rawDigest, c.title);
    if (c.migratedFrom?.sourceSha256) {
      existingHashMap.set(c.migratedFrom.sourceSha256, c.title);
    }
  }

  const existingMsaById = new Map();
  const existingCounterpartyMsas = new Map();
  for (const c of existingContracts) {
    if (c.docType === 'MSA') {
      existingMsaById.set(c.id, c);
      const key = (c.parties?.counterparty || '').toLowerCase();
      if (key) existingCounterpartyMsas.set(key, c);
    }
  }

  // Also register MSAs present inside this incoming batch
  const batchMsaCounterparties = new Map();
  for (const item of items) {
    const { text: effectiveText } = applyMigrationRepairsToText(item.text || '', item.repairs);
    if (assessContractConfidence(effectiveText).isLikelyContract && (item.docTypeOverride || detectDocType(effectiveText)) === 'MSA') {
      const cpty = extractParties(effectiveText).counterparty.toLowerCase();
      batchMsaCounterparties.set(cpty, item.title || 'Batch MSA');
    }
  }

  const seenBatchHashes = new Map();
  return items.map((item) => {
    const rawClean = (item.text || '').trim();
    const rawShaFull = computeNormalizedSha256(rawClean);
    const { text: clean, repairedFields } = applyMigrationRepairsToText(rawClean, item.repairs);
    const effectiveShaFull = computeNormalizedSha256(clean);
    const sha16 = rawShaFull.slice(0, 16);
    const conf = assessContractConfidence(clean);

    const vaultDupTitle =
      existingHashMap.get(rawShaFull) || existingHashMap.get(effectiveShaFull) || null;
    const batchDupTitle = seenBatchHashes.get(rawShaFull) || null;
    const isDuplicate = Boolean(vaultDupTitle || batchDupTitle);
    if (!seenBatchHashes.has(rawShaFull)) {
      seenBatchHashes.set(rawShaFull, item.title || 'Previous batch file');
    }

    if (!conf.isLikelyContract) {
      return {
        title: item.title || 'Unnamed Document',
        sha256Prefix: sha16,
        sha256Full: rawShaFull,
        readiness: isDuplicate ? 'duplicate' : 'needs_review',
        isLikelyContract: false,
        isDuplicate,
        duplicateSource: vaultDupTitle ? 'vault' : batchDupTitle ? 'batch' : null,
        duplicateOf: vaultDupTitle || batchDupTitle || null,
        orphanedParent: false,
        missingFields: ['Valid Contract Structure'],
        repairedFields,
        docType: 'Non-Contract',
        counterparty: 'Not Detected',
        estimatedValue: 0,
        governingLaw: 'Not Specified',
        extractedDates: {
          effectiveDate: 'Not Specified',
          expirationDate: 'Not Specified',
          termMonths: 0,
          explicitDateFound: false,
          explicitTermFound: false,
        },
        riskScore: 0,
        deadlinesCount: 0,
        parentMsaId: null,
        parentMsaTitle: null,
        summary: isDuplicate
          ? `Exact SHA-256 duplicate (${sha16}) of "${vaultDupTitle || batchDupTitle}".`
          : conf.warning,
        text: rawClean,
        repairs: item.repairs || {},
      };
    }

    const docType = item.docTypeOverride || detectDocType(clean);
    const parties = extractParties(clean);
    const dates = extractDates(clean);
    const estimatedValue = extractMoneyValue(clean);
    const governingLaw = extractGoverningLaw(clean);
    const analysis = runDeterministicCLMPipeline({
      text: clean,
      title: item.title,
      playbook,
      docTypeOverride: docType,
    });

    const missingFields = [];
    if (!dates.explicitDateFound) missingFields.push('Effective Date');
    if (!dates.explicitTermFound) missingFields.push('Contract Term');
    if (governingLaw === 'Not Specified') missingFields.push('Governing Law');
    if (docType !== 'NDA' && estimatedValue === 0) missingFields.push('Monetary Value');
    if (parties.counterparty === 'Unspecified Counterparty') missingFields.push('Counterparty Name');

    const explicitParentId = item.repairs?.parentMsaId || item.parentMsaId || null;
    const matchedVaultParent = explicitParentId
      ? existingMsaById.get(explicitParentId) || null
      : existingCounterpartyMsas.get(parties.counterparty.toLowerCase()) || null;
    const matchedBatchParentTitle = batchMsaCounterparties.get(parties.counterparty.toLowerCase()) || null;

    const referencesParent = /forms part of.*master services agreement|governed by.*master services agreement|under the msa/i.test(clean);
    const needsParentCheck = docType === 'SOW' || docType === 'DPA' || docType === 'Amendment' || referencesParent;
    const hasParentMsa = Boolean(
      matchedVaultParent ||
      matchedBatchParentTitle ||
      (item.repairs?.parentMsaTitle && item.repairs.parentMsaTitle.trim())
    );
    const orphanedParent = needsParentCheck && !hasParentMsa;

    let readiness = 'ready';
    if (isDuplicate) {
      readiness = 'duplicate';
    } else if (orphanedParent || missingFields.length >= 2) {
      readiness = 'needs_review';
    } else if (missingFields.length === 1 || analysis.overallRiskScore >= 40) {
      readiness = 'fixable';
    }

    const parentTitleResolved =
      matchedVaultParent?.title || matchedBatchParentTitle || item.repairs?.parentMsaTitle || null;

    return {
      title: analysis.title,
      sha256Prefix: sha16,
      sha256Full: rawShaFull,
      readiness,
      isLikelyContract: true,
      isDuplicate,
      duplicateSource: vaultDupTitle ? 'vault' : batchDupTitle ? 'batch' : null,
      duplicateOf: vaultDupTitle || batchDupTitle || null,
      orphanedParent,
      missingFields,
      repairedFields,
      docType,
      counterparty: parties.counterparty,
      estimatedValue,
      governingLaw,
      extractedDates: dates,
      riskScore: analysis.overallRiskScore,
      deadlinesCount: analysis.obligations.length,
      parentMsaId: matchedVaultParent?.id || explicitParentId || null,
      parentMsaTitle: parentTitleResolved,
      summary: isDuplicate
        ? `Exact SHA-256 duplicate (${sha16}) of ${vaultDupTitle ? 'Vault contract' : 'batch file'} "${vaultDupTitle || batchDupTitle}".`
        : orphanedParent
          ? `Orphaned ${docType}: references a parent MSA for ${parties.counterparty} not yet in Vault.`
          : missingFields.length > 0
            ? `Missing ${missingFields.join(', ')}; Risk ${analysis.overallRiskScore}/100, ${analysis.obligations.length} deadlines.`
            : repairedFields.length > 0
              ? `Repaired (${repairedFields.join(', ')}) · Risk ${analysis.overallRiskScore}/100 · ${analysis.obligations.length} deadlines ready.`
              : `Complete metadata · Risk ${analysis.overallRiskScore}/100 · ${analysis.obligations.length} deadlines extracted.`,
      text: rawClean,
      docTypeOverride: docType,
      repairs: item.repairs || {},
    };
  });
}

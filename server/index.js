import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mammoth from 'mammoth';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { SAMPLE_CONTRACTS } from './data/sampleContracts.js';
import {
  applyMigrationRepairsToText,
  assessMigrationReadiness,
  computeNormalizedSha256,
  computeWordDiff,
} from './services/clmDeterministicEngine.js';
import { maskSecret, probeProvider, runWithFallback } from './services/llmRouter.js';
import { getEffectiveProviderState, readDb, writeDb } from './services/store.js';

const require = createRequire(import.meta.url);
const pdfParse = require('pdf-parse/lib/pdf-parse.js');

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(cors());
app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
});

function sanitizeProviderSummary(state) {
  return {
    order: state.order,
    providers: Object.values(state.providers).map((p) => ({
      id: p.id,
      label: p.label,
      enabled: p.enabled,
      model: p.model,
      configured: Boolean(p.apiKey && p.apiKey.trim() && !p.apiKey.includes('...')),
      hasPlaceholder: Boolean(p.apiKey && p.apiKey.includes('...')),
      maskedKey: maskSecret(p.apiKey),
    })),
    deterministicFallback: {
      id: 'deterministic',
      label: 'ContractIQ Legal Rule Engine',
      model: 'ContractIQ-RuleEngine-v4',
      alwaysAvailable: true,
    },
  };
}

function recalculateResidualRisk(contract) {
  const activeClauses = contract.clauses || [];
  if (!activeClauses.length) return contract.overallRiskScore;

  const adjustedScores = activeClauses.map((c) => {
    if (c.redlineStatus === 'accepted') return Math.min(24, Math.round(c.riskScore * 0.25));
    return c.riskScore;
  });
  const maxScore = Math.max(...adjustedScores);
  const violations = adjustedScores.filter((s) => s >= 40);
  const avgViolation = violations.length
    ? violations.reduce((a, b) => a + b, 0) / violations.length
    : 12;
  const residual = Math.min(
    contract.overallRiskScore,
    Math.min(
      98,
      Math.round(maxScore * 0.58 + avgViolation * 0.34 + (contract.missingClauses?.length || 0) * 6)
    )
  );
  return residual;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'ContractIQ CLM API', timestamp: new Date().toISOString() });
});

app.get('/api/samples', (_req, res) => {
  res.json(SAMPLE_CONTRACTS);
});

app.get('/api/providers', (_req, res) => {
  res.json(sanitizeProviderSummary(getEffectiveProviderState()));
});

app.post('/api/providers', (req, res) => {
  const { order, providers } = req.body || {};
  const db = readDb();
  const current = getEffectiveProviderState();

  const nextOverrides = {
    order: Array.isArray(order) && order.length ? order : current.order,
    providers: {
      gemini: { ...current.providers.gemini },
      openai: { ...current.providers.openai },
      grok: { ...current.providers.grok },
    },
  };

  if (providers && typeof providers === 'object') {
    for (const id of ['gemini', 'openai', 'grok']) {
      if (providers[id]) {
        if (typeof providers[id].enabled === 'boolean') {
          nextOverrides.providers[id].enabled = providers[id].enabled;
        }
        if (typeof providers[id].model === 'string' && providers[id].model.trim()) {
          nextOverrides.providers[id].model = providers[id].model.trim();
        }
        // Only overwrite key if user explicitly sent a non-empty apiKey string
        if (typeof providers[id].apiKey === 'string') {
          const trimmed = providers[id].apiKey.trim();
          if (trimmed === '__CLEAR__') {
            nextOverrides.providers[id].apiKey = '';
          } else if (trimmed.length > 0) {
            nextOverrides.providers[id].apiKey = trimmed;
          }
        }
      }
    }
  }

  db.providerOverrides = nextOverrides;
  writeDb(db);
  res.json(sanitizeProviderSummary(getEffectiveProviderState()));
});

app.post('/api/providers/test', async (_req, res) => {
  const state = getEffectiveProviderState();
  const results = await Promise.all(
    state.order.map((id) => probeProvider(id, state.providers[id]))
  );
  res.json({
    testedAt: new Date().toISOString(),
    results,
    deterministicFallback: {
      provider: 'deterministic',
      model: 'ContractIQ-RuleEngine-v4',
      reachable: true,
      authValid: true,
      inferenceReady: true,
      httpCode: 200,
      latencyMs: 18,
      message: 'Always available offline fallback',
    },
  });
});

app.get('/api/playbook', (_req, res) => {
  const db = readDb();
  res.json(db.playbook);
});

app.put('/api/playbook', (req, res) => {
  const db = readDb();
  db.playbook = { ...db.playbook, ...(req.body || {}) };
  writeDb(db);
  res.json(db.playbook);
});

app.post('/api/contracts/extract-file', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    let extractedText = '';

    if (ext === '.pdf') {
      const parsed = await pdfParse(req.file.buffer);
      extractedText = parsed.text || '';
    } else if (ext === '.docx') {
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      extractedText = result.value || '';
    } else {
      extractedText = req.file.buffer.toString('utf8');
    }

    if (!extractedText.trim()) {
      return res.status(422).json({ error: 'Could not extract readable text from uploaded document.' });
    }

    res.json({
      filename: req.file.originalname,
      bytes: req.file.size,
      extractedLength: extractedText.length,
      text: extractedText.trim(),
    });
  } catch (err) {
    res.status(500).json({ error: `Document extraction failed: ${err.message}` });
  }
});

app.post('/api/migration/assess', (req, res) => {
  const { items } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Provide at least one contract item to assess.' });
  }
  const db = readDb();
  const assessed = assessMigrationReadiness(items, db.contracts, db.playbook);
  const vaultMsas = db.contracts
    .filter((c) => c.docType === 'MSA')
    .map((c) => ({
      id: c.id,
      title: c.title,
      counterparty: c.parties?.counterparty || 'Unknown Counterparty',
    }));

  res.json({
    assessedAt: new Date().toISOString(),
    vaultMsas,
    summary: {
      total: assessed.length,
      ready: assessed.filter((a) => a.readiness === 'ready').length,
      fixable: assessed.filter((a) => a.readiness === 'fixable').length,
      needsReview: assessed.filter((a) => a.readiness === 'needs_review').length,
      duplicates: assessed.filter((a) => a.readiness === 'duplicate').length,
      orphanedParents: assessed.filter((a) => a.orphanedParent).length,
    },
    items: assessed,
  });
});

app.post('/api/migration/commit', async (req, res) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Select at least one clean contract to migrate.' });
    }

    const db = readDb();
    const providerState = getEffectiveProviderState();
    const knownHashes = new Set();
    for (const c of db.contracts) {
      knownHashes.add(computeNormalizedSha256(c.rawText || c.title));
      if (c.migratedFrom?.sourceSha256) knownHashes.add(c.migratedFrom.sourceSha256);
    }

    const committedContracts = [];
    const skippedDuplicates = [];
    const skippedInvalid = [];

    for (const item of items) {
      const rawText = (item.text || '').trim();
      if (rawText.length < 30) {
        skippedInvalid.push({ title: item.title || 'Unnamed', reason: 'Document text too short (<30 chars)' });
        continue;
      }

      const rawSha = computeNormalizedSha256(rawText);
      const { text: repairedText, repairedFields } = applyMigrationRepairsToText(rawText, item.repairs);
      const effectiveSha = computeNormalizedSha256(repairedText);

      if (knownHashes.has(rawSha) || knownHashes.has(effectiveSha)) {
        skippedDuplicates.push({
          title: item.title || 'Unnamed',
          sha256Prefix: rawSha.slice(0, 16),
          reason: 'Exact SHA-256 already present in Vault or batch',
        });
        continue;
      }

      const result = await runWithFallback({
        text: repairedText,
        title: item.title?.trim(),
        playbook: db.playbook,
        providerState,
        docTypeOverride: item.docTypeOverride,
      });

      if (result.isLikelyContract === false) {
        skippedInvalid.push({
          title: item.title || 'Non-Contract',
          reason: result.confidenceWarning || 'Failed contract structure check',
        });
        continue;
      }

      knownHashes.add(rawSha);
      knownHashes.add(effectiveSha);

      const now = new Date().toISOString();
      const newId = `ciq-${Math.floor(1050 + Math.random() * 8900)}`;
      const record = {
        id: newId,
        createdAt: now,
        updatedAt: now,
        rawText: repairedText,
        ...result,
        residualRiskScore: result.overallRiskScore,
        migratedFrom: {
          sourceTitle: item.title || result.title,
          sourceSha256: rawSha,
          parentMsaId: item.repairs?.parentMsaId || item.parentMsaId || null,
          parentMsaTitle: item.repairs?.parentMsaTitle || item.parentMsaTitle || null,
          repairedFields,
          migratedAt: now,
        },
        auditLog: [
          {
            id: `evt-${Date.now()}-${Math.floor(Math.random() * 999)}-0`,
            timestamp: now,
            actor: 'Migration Readiness Engine',
            stage: '00 Legacy Migration -> Vault',
            action:
              repairedFields.length > 0
                ? `Migrated from archive (${rawSha.slice(0, 12)}) with repaired fields: ${repairedFields.join(', ')}`
                : `Migrated from legacy archive (${rawSha.slice(0, 12)})`,
          },
          {
            id: `evt-${Date.now()}-${Math.floor(Math.random() * 999)}-1`,
            timestamp: now,
            actor: `${result.activeProvider} (${result.activeModel})`,
            stage: '02-04 Extraction & Redlines',
            action: `Processed ${result.clauses.length} clauses; Risk ${result.overallRiskScore}/100 (${result.riskGrade}); ${result.obligations.length} deadlines synced`,
          },
        ],
      };

      db.contracts.unshift(record);
      committedContracts.push(record);
    }

    if (committedContracts.length > 0) {
      writeDb(db);
    }

    res.status(committedContracts.length > 0 ? 201 : 200).json({
      committedContracts,
      skippedDuplicates,
      skippedInvalid,
    });
  } catch (err) {
    res.status(500).json({ error: `Migration commit error: ${err.message}` });
  }
});

app.get('/api/contracts', (_req, res) => {
  const db = readDb();
  res.json(db.contracts);
});

app.get('/api/contracts/:id', (req, res) => {
  const db = readDb();
  const found = db.contracts.find((c) => c.id === req.params.id);
  if (!found) return res.status(404).json({ error: 'Contract not found' });
  res.json(found);
});

app.delete('/api/contracts/:id', (req, res) => {
  const db = readDb();
  const next = db.contracts.filter((c) => c.id !== req.params.id);
  if (next.length === db.contracts.length) {
    return res.status(404).json({ error: 'Contract not found' });
  }
  db.contracts = next;
  writeDb(db);
  res.json({ deleted: true, id: req.params.id });
});

app.post('/api/pipeline/run', async (req, res) => {
  try {
    const { text, title, docTypeOverride } = req.body || {};
    if (!text || typeof text !== 'string' || text.trim().length < 30) {
      return res.status(400).json({ error: 'Please provide contract text (at least 30 characters).' });
    }

    const db = readDb();
    const providerState = getEffectiveProviderState();
    const result = await runWithFallback({
      text: text.trim(),
      title: title?.trim(),
      playbook: db.playbook,
      providerState,
      docTypeOverride,
    });

    const now = new Date().toISOString();
    const newId = `ciq-${Math.floor(1050 + Math.random() * 8900)}`;
    const record = {
      id: newId,
      createdAt: now,
      updatedAt: now,
      rawText: text.trim(),
      ...result,
      residualRiskScore: result.overallRiskScore,
      auditLog: [
        {
          id: `evt-${Date.now()}-1`,
          timestamp: now,
          actor: 'ContractIQ Intake',
          stage: '01 Intake & Classification',
          action: `Ingested ${result.docType} (${result.sha256Prefix})`,
        },
        {
          id: `evt-${Date.now()}-2`,
          timestamp: now,
          actor: `${result.activeProvider} (${result.activeModel})`,
          stage: '02-04 Extraction & Redlines',
          action: `Processed ${result.clauses.length} clauses; Risk ${result.overallRiskScore}/100 (${result.riskGrade})`,
        },
        {
          id: `evt-${Date.now()}-3`,
          timestamp: now,
          actor: 'Governance Router',
          stage: '05 Approval Matrix',
          action: `Routed to ${result.approvals.map((a) => a.role).join(', ')}`,
        },
      ],
    };

    db.contracts.unshift(record);
    writeDb(db);
    res.status(201).json(record);
  } catch (err) {
    res.status(500).json({ error: `Pipeline execution error: ${err.message}` });
  }
});

app.post('/api/contracts/:id/re-run', async (req, res) => {
  try {
    const db = readDb();
    const idx = db.contracts.findIndex((c) => c.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Contract not found' });

    const existing = db.contracts[idx];
    const providerState = getEffectiveProviderState();
    const result = await runWithFallback({
      text: existing.rawText,
      title: existing.title,
      playbook: db.playbook,
      providerState,
    });

    const now = new Date().toISOString();
    const updated = {
      ...existing,
      ...result,
      updatedAt: now,
      residualRiskScore: result.overallRiskScore,
      auditLog: [
        {
          id: `evt-${Date.now()}`,
          timestamp: now,
          actor: `${result.activeProvider} (${result.activeModel})`,
          stage: 'Pipeline Re-evaluation',
          action: `Re-scored against updated playbook (${db.playbook.name})`,
        },
        ...(existing.auditLog || []),
      ],
    };
    db.contracts[idx] = updated;
    writeDb(db);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/contracts/:id/redlines/:clauseId', (req, res) => {
  const db = readDb();
  const contract = db.contracts.find((c) => c.id === req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contract not found' });

  const clause = contract.clauses.find((cl) => cl.id === req.params.clauseId);
  if (!clause) return res.status(404).json({ error: 'Clause not found' });

  const { redlineStatus, proposedText } = req.body || {};
  if (typeof proposedText === 'string' && proposedText.trim()) {
    clause.proposedText = proposedText.trim();
    clause.diff = computeWordDiff(clause.originalText, clause.proposedText);
  }
  if (['pending', 'accepted', 'rejected'].includes(redlineStatus)) {
    clause.redlineStatus = redlineStatus;
  }

  const now = new Date().toISOString();
  contract.residualRiskScore = recalculateResidualRisk(contract);
  contract.updatedAt = now;

  const pendingRedlines = contract.clauses.filter((c) => c.redlineStatus === 'pending').length;
  if (pendingRedlines === 0 && contract.execution.stage === 'Redlining') {
    contract.execution.stage = 'Pending Approval';
  }

  contract.auditLog.unshift({
    id: `evt-${Date.now()}`,
    timestamp: now,
    actor: 'Legal Reviewer',
    stage: '04 Redline Studio',
    action: `Section ${clause.sectionNumber} (${clause.heading}) marked ${clause.redlineStatus}`,
  });

  writeDb(db);
  res.json(contract);
});

app.patch('/api/contracts/:id/approvals/:roleId', (req, res) => {
  const db = readDb();
  const contract = db.contracts.find((c) => c.id === req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contract not found' });

  const gate = contract.approvals.find((a) => a.id === req.params.roleId);
  if (!gate) return res.status(404).json({ error: 'Approval gate not found' });

  const { status, comment } = req.body || {};
  if (!['pending', 'approved', 'revision_requested'].includes(status)) {
    return res.status(400).json({ error: 'Invalid approval status' });
  }

  const now = new Date().toISOString();
  gate.status = status;
  gate.updatedAt = now;
  if (typeof comment === 'string') gate.comment = comment.trim();

  const allApproved = contract.approvals.every((a) => a.status === 'approved');
  if (allApproved && contract.execution.stage !== 'Executed') {
    contract.execution.stage = 'Ready for Signature';
  } else if (status === 'revision_requested') {
    contract.execution.stage = 'Redlining';
  }

  contract.updatedAt = now;
  contract.auditLog.unshift({
    id: `evt-${Date.now()}`,
    timestamp: now,
    actor: gate.assignee,
    stage: '05 Approval Matrix',
    action: `${gate.role} set status to ${status}${gate.comment ? ` — "${gate.comment}"` : ''}`,
  });

  writeDb(db);
  res.json(contract);
});

app.post('/api/contracts/:id/approvals/route', (req, res) => {
  const db = readDb();
  const contract = db.contracts.find((c) => c.id === req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contract not found' });

  const { gateId, department, assignee, reason } = req.body || {};
  if (!department || typeof department !== 'string' || !department.trim()) {
    return res.status(400).json({ error: 'Select a target department to route to.' });
  }

  const deptClean = department.trim();
  const ownerClean =
    typeof assignee === 'string' && assignee.trim()
      ? assignee.trim()
      : `${deptClean} Reviewer`;
  const now = new Date().toISOString();

  if (!Array.isArray(contract.approvals)) {
    contract.approvals = [];
  }

  if (gateId) {
    const existing = contract.approvals.find((a) => a.id === gateId);
    if (!existing) {
      return res.status(404).json({ error: 'Approval gate not found' });
    }
    const previousRole = existing.role;
    existing.role = deptClean;
    existing.assignee = ownerClean;
    existing.status = 'pending';
    existing.updatedAt = now;
    existing.triggerReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : `Re-routed from ${previousRole} for ${deptClean} approval`;
    existing.comment = `Re-routed to ${deptClean}`;

    if (contract.execution.stage !== 'Executed') {
      contract.execution.stage = 'Pending Approval';
    }

    contract.auditLog.unshift({
      id: `evt-${Date.now()}`,
      timestamp: now,
      actor: 'Workflow Router',
      stage: '05 Department Routing',
      action: `Re-routed "${previousRole}" -> ${deptClean} (${ownerClean})`,
    });
  } else {
    const newGate = {
      id: `role-dept-${Date.now().toString().slice(-4)}`,
      role: deptClean,
      assignee: ownerClean,
      required: true,
      triggerReason:
        typeof reason === 'string' && reason.trim()
          ? reason.trim()
          : `Manually routed to ${deptClean} for department approval`,
      status: 'pending',
      updatedAt: now,
      comment: `Routed to ${deptClean}`,
    };
    contract.approvals.push(newGate);
    if (contract.execution.stage === 'Ready for Signature') {
      contract.execution.stage = 'Pending Approval';
    }
    contract.auditLog.unshift({
      id: `evt-${Date.now()}`,
      timestamp: now,
      actor: 'Workflow Router',
      stage: '05 Department Routing',
      action: `Routed contract to ${deptClean} (${ownerClean})`,
    });
  }

  contract.updatedAt = now;
  writeDb(db);
  res.json(contract);
});

app.post('/api/contracts/:id/execute', (req, res) => {
  const db = readDb();
  const contract = db.contracts.find((c) => c.id === req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contract not found' });

  const { partyIndex, reviewerName } = req.body || {};
  const now = new Date().toISOString();
  const actorName =
    typeof reviewerName === 'string' && reviewerName.trim()
      ? reviewerName.trim()
      : 'Authorized Reviewer';

  if (typeof partyIndex === 'number' && contract.execution.signers[partyIndex]) {
    contract.execution.signers[partyIndex].signed = true;
    contract.execution.signers[partyIndex].signedAt = now;
  } else {
    contract.approvals = (contract.approvals || []).map((gate) => ({
      ...gate,
      status: 'approved',
      updatedAt: gate.updatedAt || now,
      comment: gate.comment || `Verified and signed off by ${actorName}`,
    }));
    contract.execution.signers = contract.execution.signers.map((s, idx) => ({
      ...s,
      signerName: idx === 0 && reviewerName?.trim() ? actorName : s.signerName,
      signed: true,
      signedAt: s.signedAt || now,
    }));
  }

  const allSigned = contract.execution.signers.every((s) => s.signed);
  contract.execution.stage = allSigned ? 'Executed' : 'Partially Signed';
  if (allSigned) contract.execution.executedAt = now;
  contract.residualRiskScore = recalculateResidualRisk(contract);
  contract.updatedAt = now;

  contract.auditLog.unshift({
    id: `evt-${Date.now()}`,
    timestamp: now,
    actor: actorName,
    stage: '06 Execution & Ledger',
    action: allSigned
      ? `Executed and finalized by ${actorName} (${contract.sha256Prefix})`
      : `Counterparty signature recorded`,
  });

  writeDb(db);
  res.json(contract);
});

app.get('/api/obligations', (_req, res) => {
  const db = readDb();
  const rows = [];
  for (const c of db.contracts) {
    for (const ob of c.obligations || []) {
      rows.push({
        ...ob,
        contractId: c.id,
        contractTitle: c.title,
        counterparty: c.parties?.counterparty || '',
        contractStage: c.execution?.stage || 'In Review',
      });
    }
  }
  rows.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  res.json(rows);
});

app.patch('/api/contracts/:id/obligations/:obId', (req, res) => {
  const db = readDb();
  const contract = db.contracts.find((c) => c.id === req.params.id);
  if (!contract) return res.status(404).json({ error: 'Contract not found' });

  const ob = (contract.obligations || []).find((o) => o.id === req.params.obId);
  if (!ob) return res.status(404).json({ error: 'Obligation not found' });

  const { status } = req.body || {};
  if (['pending', 'completed', 'at_risk'].includes(status)) {
    ob.status = status;
  }
  const now = new Date().toISOString();
  contract.updatedAt = now;
  contract.auditLog.unshift({
    id: `evt-${Date.now()}`,
    timestamp: now,
    actor: 'Obligation Tracker',
    stage: '07 Obligations & Renewals',
    action: `Marked "${ob.title}" as ${ob.status}`,
  });

  writeDb(db);
  res.json(contract);
});

// Serve built production frontend when dist exists
const distDir = path.join(__dirname, '..', 'dist');
if (process.env.NODE_ENV === 'production' && fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`ContractIQ CLM server listening on http://localhost:${PORT}`);
  });
}

export default app;

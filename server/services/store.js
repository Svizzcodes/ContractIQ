import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_CONTRACTS } from '../data/sampleContracts.js';
import {
  DEFAULT_PLAYBOOK,
  runDeterministicCLMPipeline,
} from './clmDeterministicEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.VERCEL
  ? '/tmp/contractiq-db.json'
  : path.join(__dirname, '..', 'data', 'db.json');

function buildInitialSeed() {
  const playbook = { ...DEFAULT_PLAYBOOK };
  const seeded = SAMPLE_CONTRACTS.slice(0, 4).map((sample, idx) => {
    const analysis = runDeterministicCLMPipeline({
      text: sample.text,
      title: sample.title,
      playbook,
      docTypeOverride: sample.docType,
    });

    // Give each seeded contract a realistic lifecycle stage
    const stageByIdx = ['Redlining', 'Pending Approval', 'Executed', 'In Review'][idx] || 'Redlining';
    if (stageByIdx === 'Executed') {
      analysis.clauses = analysis.clauses.map((c) =>
        c.redlineStatus === 'pending' ? { ...c, redlineStatus: 'accepted' } : c
      );
      analysis.approvals = analysis.approvals.map((a) => ({
        ...a,
        status: 'approved',
        updatedAt: '2026-12-10T14:22:00Z',
        comment: 'Approved with standard DPA addendum.',
      }));
      analysis.execution = {
        stage: 'Executed',
        executedAt: '2026-12-11T17:05:00Z',
        signers: analysis.execution.signers.map((s) => ({
          ...s,
          signed: true,
          signedAt: '2026-12-11T17:05:00Z',
        })),
      };
    } else if (stageByIdx === 'Pending Approval') {
      analysis.clauses = analysis.clauses.map((c, cIdx) =>
        c.redlineStatus === 'pending' && cIdx % 2 === 0 ? { ...c, redlineStatus: 'accepted' } : c
      );
      if (analysis.approvals[0]) {
        analysis.approvals[0].status = 'approved';
        analysis.approvals[0].updatedAt = '2026-12-13T09:15:00Z';
        analysis.approvals[0].comment = 'Residuals clause struck; ready for final sign-off.';
      }
      analysis.execution.stage = 'Pending Approval';
    } else {
      analysis.execution.stage = stageByIdx;
    }

    const now = new Date(Date.now() - idx * 86400000 * 2).toISOString();
    return {
      id: `ciq-${1040 + idx}`,
      createdAt: now,
      updatedAt: now,
      rawText: sample.text,
      ...analysis,
      activeProvider: 'deterministic',
      activeModel: 'ContractIQ-RuleEngine-v4',
      providerTrace: [
        {
          provider: 'deterministic',
          model: 'ContractIQ-RuleEngine-v4',
          status: 'succeeded',
          httpCode: 200,
          latencyMs: analysis.stageTimings.totalMs,
          detail: 'Pre-indexed workspace contract',
        },
      ],
      auditLog: [
        {
          id: `evt-${idx}-1`,
          timestamp: now,
          actor: 'ContractIQ Pipeline',
          stage: '01 Intake & Classification',
          action: `Ingested ${sample.docType} (${analysis.sha256Prefix})`,
        },
        {
          id: `evt-${idx}-2`,
          timestamp: now,
          actor: 'Playbook Engine',
          stage: '03 Risk & Playbook Scoring',
          action: `Scored risk ${analysis.overallRiskScore}/100 (${analysis.riskGrade}) against ${playbook.name}`,
        },
      ],
    };
  });

  return {
    playbook,
    contracts: seeded,
    providerOverrides: null,
  };
}

function ensureDb() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const seed = buildInitialSeed();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    const seed = buildInitialSeed();
    fs.writeFileSync(DB_PATH, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

export function readDb() {
  return ensureDb();
}

export function writeDb(data) {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function getEffectiveProviderState() {
  const db = readDb();
  const overrides = db.providerOverrides || {};
  return {
    order: overrides.order || ['gemini', 'openai', 'grok'],
    providers: {
      gemini: {
        id: 'gemini',
        label: 'Google Gemini',
        enabled: overrides.providers?.gemini?.enabled ?? true,
        model: overrides.providers?.gemini?.model || process.env.GEMINI_MODEL || 'gemini-2.5-flash',
        apiKey:
          overrides.providers?.gemini?.apiKey !== undefined
            ? overrides.providers.gemini.apiKey
            : process.env.GEMINI_API_KEY || '',
      },
      openai: {
        id: 'openai',
        label: 'OpenAI GPT',
        enabled: overrides.providers?.openai?.enabled ?? true,
        model: overrides.providers?.openai?.model || process.env.OPENAI_MODEL || 'gpt-4.1-mini',
        apiKey:
          overrides.providers?.openai?.apiKey !== undefined
            ? overrides.providers.openai.apiKey
            : process.env.OPENAI_API_KEY || '',
      },
      grok: {
        id: 'grok',
        label: 'xAI Grok',
        enabled: overrides.providers?.grok?.enabled ?? true,
        model: overrides.providers?.grok?.model || process.env.GROK_MODEL || 'grok-3-mini',
        apiKey:
          overrides.providers?.grok?.apiKey !== undefined
            ? overrides.providers.grok.apiKey
            : process.env.GROK_API_KEY || '',
      },
    },
  };
}

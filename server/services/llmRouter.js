import {
  computeWordDiff,
  runDeterministicCLMPipeline,
  DEFAULT_PLAYBOOK,
} from './clmDeterministicEngine.js';

export function maskSecret(key) {
  if (!key || typeof key !== 'string') return '';
  const trimmed = key.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 10) return '••••' + trimmed.slice(-3);
  return `${trimmed.slice(0, 5)}••••${trimmed.slice(-4)}`;
}

const DEFAULT_CHAIN = ['gemini', 'openai', 'grok'];

function buildPrompt(text, title, playbook) {
  const activeCustom = (playbook.customRules || []).filter((r) => r.enabled);
  const customRuleBlock = activeCustom.length
    ? `\nCOMPANY KNOWLEDGE BASE RULES:\n${activeCustom
        .map((r) => `- [${r.riskLevel}] ${r.title}: ${r.requirement}`)
        .join('\n')}`
    : '';

  return `You are ContractIQ's senior commercial legal analyst. Analyze this contract against the corporate playbook and return ONLY valid JSON matching the schema below.

PLAYBOOK RULES:
- Name: ${playbook.name}
- Minimum Liability Cap: ${playbook.minLiabilityMonths} months of fees (mutual parity required)
- Max Renewal Notice Window: ${playbook.maxRenewalNoticeDays} days (Auto-renewal allowed: ${playbook.allowAutoRenewal})
- Minimum Payment Terms: Net ${playbook.minPaymentNetDays}
- Preferred Governing Law: ${playbook.preferredGoverningLaw}
- Max Breach Notification: ${playbook.maxBreachNotificationHours} hours
- Mutual Indemnity Required: ${playbook.requireMutualIndemnity}
- Termination for Convenience Required: ${playbook.requireTerminationForConvenience}${customRuleBlock}

REQUIRED JSON SCHEMA:
{
  "title": "string",
  "docType": "MSA | NDA | DPA | SOW | License | Commercial Agreement",
  "counterparty": "string",
  "estimatedValue": number,
  "governingLaw": "string",
  "executiveSummary": "2-3 crisp sentences summarizing risk and key deviations",
  "missingClauses": ["string"],
  "clauses": [
    {
      "sectionNumber": "string",
      "heading": "string",
      "category": "string",
      "originalText": "verbatim clause text",
      "proposedText": "improved counter-proposal or verbatim if compliant",
      "riskLevel": "Low | Medium | High | Critical",
      "riskScore": number,
      "playbookStatus": "Compliant | Deviation | Violation",
      "ruleViolated": "string or null",
      "issueSummary": "string",
      "rationale": "string"
    }
  ]
}

CONTRACT TITLE: ${title || 'Uploaded Agreement'}
CONTRACT TEXT:
${text.slice(0, 14000)}`;
}

async function callGemini({ apiKey, model, prompt, timeoutMs = 12000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json',
        },
      }),
    });
    const bodyText = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(bodyText);
        msg = parsed?.error?.message || msg;
      } catch {
        // ignore parse error
      }
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    const data = JSON.parse(bodyText);
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return JSON.parse(rawText);
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAICompatible({ endpoint, apiKey, model, prompt, timeoutMs = 12000 }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.15,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: 'You are an expert enterprise contract analyst. Respond only with valid JSON.' },
          { role: 'user', content: prompt },
        ],
      }),
    });
    const bodyText = await res.text();
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(bodyText);
        msg = parsed?.error?.message || parsed?.error || msg;
      } catch {
        // ignore
      }
      const err = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
      err.status = res.status;
      throw err;
    }
    const data = JSON.parse(bodyText);
    const rawText = data?.choices?.[0]?.message?.content || '';
    return JSON.parse(rawText);
  } finally {
    clearTimeout(timer);
  }
}

export async function runWithFallback({
  text,
  title,
  playbook = DEFAULT_PLAYBOOK,
  providerState,
  docTypeOverride,
}) {
  const baseline = runDeterministicCLMPipeline({ text, title, playbook, docTypeOverride });
  const order = providerState?.order?.length ? providerState.order : DEFAULT_CHAIN;
  const prompt = buildPrompt(text, title, playbook);
  const trace = [];

  for (const providerId of order) {
    const cfg = providerState?.providers?.[providerId];
    if (!cfg || !cfg.enabled) {
      trace.push({
        provider: providerId,
        model: cfg?.model || 'n/a',
        status: 'skipped',
        httpCode: null,
        latencyMs: 0,
        detail: 'Disabled in fallback chain',
      });
      continue;
    }

    const apiKey = (cfg.apiKey || '').trim();
    if (!apiKey || apiKey.includes('...')) {
      trace.push({
        provider: providerId,
        model: cfg.model,
        status: 'skipped',
        httpCode: null,
        latencyMs: 0,
        detail: apiKey.includes('...')
          ? 'Masked placeholder key detected (paste full secret key to activate)'
          : 'No API key configured',
      });
      continue;
    }

    const started = Date.now();
    try {
      let llmJson;
      if (providerId === 'gemini') {
        llmJson = await callGemini({ apiKey, model: cfg.model, prompt });
      } else if (providerId === 'openai') {
        llmJson = await callOpenAICompatible({
          endpoint: 'https://api.openai.com/v1/chat/completions',
          apiKey,
          model: cfg.model,
          prompt,
        });
      } else if (providerId === 'grok') {
        llmJson = await callOpenAICompatible({
          endpoint: 'https://api.x.ai/v1/chat/completions',
          apiKey,
          model: cfg.model,
          prompt,
        });
      }

      const latencyMs = Date.now() - started;
      if (llmJson && Array.isArray(llmJson.clauses) && llmJson.clauses.length > 0) {
        trace.push({
          provider: providerId,
          model: cfg.model,
          status: 'succeeded',
          httpCode: 200,
          latencyMs,
          detail: `Structured CLM extraction completed via ${providerId} (${cfg.model})`,
        });

        const mergedClauses = llmJson.clauses.map((c, idx) => {
          const orig = c.originalText || baseline.clauses[idx]?.originalText || '';
          const prop = c.proposedText || orig;
          const hasRedline = prop.trim() !== orig.trim();
          return {
            id: `clause-${idx + 1}`,
            sectionNumber: String(c.sectionNumber || idx + 1),
            heading: c.heading || c.category || 'Contract Clause',
            category: c.category || 'Commercial Scope',
            originalText: orig,
            proposedText: prop,
            diff: hasRedline ? computeWordDiff(orig, prop) : [{ type: 'equal', value: orig }],
            riskLevel: ['Low', 'Medium', 'High', 'Critical'].includes(c.riskLevel) ? c.riskLevel : 'Medium',
            riskScore: typeof c.riskScore === 'number' ? Math.max(5, Math.min(99, Math.round(c.riskScore))) : 45,
            playbookStatus: c.playbookStatus || (hasRedline ? 'Deviation' : 'Compliant'),
            ruleViolated: c.ruleViolated || null,
            issueSummary: c.issueSummary || 'Reviewed by AI legal engine.',
            rationale: c.rationale || 'Standardized to corporate playbook.',
            redlineStatus: hasRedline ? 'pending' : 'not_needed',
          };
        });

        return {
          ...baseline,
          title: llmJson.title || baseline.title,
          docType: llmJson.docType || baseline.docType,
          parties: {
            customer: baseline.parties.customer,
            counterparty: llmJson.counterparty || baseline.parties.counterparty,
          },
          estimatedValue:
            typeof llmJson.estimatedValue === 'number' && llmJson.estimatedValue > 0
              ? llmJson.estimatedValue
              : baseline.estimatedValue,
          governingLaw: llmJson.governingLaw || baseline.governingLaw,
          executiveSummary: llmJson.executiveSummary || baseline.executiveSummary,
          missingClauses: Array.isArray(llmJson.missingClauses) ? llmJson.missingClauses : baseline.missingClauses,
          clauses: mergedClauses,
          activeProvider: providerId,
          activeModel: cfg.model,
          providerTrace: trace,
        };
      }

      trace.push({
        provider: providerId,
        model: cfg.model,
        status: 'failed',
        httpCode: 200,
        latencyMs,
        detail: 'Returned incomplete clause schema; falling back to next tier',
      });
    } catch (err) {
      trace.push({
        provider: providerId,
        model: cfg.model,
        status: 'failed',
        httpCode: err.status || null,
        latencyMs: Date.now() - started,
        detail: String(err.message || err).slice(0, 180),
      });
    }
  }

  // Tier 4 fallback: Deterministic Legal Engine
  trace.push({
    provider: 'deterministic',
    model: 'ContractIQ-RuleEngine-v4',
    status: 'succeeded',
    httpCode: 200,
    latencyMs: baseline.stageTimings.totalMs,
    detail: 'All external LLM providers unavailable; executed via local deterministic legal playbook engine',
  });

  return {
    ...baseline,
    activeProvider: 'deterministic',
    activeModel: 'ContractIQ-RuleEngine-v4',
    providerTrace: trace,
  };
}

export async function probeProvider(providerId, cfg) {
  const apiKey = (cfg?.apiKey || '').trim();
  if (!apiKey || apiKey.includes('...')) {
    return {
      provider: providerId,
      model: cfg?.model || '',
      reachable: false,
      authValid: false,
      inferenceReady: false,
      httpCode: null,
      latencyMs: 0,
      message: apiKey.includes('...')
        ? 'Masked key placeholder (sk-...ZaIA); supply full key to enable live inference'
        : 'Not configured',
    };
  }

  const started = Date.now();
  try {
    if (providerId === 'gemini') {
      await callGemini({
        apiKey,
        model: cfg.model,
        prompt: 'Return JSON {"ok":true}',
        timeoutMs: 8000,
      });
    } else if (providerId === 'openai') {
      await callOpenAICompatible({
        endpoint: 'https://api.openai.com/v1/chat/completions',
        apiKey,
        model: cfg.model,
        prompt: 'Return JSON {"ok":true}',
        timeoutMs: 8000,
      });
    } else if (providerId === 'grok') {
      await callOpenAICompatible({
        endpoint: 'https://api.x.ai/v1/chat/completions',
        apiKey,
        model: cfg.model,
        prompt: 'Return JSON {"ok":true}',
        timeoutMs: 8000,
      });
    }

    return {
      provider: providerId,
      model: cfg.model,
      reachable: true,
      authValid: true,
      inferenceReady: true,
      httpCode: 200,
      latencyMs: Date.now() - started,
      message: 'Live inference verified (200 OK)',
    };
  } catch (err) {
    return {
      provider: providerId,
      model: cfg.model,
      reachable: true,
      authValid: err.status !== 401 && err.status !== 400,
      inferenceReady: false,
      httpCode: err.status || null,
      latencyMs: Date.now() - started,
      message: String(err.message || err).slice(0, 180),
    };
  }
}

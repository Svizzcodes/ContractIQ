import type { DiffToken } from '../types/clm';

export interface HighlightSegment {
  text: string;
  tone?: 'red' | 'green';
}

const RISK_PATTERNS: RegExp[] = [
  /\bthree\s*\(\s*3\s*\)\s*months?\b/gi,
  /\bone\s*\(\s*1\s*\)\s*month\b/gi,
  /\b\d+\s*-?\s*months?\b/gi,
  /\b(?:unlimited|uncapped)\b/gi,
  /\bmonetary\s+cap\b/gi,
  /\bautomatically\s+renew\b/gi,
  /\bevergreen\b/gi,
  /\bnine\s+percent\b/gi,
  /\b\d+(?:\.\d+)?%(?!\w)/gi,
  /\bnet\s*(?:7|10|15)\b/gi,
  /\b(?:ninety|fourteen|seven|five)\s*\(\s*\d+\s*\)\s*(?:days|business\s+days|calendar\s+days|years)\b/gi,
  /\bone\s+hundred\s+eighty\s*\(\s*180\s*\)\s*days\b/gi,
  /\b(?:no\s+intellectual\s+property|residual\s*rights|residuals)\b/gi,
  /\bcapped\s+at\s+\$[\d,]+\b/gi,
  /\bwithout\s+(?:prior\s+written\s+consent|advance\s+email\s+notice|notice)\b/gi,
  /\bmodel\s+training\b/gi,
  /\bin\s+perpetuity\b/gi,
  /\bstrictly\s+prohibited\b/gi,
  /\bintra-group\s+compliance\b/gi,
  /\bneither\s+party\s+may\s+terminate\b/gi,
  /\bmay\s+not\s+terminate\b/gi,
  /\bdeemed\s+acceptance\b/gi,
  /\bbest-efforts\b/gi,
  /\bno\s+guaranteed\b/gi,
  /\bfull\s+ownership\b/gi,
  /\bexclusive\s+(?:intellectual\s+)?property\b/gi,
  /\b(?:state\s+of\s+(?:nevada|new\s+york|texas|california)|clark\s+county)\b/gi,
  /\bbinding\s+arbitration\b/gi,
];

const SAFER_PATTERNS: RegExp[] = [
  /\btwelve\s*\(\s*12\s*\)\s*months?\b/gi,
  /\b12\s+months?\b/gi,
  /\beach\s+party(?:'s|’s)\b/gi,
  /\bmutual\s+liability\s+cap\b/gi,
  /\bmutual\s+written\s+(?:amendment|consent)\b/gi,
  /\bnet\s*30\b/gi,
  /\btwenty-four\s*\(\s*24\s*\)\s*hours\b/gi,
  /\b24\s+hours\b/gi,
  /\bfifteen\s*\(\s*15\s*\)\s*business\s+days\b/gi,
  /\bthree\s*\(\s*3\s*\)\s*years\b/gi,
  /\b30\s*days\b/gi,
  /\bthirty\s*\(\s*30\s*\)\s*days\b/gi,
  /\b(?:1\.0|3|99\.9)%(?!\w)/gi,
  /\bnot\s+exceed\s+cpi\b/gi,
  /\bip\s+infringement\b/gi,
  /\bsoc\s*2\s*type\s*ii\b/gi,
  /\bnever\s+use\b/gi,
  /\beu\/uk\s+scc\b/gi,
  /\bannual\s+audit\b/gi,
  /\b15\s+days\b/gi,
  /\bpro-rata\s+(?:credits|refund)\b/gi,
  /\bterminate\s+(?:this\s+sow\s+)?for\s+(?:cause|convenience)\b/gi,
  /\bowned\s+exclusively\b/gi,
  /\beither\s+party\b/gi,
  /\ball\s+monetary\s+damages\b/gi,
  /\bregardless\s+of\s+memory\b/gi,
  /\b(?:state\s+of\s+delaware|wilmington,\s*delaware)\b/gi,
  /\baccepted\s+deliverables\b/gi,
];

interface Span {
  start: number;
  end: number;
}

function overlaps(candidate: Span, chosen: Span[]): boolean {
  return chosen.some(
    (item) => !(candidate.end <= item.start || candidate.start >= item.end)
  );
}

/**
 * Cap matched highlights to at most 2 concise non-overlapping phrases (max ~5 words each)
 * so clause cards stay clean and readable instead of noisy full-paragraph diff stripes.
 */
function pickSpotlightSpans(
  text: string,
  patterns: RegExp[],
  diffFallbackTerms: string[],
  maxSpots = 2
): Span[] {
  const chosen: Span[] = [];

  for (const regex of patterns) {
    if (chosen.length >= maxSpots) break;
    const re = new RegExp(regex.source, regex.flags);
    const match = re.exec(text);
    if (!match || !match[0]) continue;
    const span: Span = { start: match.index, end: match.index + match[0].length };
    if (!overlaps(span, chosen)) {
      chosen.push(span);
    }
  }

  if (chosen.length === 0 && diffFallbackTerms.length > 0) {
    for (const term of diffFallbackTerms) {
      if (chosen.length >= maxSpots) break;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`\\b${escaped}\\b`, 'i');
      const match = re.exec(text);
      if (!match || !match[0]) continue;
      const span: Span = { start: match.index, end: match.index + match[0].length };
      if (!overlaps(span, chosen)) {
        chosen.push(span);
      }
    }
  }

  return chosen.sort((a, b) => a.start - b.start);
}

function extractConciseDiffTerms(diff: DiffToken[] | undefined, targetType: 'remove' | 'add'): string[] {
  if (!diff || diff.length === 0) return [];
  const results: string[] = [];

  for (const token of diff) {
    if (token.type !== targetType) continue;
    const words = token.value
      .replace(/[.,;:()"]/g, ' ')
      .trim()
      .split(/\s+/)
      .filter((w) => w.length >= 3);
    if (words.length === 0) continue;
    if (words.length <= 3) {
      results.push(words.join(' '));
    } else {
      // Pick the first compact numeric/high-signal 2-word slice instead of whole clauses
      const numericIdx = words.findIndex((w) => /\d|%|\$/.test(w));
      if (numericIdx >= 0) {
        const start = Math.max(0, numericIdx - 1);
        results.push(words.slice(start, start + 2).join(' '));
      } else {
        results.push(words.slice(0, 2).join(' '));
      }
    }
    if (results.length >= 4) break;
  }

  return results;
}

export function buildClauseSpotlightSegments(
  text: string,
  tone: 'red' | 'green',
  diff?: DiffToken[]
): HighlightSegment[] {
  if (!text) return [];
  const patterns = tone === 'red' ? RISK_PATTERNS : SAFER_PATTERNS;
  const fallbackTerms = extractConciseDiffTerms(diff, tone === 'red' ? 'remove' : 'add');
  const spans = pickSpotlightSpans(text, patterns, fallbackTerms, 2);

  if (spans.length === 0) {
    return [{ text }];
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;

  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start) });
    }
    segments.push({ text: text.slice(span.start, span.end), tone });
    cursor = span.end;
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }

  return segments;
}

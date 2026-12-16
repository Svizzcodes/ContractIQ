export type RouteView =
  | 'landing'
  | 'workbench'
  | 'repository'
  | 'obligations'
  | 'migration'
  | 'architecture';

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical';
export type RedlineStatus = 'pending' | 'accepted' | 'rejected' | 'not_needed';
export type ApprovalStatus = 'pending' | 'approved' | 'revision_requested';
export type ObligationStatus = 'pending' | 'completed' | 'at_risk';

export interface DiffToken {
  type: 'equal' | 'remove' | 'add';
  value: string;
}

export interface ContractClause {
  id: string;
  sectionNumber: string;
  heading: string;
  category: string;
  originalText: string;
  proposedText: string;
  diff: DiffToken[];
  riskLevel: RiskLevel;
  riskScore: number;
  playbookStatus: 'Compliant' | 'Deviation' | 'Violation';
  ruleViolated: string | null;
  issueSummary: string;
  rationale: string;
  redlineStatus: RedlineStatus;
}

export interface ApprovalGate {
  id: string;
  role: string;
  assignee: string;
  required: boolean;
  triggerReason: string;
  status: ApprovalStatus;
  updatedAt: string | null;
  comment: string;
}

export interface ObligationItem {
  id: string;
  title: string;
  owner: string;
  category: string;
  dueDate: string;
  sourceClause: string;
  description: string;
  status: ObligationStatus;
  contractId?: string;
  contractTitle?: string;
  counterparty?: string;
  contractStage?: string;
}

export interface ProviderAttempt {
  provider: string;
  model: string;
  status: 'succeeded' | 'failed' | 'skipped';
  httpCode: number | null;
  latencyMs: number;
  detail: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  stage: string;
  action: string;
}

export interface SignerRecord {
  party: string;
  signerName: string;
  signed: boolean;
  signedAt: string | null;
}

export interface ContractRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  rawText: string;
  title: string;
  docType: string;
  isLikelyContract?: boolean;
  confidence?: string;
  confidenceWarning?: string | null;
  parties: {
    customer: string;
    counterparty: string;
  };
  dates: {
    effectiveDate: string;
    expirationDate: string;
    termMonths: number;
  };
  estimatedValue: number;
  governingLaw: string;
  sha256Prefix: string;
  overallRiskScore: number;
  residualRiskScore?: number;
  riskGrade: string;
  missingClauses: string[];
  executiveSummary: string;
  clauses: ContractClause[];
  approvals: ApprovalGate[];
  execution: {
    stage: string;
    executedAt?: string;
    signers: SignerRecord[];
  };
  obligations: ObligationItem[];
  stageTimings: {
    intakeMs: number;
    extractionMs: number;
    playbookMs: number;
    redlineMs: number;
    routingMs: number;
    ledgerMs: number;
    obligationsMs: number;
    totalMs: number;
  };
  activeProvider: string;
  activeModel: string;
  providerTrace: ProviderAttempt[];
  auditLog: AuditEvent[];
  migratedFrom?: {
    sourceTitle: string;
    sourceSha256: string;
    parentMsaId?: string | null;
    parentMsaTitle?: string | null;
    repairedFields?: string[];
    migratedAt: string;
  };
}

export interface SampleContract {
  id: string;
  title: string;
  docType: string;
  isLikelyContract?: boolean;
  confidence?: string;
  confidenceWarning?: string | null;
  counterparty: string;
  estimatedValue: number;
  summaryHint: string;
  text: string;
}

export interface CustomPlaybookRule {
  id: string;
  title: string;
  keywords: string[];
  riskLevel: RiskLevel;
  requirement: string;
  guidance: string;
  enabled: boolean;
}

export interface PlaybookConfig {
  id: string;
  name: string;
  minLiabilityMonths: number;
  maxRenewalNoticeDays: number;
  allowAutoRenewal: boolean;
  minPaymentNetDays: number;
  preferredGoverningLaw: string;
  maxBreachNotificationHours: number;
  requireMutualIndemnity: boolean;
  requireTerminationForConvenience: boolean;
  cfoApprovalThresholdUsd: number;
  gcApprovalOnCritical: boolean;
  customRules?: CustomPlaybookRule[];
}

export interface ProviderInfo {
  id: 'gemini' | 'openai' | 'grok';
  label: string;
  enabled: boolean;
  model: string;
  configured: boolean;
  hasPlaceholder: boolean;
  maskedKey: string;
}

export interface ProviderSummary {
  order: ('gemini' | 'openai' | 'grok')[];
  providers: ProviderInfo[];
  deterministicFallback: {
    id: string;
    label: string;
    model: string;
    alwaysAvailable: boolean;
  };
}

export interface MigrationRepairs {
  counterparty?: string;
  effectiveDate?: string;
  termMonths?: number;
  estimatedValue?: number;
  governingLaw?: string;
  parentMsaId?: string;
  parentMsaTitle?: string;
}

export interface MigrationInputItem {
  title: string;
  text: string;
  docTypeOverride?: string;
  repairs?: MigrationRepairs;
}

export interface MigrationAssessmentItem {
  title: string;
  sha256Prefix: string;
  sha256Full?: string;
  readiness: 'ready' | 'fixable' | 'needs_review' | 'duplicate';
  isLikelyContract?: boolean;
  isDuplicate: boolean;
  duplicateSource?: 'vault' | 'batch' | null;
  duplicateOf?: string | null;
  orphanedParent: boolean;
  missingFields: string[];
  repairedFields?: string[];
  docType: string;
  counterparty: string;
  estimatedValue: number;
  governingLaw?: string;
  extractedDates?: {
    effectiveDate: string;
    expirationDate: string;
    termMonths: number;
    explicitDateFound: boolean;
    explicitTermFound: boolean;
  };
  riskScore: number;
  deadlinesCount?: number;
  parentMsaId?: string | null;
  parentMsaTitle?: string | null;
  summary: string;
  text: string;
  docTypeOverride?: string;
  repairs?: MigrationRepairs;
}

export interface MigrationVaultMsaRef {
  id: string;
  title: string;
  counterparty: string;
}

export interface MigrationAssessmentReport {
  assessedAt: string;
  vaultMsas?: MigrationVaultMsaRef[];
  summary: {
    total: number;
    ready: number;
    fixable: number;
    needsReview: number;
    duplicates: number;
    orphanedParents: number;
  };
  items: MigrationAssessmentItem[];
}

export interface MigrationCommitResult {
  committedContracts: ContractRecord[];
  skippedDuplicates: Array<{ title: string; sha256Prefix: string; reason: string }>;
  skippedInvalid: Array<{ title: string; reason: string }>;
}

export interface ProviderTestResult {
  provider: string;
  model: string;
  reachable: boolean;
  authValid: boolean;
  inferenceReady: boolean;
  httpCode: number | null;
  latencyMs: number;
  message: string;
}

import type {
  ApprovalStatus,
  ContractRecord,
  MigrationAssessmentReport,
  MigrationCommitResult,
  MigrationInputItem,
  ObligationItem,
  ObligationStatus,
  PlaybookConfig,
  ProviderSummary,
  ProviderTestResult,
  RedlineStatus,
  SampleContract,
} from '../types/clm';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options?.headers || {}),
    },
    ...options,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: unknown }).error)
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export const api = {
  getSamples: () => request<SampleContract[]>('/api/samples'),
  getContracts: () => request<ContractRecord[]>('/api/contracts'),
  getContract: (id: string) => request<ContractRecord>(`/api/contracts/${id}`),
  deleteContract: (id: string) => request<{ deleted: boolean }>(`/api/contracts/${id}`, { method: 'DELETE' }),

  extractFile: async (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ filename: string; bytes: number; extractedLength: number; text: string }>(
      '/api/contracts/extract-file',
      { method: 'POST', body: form }
    );
  },

  runPipeline: (payload: { text: string; title?: string; docTypeOverride?: string }) =>
    request<ContractRecord>('/api/pipeline/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  assessMigration: (items: MigrationInputItem[]) =>
    request<MigrationAssessmentReport>('/api/migration/assess', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  commitMigration: (items: MigrationInputItem[]) =>
    request<MigrationCommitResult>('/api/migration/commit', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  rerunContract: (id: string) =>
    request<ContractRecord>(`/api/contracts/${id}/re-run`, { method: 'POST' }),

  updateRedline: (
    contractId: string,
    clauseId: string,
    payload: { redlineStatus?: RedlineStatus; proposedText?: string }
  ) =>
    request<ContractRecord>(`/api/contracts/${contractId}/redlines/${clauseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateApproval: (
    contractId: string,
    roleId: string,
    payload: { status: ApprovalStatus; comment?: string }
  ) =>
    request<ContractRecord>(`/api/contracts/${contractId}/approvals/${roleId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  routeApproval: (
    contractId: string,
    payload: { gateId?: string; department: string; assignee?: string; reason?: string }
  ) =>
    request<ContractRecord>(`/api/contracts/${contractId}/approvals/route`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  executeContract: (contractId: string, payload?: { partyIndex?: number; reviewerName?: string }) =>
    request<ContractRecord>(`/api/contracts/${contractId}/execute`, {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    }),

  getObligations: () => request<ObligationItem[]>('/api/obligations'),

  updateObligation: (contractId: string, obId: string, status: ObligationStatus) =>
    request<ContractRecord>(`/api/contracts/${contractId}/obligations/${obId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  getPlaybook: () => request<PlaybookConfig>('/api/playbook'),
  updatePlaybook: (playbook: Partial<PlaybookConfig>) =>
    request<PlaybookConfig>('/api/playbook', {
      method: 'PUT',
      body: JSON.stringify(playbook),
    }),

  getProviders: () => request<ProviderSummary>('/api/providers'),
  updateProviders: (payload: {
    order?: string[];
    providers?: Record<string, { enabled?: boolean; model?: string; apiKey?: string }>;
  }) =>
    request<ProviderSummary>('/api/providers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  testProviders: () =>
    request<{
      testedAt: string;
      results: ProviderTestResult[];
      deterministicFallback: ProviderTestResult;
    }>('/api/providers/test', { method: 'POST' }),
};

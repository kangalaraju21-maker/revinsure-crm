import { User } from 'firebase/auth';

export interface MeetSpaceResponse {
  name: string;
  meetingUri: string;
  meetingCode?: string;
}

export interface CalendarWebinarEvent {
  id: string;
  summary: string;
  description?: string;
  htmlLink?: string;
  hangoutLink?: string;
  startTime: string;
  endTime: string;
  status?: string;
  attendees: Array<{ email: string; displayName?: string; responseStatus?: string }>;
}

export interface ServerWebinarRecord {
  id: string;
  title: string;
  topic: string;
  planFocus: string;
  startTime: string;
  durationMinutes: number;
  meetUrl: string;
  meetingCode?: string;
  calendarEventId?: string;
  calendarHtmlLink?: string;
  attendeeEmails: string[];
  hostEmail: string;
  hostName: string;
  status: 'scheduled' | 'live' | 'completed' | 'cancelled';
  createdAt: string;
}

export interface DomainIntegrationConfig {
  primaryDomain: string;
  brandTitle: string;
  supportEmail: string;
  txtVerificationToken: string;
  cnameTarget: string;
  forceHttps: boolean;
  customWebinarSlug: string;
  verifiedAt?: string;
  lastDnsResult?: DomainVerifyResponse;
  updatedAt: string;
}

export interface DomainVerifyResponse {
  domain: string;
  checkedAt: string;
  cnameRecords: string[];
  aRecords: string[];
  txtRecords: string[];
  hasValidTxt: boolean;
  hasDnsTarget: boolean;
  status: 'verified' | 'partial' | 'unconfigured';
  summary: string;
}

export type WorkflowTriggerType =
  | 'new_lead_captured'
  | 'high_cover_nri_lead'
  | 'followup_overdue'
  | 'webinar_registered'
  | 'policy_renewal_due'
  | 'stalled_negotiation';

export type WorkflowActionType =
  | 'ai_voice_call_followup'
  | 'send_whatsapp_template'
  | 'schedule_google_meet_webinar'
  | 'assign_senior_advisor'
  | 'escalate_priority_high';

export interface CrmWorkflowRule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
  trigger: WorkflowTriggerType;
  conditionSummary: string;
  action: WorkflowActionType;
  targetAgent: 'global_ai_agent' | 'ai_call_agent' | 'whatsapp_desk' | 'meet_webinar';
  autoRun: boolean;
  runCount: number;
  lastRunAt?: string;
  createdAt: string;
}

export interface GlobalAgentProposedAction {
  id: string;
  title: string;
  module: 'pipeline' | 'webinars' | 'ai_call' | 'whatsapp' | 'policies';
  actionType:
    | 'prioritize_lead_high'
    | 'schedule_followup_tomorrow'
    | 'queue_ai_call'
    | 'invite_to_webinar'
    | 'send_renewal_alert';
  targetLeadId?: string;
  targetName: string;
  rationale: string;
  suggestedScript: string;
  expectedImpact: string;
}

export interface GlobalAgentPlanResponse {
  executiveSummary: string;
  focusTheme: string;
  riskAlerts: string[];
  workflowMatches: Array<{ workflowName: string; matchedCount: number; note: string }>;
  actions: GlobalAgentProposedAction[];
  generatedAt: string;
}

export interface AiCallLogRecord {
  id: string;
  leadId?: string;
  leadName: string;
  phone: string;
  planName: string;
  language: string;
  voiceName: string;
  mode: 'live_voice' | 'text_simulation';
  durationSeconds: number;
  disposition:
    | 'Interested - Video KYC'
    | 'Webinar Invited'
    | 'Callback Requested'
    | 'Not Reachable'
    | 'Needs Quote PDF';
  summary: string;
  transcript: Array<{ role: 'agent' | 'prospect'; text: string; at: string }>;
  createdByEmail: string;
  createdAt: string;
}

async function authHeaders(user: User): Promise<Record<string, string>> {
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

async function handleJson<T>(res: Response, fallbackMsg: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string };
  if (!res.ok) {
    throw new Error(data.error || data.error_description || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return data as T;
}

// ==========================================
// GOOGLE MEET & GOOGLE CALENDAR WORKSPACE API
// ==========================================

export async function createInstantMeetSpace(
  accessToken: string
): Promise<MeetSpaceResponse> {
  const res = await fetch('https://meet.googleapis.com/v2/spaces', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Meet API error (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  const space = data as {
    name?: string;
    meetingUri?: string;
    meetingCode?: string;
  };
  if (!space.meetingUri) {
    throw new Error('Google Meet did not return a meeting URI.');
  }
  return {
    name: space.name || 'spaces/instant',
    meetingUri: space.meetingUri,
    meetingCode: space.meetingCode,
  };
}

export async function listCalendarWebinars(
  accessToken: string
): Promise<CalendarWebinarEvent[]> {
  const timeMin = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    timeMin,
    maxResults: '25',
    singleEvents: 'true',
    orderBy: 'startTime',
  });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Google Calendar API error (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  const items = Array.isArray((data as { items?: unknown[] }).items)
    ? ((data as { items: Array<Record<string, unknown>> }).items)
    : [];

  return items.map((ev) => {
    const startObj = (ev.start || {}) as { dateTime?: string; date?: string };
    const endObj = (ev.end || {}) as { dateTime?: string; date?: string };
    const attendeesRaw = Array.isArray(ev.attendees)
      ? (ev.attendees as Array<{ email?: string; displayName?: string; responseStatus?: string }>)
      : [];
    const conf = ev.conferenceData as
      | { entryPoints?: Array<{ entryPointType?: string; uri?: string }> }
      | undefined;
    const meetEntry = conf?.entryPoints?.find((ep) => ep.entryPointType === 'video')?.uri;
    return {
      id: String(ev.id || ''),
      summary: String(ev.summary || 'Untitled Calendar Event'),
      description: typeof ev.description === 'string' ? ev.description : undefined,
      htmlLink: typeof ev.htmlLink === 'string' ? ev.htmlLink : undefined,
      hangoutLink:
        (typeof ev.hangoutLink === 'string' && ev.hangoutLink) || meetEntry || undefined,
      startTime: startObj.dateTime || startObj.date || '',
      endTime: endObj.dateTime || endObj.date || '',
      status: typeof ev.status === 'string' ? ev.status : undefined,
      attendees: attendeesRaw
        .filter((a) => typeof a.email === 'string')
        .map((a) => ({
          email: String(a.email),
          displayName: a.displayName,
          responseStatus: a.responseStatus,
        })),
    };
  });
}

export async function scheduleCalendarWebinar(
  accessToken: string,
  input: {
    summary: string;
    description: string;
    startIso: string;
    endIso: string;
    attendeeEmails: string[];
  }
): Promise<CalendarWebinarEvent> {
  const requestId = `revinsure_webinar_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const body = {
    summary: input.summary,
    description: input.description,
    start: {
      dateTime: input.startIso,
      timeZone: 'Asia/Kolkata',
    },
    end: {
      dateTime: input.endIso,
      timeZone: 'Asia/Kolkata',
    },
    attendees: input.attendeeEmails.map((email) => ({ email })),
    conferenceData: {
      createRequest: {
        requestId,
        conferenceSolutionKey: {
          type: 'hangoutsMeet',
        },
      },
    },
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'email', minutes: 60 },
        { method: 'popup', minutes: 15 },
      ],
    },
  };

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Unable to schedule Google Calendar webinar (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  const conf = data.conferenceData as
    | { entryPoints?: Array<{ entryPointType?: string; uri?: string }> }
    | undefined;
  const meetEntry = conf?.entryPoints?.find((ep) => ep.entryPointType === 'video')?.uri;
  return {
    id: String(data.id || ''),
    summary: String(data.summary || input.summary),
    description: input.description,
    htmlLink: typeof data.htmlLink === 'string' ? data.htmlLink : undefined,
    hangoutLink:
      (typeof data.hangoutLink === 'string' && data.hangoutLink) || meetEntry || undefined,
    startTime: input.startIso,
    endTime: input.endIso,
    status: typeof data.status === 'string' ? data.status : 'confirmed',
    attendees: input.attendeeEmails.map((email) => ({ email })),
  };
}

export async function updateCalendarWebinar(
  accessToken: string,
  eventId: string,
  patch: {
    summary?: string;
    startIso?: string;
    endIso?: string;
    attendeeEmails?: string[];
  }
): Promise<CalendarWebinarEvent> {
  const payload: Record<string, unknown> = {};
  if (patch.summary) payload.summary = patch.summary;
  if (patch.startIso) payload.start = { dateTime: patch.startIso, timeZone: 'Asia/Kolkata' };
  if (patch.endIso) payload.end = { dateTime: patch.endIso, timeZone: 'Asia/Kolkata' };
  if (patch.attendeeEmails) {
    payload.attendees = patch.attendeeEmails.map((email) => ({ email }));
  }

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}?conferenceDataVersion=1&sendUpdates=all`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Unable to update Google Calendar webinar (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
  return {
    id: String(data.id || eventId),
    summary: String(data.summary || patch.summary || 'Webinar'),
    htmlLink: typeof data.htmlLink === 'string' ? data.htmlLink : undefined,
    hangoutLink: typeof data.hangoutLink === 'string' ? data.hangoutLink : undefined,
    startTime: patch.startIso || '',
    endTime: patch.endIso || '',
    status: typeof data.status === 'string' ? data.status : 'confirmed',
    attendees: (patch.attendeeEmails || []).map((email) => ({ email })),
  };
}

export async function cancelCalendarWebinar(
  accessToken: string,
  eventId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(
      eventId
    )}?sendUpdates=all`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok && res.status !== 404 && res.status !== 410) {
    const data = await res.json().catch(() => ({}));
    const errMsg =
      (data as { error?: { message?: string } })?.error?.message ||
      `Unable to cancel Google Calendar event (HTTP ${res.status})`;
    throw new Error(errMsg);
  }
}

// ==========================================
// SERVER REGISTRIES: WEBINARS, DOMAIN, WORKFLOWS, AI AGENT & CALLS
// ==========================================

export async function fetchServerWebinars(user: User): Promise<ServerWebinarRecord[]> {
  const res = await fetch('/api/webinars', {
    headers: await authHeaders(user),
  });
  const data = await handleJson<{ webinars: ServerWebinarRecord[] }>(
    res,
    'Failed to load webinars'
  );
  return data.webinars || [];
}

export async function saveServerWebinar(
  user: User,
  webinar: Omit<ServerWebinarRecord, 'id' | 'createdAt'> & { id?: string }
): Promise<ServerWebinarRecord> {
  const res = await fetch('/api/webinars', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(webinar),
  });
  const data = await handleJson<{ webinar: ServerWebinarRecord }>(
    res,
    'Failed to save webinar'
  );
  return data.webinar;
}

export async function deleteServerWebinar(user: User, id: string): Promise<void> {
  const res = await fetch(`/api/webinars/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: await authHeaders(user),
  });
  await handleJson(res, 'Failed to remove webinar');
}

export async function fetchDomainConfig(user: User): Promise<DomainIntegrationConfig> {
  const res = await fetch('/api/domain/config', {
    headers: await authHeaders(user),
  });
  const data = await handleJson<{ config: DomainIntegrationConfig }>(
    res,
    'Failed to load domain configuration'
  );
  return data.config;
}

export async function saveDomainConfig(
  user: User,
  config: Partial<DomainIntegrationConfig>
): Promise<DomainIntegrationConfig> {
  const res = await fetch('/api/domain/config', {
    method: 'PUT',
    headers: await authHeaders(user),
    body: JSON.stringify(config),
  });
  const data = await handleJson<{ config: DomainIntegrationConfig }>(
    res,
    'Failed to save domain configuration'
  );
  return data.config;
}

export async function verifyDomainDns(
  user: User,
  domain: string
): Promise<DomainVerifyResponse> {
  const res = await fetch('/api/domain/verify', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify({ domain }),
  });
  return handleJson<DomainVerifyResponse>(res, 'Failed to verify DNS records');
}

export async function fetchWorkflows(user: User): Promise<CrmWorkflowRule[]> {
  const res = await fetch('/api/workflows', {
    headers: await authHeaders(user),
  });
  const data = await handleJson<{ workflows: CrmWorkflowRule[] }>(
    res,
    'Failed to load workflows'
  );
  return data.workflows || [];
}

export async function saveWorkflow(
  user: User,
  workflow: Partial<CrmWorkflowRule> & { name: string; trigger: WorkflowTriggerType; action: WorkflowActionType }
): Promise<CrmWorkflowRule> {
  const res = await fetch('/api/workflows', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(workflow),
  });
  const data = await handleJson<{ workflow: CrmWorkflowRule }>(
    res,
    'Failed to save workflow'
  );
  return data.workflow;
}

export async function deleteWorkflow(user: User, id: string): Promise<void> {
  const res = await fetch(`/api/workflows/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: await authHeaders(user),
  });
  await handleJson(res, 'Failed to delete workflow');
}

export async function runGlobalWorkflowAiAgent(
  user: User,
  payload: {
    directive: string;
    leadsSnapshot: Array<{
      id: string;
      fullName: string;
      planName: string;
      coverCrore: number;
      estimatedMonthly: number;
      stage: string;
      priority: string;
      isNri: boolean;
      nextFollowUp: string;
      source: string;
    }>;
    webinarCount: number;
    policiesCount: number;
    activeWorkflowNames: string[];
  }
): Promise<GlobalAgentPlanResponse> {
  const res = await fetch('/api/ai-agent/global-workflow', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(payload),
  });
  return handleJson<GlobalAgentPlanResponse>(
    res,
    'Global AI Workflow Agent encountered an error'
  );
}

export async function fetchAiCallLogs(user: User): Promise<AiCallLogRecord[]> {
  const res = await fetch('/api/ai-call/logs', {
    headers: await authHeaders(user),
  });
  const data = await handleJson<{ logs: AiCallLogRecord[] }>(
    res,
    'Failed to load AI call logs'
  );
  return data.logs || [];
}

export async function saveAiCallLog(
  user: User,
  entry: Omit<AiCallLogRecord, 'id' | 'createdAt' | 'createdByEmail'>
): Promise<AiCallLogRecord> {
  const res = await fetch('/api/ai-call/logs', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(entry),
  });
  const data = await handleJson<{ log: AiCallLogRecord }>(
    res,
    'Failed to save AI call log'
  );
  return data.log;
}

export async function simulateAiCallTurn(
  user: User,
  payload: {
    leadName: string;
    planName: string;
    coverCrore: number;
    isNri: boolean;
    language: string;
    goal: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    userUtterance: string;
  }
): Promise<{
  reply: string;
  suggestedDisposition: AiCallLogRecord['disposition'];
  nextAction: string;
}> {
  const res = await fetch('/api/ai-call/simulate', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(payload),
  });
  return handleJson(res, 'Unable to simulate AI call turn');
}

export interface CommissionChatHighlight {
  label: string;
  value: string;
  detail: string;
}

export interface CommissionChatAction {
  id: string;
  title: string;
  targetModule: 'policies' | 'payments' | 'pipeline' | 'products' | 'calculator';
  impact: string;
}

export interface CommissionChatResponse {
  reply: string;
  highlights: CommissionChatHighlight[];
  recommendedActions: CommissionChatAction[];
  followUpPrompts: string[];
  generatedAt: string;
}

export interface CommissionAnalysisContext {
  scopeLabel: string;
  todayDate: string;
  summary: {
    totalPolicies: number;
    activePolicies: number;
    totalAnnualPremium: number;
    totalCommissionEarned: number;
    averageCommissionRatePct: number;
    projectedPipelineCommission: number;
    openLeadsCount: number;
    atRiskPoliciesCount: number;
    atRiskCommissionExposure: number;
    paidReceiptsTotal: number;
    overdueReceiptsTotal: number;
  };
  byPlan: Array<{
    planName: string;
    policiesCount: number;
    annualPremium: number;
    commissionEarned: number;
    effectiveRatePct: number;
    catalogRatePct: number;
  }>;
  byAdvisor: Array<{
    advisorName: string;
    policiesCount: number;
    annualPremium: number;
    commissionEarned: number;
    openLeadsCount: number;
    projectedPipelineCommission: number;
  }>;
  byMonth: Array<{
    month: string;
    policiesCount: number;
    annualPremium: number;
    commissionEarned: number;
  }>;
  atRiskPolicies: Array<{
    policyNumber: string;
    customerName: string;
    planName: string;
    status: string;
    nextDueDate: string;
    annualPremium: number;
    commissionEarned: number;
  }>;
  productRates: Array<{
    name: string;
    category: string;
    commissionRatePct: number;
    startingPremiumMonthly: number;
  }>;
}

export async function sendCommissionAnalysisChat(
  user: User,
  payload: {
    message: string;
    history: Array<{ role: 'user' | 'model'; text: string }>;
    commissionContext: CommissionAnalysisContext;
  }
): Promise<CommissionChatResponse> {
  const res = await fetch('/api/ai-agent/commission-chat', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify(payload),
  });
  return handleJson<CommissionChatResponse>(
    res,
    'Unable to complete commission analysis request'
  );
}


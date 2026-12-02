import { FormEvent, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  BellRing,
  Bot,
  Cake,
  CalendarClock,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  FileCheck2,
  IndianRupee,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Wifi,
  X,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  CustomerRecord,
  CustomerReplyStatus,
  LeadActivityRecord,
  LeadRecord,
  LeadStage,
  PolicyPaymentRecord,
  PolicyRecord,
  TeamInviteRecord,
  WhatsAppAlertConfig,
  WhatsAppApiStatus,
  WhatsAppAutoStatus,
  WhatsAppInstantAlertLogEntry,
  WhatsAppWebhookLogItem,
  addDaysToDateInput,
  addLeadActivity,
  deleteWhatsAppInstantAlert,
  dispatchInstantWhatsAppAlerts,
  dispatchWhatsAppBusinessMessage,
  fetchWhatsAppAlertConfig,
  fetchWhatsAppApiStatus,
  fetchWhatsAppInstantAlertLogs,
  fetchWhatsAppWebhookLogs,
  generateAiWhatsAppDraft,
  recordAutomatedWhatsApp,
  retryWhatsAppInstantAlert,
  saveWhatsAppAlertConfig,
  sendTestWhatsAppWebhook,
  subscribeToActivities,
  updateCustomerRecord,
  updateLeadRecord,
} from '../services/crmService';

interface WhatsAppAutomationPanelProps {
  user: User;
  leads: LeadRecord[];
  customers: CustomerRecord[];
  policies: PolicyRecord[];
  payments: PolicyPaymentRecord[];
  advisors?: AdvisorProfileRecord[];
  teamInvites?: TeamInviteRecord[];
  externalAlertLogs?: WhatsAppInstantAlertLogEntry[];
  onRefreshAlertLogs?: () => Promise<void>;
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  initialLeadId?: string | null;
  onSelectLead: (leadId: string) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

type WaSubTab =
  | 'instant_alerts'
  | 'chat'
  | 'welcome_templates'
  | 'premium_renewals'
  | 'birthday_status'
  | 'api_chatbot';

type ChatQueueFilter = 'all' | 'uncontacted' | 'replied' | 'opted_out';
type MetaApprovalStatus = 'APPROVED' | 'PENDING_REVIEW' | 'REJECTED';
type TemplateCategory = 'UTILITY' | 'MARKETING';

interface WhatsAppManagedTemplate {
  id: string;
  metaName: string;
  label: string;
  category: TemplateCategory;
  approvalStatus: MetaApprovalStatus;
  intent: string;
  body: string;
  isSystem?: boolean;
}

interface ChatbotRule {
  id: string;
  keyword: string;
  replyText: string;
  active: boolean;
}

const TEMPLATES_STORAGE_KEY = 'revinsure_wa_managed_templates_v2';
const CHATBOT_STORAGE_KEY = 'revinsure_wa_chatbot_rules_v1';
const AUTO_WELCOME_STORAGE_KEY = 'revinsure_wa_auto_welcome_v1';

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New Lead',
  contacted: 'Contacted',
  kyc_medical: 'KYC / Medical',
  quote_sent: 'Proposal Sent',
  issued: 'Issued',
  lost: 'Lost',
};

const AUTO_STATUS_LABELS: Record<WhatsAppAutoStatus, string> = {
  idle: 'Not Sent',
  scheduled: 'Scheduled',
  sent: 'Sent',
};

const DEFAULT_MANAGED_TEMPLATES: WhatsAppManagedTemplate[] = [
  {
    id: 'revinsure_welcome_v1',
    metaName: 'revinsure_welcome_v1',
    label: 'Automatic Welcome Message',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Warm welcome and confirm preferred callback window',
    body: 'Namaste {{name}}, thank you for contacting REVINSURE regarding {{plan}} (₹{{cover}} Cr cover, est. ₹{{monthly}}/mo). Reply STOP anytime to opt out. When is a good time for a 5-min call?',
    isSystem: true,
  },
  {
    id: 'revinsure_day1_followup_v1',
    metaName: 'revinsure_day1_followup_v1',
    label: 'Day 1 Follow-up Template',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Day 1 initial consultation check-in',
    body: 'Namaste {{name}} (Day 1 Check-In), following up on your {{plan}} enquiry. Would you like us to share the customized age-based premium illustration PDF today?',
    isSystem: true,
  },
  {
    id: 'revinsure_day3_followup_v1',
    metaName: 'revinsure_day3_followup_v1',
    label: 'Day 3 Follow-up Template',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Day 3 rider and tax benefit comparison',
    body: 'Namaste {{name}} (Day 3 Follow-Up), have you had a chance to review your {{plan}} protection & tax-free maturity benefits? Reply if you want a side-by-side rider comparison.',
    isSystem: true,
  },
  {
    id: 'revinsure_day5_kyc_v1',
    metaName: 'revinsure_day5_kyc_v1',
    label: 'Day 5 Video KYC & Lock-In',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Day 5 Video KYC slot confirmation',
    body: 'Namaste {{name}} (Day 5 Follow-Up), we can lock your current age rate for {{plan}} with a quick 10-minute Video KYC call. Reply with your preferred time slot.',
    isSystem: true,
  },
  {
    id: 'revinsure_day7_priority_v1',
    metaName: 'revinsure_day7_priority_v1',
    label: 'Day 7 Priority Check-In',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Day 7 final schedule check-in',
    body: 'Namaste {{name}} (Day 7 Reminder), checking whether you would like to proceed with your {{plan}} quotation this week or reschedule for later.',
    isSystem: true,
  },
  {
    id: 'revinsure_premium_due_v1',
    metaName: 'revinsure_premium_due_v1',
    label: 'Premium Due Notification',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Upcoming or overdue premium payment reminder',
    body: 'Namaste {{name}}, reminder from REVINSURE Advisory Desk: your premium of ₹{{amount}} for {{plan}} (Policy {{policyNo}}) is due on {{dueDate}}. Reply RECEIPT once paid for your 80C receipt.',
    isSystem: true,
  },
  {
    id: 'revinsure_policy_renewal_v1',
    metaName: 'revinsure_policy_renewal_v1',
    label: 'Policy Renewal Reminder',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Prevent policy lapse and complete renewal',
    body: 'Namaste {{name}}, your {{plan}} policy ({{policyNo}}) renewal window closes soon (due {{dueDate}}). Complete renewal to keep full life cover & bonuses active. Reply RENEW for the link.',
    isSystem: true,
  },
  {
    id: 'revinsure_birthday_wish_v1',
    metaName: 'revinsure_birthday_wish_v1',
    label: 'Birthday Wishes & Review',
    category: 'MARKETING',
    approvalStatus: 'APPROVED',
    intent: 'Warm birthday greeting and annual protection review',
    body: 'Warm Birthday Wishes, {{name}}! Wishing you and your family wonderful health and prosperity from REVINSURE Advisory Desk. Message us anytime for a complimentary policy review.',
    isSystem: true,
  },
  {
    id: 'revinsure_policy_status_v1',
    metaName: 'revinsure_policy_status_v1',
    label: 'Policy Status Message',
    category: 'UTILITY',
    approvalStatus: 'APPROVED',
    intent: 'Application underwriting, issuance, or policy status update',
    body: 'Namaste {{name}}, status update on your {{plan}} ({{policyNo}}): current status is "{{status}}". Reply anytime if you need policy documents or claim assistance.',
    isSystem: true,
  },
];

const DEFAULT_CHATBOT_RULES: ChatbotRule[] = [
  {
    id: 'rule_quote',
    keyword: 'quote / premium',
    replyText:
      'Thank you for messaging REVINSURE! Please share your age and desired cover (e.g., 1 Cr / 2 Cr) and our advisor will send a personalized illustration shortly.',
    active: true,
  },
  {
    id: 'rule_renewal',
    keyword: 'renewal / receipt',
    replyText:
      'Your policy renewal link and 80C/10(10D) tax receipt can be generated immediately. Share your policy number and we will dispatch it on WhatsApp.',
    active: true,
  },
  {
    id: 'rule_stop',
    keyword: 'STOP / unsubscribe',
    replyText:
      'You have been opted out of automated WhatsApp messages immediately in compliance with customer consent rules.',
    active: true,
  },
];

function renderTemplateBody(
  templateBody: string,
  vars: {
    name?: string;
    plan?: string;
    cover?: string | number;
    monthly?: string | number;
    amount?: string | number;
    policyNo?: string;
    dueDate?: string;
    status?: string;
  }
): string {
  return templateBody
    .replace(/\{\{name\}\}/g, vars.name || 'Customer')
    .replace(/\{\{plan\}\}/g, vars.plan || 'Insurance Plan')
    .replace(/\{\{cover\}\}/g, String(vars.cover ?? 1))
    .replace(
      /\{\{monthly\}\}/g,
      typeof vars.monthly === 'number'
        ? vars.monthly.toLocaleString('en-IN')
        : String(vars.monthly || '650')
    )
    .replace(
      /\{\{amount\}\}/g,
      typeof vars.amount === 'number'
        ? vars.amount.toLocaleString('en-IN')
        : String(vars.amount || '12,000')
    )
    .replace(/\{\{policyNo\}\}/g, vars.policyNo || 'Active Policy')
    .replace(/\{\{dueDate\}\}/g, vars.dueDate || 'Upcoming')
    .replace(/\{\{status\}\}/g, vars.status || 'Active');
}

function buildWhatsAppHref(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function normalizePhoneTail(phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function diffDaysBetween(fromIso: string, toIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso) || !/^\d{4}-\d{2}-\d{2}$/.test(toIso)) {
    return null;
  }
  const a = new Date(`${fromIso}T00:00:00`).getTime();
  const b = new Date(`${toIso}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function daysUntilNextMonthDay(dateStr: string | undefined, todayIso: string): number | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [, mmStr, ddStr] = dateStr.split('-');
  const mm = Number(mmStr);
  const dd = Number(ddStr);
  if (!mm || !dd) return null;
  const base = new Date(`${todayIso}T00:00:00`);
  const year = base.getFullYear();
  let candidate = new Date(year, mm - 1, dd);
  if (candidate.getTime() < base.getTime()) {
    candidate = new Date(year + 1, mm - 1, dd);
  }
  return Math.round((candidate.getTime() - base.getTime()) / 86_400_000);
}

export function WhatsAppAutomationPanel({
  user,
  leads,
  customers,
  policies,
  payments,
  advisors = [],
  teamInvites = [],
  externalAlertLogs,
  onRefreshAlertLogs,
  todayStr,
  isAdmin,
  canEdit,
  initialLeadId,
  onSelectLead,
  onNotify,
  onError,
  onAudit,
}: WhatsAppAutomationPanelProps) {
  const [subTab, setSubTab] = useState<WaSubTab>(
    initialLeadId ? 'chat' : 'instant_alerts'
  );

  // Instant Lead Alerts (Admin + Staff + Lead Auto-Welcome)
  const [alertConfig, setAlertConfig] = useState<WhatsAppAlertConfig | null>(null);
  const [alertAdminNumbersText, setAlertAdminNumbersText] = useState('');
  const [alertStaffNumbersText, setAlertStaffNumbersText] = useState('');
  const [alertAdminEnabled, setAlertAdminEnabled] = useState(true);
  const [alertStaffEnabled, setAlertStaffEnabled] = useState(true);
  const [notifyAllStaffEnabled, setNotifyAllStaffEnabled] = useState(true);
  const [autoWelcomeLeadEnabled, setAutoWelcomeLeadEnabled] = useState(true);
  const [alertTeamTemplate, setAlertTeamTemplate] = useState(
    'NEW REVINSURE LEAD ALERT\nLead: {{name}}\nPhone: {{phone}}\nPlan: {{plan}} (₹{{cover}} Cr · ₹{{monthly}}/mo)\nSource: {{source}}\nAssigned: {{advisor}}\nCRM: {{crmUrl}}'
  );
  const [alertWelcomeTemplate, setAlertWelcomeTemplate] = useState(
    'Namaste {{name}}, thank you for contacting REVINSURE regarding {{plan}} (₹{{cover}} Cr cover, est. ₹{{monthly}}/mo). Our advisor {{advisor}} will connect with you shortly. Reply STOP anytime to opt out.'
  );
  const [savingAlertCfg, setSavingAlertCfg] = useState(false);
  const [sendingTestAlert, setSendingTestAlert] = useState(false);
  const [retryingAlertId, setRetryingAlertId] = useState<string | null>(null);
  const [localAlertLogs, setLocalAlertLogs] = useState<WhatsAppInstantAlertLogEntry[]>([]);

  const effectiveAlertLogs = externalAlertLogs ?? localAlertLogs;

  // Business API Status & Webhook Logs / Tester
  const [apiStatus, setApiStatus] = useState<WhatsAppApiStatus | null>(null);
  const [loadingApiStatus, setLoadingApiStatus] = useState(false);
  const [webhookLogs, setWebhookLogs] = useState<WhatsAppWebhookLogItem[]>([]);
  const [testWebhookToken, setTestWebhookToken] = useState('revinsure2026');
  const [testWebhookName, setTestWebhookName] = useState('Karthik Reddy');
  const [testWebhookPhone, setTestWebhookPhone] = useState('+91 98490 11223');
  const [testWebhookMsg, setTestWebhookMsg] = useState(
    'Hi, I want 2 Cr Tata AIA Term Insurance quote for age 32.'
  );
  const [testingWebhook, setTestingWebhook] = useState(false);

  // Auto-welcome config
  const [autoWelcomeEnabled, setAutoWelcomeEnabled] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(AUTO_WELCOME_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Managed Meta Templates (Add / Edit / Delete + Approval Status)
  const [templates, setTemplates] = useState<WhatsAppManagedTemplate[]>(() => {
    try {
      const raw = window.localStorage.getItem(TEMPLATES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WhatsAppManagedTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback to default Meta templates
    }
    return DEFAULT_MANAGED_TEMPLATES;
  });
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [tplMetaName, setTplMetaName] = useState('');
  const [tplLabel, setTplLabel] = useState('');
  const [tplCategory, setTplCategory] = useState<TemplateCategory>('UTILITY');
  const [tplApproval, setTplApproval] = useState<MetaApprovalStatus>('PENDING_REVIEW');
  const [tplIntent, setTplIntent] = useState('');
  const [tplBody, setTplBody] = useState('');

  // Chatbot Keyword Rules (Add / Edit / Delete)
  const [chatbotRules, setChatbotRules] = useState<ChatbotRule[]>(() => {
    try {
      const raw = window.localStorage.getItem(CHATBOT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ChatbotRule[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Fallback
    }
    return DEFAULT_CHATBOT_RULES;
  });
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [ruleKeyword, setRuleKeyword] = useState('');
  const [ruleReplyText, setRuleReplyText] = useState('');

  // Chat Inbox & Composer state
  const [queueSearch, setQueueSearch] = useState('');
  const [queueFilter, setQueueFilter] = useState<ChatQueueFilter>('all');
  const [activeLeadId, setActiveLeadId] = useState<string | null>(initialLeadId || null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('revinsure_welcome_v1');
  const [draftMessage, setDraftMessage] = useState('');
  const [autoScheduleFollowUp, setAutoScheduleFollowUp] = useState(true);
  const [draftingAi, setDraftingAi] = useState(false);
  const [sendingApi, setSendingApi] = useState(false);

  // Live Chat Thread + 24h Session Chat + Customer Reply Logging
  const [threadActivities, setThreadActivities] = useState<LeadActivityRecord[]>([]);
  const [sessionReplyText, setSessionReplyText] = useState('');
  const [incomingReplyText, setIncomingReplyText] = useState('');
  const [loggingReply, setLoggingReply] = useState(false);

  // Quick WhatsApp number edit
  const [editingPhoneLeadId, setEditingPhoneLeadId] = useState<string | null>(null);
  const [editingPhoneValue, setEditingPhoneValue] = useState('');

  useEffect(() => {
    if (initialLeadId) {
      setActiveLeadId(initialLeadId);
      setSubTab('chat');
    }
  }, [initialLeadId]);

  const loadApiStatus = async () => {
    setLoadingApiStatus(true);
    try {
      const [res, logs, alertCfgRes, alertLogsRes] = await Promise.all([
        fetchWhatsAppApiStatus(user, true),
        fetchWhatsAppWebhookLogs(user).catch(() => [] as WhatsAppWebhookLogItem[]),
        fetchWhatsAppAlertConfig(user).catch(() => null),
        fetchWhatsAppInstantAlertLogs(user).catch(
          () => [] as WhatsAppInstantAlertLogEntry[]
        ),
      ]);
      setApiStatus(res);
      setWebhookLogs(logs);
      if (alertCfgRes) {
        setAlertConfig(alertCfgRes.config);
        setAlertAdminNumbersText(alertCfgRes.config.adminNumbers.join(', '));
        setAlertStaffNumbersText(alertCfgRes.config.staffNumbers.join(', '));
        setAlertAdminEnabled(alertCfgRes.config.alertAdminOnNewLead);
        setAlertStaffEnabled(alertCfgRes.config.alertStaffOnNewLead);
        setNotifyAllStaffEnabled(alertCfgRes.config.notifyAllStaffOnNewLead);
        setAutoWelcomeLeadEnabled(alertCfgRes.config.autoWelcomeLead);
        setAlertTeamTemplate(alertCfgRes.config.teamAlertTemplateText);
        setAlertWelcomeTemplate(alertCfgRes.config.welcomeTemplateText);
      }
      if (!externalAlertLogs) {
        setLocalAlertLogs(alertLogsRes);
      } else if (onRefreshAlertLogs) {
        void onRefreshAlertLogs();
      }
    } catch {
      // Keep non-fatal fallback if offline
    } finally {
      setLoadingApiStatus(false);
    }
  };

  useEffect(() => {
    void loadApiStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.uid]);

  const rosterAdminPhones = useMemo(() => {
    const out: Array<{ name: string; phone: string }> = [];
    for (const a of advisors) {
      if (a.active && a.role === 'admin' && a.phone?.trim()) {
        out.push({ name: a.displayName, phone: a.phone.trim() });
      }
    }
    for (const inv of teamInvites) {
      if (inv.active && inv.role === 'admin' && inv.phone?.trim()) {
        out.push({ name: inv.displayName, phone: inv.phone.trim() });
      }
    }
    return out;
  }, [advisors, teamInvites]);

  const rosterStaffPhones = useMemo(() => {
    const out: Array<{ name: string; phone: string }> = [];
    for (const a of advisors) {
      if (a.active && a.role !== 'admin' && a.phone?.trim()) {
        out.push({ name: a.displayName, phone: a.phone.trim() });
      }
    }
    for (const inv of teamInvites) {
      if (inv.active && inv.role !== 'admin' && inv.phone?.trim()) {
        out.push({ name: inv.displayName, phone: inv.phone.trim() });
      }
    }
    return out;
  }, [advisors, teamInvites]);

  const handleSaveInstantAlertConfig = async (e: FormEvent) => {
    e.preventDefault();
    setSavingAlertCfg(true);
    try {
      const saved = await saveWhatsAppAlertConfig(user, {
        adminNumbers: alertAdminNumbersText,
        staffNumbers: alertStaffNumbersText,
        alertAdminOnNewLead: alertAdminEnabled,
        alertStaffOnNewLead: alertStaffEnabled,
        notifyAllStaffOnNewLead: notifyAllStaffEnabled,
        autoWelcomeLead: autoWelcomeLeadEnabled,
        teamAlertTemplateText: alertTeamTemplate,
        welcomeTemplateText: alertWelcomeTemplate,
      });
      setAlertConfig(saved);
      setAlertAdminNumbersText(saved.adminNumbers.join(', '));
      setAlertStaffNumbersText(saved.staffNumbers.join(', '));
      onAudit?.(
        'Saved WhatsApp Instant Alert Routing',
        `Admins: ${saved.adminNumbers.length} · Staff: ${saved.staffNumbers.length}`
      );
      onNotify(
        'WhatsApp instant alert numbers & welcome automation saved.'
      );
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to save WhatsApp alert routing.'
      );
    } finally {
      setSavingAlertCfg(false);
    }
  };

  const handleSendTestInstantAlerts = async () => {
    setSendingTestAlert(true);
    try {
      const firstLead = leads[0];
      const res = await dispatchInstantWhatsAppAlerts(user, {
        eventType: 'test_alert',
        force: true,
        leadId: firstLead?.id || `test_${Date.now()}`,
        leadName: firstLead?.fullName || 'Rohan Kulkarni (Test Lead)',
        leadPhone: firstLead?.whatsappNumber || firstLead?.phone || '+91 98490 11223',
        planName: firstLead?.planName || 'Sampoorna Raksha Supreme',
        coverCrore: firstLead?.coverCrore || 2,
        estimatedMonthly: firstLead?.estimatedMonthly || 1180,
        source: firstLead?.source || 'Website Form',
        assignedToName:
          firstLead?.assignedToName || user.displayName || 'CRM Advisory Desk',
        leadConsent: true,
        adminRecipients: rosterAdminPhones,
        staffRecipients: rosterStaffPhones,
      });

      if (onRefreshAlertLogs) {
        await onRefreshAlertLogs();
      } else {
        setLocalAlertLogs((prev) => [...res.logs, ...prev]);
      }

      if (res.logs.length === 0) {
        onError(
          'No recipient WhatsApp numbers found yet. Add an Admin or Staff WhatsApp number above and click Save first.'
        );
        return;
      }

      const sentViaApi = res.logs.filter((l) => l.status === 'sent').length;
      const handoffCount = res.logs.filter((l) => l.status === 'handoff_ready').length;
      onAudit?.(
        'Triggered Test WhatsApp Instant Alerts',
        `${res.logs.length} recipients`,
        `Cloud API: ${sentViaApi}, Web Handoff: ${handoffCount}`
      );
      onNotify(
        sentViaApi > 0
          ? `Dispatched ${sentViaApi} live WhatsApp instant alert(s) (Admin, Staff & Lead Welcome).`
          : `Prepared ${res.logs.length} instant WhatsApp alert(s) (Admin, Staff & Lead Welcome). Click "Open WhatsApp" below or add Meta Cloud API tokens in Secrets for zero-click sending.`
      );
    } catch (err: unknown) {
      onError(
        err instanceof Error ? err.message : 'Unable to dispatch test alerts.'
      );
    } finally {
      setSendingTestAlert(false);
    }
  };

  const handleRetryInstantAlert = async (alertId: string) => {
    setRetryingAlertId(alertId);
    try {
      const updated = await retryWhatsAppInstantAlert(user, alertId);
      if (onRefreshAlertLogs) {
        await onRefreshAlertLogs();
      } else {
        setLocalAlertLogs((prev) =>
          prev.map((item) => (item.id === alertId ? updated : item))
        );
      }
      onNotify(
        updated.status === 'sent'
          ? `Delivered WhatsApp alert to ${updated.recipientName} via Cloud API.`
          : `Refreshed WhatsApp link for ${updated.recipientName}.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Retry failed.');
    } finally {
      setRetryingAlertId(null);
    }
  };

  const handleDeleteInstantAlert = async (alertId: string) => {
    try {
      await deleteWhatsAppInstantAlert(user, alertId);
      if (onRefreshAlertLogs) {
        await onRefreshAlertLogs();
      } else {
        setLocalAlertLogs((prev) => prev.filter((item) => item.id !== alertId));
      }
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to delete log.');
    }
  };

  const handleTestWebhookPost = async (e: FormEvent) => {
    e.preventDefault();
    setTestingWebhook(true);
    try {
      const res = await sendTestWhatsAppWebhook({
        verifyToken: testWebhookToken.trim(),
        name: testWebhookName.trim(),
        phone: testWebhookPhone.trim(),
        message: testWebhookMsg.trim(),
      });
      await loadApiStatus();
      onAudit?.(
        'Tested WhatsApp Webhook POST',
        testWebhookName.trim(),
        `Saved ${res.savedCount} lead(s)`
      );
      onNotify(
        `Verified token & saved "${testWebhookName.trim()}" message into Leads list (${
          res.savedToFirestoreCount > 0 ? 'Firestore synced' : 'queued for sync'
        }).`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'WhatsApp webhook test failed.');
    } finally {
      setTestingWebhook(false);
    }
  };

  const activeLeads = useMemo(
    () => leads.filter((l) => l.stage !== 'lost'),
    [leads]
  );

  const selectedLead = useMemo(() => {
    if (activeLeads.length === 0) return null;
    if (activeLeadId) {
      const found = activeLeads.find((l) => l.id === activeLeadId);
      if (found) return found;
    }
    return activeLeads[0];
  }, [activeLeads, activeLeadId]);

  const selectedTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedTemplateId) || templates[0],
    [templates, selectedTemplateId]
  );

  // Populate draft when selected lead or template changes
  useEffect(() => {
    if (!selectedLead || !selectedTemplate) return;
    setDraftMessage(
      renderTemplateBody(selectedTemplate.body, {
        name: selectedLead.fullName,
        plan: selectedLead.planName,
        cover: selectedLead.coverCrore,
        monthly: selectedLead.estimatedMonthly,
        status: STAGE_LABELS[selectedLead.stage],
      })
    );
  }, [selectedLead?.id, selectedTemplate?.id, selectedTemplate?.body]);

  // Subscribe to real-time WhatsApp chat / activity thread for selectedLead
  useEffect(() => {
    if (!selectedLead) {
      setThreadActivities([]);
      return;
    }
    const unsub = subscribeToActivities(
      selectedLead.id,
      user,
      isAdmin,
      (items) => {
        setThreadActivities(items);
      },
      (err) => {
        onError(err.message);
      }
    );
    return () => unsub();
  }, [selectedLead?.id, user.uid, isAdmin]);

  const filteredQueueLeads = useMemo(() => {
    const q = queueSearch.trim().toLowerCase();
    return activeLeads.filter((lead) => {
      if (queueFilter === 'uncontacted') {
        if (lead.stage !== 'new' && (lead.whatsappAutoStatus || 'idle') !== 'idle') {
          return false;
        }
      } else if (queueFilter === 'replied') {
        if (lead.customerReplyStatus !== 'replied') return false;
      } else if (queueFilter === 'opted_out') {
        if (lead.whatsappConsent !== false && lead.customerReplyStatus !== 'opted_out') {
          return false;
        }
      }
      if (!q) return true;
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        (lead.whatsappNumber || '').toLowerCase().includes(q) ||
        lead.planName.toLowerCase().includes(q)
      );
    });
  }, [activeLeads, queueSearch, queueFilter]);

  const uncontactedWelcomeLeads = useMemo(
    () =>
      activeLeads.filter(
        (l) =>
          (l.stage === 'new' || l.whatsappAutoStatus === 'idle' || !l.whatsappAutoStatus) &&
          l.whatsappConsent !== false &&
          l.customerReplyStatus !== 'opted_out'
      ),
    [activeLeads]
  );

  // Match helper for finding consent/lead/customer by phone or name
  const findConsentForContact = (phone: string, name: string) => {
    const tail = normalizePhoneTail(phone);
    const matchedLead =
      leads.find((l) => {
        const lt = normalizePhoneTail(l.whatsappNumber || l.phone);
        return (tail && lt === tail) || l.fullName.toLowerCase() === name.toLowerCase();
      }) || null;
    const matchedCustomer =
      customers.find((c) => {
        const ct = normalizePhoneTail(c.whatsappNumber || c.phone);
        return (tail && ct === tail) || c.fullName.toLowerCase() === name.toLowerCase();
      }) || null;

    const optedOut =
      matchedLead?.whatsappConsent === false ||
      matchedLead?.customerReplyStatus === 'opted_out' ||
      matchedCustomer?.whatsappConsent === false;

    return {
      consentVerified: !optedOut,
      matchedLead,
      matchedCustomer,
    };
  };

  // Module 5 & 6 Feeds: Premium Due Notifications + Policy Renewal Reminders
  const premiumDueFeed = useMemo(() => {
    const items: Array<{
      id: string;
      customerName: string;
      phone: string;
      planName: string;
      policyNumber: string;
      amount: number;
      dueDate: string;
      daysDelta: number | null;
      statusLabel: string;
      urgent: boolean;
      consentVerified: boolean;
      matchedLead: LeadRecord | null;
    }> = [];

    for (const p of payments) {
      if (p.status === 'paid') continue;
      const daysDelta = diffDaysBetween(todayStr, p.dueDate);
      const consent = findConsentForContact(p.phone, p.customerName);
      items.push({
        id: `pay_${p.id}`,
        customerName: p.customerName,
        phone: p.phone,
        planName: p.planName,
        policyNumber: p.policyNumber,
        amount: p.amount,
        dueDate: p.dueDate,
        daysDelta,
        statusLabel: p.status === 'overdue' || (daysDelta !== null && daysDelta < 0) ? 'Overdue' : 'Pending Due',
        urgent: p.status === 'overdue' || (daysDelta !== null && daysDelta <= 7),
        consentVerified: consent.consentVerified,
        matchedLead: consent.matchedLead,
      });
    }

    for (const pol of policies) {
      if (pol.status === 'matured') continue;
      const daysDelta = diffDaysBetween(todayStr, pol.nextDueDate);
      const hasPending = (pol.pendingPaymentAmount || 0) > 0;
      const dueSoon = daysDelta !== null && daysDelta <= 30;
      if (!hasPending && !dueSoon) continue;
      const alreadyListed = items.some((i) => i.policyNumber === pol.policyNumber);
      if (alreadyListed) continue;
      const consent = findConsentForContact(pol.phone, pol.customerName);
      items.push({
        id: `pol_due_${pol.id}`,
        customerName: pol.customerName,
        phone: pol.phone,
        planName: pol.planName,
        policyNumber: pol.policyNumber,
        amount: pol.pendingPaymentAmount && pol.pendingPaymentAmount > 0 ? pol.pendingPaymentAmount : pol.annualPremium,
        dueDate: pol.nextDueDate,
        daysDelta,
        statusLabel:
          daysDelta !== null && daysDelta < 0
            ? 'Premium Overdue'
            : hasPending
              ? 'Pending Balance'
              : 'Premium Due Soon',
        urgent: daysDelta !== null && daysDelta <= 7,
        consentVerified: consent.consentVerified,
        matchedLead: consent.matchedLead,
      });
    }

    return items.sort((a, b) => (a.daysDelta ?? 999) - (b.daysDelta ?? 999));
  }, [payments, policies, leads, customers, todayStr]);

  const renewalReminderFeed = useMemo(() => {
    return policies
      .filter((pol) => pol.status !== 'matured')
      .map((pol) => {
        const daysDelta = diffDaysBetween(todayStr, pol.nextDueDate);
        const consent = findConsentForContact(pol.phone, pol.customerName);
        return {
          policy: pol,
          daysDelta,
          consentVerified: consent.consentVerified,
          matchedLead: consent.matchedLead,
        };
      })
      .filter(
        (item) =>
          item.policy.status === 'grace_period' ||
          item.policy.status === 'lapsed' ||
          (item.daysDelta !== null && item.daysDelta <= 45)
      )
      .sort((a, b) => (a.daysDelta ?? 999) - (b.daysDelta ?? 999));
  }, [policies, leads, customers, todayStr]);

  // Module 7 & 8 Feeds: Birthday Wishes + Policy Status Messages
  const birthdayFeed = useMemo(() => {
    return customers
      .map((c) => {
        const daysUntil = daysUntilNextMonthDay(c.dateOfBirth, todayStr);
        return {
          customer: c,
          daysUntil,
          consentVerified: c.whatsappConsent !== false,
        };
      })
      .sort((a, b) => (a.daysUntil ?? 9999) - (b.daysUntil ?? 9999));
  }, [customers, todayStr]);

  // KPI summary
  const kpi = useMemo(() => {
    const consentedCount = leads.filter(
      (l) => l.whatsappConsent !== false && l.customerReplyStatus !== 'opted_out'
    ).length;
    const repliedCount = leads.filter((l) => l.customerReplyStatus === 'replied').length;
    const optedOutCount = leads.filter(
      (l) => l.whatsappConsent === false || l.customerReplyStatus === 'opted_out'
    ).length;
    const approvedTplCount = templates.filter((t) => t.approvalStatus === 'APPROVED').length;
    return {
      consentedCount,
      repliedCount,
      optedOutCount,
      approvedTplCount,
      totalTemplates: templates.length,
    };
  }, [leads, templates]);

  // Persistence helpers
  const persistTemplates = (next: WhatsAppManagedTemplate[]) => {
    setTemplates(next);
    try {
      window.localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const persistChatbotRules = (next: ChatbotRule[]) => {
    setChatbotRules(next);
    try {
      window.localStorage.setItem(CHATBOT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
  };

  const handleToggleAutoWelcome = () => {
    const next = !autoWelcomeEnabled;
    setAutoWelcomeEnabled(next);
    try {
      window.localStorage.setItem(AUTO_WELCOME_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
    onAudit?.(
      next ? 'Enabled Auto-Welcome' : 'Paused Auto-Welcome',
      'WhatsApp Welcome Engine'
    );
    onNotify(
      next
        ? 'Automatic Welcome Message queue activated for new consented leads.'
        : 'Automatic Welcome Message queue paused.'
    );
  };

  const handleAiPersonalize = async () => {
    if (!selectedLead || !selectedTemplate) return;
    setDraftingAi(true);
    try {
      const text = await generateAiWhatsAppDraft(selectedLead, selectedTemplate.intent);
      setDraftMessage(text);
      onNotify(`Personalized message drafted for ${selectedLead.fullName}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to personalize message with AI.');
    } finally {
      setDraftingAi(false);
    }
  };

  const handleDispatchTemplateToLead = async (
    lead: LeadRecord,
    tpl: WhatsAppManagedTemplate,
    customBody?: string
  ) => {
    if (!canEdit) {
      onError('Read-only role cannot dispatch WhatsApp messages.');
      return;
    }
    const consentOk =
      lead.whatsappConsent !== false && lead.customerReplyStatus !== 'opted_out';
    if (!consentOk) {
      onError(
        `Blocked by Consent Compliance: ${lead.fullName} has opted out of WhatsApp messages.`
      );
      return;
    }
    if (tpl.approvalStatus !== 'APPROVED') {
      onError(
        `Blocked by Template Compliance: "${tpl.metaName}" is ${tpl.approvalStatus}. Only APPROVED Meta templates can be dispatched.`
      );
      return;
    }
    const bodyText =
      (customBody ?? draftMessage).trim() ||
      renderTemplateBody(tpl.body, {
        name: lead.fullName,
        plan: lead.planName,
        cover: lead.coverCrore,
        monthly: lead.estimatedMonthly,
        status: STAGE_LABELS[lead.stage],
      });

    setSendingApi(true);
    try {
      const phone = lead.whatsappNumber || lead.phone;
      const res = await dispatchWhatsAppBusinessMessage(user, {
        to: phone,
        message: bodyText,
        templateName: tpl.metaName,
        templateApproved: tpl.approvalStatus === 'APPROVED',
        consentVerified: consentOk,
        dispatchKind: 'template',
      });

      const nextDate = autoScheduleFollowUp ? addDaysToDateInput(2) : lead.nextFollowUp;
      await recordAutomatedWhatsApp(
        user,
        lead,
        {
          message: `[OUTBOUND:${tpl.metaName}] ${bodyText}`,
          nextFollowUp: nextDate,
          reminderEnabled: autoScheduleFollowUp ? true : Boolean(lead.reminderEnabled),
          reminderTime: lead.reminderTime || '10:30',
          reminderNote: autoScheduleFollowUp
            ? `Follow up after WhatsApp (${tpl.label})`
            : lead.reminderNote || '',
        },
        isAdmin
      );

      if (res.mode === 'wa_web_handoff') {
        const anchor = document.createElement('a');
        anchor.href = buildWhatsAppHref(phone, bodyText);
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }

      onAudit?.(
        'Dispatched WhatsApp Template',
        lead.fullName,
        `${tpl.metaName} (${res.mode})`
      );
      onNotify(
        res.mode === 'cloud_api'
          ? `Sent via WhatsApp Business Cloud API (${res.messageId}) to ${lead.fullName}.`
          : `Compliance verified & logged for ${lead.fullName} — opened WhatsApp Web handoff.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to send WhatsApp message.');
    } finally {
      setSendingApi(false);
    }
  };

  const handleSendSessionChat = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !sessionReplyText.trim()) return;
    if (!canEdit) {
      onError('Read-only role cannot send WhatsApp replies.');
      return;
    }
    const consentOk =
      selectedLead.whatsappConsent !== false &&
      selectedLead.customerReplyStatus !== 'opted_out';
    if (!consentOk) {
      onError('Customer opted out. Session chat is blocked until consent is re-verified.');
      return;
    }

    const clean = sessionReplyText.trim();
    setSendingApi(true);
    try {
      const phone = selectedLead.whatsappNumber || selectedLead.phone;
      const res = await dispatchWhatsAppBusinessMessage(user, {
        to: phone,
        message: clean,
        templateApproved: true,
        consentVerified: consentOk,
        dispatchKind: 'session_chat',
      });

      await addLeadActivity(user, selectedLead.id, {
        activityType: 'whatsapp',
        summary: `[OUTBOUND:SESSION] ${clean}`,
        outcome: res.mode === 'cloud_api' ? 'Delivered via Cloud API' : 'WhatsApp Web Handoff',
      });

      if (res.mode === 'wa_web_handoff') {
        const anchor = document.createElement('a');
        anchor.href = buildWhatsAppHref(phone, clean);
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }

      setSessionReplyText('');
      onAudit?.('Sent WhatsApp Session Chat', selectedLead.fullName, res.mode);
      onNotify(`Session chat sent & logged for ${selectedLead.fullName}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to send WhatsApp chat.');
    } finally {
      setSendingApi(false);
    }
  };

  const handleLogIncomingCustomerReply = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedLead || !incomingReplyText.trim()) return;
    const text = incomingReplyText.trim();
    const isOptOut = /\b(stop|unsubscribe|opt\s*out|cancel\s*messages)\b/i.test(text);

    setLoggingReply(true);
    try {
      await addLeadActivity(user, selectedLead.id, {
        activityType: 'whatsapp',
        summary: `[CUSTOMER REPLY] ${text}`,
        outcome: isOptOut ? 'Opted Out via Keyword' : 'Customer Replied',
      });

      const nextReplyStatus: CustomerReplyStatus = isOptOut ? 'opted_out' : 'replied';
      await updateLeadRecord(
        user,
        selectedLead,
        {
          customerReplyStatus: nextReplyStatus,
          whatsappConsent: isOptOut ? false : selectedLead.whatsappConsent ?? true,
        },
        isAdmin
      );

      setIncomingReplyText('');
      onAudit?.(
        isOptOut ? 'Customer Opted Out on WhatsApp' : 'Logged Customer Reply',
        selectedLead.fullName,
        text.slice(0, 80)
      );
      onNotify(
        isOptOut
          ? `${selectedLead.fullName} replied with opt-out keyword — automated outreach blocked immediately.`
          : `Logged incoming reply from ${selectedLead.fullName} and marked as Replied.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to record customer reply.');
    } finally {
      setLoggingReply(false);
    }
  };

  const handleToggleLeadConsent = async (lead: LeadRecord) => {
    if (!canEdit) return;
    const nextConsent = lead.whatsappConsent === false;
    try {
      await updateLeadRecord(
        user,
        lead,
        {
          whatsappConsent: nextConsent,
          customerReplyStatus: nextConsent
            ? lead.customerReplyStatus === 'opted_out'
              ? 'awaiting'
              : lead.customerReplyStatus || 'awaiting'
            : 'opted_out',
        },
        isAdmin
      );
      onAudit?.(
        nextConsent ? 'Verified WhatsApp Consent' : 'Marked Customer Opted Out',
        lead.fullName
      );
      onNotify(
        nextConsent
          ? `WhatsApp opt-in consent verified for ${lead.fullName}.`
          : `Blocked WhatsApp outreach for ${lead.fullName} (Opted Out).`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update consent status.');
    }
  };

  const handleSaveWhatsAppNumber = async (lead: LeadRecord) => {
    const clean = editingPhoneValue.trim();
    if (clean.length < 8) {
      onError('Enter a valid WhatsApp phone number.');
      return;
    }
    try {
      await updateLeadRecord(user, lead, { whatsappNumber: clean }, isAdmin);
      setEditingPhoneLeadId(null);
      onAudit?.('Updated WhatsApp Number', lead.fullName, clean);
      onNotify(`Updated WhatsApp number for ${lead.fullName}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to update WhatsApp number.');
    }
  };

  const handleMarkScheduled = async (lead: LeadRecord) => {
    try {
      await updateLeadRecord(
        user,
        lead,
        {
          whatsappAutoStatus: 'scheduled',
          nextFollowUp: lead.nextFollowUp || addDaysToDateInput(1),
          reminderEnabled: true,
          reminderTime: lead.reminderTime || '10:00',
          reminderNote:
            lead.reminderNote ||
            `Send queued WhatsApp (${selectedTemplate?.metaName || 'follow-up'})`,
        },
        isAdmin
      );
      onAudit?.('Scheduled WhatsApp Follow-Up', lead.fullName);
      onNotify(`Queued WhatsApp follow-up for ${lead.fullName}.`);
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to schedule WhatsApp.');
    }
  };

  // Dispatch directly from Premium Due / Renewal / Birthday / Policy Status feeds
  const handleFeedDispatch = async (params: {
    name: string;
    phone: string;
    templateId: string;
    vars: {
      name: string;
      plan?: string;
      amount?: number;
      policyNo?: string;
      dueDate?: string;
      status?: string;
    };
    consentVerified: boolean;
    matchedLead: LeadRecord | null;
    auditAction: string;
  }) => {
    const tpl = templates.find((t) => t.id === params.templateId);
    if (!tpl) {
      onError('Template not found.');
      return;
    }
    if (!params.consentVerified) {
      onError(
        `Consent Required: ${params.name} has opted out of WhatsApp messages.`
      );
      return;
    }
    if (tpl.approvalStatus !== 'APPROVED') {
      onError(
        `Template "${tpl.metaName}" is ${tpl.approvalStatus}. Approve it under Auto-Welcome & Templates before sending.`
      );
      return;
    }
    const text = renderTemplateBody(tpl.body, params.vars);
    setSendingApi(true);
    try {
      const res = await dispatchWhatsAppBusinessMessage(user, {
        to: params.phone,
        message: text,
        templateName: tpl.metaName,
        templateApproved: true,
        consentVerified: true,
        dispatchKind: 'template',
      });
      if (params.matchedLead) {
        await recordAutomatedWhatsApp(
          user,
          params.matchedLead,
          {
            message: `[OUTBOUND:${tpl.metaName}] ${text}`,
          },
          isAdmin
        );
      }
      if (res.mode === 'wa_web_handoff') {
        const anchor = document.createElement('a');
        anchor.href = buildWhatsAppHref(params.phone, text);
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        anchor.click();
      }
      onAudit?.(params.auditAction, params.name, tpl.metaName);
      onNotify(
        res.mode === 'cloud_api'
          ? `Dispatched ${tpl.label} via Cloud API to ${params.name}.`
          : `Verified consent & template — opened WhatsApp for ${params.name}.`
      );
    } catch (err: unknown) {
      onError(err instanceof Error ? err.message : 'Unable to send WhatsApp message.');
    } finally {
      setSendingApi(false);
    }
  };

  // Template CRUD handlers
  const handleSaveTemplate = (e: FormEvent) => {
    e.preventDefault();
    const cleanMeta = tplMetaName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');
    const cleanLabel = tplLabel.trim();
    const cleanBody = tplBody.trim();
    if (!cleanMeta || !cleanLabel || !cleanBody) {
      onError('Template Meta ID, Display Label, and Message Body are required.');
      return;
    }

    const next = editingTemplateId
      ? templates.map((t) =>
          t.id === editingTemplateId
            ? {
                ...t,
                metaName: cleanMeta,
                label: cleanLabel,
                category: tplCategory,
                approvalStatus: tplApproval,
                intent: tplIntent.trim() || cleanLabel,
                body: cleanBody,
              }
            : t
        )
      : [
          ...templates,
          {
            id: `tpl_${Date.now()}`,
            metaName: cleanMeta,
            label: cleanLabel,
            category: tplCategory,
            approvalStatus: tplApproval,
            intent: tplIntent.trim() || cleanLabel,
            body: cleanBody,
            isSystem: false,
          },
        ];

    persistTemplates(next);
    onAudit?.(
      editingTemplateId ? 'Updated WhatsApp Template' : 'Created WhatsApp Template',
      cleanMeta,
      tplApproval
    );
    onNotify(
      editingTemplateId
        ? `Updated template "${cleanLabel}" (${tplApproval}).`
        : `Saved template "${cleanLabel}" with status ${tplApproval}.`
    );
    setEditingTemplateId(null);
    setTplMetaName('');
    setTplLabel('');
    setTplCategory('UTILITY');
    setTplApproval('PENDING_REVIEW');
    setTplIntent('');
    setTplBody('');
  };

  const handleCycleApproval = (tplId: string) => {
    const order: MetaApprovalStatus[] = ['APPROVED', 'PENDING_REVIEW', 'REJECTED'];
    const target = templates.find((t) => t.id === tplId);
    if (!target) return;
    const nextStatus =
      order[(order.indexOf(target.approvalStatus) + 1) % order.length];
    const next = templates.map((t) =>
      t.id === tplId ? { ...t, approvalStatus: nextStatus } : t
    );
    persistTemplates(next);
    onAudit?.('Updated Template Approval', target.metaName, nextStatus);
    onNotify(`Template "${target.metaName}" status set to ${nextStatus}.`);
  };

  const handleDeleteTemplate = (tplId: string) => {
    const target = templates.find((t) => t.id === tplId);
    if (!target) return;
    if (templates.length <= 1) {
      onError('At least one WhatsApp template must remain.');
      return;
    }
    const next = templates.filter((t) => t.id !== tplId);
    persistTemplates(next);
    if (selectedTemplateId === tplId && next[0]) {
      setSelectedTemplateId(next[0].id);
    }
    onAudit?.('Deleted WhatsApp Template', target.metaName);
    onNotify(`Deleted template "${target.label}".`);
  };

  // Chatbot Rule CRUD handlers
  const handleSaveChatbotRule = (e: FormEvent) => {
    e.preventDefault();
    const cleanKw = ruleKeyword.trim();
    const cleanReply = ruleReplyText.trim();
    if (!cleanKw || !cleanReply) return;

    const nextRules = editingRuleId
      ? chatbotRules.map((r) =>
          r.id === editingRuleId
            ? { ...r, keyword: cleanKw, replyText: cleanReply }
            : r
        )
      : [
          ...chatbotRules,
          {
            id: `rule_${Date.now()}`,
            keyword: cleanKw,
            replyText: cleanReply,
            active: true,
          },
        ];

    persistChatbotRules(nextRules);
    onAudit?.(
      editingRuleId ? 'Updated Chatbot Rule' : 'Created Chatbot Rule',
      cleanKw
    );
    setEditingRuleId(null);
    setRuleKeyword('');
    setRuleReplyText('');
    onNotify(
      editingRuleId
        ? `Updated chatbot rule for "${cleanKw}".`
        : `Added chatbot auto-reply rule for "${cleanKw}".`
    );
  };

  const handleDeleteChatbotRule = (ruleId: string) => {
    const target = chatbotRules.find((r) => r.id === ruleId);
    persistChatbotRules(chatbotRules.filter((r) => r.id !== ruleId));
    if (target) {
      onAudit?.('Deleted Chatbot Rule', target.keyword);
    }
    onNotify('Removed WhatsApp chatbot rule.');
  };

  const handleToggleChatbotRule = (ruleId: string) => {
    persistChatbotRules(
      chatbotRules.map((r) =>
        r.id === ruleId ? { ...r, active: !r.active } : r
      )
    );
  };

  const whatsappThreadItems = useMemo(
    () => threadActivities.filter((a) => a.activityType === 'whatsapp'),
    [threadActivities]
  );

  return (
    <div className="space-y-5">
      {/* Compliance & WhatsApp Business API Top Banner */}
      <div className="bg-card border border-border rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-whatsapp text-whatsapp-foreground flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">
              WhatsApp Business Automation &amp; Compliance Guardrail
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Mandatory Opt-In Customer Consent + Meta Template Approval enforced on every automated dispatch. Opt-out keywords (<span className="font-semibold text-foreground">STOP / UNSUBSCRIBE</span>) block messaging automatically.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-semibold border whitespace-nowrap ${
              apiStatus?.mode === 'cloud_api'
                ? 'bg-whatsapp text-whatsapp-foreground border-whatsapp'
                : 'bg-muted text-foreground border-border'
            }`}
          >
            {apiStatus?.mode === 'cloud_api'
              ? `Cloud API Live (${apiStatus.graphApiVersion})`
              : 'API Ready · Smart Web Handoff'}
          </span>
          <button
            type="button"
            onClick={() => void loadApiStatus()}
            disabled={loadingApiStatus}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md bg-background border border-border text-foreground hover:border-primary/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingApiStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Sync API</span>
          </button>
        </div>
      </div>

      {/* 5-Card Executive WhatsApp KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-whatsapp uppercase tracking-wide">
            WhatsApp API Mode
          </div>
          <div className="text-lg font-bold text-foreground mt-1 tabular-nums">
            {apiStatus?.mode === 'cloud_api' ? 'Meta Cloud API' : 'Handoff + API'}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {apiStatus?.graphApiVersion || 'v20.0'} Webhook Ready
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-accent uppercase tracking-wide">
            Consented Contacts
          </div>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {kpi.consentedCount}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {uncontactedWelcomeLeads.length} awaiting welcome
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-primary uppercase tracking-wide">
            Customer Replied
          </div>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {kpi.repliedCount}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            24-hr session chat open
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5">
          <div className="text-[11px] font-semibold text-danger uppercase tracking-wide">
            Opted Out / Blocked
          </div>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {kpi.optedOutCount}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            Protected by DND guard
          </div>
        </div>

        <div className="bg-card border border-border rounded-xl p-3.5 col-span-2 md:col-span-1">
          <div className="text-[11px] font-semibold text-warning uppercase tracking-wide">
            Approved Templates
          </div>
          <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
            {kpi.approvedTplCount}/{kpi.totalTemplates}
          </div>
          <div className="text-[11px] text-muted-foreground mt-0.5">
            {premiumDueFeed.length} dues · {renewalReminderFeed.length} renewals
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            {
              id: 'instant_alerts' as const,
              label: 'Instant Lead Alerts (Admin · Staff · Lead)',
              badge: effectiveAlertLogs.length,
              icon: BellRing,
            },
            {
              id: 'chat' as const,
              label: 'WhatsApp Customer Chat',
              badge: activeLeads.length,
              icon: MessageSquare,
            },
            {
              id: 'welcome_templates' as const,
              label: 'Auto-Welcome & Templates',
              badge: uncontactedWelcomeLeads.length,
              icon: FileCheck2,
            },
            {
              id: 'premium_renewals' as const,
              label: 'Premium Due & Renewals',
              badge: premiumDueFeed.length + renewalReminderFeed.length,
              icon: IndianRupee,
            },
            {
              id: 'birthday_status' as const,
              label: 'Birthday & Policy Status',
              badge: birthdayFeed.filter((b) => (b.daysUntil ?? 99) <= 14).length,
              icon: Cake,
            },
            {
              id: 'api_chatbot' as const,
              label: 'Business API & Chatbot',
              badge: chatbotRules.filter((r) => r.active).length,
              icon: Bot,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-whatsapp text-whatsapp-foreground border-whatsapp shadow-sm'
                  : 'bg-card text-foreground border-border hover:border-whatsapp/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 text-[10px] rounded font-bold tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-muted text-muted-foreground'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {/* INSTANT LEAD ALERTS: Admin + Staff + Lead Auto-Welcome */}
      {subTab === 'instant_alerts' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSaveInstantAlertConfig}
            className="bg-card border border-border rounded-xl p-5 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-whatsapp" aria-hidden="true" />
                  <span>Instant WhatsApp Lead Alerts &amp; Welcome Automation</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Whenever a lead enters CRM (Website Quote, Facebook/Instagram Ad, WhatsApp Webhook, or Manual Entry), instantly alert Admin &amp; Staff on WhatsApp and send a Welcome message to the Lead.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={sendingTestAlert}
                  onClick={() => void handleSendTestInstantAlerts()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {sendingTestAlert ? 'Dispatching Test...' : 'Send Test Instant Alert'}
                  </span>
                </button>
                <button
                  type="submit"
                  disabled={savingAlertCfg}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingAlertCfg ? 'Saving...' : 'Save Alert Routing'}</span>
                </button>
              </div>
            </div>

            {apiStatus?.configured && (apiStatus.verificationError || apiStatus.sameAsWabaWarning || apiStatus.verifiedDisplayPhone) && (
              <div
                className={`rounded-lg p-3 text-xs border ${
                  apiStatus.verificationError || apiStatus.sameAsWabaWarning
                    ? 'bg-danger/5 border-danger/35 text-danger'
                    : 'bg-success/5 border-success/35 text-success'
                }`}
              >
                {apiStatus.verificationError ? (
                  <span>
                    <strong>Meta Cloud API Check Failed:</strong> {apiStatus.verificationError}
                  </span>
                ) : apiStatus.sameAsWabaWarning ? (
                  <span>
                    <strong>Configuration Warning:</strong> Your <code>WHATSAPP_PHONE_NUMBER_ID</code> matches <code>WHATSAPP_BUSINESS_ACCOUNT_ID</code>. In Meta API Setup, use the <strong>Phone number ID</strong> (not the WABA ID).
                  </span>
                ) : (
                  <span>
                    <strong>Meta Cloud API Verified:</strong> Sending from <strong>{apiStatus.verifiedDisplayPhone}</strong>
                    {apiStatus.verifiedName ? ` (${apiStatus.verifiedName})` : ''} · Phone ID {apiStatus.phoneNumberIdMasked}.
                  </span>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="wa-alert-admin-numbers"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Admin WhatsApp Numbers (comma-separated, e.g. +919849011223)
                </label>
                <input
                  id="wa-alert-admin-numbers"
                  type="text"
                  value={alertAdminNumbersText}
                  onChange={(e) => setAlertAdminNumbersText(e.target.value)}
                  placeholder="+91 98490 11223, +91 98200 12345"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md tabular-nums"
                />
                <div className="text-[11px] text-muted-foreground mt-1">
                  Auto-synced from active Admin profiles:{' '}
                  {rosterAdminPhones.length > 0
                    ? rosterAdminPhones.map((r) => `${r.name} (${r.phone})`).join(', ')
                    : alertConfig?.syncedAdminNumbers?.length
                      ? alertConfig.syncedAdminNumbers.join(', ')
                      : 'Add your phone in Settings > Profile & Desk or enter above'}
                </div>
              </div>

              <div>
                <label
                  htmlFor="wa-alert-staff-numbers"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Staff / Advisor WhatsApp Numbers (comma-separated)
                </label>
                <input
                  id="wa-alert-staff-numbers"
                  type="text"
                  value={alertStaffNumbersText}
                  onChange={(e) => setAlertStaffNumbersText(e.target.value)}
                  placeholder="+91 99001 22334, +91 97001 44556"
                  className="w-full px-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md tabular-nums"
                />
                <div className="text-[11px] text-muted-foreground mt-1">
                  Auto-synced from Staff Roster:{' '}
                  {rosterStaffPhones.length > 0
                    ? rosterStaffPhones.map((r) => `${r.name} (${r.phone})`).join(', ')
                    : alertConfig?.syncedStaffNumbers?.length
                      ? alertConfig.syncedStaffNumbers.join(', ')
                      : 'Add staff phones under Staff, Team & RBAC or enter above'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-border text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/30 border border-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertAdminEnabled}
                  onChange={(e) => setAlertAdminEnabled(e.target.checked)}
                  className="rounded accent-whatsapp w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Instant Admin Alert
                  </strong>
                  <span className="text-muted-foreground">
                    Message Admin immediately when a lead arrives
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/30 border border-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={alertStaffEnabled}
                  onChange={(e) => setAlertStaffEnabled(e.target.checked)}
                  className="rounded accent-whatsapp w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Instant Staff Alert
                  </strong>
                  <span className="text-muted-foreground">
                    Message assigned advisor / staff on new lead
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/30 border border-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={notifyAllStaffEnabled}
                  onChange={(e) => setNotifyAllStaffEnabled(e.target.checked)}
                  className="rounded accent-whatsapp w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Notify All Active Staff
                  </strong>
                  <span className="text-muted-foreground">
                    Broadcast new lead alert to all listed staff numbers
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-muted/30 border border-border cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoWelcomeLeadEnabled}
                  onChange={(e) => setAutoWelcomeLeadEnabled(e.target.checked)}
                  className="rounded accent-whatsapp w-4 h-4 mt-0.5"
                />
                <span>
                  <strong className="text-foreground block">
                    Auto Welcome to Lead
                  </strong>
                  <span className="text-muted-foreground">
                    Send instant WhatsApp welcome to consented lead
                  </span>
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-border">
              <div>
                <label
                  htmlFor="wa-team-alert-tpl"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Admin &amp; Staff Instant Alert Message Template
                </label>
                <textarea
                  id="wa-team-alert-tpl"
                  rows={4}
                  maxLength={900}
                  value={alertTeamTemplate}
                  onChange={(e) => setAlertTeamTemplate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-mono"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Variables: <code>{'{{name}}'}</code>, <code>{'{{phone}}'}</code>, <code>{'{{plan}}'}</code>, <code>{'{{cover}}'}</code>, <code>{'{{monthly}}'}</code>, <code>{'{{source}}'}</code>, <code>{'{{advisor}}'}</code>, <code>{'{{crmUrl}}'}</code>
                </p>
              </div>

              <div>
                <label
                  htmlFor="wa-lead-welcome-tpl"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Lead Instant Welcome Message Template
                </label>
                <textarea
                  id="wa-lead-welcome-tpl"
                  rows={4}
                  maxLength={900}
                  value={alertWelcomeTemplate}
                  onChange={(e) => setAlertWelcomeTemplate(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-mono"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Sent automatically to the customer&apos;s WhatsApp number when opt-in consent is active.
                </p>
              </div>
            </div>
          </form>

          {/* Delivery Log Table */}
          <div className="bg-card border border-border rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading text-base text-foreground">
                  WhatsApp Instant Alert Dispatch Log ({effectiveAlertLogs.length})
                </h3>
                <p className="text-xs text-muted-foreground">
                  Tracks every Admin alert, Staff alert, and Lead Welcome message triggered across Website Quotes, Ad Webhooks, and CRM Lead Creation.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadApiStatus()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary/60 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Refresh Log</span>
              </button>
            </div>

            {effectiveAlertLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground">
                No WhatsApp instant alerts dispatched yet. Add a lead or click <strong>Send Test Instant Alert</strong> above.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                      <th className="py-2.5 px-4">Role &amp; Recipient</th>
                      <th className="py-2.5 px-4">Lead &amp; Plan</th>
                      <th className="py-2.5 px-4">Message Preview</th>
                      <th className="py-2.5 px-4">Delivery Status</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {effectiveAlertLogs.map((entry) => (
                      <tr key={entry.id} className="hover:bg-muted/30 align-top">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded border mb-1 ${
                              entry.recipientRole === 'admin'
                                ? 'bg-primary/10 text-primary border-primary/30'
                                : entry.recipientRole === 'staff'
                                  ? 'bg-accent/10 text-accent border-accent/30'
                                  : 'bg-whatsapp/15 text-whatsapp border-whatsapp/30'
                            }`}
                          >
                            {entry.recipientRole === 'lead'
                              ? 'LEAD WELCOME'
                              : `${entry.recipientRole} ALERT`}
                          </span>
                          <div className="font-semibold text-foreground">
                            {entry.recipientName}
                          </div>
                          <div className="text-muted-foreground font-mono text-[11px] tabular-nums">
                            +{entry.recipientPhone}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-foreground">
                            {entry.leadName}
                          </div>
                          <div className="text-muted-foreground">
                            {entry.planName} · {entry.source}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums mt-0.5">
                            {new Date(entry.createdAt).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                              hour12: true,
                            })} IST
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-[300px]">
                          <p className="text-foreground whitespace-pre-line line-clamp-3">
                            {entry.messageText}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              entry.status === 'sent'
                                ? 'text-success'
                                : entry.status === 'failed'
                                  ? 'text-danger'
                                  : entry.status === 'skipped'
                                    ? 'text-muted-foreground'
                                    : 'text-whatsapp'
                            }`}
                          >
                            {entry.status === 'sent'
                              ? 'Sent via Cloud API'
                              : entry.status === 'failed'
                                ? 'API Failed'
                                : entry.status === 'skipped'
                                  ? 'Skipped (Opted Out)'
                                  : 'Ready for WhatsApp'}
                          </span>
                          {entry.errorMessage && (
                            <div className="text-[11px] text-muted-foreground max-w-[320px] whitespace-normal mt-0.5 leading-relaxed">
                              {entry.errorMessage}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {entry.status !== 'skipped' && (
                              <a
                                href={entry.waWebUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-whatsapp text-whatsapp-foreground hover:opacity-95"
                              >
                                <span>Open WhatsApp</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                            {apiStatus?.configured && entry.status !== 'sent' && entry.status !== 'skipped' && (
                              <button
                                type="button"
                                disabled={retryingAlertId === entry.id}
                                onClick={() => void handleRetryInstantAlert(entry.id)}
                                className="px-2 py-1 text-[11px] font-semibold rounded border border-border hover:border-primary/60 cursor-pointer"
                              >
                                {retryingAlertId === entry.id ? '...' : 'Retry'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteInstantAlert(entry.id)}
                              className="p-1 text-muted-foreground hover:text-danger cursor-pointer"
                              title="Delete log entry"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 1 + 9: WhatsApp Customer Chat & Customer Reply Tracking */}
      {subTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue */}
          <div className="lg:col-span-5 bg-card border border-border rounded-xl overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-heading text-base text-foreground">
                  Customer Chat Inbox
                </h2>
                <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                  {filteredQueueLeads.length} contacts
                </span>
              </div>
              <input
                type="search"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder="Search customer, phone or plan..."
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
              />
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'uncontacted', label: 'New / Idle' },
                    { id: 'replied', label: 'Replied' },
                    { id: 'opted_out', label: 'Opted Out' },
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setQueueFilter(flt.id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                      queueFilter === flt.id
                        ? 'bg-whatsapp text-whatsapp-foreground border-whatsapp'
                        : 'bg-background text-muted-foreground border-border hover:text-foreground'
                    }`}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredQueueLeads.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground text-center">
                No prospects match the current filter.
              </div>
            ) : (
              <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
                {filteredQueueLeads.map((lead) => {
                  const isSelected = selectedLead?.id === lead.id;
                  const consentOk =
                    lead.whatsappConsent !== false &&
                    lead.customerReplyStatus !== 'opted_out';
                  const waStatus = lead.whatsappAutoStatus || 'idle';
                  const replyStatus = lead.customerReplyStatus || 'awaiting';
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => setActiveLeadId(lead.id)}
                      className={`w-full text-left p-3.5 transition-colors cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-whatsapp/10'
                          : 'hover:bg-muted/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-foreground truncate">
                          {lead.fullName}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!consentOk && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-danger/10 text-danger border border-danger/30">
                              Opted Out
                            </span>
                          )}
                          <span
                            className={`text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                              replyStatus === 'replied'
                                ? 'bg-primary/10 text-primary'
                                : waStatus === 'sent'
                                  ? 'bg-whatsapp/10 text-whatsapp'
                                  : 'bg-muted text-muted-foreground'
                            }`}
                          >
                            {replyStatus === 'replied'
                              ? 'Replied'
                              : AUTO_STATUS_LABELS[waStatus]}
                          </span>
                        </div>
                      </div>
                      <div className="text-xs text-muted-foreground truncate tabular-nums">
                        {lead.whatsappNumber || lead.phone} · {lead.planName}
                      </div>
                      <div className="text-[11px] text-muted-foreground tabular-nums">
                        Stage: {STAGE_LABELS[lead.stage]} · Next:{' '}
                        {lead.nextFollowUp || 'Unscheduled'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Pane: Conversation Thread + Reply Tracking + Template Dispatch */}
          <div className="lg:col-span-7 bg-card border border-border rounded-xl p-5 space-y-4">
            {selectedLead ? (
              <>
                {/* Header + Consent + Edit Number */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                  <div className="space-y-1">
                    {editingPhoneLeadId === selectedLead.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingPhoneValue}
                          onChange={(e) => setEditingPhoneValue(e.target.value)}
                          placeholder="+91 98..."
                          className="px-2.5 py-1 text-xs bg-background border border-border rounded"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveWhatsAppNumber(selectedLead)}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-whatsapp text-whatsapp-foreground cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPhoneLeadId(null)}
                          className="px-2 py-1 text-xs rounded border border-border cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                        <span>{selectedLead.whatsappNumber || selectedLead.phone}</span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPhoneLeadId(selectedLead.id);
                              setEditingPhoneValue(
                                selectedLead.whatsappNumber || selectedLead.phone
                              );
                            }}
                            title="Edit WhatsApp number"
                            className="inline-flex items-center gap-1 text-[11px] text-whatsapp hover:underline cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            <span>Edit Number</span>
                          </button>
                        )}
                      </div>
                    )}
                    <h3 className="font-heading text-lg text-foreground">
                      {selectedLead.fullName}
                    </h3>
                    <div className="text-xs text-muted-foreground">
                      {selectedLead.planName} · ₹{selectedLead.coverCrore} Cr ·{' '}
                      {STAGE_LABELS[selectedLead.stage]}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => void handleToggleLeadConsent(selectedLead)}
                      className={`px-2.5 py-1.5 text-xs font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                        selectedLead.whatsappConsent === false ||
                        selectedLead.customerReplyStatus === 'opted_out'
                          ? 'bg-danger/10 border-danger/30 text-danger'
                          : 'bg-success/10 border-success/30 text-success'
                      }`}
                    >
                      {selectedLead.whatsappConsent === false ||
                      selectedLead.customerReplyStatus === 'opted_out'
                        ? 'Opted Out (Click to Opt-In)'
                        : 'Opt-In Consent Verified'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectLead(selectedLead.id)}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border hover:border-primary/60 cursor-pointer whitespace-nowrap"
                    >
                      Open Lead Inspector
                    </button>
                  </div>
                </div>

                {/* Live Bidirectional WhatsApp Chat Thread */}
                <div className="border border-border rounded-lg bg-muted/20 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-whatsapp" aria-hidden="true" />
                      <span>WhatsApp Customer Chat Thread</span>
                    </span>
                    <span className="text-[11px] text-muted-foreground tabular-nums">
                      {whatsappThreadItems.length} messages logged
                    </span>
                  </div>

                  {whatsappThreadItems.length === 0 ? (
                    <div className="text-xs text-muted-foreground py-4 text-center">
                      No WhatsApp messages logged yet for {selectedLead.fullName}. Send a welcome template below or log an incoming reply.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[210px] overflow-y-auto pr-1">
                      {whatsappThreadItems
                        .slice()
                        .reverse()
                        .map((msg) => {
                          const isInbound = msg.summary.startsWith('[CUSTOMER REPLY]');
                          const cleanBody = msg.summary
                            .replace(/^\[CUSTOMER REPLY\]\s*/, '')
                            .replace(/^WhatsApp sent:\s*/i, '')
                            .replace(/^\[OUTBOUND:[^\]]+\]\s*/, '');
                          const timeLabel = msg.createdAt?.toDate
                            ? `${msg.createdAt.toDate().toLocaleString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit',
                                hour12: true,
                              })} IST`
                            : 'Logged';
                          return (
                            <div
                              key={msg.id}
                              className={`flex ${isInbound ? 'justify-start' : 'justify-end'}`}
                            >
                              <div
                                className={`max-w-[85%] rounded-lg px-3 py-2 text-xs space-y-1 border ${
                                  isInbound
                                    ? 'bg-card border-border text-foreground'
                                    : 'bg-whatsapp/10 border-whatsapp/30 text-foreground'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3 text-[10px] font-semibold">
                                  <span
                                    className={
                                      isInbound ? 'text-primary' : 'text-whatsapp'
                                    }
                                  >
                                    {isInbound ? `${selectedLead.fullName} (Customer)` : `${msg.authorName} (Advisor)`}
                                  </span>
                                  <span className="text-muted-foreground tabular-nums">
                                    {timeLabel}
                                  </span>
                                </div>
                                <p className="leading-relaxed whitespace-pre-line">
                                  {cleanBody}
                                </p>
                                {msg.outcome && (
                                  <div className="text-[10px] text-muted-foreground">
                                    {msg.outcome}
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}

                  {/* Quick 24h Session Reply & Incoming Customer Reply Tracker */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2 border-t border-border">
                    <form onSubmit={handleSendSessionChat} className="flex gap-1.5">
                      <input
                        type="text"
                        value={sessionReplyText}
                        onChange={(e) => setSessionReplyText(e.target.value)}
                        placeholder="Quick 24h session reply..."
                        disabled={
                          selectedLead.whatsappConsent === false ||
                          selectedLead.customerReplyStatus === 'opted_out' ||
                          !canEdit
                        }
                        className="flex-1 px-2.5 py-1.5 text-xs bg-background border border-border rounded-md disabled:opacity-50"
                      />
                      <button
                        type="submit"
                        disabled={
                          sendingApi ||
                          !sessionReplyText.trim() ||
                          selectedLead.whatsappConsent === false ||
                          selectedLead.customerReplyStatus === 'opted_out' ||
                          !canEdit
                        }
                        className="px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Reply
                      </button>
                    </form>

                    <form onSubmit={handleLogIncomingCustomerReply} className="flex gap-1.5">
                      <input
                        type="text"
                        value={incomingReplyText}
                        onChange={(e) => setIncomingReplyText(e.target.value)}
                        placeholder="Log customer reply (e.g. Call at 5pm or STOP)..."
                        disabled={!canEdit}
                        className="flex-1 px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                      />
                      <button
                        type="submit"
                        disabled={loggingReply || !incomingReplyText.trim() || !canEdit}
                        className="px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Log Reply
                      </button>
                    </form>
                  </div>
                </div>

                {/* Template Selector + Customer Reply Tracking Dropdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="wa-panel-template-select"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      WhatsApp Automation Template
                    </label>
                    <select
                      id="wa-panel-template-select"
                      value={selectedTemplate?.id || ''}
                      onChange={(e) => setSelectedTemplateId(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-medium"
                    >
                      {templates.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          [{tpl.approvalStatus}] {tpl.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="wa-panel-reply-status"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Customer Reply Tracking
                    </label>
                    <select
                      id="wa-panel-reply-status"
                      disabled={!canEdit}
                      value={selectedLead.customerReplyStatus || 'awaiting'}
                      onChange={(e) => {
                        const nextStatus = e.target.value as CustomerReplyStatus;
                        void updateLeadRecord(
                          user,
                          selectedLead,
                          {
                            customerReplyStatus: nextStatus,
                            whatsappConsent:
                              nextStatus === 'opted_out'
                                ? false
                                : selectedLead.whatsappConsent ?? true,
                          },
                          isAdmin
                        );
                        onAudit?.(
                          'Updated Reply Tracking',
                          selectedLead.fullName,
                          nextStatus
                        );
                      }}
                      className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-medium"
                    >
                      <option value="awaiting">Awaiting Customer Reply</option>
                      <option value="replied">Customer Replied</option>
                      <option value="opted_out">Opted Out (Blocked)</option>
                    </select>
                  </div>
                </div>

                {/* Compliance Badges + AI Draft */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-[11px] font-semibold px-2 py-1 rounded border ${
                        selectedTemplate?.approvalStatus === 'APPROVED'
                          ? 'bg-success/10 text-success border-success/30'
                          : 'bg-warning/10 text-warning border-warning/30'
                      }`}
                    >
                      Meta Status: {selectedTemplate?.approvalStatus || 'PENDING_REVIEW'} (
                      {selectedTemplate?.category || 'UTILITY'})
                    </span>
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {selectedTemplate?.metaName}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={draftingAi}
                    onClick={() => void handleAiPersonalize()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{draftingAi ? 'Personalizing...' : 'Personalize with AI'}</span>
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="wa-panel-message-preview"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Template Message Composer
                  </label>
                  <textarea
                    id="wa-panel-message-preview"
                    rows={3}
                    maxLength={560}
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm bg-background border border-border rounded-md leading-relaxed"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScheduleFollowUp}
                    onChange={(e) => setAutoScheduleFollowUp(e.target.checked)}
                    className="rounded accent-whatsapp w-4 h-4"
                  />
                  <span>
                    Schedule next CRM follow-up (+2 days) &amp; enable reminder on dispatch
                  </span>
                </label>

                {(selectedLead.whatsappConsent === false ||
                  selectedLead.customerReplyStatus === 'opted_out') && (
                  <div className="p-3 rounded-md bg-danger/10 border border-danger/30 text-xs text-danger font-semibold flex items-center gap-2">
                    <Ban className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Consent Guardrail: Customer has opted out. Verify opt-in consent before sending automated messages.
                    </span>
                  </div>
                )}

                {selectedTemplate && selectedTemplate.approvalStatus !== 'APPROVED' && (
                  <div className="p-3 rounded-md bg-warning/10 border border-warning/30 text-xs text-warning font-semibold flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Meta Template Compliance: "{selectedTemplate.metaName}" is {selectedTemplate.approvalStatus}. Approve this template before dispatching.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => void handleMarkScheduled(selectedLead)}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary/60 cursor-pointer whitespace-nowrap"
                  >
                    Mark as Scheduled
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={
                        sendingApi ||
                        !canEdit ||
                        selectedLead.whatsappConsent === false ||
                        selectedLead.customerReplyStatus === 'opted_out' ||
                        selectedTemplate?.approvalStatus !== 'APPROVED'
                      }
                      onClick={() =>
                        selectedTemplate &&
                        void handleDispatchTemplateToLead(selectedLead, selectedTemplate)
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {sendingApi
                          ? 'Dispatching...'
                          : apiStatus?.mode === 'cloud_api'
                            ? 'Send via WhatsApp API'
                            : 'Verify & Send WhatsApp'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Add a lead to start WhatsApp Customer Chat and automation workflows.
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 3 + 4: Automatic Welcome Message & Meta-Approved Follow-up Templates (Add/Edit/Delete) */}
      {subTab === 'welcome_templates' && (
        <div className="space-y-6">
          {/* Automatic Welcome Message Queue */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-whatsapp" aria-hidden="true" />
                  <span>Automatic Welcome Message Engine</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Instantly welcome newly captured Website, Facebook, Instagram, and Referral leads using your Meta-approved welcome template (<span className="font-mono">revinsure_welcome_v1</span>).
                </p>
              </div>
              <button
                type="button"
                onClick={handleToggleAutoWelcome}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                  autoWelcomeEnabled
                    ? 'bg-whatsapp text-whatsapp-foreground border-whatsapp'
                    : 'bg-muted text-muted-foreground border-border'
                }`}
              >
                {autoWelcomeEnabled ? 'Auto-Welcome Active' : 'Auto-Welcome Paused'}
              </button>
            </div>

            {uncontactedWelcomeLeads.length === 0 ? (
              <div className="p-4 rounded-lg bg-success/10 border border-success/30 text-xs text-success flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>All consented new leads have received their welcome message.</span>
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg">
                {uncontactedWelcomeLeads.slice(0, 10).map((lead) => {
                  const welcomeTpl =
                    templates.find((t) => t.id === 'revinsure_welcome_v1') ||
                    templates[0];
                  return (
                    <div
                      key={lead.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-background"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-foreground">
                            {lead.fullName}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/30">
                            {lead.source}
                          </span>
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-success/10 text-success">
                            Consent OK
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {lead.whatsappNumber || lead.phone} · {lead.planName} · ₹
                          {lead.coverCrore} Cr
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveLeadId(lead.id);
                            setSelectedTemplateId(welcomeTpl.id);
                            setSubTab('chat');
                          }}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border hover:border-whatsapp/60 cursor-pointer whitespace-nowrap"
                        >
                          Open Chat
                        </button>
                        <button
                          type="button"
                          disabled={sendingApi || !canEdit || !autoWelcomeEnabled}
                          onClick={() =>
                            void handleDispatchTemplateToLead(
                              lead,
                              welcomeTpl,
                              renderTemplateBody(welcomeTpl.body, {
                                name: lead.fullName,
                                plan: lead.planName,
                                cover: lead.coverCrore,
                                monthly: lead.estimatedMonthly,
                              })
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Send Welcome</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Meta-Approved Follow-up Templates Manager (Add, Edit & Delete) */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-heading text-base text-foreground">
                Follow-up Templates &amp; Meta Approval Manager (Add, Edit &amp; Delete)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Create and manage WhatsApp templates with variables ({'{{name}}'}, {'{{plan}}'}, {'{{amount}}'}, {'{{dueDate}}'}). Only <span className="font-semibold text-success">APPROVED</span> templates can be dispatched under WhatsApp Business compliance rules.
              </p>
            </div>

            <form
              onSubmit={handleSaveTemplate}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-lg bg-muted/30 border border-border"
            >
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Meta Template Name
                </label>
                <input
                  type="text"
                  required
                  value={tplMetaName}
                  onChange={(e) => setTplMetaName(e.target.value)}
                  placeholder="e.g. revinsure_claim_help_v1"
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-mono"
                />
              </div>
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Display Title
                </label>
                <input
                  type="text"
                  required
                  value={tplLabel}
                  onChange={(e) => setTplLabel(e.target.value)}
                  placeholder="e.g. Claim Assistance Check-In"
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Category</label>
                <select
                  value={tplCategory}
                  onChange={(e) => setTplCategory(e.target.value as TemplateCategory)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  <option value="UTILITY">UTILITY</option>
                  <option value="MARKETING">MARKETING</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">
                  Meta Approval
                </label>
                <select
                  value={tplApproval}
                  onChange={(e) => setTplApproval(e.target.value as MetaApprovalStatus)}
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                >
                  <option value="PENDING_REVIEW">PENDING_REVIEW</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">Intent Tag</label>
                <input
                  type="text"
                  value={tplIntent}
                  onChange={(e) => setTplIntent(e.target.value)}
                  placeholder="Short AI intent"
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>
              <div className="md:col-span-9">
                <label className="block text-xs font-semibold mb-1">
                  Approved Message Body
                </label>
                <input
                  type="text"
                  required
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  placeholder="Namaste {{name}}, update regarding {{plan}}..."
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>
              <div className="md:col-span-3 flex items-end gap-2">
                <button
                  type="submit"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{editingTemplateId ? 'Save Template' : 'Add Template'}</span>
                </button>
                {editingTemplateId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTemplateId(null);
                      setTplMetaName('');
                      setTplLabel('');
                      setTplIntent('');
                      setTplBody('');
                    }}
                    className="py-2 px-2.5 text-xs font-semibold rounded-md border border-border bg-background cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </form>

            <div className="divide-y divide-border border border-border rounded-lg">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-background"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {tpl.label}
                      </span>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-muted text-muted-foreground">
                        {tpl.metaName}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-accent/10 text-accent border border-accent/30">
                        {tpl.category}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCycleApproval(tpl.id)}
                        title="Click to cycle Meta approval status"
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border cursor-pointer ${
                          tpl.approvalStatus === 'APPROVED'
                            ? 'bg-success/10 text-success border-success/30'
                            : tpl.approvalStatus === 'REJECTED'
                              ? 'bg-danger/10 text-danger border-danger/30'
                              : 'bg-warning/10 text-warning border-warning/30'
                        }`}
                      >
                        {tpl.approvalStatus}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {tpl.body}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTemplateId(tpl.id);
                        setSubTab('chat');
                      }}
                      className="px-2.5 py-1.5 text-xs font-semibold rounded border border-whatsapp/30 text-whatsapp bg-whatsapp/10 hover:bg-whatsapp/15 cursor-pointer whitespace-nowrap"
                    >
                      Use in Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTemplateId(tpl.id);
                        setTplMetaName(tpl.metaName);
                        setTplLabel(tpl.label);
                        setTplCategory(tpl.category);
                        setTplApproval(tpl.approvalStatus);
                        setTplIntent(tpl.intent);
                        setTplBody(tpl.body);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-border hover:border-primary/60 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTemplate(tpl.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-border text-danger hover:bg-danger/5 hover:border-danger/40 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODULE 5 + 6: Premium Due Notifications & Policy Renewal Reminders */}
      {subTab === 'premium_renewals' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Premium Due Notifications */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-warning" aria-hidden="true" />
                  <span>Premium Due Notifications</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Upcoming &amp; overdue premiums synced from Policies and Payments.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-warning/10 text-warning border border-warning/30 tabular-nums">
                {premiumDueFeed.length} due
              </span>
            </div>

            {premiumDueFeed.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground text-center border border-dashed border-border rounded-lg">
                No pending or upcoming policy premiums found right now.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg max-h-[520px] overflow-y-auto">
                {premiumDueFeed.map((item) => (
                  <div key={item.id} className="p-3.5 space-y-2 bg-background">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-foreground">
                          {item.customerName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {item.policyNumber} · {item.planName}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                          item.urgent
                            ? 'bg-danger/10 text-danger border-danger/30'
                            : 'bg-warning/10 text-warning border-warning/30'
                        }`}
                      >
                        {item.statusLabel}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="font-semibold text-foreground">
                        ₹{item.amount.toLocaleString('en-IN')} · Due {item.dueDate}
                      </span>
                      <div className="flex items-center gap-2">
                        {!item.consentVerified && (
                          <span className="text-[11px] font-semibold text-danger">
                            Opted Out
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={sendingApi || !canEdit || !item.consentVerified}
                          onClick={() =>
                            void handleFeedDispatch({
                              name: item.customerName,
                              phone: item.phone,
                              templateId: 'revinsure_premium_due_v1',
                              vars: {
                                name: item.customerName,
                                plan: item.planName,
                                amount: item.amount,
                                policyNo: item.policyNumber,
                                dueDate: item.dueDate,
                              },
                              consentVerified: item.consentVerified,
                              matchedLead: item.matchedLead,
                              auditAction: 'Sent Premium Due WhatsApp',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" aria-hidden="true" />
                          <span>Send Due Alert</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Policy Renewal Reminders */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-accent" aria-hidden="true" />
                  <span>Policy Renewal Reminders</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Policies in grace period, lapsed, or renewing within 45 days.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-accent/10 text-accent border border-accent/30 tabular-nums">
                {renewalReminderFeed.length} renewals
              </span>
            </div>

            {renewalReminderFeed.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground text-center border border-dashed border-border rounded-lg">
                No policies require renewal reminders in the next 45 days.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg max-h-[520px] overflow-y-auto">
                {renewalReminderFeed.map(({ policy, daysDelta, consentVerified, matchedLead }) => (
                  <div key={policy.id} className="p-3.5 space-y-2 bg-background">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-foreground">
                          {policy.customerName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {policy.policyNumber} · {policy.planName} ({policy.paymentFrequency})
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap ${
                          policy.status === 'lapsed' || policy.status === 'grace_period'
                            ? 'bg-danger/10 text-danger border-danger/30'
                            : 'bg-accent/10 text-accent border-accent/30'
                        }`}
                      >
                        {policy.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
                      <span className="text-foreground">
                        Due {policy.nextDueDate}
                        {daysDelta !== null
                          ? daysDelta < 0
                            ? ` (${Math.abs(daysDelta)}d overdue)`
                            : daysDelta === 0
                              ? ' (Due Today)'
                              : ` (in ${daysDelta}d)`
                          : ''}
                      </span>
                      <button
                        type="button"
                        disabled={sendingApi || !canEdit || !consentVerified}
                        onClick={() =>
                          void handleFeedDispatch({
                            name: policy.customerName,
                            phone: policy.phone,
                            templateId: 'revinsure_policy_renewal_v1',
                            vars: {
                              name: policy.customerName,
                              plan: policy.planName,
                              policyNo: policy.policyNumber,
                              dueDate: policy.nextDueDate,
                            },
                            consentVerified,
                            matchedLead,
                            auditAction: 'Sent Policy Renewal WhatsApp',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Send className="w-3 h-3" aria-hidden="true" />
                        <span>Send Renewal</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 7 + 8: Birthday Wishes & Policy Status Messages */}
      {subTab === 'birthday_status' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Birthday Wishes */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <Cake className="w-4 h-4 text-accent" aria-hidden="true" />
                  <span>Birthday Wishes Automation</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Sorted by upcoming customer birthdays with consent verification.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-accent/10 text-accent border border-accent/30 tabular-nums">
                {customers.length} customers
              </span>
            </div>

            {birthdayFeed.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground text-center border border-dashed border-border rounded-lg">
                Add customers with Date of Birth in Customers CRM to trigger birthday wishes.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg max-h-[520px] overflow-y-auto">
                {birthdayFeed.map(({ customer, daysUntil, consentVerified }) => (
                  <div key={customer.id} className="p-3.5 space-y-2 bg-background">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold text-sm text-foreground">
                          {customer.fullName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {customer.whatsappNumber || customer.phone} · DOB:{' '}
                          {customer.dateOfBirth || 'Not set'}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border whitespace-nowrap tabular-nums ${
                          daysUntil === 0
                            ? 'bg-primary text-primary-foreground border-primary'
                            : daysUntil !== null && daysUntil <= 7
                              ? 'bg-warning/10 text-warning border-warning/30'
                              : 'bg-muted text-muted-foreground border-border'
                        }`}
                      >
                        {daysUntil === null
                          ? 'No DOB'
                          : daysUntil === 0
                            ? 'Today!'
                            : `In ${daysUntil}d`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() =>
                          void updateCustomerRecord(
                            customer,
                            { whatsappConsent: !consentVerified },
                            isAdmin
                          )
                            .then(() => {
                              onAudit?.(
                                !consentVerified
                                  ? 'Verified Customer WhatsApp Consent'
                                  : 'Opted Out Customer WhatsApp',
                                customer.fullName
                              );
                              onNotify(
                                !consentVerified
                                  ? `WhatsApp consent verified for ${customer.fullName}.`
                                  : `Customer ${customer.fullName} marked as opted out.`
                              );
                            })
                            .catch((err: unknown) =>
                              onError(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to update consent.'
                              )
                            )
                        }
                        className={`text-[11px] font-semibold cursor-pointer ${
                          consentVerified ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {consentVerified ? 'Opt-In Verified' : 'Opted Out (Click to Enable)'}
                      </button>

                      <button
                        type="button"
                        disabled={sendingApi || !canEdit || !consentVerified}
                        onClick={() =>
                          void handleFeedDispatch({
                            name: customer.fullName,
                            phone: customer.whatsappNumber || customer.phone,
                            templateId: 'revinsure_birthday_wish_v1',
                            vars: {
                              name: customer.fullName,
                            },
                            consentVerified,
                            matchedLead: null,
                            auditAction: 'Sent Birthday Wish WhatsApp',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <Cake className="w-3 h-3" aria-hidden="true" />
                        <span>Send Birthday Wish</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Policy Status Messages */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Policy Status Messages</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Send real-time issuance, active policy, or underwriting updates on WhatsApp.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md text-xs font-semibold bg-primary/10 text-primary border border-primary/30 tabular-nums">
                {policies.length} policies
              </span>
            </div>

            {policies.length === 0 ? (
              <div className="p-6 text-xs text-muted-foreground text-center border border-dashed border-border rounded-lg">
                No policies found yet. Issue or add a policy to send policy status messages.
              </div>
            ) : (
              <div className="divide-y divide-border border border-border rounded-lg max-h-[520px] overflow-y-auto">
                {policies.map((pol) => {
                  const consent = findConsentForContact(pol.phone, pol.customerName);
                  return (
                    <div key={pol.id} className="p-3.5 space-y-2 bg-background">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-sm text-foreground">
                            {pol.customerName}
                          </div>
                          <div className="text-xs text-muted-foreground tabular-nums">
                            {pol.policyNumber} · {pol.planName}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/30 uppercase">
                          {pol.status.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-muted-foreground tabular-nums">
                          {pol.insuranceCompany || 'Insurer'} · ₹{pol.sumAssuredCrore} Cr
                        </span>
                        <button
                          type="button"
                          disabled={sendingApi || !canEdit || !consent.consentVerified}
                          onClick={() =>
                            void handleFeedDispatch({
                              name: pol.customerName,
                              phone: pol.phone,
                              templateId: 'revinsure_policy_status_v1',
                              vars: {
                                name: pol.customerName,
                                plan: pol.planName,
                                policyNo: pol.policyNumber,
                                status: pol.status.replace('_', ' ').toUpperCase(),
                              },
                              consentVerified: consent.consentVerified,
                              matchedLead: consent.matchedLead,
                              auditAction: 'Sent Policy Status WhatsApp',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-3 h-3" aria-hidden="true" />
                          <span>Send Status</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODULE 2 + Chatbot: WhatsApp Business API Integration & Chatbot Auto-Reply Rules */}
      {subTab === 'api_chatbot' && (
        <div className="space-y-6">
          {/* WhatsApp Business Cloud API Integration Panel */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-whatsapp" aria-hidden="true" />
                  <span>WhatsApp Business API Integration (Meta Cloud API)</span>
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Server-side authenticated proxy (<span className="font-mono">/api/whatsapp/send</span>) enforces opt-in consent and template approval before calling Meta Graph API {apiStatus?.graphApiVersion || 'v20.0'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadApiStatus()}
                disabled={loadingApiStatus}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border hover:border-primary/60 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingApiStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh API Health</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                  Connection Mode
                </div>
                <div className="text-sm font-semibold text-foreground">
                  {apiStatus?.configured
                    ? 'Live Meta Cloud API Connected'
                    : 'Secure Web Handoff Fallback'}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  {apiStatus?.configured
                    ? 'Messages dispatch silently via Graph API without opening tabs.'
                    : 'Set WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID in Secrets for direct Cloud API dispatch.'}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                  Phone Number &amp; WABA ID
                </div>
                <div className="text-xs font-mono text-foreground">
                  Phone ID: {apiStatus?.phoneNumberIdMasked || 'Not Configured'}
                </div>
                <div className="text-xs font-mono text-foreground">
                  WABA ID: {apiStatus?.businessAccountIdMasked || 'Not Configured'}
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-muted/30 border border-border space-y-1.5">
                <div className="text-[11px] font-semibold text-muted-foreground uppercase">
                  Webhook Callback Endpoint
                </div>
                <div className="flex items-center justify-between gap-2 bg-background px-2.5 py-1.5 rounded border border-border">
                  <span className="text-xs font-mono truncate">
                    {apiStatus?.webhookUrl || '/api/webhooks/whatsapp'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}${apiStatus?.webhookUrl || '/api/webhooks/whatsapp'}`;
                      void navigator.clipboard?.writeText(url);
                      onNotify('Copied WhatsApp webhook Callback URL to clipboard.');
                    }}
                    className="text-primary hover:opacity-80 cursor-pointer shrink-0"
                    title="Copy Webhook URL"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                  <span>
                    Verify Token:{' '}
                    <span className="font-mono font-semibold text-foreground">
                      {apiStatus?.hasCustomVerifyToken ? 'Custom (from Secrets)' : 'revinsure2026'}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const url = `${window.location.origin}${apiStatus?.webhookUrl || '/api/webhooks/whatsapp'}?verify_token=revinsure2026`;
                      void navigator.clipboard?.writeText(url);
                      onNotify('Copied Callback URL with verify_token=revinsure2026.');
                    }}
                    className="text-primary font-semibold hover:underline cursor-pointer"
                  >
                    Copy + Token
                  </button>
                </div>
              </div>
            </div>

            {/* Interactive WhatsApp Webhook POST Simulator & Recent Webhook Captures */}
            <div className="pt-4 border-t border-border space-y-4">
              <div>
                <h3 className="font-heading text-sm text-foreground">
                  Incoming WhatsApp Webhook Callback Tester (POST &rarr; Leads List)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Send a POST request to <span className="font-mono">/api/webhooks/whatsapp</span> with verify token <span className="font-mono font-semibold">revinsure2026</span> (query, header <span className="font-mono">x-verify-token</span>, or JSON <span className="font-mono">verify_token</span>) to verify and save incoming messages straight into your Leads list.
                </p>
              </div>

              <form
                onSubmit={handleTestWebhookPost}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3.5 rounded-lg bg-muted/30 border border-border items-end"
              >
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">
                    Verify Token
                  </label>
                  <input
                    type="text"
                    required
                    value={testWebhookToken}
                    onChange={(e) => setTestWebhookToken(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md font-mono"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">
                    Sender Name
                  </label>
                  <input
                    type="text"
                    required
                    value={testWebhookName}
                    onChange={(e) => setTestWebhookName(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">
                    WhatsApp Phone
                  </label>
                  <input
                    type="text"
                    required
                    value={testWebhookPhone}
                    onChange={(e) => setTestWebhookPhone(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div className="md:col-span-4">
                  <label className="block text-xs font-semibold mb-1">
                    Incoming WhatsApp Message
                  </label>
                  <input
                    type="text"
                    required
                    value={testWebhookMsg}
                    onChange={(e) => setTestWebhookMsg(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs bg-background border border-border rounded-md"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={testingWebhook}
                    className="w-full py-2 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {testingWebhook ? 'Sending...' : 'Test Webhook POST'}
                  </button>
                </div>
              </form>

              {webhookLogs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-foreground">
                    Recent Webhook Captures ({webhookLogs.length})
                  </div>
                  <div className="divide-y divide-border border border-border rounded-lg max-h-[220px] overflow-y-auto">
                    {webhookLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-background text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-semibold text-foreground">
                            {log.fullName}{' '}
                            <span className="font-normal text-muted-foreground tabular-nums">
                              ({log.phone})
                            </span>
                          </div>
                          <div className="text-muted-foreground truncate">
                            {log.messageText}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${
                              log.savedToFirestore
                                ? 'bg-success/10 text-success border-success/30'
                                : 'bg-accent/10 text-accent border-accent/30'
                            }`}
                          >
                            {log.savedToFirestore ? 'Saved to Leads' : 'Queued for Sync'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Editable / Deletable WhatsApp Chatbot Auto-Reply Rules */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div>
              <h3 className="font-heading text-base text-foreground">
                Customer WhatsApp Chatbot Auto-Reply Rules (Add, Edit &amp; Delete)
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Configure keyword-triggered responses on WhatsApp Business API, including mandatory STOP opt-out handling.
              </p>
            </div>

            <form
              onSubmit={handleSaveChatbotRule}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-3">
                <label className="block text-xs font-semibold mb-1">
                  Trigger Keyword
                </label>
                <input
                  type="text"
                  required
                  value={ruleKeyword}
                  onChange={(e) => setRuleKeyword(e.target.value)}
                  placeholder="e.g. claim / brochure"
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>
              <div className="md:col-span-7">
                <label className="block text-xs font-semibold mb-1">
                  Automated Reply Text
                </label>
                <input
                  type="text"
                  required
                  value={ruleReplyText}
                  onChange={(e) => setRuleReplyText(e.target.value)}
                  placeholder="Enter automated WhatsApp reply..."
                  className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md"
                />
              </div>
              <div className="md:col-span-2 flex gap-2">
                <button
                  type="submit"
                  className="w-full py-2 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  {editingRuleId ? 'Save Rule' : 'Add Rule'}
                </button>
                {editingRuleId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRuleId(null);
                      setRuleKeyword('');
                      setRuleReplyText('');
                    }}
                    className="py-2 px-2.5 text-xs font-semibold rounded-md border border-border cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>

            <div className="divide-y divide-border border border-border rounded-lg">
              {chatbotRules.map((rule) => (
                <div
                  key={rule.id}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-background"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-primary/10 text-primary border border-primary/30">
                        Keyword: {rule.keyword}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleChatbotRule(rule.id)}
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                          rule.active ? 'text-success' : 'text-muted-foreground'
                        }`}
                      >
                        <Clock className="w-3 h-3" aria-hidden="true" />
                        <span>{rule.active ? 'Active' : 'Paused'}</span>
                      </button>
                    </div>
                    <p className="text-xs text-foreground">{rule.replyText}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRuleId(rule.id);
                        setRuleKeyword(rule.keyword);
                        setRuleReplyText(rule.replyText);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded border border-border hover:border-primary/60 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteChatbotRule(rule.id)}
                      className="px-2.5 py-1 text-xs font-semibold rounded border border-border text-danger hover:bg-danger/5 hover:border-danger/40 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

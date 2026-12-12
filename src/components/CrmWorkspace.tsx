import { useState, useEffect, useMemo, useRef, FormEvent, ChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { User } from 'firebase/auth';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flag,
  FolderOpen,
  Kanban,
  LayoutList,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Shield,
  ShieldOff,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AiCallAgentPanel } from './AiCallAgentPanel';
import { AdsFunnelChart } from './AdsFunnelChart';
import { AllInOneCommandHub } from './AllInOneCommandHub';
import { ClaimsDeskPanel } from './ClaimsDeskPanel';
import { CommissionAnalysisChatPanel } from './CommissionAnalysisChatPanel';
import { CrmCalculatorPanel } from './CrmCalculatorPanel';
import { CrmCommandPalette } from './CrmCommandPalette';
import { CrmDashboardOverview } from './CrmDashboardOverview';
import { CrmFilesPanel } from './CrmFilesPanel';
import { CrmSettingsPanel } from './CrmSettingsPanel';
import { CrmSideNav, CrmTab } from './CrmSideNav';
import { CustomersDirectoryPanel } from './CustomersDirectoryPanel';
import { DomainWorkflowAgentPanel } from './DomainWorkflowAgentPanel';
import { EmailAlertsPanel } from './EmailAlertsPanel';
import { EmailTemplatesLibrary } from './EmailTemplatesLibrary';
import { FollowUpCalendar } from './FollowUpCalendar';
import { FollowUpReminderAutomationPanel } from './FollowUpReminderAutomationPanel';
import { IncomingLeadsCharts } from './IncomingLeadsCharts';
import { LeadKanbanBoard } from './LeadKanbanBoard';
import { LeadTagsManagerModal } from './LeadTagsManagerModal';
import { PaymentsRenewalsPanel } from './PaymentsRenewalsPanel';
import { PoliciesRenewalsPanel } from './PoliciesRenewalsPanel';
import { ProductsCatalogPanel } from './ProductsCatalogPanel';
import { ReportsAnalyticsPanel } from './ReportsAnalyticsPanel';
import { SalesFunnelMarketingPanel } from './SalesFunnelMarketingPanel';
import { WebinarsMeetPanel } from './WebinarsMeetPanel';
import { WhatsAppAutomationPanel } from './WhatsAppAutomationPanel';
import { PWAInstallButton } from './PWAInstallButton';
import {
  useVoiceAnnouncements,
  VoiceAnnouncementToggle,
} from './VoiceAnnouncementToggle';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  CrmWorkspaceSettings,
  loadCrmSettings,
  resetCrmSettings,
  saveCrmSettings,
} from '../utils/crmSettings';
import { downloadLeadsCsv } from '../utils/exportLeadsCsv';
import { computeLeadScore, LeadScoreResult } from '../utils/leadScoring';
import {
  getTagColorStyle,
  LeadTagColor,
  RECOMMENDED_STARTER_TAGS,
  TAG_COLOR_PALETTE,
} from '../utils/leadTags';
import { INSURANCE_PLANS } from '../data/insuranceData';
import { signInWithGoogle, signOutUser } from '../firebase';
import {
  ackPublicQuoteLeads,
  ActivityType,
  addDaysToDateInput,
  addLeadActivity,
  AdvisorProfileRecord,
  AppointmentRecord,
  approveAdvisorAsRole,
  AuditLogRecord,
  ClaimRecord,
  completeFollowUpAndScheduleNext,
  createAppointmentRecord,
  createCustomerRecord,
  createInsuranceProductRecord,
  createLeadRecord,
  createLeadTag,
  createPolicyPaymentRecord,
  CrmFileRecord,
  CrmPortalRole,
  CustomerRecord,
  CustomerReplyStatus,
  deleteAuditLogRecord,
  deleteEmailTemplate,
  deleteInboundLeadRecord,
  deleteLeadRecord,
  deleteLeadTag,
  deletePolicyRecord,
  deleteTeamEmailNotification,
  dispatchInstantWhatsAppAlerts,
  EmailNotificationEvent,
  EmailNotificationRecord,
  EmailProviderConfig,
  EmailTemplateRecord,
  EmailTemplateStage,
  ensureAdvisorProfile,
  fetchAndSyncMetaWebhookLeads,
  fetchAndSyncPublicQuoteLeads,
  fetchAndSyncWhatsAppWebhookLeads,
  fetchEmailNotifications,
  fetchLeadActivityCounts,
  fetchWhatsAppInstantAlertLogs,
  findDuplicateLeads,
  FollowUpCadence,
  formatIstTimeDisplay,
  formatIstTimestamp,
  generateAiWhatsAppDraft,
  getIstTimeInput,
  getTodayDateInput,
  GrievanceRecord,
  groupDuplicateLeads,
  InsuranceProductRecord,
  inviteTeamMember,
  isBootstrapAdminEmail,
  isUserAdmin,
  LeadActivityRecord,
  LeadPriority,
  LeadRecord,
  LeadSource,
  LeadStage,
  LeadStatusLabel,
  LeadTagRecord,
  migratePlaceholderStaffAssignments,
  PolicyPaymentRecord,
  PolicyRecord,
  recordAutomatedWhatsApp,
  recordCrmAuditLog,
  removeAdvisorAccess,
  restoreAdvisorAccess,
  retryTeamEmailNotification,
  revokeAdvisorAccess,
  revokeTeamInvite,
  saveEmailTemplate,
  seedDefaultEmailTemplates,
  sendTeamEmailNotification,
  subscribeToActivities,
  subscribeToAdvisors,
  subscribeToAppointments,
  subscribeToAuditLogs,
  subscribeToClaims,
  subscribeToCrmFiles,
  subscribeToCustomers,
  subscribeToEmailTemplates,
  subscribeToGrievances,
  subscribeToInboundLeads,
  subscribeToInsuranceProducts,
  subscribeToLeads,
  subscribeToLeadTags,
  subscribeToPolicies,
  subscribeToPolicyPayments,
  subscribeToTeamInvites,
  syncAdvisorRoleAndInvite,
  syncInboundLeadToPipeline,
  syncWhatsAppAlertTeamDirectory,
  TeamInviteRecord,
  TeamMemberRole,
  triggerTestMetaAdLead,
  updateAdvisorAccess,
  updateLeadRecord,
  updateLeadTag,
  WhatsAppAutoStatus,
  WhatsAppInstantAlertLogEntry,
} from '../services/crmService';

interface CrmWorkspaceProps {
  user: User | null;
  authReady: boolean;
  initialPortal?: CrmPortalRole;
  onExitCrm: () => void;
}

interface PushAlertRecord {
  id: string;
  leadId: string;
  leadName: string;
  type: 'stage_change' | 'assigned';
  title: string;
  detail: string;
  timestamp: string;
  read: boolean;
}

type WhatsAppTemplateKey =
  | 'new_welcome'
  | 'day_1'
  | 'day_3'
  | 'day_5'
  | 'day_7'
  | 'kyc_medical'
  | 'quote_review'
  | 'premium_due'
  | 'renewal_reminder'
  | 'birthday_wish'
  | 'policy_status'
  | 'nri_gst';

const LEAD_SOURCE_OPTIONS: LeadSource[] = [
  'Manual Entry',
  'Website Form',
  'Facebook Ads',
  'Instagram Ads',
  'WhatsApp AI',
  'Google Forms',
  'Referral',
  'Hero Estimator',
  'Plan Explorer',
  'Calculator',
  'Header CTA',
];

const LEAD_STATUS_OPTIONS: LeadStatusLabel[] = [
  'New',
  'Contacted',
  'Interested',
  'Follow-up',
  'Proposal',
  'Converted',
  'Not Interested',
];

const CADENCE_OPTIONS: Array<{ value: FollowUpCadence; label: string }> = [
  { value: 'day_1', label: 'Day 1 Follow-up' },
  { value: 'day_3', label: 'Day 3 Follow-up' },
  { value: 'day_5', label: 'Day 5 Follow-up' },
  { value: 'day_7', label: 'Day 7 Follow-up' },
  { value: 'custom', label: 'Custom Schedule' },
];

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

const STAGE_OPTIONS: LeadStage[] = [
  'new',
  'contacted',
  'kyc_medical',
  'quote_sent',
  'issued',
  'lost',
];

const WHATSAPP_AUTO_LABELS: Record<WhatsAppAutoStatus, string> = {
  idle: 'Not Sent',
  scheduled: 'Scheduled',
  sent: 'Sent',
};

const WHATSAPP_TEMPLATES: Array<{
  key: WhatsAppTemplateKey;
  label: string;
  metaApproved: boolean;
  intent: string;
  buildText: (lead: LeadRecord) => string;
}> = [
  {
    key: 'new_welcome',
    label: 'Auto Welcome Message (Meta Approved)',
    metaApproved: true,
    intent: 'Warm welcome and confirm preferred callback window',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, thank you for contacting REVINSURE regarding ${lead.planName} (₹${lead.coverCrore} Cr cover, est. ₹${lead.estimatedMonthly.toLocaleString('en-IN')}/mo). Reply STOP anytime to opt out. When is a good time for a 5-min call?`,
  },
  {
    key: 'day_1',
    label: 'Day 1 Follow-Up Template',
    metaApproved: true,
    intent: 'Day 1 initial consultation check-in',
    buildText: (lead) =>
      `Namaste ${lead.fullName} (Day 1 Check-In), following up on your ${lead.planName} enquiry. Would you like me to share the customized age-based premium illustration PDF today?`,
  },
  {
    key: 'day_3',
    label: 'Day 3 Follow-Up Template',
    metaApproved: true,
    intent: 'Day 3 comparison and rider benefits check-in',
    buildText: (lead) =>
      `Namaste ${lead.fullName} (Day 3 Follow-Up), have you had a chance to review your ${lead.planName} protection & tax-free maturity benefits? Let me know if you want a side-by-side rider comparison.`,
  },
  {
    key: 'day_5',
    label: 'Day 5 Follow-Up Template',
    metaApproved: true,
    intent: 'Day 5 KYC and underwriting slot lock',
    buildText: (lead) =>
      `Namaste ${lead.fullName} (Day 5 Follow-Up), we can lock your current age rate for ${lead.planName} with a quick 10-minute Video KYC call. Reply with your preferred time slot.`,
  },
  {
    key: 'day_7',
    label: 'Day 7 Final Priority Check-In',
    metaApproved: true,
    intent: 'Day 7 gentle closure or reschedule prompt',
    buildText: (lead) =>
      `Namaste ${lead.fullName} (Day 7 Reminder), checking whether you would like to proceed with your ${lead.planName} quotation this week or schedule a follow-up next month.`,
  },
  {
    key: 'kyc_medical',
    label: 'Video KYC & Medical Reminder',
    metaApproved: true,
    intent: 'Guide prospect to complete Video KYC and tele-medical step',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, quick reminder to keep your PAN and Aadhaar handy for your ${lead.planName} Video KYC & tele-medical verification. Reply here to confirm your preferred slot.`,
  },
  {
    key: 'quote_review',
    label: 'Quote & Benefit Illustration Follow-Up',
    metaApproved: true,
    intent: 'Follow up on shared quote illustration and 99.13% claim proof',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, following up on your ${lead.planName} illustration for ₹${lead.coverCrore} Cr protection (99.13% Claim Settlement & 4-Hr Express Claims). Would you like to review riders?`,
  },
  {
    key: 'premium_due',
    label: 'Premium Due Notification',
    metaApproved: true,
    intent: 'Remind customer of upcoming or overdue renewal premium payment',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, gentle reminder from REVINSURE Advisory Desk: your insurance premium for ${lead.planName} is due shortly. Reply RECEIPT once paid for instant 80C tax certificate download.`,
  },
  {
    key: 'renewal_reminder',
    label: 'Policy Renewal Reminder',
    metaApproved: true,
    intent: 'Prevent policy lapse and confirm renewal link',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, your ${lead.planName} policy renewal window is open. Complete renewal before the grace period ends to keep uninterrupted life protection & accrued bonuses active.`,
  },
  {
    key: 'birthday_wish',
    label: 'Birthday & Family Wishes',
    metaApproved: true,
    intent: 'Warm birthday greeting and complimentary policy review',
    buildText: (lead) =>
      `Warm Birthday Wishes, ${lead.fullName}! Wishing you and your family great health and prosperity from REVINSURE Advisory Desk. Message us anytime for an annual coverage review.`,
  },
  {
    key: 'policy_status',
    label: 'Policy Status Update Message',
    metaApproved: true,
    intent: 'Share underwriting, issuance, or claim settlement status',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, update on your ${lead.planName} application: current pipeline stage is "${STAGE_LABELS[lead.stage]}". Reply anytime if you need assistance or documents.`,
  },
  {
    key: 'nri_gst',
    label: 'NRI 18% NRE GST Waiver',
    metaApproved: true,
    intent: 'Highlight NRI 18% GST savings via NRE account payment',
    buildText: (lead) =>
      `Namaste ${lead.fullName}, as an NRI prospect for ${lead.planName}, you can save 18% GST by paying through your NRE bank account and completing Video KYC remotely. Shall we share the checklist?`,
  },
];

function buildWhatsAppHref(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  const number = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

function suggestTemplateForLead(lead: LeadRecord): WhatsAppTemplateKey {
  if (lead.isNri) return 'nri_gst';
  if (lead.followUpCadence === 'day_1') return 'day_1';
  if (lead.followUpCadence === 'day_3') return 'day_3';
  if (lead.followUpCadence === 'day_5') return 'day_5';
  if (lead.followUpCadence === 'day_7') return 'day_7';
  if (lead.stage === 'new') return 'new_welcome';
  if (lead.stage === 'kyc_medical') return 'kyc_medical';
  if (lead.stage === 'issued') return 'policy_status';
  return 'quote_review';
}

export function CrmWorkspace({
  user,
  authReady,
  initialPortal = 'advisor',
  onExitCrm,
}: CrmWorkspaceProps) {
  const [portalMode, setPortalMode] = useState<CrmPortalRole>(initialPortal);
  const [loginEmailHint, setLoginEmailHint] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  const [copiedPortalLink, setCopiedPortalLink] = useState<CrmPortalRole | null>(
    null
  );
  const migratedPlaceholderKeysRef = useRef<Set<string>>(new Set());

  const { isStandalone } = usePWAInstall();
  const { voiceEnabled, setVoiceEnabled, speakLeadAnnouncement } =
    useVoiceAnnouncements();
  const [workspaceSettings, setWorkspaceSettings] = useState<CrmWorkspaceSettings>(
    () => loadCrmSettings()
  );
  const [activeTab, setActiveTab] = useState<CrmTab>(() => {
    if (typeof window !== 'undefined') {
      const requestedTab = new URLSearchParams(window.location.search).get('tab');
      const allowedTabs: CrmTab[] = [
        'all_in_one',
        'dashboard',
        'pipeline',
        'customers',
        'policies',
        'payments',
        'commission_chat',
        'products',
        'calculator',
        'claims',
        'followups',
        'calendar',
        'whatsapp',
        'webinars',
        'workflows',
        'ai_call',
        'ads',
        'reports',
        'emails',
        'templates',
        'files',
        'team',
        'settings',
      ];
      if (requestedTab && allowedTabs.includes(requestedTab as CrmTab)) {
        return requestedTab as CrmTab;
      }
    }
    return 'all_in_one';
  });
  const [sideNavCollapsed, setSideNavCollapsed] = useState(
    () => loadCrmSettings().compactSidebarByDefault
  );
  const [mobileSideNavOpen, setMobileSideNavOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [advisorProfile, setAdvisorProfile] =
    useState<AdvisorProfileRecord | null>(null);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [products, setProducts] = useState<InsuranceProductRecord[]>([]);
  const [policies, setPolicies] = useState<PolicyRecord[]>([]);
  const [payments, setPayments] = useState<PolicyPaymentRecord[]>([]);
  const [claims, setClaims] = useState<ClaimRecord[]>([]);
  const [grievances, setGrievances] = useState<GrievanceRecord[]>([]);
  const [appointments, setAppointments] = useState<AppointmentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [calcInitialPlan, setCalcInitialPlan] = useState<string>(
    INSURANCE_PLANS[0].name
  );
  const [advisors, setAdvisors] = useState<AdvisorProfileRecord[]>([]);
  const [teamInvites, setTeamInvites] = useState<TeamInviteRecord[]>([]);
  const [loadingLeads, setLoadingLeads] = useState(true);
  const [crmError, setCrmError] = useState('');
  const [crmNotice, setCrmNotice] = useState('');
  const [authError, setAuthError] = useState('');

  useEffect(() => {
    setPortalMode(initialPortal);
  }, [initialPortal]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | LeadStage>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | LeadPriority>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<'all' | string>('all');
  const [tagFilter, setTagFilter] = useState<'all' | 'untagged' | string>('all');
  const [nriOnly, setNriOnly] = useState(false);
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [deduplicatingLeads, setDeduplicatingLeads] = useState(false);
  const [sortBy, setSortBy] = useState<
    'updated' | 'score_desc' | 'score_asc' | 'followup' | 'priority_desc'
  >(() => loadCrmSettings().defaultLeadSort);
  const [showPipelineFunnel, setShowPipelineFunnel] = useState(
    () => loadCrmSettings().showPipelineFunnelByDefault
  );
  const [showLeadsAnalytics, setShowLeadsAnalytics] = useState(
    () => loadCrmSettings().showLeadsAnalyticsByDefault
  );
  const [pipelineView, setPipelineView] = useState<'kanban' | 'table'>(
    () => loadCrmSettings().defaultPipelineView
  );
  const [movingLeadId, setMovingLeadId] = useState<string | null>(null);
  const [updatingPriorityLeadId, setUpdatingPriorityLeadId] = useState<string | null>(null);
  const [activityCountsByLeadId, setActivityCountsByLeadId] = useState<
    Record<string, number>
  >({});
  const fetchedActivityLeadIdsRef = useRef<Set<string>>(new Set());

  // Custom color-coded tags state
  const [leadTags, setLeadTags] = useState<LeadTagRecord[]>([]);
  const [isTagManagerOpen, setIsTagManagerOpen] = useState(false);
  const [quickTagLeadId, setQuickTagLeadId] = useState<string | null>(null);
  const [updatingLeadTagsId, setUpdatingLeadTagsId] = useState<string | null>(null);
  const [showInlineTagForm, setShowInlineTagForm] = useState(false);
  const [inlineTagName, setInlineTagName] = useState('');
  const [inlineTagColor, setInlineTagColor] = useState<LeadTagColor>('cobalt');
  const [savingInlineTag, setSavingInlineTag] = useState(false);

  // Ads & Web Lead Capture sync state
  const syncingInboundRef = useRef<Set<string>>(new Set());
  const [syncingMeta, setSyncingMeta] = useState(false);
  const [simulatingAdPlatform, setSimulatingAdPlatform] = useState<
    'facebook' | 'instagram' | null
  >(null);
  const [utmBuilderPlatform, setUtmBuilderPlatform] = useState<
    'facebook' | 'instagram'
  >('facebook');
  const [utmBuilderCampaign, setUtmBuilderCampaign] = useState(
    'Tata_AIA_2Cr_Term_Nov'
  );
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);
  const [copiedUtmUrl, setCopiedUtmUrl] = useState(false);

  // Selected lead inspector & activities
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [activities, setActivities] = useState<LeadActivityRecord[]>([]);
  const [activityType, setActivityType] = useState<ActivityType>('call');
  const [activitySummary, setActivitySummary] = useState('');
  const [savingActivity, setSavingActivity] = useState(false);

  // Lead edit draft inside inspector (full CRUD fields)
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAge, setEditAge] = useState('32');
  const [editPlanName, setEditPlanName] = useState('');
  const [editCover, setEditCover] = useState('1');
  const [editMonthly, setEditMonthly] = useState('580');
  const [editSource, setEditSource] = useState<LeadSource>('Manual Entry');
  const [editStage, setEditStage] = useState<LeadStage>('new');
  const [editLeadStatus, setEditLeadStatus] = useState<LeadStatusLabel>('New');
  const [editCadence, setEditCadence] = useState<FollowUpCadence>('day_1');
  const [editReferredBy, setEditReferredBy] = useState('');
  const [editWaConsent, setEditWaConsent] = useState(true);
  const [editReplyStatus, setEditReplyStatus] =
    useState<CustomerReplyStatus>('awaiting');
  const [editPriority, setEditPriority] = useState<LeadPriority>('medium');
  const [editFollowUp, setEditFollowUp] = useState('');
  const [editLastFollowUp, setEditLastFollowUp] = useState('');
  const [editReminderEnabled, setEditReminderEnabled] = useState(false);
  const [editReminderTime, setEditReminderTime] = useState('10:00');
  const [editReminderNote, setEditReminderNote] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editAssigneeUid, setEditAssigneeUid] = useState('');
  const [savingLeadPatch, setSavingLeadPatch] = useState(false);

  // WhatsApp automation composer (Lead Inspector drawer & deep-link lead ID)
  const [waLeadId, setWaLeadId] = useState<string | null>(null);
  const [waTemplateKey, setWaTemplateKey] =
    useState<WhatsAppTemplateKey>('new_welcome');
  const [waDraftText, setWaDraftText] = useState('');
  const [waAutoScheduleNext, setWaAutoScheduleNext] = useState(true);
  const [waDraftingAi, setWaDraftingAi] = useState(false);
  const [waSavingSend, setWaSavingSend] = useState(false);

  // Browser notification permission & real-time push alert center
  const [notifStatus, setNotifStatus] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [pushAlerts, setPushAlerts] = useState<PushAlertRecord[]>([]);
  const [activeToastAlert, setActiveToastAlert] =
    useState<PushAlertRecord | null>(null);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  const hasInitializedLeadsRef = useRef(false);
  const prevLeadsSnapshotRef = useRef<
    Map<string, { stage: LeadStage; assignedToUid: string; assignedToName: string }>
  >(new Map());
  const toastTimerRef = useRef<number | null>(null);
  const notifMenuRef = useRef<HTMLDivElement | null>(null);

  // Team / Staff management & Data recovery refs
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [inviteDesignation, setInviteDesignation] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamMemberRole>('staff');
  const [inviteTerritory, setInviteTerritory] = useState('');
  const [invitingMember, setInvitingMember] = useState(false);
  const [isAddStaffOpen, setIsAddStaffOpen] = useState(false);
  const [inlineRosterAddOpen, setInlineRosterAddOpen] = useState(false);
  const [staffModalError, setStaffModalError] = useState('');
  const [staffRoleFilter, setStaffRoleFilter] = useState<'all' | TeamMemberRole>('all');
  const [staffSearch, setStaffSearch] = useState('');
  const [deletingStaffId, setDeletingStaffId] = useState<string | null>(null);
  const [revokingStaffId, setRevokingStaffId] = useState<string | null>(null);
  const [deletingInviteId, setDeletingInviteId] = useState<string | null>(null);
  const [copiedInviteLink, setCopiedInviteLink] = useState(false);
  const recoveryInputRef = useRef<HTMLInputElement | null>(null);
  const [recoveringBackup, setRecoveringBackup] = useState(false);

  // Add lead modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [newLeadName, setNewLeadName] = useState('');
  const [newLeadPhone, setNewLeadPhone] = useState('');
  const [newLeadWhatsapp, setNewLeadWhatsapp] = useState('');
  const [newLeadEmail, setNewLeadEmail] = useState('');
  const [newLeadAge, setNewLeadAge] = useState('32');
  const [newLeadPlan, setNewLeadPlan] = useState(INSURANCE_PLANS[0].name);
  const [newLeadCover, setNewLeadCover] = useState('1');
  const [newLeadMonthly, setNewLeadMonthly] = useState('580');
  const [newLeadNri, setNewLeadNri] = useState(false);
  const [newLeadSource, setNewLeadSource] = useState<LeadSource>('Manual Entry');
  const [newLeadReferredBy, setNewLeadReferredBy] = useState('');
  const [newLeadStatus, setNewLeadStatus] = useState<LeadStatusLabel>('New');
  const [newLeadCadence, setNewLeadCadence] = useState<FollowUpCadence>('day_1');
  const [newLeadWaConsent, setNewLeadWaConsent] = useState(
    () => loadCrmSettings().defaultWhatsAppConsent
  );
  const [newLeadPriority, setNewLeadPriority] = useState<LeadPriority>(
    () => loadCrmSettings().defaultNewLeadPriority
  );
  const [newLeadFollowUp, setNewLeadFollowUp] = useState(() =>
    addDaysToDateInput(loadCrmSettings().defaultFollowUpDays)
  );
  const [newLeadReminder, setNewLeadReminder] = useState(
    () => loadCrmSettings().defaultReminderEnabled
  );
  const [newLeadReminderTime, setNewLeadReminderTime] = useState(
    () => loadCrmSettings().defaultReminderTime
  );
  const [newLeadNotes, setNewLeadNotes] = useState('');
  const [newLeadTagIds, setNewLeadTagIds] = useState<string[]>([]);
  const [newLeadAssigneeUid, setNewLeadAssigneeUid] = useState('');
  const [newLeadError, setNewLeadError] = useState('');
  const [creatingLead, setCreatingLead] = useState(false);
  const [allowDuplicateCreate, setAllowDuplicateCreate] = useState(false);
  const [seedingSamples, setSeedingSamples] = useState(false);

  // Automated team email notification state
  const [emailNotifications, setEmailNotifications] = useState<
    EmailNotificationRecord[]
  >([]);
  const [emailProviderConfig, setEmailProviderConfig] =
    useState<EmailProviderConfig | null>(null);
  const [loadingEmails, setLoadingEmails] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [retryingEmailId, setRetryingEmailId] = useState<string | null>(null);
  const [notifyOnAssigned, setNotifyOnAssigned] = useState(
    () => loadCrmSettings().notifyOnLeadAssigned
  );
  const [notifyOnClosed, setNotifyOnClosed] = useState(
    () => loadCrmSettings().notifyOnLeadClosed
  );
  const [waAlertLogs, setWaAlertLogs] = useState<
    WhatsAppInstantAlertLogEntry[]
  >([]);
  const [pendingWaHandoffAlerts, setPendingWaHandoffAlerts] = useState<
    WhatsAppInstantAlertLogEntry[]
  >([]);

  // Email Templates Library & CRM Files Vault state
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplateRecord[]>(
    []
  );
  const [templatePreviewLeadId, setTemplatePreviewLeadId] = useState<
    string | null
  >(null);
  const [crmFiles, setCrmFiles] = useState<CrmFileRecord[]>([]);
  const [filesTargetLeadId, setFilesTargetLeadId] = useState<string | null>(
    null
  );
  const [aiCallLeadId, setAiCallLeadId] = useState<string | null>(null);
  const [checkingApproval, setCheckingApproval] = useState(false);

  const admin = isUserAdmin(user, advisorProfile);
  const activeAdvisor = Boolean(advisorProfile?.active);
  const todayStr = getTodayDateInput();

  // Ensure advisor profile on sign-in
  useEffect(() => {
    if (!authReady || !user) {
      setAdvisorProfile(null);
      setLeads([]);
      setCustomers([]);
      setProducts([]);
      setPolicies([]);
      setPayments([]);
      setClaims([]);
      setGrievances([]);
      setAppointments([]);
      setAuditLogs([]);
      setLeadTags([]);
      setAdvisors([]);
      setTeamInvites([]);
      setLoadingLeads(false);
      return;
    }

    let cancelled = false;
    const preferredRole = portalMode === 'staff' ? 'staff' : 'advisor';
    void ensureAdvisorProfile(user, preferredRole)
      .then((profile) => {
        if (!cancelled) setAdvisorProfile(profile);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setCrmError(
            err instanceof Error ? err.message : 'Unable to load advisor profile.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, portalMode]);

  // Close notification dropdown on outside click or Escape
  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (
        notifMenuRef.current &&
        !notifMenuRef.current.contains(event.target as Node)
      ) {
        setNotifDropdownOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (event.key === 'Escape') {
        setNotifDropdownOpen(false);
        setMobileSideNavOpen(false);
        setCommandPaletteOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  // Subscribe to leads, advisors, and team invites when authenticated
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setLoadingLeads(false);
      hasInitializedLeadsRef.current = false;
      prevLeadsSnapshotRef.current.clear();
      return;
    }
    setLoadingLeads(true);
    setCrmError('');

    const unsubLeads = subscribeToLeads(
      user,
      admin,
      activeAdvisor,
      (items) => {
        const nextSnapshot = new Map<
          string,
          { stage: LeadStage; assignedToUid: string; assignedToName: string }
        >();
        for (const item of items) {
          nextSnapshot.set(item.id, {
            stage: item.stage,
            assignedToUid: item.assignedToUid,
            assignedToName: item.assignedToName,
          });
        }

        if (!hasInitializedLeadsRef.current) {
          prevLeadsSnapshotRef.current = nextSnapshot;
          hasInitializedLeadsRef.current = true;
        } else {
          const prevSnapshot = prevLeadsSnapshotRef.current;
          const generatedAlerts: PushAlertRecord[] = [];
          const nowTime = new Date().toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
          });

          for (const item of items) {
            const prev = prevSnapshot.get(item.id);
            if (!prev) {
              if (item.assignedToUid === user.uid || admin) {
                generatedAlerts.push({
                  id: `push_new_${item.id}_${Date.now()}`,
                  leadId: item.id,
                  leadName: item.fullName,
                  type: 'assigned',
                  title:
                    item.assignedToUid === user.uid
                      ? 'New Lead Assigned to You'
                      : 'New Lead Assigned',
                  detail: `${item.fullName} (${item.planName}) assigned to ${
                    item.assignedToUid === user.uid ? 'you' : item.assignedToName
                  }.`,
                  timestamp: nowTime,
                  read: false,
                });
              }
              continue;
            }

            if (prev.assignedToUid !== item.assignedToUid) {
              if (item.assignedToUid === user.uid || admin) {
                generatedAlerts.push({
                  id: `push_assign_${item.id}_${Date.now()}`,
                  leadId: item.id,
                  leadName: item.fullName,
                  type: 'assigned',
                  title:
                    item.assignedToUid === user.uid
                      ? 'Lead Assigned to You'
                      : 'Lead Reassigned',
                  detail: `${item.fullName} assigned to ${
                    item.assignedToUid === user.uid ? 'you' : item.assignedToName
                  }.`,
                  timestamp: nowTime,
                  read: false,
                });
              }
            }

            if (prev.stage !== item.stage) {
              generatedAlerts.push({
                id: `push_stage_${item.id}_${item.stage}_${Date.now()}`,
                leadId: item.id,
                leadName: item.fullName,
                type: 'stage_change',
                title: 'Lead Stage Changed',
                detail: `${item.fullName} moved from ${STAGE_LABELS[prev.stage]} to ${STAGE_LABELS[item.stage]}.`,
                timestamp: nowTime,
                read: false,
              });
            }
          }

          prevLeadsSnapshotRef.current = nextSnapshot;

          if (generatedAlerts.length > 0) {
            setPushAlerts((existing) =>
              [...generatedAlerts, ...existing].slice(0, 40)
            );
            const newest = generatedAlerts[0];
            setActiveToastAlert(newest);
            if (toastTimerRef.current) {
              window.clearTimeout(toastTimerRef.current);
            }
            toastTimerRef.current = window.setTimeout(() => {
              setActiveToastAlert(null);
            }, 8000);

            if (
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              for (const alert of generatedAlerts.slice(0, 2)) {
                try {
                  new Notification(alert.title, {
                    body: alert.detail,
                    tag: alert.id,
                  });
                } catch {
                  // Browser notification fallback handled by in-dashboard toast & inbox
                }
              }
            }
          }
        }

        setLeads(items);
        setLoadingLeads(false);
      },
      (err) => {
        setCrmError(err.message);
        setLoadingLeads(false);
      }
    );

    const unsubAdvisors = subscribeToAdvisors(
      user,
      (list) => {
        setAdvisors(list);
        const ownProfile = list.find(
          (item) => item.id === user.uid || item.uid === user.uid
        );
        if (ownProfile) {
          setAdvisorProfile(ownProfile);
        }
      },
      (err) => setCrmError(err.message)
    );

    const unsubInvites = subscribeToTeamInvites(
      user,
      (list) => {
        setTeamInvites(list);
        if (!admin && !activeAdvisor && user.email) {
          const emailLower = user.email.trim().toLowerCase();
          const hasActiveInvite = list.some(
            (inv) => inv.active && inv.email.trim().toLowerCase() === emailLower
          );
          if (hasActiveInvite) {
            void ensureAdvisorProfile(
              user,
              portalMode === 'staff' ? 'staff' : 'advisor'
            )
              .then((profile) => {
                if (profile) {
                  setAdvisorProfile(profile);
                  if (profile.active) {
                    setCrmNotice(
                      `Your CRM access is now active (${profile.role.toUpperCase()}).`
                    );
                  }
                }
              })
              .catch(() => {
                // Non-blocking auto-claim attempt
              });
          }
        }
      },
      (err) => setCrmError(err.message)
    );

    const unsubTemplates = subscribeToEmailTemplates(
      user,
      admin,
      (list) => setEmailTemplates(list),
      (err) => setCrmError(err.message)
    );

    const unsubFiles = subscribeToCrmFiles(
      user,
      admin,
      (list) => setCrmFiles(list),
      (err) => setCrmError(err.message)
    );

    const unsubPolicies = subscribeToPolicies(
      user,
      admin,
      activeAdvisor,
      (list) => setPolicies(list),
      (err) => setCrmError(err.message)
    );

    const unsubClaims = subscribeToClaims(
      user,
      admin,
      activeAdvisor,
      (list) => setClaims(list),
      (err) => setCrmError(err.message)
    );

    const unsubGrievances = subscribeToGrievances(
      user,
      admin,
      activeAdvisor,
      (list) => setGrievances(list),
      (err) => setCrmError(err.message)
    );

    const unsubLeadTags = subscribeToLeadTags(
      user,
      admin,
      activeAdvisor,
      (list) => setLeadTags(list),
      (err) => setCrmError(err.message)
    );

    const unsubCustomers = subscribeToCustomers(
      user,
      admin,
      activeAdvisor,
      (list) => setCustomers(list),
      (err) => setCrmError(err.message)
    );

    const unsubProducts = subscribeToInsuranceProducts(
      user,
      (list) => setProducts(list),
      (err) => setCrmError(err.message)
    );

    const unsubPayments = subscribeToPolicyPayments(
      user,
      admin,
      activeAdvisor,
      (list) => setPayments(list),
      (err) => setCrmError(err.message)
    );

    const unsubAppointments = subscribeToAppointments(
      user,
      admin,
      activeAdvisor,
      (list) => setAppointments(list),
      (err) => setCrmError(err.message)
    );

    const unsubAuditLogs = subscribeToAuditLogs(
      user,
      (list) => setAuditLogs(list),
      (err) => setCrmError(err.message)
    );

    return () => {
      hasInitializedLeadsRef.current = false;
      prevLeadsSnapshotRef.current.clear();
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      unsubLeads();
      unsubAdvisors();
      unsubInvites();
      unsubTemplates();
      unsubFiles();
      unsubPolicies();
      unsubClaims();
      unsubGrievances();
      unsubLeadTags();
      unsubCustomers();
      unsubProducts();
      unsubPayments();
      unsubAppointments();
      unsubAuditLogs();
    };
  }, [authReady, user, admin, activeAdvisor]);

  // Subscribe to email notification log when authenticated
  const refreshEmailLog = async (currentUser: User) => {
    setLoadingEmails(true);
    try {
      const { notifications, providerConfig } =
        await fetchEmailNotifications(currentUser);
      setEmailNotifications(notifications);
      setEmailProviderConfig(providerConfig);
    } catch {
      // Keep UI usable if notification log temporarily unreachable
    } finally {
      setLoadingEmails(false);
    }
  };

  const refreshWaAlertLogs = async (currentUser: User) => {
    try {
      const logs = await fetchWhatsAppInstantAlertLogs(currentUser);
      setWaAlertLogs(logs);
    } catch {
      // Keep UI usable if alert log temporarily unreachable
    }
  };

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setEmailNotifications([]);
      setWaAlertLogs([]);
      setPendingWaHandoffAlerts([]);
      return;
    }
    void refreshEmailLog(user);
    void refreshWaAlertLogs(user);
  }, [authReady, user]);

  const { dedupedAdvisors, duplicateAdvisorIdsByEmail } = useMemo(() => {
    const byEmail = new Map<string, AdvisorProfileRecord[]>();
    for (const adv of advisors) {
      const key = adv.email.trim().toLowerCase() || adv.id;
      const group = byEmail.get(key) || [];
      group.push(adv);
      byEmail.set(key, group);
    }
    const deduped: AdvisorProfileRecord[] = [];
    const dupMap: Record<string, string[]> = {};
    for (const [emailKey, group] of byEmail.entries()) {
      const sorted = [...group].sort((a, b) => {
        const aPlaceholder = a.id.startsWith('staff_') ? 1 : 0;
        const bPlaceholder = b.id.startsWith('staff_') ? 1 : 0;
        if (aPlaceholder !== bPlaceholder) return aPlaceholder - bPlaceholder;
        return Number(b.active) - Number(a.active);
      });
      deduped.push(sorted[0]);
      if (sorted.length > 1) {
        dupMap[emailKey] = sorted.slice(1).map((item) => item.id);
      }
    }
    return { dedupedAdvisors: deduped, duplicateAdvisorIdsByEmail: dupMap };
  }, [advisors]);

  // When Admin sees a staff/advisor who has completed first Google Sign-In alongside an older staff_ placeholder,
  // migrate any placeholder-assigned CRM records to their real Google Auth UID once per session.
  useEffect(() => {
    if (!admin || dedupedAdvisors.length === 0) return;
    for (const adv of dedupedAdvisors) {
      if (adv.id.startsWith('staff_')) continue;
      const emailKey = adv.email.trim().toLowerCase();
      const dupIds = (duplicateAdvisorIdsByEmail[emailKey] || []).filter((id) =>
        id.startsWith('staff_')
      );
      if (dupIds.length === 0) continue;
      const runKey = `${adv.uid}:${dupIds.join(',')}`;
      if (migratedPlaceholderKeysRef.current.has(runKey)) continue;
      migratedPlaceholderKeysRef.current.add(runKey);
      void migratePlaceholderStaffAssignments(dupIds, adv.uid, adv.displayName);
    }
  }, [admin, dedupedAdvisors, duplicateAdvisorIdsByEmail]);

  const filteredRosterAdvisors = useMemo(() => {
    const q = staffSearch.trim().toLowerCase();
    return dedupedAdvisors.filter((adv) => {
      if (staffRoleFilter !== 'all' && adv.role !== staffRoleFilter) {
        return false;
      }
      if (!q) return true;
      return (
        adv.displayName.toLowerCase().includes(q) ||
        adv.email.toLowerCase().includes(q) ||
        (adv.phone || '').toLowerCase().includes(q) ||
        (adv.designation || '').toLowerCase().includes(q) ||
        (adv.territory || '').toLowerCase().includes(q)
      );
    });
  }, [dedupedAdvisors, staffRoleFilter, staffSearch]);

  // Keep latest team lists & alert preferences available for async callbacks
  const teamRef = useRef({
    advisors,
    teamInvites,
    notifyOnAssigned,
    notifyOnClosed,
  });
  teamRef.current = {
    advisors,
    teamInvites,
    notifyOnAssigned,
    notifyOnClosed,
  };

  // Keep server-side Admin & Staff WhatsApp directory synced with active CRM roster
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || (!admin && !activeAdvisor)) {
      return;
    }
    const adminNumbers: string[] = [];
    const staffNumbers: string[] = [];

    for (const adv of dedupedAdvisors) {
      const phone = adv.phone?.trim();
      if (!phone) continue;
      if (
        adv.active &&
        (adv.role === 'admin' || isBootstrapAdminEmail(adv.email))
      ) {
        adminNumbers.push(phone);
      } else if (adv.active) {
        staffNumbers.push(phone);
      }
    }

    for (const inv of teamInvites) {
      const phone = inv.phone?.trim();
      if (!inv.active || !phone) continue;
      if (inv.role === 'admin') {
        adminNumbers.push(phone);
      } else {
        staffNumbers.push(phone);
      }
    }

    void syncWhatsAppAlertTeamDirectory(user, {
      adminNumbers: Array.from(new Set(adminNumbers)),
      staffNumbers: Array.from(new Set(staffNumbers)),
    }).catch(() => {
      // Non-blocking background directory sync
    });
  }, [authReady, user, admin, activeAdvisor, dedupedAdvisors, teamInvites]);

  const leadsRef = useRef<LeadRecord[]>(leads);
  leadsRef.current = leads;
  const syncedQuoteRefsRef = useRef<Set<string>>(new Set());
  const syncingPublicQuotesRef = useRef(false);

  const resolveTeamRecipients = (
    eventType: EmailNotificationEvent,
    assignedToUid?: string
  ): string[] => {
    const { advisors: advList, teamInvites: invList } = teamRef.current;
    const recipientSet = new Set<string>();

    const assignedAdvisor = advList.find((a) => a.uid === assignedToUid);
    if (assignedAdvisor?.email) {
      recipientSet.add(assignedAdvisor.email.trim().toLowerCase());
    }

    if (eventType === 'lead_assigned') {
      if (user?.email) {
        recipientSet.add(user.email.trim().toLowerCase());
      }
      for (const adv of advList) {
        if (adv.active && adv.role === 'admin' && adv.email) {
          recipientSet.add(adv.email.trim().toLowerCase());
        }
      }
    } else {
      if (user?.email) {
        recipientSet.add(user.email.trim().toLowerCase());
      }
      for (const adv of advList) {
        if (adv.active && adv.email) {
          recipientSet.add(adv.email.trim().toLowerCase());
        }
      }
      for (const inv of invList) {
        if (inv.active && inv.email) {
          recipientSet.add(inv.email.trim().toLowerCase());
        }
      }
    }

    return Array.from(recipientSet);
  };

  const dispatchLeadEmailAlert = async (
    currentUser: User,
    params: {
      eventType: EmailNotificationEvent;
      leadId: string;
      leadName: string;
      leadPhone?: string;
      planName: string;
      coverCrore: number;
      estimatedMonthly: number;
      source: string;
      stageLabel: string;
      previousStageLabel?: string;
      assignedToUid?: string;
      assignedToName: string;
    }
  ) => {
    const { notifyOnAssigned: onAssigned, notifyOnClosed: onClosed } =
      teamRef.current;
    if (params.eventType === 'lead_assigned' && !onAssigned) return null;
    if (params.eventType === 'lead_closed' && !onClosed) return null;

    const recipients = resolveTeamRecipients(
      params.eventType,
      params.assignedToUid
    );
    if (recipients.length === 0) return null;

    try {
      const { notification, providerConfig } = await sendTeamEmailNotification(
        currentUser,
        {
          eventType: params.eventType,
          recipients,
          leadId: params.leadId,
          leadName: params.leadName,
          leadPhone: params.leadPhone,
          planName: params.planName,
          coverCrore: params.coverCrore,
          estimatedMonthly: params.estimatedMonthly,
          source: params.source,
          stageLabel: params.stageLabel,
          previousStageLabel: params.previousStageLabel,
          assignedToName: params.assignedToName,
        }
      );
      setEmailNotifications((prev) => [
        notification,
        ...prev.filter((item) => item.id !== notification.id),
      ]);
      setEmailProviderConfig(providerConfig);
      return notification;
    } catch {
      // Never block lead mutations if email relay fails
      return null;
    }
  };

  const triggerInstantWhatsAppAlerts = async (
    currentUser: User,
    params: {
      eventType: 'new_lead' | 'lead_reassigned';
      dedupKey?: string;
      leadId: string;
      leadName: string;
      leadPhone?: string;
      planName: string;
      coverCrore: number;
      estimatedMonthly: number;
      source: string;
      assignedToUid?: string;
      assignedToName: string;
      leadConsent?: boolean;
    }
  ) => {
    const { advisors: advList, teamInvites: invList } = teamRef.current;
    const adminRecipients: Array<{ name?: string; phone: string }> = [];
    const staffRecipients: Array<{ name?: string; phone: string }> = [];

    for (const adv of advList) {
      if (!adv.phone?.trim()) continue;
      if (
        adv.active &&
        (adv.role === 'admin' || isBootstrapAdminEmail(adv.email))
      ) {
        adminRecipients.push({ name: adv.displayName, phone: adv.phone });
      } else if (adv.active && adv.role !== 'admin') {
        staffRecipients.push({ name: adv.displayName, phone: adv.phone });
      }
    }

    for (const inv of invList) {
      if (!inv.active || !inv.phone?.trim()) continue;
      if (inv.role === 'admin') {
        adminRecipients.push({ name: inv.displayName, phone: inv.phone });
      } else {
        staffRecipients.push({ name: inv.displayName, phone: inv.phone });
      }
    }

    if (params.assignedToUid) {
      const assigned = advList.find((a) => a.uid === params.assignedToUid);
      if (assigned?.phone?.trim()) {
        staffRecipients.unshift({
          name: assigned.displayName,
          phone: assigned.phone,
        });
      }
    }

    try {
      const result = await dispatchInstantWhatsAppAlerts(currentUser, {
        eventType: params.eventType,
        dedupKey: params.dedupKey,
        leadId: params.leadId,
        leadName: params.leadName,
        leadPhone: params.leadPhone || '',
        planName: params.planName,
        coverCrore: params.coverCrore,
        estimatedMonthly: params.estimatedMonthly,
        source: params.source,
        assignedToName: params.assignedToName,
        leadConsent: params.leadConsent !== false,
        adminRecipients,
        staffRecipients,
      });

      if (result.logs.length > 0) {
        setWaAlertLogs((prev) => {
          const newIds = new Set(result.logs.map((l) => l.id));
          return [...result.logs, ...prev.filter((l) => !newIds.has(l.id))].slice(
            0,
            120
          );
        });
        const handoffs = result.logs.filter(
          (l) => l.status === 'handoff_ready' && l.waWebUrl
        );
        if (handoffs.length > 0) {
          setPendingWaHandoffAlerts(handoffs);
        }
      }
      return result;
    } catch {
      return { deduplicated: false, logs: [] };
    }
  };

  // Auto-sync public website forms (/inbound_leads + /api/public/quote-leads) and Facebook/Instagram Lead Ads webhooks
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || loadingLeads) {
      return;
    }

    const isBootstrap = isBootstrapAdminEmail(user.email);
    const canReceiveLeads = isBootstrap || admin || activeAdvisor;
    if (!canReceiveLeads) {
      return;
    }

    const unsubInbound = isBootstrap
      ? subscribeToInboundLeads(
          user,
          (items) => {
            for (const item of items) {
              if (syncingInboundRef.current.has(item.id)) continue;
              const refMatch = item.notesSummary?.match(
                /\b(?:REV|TAIA)-\d{6}\b/i
              )?.[0];
              const alreadySyncedByRef = Boolean(
                refMatch &&
                  (syncedQuoteRefsRef.current.has(refMatch) ||
                    leadsRef.current.some((lead) =>
                      lead.notesSummary?.includes(refMatch)
                    ))
              );

              if (alreadySyncedByRef) {
                syncingInboundRef.current.add(item.id);
                void deleteInboundLeadRecord(item.id).catch(() => {
                  syncingInboundRef.current.delete(item.id);
                });
                void ackPublicQuoteLeads(
                  user,
                  refMatch ? [item.id, refMatch] : [item.id]
                );
                continue;
              }

              syncingInboundRef.current.add(item.id);
              if (refMatch) {
                syncedQuoteRefsRef.current.add(refMatch);
              }
              void syncInboundLeadToPipeline(user, item, leadsRef.current, admin)
                .then(({ leadId: newLeadId, deduplicated }) => {
                  setCrmNotice(
                    deduplicated
                      ? `Updated existing lead from ${item.source}: ${item.fullName}.`
                      : `New ${item.source} lead captured: ${item.fullName}.`
                  );
                  if (!deduplicated) {
                    speakLeadAnnouncement(
                      item.fullName,
                      item.planName,
                      item.coverCrore,
                      item.source
                    );
                    const assignedName =
                      user.displayName || user.email?.split('@')[0] || 'Admin';
                    void dispatchLeadEmailAlert(user, {
                      eventType: 'lead_assigned',
                      leadId: newLeadId,
                      leadName: item.fullName,
                      leadPhone: item.phone,
                      planName: item.planName,
                      coverCrore: item.coverCrore,
                      estimatedMonthly: item.estimatedMonthly,
                      source: item.source,
                      stageLabel: STAGE_LABELS.new,
                      assignedToUid: user.uid,
                      assignedToName: assignedName,
                    });
                    void triggerInstantWhatsAppAlerts(user, {
                      eventType: 'new_lead',
                      dedupKey: refMatch ? `lead_${refMatch}` : `lead_${item.id}`,
                      leadId: newLeadId,
                      leadName: item.fullName,
                      leadPhone: item.phone,
                      planName: item.planName,
                      coverCrore: item.coverCrore,
                      estimatedMonthly: item.estimatedMonthly,
                      source: item.source,
                      assignedToUid: user.uid,
                      assignedToName: assignedName,
                    });
                  }
                })
                .catch((err: unknown) => {
                  syncingInboundRef.current.delete(item.id);
                  if (refMatch) {
                    syncedQuoteRefsRef.current.delete(refMatch);
                  }
                  setCrmError(
                    err instanceof Error
                      ? err.message
                      : 'Unable to import inbound website lead.'
                  );
                });
            }
          },
          (err) => setCrmError(err.message)
        )
      : () => {};

    const runPublicQuoteSync = () => {
      if (syncingPublicQuotesRef.current) return;
      syncingPublicQuotesRef.current = true;
      void fetchAndSyncPublicQuoteLeads(user, leadsRef.current, admin)
        .then(({ syncedCount, syncedLeads }) => {
          for (const synced of syncedLeads) {
            if (synced.quoteRef) {
              syncedQuoteRefsRef.current.add(synced.quoteRef);
            }
          }
          if (syncedCount > 0) {
            const latest = syncedLeads[0];
            if (latest) {
              speakLeadAnnouncement(
                latest.fullName,
                latest.planName,
                latest.coverCrore,
                latest.source
              );
            }
            setCrmNotice(
              syncedCount === 1 && latest
                ? `New ${latest.source} quote captured: ${latest.fullName}.`
                : `Captured ${syncedCount} new landing-page quote lead(s) into CRM.`
            );
            const assignedName =
              user.displayName || user.email?.split('@')[0] || 'Advisor';
            for (const synced of syncedLeads) {
              speakLeadAnnouncement(
                synced.fullName,
                synced.planName,
                synced.coverCrore,
                synced.source
              );
              void dispatchLeadEmailAlert(user, {
                eventType: 'lead_assigned',
                leadId: synced.id,
                leadName: synced.fullName,
                leadPhone: synced.phone,
                planName: synced.planName,
                coverCrore: synced.coverCrore,
                estimatedMonthly: synced.estimatedMonthly,
                source: synced.source,
                stageLabel: STAGE_LABELS.new,
                assignedToUid: user.uid,
                assignedToName: assignedName,
              });
              void triggerInstantWhatsAppAlerts(user, {
                eventType: 'new_lead',
                dedupKey: `lead_${synced.quoteRef || synced.id}`,
                leadId: synced.id,
                leadName: synced.fullName,
                leadPhone: synced.phone,
                planName: synced.planName,
                coverCrore: synced.coverCrore,
                estimatedMonthly: synced.estimatedMonthly,
                source: synced.source,
                assignedToUid: user.uid,
                assignedToName: assignedName,
              });
            }
          }
        })
        .catch(() => {
          // Non-blocking background poll
        })
        .finally(() => {
          syncingPublicQuotesRef.current = false;
        });
    };

    const runMetaSync = () => {
      if (!isBootstrap) return;
      void fetchAndSyncMetaWebhookLeads(user, leadsRef.current, admin)
        .then(({ syncedCount, syncedLeads }) => {
          if (syncedCount > 0) {
            setCrmNotice(
              `Synced ${syncedCount} Facebook / Instagram Ad lead(s) into CRM.`
            );
            const assignedName =
              user.displayName || user.email?.split('@')[0] || 'Admin';
            void dispatchLeadEmailAlert(user, {
              eventType: 'lead_assigned',
              leadId: `meta_batch_${Date.now()}`,
              leadName: `${syncedCount} New Meta Ad Lead(s)`,
              planName: 'Meta Instant Lead Form Sync',
              coverCrore: 2,
              estimatedMonthly: 1140,
              source: 'Facebook / Instagram Ads',
              stageLabel: STAGE_LABELS.new,
              assignedToUid: user.uid,
              assignedToName: assignedName,
            });
            for (const meta of syncedLeads) {
              void triggerInstantWhatsAppAlerts(user, {
                eventType: 'new_lead',
                dedupKey: `lead_${meta.id}`,
                leadId: `lead_${meta.id}`,
                leadName: meta.fullName,
                leadPhone: meta.phone,
                planName: meta.planName,
                coverCrore: meta.coverCrore,
                estimatedMonthly: meta.estimatedMonthly,
                source: meta.source,
                assignedToUid: user.uid,
                assignedToName: assignedName,
              });
            }
          }
        })
        .catch(() => {
          // Silent background poll failure; manual Sync Now surfaces explicit errors
        });

      void fetchAndSyncWhatsAppWebhookLeads(user, leadsRef.current, admin)
        .then(({ syncedCount, syncedLeads }) => {
          if (syncedCount > 0) {
            setCrmNotice(
              `Saved ${syncedCount} incoming WhatsApp webhook message(s) into Leads.`
            );
            const assignedName =
              user.displayName || user.email?.split('@')[0] || 'Admin';
            for (const item of syncedLeads) {
              void triggerInstantWhatsAppAlerts(user, {
                eventType: 'new_lead',
                dedupKey: `lead_${item.id}`,
                leadId: `lead_${item.id}`,
                leadName: item.fullName,
                leadPhone: item.phone,
                planName: item.planName,
                coverCrore: item.coverCrore,
                estimatedMonthly: item.estimatedMonthly,
                source: 'WhatsApp AI',
                assignedToUid: user.uid,
                assignedToName: assignedName,
                leadConsent: !item.isOptOut,
              });
            }
          }
        })
        .catch(() => {
          // Silent background poll failure
        });
    };

    let initialQuoteTimer: number | undefined;
    if (isBootstrap) {
      runMetaSync();
      initialQuoteTimer = window.setTimeout(runPublicQuoteSync, 1500);
    } else {
      runPublicQuoteSync();
    }

    const intervalId = window.setInterval(() => {
      runPublicQuoteSync();
      runMetaSync();
    }, 15000);

    return () => {
      unsubInbound();
      if (initialQuoteTimer !== undefined) {
        window.clearTimeout(initialQuoteTimer);
      }
      window.clearInterval(intervalId);
    };
  }, [authReady, user, admin, activeAdvisor, loadingLeads]);

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) ?? null,
    [leads, selectedLeadId]
  );

  // Sync inspector draft fields when selectedLead changes
  useEffect(() => {
    if (!selectedLead) return;
    setEditFullName(selectedLead.fullName);
    setEditPhone(selectedLead.phone);
    setEditWhatsapp(selectedLead.whatsappNumber ?? '');
    setEditEmail(selectedLead.email);
    setEditAge(String(selectedLead.age || 32));
    setEditPlanName(selectedLead.planName);
    setEditCover(String(selectedLead.coverCrore || 1));
    setEditMonthly(String(selectedLead.estimatedMonthly || 580));
    setEditSource(selectedLead.source);
    setEditStage(selectedLead.stage);
    setEditLeadStatus(selectedLead.leadStatus || 'New');
    setEditCadence(selectedLead.followUpCadence || 'day_1');
    setEditReferredBy(selectedLead.referredBy ?? '');
    setEditWaConsent(selectedLead.whatsappConsent ?? true);
    setEditReplyStatus(selectedLead.customerReplyStatus || 'awaiting');
    setEditPriority(selectedLead.priority);
    setEditFollowUp(selectedLead.nextFollowUp ?? '');
    setEditLastFollowUp(selectedLead.lastFollowUpAt ?? '');
    setEditReminderEnabled(Boolean(selectedLead.reminderEnabled));
    setEditReminderTime(
      selectedLead.reminderTime || getIstTimeInput(selectedLead.createdAt)
    );
    setEditReminderNote(selectedLead.reminderNote ?? '');
    setEditNotes(selectedLead.notesSummary ?? '');
    setEditAssigneeUid(selectedLead.assignedToUid);

    const tplKey = suggestTemplateForLead(selectedLead);
    const tpl =
      WHATSAPP_TEMPLATES.find((t) => t.key === tplKey) || WHATSAPP_TEMPLATES[0];
    setWaTemplateKey(tplKey);
    setWaDraftText(tpl.buildText(selectedLead));
  }, [selectedLead]);

  // Hydrate activity counts for all leads so 1-100 scoring reflects activity frequency
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || leads.length === 0) {
      if (!user) {
        fetchedActivityLeadIdsRef.current.clear();
        setActivityCountsByLeadId({});
      }
      return;
    }

    const missingLeads = leads.filter(
      (lead) => !fetchedActivityLeadIdsRef.current.has(lead.id)
    );
    if (missingLeads.length === 0) return;

    let cancelled = false;
    for (const lead of missingLeads) {
      fetchedActivityLeadIdsRef.current.add(lead.id);
    }

    void fetchLeadActivityCounts(missingLeads, user, admin).then((counts) => {
      if (cancelled || Object.keys(counts).length === 0) return;
      setActivityCountsByLeadId((prev) => ({ ...prev, ...counts }));
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, admin, leads]);

  // Subscribe to selected lead's activity log
  useEffect(() => {
    if (!user || !selectedLeadId) {
      setActivities([]);
      return;
    }
    const unsub = subscribeToActivities(
      selectedLeadId,
      user,
      admin,
      (items) => {
        setActivities(items);
        setActivityCountsByLeadId((prev) =>
          prev[selectedLeadId] === items.length
            ? prev
            : { ...prev, [selectedLeadId]: items.length }
        );
        fetchedActivityLeadIdsRef.current.add(selectedLeadId);
      },
      (err) => setCrmError(err.message)
    );
    return () => unsub();
  }, [user, selectedLeadId, admin]);

  const leadScoresById = useMemo<Record<string, LeadScoreResult>>(() => {
    const fileCounts: Record<string, number> = {};
    for (const file of crmFiles) {
      if (file.leadId) {
        fileCounts[file.leadId] = (fileCounts[file.leadId] || 0) + 1;
      }
    }

    const emailCounts: Record<string, number> = {};
    for (const email of emailNotifications) {
      if (email.leadId) {
        emailCounts[email.leadId] = (emailCounts[email.leadId] || 0) + 1;
      }
    }

    const map: Record<string, LeadScoreResult> = {};
    for (const lead of leads) {
      map[lead.id] = computeLeadScore(lead, {
        activityCount: activityCountsByLeadId[lead.id] ?? 0,
        fileCount: fileCounts[lead.id] ?? 0,
        emailCount: emailCounts[lead.id] ?? 0,
        todayStr,
      });
    }
    return map;
  }, [leads, activityCountsByLeadId, crmFiles, emailNotifications, todayStr]);

  const leadTagsById = useMemo<Record<string, LeadTagRecord>>(() => {
    const map: Record<string, LeadTagRecord> = {};
    for (const tag of leadTags) {
      map[tag.id] = tag;
    }
    return map;
  }, [leadTags]);

  const tagUsageCounts = useMemo<Record<string, number>>(() => {
    const counts: Record<string, number> = {};
    for (const lead of leads) {
      for (const tagId of lead.tagIds || []) {
        counts[tagId] = (counts[tagId] || 0) + 1;
      }
    }
    return counts;
  }, [leads]);

  const priorityCounts = useMemo(() => {
    const counts = { all: leads.length, high: 0, medium: 0, low: 0, activeHigh: 0 };
    for (const lead of leads) {
      const p: LeadPriority = lead.priority || 'medium';
      counts[p] += 1;
      if (p === 'high' && lead.stage !== 'issued' && lead.stage !== 'lost') {
        counts.activeHigh += 1;
      }
    }
    return counts;
  }, [leads]);

  const duplicateLeadSummary = useMemo(() => {
    const groups = groupDuplicateLeads(leads);
    const idSet = new Set<string>();
    let extraCount = 0;
    for (const g of groups) {
      idSet.add(g.keeper.id);
      for (const dup of g.duplicates) {
        idSet.add(dup.id);
        extraCount += 1;
      }
    }
    return { groups, idSet, extraCount };
  }, [leads]);

  const boardLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = leads.filter((lead) => {
      if (duplicatesOnly && !duplicateLeadSummary.idSet.has(lead.id)) {
        return false;
      }
      if (
        priorityFilter !== 'all' &&
        (lead.priority || 'medium') !== priorityFilter
      ) {
        return false;
      }
      if (sourceFilter !== 'all' && lead.source !== sourceFilter) return false;
      if (assigneeFilter !== 'all' && lead.assignedToUid !== assigneeFilter) {
        return false;
      }
      if (tagFilter === 'untagged') {
        const validTags = (lead.tagIds || []).filter((id) => Boolean(leadTagsById[id]));
        if (validTags.length > 0) return false;
      } else if (tagFilter !== 'all') {
        if (!(lead.tagIds || []).includes(tagFilter)) return false;
      }
      if (nriOnly && !lead.isNri) return false;
      if (!q) return true;
      return (
        lead.fullName.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.email.toLowerCase().includes(q) ||
        lead.planName.toLowerCase().includes(q) ||
        (lead.campaignName || '').toLowerCase().includes(q)
      );
    });

    if (sortBy === 'priority_desc') {
      const rank: Record<LeadPriority, number> = { high: 3, medium: 2, low: 1 };
      return [...matched].sort((a, b) => {
        const diff =
          rank[b.priority || 'medium'] - rank[a.priority || 'medium'];
        if (diff !== 0) return diff;
        return (
          (leadScoresById[b.id]?.score ?? 0) -
          (leadScoresById[a.id]?.score ?? 0)
        );
      });
    }
    if (sortBy === 'score_desc') {
      return [...matched].sort(
        (a, b) =>
          (leadScoresById[b.id]?.score ?? 0) -
          (leadScoresById[a.id]?.score ?? 0)
      );
    }
    if (sortBy === 'score_asc') {
      return [...matched].sort(
        (a, b) =>
          (leadScoresById[a.id]?.score ?? 0) -
          (leadScoresById[b.id]?.score ?? 0)
      );
    }
    if (sortBy === 'followup') {
      return [...matched].sort((a, b) => {
        const fa = a.nextFollowUp || '9999-12-31';
        const fb = b.nextFollowUp || '9999-12-31';
        return fa.localeCompare(fb);
      });
    }
    return matched;
  }, [
    leads,
    searchQuery,
    duplicatesOnly,
    duplicateLeadSummary,
    priorityFilter,
    sourceFilter,
    assigneeFilter,
    tagFilter,
    leadTagsById,
    nriOnly,
    sortBy,
    leadScoresById,
  ]);

  const filteredLeads = useMemo(() => {
    if (stageFilter === 'all') return boardLeads;
    return boardLeads.filter((lead) => lead.stage === stageFilter);
  }, [boardLeads, stageFilter]);

  const followUpQueues = useMemo(() => {
    const active = leads.filter(
      (l) => l.stage !== 'issued' && l.stage !== 'lost'
    );
    const overdue = active
      .filter((l) => Boolean(l.nextFollowUp) && (l.nextFollowUp as string) < todayStr)
      .sort((a, b) => (a.nextFollowUp || '').localeCompare(b.nextFollowUp || ''));

    const dueToday = active.filter(
      (l) =>
        l.nextFollowUp === todayStr ||
        (Boolean(l.reminderEnabled) && !l.nextFollowUp)
    );

    const upcoming = active
      .filter(
        (l) => Boolean(l.nextFollowUp) && (l.nextFollowUp as string) > todayStr
      )
      .sort((a, b) => (a.nextFollowUp || '').localeCompare(b.nextFollowUp || ''));

    const unscheduledPriority = active.filter(
      (l) => !l.nextFollowUp && !l.reminderEnabled && l.priority === 'high'
    );

    return { overdue, dueToday, upcoming, unscheduledPriority };
  }, [leads, todayStr]);

  const metrics = useMemo(() => {
    const total = leads.length;
    const activeCount = leads.filter(
      (l) => l.stage !== 'issued' && l.stage !== 'lost'
    ).length;
    const dueCount =
      followUpQueues.overdue.length + followUpQueues.dueToday.length;
    const annualizedPipeline = leads
      .filter((l) => l.stage !== 'lost')
      .reduce((acc, l) => acc + (l.estimatedMonthly || 0) * 12, 0);
    return { total, activeCount, dueCount, annualizedPipeline };
  }, [leads, followUpQueues]);

  const advisorStatsByUid = useMemo(() => {
    const map: Record<
      string,
      { assigned: number; issued: number; overdue: number }
    > = {};
    for (const lead of leads) {
      if (!map[lead.assignedToUid]) {
        map[lead.assignedToUid] = { assigned: 0, issued: 0, overdue: 0 };
      }
      map[lead.assignedToUid].assigned += 1;
      if (lead.stage === 'issued') map[lead.assignedToUid].issued += 1;
      if (
        lead.stage !== 'issued' &&
        lead.stage !== 'lost' &&
        lead.nextFollowUp &&
        lead.nextFollowUp < todayStr
      ) {
        map[lead.assignedToUid].overdue += 1;
      }
    }
    return map;
  }, [leads, todayStr]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setSigningIn(true);
    try {
      await signInWithGoogle(loginEmailHint);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-blocked') {
        setAuthError(
          'Your browser blocked the Google Sign-In popup. Please allow popups for this site and click Sign in with Google again.'
        );
      } else if (code === 'auth/popup-closed-by-user') {
        setAuthError(
          'Google Sign-In window was closed before completing login. Please try again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          'This domain is not yet authorized in Firebase Auth. Please contact the CRM Administrator.'
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const unreadPushCount = useMemo(
    () => pushAlerts.filter((a) => !a.read).length,
    [pushAlerts]
  );

  const scheduledCalendarCount = useMemo(
    () =>
      leads.filter(
        (l) => l.stage !== 'issued' && l.stage !== 'lost' && Boolean(l.nextFollowUp)
      ).length,
    [leads]
  );

  const handleMarkAllPushRead = () => {
    setPushAlerts((prev) => prev.map((a) => ({ ...a, read: true })));
  };

  const handleExportCsv = () => {
    const targetLeads = pipelineView === 'kanban' ? boardLeads : filteredLeads;
    if (targetLeads.length === 0) {
      setCrmError('No leads match your current filters to export.');
      return;
    }
    const isFiltered = targetLeads.length < leads.length;
    const numericScores: Record<string, number> = {};
    const tagNamesByLeadId: Record<string, string[]> = {};
    for (const lead of targetLeads) {
      if (leadScoresById[lead.id]) {
        numericScores[lead.id] = leadScoresById[lead.id].score;
      }
      tagNamesByLeadId[lead.id] = (lead.tagIds || [])
        .map((id) => leadTagsById[id]?.name)
        .filter((name): name is string => Boolean(name));
    }
    const count = downloadLeadsCsv(
      targetLeads,
      isFiltered ? 'filtered' : 'all',
      numericScores,
      tagNamesByLeadId
    );
    setCrmNotice(
      `Exported ${count} lead${count === 1 ? '' : 's'} to CSV for offline reporting.`
    );
  };

  const canModifyLeadTags = (lead: LeadRecord) =>
    admin ||
    (activeAdvisor &&
      lead.assignedToUid === user?.uid &&
      lead.stage !== 'issued' &&
      lead.stage !== 'lost');

  const handleToggleLeadTag = async (lead: LeadRecord, tagId: string) => {
    if (!user) return;
    if (!canModifyLeadTags(lead)) {
      setCrmError(
        'Closed leads or leads assigned to another advisor require admin permissions to update tags.'
      );
      return;
    }

    const current = (lead.tagIds || []).filter((id) => Boolean(leadTagsById[id]));
    const exists = current.includes(tagId);
    if (!exists && current.length >= 10) {
      setCrmError('Each lead supports up to 10 custom tags.');
      return;
    }

    const nextTagIds = exists
      ? current.filter((id) => id !== tagId)
      : [...current, tagId];

    setUpdatingLeadTagsId(lead.id);
    setCrmError('');
    try {
      await updateLeadRecord(user, lead, { tagIds: nextTagIds }, admin);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to update lead tags.'
      );
    } finally {
      setUpdatingLeadTagsId(null);
    }
  };

  const handleCreateCustomTag = async (input: {
    name: string;
    color: LeadTagColor;
  }) => {
    if (!user) return;
    const tagId = await createLeadTag(user, {
      name: input.name,
      color: input.color,
      isTeamTag: true,
    });
    setCrmNotice(`Created tag "${input.name.trim()}".`);
    return tagId;
  };

  const handleInlineCreateAndAssignTag = async (
    e: FormEvent,
    lead: LeadRecord
  ) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = inlineTagName.trim();
    if (!trimmed) return;

    const existingMatch = leadTags.find(
      (t) => t.name.toLowerCase() === trimmed.toLowerCase()
    );

    setSavingInlineTag(true);
    setCrmError('');
    try {
      const targetTagId =
        existingMatch?.id ||
        (await createLeadTag(user, {
          name: trimmed,
          color: inlineTagColor,
          isTeamTag: true,
        }));

      const current = (lead.tagIds || []).filter((id) =>
        id === targetTagId || Boolean(leadTagsById[id])
      );
      if (!current.includes(targetTagId)) {
        if (current.length >= 10) {
          setCrmError('Tag created, but this lead already has the maximum 10 tags.');
        } else {
          await updateLeadRecord(
            user,
            lead,
            { tagIds: [...current, targetTagId] },
            admin
          );
        }
      }
      setInlineTagName('');
      setShowInlineTagForm(false);
      setCrmNotice(`Tagged ${lead.fullName} with "${trimmed}".`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to create and assign tag.'
      );
    } finally {
      setSavingInlineTag(false);
    }
  };

  const handleDeleteCustomTag = async (tag: LeadTagRecord) => {
    if (!user) return;
    await deleteLeadTag(tag.id);
    if (tagFilter === tag.id) {
      setTagFilter('all');
    }
    const affectedLeads = leads.filter(
      (l) => (l.tagIds || []).includes(tag.id) && canModifyLeadTags(l)
    );
    await Promise.all(
      affectedLeads.map((l) =>
        updateLeadRecord(
          user,
          l,
          { tagIds: (l.tagIds || []).filter((id) => id !== tag.id) },
          admin
        ).catch(() => undefined)
      )
    );
    setCrmNotice(`Deleted tag "${tag.name}".`);
  };

  const handleSeedStarterTags = async () => {
    if (!user) return;
    for (const starter of RECOMMENDED_STARTER_TAGS) {
      const exists = leadTags.some(
        (t) => t.name.toLowerCase() === starter.name.toLowerCase()
      );
      if (!exists) {
        await createLeadTag(user, {
          name: starter.name,
          color: starter.color,
          isTeamTag: true,
        });
      }
    }
    setCrmNotice('Added recommended insurance lead tags.');
  };

  const handleEnableBrowserReminders = async () => {
    if (typeof Notification === 'undefined') {
      setNotifStatus('unsupported');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      setNotifStatus(perm);
      if (perm === 'granted') {
        const dueTotal =
          followUpQueues.overdue.length + followUpQueues.dueToday.length;
        new Notification('REVINSURE CRM Push Alerts Active', {
          body:
            dueTotal > 0
              ? `Real-time stage & assignment alerts active · ${dueTotal} follow-up reminder(s) due.`
              : 'Real-time stage change and lead assignment alerts are now enabled.',
        });
      }
    } catch {
      setCrmError('Browser notification permission could not be updated.');
    }
  };

  const logAudit = (
    module: string,
    action: string,
    entityName?: string,
    details?: string
  ) => {
    if (!user) return;
    void recordCrmAuditLog(user, { module, action, entityName, details });
  };

  const applyWorkspaceSettings = (next: CrmWorkspaceSettings) => {
    const saved = saveCrmSettings(next);
    setWorkspaceSettings(saved);
    setPipelineView(saved.defaultPipelineView);
    setSortBy(saved.defaultLeadSort);
    setSideNavCollapsed(saved.compactSidebarByDefault);
    setShowPipelineFunnel(saved.showPipelineFunnelByDefault);
    setShowLeadsAnalytics(saved.showLeadsAnalyticsByDefault);
    setNotifyOnAssigned(saved.notifyOnLeadAssigned);
    setNotifyOnClosed(saved.notifyOnLeadClosed);
    setNewLeadPriority(saved.defaultNewLeadPriority);
    setNewLeadFollowUp(addDaysToDateInput(saved.defaultFollowUpDays));
    setNewLeadReminder(saved.defaultReminderEnabled);
    setNewLeadReminderTime(saved.defaultReminderTime);
    setNewLeadWaConsent(saved.defaultWhatsAppConsent);
  };

  const handleResetWorkspaceSettings = () => {
    const defaults = resetCrmSettings();
    applyWorkspaceSettings(defaults);
  };

  const handleDownloadFullBackup = () => {
    const backup = {
      exportedAt: new Date().toISOString(),
      workspace: 'REVINSURE Advisor CRM',
      version: '2.0',
      data: {
        leads,
        customers,
        products,
        policies,
        payments,
        claims,
        grievances,
        appointments,
        emailTemplates,
        crmFiles,
      },
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `revinsure-crm-backup-${todayStr}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    logAudit(
      'Team & Security',
      'Downloaded Full JSON Backup',
      `revinsure-crm-backup-${todayStr}.json`,
      `Leads:${leads.length}, Customers:${customers.length}, Policies:${policies.length}, Payments:${payments.length}`
    );
    setCrmNotice('Full CRM JSON backup downloaded.');
  };

  const handleRestoreJsonBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setRecoveringBackup(true);
    setCrmError('');
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as {
        data?: {
          leads?: Array<Record<string, unknown>>;
          customers?: Array<Record<string, unknown>>;
          products?: Array<Record<string, unknown>>;
          payments?: Array<Record<string, unknown>>;
          appointments?: Array<Record<string, unknown>>;
        };
      };
      const payload = parsed.data;
      if (!payload || typeof payload !== 'object') {
        throw new Error('Invalid REVINSURE backup JSON structure.');
      }

      let restoredCount = 0;

      for (const item of (payload.customers || []).slice(0, 50)) {
        const name = String(item.fullName || '').trim();
        const phone = String(item.phone || '').trim();
        const email = String(item.email || '').trim();
        if (name.length >= 2 && phone.length >= 8 && email.includes('@')) {
          const dup = customers.some(
            (c) =>
              c.phone.replace(/\D/g, '').slice(-10) ===
              phone.replace(/\D/g, '').slice(-10)
          );
          if (!dup) {
            await createCustomerRecord(user, {
              fullName: name,
              phone,
              email,
              whatsappNumber: String(item.whatsappNumber || ''),
              city: String(item.city || ''),
              occupation: String(item.occupation || ''),
              nomineeName: String(item.nomineeName || ''),
            });
            restoredCount += 1;
          }
        }
      }

      for (const item of (payload.products || []).slice(0, 50)) {
        const name = String(item.name || '').trim();
        const company = String(item.insuranceCompany || '').trim();
        if (name.length >= 2 && company.length >= 2) {
          const dup = products.some(
            (p) => p.name.toLowerCase() === name.toLowerCase()
          );
          if (!dup) {
            await createInsuranceProductRecord(user, {
              name,
              insuranceCompany: company,
              category:
                (item.category as InsuranceProductRecord['category']) || 'protection',
              startingPremiumMonthly: Number(item.startingPremiumMonthly || 500),
              tagline: String(item.tagline || ''),
            });
            restoredCount += 1;
          }
        }
      }

      for (const item of (payload.leads || []).slice(0, 50)) {
        const name = String(item.fullName || '').trim();
        const phone = String(item.phone || '').trim();
        const email = String(item.email || '').trim();
        if (name.length >= 2 && phone.length >= 8 && email.includes('@')) {
          if (findDuplicateLeads(leads, phone, email).length === 0) {
            await createLeadRecord(user, {
              fullName: name,
              phone,
              email,
              age: Number(item.age || 32),
              planName: String(item.planName || INSURANCE_PLANS[0].name),
              coverCrore: Number(item.coverCrore || 1),
              estimatedMonthly: Number(item.estimatedMonthly || 600),
              isNri: Boolean(item.isNri),
              source: (item.source as LeadSource) || 'Manual Entry',
              priority: (item.priority as LeadPriority) || 'medium',
            });
            restoredCount += 1;
          }
        }
      }

      for (const item of (payload.payments || []).slice(0, 50)) {
        const receiptNumber = String(item.receiptNumber || '').trim();
        const policyNumber = String(item.policyNumber || '').trim();
        const customerName = String(item.customerName || '').trim();
        const phone = String(item.phone || '').trim();
        const planName = String(item.planName || '').trim();
        if (receiptNumber && policyNumber && customerName && phone && planName) {
          const dup = payments.some((p) => p.receiptNumber === receiptNumber);
          if (!dup) {
            await createPolicyPaymentRecord(user, {
              receiptNumber,
              policyNumber,
              customerName,
              phone,
              insuranceCompany: String(item.insuranceCompany || 'Tata AIA Life Insurance'),
              planName,
              amount: Number(item.amount || 5000),
              dueDate: String(item.dueDate || todayStr),
              paymentMode:
                (item.paymentMode as PolicyPaymentRecord['paymentMode']) || 'UPI',
              status: (item.status as PolicyPaymentRecord['status']) || 'pending',
            });
            restoredCount += 1;
          }
        }
      }

      for (const item of (payload.appointments || []).slice(0, 50)) {
        const customerName = String(item.customerName || '').trim();
        const phone = String(item.phone || '').trim();
        const topic = String(item.topic || '').trim();
        if (customerName && phone && topic) {
          await createAppointmentRecord(user, {
            customerName,
            phone,
            appointmentDate: String(item.appointmentDate || todayStr),
            appointmentTime: String(item.appointmentTime || '11:00'),
            channel:
              (item.channel as AppointmentRecord['channel']) ||
              'Phone Consultation',
            topic,
          });
          restoredCount += 1;
        }
      }

      logAudit(
        'Team & Security',
        'Recovered Data Backup',
        file.name,
        `Restored ${restoredCount} non-duplicate records`
      );
      setCrmNotice(
        restoredCount > 0
          ? `Recovered ${restoredCount} non-duplicate CRM record(s) from ${file.name}.`
          : `All records in ${file.name} already exist in live Firestore.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to recover JSON backup.'
      );
    } finally {
      setRecoveringBackup(false);
      e.target.value = '';
    }
  };

  const duplicateLeadMatches = useMemo(
    () => findDuplicateLeads(leads, newLeadPhone, newLeadEmail),
    [leads, newLeadPhone, newLeadEmail]
  );

  const handleUpdateExistingFromDuplicate = async () => {
    if (!user || duplicateLeadMatches.length === 0) return;
    const existing = duplicateLeadMatches[0];
    setNewLeadError('');
    setCreatingLead(true);
    try {
      const mergedNotes = [existing.notesSummary?.trim(), newLeadNotes.trim()]
        .filter(Boolean)
        .join(' | ')
        .slice(-500);
      await updateLeadRecord(
        user,
        existing,
        {
          planName: newLeadPlan || existing.planName,
          coverCrore: Number(newLeadCover) || existing.coverCrore,
          estimatedMonthly: Number(newLeadMonthly) || existing.estimatedMonthly,
          priority: newLeadPriority || existing.priority,
          notesSummary: mergedNotes,
        },
        admin
      );
      await addLeadActivity(user, existing.id, {
        activityType: 'note',
        summary: `Updated from duplicate entry attempt (${newLeadSource} · ${newLeadPlan}).`,
        outcome: 'Duplicate Prevented',
      });
      setCrmNotice(
        `Updated existing lead for ${existing.fullName} instead of creating a duplicate.`
      );
      setIsAddOpen(false);
      setAllowDuplicateCreate(false);
      setSelectedLeadId(existing.id);
    } catch (err: unknown) {
      setNewLeadError(
        err instanceof Error ? err.message : 'Unable to update existing lead.'
      );
    } finally {
      setCreatingLead(false);
    }
  };

  const handleDeduplicateAllLeads = async () => {
    if (!user || duplicateLeadSummary.groups.length === 0) return;
    setDeduplicatingLeads(true);
    setCrmError('');
    let removedCount = 0;
    try {
      for (const group of duplicateLeadSummary.groups) {
        const { keeper, duplicates } = group;
        const deletable = duplicates.filter(
          (dup) =>
            admin ||
            (activeAdvisor &&
              (dup.assignedToUid === user.uid || dup.createdByUid === user.uid))
        );
        if (deletable.length === 0) continue;

        const mergedTagIds = Array.from(
          new Set([
            ...(keeper.tagIds || []),
            ...deletable.flatMap((d) => d.tagIds || []),
          ])
        ).slice(0, 10);

        const mergedNotes = Array.from(
          new Set(
            [keeper.notesSummary, ...deletable.map((d) => d.notesSummary)]
              .map((n) => (n || '').trim())
              .filter(Boolean)
          )
        )
          .join(' | ')
          .slice(0, 500);

        const canUpdateKeeper =
          admin ||
          (activeAdvisor &&
            keeper.assignedToUid === user.uid &&
            keeper.stage !== 'issued' &&
            keeper.stage !== 'lost');

        if (canUpdateKeeper) {
          await updateLeadRecord(
            user,
            keeper,
            {
              tagIds: mergedTagIds,
              notesSummary: mergedNotes,
            },
            admin
          ).catch(() => {
            // Keep deletion going even if keeper patch isn't needed
          });
        }

        for (const dup of deletable) {
          await deleteLeadRecord(dup.id);
          if (selectedLeadId === dup.id) {
            setSelectedLeadId(keeper.id);
          }
          removedCount += 1;
        }
      }

      setDuplicatesOnly(false);
      if (removedCount > 0) {
        logAudit(
          'Pipeline',
          'Deduplicated Leads',
          `${removedCount} duplicate(s) removed`,
          `Cleaned ${duplicateLeadSummary.groups.length} prospect group(s)`
        );
        setCrmNotice(
          `Merged and removed ${removedCount} duplicate lead(s). Kept the primary record for each prospect.`
        );
      } else {
        setCrmError(
          'No removable duplicate leads found under your current role permissions.'
        );
      }
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to remove duplicate leads.'
      );
    } finally {
      setDeduplicatingLeads(false);
    }
  };

  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || creatingLead) return;
    if (duplicateLeadMatches.length > 0 && !allowDuplicateCreate) {
      setNewLeadError(
        `A lead for ${duplicateLeadMatches[0].fullName} (${duplicateLeadMatches[0].phone}) already exists. Click "Update Existing Lead" above or tick "Create separate lead anyway".`
      );
      return;
    }
    setNewLeadError('');
    setCreatingLead(true);
    try {
      const selectedAssignee = advisors.find(
        (a) => a.uid === newLeadAssigneeUid
      );
      const assignedUid = selectedAssignee?.uid || user.uid;
      const assignedName =
        selectedAssignee?.displayName ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'Advisor';

      const leadId = await createLeadRecord(user, {
        fullName: newLeadName,
        phone: newLeadPhone,
        whatsappNumber: newLeadWhatsapp || newLeadPhone,
        email: newLeadEmail,
        age: Number(newLeadAge),
        planName: newLeadPlan,
        coverCrore: Number(newLeadCover),
        estimatedMonthly: Number(newLeadMonthly),
        isNri: newLeadNri,
        source: newLeadSource,
        referredBy: newLeadSource === 'Referral' ? newLeadReferredBy : '',
        leadStatus: newLeadStatus,
        followUpCadence: newLeadCadence,
        whatsappConsent: newLeadWaConsent,
        priority: newLeadPriority,
        stage: 'new',
        nextFollowUp: newLeadFollowUp,
        reminderEnabled: newLeadReminder,
        reminderTime: newLeadReminder ? newLeadReminderTime : '',
        whatsappAutoStatus: 'idle',
        notesSummary: newLeadNotes,
        tagIds: newLeadTagIds,
        assignedToUid: assignedUid,
        assignedToName: assignedName,
      });

      const [alertResult, waAlertResult] = await Promise.all([
        dispatchLeadEmailAlert(user, {
          eventType: 'lead_assigned',
          leadId,
          leadName: newLeadName,
          leadPhone: newLeadPhone,
          planName: newLeadPlan,
          coverCrore: Number(newLeadCover),
          estimatedMonthly: Number(newLeadMonthly),
          source: newLeadSource,
          stageLabel: STAGE_LABELS.new,
          assignedToUid: assignedUid,
          assignedToName: assignedName,
        }),
        triggerInstantWhatsAppAlerts(user, {
          eventType: 'new_lead',
          dedupKey: `lead_${leadId}`,
          leadId,
          leadName: newLeadName,
          leadPhone: newLeadWhatsapp || newLeadPhone,
          planName: newLeadPlan,
          coverCrore: Number(newLeadCover),
          estimatedMonthly: Number(newLeadMonthly),
          source: newLeadSource,
          assignedToUid: assignedUid,
          assignedToName: assignedName,
          leadConsent: newLeadWaConsent,
        }),
      ]);

      logAudit('Pipeline', 'Created Lead', newLeadName, `Source: ${newLeadSource} · Plan: ${newLeadPlan}`);
      setCrmNotice(
        `Lead created for ${newLeadName} (${assignedName})${
          alertResult ? ' · Team email alert dispatched' : ''
        }${
          waAlertResult.logs.length > 0
            ? ` · ${waAlertResult.logs.length} WhatsApp alert(s) triggered`
            : ''
        }.`
      );
      setIsAddOpen(false);
      setAllowDuplicateCreate(false);
      setNewLeadName('');
      setNewLeadPhone('');
      setNewLeadWhatsapp('');
      setNewLeadEmail('');
      setNewLeadSource('Manual Entry');
      setNewLeadReferredBy('');
      setNewLeadStatus('New');
      setNewLeadCadence('day_1');
      setNewLeadWaConsent(workspaceSettings.defaultWhatsAppConsent);
      setNewLeadPriority(workspaceSettings.defaultNewLeadPriority);
      setNewLeadFollowUp(
        addDaysToDateInput(workspaceSettings.defaultFollowUpDays)
      );
      setNewLeadReminder(workspaceSettings.defaultReminderEnabled);
      setNewLeadReminderTime(workspaceSettings.defaultReminderTime);
      setNewLeadNotes('');
      setNewLeadTagIds([]);
      setNewLeadAssigneeUid('');
      setSelectedLeadId(leadId);
    } catch (err: unknown) {
      setNewLeadError(
        err instanceof Error ? err.message : 'Could not save lead.'
      );
    } finally {
      setCreatingLead(false);
    }
  };

  const handleSeedSamples = async () => {
    if (!user) return;
    setSeedingSamples(true);
    setCrmError('');
    try {
      const yesterday = addDaysToDateInput(-1);
      const today = getTodayDateInput();
      const inTwoDays = addDaysToDateInput(2);

      const samples: Array<{
        fullName: string;
        phone: string;
        email: string;
        age: number;
        planName: string;
        coverCrore: number;
        estimatedMonthly: number;
        isNri: boolean;
        source: LeadSource;
        stage: LeadStage;
        priority: LeadPriority;
        nextFollowUp: string;
        lastFollowUpAt?: string;
        reminderEnabled: boolean;
        reminderTime: string;
        reminderNote: string;
        whatsappAutoStatus: WhatsAppAutoStatus;
        notesSummary: string;
      }> = [
        {
          fullName: 'Siddharth Kulkarni',
          phone: '+91 98201 44510',
          email: 'siddharth.k@example.in',
          age: 34,
          planName: 'Sampoorna Raksha Supreme',
          coverCrore: 2,
          estimatedMonthly: 1140,
          isNri: false,
          source: 'Hero Estimator',
          stage: 'kyc_medical',
          priority: 'high',
          nextFollowUp: yesterday,
          lastFollowUpAt: addDaysToDateInput(-4),
          reminderEnabled: true,
          reminderTime: '10:30',
          reminderNote: 'Confirm Video KYC link & PAN readiness',
          whatsappAutoStatus: 'scheduled',
          notesSummary: 'Requested 10-year monthly income payout illustration.',
        },
        {
          fullName: 'Meenakshi Sundaram',
          phone: '+971 50 482 1190',
          email: 'meenakshi.uae@example.com',
          age: 37,
          planName: 'NRI Global Term & Wealth Shield',
          coverCrore: 3,
          estimatedMonthly: 1620,
          isNri: true,
          source: 'WhatsApp AI',
          stage: 'contacted',
          priority: 'high',
          nextFollowUp: today,
          lastFollowUpAt: addDaysToDateInput(-2),
          reminderEnabled: true,
          reminderTime: '16:00',
          reminderNote: 'Share NRE account 18% GST waiver steps',
          whatsappAutoStatus: 'idle',
          notesSummary: 'Paying via NRE account for 18% GST benefit; schedule Video KYC.',
        },
        {
          fullName: 'Arjun & Neha Verma',
          phone: '+91 99104 77823',
          email: 'arjun.verma@example.in',
          age: 41,
          planName: 'Param Rakshak IV (Term + ULIP)',
          coverCrore: 1.5,
          estimatedMonthly: 10000,
          isNri: false,
          source: 'Calculator',
          stage: 'quote_sent',
          priority: 'medium',
          nextFollowUp: inTwoDays,
          lastFollowUpAt: today,
          reminderEnabled: true,
          reminderTime: '11:00',
          reminderNote: 'Follow up on 8% vs 4% illustration PDF',
          whatsappAutoStatus: 'sent',
          notesSummary: 'Reviewing 8% vs 4% illustration PDF for 20-year horizon.',
        },
      ];

      for (const sample of samples) {
        await createLeadRecord(user, sample);
      }
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to seed sample leads.'
      );
    } finally {
      setSeedingSamples(false);
    }
  };

  const handleSaveLeadUpdate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead) return;
    setSavingLeadPatch(true);
    setCrmError('');
    try {
      const assignedAdvisor = advisors.find((a) => a.uid === editAssigneeUid);
      const reassigned = Boolean(
        admin &&
          assignedAdvisor &&
          assignedAdvisor.uid !== selectedLead.assignedToUid
      );
      const movedToClosed =
        editStage !== selectedLead.stage &&
        (editStage === 'issued' || editStage === 'lost');

      await updateLeadRecord(
        user,
        selectedLead,
        {
          fullName: editFullName,
          phone: editPhone,
          whatsappNumber: editWhatsapp,
          email: editEmail,
          age: Number(editAge),
          planName: editPlanName,
          coverCrore: Number(editCover),
          estimatedMonthly: Number(editMonthly),
          source: editSource,
          stage: editStage,
          leadStatus: editLeadStatus,
          followUpCadence: editCadence,
          referredBy: editReferredBy,
          whatsappConsent: editWaConsent,
          customerReplyStatus: editReplyStatus,
          priority: editPriority,
          nextFollowUp: editFollowUp,
          lastFollowUpAt: editLastFollowUp,
          reminderEnabled: editReminderEnabled,
          reminderTime: editReminderTime,
          reminderNote: editReminderNote,
          notesSummary: editNotes,
          assignedToUid: assignedAdvisor?.uid,
          assignedToName: assignedAdvisor?.displayName,
        },
        admin
      );

      let emailSent = false;
      if (reassigned && assignedAdvisor) {
        const res = await dispatchLeadEmailAlert(user, {
          eventType: 'lead_assigned',
          leadId: selectedLead.id,
          leadName: editFullName || selectedLead.fullName,
          leadPhone: editPhone || selectedLead.phone,
          planName: editPlanName || selectedLead.planName,
          coverCrore: Number(editCover) || selectedLead.coverCrore,
          estimatedMonthly: Number(editMonthly) || selectedLead.estimatedMonthly,
          source: editSource,
          stageLabel: STAGE_LABELS[editStage],
          previousStageLabel: STAGE_LABELS[selectedLead.stage],
          assignedToUid: assignedAdvisor.uid,
          assignedToName: assignedAdvisor.displayName,
        });
        if (res) emailSent = true;
        void triggerInstantWhatsAppAlerts(user, {
          eventType: 'lead_reassigned',
          dedupKey: `reassign_${selectedLead.id}_${assignedAdvisor.uid}_${Date.now()}`,
          leadId: selectedLead.id,
          leadName: editFullName || selectedLead.fullName,
          leadPhone: editWhatsapp || editPhone || selectedLead.phone,
          planName: editPlanName || selectedLead.planName,
          coverCrore: Number(editCover) || selectedLead.coverCrore,
          estimatedMonthly: Number(editMonthly) || selectedLead.estimatedMonthly,
          source: editSource,
          assignedToUid: assignedAdvisor.uid,
          assignedToName: assignedAdvisor.displayName,
          leadConsent: false,
        });
      }

      if (movedToClosed) {
        const res = await dispatchLeadEmailAlert(user, {
          eventType: 'lead_closed',
          leadId: selectedLead.id,
          leadName: editFullName || selectedLead.fullName,
          leadPhone: editPhone || selectedLead.phone,
          planName: editPlanName || selectedLead.planName,
          coverCrore: Number(editCover) || selectedLead.coverCrore,
          estimatedMonthly: Number(editMonthly) || selectedLead.estimatedMonthly,
          source: editSource,
          stageLabel: STAGE_LABELS[editStage],
          previousStageLabel: STAGE_LABELS[selectedLead.stage],
          assignedToUid: assignedAdvisor?.uid || selectedLead.assignedToUid,
          assignedToName:
            assignedAdvisor?.displayName || selectedLead.assignedToName,
        });
        if (res) emailSent = true;
      }

      logAudit(
        'Pipeline',
        'Updated Lead',
        editFullName || selectedLead.fullName,
        `Stage: ${STAGE_LABELS[editStage]} · Status: ${editLeadStatus}`
      );
      setCrmNotice(
        `Saved updates for ${editFullName || selectedLead.fullName}${
          emailSent ? ' · Team email notification logged.' : '.'
        }`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to update lead.'
      );
    } finally {
      setSavingLeadPatch(false);
    }
  };

  const handleMoveLeadStage = async (
    lead: LeadRecord,
    targetStage: LeadStage
  ) => {
    if (!user || lead.stage === targetStage) return;
    setMovingLeadId(lead.id);
    setCrmError('');
    try {
      const movedToClosed =
        targetStage === 'issued' || targetStage === 'lost';
      await updateLeadRecord(user, lead, { stage: targetStage }, admin);
      setActivityCountsByLeadId((prev) => ({
        ...prev,
        [lead.id]: (prev[lead.id] ?? 0) + 1,
      }));

      let closedEmailSent = false;
      if (movedToClosed) {
        const res = await dispatchLeadEmailAlert(user, {
          eventType: 'lead_closed',
          leadId: lead.id,
          leadName: lead.fullName,
          leadPhone: lead.phone,
          planName: lead.planName,
          coverCrore: lead.coverCrore,
          estimatedMonthly: lead.estimatedMonthly,
          source: lead.source,
          stageLabel: STAGE_LABELS[targetStage],
          previousStageLabel: STAGE_LABELS[lead.stage],
          assignedToUid: lead.assignedToUid,
          assignedToName: lead.assignedToName,
        });
        if (res) closedEmailSent = true;
      }

      setCrmNotice(
        `Moved ${lead.fullName} from ${STAGE_LABELS[lead.stage]} to ${STAGE_LABELS[targetStage]}${
          closedEmailSent ? ' · Team email alert sent.' : '.'
        }`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to move lead stage.'
      );
    } finally {
      setMovingLeadId(null);
    }
  };

  const handleUpdateLeadPriority = async (
    lead: LeadRecord,
    nextPriority: LeadPriority
  ) => {
    if (!user || (lead.priority || 'medium') === nextPriority) return;
    setUpdatingPriorityLeadId(lead.id);
    setCrmError('');
    try {
      await updateLeadRecord(user, lead, { priority: nextPriority }, admin);
      if (selectedLeadId === lead.id) {
        setEditPriority(nextPriority);
      }
      logAudit(
        'Pipeline',
        'Updated Lead Priority',
        lead.fullName,
        `Priority changed from "${lead.priority || 'medium'}" to "${nextPriority}"`
      );
      const label =
        nextPriority.charAt(0).toUpperCase() + nextPriority.slice(1);
      setCrmNotice(`Set ${lead.fullName} priority to ${label}.`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to update lead priority.'
      );
    } finally {
      setUpdatingPriorityLeadId(null);
    }
  };

  const handleQuickCompleteFollowUp = async (
    lead: LeadRecord,
    nextDays: number
  ) => {
    if (!user) return;
    setCrmError('');
    try {
      const nextDate = addDaysToDateInput(nextDays);
      await completeFollowUpAndScheduleNext(
        user,
        lead,
        {
          activityType: 'call',
          summary: `Completed scheduled follow-up for ${lead.fullName} and scheduled next check-in for ${nextDate}.`,
          nextFollowUp: nextDate,
          reminderEnabled: true,
          reminderTime: lead.reminderTime || getIstTimeInput(lead.createdAt),
          reminderNote: lead.reminderNote || `Follow up on ${lead.planName}`,
        },
        admin
      );
      setActivityCountsByLeadId((prev) => ({
        ...prev,
        [lead.id]: (prev[lead.id] ?? 0) + 1,
      }));
      setCrmNotice(`Logged follow-up for ${lead.fullName}; next due ${nextDate}.`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to complete follow-up.'
      );
    }
  };

  const handleTemplateSelect = (
    lead: LeadRecord,
    templateKey: WhatsAppTemplateKey
  ) => {
    setWaTemplateKey(templateKey);
    const tpl =
      WHATSAPP_TEMPLATES.find((t) => t.key === templateKey) ||
      WHATSAPP_TEMPLATES[0];
    setWaDraftText(tpl.buildText(lead));
  };

  const handleAiDraftWhatsApp = async (lead: LeadRecord) => {
    setWaDraftingAi(true);
    setCrmError('');
    try {
      const tpl =
        WHATSAPP_TEMPLATES.find((t) => t.key === waTemplateKey) ||
        WHATSAPP_TEMPLATES[0];
      const draft = await generateAiWhatsAppDraft(lead, tpl.intent);
      setWaDraftText(draft);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to generate AI draft.'
      );
    } finally {
      setWaDraftingAi(false);
    }
  };

  const handleConfirmWhatsAppSend = async (lead: LeadRecord) => {
    if (!user || !waDraftText.trim()) return;
    setWaSavingSend(true);
    setCrmError('');
    try {
      const nextDate = waAutoScheduleNext ? addDaysToDateInput(2) : lead.nextFollowUp;
      await recordAutomatedWhatsApp(
        user,
        lead,
        {
          message: waDraftText,
          nextFollowUp: nextDate,
          reminderEnabled: waAutoScheduleNext ? true : Boolean(lead.reminderEnabled),
          reminderTime: lead.reminderTime || getIstTimeInput(lead.createdAt),
          reminderNote: waAutoScheduleNext
            ? 'Follow up after automated WhatsApp message'
            : lead.reminderNote || '',
        },
        admin
      );
      setActivityCountsByLeadId((prev) => ({
        ...prev,
        [lead.id]: (prev[lead.id] ?? 0) + 1,
      }));
      setCrmNotice(
        `WhatsApp outreach logged for ${lead.fullName}${
          waAutoScheduleNext && nextDate ? ` · Next follow-up ${nextDate}` : ''
        }.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to log WhatsApp dispatch.'
      );
    } finally {
      setWaSavingSend(false);
    }
  };

  const handleAddActivity = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !selectedLead || !activitySummary.trim()) return;
    setSavingActivity(true);
    setCrmError('');
    try {
      await addLeadActivity(user, selectedLead.id, {
        activityType,
        summary: activitySummary,
      });
      await updateLeadRecord(
        user,
        selectedLead,
        { lastFollowUpAt: getTodayDateInput() },
        admin
      );
      setActivitySummary('');
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to log activity.'
      );
    } finally {
      setSavingActivity(false);
    }
  };

  const handleLogQuickLeadActivity = async (
    lead: LeadRecord,
    type: ActivityType,
    summary: string
  ) => {
    if (!user || !summary.trim()) return;
    setCrmError('');
    try {
      await addLeadActivity(user, lead.id, {
        activityType: type,
        summary: summary.trim(),
      });
      const canPatchLead =
        admin ||
        (activeAdvisor &&
          lead.assignedToUid === user.uid &&
          lead.stage !== 'issued' &&
          lead.stage !== 'lost');
      if (canPatchLead) {
        await updateLeadRecord(
          user,
          lead,
          { lastFollowUpAt: getTodayDateInput() },
          admin
        );
      }
      setActivityCountsByLeadId((prev) => ({
        ...prev,
        [lead.id]: (prev[lead.id] ?? 0) + 1,
      }));
      setCrmNotice(`Logged ${type} note for ${lead.fullName}.`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to log interaction.'
      );
    }
  };

  const handleDeleteLead = async (leadId: string) => {
    const target = leads.find((l) => l.id === leadId);
    setCrmError('');
    try {
      await deleteLeadRecord(leadId);
      setSelectedLeadId(null);
      logAudit('Pipeline', 'Deleted Lead', target?.fullName || leadId);
      setCrmNotice(`Deleted lead ${target?.fullName || ''}.`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to delete lead.'
      );
    }
  };

  const handleDeletePolicyById = async (policyId: string) => {
    const target = policies.find((p) => p.id === policyId);
    setCrmError('');
    try {
      await deletePolicyRecord(policyId);
      logAudit(
        'Policies',
        'Deleted Policy',
        target?.policyNumber || policyId,
        target?.customerName
      );
      setCrmNotice(
        `Deleted policy ${target?.policyNumber || ''}.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to delete policy.'
      );
    }
  };

  const handleInviteTeammate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !admin) {
      const msg =
        'Only CRM Admins can add staff. Please sign in with your Admin Google account (kangalaraju21@gmail.com).';
      setStaffModalError(msg);
      setCrmError(msg);
      return;
    }
    setInvitingMember(true);
    setCrmError('');
    setStaffModalError('');
    try {
      const normalized = inviteEmail.trim().toLowerCase();
      const existingAdv = dedupedAdvisors.find(
        (a) => a.email.toLowerCase() === normalized
      );
      await inviteTeamMember(user, {
        email: normalized,
        displayName: inviteName,
        role: inviteRole,
        territory: inviteTerritory,
        phone: invitePhone,
        designation: inviteDesignation,
        existingAdvisorId: existingAdv?.id,
        addToRosterNow: true,
      });
      logAudit(
        'Team & Security',
        existingAdv ? 'Updated Staff / Team Member' : 'Added Staff / Team Member',
        inviteName.trim(),
        `${normalized} · Role: ${inviteRole}`
      );
      setCrmNotice(
        `${existingAdv ? 'Updated' : 'Added'} ${inviteName.trim()} (${normalized}) as ${inviteRole.toUpperCase()} to the roster.`
      );
      setInviteEmail('');
      setInviteName('');
      setInvitePhone('');
      setInviteDesignation('');
      setInviteTerritory('');
      setStaffModalError('');
      setIsAddStaffOpen(false);
      setInlineRosterAddOpen(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to add staff member.';
      setStaffModalError(msg);
      setCrmError(msg);
    } finally {
      setInvitingMember(false);
    }
  };

  const handleQuickAddMe = async () => {
    if (!user || !admin || !user.email) {
      const msg =
        'Only CRM Admins can add staff. Please sign in with your Admin Google account.';
      setStaffModalError(msg);
      setCrmError(msg);
      return;
    }
    setInvitingMember(true);
    setCrmError('');
    setStaffModalError('');
    try {
      const normalized = user.email.trim().toLowerCase();
      const myName = (
        user.displayName ||
        normalized.split('@')[0] ||
        'Admin'
      )
        .trim()
        .slice(0, 100);
      const existingAdv = dedupedAdvisors.find(
        (a) => a.email.toLowerCase() === normalized
      );
      await inviteTeamMember(user, {
        email: normalized,
        displayName: myName,
        role: isBootstrapAdminEmail(user.email) ? 'admin' : 'staff',
        territory: advisorProfile?.territory || 'Head Office',
        designation: isBootstrapAdminEmail(user.email) ? 'CRM Admin' : 'Staff Desk',
        existingAdvisorId: existingAdv?.id,
        addToRosterNow: true,
      });
      logAudit(
        'Team & Security',
        'Added Own Account to Staff Roster',
        myName,
        normalized
      );
      setCrmNotice(`Added your account (${myName} · ${normalized}) to the staff roster.`);
      setIsAddStaffOpen(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Unable to add your account.';
      setStaffModalError(msg);
      setCrmError(msg);
    } finally {
      setInvitingMember(false);
    }
  };

  const handleDeleteStaffMember = async (adv: AdvisorProfileRecord) => {
    if (!user || !admin || adv.uid === user.uid) return;
    setDeletingStaffId(adv.id);
    setCrmError('');
    try {
      const emailKey = adv.email.trim().toLowerCase();
      const dupIds = duplicateAdvisorIdsByEmail[emailKey] || [];
      await removeAdvisorAccess(adv.id, adv.email, dupIds);
      logAudit(
        'Team & Security',
        'Deleted Staff Member',
        adv.displayName,
        `${adv.email} · Role: ${adv.role}`
      );
      setCrmNotice(`Deleted ${adv.displayName} (${adv.role}) from staff roster.`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to delete staff member.'
      );
    } finally {
      setDeletingStaffId(null);
    }
  };

  const handleRevokeStaffAccess = async (adv: AdvisorProfileRecord) => {
    if (!user || !admin || adv.uid === user.uid) return;
    setRevokingStaffId(adv.id);
    setCrmError('');
    try {
      const emailKey = adv.email.trim().toLowerCase();
      const dupIds = duplicateAdvisorIdsByEmail[emailKey] || [];
      await revokeAdvisorAccess(adv.id, adv.email, dupIds);
      logAudit(
        'Team & Security',
        'Revoked Staff Access',
        adv.displayName,
        `${adv.email} · Role: ${adv.role}`
      );
      setCrmNotice(
        `Revoked CRM access for ${adv.displayName} (${adv.email}). They can no longer access CRM data.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to revoke staff access.'
      );
    } finally {
      setRevokingStaffId(null);
    }
  };

  const handleRestoreStaffAccess = async (adv: AdvisorProfileRecord) => {
    if (!user || !admin || adv.uid === user.uid) return;
    setRevokingStaffId(adv.id);
    setCrmError('');
    try {
      const emailKey = adv.email.trim().toLowerCase();
      const dupIds = duplicateAdvisorIdsByEmail[emailKey] || [];
      await restoreAdvisorAccess(user, adv, dupIds);
      logAudit(
        'Team & Security',
        'Approved / Restored Staff Access',
        adv.displayName,
        `${adv.email} · Role: ${adv.role}`
      );
      setCrmNotice(
        `Approved and activated ${adv.displayName} (${adv.role.toUpperCase()}).`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to activate staff access.'
      );
    } finally {
      setRevokingStaffId(null);
    }
  };

  const handleRevokeAllStaff = async () => {
    if (!user || !admin) return;
    const activeStaff = dedupedAdvisors.filter(
      (a) => a.active && a.role === 'staff' && a.uid !== user.uid
    );
    if (activeStaff.length === 0) return;
    setRevokingStaffId('__all_staff__');
    setCrmError('');
    try {
      for (const stf of activeStaff) {
        const emailKey = stf.email.trim().toLowerCase();
        const dupIds = duplicateAdvisorIdsByEmail[emailKey] || [];
        await revokeAdvisorAccess(stf.id, stf.email, dupIds);
      }
      logAudit(
        'Team & Security',
        'Bulk Revoked All Staff Access',
        `${activeStaff.length} staff member(s)`
      );
      setCrmNotice(`Revoked CRM access for ${activeStaff.length} staff member(s).`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to revoke all staff access.'
      );
    } finally {
      setRevokingStaffId(null);
    }
  };

  const handleRevokeInvite = async (inv: TeamInviteRecord) => {
    if (!user || !admin) return;
    setDeletingInviteId(inv.id);
    setCrmError('');
    try {
      await revokeTeamInvite(inv.id);
      logAudit(
        'Team & Security',
        'Deleted Pre-Authorized Invite',
        inv.displayName,
        inv.email
      );
      setCrmNotice(`Deleted invite for ${inv.displayName} (${inv.email}).`);
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to delete team invite.'
      );
    } finally {
      setDeletingInviteId(null);
    }
  };

  const handleApproveWithRole = async (
    adv: AdvisorProfileRecord,
    role: TeamMemberRole
  ) => {
    if (!user || !admin || adv.uid === user.uid) return;
    setRevokingStaffId(adv.id);
    setCrmError('');
    try {
      const emailKey = adv.email.trim().toLowerCase();
      const dupIds = duplicateAdvisorIdsByEmail[emailKey] || [];
      await approveAdvisorAsRole(user, adv, role, dupIds);
      logAudit(
        'Team & Security',
        'Approved Login Access',
        adv.displayName,
        `${adv.email} · Role: ${role}`
      );
      setCrmNotice(
        `Approved ${adv.displayName} (${adv.email}) with ${role.toUpperCase()} login access.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to approve login access.'
      );
    } finally {
      setRevokingStaffId(null);
    }
  };

  const handleCopyCrmInviteLink = async (portal: CrmPortalRole = 'advisor') => {
    const link =
      portal === 'advisor'
        ? `${window.location.origin}/crm`
        : `${window.location.origin}/crm?portal=${portal}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopiedInviteLink(true);
      setCopiedPortalLink(portal);
      setTimeout(() => {
        setCopiedInviteLink(false);
        setCopiedPortalLink(null);
      }, 2500);
    } catch {
      setCrmNotice(`Share this ${portal.toUpperCase()} login link: ${link}`);
    }
  };

  const handleManualSyncMetaLeads = async () => {
    if (!user) return;
    setSyncingMeta(true);
    setCrmError('');
    try {
      const { syncedCount, mergedCount, syncedLeads } =
        await fetchAndSyncMetaWebhookLeads(user, leadsRef.current, admin);
      if (syncedCount > 0) {
        const assignedName =
          user.displayName || user.email?.split('@')[0] || 'Admin';
        await dispatchLeadEmailAlert(user, {
          eventType: 'lead_assigned',
          leadId: `meta_sync_${Date.now()}`,
          leadName: `${syncedCount} Meta Ad Lead(s)`,
          planName: 'Facebook & Instagram Instant Lead Ads',
          coverCrore: 2,
          estimatedMonthly: 1140,
          source: 'Facebook / Instagram Ads',
          stageLabel: STAGE_LABELS.new,
          assignedToUid: user.uid,
          assignedToName: assignedName,
        });
        for (const meta of syncedLeads) {
          void triggerInstantWhatsAppAlerts(user, {
            eventType: 'new_lead',
            dedupKey: `lead_${meta.id}`,
            leadId: `lead_${meta.id}`,
            leadName: meta.fullName,
            leadPhone: meta.phone,
            planName: meta.planName,
            coverCrore: meta.coverCrore,
            estimatedMonthly: meta.estimatedMonthly,
            source: meta.source,
            assignedToUid: user.uid,
            assignedToName: assignedName,
          });
        }
      }
      setCrmNotice(
        syncedCount > 0
          ? `Synced ${syncedCount} new Meta Ad lead(s) into your pipeline.`
          : mergedCount > 0
            ? `Updated ${mergedCount} existing lead(s) from Meta Ad queue (no duplicate created).`
            : 'No pending Facebook or Instagram webhook leads right now.'
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to sync Meta webhook queue.'
      );
    } finally {
      setSyncingMeta(false);
    }
  };

  const handleSimulateAdLead = async (platform: 'facebook' | 'instagram') => {
    if (!user) return;
    setSimulatingAdPlatform(platform);
    setCrmError('');
    try {
      const simulated = await triggerTestMetaAdLead(platform, utmBuilderCampaign);
      const { syncedCount, mergedCount } = await fetchAndSyncMetaWebhookLeads(
        user,
        leadsRef.current,
        admin
      );
      if (syncedCount > 0) {
        const assignedName =
          user.displayName || user.email?.split('@')[0] || 'Admin';
        await dispatchLeadEmailAlert(user, {
          eventType: 'lead_assigned',
          leadId: simulated.id,
          leadName: simulated.fullName,
          leadPhone: simulated.phone,
          planName: simulated.planName,
          coverCrore: simulated.coverCrore,
          estimatedMonthly: simulated.estimatedMonthly,
          source: simulated.source,
          stageLabel: STAGE_LABELS.new,
          assignedToUid: user.uid,
          assignedToName: assignedName,
        });
        void triggerInstantWhatsAppAlerts(user, {
          eventType: 'new_lead',
          dedupKey: `lead_${simulated.id}`,
          leadId: `lead_${simulated.id}`,
          leadName: simulated.fullName,
          leadPhone: simulated.phone,
          planName: simulated.planName,
          coverCrore: simulated.coverCrore,
          estimatedMonthly: simulated.estimatedMonthly,
          source: simulated.source,
          assignedToUid: user.uid,
          assignedToName: assignedName,
        });
      }
      setCrmNotice(
        syncedCount > 0
          ? `Simulated ${
              platform === 'instagram' ? 'Instagram Ads' : 'Facebook Ads'
            } lead & synced ${syncedCount} lead into Lead Pipeline.`
          : `Simulated ${
              platform === 'instagram' ? 'Instagram Ads' : 'Facebook Ads'
            } inquiry merged into existing matching lead (${mergedCount || 1} updated, 0 duplicates).`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to simulate ad lead.'
      );
    } finally {
      setSimulatingAdPlatform(null);
    }
  };

  const handleSendTestEmail = async () => {
    if (!user) return;
    setSendingTestEmail(true);
    setCrmError('');
    try {
      const recipients = resolveTeamRecipients('test_notification', user.uid);
      const { notification, providerConfig } = await sendTeamEmailNotification(
        user,
        {
          eventType: 'test_notification',
          recipients:
            recipients.length > 0 && user.email
              ? recipients
              : [user.email || 'kangalaraju21@gmail.com'],
          leadId: 'test_alert',
          leadName: 'Test Verification Lead',
          leadPhone: '+91 98200 12345',
          planName: 'Sampoorna Raksha Supreme',
          coverCrore: 2,
          estimatedMonthly: 1140,
          source: 'CRM Email System',
          stageLabel: 'Closed · Issued',
          previousStageLabel: 'Negotiation',
          assignedToName:
            user.displayName || user.email?.split('@')[0] || 'Admin',
        }
      );
      setEmailNotifications((prev) => [notification, ...prev]);
      setEmailProviderConfig(providerConfig);
      setCrmNotice(
        notification.status === 'sent'
          ? `Test email delivered via ${notification.provider}.`
          : 'Test notification logged in Preview Outbox (configure SMTP/Resend secrets for inbox delivery).'
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to send test email.'
      );
    } finally {
      setSendingTestEmail(false);
    }
  };

  const handleRetryEmail = async (notificationId: string) => {
    if (!user) return;
    setRetryingEmailId(notificationId);
    setCrmError('');
    try {
      const { notification, providerConfig } = await retryTeamEmailNotification(
        user,
        notificationId
      );
      setEmailNotifications((prev) =>
        prev.map((item) => (item.id === notification.id ? notification : item))
      );
      setEmailProviderConfig(providerConfig);
      setCrmNotice(
        notification.status === 'sent'
          ? `Retried email delivered via ${notification.provider}.`
          : 'Notification refreshed in Preview Outbox.'
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to retry notification.'
      );
    } finally {
      setRetryingEmailId(null);
    }
  };

  const handleDeleteEmailNotification = async (notificationId: string) => {
    if (!user) return;
    setCrmError('');
    try {
      await deleteTeamEmailNotification(user, notificationId);
      setEmailNotifications((prev) =>
        prev.filter((item) => item.id !== notificationId)
      );
      logAudit('Email Alerts', 'Deleted Notification', notificationId);
      setCrmNotice('Removed email alert from outbox.');
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error
          ? err.message
          : 'Unable to delete email notification.'
      );
    }
  };

  const handleSaveEmailTemplate = async (input: {
    id?: string;
    name: string;
    stage: EmailTemplateStage;
    subject: string;
    body: string;
    isActive: boolean;
    autoFollowUpDays: number;
    existingCreatedByUid?: string;
    existingCreatedByName?: string;
  }) => {
    if (!user) return '';
    setCrmError('');
    try {
      const id = await saveEmailTemplate(user, input);
      setCrmNotice(
        input.id
          ? `Updated email template "${input.name.trim()}".`
          : `Saved new email template "${input.name.trim()}".`
      );
      return id;
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to save email template.'
      );
      throw err;
    }
  };

  const handleDeleteEmailTemplate = async (templateId: string) => {
    setCrmError('');
    try {
      await deleteEmailTemplate(templateId);
      setCrmNotice('Deleted email template.');
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to delete email template.'
      );
    }
  };

  const handleSeedDefaultEmailTemplates = async () => {
    if (!user) return;
    setCrmError('');
    try {
      const count = await seedDefaultEmailTemplates(user);
      setCrmNotice(
        `Loaded ${count} standardized Tata AIA email templates into your library.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error
          ? err.message
          : 'Unable to load standard email templates.'
      );
    }
  };

  const handleSendTemplateEmail = async (input: {
    lead: LeadRecord;
    subject: string;
    body: string;
    template: EmailTemplateRecord;
  }) => {
    if (!user) return;
    setCrmError('');
    try {
      const { notification, providerConfig } = await sendTeamEmailNotification(
        user,
        {
          eventType: 'template_email',
          recipients: [input.lead.email],
          leadId: input.lead.id,
          leadName: input.lead.fullName,
          leadPhone: input.lead.phone,
          planName: input.lead.planName,
          coverCrore: input.lead.coverCrore,
          estimatedMonthly: input.lead.estimatedMonthly,
          source: input.lead.source,
          stageLabel: STAGE_LABELS[input.lead.stage],
          assignedToName: input.lead.assignedToName,
          customSubject: input.subject,
          customBody: input.body,
        }
      );

      setEmailNotifications((prev) => [notification, ...prev]);
      setEmailProviderConfig(providerConfig);

      const nextDate =
        input.template.autoFollowUpDays > 0
          ? addDaysToDateInput(input.template.autoFollowUpDays)
          : input.lead.nextFollowUp;

      const canPatchLead =
        admin ||
        (activeAdvisor &&
          input.lead.assignedToUid === user.uid &&
          input.lead.stage !== 'issued' &&
          input.lead.stage !== 'lost');

      if (canPatchLead) {
        if (input.template.autoFollowUpDays > 0 && nextDate) {
          await completeFollowUpAndScheduleNext(
            user,
            input.lead,
            {
              activityType: 'email',
              summary: `Sent "${input.template.name}" email template (${input.subject}).`,
              nextFollowUp: nextDate,
              reminderEnabled: true,
              reminderTime:
                input.lead.reminderTime || getIstTimeInput(input.lead.createdAt),
              reminderNote: `Follow up on email: ${input.template.name}`,
            },
            admin
          );
        } else {
          await addLeadActivity(user, input.lead.id, {
            activityType: 'email',
            summary: `Sent "${input.template.name}" email template (${input.subject}).`,
            outcome: notification.status,
          });
        }
        setActivityCountsByLeadId((prev) => ({
          ...prev,
          [input.lead.id]: (prev[input.lead.id] ?? 0) + 1,
        }));
      }

      setCrmNotice(
        notification.status === 'sent'
          ? `Sent "${input.template.name}" to ${input.lead.email}${
              input.template.autoFollowUpDays > 0 && nextDate
                ? ` · Next follow-up ${nextDate}.`
                : '.'
            }`
          : `Queued "${input.template.name}" for ${input.lead.email} in Email Alerts Outbox.`
      );
    } catch (err: unknown) {
      setCrmError(
        err instanceof Error ? err.message : 'Unable to send template email.'
      );
    }
  };

  const adStats = useMemo(() => {
    const fb = leads.filter((l) => l.source === 'Facebook Ads');
    const ig = leads.filter((l) => l.source === 'Instagram Ads');
    const web = leads.filter(
      (l) =>
        l.source === 'Hero Estimator' ||
        l.source === 'Plan Explorer' ||
        l.source === 'Calculator' ||
        l.source === 'Header CTA' ||
        l.source === 'Website Form'
    );
    return {
      fbCount: fb.length,
      igCount: ig.length,
      webCount: web.length,
      totalCaptured: fb.length + ig.length + web.length,
    };
  }, [leads]);

  const formatTimestamp = (ts?: { toDate?: () => Date } | null) =>
    formatIstTimestamp(ts, true);

  const getFollowUpStatusLabel = (lead: LeadRecord) => {
    if (!lead.nextFollowUp) return 'Not scheduled';
    if (lead.stage === 'issued' || lead.stage === 'lost') return lead.nextFollowUp;
    if (lead.nextFollowUp < todayStr) return `${lead.nextFollowUp} (Overdue)`;
    if (lead.nextFollowUp === todayStr) return `${lead.nextFollowUp} (Today)`;
    return lead.nextFollowUp;
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top CRM Bar */}
      <header className="sticky top-0 z-30 bg-navy text-white border-b border-white/15 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 min-w-0">
          {user && (
            <button
              type="button"
              onClick={() => setMobileSideNavOpen(true)}
              aria-label="Open side navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-md border border-white/20 bg-white/5 text-white hover:bg-white/15 cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {!isStandalone && (
            <button
              type="button"
              onClick={onExitCrm}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Back to Website</span>
            </button>
          )}
          <div className="text-sm font-semibold text-white truncate">
            <span className="text-white/70">REVINSURE / </span>
            <span>Advisor CRM Workspace</span>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <VoiceAnnouncementToggle
            enabled={voiceEnabled}
            onToggle={setVoiceEnabled}
          />
          <PWAInstallButton variant="header" />
          {user && (
            <>
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                aria-label="Open global CRM search (Command+K)"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-white/20 bg-white/10 text-white/90 hover:text-white hover:bg-white/20 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5 text-red-300" aria-hidden="true" />
                <span className="hidden sm:inline">Search CRM</span>
                <span className="hidden md:inline text-[10px] font-mono">⌘K</span>
              </button>

              {admin && (
                <button
                  type="button"
                  onClick={() => setIsAddStaffOpen(true)}
                  aria-label="Add Staff Member"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Staff</span>
                </button>
              )}

              <span className="hidden md:inline text-xs text-white/80 truncate max-w-[220px]">
                {user.email} ·{' '}
                {admin
                  ? 'Admin'
                  : activeAdvisor
                    ? advisorProfile?.role === 'staff'
                      ? 'Staff'
                      : 'Advisor'
                    : 'Pending Approval'}
              </span>

              {/* Real-Time Push Notification Bell & Inbox */}
              <div ref={notifMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setNotifDropdownOpen((prev) => !prev)}
                  aria-label={`Real-time CRM notifications (${unreadPushCount} unread)`}
                  aria-expanded={notifDropdownOpen}
                  className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-white/20 bg-white/10 text-white hover:bg-white/20 cursor-pointer transition-colors"
                >
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  {unreadPushCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center tabular-nums">
                      {unreadPushCount > 9 ? '9+' : unreadPushCount}
                    </span>
                  )}
                </button>

                {notifDropdownOpen && (
                  <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-card border border-border rounded-lg shadow-lg z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-border bg-muted/50 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-foreground">
                          Real-Time CRM Push Alerts
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {notifStatus === 'granted'
                            ? 'Browser push enabled'
                            : 'In-dashboard live stream active'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {unreadPushCount > 0 && (
                          <button
                            type="button"
                            onClick={handleMarkAllPushRead}
                            className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                        {pushAlerts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPushAlerts([])}
                            className="text-[11px] font-semibold text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </div>

                    {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
                      <div className="px-4 py-2.5 border-b border-border bg-accent/5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-foreground">
                          Get desktop alerts even when CRM tab is in background.
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleEnableBrowserReminders()}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded bg-navy text-navy-foreground cursor-pointer shrink-0"
                        >
                          Enable Push
                        </button>
                      </div>
                    )}

                    <div className="max-h-72 overflow-y-auto divide-y divide-border">
                      {pushAlerts.length === 0 ? (
                        <div className="p-5 text-xs text-muted-foreground text-center">
                          No live alerts yet. Stage updates and lead assignments
                          appear here in real time.
                        </div>
                      ) : (
                        pushAlerts.map((alert) => (
                          <button
                            key={alert.id}
                            type="button"
                            onClick={() => {
                              setPushAlerts((prev) =>
                                prev.map((a) =>
                                  a.id === alert.id ? { ...a, read: true } : a
                                )
                              );
                              setSelectedLeadId(alert.leadId);
                              setNotifDropdownOpen(false);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-muted/50 transition-colors cursor-pointer space-y-1 ${
                              !alert.read ? 'bg-accent/5' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-semibold ${
                                  alert.type === 'assigned'
                                    ? 'text-primary'
                                    : 'text-accent'
                                }`}
                              >
                                {alert.title}
                              </span>
                              <span className="text-[11px] text-muted-foreground tabular-nums">
                                {alert.timestamp}
                              </span>
                            </div>
                            <p className="text-xs text-foreground leading-snug">
                              {alert.detail}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsAddOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Lead</span>
              </button>
              <button
                type="button"
                onClick={() => void signOutUser()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:bg-muted cursor-pointer whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* Main Content */}
      {!authReady ? (
        <div className="flex-1 flex items-center justify-center p-8 text-sm text-muted-foreground">
          Initializing CRM session...
        </div>
      ) : !user ? (
        <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full bg-card border border-border rounded-lg p-6 sm:p-8 space-y-5 shadow-sm">
            {/* Portal Role Switcher */}
            <div
              role="tablist"
              aria-label="CRM Login Portal"
              className="grid grid-cols-3 gap-1 p-1 rounded-md border border-border bg-muted/40"
            >
              {(
                [
                  { id: 'staff', label: 'Staff Login' },
                  { id: 'advisor', label: 'Advisor Login' },
                  { id: 'admin', label: 'Admin Login' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={portalMode === opt.id}
                  onClick={() => {
                    setPortalMode(opt.id);
                    setAuthError('');
                  }}
                  className={`py-2 px-2.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                    portalMode === opt.id
                      ? 'bg-navy text-navy-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div>
              <p className="text-xs font-semibold text-accent mb-1">
                {portalMode === 'staff'
                  ? 'REVINSURE Staff Operations Desk'
                  : portalMode === 'admin'
                    ? 'REVINSURE CRM Administrator Portal'
                    : 'REVINSURE Licensed Advisor Portal'}
              </p>
              <h1 className="font-heading text-2xl text-foreground">
                {portalMode === 'staff'
                  ? 'Sign in for Staff Access'
                  : portalMode === 'admin'
                    ? 'Sign in as CRM Admin'
                    : 'Sign in for Advisor Access'}
              </h1>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                {portalMode === 'staff'
                  ? 'Access assigned lead follow-ups, telecalling queues, claims coordination, payment reminders, and document vault tasks.'
                  : portalMode === 'admin'
                    ? 'Approve Staff & Advisor Google accounts, manage role permissions, reassign leads, and configure workspace automations.'
                    : 'Manage Tata AIA quotes, client pipelines, policy issuance, commission AI analysis, and scheduled follow-ups in real time.'}
              </p>
            </div>

            <div className="rounded-md border border-border bg-muted/30 p-3.5 space-y-1.5 text-xs text-muted-foreground">
              <div className="font-semibold text-foreground">
                {portalMode === 'staff'
                  ? 'Staff Login Scope'
                  : portalMode === 'admin'
                    ? 'Admin Login Scope'
                    : 'Advisor Login Scope'}
              </div>
              {portalMode === 'staff' ? (
                <ul className="space-y-1 list-disc pl-4">
                  <li>Work on leads, customers, claims &amp; renewals assigned to your desk</li>
                  <li>Log calls, WhatsApp outreach, and upload KYC documents</li>
                  <li>Requires Admin invite or approval for your Google email</li>
                </ul>
              ) : portalMode === 'admin' ? (
                <ul className="space-y-1 list-disc pl-4">
                  <li>Full visibility across all Staff &amp; Advisor pipelines</li>
                  <li>Pre-authorize or revoke Staff &amp; Advisor logins anytime</li>
                  <li>Requires an authorized Admin Google account</li>
                </ul>
              ) : (
                <ul className="space-y-1 list-disc pl-4">
                  <li>Full quote calculator, pipeline, policy &amp; commission tools</li>
                  <li>Create leads, schedule Meet webinars &amp; automate follow-ups</li>
                  <li>Requires Admin invite or approval for your Google email</li>
                </ul>
              )}
            </div>

            <div>
              <label
                htmlFor="crm-login-email-hint"
                className="block text-xs font-semibold text-foreground mb-1"
              >
                Work Google Email (optional — pre-selects your account)
              </label>
              <input
                id="crm-login-email-hint"
                type="email"
                value={loginEmailHint}
                onChange={(e) => setLoginEmailHint(e.target.value)}
                placeholder={
                  portalMode === 'staff'
                    ? 'staff@revinsure.co.in'
                    : portalMode === 'admin'
                      ? 'kangalaraju21@gmail.com'
                      : 'advisor@revinsure.co.in'
                }
                className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
              />
            </div>

            {authError && (
              <div className="rounded-md border border-danger/35 bg-danger/5 px-3 py-2 text-xs font-semibold text-danger">
                {authError}
              </div>
            )}

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>
                {signingIn
                  ? 'Opening Google Sign-In...'
                  : portalMode === 'staff'
                    ? 'Sign in with Google as Staff'
                    : portalMode === 'admin'
                      ? 'Sign in with Google as Admin'
                      : 'Sign in with Google as Advisor'}
              </span>
            </button>

            <PWAInstallButton variant="card" />

            <p className="text-xs text-muted-foreground leading-relaxed">
              Verified Google Identity login enforced by Firestore Security Rules.
              If your email is not pre-authorized yet, signing in automatically submits
              an approval request to your CRM Admin.
            </p>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex items-start min-w-0">
          <CrmSideNav
            activeTab={activeTab}
            collapsed={sideNavCollapsed}
            mobileOpen={mobileSideNavOpen}
            counts={{
              leads: leads.length,
              customers: customers.length,
              policies: policies.length,
              overduePaymentsCount: payments.filter(
                (p) => p.status === 'overdue' || p.status === 'pending'
              ).length,
              products: products.length > 0 ? products.length : INSURANCE_PLANS.length,
              claimsAndGrievances:
                claims.length + grievances.length + appointments.length,
              claimsOpenCount:
                claims.filter((c) => c.status !== 'settled').length +
                grievances.filter((g) => g.status !== 'resolved').length +
                appointments.filter((a) => a.status === 'scheduled').length,
              dueCount: metrics.dueCount,
              scheduledCalendarCount,
              activeWhatsappCount: leads.filter((l) => l.stage !== 'lost').length,
              adsCount: adStats.totalCaptured,
              templatesCount: emailTemplates.length,
              filesCount: crmFiles.length,
              emailsCount: emailNotifications.length,
              teamCount: dedupedAdvisors.length,
              allInOneUrgentCount:
                metrics.dueCount +
                payments.filter(
                  (p) => p.status === 'overdue' || p.status === 'pending'
                ).length +
                policies.filter(
                  (p) =>
                    p.status !== 'matured' &&
                    (p.status === 'grace_period' ||
                      p.status === 'lapsed' ||
                      p.nextDueDate <= addDaysToDateInput(30))
                ).length +
                claims.filter((c) => c.status !== 'settled').length +
                grievances.filter((g) => g.status !== 'resolved').length,
            }}
            roleLabel={
              admin
                ? 'CRM Administrator'
                : advisorProfile?.role === 'staff' && activeAdvisor
                  ? 'Active Staff Desk'
                  : activeAdvisor
                    ? 'Active CRM Advisor'
                    : 'Pending Advisor Approval'
            }
            territory={advisorProfile?.territory}
            userEmail={user.email}
            isPendingApproval={!admin && !activeAdvisor}
            onSelectTab={(tab) => {
              if (tab === 'files') {
                setFilesTargetLeadId(null);
              }
              setActiveTab(tab);
            }}
            onToggleCollapse={() => setSideNavCollapsed((prev) => !prev)}
            onCloseMobile={() => setMobileSideNavOpen(false)}
            onExitCrm={onExitCrm}
            onSignOut={() => void signOutUser()}
            hideExitWebsite={isStandalone}
          />

          {/* Main Workspace Canvas */}
          <main className="flex-1 min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            <input
              ref={recoveryInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleRestoreJsonBackup(e)}
              className="hidden"
            />
            {crmError && (
              <div className="bg-danger/5 border border-danger/35 rounded-lg p-4 text-xs text-danger font-medium flex items-center justify-between gap-3">
                <span>{crmError}</span>
                <button
                  type="button"
                  onClick={() => setCrmError('')}
                  className="font-semibold hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {crmNotice && (
              <div className="bg-success/5 border border-success/35 rounded-lg p-4 text-xs text-success font-medium flex items-center justify-between gap-3">
                <span>{crmNotice}</span>
                <button
                  type="button"
                  onClick={() => setCrmNotice('')}
                  className="font-semibold hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {pendingWaHandoffAlerts.length > 0 && (
              <div className="bg-emerald-500/8 border border-emerald-500/35 rounded-lg p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <MessageCircle className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="font-bold text-foreground">
                      Instant WhatsApp Alerts Ready — {pendingWaHandoffAlerts[0]?.leadName}
                    </p>
                    <p className="text-muted-foreground">
                      Send pre-filled WhatsApp alerts directly or switch to the WhatsApp tab for Cloud API status & full logs.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pendingWaHandoffAlerts.slice(0, 4).map((entry) => (
                    <a
                      key={entry.id}
                      href={entry.waWebUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-emerald-600 text-white font-semibold hover:bg-emerald-700 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {entry.recipientRole === 'admin'
                          ? `Alert Admin (${entry.recipientName})`
                          : entry.recipientRole === 'staff'
                            ? `Alert Staff (${entry.recipientName})`
                            : `Welcome Lead`}
                      </span>
                    </a>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActiveTab('whatsapp')}
                    className="px-2.5 py-1.5 rounded-md border border-border bg-white text-foreground font-semibold hover:bg-muted/40 cursor-pointer"
                  >
                    Alert Logs
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingWaHandoffAlerts([])}
                    className="font-semibold text-muted-foreground hover:text-foreground cursor-pointer px-1"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {!admin && !activeAdvisor && (
              <div className="bg-warning/10 border border-warning/40 rounded-lg p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                    <Shield className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
                    <span>
                      {advisorProfile?.role === 'staff' || portalMode === 'staff'
                        ? 'Pending Staff Login Approval'
                        : 'Pending Advisor Login Approval'}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Signed in as <strong className="text-foreground">{user.email}</strong> (Requested role:{' '}
                    <strong className="text-foreground uppercase">
                      {advisorProfile?.role || (portalMode === 'staff' ? 'staff' : 'advisor')}
                    </strong>
                    ). Ask your CRM Admin (
                    <strong className="text-foreground">kangalaraju21@gmail.com</strong>) to approve this email under{' '}
                    <strong className="text-foreground">Staff, Team &amp; RBAC</strong>, then click Check Approval Status.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={checkingApproval}
                    onClick={async () => {
                      if (!user) return;
                      setCheckingApproval(true);
                      setCrmError('');
                      try {
                        const profile = await ensureAdvisorProfile(
                          user,
                          portalMode === 'staff' ? 'staff' : 'advisor'
                        );
                        setAdvisorProfile(profile);
                        if (profile?.active) {
                          setCrmNotice(
                            `Approved! Signed in as active ${profile.role.toUpperCase()}.`
                          );
                        } else {
                          setCrmError(
                            `Access for ${user.email} is still pending Admin approval under Staff, Team & RBAC.`
                          );
                        }
                      } catch (err: unknown) {
                        setCrmError(
                          err instanceof Error
                            ? err.message
                            : 'Unable to verify login approval status.'
                        );
                      } finally {
                        setCheckingApproval(false);
                      }
                    }}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    {checkingApproval ? 'Checking...' : 'Check Approval Status'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void signInWithGoogle()}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                  >
                    Switch Google Account
                  </button>
                </div>
              </div>
            )}

            {/* Due Reminder Alert Strip */}
            {(followUpQueues.overdue.length > 0 ||
              followUpQueues.dueToday.length > 0) && (
              <div className="bg-card border border-border rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 text-xs sm:text-sm">
                  <BellRing
                    className="w-4 h-4 text-warning shrink-0"
                    aria-hidden="true"
                  />
                  <span className="text-foreground">
                    <strong className="tabular-nums text-danger">
                      {followUpQueues.overdue.length} Overdue
                    </strong>{' '}
                    ·{' '}
                    <strong className="tabular-nums text-warning">
                      {followUpQueues.dueToday.length} Due Today
                    </strong>{' '}
                    follow-up reminders require advisor attention.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
                    <button
                      type="button"
                      onClick={() => void handleEnableBrowserReminders()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Enable Browser Alerts</span>
                    </button>
                  )}
                  {activeTab !== 'followups' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('followups')}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
                    >
                      Open Follow-Up Queue
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* KPI Strip */}
            <div className="bg-card border border-border rounded-lg grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-border">
              <div className="p-4 sm:p-5">
                <div className="text-xs text-muted-foreground">Total Leads</div>
                <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
                  {metrics.total}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-muted-foreground">
                  Active Pipeline
                </div>
                <div className="text-2xl font-heading text-accent mt-1 tabular-nums">
                  {metrics.activeCount}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-muted-foreground">
                  Reminders Due / Overdue
                </div>
                <div className="text-2xl font-heading text-warning mt-1 tabular-nums">
                  {metrics.dueCount}
                </div>
              </div>
              <div className="p-4 sm:p-5">
                <div className="text-xs text-muted-foreground">
                  Annualized Premium
                </div>
                <div className="text-2xl font-heading text-success mt-1 tabular-nums">
                  ₹{metrics.annualizedPipeline.toLocaleString('en-IN')}
                </div>
              </div>
            </div>

            {activeTab === 'all_in_one' && user ? (
              <div className="space-y-6">
                <AllInOneCommandHub
                  leads={leads}
                  policies={policies}
                  claims={claims}
                  grievances={grievances}
                  files={crmFiles}
                  templates={emailTemplates}
                  leadScoresById={leadScoresById}
                  leadTagsById={leadTagsById}
                  advisorsCount={dedupedAdvisors.length}
                  customersCount={customers.length}
                  paymentsCount={payments.length}
                  todayStr={todayStr}
                  isAdmin={admin}
                  canEdit={admin || activeAdvisor}
                  onNavigateTab={(tab) => {
                    if (tab === 'files') {
                      setFilesTargetLeadId(null);
                    }
                    setActiveTab(tab);
                  }}
                  onSelectLead={setSelectedLeadId}
                  onOpenNewLead={() => setIsAddOpen(true)}
                  onOpenAddStaff={() => setIsAddStaffOpen(true)}
                  onOpenCommandPalette={() => setCommandPaletteOpen(true)}
                  onExportCsv={handleExportCsv}
                  onOpenWhatsApp={(lead) => {
                    setWaLeadId(lead.id);
                    setActiveTab('whatsapp');
                  }}
                  onQuickCompleteFollowUp={handleQuickCompleteFollowUp}
                  onLogLeadActivity={handleLogQuickLeadActivity}
                  onDeleteLead={handleDeleteLead}
                  onDeletePolicy={handleDeletePolicyById}
                />
                <IncomingLeadsCharts
                  leads={leads}
                  products={products}
                  todayStr={todayStr}
                />
              </div>
            ) : activeTab === 'dashboard' && user ? (
              <CrmDashboardOverview
                leads={leads}
                policies={policies}
                payments={payments}
                claims={claims}
                products={products}
                advisors={advisors}
                leadScoresById={leadScoresById}
                leadTagsById={leadTagsById}
                selectedLeadId={selectedLeadId}
                isAdmin={admin}
                movingLeadId={movingLeadId}
                updatingPriorityLeadId={updatingPriorityLeadId}
                grievancesCount={grievances.length}
                customersCount={customers.length}
                files={crmFiles}
                todayStr={todayStr}
                onNavigateTab={(tab) => setActiveTab(tab)}
                onOpenNewLead={() => setIsAddOpen(true)}
                onSelectLead={setSelectedLeadId}
                onMoveLeadStage={handleMoveLeadStage}
                onUpdateLeadPriority={handleUpdateLeadPriority}
                onQuickCompleteFollowUp={handleQuickCompleteFollowUp}
                onOpenWhatsApp={(lead) => {
                  setWaLeadId(lead.id);
                  setActiveTab('whatsapp');
                }}
                onDeleteLead={handleDeleteLead}
              />
            ) : activeTab === 'customers' && user ? (
              <CustomersDirectoryPanel
                user={user}
                customers={customers}
                leads={leads}
                policies={policies}
                files={crmFiles}
                advisors={advisors}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onSelectLead={setSelectedLeadId}
                onCreateLeadForCustomer={(cust) => {
                  setNewLeadName(cust.fullName);
                  setNewLeadPhone(cust.phone);
                  setNewLeadWhatsapp(cust.whatsappNumber || cust.phone);
                  setNewLeadEmail(cust.email);
                  if (cust.age) setNewLeadAge(String(cust.age));
                  setIsAddOpen(true);
                }}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Customers', action, entityName, details)
                }
              />
            ) : activeTab === 'payments' && user ? (
              <PaymentsRenewalsPanel
                user={user}
                payments={payments}
                policies={policies}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Payments', action, entityName, details)
                }
              />
            ) : activeTab === 'policies' && user ? (
              <PoliciesRenewalsPanel
                user={user}
                leads={leads}
                customers={customers}
                products={products}
                policies={policies}
                payments={payments}
                claims={claims}
                files={crmFiles}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Policies', action, entityName, details)
                }
              />
            ) : activeTab === 'commission_chat' && user ? (
              <CommissionAnalysisChatPanel
                user={user}
                leads={leads}
                policies={policies}
                payments={payments}
                products={products}
                advisors={dedupedAdvisors}
                todayStr={todayStr}
                isAdmin={admin}
                onNavigateTab={setActiveTab}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Commission Analysis', action, entityName, details)
                }
              />
            ) : activeTab === 'products' ? (
              <ProductsCatalogPanel
                user={user}
                products={products}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onCreateLeadFromPlan={(planName, monthlyPremium) => {
                  setNewLeadPlan(planName);
                  setNewLeadMonthly(String(monthlyPremium));
                  setIsAddOpen(true);
                }}
                onOpenCalculatorWithPlan={(planName) => {
                  setCalcInitialPlan(planName);
                  setActiveTab('calculator');
                }}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Products', action, entityName, details)
                }
              />
            ) : activeTab === 'calculator' && user ? (
              <CrmCalculatorPanel
                user={user}
                initialPlanName={calcInitialPlan}
                canEdit={admin || activeAdvisor}
                onLeadCreated={(leadId) => {
                  setSelectedLeadId(leadId);
                  setActiveTab('pipeline');
                }}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Calculator', action, entityName, details)
                }
              />
            ) : activeTab === 'reports' ? (
              <ReportsAnalyticsPanel
                leads={leads}
                policies={policies}
                payments={payments}
                claims={claims}
                advisors={advisors}
                todayStr={todayStr}
                onDeletePolicy={handleDeletePolicyById}
              />
            ) : activeTab === 'claims' && user ? (
              <ClaimsDeskPanel
                user={user}
                policies={policies}
                claims={claims}
                grievances={grievances}
                appointments={appointments}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Claims & Desk', action, entityName, details)
                }
              />
            ) : activeTab === 'team' ? (
              <div className="space-y-6">
                {/* Staff & Team KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-card border border-border rounded-lg p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Total Roster
                    </div>
                    <div className="text-2xl font-bold text-foreground mt-1 tabular-nums">
                      {dedupedAdvisors.length}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      {dedupedAdvisors.filter((a) => a.active).length} active accounts
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Staff Desk
                    </div>
                    <div className="text-2xl font-bold text-primary mt-1 tabular-nums">
                      {dedupedAdvisors.filter((a) => a.role === 'staff').length}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Operations &amp; telecalling
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Advisors &amp; Admins
                    </div>
                    <div className="text-2xl font-bold text-success mt-1 tabular-nums">
                      {
                        dedupedAdvisors.filter(
                          (a) => a.role === 'advisor' || a.role === 'admin'
                        ).length
                      }
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Licensed advisory desk
                    </div>
                  </div>
                  <div className="bg-card border border-border rounded-lg p-4">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Pre-Authorized Invites
                    </div>
                    <div className="text-2xl font-bold text-accent mt-1 tabular-nums">
                      {teamInvites.length}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">
                      Google Sign-In ready
                    </div>
                  </div>
                </div>

                {/* Non-Admin Own Login Access Summary */}
                {!admin && (
                  <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                      <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
                        <Shield className="w-4 h-4 text-primary" aria-hidden="true" />
                        <span>Your Staff &amp; Advisor Login Access</span>
                      </h2>
                      <p className="text-xs text-muted-foreground">
                        Signed in as <strong className="text-foreground">{user.email}</strong> · Role:{' '}
                        <strong className="text-foreground uppercase">
                          {advisorProfile?.role || 'advisor'}
                        </strong>{' '}
                        · Status:{' '}
                        <strong className={activeAdvisor ? 'text-success' : 'text-warning'}>
                          {activeAdvisor ? 'Active Access' : 'Pending Admin Approval'}
                        </strong>
                        {advisorProfile?.territory ? ` · Desk: ${advisorProfile.territory}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void signInWithGoogle()}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Switch Google Account</span>
                    </button>
                  </div>
                )}

                {/* Pending Login Approvals Queue (Admin Only) */}
                {admin &&
                  dedupedAdvisors.some((a) => !a.active && a.uid !== user.uid) && (
                    <div className="bg-card border border-warning/40 rounded-lg p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h2 className="font-heading text-base text-foreground flex items-center gap-2">
                            <Shield className="w-4 h-4 text-warning" aria-hidden="true" />
                            <span>
                              Pending Staff &amp; Advisor Login Requests (
                              {
                                dedupedAdvisors.filter(
                                  (a) => !a.active && a.uid !== user.uid
                                ).length
                              }
                              )
                            </span>
                          </h2>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            Users who signed in with Google without a pre-authorized invite.
                            Approve directly as Staff or Advisor to unlock their CRM desk.
                          </p>
                        </div>
                      </div>
                      <div className="divide-y divide-border border border-border rounded-md overflow-hidden">
                        {dedupedAdvisors
                          .filter((a) => !a.active && a.uid !== user.uid)
                          .map((pending) => (
                            <div
                              key={`pending-${pending.id}`}
                              className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-background text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-semibold text-foreground flex flex-wrap items-center gap-2">
                                  <span>{pending.displayName}</span>
                                  <span className="px-1.5 py-0.5 rounded bg-warning/15 text-warning font-semibold text-[11px] capitalize">
                                    Requested: {pending.role}
                                  </span>
                                </div>
                                <div className="text-muted-foreground mt-0.5">
                                  {pending.email}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={revokingStaffId === pending.id}
                                  onClick={() =>
                                    void handleApproveWithRole(pending, 'staff')
                                  }
                                  className="px-3 py-1.5 rounded bg-accent text-accent-foreground font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                >
                                  Approve as Staff
                                </button>
                                <button
                                  type="button"
                                  disabled={revokingStaffId === pending.id}
                                  onClick={() =>
                                    void handleApproveWithRole(pending, 'advisor')
                                  }
                                  className="px-3 py-1.5 rounded bg-primary text-primary-foreground font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                >
                                  Approve as Advisor
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingStaffId === pending.id}
                                  onClick={() => void handleDeleteStaffMember(pending)}
                                  className="px-2.5 py-1.5 rounded border border-danger/35 text-danger font-semibold hover:bg-danger/5 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                >
                                  Reject
                                </button>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                {/* Add Staff & Pre-Authorize Team Member Card */}
                {admin && (
                  <div className="bg-card border border-border rounded-lg p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
                          <UserPlus
                            className="w-4 h-4 text-primary"
                            aria-hidden="true"
                          />
                          <span>Grant Staff &amp; Advisor Login Access</span>
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Pre-authorize any Google email as Staff, Advisor, or Admin. They
                          appear immediately in assignment dropdowns and auto-activate on
                          Google Sign-In.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyCrmInviteLink('staff')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {copiedPortalLink === 'staff'
                              ? 'Staff Link Copied'
                              : 'Copy Staff Login Link'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyCrmInviteLink('advisor')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary cursor-pointer whitespace-nowrap"
                        >
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {copiedPortalLink === 'advisor' ||
                            (copiedInviteLink && !copiedPortalLink)
                              ? 'Advisor Link Copied'
                              : 'Copy Advisor Login Link'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <form
                      onSubmit={handleInviteTeammate}
                      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
                    >
                      <div className="lg:col-span-2">
                        <label
                          htmlFor="invite-name"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Staff / Advisor Full Name *
                        </label>
                        <input
                          id="invite-name"
                          type="text"
                          required
                          value={inviteName}
                          onChange={(e) => setInviteName(e.target.value)}
                          placeholder="e.g. Suresh Reddy"
                          className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label
                          htmlFor="invite-email"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Google Email Address *
                        </label>
                        <input
                          id="invite-email"
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="staff@revinsure.co.in"
                          className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="invite-phone"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Phone Number
                        </label>
                        <input
                          id="invite-phone"
                          type="tel"
                          value={invitePhone}
                          onChange={(e) => setInvitePhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          maxLength={20}
                          className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="invite-role"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Access Role *
                        </label>
                        <select
                          id="invite-role"
                          value={inviteRole}
                          onChange={(e) =>
                            setInviteRole(e.target.value as TeamMemberRole)
                          }
                          aria-label="Staff role"
                          className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md"
                        >
                          <option value="staff">Staff</option>
                          <option value="advisor">Advisor</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        <label
                          htmlFor="invite-designation"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Designation / Function
                        </label>
                        <input
                          id="invite-designation"
                          type="text"
                          value={inviteDesignation}
                          onChange={(e) => setInviteDesignation(e.target.value)}
                          placeholder="Telecaller / Claims Coordinator / RM"
                          maxLength={80}
                          className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label
                          htmlFor="invite-territory"
                          className="block text-xs font-semibold text-foreground mb-1"
                        >
                          Desk Territory / Branch
                        </label>
                        <input
                          id="invite-territory"
                          type="text"
                          value={inviteTerritory}
                          onChange={(e) => setInviteTerritory(e.target.value)}
                          placeholder="Hyderabad / NRI / South"
                          maxLength={80}
                          className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <button
                          type="submit"
                          disabled={invitingMember}
                          className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" aria-hidden="true" />
                          <span>
                            {invitingMember
                              ? 'Adding Staff...'
                              : 'Add Staff & Grant Access'}
                          </span>
                        </button>
                      </div>
                    </form>

                    {teamInvites.length > 0 && (
                      <div className="pt-3 border-t border-border space-y-2">
                        <div className="text-xs font-semibold text-muted-foreground">
                          Pre-Authorized Google Sign-In Invitations ({teamInvites.length})
                        </div>
                        <div className="divide-y divide-border border border-border rounded-md">
                          {teamInvites.map((inv) => (
                            <div
                              key={inv.id}
                              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-background"
                            >
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-foreground">
                                  {inv.displayName}
                                </span>
                                <span className="text-muted-foreground">
                                  ({inv.email})
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-accent/10 text-accent capitalize font-semibold text-[11px]">
                                  {inv.role}
                                </span>
                                {inv.designation && (
                                  <span className="text-muted-foreground">
                                    · {inv.designation}
                                  </span>
                                )}
                                {inv.phone && (
                                  <span className="text-muted-foreground tabular-nums">
                                    · {inv.phone}
                                  </span>
                                )}
                                {inv.territory && (
                                  <span className="text-muted-foreground">
                                    · {inv.territory}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                disabled={deletingInviteId === inv.id}
                                onClick={() => void handleRevokeInvite(inv)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded border border-danger/30 text-danger font-semibold hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {deletingInviteId === inv.id
                                    ? 'Deleting...'
                                    : 'Delete Invite'}
                                </span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Staff & Advisor Roster */}
                <div className="bg-card border border-border rounded-lg overflow-hidden">
                  <div className="p-5 border-b border-border space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
                          <Users className="w-4 h-4 text-primary" aria-hidden="true" />
                          <span>
                            Staff &amp; Advisor Roster ({filteredRosterAdvisors.length})
                          </span>
                        </h2>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Active staff, advisors, live lead assignments, role permissions,
                          and account deletion.
                        </p>
                      </div>

                      {admin && (
                        <div className="flex flex-wrap items-center gap-2">
                          {user?.email &&
                            !dedupedAdvisors.some(
                              (a) =>
                                a.email.toLowerCase() ===
                                user.email!.trim().toLowerCase()
                            ) && (
                              <button
                                type="button"
                                disabled={invitingMember}
                                onClick={() => void handleQuickAddMe()}
                                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 disabled:opacity-50 cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Add Me</span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() => {
                              setStaffModalError('');
                              setInlineRosterAddOpen((prev) => !prev);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                            <span>
                              {inlineRosterAddOpen ? 'Hide Quick Entry' : 'Enter Staff Here'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStaffModalError('');
                              setIsAddStaffOpen(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground shadow-sm hover:opacity-95 cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>New Add Staff</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5 text-xs">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: 'staff', label: 'Staff' },
                            { id: 'advisor', label: 'Advisors' },
                            { id: 'admin', label: 'Admins' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setStaffRoleFilter(opt.id)}
                            className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                              staffRoleFilter === opt.id
                                ? 'bg-primary text-primary-foreground'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          value={staffSearch}
                          onChange={(e) => setStaffSearch(e.target.value)}
                          placeholder="Search staff, email, phone..."
                          aria-label="Search staff roster"
                          className="pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-md w-56"
                        />
                      </div>
                    </div>
                  </div>

                  {inlineRosterAddOpen && (
                    <form
                      onSubmit={handleInviteTeammate}
                      className="p-4 border-b border-border bg-muted/35 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end"
                    >
                      {(!admin || staffModalError) && (
                        <div className="sm:col-span-2 lg:col-span-6 px-3 py-2 rounded-md border border-danger/30 bg-danger/5 text-xs text-danger">
                          {staffModalError ||
                            'Only CRM Admins can add staff. Sign in with your Admin Google account.'}
                        </div>
                      )}
                      <div>
                        <label
                          htmlFor="roster-add-name"
                          className="block text-[11px] font-semibold text-foreground mb-1"
                        >
                          Staff Name *
                        </label>
                        <input
                          id="roster-add-name"
                          type="text"
                          required
                          value={inviteName}
                          onChange={(e) => setInviteName(e.target.value)}
                          placeholder="Full name"
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="roster-add-email"
                          className="block text-[11px] font-semibold text-foreground mb-1"
                        >
                          Google Email *
                        </label>
                        <input
                          id="roster-add-email"
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="staff@revinsure.co.in"
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="roster-add-phone"
                          className="block text-[11px] font-semibold text-foreground mb-1"
                        >
                          Phone
                        </label>
                        <input
                          id="roster-add-phone"
                          type="tel"
                          value={invitePhone}
                          onChange={(e) => setInvitePhone(e.target.value)}
                          placeholder="+91 98765 43210"
                          maxLength={20}
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="roster-add-role"
                          className="block text-[11px] font-semibold text-foreground mb-1"
                        >
                          Role *
                        </label>
                        <select
                          id="roster-add-role"
                          value={inviteRole}
                          onChange={(e) =>
                            setInviteRole(e.target.value as TeamMemberRole)
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                        >
                          <option value="staff">Staff</option>
                          <option value="advisor">Advisor</option>
                          <option value="admin">Admin</option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor="roster-add-designation"
                          className="block text-[11px] font-semibold text-foreground mb-1"
                        >
                          Designation / Desk
                        </label>
                        <input
                          id="roster-add-designation"
                          type="text"
                          value={inviteDesignation}
                          onChange={(e) => setInviteDesignation(e.target.value)}
                          placeholder="Telecaller / Claims"
                          maxLength={80}
                          className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={invitingMember}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{invitingMember ? 'Adding...' : 'Add to Roster'}</span>
                      </button>
                    </form>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                          <th className="py-3 px-4">Staff / Advisor</th>
                          <th className="py-3 px-4">Role &amp; Desk</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Workload</th>
                          {admin && (
                            <th className="py-3 px-4 text-right">Manage</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border text-xs sm:text-sm">
                        {filteredRosterAdvisors.length === 0 ? (
                          <tr>
                            <td
                              colSpan={admin ? 5 : 4}
                              className="py-8 px-4 text-center text-xs text-muted-foreground space-y-3"
                            >
                              <div>
                                {admin
                                  ? 'No staff or team members match this filter. Add a staff or advisor account above to grant Google Sign-In access.'
                                  : 'No matching team record found for your filter.'}
                              </div>
                              {admin && (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStaffModalError('');
                                      setIsAddStaffOpen(true);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer"
                                  >
                                    <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>New Add Staff</span>
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        ) : (
                          filteredRosterAdvisors.map((adv) => {
                            const stats = advisorStatsByUid[adv.uid] || {
                              assigned: 0,
                              issued: 0,
                              overdue: 0,
                            };
                            const isSelf = adv.uid === user.uid;
                            const isSignedInAccount = !adv.id.startsWith('staff_');
                            return (
                              <tr key={adv.id} className="hover:bg-muted/40">
                                <td className="py-3 px-4">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-foreground">
                                      {adv.displayName}
                                      {isSelf ? ' (You)' : ''}
                                    </span>
                                    {adv.designation && (
                                      <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-muted text-foreground">
                                        {adv.designation}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {adv.email}
                                  </div>
                                  {adv.phone && (
                                    <div className="text-[11px] text-muted-foreground flex items-center gap-1 mt-0.5 tabular-nums">
                                      <Phone className="w-3 h-3" aria-hidden="true" />
                                      <span>{adv.phone}</span>
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 text-foreground">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded text-[11px] capitalize font-semibold ${
                                      adv.role === 'admin'
                                        ? 'bg-primary/10 text-primary'
                                        : adv.role === 'staff'
                                          ? 'bg-accent/10 text-accent'
                                          : 'bg-success/10 text-success'
                                    }`}
                                  >
                                    {adv.role}
                                  </span>
                                  {adv.territory && (
                                    <div className="text-xs text-muted-foreground mt-0.5">
                                      {adv.territory}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span
                                    className={`text-xs font-semibold ${
                                      adv.active
                                        ? 'text-success'
                                        : 'text-warning'
                                    }`}
                                  >
                                    {adv.active ? 'Active' : 'Pending Approval'}
                                  </span>
                                  <div className="text-[11px] text-muted-foreground mt-0.5">
                                    {isSignedInAccount
                                      ? 'Google Account Linked'
                                      : 'Pre-Authorized · Awaiting 1st Sign-In'}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right text-xs text-muted-foreground tabular-nums whitespace-nowrap">
                                  <span className="font-semibold text-foreground">
                                    {stats.assigned} leads
                                  </span>{' '}
                                  · {stats.issued} issued
                                  {stats.overdue > 0 && (
                                    <span className="text-danger font-semibold">
                                      {' '}
                                      · {stats.overdue} overdue
                                    </span>
                                  )}
                                </td>
                                {admin && (
                                  <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                                    <button
                                      type="button"
                                      disabled={isSelf || revokingStaffId === adv.id}
                                      onClick={() =>
                                        void (adv.active
                                          ? handleRevokeStaffAccess(adv)
                                          : handleRestoreStaffAccess(adv))
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border cursor-pointer disabled:opacity-40 ${
                                        adv.active
                                          ? 'border-warning/50 text-warning hover:bg-warning/10'
                                          : 'border-success/40 text-success hover:bg-success/10'
                                      }`}
                                    >
                                      <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>
                                        {revokingStaffId === adv.id
                                          ? 'Updating...'
                                          : adv.active
                                            ? 'Revoke Access'
                                            : 'Approve & Activate'}
                                      </span>
                                    </button>
                                    <select
                                      disabled={isSelf}
                                      aria-label={`Change role for ${adv.displayName}`}
                                      value={adv.role}
                                      onChange={async (e) => {
                                        const nextRole = e.target
                                          .value as TeamMemberRole;
                                        if (!user) return;
                                        try {
                                          const emailKey = adv.email
                                            .trim()
                                            .toLowerCase();
                                          const dupIds =
                                            duplicateAdvisorIdsByEmail[
                                              emailKey
                                            ] || [];
                                          await syncAdvisorRoleAndInvite(
                                            user,
                                            adv,
                                            nextRole,
                                            dupIds
                                          );
                                          logAudit(
                                            'Team & Security',
                                            'Changed Role',
                                            adv.displayName,
                                            `Role set to ${nextRole}`
                                          );
                                          setCrmNotice(
                                            `Updated ${adv.displayName} role to ${nextRole.toUpperCase()}.`
                                          );
                                        } catch (err) {
                                          setCrmError(
                                            err instanceof Error
                                              ? err.message
                                              : 'Unable to update role.'
                                          );
                                        }
                                      }}
                                      className="px-2 py-1 text-xs font-semibold rounded border border-border bg-background text-accent cursor-pointer disabled:opacity-40"
                                    >
                                      <option value="staff">Staff</option>
                                      <option value="advisor">Advisor</option>
                                      <option value="admin">Admin</option>
                                    </select>
                                    {!isSelf && (
                                      <button
                                        type="button"
                                        disabled={deletingStaffId === adv.id}
                                        onClick={() => void handleDeleteStaffMember(adv)}
                                        aria-label={`Delete ${adv.displayName}`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-danger/35 text-danger hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                                      >
                                        <Trash2
                                          className="w-3.5 h-3.5"
                                          aria-hidden="true"
                                        />
                                        <span>
                                          {deletingStaffId === adv.id
                                            ? 'Deleting...'
                                            : 'Delete'}
                                        </span>
                                      </button>
                                    )}
                                  </td>
                                )}
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Role Permissions Matrix */}
                <div className="bg-card border border-border rounded-lg p-5 space-y-4">
                  <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                    <Shield className="w-4 h-4 text-accent" aria-hidden="true" />
                    <span>Role-Based Access Control (RBAC) Matrix &amp; Security Controls</span>
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                          <th className="py-2.5 px-4">Permission Scope</th>
                          <th className="py-2.5 px-4 text-center">CRM Admin</th>
                          <th className="py-2.5 px-4 text-center">Active Advisor</th>
                          <th className="py-2.5 px-4 text-center">Staff Desk</th>
                          <th className="py-2.5 px-4 text-center">Pending User</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {[
                          ['View Executive Dashboard & Analytics', true, true, true, false],
                          ['Manage Assigned Leads, Customers & Follow-Ups', true, true, true, true],
                          ['Reassign Leads & Delete Any Record', true, false, false, false],
                          ['Issue Policies, Receipts & Claims', true, true, true, false],
                          ['Dispatch WhatsApp & Email Templates', true, true, true, false],
                          ['Upload & Manage Vault Documents', true, true, true, false],
                          ['Manage Team Access, Audit Logs & Recovery', true, false, false, false],
                        ].map(([label, adm, adv, stf, pend]) => (
                          <tr key={String(label)} className="hover:bg-muted/35">
                            <td className="py-2.5 px-4 font-medium text-foreground">
                              {String(label)}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-success">
                              {adm ? 'Allowed' : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-primary">
                              {adv ? 'Allowed' : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-center font-semibold text-accent">
                              {stf ? 'Assigned' : '—'}
                            </td>
                            <td className="py-2.5 px-4 text-center text-muted-foreground">
                              {pend ? 'Own Only' : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Interactive Staff & Role Access Revocation Controls */}
                  {admin && (
                    <div className="border-t border-border pt-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-foreground flex items-center gap-1.5">
                            <ShieldOff className="w-4 h-4 text-warning" aria-hidden="true" />
                            <span>Staff &amp; Role Access Revocation Control</span>
                          </h4>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Revoke a staff member&apos;s access immediately (deactivates profile
                            and removes pre-authorized Google Sign-In invite) or delete them
                            from the CRM.
                          </p>
                        </div>
                        {dedupedAdvisors.some(
                          (a) => a.active && a.role === 'staff' && a.uid !== user.uid
                        ) && (
                          <button
                            type="button"
                            disabled={revokingStaffId === '__all_staff__'}
                            onClick={() => void handleRevokeAllStaff()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-danger/40 bg-danger/5 text-danger hover:bg-danger/10 disabled:opacity-50 cursor-pointer"
                          >
                            <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {revokingStaffId === '__all_staff__'
                                ? 'Revoking All Staff...'
                                : 'Revoke All Active Staff'}
                            </span>
                          </button>
                        )}
                      </div>

                      {dedupedAdvisors.filter((a) => a.uid !== user.uid).length === 0 ? (
                        <div className="text-xs text-muted-foreground rounded-md border border-border bg-muted/30 px-3.5 py-3">
                          No other staff or advisor accounts found. Add staff above to
                          manage or revoke their role access here.
                        </div>
                      ) : (
                        <div className="divide-y divide-border border border-border rounded-md overflow-hidden">
                          {dedupedAdvisors
                            .filter((a) => a.uid !== user.uid)
                            .map((adv) => (
                              <div
                                key={`rbac-${adv.id}`}
                                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 bg-background text-xs"
                              >
                                <div className="min-w-0 flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-foreground">
                                    {adv.displayName}
                                  </span>
                                  <span className="text-muted-foreground">
                                    ({adv.email})
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded capitalize font-semibold text-[11px] ${
                                      adv.role === 'admin'
                                        ? 'bg-primary/10 text-primary'
                                        : adv.role === 'staff'
                                          ? 'bg-accent/10 text-accent'
                                          : 'bg-success/10 text-success'
                                    }`}
                                  >
                                    {adv.role}
                                  </span>
                                  <span
                                    className={`font-semibold text-[11px] ${
                                      adv.active ? 'text-success' : 'text-danger'
                                    }`}
                                  >
                                    {adv.active ? 'Active Access' : 'Access Revoked'}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <select
                                    aria-label={`RBAC role for ${adv.displayName}`}
                                    value={adv.role}
                                    onChange={async (e) => {
                                      const nextRole = e.target.value as TeamMemberRole;
                                      if (!user) return;
                                      try {
                                        const emailKey = adv.email
                                          .trim()
                                          .toLowerCase();
                                        const dupIds =
                                          duplicateAdvisorIdsByEmail[emailKey] ||
                                          [];
                                        await syncAdvisorRoleAndInvite(
                                          user,
                                          adv,
                                          nextRole,
                                          dupIds
                                        );
                                        logAudit(
                                          'Team & Security',
                                          'Changed Role (RBAC)',
                                          adv.displayName,
                                          `Role set to ${nextRole}`
                                        );
                                        setCrmNotice(
                                          `Updated ${adv.displayName} role to ${nextRole.toUpperCase()}.`
                                        );
                                      } catch (err) {
                                        setCrmError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Unable to update role.'
                                        );
                                      }
                                    }}
                                    className="px-2 py-1 text-xs font-semibold rounded border border-border bg-card text-foreground cursor-pointer"
                                  >
                                    <option value="staff">Staff</option>
                                    <option value="advisor">Advisor</option>
                                    <option value="admin">Admin</option>
                                  </select>
                                  <button
                                    type="button"
                                    disabled={revokingStaffId === adv.id}
                                    onClick={() =>
                                      void (adv.active
                                        ? handleRevokeStaffAccess(adv)
                                        : handleRestoreStaffAccess(adv))
                                    }
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer disabled:opacity-50 ${
                                      adv.active
                                        ? 'border-warning/50 bg-warning/5 text-warning hover:bg-warning/15'
                                        : 'border-success/40 bg-success/5 text-success hover:bg-success/15'
                                    }`}
                                  >
                                    <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>
                                      {revokingStaffId === adv.id
                                        ? 'Updating...'
                                        : adv.active
                                          ? 'Revoke Staff Access'
                                          : 'Restore Access'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingStaffId === adv.id}
                                    onClick={() => void handleDeleteStaffMember(adv)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded border border-danger/35 text-danger hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Database Security, Encryption & API Guardrails */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                    <div className="bg-success/5 border border-success/25 rounded-md p-3">
                      <div className="text-xs font-bold text-success">
                        TLS 1.3 &amp; Firestore Rules Active
                      </div>
                      <div className="text-[11px] text-foreground/80 mt-1">
                        Every read/write enforces verified Auth tokens, strict field schemas, and owner/admin guards.
                      </div>
                    </div>
                    <div className="bg-primary/5 border border-primary/25 rounded-md p-3">
                      <div className="text-xs font-bold text-primary">
                        OAuth &amp; Encrypted Auth Tokens
                      </div>
                      <div className="text-[11px] text-foreground/80 mt-1">
                        Zero plaintext passwords stored; Google Identity cryptographic tokens verify every session.
                      </div>
                    </div>
                    <div className="bg-muted/60 border border-border rounded-md p-3">
                      <div className="text-xs font-bold text-foreground">
                        Secure API &amp; Server Proxy
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-1">
                        Webhook secrets, SMTP/Resend keys, and AI API keys stay isolated on server-side endpoints.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Live Activity & Security Audit Logs + Backup & Recovery */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-card border border-border rounded-lg p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading text-base text-foreground">
                        Live Security &amp; Activity Audit Logs ({auditLogs.length})
                      </h3>
                      <span className="text-[11px] font-semibold text-muted-foreground">
                        Immutable Trail
                      </span>
                    </div>
                    {auditLogs.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Actions across Leads, Customers, Products, Policies, Payments, and Team will log here automatically.
                      </p>
                    ) : (
                      <div className="divide-y divide-border max-h-64 overflow-y-auto text-xs">
                        {auditLogs.slice(0, 40).map((log) => (
                          <div
                            key={log.id}
                            className="py-2.5 flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-primary text-[11px]">
                                  {log.module}
                                </span>
                                <span className="text-muted-foreground" aria-hidden="true">
                                  ·
                                </span>
                                <span className="font-semibold text-foreground">
                                  {log.action}
                                </span>
                                {log.entityName && (
                                  <span className="text-accent font-medium">
                                    · {log.entityName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-muted-foreground mt-0.5">
                                {log.actorName} ({log.actorEmail || 'CRM'}) ·{' '}
                                {formatTimestamp(log.createdAt)}
                                {log.details ? ` · ${log.details}` : ''}
                              </div>
                            </div>
                            {admin && (
                              <button
                                type="button"
                                onClick={() => void deleteAuditLogRecord(log.id)}
                                aria-label="Delete audit log"
                                className="text-muted-foreground hover:text-danger cursor-pointer shrink-0 p-1"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-3">
                    <h3 className="font-heading text-base text-foreground">
                      Data Backup, Export &amp; Recovery
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      Download a complete JSON snapshot of your CRM database, export filtered CSV spreadsheets, download application source, or restore records from a backup file.
                    </p>
                    <div className="flex flex-col gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadFullBackup}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-success text-success-foreground hover:opacity-95 cursor-pointer"
                      >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>Download Full CRM Backup (.JSON)</span>
                      </button>

                      <button
                        type="button"
                        disabled={recoveringBackup || (!admin && !activeAdvisor)}
                        onClick={() => recoveryInputRef.current?.click()}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10 disabled:opacity-50 cursor-pointer"
                      >
                        <Upload className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {recoveringBackup
                            ? 'Recovering Records...'
                            : 'Recover Data from JSON Backup'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => downloadLeadsCsv(leads)}
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-accent" aria-hidden="true" />
                        <span>Export All Leads ({leads.length} rows CSV)</span>
                      </button>

                      <a
                        href="/api/download-project.zip"
                        download="revinsure-crm-project.zip"
                        className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95"
                      >
                        <Archive className="w-4 h-4" aria-hidden="true" />
                        <span>Download Complete CRM Source (.ZIP)</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            ) : activeTab === 'settings' && user ? (
              <CrmSettingsPanel
                user={user}
                advisorProfile={advisorProfile}
                isAdmin={admin}
                isActiveAdvisor={activeAdvisor}
                settings={workspaceSettings}
                notifStatus={notifStatus}
                emailProviderConfig={emailProviderConfig}
                sendingTestEmail={sendingTestEmail}
                syncingMeta={syncingMeta}
                recoveringBackup={recoveringBackup}
                duplicateGroupCount={duplicateLeadSummary.groups.length}
                duplicateExtraCount={duplicateLeadSummary.extraCount}
                deduplicatingLeads={deduplicatingLeads}
                leadsCount={leads.length}
                onUpdateAdvisorProfileState={setAdvisorProfile}
                onSaveWorkspaceSettings={applyWorkspaceSettings}
                onResetWorkspaceSettings={handleResetWorkspaceSettings}
                onEnableBrowserReminders={handleEnableBrowserReminders}
                onSendTestEmail={handleSendTestEmail}
                onManualSyncMetaLeads={handleManualSyncMetaLeads}
                onDeduplicateAllLeads={handleDeduplicateAllLeads}
                onDownloadFullBackup={handleDownloadFullBackup}
                onExportLeadsCsv={() => downloadLeadsCsv(leads)}
                onTriggerRestoreBackup={() => recoveryInputRef.current?.click()}
                onNavigateTab={(tab) => {
                  if (tab === 'files') {
                    setFilesTargetLeadId(null);
                  }
                  setActiveTab(tab);
                }}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Settings', action, entityName, details)
                }
              />
            ) : activeTab === 'files' && user ? (
              <CrmFilesPanel
                user={user}
                leads={leads}
                advisors={advisors}
                files={crmFiles}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                initialLeadId={filesTargetLeadId}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Documents', action, entityName, details)
                }
              />
            ) : activeTab === 'templates' && user ? (
              <EmailTemplatesLibrary
                templates={emailTemplates}
                leads={leads}
                initialLeadId={templatePreviewLeadId}
                currentUserUid={user.uid}
                currentUserName={
                  user.displayName || user.email?.split('@')[0] || 'Advisor'
                }
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                onSaveTemplate={handleSaveEmailTemplate}
                onDeleteTemplate={handleDeleteEmailTemplate}
                onSeedDefaults={handleSeedDefaultEmailTemplates}
                onSendTemplateEmail={handleSendTemplateEmail}
              />
            ) : activeTab === 'emails' && user ? (
              <EmailAlertsPanel
                notifications={emailNotifications}
                providerConfig={emailProviderConfig}
                loading={loadingEmails}
                sendingTest={sendingTestEmail}
                retryingId={retryingEmailId}
                notifyOnAssigned={notifyOnAssigned}
                notifyOnClosed={notifyOnClosed}
                onToggleNotifyAssigned={(enabled) =>
                  applyWorkspaceSettings({
                    ...workspaceSettings,
                    notifyOnLeadAssigned: enabled,
                  })
                }
                onToggleNotifyClosed={(enabled) =>
                  applyWorkspaceSettings({
                    ...workspaceSettings,
                    notifyOnLeadClosed: enabled,
                  })
                }
                onSendTestEmail={handleSendTestEmail}
                onRefresh={() => refreshEmailLog(user)}
                onRetryNotification={handleRetryEmail}
                onDeleteNotification={handleDeleteEmailNotification}
              />
            ) : activeTab === 'calendar' ? (
              <FollowUpCalendar
                leads={leads}
                todayStr={todayStr}
                onSelectLead={setSelectedLeadId}
                onQuickCompleteFollowUp={handleQuickCompleteFollowUp}
                onOpenWhatsApp={(lead) => {
                  setWaLeadId(lead.id);
                  setActiveTab('whatsapp');
                }}
                onDeleteLead={handleDeleteLead}
              />
            ) : activeTab === 'followups' && user ? (
              <FollowUpReminderAutomationPanel
                user={user}
                leads={leads}
                customers={customers}
                policies={policies}
                payments={payments}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                notifStatus={notifStatus}
                onEnableBrowserReminders={handleEnableBrowserReminders}
                onOpenCalendar={() => setActiveTab('calendar')}
                onOpenPaymentsTab={() => setActiveTab('payments')}
                onOpenPoliciesTab={() => setActiveTab('policies')}
                onSelectLead={setSelectedLeadId}
                onOpenWhatsAppForLead={(lead) => {
                  setWaLeadId(lead.id);
                  const tplKey = suggestTemplateForLead(lead);
                  handleTemplateSelect(lead, tplKey);
                  setActiveTab('whatsapp');
                }}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Follow-ups', action, entityName, details)
                }
              />
            ) : activeTab === 'whatsapp' && user ? (
              <WhatsAppAutomationPanel
                user={user}
                leads={leads}
                customers={customers}
                policies={policies}
                payments={payments}
                advisors={dedupedAdvisors}
                teamInvites={teamInvites}
                externalAlertLogs={waAlertLogs}
                onRefreshAlertLogs={() => refreshWaAlertLogs(user)}
                todayStr={todayStr}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                initialLeadId={waLeadId}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('WhatsApp Automation', action, entityName, details)
                }
              />
            ) : activeTab === 'webinars' && user ? (
              <WebinarsMeetPanel
                user={user}
                leads={leads}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Google Meet Webinars', action, entityName, details)
                }
              />
            ) : activeTab === 'workflows' && user ? (
              <DomainWorkflowAgentPanel
                user={user}
                leads={leads}
                policiesCount={policies.length}
                isAdmin={admin}
                canEdit={admin || activeAdvisor}
                todayStr={todayStr}
                onNavigateTab={setActiveTab}
                onStartAiCallForLead={(lead) => {
                  setAiCallLeadId(lead.id);
                  setActiveTab('ai_call');
                }}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Workflows & Domain AI', action, entityName, details)
                }
              />
            ) : activeTab === 'ai_call' && user ? (
              <AiCallAgentPanel
                user={user}
                leads={leads}
                initialLeadId={aiCallLeadId}
                canEdit={admin || activeAdvisor}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('AI Voice Call Agent', action, entityName, details)
                }
              />
            ) : activeTab === 'ads' && user ? (
              <SalesFunnelMarketingPanel
                user={user}
                leads={leads}
                adStats={{
                  fbCount: adStats.fbCount,
                  igCount: adStats.igCount,
                  webCount: adStats.webCount,
                }}
                syncingMeta={syncingMeta}
                simulatingAdPlatform={simulatingAdPlatform}
                utmBuilderPlatform={utmBuilderPlatform}
                utmBuilderCampaign={utmBuilderCampaign}
                copiedWebhookUrl={copiedWebhookUrl}
                copiedUtmUrl={copiedUtmUrl}
                onChangeUtmPlatform={setUtmBuilderPlatform}
                onChangeUtmCampaign={setUtmBuilderCampaign}
                onManualSyncMetaLeads={handleManualSyncMetaLeads}
                onSimulateAdLead={handleSimulateAdLead}
                onSetCopiedWebhookUrl={setCopiedWebhookUrl}
                onSetCopiedUtmUrl={setCopiedUtmUrl}
                onSelectLead={setSelectedLeadId}
                onNotify={(msg) => {
                  setCrmError('');
                  setCrmNotice(msg);
                }}
                onError={(msg) => setCrmError(msg)}
                onAudit={(action, entityName, details) =>
                  logAudit('Sales Funnel & Ads', action, entityName, details)
                }
              />
            ) : (
              <>
                {/* Search, Source, Advisor & Stage Filter Bar */}
                <div className="bg-card border border-border rounded-lg p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                      <Search
                        className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search leads by name, phone, email, plan, or campaign..."
                        aria-label="Search CRM leads"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-background border border-border rounded-md focus:outline-none focus:border-accent"
                      />
                    </div>

                    <select
                      value={sourceFilter}
                      onChange={(e) =>
                        setSourceFilter(e.target.value as 'all' | LeadSource)
                      }
                      aria-label="Filter by lead source"
                      className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
                    >
                      <option value="all">All Channels</option>
                      <option value="Facebook Ads">Facebook Ads</option>
                      <option value="Instagram Ads">Instagram Ads</option>
                      <option value="Website Form">Website Form</option>
                      <option value="Google Forms">Google Forms</option>
                      <option value="Referral">Referral</option>
                      <option value="Hero Estimator">Hero Estimator</option>
                      <option value="Plan Explorer">Plan Explorer</option>
                      <option value="Calculator">Calculator</option>
                      <option value="WhatsApp AI">WhatsApp AI</option>
                      <option value="Manual Entry">Manual Entry</option>
                    </select>

                    {dedupedAdvisors.length > 1 && (
                      <select
                        value={assigneeFilter}
                        onChange={(e) => setAssigneeFilter(e.target.value)}
                        aria-label="Filter by assigned advisor or staff"
                        className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
                      >
                        <option value="all">All Team &amp; Staff</option>
                        {dedupedAdvisors.map((adv) => (
                          <option key={adv.uid} value={adv.uid}>
                            {adv.displayName}
                          </option>
                        ))}
                      </select>
                    )}

                    <select
                      value={tagFilter}
                      onChange={(e) => setTagFilter(e.target.value)}
                      aria-label="Filter by custom tag"
                      className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
                    >
                      <option value="all">All Tags</option>
                      <option value="untagged">Untagged Leads</option>
                      {leadTags.map((tag) => (
                        <option key={tag.id} value={tag.id}>
                          {tag.name} ({tagUsageCounts[tag.id] || 0})
                        </option>
                      ))}
                    </select>

                    <select
                      value={priorityFilter}
                      onChange={(e) =>
                        setPriorityFilter(
                          e.target.value as 'all' | LeadPriority
                        )
                      }
                      aria-label="Filter by lead priority"
                      className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
                    >
                      <option value="all">
                        All Priorities ({priorityCounts.all})
                      </option>
                      <option value="high">
                        High Priority ({priorityCounts.high})
                      </option>
                      <option value="medium">
                        Medium Priority ({priorityCounts.medium})
                      </option>
                      <option value="low">
                        Low Priority ({priorityCounts.low})
                      </option>
                    </select>

                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(
                          e.target.value as
                            | 'updated'
                            | 'score_desc'
                            | 'score_asc'
                            | 'followup'
                            | 'priority_desc'
                        )
                      }
                      aria-label="Sort leads"
                      className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
                    >
                      <option value="priority_desc">
                        Sort: Priority (High → Low)
                      </option>
                      <option value="score_desc">Sort: Highest Score</option>
                      <option value="score_asc">Sort: Lowest Score</option>
                      <option value="followup">Sort: Next Follow-Up</option>
                      <option value="updated">Sort: Recently Updated</option>
                    </select>

                    <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background cursor-pointer whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={nriOnly}
                        onChange={(e) => setNriOnly(e.target.checked)}
                        className="rounded accent-primary w-4 h-4"
                      />
                      <span>NRI Prospects Only</span>
                    </label>
                  </div>

                  {/* Priority Focus Triage Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/70">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground mr-1">
                        <Flag className="w-3 h-3 text-danger" aria-hidden="true" />
                        <span>Priority Focus:</span>
                      </span>
                      {(
                        [
                          {
                            key: 'all',
                            label: 'All',
                            count: priorityCounts.all,
                            activeClass:
                              'bg-navy text-navy-foreground border-navy',
                            idleClass:
                              'bg-background text-muted-foreground border-border hover:text-foreground',
                          },
                          {
                            key: 'high',
                            label: 'High (Urgent)',
                            count: priorityCounts.high,
                            activeClass:
                              'bg-danger text-white border-danger',
                            idleClass:
                              'bg-danger/5 text-danger border-danger/30 hover:bg-danger/10',
                          },
                          {
                            key: 'medium',
                            label: 'Medium',
                            count: priorityCounts.medium,
                            activeClass:
                              'bg-warning text-white border-warning',
                            idleClass:
                              'bg-warning/5 text-warning border-warning/30 hover:bg-warning/10',
                          },
                          {
                            key: 'low',
                            label: 'Low',
                            count: priorityCounts.low,
                            activeClass:
                              'bg-slate-700 text-white border-slate-700',
                            idleClass:
                              'bg-muted text-muted-foreground border-border hover:text-foreground',
                          },
                        ] as const
                      ).map((opt) => {
                        const isSelected = priorityFilter === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() =>
                              setPriorityFilter(
                                isSelected && opt.key !== 'all' ? 'all' : opt.key
                              )
                            }
                            aria-pressed={isSelected}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold rounded border cursor-pointer transition-colors ${
                              isSelected ? opt.activeClass : opt.idleClass
                            }`}
                          >
                            <span>{opt.label}</span>
                            <span className="tabular-nums opacity-85">
                              ({opt.count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {priorityCounts.activeHigh > 0 && (
                      <div className="text-[11px] font-semibold text-danger tabular-nums">
                        {priorityCounts.activeHigh} active high-priority prospect
                        {priorityCounts.activeHigh === 1 ? '' : 's'} needing
                        focus
                      </div>
                    )}
                  </div>

                  {/* Custom Color-Coded Tag Quick Filter Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border/70">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                        Tags:
                      </span>
                      <button
                        type="button"
                        onClick={() => setTagFilter('all')}
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer transition-colors ${
                          tagFilter === 'all'
                            ? 'bg-navy text-navy-foreground border-navy'
                            : 'bg-background text-muted-foreground border-border hover:text-foreground'
                        }`}
                      >
                        All
                      </button>
                      {leadTags.map((tag) => {
                        const style = getTagColorStyle(tag.color);
                        const active = tagFilter === tag.id;
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            onClick={() =>
                              setTagFilter(active ? 'all' : tag.id)
                            }
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-semibold rounded border cursor-pointer transition-colors ${
                              active
                                ? `${style.surfaceClass} ${style.borderClass} ${style.textClass} ring-1 ring-accent`
                                : 'bg-background border-border text-foreground hover:border-accent'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-[2px] ${style.swatchClass}`}
                              aria-hidden="true"
                            />
                            <span>{tag.name}</span>
                            <span className="text-muted-foreground tabular-nums">
                              {tagUsageCounts[tag.id] || 0}
                            </span>
                          </button>
                        );
                      })}
                      {leadTags.length === 0 && (
                        <span className="text-[11px] text-muted-foreground">
                          No tags created yet
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIsTagManagerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent hover:text-accent cursor-pointer whitespace-nowrap"
                    >
                      <Tag className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                      <span>Manage Tags ({leadTags.length})</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {pipelineView === 'table' ? (
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStageFilter('all')}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                            stageFilter === 'all'
                              ? 'bg-navy text-navy-foreground'
                              : 'bg-muted text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          All Stages
                        </button>
                        {STAGE_OPTIONS.map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setStageFilter(st)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                              stageFilter === st
                                ? 'bg-navy text-navy-foreground'
                                : 'bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {STAGE_LABELS[st]}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Kanban Board stages: <strong className="text-foreground">New</strong> ·{' '}
                        <strong className="text-foreground">Contacted</strong> ·{' '}
                        <strong className="text-foreground">KYC &amp; Medical</strong> ·{' '}
                        <strong className="text-foreground">Negotiation</strong> ·{' '}
                        <strong className="text-foreground">Closed</strong>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <div
                        role="group"
                        aria-label="Pipeline view switcher"
                        className="inline-flex rounded-md bg-muted border border-border p-0.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPipelineView('kanban');
                            setStageFilter('all');
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                            pipelineView === 'kanban'
                              ? 'bg-navy text-navy-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <Kanban className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kanban Board</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPipelineView('table')}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                            pipelineView === 'table'
                              ? 'bg-navy text-navy-foreground'
                              : 'text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <LayoutList className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Table</span>
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setFilesTargetLeadId(null);
                          setActiveTab('files');
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent hover:text-accent cursor-pointer transition-colors whitespace-nowrap"
                      >
                        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Add CRM File</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleExportCsv}
                        disabled={
                          (pipelineView === 'kanban'
                            ? boardLeads
                            : filteredLeads
                          ).length === 0
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent hover:text-accent cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span className="tabular-nums">
                          Export CSV (
                          {pipelineView === 'kanban'
                            ? boardLeads.length
                            : filteredLeads.length}
                          )
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowLeadsAnalytics((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          showLeadsAnalytics
                            ? 'border-accent text-accent bg-accent/5'
                            : 'border-border text-muted-foreground bg-background hover:text-foreground'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {showLeadsAnalytics ? 'Hide Lead Charts' : 'Show Lead Charts'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowPipelineFunnel((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                          showPipelineFunnel
                            ? 'border-accent text-accent bg-accent/5'
                            : 'border-border text-muted-foreground bg-background hover:text-foreground'
                        }`}
                      >
                        <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {showPipelineFunnel ? 'Hide Funnel' : 'Show Funnel'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {showLeadsAnalytics && (
                  <IncomingLeadsCharts
                    leads={leads}
                    products={products}
                    todayStr={todayStr}
                  />
                )}

                {showPipelineFunnel && (
                  <AdsFunnelChart
                    leads={leads}
                    onSimulateAdLead={handleSimulateAdLead}
                    simulatingPlatform={simulatingAdPlatform}
                  />
                )}

                {duplicateLeadSummary.groups.length > 0 && (
                  <div className="bg-warning/10 border border-warning/40 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="font-bold text-foreground">
                        {duplicateLeadSummary.extraCount} Duplicate Lead(s) Detected Across{' '}
                        {duplicateLeadSummary.groups.length} Prospect(s)
                      </div>
                      <p className="text-muted-foreground">
                        Same mobile number or email found in multiple cards (
                        {duplicateLeadSummary.groups
                          .slice(0, 3)
                          .map((g) => `${g.keeper.fullName} ×${g.duplicates.length + 1}`)
                          .join(', ')}
                        {duplicateLeadSummary.groups.length > 3 ? ', ...' : ''}). Merge &amp;
                        remove extra copies while keeping the highest-stage lead.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setDuplicatesOnly((prev) => !prev)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md border cursor-pointer ${
                          duplicatesOnly
                            ? 'bg-navy text-navy-foreground border-navy'
                            : 'bg-card text-foreground border-border hover:border-accent'
                        }`}
                      >
                        {duplicatesOnly ? 'Show All Leads' : 'View Duplicates Only'}
                      </button>
                      <button
                        type="button"
                        disabled={deduplicatingLeads}
                        onClick={() => void handleDeduplicateAllLeads()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {deduplicatingLeads
                            ? 'Cleaning Duplicates...'
                            : `Merge & Remove ${duplicateLeadSummary.extraCount} Duplicate(s)`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Lead Pipeline: Kanban Board or High-Density Table */}
                {loadingLeads ? (
                  <div className="bg-card border border-border rounded-lg p-6 space-y-3">
                    <div className="h-10 bg-muted rounded" />
                    <div className="h-10 bg-muted rounded" />
                    <div className="h-10 bg-muted rounded" />
                  </div>
                ) : (pipelineView === 'kanban' ? boardLeads : filteredLeads)
                    .length === 0 ? (
                  <div className="bg-card border border-border rounded-lg p-8 sm:p-10 text-center space-y-3">
                    <h3 className="font-heading text-lg text-foreground">
                      {leads.length === 0
                        ? 'No Leads in Your CRM Pipeline Yet'
                        : 'No Leads Match Current Filters'}
                    </h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      {leads.length === 0
                        ? 'Add your first Tata AIA prospect manually, capture quotes from the public calculator, or load sample leads to test the pipeline.'
                        : 'Try clearing your search text or filter to view all leads.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setIsAddOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add First Lead</span>
                      </button>
                      {leads.length === 0 && (
                        <button
                          type="button"
                          disabled={seedingSamples}
                          onClick={() => void handleSeedSamples()}
                          className="px-4 py-2 text-xs sm:text-sm font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer disabled:opacity-50"
                        >
                          {seedingSamples
                            ? 'Adding Sample Leads...'
                            : 'Load 3 Sample Leads'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : pipelineView === 'kanban' ? (
                  <LeadKanbanBoard
                    leads={boardLeads}
                    leadScores={leadScoresById}
                    leadTagsById={leadTagsById}
                    selectedLeadId={selectedLeadId}
                    todayStr={todayStr}
                    isAdmin={admin}
                    movingLeadId={movingLeadId}
                    updatingPriorityLeadId={updatingPriorityLeadId}
                    onSelectLead={setSelectedLeadId}
                    onFilterByTag={(tagId) =>
                      setTagFilter((prev) => (prev === tagId ? 'all' : tagId))
                    }
                    onMoveLeadStage={handleMoveLeadStage}
                    onUpdateLeadPriority={handleUpdateLeadPriority}
                    onQuickCompleteFollowUp={handleQuickCompleteFollowUp}
                    onOpenWhatsApp={(lead) => {
                      setWaLeadId(lead.id);
                      setActiveTab('whatsapp');
                    }}
                    onOpenAddLead={() => setIsAddOpen(true)}
                    onDeleteLead={handleDeleteLead}
                  />
                ) : (
                  <div className="bg-card border border-border rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-sm">
                        <thead>
                          <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                            <th className="py-3 px-4">Prospect</th>
                            <th className="py-3 px-4">Priority</th>
                            <th className="py-3 px-4">Plan &amp; Advisor</th>
                            <th className="py-3 px-4 text-right">Cover</th>
                            <th className="py-3 px-4 text-right">Premium/Mo</th>
                            <th className="py-3 px-4">Stage</th>
                            <th className="py-3 px-4">Tags</th>
                            <th className="py-3 px-4">Lead Score (1-100)</th>
                            <th className="py-3 px-4">Follow-Up &amp; WA</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-xs sm:text-sm">
                          {filteredLeads.map((lead) => {
                            const scoreResult = leadScoresById[lead.id];
                            const scoreValue = scoreResult?.score ?? 1;
                            const scoreToneText =
                              scoreResult?.tier === 'hot'
                                ? 'text-success'
                                : scoreResult?.tier === 'warm'
                                  ? 'text-accent'
                                  : 'text-muted-foreground';
                            const scoreToneBar =
                              scoreResult?.tier === 'hot'
                                ? 'bg-success'
                                : scoreResult?.tier === 'warm'
                                  ? 'bg-accent'
                                  : 'bg-muted-foreground';
                            const assignedTags = (lead.tagIds || [])
                              .map((id) => leadTagsById[id])
                              .filter((t): t is LeadTagRecord => Boolean(t));
                            const isTagPickerOpen = quickTagLeadId === lead.id;
                            const leadPriority: LeadPriority =
                              lead.priority || 'medium';
                            const isClosedLead =
                              lead.stage === 'issued' || lead.stage === 'lost';
                            const canEditPriority = admin || !isClosedLead;
                            const prioritySelectClass =
                              leadPriority === 'high'
                                ? 'bg-danger/10 text-danger border-danger/35'
                                : leadPriority === 'medium'
                                  ? 'bg-warning/10 text-warning border-warning/35'
                                  : 'bg-muted text-muted-foreground border-border';

                            return (
                              <tr
                                key={lead.id}
                                onClick={() => setSelectedLeadId(lead.id)}
                                className={`cursor-pointer transition-colors ${
                                  leadPriority === 'high' && !isClosedLead
                                    ? 'border-l-4 border-l-danger'
                                    : ''
                                } ${
                                  selectedLeadId === lead.id
                                    ? 'bg-accent/5'
                                    : 'hover:bg-muted/50'
                                }`}
                              >
                                <td className="py-3 px-4">
                                  <div className="font-semibold text-foreground">
                                    {lead.fullName}
                                    {lead.isNri && (
                                      <span className="text-xs font-semibold text-accent ml-1.5">
                                        · NRI
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-muted-foreground tabular-nums">
                                    {lead.phone} · Age {lead.age}
                                  </div>
                                </td>
                                <td
                                  className="py-3 px-4 whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {canEditPriority ? (
                                    <select
                                      value={leadPriority}
                                      disabled={
                                        updatingPriorityLeadId === lead.id
                                      }
                                      aria-label={`Priority for ${lead.fullName}`}
                                      onChange={(e) => {
                                        const next =
                                          e.target.value as LeadPriority;
                                        if (next !== leadPriority) {
                                          void handleUpdateLeadPriority(
                                            lead,
                                            next
                                          );
                                        }
                                      }}
                                      className={`px-2 py-1 text-xs font-bold rounded border cursor-pointer disabled:opacity-60 ${prioritySelectClass}`}
                                    >
                                      <option value="high">High</option>
                                      <option value="medium">Medium</option>
                                      <option value="low">Low</option>
                                    </select>
                                  ) : (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-bold rounded border capitalize ${prioritySelectClass}`}
                                    >
                                      <Flag
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                      <span>{leadPriority}</span>
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-medium text-foreground">
                                    {lead.planName}
                                  </div>
                                  <div className="text-xs text-muted-foreground">
                                    {lead.source}
                                    {lead.campaignName
                                      ? ` (${lead.campaignName})`
                                      : ''}{' '}
                                    · {lead.assignedToName}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-right font-semibold text-foreground tabular-nums whitespace-nowrap">
                                  ₹{lead.coverCrore} Cr
                                </td>
                                <td className="py-3 px-4 text-right font-semibold text-primary tabular-nums whitespace-nowrap">
                                  ₹{lead.estimatedMonthly.toLocaleString('en-IN')}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`font-semibold text-xs ${
                                      lead.stage === 'issued'
                                        ? 'text-success'
                                        : lead.stage === 'lost'
                                          ? 'text-muted-foreground'
                                          : 'text-accent'
                                    }`}
                                  >
                                    {STAGE_LABELS[lead.stage]}
                                  </span>
                                </td>
                                <td
                                  className="py-3 px-4 relative"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex flex-wrap items-center gap-1 max-w-[210px]">
                                    {assignedTags.map((tag) => {
                                      const style = getTagColorStyle(tag.color);
                                      return (
                                        <button
                                          key={tag.id}
                                          type="button"
                                          onClick={() =>
                                            setTagFilter((prev) =>
                                              prev === tag.id ? 'all' : tag.id
                                            )
                                          }
                                          title={`Filter by ${tag.name}`}
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold rounded border cursor-pointer hover:opacity-85 ${style.surfaceClass} ${style.borderClass} ${style.textClass}`}
                                        >
                                          <span
                                            className={`w-1.5 h-1.5 rounded-[2px] ${style.swatchClass}`}
                                            aria-hidden="true"
                                          />
                                          <span className="truncate max-w-[96px]">
                                            {tag.name}
                                          </span>
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setQuickTagLeadId((prev) =>
                                          prev === lead.id ? null : lead.id
                                        )
                                      }
                                      aria-label={`Assign tags to ${lead.fullName}`}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 text-[11px] font-semibold rounded border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-accent cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" aria-hidden="true" />
                                      <span>{assignedTags.length === 0 ? 'Tag' : ''}</span>
                                    </button>
                                  </div>

                                  {isTagPickerOpen && (
                                    <div className="mt-1.5 p-2 bg-card border border-border rounded-md shadow-lg space-y-1.5 min-w-[190px] z-20 relative">
                                      <div className="flex items-center justify-between text-[11px] font-semibold text-foreground">
                                        <span>Assign Tags</span>
                                        <button
                                          type="button"
                                          onClick={() => setQuickTagLeadId(null)}
                                          className="text-muted-foreground hover:text-foreground cursor-pointer"
                                          aria-label="Close quick tag menu"
                                        >
                                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                      </div>
                                      {leadTags.length === 0 ? (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setQuickTagLeadId(null);
                                            setIsTagManagerOpen(true);
                                          }}
                                          className="w-full text-left text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                                        >
                                          Create your first tag →
                                        </button>
                                      ) : (
                                        <div className="flex flex-wrap gap-1">
                                          {leadTags.map((tag) => {
                                            const style = getTagColorStyle(tag.color);
                                            const checked = (
                                              lead.tagIds || []
                                            ).includes(tag.id);
                                            return (
                                              <button
                                                key={tag.id}
                                                type="button"
                                                disabled={updatingLeadTagsId === lead.id}
                                                onClick={() =>
                                                  void handleToggleLeadTag(lead, tag.id)
                                                }
                                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold rounded border cursor-pointer disabled:opacity-50 ${
                                                  checked
                                                    ? `${style.surfaceClass} ${style.borderClass} ${style.textClass} ring-1 ring-accent`
                                                    : 'bg-background border-border text-muted-foreground hover:text-foreground'
                                                }`}
                                              >
                                                <span
                                                  className={`w-1.5 h-1.5 rounded-[2px] ${style.swatchClass}`}
                                                  aria-hidden="true"
                                                />
                                                <span>{tag.name}</span>
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="w-36 space-y-1">
                                    <div className="flex items-baseline justify-between gap-2 tabular-nums">
                                      <span className={`font-bold text-xs ${scoreToneText}`}>
                                        {scoreValue}/100
                                      </span>
                                      <span className="text-[11px] font-medium text-muted-foreground">
                                        {scoreResult?.tierLabel || 'Early Stage'}
                                      </span>
                                    </div>
                                    <div className="w-full h-1.5 bg-muted rounded-sm overflow-hidden">
                                      <div
                                        className={`h-full ${scoreToneBar}`}
                                        style={{ width: `${scoreValue}%` }}
                                      />
                                    </div>
                                    {scoreResult && (
                                      <div className="text-[10px] text-muted-foreground tabular-nums">
                                        Stg {scoreResult.breakdown.stage} · Act{' '}
                                        {scoreResult.breakdown.activityFrequency} · Plan{' '}
                                        {scoreResult.breakdown.planInteraction}
                                      </div>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-xs tabular-nums whitespace-nowrap">
                                  <div
                                    className={
                                      lead.nextFollowUp &&
                                      lead.nextFollowUp < todayStr &&
                                      lead.stage !== 'issued' &&
                                      lead.stage !== 'lost'
                                        ? 'text-danger font-semibold'
                                        : 'text-foreground'
                                    }
                                  >
                                    {getFollowUpStatusLabel(lead)}
                                  </div>
                                  <div className="text-muted-foreground">
                                    {lead.reminderEnabled
                                      ? `Reminder ${formatIstTimeDisplay(
                                          lead.reminderTime ||
                                            getIstTimeInput(lead.createdAt)
                                        )} · `
                                      : ''}
                                    WA:{' '}
                                    {
                                      WHATSAPP_AUTO_LABELS[
                                        lead.whatsappAutoStatus || 'idle'
                                      ]
                                    }
                                  </div>
                                </td>
                                <td
                                  className="py-3 px-4 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="inline-flex items-center justify-end gap-1.5">
                                    <a
                                      href={`tel:${(lead.phone || '').replace(/[^\d+]/g, '')}`}
                                      title={`Call ${lead.fullName} (${lead.phone})`}
                                      aria-label={`Call ${lead.fullName}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap shrink-0"
                                    >
                                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Call</span>
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setWaLeadId(lead.id);
                                        setActiveTab('whatsapp');
                                      }}
                                      title={`WhatsApp ${lead.fullName}`}
                                      aria-label={`WhatsApp ${lead.fullName}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded bg-whatsapp text-whatsapp-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>WhatsApp</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteLead(lead.id)}
                                      aria-label={`Delete lead ${lead.fullName}`}
                                      title={`Delete ${lead.fullName}`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded border border-danger/35 text-danger hover:bg-danger/5 cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Delete</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      )}

      {/* Lead Inspector Drawer */}
      {selectedLead && user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Lead details for ${selectedLead.fullName}`}
          className="fixed inset-0 z-50 flex justify-end bg-navy/50"
        >
          <div className="w-full max-w-xl bg-card border-l border-border h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
              <div className="min-w-0 flex-1">
                <div className="text-xs text-muted-foreground">
                  {selectedLead.source}
                  {selectedLead.campaignName
                    ? ` · ${selectedLead.campaignName}`
                    : ''}{' '}
                  · Added {formatTimestamp(selectedLead.createdAt)}
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5">
                  <h2 className="font-heading text-xl text-foreground">
                    {selectedLead.fullName}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded border capitalize ${
                      (selectedLead.priority || 'medium') === 'high'
                        ? 'bg-danger/10 text-danger border-danger/35'
                        : (selectedLead.priority || 'medium') === 'medium'
                          ? 'bg-warning/10 text-warning border-warning/35'
                          : 'bg-muted text-muted-foreground border-border'
                    }`}
                  >
                    <Flag className="w-3 h-3" aria-hidden="true" />
                    <span>{selectedLead.priority || 'medium'} Priority</span>
                  </span>
                </div>
                <div className="text-xs text-muted-foreground mt-1 tabular-nums">
                  {selectedLead.phone} · {selectedLead.email} · Age{' '}
                  {selectedLead.age} {selectedLead.isNri ? '· NRI' : ''}
                </div>
                {(admin ||
                  (selectedLead.stage !== 'issued' &&
                    selectedLead.stage !== 'lost')) && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground mr-1">
                      Set Priority:
                    </span>
                    {(['high', 'medium', 'low'] as const).map((level) => {
                      const active =
                        (selectedLead.priority || 'medium') === level;
                      const levelClass =
                        level === 'high'
                          ? active
                            ? 'bg-danger text-white border-danger'
                            : 'bg-danger/5 text-danger border-danger/30 hover:bg-danger/10'
                          : level === 'medium'
                            ? active
                              ? 'bg-warning text-white border-warning'
                              : 'bg-warning/5 text-warning border-warning/30 hover:bg-warning/10'
                            : active
                              ? 'bg-slate-700 text-white border-slate-700'
                              : 'bg-muted text-muted-foreground border-border hover:text-foreground';
                      return (
                        <button
                          key={level}
                          type="button"
                          disabled={updatingPriorityLeadId === selectedLead.id}
                          onClick={() =>
                            void handleUpdateLeadPriority(selectedLead, level)
                          }
                          aria-pressed={active}
                          className={`px-2.5 py-0.5 text-[11px] font-bold rounded border capitalize cursor-pointer disabled:opacity-50 transition-colors ${levelClass}`}
                        >
                          {level}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedLeadId(null)}
                aria-label="Close lead inspector"
                className="w-9 h-9 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Plan Snapshot + Quick Done +3d */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-muted border border-border rounded-lg p-4">
              <div className="text-xs">
                <div className="font-bold text-foreground">
                  {selectedLead.planName}
                </div>
                <div className="text-muted-foreground tabular-nums mt-0.5">
                  Cover: ₹{selectedLead.coverCrore} Cr · Est. ₹
                  {selectedLead.estimatedMonthly.toLocaleString('en-IN')}/mo
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`tel:${(selectedLead.phone || '').replace(/[^\d+]/g, '')}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Call Now</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setAiCallLeadId(selectedLead.id);
                    setSelectedLeadId(null);
                    setActiveTab('ai_call');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>AI Call</span>
                </button>
                <a
                  href={buildWhatsAppHref(
                    selectedLead.whatsappNumber || selectedLead.phone,
                    `Hello ${selectedLead.fullName}, regarding your ${selectedLead.planName} (₹${selectedLead.coverCrore} Cr) quote on REVINSURE.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 whitespace-nowrap"
                >
                  <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setFilesTargetLeadId(selectedLead.id);
                    setSelectedLeadId(null);
                    setActiveTab('files');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  <span>Add CRM File</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTemplatePreviewLeadId(selectedLead.id);
                    setSelectedLeadId(null);
                    setActiveTab('templates');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                  <span>Use Email Template</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleQuickCompleteFollowUp(selectedLead, 3)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
                >
                  Mark Follow-Up Done (+3d)
                </button>
              </div>
            </div>

            {/* Lead Score Breakdown */}
            {leadScoresById[selectedLead.id] && (() => {
              const s = leadScoresById[selectedLead.id];
              const toneText =
                s.tier === 'hot'
                  ? 'text-success'
                  : s.tier === 'warm'
                    ? 'text-accent'
                    : 'text-muted-foreground';
              const toneBar =
                s.tier === 'hot'
                  ? 'bg-success'
                  : s.tier === 'warm'
                    ? 'bg-accent'
                    : 'bg-muted-foreground';

              return (
                <div className="bg-background border border-border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-foreground">
                        Weighted Lead Score
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Stage (40) · Activity Frequency (35) · Plan Interaction (25)
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className={`text-lg font-bold leading-none ${toneText}`}>
                        {s.score}/100
                      </div>
                      <div className="text-[11px] font-medium text-muted-foreground mt-0.5">
                        {s.tierLabel}
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-2 bg-muted rounded-sm overflow-hidden">
                    <div
                      className={`h-full ${toneBar}`}
                      style={{ width: `${s.score}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                    <div className="bg-muted/60 rounded px-2.5 py-1.5">
                      <div className="text-[11px] text-muted-foreground">Stage</div>
                      <div className="font-semibold text-foreground">
                        {s.breakdown.stage} / 40
                      </div>
                    </div>
                    <div className="bg-muted/60 rounded px-2.5 py-1.5">
                      <div className="text-[11px] text-muted-foreground">Activity Freq.</div>
                      <div className="font-semibold text-foreground">
                        {s.breakdown.activityFrequency} / 35
                      </div>
                    </div>
                    <div className="bg-muted/60 rounded px-2.5 py-1.5">
                      <div className="text-[11px] text-muted-foreground">Plan Interaction</div>
                      <div className="font-semibold text-foreground">
                        {s.breakdown.planInteraction} / 25
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Signals: {s.reasons.join(' · ')}
                  </div>
                </div>
              );
            })()}

            {/* Custom Color-Coded Tags Assignment */}
            <div className="bg-background border border-border rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Color-Coded Lead Tags
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Click to assign or remove categories (max 10 tags per lead)
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowInlineTagForm((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded border border-border bg-card text-foreground hover:border-accent cursor-pointer"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>New Tag</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsTagManagerOpen(true)}
                    className="text-[11px] font-semibold text-accent hover:underline cursor-pointer"
                  >
                    Manage All
                  </button>
                </div>
              </div>

              {showInlineTagForm && (
                <form
                  onSubmit={(e) =>
                    void handleInlineCreateAndAssignTag(e, selectedLead)
                  }
                  className="bg-card border border-border rounded-md p-3 space-y-2.5"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={32}
                      value={inlineTagName}
                      onChange={(e) => setInlineTagName(e.target.value)}
                      placeholder="New tag name (e.g. NRI Priority)..."
                      aria-label="New inline tag name"
                      className="flex-1 px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={savingInlineTag || !inlineTagName.trim()}
                      className="px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {savingInlineTag ? 'Saving...' : 'Create & Assign'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TAG_COLOR_PALETTE.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setInlineTagColor(c.key)}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
                          inlineTagColor === c.key
                            ? `${c.surfaceClass} ${c.borderClass} ${c.textClass} ring-1 ring-accent`
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-[2px] ${c.swatchClass}`}
                          aria-hidden="true"
                        />
                        <span>{c.label}</span>
                      </button>
                    ))}
                  </div>
                </form>
              )}

              {leadTags.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No custom tags yet. Click <strong>New Tag</strong> above to
                  create your first color-coded label.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {leadTags.map((tag) => {
                    const style = getTagColorStyle(tag.color);
                    const assigned = (selectedLead.tagIds || []).includes(
                      tag.id
                    );
                    const disabled =
                      updatingLeadTagsId === selectedLead.id ||
                      !canModifyLeadTags(selectedLead);
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          void handleToggleLeadTag(selectedLead, tag.id)
                        }
                        aria-pressed={assigned}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded border cursor-pointer transition-colors disabled:opacity-50 ${
                          assigned
                            ? `${style.surfaceClass} ${style.borderClass} ${style.textClass} ring-1 ring-accent`
                            : 'bg-card border-border text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        <span
                          className={`w-2 h-2 rounded-[2px] ${style.swatchClass}`}
                          aria-hidden="true"
                        />
                        <span>{tag.name}</span>
                        {assigned && (
                          <CheckCircle2
                            className="w-3 h-3 shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Contact, Plan, Stage, Follow-Up, Reminder & Notes Update Form */}
            <form onSubmit={handleSaveLeadUpdate} className="space-y-4">
              <div className="bg-background border border-border rounded-lg p-3.5 space-y-3">
                <div className="text-xs font-semibold text-foreground">
                  Edit Lead Contact &amp; Plan Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-card border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Email
                    </label>
                    <input
                      type="email"
                      required
                      value={editEmail}
                      onChange={(e) => setEditEmail(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-card border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Phone
                    </label>
                    <input
                      type="tel"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-card border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      WhatsApp Number
                    </label>
                    <input
                      type="tel"
                      value={editWhatsapp}
                      onChange={(e) => setEditWhatsapp(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-card border border-border rounded-md tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Insurance Plan
                    </label>
                    <input
                      type="text"
                      value={editPlanName}
                      onChange={(e) => setEditPlanName(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-card border border-border rounded-md"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        Age
                      </label>
                      <input
                        type="number"
                        min={18}
                        max={85}
                        value={editAge}
                        onChange={(e) => setEditAge(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-card border border-border rounded-md tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        Cr
                      </label>
                      <input
                        type="number"
                        step="any"
                        min={0.1}
                        max={100}
                        value={editCover}
                        onChange={(e) => setEditCover(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-card border border-border rounded-md tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                        ₹/mo
                      </label>
                      <input
                        type="number"
                        min={100}
                        value={editMonthly}
                        onChange={(e) => setEditMonthly(e.target.value)}
                        className="w-full px-2 py-1.5 text-xs bg-card border border-border rounded-md tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lead-stage"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Pipeline Stage
                  </label>
                  <select
                    id="lead-stage"
                    value={editStage}
                    onChange={(e) => setEditStage(e.target.value as LeadStage)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {STAGE_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {STAGE_LABELS[st]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lead-status-label"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Lead Status (7-Stage)
                  </label>
                  <select
                    id="lead-status-label"
                    value={editLeadStatus}
                    onChange={(e) =>
                      setEditLeadStatus(e.target.value as LeadStatusLabel)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {LEAD_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lead-source-edit"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Lead Source
                  </label>
                  <select
                    id="lead-source-edit"
                    value={editSource}
                    onChange={(e) => setEditSource(e.target.value as LeadSource)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {LEAD_SOURCE_OPTIONS.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lead-cadence-edit"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Follow-Up Cadence
                  </label>
                  <select
                    id="lead-cadence-edit"
                    value={editCadence}
                    onChange={(e) =>
                      setEditCadence(e.target.value as FollowUpCadence)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {CADENCE_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lead-priority"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Priority
                  </label>
                  <select
                    id="lead-priority"
                    value={editPriority}
                    onChange={(e) =>
                      setEditPriority(e.target.value as LeadPriority)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="lead-referred-edit"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Referred By (Optional)
                  </label>
                  <input
                    id="lead-referred-edit"
                    type="text"
                    value={editReferredBy}
                    onChange={(e) => setEditReferredBy(e.target.value)}
                    placeholder="Referrer name"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              {/* Follow-Up & Next Follow-Up */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="lead-last-followup"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Last Follow-Up Date
                  </label>
                  <input
                    id="lead-last-followup"
                    type="date"
                    value={editLastFollowUp}
                    onChange={(e) => setEditLastFollowUp(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="lead-followup"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Next Follow-Up Date
                  </label>
                  <input
                    id="lead-followup"
                    type="date"
                    value={editFollowUp}
                    onChange={(e) => setEditFollowUp(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                  <div className="flex gap-1.5 mt-1.5">
                    {[
                      { label: 'Today', days: 0 },
                      { label: '+1d', days: 1 },
                      { label: '+3d', days: 3 },
                      { label: '+5d', days: 5 },
                      { label: '+7d', days: 7 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          setEditFollowUp(addDaysToDateInput(preset.days))
                        }
                        className="px-2 py-0.5 text-xs rounded border border-border bg-background hover:border-accent text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Reminder & WhatsApp Compliance Settings */}
              <div className="bg-background border border-border rounded-lg p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editReminderEnabled}
                      onChange={(e) =>
                        setEditReminderEnabled(e.target.checked)
                      }
                      className="rounded accent-primary w-4 h-4"
                    />
                    <span>Enable Follow-Up Reminder</span>
                  </label>

                  {editReminderEnabled && (
                    <input
                      type="time"
                      value={editReminderTime}
                      onChange={(e) => setEditReminderTime(e.target.value)}
                      aria-label="Reminder time"
                      className="px-2.5 py-1 text-xs bg-card border border-border rounded-md tabular-nums"
                    />
                  )}
                </div>

                {editReminderEnabled && (
                  <input
                    type="text"
                    maxLength={200}
                    value={editReminderNote}
                    onChange={(e) => setEditReminderNote(e.target.value)}
                    placeholder="Reminder note (e.g. Call after 5 PM GST check)..."
                    aria-label="Reminder note"
                    className="w-full px-3 py-1.5 text-xs bg-card border border-border rounded-md"
                  />
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editWaConsent}
                      onChange={(e) => setEditWaConsent(e.target.checked)}
                      className="rounded accent-primary w-4 h-4"
                    />
                    <span>WhatsApp Opt-In Consent</span>
                  </label>

                  <select
                    value={editReplyStatus}
                    onChange={(e) =>
                      setEditReplyStatus(e.target.value as CustomerReplyStatus)
                    }
                    aria-label="Customer reply status"
                    className="px-2.5 py-1 text-xs bg-card border border-border rounded-md"
                  >
                    <option value="awaiting">Reply: Awaiting</option>
                    <option value="replied">Reply: Replied</option>
                    <option value="opted_out">Reply: Opted Out</option>
                  </select>
                </div>
              </div>

              {admin && dedupedAdvisors.length > 0 && (
                <div>
                  <label
                    htmlFor="lead-assignee"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Assigned Staff / Advisor
                  </label>
                  <select
                    id="lead-assignee"
                    value={editAssigneeUid}
                    onChange={(e) => setEditAssigneeUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {dedupedAdvisors.map((adv) => (
                      <option key={adv.uid} value={adv.uid}>
                        {adv.displayName} ({adv.role})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="lead-notes"
                  className="block text-xs font-semibold text-foreground mb-1"
                >
                  Advisor Notes
                </label>
                <textarea
                  id="lead-notes"
                  rows={2}
                  maxLength={500}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Underwriting requirements, NRE GST check, preferred callback window..."
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                {admin ||
                (activeAdvisor &&
                  (selectedLead.assignedToUid === user?.uid ||
                    selectedLead.createdByUid === user?.uid)) ? (
                  <button
                    type="button"
                    onClick={() => void handleDeleteLead(selectedLead.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-danger/40 text-danger hover:bg-danger/5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Lead</span>
                  </button>
                ) : (
                  <span />
                )}

                <button
                  type="submit"
                  disabled={savingLeadPatch}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{savingLeadPatch ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>

            {/* Inline WhatsApp Automation Composer */}
            <div className="pt-4 border-t border-border space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-heading text-base text-foreground">
                  WhatsApp Automation
                </h3>
                <span className="text-xs font-semibold text-muted-foreground">
                  Status:{' '}
                  {
                    WHATSAPP_AUTO_LABELS[
                      selectedLead.whatsappAutoStatus || 'idle'
                    ]
                  }
                </span>
              </div>

              <div className="flex gap-2">
                <select
                  value={waTemplateKey}
                  onChange={(e) =>
                    handleTemplateSelect(
                      selectedLead,
                      e.target.value as WhatsAppTemplateKey
                    )
                  }
                  aria-label="WhatsApp template"
                  className="flex-1 px-3 py-2 text-xs bg-background border border-border rounded-md font-semibold"
                >
                  {WHATSAPP_TEMPLATES.map((tpl) => (
                    <option key={tpl.key} value={tpl.key}>
                      {tpl.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={waDraftingAi}
                  onClick={() => void handleAiDraftWhatsApp(selectedLead)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{waDraftingAi ? 'Drafting...' : 'Draft with AI'}</span>
                </button>
              </div>

              <textarea
                rows={3}
                maxLength={560}
                value={waDraftText}
                onChange={(e) => setWaDraftText(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md leading-relaxed"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={waAutoScheduleNext}
                    onChange={(e) => setWaAutoScheduleNext(e.target.checked)}
                    className="rounded accent-primary w-4 h-4"
                  />
                  <span>Schedule next follow-up (+2d)</span>
                </label>

                <a
                  href={buildWhatsAppHref(selectedLead.phone, waDraftText)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (!waSavingSend) {
                      void handleConfirmWhatsAppSend(selectedLead);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 whitespace-nowrap"
                >
                  <span>Send WhatsApp &amp; Log</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Activity Timeline */}
            <div className="pt-4 border-t border-border space-y-4">
              <h3 className="font-heading text-base text-foreground">
                Follow-Up &amp; Activity Log
              </h3>

              <form onSubmit={handleAddActivity} className="space-y-2.5">
                <div className="flex gap-2">
                  <select
                    value={activityType}
                    onChange={(e) =>
                      setActivityType(e.target.value as ActivityType)
                    }
                    aria-label="Activity type"
                    className="px-3 py-2 text-xs bg-background border border-border rounded-md font-semibold"
                  >
                    <option value="call">Phone Call</option>
                    <option value="whatsapp">WhatsApp</option>
                    <option value="email">Email</option>
                    <option value="note">Internal Note</option>
                  </select>
                  <input
                    type="text"
                    value={activitySummary}
                    onChange={(e) => setActivitySummary(e.target.value)}
                    placeholder="Log call outcome or next step..."
                    maxLength={600}
                    className="flex-1 px-3 py-2 text-xs bg-background border border-border rounded-md"
                  />
                  <button
                    type="submit"
                    disabled={savingActivity || activitySummary.trim().length < 2}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    Log
                  </button>
                </div>
              </form>

              {activities.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No logged follow-ups yet for this lead.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {activities.map((act) => (
                    <li
                      key={act.id}
                      className="bg-background border border-border rounded-md p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-muted-foreground">
                        <span className="font-semibold text-accent uppercase">
                          {act.activityType.replace('_', ' ')}
                        </span>
                        <span className="tabular-nums">
                          {act.authorName} · {formatTimestamp(act.createdAt)}
                        </span>
                      </div>
                      <p className="text-foreground leading-relaxed">
                        {act.summary}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Manual Add Lead Modal */}
      {isAddOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add new CRM lead"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
        >
          <div className="bg-card border border-border rounded-lg max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg text-foreground">
                Add New Insurance Lead
              </h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                aria-label="Close add lead dialog"
                className="w-8 h-8 rounded-md border border-border flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateLead} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  Prospect Full Name
                </label>
                <input
                  type="text"
                  required
                  value={newLeadName}
                  onChange={(e) => setNewLeadName(e.target.value)}
                  placeholder="e.g. Rajeshwari Rao"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              {/* Duplicate Lead Detection Banner */}
              {duplicateLeadMatches.length > 0 && (
                <div className="bg-amber-50 border border-amber-300 rounded-md p-3 text-xs text-amber-900 space-y-2">
                  <div className="font-bold">
                    Duplicate Lead Detected ({duplicateLeadMatches.length} match)
                  </div>
                  <p>
                    {duplicateLeadMatches[0].fullName} ({duplicateLeadMatches[0].phone}) already exists in stage{' '}
                    <strong>{STAGE_LABELS[duplicateLeadMatches[0].stage]}</strong>.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={creatingLead}
                      onClick={() => void handleUpdateExistingFromDuplicate()}
                      className="px-2.5 py-1 text-xs font-semibold rounded bg-amber-700 text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
                    >
                      Update Existing Lead
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddOpen(false);
                        setAllowDuplicateCreate(false);
                        setSelectedLeadId(duplicateLeadMatches[0].id);
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded border border-amber-400 bg-white text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      Open Existing Lead
                    </button>
                  </div>
                  <label className="flex items-center gap-2 pt-1 text-[11px] font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowDuplicateCreate}
                      onChange={(e) => setAllowDuplicateCreate(e.target.checked)}
                      className="rounded accent-amber-700"
                    />
                    <span>Create separate lead anyway</span>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    value={newLeadPhone}
                    onChange={(e) => setNewLeadPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={newLeadWhatsapp}
                    onChange={(e) => setNewLeadWhatsapp(e.target.value)}
                    placeholder="Same as mobile if blank"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              {(newLeadPhone.replace(/\D/g, '').length >= 8 ||
                newLeadWhatsapp.replace(/\D/g, '').length >= 8) && (
                <div className="flex flex-wrap items-center gap-2">
                  {newLeadPhone.replace(/\D/g, '').length >= 8 && (
                    <a
                      href={`tel:${newLeadPhone.replace(/[^\d+]/g, '')}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Call Prospect</span>
                    </a>
                  )}
                  <a
                    href={buildWhatsAppHref(
                      newLeadWhatsapp.trim() || newLeadPhone.trim(),
                      `Hello ${newLeadName.trim() || 'there'}, thank you for your interest in ${newLeadPlan} on REVINSURE.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-whatsapp text-whatsapp-foreground hover:opacity-95 whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp Prospect</span>
                  </a>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={newLeadEmail}
                    onChange={(e) => setNewLeadEmail(e.target.value)}
                    placeholder="prospect@example.com"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Lead Source
                  </label>
                  <select
                    value={newLeadSource}
                    onChange={(e) => setNewLeadSource(e.target.value as LeadSource)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {LEAD_SOURCE_OPTIONS.map((src) => (
                      <option key={src} value={src}>
                        {src}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {newLeadSource === 'Referral' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Referred By (Customer / Partner Name)
                  </label>
                  <input
                    type="text"
                    value={newLeadReferredBy}
                    onChange={(e) => setNewLeadReferredBy(e.target.value)}
                    placeholder="e.g. Suresh Reddy (Existing Policyholder)"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Age
                  </label>
                  <input
                    type="number"
                    min={18}
                    max={85}
                    value={newLeadAge}
                    onChange={(e) => setNewLeadAge(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Cover (Cr)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0.1}
                    max={50}
                    value={newLeadCover}
                    onChange={(e) => setNewLeadCover(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Monthly (₹)
                  </label>
                  <input
                    type="number"
                    min={200}
                    value={newLeadMonthly}
                    onChange={(e) => setNewLeadMonthly(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Insurance Plan
                  </label>
                  <select
                    value={newLeadPlan}
                    onChange={(e) => setNewLeadPlan(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {(products.length > 0
                      ? products.map((p) => ({ id: p.id, name: p.name }))
                      : INSURANCE_PLANS.map((p) => ({ id: p.id, name: p.name }))
                    ).map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Priority
                  </label>
                  <select
                    value={newLeadPriority}
                    onChange={(e) =>
                      setNewLeadPriority(e.target.value as LeadPriority)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Lead Status (7-Stage)
                  </label>
                  <select
                    value={newLeadStatus}
                    onChange={(e) =>
                      setNewLeadStatus(e.target.value as LeadStatusLabel)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {LEAD_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Follow-Up Cadence
                  </label>
                  <select
                    value={newLeadCadence}
                    onChange={(e) =>
                      setNewLeadCadence(e.target.value as FollowUpCadence)
                    }
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {CADENCE_OPTIONS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Next Follow-Up Date
                  </label>
                  <input
                    type="date"
                    value={newLeadFollowUp}
                    onChange={(e) => setNewLeadFollowUp(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    Reminder Time
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={newLeadReminder}
                      onChange={(e) => setNewLeadReminder(e.target.checked)}
                      aria-label="Enable initial reminder"
                      className="rounded accent-primary w-4 h-4"
                    />
                    <input
                      type="time"
                      disabled={!newLeadReminder}
                      value={newLeadReminderTime}
                      onChange={(e) => setNewLeadReminderTime(e.target.value)}
                      className="flex-1 px-3 py-2 text-sm bg-background border border-border rounded-md tabular-nums disabled:opacity-50"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newLeadNri}
                    onChange={(e) => setNewLeadNri(e.target.checked)}
                    className="rounded accent-primary w-4 h-4"
                  />
                  <span>NRI / OCI Prospect (eligible for 18% NRE GST waiver)</span>
                </label>
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newLeadWaConsent}
                    onChange={(e) => setNewLeadWaConsent(e.target.checked)}
                    className="rounded accent-primary w-4 h-4"
                  />
                  <span>Customer consented to WhatsApp quotes &amp; reminders</span>
                </label>
              </div>

              {admin && dedupedAdvisors.length > 0 && (
                <div>
                  <label
                    htmlFor="new-lead-assignee"
                    className="block text-xs font-semibold mb-1"
                  >
                    Assign to Staff / Advisor
                  </label>
                  <select
                    id="new-lead-assignee"
                    value={newLeadAssigneeUid}
                    onChange={(e) => setNewLeadAssigneeUid(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    <option value="">
                      Self ({user?.displayName || user?.email || 'Admin'})
                    </option>
                    {dedupedAdvisors
                      .filter((adv) => adv.uid !== user?.uid)
                      .map((adv) => (
                        <option key={adv.uid} value={adv.uid}>
                          {adv.displayName} ({adv.role} · {adv.email})
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {leadTags.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Assign Color-Coded Tags
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {leadTags.map((tag) => {
                      const style = getTagColorStyle(tag.color);
                      const selected = newLeadTagIds.includes(tag.id);
                      return (
                        <button
                          key={tag.id}
                          type="button"
                          onClick={() =>
                            setNewLeadTagIds((prev) =>
                              prev.includes(tag.id)
                                ? prev.filter((id) => id !== tag.id)
                                : prev.length < 10
                                  ? [...prev, tag.id]
                                  : prev
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2 py-1 text-xs font-semibold rounded border cursor-pointer ${
                            selected
                              ? `${style.surfaceClass} ${style.borderClass} ${style.textClass} ring-1 ring-accent`
                              : 'bg-background border-border text-muted-foreground hover:text-foreground'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-[2px] ${style.swatchClass}`}
                            aria-hidden="true"
                          />
                          <span>{tag.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Initial Notes
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={newLeadNotes}
                  onChange={(e) => setNewLeadNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              {newLeadError && (
                <p className="text-xs font-semibold text-danger">
                  {newLeadError}
                </p>
              )}

              <button
                type="submit"
                disabled={creatingLead}
                className="w-full py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                {creatingLead ? 'Saving Lead...' : 'Create Lead in CRM'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Real-Time Push Notification Toast */}
      {activeToastAlert && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm w-[calc(100vw-2.5rem)] bg-card border border-border rounded-lg shadow-lg p-4 space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing
                className={`w-4 h-4 shrink-0 ${
                  activeToastAlert.type === 'assigned'
                    ? 'text-primary'
                    : 'text-accent'
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-bold text-foreground">
                {activeToastAlert.title}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveToastAlert(null)}
              aria-label="Dismiss notification"
              className="text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {activeToastAlert.detail}
          </p>
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {activeToastAlert.timestamp}
            </span>
            <button
              type="button"
              onClick={() => {
                setPushAlerts((prev) =>
                  prev.map((a) =>
                    a.id === activeToastAlert.id ? { ...a, read: true } : a
                  )
                );
                setSelectedLeadId(activeToastAlert.leadId);
                setActiveToastAlert(null);
              }}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer"
            >
              Open Lead
            </button>
          </div>
        </div>
      )}

      <LeadTagsManagerModal
        open={isTagManagerOpen}
        tags={leadTags}
        tagUsageCounts={tagUsageCounts}
        canManageTag={(tag) =>
          admin || (activeAdvisor && tag.createdByUid === user?.uid)
        }
        onClose={() => setIsTagManagerOpen(false)}
        onCreateTag={async (input) => {
          await handleCreateCustomTag(input);
        }}
        onUpdateTag={async (tag, patch) => {
          await updateLeadTag(tag.id, tag, patch);
          setCrmNotice(`Updated tag "${patch.name}".`);
        }}
        onDeleteTag={handleDeleteCustomTag}
        onSeedStarterTags={handleSeedStarterTags}
      />

      <CrmCommandPalette
        open={commandPaletteOpen}
        leads={leads}
        policies={policies}
        claims={claims}
        grievances={grievances}
        files={crmFiles}
        templates={emailTemplates}
        leadScoresById={leadScoresById}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectLead={setSelectedLeadId}
        onNavigateTab={(tab) => {
          if (tab === 'files') {
            setFilesTargetLeadId(null);
          }
          setActiveTab(tab);
        }}
        onOpenNewLead={() => setIsAddOpen(true)}
      />

      {/* Add Staff & Team Member Modal */}
      {isAddStaffOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-navy/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Add Staff and Team Member"
          >
            <div className="w-full max-w-lg bg-card border border-border rounded-xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3 bg-muted/40">
                <div>
                  <h3 className="font-heading text-base text-foreground flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-primary" aria-hidden="true" />
                    <span>Add Staff / Team Member</span>
                  </h3>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Adds the staff member immediately to your roster and enables Google
                    Sign-In access.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStaffModalError('');
                    setIsAddStaffOpen(false);
                  }}
                  aria-label="Close Add Staff dialog"
                  className="p-1.5 rounded-md border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <form onSubmit={handleInviteTeammate} className="p-5 space-y-4">
                {(!admin || staffModalError) && (
                  <div className="rounded-md border border-danger/30 bg-danger/5 px-3 py-2 text-xs text-danger">
                    {staffModalError ||
                      `Admin access is required to save staff (${user?.email || 'Not signed in'}). Sign in as Admin to submit.`}
                  </div>
                )}
                {user?.email && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-primary/25 bg-primary/5 px-3 py-2">
                    <span className="text-xs text-foreground">
                      Need to add your own account ({user.email})?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setInviteName(
                            user.displayName || user.email?.split('@')[0] || 'Admin'
                          );
                          setInviteEmail(user.email || '');
                          setInviteRole(
                            isBootstrapAdminEmail(user.email) ? 'admin' : 'staff'
                          );
                          setInviteDesignation(
                            isBootstrapAdminEmail(user.email) ? 'CRM Admin' : 'Staff'
                          );
                        }}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded border border-primary/30 bg-background text-primary hover:bg-primary/10 cursor-pointer"
                      >
                        Fill My Details
                      </button>
                      <button
                        type="button"
                        disabled={invitingMember}
                        onClick={() => void handleQuickAddMe()}
                        className="px-2.5 py-1 text-[11px] font-semibold rounded bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        Add Me Now
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="modal-staff-name"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Staff / Advisor Full Name *
                    </label>
                    <input
                      id="modal-staff-name"
                      type="text"
                      required
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                      placeholder="e.g. Suresh Reddy"
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-staff-email"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Google Email Address *
                    </label>
                    <input
                      id="modal-staff-email"
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="staff@revinsure.co.in"
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-staff-phone"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Phone Number
                    </label>
                    <input
                      id="modal-staff-phone"
                      type="tel"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      maxLength={20}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-staff-role"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Access Role *
                    </label>
                    <select
                      id="modal-staff-role"
                      value={inviteRole}
                      onChange={(e) =>
                        setInviteRole(e.target.value as TeamMemberRole)
                      }
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    >
                      <option value="staff">Staff</option>
                      <option value="advisor">Advisor</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="modal-staff-designation"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Designation / Function
                    </label>
                    <input
                      id="modal-staff-designation"
                      type="text"
                      value={inviteDesignation}
                      onChange={(e) => setInviteDesignation(e.target.value)}
                      placeholder="Telecaller / Claims Desk / RM"
                      maxLength={80}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="modal-staff-territory"
                      className="block text-xs font-semibold text-foreground mb-1"
                    >
                      Desk Territory / Branch
                    </label>
                    <input
                      id="modal-staff-territory"
                      type="text"
                      value={inviteTerritory}
                      onChange={(e) => setInviteTerritory(e.target.value)}
                      placeholder="Hyderabad / NRI / South"
                      maxLength={80}
                      className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                  <button
                    type="button"
                    onClick={() => setIsAddStaffOpen(false)}
                    className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:bg-muted cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={invitingMember}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {invitingMember ? 'Saving Staff...' : 'Add Staff & Grant Access'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

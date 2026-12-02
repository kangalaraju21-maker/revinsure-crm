import { FormEvent, useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  Briefcase,
  Calculator,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Download,
  FileCheck2,
  FileText,
  FolderOpen,
  IndianRupee,
  Layers,
  Mail,
  Megaphone,
  MessageSquare,
  Phone,
  PhoneCall,
  Plus,
  Search,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import {
  ActivityType,
  ClaimRecord,
  CrmFileRecord,
  EmailTemplateRecord,
  formatIstDateInput,
  GrievanceRecord,
  LeadRecord,
  LeadStage,
  LeadTagRecord,
  PolicyRecord,
} from '../services/crmService';
import { LeadScoreResult } from '../utils/leadScoring';
import { CrmTab } from './CrmSideNav';

interface AllInOneCommandHubProps {
  leads: LeadRecord[];
  policies: PolicyRecord[];
  claims: ClaimRecord[];
  grievances: GrievanceRecord[];
  files: CrmFileRecord[];
  templates: EmailTemplateRecord[];
  leadScoresById: Record<string, LeadScoreResult>;
  leadTagsById: Record<string, LeadTagRecord>;
  advisorsCount: number;
  customersCount?: number;
  paymentsCount?: number;
  todayStr: string;
  isAdmin: boolean;
  canEdit: boolean;
  onNavigateTab: (tab: CrmTab) => void;
  onSelectLead: (leadId: string) => void;
  onOpenNewLead: () => void;
  onOpenAddStaff?: () => void;
  onOpenCommandPalette: () => void;
  onExportCsv: () => void;
  onOpenWhatsApp: (lead: LeadRecord) => void;
  onQuickCompleteFollowUp: (lead: LeadRecord, nextDays: number) => Promise<void>;
  onLogLeadActivity: (
    lead: LeadRecord,
    activityType: ActivityType,
    summary: string
  ) => Promise<void>;
  onDeleteLead?: (leadId: string) => Promise<void>;
  onDeletePolicy?: (policyId: string) => Promise<void>;
}

type ActionCategory = 'all' | 'followup' | 'renewal' | 'service' | 'hot_lead';

interface UnifiedActionItem {
  id: string;
  category: Exclude<ActionCategory, 'all'>;
  urgencyRank: number;
  urgencyLabel: string;
  urgencyTone: 'primary' | 'accent' | 'success';
  title: string;
  subtitle: string;
  metaLine: string;
  dueDate: string;
  phone?: string;
  lead?: LeadRecord;
  targetTab: CrmTab;
}

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Medical',
  quote_sent: 'Negotiation',
  issued: 'Closed · Issued',
  lost: 'Closed · Lost',
};

function normalizePhone(phone?: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

function normalizeEmail(email?: string): string {
  return (email || '').trim().toLowerCase();
}

export function AllInOneCommandHub({
  leads,
  policies,
  claims,
  grievances,
  files,
  templates,
  leadScoresById,
  leadTagsById,
  advisorsCount,
  customersCount = 0,
  paymentsCount = 0,
  todayStr,
  isAdmin,
  canEdit,
  onNavigateTab,
  onSelectLead,
  onOpenNewLead,
  onOpenAddStaff,
  onOpenCommandPalette,
  onExportCsv,
  onOpenWhatsApp,
  onQuickCompleteFollowUp,
  onLogLeadActivity,
  onDeleteLead,
  onDeletePolicy,
}: AllInOneCommandHubProps) {
  const [actionFilter, setActionFilter] = useState<ActionCategory>('all');
  const [actionSearch, setActionSearch] = useState('');
  const [completingLeadId, setCompletingLeadId] = useState<string | null>(null);

  // Customer 360 Unified Dossier state
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedProfileKey, setSelectedProfileKey] = useState<string>('');
  const [quickActType, setQuickActType] = useState<ActivityType>('call');
  const [quickActNote, setQuickActNote] = useState('');
  const [savingQuickAct, setSavingQuickAct] = useState(false);

  const renewalCutoffStr = useMemo(() => {
    const dt = new Date(`${todayStr}T12:00:00+05:30`);
    dt.setUTCDate(dt.getUTCDate() + 30);
    return formatIstDateInput(dt);
  }, [todayStr]);

  // Build Unified Daily Priority Queue across Leads, Policies, Claims & Grievances
  const unifiedActions = useMemo<UnifiedActionItem[]>(() => {
    const items: UnifiedActionItem[] = [];

    for (const lead of leads) {
      if (lead.stage === 'issued' || lead.stage === 'lost') continue;
      const score = leadScoresById[lead.id]?.score ?? 1;

      if (lead.nextFollowUp && lead.nextFollowUp < todayStr) {
        items.push({
          id: `fu_over_${lead.id}`,
          category: 'followup',
          urgencyRank: 1,
          urgencyLabel: 'Overdue Follow-Up',
          urgencyTone: 'primary',
          title: lead.fullName,
          subtitle: `${lead.planName} · ₹${lead.coverCrore} Cr`,
          metaLine: `Due ${lead.nextFollowUp} · Score ${score}/100 · ${STAGE_LABELS[lead.stage]}`,
          dueDate: lead.nextFollowUp,
          phone: lead.phone,
          lead,
          targetTab: 'followups',
        });
      } else if (
        lead.nextFollowUp === todayStr ||
        (lead.reminderEnabled && !lead.nextFollowUp)
      ) {
        items.push({
          id: `fu_today_${lead.id}`,
          category: 'followup',
          urgencyRank: 2,
          urgencyLabel: 'Due Today',
          urgencyTone: 'accent',
          title: lead.fullName,
          subtitle: `${lead.planName} · ₹${lead.coverCrore} Cr`,
          metaLine: `${lead.reminderTime || 'Today'} · Score ${score}/100 · ${STAGE_LABELS[lead.stage]}`,
          dueDate: lead.nextFollowUp || todayStr,
          phone: lead.phone,
          lead,
          targetTab: 'followups',
        });
      } else if (score >= 70 || lead.priority === 'high') {
        items.push({
          id: `hot_${lead.id}`,
          category: 'hot_lead',
          urgencyRank: 4,
          urgencyLabel: score >= 75 ? 'Hot Prospect' : 'High Priority',
          urgencyTone: 'accent',
          title: lead.fullName,
          subtitle: `${lead.planName} · ₹${lead.estimatedMonthly.toLocaleString('en-IN')}/mo`,
          metaLine: `Score ${score}/100 · ${STAGE_LABELS[lead.stage]} · ${lead.source}`,
          dueDate: lead.nextFollowUp || 'Unscheduled',
          phone: lead.phone,
          lead,
          targetTab: 'pipeline',
        });
      }
    }

    for (const policy of policies) {
      if (policy.status === 'matured') continue;
      const isDueOrOverdue =
        policy.status === 'grace_period' ||
        policy.status === 'lapsed' ||
        policy.nextDueDate <= renewalCutoffStr;
      if (!isDueOrOverdue) continue;

      const isCritical =
        policy.status === 'lapsed' ||
        policy.status === 'grace_period' ||
        policy.nextDueDate < todayStr;

      items.push({
        id: `pol_${policy.id}`,
        category: 'renewal',
        urgencyRank: isCritical ? 1 : 3,
        urgencyLabel:
          policy.status === 'lapsed'
            ? 'Lapsed Policy'
            : policy.status === 'grace_period'
              ? 'Grace Period'
              : policy.nextDueDate < todayStr
                ? 'Renewal Overdue'
                : 'Renewal Due Soon',
        urgencyTone: isCritical ? 'primary' : 'accent',
        title: `${policy.customerName} (${policy.policyNumber})`,
        subtitle: `${policy.planName} · ₹${policy.annualPremium.toLocaleString('en-IN')}/yr`,
        metaLine: `Due ${policy.nextDueDate} · Comm. ₹${policy.commissionEarned.toLocaleString('en-IN')}`,
        dueDate: policy.nextDueDate,
        phone: policy.phone,
        targetTab: 'policies',
      });
    }

    for (const claim of claims) {
      if (claim.status === 'settled') continue;
      items.push({
        id: `claim_${claim.id}`,
        category: 'service',
        urgencyRank: 2,
        urgencyLabel: `Claim · ${claim.status.replace('_', ' ')}`,
        urgencyTone: 'primary',
        title: `${claim.customerName} (${claim.claimNumber})`,
        subtitle: `${claim.planName} · ₹${claim.amountClaimed.toLocaleString('en-IN')}`,
        metaLine: `Claimant: ${claim.claimantName} · Filed ${claim.submittedDate}`,
        dueDate: claim.settlementTargetDate || claim.submittedDate,
        phone: claim.claimantPhone,
        targetTab: 'claims',
      });
    }

    for (const gr of grievances) {
      if (gr.status === 'resolved') continue;
      items.push({
        id: `gr_${gr.id}`,
        category: 'service',
        urgencyRank: gr.status === 'escalated' || gr.priority === 'high' ? 1 : 3,
        urgencyLabel:
          gr.status === 'escalated' ? 'Escalated Ticket' : 'Open Service Ticket',
        urgencyTone:
          gr.status === 'escalated' || gr.priority === 'high'
            ? 'primary'
            : 'accent',
        title: `${gr.customerName} (${gr.ticketNumber})`,
        subtitle: gr.subject,
        metaLine: `SLA Due ${gr.slaDueDate} · ${gr.category.replace('_', ' ')}`,
        dueDate: gr.slaDueDate,
        phone: gr.phone,
        targetTab: 'claims',
      });
    }

    return items.sort(
      (a, b) => a.urgencyRank - b.urgencyRank || a.dueDate.localeCompare(b.dueDate)
    );
  }, [leads, policies, claims, grievances, leadScoresById, todayStr, renewalCutoffStr]);

  const categoryCounts = useMemo(() => {
    const counts = {
      all: unifiedActions.length,
      followup: 0,
      renewal: 0,
      service: 0,
      hot_lead: 0,
    };
    for (const item of unifiedActions) {
      counts[item.category] += 1;
    }
    return counts;
  }, [unifiedActions]);

  const visibleActions = useMemo(() => {
    const q = actionSearch.trim().toLowerCase();
    return unifiedActions.filter((item) => {
      if (actionFilter !== 'all' && item.category !== actionFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.metaLine.toLowerCase().includes(q) ||
        (item.phone || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedActions, actionFilter, actionSearch]);

  // Unified Customer 360 Directory combining Leads + Policyholders
  interface UnifiedCustomerProfile {
    key: string;
    name: string;
    phone: string;
    email: string;
    primaryLead?: LeadRecord;
    linkedLeads: LeadRecord[];
    linkedPolicies: PolicyRecord[];
    linkedClaims: ClaimRecord[];
    linkedGrievances: GrievanceRecord[];
    linkedFiles: CrmFileRecord[];
  }

  const unifiedCustomers = useMemo<UnifiedCustomerProfile[]>(() => {
    const map = new Map<string, UnifiedCustomerProfile>();

    const makeKey = (name: string, phone?: string, email?: string) => {
      const p = normalizePhone(phone);
      if (p.length >= 8) return `p:${p}`;
      const em = normalizeEmail(email);
      if (em) return `e:${em}`;
      return `n:${name.trim().toLowerCase()}`;
    };

    const upsertBase = (name: string, phone: string, email: string) => {
      const key = makeKey(name, phone, email);
      let existing = map.get(key);
      if (!existing) {
        existing = {
          key,
          name,
          phone,
          email,
          linkedLeads: [],
          linkedPolicies: [],
          linkedClaims: [],
          linkedGrievances: [],
          linkedFiles: [],
        };
        map.set(key, existing);
      }
      return existing;
    };

    for (const lead of leads) {
      const entry = upsertBase(lead.fullName, lead.phone, lead.email);
      entry.linkedLeads.push(lead);
      if (!entry.primaryLead) entry.primaryLead = lead;
    }

    for (const policy of policies) {
      const entry = upsertBase(policy.customerName, policy.phone, policy.email);
      entry.linkedPolicies.push(policy);
    }

    for (const claim of claims) {
      const entry = upsertBase(
        claim.customerName,
        claim.claimantPhone,
        claim.claimantEmail
      );
      entry.linkedClaims.push(claim);
    }

    for (const gr of grievances) {
      const entry = upsertBase(gr.customerName, gr.phone, gr.email);
      entry.linkedGrievances.push(gr);
    }

    for (const entry of map.values()) {
      const leadIds = new Set(entry.linkedLeads.map((l) => l.id));
      entry.linkedFiles = files.filter(
        (f) => f.leadId && leadIds.has(f.leadId)
      );
    }

    return Array.from(map.values()).sort((a, b) => {
      const sa = a.primaryLead ? leadScoresById[a.primaryLead.id]?.score ?? 0 : 50;
      const sb = b.primaryLead ? leadScoresById[b.primaryLead.id]?.score ?? 0 : 50;
      return sb - sa;
    });
  }, [leads, policies, claims, grievances, files, leadScoresById]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return unifiedCustomers;
    return unifiedCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.linkedPolicies.some((p) => p.policyNumber.toLowerCase().includes(q))
    );
  }, [unifiedCustomers, customerSearch]);

  const activeCustomer = useMemo(() => {
    if (filteredCustomers.length === 0) return null;
    return (
      filteredCustomers.find((c) => c.key === selectedProfileKey) ||
      filteredCustomers[0]
    );
  }, [filteredCustomers, selectedProfileKey]);

  const portfolioTotals = useMemo(() => {
    const totalAnnualPremium = policies
      .filter((p) => p.status === 'active' || p.status === 'grace_period')
      .reduce((acc, p) => acc + (p.annualPremium || 0), 0);
    const totalCommission = policies.reduce(
      (acc, p) => acc + (p.commissionEarned || 0),
      0
    );
    const openClaimsAmount = claims
      .filter((c) => c.status !== 'settled')
      .reduce((acc, c) => acc + (c.amountClaimed || 0), 0);
    return { totalAnnualPremium, totalCommission, openClaimsAmount };
  }, [policies, claims]);

  const handleInlineQuickComplete = async (lead: LeadRecord, nextDays: number) => {
    setCompletingLeadId(lead.id);
    try {
      await onQuickCompleteFollowUp(lead, nextDays);
    } finally {
      setCompletingLeadId(null);
    }
  };

  const handleSubmitQuickActivity = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCustomer?.primaryLead || !quickActNote.trim()) return;
    setSavingQuickAct(true);
    try {
      await onLogLeadActivity(
        activeCustomer.primaryLead,
        quickActType,
        quickActNote.trim()
      );
      setQuickActNote('');
    } finally {
      setSavingQuickAct(false);
    }
  };

  const moduleDirectory: Array<{
    tab: CrmTab;
    title: string;
    summary: string;
    metric: string;
    icon: typeof Briefcase;
    iconColor: string;
    badgeColor: string;
  }> = [
    {
      tab: 'pipeline',
      title: 'Lead Pipeline & Scoring',
      summary: 'Kanban drag-and-drop, 1–100 lead scores & tags',
      metric: `${leads.length} Leads`,
      icon: Briefcase,
      iconColor: 'text-accent',
      badgeColor: 'bg-accent/10 text-accent',
    },
    {
      tab: 'customers',
      title: 'Customer Directory (360°)',
      summary: 'KYC profiles, family/nominees, history & docs',
      metric: `${customersCount} Customers`,
      icon: UserCheck,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'followups',
      title: 'Follow-Up Queue',
      summary: 'Day 1/3/5/7 cadence, birthdays & renewal alerts',
      metric: `${categoryCounts.followup} Due`,
      icon: CalendarClock,
      iconColor: 'text-warning',
      badgeColor: 'bg-warning/10 text-warning',
    },
    {
      tab: 'calendar',
      title: 'Follow-Up Calendar',
      summary: 'Monthly schedule & timed reminder slots',
      metric: `${leads.filter((l) => Boolean(l.nextFollowUp)).length} Scheduled`,
      icon: CalendarDays,
      iconColor: 'text-accent',
      badgeColor: 'bg-accent/10 text-accent',
    },
    {
      tab: 'policies',
      title: 'Policies & Tracking',
      summary: 'Policy book, PPT terms, maturity & linked docs',
      metric: `${policies.length} Policies`,
      icon: FileCheck2,
      iconColor: 'text-success',
      badgeColor: 'bg-success/10 text-success',
    },
    {
      tab: 'payments',
      title: 'Payments & Renewals',
      summary: 'Premium dues, overdue lapse alerts & receipts',
      metric: `${paymentsCount} Payments`,
      icon: Wallet,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'commission_chat',
      title: 'Commission Analysis Chat',
      summary: 'AI yield insights, pipeline payout & lapse risk chat',
      metric: 'AI Analyst',
      icon: IndianRupee,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'products',
      title: 'Insurance Products (8 Cats)',
      summary: 'Term, Life, Savings, Child, Pension, ULIP & Multi-Insurer',
      metric: '8 Categories',
      icon: ShieldCheck,
      iconColor: 'text-accent',
      badgeColor: 'bg-muted text-foreground',
    },
    {
      tab: 'calculator',
      title: 'Premium Calculator',
      summary: 'Age/PPT quote builder, PDF proposal & comparisons',
      metric: 'Quote Builder',
      icon: Calculator,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'claims',
      title: 'Claims, Tickets & Appts',
      summary: '4-Hr Express claims, grievances, appointments & portal',
      metric: `${claims.length + grievances.length} Cases`,
      icon: ShieldAlert,
      iconColor: 'text-danger',
      badgeColor: 'bg-danger/10 text-danger',
    },
    {
      tab: 'whatsapp',
      title: 'WhatsApp Automation',
      summary: 'Consent-safe templates, replies & chatbot rules',
      metric: 'Outreach Desk',
      icon: MessageSquare,
      iconColor: 'text-whatsapp',
      badgeColor: 'bg-whatsapp/10 text-whatsapp',
    },
    {
      tab: 'webinars',
      title: 'Google Meet Webinars',
      summary: 'Instant Meet rooms & Google Calendar client webinars',
      metric: 'Google Meet',
      icon: Video,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'workflows',
      title: 'Workflows, Domain & AI Agent',
      summary: 'Custom DNS domain, trigger rules & Global AI orchestrator',
      metric: 'AI Agent',
      icon: Bot,
      iconColor: 'text-accent',
      badgeColor: 'bg-accent/10 text-accent',
    },
    {
      tab: 'ai_call',
      title: 'AI Voice Call Agent',
      summary: 'Live 2-way Gemini voice calls, simulator & CRM logs',
      metric: 'Gemini Live',
      icon: PhoneCall,
      iconColor: 'text-success',
      badgeColor: 'bg-success/10 text-success',
    },
    {
      tab: 'ads',
      title: 'Landing & Sales Funnel',
      summary: 'Pension landing, FB Pixel/GA4, funnels & referrals',
      metric: 'Lead Sync',
      icon: Megaphone,
      iconColor: 'text-accent',
      badgeColor: 'bg-muted text-foreground',
    },
    {
      tab: 'templates',
      title: 'Email Templates',
      summary: 'Standardized stage emails & follow-up rules',
      metric: `${templates.length} Templates`,
      icon: FileText,
      iconColor: 'text-muted-foreground',
      badgeColor: 'bg-muted text-foreground',
    },
    {
      tab: 'emails',
      title: 'Email Alerts Outbox',
      summary: 'Assignment alerts, closures & delivery logs',
      metric: 'Notification Log',
      icon: Mail,
      iconColor: 'text-accent',
      badgeColor: 'bg-accent/10 text-accent',
    },
    {
      tab: 'reports',
      title: 'Reports & Analytics (10)',
      summary: 'Daily/Monthly/Yearly sales, conversion & leaderboard',
      metric: 'Recharts Suite',
      icon: BarChart3,
      iconColor: 'text-primary',
      badgeColor: 'bg-primary/10 text-primary',
    },
    {
      tab: 'files',
      title: 'Document Management Vault',
      summary: 'Aadhaar/PAN/Receipts, RBAC scope & CSV bulk imports',
      metric: `${files.length} Files`,
      icon: FolderOpen,
      iconColor: 'text-muted-foreground',
      badgeColor: 'bg-muted text-foreground',
    },
    {
      tab: 'team',
      title: 'Staff, Team & RBAC',
      summary: 'Add/delete staff, advisor roles, audit logs & backup',
      metric: `${advisorsCount} Members`,
      icon: Users,
      iconColor: 'text-foreground',
      badgeColor: 'bg-muted text-foreground',
    },
    {
      tab: 'settings',
      title: 'Workspace Settings',
      summary: 'Advisor desk profile, defaults, alerts & integrations',
      metric: 'Preferences',
      icon: Settings,
      iconColor: 'text-accent',
      badgeColor: 'bg-accent/10 text-accent',
    },
  ];

  return (
    <div className="space-y-6">
      {/* All-in-One CRM Command Header */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg sm:text-xl text-foreground flex items-center gap-2">
            <Layers className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>All-in-One Advisor Command Center</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Unified daily queue, Customer 360° lookup, and single-click launchpad across{' '}
            {leads.length} leads, {policies.length} policies, {claims.length} claims, and{' '}
            {grievances.length} service tickets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Search Everything (⌘K)</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewLead}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Lead</span>
          </button>
          {isAdmin && onOpenAddStaff && (
            <button
              type="button"
              onClick={onOpenAddStaff}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-primary/40 bg-primary/5 text-primary hover:bg-primary/10 cursor-pointer whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Staff</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateTab('calculator')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
          >
            <Calculator className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Quote Calculator</span>
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 4-Column Unified Business Pulse */}
      <div className="bg-card border border-border rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs text-muted-foreground">Action Queue Today</div>
          <div className="font-heading text-2xl text-primary tabular-nums">
            {categoryCounts.followup + categoryCounts.renewal + categoryCounts.service}
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {categoryCounts.followup} follow-ups · {categoryCounts.renewal} renewals ·{' '}
            {categoryCounts.service} service
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs text-muted-foreground">Active Policy Book</div>
          <div className="font-heading text-2xl text-foreground tabular-nums">
            ₹{portfolioTotals.totalAnnualPremium.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {policies.length} total policies managed
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs text-muted-foreground">Commission Earned</div>
          <div className="font-heading text-2xl text-success tabular-nums">
            ₹{portfolioTotals.totalCommission.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            Across issued Tata AIA plans
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <div className="text-xs text-muted-foreground">Open Claim Exposure</div>
          <div className="font-heading text-2xl text-accent tabular-nums">
            ₹{portfolioTotals.openClaimsAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-muted-foreground tabular-nums">
            {claims.filter((c) => c.status !== 'settled').length} open claims ·{' '}
            {grievances.filter((g) => g.status !== 'resolved').length} open tickets
          </div>
        </div>
      </div>

      {/* Main Split: Unified Priority Inbox (Left 7/12) + Customer 360° Live Dossier (Right 5/12) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Unified Priority Action Queue */}
        <section
          aria-label="Unified daily action inbox"
          className="lg:col-span-7 bg-card border border-border rounded-lg overflow-hidden"
        >
          <div className="p-4 border-b border-border space-y-3 bg-muted/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-heading text-base text-foreground">
                  Unified Priority Action Queue
                </h3>
                <p className="text-xs text-muted-foreground">
                  Every follow-up, policy renewal, claim case, and hot prospect sorted by urgency.
                </p>
              </div>
              <div className="relative w-full sm:w-56">
                <Search
                  className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={actionSearch}
                  onChange={(e) => setActionSearch(e.target.value)}
                  placeholder="Filter queue..."
                  aria-label="Filter unified action queue"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-md"
                />
              </div>
            </div>

            <div
              role="group"
              aria-label="Action queue category filter"
              className="flex flex-wrap items-center gap-1 p-1 bg-muted rounded-md border border-border"
            >
              {(
                [
                  { id: 'all', label: `All (${categoryCounts.all})` },
                  { id: 'followup', label: `Follow-Ups (${categoryCounts.followup})` },
                  { id: 'renewal', label: `Renewals (${categoryCounts.renewal})` },
                  { id: 'service', label: `Claims & SLA (${categoryCounts.service})` },
                  { id: 'hot_lead', label: `Hot Leads (${categoryCounts.hot_lead})` },
                ] as Array<{ id: ActionCategory; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActionFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                    actionFilter === tab.id
                      ? 'bg-navy text-navy-foreground'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {visibleActions.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <CheckCircle2
                className="w-8 h-8 text-success mx-auto"
                aria-hidden="true"
              />
              <div className="text-sm font-semibold text-foreground">
                No urgent items in this view
              </div>
              <p className="text-xs text-muted-foreground max-w-md mx-auto">
                All matching follow-ups, renewals, and service tasks are handled. Create a new lead or switch categories to inspect upcoming work.
              </p>
              <button
                type="button"
                onClick={onOpenNewLead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Prospect Lead</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-border max-h-[620px] overflow-y-auto">
              {visibleActions.slice(0, 25).map((item) => {
                const canPatchLead =
                  item.lead &&
                  (isAdmin ||
                    (canEdit &&
                      item.lead.stage !== 'issued' &&
                      item.lead.stage !== 'lost'));

                return (
                  <div
                    key={item.id}
                    className="p-4 hover:bg-muted/30 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-bold ${
                            item.urgencyTone === 'primary'
                              ? 'text-danger'
                              : item.urgencyTone === 'success'
                                ? 'text-success'
                                : 'text-accent'
                          }`}
                        >
                          {item.urgencyLabel}
                        </span>
                        <span className="text-muted-foreground" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-foreground truncate">
                          {item.title}
                        </span>
                      </div>

                      <div className="text-xs text-foreground truncate">
                        {item.subtitle}
                      </div>

                      <div className="text-[11px] text-muted-foreground tabular-nums truncate">
                        {item.metaLine}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {item.phone && (
                        <a
                          href={`tel:${item.phone}`}
                          aria-label={`Call ${item.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap shrink-0"
                        >
                          <Phone className="w-3 h-3" aria-hidden="true" />
                          <span>Call</span>
                        </a>
                      )}

                      {item.lead && (
                        <>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(item.lead!)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-whatsapp hover:border-whatsapp cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <MessageSquare className="w-3 h-3" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </button>

                          {canPatchLead && item.category === 'followup' && (
                            <button
                              type="button"
                              disabled={completingLeadId === item.lead.id}
                              onClick={() =>
                                void handleInlineQuickComplete(item.lead!, 2)
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {completingLeadId === item.lead.id
                                ? 'Saving...'
                                : 'Done +2d'}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              onSelectLead(item.lead!.id);
                              onNavigateTab('pipeline');
                            }}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Inspect
                          </button>

                          {onDeleteLead && canEdit && (
                            <button
                              type="button"
                              onClick={() => void onDeleteLead(item.lead!.id)}
                              aria-label={`Delete lead ${item.lead.fullName}`}
                              className="p-1.5 rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </>
                      )}

                      {!item.lead && (
                        <button
                          type="button"
                          onClick={() => onNavigateTab(item.targetTab)}
                          className="px-2.5 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          Open Desk
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Customer 360 Unified Dossier */}
        <section
          aria-label="Customer 360 unified profile"
          className="lg:col-span-5 bg-card border border-border rounded-lg overflow-hidden"
        >
          <div className="p-4 border-b border-border bg-muted/30 space-y-3">
            <div>
              <h3 className="font-heading text-base text-foreground">
                Customer 360° Cross-Module Dossier
              </h3>
              <p className="text-xs text-muted-foreground">
                Inspect linked leads, policies, claims, tickets &amp; files for any client in one view.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Find name, phone, policy #..."
                  aria-label="Search Customer 360 directory"
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                />
              </div>

              <select
                value={activeCustomer?.key || ''}
                onChange={(e) => setSelectedProfileKey(e.target.value)}
                aria-label="Select customer profile"
                className="w-full px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
              >
                {filteredCustomers.length === 0 ? (
                  <option value="">No matching client</option>
                ) : (
                  filteredCustomers.slice(0, 50).map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.name} ({c.linkedPolicies.length}P · {c.linkedLeads.length}L)
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {!activeCustomer ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              Add a lead or policy to view unified Customer 360° records here.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {/* Identity & Lead Summary */}
              <div className="p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">
                      {activeCustomer.name}
                    </div>
                    <div className="text-xs text-muted-foreground tabular-nums truncate">
                      {activeCustomer.phone || 'No phone'} · {activeCustomer.email || 'No email'}
                    </div>
                  </div>
                  {activeCustomer.primaryLead && (
                    <span className="text-xs font-bold text-accent tabular-nums shrink-0">
                      Score {leadScoresById[activeCustomer.primaryLead.id]?.score ?? 1}/100
                    </span>
                  )}
                </div>

                {activeCustomer.primaryLead && (
                  <div className="text-xs text-muted-foreground space-y-1">
                    <div>
                      <span className="font-semibold text-foreground">
                        {activeCustomer.primaryLead.planName}
                      </span>{' '}
                      · ₹{activeCustomer.primaryLead.coverCrore} Cr ·{' '}
                      {STAGE_LABELS[activeCustomer.primaryLead.stage]}
                    </div>
                    {(activeCustomer.primaryLead.tagIds || []).length > 0 && (
                      <div className="text-[11px]">
                        Tags:{' '}
                        {(activeCustomer.primaryLead.tagIds || [])
                          .map((id) => leadTagsById[id]?.name)
                          .filter(Boolean)
                          .join(' · ') || 'None'}
                      </div>
                    )}
                  </div>
                )}

                {activeCustomer.primaryLead && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenWhatsApp(activeCustomer.primaryLead!)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-border bg-background text-whatsapp hover:border-whatsapp cursor-pointer whitespace-nowrap"
                    >
                      <MessageSquare className="w-3 h-3" aria-hidden="true" />
                      <span>WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectLead(activeCustomer.primaryLead!.id);
                        onNavigateTab('pipeline');
                      }}
                      className="px-2.5 py-1 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent cursor-pointer whitespace-nowrap"
                    >
                      Open Lead Inspector
                    </button>
                    {onDeleteLead && canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          void onDeleteLead(activeCustomer.primaryLead!.id)
                        }
                        aria-label={`Delete lead ${activeCustomer.primaryLead.fullName}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Delete Lead</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Linked Policies */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground">
                    Policies ({activeCustomer.linkedPolicies.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('policies')}
                    className="font-semibold text-accent hover:underline cursor-pointer"
                  >
                    Manage
                  </button>
                </div>
                {activeCustomer.linkedPolicies.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No issued policies linked yet.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {activeCustomer.linkedPolicies.map((pol) => (
                      <div
                        key={pol.id}
                        className="text-xs flex items-center justify-between gap-2 py-1"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground truncate tabular-nums">
                            {pol.policyNumber} · {pol.planName}
                          </div>
                          <div className="text-[11px] text-muted-foreground tabular-nums">
                            ₹{pol.sumAssuredCrore} Cr · ₹{pol.annualPremium.toLocaleString('en-IN')}/yr
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[11px] font-semibold text-accent tabular-nums">
                            Due {pol.nextDueDate}
                          </span>
                          {onDeletePolicy && canEdit && (
                            <button
                              type="button"
                              onClick={() => void onDeletePolicy(pol.id)}
                              aria-label={`Delete policy ${pol.policyNumber}`}
                              className="p-1 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Claims, Grievances & Files */}
              <div className="p-4 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-foreground">
                    Claims, Tickets &amp; Files (
                    {activeCustomer.linkedClaims.length +
                      activeCustomer.linkedGrievances.length +
                      activeCustomer.linkedFiles.length}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('claims')}
                    className="font-semibold text-accent hover:underline cursor-pointer"
                  >
                    Claims Desk
                  </button>
                </div>
                {activeCustomer.linkedClaims.length === 0 &&
                activeCustomer.linkedGrievances.length === 0 &&
                activeCustomer.linkedFiles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No open claims, service tickets, or vault documents linked.
                  </p>
                ) : (
                  <div className="space-y-1 text-xs text-muted-foreground tabular-nums">
                    {activeCustomer.linkedClaims.map((c) => (
                      <div key={c.id} className="truncate">
                        Claim {c.claimNumber} · {c.status.replace('_', ' ')} · ₹
                        {c.amountClaimed.toLocaleString('en-IN')}
                      </div>
                    ))}
                    {activeCustomer.linkedGrievances.map((g) => (
                      <div key={g.id} className="truncate">
                        Ticket {g.ticketNumber} · {g.subject} ({g.status})
                      </div>
                    ))}
                    {activeCustomer.linkedFiles.map((f) => (
                      <div key={f.id} className="truncate">
                        File: {f.title} ({f.fileName})
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Quick Activity Log directly from All-in-One Hub */}
              {activeCustomer.primaryLead && canEdit && (
                <form
                  onSubmit={(e) => void handleSubmitQuickActivity(e)}
                  className="p-4 bg-muted/20 space-y-2"
                >
                  <div className="text-xs font-bold text-foreground">
                    Quick Log Interaction
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={quickActType}
                      onChange={(e) =>
                        setQuickActType(e.target.value as ActivityType)
                      }
                      aria-label="Interaction type"
                      className="px-2 py-1.5 text-xs bg-background border border-border rounded-md"
                    >
                      <option value="call">Call</option>
                      <option value="whatsapp">WhatsApp</option>
                      <option value="email">Email</option>
                      <option value="note">Note</option>
                    </select>
                    <input
                      type="text"
                      value={quickActNote}
                      onChange={(e) => setQuickActNote(e.target.value)}
                      maxLength={300}
                      placeholder="Log outcome or callback note..."
                      aria-label="Quick interaction note"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                    />
                    <button
                      type="submit"
                      disabled={savingQuickAct || quickActNote.trim().length < 2}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <Send className="w-3 h-3" aria-hidden="true" />
                      <span>{savingQuickAct ? 'Saving...' : 'Log'}</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </section>
      </div>

      {/* All-in-One CRM Module Directory */}
      <section
        aria-label="All-in-one CRM modules directory"
        className="bg-card border border-border rounded-lg p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-heading text-base text-foreground">
              Complete CRM Workspace Directory
            </h3>
            <p className="text-xs text-muted-foreground">
              Every module in the all-in-one REVINSURE platform with live Firestore counts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('dashboard')}
            className="text-xs font-semibold text-accent hover:underline cursor-pointer"
          >
            Open Analytics Dashboard →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {moduleDirectory.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.tab}
                type="button"
                onClick={() => onNavigateTab(mod.tab)}
                className="text-left p-3.5 rounded-md border border-border bg-background hover:border-accent hover:bg-muted/30 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-foreground truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${mod.iconColor}`} aria-hidden="true" />
                    <span className="truncate">{mod.title}</span>
                  </span>
                  <span
                    className={`text-[11px] font-semibold tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${mod.badgeColor}`}
                  >
                    {mod.metric}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">
                  {mod.summary}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

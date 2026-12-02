import { useMemo, useState } from 'react';
import {
  Archive,
  Award,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  FolderOpen,
  IndianRupee,
  Kanban,
  LayoutList,
  MessageSquare,
  Phone,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  ClaimRecord,
  CrmFileRecord,
  InsuranceProductRecord,
  LeadPriority,
  LeadRecord,
  LeadStage,
  LeadTagRecord,
  PolicyPaymentRecord,
  PolicyRecord,
} from '../services/crmService';
import { LeadScoreResult } from '../utils/leadScoring';
import { AdvisorPerformanceCharts } from './AdvisorPerformanceCharts';
import { IncomingLeadsCharts } from './IncomingLeadsCharts';
import { LeadKanbanBoard } from './LeadKanbanBoard';
import { CrmTab } from './CrmSideNav';

interface CrmDashboardOverviewProps {
  leads: LeadRecord[];
  policies: PolicyRecord[];
  claims: ClaimRecord[];
  payments?: PolicyPaymentRecord[];
  products?: InsuranceProductRecord[];
  customersCount?: number;
  advisors: AdvisorProfileRecord[];
  leadScoresById: Record<string, LeadScoreResult>;
  leadTagsById: Record<string, LeadTagRecord>;
  selectedLeadId: string | null;
  isAdmin: boolean;
  movingLeadId: string | null;
  updatingPriorityLeadId?: string | null;
  grievancesCount: number;
  files: CrmFileRecord[];
  todayStr: string;
  onNavigateTab: (tab: CrmTab) => void;
  onOpenNewLead: () => void;
  onSelectLead: (leadId: string) => void;
  onMoveLeadStage: (lead: LeadRecord, targetStage: LeadStage) => Promise<void>;
  onUpdateLeadPriority?: (
    lead: LeadRecord,
    priority: LeadPriority
  ) => Promise<void>;
  onQuickCompleteFollowUp: (lead: LeadRecord, nextDays: number) => Promise<void>;
  onOpenWhatsApp: (lead: LeadRecord) => void;
  onDeleteLead?: (leadId: string) => Promise<void>;
}

export function CrmDashboardOverview({
  leads,
  policies,
  claims,
  payments = [],
  products = [],
  customersCount = 0,
  advisors,
  leadScoresById,
  leadTagsById,
  selectedLeadId,
  isAdmin,
  movingLeadId,
  updatingPriorityLeadId,
  grievancesCount,
  files,
  todayStr,
  onNavigateTab,
  onOpenNewLead,
  onSelectLead,
  onMoveLeadStage,
  onUpdateLeadPriority,
  onQuickCompleteFollowUp,
  onOpenWhatsApp,
  onDeleteLead,
}: CrmDashboardOverviewProps) {
  const [dashboardBoardMode, setDashboardBoardMode] = useState<'kanban' | 'list'>(
    'kanban'
  );
  const [dashboardTagFilter, setDashboardTagFilter] = useState<string>('all');
  const [dashboardPriorityFilter, setDashboardPriorityFilter] = useState<
    'all' | LeadPriority
  >('all');

  const dashboardBoardLeads = useMemo(() => {
    const filtered = leads.filter((l) => {
      if (
        dashboardTagFilter !== 'all' &&
        !(l.tagIds || []).includes(dashboardTagFilter)
      ) {
        return false;
      }
      if (
        dashboardPriorityFilter !== 'all' &&
        (l.priority || 'medium') !== dashboardPriorityFilter
      ) {
        return false;
      }
      return true;
    });
    const priorityRank: Record<LeadPriority, number> = {
      high: 3,
      medium: 2,
      low: 1,
    };
    return [...filtered].sort((a, b) => {
      const pDiff =
        priorityRank[b.priority || 'medium'] -
        priorityRank[a.priority || 'medium'];
      if (pDiff !== 0) return pDiff;
      return (
        (leadScoresById[b.id]?.score ?? 0) - (leadScoresById[a.id]?.score ?? 0)
      );
    });
  }, [leads, dashboardTagFilter, dashboardPriorityFilter, leadScoresById]);

  const stats = useMemo(() => {
    const currentMonthPrefix = todayStr.slice(0, 7);
    const currentYearPrefix = todayStr.slice(0, 4);

    const newLeadsToday = leads.filter((l) => {
      const dt = l.createdAt?.toDate?.();
      if (!dt) return false;
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}` === todayStr;
    }).length;

    const interestedCustomers = leads.filter(
      (l) =>
        l.leadStatus === 'Interested' ||
        l.leadStatus === 'Proposal' ||
        l.stage === 'kyc_medical' ||
        l.stage === 'quote_sent'
    ).length;

    const convertedCustomers = leads.filter(
      (l) => l.stage === 'issued' || l.leadStatus === 'Converted'
    ).length;

    const activeLeads = leads.filter(
      (l) => l.stage !== 'issued' && l.stage !== 'lost'
    ).length;
    const conversionRate =
      leads.length > 0 ? Math.round((convertedCustomers / leads.length) * 100) : 0;

    const activePolicies = policies.filter(
      (p) => p.status === 'active' || p.status === 'grace_period'
    );
    const totalSumAssuredCr = activePolicies.reduce(
      (acc, p) => acc + (p.sumAssuredCrore || 0),
      0
    );
    const totalAnnualPremium = policies.reduce(
      (acc, p) => acc + (p.annualPremium || 0),
      0
    );
    const monthlySales = policies
      .filter((p) => (p.issueDate || '').startsWith(currentMonthPrefix))
      .reduce((acc, p) => acc + (p.annualPremium || 0), 0);
    const yearlySales = policies
      .filter((p) => (p.issueDate || '').startsWith(currentYearPrefix))
      .reduce((acc, p) => acc + (p.annualPremium || 0), 0);
    const totalCommission = policies.reduce(
      (acc, p) => acc + (p.commissionEarned || 0),
      0
    );

    const pendingPaymentRecords = payments.filter(
      (p) => p.status === 'pending' || p.status === 'overdue'
    );
    const pendingPaymentsAmount =
      pendingPaymentRecords.reduce((acc, p) => acc + (p.amount || 0), 0) +
      policies.reduce((acc, p) => acc + (p.pendingPaymentAmount || 0), 0);

    const thirtyDaysLater = new Date(`${todayStr}T00:00:00`);
    thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);
    const cutoffStr = thirtyDaysLater.toISOString().slice(0, 10);

    const renewalsDueSoon = policies
      .filter(
        (p) =>
          p.status !== 'matured' &&
          p.status !== 'lapsed' &&
          p.nextDueDate <= cutoffStr
      )
      .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

    const openClaims = claims.filter((c) => c.status !== 'settled');
    const dueFollowUps = leads
      .filter(
        (l) =>
          l.stage !== 'issued' &&
          l.stage !== 'lost' &&
          Boolean(l.nextFollowUp) &&
          (l.nextFollowUp as string) <= todayStr
      )
      .sort((a, b) => (a.nextFollowUp || '').localeCompare(b.nextFollowUp || ''));

    return {
      newLeadsToday,
      interestedCustomers,
      convertedCustomers,
      activeLeads,
      conversionRate,
      totalPolicies: policies.length,
      activePoliciesCount: activePolicies.length,
      totalSumAssuredCr,
      totalAnnualPremium,
      monthlySales,
      yearlySales,
      totalCommission,
      pendingPaymentsCount: pendingPaymentRecords.length,
      pendingPaymentsAmount,
      renewalsDueSoon,
      openClaims,
      dueFollowUps,
    };
  }, [leads, policies, claims, payments, todayStr]);

  const kpiCards: Array<{
    label: string;
    value: string;
    subtext: string;
    icon: typeof Users;
    cardClass: string;
    labelClass: string;
    valueClass: string;
    iconClass: string;
    targetTab: CrmTab;
  }> = [
    {
      label: 'Total Leads',
      value: String(leads.length),
      subtext: `${stats.activeLeads} active pipeline`,
      icon: Users,
      cardClass: 'bg-card border-border hover:border-primary/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-foreground',
      iconClass: 'text-primary',
      targetTab: 'pipeline',
    },
    {
      label: 'New Leads Today',
      value: String(stats.newLeadsToday),
      subtext: `Captured on ${todayStr}`,
      icon: Sparkles,
      cardClass: 'bg-card border-border hover:border-primary/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-primary',
      iconClass: 'text-primary',
      targetTab: 'pipeline',
    },
    {
      label: 'Follow-up Pending',
      value: String(stats.dueFollowUps.length),
      subtext: 'Due today or overdue',
      icon: CalendarClock,
      cardClass: 'bg-card border-border hover:border-danger/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-danger',
      iconClass: 'text-danger',
      targetTab: 'followups',
    },
    {
      label: 'Interested Customers',
      value: String(stats.interestedCustomers),
      subtext: `${customersCount} saved profiles`,
      icon: UserCheck,
      cardClass: 'bg-card border-border hover:border-accent/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-foreground',
      iconClass: 'text-accent',
      targetTab: 'customers',
    },
    {
      label: 'Converted Customers',
      value: String(stats.convertedCustomers),
      subtext: `${stats.conversionRate}% lead conversion`,
      icon: CheckCircle2,
      cardClass: 'bg-card border-border hover:border-success/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-success',
      iconClass: 'text-success',
      targetTab: 'customers',
    },
    {
      label: 'Total Policies',
      value: String(stats.totalPolicies),
      subtext: `₹${stats.totalSumAssuredCr.toFixed(1)} Cr active cover`,
      icon: FileCheck2,
      cardClass: 'bg-card border-border hover:border-primary/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-foreground',
      iconClass: 'text-primary',
      targetTab: 'policies',
    },
    {
      label: 'Total Premium',
      value: `₹${stats.totalAnnualPremium.toLocaleString('en-IN')}`,
      subtext: `Comm: ₹${stats.totalCommission.toLocaleString('en-IN')}`,
      icon: IndianRupee,
      cardClass: 'bg-card border-border hover:border-primary/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-foreground',
      iconClass: 'text-primary',
      targetTab: 'policies',
    },
    {
      label: 'Monthly Sales',
      value: `₹${stats.monthlySales.toLocaleString('en-IN')}`,
      subtext: `Month ${todayStr.slice(0, 7)}`,
      icon: TrendingUp,
      cardClass: 'bg-card border-border hover:border-accent/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-accent',
      iconClass: 'text-accent',
      targetTab: 'reports',
    },
    {
      label: 'Yearly Sales',
      value: `₹${stats.yearlySales.toLocaleString('en-IN')}`,
      subtext: `FY Year ${todayStr.slice(0, 4)}`,
      icon: Award,
      cardClass: 'bg-card border-border hover:border-success/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-success',
      iconClass: 'text-success',
      targetTab: 'reports',
    },
    {
      label: 'Pending Payments',
      value: `₹${stats.pendingPaymentsAmount.toLocaleString('en-IN')}`,
      subtext: `${stats.pendingPaymentsCount} pending/overdue receipts`,
      icon: CreditCard,
      cardClass: 'bg-card border-border hover:border-danger/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-danger',
      iconClass: 'text-danger',
      targetTab: 'payments',
    },
    {
      label: 'Upcoming Renewals',
      value: String(stats.renewalsDueSoon.length),
      subtext: 'Due within next 30 days',
      icon: Briefcase,
      cardClass: 'bg-card border-border hover:border-warning/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-warning',
      iconClass: 'text-warning',
      targetTab: 'payments',
    },
    {
      label: 'Sales Performance',
      value: `${stats.conversionRate}%`,
      subtext: `${advisors.length} advisor(s) · ${stats.openClaims.length} open claims`,
      icon: ShieldAlert,
      cardClass: 'bg-card border-border hover:border-primary/50',
      labelClass: 'text-muted-foreground',
      valueClass: 'text-foreground',
      iconClass: 'text-accent',
      targetTab: 'reports',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Welcome + Quick Actions */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground">
            Advisory CRM Executive Dashboard
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Live telemetry across leads, customers, policies, payments, claims &amp;{' '}
            {grievancesCount} tickets, and {files.length} vault files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenNewLead}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Lead</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('customers')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap"
          >
            <span>Customers</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('payments')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap"
          >
            <span>Payments</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('calculator')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap"
          >
            <span>Calculator</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('reports')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-primary hover:text-primary cursor-pointer whitespace-nowrap"
          >
            <span>Reports</span>
          </button>
          <a
            href="/api/download-project.zip"
            download="revinsure-project.zip"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>ZIP Backup</span>
          </a>
        </div>
      </div>

      {/* Colorful 12-Metric Executive KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigateTab(card.targetTab)}
              className={`text-left border rounded-lg p-4 transition-colors cursor-pointer space-y-1 ${card.cardClass}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-semibold truncate ${card.labelClass}`}>
                  {card.label}
                </span>
                <Icon className={`w-4 h-4 shrink-0 ${card.iconClass}`} aria-hidden="true" />
              </div>
              <div className={`font-heading text-xl sm:text-2xl tabular-nums ${card.valueClass}`}>
                {card.value}
              </div>
              <div className={`text-[11px] truncate tabular-nums opacity-85 ${card.labelClass}`}>
                {card.subtext}
              </div>
            </button>
          );
        })}
      </div>

      {/* Lead Dashboard Kanban Board View */}
      <div className="bg-card border border-border rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-heading text-base sm:text-lg text-foreground flex items-center gap-2">
              <Kanban className="w-5 h-5 text-accent" aria-hidden="true" />
              <span>Lead Stage Kanban Board</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              Drag and drop leads between New, Contacted, KYC &amp; Medical,
              Negotiation, and Closed stages directly from your dashboard.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={dashboardPriorityFilter}
              onChange={(e) =>
                setDashboardPriorityFilter(
                  e.target.value as 'all' | LeadPriority
                )
              }
              aria-label="Filter dashboard leads by priority"
              className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground cursor-pointer"
            >
              <option value="all">All Priorities</option>
              <option value="high">High Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="low">Low Priority</option>
            </select>

            {dashboardTagFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setDashboardTagFilter('all')}
                className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-accent text-accent bg-accent/5 hover:bg-accent/10 cursor-pointer"
              >
                Clear Tag: {leadTagsById[dashboardTagFilter]?.name || 'Filter'}
              </button>
            )}

            <div
              role="group"
              aria-label="Dashboard lead view switcher"
              className="inline-flex rounded-md bg-muted border border-border p-0.5"
            >
              <button
                type="button"
                onClick={() => setDashboardBoardMode('kanban')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  dashboardBoardMode === 'kanban'
                    ? 'bg-navy text-navy-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Kanban className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Kanban Board</span>
              </button>
              <button
                type="button"
                onClick={() => setDashboardBoardMode('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer ${
                  dashboardBoardMode === 'list'
                    ? 'bg-navy text-navy-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <LayoutList className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Compact List</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab('pipeline')}
              className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent hover:text-accent cursor-pointer whitespace-nowrap"
            >
              Full Lead Pipeline →
            </button>
          </div>
        </div>

        {dashboardBoardMode === 'kanban' ? (
          <LeadKanbanBoard
            leads={dashboardBoardLeads}
            leadScores={leadScoresById}
            leadTagsById={leadTagsById}
            selectedLeadId={selectedLeadId}
            todayStr={todayStr}
            isAdmin={isAdmin}
            movingLeadId={movingLeadId}
            updatingPriorityLeadId={updatingPriorityLeadId}
            onSelectLead={onSelectLead}
            onFilterByTag={(tagId) =>
              setDashboardTagFilter((prev) => (prev === tagId ? 'all' : tagId))
            }
            onMoveLeadStage={onMoveLeadStage}
            onUpdateLeadPriority={onUpdateLeadPriority}
            onQuickCompleteFollowUp={onQuickCompleteFollowUp}
            onOpenWhatsApp={onOpenWhatsApp}
            onOpenAddLead={onOpenNewLead}
            onDeleteLead={onDeleteLead}
          />
        ) : dashboardBoardLeads.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted-foreground border border-dashed border-border rounded-md">
            No leads match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto border border-border rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                  <th className="py-2.5 px-3">Prospect</th>
                  <th className="py-2.5 px-3">Priority</th>
                  <th className="py-2.5 px-3">Plan &amp; Cover</th>
                  <th className="py-2.5 px-3">Stage</th>
                  <th className="py-2.5 px-3 text-right">Score</th>
                  <th className="py-2.5 px-3 text-right">Follow-Up</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboardBoardLeads.slice(0, 10).map((lead) => {
                  const priority = lead.priority || 'medium';
                  const canEditPriority =
                    isAdmin ||
                    (lead.stage !== 'issued' && lead.stage !== 'lost');
                  const priorityClass =
                    priority === 'high'
                      ? 'bg-danger/10 text-danger border-danger/35'
                      : priority === 'medium'
                        ? 'bg-warning/10 text-warning border-warning/35'
                        : 'bg-muted text-muted-foreground border-border';

                  return (
                    <tr
                      key={lead.id}
                      onClick={() => onSelectLead(lead.id)}
                      className="hover:bg-muted/40 cursor-pointer"
                    >
                      <td className="py-2.5 px-3 font-semibold text-foreground">
                        {lead.fullName}
                      </td>
                      <td
                        className="py-2.5 px-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {onUpdateLeadPriority && canEditPriority ? (
                          <select
                            value={priority}
                            disabled={updatingPriorityLeadId === lead.id}
                            aria-label={`Priority for ${lead.fullName}`}
                            onChange={(e) => {
                              const next = e.target.value as LeadPriority;
                              if (next !== priority) {
                                void onUpdateLeadPriority(lead, next);
                              }
                            }}
                            className={`px-2 py-0.5 text-[11px] font-bold rounded border cursor-pointer disabled:opacity-60 ${priorityClass}`}
                          >
                            <option value="high">High</option>
                            <option value="medium">Medium</option>
                            <option value="low">Low</option>
                          </select>
                        ) : (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-bold rounded border capitalize ${priorityClass}`}
                          >
                            {priority}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-muted-foreground tabular-nums">
                        {lead.planName} · ₹{lead.coverCrore} Cr
                      </td>
                      <td className="py-2.5 px-3 capitalize font-medium text-accent">
                        {lead.stage.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums text-foreground">
                        {leadScoresById[lead.id]?.score ?? 1}/100
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-muted-foreground">
                        {lead.nextFollowUp || '—'}
                      </td>
                      <td
                        className="py-2.5 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <a
                            href={`tel:${(lead.phone || '').replace(/[^\d+]/g, '')}`}
                            title={`Call ${lead.fullName}`}
                            aria-label={`Call ${lead.fullName}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-navy text-navy-foreground hover:opacity-95"
                          >
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span>Call</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => onOpenWhatsApp(lead)}
                            title={`WhatsApp ${lead.fullName}`}
                            aria-label={`WhatsApp ${lead.fullName}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-whatsapp text-whatsapp-foreground hover:opacity-95 cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" aria-hidden="true" />
                            <span>WA</span>
                          </button>
                          {onDeleteLead && (
                            <button
                              type="button"
                              onClick={() => void onDeleteLead(lead.id)}
                              aria-label={`Delete lead ${lead.fullName}`}
                              className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Incoming Leads by Date & Product Category (Recharts) */}
      <IncomingLeadsCharts
        leads={leads}
        products={products}
        todayStr={todayStr}
      />

      {/* Visual Advisor Performance Dashboard (Recharts) */}
      <AdvisorPerformanceCharts
        leads={leads}
        policies={policies}
        advisors={advisors}
        todayStr={todayStr}
        onSelectLead={onSelectLead}
      />

      {/* Today's Follow-Ups & Renewal Priorities */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/50 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-warning" aria-hidden="true" />
                <span>Priority Follow-Ups ({stats.dueFollowUps.length})</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('calendar')}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Calendar
              </button>
            </div>
            {stats.dueFollowUps.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                All scheduled callbacks are on track for today.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {stats.dueFollowUps.slice(0, 4).map((lead) => {
                  const priority = lead.priority || 'medium';
                  return (
                    <button
                      key={lead.id}
                      type="button"
                      onClick={() => onSelectLead(lead.id)}
                      className="w-full text-left px-4 py-3 hover:bg-muted/40 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-foreground truncate">
                            {lead.fullName}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-bold rounded border capitalize shrink-0 ${
                              priority === 'high'
                                ? 'bg-danger/10 text-danger border-danger/35'
                                : priority === 'medium'
                                  ? 'bg-warning/10 text-warning border-warning/35'
                                  : 'bg-muted text-muted-foreground border-border'
                            }`}
                          >
                            {priority}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {lead.planName} · {lead.reminderTime || 'Due'}
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold tabular-nums shrink-0 ${
                          (lead.nextFollowUp || '') < todayStr
                            ? 'text-danger'
                            : 'text-warning'
                        }`}
                      >
                        {lead.nextFollowUp}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="bg-card border border-border rounded-lg overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-muted/50 flex items-center justify-between">
              <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <FolderOpen className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>Upcoming Policy Renewals ({stats.renewalsDueSoon.length})</span>
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab('policies')}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer"
              >
                Manage All
              </button>
            </div>
            {stats.renewalsDueSoon.length === 0 ? (
              <div className="p-4 text-xs text-muted-foreground">
                No policy renewals due within the next 30 days. Add issued
                policies under Policies &amp; Renewals.
              </div>
            ) : (
              <div className="divide-y divide-border">
                {stats.renewalsDueSoon.slice(0, 4).map((pol) => (
                  <div
                    key={pol.id}
                    className="px-4 py-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground truncate">
                        {pol.customerName} · {pol.policyNumber}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate tabular-nums">
                        ₹{pol.annualPremium.toLocaleString('en-IN')}/yr · {pol.planName}
                      </div>
                    </div>
                    <span
                      className={`font-semibold tabular-nums shrink-0 ${
                        pol.nextDueDate < todayStr ? 'text-danger' : 'text-warning'
                      }`}
                    >
                      {pol.nextDueDate}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
      </div>
    </div>
  );
}

import { FormEvent, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Calculator,
  Download,
  IndianRupee,
  RefreshCw,
  Send,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import {
  AdvisorProfileRecord,
  DEFAULT_ALL_CATEGORY_PRODUCTS,
  InsuranceProductRecord,
  LeadRecord,
  PolicyPaymentRecord,
  PolicyRecord,
} from '../services/crmService';
import {
  CommissionAnalysisContext,
  CommissionChatAction,
  CommissionChatHighlight,
  sendCommissionAnalysisChat,
} from '../services/googleWorkspaceService';
import { CrmTab } from './CrmSideNav';

interface CommissionAnalysisChatPanelProps {
  user: User;
  leads: LeadRecord[];
  policies: PolicyRecord[];
  payments: PolicyPaymentRecord[];
  products: InsuranceProductRecord[];
  advisors: AdvisorProfileRecord[];
  todayStr: string;
  isAdmin: boolean;
  onNavigateTab: (tab: CrmTab) => void;
  onNotify: (msg: string) => void;
  onError: (msg: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

interface ChatEntry {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  highlights?: CommissionChatHighlight[];
  recommendedActions?: CommissionChatAction[];
  followUpPrompts?: string[];
}

const STARTER_PROMPTS = [
  'Break down my earned commission vs. projected pipeline commission by plan and highlight my highest-yield products.',
  'Which policies are at lapse or renewal risk, and how much commission exposure can I protect this week?',
  'How can I earn ₹1,50,000 more in Year-1 commission this quarter using my active leads and product mix?',
  'Compare advisor-wise commission yield and suggest which leads to prioritize for maximum payout.',
];

function formatInr(value: number): string {
  return `₹${Math.round(value || 0).toLocaleString('en-IN')}`;
}

export function CommissionAnalysisChatPanel({
  user,
  leads,
  policies,
  payments,
  products,
  advisors,
  todayStr,
  isAdmin,
  onNavigateTab,
  onNotify,
  onError,
  onAudit,
}: CommissionAnalysisChatPanelProps) {
  const [advisorScope, setAdvisorScope] = useState<string>('all');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState('');
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  const catalogRates = useMemo(() => {
    const sourceList =
      products.length > 0
        ? products.map((p) => ({
            name: p.name,
            category: p.category,
            commissionRatePct: p.commissionRatePct ?? 18,
            startingPremiumMonthly: p.startingPremiumMonthly || 1000,
          }))
        : DEFAULT_ALL_CATEGORY_PRODUCTS.map((p) => ({
            name: p.name,
            category: p.category,
            commissionRatePct: p.commissionRatePct ?? 18,
            startingPremiumMonthly: p.startingPremiumMonthly || 1000,
          }));
    return sourceList;
  }, [products]);

  const findCatalogRate = (planName: string): number => {
    const norm = planName.trim().toLowerCase();
    const exact = catalogRates.find((p) => p.name.toLowerCase() === norm);
    if (exact) return exact.commissionRatePct;
    const partial = catalogRates.find(
      (p) =>
        norm.includes(p.name.toLowerCase()) || p.name.toLowerCase().includes(norm)
    );
    if (partial) return partial.commissionRatePct;
    if (norm.includes('term') || norm.includes('raksha')) return 24;
    if (norm.includes('ulip') || norm.includes('rakshak')) return 14;
    if (norm.includes('annuity') || norm.includes('pension')) return 12;
    if (norm.includes('guarantee') || norm.includes('sanchay')) return 18;
    return 18;
  };

  const advisorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const adv of advisors) {
      if (adv.uid && adv.displayName) {
        map.set(adv.uid, adv.displayName);
      }
    }
    for (const pol of policies) {
      if (pol.assignedToUid && pol.assignedToName) {
        map.set(pol.assignedToUid, pol.assignedToName);
      }
    }
    for (const lead of leads) {
      if (lead.assignedToUid && lead.assignedToName) {
        map.set(lead.assignedToUid, lead.assignedToName);
      }
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [advisors, policies, leads]);

  const scopedPolicies = useMemo(() => {
    if (advisorScope === 'all') return policies;
    return policies.filter(
      (p) => p.assignedToUid === advisorScope || p.createdByUid === advisorScope
    );
  }, [policies, advisorScope]);

  const scopedLeads = useMemo(() => {
    if (advisorScope === 'all') return leads;
    return leads.filter(
      (l) => l.assignedToUid === advisorScope || l.createdByUid === advisorScope
    );
  }, [leads, advisorScope]);

  const scopedPayments = useMemo(() => {
    if (advisorScope === 'all') return payments;
    return payments.filter(
      (p) => p.assignedToUid === advisorScope || p.createdByUid === advisorScope
    );
  }, [payments, advisorScope]);

  const analytics = useMemo(() => {
    const activePolicies = scopedPolicies.filter((p) => p.status === 'active');
    const totalAnnualPremium = scopedPolicies.reduce(
      (acc, p) => acc + (p.annualPremium || 0),
      0
    );
    const totalCommissionEarned = scopedPolicies.reduce(
      (acc, p) => acc + (p.commissionEarned || 0),
      0
    );
    const averageCommissionRatePct =
      totalAnnualPremium > 0
        ? Number(((totalCommissionEarned / totalAnnualPremium) * 100).toFixed(1))
        : 0;

    const openLeads = scopedLeads.filter(
      (l) => l.stage !== 'issued' && l.stage !== 'lost'
    );
    const projectedPipelineCommission = openLeads.reduce((acc, l) => {
      const annual = (l.estimatedMonthly || 0) * 12;
      const rate = findCatalogRate(l.planName);
      return acc + Math.round((annual * rate) / 100);
    }, 0);

    const atRiskPolicies = scopedPolicies.filter(
      (p) =>
        p.status === 'grace_period' ||
        p.status === 'lapsed' ||
        (p.status === 'active' && p.nextDueDate && p.nextDueDate < todayStr)
    );
    const atRiskCommissionExposure = atRiskPolicies.reduce(
      (acc, p) => acc + (p.commissionEarned || 0),
      0
    );

    const paidReceiptsTotal = scopedPayments
      .filter((p) => p.status === 'paid')
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const overdueReceiptsTotal = scopedPayments
      .filter(
        (p) =>
          p.status === 'overdue' ||
          (p.status === 'pending' && p.dueDate && p.dueDate < todayStr)
      )
      .reduce((acc, p) => acc + (p.amount || 0), 0);

    // Plan breakdown
    const planMap = new Map<
      string,
      {
        planName: string;
        policiesCount: number;
        annualPremium: number;
        commissionEarned: number;
        projectedCommission: number;
        catalogRatePct: number;
      }
    >();

    for (const pol of scopedPolicies) {
      const key = pol.planName || 'Standard Life Plan';
      const cur = planMap.get(key) || {
        planName: key,
        policiesCount: 0,
        annualPremium: 0,
        commissionEarned: 0,
        projectedCommission: 0,
        catalogRatePct: findCatalogRate(key),
      };
      cur.policiesCount += 1;
      cur.annualPremium += pol.annualPremium || 0;
      cur.commissionEarned += pol.commissionEarned || 0;
      planMap.set(key, cur);
    }

    for (const lead of openLeads) {
      const key = lead.planName || 'Sampoorna Raksha Supreme';
      const cur = planMap.get(key) || {
        planName: key,
        policiesCount: 0,
        annualPremium: 0,
        commissionEarned: 0,
        projectedCommission: 0,
        catalogRatePct: findCatalogRate(key),
      };
      const annual = (lead.estimatedMonthly || 0) * 12;
      cur.projectedCommission += Math.round((annual * cur.catalogRatePct) / 100);
      planMap.set(key, cur);
    }

    const byPlan = Array.from(planMap.values())
      .map((item) => ({
        ...item,
        effectiveRatePct:
          item.annualPremium > 0
            ? Number(((item.commissionEarned / item.annualPremium) * 100).toFixed(1))
            : item.catalogRatePct,
      }))
      .sort(
        (a, b) =>
          b.commissionEarned +
          b.projectedCommission -
          (a.commissionEarned + a.projectedCommission)
      );

    // Advisor breakdown
    const advMap = new Map<
      string,
      {
        advisorName: string;
        policiesCount: number;
        annualPremium: number;
        commissionEarned: number;
        openLeadsCount: number;
        projectedPipelineCommission: number;
      }
    >();

    for (const pol of scopedPolicies) {
      const key = pol.assignedToName || 'Advisor';
      const cur = advMap.get(key) || {
        advisorName: key,
        policiesCount: 0,
        annualPremium: 0,
        commissionEarned: 0,
        openLeadsCount: 0,
        projectedPipelineCommission: 0,
      };
      cur.policiesCount += 1;
      cur.annualPremium += pol.annualPremium || 0;
      cur.commissionEarned += pol.commissionEarned || 0;
      advMap.set(key, cur);
    }

    for (const lead of openLeads) {
      const key = lead.assignedToName || 'Unassigned';
      const cur = advMap.get(key) || {
        advisorName: key,
        policiesCount: 0,
        annualPremium: 0,
        commissionEarned: 0,
        openLeadsCount: 0,
        projectedPipelineCommission: 0,
      };
      const annual = (lead.estimatedMonthly || 0) * 12;
      const rate = findCatalogRate(lead.planName);
      cur.openLeadsCount += 1;
      cur.projectedPipelineCommission += Math.round((annual * rate) / 100);
      advMap.set(key, cur);
    }

    const byAdvisor = Array.from(advMap.values()).sort(
      (a, b) =>
        b.commissionEarned +
        b.projectedPipelineCommission -
        (a.commissionEarned + a.projectedPipelineCommission)
    );

    // Month breakdown
    const monthMap = new Map<
      string,
      { month: string; policiesCount: number; annualPremium: number; commissionEarned: number }
    >();
    for (const pol of scopedPolicies) {
      const mk = (pol.issueDate || todayStr).slice(0, 7);
      const cur = monthMap.get(mk) || {
        month: mk,
        policiesCount: 0,
        annualPremium: 0,
        commissionEarned: 0,
      };
      cur.policiesCount += 1;
      cur.annualPremium += pol.annualPremium || 0;
      cur.commissionEarned += pol.commissionEarned || 0;
      monthMap.set(mk, cur);
    }
    const byMonth = Array.from(monthMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    return {
      summary: {
        totalPolicies: scopedPolicies.length,
        activePolicies: activePolicies.length,
        totalAnnualPremium,
        totalCommissionEarned,
        averageCommissionRatePct,
        projectedPipelineCommission,
        openLeadsCount: openLeads.length,
        atRiskPoliciesCount: atRiskPolicies.length,
        atRiskCommissionExposure,
        paidReceiptsTotal,
        overdueReceiptsTotal,
      },
      byPlan,
      byAdvisor,
      byMonth,
      atRiskPolicies: atRiskPolicies.slice(0, 12).map((p) => ({
        policyNumber: p.policyNumber,
        customerName: p.customerName,
        planName: p.planName,
        status: p.status,
        nextDueDate: p.nextDueDate,
        annualPremium: p.annualPremium,
        commissionEarned: p.commissionEarned,
      })),
    };
  }, [scopedPolicies, scopedLeads, scopedPayments, catalogRates, todayStr]);

  const commissionContext: CommissionAnalysisContext = useMemo(
    () => ({
      scopeLabel:
        advisorScope === 'all'
          ? isAdmin
            ? 'All CRM Advisors'
            : 'My Portfolio Scope'
          : advisorOptions.find((a) => a.uid === advisorScope)?.name || 'Selected Advisor',
      todayDate: todayStr,
      summary: analytics.summary,
      byPlan: analytics.byPlan.slice(0, 12).map((p) => ({
        planName: p.planName,
        policiesCount: p.policiesCount,
        annualPremium: p.annualPremium,
        commissionEarned: p.commissionEarned,
        effectiveRatePct: p.effectiveRatePct,
        catalogRatePct: p.catalogRatePct,
      })),
      byAdvisor: analytics.byAdvisor.slice(0, 12),
      byMonth: analytics.byMonth.slice(-12),
      atRiskPolicies: analytics.atRiskPolicies,
      productRates: catalogRates.slice(0, 16),
    }),
    [advisorScope, advisorOptions, analytics, catalogRates, isAdmin, todayStr]
  );

  const chartData = useMemo(
    () =>
      analytics.byPlan.slice(0, 6).map((p) => ({
        plan: p.planName.length > 16 ? `${p.planName.slice(0, 15)}…` : p.planName,
        earned: p.commissionEarned,
        projected: p.projectedCommission,
      })),
    [analytics.byPlan]
  );

  const scrollToBottom = () => {
    window.setTimeout(() => {
      if (chatScrollRef.current) {
        chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
      }
    }, 40);
  };

  const handleSendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setChatError('');
    onError('');

    const userMsg: ChatEntry = {
      id: `usr_${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    const historyPayload = messages.slice(-10).map((m) => ({
      role: m.role,
      text: m.text,
    }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);
    scrollToBottom();

    try {
      const res = await sendCommissionAnalysisChat(user, {
        message: trimmed,
        history: historyPayload,
        commissionContext,
      });

      const modelMsg: ChatEntry = {
        id: `ai_${Date.now()}`,
        role: 'model',
        text: res.reply || 'Analysis completed.',
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        highlights: Array.isArray(res.highlights) ? res.highlights : [],
        recommendedActions: Array.isArray(res.recommendedActions)
          ? res.recommendedActions
          : [],
        followUpPrompts: Array.isArray(res.followUpPrompts)
          ? res.followUpPrompts
          : [],
      };

      setMessages((prev) => [...prev, modelMsg]);
      onAudit?.(
        'Commission Analysis Chat',
        commissionContext.scopeLabel,
        trimmed.slice(0, 120)
      );
      scrollToBottom();
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'Unable to run commission analysis right now.';
      setChatError(errMsg);
      onError(errMsg);
    } finally {
      setSending(false);
    }
  };

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault();
    void handleSendPrompt(input);
  };

  const handleExportTranscript = () => {
    if (messages.length === 0) return;
    const lines = [
      `REVINSURE Commission Analysis Transcript (${todayStr})`,
      `Scope: ${commissionContext.scopeLabel}`,
      `Earned Commission: ${formatInr(analytics.summary.totalCommissionEarned)} | Projected Pipeline: ${formatInr(analytics.summary.projectedPipelineCommission)} | Avg Yield: ${analytics.summary.averageCommissionRatePct}%`,
      '',
      ...messages.flatMap((m) => [
        `[${m.timestamp}] ${m.role === 'user' ? 'Advisor' : 'Commission Analyst'}:`,
        m.text,
        ...(m.highlights?.map((h) => `  - ${h.label}: ${h.value} (${h.detail})`) || []),
        '',
      ]),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `revinsure-commission-analysis-${todayStr}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Downloaded commission analysis transcript.');
  };

  const moduleLabel = (mod: CommissionChatAction['targetModule']): string => {
    if (mod === 'policies') return 'Open Policies';
    if (mod === 'payments') return 'Open Payments';
    if (mod === 'pipeline') return 'Open Leads';
    if (mod === 'products') return 'Open Products';
    return 'Open Calculator';
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <IndianRupee className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-heading text-foreground">
              Commission Analysis Chat
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>Live Firestore Policy &amp; Pipeline Math</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.summary.totalPolicies} Issued Policies</span>
            <span aria-hidden="true">·</span>
            <span>{analytics.summary.openLeadsCount} Open Pipeline Leads</span>
            <span aria-hidden="true">·</span>
            <span>Gemini 4 Hydrogen Analyst</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {advisorOptions.length > 0 && (
            <select
              value={advisorScope}
              onChange={(e) => setAdvisorScope(e.target.value)}
              aria-label="Filter commission analysis by advisor"
              className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
            >
              <option value="all">
                {isAdmin ? 'All CRM Advisors' : 'Full Visible Book'}
              </option>
              {advisorOptions.map((adv) => (
                <option key={adv.uid} value={adv.uid}>
                  {adv.name}
                </option>
              ))}
            </select>
          )}

          {messages.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportTranscript}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export Chat</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  setChatError('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-danger whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Thread</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4-Metric Tabular Commission Summary Strip */}
      <div className="bg-card border border-border rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-muted-foreground">Earned Commission (Issued)</div>
          <div className="text-2xl font-heading text-success mt-1 tabular-nums">
            {formatInr(analytics.summary.totalCommissionEarned)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
            On {formatInr(analytics.summary.totalAnnualPremium)} annual premium
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-muted-foreground">Projected Pipeline Commission</div>
          <div className="text-2xl font-heading text-accent mt-1 tabular-nums">
            {formatInr(analytics.summary.projectedPipelineCommission)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
            Across {analytics.summary.openLeadsCount} active leads
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-muted-foreground">Blended Commission Yield</div>
          <div className="text-2xl font-heading text-foreground mt-1 tabular-nums">
            {analytics.summary.averageCommissionRatePct}%
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
            {analytics.summary.activePolicies} active / {analytics.summary.totalPolicies} total
          </div>
        </div>

        <div className="p-4 sm:p-5">
          <div className="text-xs text-muted-foreground">At-Risk Renewal Commission</div>
          <div
            className={`text-2xl font-heading mt-1 tabular-nums ${
              analytics.summary.atRiskPoliciesCount > 0
                ? 'text-danger'
                : 'text-foreground'
            }`}
          >
            {formatInr(analytics.summary.atRiskCommissionExposure)}
          </div>
          <div className="text-[11px] text-muted-foreground mt-1 tabular-nums">
            {analytics.summary.atRiskPoliciesCount} grace, lapsed or past-due policies
          </div>
        </div>
      </div>

      {/* Main Split: Left Commission Breakdown & Right Interactive AI Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 5 Cols: Live Plan Mix Chart + Table */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-card border border-border rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-accent shrink-0" aria-hidden="true" />
                <h3 className="text-sm font-heading text-foreground">
                  Earned vs. Projected by Plan
                </h3>
              </div>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {analytics.byPlan.length} plans
              </span>
            </div>

            {chartData.length === 0 ? (
              <div className="py-8 text-center space-y-2 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  No issued policies or active leads in this scope yet.
                </p>
                <div className="flex items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigateTab('calculator')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Open Quote Calculator
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('policies')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-md border border-border bg-background text-foreground whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Issue First Policy
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ top: 8, right: 8, left: 0, bottom: 8 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#d5dce5" />
                      <XAxis
                        dataKey="plan"
                        tick={{ fontSize: 10, fill: '#475569' }}
                        interval={0}
                      />
                      <YAxis
                        tick={{ fontSize: 10, fill: '#475569' }}
                        tickFormatter={(v: number) =>
                          v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`
                        }
                      />
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          formatInr(Number(value) || 0),
                          name === 'earned' ? 'Earned' : 'Projected',
                        ]}
                      />
                      <Bar
                        dataKey="earned"
                        name="earned"
                        fill="#15803d"
                        radius={[3, 3, 0, 0]}
                      />
                      <Bar
                        dataKey="projected"
                        name="projected"
                        fill="#1e3a8a"
                        radius={[3, 3, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto border-t border-border pt-3">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-muted-foreground border-b border-border">
                        <th className="py-2 pr-2 font-semibold">Plan</th>
                        <th className="py-2 px-2 text-right font-semibold">Rate</th>
                        <th className="py-2 px-2 text-right font-semibold">Earned</th>
                        <th className="py-2 pl-2 text-right font-semibold">Pipeline</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {analytics.byPlan.slice(0, 6).map((row) => (
                        <tr key={row.planName}>
                          <td className="py-2 pr-2 font-medium text-foreground truncate max-w-[140px]">
                            {row.planName}
                          </td>
                          <td className="py-2 px-2 text-right text-muted-foreground tabular-nums">
                            {row.effectiveRatePct}%
                          </td>
                          <td className="py-2 px-2 text-right font-semibold text-success tabular-nums">
                            {formatInr(row.commissionEarned)}
                          </td>
                          <td className="py-2 pl-2 text-right font-semibold text-accent tabular-nums">
                            {formatInr(row.projectedCommission)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Starter Prompts */}
          <div className="bg-card border border-border rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <h3 className="text-sm font-heading text-foreground">
                Quick Commission Questions
              </h3>
            </div>
            <div className="space-y-2">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendPrompt(prompt)}
                  className="w-full text-left px-3 py-2.5 text-xs text-foreground bg-background border border-border rounded-md hover:border-accent transition-colors disabled:opacity-50 cursor-pointer flex items-center justify-between gap-2"
                >
                  <span className="leading-snug">{prompt}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right 7 Cols: Interactive Multi-Turn AI Chat */}
        <div className="lg:col-span-7 bg-card border border-border rounded-lg flex flex-col min-h-[560px] max-h-[760px]">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="text-sm font-heading text-foreground truncate">
                Advisor Commission Analyst
              </span>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
              {commissionContext.scopeLabel} · {todayStr}
            </span>
          </div>

          {/* Chat Feed */}
          <div
            ref={chatScrollRef}
            className="flex-1 overflow-y-auto p-5 space-y-5"
          >
            {messages.length === 0 ? (
              <div className="py-10 text-center max-w-md mx-auto space-y-3">
                <div className="w-10 h-10 mx-auto rounded-lg bg-navy text-navy-foreground flex items-center justify-center">
                  <IndianRupee className="w-5 h-5" aria-hidden="true" />
                </div>
                <h4 className="text-sm font-heading text-foreground">
                  Ask anything about your insurance commissions
                </h4>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Query earned Year-1 commissions, compare product payout rates across
                  Tata AIA and partner plans, calculate monthly target gaps, or spot
                  lapse-risk policies affecting renewals.
                </p>
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={sending}
                    onClick={() => void handleSendPrompt(STARTER_PROMPTS[0])}
                    className="px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Analyze My Commission Book
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('products')}
                    className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    View Product Rates
                  </button>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-lg px-4 py-3 text-xs sm:text-[13px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-navy text-navy-foreground'
                        : 'bg-background border border-border text-foreground space-y-3'
                    }`}
                  >
                    <div className="whitespace-pre-line">{msg.text}</div>

                    {msg.role === 'model' &&
                      msg.highlights &&
                      msg.highlights.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-border">
                          {msg.highlights.map((hl, idx) => (
                            <div key={`${msg.id}_hl_${idx}`} className="py-1">
                              <div className="text-[11px] text-muted-foreground">
                                {hl.label}
                              </div>
                              <div className="text-sm font-heading text-foreground tabular-nums">
                                {hl.value}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {hl.detail}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                    {msg.role === 'model' &&
                      msg.recommendedActions &&
                      msg.recommendedActions.length > 0 && (
                        <div className="pt-2 border-t border-border space-y-2">
                          <div className="text-[11px] font-semibold text-muted-foreground">
                            Recommended Next Actions
                          </div>
                          <div className="space-y-1.5">
                            {msg.recommendedActions.map((act) => (
                              <div
                                key={act.id}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-1.5"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-foreground">
                                    {act.title}
                                  </div>
                                  <div className="text-[11px] text-muted-foreground">
                                    {act.impact}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onNavigateTab(act.targetModule)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-md border border-border bg-card text-foreground hover:border-primary whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {act.targetModule === 'calculator' && (
                                    <Calculator className="w-3 h-3" aria-hidden="true" />
                                  )}
                                  <span>{moduleLabel(act.targetModule)}</span>
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {msg.role === 'model' &&
                      msg.followUpPrompts &&
                      msg.followUpPrompts.length > 0 && (
                        <div className="pt-2 border-t border-border flex flex-wrap gap-2">
                          {msg.followUpPrompts.map((fp) => (
                            <button
                              key={fp}
                              type="button"
                              disabled={sending}
                              onClick={() => void handleSendPrompt(fp)}
                              className="px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-border bg-card text-foreground hover:border-accent disabled:opacity-50 cursor-pointer text-left"
                            >
                              {fp}
                            </button>
                          ))}
                        </div>
                      )}
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 px-1 tabular-nums">
                    {msg.role === 'user' ? 'You' : 'Analyst'} · {msg.timestamp}
                  </span>
                </div>
              ))
            )}

            {sending && (
              <div className="flex items-start">
                <div className="bg-background border border-border rounded-lg px-4 py-3 text-xs text-muted-foreground">
                  Analyzing policy premiums, commission rates, and pipeline potential...
                </div>
              </div>
            )}

            {chatError && (
              <div className="bg-danger/5 border border-danger/35 rounded-lg p-3 text-xs text-danger flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{chatError}</span>
              </div>
            )}
          </div>

          {/* Input Composer */}
          <form
            onSubmit={handleFormSubmit}
            className="p-4 border-t border-border bg-background/60 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={sending}
              placeholder="Ask about commission yield, ₹ targets, plan mix, or renewal exposure..."
              aria-label="Ask a commission analysis question"
              className="flex-1 px-3.5 py-2.5 text-xs sm:text-sm bg-card border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{sending ? 'Analyzing...' : 'Analyze'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

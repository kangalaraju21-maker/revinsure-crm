import { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Filter, TrendingUp } from 'lucide-react';
import {
  AdvisorProfileRecord,
  LeadRecord,
  LeadStage,
  PolicyRecord,
} from '../services/crmService';

interface AdvisorPerformanceChartsProps {
  leads: LeadRecord[];
  policies: PolicyRecord[];
  advisors: AdvisorProfileRecord[];
  todayStr: string;
  onSelectLead?: (leadId: string) => void;
}

const STAGE_ORDER: LeadStage[] = [
  'new',
  'contacted',
  'kyc_medical',
  'quote_sent',
  'issued',
];

const STAGE_LABELS: Record<LeadStage, string> = {
  new: 'New',
  contacted: 'Contacted',
  kyc_medical: 'KYC & Med',
  quote_sent: 'Negotiation',
  issued: 'Issued',
  lost: 'Lost',
};

function getRollingMonthKeys(todayStr: string, monthsCount: number) {
  const [yStr, mStr] = todayStr.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIdx = (Number(mStr) || new Date().getMonth() + 1) - 1;
  const result: Array<{ key: string; label: string }> = [];
  for (let offset = monthsCount - 1; offset >= 0; offset--) {
    const d = new Date(year, monthIdx - offset, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', {
      month: 'short',
      year: '2-digit',
    });
    result.push({ key, label });
  }
  return result;
}

function getLeadMonthKey(lead: LeadRecord, fallbackToday: string): string {
  if (lead.createdAt && typeof lead.createdAt.toDate === 'function') {
    const d = lead.createdAt.toDate();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  if (lead.nextFollowUp && /^\d{4}-\d{2}/.test(lead.nextFollowUp)) {
    return lead.nextFollowUp.slice(0, 7);
  }
  return fallbackToday.slice(0, 7);
}

export function AdvisorPerformanceCharts({
  leads,
  policies,
  advisors,
  todayStr,
}: AdvisorPerformanceChartsProps) {
  const [selectedAdvisorUid, setSelectedAdvisorUid] = useState<string>('all');
  const [monthWindow, setMonthWindow] = useState<6 | 12>(6);

  const advisorDirectory = useMemo(() => {
    const map = new Map<string, string>();
    for (const adv of advisors) {
      map.set(adv.uid, adv.displayName);
    }
    for (const l of leads) {
      if (l.assignedToUid && !map.has(l.assignedToUid)) {
        map.set(l.assignedToUid, l.assignedToName || 'Advisor');
      }
    }
    for (const p of policies) {
      if (p.assignedToUid && !map.has(p.assignedToUid)) {
        map.set(p.assignedToUid, p.assignedToName || 'Advisor');
      }
    }
    return Array.from(map.entries()).map(([uid, name]) => ({ uid, name }));
  }, [advisors, leads, policies]);

  const scopedLeads = useMemo(() => {
    if (selectedAdvisorUid === 'all') return leads;
    return leads.filter((l) => l.assignedToUid === selectedAdvisorUid);
  }, [leads, selectedAdvisorUid]);

  const scopedPolicies = useMemo(() => {
    if (selectedAdvisorUid === 'all') return policies;
    return policies.filter((p) => p.assignedToUid === selectedAdvisorUid);
  }, [policies, selectedAdvisorUid]);

  const summary = useMemo(() => {
    const totalManaged = scopedLeads.length;
    const issuedLeadCount = scopedLeads.filter(
      (l) => l.stage === 'issued'
    ).length;
    const lostLeadCount = scopedLeads.filter((l) => l.stage === 'lost').length;
    const activeCount = totalManaged - issuedLeadCount - lostLeadCount;

    const conversionRate =
      totalManaged > 0
        ? Math.round((issuedLeadCount / totalManaged) * 1000) / 10
        : 0;
    const closedTotal = issuedLeadCount + lostLeadCount;
    const winRate =
      closedTotal > 0 ? Math.round((issuedLeadCount / closedTotal) * 100) : 0;

    const policiesSold = scopedPolicies.length;
    const totalAnnualPremium = scopedPolicies.reduce(
      (acc, p) => acc + (p.annualPremium || 0),
      0
    );
    const totalCommission = scopedPolicies.reduce(
      (acc, p) => acc + (p.commissionEarned || 0),
      0
    );
    const avgTicketSize =
      policiesSold > 0 ? Math.round(totalAnnualPremium / policiesSold) : 0;

    return {
      totalManaged,
      activeCount,
      issuedLeadCount,
      conversionRate,
      winRate,
      policiesSold,
      totalAnnualPremium,
      totalCommission,
      avgTicketSize,
    };
  }, [scopedLeads, scopedPolicies]);

  const monthlySalesTrend = useMemo(() => {
    const months = getRollingMonthKeys(todayStr, monthWindow);
    const map = new Map<
      string,
      {
        month: string;
        leadsManaged: number;
        policiesSold: number;
        premiumThousands: number;
        annualPremium: number;
      }
    >();
    for (const m of months) {
      map.set(m.key, {
        month: m.label,
        leadsManaged: 0,
        policiesSold: 0,
        premiumThousands: 0,
        annualPremium: 0,
      });
    }

    for (const l of scopedLeads) {
      const k = getLeadMonthKey(l, todayStr);
      const bucket = map.get(k);
      if (bucket) {
        bucket.leadsManaged += 1;
      }
    }

    for (const p of scopedPolicies) {
      const k = /^\d{4}-\d{2}/.test(p.issueDate)
        ? p.issueDate.slice(0, 7)
        : todayStr.slice(0, 7);
      const bucket = map.get(k);
      if (bucket) {
        bucket.policiesSold += 1;
        bucket.annualPremium += p.annualPremium || 0;
        bucket.premiumThousands = Math.round(bucket.annualPremium / 1000);
      }
    }

    return Array.from(map.values());
  }, [scopedLeads, scopedPolicies, todayStr, monthWindow]);

  const stageFunnelData = useMemo(() => {
    const total = scopedLeads.length;
    return STAGE_ORDER.map((stage) => {
      const count = scopedLeads.filter((l) => l.stage === stage).length;
      const sharePct = total > 0 ? Math.round((count / total) * 100) : 0;
      return {
        stage: STAGE_LABELS[stage],
        count,
        sharePct,
      };
    });
  }, [scopedLeads]);

  const advisorBreakdown = useMemo(() => {
    return advisorDirectory
      .map(({ uid, name }) => {
        const advLeads = leads.filter((l) => l.assignedToUid === uid);
        const advPolicies = policies.filter((p) => p.assignedToUid === uid);
        const issued = advLeads.filter((l) => l.stage === 'issued').length;
        const convRate =
          advLeads.length > 0
            ? Math.round((issued / advLeads.length) * 1000) / 10
            : 0;
        const annualPremium = advPolicies.reduce(
          (acc, p) => acc + (p.annualPremium || 0),
          0
        );
        const commission = advPolicies.reduce(
          (acc, p) => acc + (p.commissionEarned || 0),
          0
        );
        return {
          uid,
          advisor: name.split(' ')[0] || name,
          fullName: name,
          leadsManaged: advLeads.length,
          issuedLeads: issued,
          policiesSold: advPolicies.length,
          conversionRate: convRate,
          annualPremium,
          commission,
        };
      })
      .sort(
        (a, b) =>
          b.conversionRate - a.conversionRate || b.leadsManaged - a.leadsManaged
      );
  }, [advisorDirectory, leads, policies]);

  const sourceConversionData = useMemo(() => {
    const map = new Map<
      string,
      { source: string; total: number; issued: number; rate: number }
    >();
    for (const l of scopedLeads) {
      const cur = map.get(l.source) || {
        source: l.source,
        total: 0,
        issued: 0,
        rate: 0,
      };
      cur.total += 1;
      if (l.stage === 'issued') cur.issued += 1;
      cur.rate = cur.total > 0 ? Math.round((cur.issued / cur.total) * 100) : 0;
      map.set(l.source, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [scopedLeads]);

  return (
    <div className="space-y-6">
      {/* Performance Header + Filters */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-heading text-base sm:text-lg text-foreground flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-accent" aria-hidden="true" />
            <span>Advisor Performance &amp; Sales Analytics</span>
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Live Recharts telemetry for conversion velocity, leads managed, and
            monthly policy sales trends
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span className="sr-only">Filter by advisor</span>
            <select
              aria-label="Filter dashboard metrics by advisor"
              value={selectedAdvisorUid}
              onChange={(e) => setSelectedAdvisorUid(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-background border border-border rounded-md text-foreground focus:outline-none focus:border-accent"
            >
              <option value="all">
                All Advisors ({advisorDirectory.length})
              </option>
              {advisorDirectory.map((adv) => (
                <option key={adv.uid} value={adv.uid}>
                  {adv.name}
                </option>
              ))}
            </select>
          </label>

          <div className="inline-flex bg-muted border border-border rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setMonthWindow(6)}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap ${
                monthWindow === 6
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              6 Months
            </button>
            <button
              type="button"
              onClick={() => setMonthWindow(12)}
              className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer whitespace-nowrap ${
                monthWindow === 12
                  ? 'bg-card text-primary shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              12 Months
            </button>
          </div>
        </div>
      </div>

      {/* Advisor Performance 4-Card Strip */}
      <div className="bg-card border border-border rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-border">
        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            Total Leads Managed
          </div>
          <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
            {summary.totalManaged}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {summary.activeCount} active · {summary.issuedLeadCount} issued
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            Lead Conversion Rate
          </div>
          <div className="font-heading text-2xl text-success mt-1 tabular-nums">
            {summary.conversionRate}%
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Closed win rate: {summary.winRate}%
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            Policies Sold &amp; Premium
          </div>
          <div className="font-heading text-2xl text-accent mt-1 tabular-nums">
            {summary.policiesSold}{' '}
            <span className="text-xs font-semibold text-foreground">
              (₹{summary.totalAnnualPremium.toLocaleString('en-IN')})
            </span>
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Avg ticket: ₹{summary.avgTicketSize.toLocaleString('en-IN')}/yr
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-muted-foreground">
            Earned Advisory Commission
          </div>
          <div className="font-heading text-2xl text-primary mt-1 tabular-nums">
            ₹{summary.totalCommission.toLocaleString('en-IN')}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Window: Last {monthWindow} months
          </div>
        </div>
      </div>

      {/* Charts Row: Monthly Policy Sales Trend + Conversion Stage Funnel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-card border border-border rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-heading text-base text-foreground">
                Monthly Policy Sales &amp; Leads Managed Trend
              </h4>
              <p className="text-xs text-muted-foreground">
                Policies issued, leads captured, and annual premium volume (₹K)
              </p>
            </div>
            <span className="text-xs font-semibold text-accent tabular-nums">
              {monthWindow}-Month Rolling
            </span>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={monthlySalesTrend}
                margin={{ top: 10, right: 12, left: -8, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="left"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) => `₹${val}K`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  yAxisId="right"
                  type="monotone"
                  dataKey="premiumThousands"
                  name="Premium (₹K)"
                  stroke="hsl(var(--success))"
                  fill="hsl(var(--success) / 0.16)"
                  strokeWidth={2}
                />
                <Bar
                  yAxisId="left"
                  dataKey="policiesSold"
                  name="Policies Sold"
                  fill="hsl(var(--primary))"
                  radius={[4, 4, 0, 0]}
                  barSize={18}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="leadsManaged"
                  name="Leads Managed"
                  stroke="hsl(var(--accent))"
                  strokeWidth={2}
                  dot={{ r: 3, fill: 'hsl(var(--accent))' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-card border border-border rounded-lg p-5 space-y-3">
          <div>
            <h4 className="font-heading text-base text-foreground">
              Pipeline Stage &amp; Conversion Retention
            </h4>
            <p className="text-xs text-muted-foreground">
              Stage counts and share of total leads managed (%)
            </p>
          </div>

          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stageFunnelData}
                margin={{ top: 10, right: 10, left: -14, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="hsl(var(--border))"
                  vertical={false}
                />
                <XAxis
                  dataKey="stage"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="count"
                  name="Lead Count"
                  fill="hsl(var(--accent))"
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="sharePct"
                  name="Share %"
                  fill="hsl(var(--navy))"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Advisor Comparison Chart + Scorecard Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-card border border-border rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="font-heading text-base text-foreground flex items-center gap-1.5">
                <Award className="w-4 h-4 text-accent" aria-hidden="true" />
                <span>
                  {selectedAdvisorUid === 'all'
                    ? 'Advisor Conversion Rate vs. Leads Managed'
                    : 'Channel Conversion Efficiency'}
                </span>
              </h4>
              <p className="text-xs text-muted-foreground">
                {selectedAdvisorUid === 'all'
                  ? 'Side-by-side comparison across active CRM advisors'
                  : 'Leads captured and issued conversion rate by acquisition channel'}
              </p>
            </div>
          </div>

          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {selectedAdvisorUid === 'all' ? (
                <BarChart
                  data={advisorBreakdown}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="advisor"
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="leadsManaged"
                    name="Leads Managed"
                    fill="hsl(var(--accent))"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="conversionRate"
                    name="Conversion Rate (%)"
                    fill="hsl(var(--success))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              ) : (
                <BarChart
                  data={sourceConversionData}
                  margin={{ top: 10, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="source"
                    tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={{ stroke: 'hsl(var(--border))' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="total"
                    name="Leads"
                    fill="hsl(var(--accent))"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="rate"
                    name="Conversion %"
                    fill="hsl(var(--success))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Advisor Performance Table */}
        <div className="lg:col-span-6 bg-card border border-border rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <h4 className="font-heading text-base text-foreground">
              Advisor Conversion Scorecard
            </h4>
            <span className="text-xs text-muted-foreground tabular-nums">
              {advisorBreakdown.length} Advisors
            </span>
          </div>
          {advisorBreakdown.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No advisor activity logged yet. Assign leads or policies to track
              advisor conversion scorecards.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                    <th className="py-2.5 px-4">Advisor</th>
                    <th className="py-2.5 px-3 text-right">Leads</th>
                    <th className="py-2.5 px-3 text-right">Policies</th>
                    <th className="py-2.5 px-3 text-right">Conv %</th>
                    <th className="py-2.5 px-4 text-right">Annual Premium</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {advisorBreakdown.map((row) => (
                    <tr
                      key={row.uid}
                      className={`hover:bg-muted/35 ${
                        selectedAdvisorUid === row.uid ? 'bg-muted/60' : ''
                      }`}
                    >
                      <td className="py-2.5 px-4 font-semibold text-foreground">
                        {row.fullName}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {row.leadsManaged}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {row.policiesSold}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-success tabular-nums">
                        {row.conversionRate}%
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-foreground tabular-nums">
                        ₹{row.annualPremium.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

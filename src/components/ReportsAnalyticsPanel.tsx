import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Archive, BarChart3, Download, Trash2 } from 'lucide-react';
import {
  AdvisorProfileRecord,
  ClaimRecord,
  LeadRecord,
  PolicyPaymentRecord,
  PolicyRecord,
} from '../services/crmService';

interface ReportsAnalyticsPanelProps {
  leads: LeadRecord[];
  policies: PolicyRecord[];
  claims: ClaimRecord[];
  advisors: AdvisorProfileRecord[];
  payments?: PolicyPaymentRecord[];
  todayStr: string;
  onDeletePolicy?: (policyId: string) => Promise<void>;
}

type ReportTab =
  | 'daily_sales'
  | 'monthly_sales'
  | 'yearly_sales'
  | 'product'
  | 'customer'
  | 'conversion'
  | 'leads'
  | 'followups'
  | 'renewals'
  | 'advisors';

const REPORT_TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'daily_sales', label: 'Daily Sales' },
  { id: 'monthly_sales', label: 'Monthly Sales' },
  { id: 'yearly_sales', label: 'Yearly Sales' },
  { id: 'product', label: 'Product-wise' },
  { id: 'customer', label: 'Customer-wise' },
  { id: 'conversion', label: 'Lead Conversion' },
  { id: 'leads', label: 'Lead Source' },
  { id: 'followups', label: 'Follow-Up SLA' },
  { id: 'renewals', label: 'Renewal Report' },
  { id: 'advisors', label: 'Advisor Performance' },
];

function escapeCsvCell(value: string | number | boolean): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function triggerCsvDownload(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean>>
) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function ReportsAnalyticsPanel({
  leads,
  policies,
  claims,
  advisors,
  payments = [],
  todayStr,
  onDeletePolicy,
}: ReportsAnalyticsPanelProps) {
  const [activeReport, setActiveReport] = useState<ReportTab>('daily_sales');

  const monthKey = todayStr.slice(0, 7);
  const yearKey = todayStr.slice(0, 4);

  const dailySalesRows = useMemo(() => {
    const map = new Map<
      string,
      { date: string; policiesCount: number; paymentsCount: number; premiumAmount: number }
    >();
    for (const p of policies) {
      const dt = p.issueDate || todayStr;
      const cur = map.get(dt) || {
        date: dt,
        policiesCount: 0,
        paymentsCount: 0,
        premiumAmount: 0,
      };
      cur.policiesCount += 1;
      cur.premiumAmount += p.annualPremium || 0;
      map.set(dt, cur);
    }
    for (const pay of payments) {
      if (pay.status !== 'paid') continue;
      const dt = pay.paymentDate || pay.dueDate || todayStr;
      const cur = map.get(dt) || {
        date: dt,
        policiesCount: 0,
        paymentsCount: 0,
        premiumAmount: 0,
      };
      cur.paymentsCount += 1;
      cur.premiumAmount += pay.amount || 0;
      map.set(dt, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [policies, payments, todayStr]);

  const monthlySalesRows = useMemo(() => {
    const map = new Map<
      string,
      { month: string; policiesCount: number; premiumAmount: number; commission: number }
    >();
    for (const p of policies) {
      const mk = (p.issueDate || todayStr).slice(0, 7);
      const cur = map.get(mk) || {
        month: mk,
        policiesCount: 0,
        premiumAmount: 0,
        commission: 0,
      };
      cur.policiesCount += 1;
      cur.premiumAmount += p.annualPremium || 0;
      cur.commission += p.commissionEarned || 0;
      map.set(mk, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [policies, todayStr]);

  const yearlySalesRows = useMemo(() => {
    const map = new Map<
      string,
      { year: string; policiesCount: number; sumAssuredCr: number; annualPremium: number; commission: number }
    >();
    for (const p of policies) {
      const yr = (p.issueDate || todayStr).slice(0, 4);
      const cur = map.get(yr) || {
        year: yr,
        policiesCount: 0,
        sumAssuredCr: 0,
        annualPremium: 0,
        commission: 0,
      };
      cur.policiesCount += 1;
      cur.sumAssuredCr += p.sumAssuredCrore || 0;
      cur.annualPremium += p.annualPremium || 0;
      cur.commission += p.commissionEarned || 0;
      map.set(yr, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.year.localeCompare(a.year));
  }, [policies, todayStr]);

  const conversionStages = useMemo(() => {
    const stages = [
      { key: 'new', label: 'New Leads' },
      { key: 'contacted', label: 'Contacted' },
      { key: 'kyc_medical', label: 'Interested / KYC' },
      { key: 'quote_sent', label: 'Proposal Sent' },
      { key: 'issued', label: 'Converted / Issued' },
      { key: 'lost', label: 'Not Interested / Lost' },
    ];
    return stages.map((st) => {
      const matched = leads.filter((l) => l.stage === st.key);
      return {
        stage: st.label,
        count: matched.length,
        sharePct:
          leads.length > 0 ? Math.round((matched.length / leads.length) * 100) : 0,
        estMonthly: matched.reduce((a, b) => a + (b.estimatedMonthly || 0), 0),
      };
    });
  }, [leads]);

  const productMetrics = useMemo(() => {
    const map = new Map<
      string,
      { planName: string; leadsCount: number; policiesCount: number; annualPremium: number; commission: number }
    >();
    for (const lead of leads) {
      const entry = map.get(lead.planName) || {
        planName: lead.planName,
        leadsCount: 0,
        policiesCount: 0,
        annualPremium: 0,
        commission: 0,
      };
      entry.leadsCount += 1;
      map.set(lead.planName, entry);
    }
    for (const pol of policies) {
      const entry = map.get(pol.planName) || {
        planName: pol.planName,
        leadsCount: 0,
        policiesCount: 0,
        annualPremium: 0,
        commission: 0,
      };
      entry.policiesCount += 1;
      entry.annualPremium += pol.annualPremium || 0;
      entry.commission += pol.commissionEarned || 0;
      map.set(pol.planName, entry);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.annualPremium - a.annualPremium || b.leadsCount - a.leadsCount
    );
  }, [leads, policies]);

  const customerMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        customerName: string;
        phone: string;
        policyCount: number;
        totalCoverCr: number;
        annualPremium: number;
      }
    >();
    for (const pol of policies) {
      const key = `${pol.customerName.toLowerCase()}|${pol.phone}`;
      const cur = map.get(key) || {
        customerName: pol.customerName,
        phone: pol.phone,
        policyCount: 0,
        totalCoverCr: 0,
        annualPremium: 0,
      };
      cur.policyCount += 1;
      cur.totalCoverCr += pol.sumAssuredCrore || 0;
      cur.annualPremium += pol.annualPremium || 0;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.annualPremium - a.annualPremium
    );
  }, [policies]);

  const sourceMetrics = useMemo(() => {
    const map = new Map<
      string,
      { source: string; total: number; issued: number; estMonthly: number }
    >();
    for (const l of leads) {
      const cur = map.get(l.source) || {
        source: l.source,
        total: 0,
        issued: 0,
        estMonthly: 0,
      };
      cur.total += 1;
      if (l.stage === 'issued') cur.issued += 1;
      cur.estMonthly += l.estimatedMonthly || 0;
      map.set(l.source, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [leads]);

  const followUpSummary = useMemo(() => {
    const active = leads.filter((l) => l.stage !== 'issued' && l.stage !== 'lost');
    const overdue = active.filter(
      (l) => Boolean(l.nextFollowUp) && (l.nextFollowUp as string) < todayStr
    );
    const dueToday = active.filter((l) => l.nextFollowUp === todayStr);
    const upcoming = active.filter(
      (l) => Boolean(l.nextFollowUp) && (l.nextFollowUp as string) > todayStr
    );
    const unscheduled = active.filter((l) => !l.nextFollowUp);
    const complianceRate =
      active.length > 0
        ? Math.round(((active.length - overdue.length) / active.length) * 100)
        : 100;
    return { active, overdue, dueToday, upcoming, unscheduled, complianceRate };
  }, [leads, todayStr]);

  const advisorMetrics = useMemo(() => {
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        leadsCount: number;
        issuedCount: number;
        policiesCount: number;
        annualPremium: number;
        commission: number;
      }
    >();
    for (const adv of advisors) {
      map.set(adv.uid, {
        uid: adv.uid,
        name: adv.displayName,
        leadsCount: 0,
        issuedCount: 0,
        policiesCount: 0,
        annualPremium: 0,
        commission: 0,
      });
    }
    for (const l of leads) {
      const cur = map.get(l.assignedToUid) || {
        uid: l.assignedToUid,
        name: l.assignedToName,
        leadsCount: 0,
        issuedCount: 0,
        policiesCount: 0,
        annualPremium: 0,
        commission: 0,
      };
      cur.leadsCount += 1;
      if (l.stage === 'issued') cur.issuedCount += 1;
      map.set(l.assignedToUid, cur);
    }
    for (const p of policies) {
      const cur = map.get(p.assignedToUid) || {
        uid: p.assignedToUid,
        name: p.assignedToName,
        leadsCount: 0,
        issuedCount: 0,
        policiesCount: 0,
        annualPremium: 0,
        commission: 0,
      };
      cur.policiesCount += 1;
      cur.annualPremium += p.annualPremium || 0;
      cur.commission += p.commissionEarned || 0;
      map.set(p.assignedToUid, cur);
    }
    return Array.from(map.values()).sort(
      (a, b) => b.annualPremium - a.annualPremium || b.leadsCount - a.leadsCount
    );
  }, [advisors, leads, policies]);

  const todaySalesTotal = useMemo(
    () =>
      dailySalesRows
        .filter((r) => r.date === todayStr)
        .reduce((a, b) => a + b.premiumAmount, 0),
    [dailySalesRows, todayStr]
  );

  const monthSalesTotal = useMemo(
    () =>
      monthlySalesRows
        .filter((r) => r.month === monthKey)
        .reduce((a, b) => a + b.premiumAmount, 0),
    [monthlySalesRows, monthKey]
  );

  const yearSalesTotal = useMemo(
    () =>
      yearlySalesRows
        .filter((r) => r.year === yearKey)
        .reduce((a, b) => a + b.annualPremium, 0),
    [yearlySalesRows, yearKey]
  );

  const handleExportCurrentCsv = () => {
    if (activeReport === 'daily_sales') {
      triggerCsvDownload(
        `revinsure-daily-sales-${todayStr}.csv`,
        ['Date', 'Policies Issued', 'Payments Collected', 'Total Premium (INR)'],
        dailySalesRows.map((d) => [
          d.date,
          d.policiesCount,
          d.paymentsCount,
          d.premiumAmount,
        ])
      );
      return;
    }
    if (activeReport === 'monthly_sales') {
      triggerCsvDownload(
        `revinsure-monthly-sales-${todayStr}.csv`,
        ['Month', 'Policies Issued', 'Booked Premium (INR)', 'Commission (INR)'],
        monthlySalesRows.map((m) => [
          m.month,
          m.policiesCount,
          m.premiumAmount,
          m.commission,
        ])
      );
      return;
    }
    if (activeReport === 'yearly_sales') {
      triggerCsvDownload(
        `revinsure-yearly-sales-${todayStr}.csv`,
        ['Year', 'Policies', 'Sum Assured (Cr)', 'Annual Premium (INR)', 'Commission (INR)'],
        yearlySalesRows.map((y) => [
          y.year,
          y.policiesCount,
          y.sumAssuredCr,
          y.annualPremium,
          y.commission,
        ])
      );
      return;
    }
    if (activeReport === 'conversion') {
      triggerCsvDownload(
        `revinsure-lead-conversion-${todayStr}.csv`,
        ['Stage', 'Leads', 'Share %', 'Est. Monthly Pipeline'],
        conversionStages.map((s) => [s.stage, s.count, s.sharePct, s.estMonthly])
      );
      return;
    }
    if (activeReport === 'product') {
      triggerCsvDownload(
        `revinsure-product-mix-${todayStr}.csv`,
        ['Plan Name', 'Leads', 'Policies Issued', 'Annual Premium', 'Commission'],
        productMetrics.map((m) => [
          m.planName,
          m.leadsCount,
          m.policiesCount,
          m.annualPremium,
          m.commission,
        ])
      );
      return;
    }
    if (activeReport === 'customer') {
      triggerCsvDownload(
        `revinsure-customer-value-${todayStr}.csv`,
        ['Customer Name', 'Phone', 'Policies', 'Total Sum Assured (Cr)', 'Annual Premium'],
        customerMetrics.map((c) => [
          c.customerName,
          c.phone,
          c.policyCount,
          c.totalCoverCr,
          c.annualPremium,
        ])
      );
      return;
    }
    if (activeReport === 'leads') {
      triggerCsvDownload(
        `revinsure-lead-sources-${todayStr}.csv`,
        ['Source', 'Total Leads', 'Closed Issued', 'Conversion %', 'Monthly Est Pipeline'],
        sourceMetrics.map((s) => [
          s.source,
          s.total,
          s.issued,
          s.total > 0 ? Math.round((s.issued / s.total) * 100) : 0,
          s.estMonthly,
        ])
      );
      return;
    }
    if (activeReport === 'renewals') {
      triggerCsvDownload(
        `revinsure-renewals-${todayStr}.csv`,
        ['Policy Number', 'Customer', 'Phone', 'Next Due Date', 'Annual Premium', 'Status'],
        policies.map((p) => [
          p.policyNumber,
          p.customerName,
          p.phone,
          p.nextDueDate,
          p.annualPremium,
          p.status,
        ])
      );
      return;
    }
    if (activeReport === 'advisors') {
      triggerCsvDownload(
        `revinsure-advisor-leaderboard-${todayStr}.csv`,
        ['Advisor Name', 'Assigned Leads', 'Closed Issued', 'Active Policies', 'Annual Premium', 'Commission'],
        advisorMetrics.map((a) => [
          a.name,
          a.leadsCount,
          a.issuedCount,
          a.policiesCount,
          a.annualPremium,
          a.commission,
        ])
      );
      return;
    }
    triggerCsvDownload(
      `revinsure-followup-sla-${todayStr}.csv`,
      ['Lead Name', 'Phone', 'Stage', 'Next Follow-Up', 'Assigned Advisor', 'SLA Status'],
      followUpSummary.active.map((l) => [
        l.fullName,
        l.phone,
        l.stage,
        l.nextFollowUp || 'Unscheduled',
        l.assignedToName,
        !l.nextFollowUp
          ? 'Unscheduled'
          : l.nextFollowUp < todayStr
            ? 'Overdue'
            : l.nextFollowUp === todayStr
              ? 'Due Today'
              : 'On Track',
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>Reports &amp; Analytics Suite (All 10 Reports)</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {policies.length} Policies · {leads.length} Leads · {claims.length}{' '}
            Claims · {payments.length} Payments · Real-Time Reporting
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCurrentCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
            <span>Export Report CSV</span>
          </button>
          <a
            href="/api/download-project.zip"
            download="revinsure-crm-project.zip"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download System (.ZIP)</span>
          </a>
        </div>
      </div>

      {/* 10 Report Switcher Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {REPORT_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveReport(tab.id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
              activeReport === tab.id
                ? 'bg-primary text-primary-foreground'
                : 'bg-card border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeReport === 'daily_sales' && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-success">
                Today&apos;s Sales ({todayStr})
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹{todaySalesTotal.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-muted-foreground">
                Active Days Tracked
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                {dailySalesRows.length}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-primary">
                Paid Receipts Logged
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                {payments.filter((p) => p.status === 'paid').length}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Policies Issued</th>
                  <th className="py-3 px-4 text-right">Payments Collected</th>
                  <th className="py-3 px-4 text-right">Sales Volume</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dailySalesRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                      No daily policy or payment entries recorded yet.
                    </td>
                  </tr>
                ) : (
                  dailySalesRows.map((row) => (
                    <tr key={row.date} className="hover:bg-muted/35">
                      <td className="py-2.5 px-4 font-semibold tabular-nums">
                        {row.date}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">
                        {row.policiesCount}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">
                        {row.paymentsCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        ₹{row.premiumAmount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'monthly_sales' && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-primary">
                Current Month ({monthKey})
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹{monthSalesTotal.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-success">
                Total Policies Sold
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                {policies.length}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-muted-foreground">
                Monthly Average Ticket
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹
                {policies.length > 0
                  ? Math.round(
                      policies.reduce((a, b) => a + b.annualPremium, 0) /
                        policies.length
                    ).toLocaleString('en-IN')
                  : 0}
              </div>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySalesRows}>
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="premiumAmount"
                  name="Monthly Sales (₹)"
                  fill="hsl(var(--accent))"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {activeReport === 'yearly_sales' && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-primary">
                Yearly Sales ({yearKey})
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹{yearSalesTotal.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-success">
                Total Annualized Book
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹
                {policies
                  .reduce((a, b) => a + b.annualPremium, 0)
                  .toLocaleString('en-IN')}
              </div>
            </div>
            <div className="bg-muted/45 border border-border rounded-md p-3.5">
              <div className="font-semibold text-muted-foreground">
                Total Commission
              </div>
              <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
                ₹
                {policies
                  .reduce((a, b) => a + b.commissionEarned, 0)
                  .toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Calendar Year</th>
                  <th className="py-3 px-4 text-right">Policies</th>
                  <th className="py-3 px-4 text-right">Sum Assured (Cr)</th>
                  <th className="py-3 px-4 text-right">Annual Premium</th>
                  <th className="py-3 px-4 text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {yearlySalesRows.map((y) => (
                  <tr key={y.year} className="hover:bg-muted/35">
                    <td className="py-3 px-4 font-semibold tabular-nums">{y.year}</td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {y.policiesCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      ₹{y.sumAssuredCr.toFixed(1)} Cr
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      ₹{y.annualPremium.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      ₹{y.commission.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'product' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Insurance Plan</th>
                  <th className="py-3 px-4 text-right">Leads</th>
                  <th className="py-3 px-4 text-right">Policies</th>
                  <th className="py-3 px-4 text-right">Annual Premium</th>
                  <th className="py-3 px-4 text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {productMetrics.map((m) => (
                  <tr key={m.planName} className="hover:bg-muted/35">
                    <td className="py-3 px-4 font-semibold text-foreground">
                      {m.planName}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {m.leadsCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {m.policiesCount}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      ₹{m.annualPremium.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      ₹{m.commission.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'customer' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4 text-right">Policies</th>
                  <th className="py-3 px-4 text-right">Total Cover</th>
                  <th className="py-3 px-4 text-right">Customer-wise Premium</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {customerMetrics.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-6 text-center text-xs text-muted-foreground">
                      Issue or add policies to view Customer-wise Premium metrics.
                    </td>
                  </tr>
                ) : (
                  customerMetrics.map((c) => (
                    <tr key={`${c.customerName}-${c.phone}`} className="hover:bg-muted/35">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">
                          {c.customerName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {c.phone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {c.policyCount}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-accent tabular-nums">
                        ₹{c.totalCoverCr.toFixed(1)} Cr
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        ₹{c.annualPremium.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'conversion' && (
        <div className="bg-card border border-border rounded-lg p-5 space-y-5">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={conversionStages}>
                <CartesianGrid
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="stage"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="count"
                  name="Leads in Stage"
                  fill="hsl(var(--primary))"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Funnel Stage</th>
                  <th className="py-3 px-4 text-right">Lead Count</th>
                  <th className="py-3 px-4 text-right">Share %</th>
                  <th className="py-3 px-4 text-right">Est. Monthly Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {conversionStages.map((s) => (
                  <tr key={s.stage} className="hover:bg-muted/35">
                    <td className="py-2.5 px-4 font-semibold">{s.stage}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      {s.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-primary tabular-nums">
                      {s.sharePct}%
                    </td>
                    <td className="py-2.5 px-4 text-right tabular-nums">
                      ₹{s.estMonthly.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'leads' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Lead Source</th>
                  <th className="py-3 px-4 text-right">Captured</th>
                  <th className="py-3 px-4 text-right">Converted</th>
                  <th className="py-3 px-4 text-right">Conversion %</th>
                  <th className="py-3 px-4 text-right">Est. Monthly Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sourceMetrics.map((s) => (
                  <tr key={s.source} className="hover:bg-muted/35">
                    <td className="py-3 px-4 font-semibold text-foreground">
                      {s.source}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{s.total}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{s.issued}</td>
                    <td className="py-3 px-4 text-right font-semibold text-accent tabular-nums">
                      {s.total > 0 ? Math.round((s.issued / s.total) * 100) : 0}%
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      ₹{s.estMonthly.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'followups' && (
        <div className="bg-card border border-border rounded-lg p-5 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="bg-muted/45 border border-border rounded-md p-4">
            <div className="font-semibold text-success">
              Follow-Up SLA Compliance
            </div>
            <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
              {followUpSummary.complianceRate}%
            </div>
          </div>
          <div className="bg-muted/45 border border-border rounded-md p-4">
            <div className="font-semibold text-danger">
              Overdue Follow-Ups
            </div>
            <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
              {followUpSummary.overdue.length}
            </div>
          </div>
          <div className="bg-muted/45 border border-border rounded-md p-4">
            <div className="font-semibold text-warning">
              Due Today
            </div>
            <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
              {followUpSummary.dueToday.length}
            </div>
          </div>
          <div className="bg-muted/45 border border-border rounded-md p-4">
            <div className="font-semibold text-muted-foreground">
              Upcoming / Unscheduled
            </div>
            <div className="font-heading text-2xl text-foreground mt-1 tabular-nums">
              {followUpSummary.upcoming.length} /{' '}
              {followUpSummary.unscheduled.length}
            </div>
          </div>
        </div>
      )}

      {activeReport === 'renewals' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Policy &amp; Holder</th>
                  <th className="py-3 px-4">Due Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Renewal Due</th>
                  {onDeletePolicy && (
                    <th className="py-3 px-4 text-right">Action</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {policies.length === 0 ? (
                  <tr>
                    <td
                      colSpan={onDeletePolicy ? 5 : 4}
                      className="py-6 text-center text-xs text-muted-foreground"
                    >
                      No policy renewal schedules logged yet.
                    </td>
                  </tr>
                ) : (
                  policies.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/35">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground">
                          {p.customerName}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {p.policyNumber} · {p.planName}
                        </div>
                      </td>
                      <td className="py-3 px-4 tabular-nums">{p.nextDueDate}</td>
                      <td className="py-3 px-4 capitalize">
                        {p.status.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">
                        ₹{p.annualPremium.toLocaleString('en-IN')}
                      </td>
                      {onDeletePolicy && (
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void onDeletePolicy(p.id)}
                            aria-label={`Delete policy ${p.policyNumber}`}
                            className="p-1.5 rounded border border-border bg-background text-danger hover:border-danger/60 hover:bg-danger/5 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeReport === 'advisors' && (
        <div className="bg-card border border-border rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-muted border-b border-border text-xs font-semibold text-muted-foreground">
                  <th className="py-3 px-4">Advisor</th>
                  <th className="py-3 px-4 text-right">Leads</th>
                  <th className="py-3 px-4 text-right">Converted</th>
                  <th className="py-3 px-4 text-right">Policies</th>
                  <th className="py-3 px-4 text-right">Annual Premium</th>
                  <th className="py-3 px-4 text-right">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {advisorMetrics.map((adv) => (
                  <tr key={adv.uid} className="hover:bg-muted/35">
                    <td className="py-3 px-4 font-semibold text-foreground">
                      {adv.name}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {adv.leadsCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {adv.issuedCount}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {adv.policiesCount}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums">
                      ₹{adv.annualPremium.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      ₹{adv.commission.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

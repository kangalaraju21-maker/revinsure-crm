import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CalendarDays, PieChart as PieChartIcon } from 'lucide-react';
import {
  DEFAULT_ALL_CATEGORY_PRODUCTS,
  InsuranceProductCategory,
  InsuranceProductRecord,
  LeadRecord,
} from '../services/crmService';

interface IncomingLeadsChartsProps {
  leads: LeadRecord[];
  products?: InsuranceProductRecord[];
  todayStr: string;
  onSelectCategory?: (category: InsuranceProductCategory | 'all') => void;
}

type DateWindow = 'all' | '7d' | '14d' | '30d';

interface DateBarDatum {
  dateKey: string;
  label: string;
  count: number;
  whatsappCount: number;
  otherCount: number;
  annualizedPremium: number;
}

interface ProductPieDatum {
  category: InsuranceProductCategory;
  label: string;
  value: number;
  pct: number;
  annualizedPremium: number;
  color: string;
}

const CATEGORY_META: Record<
  InsuranceProductCategory,
  { label: string; color: string; swatchClass: string }
> = {
  protection: {
    label: 'Protection (Term)',
    color: 'hsl(221 83% 47%)',
    swatchClass: 'bg-primary',
  },
  life: {
    label: 'Life Insurance',
    color: 'hsl(222 47% 18%)',
    swatchClass: 'bg-navy',
  },
  savings: {
    label: 'Savings Plans',
    color: 'hsl(158 64% 34%)',
    swatchClass: 'bg-success',
  },
  guaranteed: {
    label: 'Guaranteed Income',
    color: 'hsl(207 82% 40%)',
    swatchClass: 'bg-accent',
  },
  child: {
    label: 'Child Future Plans',
    color: 'hsl(36 88% 43%)',
    swatchClass: 'bg-warning',
  },
  retirement: {
    label: 'Retirement (Pension)',
    color: 'hsl(195 70% 36%)',
    swatchClass: 'bg-accent/80',
  },
  investment: {
    label: 'Investment (ULIP)',
    color: 'hsl(215 45% 38%)',
    swatchClass: 'bg-primary/70',
  },
  other: {
    label: 'Other / Custom',
    color: 'hsl(215 16% 52%)',
    swatchClass: 'bg-muted-foreground',
  },
};

function formatDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatShortDateLabel(dateKey: string): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return dateKey;
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
  });
}

function getLeadDateKey(lead: LeadRecord, fallbackToday: string): string {
  if (lead.createdAt && typeof lead.createdAt.toDate === 'function') {
    return formatDateKeyLocal(lead.createdAt.toDate());
  }
  if (lead.updatedAt && typeof lead.updatedAt.toDate === 'function') {
    return formatDateKeyLocal(lead.updatedAt.toDate());
  }
  if (lead.lastFollowUpAt && /^\d{4}-\d{2}-\d{2}/.test(lead.lastFollowUpAt)) {
    return lead.lastFollowUpAt.slice(0, 10);
  }
  if (lead.nextFollowUp && /^\d{4}-\d{2}-\d{2}/.test(lead.nextFollowUp)) {
    return lead.nextFollowUp.slice(0, 10);
  }
  return fallbackToday;
}

function buildRollingDateKeys(todayStr: string, days: number): string[] {
  const parts = todayStr.split('-').map(Number);
  const base =
    parts.length === 3 && !parts.some(Number.isNaN)
      ? new Date(parts[0], parts[1] - 1, parts[2])
      : new Date();
  const keys: string[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const d = new Date(base);
    d.setDate(base.getDate() - offset);
    keys.push(formatDateKeyLocal(d));
  }
  return keys;
}

function resolveProductCategory(
  planName: string,
  catalogLookup: Array<{ nameLower: string; category: InsuranceProductCategory }>
): InsuranceProductCategory {
  const normalized = (planName || '').trim().toLowerCase();
  if (!normalized) return 'other';

  for (const entry of catalogLookup) {
    if (
      normalized === entry.nameLower ||
      normalized.includes(entry.nameLower) ||
      entry.nameLower.includes(normalized)
    ) {
      return entry.category;
    }
  }

  if (
    normalized.includes('term') ||
    normalized.includes('sampoorna') ||
    normalized.includes('raksha supreme') ||
    normalized.includes('pure protection')
  ) {
    return 'protection';
  }
  if (
    normalized.includes('nri') ||
    normalized.includes('life protection') ||
    normalized.includes('whole life') ||
    normalized.includes('global term')
  ) {
    return 'life';
  }
  if (
    normalized.includes('child') ||
    normalized.includes('smartkid') ||
    normalized.includes('education') ||
    normalized.includes('future plan')
  ) {
    return 'child';
  }
  if (
    normalized.includes('pension') ||
    normalized.includes('annuity') ||
    normalized.includes('retire') ||
    normalized.includes('saral')
  ) {
    return 'retirement';
  }
  if (
    normalized.includes('ulip') ||
    normalized.includes('param') ||
    normalized.includes('fortune pro') ||
    normalized.includes('wealth') ||
    normalized.includes('investment')
  ) {
    return 'investment';
  }
  if (
    normalized.includes('guarantee') ||
    normalized.includes('fortune guarantee')
  ) {
    return 'guaranteed';
  }
  if (
    normalized.includes('saving') ||
    normalized.includes('sanchay') ||
    normalized.includes('income')
  ) {
    return 'savings';
  }

  return 'other';
}

interface BarTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DateBarDatum }>;
}

function LeadsByDateTooltip({ active, payload }: BarTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-md p-3 shadow-md text-xs space-y-1.5 min-w-[190px]">
      <div className="font-bold text-foreground">
        {d.label} · {d.dateKey}
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Total Leads:</span>
        <span className="font-bold text-foreground tabular-nums">{d.count}</span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>WhatsApp / Direct:</span>
        <span className="tabular-nums text-foreground">
          {d.whatsappCount} · {d.otherCount}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Annualized Est.:</span>
        <span className="font-semibold text-success tabular-nums">
          ₹{d.annualizedPremium.toLocaleString('en-IN')}
        </span>
      </div>
    </div>
  );
}

interface PieTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: ProductPieDatum }>;
}

function CategoryPieTooltip({ active, payload }: PieTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-md p-3 shadow-md text-xs space-y-1.5 min-w-[195px]">
      <div className="font-bold text-foreground">{d.label}</div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Incoming Leads:</span>
        <span className="font-bold text-foreground tabular-nums">
          {d.value} ({d.pct}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Annualized Est.:</span>
        <span className="font-semibold text-success tabular-nums">
          ₹{d.annualizedPremium.toLocaleString('en-IN')}
        </span>
      </div>
    </div>
  );
}

export function IncomingLeadsCharts({
  leads,
  products = [],
  todayStr,
  onSelectCategory,
}: IncomingLeadsChartsProps) {
  const [dateWindow, setDateWindow] = useState<DateWindow>('all');
  const [activeCategory, setActiveCategory] =
    useState<InsuranceProductCategory | null>(null);

  const catalogLookup = useMemo(() => {
    const entries: Array<{ nameLower: string; category: InsuranceProductCategory }> =
      [];
    for (const p of products) {
      if (p.name) {
        entries.push({ nameLower: p.name.toLowerCase(), category: p.category });
      }
    }
    for (const p of DEFAULT_ALL_CATEGORY_PRODUCTS) {
      if (p.name && !entries.some((e) => e.nameLower === p.name.toLowerCase())) {
        entries.push({ nameLower: p.name.toLowerCase(), category: p.category });
      }
    }
    return entries;
  }, [products]);

  const dateBarData = useMemo<DateBarDatum[]>(() => {
    const grouped = new Map<
      string,
      { count: number; whatsappCount: number; otherCount: number; annualizedPremium: number }
    >();

    for (const lead of leads) {
      const key = getLeadDateKey(lead, todayStr);
      const existing = grouped.get(key) || {
        count: 0,
        whatsappCount: 0,
        otherCount: 0,
        annualizedPremium: 0,
      };
      existing.count += 1;
      if (lead.source === 'WhatsApp AI') {
        existing.whatsappCount += 1;
      } else {
        existing.otherCount += 1;
      }
      existing.annualizedPremium += (lead.estimatedMonthly || 0) * 12;
      grouped.set(key, existing);
    }

    if (dateWindow === 'all') {
      return Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-24)
        .map(([dateKey, stats]) => ({
          dateKey,
          label: formatShortDateLabel(dateKey),
          count: stats.count,
          whatsappCount: stats.whatsappCount,
          otherCount: stats.otherCount,
          annualizedPremium: stats.annualizedPremium,
        }));
    }

    const daysCount = dateWindow === '7d' ? 7 : dateWindow === '14d' ? 14 : 30;
    const keys = buildRollingDateKeys(todayStr, daysCount);
    return keys.map((dateKey) => {
      const stats = grouped.get(dateKey) || {
        count: 0,
        whatsappCount: 0,
        otherCount: 0,
        annualizedPremium: 0,
      };
      return {
        dateKey,
        label: formatShortDateLabel(dateKey),
        count: stats.count,
        whatsappCount: stats.whatsappCount,
        otherCount: stats.otherCount,
        annualizedPremium: stats.annualizedPremium,
      };
    });
  }, [leads, dateWindow, todayStr]);

  const categoryPieData = useMemo<ProductPieDatum[]>(() => {
    const totals = new Map<
      InsuranceProductCategory,
      { count: number; annualizedPremium: number }
    >();

    for (const lead of leads) {
      const cat = resolveProductCategory(lead.planName, catalogLookup);
      const existing = totals.get(cat) || { count: 0, annualizedPremium: 0 };
      existing.count += 1;
      existing.annualizedPremium += (lead.estimatedMonthly || 0) * 12;
      totals.set(cat, existing);
    }

    const totalLeads = leads.length || 1;
    return Array.from(totals.entries())
      .map(([category, stats]) => ({
        category,
        label: CATEGORY_META[category].label,
        value: stats.count,
        pct: Math.round((stats.count / totalLeads) * 100),
        annualizedPremium: stats.annualizedPremium,
        color: CATEGORY_META[category].color,
      }))
      .sort((a, b) => b.value - a.value);
  }, [leads, catalogLookup]);

  const windowLeadTotal = useMemo(
    () => dateBarData.reduce((sum, item) => sum + item.count, 0),
    [dateBarData]
  );

  const handleCategoryClick = (category: InsuranceProductCategory) => {
    const next = activeCategory === category ? null : category;
    setActiveCategory(next);
    if (onSelectCategory) {
      onSelectCategory(next ?? 'all');
    }
  };

  return (
    <section
      aria-label="Incoming Leads Analytics"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5"
    >
      {/* Bar Chart: Incoming Leads by Date */}
      <div className="lg:col-span-7 bg-card border border-border rounded-lg p-4 sm:p-5 flex flex-col justify-between min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <BarChart3
                className="w-4 h-4 text-accent shrink-0"
                aria-hidden="true"
              />
              <span>Incoming Leads by Date</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              {windowLeadTotal} {windowLeadTotal === 1 ? 'lead' : 'leads'} across{' '}
              {dateBarData.length} {dateBarData.length === 1 ? 'date' : 'dates'} ·
              Live Firestore stream
            </p>
          </div>

          <div
            role="group"
            aria-label="Date chart range"
            className="inline-flex items-center gap-1 p-1 bg-muted rounded-md border border-border self-start sm:self-auto"
          >
            {(
              [
                { id: 'all', label: 'All Dates' },
                { id: '7d', label: '7D' },
                { id: '14d', label: '14D' },
                { id: '30d', label: '30D' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDateWindow(opt.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  dateWindow === opt.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {leads.length === 0 ? (
          <div className="h-[250px] flex flex-col items-center justify-center text-center border border-dashed border-border rounded-md p-6">
            <CalendarDays
              className="w-6 h-6 text-muted-foreground mb-2"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-foreground">
              No incoming leads recorded yet
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              New leads from WhatsApp, web calculators, and manual entry will appear by
              date here.
            </p>
          </div>
        ) : (
          <div className="w-full h-[250px] min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dateBarData}
                margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="hsl(var(--border))"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                  tickLine={false}
                  interval={dateBarData.length > 14 ? 2 : 0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'hsl(var(--muted) / 0.55)' }}
                  content={<LeadsByDateTooltip />}
                />
                <Legend
                  wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                />
                <Bar
                  dataKey="whatsappCount"
                  name="WhatsApp Leads"
                  stackId="leads"
                  fill="hsl(var(--whatsapp))"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={40}
                />
                <Bar
                  dataKey="otherCount"
                  name="Web / Ad / Direct Leads"
                  stackId="leads"
                  fill="hsl(var(--accent))"
                  radius={[5, 5, 0, 0]}
                  maxBarSize={40}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Pie Chart: Leads Grouped by Product Category */}
      <div className="lg:col-span-5 bg-card border border-border rounded-lg p-4 sm:p-5 flex flex-col justify-between min-w-0">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
              <PieChartIcon
                className="w-4 h-4 text-primary shrink-0"
                aria-hidden="true"
              />
              <span>Leads by Product Category</span>
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
              {categoryPieData.length}{' '}
              {categoryPieData.length === 1 ? 'category' : 'categories'} ·{' '}
              {leads.length} total {leads.length === 1 ? 'lead' : 'leads'}
            </p>
          </div>
          {activeCategory && (
            <button
              type="button"
              onClick={() => handleCategoryClick(activeCategory)}
              className="text-[11px] font-semibold text-accent hover:underline cursor-pointer whitespace-nowrap shrink-0"
            >
              Clear focus
            </button>
          )}
        </div>

        {leads.length === 0 ? (
          <div className="h-[250px] flex flex-col items-center justify-center text-center border border-dashed border-border rounded-md p-6">
            <PieChartIcon
              className="w-6 h-6 text-muted-foreground mb-2"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-foreground">
              No product mix data yet
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Add or capture leads with an insurance plan to break down demand by
              product category.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-6 h-[220px] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryPieData}
                    dataKey="value"
                    nameKey="label"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={2}
                    onClick={(_entry, index) => {
                      const target = categoryPieData[index];
                      if (target) {
                        handleCategoryClick(target.category);
                      }
                    }}
                    className="cursor-pointer focus:outline-none"
                  >
                    {categoryPieData.map((entry) => {
                      const dimmed =
                        activeCategory !== null &&
                        activeCategory !== entry.category;
                      return (
                        <Cell
                          key={entry.category}
                          fill={entry.color}
                          fillOpacity={dimmed ? 0.35 : 1}
                          stroke="hsl(var(--card))"
                          strokeWidth={2}
                        />
                      );
                    })}
                  </Pie>
                  <Tooltip content={<CategoryPieTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="sm:col-span-6 space-y-1.5 max-h-[220px] overflow-y-auto pr-1">
              {categoryPieData.map((item) => {
                const isSelected = activeCategory === item.category;
                return (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => handleCategoryClick(item.category)}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer border ${
                      isSelected
                        ? 'border-accent bg-accent/10 text-foreground'
                        : 'border-transparent hover:bg-muted text-foreground'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-sm shrink-0 ${
                          CATEGORY_META[item.category].swatchClass
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate font-medium">{item.label}</span>
                    </span>
                    <span className="tabular-nums font-bold shrink-0 text-muted-foreground">
                      {item.value} ({item.pct}%)
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

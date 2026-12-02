import { useMemo, useState } from 'react';
import {
  Funnel,
  FunnelChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { LeadRecord } from '../services/crmService';

interface AdsFunnelChartProps {
  leads: LeadRecord[];
  onSimulateAdLead?: (platform: 'facebook' | 'instagram') => Promise<void>;
  simulatingPlatform?: 'facebook' | 'instagram' | null;
}

type ChannelScope = 'all_meta' | 'facebook' | 'instagram';

interface FunnelStageDatum {
  name: string;
  value: number;
  pctOfTop: number;
  fbCount: number;
  igCount: number;
  annualizedPremium: number;
  fill: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload?: FunnelStageDatum;
  }>;
}

function CustomFunnelTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-md p-3 shadow-md text-xs space-y-1 min-w-[190px]">
      <div className="font-bold text-foreground">{d.name}</div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Cumulative Leads:</span>
        <span className="font-semibold text-foreground tabular-nums">
          {d.value} ({d.pctOfTop}%)
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Channel Split:</span>
        <span className="tabular-nums text-foreground">
          FB {d.fbCount} · IG {d.igCount}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 text-muted-foreground">
        <span>Annualized Value:</span>
        <span className="font-semibold text-success tabular-nums">
          ₹{d.annualizedPremium.toLocaleString('en-IN')}
        </span>
      </div>
    </div>
  );
}

const STAGE_DEFINITIONS: Array<{
  label: string;
  includedStages: Set<LeadRecord['stage']>;
  fill: string;
  dotClass: string;
}> = [
  {
    label: 'Ad Leads Captured',
    includedStages: new Set([
      'new',
      'contacted',
      'kyc_medical',
      'quote_sent',
      'issued',
      'lost',
    ]),
    fill: 'hsl(var(--navy))',
    dotClass: 'bg-navy',
  },
  {
    label: 'Advisor Contacted',
    includedStages: new Set(['contacted', 'kyc_medical', 'quote_sent', 'issued']),
    fill: 'hsl(var(--accent))',
    dotClass: 'bg-accent',
  },
  {
    label: 'KYC & Medical',
    includedStages: new Set(['kyc_medical', 'quote_sent', 'issued']),
    fill: 'hsl(var(--primary))',
    dotClass: 'bg-primary',
  },
  {
    label: 'Quote Sent',
    includedStages: new Set(['quote_sent', 'issued']),
    fill: 'hsl(var(--whatsapp))',
    dotClass: 'bg-whatsapp',
  },
  {
    label: 'Policy Issued',
    includedStages: new Set(['issued']),
    fill: 'hsl(var(--success))',
    dotClass: 'bg-success',
  },
];

export function AdsFunnelChart({
  leads,
  onSimulateAdLead,
  simulatingPlatform = null,
}: AdsFunnelChartProps) {
  const [channelScope, setChannelScope] = useState<ChannelScope>('all_meta');

  const metaLeads = useMemo(() => {
    return leads.filter((l) => {
      if (channelScope === 'facebook') return l.source === 'Facebook Ads';
      if (channelScope === 'instagram') return l.source === 'Instagram Ads';
      return l.source === 'Facebook Ads' || l.source === 'Instagram Ads';
    });
  }, [leads, channelScope]);

  const funnelData = useMemo<FunnelStageDatum[]>(() => {
    const topCount = metaLeads.length;
    return STAGE_DEFINITIONS.map((def) => {
      const matched = metaLeads.filter((l) => def.includedStages.has(l.stage));
      const fbCount = matched.filter((l) => l.source === 'Facebook Ads').length;
      const igCount = matched.filter((l) => l.source === 'Instagram Ads').length;
      const annualizedPremium = matched.reduce(
        (sum, l) => sum + (l.estimatedMonthly || 0) * 12,
        0
      );
      return {
        name: def.label,
        value: matched.length,
        pctOfTop: topCount > 0 ? Math.round((matched.length / topCount) * 100) : 0,
        fbCount,
        igCount,
        annualizedPremium,
        fill: def.fill,
      };
    });
  }, [metaLeads]);

  const campaignBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        campaign: string;
        source: 'Facebook Ads' | 'Instagram Ads';
        total: number;
        issued: number;
        annualizedPremium: number;
      }
    >();

    for (const lead of metaLeads) {
      const source =
        lead.source === 'Instagram Ads' ? 'Instagram Ads' : 'Facebook Ads';
      const campaign = lead.campaignName?.trim() || `${source} Direct`;
      const key = `${source}::${campaign}`;
      const current = map.get(key) || {
        campaign,
        source,
        total: 0,
        issued: 0,
        annualizedPremium: 0,
      };
      current.total += 1;
      if (lead.stage === 'issued') current.issued += 1;
      if (lead.stage !== 'lost') {
        current.annualizedPremium += (lead.estimatedMonthly || 0) * 12;
      }
      map.set(key, current);
    }

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [metaLeads]);

  const totalCaptured = funnelData[0]?.value ?? 0;
  const contactedCount = funnelData[1]?.value ?? 0;
  const issuedCount = funnelData[4]?.value ?? 0;
  const contactRate =
    totalCaptured > 0 ? Math.round((contactedCount / totalCaptured) * 100) : 0;
  const conversionRate =
    totalCaptured > 0 ? Math.round((issuedCount / totalCaptured) * 100) : 0;

  return (
    <section
      aria-label="Facebook and Instagram campaign conversion funnel"
      className="bg-card border border-border rounded-lg overflow-hidden"
    >
      {/* Header & Channel Switcher */}
      <div className="p-5 border-b border-border flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-accent" aria-hidden="true" />
            <span>Facebook &amp; Instagram Lead Conversion Funnel</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Live stage progression from captured Meta ad inquiries through Video
            KYC and policy issuance · Contact Rate: {contactRate}% · Issuance:{' '}
            {conversionRate}%
          </p>
        </div>

        <div className="inline-flex rounded-md bg-muted border border-border p-0.5">
          {(
            [
              { id: 'all_meta', label: 'All Meta (FB + IG)' },
              { id: 'facebook', label: 'Facebook Ads' },
              { id: 'instagram', label: 'Instagram Ads' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setChannelScope(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                channelScope === tab.id
                  ? 'bg-navy text-navy-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Chart + Stage & Campaign Breakdown */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          {totalCaptured === 0 ? (
            <div className="border border-border rounded-md bg-background p-6 text-center space-y-3 min-h-[290px] flex flex-col items-center justify-center">
              <p className="font-heading text-base text-foreground">
                No{' '}
                {channelScope === 'facebook'
                  ? 'Facebook Ads'
                  : channelScope === 'instagram'
                    ? 'Instagram Ads'
                    : 'Facebook or Instagram Ads'}{' '}
                Leads Captured Yet
              </p>
              <p className="text-xs text-muted-foreground max-w-md leading-relaxed">
                Leads from Meta Instant Lead Forms (<code>/api/webhooks/meta-leads</code>
                ) and tracked landing URLs (<code>?utm_source=facebook</code> /{' '}
                <code>instagram</code>) automatically populate this funnel.
              </p>
              {onSimulateAdLead && (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={simulatingPlatform !== null}
                    onClick={() => void onSimulateAdLead('facebook')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    {simulatingPlatform === 'facebook'
                      ? 'Simulating FB Lead...'
                      : 'Simulate Facebook Ad Lead'}
                  </button>
                  <button
                    type="button"
                    disabled={simulatingPlatform !== null}
                    onClick={() => void onSimulateAdLead('instagram')}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer disabled:opacity-50"
                  >
                    {simulatingPlatform === 'instagram'
                      ? 'Simulating IG Lead...'
                      : 'Simulate Instagram Ad Lead'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-[300px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <FunnelChart margin={{ top: 8, right: 135, bottom: 8, left: 8 }}>
                  <Tooltip content={<CustomFunnelTooltip />} />
                  <Funnel
                    dataKey="value"
                    data={funnelData}
                    isAnimationActive={false}
                  >
                    <LabelList
                      position="right"
                      fill="hsl(var(--foreground))"
                      stroke="none"
                      dataKey="name"
                      fontSize={12}
                    />
                    <LabelList
                      position="center"
                      fill="hsl(var(--primary-foreground))"
                      stroke="none"
                      dataKey="value"
                      fontSize={13}
                      fontWeight={700}
                    />
                  </Funnel>
                </FunnelChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Right Side: Cumulative Stage Counts & Top Campaigns */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-background border border-border rounded-md divide-y divide-border">
            <div className="px-3.5 py-2.5 text-xs font-semibold text-muted-foreground flex items-center justify-between">
              <span>Pipeline Stage</span>
              <span>Leads · Share</span>
            </div>
            {funnelData.map((stage, idx) => (
              <div
                key={stage.name}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2.5 h-2.5 rounded-sm shrink-0 ${STAGE_DEFINITIONS[idx]?.dotClass || 'bg-navy'}`}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-foreground truncate">
                    {stage.name}
                  </span>
                </div>
                <div className="text-muted-foreground tabular-nums whitespace-nowrap">
                  <strong className="text-foreground">{stage.value}</strong> ·{' '}
                  {stage.pctOfTop}%
                </div>
              </div>
            ))}
          </div>

          {campaignBreakdown.length > 0 && (
            <div className="bg-background border border-border rounded-md divide-y divide-border">
              <div className="px-3.5 py-2.5 text-xs font-semibold text-muted-foreground">
                Active Campaign Breakdown
              </div>
              {campaignBreakdown.slice(0, 4).map((item) => (
                <div
                  key={`${item.source}-${item.campaign}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-foreground truncate">
                      {item.campaign}
                    </div>
                    <div className="text-muted-foreground">{item.source}</div>
                  </div>
                  <div className="text-right tabular-nums shrink-0">
                    <div className="font-semibold text-foreground">
                      {item.total} lead(s)
                    </div>
                    <div className="text-success">
                      ₹{item.annualizedPremium.toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

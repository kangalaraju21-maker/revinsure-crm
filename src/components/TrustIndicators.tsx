import { Award, ShieldCheck, BadgeCheck } from 'lucide-react';

interface TrustCredential {
  id: string;
  label: string;
  metric: string;
  description: string;
  icon: typeof Award;
}

const TRUST_CREDENTIALS: TrustCredential[] = [
  {
    id: 'years-service',
    label: '25 Years of Service',
    metric: 'Since 2000 · Pan-India & NRI Reach',
    description:
      'Over two decades protecting Indian families and global NRIs through the Tata Sons and AIA Group partnership.',
    icon: Award,
  },
  {
    id: 'claims-ratio',
    label: 'Highest Claims Settlement Ratio',
    metric: '99.13% Individual Claims Settled',
    description:
      'Industry-leading claim payout reliability backed by our 4-Hour Express Claim Settlement promise.',
    icon: ShieldCheck,
  },
  {
    id: 'iso-certified',
    label: 'ISO Certified',
    metric: 'ISO 9001:2015 & ISO/IEC 27001',
    description:
      'Independently audited quality management and enterprise-grade policyholder data security standards.',
    icon: BadgeCheck,
  },
];

export function TrustIndicators() {
  return (
    <section
      aria-label="Trust Indicators"
      className="bg-muted border-t border-border py-8 md:py-10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 lg:gap-6">
          {TRUST_CREDENTIALS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className="bg-card border border-border rounded-lg p-5 sm:p-6 flex items-start gap-4"
              >
                <div className="w-11 h-11 rounded-lg bg-background border border-border flex items-center justify-center text-primary shrink-0">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-heading text-base text-foreground leading-snug">
                    {item.label}
                  </h2>
                  <p className="text-xs font-semibold text-accent mt-0.5 tabular-nums">
                    {item.metric}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

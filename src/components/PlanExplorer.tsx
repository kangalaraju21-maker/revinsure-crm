import { ArrowRight, Check, Scale } from 'lucide-react';
import {
  INSURANCE_PLANS,
  InsurancePlan,
  PlanCategory,
} from '../data/insuranceData';

interface PlanExplorerProps {
  activeCategory: PlanCategory;
  highlightedPlanId?: string;
  compareIds: string[];
  onCategoryChange: (cat: PlanCategory) => void;
  onToggleCompare: (planId: string) => void;
  onInspectPlan: (plan: InsurancePlan) => void;
  onRequestQuote: (planName: string) => void;
  onOpenCompare: () => void;
}

const CATEGORY_TABS: { id: PlanCategory; label: string }[] = [
  { id: 'term', label: 'Term Insurance' },
  { id: 'ulip', label: 'ULIP & Wealth' },
  { id: 'savings', label: 'Guaranteed Savings' },
  { id: 'retirement', label: 'Retirement & Pension' },
  { id: 'nri', label: 'NRI Corner' },
];

export function PlanExplorer({
  activeCategory,
  highlightedPlanId,
  compareIds,
  onCategoryChange,
  onToggleCompare,
  onInspectPlan,
  onRequestQuote,
  onOpenCompare,
}: PlanExplorerProps) {
  const filteredPlans = INSURANCE_PLANS.filter((plan) =>
    activeCategory === 'nri' ? plan.nriEligible : plan.category === activeCategory
  );

  return (
    <section
      id="plans"
      className="py-12 md:py-16 bg-background border-y border-border"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div>
            <p className="text-xs font-semibold text-primary mb-2">
              Tailored Protection &amp; Wealth Solutions
            </p>
            <h2
              className="font-heading text-navy tracking-tight leading-tight"
              style={{
                fontSize: 'clamp(1.5rem, 2.5vw, 2.15rem)',
                textWrap: 'balance',
              }}
            >
              Choose the Plan Built for Your Life Stage
            </h2>
          </div>

          {/* Interactive Category Filter Controls */}
          <div
            role="tablist"
            aria-label="Insurance plan categories"
            className="flex flex-wrap items-center gap-1.5 bg-muted p-1.5 rounded-lg border border-border"
          >
            {CATEGORY_TABS.map((tab) => {
              const active = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => onCategoryChange(tab.id)}
                  className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-navy text-white shadow-sm'
                      : 'text-muted-foreground hover:text-navy'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compare Prompt Bar when 1 or 2 plans selected */}
        {compareIds.length > 0 && (
          <div className="mb-6 bg-card border border-navy/30 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm text-navy flex items-center gap-2">
              <Scale className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>
                <strong className="tabular-nums">{compareIds.length}</strong> of 2
                plans selected for comparison
                {compareIds.length === 1 && ' — select one more plan to compare'}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onOpenCompare}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-navy text-white hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                Compare Selected Plans
              </button>
            </div>
          </div>
        )}

        {/* Plan Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPlans.map((plan) => {
            const isHighlighted = highlightedPlanId === plan.id;
            const isCompared = compareIds.includes(plan.id);
            return (
              <article
                key={plan.id}
                className={`rounded-lg border p-6 flex flex-col justify-between transition-colors duration-150 ${
                  isHighlighted
                    ? 'bg-card border-primary ring-1 ring-primary'
                    : 'bg-card border-border hover:border-navy/50'
                }`}
              >
                <div>
                  {/* Clean unboxed typographic metadata (zero pills) */}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
                    <span className="font-semibold text-primary">
                      {plan.categoryLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{plan.uin}</span>
                  </div>

                  <h3 className="font-heading text-lg sm:text-xl text-navy leading-snug">
                    {plan.name}
                  </h3>

                  <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                    {plan.tagline}
                  </p>

                  {/* Structured Key Parameters */}
                  <dl className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-border text-xs">
                    <div>
                      <dt className="text-muted-foreground">Cover / Benefit</dt>
                      <dd className="font-semibold text-foreground mt-0.5 tabular-nums">
                        {plan.coverMax}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Starting From</dt>
                      <dd className="font-semibold text-primary mt-0.5 tabular-nums">
                        ₹{plan.startingPremiumMonthly.toLocaleString('en-IN')}/mo
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Entry Age</dt>
                      <dd className="font-medium text-foreground mt-0.5 tabular-nums">
                        {plan.entryAge}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Tax Advantage</dt>
                      <dd className="font-medium text-foreground mt-0.5">
                        {plan.taxBenefit}
                      </dd>
                    </div>
                  </dl>

                  {/* Key Highlights */}
                  <ul className="mt-4 pt-4 border-t border-border/70 space-y-2">
                    {plan.keyHighlights.map((highlight) => (
                      <li
                        key={highlight}
                        className="flex items-start gap-2 text-xs text-foreground/90 leading-relaxed"
                      >
                        <Check
                          className="w-3.5 h-3.5 text-success shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Card Actions */}
                <div className="mt-6 pt-4 border-t border-border space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onRequestQuote(plan.name)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                    >
                      <span>Get Quote</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectPlan(plan)}
                      className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold rounded-md border border-border bg-card text-foreground hover:border-accent hover:text-accent transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Plan Details
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleCompare(plan.id)}
                    className={`w-full py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      isCompared
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-transparent text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {isCompared ? '✓ Added to Compare' : '+ Add to Side-by-Side Compare'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

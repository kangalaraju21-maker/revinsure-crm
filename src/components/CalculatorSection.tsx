import { useMemo, useState } from 'react';
import { Calculator, ArrowRight, Check } from 'lucide-react';
import { MEDIA_ASSETS } from '../data/insuranceData';
import { ResilientImage } from './ResilientImage';

interface CalculatorSectionProps {
  onApplyCalculatorQuote: (summary: {
    planName: string;
    coverCrore: number;
    age: number;
    annualIncome: string;
    isNri: boolean;
    estimatedMonthly: number;
  }) => void;
}

type CalcMode = 'term' | 'wealth';

export function CalculatorSection({
  onApplyCalculatorQuote,
}: CalculatorSectionProps) {
  const [mode, setMode] = useState<CalcMode>('term');
  const [age, setAge] = useState<number>(32);
  const [termYears, setTermYears] = useState<number>(30);
  const [annualIncomeLakhs, setAnnualIncomeLakhs] = useState<number>(18);
  const [monthlySaving, setMonthlySaving] = useState<number>(10000);
  const [includeCriticalIllness, setIncludeCriticalIllness] =
    useState<boolean>(true);
  const [includeAccidentalCover, setIncludeAccidentalCover] =
    useState<boolean>(false);
  const [isNri, setIsNri] = useState<boolean>(false);
  const [payoutOption, setPayoutOption] = useState<'lump' | 'income'>('lump');

  // Recommended term cover = 18x annual income rounded to nearest 0.5 Cr
  const recommendedCoverCrore = useMemo(() => {
    const rawCr = (annualIncomeLakhs * 18) / 100;
    return Math.min(10, Math.max(0.5, Math.round(rawCr * 2) / 2));
  }, [annualIncomeLakhs]);

  const termBreakdown = useMemo(() => {
    const baseMonthly =
      490 * recommendedCoverCrore * (1 + Math.max(0, age - 25) * 0.045);
    const riderMonthly =
      (includeCriticalIllness ? 185 * recommendedCoverCrore : 0) +
      (includeAccidentalCover ? 65 * recommendedCoverCrore : 0);
    const payoutMultiplier = payoutOption === 'income' ? 1.06 : 1;
    const gstFactor = isNri ? 0.847 : 1;
    const monthly = Math.round(
      (baseMonthly + riderMonthly) * payoutMultiplier * gstFactor
    );
    const annual = monthly * 12;
    const taxSaved80C = Math.round(Math.min(150000, annual) * 0.312);
    return { monthly, annual, taxSaved80C };
  }, [
    age,
    recommendedCoverCrore,
    includeCriticalIllness,
    includeAccidentalCover,
    payoutOption,
    isNri,
  ]);

  const wealthProjection = useMemo(() => {
    const months = termYears * 12;
    const totalInvested = monthlySaving * months;
    const calcFV = (annualRate: number) => {
      const r = annualRate / 12;
      return Math.round(
        monthlySaving * ((Math.pow(1 + r, months) - 1) / r) * (1 + r)
      );
    };
    const corpusAt8 = calcFV(0.08);
    const corpusAt4 = calcFV(0.04);
    const lifeCover = monthlySaving * 12 * 10;
    const taxSaved80C = Math.round(
      Math.min(150000, monthlySaving * 12) * 0.312
    );
    return {
      totalInvested,
      corpusAt8,
      corpusAt4,
      lifeCover,
      taxSaved80C,
    };
  }, [monthlySaving, termYears]);

  const formatInr = (val: number) => {
    if (val >= 10000000) {
      return `₹${(val / 10000000).toFixed(2)} Cr`;
    }
    if (val >= 100000) {
      return `₹${(val / 100000).toFixed(2)} Lakh`;
    }
    return `₹${val.toLocaleString('en-IN')}`;
  };

  return (
    <section id="calculator" className="py-12 md:py-16 bg-muted">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold text-accent mb-2">
              Transparent Premium &amp; Corpus Planning
            </p>
            <h2
              className="font-heading text-foreground tracking-tight"
              style={{
                fontSize: 'clamp(1.5rem, 2.5vw, 2.15rem)',
                textWrap: 'balance',
              }}
            >
              Interactive Life Cover &amp; Wealth Calculator
            </h2>
          </div>

          <div className="inline-flex bg-card border border-border rounded-lg p-1 self-start">
            <button
              type="button"
              onClick={() => setMode('term')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'term'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Term Cover Estimator
            </button>
            <button
              type="button"
              onClick={() => setMode('wealth')}
              className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'wealth'
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              ULIP &amp; Savings Corpus
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Inputs Panel */}
          <div className="lg:col-span-7 bg-card border border-border rounded-lg p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div>
                <div className="flex justify-between text-xs font-medium mb-2">
                  <span className="text-muted-foreground">Current Age</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {age} Years
                  </span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={60}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  aria-label="Current age"
                  className="w-full accent-primary cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground mt-1 tabular-nums">
                  <span>18 yrs</span>
                  <span>60 yrs</span>
                </div>
              </div>

              {mode === 'term' ? (
                <div>
                  <div className="flex justify-between text-xs font-medium mb-2">
                    <span className="text-muted-foreground">Annual Income</span>
                    <span className="font-bold text-foreground tabular-nums">
                      ₹{annualIncomeLakhs} Lakh / yr
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={60}
                    step={1}
                    value={annualIncomeLakhs}
                    onChange={(e) =>
                      setAnnualIncomeLakhs(Number(e.target.value))
                    }
                    aria-label="Annual income in lakhs"
                    className="w-full accent-primary cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-muted-foreground mt-1 tabular-nums">
                    <span>₹5L</span>
                    <span>₹60L+</span>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex justify-between text-xs font-medium mb-2">
                    <span className="text-muted-foreground">
                      Monthly Investment
                    </span>
                    <span className="font-bold text-foreground tabular-nums">
                      ₹{monthlySaving.toLocaleString('en-IN')} / mo
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3000}
                    max={50000}
                    step={1000}
                    value={monthlySaving}
                    onChange={(e) => setMonthlySaving(Number(e.target.value))}
                    aria-label="Monthly investment"
                    className="w-full accent-primary cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] text-muted-foreground mt-1 tabular-nums">
                    <span>₹3,000</span>
                    <span>₹50,000</span>
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-2 border-t border-border/70">
              <div>
                <div className="flex justify-between text-xs font-medium mb-2">
                  <span className="text-muted-foreground">Policy Duration</span>
                  <span className="font-bold text-foreground tabular-nums">
                    {termYears} Years (till age {age + termYears})
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={40}
                  step={5}
                  value={termYears}
                  onChange={(e) => setTermYears(Number(e.target.value))}
                  aria-label="Policy term in years"
                  className="w-full accent-primary cursor-pointer"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-muted-foreground mb-2">
                  Tax Residency Status
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsNri(false)}
                    className={`py-2 px-3 text-xs font-semibold rounded-md border cursor-pointer ${
                      !isNri
                        ? 'bg-accent text-accent-foreground border-accent'
                        : 'bg-background text-foreground border-border'
                    }`}
                  >
                    Resident Indian
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsNri(true)}
                    className={`py-2 px-3 text-xs font-semibold rounded-md border cursor-pointer ${
                      isNri
                        ? 'bg-accent text-accent-foreground border-accent'
                        : 'bg-background text-foreground border-border'
                    }`}
                  >
                    NRI (NRE Waiver)
                  </button>
                </div>
              </div>
            </div>

            {mode === 'term' ? (
              <div className="space-y-4 pt-2 border-t border-border/70">
                <div>
                  <span className="block text-xs font-medium text-muted-foreground mb-2">
                    Nominee Payout Structure
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPayoutOption('lump')}
                      className={`p-3 text-left rounded-md border cursor-pointer ${
                        payoutOption === 'lump'
                          ? 'border-accent bg-accent/5'
                          : 'border-border bg-background'
                      }`}
                    >
                      <div className="text-xs font-bold text-foreground">
                        100% Lump Sum Payout
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Immediate settlement for home loans &amp; family liquidity
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayoutOption('income')}
                      className={`p-3 text-left rounded-md border cursor-pointer ${
                        payoutOption === 'income'
                          ? 'border-accent bg-accent/5'
                          : 'border-border bg-background'
                      }`}
                    >
                      <div className="text-xs font-bold text-foreground">
                        50% Lump Sum + Monthly Income
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Monthly household salary replacement for 10 years
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-muted-foreground mb-2">
                    Optional Health &amp; Accident Riders
                  </span>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeCriticalIllness}
                        onChange={(e) =>
                          setIncludeCriticalIllness(e.target.checked)
                        }
                        className="rounded accent-primary w-4 h-4"
                      />
                      <span>40 Critical Illnesses Rider</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeAccidentalCover}
                        onChange={(e) =>
                          setIncludeAccidentalCover(e.target.checked)
                        }
                        className="rounded accent-primary w-4 h-4"
                      />
                      <span>Accidental Death &amp; Disability</span>
                    </label>
                  </div>
                </div>
              </div>
            ) : (
              <div className="pt-4 border-t border-border/70 flex items-center gap-4">
                <div className="w-24 h-16 rounded-md overflow-hidden border border-border shrink-0 hidden sm:block">
                  <ResilientImage
                    src={MEDIA_ASSETS.ulipCouple}
                    alt="Young Indian couple reviewing ULIP investment growth"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="text-xs text-muted-foreground leading-relaxed">
                  Illustrations follow IRDAI standard assumed gross return
                  rates of <strong className="text-foreground">8% p.a.</strong>{' '}
                  and <strong className="text-foreground">4% p.a.</strong>{' '}
                  under Tata AIA Param Rakshak IV / Fortune Pro. Past fund
                  performance does not guarantee future returns.
                </div>
              </div>
            )}
          </div>

          {/* Live Calculation Output Panel */}
          <div className="lg:col-span-5 bg-navy text-navy-foreground rounded-lg p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-white/85 mb-3">
                <Calculator className="w-4 h-4 text-red-400" aria-hidden="true" />
                <span>
                  {mode === 'term'
                    ? 'Recommended Protection Summary'
                    : 'Projected Maturity Illustration'}
                </span>
              </div>

              {mode === 'term' ? (
                <>
                  <div className="text-sm text-navy-foreground/80">
                    Recommended Family Cover (18× Income)
                  </div>
                  <div className="text-3xl sm:text-4xl font-heading mt-1 tabular-nums">
                    ₹{recommendedCoverCrore} Crore
                  </div>

                  <dl className="mt-6 space-y-3 border-t border-navy-foreground/15 pt-5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Estimated Monthly Premium
                      </dt>
                      <dd className="font-bold tabular-nums">
                        ₹{termBreakdown.monthly.toLocaleString('en-IN')}/mo
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Annual Outflow {isNri ? '(GST Exempt)' : '(Incl. GST)'}
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        ₹{termBreakdown.annual.toLocaleString('en-IN')}/yr
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Est. Annual Tax Saved (Sec 80C)
                      </dt>
                      <dd className="font-semibold text-success-foreground tabular-nums">
                        Up to ₹{termBreakdown.taxSaved80C.toLocaleString('en-IN')}
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <>
                  <div className="text-sm text-navy-foreground/80">
                    Projected Maturity Value (@ 8% p.a. assumed)
                  </div>
                  <div className="text-3xl sm:text-4xl font-heading mt-1 tabular-nums">
                    {formatInr(wealthProjection.corpusAt8)}
                  </div>

                  <dl className="mt-6 space-y-3 border-t border-navy-foreground/15 pt-5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Conservative Maturity (@ 4% p.a.)
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        {formatInr(wealthProjection.corpusAt4)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Total Amount Contributed
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        {formatInr(wealthProjection.totalInvested)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Built-in Life Cover (10×)
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        {formatInr(wealthProjection.lifeCover)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-navy-foreground/75">
                        Annual Tax Saved (Sec 80C)
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        Up to ₹{wealthProjection.taxSaved80C.toLocaleString('en-IN')}
                      </dd>
                    </div>
                  </dl>
                </>
              )}
            </div>

            <div className="mt-8 pt-5 border-t border-navy-foreground/15 space-y-3">
              <button
                type="button"
                onClick={() =>
                  onApplyCalculatorQuote({
                    planName:
                      mode === 'term'
                        ? 'Sampoorna Raksha Supreme'
                        : 'Param Rakshak IV (Term + ULIP)',
                    coverCrore:
                      mode === 'term'
                        ? recommendedCoverCrore
                        : Number(
                            (wealthProjection.lifeCover / 10000000).toFixed(2)
                          ),
                    age,
                    annualIncome: `₹${annualIncomeLakhs} Lakh / yr`,
                    isNri,
                    estimatedMonthly:
                      mode === 'term' ? termBreakdown.monthly : monthlySaving,
                  })
                }
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity cursor-pointer"
              >
                <span>Lock In This Personalized Illustration</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <p className="text-[11px] text-navy-foreground/70 flex items-center justify-center gap-1.5">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  100% online issuance · Instant PDF benefit schedule
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { MEDIA_ASSETS, TRUST_STATS } from '../data/insuranceData';
import { ResilientImage } from './ResilientImage';

interface HeroSectionProps {
  onRequestQuote: (config: {
    planName: string;
    coverCrore: number;
    age: number;
    isNri: boolean;
    isSmoker: boolean;
    estimatedMonthly: number;
  }) => void;
}

const COVER_OPTIONS = [
  { label: '₹50 Lakh', crore: 0.5 },
  { label: '₹1 Crore', crore: 1 },
  { label: '₹2 Crore', crore: 2 },
  { label: '₹5 Crore', crore: 5 },
];

export function HeroSection({ onRequestQuote }: HeroSectionProps) {
  const [age, setAge] = useState<number>(30);
  const [coverCrore, setCoverCrore] = useState<number>(1);
  const [isSmoker, setIsSmoker] = useState<boolean>(false);
  const [isNri, setIsNri] = useState<boolean>(false);
  const [gender, setGender] = useState<'male' | 'female'>('male');

  const estimatedMonthly = useMemo(() => {
    const basePerCrore = 520;
    const ageFactor = Math.max(0.8, 1 + (age - 28) * 0.048);
    const smokerFactor = isSmoker ? 1.52 : 1;
    const genderFactor = gender === 'female' ? 0.86 : 1;
    const nriGstDiscount = isNri ? 0.85 : 1; // 18% GST waived on NRE payment
    const raw =
      basePerCrore *
      coverCrore *
      ageFactor *
      smokerFactor *
      genderFactor *
      nriGstDiscount;
    return Math.max(414, Math.round(raw));
  }, [age, coverCrore, isSmoker, isNri, gender]);

  return (
    <section id="top" className="bg-background">
      {/* Deep Blue Hero Band with White Main Text & Red Offer Highlights */}
      <div className="bg-navy text-navy-foreground pt-8 pb-10 md:pt-12 md:pb-14 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Two-column balanced hero split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
            {/* Left Column: White Proposition on Deep Blue + Light Grey Estimator Card */}
            <div className="lg:col-span-6 flex flex-col justify-between gap-6">
              <div>
                <p className="text-xs font-semibold tracking-wide text-red-300 mb-3">
                  5% Online Discount · NRI 18% GST Waiver · UIN: 110N160V04
                </p>

                <h1
                  className="font-heading text-white tracking-tight leading-[1.12] mb-3"
                  style={{
                    fontSize: 'clamp(1.85rem, 3.2vw, 2.75rem)',
                    textWrap: 'balance',
                  }}
                >
                  Protect Your Family’s Tomorrow with ₹1 Crore Life Cover
                </h1>

                <p className="text-sm sm:text-base text-white/85 leading-relaxed max-w-xl">
                  Trusted by Indian households and NRIs across 45+ countries for
                  guaranteed family income, 4-hour express claim settlement, and
                  Section 80C &amp; 10(10D) tax efficiency.
                </p>
              </div>

              {/* Quick Estimator Card (Light Grey surface + Deep Blue headings + Red CTA) */}
              <div className="bg-card text-card-foreground border border-border rounded-lg p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-heading text-base text-navy">
                    Instant Term Premium Estimator
                  </h2>
                  <div className="inline-flex rounded-md bg-muted border border-border p-0.5">
                    <button
                      type="button"
                      onClick={() => setIsNri(false)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                        !isNri
                          ? 'bg-navy text-white'
                          : 'text-muted-foreground hover:text-navy'
                      }`}
                    >
                      Resident Indian
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsNri(true)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                        isNri
                          ? 'bg-navy text-white'
                          : 'text-muted-foreground hover:text-navy'
                      }`}
                    >
                      NRI (No 18% GST)
                    </button>
                  </div>
                </div>

                {/* Cover Amount Buttons */}
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1.5">
                    Select Life Cover Amount
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {COVER_OPTIONS.map((opt) => (
                      <button
                        key={opt.crore}
                        type="button"
                        onClick={() => setCoverCrore(opt.crore)}
                        className={`py-2 px-2.5 text-xs sm:text-sm font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                          coverCrore === opt.crore
                            ? 'bg-navy text-white border-navy'
                            : 'bg-background text-navy border-border hover:border-navy/60'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Age, Gender, Tobacco Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label
                      htmlFor="hero-age"
                      className="block text-xs font-medium text-muted-foreground mb-1"
                    >
                      Your Age ({age} yrs)
                    </label>
                    <input
                      id="hero-age"
                      type="range"
                      min={18}
                      max={60}
                      value={age}
                      onChange={(e) => setAge(Number(e.target.value))}
                      className="w-full accent-primary cursor-pointer"
                    />
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-muted-foreground mb-1">
                      Gender
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setGender('male')}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          gender === 'male'
                            ? 'bg-navy border-navy text-white'
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        Male
                      </button>
                      <button
                        type="button"
                        onClick={() => setGender('female')}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          gender === 'female'
                            ? 'bg-navy border-navy text-white'
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        Female
                      </button>
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-medium text-muted-foreground mb-1">
                      Tobacco Use
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setIsSmoker(false)}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          !isSmoker
                            ? 'bg-navy border-navy text-white'
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        No
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsSmoker(true)}
                        className={`py-1.5 text-xs font-semibold rounded border cursor-pointer ${
                          isSmoker
                            ? 'bg-navy border-navy text-white'
                            : 'bg-background border-border text-muted-foreground'
                        }`}
                      >
                        Yes
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Quote Output + Primary Red CTA */}
                <div className="pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-xs text-muted-foreground">
                      Indicative Monthly Premium (Cover till Age 65)
                    </div>
                    <div className="flex items-baseline gap-2 mt-0.5">
                      <span className="text-2xl sm:text-3xl font-heading text-primary tabular-nums">
                        ₹{estimatedMonthly.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        / month
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onRequestQuote({
                        planName: 'Sampoorna Raksha Supreme',
                        coverCrore,
                        age,
                        isNri,
                        isSmoker,
                        estimatedMonthly,
                      })
                    }
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
                  >
                    <span>Calculate &amp; Buy Online</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Clean inline highlights */}
                <div className="pt-3 border-t border-border/70 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-navy font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    5% Online Offer Applied
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    15% Lower Rates for Women
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                    Zero Paperwork Video KYC
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Editorial Lifestyle Photography */}
            <div className="lg:col-span-6 relative rounded-lg overflow-hidden border border-white/15 bg-navy min-h-[340px] lg:min-h-full">
              <ResilientImage
                src={MEDIA_ASSETS.heroFamily}
                alt="Smiling multi-generational Indian family at home protected by Revinsure Life Insurance Advisory"
                className="w-full h-full object-cover object-center"
                fallbackLabel="Protecting Indian Families Across Generations"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy/95 via-navy/65 to-transparent p-6 text-white">
                <p className="text-sm sm:text-base font-semibold leading-snug max-w-md text-white">
                  “99.13% of individual death claims honoured — backed by
                  transparent advisory and 4-hour express claim support.”
                </p>
                <p className="text-xs text-white/85 mt-1.5">
                  Whole Life Cover up to Age 100 · Optional Return of Premium ·
                  40 Critical Illnesses Rider
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Light Grey Cards Strip: 4-Column Trust & Claim Indicators */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="bg-card border border-border rounded-lg grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border">
          {TRUST_STATS.map((stat) => (
            <div key={stat.label} className="p-5 sm:p-6">
              <div className="text-2xl sm:text-3xl font-heading text-primary tabular-nums">
                {stat.value}
              </div>
              <div className="text-sm font-semibold text-navy mt-1">
                {stat.label}
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {stat.context}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

import { useState, FormEvent } from 'react';
import { Search, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  CLAIM_STEPS,
  MEDIA_ASSETS,
  POLICYHOLDER_STORIES,
  SAMPLE_CLAIM_RECORDS,
} from '../data/insuranceData';
import { ResilientImage } from './ResilientImage';

export function ClaimsSection() {
  const [policyInput, setPolicyInput] = useState('TAIA-884210');
  const [lookupResult, setLookupResult] = useState<
    (typeof SAMPLE_CLAIM_RECORDS)[string] | null
  >(SAMPLE_CLAIM_RECORDS['TAIA-884210']);
  const [lookupError, setLookupError] = useState<string>('');

  const handleLookup = (e: FormEvent) => {
    e.preventDefault();
    const normalized = policyInput.trim().toUpperCase();
    if (!normalized) {
      setLookupError('Please enter a valid policy or claim reference number.');
      setLookupResult(null);
      return;
    }
    const found = SAMPLE_CLAIM_RECORDS[normalized];
    if (found) {
      setLookupResult(found);
      setLookupError('');
    } else {
      setLookupResult(null);
      setLookupError(
        `No active express claim found for "${normalized}". Try sample IDs TAIA-884210 or TAIA-519044.`
      );
    }
  };

  const quickLoadSample = (id: string) => {
    setPolicyInput(id);
    setLookupResult(SAMPLE_CLAIM_RECORDS[id]);
    setLookupError('');
  };

  return (
    <section
      id="claims"
      className="py-12 md:py-16 bg-muted/60 border-y border-border"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Claim Settlement Roadmap + Interactive Tracker */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch mb-12">
          <div className="lg:col-span-5 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold text-primary mb-2">
                Claim Settlement Assurance · 99.13% Ratio
              </p>
              <h2
                className="font-heading text-navy tracking-tight leading-tight mb-4"
                style={{
                  fontSize: 'clamp(1.5rem, 2.5vw, 2.15rem)',
                  textWrap: 'balance',
                }}
              >
                When Your Family Needs Us, We Settle in Hours
              </h2>
              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-6">
                Life insurance is a promise tested at the moment of claim. Our
                dedicated Express Claim Desk ensures verified nominees receive
                funds seamlessly without paperwork delays.
              </p>
            </div>

            <div className="rounded-lg overflow-hidden border border-border aspect-[4/3]">
              <ResilientImage
                src={MEDIA_ASSETS.claimsAdvisor}
                alt="Revinsure relationship manager assisting a family with claim and policy documentation"
                className="w-full h-full object-cover"
                fallbackLabel="Dedicated Claim Relationship Officer"
              />
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            {/* 3-step transparent claim settlement journey */}
            <div className="bg-card border border-border rounded-lg divide-y divide-border">
              {CLAIM_STEPS.map((step) => (
                <div key={step.number} className="p-5 sm:p-6 flex gap-4">
                  <span className="font-heading text-lg text-primary tabular-nums shrink-0">
                    {step.number}.
                  </span>
                  <div>
                    <h3 className="font-heading text-base text-navy">
                      {step.title}
                    </h3>
                    <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                      {step.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Claim & Policy Status Lookup */}
            <div className="bg-card border border-border rounded-lg p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="font-heading text-sm sm:text-base text-navy">
                  Track Claim Settlement Status
                </h3>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>Sample IDs:</span>
                  <button
                    type="button"
                    onClick={() => quickLoadSample('TAIA-884210')}
                    className="text-navy font-semibold hover:underline cursor-pointer tabular-nums"
                  >
                    TAIA-884210
                  </button>
                  <span aria-hidden="true">/</span>
                  <button
                    type="button"
                    onClick={() => quickLoadSample('TAIA-519044')}
                    className="text-navy font-semibold hover:underline cursor-pointer tabular-nums"
                  >
                    TAIA-519044
                  </button>
                </div>
              </div>

              <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={policyInput}
                  onChange={(e) => setPolicyInput(e.target.value)}
                  placeholder="Enter Policy or Claim ID (e.g. TAIA-884210)"
                  aria-label="Policy or Claim Reference Number"
                  className="flex-1 px-3.5 py-2.5 text-sm bg-background border border-border rounded-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-navy"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <Search className="w-4 h-4" aria-hidden="true" />
                  <span>Check Status</span>
                </button>
              </form>

              {lookupResult && (
                <div className="mt-4 bg-background border border-border rounded-md p-4 text-xs sm:text-sm space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-navy inline-flex items-center gap-1.5">
                      <CheckCircle2
                        className="w-4 h-4 text-success shrink-0"
                        aria-hidden="true"
                      />
                      <span>{lookupResult.stage}</span>
                    </span>
                    <span className="text-xs font-semibold text-primary tabular-nums">
                      {lookupResult.policyNo}
                    </span>
                  </div>
                  <div className="text-muted-foreground">
                    {lookupResult.holderName} · {lookupResult.plan}
                  </div>
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {lookupResult.updatedAt} · Settlement Status:{' '}
                    <strong className="text-navy">
                      {lookupResult.estimatedCompletion}
                    </strong>
                  </div>
                </div>
              )}

              {lookupError && (
                <div className="mt-4 bg-background border border-primary/40 rounded-md p-3.5 text-xs text-primary flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{lookupError}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Adjacent Policyholder Proof */}
        <div className="pt-10 border-t border-border">
          <div className="mb-6">
            <h3 className="font-heading text-xl text-navy">
              Verified Families &amp; NRI Policyholders
            </h3>
            <p className="text-sm text-muted-foreground mt-1">
              Real claim settlement timelines and guaranteed retirement cashflows
              across India and global NRI hubs.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {POLICYHOLDER_STORIES.map((story) => (
              <blockquote
                key={story.id}
                className="bg-card border border-border rounded-lg p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="text-sm font-bold text-primary tabular-nums mb-2">
                    {story.outcomeMetric}
                  </div>
                  <p className="text-sm text-foreground/90 leading-relaxed">
                    “{story.quote}”
                  </p>
                </div>

                <footer className="mt-5 pt-4 border-t border-border text-xs">
                  <div className="font-bold text-navy">{story.name}</div>
                  <div className="text-muted-foreground mt-0.5">
                    {story.location} · {story.planUsed}
                  </div>
                </footer>
              </blockquote>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

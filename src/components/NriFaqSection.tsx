import { useState } from 'react';
import { ChevronDown, Globe2, ArrowRight } from 'lucide-react';
import { FAQ_ITEMS, MEDIA_ASSETS } from '../data/insuranceData';
import { ResilientImage } from './ResilientImage';

interface NriFaqSectionProps {
  onOpenNriQuote: () => void;
}

export function NriFaqSection({ onOpenNriQuote }: NriFaqSectionProps) {
  const [openFaqId, setOpenFaqId] = useState<string>(FAQ_ITEMS[0].id);

  return (
    <section id="nri-faq" className="py-12 md:py-16 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        {/* NRI & Retirement Advantage Banner */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-card border border-border rounded-lg overflow-hidden items-stretch">
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-between">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent mb-3">
                <Globe2 className="w-4 h-4" aria-hidden="true" />
                <span>Dedicated NRI &amp; Retirement Desk · 45+ Countries</span>
              </div>

              <h2
                className="font-heading text-foreground tracking-tight leading-tight mb-3"
                style={{
                  fontSize: 'clamp(1.5rem, 2.5vw, 2.15rem)',
                  textWrap: 'balance',
                }}
              >
                Global Protection for NRIs &amp; Guaranteed Income for Parents
              </h2>

              <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-6">
                Whether you reside in Dubai, London, Singapore, or San Jose,
                safeguard your loved ones back home in India with zero branch
                visits, remote tele-medicals, and full 18% GST exemption on
                eligible NRE account premium payments.
              </p>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-border pt-5 text-xs sm:text-sm">
                <div>
                  <dt className="font-bold text-foreground">
                    18% GST Waiver via NRE
                  </dt>
                  <dd className="text-muted-foreground mt-0.5">
                    Save GST annually when paying directly through an NRE bank
                    account.
                  </dd>
                </div>
                <div>
                  <dt className="font-bold text-foreground">
                    20-Min Video Medicals
                  </dt>
                  <dd className="text-muted-foreground mt-0.5">
                    Complete underwriting and KYC online from your home abroad.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 pt-5 border-t border-border flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenNriQuote}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
              >
                <span>Request NRI Callback</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="text-xs text-muted-foreground">
                FEMA &amp; IRDAI Compliant · Dedicated NRI Relationship Desk
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 min-h-[280px] lg:min-h-full">
            <ResilientImage
              src={MEDIA_ASSETS.retirementCouple}
              alt="Retired Indian couple enjoying morning tea on a sunny garden veranda"
              className="w-full h-full object-cover"
              fallbackLabel="Lifetime Guaranteed Retirement & NRI Protection"
            />
          </div>
        </div>

        {/* Interactive FAQ Accordion */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-4">
            <p className="text-xs font-semibold text-accent mb-2">
              Policy &amp; Tax Guidance
            </p>
            <h2 className="font-heading text-2xl text-foreground tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
              Clear answers on ideal life cover calculation, Express Claim
              eligibility, NRI documentation, and Income Tax Act Section 80C /
              10(10D) provisions.
            </p>
          </div>

          <div className="lg:col-span-8 bg-card border border-border rounded-lg divide-y divide-border">
            {FAQ_ITEMS.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                    className="w-full text-left px-5 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-4 hover:bg-muted/50 transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="block text-[11px] font-semibold text-accent mb-0.5">
                        {faq.category}
                      </span>
                      <span className="text-sm sm:text-base font-bold text-foreground">
                        {faq.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-5 h-5 text-muted-foreground shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-primary' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {isOpen && (
                    <div className="px-5 sm:px-6 pb-5 text-sm text-muted-foreground leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

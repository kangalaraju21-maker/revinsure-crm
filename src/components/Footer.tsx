import { PhoneCall, Mail, ShieldCheck, Globe } from 'lucide-react';
import { PlanCategory } from '../data/insuranceData';

interface FooterProps {
  onSelectCategory: (cat: PlanCategory) => void;
  onOpenQuote: (planName: string) => void;
  onOpenCrm: (portal?: 'staff' | 'advisor' | 'admin') => void;
}

export function Footer({ onSelectCategory, onOpenQuote, onOpenCrm }: FooterProps) {
  const scrollToPlans = (cat: PlanCategory) => {
    onSelectCategory(cat);
    const el = document.querySelector('#plans');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <footer className="bg-navy text-navy-foreground border-t border-border">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 pb-10 border-b border-navy-foreground/15">
          {/* Brand & Helpline */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-md bg-primary text-primary-foreground shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-heading text-2xl font-extrabold tracking-tight text-white">
                Revinsure
              </span>
            </div>
            <p className="text-xs text-navy-foreground/80 leading-relaxed">
              Independent life insurance, wealth, and retirement advisory
              safeguarding Indian and NRI families across 45+ countries.
            </p>
            <div className="space-y-2 text-xs">
              <div className="flex items-center gap-2 text-navy-foreground/90 tabular-nums">
                <PhoneCall className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                <span>Toll-Free Helpline: 1800-267-9966</span>
              </div>
              <div className="flex items-center gap-2 text-navy-foreground/90">
                <Mail className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                <span>support@revinsure.co.in</span>
              </div>
              <div className="flex items-center gap-2 text-navy-foreground/90">
                <Globe className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                <a
                  href="https://www.revinsure.co.in"
                  className="hover:underline"
                >
                  www.revinsure.co.in
                </a>
              </div>
            </div>
          </div>

          {/* Protection Plans */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">Term &amp; Protection</h3>
            <ul className="space-y-2 text-xs text-navy-foreground/80">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('term')}
                  className="hover:text-white cursor-pointer"
                >
                  Sampoorna Raksha Supreme
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('term')}
                  className="hover:text-white cursor-pointer"
                >
                  Term Plan With Return of Premium
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('term')}
                  className="hover:text-white cursor-pointer"
                >
                  Shubh Shakti — Women’s Term Plan
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('nri')}
                  className="hover:text-white cursor-pointer"
                >
                  NRI Global Term Shield
                </button>
              </li>
            </ul>
          </div>

          {/* Wealth & Retirement */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">Wealth &amp; Retirement</h3>
            <ul className="space-y-2 text-xs text-navy-foreground/80">
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('ulip')}
                  className="hover:text-white cursor-pointer"
                >
                  Param Rakshak IV (Term + ULIP)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('ulip')}
                  className="hover:text-white cursor-pointer"
                >
                  Fortune Pro Wealth Builder
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('savings')}
                  className="hover:text-white cursor-pointer"
                >
                  Fortune Guarantee Plus
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToPlans('retirement')}
                  className="hover:text-white cursor-pointer"
                >
                  Smart Annuity Pension Plan
                </button>
              </li>
            </ul>
          </div>

          {/* Service & Calculators */}
          <div>
            <h3 className="text-sm font-bold text-white mb-3">Customer Service</h3>
            <ul className="space-y-2 text-xs text-navy-foreground/80">
              <li>
                <a href="#calculator" className="hover:text-white">
                  Term &amp; ULIP Calculator
                </a>
              </li>
              <li>
                <a href="#claims" className="hover:text-white">
                  4-Hour Express Claim Tracker
                </a>
              </li>
              <li>
                <a href="#nri-faq" className="hover:text-white">
                  NRI Video KYC &amp; GST Guide
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenQuote('Sampoorna Raksha Supreme')}
                  className="text-red-300 font-semibold hover:underline cursor-pointer"
                >
                  Request Advisor Callback
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenCrm('staff')}
                  className="hover:text-navy-foreground cursor-pointer"
                >
                  Staff Login Portal
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenCrm('advisor')}
                  className="hover:text-navy-foreground cursor-pointer"
                >
                  Advisor CRM Login
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* Statutory IRDAI Disclaimer */}
        <div className="pt-8 space-y-3 text-[11px] text-navy-foreground/70 leading-relaxed">
          <div className="flex items-center gap-2 text-navy-foreground/90 font-semibold">
            <ShieldCheck className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
            <span>
              Revinsure Life Insurance Advisory · Policy &amp; Claim Concierge
            </span>
          </div>
          <p>
            BEWARE OF SPURIOUS PHONE CALLS AND FICTITIOUS / FRAUDULENT OFFERS.
            IRDAI or its officials do not involve in activities like selling
            insurance policies, announcing bonus or investment of premiums.
            Linked Insurance products (ULIPs) are different from traditional
            insurance products and are subject to market risks. Tax benefits are
            subject to changes in tax laws.
          </p>
          <p className="pt-2 text-navy-foreground/85">
            © {new Date().getFullYear()} Revinsure (www.revinsure.co.in). All
            rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

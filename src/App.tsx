/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';
import { checkUserIsActiveCrmMember } from './services/crmService';
import { captureAdAttributionFromUrl } from './services/adAttribution';
import { InsurancePlan, PlanCategory } from './data/insuranceData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { TrustIndicators } from './components/TrustIndicators';
import { PlanExplorer } from './components/PlanExplorer';
import { CalculatorSection } from './components/CalculatorSection';
import { ClaimsSection } from './components/ClaimsSection';
import { NriFaqSection } from './components/NriFaqSection';
import { Footer } from './components/Footer';
import {
  CompareModal,
  PlanDetailModal,
  QuoteModal,
  QuotePrefill,
} from './components/QuoteModals';
import { WhatsAppWidget } from './components/WhatsAppWidget';
import { CrmWorkspace } from './components/CrmWorkspace';
import { OfflineIndicator } from './components/OfflineIndicator';

function shouldLaunchCrmOnLoad(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const nav = window.navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true;

  return (
    isStandalone ||
    pathname === '/crm' ||
    pathname.startsWith('/crm/') ||
    params.get('crm') === '1' ||
    params.get('app') === 'crm'
  );
}

export default function App() {
  const [viewMode, setViewMode] = useState<'website' | 'crm'>(() =>
    shouldLaunchCrmOnLoad() ? 'crm' : 'website'
  );
  const [crmPortal, setCrmPortal] = useState<'staff' | 'advisor' | 'admin'>(() => {
    if (typeof window === 'undefined') return 'advisor';
    const raw = new URLSearchParams(window.location.search).get('portal');
    if (raw === 'staff' || raw === 'advisor' || raw === 'admin') return raw;
    return 'advisor';
  });
  const [user, setUser] = useState<User | null>(null);
  const [isCrmMember, setIsCrmMember] = useState(false);
  const [authReady, setAuthReady] = useState(false);

  const [activeCategory, setActiveCategory] = useState<PlanCategory>('term');
  const [highlightedPlanId, setHighlightedPlanId] = useState<
    string | undefined
  >(undefined);
  const [compareIds, setCompareIds] = useState<string[]>([
    'srs-term',
    'srs-trop',
  ]);
  const [isCompareOpen, setIsCompareOpen] = useState<boolean>(false);
  const [quotePrefill, setQuotePrefill] = useState<QuotePrefill | null>(null);
  const [inspectedPlan, setInspectedPlan] = useState<InsurancePlan | null>(
    null
  );

  useEffect(() => {
    let active = true;
    captureAdAttributionFromUrl();
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setIsCrmMember(false);
        return;
      }
      void checkUserIsActiveCrmMember(firebaseUser).then((member) => {
        if (active) {
          setIsCrmMember(member);
        }
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title =
      viewMode === 'crm'
        ? 'Revinsure Advisor CRM'
        : 'REVINSURE — Life Insurance Advisory | Term, ULIP & Retirement';
  }, [viewMode]);

  const openCrmPortal = (portal: 'staff' | 'advisor' | 'admin' = 'advisor') => {
    setCrmPortal(portal);
    setViewMode('crm');
    if (typeof window !== 'undefined' && window.location.pathname !== '/crm') {
      const url = portal === 'advisor' ? '/crm' : `/crm?portal=${portal}`;
      window.history.replaceState({}, '', url);
    }
  };

  const handleExitCrm = () => {
    setViewMode('website');
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/crm')) {
      window.history.replaceState({}, '', '/');
    }
  };

  const handleSelectCategory = (category: PlanCategory, planId?: string) => {
    setActiveCategory(category);
    setHighlightedPlanId(planId);
  };

  const handleToggleCompare = (planId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(planId)) {
        return prev.filter((id) => id !== planId);
      }
      if (prev.length >= 2) {
        return [prev[1], planId];
      }
      return [...prev, planId];
    });
  };

  return (
    <ErrorBoundary>
      <OfflineIndicator />
      {viewMode === 'crm' ? (
        <CrmWorkspace
          user={user}
          authReady={authReady}
          initialPortal={crmPortal}
          onExitCrm={handleExitCrm}
        />
      ) : (
        <div className="min-h-screen flex flex-col bg-background text-foreground">
          <Header
            onSelectCategory={handleSelectCategory}
            onOpenQuote={(planName) =>
              setQuotePrefill({
                planName: planName ?? 'Sampoorna Raksha Supreme',
                source: 'Header CTA',
              })
            }
            onOpenCompare={() => setIsCompareOpen(true)}
            onOpenCrm={openCrmPortal}
          />

          <main className="flex-1">
            <HeroSection
              onRequestQuote={(config) =>
                setQuotePrefill({
                  planName: config.planName,
                  coverCrore: config.coverCrore,
                  age: config.age,
                  isNri: config.isNri,
                  estimatedMonthly: config.estimatedMonthly,
                  source: 'Hero Estimator',
                })
              }
            />

            <TrustIndicators />

            <PlanExplorer
              activeCategory={activeCategory}
              highlightedPlanId={highlightedPlanId}
              compareIds={compareIds}
              onCategoryChange={(cat) => handleSelectCategory(cat)}
              onToggleCompare={handleToggleCompare}
              onInspectPlan={(plan) => setInspectedPlan(plan)}
              onRequestQuote={(planName) =>
                setQuotePrefill({ planName, source: 'Plan Explorer' })
              }
              onOpenCompare={() => setIsCompareOpen(true)}
            />

            <CalculatorSection
              onApplyCalculatorQuote={(summary) =>
                setQuotePrefill({
                  planName: summary.planName,
                  coverCrore: summary.coverCrore,
                  age: summary.age,
                  annualIncome: summary.annualIncome,
                  isNri: summary.isNri,
                  estimatedMonthly: summary.estimatedMonthly,
                  source: 'Calculator',
                })
              }
            />

            <ClaimsSection />

            <NriFaqSection
              onOpenNriQuote={() =>
                setQuotePrefill({
                  planName: 'NRI Global Term & Wealth Shield',
                  isNri: true,
                  coverCrore: 2,
                  source: 'Plan Explorer',
                })
              }
            />
          </main>

          <Footer
            onSelectCategory={(cat) => handleSelectCategory(cat)}
            onOpenQuote={(planName) =>
              setQuotePrefill({ planName, source: 'Header CTA' })
            }
            onOpenCrm={openCrmPortal}
          />

          <QuoteModal
            key={
              quotePrefill
                ? `${quotePrefill.planName}-${quotePrefill.age}-${quotePrefill.coverCrore}-${quotePrefill.isNri}`
                : 'closed'
            }
            prefill={quotePrefill}
            user={user}
            isCrmMember={isCrmMember}
            onClose={() => setQuotePrefill(null)}
            onOpenCrm={() => openCrmPortal('advisor')}
          />

          <CompareModal
            planIds={compareIds}
            isOpen={isCompareOpen}
            onClose={() => setIsCompareOpen(false)}
            onRemovePlan={(id) =>
              setCompareIds((prev) => prev.filter((item) => item !== id))
            }
            onRequestQuote={(planName) =>
              setQuotePrefill({ planName, source: 'Plan Explorer' })
            }
          />

          <PlanDetailModal
            plan={inspectedPlan}
            onClose={() => setInspectedPlan(null)}
            onRequestQuote={(planName) =>
              setQuotePrefill({ planName, source: 'Plan Explorer' })
            }
          />

          <WhatsAppWidget />
        </div>
      )}
    </ErrorBoundary>
  );
}

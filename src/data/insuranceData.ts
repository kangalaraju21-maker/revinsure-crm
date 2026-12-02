export type PlanCategory =
  | 'term'
  | 'ulip'
  | 'savings'
  | 'retirement'
  | 'nri';

export interface NavDropdownItem {
  label: string;
  description: string;
  targetSection: string;
  category?: PlanCategory;
  planId?: string;
}

export interface NavMenuGroup {
  id: string;
  label: string;
  items: NavDropdownItem[];
}

export interface InsurancePlan {
  id: string;
  name: string;
  uin: string;
  category: PlanCategory;
  categoryLabel: string;
  tagline: string;
  entryAge: string;
  coverMax: string;
  startingPremiumMonthly: number;
  taxBenefit: string;
  keyHighlights: string[];
  payoutOptions: string[];
  nriEligible: boolean;
  returnOfPremium?: boolean;
  marketLinked?: boolean;
  womenDiscount?: boolean;
}

export interface TrustStat {
  value: string;
  label: string;
  context: string;
}

export interface ClaimStep {
  number: string;
  title: string;
  detail: string;
}

export interface PolicyholderStory {
  id: string;
  name: string;
  location: string;
  planUsed: string;
  outcomeMetric: string;
  quote: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
}

export const MEDIA_ASSETS = {
  logo: '/src/assets/images/tata_aia_logo_1795483852419.jpg',
  heroFamily: '/src/assets/images/hero_indian_family_1795483853741.jpg',
  ulipCouple: '/src/assets/images/ulip_wealth_couple_1795483853347.jpg',
  retirementCouple: '/src/assets/images/retirement_senior_couple_1795483854326.jpg',
  claimsAdvisor: '/src/assets/images/claims_advisor_support_1795483854474.jpg',
} as const;

export const NAV_MENUS: NavMenuGroup[] = [
  {
    id: 'term',
    label: 'Term Insurance',
    items: [
      {
        label: 'Buy Term Plan',
        description: 'Pure life protection starting at ₹488/month',
        targetSection: '#plans',
        category: 'term',
        planId: 'srs-term',
      },
      {
        label: 'Term Insurance Calculator',
        description: 'Calculate personalized ₹1 Cr+ cover in 30 seconds',
        targetSection: '#calculator',
      },
      {
        label: '₹ 1 Crore Term Insurance',
        description: 'Comprehensive family income protection up to age 100',
        targetSection: '#plans',
        category: 'term',
        planId: 'srs-term',
      },
      {
        label: 'Term Plan With Return of Premium',
        description: 'Get 105% of premiums paid back at policy maturity',
        targetSection: '#plans',
        category: 'term',
        planId: 'srs-trop',
      },
      {
        label: 'Term Plan + Market-linked Returns',
        description: 'Dual advantage of life cover and ULIP wealth creation',
        targetSection: '#plans',
        category: 'ulip',
        planId: 'param-rakshak',
      },
      {
        label: 'Term Plan for Women',
        description: 'Up to 15% lower premiums + cervical & breast cancer shield',
        targetSection: '#plans',
        category: 'term',
        planId: 'srs-women',
      },
      {
        label: 'All Plans',
        description: 'Explore term, savings, ULIP & retirement solutions',
        targetSection: '#plans',
        category: 'term',
      },
      {
        label: 'Compare Term Plans',
        description: 'Side-by-side comparison of cover, riders & payouts',
        targetSection: '#plans',
        category: 'term',
      },
    ],
  },
  {
    id: 'savings',
    label: 'Savings & ULIPs',
    items: [
      {
        label: 'Sampoorna Raksha + Wealth (Param Rakshak)',
        description: 'Term-level protection paired with 11 equity & debt funds',
        targetSection: '#plans',
        category: 'ulip',
        planId: 'param-rakshak',
      },
      {
        label: 'Fortune Pro ULIP',
        description: 'Zero allocation charge online wealth builder',
        targetSection: '#plans',
        category: 'ulip',
        planId: 'fortune-pro',
      },
      {
        label: 'Fortune Guarantee Plus',
        description: 'Guaranteed regular income for 20 to 45 years',
        targetSection: '#plans',
        category: 'savings',
        planId: 'fortune-guarantee',
      },
      {
        label: 'Wealth & Maturity Calculator',
        description: 'Project corpus at 4% and 8% IRDAI benchmarks',
        targetSection: '#calculator',
      },
    ],
  },
  {
    id: 'retirement',
    label: 'Retirement',
    items: [
      {
        label: 'Smart Annuity Plan',
        description: 'Lock in lifelong guaranteed monthly pension today',
        targetSection: '#plans',
        category: 'retirement',
        planId: 'smart-annuity',
      },
      {
        label: 'Guaranteed Monthly Income Plan',
        description: 'Tax-efficient second income stream for post-retirement',
        targetSection: '#plans',
        category: 'retirement',
        planId: 'guaranteed-pension',
      },
      {
        label: 'Retirement Corpus Estimator',
        description: 'Estimate monthly annuity based on retirement age',
        targetSection: '#calculator',
      },
    ],
  },
  {
    id: 'nri',
    label: 'NRI & Health',
    items: [
      {
        label: 'NRI Protection & GST Benefits',
        description: '18% GST waiver on NRE payments + global video medicals',
        targetSection: '#plans',
        category: 'nri',
        planId: 'nri-srs',
      },
      {
        label: 'Vitality Health & Critical Illness',
        description: '40 critical illnesses covered + up to 15% wellness discount',
        targetSection: '#nri-faq',
      },
      {
        label: 'Tax Saving Guide (80C & 10(10D))',
        description: 'Optimize deductions while securing family wealth',
        targetSection: '#nri-faq',
      },
    ],
  },
  {
    id: 'claims',
    label: 'Claims & Service',
    items: [
      {
        label: '4-Hour Express Claim Settlement',
        description: 'Fast-track digital claim intimation & payout status',
        targetSection: '#claims',
      },
      {
        label: 'Track Claim / Policy Status',
        description: 'Check real-time settlement & verification progress',
        targetSection: '#claims',
      },
      {
        label: 'Customer Stories & Proof',
        description: 'Verified families & NRIs protected across 25+ years',
        targetSection: '#claims',
      },
    ],
  },
];

export const TRUST_STATS: TrustStat[] = [
  {
    value: '99.13%',
    label: 'Individual Death Claim Settlement Ratio',
    context: 'Audited FY 2023–24 Public Disclosure',
  },
  {
    value: '₹1,05,400 Cr+',
    label: 'Assets Under Management',
    context: 'Across Protection, ULIP & Participating Funds',
  },
  {
    value: '4 Hours',
    label: 'Express Claim Settlement',
    context: 'On eligible policies up to ₹1 Crore sum assured',
  },
  {
    value: '25+ Years',
    label: 'Protecting Indian & NRI Families',
    context: 'Joint venture of Tata Sons & AIA Group',
  },
];

export const INSURANCE_PLANS: InsurancePlan[] = [
  {
    id: 'srs-term',
    name: 'Sampoorna Raksha Supreme',
    uin: 'UIN: 110N160V04',
    category: 'term',
    categoryLabel: 'Term Insurance',
    tagline: 'Pure term protection with Life Stage Cover enhancements and Whole Life option up to age 100.',
    entryAge: '18–65 Years',
    coverMax: '₹50 Lakh to ₹25 Crore+',
    startingPremiumMonthly: 488,
    taxBenefit: 'Sec 80C & 10(10D)',
    keyHighlights: [
      'In-built Terminal Illness payout (50% Sum Assured accelerated)',
      'Pay Till 60, Limited Pay (5/10/15 yrs), or Regular Pay options',
      '15% lower base premium for female lives + 5% online discount',
    ],
    payoutOptions: ['Lump Sum', 'Monthly Income for 10 Years', 'Lump Sum + Increasing Income'],
    nriEligible: true,
    womenDiscount: true,
  },
  {
    id: 'srs-trop',
    name: 'Sampoorna Raksha Supreme (TROP)',
    uin: 'UIN: 110N160V04',
    category: 'term',
    categoryLabel: 'Term + Return of Premium',
    tagline: 'Zero-loss protection: receive 105% of all total premiums paid back if you outlive the policy term.',
    entryAge: '18–60 Years',
    coverMax: '₹50 Lakh to ₹10 Crore',
    startingPremiumMonthly: 1120,
    taxBenefit: 'Sec 80C & 10(10D)',
    keyHighlights: [
      '105% refund of total base premiums paid on survival to maturity',
      'Optional Accidental Death & Critical Illness (40 conditions) riders',
      'Cover continues seamlessly during premium payment holidays',
    ],
    payoutOptions: ['105% Maturity Refund', 'Lump Sum Death Benefit'],
    nriEligible: true,
    returnOfPremium: true,
  },
  {
    id: 'srs-women',
    name: 'Shubh Shakti — Term Plan for Women',
    uin: 'UIN: 110N171V02',
    category: 'term',
    categoryLabel: 'Women Protection',
    tagline: 'Tailored term cover crafted for working women and homemakers with maternity & cancer riders.',
    entryAge: '18–60 Years',
    coverMax: '₹25 Lakh to ₹10 Crore',
    startingPremiumMonthly: 425,
    taxBenefit: 'Sec 80C & 10(10D)',
    keyHighlights: [
      'Special 15% preferential female mortality rates across all bands',
      'Optional Women-Specific Critical Illness & Child Education add-on',
      'Eligible for salaried women, entrepreneurs, and homemakers',
    ],
    payoutOptions: ['Lump Sum', 'Family Monthly Income'],
    nriEligible: true,
    womenDiscount: true,
  },
  {
    id: 'param-rakshak',
    name: 'Param Rakshak IV (Term + ULIP)',
    uin: 'UIN: 110L166V01',
    category: 'ulip',
    categoryLabel: 'Term + Market-Linked',
    tagline: 'High life cover comparable to a term plan combined with market-linked wealth accumulation.',
    entryAge: '18–55 Years',
    coverMax: 'Up to 40× Annual Premium',
    startingPremiumMonthly: 5000,
    taxBenefit: 'Sec 80C & 10(10D)*',
    keyHighlights: [
      'Invest across 11 curated equity, balanced, and debt funds',
      'Loyalty additions and Return of Mortality Charges at maturity',
      'Unlimited free fund switches without capital gains tax impact',
    ],
    payoutOptions: ['Lump Sum Fund Value', 'Systematic Withdrawal Plan'],
    nriEligible: true,
    marketLinked: true,
  },
  {
    id: 'fortune-pro',
    name: 'Fortune Pro ULIP',
    uin: 'UIN: 110L112V05',
    category: 'ulip',
    categoryLabel: 'ULIP Wealth Builder',
    tagline: 'Long-term equity & mid-cap compounding with zero premium allocation charges online.',
    entryAge: '0–65 Years',
    coverMax: '10× Annualized Premium',
    startingPremiumMonthly: 3000,
    taxBenefit: 'Sec 80C & 10(10D)*',
    keyHighlights: [
      'Top-quartile Large Cap, Multi Cap & Emerging Opportunities funds',
      'Return of Mortality Charges from 11th policy year onwards',
      'Partial withdrawals allowed after 5-year statutory lock-in',
    ],
    payoutOptions: ['Maturity Corpus', '5-Year Settlement Option'],
    nriEligible: true,
    marketLinked: true,
  },
  {
    id: 'fortune-guarantee',
    name: 'Fortune Guarantee Plus',
    uin: 'UIN: 110N158V08',
    category: 'savings',
    categoryLabel: 'Guaranteed Savings',
    tagline: '100% guaranteed tax-free regular income locked in at purchase for 20 to 45 years.',
    entryAge: '18–60 Years',
    coverMax: '11× Annualized Premium',
    startingPremiumMonthly: 4167,
    taxBenefit: 'Sec 80C & 10(10D)',
    keyHighlights: [
      'Guaranteed income rate locked from Day 1 regardless of RBI rate cuts',
      'Option to receive Return of Total Premiums Paid at end of income term',
      'Choose income start year tailored to child college or milestone goals',
    ],
    payoutOptions: ['Annual Guaranteed Income', 'Monthly Income + Return of Premium'],
    nriEligible: true,
  },
  {
    id: 'smart-annuity',
    name: 'Smart Annuity Plan',
    uin: 'UIN: 110N150V11',
    category: 'retirement',
    categoryLabel: 'Retirement & Pension',
    tagline: 'Guaranteed lifelong pension with Immediate or Deferred Annuity and 100% purchase price return.',
    entryAge: '45–85 Years',
    coverMax: '100% Purchase Price Return',
    startingPremiumMonthly: 8333,
    taxBenefit: 'Sec 80CCC',
    keyHighlights: [
      'Joint-life option ensures 100% pension continues to spouse for life',
      'Defer pension up to 10 years to lock significantly higher annuity rates',
      'Top-up facility to increase monthly pension anytime later',
    ],
    payoutOptions: ['Monthly Pension', 'Quarterly / Annual Pension'],
    nriEligible: true,
  },
  {
    id: 'guaranteed-pension',
    name: 'Guaranteed Monthly Income Plan',
    uin: 'UIN: 110N147V05',
    category: 'retirement',
    categoryLabel: 'Retirement Income',
    tagline: 'Build a disciplined retirement paycheck for 15–30 years with built-in life protection.',
    entryAge: '30–65 Years',
    coverMax: '10× Annual Premium',
    startingPremiumMonthly: 6500,
    taxBenefit: 'Sec 80C & 10(10D)',
    keyHighlights: [
      'Predictable monthly cashflow shielded from equity volatility',
      'Guaranteed Additions accrue every year during premium payment term',
      'Loan facility up to 80% of surrender value for emergencies',
    ],
    payoutOptions: ['Guaranteed Monthly Cashflow', 'Lump Sum Commutation'],
    nriEligible: true,
  },
  {
    id: 'nri-srs',
    name: 'NRI Global Term & Wealth Shield',
    uin: 'UIN: 110N160V04-NRI',
    category: 'nri',
    categoryLabel: 'NRI Exclusive',
    tagline: 'Seamless online issuance for NRIs across UAE, US, UK, Singapore & 45+ countries with 18% GST benefit.',
    entryAge: '18–60 Years',
    coverMax: '₹1 Crore to ₹25 Crore',
    startingPremiumMonthly: 414,
    taxBenefit: '18% GST Refund + Sec 80C',
    keyHighlights: [
      'Zero 18% GST when paid directly via NRE bank account (subject to FEMA rules)',
      '100% remote Tele-Medical & Video KYC from your country of residence',
      'Worldwide accidental & natural death coverage with INR repatriation option',
    ],
    payoutOptions: ['Lump Sum in INR / NRE', 'Monthly Family Income'],
    nriEligible: true,
  },
];

export const CLAIM_STEPS: ClaimStep[] = [
  {
    number: '01',
    title: 'Intimate Online in 3 Minutes',
    detail:
      'Submit claim details anytime through the digital claim portal, WhatsApp desk, or any of our 350+ Tata AIA branches across India.',
  },
  {
    number: '02',
    title: 'Dedicated Claim Relationship Manager',
    detail:
      'A dedicated case officer verifies KYC and policy documents digitally and handles all coordination—zero repeated branch visits.',
  },
  {
    number: '03',
    title: 'Direct NEFT Transfer Within 4 Hours',
    detail:
      'For eligible policies under our Express Claim Settlement promise, funds are credited directly to the nominee’s bank account within 4 hours of verification.',
  },
];

export const POLICYHOLDER_STORIES: PolicyholderStory[] = [
  {
    id: 'story-1',
    name: 'Ananya Deshmukh',
    location: 'Pune, Maharashtra',
    planUsed: 'Sampoorna Raksha Supreme (₹1.5 Cr)',
    outcomeMetric: 'Settled in 3 hrs 40 mins',
    quote:
      'When my husband passed away unexpectedly, Tata AIA assigned a dedicated advisor the same morning. All ₹1.5 Crore was transferred smoothly before evening without a single physical queue.',
  },
  {
    id: 'story-2',
    name: 'Vikramaditya Nair',
    location: 'Dubai, UAE (NRI Policyholder)',
    planUsed: 'NRI Global Term Shield + Param Rakshak',
    outcomeMetric: '18% GST Saved via NRE',
    quote:
      'Completing video medicals from Dubai took 20 minutes, and paying from my NRE account saved 18% GST every year while keeping my parents in Kochi protected.',
  },
  {
    id: 'story-3',
    name: 'Ramesh & Kavita Iyer',
    location: 'Bengaluru, Karnataka',
    planUsed: 'Smart Annuity Plan (Joint Life)',
    outcomeMetric: '₹68,400/mo Guaranteed Pension',
    quote:
      'Locking in our joint-life annuity rate five years before retirement gave us complete peace of mind—we know our monthly income will never fluctuate with market cycles.',
  },
];

export const SAMPLE_CLAIM_RECORDS: Record<
  string,
  {
    policyNo: string;
    holderName: string;
    plan: string;
    stage: string;
    updatedAt: string;
    estimatedCompletion: string;
  }
> = {
  'TAIA-884210': {
    policyNo: 'TAIA-884210',
    holderName: 'S. Subramanian (Nominee: Meera S.)',
    plan: 'Sampoorna Raksha Supreme — ₹1.50 Cr',
    stage: 'NEFT Settlement Dispatched to Nominee Bank',
    updatedAt: 'Settled in 3 hrs 25 mins',
    estimatedCompletion: 'Completed',
  },
  'TAIA-519044': {
    policyNo: 'TAIA-519044',
    holderName: 'R. Malhotra (Nominee: Priya M.)',
    plan: 'Param Rakshak IV — ₹1.00 Cr',
    stage: 'Document Verification Complete — Express Payout Queued',
    updatedAt: 'Verified today at 11:15 IST',
    estimatedCompletion: 'Within 2 hours',
  },
};

export const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'Term Insurance',
    question: 'How much life cover should I choose under a Tata AIA Term Plan?',
    answer:
      'A prudent benchmark is 15× to 20× your current annual income plus outstanding home or education loans. For example, if your annual income is ₹12 Lakh, a ₹1.5 Crore to ₹2 Crore cover protects your family’s lifestyle and long-term goals against inflation.',
  },
  {
    id: 'faq-2',
    category: 'Claim Settlement',
    question: 'What is the 4-Hour Express Claim Settlement guarantee?',
    answer:
      'For active Tata AIA policies completed over 3 continuous years with sum assured up to ₹1 Crore, once mandatory KYC and death documentation are verified online before 3:00 PM IST, Tata AIA credits the claim amount directly via NEFT within 4 hours.',
  },
  {
    id: 'faq-3',
    category: 'NRI Eligibility',
    question: 'Can NRIs buy Tata AIA policies without flying to India?',
    answer:
      'Yes. NRIs and OCIs residing in 45+ countries (including UAE, USA, UK, Singapore, Canada, and Australia) can apply 100% digitally using Video KYC and remote tele-medicals. Paying premiums via an NRE account also qualifies for an 18% GST refund/waiver as per prevailing tax norms.',
  },
  {
    id: 'faq-4',
    category: 'Tax Benefits',
    question: 'Are premiums and payouts eligible for Section 80C and 10(10D) tax benefits?',
    answer:
      'Premiums paid toward eligible life insurance policies qualify for deductions up to ₹1.5 Lakh per year under Section 80C (Old Tax Regime). Death benefits received by nominees are 100% tax-free under Section 10(10D), while maturity proceeds depend on prevailing annual aggregate premium thresholds (₹5 Lakh for traditional/guaranteed plans, ₹2.5 Lakh for ULIPs).',
  },
];

import { FormEvent, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  createInsuranceProductRecord,
  deleteInsuranceProductRecord,
  InsuranceProductCategory,
  InsuranceProductRecord,
  seedAllTataAiaCategoryProducts,
  seedDefaultAllCategoryProducts,
  TATA_AIA_ALL_CATEGORY_PRODUCTS,
  updateInsuranceProductRecord,
} from '../services/crmService';
import { INSURANCE_PLANS } from '../data/insuranceData';

interface ProductsCatalogPanelProps {
  user?: User | null;
  products?: InsuranceProductRecord[];
  isAdmin?: boolean;
  canEdit?: boolean;
  onCreateLeadFromPlan: (planName: string, monthlyPremium: number) => void;
  onOpenCalculatorWithPlan: (planName: string) => void;
  onNotify?: (message: string) => void;
  onError?: (message: string) => void;
  onAudit?: (action: string, entityName?: string, details?: string) => void;
}

const ALL_8_CATEGORIES: Array<{
  id: InsuranceProductCategory;
  label: string;
  productType: string;
  badgeClass: string;
}> = [
  {
    id: 'protection',
    label: 'Protection · Term Insurance',
    productType: 'Term Insurance',
    badgeClass: 'bg-primary/10 text-primary border-primary/20',
  },
  {
    id: 'life',
    label: 'Life Insurance · Life Protection',
    productType: 'Life Protection',
    badgeClass: 'bg-accent/10 text-accent border-accent/20',
  },
  {
    id: 'savings',
    label: 'Savings · Savings Plans',
    productType: 'Savings Plans',
    badgeClass: 'bg-success/10 text-success border-success/20',
  },
  {
    id: 'guaranteed',
    label: 'Guaranteed · Guaranteed Income',
    productType: 'Guaranteed Income',
    badgeClass: 'bg-accent/10 text-accent border-accent/20',
  },
  {
    id: 'child',
    label: 'Child · Child Future Plans',
    productType: 'Child Future Plans',
    badgeClass: 'bg-warning/10 text-warning border-warning/20',
  },
  {
    id: 'retirement',
    label: 'Retirement · Pension Plans',
    productType: 'Pension Plans',
    badgeClass: 'bg-muted text-foreground border-border',
  },
  {
    id: 'investment',
    label: 'Investment · ULIP Plans',
    productType: 'ULIP Plans',
    badgeClass: 'bg-primary/10 text-primary border-primary/20',
  },
  {
    id: 'other',
    label: 'Other · Custom Products',
    productType: 'Custom Products',
    badgeClass: 'bg-muted text-muted-foreground border-border',
  },
];

const CATEGORY_MAP = new Map(ALL_8_CATEGORIES.map((c) => [c.id, c]));

function mapLegacyCategory(cat: string): InsuranceProductCategory {
  if (cat === 'term') return 'protection';
  if (cat === 'nri') return 'life';
  if (cat === 'ulip') return 'investment';
  if (cat === 'savings') return 'guaranteed';
  if (cat === 'retirement') return 'retirement';
  return 'other';
}

export function ProductsCatalogPanel({
  user,
  products = [],
  isAdmin = false,
  canEdit = false,
  onCreateLeadFromPlan,
  onOpenCalculatorWithPlan,
  onNotify,
  onError,
  onAudit,
}: ProductsCatalogPanelProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | InsuranceProductCategory>('all');
  const [insurerFilter, setInsurerFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string>('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<InsuranceProductRecord | null>(null);
  const [name, setName] = useState('');
  const [insuranceCompany, setInsuranceCompany] = useState('Tata AIA Life Insurance');
  const [category, setCategory] = useState<InsuranceProductCategory>('protection');
  const [uin, setUin] = useState('');
  const [entryAge, setEntryAge] = useState('18–65 Yrs');
  const [coverMax, setCoverMax] = useState('₹1 Cr – ₹25 Cr');
  const [startingPremiumMonthly, setStartingPremiumMonthly] = useState('1000');
  const [policyTermOptions, setPolicyTermOptions] = useState('10–40 Years');
  const [commissionRatePct, setCommissionRatePct] = useState('20');
  const [tagline, setTagline] = useState('');
  const [taxBenefit, setTaxBenefit] = useState('Sec 80C & 10(10D) Tax Exempt');
  const [highlightsText, setHighlightsText] = useState('');
  const [nriEligible, setNriEligible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedingTataAia, setSeedingTataAia] = useState(false);
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Merge live Firestore products or preview full category-wise Tata AIA catalog if none exist yet
  const unifiedCatalog = useMemo<
    Array<InsuranceProductRecord & { isBuiltInPreview?: boolean }>
  >(() => {
    if (products.length > 0) {
      return products;
    }
    if (TATA_AIA_ALL_CATEGORY_PRODUCTS.length > 0) {
      return TATA_AIA_ALL_CATEGORY_PRODUCTS.map((p, idx) => ({
        id: `builtin_tata_${idx}`,
        name: p.name,
        insuranceCompany: p.insuranceCompany,
        category: p.category,
        uin: p.uin,
        entryAge: p.entryAge,
        coverMax: p.coverMax,
        startingPremiumMonthly: p.startingPremiumMonthly,
        policyTermOptions: p.policyTermOptions || '10–40 Years',
        commissionRatePct: p.commissionRatePct ?? 18,
        tagline: p.tagline,
        taxBenefit: p.taxBenefit,
        highlightsText: p.highlightsText,
        nriEligible: p.nriEligible !== false,
        isActive: true,
        createdByUid: 'system',
        createdByName: 'Tata AIA Catalog Reference',
        isBuiltInPreview: true,
      }));
    }
    return INSURANCE_PLANS.map((p) => ({
      id: `builtin_${p.id}`,
      name: p.name,
      insuranceCompany: 'Tata AIA Life Insurance',
      category: mapLegacyCategory(p.category),
      uin: p.uin,
      entryAge: p.entryAge,
      coverMax: p.coverMax,
      startingPremiumMonthly: p.startingPremiumMonthly,
      policyTermOptions: '10–40 Years',
      commissionRatePct: p.category === 'term' ? 24 : 18,
      tagline: p.tagline,
      taxBenefit: p.taxBenefit,
      highlightsText: p.keyHighlights.join(' | '),
      nriEligible: p.nriEligible,
      isActive: true,
      createdByUid: 'system',
      createdByName: 'Catalog Reference',
      isBuiltInPreview: true,
    }));
  }, [products]);

  const insurers = useMemo(() => {
    const set = new Set<string>();
    for (const p of unifiedCatalog) {
      if (p.insuranceCompany?.trim()) set.add(p.insuranceCompany.trim());
    }
    return Array.from(set).sort();
  }, [unifiedCatalog]);

  const filteredPlans = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedCatalog.filter((plan) => {
      if (categoryFilter !== 'all' && plan.category !== categoryFilter) return false;
      if (insurerFilter !== 'all' && plan.insuranceCompany !== insurerFilter) return false;
      if (!q) return true;
      return (
        plan.name.toLowerCase().includes(q) ||
        plan.insuranceCompany.toLowerCase().includes(q) ||
        (plan.uin || '').toLowerCase().includes(q) ||
        (plan.tagline || '').toLowerCase().includes(q)
      );
    });
  }, [unifiedCatalog, searchQuery, categoryFilter, insurerFilter]);

  const selectedPlan = useMemo(() => {
    return (
      filteredPlans.find((p) => p.id === selectedId) ||
      filteredPlans[0] ||
      null
    );
  }, [filteredPlans, selectedId]);

  const savedProductNamesSet = useMemo(
    () => new Set(products.map((p) => p.name.trim().toLowerCase())),
    [products]
  );

  const missingTataAiaCount = useMemo(
    () =>
      TATA_AIA_ALL_CATEGORY_PRODUCTS.filter(
        (p) => !savedProductNamesSet.has(p.name.trim().toLowerCase())
      ).length,
    [savedProductNamesSet]
  );

  const groupedByCategory = useMemo(() => {
    return ALL_8_CATEGORIES.map((cat) => ({
      cat,
      items: filteredPlans.filter((p) => p.category === cat.id),
      missingTataCount: TATA_AIA_ALL_CATEGORY_PRODUCTS.filter(
        (p) =>
          p.category === cat.id &&
          !savedProductNamesSet.has(p.name.trim().toLowerCase())
      ).length,
    })).filter((group) => group.items.length > 0 || (categoryFilter === group.cat.id));
  }, [filteredPlans, savedProductNamesSet, categoryFilter]);

  const applyTataAiaPresetToForm = (presetName: string) => {
    const preset = TATA_AIA_ALL_CATEGORY_PRODUCTS.find(
      (p) => p.name === presetName
    );
    if (!preset) return;
    setName(preset.name);
    setInsuranceCompany(preset.insuranceCompany);
    setCategory(preset.category);
    setUin(preset.uin || '');
    setEntryAge(preset.entryAge || '18–65 Yrs');
    setCoverMax(preset.coverMax || '');
    setStartingPremiumMonthly(String(preset.startingPremiumMonthly));
    setPolicyTermOptions(preset.policyTermOptions || '10–40 Years');
    setCommissionRatePct(String(preset.commissionRatePct ?? 18));
    setTagline(preset.tagline || '');
    setTaxBenefit(preset.taxBenefit || '');
    setHighlightsText(preset.highlightsText || '');
    setNriEligible(preset.nriEligible !== false);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setName('');
    setInsuranceCompany('Tata AIA Life Insurance');
    setCategory(categoryFilter === 'all' ? 'protection' : categoryFilter);
    setUin('');
    setEntryAge('18–65 Yrs');
    setCoverMax('₹1 Cr – ₹25 Cr');
    setStartingPremiumMonthly('1200');
    setPolicyTermOptions('10–40 Years');
    setCommissionRatePct('20');
    setTagline('');
    setTaxBenefit('Sec 80C & 10(10D) Tax Exempt');
    setHighlightsText('');
    setNriEligible(true);
    setModalOpen(true);
  };

  const openEditModal = (plan: InsuranceProductRecord) => {
    setEditingProduct(plan);
    setName(plan.name);
    setInsuranceCompany(plan.insuranceCompany);
    setCategory(plan.category);
    setUin(plan.uin || '');
    setEntryAge(plan.entryAge || '');
    setCoverMax(plan.coverMax || '');
    setStartingPremiumMonthly(String(plan.startingPremiumMonthly));
    setPolicyTermOptions(plan.policyTermOptions || '');
    setCommissionRatePct(String(plan.commissionRatePct ?? 18));
    setTagline(plan.tagline || '');
    setTaxBenefit(plan.taxBenefit || '');
    setHighlightsText(plan.highlightsText || '');
    setNriEligible(plan.nriEligible !== false);
    setModalOpen(true);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !canEdit) return;
    setSaving(true);
    onError?.('');
    try {
      if (editingProduct) {
        await updateInsuranceProductRecord(editingProduct, {
          name,
          insuranceCompany,
          category,
          uin,
          entryAge,
          coverMax,
          startingPremiumMonthly: Number(startingPremiumMonthly),
          policyTermOptions,
          commissionRatePct: Number(commissionRatePct),
          tagline,
          taxBenefit,
          highlightsText,
          nriEligible,
          isActive: true,
        });
        onAudit?.('Update Product', name, insuranceCompany);
        onNotify?.(`Updated product "${name}".`);
      } else {
        const id = await createInsuranceProductRecord(user, {
          name,
          insuranceCompany,
          category,
          uin,
          entryAge,
          coverMax,
          startingPremiumMonthly: Number(startingPremiumMonthly),
          policyTermOptions,
          commissionRatePct: Number(commissionRatePct),
          tagline,
          taxBenefit,
          highlightsText,
          nriEligible,
          isActive: true,
        });
        setSelectedId(id);
        onAudit?.('Create Product', name, `${insuranceCompany} (${category})`);
        onNotify?.(`Added product "${name}" to CRM catalog.`);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Unable to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProduct = async (plan: InsuranceProductRecord) => {
    if (!user || (!isAdmin && plan.createdByUid !== user.uid)) {
      onError?.('Only an admin or creator can delete this catalog product.');
      return;
    }
    setDeletingId(plan.id);
    onError?.('');
    try {
      await deleteInsuranceProductRecord(plan.id);
      onAudit?.('Delete Product', plan.name, plan.insuranceCompany);
      onNotify?.(`Deleted product "${plan.name}".`);
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Unable to delete product.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSeed8Categories = async () => {
    if (!user || !canEdit) return;
    setSeeding(true);
    onError?.('');
    try {
      const count = await seedDefaultAllCategoryProducts(user, products);
      onAudit?.('Seed Products', `${count} added`, 'Seeded 8 insurance categories');
      onNotify?.(
        count > 0
          ? `Added ${count} products covering all 8 insurance categories.`
          : 'All 8 default category products are already in your catalog.'
      );
    } catch (err: unknown) {
      onError?.(err instanceof Error ? err.message : 'Unable to seed products.');
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedAllTataAia = async (targetCategory?: InsuranceProductCategory) => {
    if (!user || !canEdit) return;
    setSeedingTataAia(true);
    onError?.('');
    try {
      const count = await seedAllTataAiaCategoryProducts(
        user,
        products,
        targetCategory
      );
      const scopeLabel = targetCategory
        ? CATEGORY_MAP.get(targetCategory)?.productType || targetCategory
        : 'all 8 categories';
      onAudit?.('Seed Tata AIA Catalog', `${count} added`, scopeLabel);
      onNotify?.(
        count > 0
          ? `Added ${count} Tata AIA policies across ${scopeLabel} into CRM catalog.`
          : `All Tata AIA policies for ${scopeLabel} are already saved in your catalog.`
      );
    } catch (err: unknown) {
      onError?.(
        err instanceof Error ? err.message : 'Unable to add Tata AIA policies.'
      );
    } finally {
      setSeedingTataAia(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-card border border-border rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg text-foreground flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-primary" aria-hidden="true" />
            <span>All-Category Insurance Products &amp; Tata AIA Policy Catalog</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            Term Insurance · Life Protection · Savings · Guaranteed Income · Child Future ·
            Retirement Pension · ULIP · Health &amp; Riders ({insurers.length} Insurers)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && canEdit && (
            <>
              <button
                type="button"
                disabled={seedingTataAia}
                onClick={() => void handleSeedAllTataAia()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                <span>
                  {seedingTataAia
                    ? 'Adding Tata AIA Plans...'
                    : missingTataAiaCount > 0
                      ? `Add All Tata AIA Policies (${missingTataAiaCount})`
                      : 'All 35 Tata AIA Policies Added'}
                </span>
              </button>
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed8Categories()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-accent" aria-hidden="true" />
                <span>{seeding ? 'Loading...' : 'Seed Multi-Insurer (8)'}</span>
              </button>
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Product</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filters Row */}
      <div className="bg-card border border-border rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search plan, company, UIN, retirement, child, ULIP..."
              aria-label="Search insurance products"
              className="w-full pl-8 pr-3 py-2 text-xs bg-background border border-border rounded-md"
            />
          </div>
          <select
            value={insurerFilter}
            onChange={(e) => setInsurerFilter(e.target.value)}
            aria-label="Filter by insurance company"
            className="px-3 py-2 text-xs font-semibold bg-background border border-border rounded-md"
          >
            <option value="all">All Insurance Companies ({insurers.length})</option>
            {insurers.map((ins) => (
              <option key={ins} value={ins}>
                {ins}
              </option>
            ))}
          </select>
          <div className="inline-flex rounded-md border border-border overflow-hidden text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`px-3 py-2 cursor-pointer whitespace-nowrap ${
                viewMode === 'grouped'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              Category-Wise
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-3 py-2 border-l border-border cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-background text-muted-foreground hover:text-foreground'
              }`}
            >
              Flat List
            </button>
          </div>
        </div>

        {/* 8 Insurance Categories Switcher */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              categoryFilter === 'all'
                ? 'bg-navy text-navy-foreground'
                : 'bg-background border border-border text-muted-foreground hover:text-foreground'
            }`}
          >
            All 8 Categories ({unifiedCatalog.length})
          </button>
          {ALL_8_CATEGORIES.map((cat) => {
            const count = unifiedCatalog.filter((p) => p.category === cat.id).length;
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-muted-foreground border-border hover:text-foreground'
                }`}
              >
                {cat.productType} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Catalog Split View */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 bg-card border border-border rounded-lg overflow-hidden">
          {filteredPlans.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground space-y-2">
              <p>No insurance products match your current category or search filter.</p>
              {user && canEdit && (
                <div className="flex flex-wrap justify-center gap-2">
                  {categoryFilter !== 'all' && (
                    <button
                      type="button"
                      disabled={seedingTataAia}
                      onClick={() => void handleSeedAllTataAia(categoryFilter)}
                      className="px-3.5 py-2 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer"
                    >
                      Load Tata AIA {CATEGORY_MAP.get(categoryFilter)?.productType} Policies
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="px-3.5 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
                  >
                    Add Custom Product in This Category
                  </button>
                </div>
              )}
            </div>
          ) : viewMode === 'grouped' ? (
            <div className="divide-y divide-border">
              {groupedByCategory.map((group) => (
                <div key={group.cat.id}>
                  <div className="bg-muted/75 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-border">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block px-2 py-0.5 text-[11px] font-bold rounded border ${group.cat.badgeClass}`}
                      >
                        {group.cat.productType}
                      </span>
                      <span className="text-xs font-semibold text-foreground">
                        {group.cat.label}
                      </span>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        ({group.items.length})
                      </span>
                    </div>
                    {user && canEdit && group.missingTataCount > 0 && (
                      <button
                        type="button"
                        disabled={seedingTataAia}
                        onClick={() => void handleSeedAllTataAia(group.cat.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded bg-navy text-navy-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                        <span>Add {group.missingTataCount} Tata AIA {group.cat.productType}</span>
                      </button>
                    )}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody className="divide-y divide-border">
                        {group.items.map((plan) => {
                          const isSelected = selectedPlan?.id === plan.id;
                          const isBuiltIn = 'isBuiltInPreview' in plan && plan.isBuiltInPreview;
                          return (
                            <tr
                              key={plan.id}
                              onClick={() => setSelectedId(plan.id)}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-primary/5' : 'hover:bg-muted/35'
                              }`}
                            >
                              <td className="py-2.5 px-4">
                                <div className="font-bold text-sm text-foreground">{plan.name}</div>
                                <div className="text-muted-foreground flex items-center gap-1 mt-0.5">
                                  <Building2 className="w-3 h-3 text-accent shrink-0" aria-hidden="true" />
                                  <span>
                                    {plan.insuranceCompany}
                                    {plan.uin ? ` · UIN ${plan.uin}` : ''}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                                ₹{plan.startingPremiumMonthly.toLocaleString('en-IN')}/mo
                              </td>
                              <td
                                className="py-2.5 px-4 text-right whitespace-nowrap space-x-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onCreateLeadFromPlan(plan.name, plan.startingPremiumMonthly)
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
                                >
                                  <Briefcase className="w-3 h-3" aria-hidden="true" />
                                  <span>Pitch</span>
                                </button>
                                {!isBuiltIn && canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(plan)}
                                    aria-label={`Edit ${plan.name}`}
                                    className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/60 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                                {!isBuiltIn &&
                                  user &&
                                  (isAdmin || plan.createdByUid === user.uid) && (
                                    <button
                                      type="button"
                                      disabled={deletingId === plan.id}
                                      onClick={() => void handleDeleteProduct(plan)}
                                      aria-label={`Delete ${plan.name}`}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-background text-danger border border-border hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-muted border-b border-border font-semibold text-muted-foreground">
                    <th className="py-3 px-4">Product &amp; Company</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Start Premium</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredPlans.map((plan) => {
                    const isSelected = selectedPlan?.id === plan.id;
                    const catMeta = CATEGORY_MAP.get(plan.category);
                    const isBuiltIn = 'isBuiltInPreview' in plan && plan.isBuiltInPreview;
                    return (
                      <tr
                        key={plan.id}
                        onClick={() => setSelectedId(plan.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-primary/5' : 'hover:bg-muted/35'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <div className="font-bold text-sm text-foreground">{plan.name}</div>
                          <div className="text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Building2 className="w-3 h-3 text-accent shrink-0" aria-hidden="true" />
                            <span>
                              {plan.insuranceCompany}
                              {plan.uin ? ` · UIN ${plan.uin}` : ''}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border font-semibold ${
                              catMeta?.badgeClass || 'bg-muted text-foreground border-border'
                            }`}
                          >
                            {catMeta?.productType || plan.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-bold text-foreground tabular-nums whitespace-nowrap">
                          ₹{plan.startingPremiumMonthly.toLocaleString('en-IN')}/mo
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap space-x-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onCreateLeadFromPlan(plan.name, plan.startingPremiumMonthly)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-primary text-primary-foreground cursor-pointer"
                          >
                            <Briefcase className="w-3 h-3" aria-hidden="true" />
                            <span>Pitch</span>
                          </button>
                          {!isBuiltIn && canEdit && (
                            <button
                              type="button"
                              onClick={() => openEditModal(plan)}
                              aria-label={`Edit ${plan.name}`}
                              className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-background text-primary border border-border hover:border-primary/60 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" aria-hidden="true" />
                            </button>
                          )}
                          {!isBuiltIn &&
                            user &&
                            (isAdmin || plan.createdByUid === user.uid) && (
                              <button
                                type="button"
                                disabled={deletingId === plan.id}
                                onClick={() => void handleDeleteProduct(plan)}
                                aria-label={`Delete ${plan.name}`}
                                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-semibold rounded-md bg-background text-danger border border-border hover:border-danger/60 hover:bg-danger/5 disabled:opacity-50 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Detail Card */}
        <div className="xl:col-span-5 bg-card border border-border rounded-lg p-5 space-y-4">
          {selectedPlan ? (
            <>
              <div className="border-b border-border pb-3">
                <div className="text-xs font-semibold text-primary">
                  {CATEGORY_MAP.get(selectedPlan.category)?.label || selectedPlan.category}
                </div>
                <h3 className="font-heading text-lg text-foreground mt-0.5">
                  {selectedPlan.name}
                </h3>
                <div className="text-xs font-semibold text-accent mt-0.5">
                  {selectedPlan.insuranceCompany}{' '}
                  {selectedPlan.uin ? `· UIN ${selectedPlan.uin}` : ''}
                </div>
                {selectedPlan.tagline && (
                  <p className="text-xs text-muted-foreground mt-1">{selectedPlan.tagline}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                <div className="bg-muted/45 border border-border rounded-md p-2.5">
                  <div className="text-muted-foreground">Entry Age</div>
                  <div className="font-bold text-foreground mt-0.5">
                    {selectedPlan.entryAge || '18–65 Yrs'}
                  </div>
                </div>
                <div className="bg-muted/45 border border-border rounded-md p-2.5">
                  <div className="text-muted-foreground">Maximum Cover</div>
                  <div className="font-bold text-foreground mt-0.5">
                    {selectedPlan.coverMax || 'Flexible Cover'}
                  </div>
                </div>
                <div className="bg-muted/45 border border-border rounded-md p-2.5">
                  <div className="text-muted-foreground">Advisor Commission</div>
                  <div className="font-bold text-success mt-0.5">
                    {selectedPlan.commissionRatePct ?? 18}% Year-1
                  </div>
                </div>
                <div className="bg-muted/45 border border-border rounded-md p-2.5">
                  <div className="text-muted-foreground">Policy Terms</div>
                  <div className="font-bold text-foreground mt-0.5">
                    {selectedPlan.policyTermOptions || '10–40 Years'}
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-3 space-y-1.5 text-xs">
                <div className="font-semibold text-foreground">
                  Tax Treatment &amp; Plan Highlights
                </div>
                {selectedPlan.taxBenefit && (
                  <p className="text-success font-medium">{selectedPlan.taxBenefit}</p>
                )}
                {selectedPlan.highlightsText && (
                  <ul className="space-y-1 pt-1">
                    {selectedPlan.highlightsText
                      .split('|')
                      .map((s) => s.trim())
                      .filter(Boolean)
                      .map((hl) => (
                        <li key={hl} className="flex items-start gap-1.5 text-foreground">
                          <Check
                            className="w-3.5 h-3.5 text-success shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{hl}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>

              <div className="border-t border-border pt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    onCreateLeadFromPlan(selectedPlan.name, selectedPlan.startingPremiumMonthly)
                  }
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 whitespace-nowrap cursor-pointer"
                >
                  Create Lead with Plan
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCalculatorWithPlan(selectedPlan.name)}
                  className="flex-1 py-2 px-3 text-xs font-semibold rounded-md border border-border bg-background text-foreground hover:border-accent whitespace-nowrap cursor-pointer"
                >
                  Run Illustration
                </button>
              </div>
            </>
          ) : (
            <div className="text-xs text-muted-foreground">
              Select a product to inspect insurer terms and commission rate.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingProduct ? 'Edit Insurance Product' : 'Add Insurance Product'}
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
        >
          <div className="bg-card border border-border rounded-lg max-w-xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading text-lg text-foreground">
                {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Add Insurance Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close product form"
                className="w-8 h-8 rounded-md border border-border flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-3 text-xs">
              {!editingProduct && (
                <div className="bg-muted/45 border border-border rounded-md p-3">
                  <label className="block font-semibold text-foreground mb-1">
                    Quick-Fill Tata AIA Policy (Category-Wise)
                  </label>
                  <select
                    defaultValue=""
                    onChange={(e) => applyTataAiaPresetToForm(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-background border border-border rounded-md font-medium"
                  >
                    <option value="">-- Choose a Tata AIA Policy to Auto-Fill (Optional) --</option>
                    {ALL_8_CATEGORIES.map((catMeta) => {
                      const catPlans = TATA_AIA_ALL_CATEGORY_PRODUCTS.filter(
                        (p) => p.category === catMeta.id
                      );
                      if (catPlans.length === 0) return null;
                      return (
                        <optgroup key={catMeta.id} label={catMeta.label}>
                          {catPlans.map((p) => (
                            <option key={p.name} value={p.name}>
                              {p.name} {p.uin ? `(UIN: ${p.uin})` : ''}
                            </option>
                          ))}
                        </optgroup>
                      );
                    })}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Plan / Product Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. SmartKid Future Shield"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Insurance Company *</label>
                  <input
                    type="text"
                    required
                    value={insuranceCompany}
                    onChange={(e) => setInsuranceCompany(e.target.value)}
                    placeholder="Tata AIA / HDFC Life / LIC / ICICI Pru"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">Insurance Category *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as InsuranceProductCategory)}
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  >
                    {ALL_8_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">UIN Code</label>
                  <input
                    type="text"
                    value={uin}
                    onChange={(e) => setUin(e.target.value)}
                    placeholder="110N160V05"
                    className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Start ₹/Mo *</label>
                  <input
                    type="number"
                    required
                    min={50}
                    value={startingPremiumMonthly}
                    onChange={(e) => setStartingPremiumMonthly(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Comm. %</label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={commissionRatePct}
                    onChange={(e) => setCommissionRatePct(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Entry Age</label>
                  <input
                    type="text"
                    value={entryAge}
                    onChange={(e) => setEntryAge(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Term Options</label>
                  <input
                    type="text"
                    value={policyTermOptions}
                    onChange={(e) => setPolicyTermOptions(e.target.value)}
                    className="w-full px-2.5 py-2 text-sm bg-background border border-border rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Max Cover / Sum Assured</label>
                <input
                  type="text"
                  value={coverMax}
                  onChange={(e) => setCoverMax(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Short Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="Guaranteed income + whole-life cover"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">Tax Benefit</label>
                <input
                  type="text"
                  value={taxBenefit}
                  onChange={(e) => setTaxBenefit(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">
                  Key Highlights (separate with |)
                </label>
                <textarea
                  rows={2}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  placeholder="Instant Video KYC | Waiver of Premium | Tax-Free Maturity"
                  className="w-full px-3 py-2 text-sm bg-background border border-border rounded-md"
                />
              </div>

              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={nriEligible}
                  onChange={(e) => setNriEligible(e.target.checked)}
                  className="rounded accent-primary w-4 h-4"
                />
                <span>NRI / OCI Eligible (18% NRE GST Waiver)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-md border border-border bg-background cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>{saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

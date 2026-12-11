export type MaktabFundCategory = 'Zakat' | 'Sadaqah' | 'Interest' | 'Other';

export interface MaktabCategoryTotals {
  collected: number;
  spent: number;
  currentBalance: number;
}

export interface MaktabByCategoryStats {
  zakat: MaktabCategoryTotals;
  sadaqah: MaktabCategoryTotals;
  interest: MaktabCategoryTotals;
  other: MaktabCategoryTotals;
}

export interface MaktabFundCategoryMeta {
  value: MaktabFundCategory;
  key: keyof MaktabByCategoryStats;
  label: string;
  shortLabel: string;
  hint: string;
  badgeClass: string;
  cardBorderClass: string;
  textClass: string;
  pillBgClass: string;
}

export const MAKTAB_FUND_CATEGORIES: MaktabFundCategory[] = [
  'Zakat',
  'Sadaqah',
  'Interest',
  'Other',
];

export const MAKTAB_FUND_CATEGORY_META: MaktabFundCategoryMeta[] = [
  {
    value: 'Zakat',
    key: 'zakat',
    label: 'Zakat',
    shortLabel: 'Zakat',
    hint: 'Obligatory Zakat allocated for eligible Maktab needs/students',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    cardBorderClass: 'border-emerald-500',
    textClass: 'text-emerald-700',
    pillBgClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    value: 'Sadaqah',
    key: 'sadaqah',
    label: 'Sadaqah',
    shortLabel: 'Sadaqah',
    hint: 'Voluntary charity for Maktab education & welfare',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    cardBorderClass: 'border-sky-500',
    textClass: 'text-sky-700',
    pillBgClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    value: 'Interest',
    key: 'interest',
    label: 'Interest',
    shortLabel: 'Interest',
    hint: 'Bank interest disposal (general/utility/facility expenses)',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
    cardBorderClass: 'border-amber-500',
    textClass: 'text-amber-700',
    pillBgClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  {
    value: 'Other',
    key: 'other',
    label: 'Other',
    shortLabel: 'Other',
    hint: 'General donations, fees, or unspecified Maktab funds',
    badgeClass: 'bg-slate-100 text-slate-800 border-slate-200',
    cardBorderClass: 'border-slate-400',
    textClass: 'text-slate-700',
    pillBgClass: 'bg-slate-50 text-slate-700 border-slate-200',
  },
];

export const EMPTY_CATEGORY_TOTALS: MaktabCategoryTotals = {
  collected: 0,
  spent: 0,
  currentBalance: 0,
};

export const EMPTY_MAKTAB_BY_CATEGORY: MaktabByCategoryStats = {
  zakat: { ...EMPTY_CATEGORY_TOTALS },
  sadaqah: { ...EMPTY_CATEGORY_TOTALS },
  interest: { ...EMPTY_CATEGORY_TOTALS },
  other: { ...EMPTY_CATEGORY_TOTALS },
};

export const normalizeMaktabFundCategory = (value?: string | null): MaktabFundCategory => {
  const normalized = String(value || '').trim().toLowerCase();
  if (normalized === 'zakat') return 'Zakat';
  if (normalized === 'sadaqah' || normalized === 'sadqah' || normalized === 'sadqa') return 'Sadaqah';
  if (normalized === 'interest' || normalized === 'riba') return 'Interest';
  return 'Other';
};

export const getMaktabCategoryMeta = (category?: string | null): MaktabFundCategoryMeta => {
  const resolved = normalizeMaktabFundCategory(category);
  return MAKTAB_FUND_CATEGORY_META.find((item) => item.value === resolved) || MAKTAB_FUND_CATEGORY_META[3];
};

export const getMaktabCategoryBalance = (
  byCategory: MaktabByCategoryStats | undefined,
  category: MaktabFundCategory
): MaktabCategoryTotals => {
  if (!byCategory) return { ...EMPTY_CATEGORY_TOTALS };
  const meta = getMaktabCategoryMeta(category);
  return byCategory[meta.key] || { ...EMPTY_CATEGORY_TOTALS };
};

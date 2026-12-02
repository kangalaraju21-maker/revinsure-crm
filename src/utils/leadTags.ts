export type LeadTagColor =
  | 'crimson'
  | 'cobalt'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'slate'
  | 'teal'
  | 'rose';

export interface TagColorDefinition {
  key: LeadTagColor;
  label: string;
  swatchClass: string;
  textClass: string;
  surfaceClass: string;
  borderClass: string;
}

export const TAG_COLOR_PALETTE: TagColorDefinition[] = [
  {
    key: 'crimson',
    label: 'Crimson',
    swatchClass: 'bg-rose-600',
    textClass: 'text-rose-700',
    surfaceClass: 'bg-rose-50',
    borderClass: 'border-rose-200',
  },
  {
    key: 'cobalt',
    label: 'Cobalt',
    swatchClass: 'bg-sky-600',
    textClass: 'text-sky-700',
    surfaceClass: 'bg-sky-50',
    borderClass: 'border-sky-200',
  },
  {
    key: 'emerald',
    label: 'Emerald',
    swatchClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    surfaceClass: 'bg-emerald-50',
    borderClass: 'border-emerald-200',
  },
  {
    key: 'amber',
    label: 'Amber',
    swatchClass: 'bg-amber-600',
    textClass: 'text-amber-800',
    surfaceClass: 'bg-amber-50',
    borderClass: 'border-amber-200',
  },
  {
    key: 'violet',
    label: 'Violet',
    swatchClass: 'bg-violet-600',
    textClass: 'text-violet-700',
    surfaceClass: 'bg-violet-50',
    borderClass: 'border-violet-200',
  },
  {
    key: 'teal',
    label: 'Teal',
    swatchClass: 'bg-teal-600',
    textClass: 'text-teal-700',
    surfaceClass: 'bg-teal-50',
    borderClass: 'border-teal-200',
  },
  {
    key: 'rose',
    label: 'Rose',
    swatchClass: 'bg-pink-600',
    textClass: 'text-pink-700',
    surfaceClass: 'bg-pink-50',
    borderClass: 'border-pink-200',
  },
  {
    key: 'slate',
    label: 'Slate',
    swatchClass: 'bg-slate-600',
    textClass: 'text-slate-700',
    surfaceClass: 'bg-slate-100',
    borderClass: 'border-slate-300',
  },
];

export function getTagColorStyle(color: LeadTagColor | string): TagColorDefinition {
  return (
    TAG_COLOR_PALETTE.find((item) => item.key === color) || TAG_COLOR_PALETTE[1]
  );
}

export const RECOMMENDED_STARTER_TAGS: Array<{
  name: string;
  color: LeadTagColor;
}> = [
  { name: 'HNI Prospect', color: 'violet' },
  { name: 'Urgent Callback', color: 'crimson' },
  { name: 'NRI GST Waiver', color: 'cobalt' },
  { name: 'Medical Pending', color: 'amber' },
];

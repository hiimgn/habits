export interface HabitColorSwatch {
  id: string;
  hex: string | null;
  vi: string;
  en: string;
}

export const HABIT_COLOR_SWATCHES: HabitColorSwatch[] = [
  { id: 'default', hex: null, vi: 'Mặc định (Đơn sắc)', en: 'Default (Monochrome)' },
  { id: 'rose', hex: '#E88B8C', vi: 'Hồng san hô', en: 'Coral Rose' },
  { id: 'crimson', hex: '#EF4444', vi: 'Đỏ', en: 'Red' },
  { id: 'amber', hex: '#F59E0B', vi: 'Vàng hổ phách', en: 'Amber' },
  { id: 'emerald', hex: '#10B981', vi: 'Xanh ngọc', en: 'Emerald' },
  { id: 'teal', hex: '#14B8A6', vi: 'Xanh mòng két', en: 'Teal' },
  { id: 'sky', hex: '#38BDF8', vi: 'Xanh trời', en: 'Sky Blue' },
  { id: 'blue', hex: '#3B82F6', vi: 'Xanh dương', en: 'Blue' },
  { id: 'indigo', hex: '#6366F1', vi: 'Chàm', en: 'Indigo' },
  { id: 'violet', hex: '#A855F7', vi: 'Tím', en: 'Violet' },
  { id: 'pink', hex: '#EC4899', vi: 'Hồng', en: 'Pink' },
  { id: 'orange', hex: '#F97316', vi: 'Cam', en: 'Orange' },
];

/**
 * Compute readable foreground text color (#09090b or #fafafa) for a solid hex background
 * using WCAG 2.1 relative luminance.
 */
export function getAccentContrastText(hex: string): '#09090b' | '#fafafa' {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return '#fafafa';
  const r8 = parseInt(clean.slice(0, 2), 16);
  const g8 = parseInt(clean.slice(2, 4), 16);
  const b8 = parseInt(clean.slice(4, 6), 16);
  if (!Number.isFinite(r8) || !Number.isFinite(g8) || !Number.isFinite(b8)) {
    return '#fafafa';
  }
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r8) + 0.7152 * toLinear(g8) + 0.0722 * toLinear(b8);
  return lum > 0.36 ? '#09090b' : '#fafafa';
}

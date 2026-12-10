import { Angry, Frown, Laugh, Meh, Smile } from 'lucide-react';
import type { Lang } from '@/lib/i18n';

export const MOOD_LEVELS = [
  { value: 1, label: { vi: 'Rất tệ', en: 'Awful' }, icon: Angry },
  { value: 2, label: { vi: 'Buồn', en: 'Bad' }, icon: Frown },
  { value: 3, label: { vi: 'Bình thường', en: 'Okay' }, icon: Meh },
  { value: 4, label: { vi: 'Vui', en: 'Good' }, icon: Smile },
  { value: 5, label: { vi: 'Rất vui', en: 'Great' }, icon: Laugh },
] as const;

export function getMoodLabel(value: number | undefined, lang: Lang = 'vi'): string {
  if (value === undefined) return lang === 'vi' ? 'Chưa ghi' : 'Not logged';
  const found = MOOD_LEVELS.find((m) => m.value === value);
  return found ? found.label[lang] : lang === 'vi' ? `Mức ${value}` : `Level ${value}`;
}

export function getMoodIcon(value: number | undefined) {
  if (value === undefined) return Smile;
  const found = MOOD_LEVELS.find((m) => m.value === value);
  return found ? found.icon : Smile;
}

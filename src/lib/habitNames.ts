import type { Lang } from './i18n';

interface BilingualHabitEntry {
  id: string;
  vi: string;
  en: string;
  aliasesVi?: readonly string[];
  aliasesEn?: readonly string[];
}

/**
 * Bidirectional bilingual dictionary for all built-in habit suggestions
 * plus common short synonyms users frequently type by hand.
 */
const BILINGUAL_HABIT_NAMES: readonly BilingualHabitEntry[] = [
  // Fitness
  {
    id: 'exercise',
    vi: 'Tập thể dục',
    en: 'Exercise',
    aliasesVi: ['Thể dục', 'Tập gym'],
    aliasesEn: ['Workout', 'Work Out', 'Gym'],
  },
  {
    id: 'run',
    vi: 'Chạy bộ',
    en: 'Run',
    aliasesVi: ['Chạy'],
    aliasesEn: ['Running', 'Jogging'],
  },
  { id: 'cardio', vi: 'Cardio', en: 'Cardio' },
  {
    id: 'lift_weights',
    vi: 'Nâng tạ',
    en: 'Lift Weights',
    aliasesVi: ['Tập tạ'],
    aliasesEn: ['Weightlifting', 'Strength Training'],
  },
  { id: 'yoga', vi: 'Yoga', en: 'Yoga' },
  {
    id: 'stretch',
    vi: 'Giãn cơ',
    en: 'Stretch',
    aliasesEn: ['Stretching'],
  },

  // Health
  {
    id: 'drink_water',
    vi: 'Uống nước',
    en: 'Drink Water',
    aliasesEn: ['Water', 'Hydrate'],
  },
  {
    id: 'wake_up_early',
    vi: 'Dậy sớm',
    en: 'Wake Up Early',
    aliasesEn: ['Wake Early'],
  },
  { id: 'sleep_early', vi: 'Ngủ sớm', en: 'Sleep Early' },
  {
    id: 'sleep',
    vi: 'Ngủ',
    en: 'Sleep',
    aliasesVi: ['Giấc ngủ'],
  },
  {
    id: 'eat_vegetables',
    vi: 'Ăn rau xanh',
    en: 'Eat Vegetables',
    aliasesVi: ['Ăn rau'],
    aliasesEn: ['Eat Veggies'],
  },
  {
    id: 'take_vitamins',
    vi: 'Uống vitamin',
    en: 'Take Vitamins',
    aliasesEn: ['Vitamins'],
  },

  // Mind & Study
  {
    id: 'read',
    vi: 'Đọc sách',
    en: 'Read',
    aliasesVi: ['Đọc'],
    aliasesEn: ['Reading', 'Read Books'],
  },
  {
    id: 'study',
    vi: 'Học bài',
    en: 'Study',
    aliasesVi: ['Học tập', 'Học'],
    aliasesEn: ['Studying'],
  },
  {
    id: 'learn_language',
    vi: 'Học ngoại ngữ',
    en: 'Learn a Language',
    aliasesEn: ['Language Learning', 'Study Language'],
  },
  {
    id: 'meditate',
    vi: 'Thiền',
    en: 'Meditate',
    aliasesVi: ['Thiền định'],
    aliasesEn: ['Meditation'],
  },
  {
    id: 'code',
    vi: 'Viết code',
    en: 'Code',
    aliasesVi: ['Lập trình'],
    aliasesEn: ['Coding', 'Programming'],
  },

  // Chores
  {
    id: 'clean_room',
    vi: 'Dọn phòng',
    en: 'Clean Room',
    aliasesVi: ['Dọn nhà', 'Dọn dẹp'],
  },
  {
    id: 'wash_dishes',
    vi: 'Rửa bát',
    en: 'Wash Dishes',
    aliasesVi: ['Rửa chén'],
    aliasesEn: ['Do Dishes'],
  },
  {
    id: 'laundry',
    vi: 'Giặt đồ',
    en: 'Laundry',
    aliasesVi: ['Giặt quần áo'],
    aliasesEn: ['Do Laundry'],
  },
  { id: 'vacuum', vi: 'Hút bụi', en: 'Vacuum' },
  { id: 'take_out_trash', vi: 'Đổ rác', en: 'Take Out Trash' },

  // Reduce (negative target)
  { id: 'less_smoking', vi: 'Giảm hút thuốc', en: 'Less Smoking' },
  { id: 'less_drinking', vi: 'Giảm rượu bia', en: 'Less Drinking' },
  {
    id: 'less_sweets',
    vi: 'Giảm đồ ngọt',
    en: 'Less Sweets',
    aliasesEn: ['Less Sugar'],
  },
  {
    id: 'less_phone_time',
    vi: 'Giảm lướt điện thoại',
    en: 'Less Phone Time',
    aliasesEn: ['Less Screen Time'],
  },
  { id: 'less_coffee', vi: 'Giảm cà phê', en: 'Less Coffee' },

  // Quit
  {
    id: 'quit_smoking',
    vi: 'Bỏ thuốc lá',
    en: 'Quit Smoking',
    aliasesVi: ['Cai thuốc lá', 'Bỏ thuốc'],
  },
  {
    id: 'quit_drinking',
    vi: 'Bỏ rượu bia',
    en: 'Quit Drinking',
    aliasesEn: ['Quit Alcohol'],
  },
  { id: 'quit_social_media', vi: 'Bỏ mạng xã hội', en: 'Quit Social Media' },
  { id: 'quit_staying_up_late', vi: 'Bỏ thức khuya', en: 'Quit Staying Up Late' },
  { id: 'quit_gaming', vi: 'Bỏ chơi game', en: 'Quit Gaming' },
  { id: 'quit_soda', vi: 'Bỏ nước ngọt', en: 'Quit Soda' },

  // Health Connect / Activity metrics
  {
    id: 'steps',
    vi: 'Bước chân',
    en: 'Steps',
    aliasesVi: ['Số bước', 'Số bước chân'],
    aliasesEn: ['Step Count', 'Daily Steps'],
  },
  {
    id: 'walk',
    vi: 'Đi bộ',
    en: 'Walk',
    aliasesEn: ['Walking'],
  },
  { id: 'distance', vi: 'Quãng đường', en: 'Distance' },
  {
    id: 'calories_burned',
    vi: 'Calo tiêu thụ',
    en: 'Calories Burned',
    aliasesVi: ['Calo'],
    aliasesEn: ['Calories', 'Active Calories'],
  },

  // Special tracking types
  {
    id: 'journal',
    vi: 'Viết nhật ký',
    en: 'Journal',
    aliasesVi: ['Nhật ký'],
    aliasesEn: ['Journaling', 'Daily Journal'],
  },
  { id: 'mood', vi: 'Tâm trạng', en: 'Mood' },
  {
    id: 'body_weight',
    vi: 'Cân nặng',
    en: 'Body Weight',
    aliasesEn: ['Weight'],
  },
];

function normalizeExactNameKey(raw: string): string {
  return raw.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function foldAsciiNameKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

const BY_EXACT_LOWER = new Map<string, BilingualHabitEntry>();
const BY_FOLDED_ASCII = new Map<string, BilingualHabitEntry>();

for (const entry of BILINGUAL_HABIT_NAMES) {
  const variants = [
    entry.vi,
    entry.en,
    ...(entry.aliasesVi ?? []),
    ...(entry.aliasesEn ?? []),
  ];
  for (const variant of variants) {
    const exactKey = normalizeExactNameKey(variant);
    if (exactKey && !BY_EXACT_LOWER.has(exactKey)) {
      BY_EXACT_LOWER.set(exactKey, entry);
    }
    const foldedKey = foldAsciiNameKey(variant);
    if (foldedKey && !BY_FOLDED_ASCII.has(foldedKey)) {
      BY_FOLDED_ASCII.set(foldedKey, entry);
    }
  }
}

/**
 * Localize a habit's display name into `lang` when it matches a known bilingual
 * preset/synonym (e.g. "Cân nặng" <-> "Body Weight", "Học bài" <-> "Study").
 * Custom user-authored names are returned untouched.
 */
export function displayHabitName(name: string, lang: Lang): string {
  if (!name) return name;
  const matched = BY_EXACT_LOWER.get(normalizeExactNameKey(name));
  if (!matched) return name;
  return lang === 'vi' ? matched.vi : matched.en;
}

/**
 * Canonical cross-language key for duplicate habit detection:
 * maps equivalent VI/EN preset names (e.g. "Cân nặng", "Body Weight", "Weight")
 * to the same canonical token while falling back to diacritic-insensitive folding
 * for custom names.
 */
export function canonicalHabitNameKey(name: string): string {
  const folded = foldAsciiNameKey(name);
  if (!folded) return '';
  const matched = BY_EXACT_LOWER.get(normalizeExactNameKey(name)) ?? BY_FOLDED_ASCII.get(folded);
  return matched ? `__preset__:${matched.id}` : folded;
}

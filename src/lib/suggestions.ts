import type { HealthConnectAutoSource } from '@/integrations/types';
import type { Lang, TKey } from '@/lib/i18n';
import type { HabitDraft, HabitGoalType, HabitSection, HabitType } from '@/types/habit';

export interface Suggestion {
  label: { vi: string; en: string };
  unit: { vi: string; en: string };
  type: HabitType;
  section: HabitSection;
  target: number;
  goalType?: HabitGoalType;
  healthAutoSource?: HealthConnectAutoSource;
}

export interface SuggestionRow {
  rowLabelKey?: TKey;
  items: Suggestion[];
  placeholders?: number;
}

export interface SuggestionSection {
  id: string;
  titleKey: TKey;
  descKey: TKey;
  iconName: 'square-check' | 'ban' | 'heart' | 'notebook-pen' | 'smile' | 'scale';
  rows: SuggestionRow[];
}

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

function makeSuggestion(
  viLabel: string,
  enLabel: string,
  type: HabitType,
  section: HabitSection,
  target: number,
  viUnit: string,
  enUnit: string,
  goalType: HabitGoalType = 'positive',
  healthAutoSource?: HealthConnectAutoSource,
): Suggestion {
  return {
    label: { vi: viLabel, en: enLabel },
    unit: { vi: viUnit, en: enUnit },
    type,
    section,
    target,
    goalType,
    healthAutoSource,
  };
}

export function toHabitDraft(item: Suggestion, lang: Lang): HabitDraft {
  return {
    name: item.label[lang],
    type: item.type,
    section: item.section,
    target: item.target,
    unit: item.unit[lang],
    weeklyDays: [...ALL_DAYS],
    goalType: item.goalType ?? 'positive',
    goalPeriod: 'day',
    stepAmount: 1,
    listId: 'default',
    timerDefaultMode: 'stopwatch',
    timerDefaultCountdownSeconds: 15 * 60,
    reminders: [],
    healthAutoSource: item.healthAutoSource,
  };
}

export const SUGGESTION_SECTIONS: SuggestionSection[] = [
  {
    id: 'count',
    titleKey: 'catCount',
    descKey: 'catCountDesc',
    iconName: 'square-check',
    rows: [
      {
        rowLabelKey: 'rowFitness',
        items: [
          makeSuggestion('Tập thể dục', 'Exercise', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Chạy bộ', 'Run', 'timer', 'daily', 30, 'phút', 'min'),
          makeSuggestion('Cardio', 'Cardio', 'timer', 'daily', 20, 'phút', 'min'),
          makeSuggestion('Nâng tạ', 'Lift Weights', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Yoga', 'Yoga', 'timer', 'daily', 15, 'phút', 'min'),
          makeSuggestion('Giãn cơ', 'Stretch', 'timer', 'daily', 10, 'phút', 'min'),
        ],
      },
      {
        rowLabelKey: 'rowHealth',
        items: [
          makeSuggestion('Uống nước', 'Drink Water', 'count', 'daily', 8, 'ly', 'glasses'),
          makeSuggestion('Dậy sớm', 'Wake Up Early', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Ngủ sớm', 'Sleep Early', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Ăn rau xanh', 'Eat Vegetables', 'count', 'daily', 2, 'bữa', 'meals'),
          makeSuggestion('Uống vitamin', 'Take Vitamins', 'count', 'daily', 1, 'viên', 'pills'),
        ],
      },
      {
        rowLabelKey: 'rowMind',
        items: [
          makeSuggestion('Đọc sách', 'Read', 'count', 'daily', 20, 'trang', 'pages'),
          makeSuggestion('Học bài', 'Study', 'timer', 'daily', 90, 'phút', 'min'),
          makeSuggestion('Học ngoại ngữ', 'Learn a Language', 'timer', 'daily', 30, 'phút', 'min'),
          makeSuggestion('Thiền', 'Meditate', 'timer', 'daily', 10, 'phút', 'min'),
          makeSuggestion('Viết code', 'Code', 'timer', 'daily', 60, 'phút', 'min'),
        ],
      },
      {
        rowLabelKey: 'rowChores',
        items: [
          makeSuggestion('Dọn phòng', 'Clean Room', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Rửa bát', 'Wash Dishes', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Giặt đồ', 'Laundry', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Hút bụi', 'Vacuum', 'count', 'daily', 1, 'lần', 'times'),
          makeSuggestion('Đổ rác', 'Take Out Trash', 'count', 'daily', 1, 'lần', 'times'),
        ],
      },
      {
        rowLabelKey: 'rowReduce',
        items: [
          makeSuggestion('Giảm hút thuốc', 'Less Smoking', 'count', 'daily', 1, 'lần', 'times', 'negative'),
          makeSuggestion('Giảm rượu bia', 'Less Drinking', 'count', 'daily', 1, 'lần', 'times', 'negative'),
          makeSuggestion('Giảm đồ ngọt', 'Less Sweets', 'count', 'daily', 1, 'lần', 'times', 'negative'),
          makeSuggestion('Giảm lướt điện thoại', 'Less Phone Time', 'count', 'daily', 1, 'lần', 'times', 'negative'),
          makeSuggestion('Giảm cà phê', 'Less Coffee', 'count', 'daily', 1, 'lần', 'times', 'negative'),
        ],
      },
    ],
  },
  {
    id: 'quit',
    titleKey: 'catQuit',
    descKey: 'catQuitDesc',
    iconName: 'ban',
    rows: [
      {
        items: [
          makeSuggestion('Bỏ thuốc lá', 'Quit Smoking', 'quit', 'other', 0, 'lần', 'times'),
          makeSuggestion('Bỏ rượu bia', 'Quit Drinking', 'quit', 'other', 0, 'lần', 'times'),
          makeSuggestion('Bỏ mạng xã hội', 'Quit Social Media', 'quit', 'other', 0, 'lần', 'times'),
          makeSuggestion('Bỏ thức khuya', 'Quit Staying Up Late', 'quit', 'other', 0, 'lần', 'times'),
          makeSuggestion('Bỏ chơi game', 'Quit Gaming', 'quit', 'other', 0, 'lần', 'times'),
          makeSuggestion('Bỏ nước ngọt', 'Quit Soda', 'quit', 'other', 0, 'lần', 'times'),
        ],
      },
    ],
  },
  {
    id: 'health-manual',
    titleKey: 'catHealth',
    descKey: 'catHealthDesc',
    iconName: 'heart',
    rows: [
      {
        items: [
          makeSuggestion('Bước chân', 'Steps', 'count', 'daily', 8000, 'bước', 'steps', 'positive', 'steps'),
          makeSuggestion('Đi bộ', 'Walk', 'timer', 'daily', 30, 'phút', 'min'),
          makeSuggestion('Quãng đường', 'Distance', 'count', 'daily', 3, 'km', 'km', 'positive', 'distance'),
          makeSuggestion('Calo tiêu thụ', 'Calories Burned', 'count', 'daily', 500, 'kcal', 'kcal', 'positive', 'calories'),
        ],
      },
    ],
  },
  {
    id: 'journal',
    titleKey: 'catJournal',
    descKey: 'catJournalDesc',
    iconName: 'notebook-pen',
    rows: [
      {
        items: [
          makeSuggestion('Viết nhật ký', 'Journal', 'journal', 'daily', 1, 'lần', 'times'),
        ],
        placeholders: 3,
      },
    ],
  },
  {
    id: 'mood',
    titleKey: 'catMood',
    descKey: 'catMoodDesc',
    iconName: 'smile',
    rows: [
      {
        items: [makeSuggestion('Tâm trạng', 'Mood', 'mood', 'other', 100, '', '')],
        placeholders: 3,
      },
    ],
  },
  {
    id: 'body-weight',
    titleKey: 'catWeight',
    descKey: 'catWeightDesc',
    iconName: 'scale',
    rows: [
      {
        items: [makeSuggestion('Cân nặng', 'Body Weight', 'weight', 'other', 0, 'kg', 'kg')],
        placeholders: 3,
      },
    ],
  },
];

import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { AppSheet, IconButton, type AppSheetStep } from '@/components/app';
import { HabitFormBody } from '@/components/HabitFormModal';
import { NewHabitPage } from '@/components/NewHabitPage';
import { TrackingTypeContent } from '@/components/TrackingTypePicker';
import { useI18n, type Lang } from '@/lib/i18n';
import type { Habit, HabitDraft, HabitList, HabitType } from '@/types/habit';

interface CreateHabitSheetProps {
  open: boolean;
  existingHabits: Habit[];
  customLists: HabitList[];
  onClose: () => void;
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onSave: (values: HabitDraft) => Promise<boolean> | boolean | void;
  onOpenExistingHabit: (habit: Habit) => void;
}

function buildDefaultDraftForType(
  prefillName: string,
  chosenType: HabitType,
  lang: Lang,
  carry?: Partial<HabitDraft>,
): HabitDraft {
  const base: HabitDraft =
    chosenType === 'timer'
      ? {
          name: prefillName,
          type: 'timer',
          section: 'daily',
          target: 30,
          unit: lang === 'vi' ? 'phút' : 'minutes',
          weeklyDays: [0, 1, 2, 3, 4, 5, 6],
          goalType: 'positive',
          goalPeriod: 'day',
          stepAmount: 1,
          listId: 'default',
          timerDefaultMode: 'countdown',
          timerDefaultCountdownSeconds: 1800,
          reminders: [],
        }
      : chosenType === 'quit'
        ? {
            name: prefillName,
            type: 'quit',
            section: 'other',
            target: 0,
            unit: lang === 'vi' ? 'lần' : 'times',
            weeklyDays: [0, 1, 2, 3, 4, 5, 6],
            goalType: 'positive',
            goalPeriod: 'day',
            stepAmount: 1,
            listId: 'default',
            timerDefaultMode: 'stopwatch',
            timerDefaultCountdownSeconds: 900,
            reminders: [],
          }
        : chosenType === 'mood'
          ? {
              name: prefillName,
              type: 'mood',
              section: 'other',
              target: 5,
              unit: '',
              weeklyDays: [0, 1, 2, 3, 4, 5, 6],
              goalType: 'positive',
              goalPeriod: 'day',
              stepAmount: 1,
              listId: 'default',
              timerDefaultMode: 'stopwatch',
              timerDefaultCountdownSeconds: 900,
              reminders: [],
            }
          : chosenType === 'weight'
            ? {
                name: prefillName,
                type: 'weight',
                section: 'other',
                target: 0,
                unit: 'kg',
                weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                goalType: 'positive',
                goalPeriod: 'day',
                stepAmount: 1,
                listId: 'default',
                timerDefaultMode: 'stopwatch',
                timerDefaultCountdownSeconds: 900,
                reminders: [],
              }
            : {
                name: prefillName,
                type: chosenType,
                section: 'daily',
                target: 1,
                unit: lang === 'vi' ? 'lần' : 'times',
                weeklyDays: [0, 1, 2, 3, 4, 5, 6],
                goalType: 'positive',
                goalPeriod: 'day',
                stepAmount: 1,
                listId: 'default',
                timerDefaultMode: 'stopwatch',
                timerDefaultCountdownSeconds: 900,
                reminders: [],
              };

  if (!carry) return base;
  return {
    ...base,
    name: carry.name !== undefined ? carry.name : base.name,
    description: carry.description !== undefined ? carry.description : base.description,
    listId: carry.listId !== undefined ? carry.listId : base.listId,
    reminders: carry.reminders !== undefined ? carry.reminders : base.reminders,
  };
}

export function CreateHabitSheet({
  open,
  existingHabits,
  customLists,
  onClose,
  onCreateCustomList,
  onSave,
  onOpenExistingHabit,
}: CreateHabitSheetProps) {
  const { lang, t } = useI18n();
  const [flowMode, setFlowMode] = useState<'custom' | 'suggestion'>('custom');
  const [stepIndex, setStepIndex] = useState(0);
  const [searchMode, setSearchMode] = useState(false);
  const [query, setQuery] = useState('');
  const [customType, setCustomType] = useState<HabitType>('count');
  const [carriedPartial, setCarriedPartial] = useState<Partial<HabitDraft> | undefined>(undefined);
  const [formDraft, setFormDraft] = useState<HabitDraft | null>(null);
  const [formState, setFormState] = useState({ dirty: false, canSubmit: false });
  const submitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    setFlowMode('custom');
    setStepIndex(0);
    setSearchMode(false);
    setQuery('');
    setCustomType('count');
    setCarriedPartial(undefined);
    setFormDraft(null);
    setFormState({ dirty: false, canSubmit: false });
  }, [open]);

  const startCustomFlow = (prefillName?: string) => {
    const cleanName = (prefillName ?? '').trim();
    setFlowMode('custom');
    setCustomType('count');
    setCarriedPartial(cleanName ? { name: cleanName } : undefined);
    setFormDraft(buildDefaultDraftForType(cleanName, 'count', lang));
    setStepIndex(1);
  };

  const handlePickSuggestion = (draft: HabitDraft) => {
    setFlowMode('suggestion');
    setCustomType(draft.type);
    setCarriedPartial(undefined);
    setFormDraft(draft);
    setStepIndex(1);
  };

  const steps: AppSheetStep[] = useMemo(() => {
    const suggestionsStep: AppSheetStep = {
      id: 'suggestions',
      title: t('newHabitTitle'),
      subtitle: !searchMode ? t('trySuggestion') : undefined,
      dirty: false,
      headerActions: (
        <IconButton
          variant="surface-elevated"
          size="sm"
          active={searchMode}
          onClick={() => {
            setSearchMode((prev) => {
              if (prev) setQuery('');
              return !prev;
            });
          }}
          aria-label={t('searchHabitsBtn')}
          title={t('searchHabitsBtn')}
        >
          <Search className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      ),
      primaryAction: {
        label: t('customHabitBtn'),
        onClick: () => startCustomFlow(query),
      },
    };

    const formStep: AppSheetStep = {
      id: 'form',
      title: t('habitCreateTitle'),
      dirty: formState.dirty,
      primaryAction: {
        label: t('createHabitBtn'),
        disabled: !formState.canSubmit,
        onClick: () => submitRef.current?.(),
      },
    };

    if (flowMode === 'suggestion') {
      return [suggestionsStep, formStep];
    }

    const trackingStep: AppSheetStep = {
      id: 'tracking',
      title: t('trackingPickerTitle'),
      subtitle: carriedPartial?.name?.trim() || formDraft?.name?.trim() || t('customHabitBtn'),
      dirty: false,
      primaryAction: {
        label: t('nextBtn'),
        onClick: () => {
          setFormDraft(
            buildDefaultDraftForType(
              carriedPartial?.name?.trim() || formDraft?.name?.trim() || '',
              customType,
              lang,
              carriedPartial,
            ),
          );
          setStepIndex(2);
        },
      },
    };

    return [suggestionsStep, trackingStep, formStep];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    flowMode,
    searchMode,
    query,
    customType,
    carriedPartial,
    formDraft,
    formState.dirty,
    formState.canSubmit,
    lang,
    t,
  ]);

  const activeStepId = steps[Math.min(stepIndex, steps.length - 1)]?.id ?? 'suggestions';

  return (
    <AppSheet
      open={open}
      onClose={onClose}
      size="form"
      title={t('newHabitTitle')}
      maxWidthClass="max-w-2xl"
      steps={steps}
      step={stepIndex}
      onStepChange={setStepIndex}
      onDiscardConfirm={() => {
        setFormState((prev) => ({ ...prev, dirty: false }));
      }}
    >
      {activeStepId === 'suggestions' ? (
        <NewHabitPage
          existingHabits={existingHabits}
          searchMode={searchMode}
          query={query}
          onQueryChange={setQuery}
          onPickSuggestion={handlePickSuggestion}
          onCustomHabit={(prefill) => startCustomFlow(prefill)}
          onOpenExistingHabit={(existing) => {
            onClose();
            onOpenExistingHabit(existing);
          }}
        />
      ) : activeStepId === 'tracking' ? (
        <TrackingTypeContent
          selectedType={customType}
          onSelectType={setCustomType}
        />
      ) : (
        <HabitFormBody
          open={open && activeStepId === 'form'}
          editingHabit={null}
          initialValues={formDraft}
          existingHabits={existingHabits}
          customLists={customLists}
          onCreateCustomList={onCreateCustomList}
          onClose={onClose}
          onSave={async (values) => {
            const res = await onSave(values);
            return res !== false;
          }}
          onOpenExistingHabit={(existing) => {
            onClose();
            onOpenExistingHabit(existing);
          }}
          onRequestTrackingPicker={(partial) => {
            setCarriedPartial(partial);
            setCustomType(partial.type || 'count');
            setFlowMode('custom');
            setStepIndex(1);
          }}
          submitRef={submitRef}
          onFormStateChange={setFormState}
        />
      )}
    </AppSheet>
  );
}

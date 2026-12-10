import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { AppSheet, type AppSheetStep } from '@/components/app';
import { HabitFormBody } from '@/components/HabitFormModal';
import { NewHabitPage } from '@/components/NewHabitPage';
import { TrackingTypeContent } from '@/components/TrackingTypePicker';
import { findExistingJournalHabit } from '@/lib/habitForm';
import { useI18n, type Lang } from '@/lib/i18n';
import type { Habit, HabitDraft, HabitList, HabitType } from '@/types/habit';

interface CreateHabitSheetProps {
  open: boolean;
  existingHabits: Habit[];
  customLists: HabitList[];
  onClose: () => void;
  onCreateCustomList: (name: string) => Promise<HabitList> | HabitList;
  onSave: (values: HabitDraft) => Promise<boolean> | boolean | void;
  onRestoreHabit?: (habit: Habit) => Promise<boolean> | boolean | void;
}

function buildDefaultDraftForType(
  prefillName: string,
  chosenType: HabitType,
  lang: Lang,
): HabitDraft {
  if (chosenType === 'timer') {
    return {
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
    };
  }
  if (chosenType === 'quit') {
    return {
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
    };
  }
  if (chosenType === 'mood') {
    return {
      name: prefillName,
      type: 'mood',
      section: 'other',
      target: 100,
      unit: '',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      goalType: 'positive',
      goalPeriod: 'day',
      stepAmount: 1,
      listId: 'default',
      timerDefaultMode: 'stopwatch',
      timerDefaultCountdownSeconds: 900,
      reminders: [],
    };
  }
  if (chosenType === 'weight') {
    return {
      name: prefillName,
      type: 'weight',
      section: 'other',
      target: 0,
      unit: 'kg',
      weeklyDays: [0, 1, 2, 3, 4, 5, 6],
      goalType: 'positive',
      goalPeriod: 'day',
      weightGoalEnabled: false,
      weightGoalKg: null,
      stepAmount: 1,
      listId: 'default',
      timerDefaultMode: 'stopwatch',
      timerDefaultCountdownSeconds: 900,
      reminders: [],
    };
  }
  return {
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
}

export function CreateHabitSheet({
  open,
  existingHabits,
  customLists,
  onClose,
  onCreateCustomList,
  onSave,
  onRestoreHabit,
}: CreateHabitSheetProps) {
  const { lang, t } = useI18n();
  const [stepIndex, setStepIndex] = useState(0);
  const [selectedType, setSelectedType] = useState<HabitType>('count');
  const [draftTypePickerOpen, setDraftTypePickerOpen] = useState(false);
  const [draftTypeChoice, setDraftTypeChoice] = useState<HabitType>('count');
  const [formDraft, setFormDraft] = useState<HabitDraft | null>(null);
  const [formState, setFormState] = useState({ dirty: false, canSubmit: false });
  const submitRef = useRef<(() => void) | null>(null);
  const existingJournalHabit = useMemo(
    () => findExistingJournalHabit(existingHabits),
    [existingHabits],
  );

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setSelectedType('count');
    setDraftTypePickerOpen(false);
    setDraftTypeChoice('count');
    setFormDraft(null);
    setFormState({ dirty: false, canSubmit: false });
  }, [open]);

  const startCustomFlow = () => {
    setSelectedType('count');
    setDraftTypeChoice('count');
    setFormDraft(buildDefaultDraftForType('', 'count', lang));
    setStepIndex(1);
  };

  const handlePickSuggestion = (draft: HabitDraft) => {
    setSelectedType(draft.type);
    setDraftTypeChoice(draft.type);
    setFormDraft(draft);
    setStepIndex(1);
  };

  const steps: AppSheetStep[] = useMemo(() => {
    const suggestionsStep: AppSheetStep = {
      id: 'suggestions',
      title: t('newHabitTitle'),
      subtitleDescription: t('trySuggestion'),
      subtitle: (
        <div className="flex items-center justify-between gap-3">
          <span className="text-[13px] text-[var(--text-secondary)] truncate">
            {t('trySuggestion')}
          </span>
          <button
            type="button"
            onClick={startCustomFlow}
            className="relative shrink-0 inline-flex items-center gap-1 h-8 px-3 rounded-full bg-[var(--bg-surface-2)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs font-semibold text-[var(--text-primary)] active:scale-[0.97] transition-all cursor-pointer after:content-[''] after:absolute after:left-1/2 after:top-1/2 after:-translate-x-1/2 after:-translate-y-1/2 after:min-w-[44px] after:min-h-[44px]"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
            <span>{t('customCreateShortPill')}</span>
          </button>
        </div>
      ),
      dirty: false,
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

    return [suggestionsStep, formStep];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formState.dirty, formState.canSubmit, lang, t]);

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
          onPickSuggestion={handlePickSuggestion}
          onRestoreHabit={onRestoreHabit}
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
          onRestoreHabit={onRestoreHabit}
          externalType={selectedType}
          onRequestTrackingPicker={(partial) => {
            setDraftTypeChoice(partial.type || selectedType);
            setDraftTypePickerOpen(true);
          }}
          submitRef={submitRef}
          onFormStateChange={setFormState}
        />
      )}

      {/* Layer-2 Sub-Sheet: Tracking Type Picker */}
      <AppSheet
        open={draftTypePickerOpen}
        onClose={() => setDraftTypePickerOpen(false)}
        size="compact"
        title={t('trackingPickerTitle')}
        maxWidthClass="max-w-lg"
        primaryAction={{
          label: t('applyBtn'),
          disabled: draftTypeChoice === 'journal' && Boolean(existingJournalHabit),
          onClick: () => {
            if (draftTypeChoice === 'journal' && existingJournalHabit) return;
            setSelectedType(draftTypeChoice);
            setDraftTypePickerOpen(false);
          },
        }}
      >
        <TrackingTypeContent
          selectedType={draftTypeChoice}
          onSelectType={setDraftTypeChoice}
          existingJournalHabit={existingJournalHabit}
          onRestoreHabit={
            onRestoreHabit
              ? async (h) => {
                  const res = await onRestoreHabit(h);
                  const ok = res !== false;
                  if (ok) {
                    setDraftTypePickerOpen(false);
                    onClose();
                  }
                  return ok;
                }
              : undefined
          }
        />
      </AppSheet>
    </AppSheet>
  );
}

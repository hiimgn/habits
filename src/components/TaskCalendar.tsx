import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  MoreHorizontal,
  Trash2,
} from 'lucide-react';
import { TaskCard } from '@/components/TaskCard';
import { TaskMonthGrid } from '@/components/TaskMonthGrid';
import { TaskQuickAddBar } from '@/components/TaskQuickAddBar';
import {
  AnimatedGroupSection,
  EmptyState,
  FlipAnimatedCardGrid,
  IconButton,
  SegmentedControl,
} from '@/components/app';
import { ConfirmActionDialog } from '@/components/measure/ConfirmActionDialog';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui';
import { formatFullDate } from '@/lib/date';
import { isTaskCompleted } from '@/lib/grouping';
import { useI18n } from '@/lib/i18n';
import {
  TASK_COMPLETED_PAGE_SIZE,
  formatTaskDueLine,
  formatTaskShortDayMonth,
  getDayDot,
  getQuickAddDefaultDueDateKey,
  getTaskGroups,
  searchTasks,
  type TaskCalendarMode,
  type TaskDotPriority,
} from '@/lib/tasks';
import { cn } from '@/lib/utils';
import type { Habit, HabitEntry, TaskPriority } from '@/types/habit';

interface TaskCalendarProps {
  tasks: Habit[];
  entries: HabitEntry[];
  year: number;
  monthIndex0: number;
  todayKey: string;
  dayRolloverHour: number;
  selectedDateKey: string;
  mode: TaskCalendarMode;
  onModeChange: (mode: TaskCalendarMode) => void;
  delayedDoneById: ReadonlyMap<string, boolean>;
  searchOpen: boolean;
  searchQuery: string;
  onSelectDate: (dateKey: string) => void;
  onShiftMonth: (delta: number) => void;
  onEditTask: (task: Habit) => void;
  onToggleTask: (task: Habit) => void;
  onQuickAddTask: (
    name: string,
    dueDateKey: string | null,
    priority: TaskPriority,
  ) => Promise<void> | void;
  onDeleteCompletedTasks: (taskIds: string[]) => Promise<void> | void;
}

const TASK_GROUP_CONTAINER_CLASS =
  'rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden divide-y divide-[var(--border-subtle)]/60';

export function TaskCalendar({
  tasks,
  entries,
  year,
  monthIndex0,
  todayKey,
  dayRolloverHour,
  selectedDateKey,
  mode,
  onModeChange,
  delayedDoneById,
  searchOpen,
  searchQuery,
  onSelectDate,
  onShiftMonth,
  onEditTask,
  onToggleTask,
  onQuickAddTask,
  onDeleteCompletedTasks,
}: TaskCalendarProps) {
  const { lang, t } = useI18n();

  const [overdueCollapsed, setOverdueCollapsed] = useState(false);
  const [todoCollapsed, setTodoCollapsed] = useState(false);
  const [todayCollapsed, setTodayCollapsed] = useState(false);
  const [upcomingCollapsed, setUpcomingCollapsed] = useState(false);
  const [noDueCollapsed, setNoDueCollapsed] = useState(false);
  const [completedCollapsed, setCompletedCollapsed] = useState(true);
  const [completedVisibleLimit, setCompletedVisibleLimit] = useState(TASK_COMPLETED_PAGE_SIZE);
  const [confirmClearCompletedOpen, setConfirmClearCompletedOpen] = useState(false);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  useEffect(() => {
    setCompletedVisibleLimit(TASK_COMPLETED_PAGE_SIZE);
  }, [mode, selectedDateKey]);

  const realDoneById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const task of tasks) {
      map.set(task.id, isTaskCompleted(entries, task.id));
    }
    return map;
  }, [tasks, entries]);

  const tasksById = useMemo(() => {
    const map = new Map<string, Habit>();
    for (const task of tasks) {
      map.set(task.id, task);
    }
    return map;
  }, [tasks]);

  // Month grid dots: ONLY dated active tasks, evaluated on real completion (immediate update).
  const datedTasksByDateKey = useMemo(() => {
    const map = new Map<string, Habit[]>();
    for (const task of tasks) {
      if (!task.dueDateKey || task.deletedAt || task.archived || task.type !== 'task') continue;
      const bucket = map.get(task.dueDateKey);
      if (bucket) {
        bucket.push(task);
      } else {
        map.set(task.dueDateKey, [task]);
      }
    }
    return map;
  }, [tasks]);

  const dotByDateKey = useMemo(() => {
    const map = new Map<string, TaskDotPriority | null>();
    for (const [dateKey, dayTasks] of datedTasksByDateKey.entries()) {
      if (dayTasks.length === 0) continue;
      const dot = getDayDot(dayTasks, { doneById: realDoneById });
      if (dot) {
        map.set(dateKey, dot);
      }
    }
    return map;
  }, [datedTasksByDateKey, realDoneById]);

  const groups = useMemo(
    () =>
      getTaskGroups(tasks, mode, selectedDateKey, todayKey, {
        doneById: delayedDoneById,
        dayRolloverHour,
      }),
    [tasks, mode, selectedDateKey, todayKey, delayedDoneById, dayRolloverHour],
  );

  const trimmedSearch = deferredSearchQuery.trim();
  const searchResults = useMemo(() => {
    if (!searchOpen) return [];
    if (!trimmedSearch) {
      const g = getTaskGroups(tasks, 'all', selectedDateKey, todayKey, {
        doneById: delayedDoneById,
        dayRolloverHour,
      });
      return [
        ...g.overdue,
        ...g.today,
        ...g.upcoming.flatMap((b) => b.tasks),
        ...g.noDue,
        ...g.completed,
      ];
    }
    return searchTasks(tasks, deferredSearchQuery, {
      doneById: delayedDoneById,
      dayRolloverHour,
    });
  }, [
    searchOpen,
    trimmedSearch,
    deferredSearchQuery,
    tasks,
    delayedDoneById,
    dayRolloverHour,
    selectedDateKey,
    todayKey,
  ]);

  const animateContextKey = `${mode}|${selectedDateKey}|${todayKey}`;
  const quickAddDefaultDueKey = getQuickAddDefaultDueDateKey(mode, selectedDateKey, todayKey);
  const quickAddPlaceholder =
    mode === 'byDay'
      ? t('taskQuickAddForDatePlaceholder', {
          date: formatTaskShortDayMonth(selectedDateKey, lang),
        })
      : t('taskQuickAddPlaceholder');

  const visibleCompleted = useMemo(
    () => groups.completed.slice(0, completedVisibleLimit),
    [groups.completed, completedVisibleLimit],
  );
  const remainingCompletedCount = Math.max(0, groups.completed.length - visibleCompleted.length);

  const isEmptyByDay =
    mode === 'byDay' &&
    groups.overdue.length === 0 &&
    groups.todo.length === 0 &&
    groups.completed.length === 0;
  const isEmptyAll =
    mode === 'all' &&
    groups.overdue.length === 0 &&
    groups.today.length === 0 &&
    groups.upcoming.length === 0 &&
    groups.noDue.length === 0 &&
    groups.completed.length === 0;

  const renderGroupHeader = ({
    title,
    count,
    collapsed,
    onToggle,
    chevronStyle,
    leadingDotClass,
  }: {
    title: string;
    count: number;
    collapsed: boolean;
    onToggle: () => void;
    chevronStyle: React.CSSProperties;
    leadingDotClass?: string;
  }) => (
    <button
      type="button"
      onClick={onToggle}
      className="w-full min-h-[44px] py-2 flex items-center justify-between gap-2 cursor-pointer"
    >
      <div className="flex items-center gap-2 min-w-0">
        {leadingDotClass ? (
          <span className={cn('w-2 h-2 rounded-full shrink-0', leadingDotClass)} aria-hidden="true" />
        ) : null}
        <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">{title}</span>
        <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums shrink-0">{count}</span>
      </div>
      <ChevronDown
        style={chevronStyle}
        className={cn(
          'w-4 h-4 text-[var(--text-muted)] shrink-0 group-collapse-chevron',
          collapsed && '-rotate-90',
        )}
        strokeWidth={1.75}
      />
    </button>
  );

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
      <div className="lg:col-span-7 space-y-4">
        <TaskMonthGrid
          year={year}
          monthIndex0={monthIndex0}
          todayKey={todayKey}
          selectedDateKey={selectedDateKey}
          dotByDateKey={dotByDateKey}
          onSelectDate={onSelectDate}
          onShiftMonth={onShiftMonth}
        />

        {!searchOpen ? (
          <TaskQuickAddBar
            placeholder={quickAddPlaceholder}
            defaultDueDateKey={quickAddDefaultDueKey}
            onSubmitTask={onQuickAddTask}
          />
        ) : null}
      </div>

      {/* Task List / Search Panel */}
      <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
        {searchOpen ? (
          searchResults.length === 0 ? (
            <EmptyState compact description={t('taskSearchEmpty')} />
          ) : (
            <FlipAnimatedCardGrid
              ids={searchResults.map((task) => task.id)}
              animateContextKey={`search|${trimmedSearch}|${todayKey}`}
              layoutKey="task-search"
              className={TASK_GROUP_CONTAINER_CLASS}
              isCollapsed={false}
              motion={{
                contextKey: `search|${trimmedSearch}`,
                isCollapsed: false,
                direction: null,
                isAnimating: false,
                shouldAnimate: false,
                contextSnapPending: false,
                settledHidden: false,
              }}
              timings={{
                cardDelays: [],
                cardDurationMs: 0,
                heightDurationMs: 0,
                heightDelayMs: 0,
                settleDurationMs: 0,
                easing: 'ease',
              }}
              renderItem={(id) => {
                const task = tasksById.get(id);
                if (!task) return null;
                return (
                  <TaskCard
                    task={task}
                    done={Boolean(realDoneById.get(id))}
                    todayKey={todayKey}
                    showDueDate
                    onEdit={onEditTask}
                    onToggle={onToggleTask}
                  />
                );
              }}
            />
          )
        ) : (
          <>
            <SegmentedControl
              value={mode}
              onValueChange={onModeChange}
              options={[
                { value: 'byDay', label: t('taskModeByDay') },
                { value: 'all', label: t('taskModeAll') },
              ]}
            />

            {mode === 'byDay' ? (
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] px-0.5">
                {formatFullDate(selectedDateKey, lang)}
              </h2>
            ) : null}

            {/* Empty states */}
            {isEmptyByDay ? <EmptyState compact description={t('noTasksOnDay')} /> : null}
            {isEmptyAll ? <EmptyState compact description={t('taskEmptyAll')} /> : null}

            <div className="space-y-6">
              {/* Overdue (shared between By day and All) */}
              {groups.overdue.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={overdueCollapsed}
                  contextKey={animateContextKey}
                  cardCount={groups.overdue.length}
                  renderHeader={(chevronStyle) =>
                    renderGroupHeader({
                      title: t('overdueSection'),
                      count: groups.overdue.length,
                      collapsed: overdueCollapsed,
                      onToggle: () => setOverdueCollapsed((v) => !v),
                      chevronStyle,
                      leadingDotClass: 'bg-[var(--dot-red)]',
                    })
                  }
                >
                  {({ motion, timings }) => (
                    <FlipAnimatedCardGrid
                      ids={groups.overdue.map((task) => task.id)}
                      animateContextKey={animateContextKey}
                      layoutKey={`overdue-${mode}`}
                      className={TASK_GROUP_CONTAINER_CLASS}
                      isCollapsed={overdueCollapsed}
                      suppressFlip={overdueCollapsed || motion.isAnimating}
                      motion={motion}
                      timings={timings}
                      renderItem={(id) => {
                        const task = tasksById.get(id);
                        if (!task) return null;
                        return (
                          <TaskCard
                            task={task}
                            done={Boolean(realDoneById.get(id))}
                            todayKey={todayKey}
                            overdueSectionStyle
                            onEdit={onEditTask}
                            onToggle={onToggleTask}
                          />
                        );
                      }}
                    />
                  )}
                </AnimatedGroupSection>
              ) : null}

              {/* By day -> To do */}
              {mode === 'byDay' && groups.todo.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={todoCollapsed}
                  contextKey={animateContextKey}
                  cardCount={groups.todo.length}
                  renderHeader={(chevronStyle) =>
                    renderGroupHeader({
                      title: t('taskGroupTodo'),
                      count: groups.todo.length,
                      collapsed: todoCollapsed,
                      onToggle: () => setTodoCollapsed((v) => !v),
                      chevronStyle,
                    })
                  }
                >
                  {({ motion, timings }) => (
                    <FlipAnimatedCardGrid
                      ids={groups.todo.map((task) => task.id)}
                      animateContextKey={animateContextKey}
                      layoutKey="byDay-todo"
                      className={TASK_GROUP_CONTAINER_CLASS}
                      isCollapsed={todoCollapsed}
                      suppressFlip={todoCollapsed || motion.isAnimating}
                      motion={motion}
                      timings={timings}
                      renderItem={(id) => {
                        const task = tasksById.get(id);
                        if (!task) return null;
                        return (
                          <TaskCard
                            task={task}
                            done={Boolean(realDoneById.get(id))}
                            todayKey={todayKey}
                            onEdit={onEditTask}
                            onToggle={onToggleTask}
                          />
                        );
                      }}
                    />
                  )}
                </AnimatedGroupSection>
              ) : null}

              {/* All -> Today / Upcoming / No due date */}
              {mode === 'all' && groups.today.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={todayCollapsed}
                  contextKey={animateContextKey}
                  cardCount={groups.today.length}
                  renderHeader={(chevronStyle) =>
                    renderGroupHeader({
                      title: t('today'),
                      count: groups.today.length,
                      collapsed: todayCollapsed,
                      onToggle: () => setTodayCollapsed((v) => !v),
                      chevronStyle,
                    })
                  }
                >
                  {({ motion, timings }) => (
                    <FlipAnimatedCardGrid
                      ids={groups.today.map((task) => task.id)}
                      animateContextKey={animateContextKey}
                      layoutKey="all-today"
                      className={TASK_GROUP_CONTAINER_CLASS}
                      isCollapsed={todayCollapsed}
                      suppressFlip={todayCollapsed || motion.isAnimating}
                      motion={motion}
                      timings={timings}
                      renderItem={(id) => {
                        const task = tasksById.get(id);
                        if (!task) return null;
                        return (
                          <TaskCard
                            task={task}
                            done={Boolean(realDoneById.get(id))}
                            todayKey={todayKey}
                            onEdit={onEditTask}
                            onToggle={onToggleTask}
                          />
                        );
                      }}
                    />
                  )}
                </AnimatedGroupSection>
              ) : null}

              {mode === 'all' && groups.upcoming.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={upcomingCollapsed}
                  contextKey={animateContextKey}
                  cardCount={groups.upcoming.reduce((sum, b) => sum + b.tasks.length, 0)}
                  renderHeader={(chevronStyle) =>
                    renderGroupHeader({
                      title: t('taskGroupUpcoming'),
                      count: groups.upcoming.reduce((sum, b) => sum + b.tasks.length, 0),
                      collapsed: upcomingCollapsed,
                      onToggle: () => setUpcomingCollapsed((v) => !v),
                      chevronStyle,
                    })
                  }
                >
                  {({ motion, timings }) => (
                    <div className="space-y-4">
                      {groups.upcoming.map((bucket) => (
                        <div key={bucket.dateKey} className="space-y-1.5">
                          <div className="text-xs font-medium text-[var(--text-muted)] px-0.5 tabular-nums">
                            {formatTaskDueLine(bucket.dateKey, todayKey, lang)}
                          </div>
                          <FlipAnimatedCardGrid
                            ids={bucket.tasks.map((task) => task.id)}
                            animateContextKey={animateContextKey}
                            layoutKey={`all-upcoming-${bucket.dateKey}`}
                            className={TASK_GROUP_CONTAINER_CLASS}
                            isCollapsed={upcomingCollapsed}
                            suppressFlip={upcomingCollapsed || motion.isAnimating}
                            motion={motion}
                            timings={timings}
                            renderItem={(id) => {
                              const task = tasksById.get(id);
                              if (!task) return null;
                              return (
                                <TaskCard
                                  task={task}
                                  done={Boolean(realDoneById.get(id))}
                                  todayKey={todayKey}
                                  onEdit={onEditTask}
                                  onToggle={onToggleTask}
                                />
                              );
                            }}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </AnimatedGroupSection>
              ) : null}

              {mode === 'all' && groups.noDue.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={noDueCollapsed}
                  contextKey={animateContextKey}
                  cardCount={groups.noDue.length}
                  renderHeader={(chevronStyle) =>
                    renderGroupHeader({
                      title: t('taskGroupNoDue'),
                      count: groups.noDue.length,
                      collapsed: noDueCollapsed,
                      onToggle: () => setNoDueCollapsed((v) => !v),
                      chevronStyle,
                    })
                  }
                >
                  {({ motion, timings }) => (
                    <FlipAnimatedCardGrid
                      ids={groups.noDue.map((task) => task.id)}
                      animateContextKey={animateContextKey}
                      layoutKey="all-noDue"
                      className={TASK_GROUP_CONTAINER_CLASS}
                      isCollapsed={noDueCollapsed}
                      suppressFlip={noDueCollapsed || motion.isAnimating}
                      motion={motion}
                      timings={timings}
                      renderItem={(id) => {
                        const task = tasksById.get(id);
                        if (!task) return null;
                        return (
                          <TaskCard
                            task={task}
                            done={Boolean(realDoneById.get(id))}
                            todayKey={todayKey}
                            onEdit={onEditTask}
                            onToggle={onToggleTask}
                          />
                        );
                      }}
                    />
                  )}
                </AnimatedGroupSection>
              ) : null}

              {/* Completed (collapsed by default, menu "...", paginated 50/page) */}
              {groups.completed.length > 0 ? (
                <AnimatedGroupSection
                  isCollapsed={completedCollapsed}
                  contextKey={animateContextKey}
                  cardCount={visibleCompleted.length}
                  renderHeader={(chevronStyle) => (
                    <div className="flex items-center justify-between gap-2 min-h-[44px] py-1">
                      <button
                        type="button"
                        onClick={() => setCompletedCollapsed((v) => !v)}
                        className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2 text-left cursor-pointer"
                      >
                        <span className="text-[13px] font-medium text-[var(--text-secondary)] truncate">
                          {t('taskGroupCompleted')}
                        </span>
                        <span className="text-xs font-medium text-[var(--text-muted)] tabular-nums shrink-0">
                          {groups.completed.length}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <IconButton
                              variant="ghost"
                              size="xs"
                              aria-label={t('taskGroupCompleted')}
                            >
                              <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
                            </IconButton>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              onSelect={() => setConfirmClearCompletedOpen(true)}
                              className="text-[var(--destructive)] focus:text-[var(--destructive)]"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                              <span>{t('taskDeleteAllCompleted')}</span>
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>

                        <button
                          type="button"
                          onClick={() => setCompletedCollapsed((v) => !v)}
                          aria-label={t('taskGroupCompleted')}
                          className="relative w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer after:content-[''] after:absolute after:-inset-1.5"
                        >
                          <ChevronDown
                            style={chevronStyle}
                            className={cn(
                              'w-4 h-4 group-collapse-chevron',
                              completedCollapsed && '-rotate-90',
                            )}
                            strokeWidth={1.75}
                          />
                        </button>
                      </div>
                    </div>
                  )}
                >
                  {({ motion, timings }) => (
                    <div className="space-y-2">
                      <FlipAnimatedCardGrid
                        ids={visibleCompleted.map((task) => task.id)}
                        animateContextKey={animateContextKey}
                        layoutKey={`completed-${mode}`}
                        className={TASK_GROUP_CONTAINER_CLASS}
                        isCollapsed={completedCollapsed}
                        suppressFlip={completedCollapsed || motion.isAnimating}
                        motion={motion}
                        timings={timings}
                        renderItem={(id) => {
                          const task = tasksById.get(id);
                          if (!task) return null;
                          return (
                            <TaskCard
                              task={task}
                              done={Boolean(realDoneById.get(id))}
                              todayKey={todayKey}
                              showDueDate={mode === 'all'}
                              onEdit={onEditTask}
                              onToggle={onToggleTask}
                            />
                          );
                        }}
                      />

                      {remainingCompletedCount > 0 ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setCompletedVisibleLimit((c) => c + TASK_COMPLETED_PAGE_SIZE)
                          }
                          className="w-full min-h-[44px] rounded-full"
                        >
                          {t('taskLoadMore', { n: remainingCompletedCount })}
                        </Button>
                      ) : null}
                    </div>
                  )}
                </AnimatedGroupSection>
              ) : null}
            </div>
          </>
        )}
      </div>

      <ConfirmActionDialog
        open={confirmClearCompletedOpen}
        title={t('taskDeleteAllCompletedTitle')}
        description={t('taskDeleteAllCompletedDesc', { n: groups.completed.length })}
        confirmLabel={t('delete')}
        cancelLabel={t('cancel')}
        onCancel={() => setConfirmClearCompletedOpen(false)}
        onConfirm={() => {
          const ids = groups.completed.map((item) => item.id);
          setConfirmClearCompletedOpen(false);
          void onDeleteCompletedTasks(ids);
        }}
      />
    </div>
  );
}

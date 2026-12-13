import React, { useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Calendar,
  CheckCircle2,
  Edit2,
  X,
  Sparkles,
  GripVertical,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { TodoItem, TodoList } from '../../types/todo';
import { AutoWidthInput } from '../AutoWidthInput';

interface TodoViewProps {
  lists: TodoList[];
  todos: TodoItem[];
  viewMode?: 'grid' | 'list';
  onAddList: (list: TodoList) => void;
  onUpdateList?: (list: TodoList) => void;
  onDeleteList: (listId: string) => void;
  onReorderLists: (newLists: TodoList[]) => void;
  onAddTodo: (todo: TodoItem) => void;
  onUpdateTodo: (todo: TodoItem) => void;
  onDeleteTodo: (id: string) => void;
  onReorderTodos: (newTodos: TodoItem[]) => void;
  onClearCompleted: () => void;
}

type FilterMode = 'all' | 'active' | 'completed';
type ListSortMode = 'manual' | 'due_asc' | 'due_desc' | 'list' | 'alpha' | 'newest';

const GENERAL_LIST: TodoList = {
  id: 'general',
  name: 'General',
  color: '#64748B',
  createdAt: 0,
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateKey(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatDueDate(dateStr?: string): { text: string; isOverdue: boolean; isToday: boolean } | null {
  if (!dateStr) return null;
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3) return null;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { text: 'Overdue', isOverdue: true, isToday: false };
  }
  if (diffDays === 0) {
    return { text: 'Today', isOverdue: false, isToday: true };
  }
  if (diffDays === 1) {
    return { text: 'Tomorrow', isOverdue: false, isToday: false };
  }
  return {
    text: target.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    isOverdue: false,
    isToday: false,
  };
}

export const TodoView: React.FC<TodoViewProps> = ({
  lists,
  todos,
  viewMode = 'grid',
  onAddTodo,
  onUpdateTodo,
  onDeleteTodo,
  onReorderTodos,
  onClearCompleted,
}) => {
  const [filter, setFilter] = useState<FilterMode>('all');
  const [listSort, setListSort] = useState<ListSortMode>('due_asc');
  const [unifiedDraftTitle, setUnifiedDraftTitle] = useState('');
  const [unifiedDraftDate, setUnifiedDraftDate] = useState('');
  const [unifiedSelectedListId, setUnifiedSelectedListId] = useState<string>('general');

  // Full inline editing state (title + list + dueDate)
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingDate, setEditingDate] = useState('');
  const [editingClassId, setEditingClassId] = useState('general');

  // Google-style quick inline title-only editing
  const [quickEditTodoId, setQuickEditTodoId] = useState<string | null>(null);
  const [quickEditTodoTitle, setQuickEditTodoTitle] = useState('');

  // List View drag-and-drop state
  const [draggedTodoId, setDraggedTodoId] = useState<string | null>(null);
  const [dragOverTodoId, setDragOverTodoId] = useState<string | null>(null);
  const [todoDropPosition, setTodoDropPosition] = useState<'before' | 'after'>('before');

  // Calendar View state
  const todayDate = new Date();
  const [calYear, setCalYear] = useState(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState(todayDate.getMonth());
  const [addingForDate, setAddingForDate] = useState<string | null>(null);
  const [calDraftTitle, setCalDraftTitle] = useState('');
  const [calDraftListId, setCalDraftListId] = useState<string>('general');

  const allListOptions: TodoList[] = [GENERAL_LIST, ...lists];
  const listById = new Map<string, TodoList>(allListOptions.map((l) => [l.id, l]));

  const activeUnifiedListId = listById.has(unifiedSelectedListId)
    ? unifiedSelectedListId
    : 'general';

  const totalPending = todos.filter((t) => !t.completed).length;
  const totalCompleted = todos.filter((t) => t.completed).length;

  const handleToggleComplete = (todo: TodoItem) => {
    onUpdateTodo({
      ...todo,
      completed: !todo.completed,
      completedAt: !todo.completed ? Date.now() : undefined,
    });
  };

  const handleStartEdit = (todo: TodoItem) => {
    setQuickEditTodoId(null);
    setEditingTodoId(todo.id);
    setEditingTitle(todo.title);
    setEditingDate(todo.dueDate || '');
    setEditingClassId(todo.classId || 'general');
  };

  const handleSaveEdit = (todo: TodoItem) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) {
      setEditingTodoId(null);
      return;
    }
    onUpdateTodo({
      ...todo,
      title: trimmed,
      dueDate: editingDate || undefined,
      classId: editingClassId || 'general',
    });
    setEditingTodoId(null);
  };

  const handleStartQuickEditTodo = (todo: TodoItem) => {
    setEditingTodoId(null);
    setQuickEditTodoId(todo.id);
    setQuickEditTodoTitle(todo.title);
  };

  const handleSaveQuickEditTodo = (todo: TodoItem) => {
    const trimmed = quickEditTodoTitle.trim();
    if (trimmed && trimmed !== todo.title) {
      onUpdateTodo({ ...todo, title: trimmed });
    }
    setQuickEditTodoId(null);
  };

  const handleCreateUnifiedTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = unifiedDraftTitle.trim();
    if (!trimmed) return;

    onAddTodo({
      id: `todo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      classId: activeUnifiedListId,
      title: trimmed,
      completed: false,
      dueDate: unifiedDraftDate || undefined,
      createdAt: Date.now(),
    });
    setUnifiedDraftTitle('');
    setUnifiedDraftDate('');
  };

  const handleCreateCalendarTask = (e: React.FormEvent, dateStr: string) => {
    e.preventDefault();
    const trimmed = calDraftTitle.trim();
    if (!trimmed) return;

    onAddTodo({
      id: `todo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      classId: listById.has(calDraftListId) ? calDraftListId : 'general',
      title: trimmed,
      completed: false,
      dueDate: dateStr,
      createdAt: Date.now(),
    });
    setCalDraftTitle('');
    setAddingForDate(null);
  };

  // Drag-and-drop reordering in List View (preserves each task's classId)
  const clearDragState = () => {
    setDraggedTodoId(null);
    setDragOverTodoId(null);
    setTodoDropPosition('before');
  };

  const moveTodoToTodo = (
    sourceTodoId: string,
    targetTodoId: string,
    position: 'before' | 'after' = 'before'
  ) => {
    if (sourceTodoId === targetTodoId) return;
    const fromIdx = todos.findIndex((t) => t.id === sourceTodoId);
    if (fromIdx === -1) return;

    const updatedTodos = [...todos];
    const [movedTodo] = updatedTodos.splice(fromIdx, 1);
    const toIdx = updatedTodos.findIndex((t) => t.id === targetTodoId);
    if (toIdx === -1) {
      updatedTodos.push(movedTodo);
    } else {
      const insertIdx = position === 'after' ? toIdx + 1 : toIdx;
      updatedTodos.splice(insertIdx, 0, movedTodo);
    }
    onReorderTodos(updatedTodos);
  };

  const handleTodoDragStart = (e: React.DragEvent, todoId: string) => {
    e.stopPropagation();
    setDraggedTodoId(todoId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `todo:${todoId}`);
  };

  const handleTodoDragOver = (e: React.DragEvent, targetTodoId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedTodoId && draggedTodoId !== targetTodoId) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setDragOverTodoId(targetTodoId);
      setTodoDropPosition(pos);
    }
  };

  const handleTodoDrop = (e: React.DragEvent, targetTodo: TodoItem) => {
    e.preventDefault();
    e.stopPropagation();
    if (draggedTodoId && draggedTodoId !== targetTodo.id) {
      moveTodoToTodo(draggedTodoId, targetTodo.id, todoDropPosition);
    }
    clearDragState();
  };

  const handleTodoTouchStart = (e: React.TouchEvent, todoId: string) => {
    e.stopPropagation();
    setDraggedTodoId(todoId);
    setDragOverTodoId(todoId);
  };

  const handleTodoTouchMove = (e: React.TouchEvent) => {
    if (!draggedTodoId) return;
    e.preventDefault();
    const touch = e.touches[0];
    if (!touch) return;
    const el = document.elementFromPoint(touch.clientX, touch.clientY);
    if (el?.closest('[data-todo-shadow="true"]')) return;
    const targetTodoEl = el?.closest('[data-todo-id]') as HTMLElement | null;
    const targetTodoId = targetTodoEl?.getAttribute('data-todo-id');
    if (targetTodoId && targetTodoId !== draggedTodoId && targetTodoEl) {
      const rect = targetTodoEl.getBoundingClientRect();
      const pos = touch.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      setDragOverTodoId(targetTodoId);
      setTodoDropPosition(pos);
    }
  };

  const handleTodoTouchEnd = () => {
    if (draggedTodoId && dragOverTodoId && dragOverTodoId !== draggedTodoId) {
      moveTodoToTodo(draggedTodoId, dragOverTodoId, todoDropPosition);
    }
    clearDragState();
  };

  const draggedTodoItem = draggedTodoId ? todos.find((t) => t.id === draggedTodoId) || null : null;

  const renderTodoDropShadow = () => {
    if (!draggedTodoItem) return null;
    return (
      <div
        data-todo-shadow="true"
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onDrop={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (draggedTodoId && dragOverTodoId && draggedTodoId !== dragOverTodoId) {
            moveTodoToTodo(draggedTodoId, dragOverTodoId, todoDropPosition);
          }
          clearDragState();
        }}
        className="flex items-center gap-2.5 px-4 py-3.5 rounded-2xl border-2 border-dashed border-blue-400 dark:border-[#8ab4f8] bg-blue-50/70 dark:bg-[#8ab4f8]/10 shadow-md transition-all"
      >
        <div className="w-3.5 h-3.5 rounded-full border-2 border-blue-400/70 dark:border-[#8ab4f8]/70 flex-shrink-0" />
        <span className="text-xs sm:text-sm font-medium text-blue-700/80 dark:text-[#aecbfa] truncate">
          {draggedTodoItem.title}
        </span>
      </div>
    );
  };

  const getFilteredTodos = (): TodoItem[] => {
    return todos.filter((t) => {
      if (filter === 'active') return !t.completed;
      if (filter === 'completed') return t.completed;
      return true;
    });
  };

  const getSortedUnifiedTodos = (): TodoItem[] => {
    const filtered = getFilteredTodos();
    const active = filtered.filter((t) => !t.completed);
    const completed = filtered.filter((t) => t.completed);

    const sortGroup = (items: TodoItem[]): TodoItem[] => {
      const copy = [...items];
      if (listSort === 'manual') return copy;
      if (listSort === 'due_asc') {
        return copy.sort((a, b) => {
          if (a.dueDate && b.dueDate) return a.dueDate.localeCompare(b.dueDate);
          if (a.dueDate) return -1;
          if (b.dueDate) return 1;
          return 0;
        });
      }
      if (listSort === 'due_desc') {
        return copy.sort((a, b) => {
          if (a.dueDate && b.dueDate) return b.dueDate.localeCompare(a.dueDate);
          if (a.dueDate) return -1;
          if (b.dueDate) return 1;
          return 0;
        });
      }
      if (listSort === 'list') {
        return copy.sort((a, b) => {
          const nameA = listById.get(a.classId)?.name || 'General';
          const nameB = listById.get(b.classId)?.name || 'General';
          return nameA.localeCompare(nameB);
        });
      }
      if (listSort === 'alpha') {
        return copy.sort((a, b) => a.title.localeCompare(b.title));
      }
      if (listSort === 'newest') {
        return copy.sort((a, b) => b.createdAt - a.createdAt);
      }
      return copy;
    };

    return [...sortGroup(active), ...sortGroup(completed)];
  };

  // Calendar grid generation (6 weeks = 42 cells, Sunday start)
  const buildCalendarDays = () => {
    const firstDayOfMonth = new Date(calYear, calMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calYear, calMonth, 0).getDate();

    const cells: { dateKey: string; day: number; isCurrentMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const day = daysInPrevMonth - i;
      const prevDate = new Date(calYear, calMonth - 1, day);
      cells.push({
        dateKey: formatDateKey(prevDate.getFullYear(), prevDate.getMonth(), day),
        day,
        isCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        dateKey: formatDateKey(calYear, calMonth, day),
        day,
        isCurrentMonth: true,
      });
    }

    const totalCells = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalCells) {
      const nextDate = new Date(calYear, calMonth + 1, nextDay);
      cells.push({
        dateKey: formatDateKey(nextDate.getFullYear(), nextDate.getMonth(), nextDay),
        day: nextDay,
        isCurrentMonth: false,
      });
      nextDay++;
    }

    return cells;
  };

  const todayKey = formatDateKey(
    todayDate.getFullYear(),
    todayDate.getMonth(),
    todayDate.getDate()
  );

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalMonth(11);
      setCalYear((y) => y - 1);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalMonth(0);
      setCalYear((y) => y + 1);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const handleGoToday = () => {
    setCalYear(todayDate.getFullYear());
    setCalMonth(todayDate.getMonth());
  };

  // Map ONLY dated todos by YYYY-MM-DD for Calendar View
  const datedTodosByDate = new Map<string, TodoItem[]>();
  getFilteredTodos()
    .filter((t) => Boolean(t.dueDate))
    .forEach((todo) => {
      const key = todo.dueDate!;
      const existing = datedTodosByDate.get(key) || [];
      existing.push(todo);
      datedTodosByDate.set(key, existing);
    });

  return (
    <div className="space-y-6">
      {/* Top Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1
              className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-[#e8eaed] tracking-tight"
              style={{ fontFamily: "'Google Sans', sans-serif" }}
            >
              To-Do
            </h1>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-900/60">
              {totalPending} left
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-[#9aa0a6] mt-1">
            {viewMode === 'list'
              ? 'View and sort all your class and general to-dos in one place.'
              : 'Calendar showing all to-dos with a deadline.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Sort Selector (shown in List View) */}
          {viewMode === 'list' && (
            <div className="inline-flex items-center gap-1.5 bg-white dark:bg-[#18191b] px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-[#26282a]">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={listSort}
                onChange={(e) => setListSort(e.target.value as ListSortMode)}
                aria-label="Sort tasks"
                className="text-xs font-semibold bg-transparent text-slate-700 dark:text-[#e8eaed] focus:outline-hidden cursor-pointer"
              >
                <option value="due_asc" className="dark:bg-[#18191b]">Due Date (Earliest)</option>
                <option value="due_desc" className="dark:bg-[#18191b]">Due Date (Latest)</option>
                <option value="manual" className="dark:bg-[#18191b]">Manual Order</option>
                <option value="list" className="dark:bg-[#18191b]">By List / Class</option>
                <option value="alpha" className="dark:bg-[#18191b]">Title (A–Z)</option>
                <option value="newest" className="dark:bg-[#18191b]">Newest First</option>
              </select>
            </div>
          )}

          {/* Filter Segmented Pill */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-[#18191b] p-1 rounded-xl border border-slate-200/80 dark:border-[#26282a]">
            {(['all', 'active', 'completed'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all cursor-pointer ${
                  filter === mode
                    ? 'bg-white dark:bg-[#282a2c] text-slate-900 dark:text-white shadow-2xs'
                    : 'text-slate-500 dark:text-[#9aa0a6] hover:text-slate-800 dark:hover:text-[#e8eaed]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {totalCompleted > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-[#c4c7c5] bg-white dark:bg-[#18191b] hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 dark:hover:text-rose-400 border border-slate-200/80 dark:border-[#26282a] transition-colors cursor-pointer google-btn-press"
            >
              Clear all completed ({totalCompleted})
            </button>
          )}
        </div>
      </div>

      {viewMode === 'list' ? (
        /* ================================================================= */
        /* UNIFIED SPACIOUS LIST VIEW (Includes General + all classes)       */
        /* ================================================================= */
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Quick-Add Bar */}
          <form
            onSubmit={handleCreateUnifiedTask}
            className="bg-white dark:bg-[#18191b] rounded-2xl border border-slate-200/80 dark:border-[#26282a] p-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center gap-2.5"
          >
            <select
              value={activeUnifiedListId}
              onChange={(e) => setUnifiedSelectedListId(e.target.value)}
              aria-label="Select category"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-xs font-bold text-slate-700 dark:text-[#e8eaed] focus:outline-hidden cursor-pointer sm:max-w-[180px]"
            >
              <option value="general" className="dark:bg-[#18191b]">General</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id} className="dark:bg-[#18191b]">
                  {l.name}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={unifiedDraftTitle}
              onChange={(e) => setUnifiedDraftTitle(e.target.value)}
              placeholder="Add a to-do..."
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] focus:border-blue-500 text-sm text-slate-800 dark:text-[#e8eaed] placeholder-slate-400 dark:placeholder-[#80868b] focus:outline-hidden"
            />

            <div className="flex items-center gap-2">
              <input
                type="date"
                value={unifiedDraftDate}
                onChange={(e) => setUnifiedDraftDate(e.target.value)}
                className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-xs text-slate-600 dark:text-[#c4c7c5] focus:outline-hidden"
              />
              <button
                type="submit"
                disabled={!unifiedDraftTitle.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 transition-colors cursor-pointer flex-shrink-0 google-btn-press"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
                <span>Add</span>
              </button>
            </div>
          </form>

          {/* Spacious Combined Tasks List */}
          {(() => {
            const unifiedTodos = getSortedUnifiedTodos();
            if (unifiedTodos.length === 0) {
              return (
                <div className="bg-white dark:bg-[#18191b] rounded-3xl border border-dashed border-slate-200 dark:border-[#2c2e33] py-14 px-6 flex flex-col items-center text-center">
                  <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-[#202123] flex items-center justify-center mb-3 text-slate-400">
                    {filter === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </div>
                  <p className="text-sm font-medium text-slate-500 dark:text-[#9aa0a6]">
                    {filter === 'completed' ? 'No completed tasks yet' : 'All caught up'}
                  </p>
                </div>
              );
            }

            const canDrag = listSort === 'manual';

            return (
              <div
                className="space-y-3"
                onDragOver={(e) => {
                  if (canDrag && draggedTodoId) e.preventDefault();
                }}
                onDrop={(e) => {
                  if (!canDrag || !draggedTodoId) return;
                  e.preventDefault();
                  if (dragOverTodoId && dragOverTodoId !== draggedTodoId) {
                    moveTodoToTodo(draggedTodoId, dragOverTodoId, todoDropPosition);
                  }
                  clearDragState();
                }}
              >
                {unifiedTodos.map((todo) => {
                  const parentList = listById.get(todo.classId) || GENERAL_LIST;
                  const accent = parentList.color || '#64748B';
                  const dueInfo = formatDueDate(todo.dueDate);
                  const isEditing = editingTodoId === todo.id;
                  const isTodoDragTarget = dragOverTodoId === todo.id && draggedTodoId !== todo.id;

                  return (
                    <React.Fragment key={todo.id}>
                      {isTodoDragTarget && todoDropPosition === 'before' && renderTodoDropShadow()}
                      <div
                        data-todo-id={todo.id}
                        draggable={canDrag && !isEditing}
                        onDragStart={(e) => canDrag && handleTodoDragStart(e, todo.id)}
                        onDragOver={(e) => canDrag && handleTodoDragOver(e, todo.id)}
                        onDrop={(e) => canDrag && handleTodoDrop(e, todo)}
                        onDragEnd={clearDragState}
                        className={`group flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border transition-all ${
                          draggedTodoId === todo.id
                            ? 'opacity-40 scale-[0.99] border-blue-400'
                            : todo.completed
                            ? 'bg-slate-50/80 dark:bg-[#141517] border-slate-200/60 dark:border-[#202123] opacity-70'
                            : 'bg-white dark:bg-[#18191b] border-slate-200/80 dark:border-[#26282a] hover:border-slate-300 dark:hover:border-[#3a3d42] shadow-2xs'
                        }`}
                      >
                        {canDrag && (
                          <div
                            onTouchStart={(e) => handleTodoTouchStart(e, todo.id)}
                            onTouchMove={handleTodoTouchMove}
                            onTouchEnd={handleTodoTouchEnd}
                            onTouchCancel={clearDragState}
                            className="p-1 -ml-1 text-slate-300 dark:text-[#5f6368] group-hover:text-slate-500 dark:group-hover:text-[#9aa0a6] cursor-grab active:cursor-grabbing flex-shrink-0 touch-none"
                            title="Drag to reorder"
                          >
                            <GripVertical className="w-4 h-4" />
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleToggleComplete(todo)}
                          className="w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all cursor-pointer"
                          style={
                            todo.completed
                              ? { backgroundColor: accent, borderColor: accent }
                              : { borderColor: accent }
                          }
                          aria-label={todo.completed ? 'Mark incomplete' : 'Mark complete'}
                        >
                          {todo.completed && <Check className="w-3 h-3 text-white stroke-[3]" />}
                        </button>

                        <div className="flex-1 min-w-0">
                          {isEditing ? (
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                              <input
                                type="text"
                                autoFocus
                                value={editingTitle}
                                onChange={(e) => setEditingTitle(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveEdit(todo);
                                  if (e.key === 'Escape') setEditingTodoId(null);
                                }}
                                className="flex-1 min-w-0 text-sm px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-[#121314] border border-blue-500 text-slate-900 dark:text-[#e8eaed] focus:outline-hidden"
                              />
                              <div className="flex flex-wrap items-center gap-1.5">
                                <select
                                  value={editingClassId}
                                  onChange={(e) => setEditingClassId(e.target.value)}
                                  aria-label="Change category"
                                  className="text-xs px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-slate-700 dark:text-[#e8eaed] focus:outline-hidden"
                                >
                                  <option value="general" className="dark:bg-[#18191b]">General</option>
                                  {lists.map((l) => (
                                    <option key={l.id} value={l.id} className="dark:bg-[#18191b]">
                                      {l.name}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="date"
                                  value={editingDate}
                                  onChange={(e) => setEditingDate(e.target.value)}
                                  className="text-xs px-2 py-1 rounded-lg bg-slate-50 dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-slate-700 dark:text-[#e8eaed] focus:outline-hidden"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEdit(todo)}
                                  className="p-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white cursor-pointer"
                                  title="Save changes"
                                >
                                  <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingTodoId(null)}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-[#e8eaed] hover:bg-slate-100 dark:hover:bg-[#202123] cursor-pointer"
                                  title="Cancel"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : quickEditTodoId === todo.id ? (
                            <AutoWidthInput
                              type="text"
                              autoFocus
                              value={quickEditTodoTitle}
                              onChange={(e) => setQuickEditTodoTitle(e.target.value)}
                              onBlur={() => handleSaveQuickEditTodo(todo)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveQuickEditTodo(todo);
                                if (e.key === 'Escape') setQuickEditTodoId(null);
                              }}
                              className="text-sm font-medium px-2 py-0.5 rounded-lg bg-slate-100/80 dark:bg-[#242628] border border-blue-500/80 dark:border-[#8ab4f8] text-slate-900 dark:text-[#e8eaed] focus:outline-hidden"
                              wrapperClassName="-mx-2"
                            />
                          ) : (
                            <p
                              onClick={() => handleStartQuickEditTodo(todo)}
                              title="Click to edit title"
                              className={`text-sm leading-snug break-words cursor-text rounded-md px-1.5 py-0.5 -mx-1.5 hover:bg-slate-100/80 dark:hover:bg-[#26282a]/80 transition-colors inline-block ${
                                todo.completed
                                  ? 'line-through text-slate-400 dark:text-[#80868b]'
                                  : 'text-slate-800 dark:text-[#e8eaed] font-medium'
                              }`}
                            >
                              {todo.title}
                            </p>
                          )}
                        </div>

                        {!isEditing && (
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
                              style={{
                                backgroundColor: `${accent}18`,
                                color: accent,
                              }}
                            >
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: accent }}
                              />
                              <span className="max-w-[120px] truncate">{parentList.name}</span>
                            </span>

                            {dueInfo && (
                              <span
                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg ${
                                  todo.completed
                                    ? 'bg-slate-100 dark:bg-[#202123] text-slate-400 dark:text-[#80868b]'
                                    : dueInfo.isOverdue
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                                    : dueInfo.isToday
                                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-[#8ab4f8]'
                                    : 'bg-slate-100 dark:bg-[#26282a] text-slate-600 dark:text-[#c4c7c5]'
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                {dueInfo.text}
                              </span>
                            )}
                          </div>
                        )}

                        {!isEditing && (
                          <div className="flex items-center gap-1 opacity-70 group-hover:opacity-100 transition-opacity flex-shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(todo)}
                              className="p-1.5 text-slate-400 hover:text-blue-600 dark:hover:text-[#8ab4f8] rounded-lg transition-colors cursor-pointer"
                              title="Edit task"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTodo(todo.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg transition-colors cursor-pointer"
                              title="Delete task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                      {isTodoDragTarget && todoDropPosition === 'after' && renderTodoDropShadow()}
                    </React.Fragment>
                  );
                })}
              </div>
            );
          })()}
        </div>
      ) : (
        /* ================================================================= */
        /* GOOGLE CALENDAR-STYLE DEADLINE CALENDAR VIEW (Dated to-dos ONLY)  */
        /* ================================================================= */
        <div className="bg-white dark:bg-[#18191b] rounded-3xl border border-slate-200/80 dark:border-[#26282a] shadow-2xs overflow-hidden">
          {/* Calendar Toolbar */}
          <div className="px-5 py-4 border-b border-slate-200/80 dark:border-[#26282a] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={handleGoToday}
                className="px-3.5 py-1.5 rounded-full text-xs font-semibold text-slate-700 dark:text-[#e3e3e3] bg-slate-100 dark:bg-[#242628] hover:bg-slate-200/80 dark:hover:bg-[#303236] border border-slate-200/80 dark:border-white/10 transition-colors cursor-pointer"
              >
                Today
              </button>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  className="p-1.5 rounded-full text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-100 dark:hover:bg-[#242628] transition-colors cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  className="p-1.5 rounded-full text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-100 dark:hover:bg-[#242628] transition-colors cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              <h2
                className="text-base sm:text-xl font-semibold text-slate-900 dark:text-[#e8eaed] tracking-tight"
                style={{ fontFamily: "'Google Sans', sans-serif" }}
              >
                {monthLabel}
              </h2>
            </div>

            <div className="text-xs text-slate-500 dark:text-[#9aa0a6] font-medium hidden sm:flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {todos.filter((t) => Boolean(t.dueDate) && !t.completed).length} scheduled
              </span>
            </div>
          </div>

          {/* Weekday Header */}
          <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-[#26282a] bg-slate-50/70 dark:bg-[#141517]">
            {WEEKDAYS.map((dayName) => (
              <div
                key={dayName}
                className="py-2.5 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#9aa0a6]"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Calendar Day Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200/70 dark:divide-[#26282a]">
            {buildCalendarDays().map((cell) => {
              const dayTodos = datedTodosByDate.get(cell.dateKey) || [];
              const isToday = cell.dateKey === todayKey;
              const isAddingHere = addingForDate === cell.dateKey;

              return (
                <div
                  key={cell.dateKey}
                  className={`group/day min-h-[112px] sm:min-h-[132px] p-1.5 sm:p-2 flex flex-col transition-colors ${
                    cell.isCurrentMonth
                      ? 'bg-white dark:bg-[#18191b]'
                      : 'bg-slate-50/60 dark:bg-[#121314]/80'
                  }`}
                >
                  {/* Day Number + Quick Add Trigger */}
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-semibold ${
                        isToday
                          ? 'bg-blue-600 dark:bg-[#8ab4f8] text-white dark:text-[#041e49] font-bold'
                          : cell.isCurrentMonth
                          ? 'text-slate-700 dark:text-[#e3e3e3]'
                          : 'text-slate-400 dark:text-[#5f6368]'
                      }`}
                    >
                      {cell.day}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setAddingForDate(isAddingHere ? null : cell.dateKey);
                        setCalDraftTitle('');
                      }}
                      className="p-1 rounded-full text-slate-400 hover:text-blue-600 dark:hover:text-[#8ab4f8] hover:bg-slate-100 dark:hover:bg-[#26282a] opacity-0 group-hover/day:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                      title={`Add to-do for ${cell.dateKey}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Inline Quick Add for This Date */}
                  {isAddingHere && (
                    <form
                      onSubmit={(e) => handleCreateCalendarTask(e, cell.dateKey)}
                      className="mb-1.5 p-1.5 rounded-xl bg-slate-50 dark:bg-[#1f2023] border border-blue-400/70 dark:border-[#8ab4f8]/60 space-y-1.5"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={calDraftTitle}
                        onChange={(e) => setCalDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setAddingForDate(null);
                        }}
                        placeholder="New deadline..."
                        className="w-full text-[11px] px-1.5 py-1 rounded-md bg-white dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-slate-900 dark:text-[#e8eaed] focus:outline-hidden"
                      />
                      <div className="flex items-center gap-1">
                        <select
                          value={calDraftListId}
                          onChange={(e) => setCalDraftListId(e.target.value)}
                          className="flex-1 min-w-0 text-[10px] px-1 py-0.5 rounded bg-white dark:bg-[#121314] border border-slate-200 dark:border-[#2c2e33] text-slate-700 dark:text-[#e8eaed] focus:outline-hidden"
                        >
                          <option value="general" className="dark:bg-[#18191b]">General</option>
                          {lists.map((l) => (
                            <option key={l.id} value={l.id} className="dark:bg-[#18191b]">
                              {l.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="submit"
                          disabled={!calDraftTitle.trim()}
                          className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold disabled:opacity-40 cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Dated To-Do Pills */}
                  <div className="space-y-1 flex-1 overflow-y-auto max-h-[120px] pr-0.5">
                    {dayTodos.map((todo) => {
                      const parentList = listById.get(todo.classId) || GENERAL_LIST;
                      const accent = parentList.color || '#64748B';

                      return (
                        <div
                          key={todo.id}
                          className={`group/pill flex items-center gap-1.5 px-1.5 py-1 rounded-lg text-[11px] transition-all border-l-[3px] ${
                            todo.completed ? 'opacity-55 line-through' : ''
                          }`}
                          style={{
                            backgroundColor: `${accent}18`,
                            borderLeftColor: accent,
                          }}
                          title={`${todo.title} (${parentList.name})`}
                        >
                          <button
                            type="button"
                            onClick={() => handleToggleComplete(todo)}
                            className="w-3.5 h-3.5 rounded-full border-[1.5px] flex items-center justify-center flex-shrink-0 cursor-pointer"
                            style={
                              todo.completed
                                ? { backgroundColor: accent, borderColor: accent }
                                : { borderColor: accent }
                            }
                            aria-label={todo.completed ? 'Mark incomplete' : 'Mark complete'}
                          >
                            {todo.completed && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                          </button>
                          <span className="flex-1 min-w-0 truncate font-medium text-slate-800 dark:text-[#e8eaed]">
                            {todo.title}
                          </span>
                          <button
                            type="button"
                            onClick={() => onDeleteTodo(todo.id)}
                            className="opacity-0 group-hover/pill:opacity-100 p-0.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition-opacity cursor-pointer flex-shrink-0"
                            title="Delete task"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

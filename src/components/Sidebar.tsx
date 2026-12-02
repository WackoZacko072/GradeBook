import React, { useState } from 'react';
import {
  Plus,
  X,
  BookOpen,
  BookMarked,
  CheckSquare,
  FileText,
  MessageSquare,
  Edit2,
  Trash2,
  Check,
} from 'lucide-react';
import type { ClassItem } from '../types/grade';
import type { NoteItem, NoteSource } from '../types/notebook';
import type { TodoItem, TodoList } from '../types/todo';
import type { ChatSession } from './AiAdvisorDrawer';
import { calculateClassAverage } from '../utils/gradeCalculations';

interface SidebarProps {
  activeTab: 'gradebook' | 'notebook' | 'todo' | 'gemini';
  onChangeTab: (tab: 'gradebook' | 'notebook' | 'todo' | 'gemini') => void;
  classes: ClassItem[];
  notes?: NoteItem[];
  sources?: NoteSource[];
  todos?: TodoItem[];
  todoLists?: TodoList[];
  chatSessions?: ChatSession[];
  selectedClassId: string | null;
  selectedNoteId?: string | null;
  selectedNotebookClassId?: string | null;
  selectedChatSessionId?: string | null;
  onSelectOverview: () => void;
  onSelectClass: (id: string) => void;
  onSelectNote?: (id: string | null) => void;
  onSelectNotebookClass?: (classId: string | null) => void;
  onSelectSource?: (sourceId: string, classId?: string) => void;
  onSelectChatSession?: (id: string) => void;
  onOpenAddClass: () => void;
  onCreateNote?: () => void;
  onCreateChatSession?: () => void;
  onRenameChatSession?: (id: string, title: string) => void;
  onDeleteChatSession?: (id: string) => void;
  onOpenSlateAi?: () => void;
  isMobileOpen?: boolean;
  onMobileClose?: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onChangeTab,
  classes,
  notes: _notes = [],
  sources = [],
  todos = [],
  todoLists = [],
  chatSessions = [],
  selectedClassId,
  selectedNoteId = null,
  selectedNotebookClassId = null,
  selectedChatSessionId = null,
  onSelectOverview,
  onSelectClass,
  onSelectNote,
  onSelectNotebookClass,
  onSelectSource,
  onSelectChatSession,
  onOpenAddClass,
  onCreateNote: _onCreateNote,
  onCreateChatSession,
  onRenameChatSession,
  onDeleteChatSession,
  onOpenSlateAi,
  isMobileOpen = false,
  onMobileClose,
  isCollapsed = false,
  onToggleCollapse: _onToggleCollapse,
}) => {
  const [editingChatId, setEditingChatId] = useState<string | null>(null);
  const [editingChatTitle, setEditingChatTitle] = useState('');

  const handleSaveChatRename = (sessionId: string) => {
    const trimmed = editingChatTitle.trim();
    if (trimmed) {
      onRenameChatSession?.(sessionId, trimmed);
    }
    setEditingChatId(null);
  };

  const content = (
    <div className="flex flex-col h-full select-none">
      <div className="space-y-6">
        {/* Workspace section with Tab Switching */}
        <div>
          <span className="block text-[11px] font-bold text-slate-400 dark:text-[#80868b] uppercase tracking-wider px-3 mb-2">
            Workspace
          </span>

          <div className="space-y-1">
            {/* Gradebook Tab Button */}
            <button
              type="button"
              onClick={() => {
                onChangeTab('gradebook');
                onSelectOverview();
                onMobileClose?.();
              }}
              className={`w-full flex items-center px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer min-h-[44px] google-btn-press ${
                activeTab === 'gradebook' && selectedClassId === null
                  ? 'bg-[#EBF2FE] dark:bg-[#8ab4f8]/15 text-[#2563EB] dark:text-[#8ab4f8] shadow-2xs font-bold'
                  : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-[#8ab4f8]" />
                <span>Gradebook</span>
              </div>
            </button>

            {/* Notebook Tab Button */}
            <button
              type="button"
              onClick={() => {
                onChangeTab('notebook');
                onSelectNote?.(null);
                onSelectNotebookClass?.(null);
                onMobileClose?.();
              }}
              className={`w-full flex items-center px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer min-h-[44px] google-btn-press ${
                activeTab === 'notebook' && selectedNoteId === null && selectedNotebookClassId === null
                  ? 'bg-[#EEF2FF] dark:bg-[#c58af9]/15 text-[#4F46E5] dark:text-[#c58af9] shadow-2xs font-bold'
                  : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <BookMarked className="w-4 h-4 text-indigo-600 dark:text-[#c58af9]" />
                <span>Notebook</span>
              </div>
            </button>

            {/* To-Do Tab Button */}
            <button
              type="button"
              onClick={() => {
                onChangeTab('todo');
                onMobileClose?.();
              }}
              className={`w-full flex items-center px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer min-h-[44px] google-btn-press ${
                activeTab === 'todo'
                  ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shadow-2xs font-bold'
                  : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>To-Do</span>
              </div>
            </button>

            {/* Gemini Tab Button (same format as Gradebook, Notebook, To-Do) */}
            <button
              type="button"
              onClick={() => {
                onChangeTab('gemini');
                onOpenSlateAi?.();
                onMobileClose?.();
              }}
              className={`w-full flex items-center px-3 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer min-h-[44px] google-btn-press ${
                activeTab === 'gemini'
                  ? 'bg-[#EBF2FE] dark:bg-[#8ab4f8]/15 text-[#2563EB] dark:text-[#8ab4f8] shadow-2xs font-bold'
                  : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <img
                  src="/gemini-icon.png"
                  alt="Gemini"
                  className="w-4 h-4 object-contain flex-shrink-0"
                />
                <span>Gemini</span>
              </div>
            </button>
          </div>
        </div>

        {/* Dynamic section: matches activeTab with consistent format */}
        {activeTab === 'gemini' ? (
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#80868b] uppercase tracking-wider">
                Your Chats
              </span>
              <button
                type="button"
                onClick={() => {
                  onCreateChatSession?.();
                  onMobileClose?.();
                }}
                title="Start New Chat"
                aria-label="Start New Chat"
                className="p-1.5 text-slate-400 dark:text-[#80868b] hover:text-slate-800 dark:hover:text-[#e8eaed] hover:bg-slate-200/80 dark:hover:bg-[#202123] rounded-lg transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center google-btn-press"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="space-y-1 max-h-[45vh] overflow-y-auto pr-1">
              {chatSessions.length === 0 ? (
                <div className="px-3 py-3 text-center bg-slate-100/60 dark:bg-[#18191b] rounded-xl border border-dashed border-slate-200 dark:border-[#26282a]">
                  <p className="text-xs text-slate-500 dark:text-[#9aa0a6] font-medium">No chats yet</p>
                  <button
                    type="button"
                    onClick={() => {
                      onCreateChatSession?.();
                      onMobileClose?.();
                    }}
                    className="mt-2 text-xs font-bold text-blue-600 dark:text-[#8ab4f8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> New Chat
                  </button>
                </div>
              ) : (
                chatSessions.map((session) => {
                  const isSelected = selectedChatSessionId === session.id;
                  const isEditing = editingChatId === session.id;

                  return (
                    <div
                      key={session.id}
                      onClick={() => {
                        if (!isEditing) {
                          onSelectChatSession?.(session.id);
                          onMobileClose?.();
                        }
                      }}
                      className={`group w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all cursor-pointer min-h-[44px] google-btn-press ${
                        isSelected
                          ? 'bg-white dark:bg-[#202123] text-blue-700 dark:text-[#8ab4f8] font-semibold shadow-2xs border border-slate-200/80 dark:border-[#26282a]'
                          : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123] font-medium'
                      }`}
                    >
                      {isEditing ? (
                        <div
                          className="flex items-center gap-1 w-full"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="text"
                            value={editingChatTitle}
                            onChange={(e) => setEditingChatTitle(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleSaveChatRename(session.id);
                              if (e.key === 'Escape') setEditingChatId(null);
                            }}
                            onBlur={() => handleSaveChatRename(session.id)}
                            autoFocus
                            className="w-full text-xs px-2 py-1 bg-white dark:bg-[#0f0f10] border border-blue-500 rounded-lg text-slate-900 dark:text-[#e8eaed] focus:outline-hidden"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveChatRename(session.id)}
                            className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5 truncate pr-2">
                            <MessageSquare className="w-4 h-4 text-blue-500 dark:text-[#8ab4f8] flex-shrink-0" />
                            <span className="truncate">{session.title || 'New Chat'}</span>
                          </div>
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEditingChatId(session.id);
                                setEditingChatTitle(session.title);
                              }}
                              title="Rename chat"
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-blue-600 dark:hover:text-[#8ab4f8] rounded-md transition-opacity cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onDeleteChatSession?.(session.id);
                              }}
                              title="Delete chat"
                              className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-md transition-opacity cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : activeTab === 'todo' ? (
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#80868b] uppercase tracking-wider">
                Your To-Do Lists
              </span>
            </div>
            <div className="space-y-1 max-h-[45vh] overflow-y-auto pr-1">
              {todoLists.length === 0 ? (
                <p className="px-3 py-2 text-xs text-slate-400 dark:text-[#80868b]">No lists yet</p>
              ) : (
                todoLists.map((list) => {
                  const pendingCount = todos.filter((t) => t.classId === list.id && !t.completed).length;
                  return (
                    <div
                      key={list.id}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm text-slate-700 dark:text-[#c4c7c5]"
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: list.color || '#2563EB' }}
                        />
                        <span className="truncate font-medium">{list.name}</span>
                      </div>
                      <span className="text-xs font-bold text-slate-500 dark:text-[#9aa0a6] flex-shrink-0">
                        {pendingCount}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : activeTab === 'gradebook' ? (
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#80868b] uppercase tracking-wider">
                Your Classes
              </span>
              <button
                type="button"
                onClick={() => {
                  onOpenAddClass();
                  onMobileClose?.();
                }}
                title="Add New Class"
                className="p-1.5 text-slate-400 dark:text-[#80868b] hover:text-slate-800 dark:hover:text-[#e8eaed] hover:bg-slate-200/80 dark:hover:bg-[#202123] rounded-lg transition-colors cursor-pointer min-h-[36px] min-w-[36px] flex items-center justify-center google-btn-press"
              >
                <Plus className="w-4 h-4 stroke-[2.5]" />
              </button>
            </div>

            <div className="space-y-1 max-h-[45vh] overflow-y-auto pr-1">
              {classes.length === 0 ? (
                <div className="px-3 py-3 text-center bg-slate-100/60 dark:bg-[#18191b] rounded-xl border border-dashed border-slate-200 dark:border-[#26282a]">
                  <p className="text-xs text-slate-500 dark:text-[#9aa0a6] font-medium">No classes yet</p>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenAddClass();
                      onMobileClose?.();
                    }}
                    className="mt-2 text-xs font-bold text-blue-600 dark:text-[#8ab4f8] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Class
                  </button>
                </div>
              ) : (
                classes.map((c) => {
                  const isSelected = selectedClassId === c.id;
                  const calc = calculateClassAverage(c);
                  const dotColor = c.color || '#2563EB';

                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectClass(c.id);
                        onMobileClose?.();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all cursor-pointer min-h-[44px] google-btn-press ${
                        isSelected
                          ? 'bg-white dark:bg-[#202123] text-blue-700 dark:text-[#8ab4f8] font-semibold shadow-2xs border border-slate-200/80 dark:border-[#26282a]'
                          : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123] font-medium'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: dotColor }}
                        />
                        <span className="truncate">{c.name}</span>
                      </div>

                      <span className="text-xs font-bold text-slate-500 dark:text-[#9aa0a6] tabular-nums ml-2 flex-shrink-0">
                        {calc.average.toFixed(1)}%
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <span className="text-[11px] font-bold text-slate-400 dark:text-[#80868b] uppercase tracking-wider">
                Class Notebooks
              </span>
            </div>

            <div className="space-y-1 max-h-[45vh] overflow-y-auto pr-1">
              {classes.length === 0 && sources.length === 0 ? (
                <div className="px-3 py-3 text-center bg-slate-100/60 dark:bg-[#18191b] rounded-xl border border-dashed border-slate-200 dark:border-[#26282a]">
                  <p className="text-xs text-slate-500 dark:text-[#9aa0a6] font-medium">No notebooks yet</p>
                  <p className="text-[11px] text-slate-400 dark:text-[#80868b] mt-1">Upload PDFs or paste lecture notes</p>
                </div>
              ) : (
                <>
                  {classes.map((c) => {
                    const isSelected = selectedNotebookClassId === c.id;
                    const classSources = sources.filter((s) => s.classId === c.id);
                    const dotColor = c.color || '#4F46E5';
                    return (
                      <div key={c.id} className="space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeTab('notebook');
                            onSelectNotebookClass?.(c.id);
                            onMobileClose?.();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm transition-all cursor-pointer min-h-[40px] google-btn-press ${
                            isSelected
                              ? 'bg-white dark:bg-[#202123] text-indigo-700 dark:text-[#c58af9] font-semibold shadow-2xs border border-slate-200/80 dark:border-[#26282a]'
                              : 'text-slate-700 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123] font-medium'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 truncate">
                            <span
                              className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                              style={{ backgroundColor: dotColor }}
                            />
                            <span className="truncate">{c.name}</span>
                          </div>
                          {classSources.length > 0 && (
                            <span className="text-[10px] font-semibold text-slate-400 dark:text-[#80868b] flex-shrink-0">
                              {classSources.length}
                            </span>
                          )}
                        </button>

                        {classSources.length > 0 && (
                          <div className="pl-5 space-y-0.5">
                            {classSources.map((s) => (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => {
                                  onChangeTab('notebook');
                                  onSelectSource?.(s.id, c.id);
                                  onMobileClose?.();
                                }}
                                className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-[#9aa0a6] hover:text-indigo-700 dark:hover:text-[#c58af9] hover:bg-slate-200/50 dark:hover:bg-[#202123] transition-colors cursor-pointer text-left"
                                title={s.name}
                              >
                                <FileText className="w-3.5 h-3.5 text-indigo-500 dark:text-[#c58af9] flex-shrink-0" />
                                <span className="truncate">{s.name || 'Untitled'}</span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Unassigned PDFs / Notes if any */}
                  {sources.some((s) => !s.classId) && (
                    <div className="pt-2 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onChangeTab('notebook');
                          onSelectNotebookClass?.('unassigned');
                          onMobileClose?.();
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-all cursor-pointer ${
                          selectedNotebookClassId === 'unassigned'
                            ? 'bg-white dark:bg-[#202123] text-indigo-700 dark:text-[#c58af9] font-semibold shadow-2xs border border-slate-200/80 dark:border-[#26282a]'
                            : 'text-slate-600 dark:text-[#9aa0a6] hover:bg-slate-200/60 dark:hover:bg-[#202123] font-medium'
                        }`}
                      >
                        <span className="truncate">Other Notes</span>
                      </button>
                      <div className="pl-5 space-y-0.5">
                        {sources
                          .filter((s) => !s.classId)
                          .map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => {
                                onChangeTab('notebook');
                                onSelectSource?.(s.id, 'unassigned');
                                onMobileClose?.();
                              }}
                              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-slate-600 dark:text-[#9aa0a6] hover:text-indigo-700 dark:hover:text-[#c58af9] hover:bg-slate-200/50 dark:hover:bg-[#202123] transition-colors cursor-pointer text-left"
                              title={s.name}
                            >
                              <FileText className="w-3.5 h-3.5 text-indigo-500 dark:text-[#c58af9] flex-shrink-0" />
                              <span className="truncate">{s.name || 'Untitled'}</span>
                            </button>
                          ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // YouTube-style compact mini rail for collapsed desktop mode
  const collapsedRail = (
    <div className="flex flex-col items-center h-full py-2 select-none">
      <div className="flex flex-col items-center gap-2 w-full">
        {/* 1. Gradebook */}
        <button
          type="button"
          onClick={() => {
            onChangeTab('gradebook');
            onSelectOverview();
          }}
          title={`Gradebook (${classes.length} classes)`}
          className={`w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer google-btn-press ${
            activeTab === 'gradebook' && selectedClassId === null
              ? 'bg-[#EBF2FE] dark:bg-[#8ab4f8]/20 text-[#2563EB] dark:text-[#8ab4f8] font-bold shadow-2xs'
              : 'text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
          }`}
        >
          <BookOpen className="w-5 h-5 stroke-[2]" />
          <span className="text-[10px] tracking-tight">Grades</span>
        </button>

        {/* 2. Notebook / Sources */}
        <button
          type="button"
          onClick={() => {
            onChangeTab('notebook');
            onSelectNote?.(null);
          }}
          title={`Notebook (${sources.length} sources)`}
          className={`w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer google-btn-press ${
            activeTab === 'notebook' && selectedNoteId === null
              ? 'bg-[#EEF2FF] dark:bg-[#c58af9]/20 text-[#4F46E5] dark:text-[#c58af9] font-bold shadow-2xs'
              : 'text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
          }`}
        >
          <BookMarked className="w-5 h-5 stroke-[2]" />
          <span className="text-[10px] tracking-tight">Sources</span>
        </button>

        {/* 3. To-Do */}
        <button
          type="button"
          onClick={() => onChangeTab('todo')}
          title={`To-Do (${todos.filter((t) => !t.completed).length} pending)`}
          className={`w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer google-btn-press ${
            activeTab === 'todo'
              ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 font-bold shadow-2xs'
              : 'text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
          }`}
        >
          <CheckSquare className="w-5 h-5 stroke-[2]" />
          <span className="text-[10px] tracking-tight">To-Do</span>
        </button>

        {/* 4. Gemini */}
        <button
          type="button"
          onClick={() => {
            onChangeTab('gemini');
            onOpenSlateAi?.();
          }}
          title={`Gemini (${chatSessions.length} chats)`}
          className={`w-14 py-2 rounded-2xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer google-btn-press ${
            activeTab === 'gemini'
              ? 'bg-[#EBF2FE] dark:bg-[#8ab4f8]/20 text-[#2563EB] dark:text-[#8ab4f8] font-bold shadow-2xs'
              : 'text-slate-600 dark:text-[#c4c7c5] hover:bg-slate-200/60 dark:hover:bg-[#202123]'
          }`}
        >
          <img src="/gemini-icon.png" alt="Gemini" className="w-5 h-5 object-contain" />
          <span className="text-[10px] tracking-tight">Gemini</span>
        </button>

        {/* Add Class Quick Action */}
        <button
          type="button"
          onClick={onOpenAddClass}
          title="Add New Class"
          className="w-11 h-11 rounded-2xl bg-blue-50 dark:bg-[#8ab4f8]/15 hover:bg-blue-100 dark:hover:bg-[#8ab4f8]/25 text-blue-600 dark:text-[#8ab4f8] flex items-center justify-center transition-all cursor-pointer mt-1 google-btn-press shadow-2xs"
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* 1. Desktop Persistent Sidebar (Expands or Collapses smoothly like YouTube) */}
      <aside
        className={`hidden md:flex ${
          isCollapsed ? 'w-[72px] px-1.5 py-3' : 'w-64 p-4'
        } bg-[#FAFBFD] dark:bg-[#0f0f10] flex-col justify-between flex-shrink-0 min-h-[calc(100vh-65px)] transition-all duration-300 select-none`}
      >
        {isCollapsed ? collapsedRail : content}
      </aside>

      {/* 2. Mobile Slide-Over Drawer with Backdrop */}
      <div
        className={`fixed inset-0 z-50 md:hidden transition-all duration-300 ${
          isMobileOpen
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Dark Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/60 dark:bg-black/60 backdrop-blur-xs transition-opacity"
          onClick={onMobileClose}
        />

        {/* Drawer Panel */}
        <div
          className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[#FAFBFD] dark:bg-[#18191b] shadow-2xl flex flex-col justify-between p-5 transform transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] z-10 border-r border-slate-200/80 dark:border-[#26282a] ${
            isMobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between pb-4 mb-2 border-b border-slate-200/80 dark:border-[#26282a]">
            <div className="flex items-center gap-2.5">
              <img
                src="/gemini-gradebook-logo.png"
                alt="Gemini Gradebook"
                className="w-[25px] h-[25px] object-contain flex-shrink-0 -translate-y-[0.5px]"
              />
              <span
                className="font-medium text-[21px] leading-none text-slate-900 dark:text-[#f8f9fa] tracking-[-0.015em]"
                style={{ fontFamily: "'Google Sans', 'Google Sans Text', sans-serif" }}
              >
                Gemini Gradebook
              </span>
            </div>
            <button
              type="button"
              onClick={onMobileClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-[#e8eaed] hover:bg-slate-200/60 dark:hover:bg-[#202123] rounded-xl transition-colors cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center google-btn-press"
              aria-label="Close navigation drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 overflow-y-auto">
            {content}
          </div>
        </div>
      </div>
    </>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import type { ClassItem } from './types/grade';
import type { NoteItem, NoteSource } from './types/notebook';
import type { TodoItem, TodoList } from './types/todo';
import {
  getInitialClasses,
  subscribeToUserClasses,
  saveUserClasses,
  loadGuestClasses,
  saveGuestClasses,
} from './utils/gradebookService';
import {
  getInitialNotes,
  subscribeToUserNotes,
  loadGuestNotes,
} from './utils/notebookService';
import {
  getInitialSources,
  subscribeToUserSources,
  saveUserSources,
  loadGuestSources,
  saveGuestSources,
} from './utils/sourceService';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { ClassDetail } from './components/ClassDetail';
import { NotebookView } from './components/Notebook/NotebookView';
import { TodoView } from './components/Todo/TodoView';
import { AddClassModal } from './components/AddClassModal';
import { TranscriptModal } from './components/TranscriptModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { subscribeToGradingScale, applyCloudGradingScale } from './utils/gradeCalculations';
import {
  setActiveSettingsUserId,
  subscribeToUserSettings,
  saveUserSettings,
} from './utils/userSettingsService';
import {
  getInitialTodos,
  getInitialTodoLists,
  subscribeToUserTodos,
  saveUserTodos,
  saveUserTodoLists,
  loadGuestTodos,
  saveGuestTodos,
  loadGuestTodoLists,
  saveGuestTodoLists,
} from './utils/todoService';

const TAB_INDEX_MAP: Record<'gradebook' | 'notebook' | 'todo', number> = {
  gradebook: 0,
  notebook: 1,
  todo: 2,
};

export const App: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const { setTheme } = useTheme();

  // Top level active tab: Gradebook vs Notebook vs To-Do
  const [activeTab, setActiveTab] = useState<'gradebook' | 'notebook' | 'todo'>('gradebook');
  const [slideDirection, setSlideDirection] = useState<'right' | 'left'>('right');

  // Gradebook classes state
  const [classes, setClasses] = useState<ClassItem[]>(() => getInitialClasses());
  const [selectedClassId, setSelectedClassId] = useState<string | null>(null);

  // Notebook notes state (legacy fallback)
  const [notes, setNotes] = useState<NoteItem[]>(() => getInitialNotes());
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedNotebookClassId, setSelectedNotebookClassId] = useState<string | null>(null);
  const [selectedSourceId, setSelectedSourceId] = useState<string | null>(null);

  // Sources Hub state (replaces notetaking)
  const [sources, setSources] = useState<NoteSource[]>(() => getInitialSources());

  // To-Do tasks and lists state
  const [todos, setTodos] = useState<TodoItem[]>(() => getInitialTodos());
  const [todoLists, setTodoLists] = useState<TodoList[]>(() => {
    const saved = getInitialTodoLists();
    if (saved !== null) return saved;
    return getInitialClasses().map((c) => ({
      id: c.id,
      name: c.name,
      color: c.color || '#2563EB',
      createdAt: c.createdAt || Date.now(),
    }));
  });

  const [_isDataLoaded, setIsDataLoaded] = useState(false);
  const [_gradingScaleTick, setGradingScaleTick] = useState(0);

  useEffect(() => {
    return subscribeToGradingScale(() => {
      setGradingScaleTick((prev) => prev + 1);
    });
  }, []);

  // Modals & Navigation state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isTranscriptModalOpen, setIsTranscriptModalOpen] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Auto-delete completed To-Dos after 10s (user configurable in Settings, synced across devices)
  const [autoDeleteCompletedTodos, setAutoDeleteCompletedTodos] = useState<boolean>(() => {
    const saved = localStorage.getItem('gradebook_auto_delete_todos');
    return saved === null ? true : saved === 'true';
  });

  const handleToggleAutoDeleteCompletedTodos = (enabled: boolean) => {
    setAutoDeleteCompletedTodos(enabled);
    localStorage.setItem('gradebook_auto_delete_todos', String(enabled));
    void saveUserSettings({ autoDeleteCompletedTodos: enabled });
  };

  // Refs for latest todos & lists so async timers never persist stale arrays
  const todosRef = useRef<TodoItem[]>(todos);
  todosRef.current = todos;
  const todoListsRef = useRef<TodoList[]>(todoLists);
  todoListsRef.current = todoLists;

  // Dashboard layout view mode (grid cards vs list rows)
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    return (localStorage.getItem('gemini_gradebook_view_mode') as 'grid' | 'list') || 'grid';
  });

  const handleToggleViewMode = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    localStorage.setItem('gemini_gradebook_view_mode', mode);
    void saveUserSettings({ viewMode: mode });
  };

  // Independent To-Do layout view mode (grid columns vs combined list)
  const [todoViewMode, setTodoViewMode] = useState<'grid' | 'list'>(() => {
    return (localStorage.getItem('gemini_todo_view_mode') as 'grid' | 'list') || 'grid';
  });

  const handleToggleTodoViewMode = (mode: 'grid' | 'list') => {
    setTodoViewMode(mode);
    localStorage.setItem('gemini_todo_view_mode', mode);
    void saveUserSettings({ todoViewMode: mode });
  };

  // YouTube-style collapsible desktop sidebar
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<'expanded' | 'collapsed'>(() => {
    return (localStorage.getItem('gradeslate_sidebar_collapsed') as 'expanded' | 'collapsed') || 'expanded';
  });

  const handleToggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = prev === 'expanded' ? 'collapsed' : 'expanded';
      localStorage.setItem('gradeslate_sidebar_collapsed', next);
      void saveUserSettings({ sidebarCollapsed: next });
      return next;
    });
  };

  // Sync account settings (grading scale, theme, viewMode, sidebar) across all devices
  useEffect(() => {
    if (authLoading) return;
    setActiveSettingsUserId(user?.uid || null);
    if (!user) return;

    const unsubscribeSettings = subscribeToUserSettings(user.uid, (cloudSettings) => {
      if (Array.isArray(cloudSettings.gradingScale) && cloudSettings.gradingScale.length > 0) {
        applyCloudGradingScale(cloudSettings.gradingScale);
      }
      if (cloudSettings.theme === 'light' || cloudSettings.theme === 'dark') {
        setTheme(cloudSettings.theme, false);
      }
      if (cloudSettings.viewMode === 'grid' || cloudSettings.viewMode === 'list') {
        setViewMode(cloudSettings.viewMode);
        localStorage.setItem('gemini_gradebook_view_mode', cloudSettings.viewMode);
      }
      if (cloudSettings.todoViewMode === 'grid' || cloudSettings.todoViewMode === 'list') {
        setTodoViewMode(cloudSettings.todoViewMode);
        localStorage.setItem('gemini_todo_view_mode', cloudSettings.todoViewMode);
      }
      if (typeof cloudSettings.autoDeleteCompletedTodos === 'boolean') {
        setAutoDeleteCompletedTodos(cloudSettings.autoDeleteCompletedTodos);
        localStorage.setItem('gradebook_auto_delete_todos', String(cloudSettings.autoDeleteCompletedTodos));
      }
      if (cloudSettings.sidebarCollapsed === 'expanded' || cloudSettings.sidebarCollapsed === 'collapsed') {
        setIsSidebarCollapsed(cloudSettings.sidebarCollapsed);
        localStorage.setItem('gradeslate_sidebar_collapsed', cloudSettings.sidebarCollapsed);
      }
    });

    return () => {
      unsubscribeSettings();
    };
  }, [user, authLoading]);

  // Real-time synchronization for To-Do tasks and lists
  useEffect(() => {
    let unsubscribeTodos: (() => void) | null = null;
    if (authLoading) return;

    if (user) {
      unsubscribeTodos = subscribeToUserTodos(
        user.uid,
        (cloudTodos) => {
          setTodos(cloudTodos);
        },
        (cloudLists) => {
          setTodoLists(cloudLists);
        }
      );
    } else {
      setTodos(loadGuestTodos());
      const guestLists = loadGuestTodoLists();
      if (guestLists !== null) {
        setTodoLists(guestLists);
      }
    }

    return () => {
      if (unsubscribeTodos) {
        unsubscribeTodos();
      }
    };
  }, [user, authLoading]);

  // Scroll ref for main content
  const mainContentRef = useRef<HTMLElement>(null);

  // Handle Tab Switch with Directional Slide Transition
  const handleTabChange = (nextTab: 'gradebook' | 'notebook' | 'todo') => {
    if (nextTab === activeTab) return;
    const prevIdx = TAB_INDEX_MAP[activeTab];
    const nextIdx = TAB_INDEX_MAP[nextTab];
    setSlideDirection(nextIdx > prevIdx ? 'right' : 'left');
    setActiveTab(nextTab);
    if (nextTab === 'gradebook') setSelectedClassId(null);
    if (nextTab === 'notebook') setSelectedNoteId(null);
  };

  // Real-time synchronization for Classes: subscribe in Firestore
  useEffect(() => {
    let unsubscribeUser: (() => void) | null = null;
    if (authLoading) return;

    if (user) {
      unsubscribeUser = subscribeToUserClasses(
        user.uid,
        (cloudClasses) => {
          setClasses(cloudClasses);
          setIsDataLoaded(true);
        },
        user.email,
        user.displayName
      );
    } else {
      const guestClasses = loadGuestClasses();
      setClasses(guestClasses);
      setIsDataLoaded(true);
    }

    return () => {
      if (unsubscribeUser) {
        unsubscribeUser();
      }
    };
  }, [user, authLoading]);

  // Real-time synchronization for Sources: subscribe in Firestore
  useEffect(() => {
    let unsubscribeSources: (() => void) | null = null;
    if (authLoading) return;

    if (user) {
      unsubscribeSources = subscribeToUserSources(user.uid, (cloudSources) => {
        setSources(cloudSources);
      });
    } else {
      const guestSources = loadGuestSources();
      setSources(guestSources);
    }

    return () => {
      if (unsubscribeSources) {
        unsubscribeSources();
      }
    };
  }, [user, authLoading]);

  // Real-time synchronization for Notebook Notes: subscribe in Firestore
  useEffect(() => {
    let unsubscribeNotes: (() => void) | null = null;
    if (authLoading) return;

    if (user) {
      unsubscribeNotes = subscribeToUserNotes(user.uid, (cloudNotes) => {
        setNotes(cloudNotes);
      });
    } else {
      const guestNotes = loadGuestNotes();
      setNotes(guestNotes);
    }

    return () => {
      if (unsubscribeNotes) {
        unsubscribeNotes();
      }
    };
  }, [user, authLoading]);

  // Scroll to top when active class, active note, or active tab changes
  useEffect(() => {
    if (mainContentRef.current) {
      mainContentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [selectedClassId, selectedNoteId, activeTab]);

  // Auto-delete completed To-Do items 10 seconds after being checked off (when enabled in Settings)
  useEffect(() => {
    if (!autoDeleteCompletedTodos) return;

    const completedTodos = todos.filter((t) => t.completed);
    if (completedTodos.length === 0) return;

    const now = Date.now();
    const expiredIds = new Set<string>();
    const timers: number[] = [];

    const removeTodosAndPersist = (idsToRemove: Set<string>) => {
      const current = todosRef.current;
      const next = current.filter((t) => !(idsToRemove.has(t.id) && t.completed));
      if (next.length === current.length) return;
      todosRef.current = next;
      setTodos(next);
      if (user) {
        void saveUserTodos(user.uid, next, todoListsRef.current);
      } else {
        saveGuestTodos(next);
      }
    };

    for (const todo of completedTodos) {
      const completedAt = todo.completedAt ?? now;
      const remaining = 10000 - (now - completedAt);
      if (remaining <= 0) {
        expiredIds.add(todo.id);
      } else {
        const timerId = window.setTimeout(() => {
          removeTodosAndPersist(new Set([todo.id]));
        }, remaining);
        timers.push(timerId);
      }
    }

    if (expiredIds.size > 0) {
      removeTodosAndPersist(expiredIds);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [todos, user, autoDeleteCompletedTodos]);

  // Active selected class
  const activeClass = classes.find((c) => c.id === selectedClassId) || null;

  // Add class handler
  const handleAddClass = (newClass: ClassItem) => {
    setClasses((prev) => {
      const next = [newClass, ...prev];
      if (user) saveUserClasses(user.uid, next);
      else saveGuestClasses(next);
      return next;
    });
    setSlideDirection('right');
    setSelectedClassId(newClass.id);
    setActiveTab('gradebook');
    setIsMobileDrawerOpen(false);
  };

  // Update full class (categories, assessments, weights)
  const handleUpdateClass = (updated: ClassItem) => {
    setClasses((prev) => {
      const next = prev.map((c) => (c.id === updated.id ? updated : c));
      if (user) saveUserClasses(user.uid, next);
      else saveGuestClasses(next);
      return next;
    });
  };

  // Delete class
  const handleDeleteClass = (id: string) => {
    setClasses((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (user) saveUserClasses(user.uid, next);
      else saveGuestClasses(next);
      return next;
    });
    if (selectedClassId === id) {
      setSlideDirection('left');
      setSelectedClassId(null);
    }
  };

  // Sources handlers (replaces notetaking with Sources Hub)
  const handleAddSource = (newSource: NoteSource) => {
    setSources((prev) => {
      const next = [newSource, ...prev];
      if (user) saveUserSources(user.uid, next);
      else saveGuestSources(next);
      return next;
    });
  };

  const handleUpdateSource = (updated: NoteSource) => {
    setSources((prev) => {
      const next = prev.map((s) => (s.id === updated.id ? updated : s));
      if (user) saveUserSources(user.uid, next);
      else saveGuestSources(next);
      return next;
    });
  };

  const handleDeleteSource = (id: string) => {
    setSources((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (user) saveUserSources(user.uid, next);
      else saveGuestSources(next);
      return next;
    });
  };

  // Quick-create class from sources hub
  const handleQuickAddClass = (name: string, color?: string) => {
    const newClass: ClassItem = {
      id: `class_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name,
      code: name.substring(0, 6).toUpperCase(),
      color: color || '#8b5cf6',
      credits: 3,
      categories: [
        { id: `cat_1_${Date.now()}`, name: 'Assignments', weight: 40, assessments: [] },
        { id: `cat_2_${Date.now()}`, name: 'Exams', weight: 60, assessments: [] },
      ],
      createdAt: Date.now(),
    };
    handleAddClass(newClass);
  };

  const persistTodos = (nextTodos: TodoItem[]) => {
    if (user) {
      void saveUserTodos(user.uid, nextTodos, todoLists);
    } else {
      saveGuestTodos(nextTodos);
    }
  };

  const handleAddTodo = (newTodo: TodoItem) => {
    setTodos((prev) => {
      const next = [newTodo, ...prev];
      persistTodos(next);
      return next;
    });
  };

  const handleUpdateTodo = (updatedTodo: TodoItem) => {
    setTodos((prev) => {
      const next = prev.map((t) => (t.id === updatedTodo.id ? updatedTodo : t));
      persistTodos(next);
      return next;
    });
  };

  const handleDeleteTodo = (id: string) => {
    setTodos((prev) => {
      const next = prev.filter((t) => t.id !== id);
      persistTodos(next);
      return next;
    });
  };

  const persistTodoLists = (nextLists: TodoList[]) => {
    if (user) {
      void saveUserTodoLists(user.uid, nextLists);
    } else {
      saveGuestTodoLists(nextLists);
    }
  };

  const handleAddTodoList = (newList: TodoList) => {
    setTodoLists((prev) => {
      const next = [...prev, newList];
      persistTodoLists(next);
      return next;
    });
  };

  const handleUpdateTodoList = (updatedList: TodoList) => {
    setTodoLists((prev) => {
      const next = prev.map((l) => (l.id === updatedList.id ? updatedList : l));
      persistTodoLists(next);
      return next;
    });
  };

  const handleDeleteTodoList = (listId: string) => {
    setTodoLists((prev) => {
      const next = prev.filter((l) => l.id !== listId);
      persistTodoLists(next);
      return next;
    });
    setTodos((prev) => {
      const next = prev.filter((t) => t.classId !== listId);
      persistTodos(next);
      return next;
    });
  };

  const handleReorderTodoLists = (newLists: TodoList[]) => {
    setTodoLists(newLists);
    persistTodoLists(newLists);
  };

  const handleReorderTodos = (newTodos: TodoItem[]) => {
    setTodos(newTodos);
    persistTodos(newTodos);
  };

  const handleClearCompletedTodos = () => {
    const next = todosRef.current.filter((t) => !t.completed);
    todosRef.current = next;
    setTodos(next);
    persistTodos(next);
  };

  return (
    <div className="min-h-screen bg-[#FAFBFD] dark:bg-[#0f0f10] text-[#0F172A] dark:text-[#f8f9fa] flex flex-col font-sans transition-colors duration-250">
      {/* Top Header matching Google NotebookLM style */}
      <Header
        activeTab={activeTab}
        onChangeTab={handleTabChange}
        classes={classes}
        onSelectClass={(id) => {
          setSlideDirection('right');
          setActiveTab('gradebook');
          setSelectedClassId(id);
        }}
        onSelectOverview={() => {
          setSlideDirection('left');
          setActiveTab('gradebook');
          setSelectedClassId(null);
        }}
        noteCount={sources.length}
        onOpenTranscript={() => setIsTranscriptModalOpen(true)}
        onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
        viewMode={activeTab === 'todo' ? todoViewMode : viewMode}
        onToggleViewMode={activeTab === 'todo' ? handleToggleTodoViewMode : handleToggleViewMode}
        autoDeleteCompletedTodos={autoDeleteCompletedTodos}
        onToggleAutoDeleteCompletedTodos={handleToggleAutoDeleteCompletedTodos}
        isSidebarCollapsed={isSidebarCollapsed}
        onToggleSidebar={handleToggleSidebar}
      />

      {/* App Body: Full width flex layout */}
      <div className="flex-1 w-full bg-[#FAFBFD] dark:bg-[#0f0f10] flex overflow-hidden transition-colors duration-250">
        {/* Left Sidebar (Desktop + Mobile Drawer) */}
        <Sidebar
          activeTab={activeTab}
          onChangeTab={handleTabChange}
          classes={classes}
          notes={notes}
          sources={sources}
          todos={todos}
          todoLists={todoLists}
          selectedClassId={selectedClassId}
          selectedNoteId={selectedNoteId}
          selectedNotebookClassId={selectedNotebookClassId}
          onSelectOverview={() => {
            setSlideDirection('left');
            setActiveTab('gradebook');
            setSelectedClassId(null);
          }}
          onSelectClass={(id) => {
            setSlideDirection('right');
            setActiveTab('gradebook');
            setSelectedClassId(id);
          }}
          onSelectNote={(id) => {
            setSlideDirection(id ? 'right' : 'left');
            setActiveTab('notebook');
            setSelectedNoteId(id);
          }}
          onSelectNotebookClass={(classId) => {
            setSlideDirection(classId ? 'right' : 'left');
            setActiveTab('notebook');
            setSelectedNotebookClassId(classId);
          }}
          onSelectSource={(sourceId, classId) => {
            setSlideDirection('right');
            setActiveTab('notebook');
            setSelectedNotebookClassId(classId || 'unassigned');
            setSelectedSourceId(sourceId);
          }}
          onOpenAddClass={() => setIsAddModalOpen(true)}
          onCreateNote={() => {
            handleTabChange('notebook');
          }}
          isMobileOpen={isMobileDrawerOpen}
          onMobileClose={() => setIsMobileDrawerOpen(false)}
          isCollapsed={isSidebarCollapsed === 'collapsed'}
          onToggleCollapse={handleToggleSidebar}
        />

        {/* Main Content Area with Sliding Over Transition */}
        <main
          ref={mainContentRef}
          className="flex-1 min-h-[calc(100vh-64px)] overflow-y-auto bg-[#FAFBFD] dark:bg-[#0f0f10] pb-24 md:pb-8 transition-colors duration-250"
        >
          <div className="w-full max-w-[1840px] mx-auto px-3 sm:px-6 md:px-8 xl:px-10 py-4 sm:py-7 transition-all duration-300">
            <div
              key={activeTab + (selectedClassId || '') + (selectedNoteId || '')}
              className={slideDirection === 'right' ? 'animate-slide-right' : 'animate-slide-left'}
            >
              {activeTab === 'notebook' ? (
                <NotebookView
                  sources={sources}
                  classes={classes}
                  selectedClassId={selectedNotebookClassId}
                  onSelectClass={setSelectedNotebookClassId}
                  selectedSourceId={selectedSourceId}
                  onClearSelectedSource={() => setSelectedSourceId(null)}
                  onAddSource={handleAddSource}
                  onUpdateSource={handleUpdateSource}
                  onDeleteSource={handleDeleteSource}
                  onAddClass={handleQuickAddClass}
                />
              ) : activeTab === 'todo' ? (
                <TodoView
                  lists={todoLists}
                  todos={todos}
                  viewMode={todoViewMode}
                  autoDeleteCompletedTodos={autoDeleteCompletedTodos}
                  onAddList={handleAddTodoList}
                  onUpdateList={handleUpdateTodoList}
                  onDeleteList={handleDeleteTodoList}
                  onReorderLists={handleReorderTodoLists}
                  onAddTodo={handleAddTodo}
                  onUpdateTodo={handleUpdateTodo}
                  onDeleteTodo={handleDeleteTodo}
                  onReorderTodos={handleReorderTodos}
                  onClearCompleted={handleClearCompletedTodos}
                />
              ) : activeClass ? (
                <ClassDetail
                  classItem={activeClass}
                  onBack={() => {
                    setSlideDirection('left');
                    setSelectedClassId(null);
                  }}
                  onUpdateClass={handleUpdateClass}
                  onDeleteClass={handleDeleteClass}
                />
              ) : (
                <Dashboard
                  classes={classes}
                  todos={todos}
                  todoLists={todoLists}
                  onSelectClass={(id) => {
                    setSlideDirection('right');
                    setSelectedClassId(id);
                  }}
                  onOpenAddClass={() => setIsAddModalOpen(true)}
                  onToggleTodo={handleUpdateTodo}
                  onDeleteTodo={handleDeleteTodo}
                  onOpenTodo={() => handleTabChange('todo')}
                  viewMode={viewMode}
                />
              )}
            </div>
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (Docked on phones) */}
      <MobileBottomNav
        activeTab={activeTab}
        onChangeTab={handleTabChange}
        selectedClassId={selectedClassId}
        classCount={classes.length}
        noteCount={sources.length}
        todoCount={todos.filter((t) => !t.completed).length}
        onSelectOverview={() => {
          setSlideDirection('left');
          setActiveTab('gradebook');
          setSelectedClassId(null);
        }}
        onOpenMobileDrawer={() => setIsMobileDrawerOpen(true)}
        onOpenAddClass={() => setIsAddModalOpen(true)}
        onOpenAddNote={() => {
          handleTabChange('notebook');
        }}
        onOpenTranscript={() => setIsTranscriptModalOpen(true)}
      />

      {/* Modals & Drawers */}
      <AddClassModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onAddClass={handleAddClass}
      />

      <TranscriptModal
        isOpen={isTranscriptModalOpen}
        onClose={() => setIsTranscriptModalOpen(false)}
        classes={classes}
      />
    </div>
  );
};

export default App;

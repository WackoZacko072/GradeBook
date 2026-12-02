import React from 'react';
import type { NoteSource, NoteItem } from '../../types/notebook';
import type { ClassItem } from '../../types/grade';
import { SourcesLibrary } from './SourcesLibrary';

interface NotebookViewProps {
  sources?: NoteSource[];
  notes?: NoteItem[];
  classes?: ClassItem[];
  selectedClassId?: string | null;
  onSelectClass?: (classId: string | null) => void;
  selectedSourceId?: string | null;
  onClearSelectedSource?: () => void;
  selectedNoteId?: string | null;
  onSelectNote?: (noteId: string | null) => void;
  onAddNote?: (newNote: NoteItem) => void;
  onUpdateNote?: (updatedNote: NoteItem) => void;
  onDeleteNote?: (noteId: string) => void;
  onAddSource: (source: NoteSource) => void;
  onUpdateSource: (source: NoteSource) => void;
  onDeleteSource: (sourceId: string) => void;
  onAddClass?: (name: string, color?: string) => void;
  onOpenSlateAi?: (prompt?: string) => void;
}

export const NotebookView: React.FC<NotebookViewProps> = ({
  sources = [],
  classes = [],
  selectedClassId = null,
  onSelectClass,
  selectedSourceId = null,
  onClearSelectedSource,
  onAddSource,
  onUpdateSource,
  onDeleteSource,
  onAddClass,
  onOpenSlateAi,
}) => {
  return (
    <SourcesLibrary
      sources={sources}
      classes={classes}
      selectedClassId={selectedClassId}
      onSelectClass={onSelectClass}
      selectedSourceId={selectedSourceId}
      onClearSelectedSource={onClearSelectedSource}
      onAddSource={onAddSource}
      onUpdateSource={onUpdateSource}
      onDeleteSource={onDeleteSource}
      onAddClass={onAddClass}
      onOpenSlateAi={onOpenSlateAi}
    />
  );
};

import { useState, FormEvent } from 'react';
import { Check, Pencil, Plus, Tag, Trash2, X } from 'lucide-react';
import { LeadTagRecord } from '../services/crmService';
import {
  getTagColorStyle,
  LeadTagColor,
  RECOMMENDED_STARTER_TAGS,
  TAG_COLOR_PALETTE,
} from '../utils/leadTags';

interface LeadTagsManagerModalProps {
  open: boolean;
  tags: LeadTagRecord[];
  tagUsageCounts: Record<string, number>;
  canManageTag: (tag: LeadTagRecord) => boolean;
  onClose: () => void;
  onCreateTag: (input: { name: string; color: LeadTagColor }) => Promise<void>;
  onUpdateTag: (
    tag: LeadTagRecord,
    patch: { name: string; color: LeadTagColor }
  ) => Promise<void>;
  onDeleteTag: (tag: LeadTagRecord) => Promise<void>;
  onSeedStarterTags: () => Promise<void>;
}

export function LeadTagsManagerModal({
  open,
  tags,
  tagUsageCounts,
  canManageTag,
  onClose,
  onCreateTag,
  onUpdateTag,
  onDeleteTag,
  onSeedStarterTags,
}: LeadTagsManagerModalProps) {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<LeadTagColor>('cobalt');
  const [savingNew, setSavingNew] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<LeadTagColor>('cobalt');
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingTagId, setDeletingTagId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  if (!open) return null;

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setFormError('Enter a tag label (1–32 characters).');
      return;
    }
    const duplicate = tags.some(
      (t) => t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setFormError('A tag with this name already exists.');
      return;
    }

    setSavingNew(true);
    setFormError('');
    try {
      await onCreateTag({ name: trimmed, color: newColor });
      setNewName('');
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to create tag.'
      );
    } finally {
      setSavingNew(false);
    }
  };

  const startEdit = (tag: LeadTagRecord) => {
    setEditingTagId(tag.id);
    setEditName(tag.name);
    setEditColor(tag.color);
    setFormError('');
  };

  const handleSaveEdit = async (tag: LeadTagRecord) => {
    const trimmed = editName.trim();
    if (!trimmed) {
      setFormError('Tag name cannot be empty.');
      return;
    }
    const duplicate = tags.some(
      (t) => t.id !== tag.id && t.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      setFormError('Another tag already uses that name.');
      return;
    }

    setSavingEdit(true);
    setFormError('');
    try {
      await onUpdateTag(tag, { name: trimmed, color: editColor });
      setEditingTagId(null);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to update tag.'
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (tag: LeadTagRecord) => {
    setDeletingTagId(tag.id);
    setFormError('');
    try {
      await onDeleteTag(tag);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to delete tag.'
      );
    } finally {
      setDeletingTagId(null);
    }
  };

  const handleLoadStarters = async () => {
    setSeeding(true);
    setFormError('');
    try {
      await onSeedStarterTags();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to load starter tags.'
      );
    } finally {
      setSeeding(false);
    }
  };

  const previewStyle = getTagColorStyle(newColor);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Manage custom lead tags"
      className="fixed inset-0 z-50 flex items-center justify-center bg-navy/60 p-4"
    >
      <div className="bg-card border border-border rounded-lg max-w-xl w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-accent" aria-hidden="true" />
              <h2 className="font-heading text-lg text-foreground">
                Custom Color-Coded Lead Tags
              </h2>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Create shared category labels to segment leads across Kanban,
              Table view, and CSV exports.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tag manager"
            className="w-8 h-8 rounded-md border border-border flex items-center justify-center text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Create New Custom Tag */}
        <form
          onSubmit={handleCreateSubmit}
          className="bg-background border border-border rounded-lg p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              Create New Tag
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold rounded border ${previewStyle.surfaceClass} ${previewStyle.borderClass} ${previewStyle.textClass}`}
            >
              <span
                className={`w-2 h-2 rounded-[2px] ${previewStyle.swatchClass}`}
                aria-hidden="true"
              />
              <span>{newName.trim() || 'Tag Preview'}</span>
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={32}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. HNI Prospect, Medical Pending, NRI..."
              aria-label="New tag name"
              className="flex-1 px-3 py-2 text-sm bg-card border border-border rounded-md focus:outline-none focus:border-accent"
            />
            <button
              type="submit"
              disabled={savingNew}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-primary text-primary-foreground hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{savingNew ? 'Saving...' : 'Create Tag'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-muted-foreground mr-1">
              Color:
            </span>
            {TAG_COLOR_PALETTE.map((c) => {
              const selected = newColor === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setNewColor(c.key)}
                  aria-label={`Select ${c.label} color`}
                  aria-pressed={selected}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border cursor-pointer transition-colors ${
                    selected
                      ? `${c.surfaceClass} ${c.borderClass} ${c.textClass} ring-1 ring-accent`
                      : 'bg-card border-border text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <span
                    className={`w-2.5 h-2.5 rounded-[2px] ${c.swatchClass}`}
                    aria-hidden="true"
                  />
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>
        </form>

        {formError && (
          <div className="text-xs font-semibold text-danger bg-danger/5 border border-danger/25 rounded-md px-3 py-2">
            {formError}
          </div>
        )}

        {/* Existing Tags Directory */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-foreground">
              Team Tag Library ({tags.length})
            </h3>
            {tags.length === 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleLoadStarters()}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer disabled:opacity-50"
              >
                {seeding
                  ? 'Adding Starter Tags...'
                  : `Add ${RECOMMENDED_STARTER_TAGS.length} Recommended Insurance Tags`}
              </button>
            )}
          </div>

          {tags.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-6 text-center space-y-2">
              <p className="text-xs text-muted-foreground">
                No custom tags created yet. Add your first color-coded tag above
                or load recommended Tata AIA advisory tags.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border border border-border rounded-lg overflow-hidden">
              {tags.map((tag) => {
                const style = getTagColorStyle(tag.color);
                const count = tagUsageCounts[tag.id] || 0;
                const editable = canManageTag(tag);
                const isEditing = editingTagId === tag.id;

                return (
                  <li key={tag.id} className="p-3 bg-card space-y-2.5">
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={32}
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            aria-label="Edit tag name"
                            className="flex-1 px-2.5 py-1.5 text-xs bg-background border border-border rounded-md"
                          />
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={savingEdit}
                              onClick={() => void handleSaveEdit(tag)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-navy text-navy-foreground cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Save</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTagId(null)}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-border text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {TAG_COLOR_PALETTE.map((c) => (
                            <button
                              key={c.key}
                              type="button"
                              onClick={() => setEditColor(c.key)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border cursor-pointer ${
                                editColor === c.key
                                  ? `${c.surfaceClass} ${c.borderClass} ${c.textClass} ring-1 ring-accent`
                                  : 'bg-background border-border text-muted-foreground'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-[2px] ${c.swatchClass}`}
                                aria-hidden="true"
                              />
                              <span>{c.label}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-xs font-semibold rounded border ${style.surfaceClass} ${style.borderClass} ${style.textClass}`}
                          >
                            <span
                              className={`w-2 h-2 rounded-[2px] ${style.swatchClass}`}
                              aria-hidden="true"
                            />
                            <span className="truncate">{tag.name}</span>
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {count} lead{count === 1 ? '' : 's'}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {editable && (
                            <>
                              <button
                                type="button"
                                onClick={() => startEdit(tag)}
                                aria-label={`Edit ${tag.name}`}
                                className="p-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-accent cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingTagId === tag.id}
                                onClick={() => void handleDelete(tag)}
                                aria-label={`Delete ${tag.name}`}
                                className="p-1.5 rounded border border-border text-muted-foreground hover:text-danger hover:border-danger/40 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { sanitizeFolderName } from '../shared/parser';

interface NewFolderModalProps {
  targetDir: string | null;
  onClose: () => void;
  onCreate: (parentDir: string, folderName: string) => Promise<void>;
}

export const NewFolderModal: React.FC<NewFolderModalProps> = ({
  targetDir,
  onClose,
  onCreate,
}) => {
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (targetDir) {
      setName('');
      setError(null);
      setSubmitting(false);
      setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [targetDir]);

  useEffect(() => {
    if (!targetDir) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [targetDir, onClose]);

  if (!targetDir) return null;

  const cleanPreview = sanitizeFolderName(name);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanPreview) {
      setError('Please enter a valid folder name.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(targetDir, cleanPreview);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create folder.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onMouseDown={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#052822]/45 p-6"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-[12px] bg-white p-6"
      >
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949]">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">Create New Folder</h2>
              <p className="max-w-[300px] truncate text-xs text-[#5d6b69]" title={targetDir}>
                Inside: {targetDir}
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#e8eded] text-[#4c5f5c] transition-colors hover:bg-[#dce5e4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="new-folder-name"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]"
            >
              Folder Name
            </label>
            <input
              ref={inputRef}
              id="new-folder-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., 05_Client_Feedback or Brand Guidelines"
              className="h-11 w-full rounded-[8px] bg-[#e8eded] px-3.5 text-sm font-semibold text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-[#edf7f5]"
            />
          </div>

          {error && (
            <div className="rounded-[8px] bg-[#ffe6e6] px-3.5 py-2.5 text-xs font-semibold text-[#9e1d23]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-[8px] bg-[#e8eded] px-4 text-xs font-bold text-[#0d211e] transition-colors hover:bg-[#dce5e4]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !cleanPreview}
              className="h-10 rounded-[8px] bg-[#1a9383] px-5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] disabled:bg-[#a4a7aa]"
            >
              {submitting ? 'Creating…' : 'Create Folder'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

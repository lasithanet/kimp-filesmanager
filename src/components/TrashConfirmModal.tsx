import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ScannedFile } from '../shared/types';

interface TrashConfirmModalProps {
  files: ScannedFile[] | null;
  onClose: () => void;
  onConfirm: (files: ScannedFile[]) => Promise<void>;
}

export const TrashConfirmModal: React.FC<TrashConfirmModalProps> = ({
  files,
  onClose,
  onConfirm,
}) => {
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!files || files.length === 0) return;
    setSubmitting(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [files, submitting, onClose]);

  if (!files || files.length === 0) return null;

  const count = files.length;
  const isSingle = count === 1;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm(files);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onMouseDown={() => !submitting && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#052822]/45 p-6"
    >
      <div
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-[12px] bg-white p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#ffe6e6] text-[#b5232a]">
              <Trash2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">
                Move {isSingle ? 'File' : `${count} Files`} to Recycle Bin?
              </h2>
              <p className="text-xs text-[#5d6b69]">
                Files are moved to your OS Recycle Bin — never permanently deleted.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close"
            disabled={submitting}
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#e8eded] text-[#4c5f5c] transition-colors hover:bg-[#dce5e4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-[10px] bg-[#f4f6f6] p-3">
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center justify-between gap-2 rounded-[6px] bg-white px-3 py-1.5"
            >
              <span className="truncate text-xs font-semibold text-[#0d211e]" title={f.name}>
                {f.name}
              </span>
              <span className="shrink-0 rounded-[4px] bg-[#e8eded] px-1.5 py-0.5 text-[10px] font-bold text-[#5d6b69]">
                {f.extensionUpper}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-10 rounded-[8px] bg-[#e8eded] px-4 text-xs font-bold text-[#0d211e] transition-colors hover:bg-[#dce5e4]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleConfirm}
            className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#b5232a] px-4 text-xs font-bold text-white transition-colors hover:bg-[#9e1d23] disabled:bg-[#a4a7aa]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {submitting ? 'Moving…' : 'Move to Recycle Bin'}
          </button>
        </div>
      </div>
    </div>
  );
};

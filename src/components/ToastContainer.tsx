import React from 'react';
import { CheckCircle2, AlertCircle, Undo2, X } from 'lucide-react';
import { OrganizeResult } from '../shared/types';

export interface ToastItem {
  id: string;
  tone: 'success' | 'info' | 'error';
  title: string;
  detail?: string;
  organizeOp?: OrganizeResult;
  onUndo?: () => void;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
  onUndoOrganize: (toastId: string, operation: OrganizeResult) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
  onUndoOrganize,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-full max-w-[440px] flex-col gap-2.5">
      {toasts.map((toast) => {
        const bgClass =
          toast.tone === 'error'
            ? 'bg-[#9e1d23]'
            : toast.tone === 'success'
              ? 'bg-[#055949]'
              : 'bg-[#0d211e]';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-[12px] px-4 py-3.5 text-white ${bgClass}`}
          >
            <div className="flex min-w-0 items-start gap-2.5">
              {toast.tone === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ffb4b8]" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#26a69a]" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-bold leading-snug text-white">{toast.title}</p>
                {toast.detail && (
                  <p className="mt-0.5 text-[11px] leading-snug text-[#cde9e4]">
                    {toast.detail}
                  </p>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {(toast.organizeOp || toast.onUndo) && (
                <button
                  type="button"
                  onClick={() => {
                    if (toast.organizeOp) {
                      onUndoOrganize(toast.id, toast.organizeOp);
                    } else if (toast.onUndo) {
                      toast.onUndo();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#26a69a] px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-[#1a9383]"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Undo
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(toast.id)}
                className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

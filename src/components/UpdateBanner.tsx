import React, { useEffect, useState } from 'react';
import { Download, RotateCcw, Sparkles, X } from 'lucide-react';
import { AppUpdateStatus } from '../shared/types';

export const UpdateBanner: React.FC = () => {
  const [status, setStatus] = useState<AppUpdateStatus | null>(null);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    if (typeof window.kimp === 'undefined') return;
    let mounted = true;
    window.kimp
      .getUpdateStatus()
      .then((s) => {
        if (mounted) setStatus(s);
      })
      .catch(() => {});

    const unsubscribe = window.kimp.onUpdateStatus((next) => {
      setStatus(next);
      if (next.state === 'downloaded') {
        setDismissedVersion((prev) => (prev === next.version ? prev : null));
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  if (!status) return null;

  // Compact background download indicator
  if (status.state === 'available' || status.state === 'downloading') {
    const percent = status.state === 'downloading' ? status.percent : 0;
    return (
      <div className="fixed bottom-5 right-5 z-40 w-[300px] rounded-[12px] bg-[#055949] p-3.5 text-white shadow-[0_14px_34px_rgba(5,89,73,0.24)]">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#1a9383] text-white">
            <Download className="h-4 w-4 animate-bounce" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-extrabold">
              Updating to v{status.version} in background…
            </p>
            <p className="text-[11px] font-medium text-[#b2dfdb] tabular-nums">
              {status.state === 'downloading'
                ? `${percent}% downloaded`
                : 'Preparing download…'}
            </p>
          </div>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-[#26a69a] transition-all duration-300"
            style={{ width: `${Math.max(6, Math.min(100, percent))}%` }}
          />
        </div>
      </div>
    );
  }

  // Ready to restart & silently apply update (no setup wizard)
  if (status.state === 'downloaded' && dismissedVersion !== status.version) {
    const handleRestart = () => {
      setRestarting(true);
      void window.kimp.installUpdate();
    };

    return (
      <div className="fixed bottom-5 right-5 z-50 w-[348px] rounded-[12px] bg-[#055949] p-4 text-white shadow-[0_16px_40px_rgba(5,89,73,0.28)]">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] bg-[#1a9383] text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold">Update v{status.version} Ready</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#d4f2e7]">
                Downloaded in the background. Restart now to update automatically — no installer
                steps required.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={() => setDismissedVersion(status.version)}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-white/10 text-white/80 transition-colors hover:bg-white/20 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-3.5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={restarting}
            onClick={() => setDismissedVersion(status.version)}
            className="h-9 rounded-[8px] bg-white/10 px-3.5 text-xs font-bold text-white transition-colors hover:bg-white/20"
          >
            Later
          </button>
          <button
            type="button"
            disabled={restarting}
            onClick={handleRestart}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-4 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] disabled:bg-[#a4a7aa]"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${restarting ? 'animate-spin' : ''}`} />
            {restarting ? 'Restarting…' : 'Restart & Update'}
          </button>
        </div>
      </div>
    );
  }

  return null;
};

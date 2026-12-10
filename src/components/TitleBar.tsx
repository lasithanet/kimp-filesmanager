import React, { useEffect, useState } from 'react';
import { Minus, Square, Copy, X } from 'lucide-react';

export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (typeof window.kimp === 'undefined') return;
    let mounted = true;

    void window.kimp.windowIsMaximized().then((max) => {
      if (mounted) setIsMaximized(max);
    });

    const unsub = window.kimp.onWindowMaximizedChanged((max) => {
      setIsMaximized(max);
    });

    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  return (
    <div className="app-drag flex h-9 shrink-0 items-center justify-between bg-[#dfe7e6] pl-4 pr-1.5 select-none">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-extrabold tracking-wide text-[#055949]">
          Kimp File Manager
        </span>
      </div>

      <div className="app-no-drag flex items-center gap-1">
        <button
          type="button"
          aria-label="Minimize window"
          onClick={() => void window.kimp?.windowMinimize()}
          className="flex h-7 w-9 items-center justify-center rounded-[6px] bg-transparent text-[#4c5f5c] transition-colors hover:bg-[#cdd9d7] hover:text-[#0d211e]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
          onClick={() => void window.kimp?.windowToggleMaximize()}
          className="flex h-7 w-9 items-center justify-center rounded-[6px] bg-transparent text-[#4c5f5c] transition-colors hover:bg-[#cdd9d7] hover:text-[#0d211e]"
        >
          {isMaximized ? (
            <Copy className="h-3 w-3" />
          ) : (
            <Square className="h-3 w-3" />
          )}
        </button>

        <button
          type="button"
          aria-label="Close window"
          onClick={() => void window.kimp?.windowClose()}
          className="flex h-7 w-9 items-center justify-center rounded-[6px] bg-transparent text-[#4c5f5c] transition-colors hover:bg-[#d9383e] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

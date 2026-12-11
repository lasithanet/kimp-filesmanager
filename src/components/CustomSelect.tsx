import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
}

interface CustomSelectProps {
  ariaLabel: string;
  value: string;
  placeholder: string;
  options: CustomSelectOption[];
  icon: React.ReactNode;
  onChange: (value: string) => void;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  ariaLabel,
  value,
  placeholder,
  options,
  icon,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const selectedOption = options.find((o) => o.value === value);
  const displayLabel = selectedOption
    ? selectedOption.label || selectedOption.badge || selectedOption.value
    : placeholder;
  const isActive = Boolean(value);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-[10px] px-3.5 text-xs font-semibold transition-colors ${
          isActive
            ? 'bg-[#1a9383] text-white hover:bg-[#178375]'
            : 'bg-[#eef2f2] text-[#0d211e] hover:bg-[#e2eae9]'
        }`}
      >
        <span className={isActive ? 'text-white' : 'text-[#1a9383]'}>{icon}</span>
        <span className="max-w-[160px] truncate">{displayLabel}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          } ${isActive ? 'text-white' : 'text-[#a4a7aa]'}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel}
          className="absolute right-0 top-[calc(100%+8px)] z-50 min-w-[220px] max-w-[280px] rounded-[12px] bg-white p-1.5 shadow-[0_14px_34px_rgba(5,89,73,0.14)]"
        >
          <div className="max-h-72 space-y-0.5 overflow-y-auto">
            <button
              type="button"
              role="option"
              aria-selected={!value}
              onClick={() => {
                onChange('');
                setOpen(false);
              }}
              className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-semibold transition-colors ${
                !value
                  ? 'bg-[#e2f2ef] text-[#055949]'
                  : 'text-[#0d211e] hover:bg-[#edf7f5]'
              }`}
            >
              <span>{placeholder}</span>
              {!value && <Check className="h-3.5 w-3.5 shrink-0 text-[#1a9383]" />}
            </button>

            {options.length === 0 ? (
              <div className="px-3 py-3 text-center text-[11px] font-medium text-[#a4a7aa]">
                No options available
              </div>
            ) : (
              options.map((opt) => {
                const selected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'bg-[#1a9383] font-bold text-white'
                        : 'font-semibold text-[#0d211e] hover:bg-[#edf7f5]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {opt.badge && (
                        <span
                          className={`shrink-0 rounded-[6px] px-1.5 py-0.5 text-[10px] font-extrabold ${
                            selected
                              ? 'bg-white/20 text-white'
                              : 'bg-[#e2f2ef] text-[#055949]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                      <span className="min-w-0 truncate">
                        <span className="block truncate">{opt.label}</span>
                        {opt.sublabel && (
                          <span
                            className={`block truncate text-[10px] font-medium ${
                              selected ? 'text-white/80' : 'text-[#5d6b69]'
                            }`}
                          >
                            {opt.sublabel}
                          </span>
                        )}
                      </span>
                    </span>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-white" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

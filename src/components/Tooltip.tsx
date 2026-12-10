import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface PortalTooltipProps {
  anchorRef: React.RefObject<HTMLElement | null>;
  visible: boolean;
  label: string;
}

const PortalTooltip: React.FC<PortalTooltipProps> = ({ anchorRef, visible, label }) => {
  const tipRef = useRef<HTMLSpanElement>(null);
  const [coords, setCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false,
  });

  React.useLayoutEffect(() => {
    if (!visible || !anchorRef.current) {
      setCoords((c) => (c.ready ? { ...c, ready: false } : c));
      return;
    }

    const rect = anchorRef.current.getBoundingClientRect();
    const tipWidth = tipRef.current?.offsetWidth ?? 160;
    const tipHeight = tipRef.current?.offsetHeight ?? 28;
    const pad = 10;

    // Clamp horizontally within viewport
    const idealLeft = rect.left + rect.width / 2 - tipWidth / 2;
    const left = Math.max(pad, Math.min(idealLeft, window.innerWidth - tipWidth - pad));

    // Place above trigger; flip below if too close to top of viewport
    const aboveTop = rect.top - tipHeight - 8;
    const top = aboveTop >= pad ? aboveTop : rect.bottom + 8;

    setCoords({ left, top, ready: true });
  }, [visible, anchorRef, label]);

  if (!visible) return null;

  return createPortal(
    <span
      ref={tipRef}
      style={{
        left: coords.left,
        top: coords.top,
        opacity: coords.ready ? 1 : 0,
      }}
      className="pointer-events-none fixed z-[100] whitespace-nowrap rounded-[8px] bg-[#0d211e] px-2.5 py-1 text-[11px] font-medium text-white transition-opacity duration-100"
    >
      {label}
    </span>,
    document.body
  );
};

interface DesignerBadgeProps {
  code: string;
  fullName?: string;
  size?: 'sm' | 'md';
}

export const DesignerBadge: React.FC<DesignerBadgeProps> = ({
  code,
  fullName,
  size = 'sm',
}) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);
  const displayTitle = fullName ? `${fullName} (${code})` : code;

  return (
    <span
      ref={ref}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="inline-flex items-center"
    >
      <span
        className={`inline-flex items-center justify-center rounded-full bg-[#055949] font-bold tracking-wide text-white transition-colors duration-150 ${
          hovered ? 'bg-[#1a9383]' : ''
        } ${size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'}`}
      >
        {code}
      </span>
      <PortalTooltip anchorRef={ref} visible={hovered} label={displayTitle} />
    </span>
  );
};

interface TooltipProps {
  label: string;
  children: React.ReactNode;
}

export const Tooltip: React.FC<TooltipProps> = ({ label, children }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState(false);

  return (
    <span
      ref={ref}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="inline-flex items-center"
    >
      {children}
      <PortalTooltip anchorRef={ref} visible={hovered} label={label} />
    </span>
  );
};

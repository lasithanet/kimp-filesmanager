import React from 'react';

interface FormatTheme {
  bg: string;
  text: string;
  sub: string;
  label: string;
  chipBg: string;
  chipText: string;
}

const FORMAT_THEMES: Record<string, FormatTheme> = {
  AI: {
    bg: '#331a08',
    text: '#ff9a00',
    sub: '#d48a2e',
    label: 'Illustrator',
    chipBg: '#fff1db',
    chipText: '#a85d00',
  },
  PSD: {
    bg: '#061d36',
    text: '#31a8ff',
    sub: '#72bff7',
    label: 'Photoshop',
    chipBg: '#e1f2ff',
    chipText: '#0a5e9e',
  },
  PRPROJ: {
    bg: '#1c0b38',
    text: '#c299ff',
    sub: '#9a74d6',
    label: 'Premiere Pro',
    chipBg: '#efe8ff',
    chipText: '#5e2ca5',
  },
  AEP: {
    bg: '#100c36',
    text: '#9999ff',
    sub: '#7f7fd4',
    label: 'After Effects',
    chipBg: '#eaeaff',
    chipText: '#3b37a6',
  },
  PDF: {
    bg: '#4d1014',
    text: '#ff6b6b',
    sub: '#e39696',
    label: 'PDF Document',
    chipBg: '#ffe6e6',
    chipText: '#b5232a',
  },
  FIG: {
    bg: '#152b26',
    text: '#26a69a',
    sub: '#80cbc4',
    label: 'Figma Design',
    chipBg: '#e2f2ef',
    chipText: '#055949',
  },
  JPG: {
    bg: '#1a9383',
    text: '#ffffff',
    sub: '#d7f3ef',
    label: 'JPEG Image',
    chipBg: '#e2f2ef',
    chipText: '#055949',
  },
  JPEG: {
    bg: '#1a9383',
    text: '#ffffff',
    sub: '#d7f3ef',
    label: 'JPEG Image',
    chipBg: '#e2f2ef',
    chipText: '#055949',
  },
  PNG: {
    bg: '#055949',
    text: '#ffffff',
    sub: '#a5dcd3',
    label: 'PNG Image',
    chipBg: '#dff0ed',
    chipText: '#055949',
  },
  WEBP: {
    bg: '#166f73',
    text: '#ffffff',
    sub: '#b6e2e4',
    label: 'WebP Image',
    chipBg: '#e1f2f3',
    chipText: '#0f5457',
  },
  GIF: {
    bg: '#266d5e',
    text: '#ffffff',
    sub: '#b8e0d8',
    label: 'Animated GIF',
    chipBg: '#e2f2ef',
    chipText: '#145246',
  },
  ZIP: {
    bg: '#2b2416',
    text: '#f5b942',
    sub: '#d9b56c',
    label: 'Packages',
    chipBg: '#fff3d6',
    chipText: '#946200',
  },
  SVG: {
    bg: '#262010',
    text: '#ffb13b',
    sub: '#d9a452',
    label: 'SVG Vector',
    chipBg: '#fff2db',
    chipText: '#9a5b00',
  },
  EPS: {
    bg: '#331a08',
    text: '#ff9a00',
    sub: '#d48a2e',
    label: 'EPS Vector',
    chipBg: '#fff1db',
    chipText: '#a85d00',
  },
  INDD: {
    bg: '#360a1e',
    text: '#ff3366',
    sub: '#e37b96',
    label: 'InDesign',
    chipBg: '#ffe6ee',
    chipText: '#b01843',
  },
  DOC: {
    bg: '#102a4d',
    text: '#4b9cff',
    sub: '#8abdf7',
    label: 'Word Document',
    chipBg: '#e4f0ff',
    chipText: '#1455a6',
  },
  DOCX: {
    bg: '#102a4d',
    text: '#4b9cff',
    sub: '#8abdf7',
    label: 'Word Document',
    chipBg: '#e4f0ff',
    chipText: '#1455a6',
  },
  XLS: {
    bg: '#0d3320',
    text: '#33c481',
    sub: '#7fd9ad',
    label: 'Excel Sheet',
    chipBg: '#e1f6ec',
    chipText: '#116e43',
  },
  XLSX: {
    bg: '#0d3320',
    text: '#33c481',
    sub: '#7fd9ad',
    label: 'Excel Sheet',
    chipBg: '#e1f6ec',
    chipText: '#116e43',
  },
  PPT: {
    bg: '#40180d',
    text: '#ff7043',
    sub: '#e69b83',
    label: 'PowerPoint',
    chipBg: '#ffe9e2',
    chipText: '#b83c16',
  },
  PPTX: {
    bg: '#40180d',
    text: '#ff7043',
    sub: '#e69b83',
    label: 'PowerPoint',
    chipBg: '#ffe9e2',
    chipText: '#b83c16',
  },
  PPS: {
    bg: '#40180d',
    text: '#ff7043',
    sub: '#e69b83',
    label: 'PowerPoint',
    chipBg: '#ffe9e2',
    chipText: '#b83c16',
  },
  PPSX: {
    bg: '#40180d',
    text: '#ff7043',
    sub: '#e69b83',
    label: 'PowerPoint',
    chipBg: '#ffe9e2',
    chipText: '#b83c16',
  },
  RTF: {
    bg: '#102a4d',
    text: '#4b9cff',
    sub: '#8abdf7',
    label: 'Rich Text',
    chipBg: '#e4f0ff',
    chipText: '#1455a6',
  },
};

const DEFAULT_THEME: FormatTheme = {
  bg: '#3f4b4a',
  text: '#ffffff',
  sub: '#c2cccb',
  label: 'Asset File',
  chipBg: '#e8eded',
  chipText: '#4c5f5c',
};

export function getFormatTheme(extUpper: string): FormatTheme {
  return FORMAT_THEMES[extUpper.toUpperCase()] ?? DEFAULT_THEME;
}

interface FormatTileProps {
  extensionUpper: string;
  compact?: boolean;
}

export const FormatTile: React.FC<FormatTileProps> = ({ extensionUpper, compact = false }) => {
  const displayExt = extensionUpper || 'FILE';
  const theme = getFormatTheme(displayExt);

  if (compact) {
    return (
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[8px] font-extrabold tracking-tight"
        style={{ backgroundColor: theme.bg, color: theme.text }}
      >
        <span className={displayExt.length > 4 ? 'text-[9px]' : 'text-[11px]'}>
          {displayExt}
        </span>
      </div>
    );
  }

  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 select-none"
      style={{ backgroundColor: theme.bg }}
    >
      <span
        className={`font-extrabold tracking-tight leading-none ${
          displayExt.length > 4 ? 'text-2xl' : 'text-3xl'
        }`}
        style={{ color: theme.text }}
      >
        .{displayExt.toLowerCase()}
      </span>
      <span
        className="text-[11px] font-semibold uppercase tracking-widest"
        style={{ color: theme.sub }}
      >
        {theme.label}
      </span>
    </div>
  );
};

interface FormatChipProps {
  extensionUpper: string;
}

export const FormatChip: React.FC<FormatChipProps> = ({ extensionUpper }) => {
  const theme = getFormatTheme(extensionUpper);
  return (
    <span
      className="inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-bold tracking-wide"
      style={{ backgroundColor: theme.chipBg, color: theme.chipText }}
    >
      {extensionUpper || 'FILE'}
    </span>
  );
};

import React, { useState } from 'react';
import {
  Check,
  Copy,
  Sparkles,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { FolderTemplate, ScannedFile } from '../shared/types';
import { isMockupFilename } from '../shared/parser';
import { Tooltip } from './Tooltip';

interface FolderActionsBarProps {
  directory: string;
  looseFiles: ScannedFile[];
  activeTemplate: FolderTemplate;
  showTemplateAction?: boolean;
  onNewFolder: (targetDir: string) => void;
  onCreateTemplateFolders: (targetDir: string) => void;
  onOrganizeByFileType: (targetDir: string) => void;
  onOpenInExplorer: (targetDir: string) => void;
  onCopyPath?: (targetDir: string) => void;
  onOpenDropHint?: () => void;
  newFolderLabel?: string;
}

export const FolderActionsBar: React.FC<FolderActionsBarProps> = ({
  directory,
  looseFiles,
  onOrganizeByFileType,
  onOpenInExplorer,
  onCopyPath,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyPath = () => {
    if (onCopyPath) {
      onCopyPath(directory);
    } else if (typeof window.kimp !== 'undefined') {
      void window.kimp.copyToClipboard(directory);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const extSummary = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of looseFiles) {
      const key = isMockupFilename(f.name)
        ? 'Mockups'
        : f.extensionUpper === 'ZIP'
        ? 'Packages'
        : f.extensionUpper;
      if (!key) continue;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([ext, count]) => `${ext} (${count})`)
      .join(', ');
  }, [looseFiles]);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {looseFiles.length > 0 && (
        <Tooltip label={`Sort into extension folders: ${extSummary}`}>
          <button
            type="button"
            onClick={() => onOrganizeByFileType(directory)}
            className="inline-flex h-9 items-center gap-2 rounded-[8px] bg-[#055949] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#1a9383]"
          >
            <Layers className="h-3.5 w-3.5 text-[#26a69a]" />
            <span>Organize by File Type</span>
            <span className="rounded-full bg-[#26a69a] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-white">
              {looseFiles.length}
            </span>
          </button>
        </Tooltip>
      )}

      <Tooltip label={copied ? 'Copied!' : 'Copy folder path'}>
        <button
          type="button"
          aria-label="Copy folder path"
          onClick={handleCopyPath}
          className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs font-bold transition-colors ${
            copied
              ? 'bg-[#1a9383] text-white'
              : 'bg-[#eef2f2] text-[#4c5f5c] hover:bg-[#e2eae9] hover:text-[#055949]'
          }`}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied!' : 'Copy Folder Path'}
        </button>
      </Tooltip>

      <Tooltip label="Open directory in OS Explorer">
        <button
          type="button"
          aria-label="Open directory in OS Explorer"
          onClick={() => onOpenInExplorer(directory)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#eef2f2] text-[#4c5f5c] transition-colors hover:bg-[#e2eae9] hover:text-[#055949]"
        >
          <ExternalLink className="h-4 w-4" />
        </button>
      </Tooltip>
    </div>
  );
};

interface DropOverlayProps {
  visible: boolean;
  title: string;
  subtitle: string;
}

export const DropOverlay: React.FC<DropOverlayProps> = ({ visible, title, subtitle }) => {
  if (!visible) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#055949]/35 p-8">
      <div className="flex max-w-md flex-col items-center rounded-[12px] bg-white px-10 py-8 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-[12px] bg-[#e2f2ef] text-[#1a9383]">
          <Sparkles className="h-7 w-7" />
        </div>
        <h3 className="text-lg font-extrabold text-[#055949]">{title}</h3>
        <p className="mt-1.5 text-sm text-[#4c5f5c]">{subtitle}</p>
      </div>
    </div>
  );
};

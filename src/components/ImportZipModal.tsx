import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  FileArchive,
  FolderKanban,
  FolderPlus,
  Loader2,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from './HugeIcons';
import {
  CreateProjectPreviewResult,
  ExtractZipRequest,
  ZipAnalysisResult,
  ZipConflictAction,
  ZipProjectMode,
} from '../shared/types';
import { CANVA_DESIGNS_CLIENT, formatDateToday, sanitizeFolderName } from '../shared/parser';
import { CalendarPopover } from './CalendarPopover';
import { CanvaIcon } from './CanvaIcon';

interface ImportZipModalProps {
  open: boolean;
  zipPath: string | null;
  rootDir: string;
  existingClients: string[];
  workspaceFiles: Array<{ name: string; fullPath: string; relativePath: string }>;
  onClose: () => void;
  onImport: (
    request: ExtractZipRequest & { originalCanvaLink?: string; backupCanvaLink?: string }
  ) => Promise<void>;
}

export const ImportZipModal: React.FC<ImportZipModalProps> = ({
  open,
  zipPath,
  rootDir,
  existingClients,
  workspaceFiles,
  onClose,
  onImport,
}) => {
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<ZipAnalysisResult | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);

  // Default selected option MUST be 'auto' (Auto Detect)
  const [mode, setMode] = useState<ZipProjectMode>('auto');
  const [clientName, setClientName] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [dateStr, setDateStr] = useState(() => formatDateToday());
  const [showFilesList, setShowFilesList] = useState(false);
  const [showDuplicatesList, setShowDuplicatesList] = useState(true);
  const [conflictAction, setConflictAction] = useState<ZipConflictAction>('keep_both');
  const [originalCanvaLink, setOriginalCanvaLink] = useState('');
  const [backupCanvaLink, setBackupCanvaLink] = useState('');

  const [preview, setPreview] = useState<CreateProjectPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const clientComboRef = useRef<HTMLDivElement>(null);

  // Analyze ZIP whenever modal opens with a zipPath
  useEffect(() => {
    if (!open || !zipPath || typeof window.kimp === 'undefined') return;
    let cancelled = false;

    setAnalyzing(true);
    setAnalysis(null);
    setAnalyzeError(null);
    setSubmitError(null);
    setMode('auto');
    setConflictAction('keep_both');
    setOriginalCanvaLink('');
    setBackupCanvaLink('');
    setShowFilesList(false);
    setSubmitting(false);

    void window.kimp
      .analyzeZipFile(zipPath, existingClients)
      .then((res) => {
        if (cancelled) return;
        setAnalysis(res);
        setClientName(res.detectedClientName);
        setProjectName(res.detectedProjectName);
        setDateStr(res.detectedDateStr || formatDateToday());
      })
      .catch((err) => {
        if (cancelled) return;
        setAnalyzeError(err instanceof Error ? err.message : 'Failed to read ZIP archive.');
      })
      .finally(() => {
        if (!cancelled) setAnalyzing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, zipPath, existingClients]);

  // Escape to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (clientDropdownOpen) {
          setClientDropdownOpen(false);
        } else if (!submitting) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, clientDropdownOpen, submitting, onClose]);

  // Close client dropdown on outside click
  useEffect(() => {
    if (!clientDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (clientComboRef.current && !clientComboRef.current.contains(e.target as Node)) {
        setClientDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [clientDropdownOpen]);

  // Live preview of resolved [Year]/[Month]/[Date]/[Client]/[Project] hierarchy
  useEffect(() => {
    if (!open || !rootDir || !analysis || typeof window.kimp === 'undefined') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.kimp
        .previewCreateProject({
          rootDir,
          clientName,
          projectName,
          dateStr,
        })
        .then((res) => {
          if (!cancelled) setPreview(res);
        })
        .catch(() => {
          if (!cancelled) setPreview(null);
        });
    }, 80);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, rootDir, analysis, clientName, projectName, dateStr]);

  const filteredClients = useMemo(() => {
    const q = clientName.trim().toLowerCase();
    if (!q) return existingClients;
    return existingClients.filter((c) => c.toLowerCase().includes(q));
  }, [existingClients, clientName]);

  const matchedClientExact = useMemo(() => {
    const key = clientName.trim().toLowerCase().replace(/[\s_-]+/g, '');
    if (!key) return null;
    return (
      existingClients.find((c) => c.trim().toLowerCase().replace(/[\s_-]+/g, '') === key) ?? null
    );
  }, [existingClients, clientName]);

  const duplicateMatches = useMemo(() => {
    if (!analysis?.fileNames?.length || workspaceFiles.length === 0) return [];
    const byLowerName = new Map<string, Array<{ fullPath: string; relativePath: string }>>();
    for (const wf of workspaceFiles) {
      const key = wf.name.toLowerCase();
      const list = byLowerName.get(key) ?? [];
      list.push({ fullPath: wf.fullPath, relativePath: wf.relativePath });
      byLowerName.set(key, list);
    }

    const matches: Array<{ fileName: string; locations: string[] }> = [];
    const seenZipNames = new Set<string>();
    for (const name of analysis.fileNames) {
      const key = name.toLowerCase();
      if (seenZipNames.has(key)) continue;
      const found = byLowerName.get(key);
      if (found && found.length > 0) {
        seenZipNames.add(key);
        matches.push({
          fileName: name,
          locations: found.map((f) => f.relativePath || f.fullPath),
        });
      }
    }
    return matches;
  }, [analysis, workspaceFiles]);

  if (!open) return null;

  const effectiveIsCanva =
    mode === 'canva' || (mode === 'auto' && analysis?.detectedType === 'canva');

  const cleanClient = sanitizeFolderName(clientName);
  const cleanProject = sanitizeFolderName(projectName);

  const handleModeChange = (nextMode: ZipProjectMode) => {
    setMode(nextMode);
    if (nextMode === 'canva' && !clientName.trim()) {
      setClientName(CANVA_DESIGNS_CLIENT);
    } else if (
      nextMode === 'general' &&
      clientName.trim().toLowerCase() === CANVA_DESIGNS_CLIENT.toLowerCase() &&
      !analysis?.matchedExistingClient
    ) {
      setClientName('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zipPath || !analysis) return;

    if (!cleanClient) {
      setSubmitError('Please select an existing client or enter a new client name.');
      return;
    }
    if (!cleanProject) {
      setSubmitError('Please enter a valid project name.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await onImport({
        zipPath,
        rootDir,
        clientName: matchedClientExact ?? cleanClient,
        projectName: cleanProject,
        dateStr,
        isCanva: effectiveIsCanva,
        conflictAction: duplicateMatches.length > 0 ? conflictAction : 'keep_both',
        originalCanvaLink: originalCanvaLink.trim() || undefined,
        backupCanvaLink: backupCanvaLink.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to extract ZIP archive.');
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062e26]/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-[600px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_60px_rgba(5,89,73,0.18)] ring-1 ring-[#d5e3e0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e5efec] bg-[#f8fbfa] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#e2f2ef] text-[#055949]">
              <FileArchive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#055949]">Import ZIP Archive</h2>
              <p className="max-w-[400px] truncate text-xs font-medium text-[#5c726f]">
                {analysis?.zipName ?? (zipPath ? zipPath.split(/[\\/]/).pop() : 'Analyzing archive…')}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#5c726f] transition-colors hover:bg-[#e5efec] hover:text-[#055949] disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {analyzing ? (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <Loader2 className="h-8 w-8 animate-spin text-[#1a9383]" />
                <div>
                  <p className="text-sm font-bold text-[#055949]">Analyzing ZIP contents…</p>
                  <p className="mt-0.5 text-xs text-[#5c726f]">
                    Scanning filenames, folder structure, and client matches
                  </p>
                </div>
              </div>
            ) : analyzeError ? (
              <div className="rounded-[12px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <p className="font-bold">Could not read ZIP file</p>
                <p className="mt-1 text-xs">{analyzeError}</p>
              </div>
            ) : analysis ? (
              <>
                {/* Archive Summary Strip */}
                <div className="rounded-[12px] border border-[#dcebe8] bg-[#f4faf8] px-4 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#055949]">
                      <span>
                        {analysis.totalFiles} {analysis.totalFiles === 1 ? 'file' : 'files'} inside
                      </span>
                      {analysis.extensions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {analysis.extensions.slice(0, 6).map((ext) => (
                            <span
                              key={ext}
                              className="rounded-[5px] bg-white px-1.5 py-0.5 text-[10px] font-extrabold text-[#1a9383] ring-1 ring-[#d3e7e3]"
                            >
                              {ext}
                            </span>
                          ))}
                          {analysis.extensions.length > 6 && (
                            <span className="text-[10px] font-semibold text-[#5c726f]">
                              +{analysis.extensions.length - 6}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {analysis.sampleFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowFilesList((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1a9383] hover:text-[#055949]"
                      >
                        {showFilesList ? 'Hide files' : 'Preview files'}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showFilesList ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  {showFilesList && (
                    <ul className="mt-2.5 max-h-28 space-y-1 overflow-y-auto border-t border-[#dcebe8] pt-2 text-[11px] text-[#3f5955]">
                      {analysis.sampleFiles.map((f, idx) => (
                        <li key={idx} className="truncate font-mono">
                          {f}
                        </li>
                      ))}
                      {analysis.totalFiles > analysis.sampleFiles.length && (
                        <li className="text-[#6b827e]">
                          …and {analysis.totalFiles - analysis.sampleFiles.length} more file(s)
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                {/* Duplicate / Already Existing Files Warning */}
                {duplicateMatches.length > 0 && (
                  <div className="rounded-[12px] border border-amber-200 bg-amber-50/90 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                        <span>
                          {duplicateMatches.length}{' '}
                          {duplicateMatches.length === 1 ? 'file' : 'files'} already exist in
                          workspace
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowDuplicatesList((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 hover:text-amber-900"
                      >
                        {showDuplicatesList ? 'Hide' : 'Show'}
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showDuplicatesList ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    </div>
                    {showDuplicatesList && (
                      <ul className="mt-2 max-h-28 space-y-1.5 overflow-y-auto border-t border-amber-200/80 pt-2 text-[11px]">
                        {duplicateMatches.map((m) => (
                          <li key={m.fileName} className="text-amber-900">
                            <div className="truncate font-semibold">{m.fileName}</div>
                            {m.locations.map((loc, i) => (
                              <div
                                key={i}
                                className="truncate font-mono text-[10px] text-amber-700"
                                title={loc}
                              >
                                → {loc}
                              </div>
                            ))}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Conflict Resolution Options */}
                    <div className="mt-2.5 border-t border-amber-200/80 pt-2.5">
                      <p className="mb-1.5 text-[11px] font-bold text-amber-900">
                        If file exists at destination:
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { id: 'overwrite', label: 'Overwrite' },
                            { id: 'bump', label: 'Update Version / Date' },
                            { id: 'keep_both', label: 'Keep Both' },
                          ] as const
                        ).map((opt) => {
                          const active = conflictAction === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setConflictAction(opt.id)}
                              className={`rounded-[8px] border px-2 py-1.5 text-[11px] font-bold transition-colors ${
                                active
                                  ? 'border-amber-600 bg-amber-600 text-white'
                                  : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100/70'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* 3-Option Project Type Selector */}
                <div className="border-t border-[#cfe0dd] pt-4">
                  <label className="mb-2 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                    Project Type
                  </label>
                  <div className="grid grid-cols-3 gap-2.5">
                    {/* Option 1: Auto Detect (Default) */}
                    <button
                      type="button"
                      onClick={() => handleModeChange('auto')}
                      className={`flex flex-col items-start rounded-[12px] border p-3 text-left transition-all ${
                        mode === 'auto'
                          ? 'border-[#1a9383] bg-[#eaf7f4] ring-2 ring-[#1a9383]/20'
                          : 'border-[#dce6e4] bg-white hover:border-[#b7d3ce]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#1a9383]/15 text-[#055949]">
                          <Sparkles className="h-4 w-4" />
                        </span>
                        {mode === 'auto' && (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#1a9383] text-white">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <span className="mt-2 text-xs font-extrabold text-[#055949]">Auto Detect</span>
                      <span className="mt-0.5 text-[11px] font-medium text-[#5c726f]">
                        Detected:{' '}
                        <strong className="text-[#055949]">
                          {analysis.detectedType === 'canva' ? 'Canva' : 'General'}
                        </strong>
                      </span>
                    </button>

                    {/* Option 2: General Project */}
                    <button
                      type="button"
                      onClick={() => handleModeChange('general')}
                      className={`flex flex-col items-start rounded-[12px] border p-3 text-left transition-all ${
                        mode === 'general'
                          ? 'border-[#1a9383] bg-[#eaf7f4] ring-2 ring-[#1a9383]/20'
                          : 'border-[#dce6e4] bg-white hover:border-[#b7d3ce]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949]">
                          <FolderKanban className="h-4 w-4" />
                        </span>
                        {mode === 'general' && (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#1a9383] text-white">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <span className="mt-2 text-xs font-extrabold text-[#055949]">
                        General Project
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium text-[#5c726f]">
                        Match or create client
                      </span>
                    </button>

                    {/* Option 3: Canva Project */}
                    <button
                      type="button"
                      onClick={() => handleModeChange('canva')}
                      className={`flex flex-col items-start rounded-[12px] border p-3 text-left transition-all ${
                        mode === 'canva'
                          ? 'border-[#7d2ae8] bg-[#f5efff] ring-2 ring-[#7d2ae8]/20'
                          : 'border-[#dce6e4] bg-white hover:border-[#c9b4ec]'
                      }`}
                    >
                      <div className="flex w-full items-center justify-between">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] bg-[#f0e6ff]">
                          <CanvaIcon className="h-4 w-4" />
                        </span>
                        {mode === 'canva' && (
                          <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#7d2ae8] text-white">
                            <Check className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                      <span className="mt-2 text-xs font-extrabold text-[#055949]">
                        Canva Project
                      </span>
                      <span className="mt-0.5 text-[11px] font-medium text-[#5c726f]">
                        Apply Canva label
                      </span>
                    </button>
                  </div>

                  {mode === 'auto' && analysis.detectionReasons.length > 0 && (
                    <p className="mt-2 text-[11px] font-medium text-[#5c726f]">
                      Auto Detect: {analysis.detectionReasons.join(' • ')}
                    </p>
                  )}
                </div>

                {/* Client & Project Fields */}
                <div className="grid grid-cols-1 gap-4 border-t border-[#cfe0dd] pt-4 sm:grid-cols-2">
                  {/* Client Combobox */}
                  <div ref={clientComboRef} className="relative">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                        Client Name
                      </label>
                      {cleanClient &&
                        (matchedClientExact ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#e2f2ef] px-2 py-0.5 text-[10px] font-bold text-[#055949]">
                            <UserCheck className="h-3 w-3" />
                            Existing client
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 ring-1 ring-amber-200">
                            <UserPlus className="h-3 w-3" />
                            New client
                          </span>
                        ))}
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        value={clientName}
                        onChange={(e) => {
                          setClientName(e.target.value);
                          setClientDropdownOpen(true);
                          setSubmitError(null);
                        }}
                        onFocus={() => setClientDropdownOpen(true)}
                        placeholder="Select or type new client…"
                        className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2.5 pr-8 text-sm font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setClientDropdownOpen((v) => !v)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-[#6b827e] hover:text-[#055949]"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </button>
                    </div>

                    {clientDropdownOpen && (
                      <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-[10px] border border-[#cfe0dd] bg-white py-1 shadow-lg">
                        {filteredClients.length > 0 ? (
                          filteredClients.map((client) => {
                            const selected =
                              client.toLowerCase() === clientName.trim().toLowerCase();
                            return (
                              <button
                                key={client}
                                type="button"
                                onClick={() => {
                                  setClientName(client);
                                  setClientDropdownOpen(false);
                                }}
                                className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs font-semibold transition-colors ${
                                  selected
                                    ? 'bg-[#e2f2ef] text-[#055949]'
                                    : 'text-[#314a46] hover:bg-[#f2f8f7]'
                                }`}
                              >
                                <span className="truncate">{client}</span>
                                {selected && <Check className="h-3.5 w-3.5 text-[#1a9383]" />}
                              </button>
                            );
                          })
                        ) : (
                          <div className="px-3 py-2 text-xs text-[#5c726f]">
                            {cleanClient
                              ? `Will create new client "${cleanClient}"`
                              : 'Type a new client name to create one'}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Project Name */}
                  <div>
                    <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                      Project Name
                    </label>
                    <input
                      type="text"
                      value={projectName}
                      onChange={(e) => {
                        setProjectName(e.target.value);
                        setSubmitError(null);
                      }}
                      placeholder="e.g. Summer Campaign"
                      className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2.5 text-sm font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                    />
                  </div>
                </div>

                {/* Date Picker */}
                <div className="max-w-[220px]">
                  <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                    Project Date
                  </label>
                  <CalendarPopover value={dateStr} availableDates={[]} onChange={setDateStr} />
                </div>

                {/* Optional Canva Links when Canva Project is selected/detected */}
                {effectiveIsCanva && (
                  <div className="grid grid-cols-1 gap-3 border-t border-[#cfe0dd] pt-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                        Original Canva Link{' '}
                        <span className="font-semibold normal-case text-[#7a908d]">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={originalCanvaLink}
                        onChange={(e) => setOriginalCanvaLink(e.target.value)}
                        placeholder="https://www.canva.com/design/..."
                        className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#7d2ae8]/25"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                        Backup Canva Link{' '}
                        <span className="font-semibold normal-case text-[#7a908d]">(Optional)</span>
                      </label>
                      <input
                        type="url"
                        value={backupCanvaLink}
                        onChange={(e) => setBackupCanvaLink(e.target.value)}
                        placeholder="https://www.canva.com/design/..."
                        className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#7d2ae8]/25"
                      />
                    </div>
                  </div>
                )}

                {/* Destination Folder Preview */}
                {preview && (
                  <div className="border-t border-[#cfe0dd] pt-4">
                    <div className="rounded-[12px] border border-[#dcebe8] bg-[#f8fbfa] px-4 py-3">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4c6662]">
                        Extraction Destination
                      </span>
                      {effectiveIsCanva && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#f0e6ff] px-2 py-0.5 text-[10px] font-extrabold text-[#7d2ae8]">
                          <CanvaIcon className="h-3 w-3" />
                          Canva Label
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      {preview.levels.map((lvl, idx) => (
                        <React.Fragment key={`${lvl.level}-${idx}`}>
                          {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#9eb2af]" />}
                          <span
                            className={`inline-flex items-center gap-1 rounded-[6px] px-2 py-0.5 font-semibold ${
                              lvl.reused
                                ? 'bg-[#e2f2ef] text-[#055949]'
                                : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200/80'
                            }`}
                          >
                            {lvl.name}
                            <span className="text-[9px] font-bold uppercase opacity-70">
                              {lvl.reused ? 'reuse' : 'new'}
                            </span>
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                  </div>
                )}

                {submitError && (
                  <div className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {submitError}
                  </div>
                )}
              </>
            ) : null}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-[#e5efec] bg-[#f8fbfa] px-6 py-3.5">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="rounded-[10px] px-4 py-2 text-xs font-bold text-[#4c6662] transition-colors hover:bg-[#e5efec] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={analyzing || !analysis || submitting}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#055949] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#076e5a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Extracting…
                </>
              ) : (
                <>
                  <FolderPlus className="h-3.5 w-3.5" />
                  Extract &amp; Import
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

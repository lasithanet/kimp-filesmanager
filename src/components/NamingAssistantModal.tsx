import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, X, ArrowRight, RefreshCw } from 'lucide-react';
import {
  RenameFileItemRequest,
  WorkspaceHierarchy,
} from '../shared/types';
import {
  buildCreativeFilename,
  extractExtension,
  formatDateToday,
  parseCreativeFilename,
  parseDateString,
  suggestNextVersionRevision,
} from '../shared/parser';

export interface NamingAssistantPayload {
  sourcePaths: string[];
  targetDir: string;
  defaultClientName?: string;
  defaultProjectName?: string;
  isExternalDrop: boolean;
}

interface NamingAssistantModalProps {
  payload: NamingAssistantPayload | null;
  hierarchy: WorkspaceHierarchy | null;
  designerMappings: Record<string, string>;
  onClose: () => void;
  onApply: (items: RenameFileItemRequest[]) => Promise<void>;
}

function getBaseName(p: string): string {
  return p.split(/[\\/]/).filter(Boolean).pop() ?? p;
}

export const NamingAssistantModal: React.FC<NamingAssistantModalProps> = ({
  payload,
  hierarchy,
  designerMappings,
  onClose,
  onApply,
}) => {
  const defaultDesigner = useMemo(() => {
    const keys = Object.keys(designerMappings);
    if (keys.includes('LM')) return 'LM';
    if (keys.length > 0) return keys[0];
    return hierarchy?.allDesigners[0] ?? 'LM';
  }, [designerMappings, hierarchy]);

  const [clientName, setClientName] = useState('');
  const [projectName, setProjectName] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [designerCode, setDesignerCode] = useState(defaultDesigner);
  const [dateStr, setDateStr] = useState(formatDateToday());
  const [version, setVersion] = useState<number | null>(1);
  const [revision, setRevision] = useState<number | null>(1);
  const [additionalText, setAdditionalText] = useState('');
  const [transferMode, setTransferMode] = useState<'rename' | 'move' | 'copy'>('rename');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize form whenever payload opens
  useEffect(() => {
    if (!payload) return;
    setError(null);
    setSubmitting(false);

    const firstBase = payload.sourcePaths[0] ? getBaseName(payload.sourcePaths[0]) : '';
    const existingParsed = parseCreativeFilename(firstBase);

    const initialClient =
      payload.defaultClientName ||
      existingParsed?.clientName ||
      hierarchy?.clients[0]?.name ||
      '';

    const initialProject =
      payload.defaultProjectName ||
      existingParsed?.projectName ||
      '';

    // Compute smart version/revision & dimensions suggestion if this client + project exists
    const matchedClient = hierarchy?.clients.find(
      (c) => c.name.toLowerCase() === initialClient.toLowerCase()
    );
    const matchedProject = matchedClient?.projects.find(
      (p) => p.name.toLowerCase() === initialProject.toLowerCase()
    );

    const normalizedTargetDir = payload.targetDir.replace(/[\\/]+$/, '').toLowerCase();
    const folderDim = matchedProject?.allFiles.find(
      (f) =>
        f.parentDir.replace(/[\\/]+$/, '').toLowerCase() === normalizedTargetDir &&
        Boolean(f.parsed?.dimensions)
    )?.parsed?.dimensions;
    const detectedDimensions =
      existingParsed?.dimensions ||
      folderDim ||
      matchedProject?.dimensionsList[0] ||
      '';

    setClientName(initialClient);
    setProjectName(initialProject);
    setDimensions(detectedDimensions);
    setDesignerCode(existingParsed?.designerCode || defaultDesigner);
    setDateStr(formatDateToday());
    setAdditionalText('');
    setTransferMode(payload.isExternalDrop ? 'copy' : 'rename');

    if (matchedProject && matchedProject.allFiles.length > 0) {
      const hasAnyVersioned = matchedProject.allFiles.some(
        (f) => f.parsed && f.parsed.version !== null
      );
      if (existingParsed && existingParsed.version === null && !hasAnyVersioned) {
        setVersion(null);
        setRevision(existingParsed.revision ?? null);
      } else {
        const suggestion = suggestNextVersionRevision(
          matchedProject.allFiles.map((f) => ({
            version: f.parsed!.version,
            revision: f.parsed!.revision,
          }))
        );
        setVersion(suggestion.version);
        setRevision(suggestion.revision);
      }
    } else if (existingParsed) {
      setVersion(existingParsed.version);
      setRevision(existingParsed.revision);
    } else {
      setVersion(1);
      setRevision(1);
    }
  }, [payload, hierarchy, defaultDesigner]);

  // Suggestions for project lookup
  const existingProjectsForClient = useMemo(() => {
    const matched = hierarchy?.clients.find(
      (c) => c.name.toLowerCase() === clientName.trim().toLowerCase()
    );
    return matched?.projects ?? [];
  }, [hierarchy, clientName]);

  const suggestedFromProject = useMemo(() => {
    const matched = existingProjectsForClient.find(
      (p) => p.name.toLowerCase() === projectName.trim().toLowerCase()
    );
    if (!matched || matched.allFiles.length === 0) return null;
    return suggestNextVersionRevision(
      matched.allFiles.map((f) => ({
        version: f.parsed!.version,
        revision: f.parsed!.revision,
      }))
    );
  }, [existingProjectsForClient, projectName]);

  // Build preview rows (handling duplicate extensions cleanly in multi-file batches)
  const previewRows = useMemo(() => {
    if (!payload) return [];
    const extCounters = new Map<string, number>();

    return payload.sourcePaths.map((srcPath) => {
      const origName = getBaseName(srcPath);
      const ext = extractExtension(origName);
      const countForExt = extCounters.get(ext) ?? 0;
      extCounters.set(ext, countForExt + 1);

      const itemRevision =
        revision !== null
          ? revision + countForExt
          : countForExt > 0
            ? countForExt
            : null;
      const newName = ext
        ? buildCreativeFilename({
            clientName: clientName || 'Client',
            projectName: projectName || 'Project',
            dimensions: dimensions.trim() || null,
            designerCode: designerCode || 'LM',
            dateStr,
            version,
            revision: itemRevision,
            additionalText: additionalText.trim() || null,
            extension: ext,
          })
        : origName;

      return {
        sourcePath: srcPath,
        originalName: origName,
        extension: ext,
        newName,
        version,
        revision: itemRevision,
      };
    });
  }, [payload, clientName, projectName, dimensions, designerCode, dateStr, version, revision, additionalText]);

  useEffect(() => {
    if (!payload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onClose]);

  if (!payload) return null;

  const isDateValid = parseDateString(dateStr) !== null;
  const cleanDesigner = designerCode.replace(/[^A-Za-z]/g, '').toUpperCase();
  const isDesignerValid = cleanDesigner.length >= 2 && cleanDesigner.length <= 4;
  const canSubmit =
    clientName.trim().length > 0 &&
    projectName.trim().length > 0 &&
    isDesignerValid &&
    isDateValid &&
    previewRows.every((r) => r.extension.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      setError('Please complete all required fields (Client, Project, 2-4 letter Designer code, and valid DD-Mmm-YYYY date).');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const requests: RenameFileItemRequest[] = previewRows.map((row) => ({
        sourcePath: row.sourcePath,
        targetDir: payload.targetDir,
        clientName: clientName.trim(),
        projectName: projectName.trim(),
        dimensions: dimensions.trim() || null,
        designerCode: cleanDesigner,
        dateStr: parseDateString(dateStr)!.normalized,
        version: row.version,
        revision: row.revision,
        additionalText: additionalText.trim() || null,
        mode: transferMode,
      }));
      await onApply(requests);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rename failed.');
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
        className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[12px] bg-white"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 bg-[#f4f6f6] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#1a9383] text-white">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">
                Smart Naming Assistant
              </h2>
              <p className="text-xs text-[#5d6b69]">
                Format {payload.sourcePaths.length}{' '}
                {payload.sourcePaths.length === 1 ? 'file' : 'files'} to the Kimp creative asset
                standard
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Client + Project */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Client Name (no hyphens)
              </label>
              <input
                type="text"
                value={clientName}
                readOnly
                disabled
                placeholder="e.g., PrintsAndVinyl"
                className="h-10 w-full cursor-not-allowed rounded-[8px] bg-[#e8eded] px-3 text-sm font-semibold text-[#5d6b69] placeholder-[#7f8c8a]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Project Name
              </label>
              <input
                type="text"
                value={projectName}
                readOnly
                disabled
                placeholder="e.g., Talkin' Tacos Dispensers"
                className="h-10 w-full cursor-not-allowed rounded-[8px] bg-[#e8eded] px-3 text-sm font-semibold text-[#5d6b69] placeholder-[#7f8c8a]"
              />
            </div>
          </div>

          {/* Designer + Dimensions + Date + Version + Revision */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Dimensions
              </label>
              <input
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                placeholder="1080x1350px"
                className="h-10 w-full rounded-[8px] bg-[#e8eded] px-3 text-xs font-bold text-[#0d211e] placeholder-[#7f8c8a] focus:bg-[#edf7f5]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Designer (2–4)
              </label>
              <input
                type="text"
                maxLength={4}
                value={designerCode}
                readOnly
                disabled
                placeholder="LM"
                className="h-10 w-full cursor-not-allowed rounded-[8px] bg-[#e8eded] px-3 text-sm font-extrabold uppercase text-[#5d6b69]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Date
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  placeholder="03-Dec-2026"
                  className={`h-10 w-full rounded-[8px] px-3 text-sm font-semibold tabular-nums focus:bg-[#edf7f5] ${
                    isDateValid
                      ? 'bg-[#e8eded] text-[#0d211e]'
                      : 'bg-[#ffe6e6] text-[#9e1d23]'
                  }`}
                />
              </div>
              <button
                type="button"
                onClick={() => setDateStr(formatDateToday())}
                className="mt-1.5 text-[11px] font-bold text-[#1a9383] hover:text-[#055949]"
              >
                Use today
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Version
              </label>
              <input
                type="number"
                min={1}
                placeholder="None"
                value={version ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    setVersion(null);
                    return;
                  }
                  const parsed = Number.parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    setVersion(parsed);
                  }
                }}
                className="h-10 w-full rounded-[8px] bg-[#e8eded] px-3 text-sm font-extrabold tabular-nums text-[#055949] placeholder:font-semibold placeholder:text-[#a4a7aa] focus:bg-[#edf7f5]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                Revision
              </label>
              <input
                type="number"
                min={1}
                placeholder="None"
                value={revision ?? ''}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (raw === '') {
                    setRevision(null);
                    return;
                  }
                  const parsed = Number.parseInt(raw, 10);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    setRevision(parsed);
                  }
                }}
                className="h-10 w-full rounded-[8px] bg-[#e8eded] px-3 text-sm font-extrabold tabular-nums text-[#055949] placeholder:font-semibold placeholder:text-[#a4a7aa] focus:bg-[#edf7f5]"
              />
            </div>
          </div>

          {/* Optional Additional Trailing Text */}
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
              Additional Text at End (Optional)
            </label>
            <input
              type="text"
              value={additionalText}
              onChange={(e) => setAdditionalText(e.target.value)}
              placeholder="e.g., Mockup, Preview, PrintReady, 01"
              className="h-10 w-full rounded-[8px] bg-[#e8eded] px-3.5 text-sm font-semibold text-[#0d211e] placeholder-[#7f8c8a] focus:bg-[#edf7f5]"
            />
          </div>

          {/* Smart Suggestion Strip */}
          {suggestedFromProject && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#e2f2ef] px-3.5 py-2.5">
              <span className="text-xs font-semibold text-[#055949]">
                Existing project detected — suggested next slot:{' '}
                <strong className="tabular-nums">
                  V{suggestedFromProject.version} • R{suggestedFromProject.revision}
                </strong>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setVersion(suggestedFromProject.version);
                    setRevision(suggestedFromProject.revision);
                  }}
                  className="inline-flex items-center gap-1 rounded-[6px] bg-[#1a9383] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#26a69a]"
                >
                  <RefreshCw className="h-3 w-3" />
                  Use V{suggestedFromProject.version}-R{suggestedFromProject.revision}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVersion(suggestedFromProject.version + 1);
                    setRevision(1);
                  }}
                  className="rounded-[6px] bg-[#055949] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#1a9383]"
                >
                  New V{suggestedFromProject.version + 1}-R1
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setVersion(null);
                    setRevision(null);
                  }}
                  className="rounded-[6px] bg-[#e8eded] px-2.5 py-1 text-[11px] font-bold text-[#4c5f5c] hover:bg-[#dce5e4] hover:text-[#055949]"
                >
                  No V/R
                </button>
              </div>
            </div>
          )}

          {/* External Drop Transfer Mode */}
          {payload.isExternalDrop && (
            <div className="flex items-center justify-between gap-3 rounded-[8px] bg-[#f4f6f6] px-4 py-3">
              <div>
                <p className="text-xs font-bold text-[#0d211e]">Import Mode</p>
                <p className="text-[11px] text-[#5d6b69]">
                  Choose whether to copy or move dropped files into this workspace folder.
                </p>
              </div>
              <div className="inline-flex rounded-[8px] bg-[#e8eded] p-1">
                <button
                  type="button"
                  onClick={() => setTransferMode('copy')}
                  className={`rounded-[6px] px-3 py-1 text-xs font-bold transition-colors ${
                    transferMode === 'copy'
                      ? 'bg-[#1a9383] text-white'
                      : 'text-[#4c5f5c] hover:text-[#055949]'
                  }`}
                >
                  Copy &amp; Rename
                </button>
                <button
                  type="button"
                  onClick={() => setTransferMode('move')}
                  className={`rounded-[6px] px-3 py-1 text-xs font-bold transition-colors ${
                    transferMode === 'move'
                      ? 'bg-[#1a9383] text-white'
                      : 'text-[#4c5f5c] hover:text-[#055949]'
                  }`}
                >
                  Move &amp; Rename
                </button>
              </div>
            </div>
          )}

          {/* Live Output Preview */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
              Output Preview ({previewRows.length})
            </p>
            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-[12px] bg-[#f4f6f6] p-3">
              {previewRows.map((row) => (
                <div
                  key={row.sourcePath}
                  className="flex flex-col gap-1 rounded-[8px] bg-white px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <span
                    className="max-w-[200px] truncate font-medium text-[#5d6b69]"
                    title={row.originalName}
                  >
                    {row.originalName}
                  </span>
                  <ArrowRight className="hidden h-3.5 w-3.5 shrink-0 text-[#1a9383] sm:block" />
                  <span
                    className="min-w-0 flex-1 truncate font-bold text-[#055949] sm:text-right"
                    title={row.newName}
                  >
                    {row.newName}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-[8px] bg-[#ffe6e6] px-3.5 py-2.5 text-xs font-semibold text-[#9e1d23]">
              {error}
            </div>
          )}

          {/* Footer Buttons */}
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
              disabled={submitting || !canSubmit}
              className="h-10 rounded-[8px] bg-[#1a9383] px-5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] disabled:bg-[#a4a7aa]"
            >
              {submitting
                ? 'Applying…'
                : transferMode === 'copy'
                  ? `Copy & Rename (${previewRows.length})`
                  : transferMode === 'move'
                    ? `Move & Rename (${previewRows.length})`
                    : `Rename ${previewRows.length === 1 ? 'File' : `${previewRows.length} Files`}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

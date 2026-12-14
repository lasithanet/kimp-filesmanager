import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  FolderPlus,
  Loader2,
  Plus,
  Sparkles,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from './HugeIcons';
import {
  CreateProjectPreviewResult,
  FolderTemplate,
  UploadFilesRequest,
  WorkspaceHierarchy,
  ZipConflictAction,
} from '../shared/types';
import {
  buildCreativeFilename,
  extractExtension,
  formatDateToday,
  sanitizeFolderName,
} from '../shared/parser';
import { AnalyzedUploadBatch } from '../utils/uploadAnalyzer';
import { CalendarPopover } from './CalendarPopover';
import { CanvaIcon } from './CanvaIcon';

interface GlobalFileUploadModalProps {
  open: boolean;
  batch: AnalyzedUploadBatch | null;
  hierarchy: WorkspaceHierarchy;
  activeTemplate: FolderTemplate;
  defaultClientName?: string;
  defaultProjectName?: string;
  defaultSubfolder?: string;
  onClose: () => void;
  onUpload: (request: UploadFilesRequest) => Promise<void>;
}

function normKey(v: string): string {
  return v.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export const GlobalFileUploadModal: React.FC<GlobalFileUploadModalProps> = ({
  open,
  batch,
  hierarchy,
  activeTemplate,
  defaultClientName,
  defaultProjectName,
  defaultSubfolder,
  onClose,
  onUpload,
}) => {
  const [clientName, setClientName] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);

  // Project selection: either pick an existing project or create a new one
  const [projectMode, setProjectMode] = useState<'existing' | 'new'>('existing');
  const [selectedExistingProjectId, setSelectedExistingProjectId] = useState('');
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [dateStr, setDateStr] = useState(() => formatDateToday());
  const [isCanva, setIsCanva] = useState(false);

  // Optional standard naming for unstructured files
  const [applyStandardNaming, setApplyStandardNaming] = useState(false);
  const [designerCode, setDesignerCode] = useState(() => hierarchy.allDesigners[0] || 'LM');
  const [dimensions, setDimensions] = useState('');
  const [versionStr, setVersionStr] = useState('1');
  const [revisionStr, setRevisionStr] = useState('1');

  // Optional subfolder inside the project
  const [subfolderName, setSubfolderName] = useState('');

  // Duplicate file resolution
  const [showFilesList, setShowFilesList] = useState(false);
  const [showDuplicatesList, setShowDuplicatesList] = useState(true);
  const [conflictAction, setConflictAction] = useState<ZipConflictAction>('keep_both');

  const [preview, setPreview] = useState<CreateProjectPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientComboRef = useRef<HTMLDivElement>(null);
  const projectComboRef = useRef<HTMLDivElement>(null);

  // Initialize fields when modal opens with a new batch
  useEffect(() => {
    if (!open || !batch) return;

    setError(null);
    setSubmitting(false);
    setShowFilesList(false);
    setShowDuplicatesList(true);
    setConflictAction('keep_both');
    setApplyStandardNaming(false);
    setDesignerCode(hierarchy.allDesigners[0] || 'LM');
    setDimensions('');
    setVersionStr('1');
    setRevisionStr('1');
    setClientDropdownOpen(false);
    setProjectDropdownOpen(false);
    setSubfolderName(defaultSubfolder ?? '');

    if (batch.allValidNaming) {
      // Valid naming: pre-fill detected client, project, date, Canva status
      setClientName(batch.detectedClientName);
      setDateStr(batch.detectedDateStr || formatDateToday());
      setIsCanva(batch.detectedIsCanva);

      if (batch.matchedProject) {
        setProjectMode('existing');
        setSelectedExistingProjectId(batch.matchedProject.id);
        setNewProjectName(batch.matchedProject.name);
      } else {
        setProjectMode('new');
        setSelectedExistingProjectId('');
        setNewProjectName(batch.detectedProjectName);
      }
    } else {
      // Unstructured filenames: default to active client (or most recent client) + most recent project
      const initialClientObj =
        (defaultClientName
          ? hierarchy.clients.find((c) => normKey(c.name) === normKey(defaultClientName))
          : null) ??
        hierarchy.clients[0] ??
        null;

      setClientName(initialClientObj?.name ?? defaultClientName ?? '');
      setDateStr(formatDateToday());
      setIsCanva(false);

      if (initialClientObj && initialClientObj.projects.length > 0) {
        // hierarchy.clients[i].projects is sorted newest-first, so projects[0] is the most recent project
        const preferredProject =
          (defaultProjectName
            ? initialClientObj.projects.find((p) => normKey(p.name) === normKey(defaultProjectName))
            : null) ?? initialClientObj.projects[0];

        setProjectMode('existing');
        setSelectedExistingProjectId(preferredProject.id);
        setNewProjectName('');
      } else {
        setProjectMode('new');
        setSelectedExistingProjectId('');
        setNewProjectName(defaultProjectName ?? '');
      }
    }
  }, [open, batch, hierarchy, defaultClientName, defaultProjectName, defaultSubfolder]);

  // Escape & outside-click handling
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (clientDropdownOpen) setClientDropdownOpen(false);
        else if (projectDropdownOpen) setProjectDropdownOpen(false);
        else if (!submitting) onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, clientDropdownOpen, projectDropdownOpen, submitting, onClose]);

  useEffect(() => {
    if (!clientDropdownOpen && !projectDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (clientComboRef.current && !clientComboRef.current.contains(target)) {
        setClientDropdownOpen(false);
      }
      if (projectComboRef.current && !projectComboRef.current.contains(target)) {
        setProjectDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [clientDropdownOpen, projectDropdownOpen]);

  const existingClientNames = useMemo(
    () => hierarchy.clients.map((c) => c.name),
    [hierarchy.clients]
  );

  const matchedClient = useMemo(() => {
    const k = normKey(clientName);
    if (!k) return null;
    return hierarchy.clients.find((c) => normKey(c.name) === k) ?? null;
  }, [hierarchy.clients, clientName]);

  const availableProjects = useMemo(
    () => matchedClient?.projects ?? [],
    [matchedClient]
  );

  // When user switches client in unstructured mode, auto-select that client's most recent project
  const handleSelectClient = (name: string) => {
    setClientName(name);
    setClientDropdownOpen(false);
    setError(null);

    const foundClient = hierarchy.clients.find((c) => normKey(c.name) === normKey(name));
    if (foundClient && foundClient.projects.length > 0) {
      if (!batch?.allValidNaming || projectMode === 'existing') {
        setProjectMode('existing');
        setSelectedExistingProjectId(foundClient.projects[0].id);
      }
    } else {
      setProjectMode('new');
      setSelectedExistingProjectId('');
    }
  };

  const selectedExistingProject = useMemo(() => {
    if (projectMode !== 'existing') return null;
    return (
      availableProjects.find((p) => p.id === selectedExistingProjectId) ??
      availableProjects[0] ??
      null
    );
  }, [projectMode, availableProjects, selectedExistingProjectId]);

  const effectiveProjectName =
    projectMode === 'existing' && selectedExistingProject
      ? selectedExistingProject.name
      : newProjectName;

  // Live hierarchy preview when creating a new project or client
  useEffect(() => {
    if (!open || !batch || typeof window.kimp === 'undefined') return;
    if (projectMode === 'existing' && selectedExistingProject) {
      setPreview(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.kimp
        .previewCreateProject({
          rootDir: hierarchy.rootDir,
          clientName,
          projectName: newProjectName,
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
  }, [
    open,
    batch,
    hierarchy.rootDir,
    clientName,
    newProjectName,
    dateStr,
    projectMode,
    selectedExistingProject,
  ]);

  const filteredClients = useMemo(() => {
    const q = clientName.trim().toLowerCase();
    if (!q) return existingClientNames;
    return existingClientNames.filter((c) => c.toLowerCase().includes(q));
  }, [existingClientNames, clientName]);

  const cleanClient = sanitizeFolderName(clientName);
  const cleanProject = sanitizeFolderName(effectiveProjectName);
  const cleanSubfolder = sanitizeFolderName(subfolderName);

  const parsedVersion = versionStr.trim() ? Math.max(1, Number.parseInt(versionStr, 10) || 1) : null;
  const parsedRevision = revisionStr.trim() ? Math.max(1, Number.parseInt(revisionStr, 10) || 1) : null;
  const firstFileName = batch?.fileNames[0] ?? 'file.png';
  const previewFormattedName = useMemo(() => {
    if (!applyStandardNaming || !cleanClient || !cleanProject) return '';
    const ext = extractExtension(firstFileName) || 'png';
    return buildCreativeFilename({
      clientName: matchedClient?.name ?? cleanClient,
      projectName: cleanProject,
      dimensions: dimensions.trim() || null,
      designerCode: designerCode.trim() || 'LM',
      dateStr,
      version: parsedVersion,
      revision: parsedRevision,
      extension: ext,
    });
  }, [
    applyStandardNaming,
    cleanClient,
    cleanProject,
    matchedClient,
    firstFileName,
    dimensions,
    designerCode,
    dateStr,
    parsedVersion,
    parsedRevision,
  ]);

  if (!open || !batch) return null;

  const existingSubfolderChips = Array.from(
    new Set([
      ...(selectedExistingProject?.customSubfolders.map((sf) => sf.name) ?? []),
      ...activeTemplate.folders,
    ])
  ).slice(0, 6);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanClient) {
      setError('Please select an existing client or enter a new client name.');
      return;
    }
    if (!cleanProject) {
      setError('Please select an existing project or enter a new project name.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onUpload({
        sourcePaths: batch.sourcePaths,
        rootDir: hierarchy.rootDir,
        clientName: matchedClient?.name ?? cleanClient,
        projectName: cleanProject,
        dateStr,
        subfolderName: cleanSubfolder || undefined,
        isCanva,
        conflictAction: batch.duplicateMatches.length > 0 ? conflictAction : 'keep_both',
        targetProjectDir:
          projectMode === 'existing' && selectedExistingProject
            ? selectedExistingProject.folderPath
            : undefined,
        applyStandardNaming:
          !batch.allValidNaming && applyStandardNaming
            ? {
                designerCode: designerCode.trim() || 'LM',
                dimensions: dimensions.trim() || null,
                version: parsedVersion,
                revision: parsedRevision,
              }
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload files.');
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
      <div className="flex max-h-[90vh] w-full max-w-[610px] flex-col overflow-hidden rounded-[18px] bg-white shadow-[0_24px_60px_rgba(5,89,73,0.18)] ring-1 ring-[#d5e3e0]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e5efec] bg-[#f8fbfa] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#e2f2ef] text-[#055949]">
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#055949]">
                {batch.allValidNaming ? 'Confirm Upload Destination' : 'Upload Files to Project'}
              </h2>
              <p className="text-xs font-medium text-[#5c726f]">
                {batch.allValidNaming
                  ? 'Detected structured naming — please confirm destination & details'
                  : 'Assign a client and project (or create new ones) for these files'}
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {/* Uploaded Files Strip */}
            <div className="rounded-[12px] border border-[#dcebe8] bg-[#f4faf8] px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#055949]">
                  <span>
                    {batch.fileNames.length}{' '}
                    {batch.fileNames.length === 1 ? 'file ready' : 'files ready'}
                  </span>
                  {batch.allValidNaming ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e2f2ef] px-2 py-0.5 text-[10px] font-extrabold text-[#055949]">
                      <Sparkles className="h-3 w-3" />
                      Valid Naming
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#eef2f2] px-2 py-0.5 text-[10px] font-bold text-[#4c5f5c]">
                      Custom / Unstructured Naming
                    </span>
                  )}
                  {isCanva && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#f0e6ff] px-2 py-0.5 text-[10px] font-extrabold text-[#7d2ae8]">
                      <CanvaIcon className="h-3 w-3" />
                      Canva
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowFilesList((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1a9383] hover:text-[#055949]"
                >
                  {showFilesList ? 'Hide files' : 'View files'}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      showFilesList ? 'rotate-180' : ''
                    }`}
                  />
                </button>
              </div>

              {showFilesList && (
                <ul className="mt-2.5 max-h-28 space-y-1 overflow-y-auto border-t border-[#dcebe8] pt-2 text-[11px] text-[#3f5955]">
                  {batch.fileNames.map((name, idx) => (
                    <li key={idx} className="truncate font-mono">
                      {name}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Duplicate Files Notification (if matching files exist anywhere in workspace) */}
            {batch.duplicateMatches.length > 0 && (
              <div className="rounded-[12px] border border-amber-200 bg-amber-50/90 px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      {batch.duplicateMatches.length}{' '}
                      {batch.duplicateMatches.length === 1 ? 'file' : 'files'} already exist in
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
                    {batch.duplicateMatches.map((m) => (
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

            {/* Client Selection */}
            <div className="border-t border-[#cfe0dd] pt-4">
              <div ref={clientComboRef} className="relative">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                    Client Name
                  </label>
                  {cleanClient &&
                    (matchedClient ? (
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
                      handleSelectClient(e.target.value);
                      setClientDropdownOpen(true);
                    }}
                    onFocus={() => setClientDropdownOpen(true)}
                    placeholder="Select existing client or type a new one…"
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
                        const selected = client.toLowerCase() === clientName.trim().toLowerCase();
                        return (
                          <button
                            key={client}
                            type="button"
                            onClick={() => handleSelectClient(client)}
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
            </div>

            {/* Project Selection (Existing Projects with Recent Defaulted, OR Create New Project) */}
            <div className="border-t border-[#cfe0dd] pt-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                  Project
                </label>
                {availableProjects.length > 0 && (
                  <div className="inline-flex rounded-[8px] bg-[#eef2f2] p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProjectMode('existing');
                        if (!selectedExistingProjectId && availableProjects[0]) {
                          setSelectedExistingProjectId(availableProjects[0].id);
                        }
                      }}
                      className={`rounded-[6px] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        projectMode === 'existing'
                          ? 'bg-white text-[#055949] shadow-xs'
                          : 'text-[#5c726f] hover:text-[#055949]'
                      }`}
                    >
                      Existing ({availableProjects.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setProjectMode('new')}
                      className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-[11px] font-bold transition-colors ${
                        projectMode === 'new'
                          ? 'bg-white text-[#055949] shadow-xs'
                          : 'text-[#5c726f] hover:text-[#055949]'
                      }`}
                    >
                      <Plus className="h-3 w-3" />
                      New Project
                    </button>
                  </div>
                )}
              </div>

              {projectMode === 'existing' && availableProjects.length > 0 ? (
                <div ref={projectComboRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setProjectDropdownOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-[10px] bg-[#eef5f3] px-3.5 py-2.5 text-left text-sm font-semibold text-[#055949] transition-all hover:bg-[#e5efec]"
                  >
                    <span className="truncate">
                      {selectedExistingProject?.name ?? availableProjects[0].name}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      {selectedExistingProject?.id === availableProjects[0].id && (
                        <span className="rounded-full bg-[#e2f2ef] px-2 py-0.5 text-[10px] font-bold text-[#055949]">
                          Recent
                        </span>
                      )}
                      <ChevronDown className="h-4 w-4 text-[#6b827e]" />
                    </div>
                  </button>

                  {projectDropdownOpen && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-[10px] border border-[#cfe0dd] bg-white py-1 shadow-lg">
                      {availableProjects.map((proj, idx) => {
                        const isSelected = selectedExistingProject?.id === proj.id;
                        return (
                          <button
                            key={proj.id}
                            type="button"
                            onClick={() => {
                              setSelectedExistingProjectId(proj.id);
                              setProjectDropdownOpen(false);
                              setError(null);
                            }}
                            className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold transition-colors ${
                              isSelected
                                ? 'bg-[#e2f2ef] text-[#055949]'
                                : 'text-[#314a46] hover:bg-[#f2f8f7]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{proj.name}</div>
                              {proj.dateRangeLabel && (
                                <div className="text-[10px] font-medium text-[#6b827e]">
                                  {proj.dateRangeLabel} • {proj.totalFileCount} files
                                </div>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {idx === 0 && (
                                <span className="rounded-full bg-[#e2f2ef] px-1.5 py-0.5 text-[9px] font-extrabold text-[#055949]">
                                  Recent
                                </span>
                              )}
                              {isSelected && <Check className="h-3.5 w-3.5 text-[#1a9383]" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <input
                      type="text"
                      value={newProjectName}
                      onChange={(e) => {
                        setNewProjectName(e.target.value);
                        setError(null);
                      }}
                      placeholder="Enter new project name…"
                      className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2.5 text-sm font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                    />
                  </div>
                  <div>
                    <CalendarPopover value={dateStr} availableDates={[]} onChange={setDateStr} />
                  </div>
                </div>
              )}
            </div>

            {/* Optional Subfolder */}
            <div className="border-t border-[#cfe0dd] pt-4">
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                  Subfolder <span className="font-semibold normal-case text-[#7a908d]">(Optional)</span>
                </label>
                {subfolderName && (
                  <button
                    type="button"
                    onClick={() => setSubfolderName('')}
                    className="text-[11px] font-bold text-[#6b827e] hover:text-[#055949]"
                  >
                    Clear
                  </button>
                )}
              </div>
              <input
                type="text"
                value={subfolderName}
                onChange={(e) => setSubfolderName(e.target.value)}
                placeholder="Leave blank to place directly in project folder, or type e.g. 01_Source"
                className="w-full rounded-[10px] bg-[#eef5f3] px-3.5 py-2 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
              />
              {existingSubfolderChips.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {existingSubfolderChips.map((sub) => {
                    const active = subfolderName.trim().toLowerCase() === sub.toLowerCase();
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setSubfolderName(active ? '' : sub)}
                        className={`rounded-[7px] border px-2 py-1 text-[11px] font-semibold transition-colors ${
                          active
                            ? 'border-[#1a9383] bg-[#e2f2ef] text-[#055949]'
                            : 'border-[#dce6e4] bg-[#f8fbfa] text-[#4c5f5c] hover:border-[#1a9383]'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Optional Standard Naming Suggestion (when filenames don't match convention) */}
            {!batch.allValidNaming && (
              <div className="border-t border-[#cfe0dd] pt-4">
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[12px] border border-[#dcebe8] bg-[#f4faf8] px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#1a9383]" />
                    <div>
                      <p className="text-xs font-extrabold text-[#055949]">
                        Apply Standard File Naming
                      </p>
                      <p className="text-[11px] text-[#5c726f]">
                        Rename unstructured files to match Kimp naming convention
                      </p>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={applyStandardNaming}
                    onChange={(e) => setApplyStandardNaming(e.target.checked)}
                    className="h-4 w-4 accent-[#055949]"
                  />
                </label>

                {applyStandardNaming && (
                  <div className="mt-3 space-y-2.5 rounded-[12px] border border-[#dcebe8] bg-white p-3">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#5c726f]">
                          Designer
                        </label>
                        <input
                          type="text"
                          value={designerCode}
                          onChange={(e) => setDesignerCode(e.target.value)}
                          placeholder="LM"
                          className="w-full rounded-[8px] bg-[#eef5f3] px-2.5 py-1.5 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#5c726f]">
                          Dimensions
                        </label>
                        <input
                          type="text"
                          value={dimensions}
                          onChange={(e) => setDimensions(e.target.value)}
                          placeholder="Optional"
                          className="w-full rounded-[8px] bg-[#eef5f3] px-2.5 py-1.5 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#5c726f]">
                          Version
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={versionStr}
                          onChange={(e) => setVersionStr(e.target.value)}
                          placeholder="1"
                          className="w-full rounded-[8px] bg-[#eef5f3] px-2.5 py-1.5 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-bold uppercase text-[#5c726f]">
                          Revision
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={revisionStr}
                          onChange={(e) => setRevisionStr(e.target.value)}
                          placeholder="1"
                          className="w-full rounded-[8px] bg-[#eef5f3] px-2.5 py-1.5 text-xs font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#1a9383]/25"
                        />
                      </div>
                    </div>
                    {previewFormattedName && (
                      <div className="rounded-[8px] bg-[#f4faf8] px-2.5 py-1.5 text-[11px] text-[#055949]">
                        <span className="font-bold">Preview: </span>
                        <span className="font-mono">{previewFormattedName}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Destination Preview */}
            {(preview || (projectMode === 'existing' && selectedExistingProject)) && (
              <div className="border-t border-[#cfe0dd] pt-4">
                <div className="rounded-[12px] border border-[#dcebe8] bg-[#f8fbfa] px-4 py-3">
                  <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#4c6662]">
                    Upload Destination
                  </div>
                  {projectMode === 'existing' && selectedExistingProject ? (
                    <div className="flex flex-wrap items-center gap-1 text-xs">
                      <span className="rounded-[6px] bg-[#e2f2ef] px-2 py-0.5 font-semibold text-[#055949]">
                        {matchedClient?.name ?? cleanClient}
                      </span>
                      <ChevronRight className="h-3.5 w-3.5 text-[#9eb2af]" />
                      <span className="rounded-[6px] bg-[#e2f2ef] px-2 py-0.5 font-semibold text-[#055949]">
                        {selectedExistingProject.name}
                        <span className="ml-1 text-[9px] font-bold uppercase opacity-70">reuse</span>
                      </span>
                      {cleanSubfolder && (
                        <>
                          <ChevronRight className="h-3.5 w-3.5 text-[#9eb2af]" />
                          <span className="rounded-[6px] bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200/80">
                            {cleanSubfolder}
                          </span>
                        </>
                      )}
                    </div>
                  ) : preview ? (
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
                      {cleanSubfolder && (
                        <>
                          <ChevronRight className="h-3.5 w-3.5 text-[#9eb2af]" />
                          <span className="inline-flex items-center gap-1 rounded-[6px] bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200/80">
                            {cleanSubfolder}
                            <span className="text-[9px] font-bold uppercase opacity-70">new</span>
                          </span>
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                {error}
              </div>
            )}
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
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#055949] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#076e5a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Uploading…
                </>
              ) : (
                <>
                  <FolderPlus className="h-3.5 w-3.5" />
                  Upload {batch.fileNames.length}{' '}
                  {batch.fileNames.length === 1 ? 'File' : 'Files'}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

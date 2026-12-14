import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FolderOpen,
  FolderPlus,
  Folders,
  Plus,
  Sparkles,
  X,
} from './HugeIcons';
import {
  ClientSummary,
  CreateProjectPreviewResult,
  CreateProjectRequest,
  FolderTemplate,
  ProjectSummary,
} from '../shared/types';
import { formatDateToday, sanitizeFolderName } from '../shared/parser';
import { CalendarPopover } from './CalendarPopover';

interface CreateProjectModalProps {
  open: boolean;
  rootDir: string;
  existingClients: string[];
  clients?: ClientSummary[];
  lockedClientName?: string | null;
  activeTemplate: FolderTemplate;
  onClose: () => void;
  onCreate: (request: CreateProjectRequest) => Promise<void>;
  onNavigateToProject?: (clientId: string, project: ProjectSummary) => void;
}

interface MatchedProjectCandidate {
  client: ClientSummary;
  project: ProjectSummary;
  isSameClient: boolean;
  isExact: boolean;
  score: number;
}

function normalizeProjectSearchKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, '');
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  rootDir,
  existingClients,
  clients = [],
  lockedClientName = null,
  activeTemplate,
  onClose,
  onCreate,
  onNavigateToProject,
}) => {
  const [clientName, setClientName] = useState('');
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [isClientUnlocked, setIsClientUnlocked] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [dateStr, setDateStr] = useState(() => formatDateToday());
  const [subfolderInput, setSubfolderInput] = useState('');
  const [customSubfolders, setCustomSubfolders] = useState<string[]>([]);
  const [preview, setPreview] = useState<CreateProjectPreviewResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const clientInputRef = useRef<HTMLInputElement>(null);
  const projectInputRef = useRef<HTMLInputElement>(null);
  const clientComboRef = useRef<HTMLDivElement>(null);

  // Reset form each time modal opens
  useEffect(() => {
    if (!open) return;
    setClientName(lockedClientName ?? '');
    setIsClientUnlocked(!lockedClientName);
    setClientDropdownOpen(false);
    setProjectName('');
    setDateStr(formatDateToday());
    setSubfolderInput('');
    setCustomSubfolders([]);
    setError(null);
    setSubmitting(false);

    window.setTimeout(() => {
      if (lockedClientName) {
        projectInputRef.current?.focus();
      } else {
        clientInputRef.current?.focus();
      }
    }, 35);
  }, [open, lockedClientName]);

  // Escape to close modal (unless client dropdown is open first)
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (clientDropdownOpen) {
          setClientDropdownOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, clientDropdownOpen, onClose]);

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

  const todayStr = formatDateToday();
  const cleanClient = sanitizeFolderName(clientName);
  const cleanProject = sanitizeFolderName(projectName);

  const filteredClients = useMemo(() => {
    const q = clientName.trim().toLowerCase();
    if (!q) return existingClients;
    return existingClients.filter((c) => c.toLowerCase().includes(q));
  }, [existingClients, clientName]);

  const matchingProjects = useMemo<MatchedProjectCandidate[]>(() => {
    const q = projectName.trim().toLowerCase();
    const qNorm = normalizeProjectSearchKey(projectName);
    if (!q && !qNorm) return [];

    const clientKey = cleanClient.toLowerCase();
    const clientNorm = normalizeProjectSearchKey(cleanClient);
    const matches: MatchedProjectCandidate[] = [];

    for (const client of clients) {
      const cLower = client.name.toLowerCase();
      const cNorm = normalizeProjectSearchKey(client.name);
      const isSameClient =
        Boolean(clientKey) && (cLower === clientKey || (clientNorm.length > 0 && cNorm === clientNorm));

      for (const project of client.projects) {
        const pLower = project.name.toLowerCase();
        const pNorm = normalizeProjectSearchKey(project.name);
        const isExact = pLower === q || (qNorm.length > 0 && pNorm === qNorm);
        const isPrefix = pLower.startsWith(q) || (qNorm.length >= 2 && pNorm.startsWith(qNorm));
        const isSubstring =
          pLower.includes(q) || (qNorm.length >= 2 && pNorm.includes(qNorm));

        if (!isExact && !isPrefix && !isSubstring) continue;

        let score = 0;
        if (isSameClient) score += 200;
        if (isExact) score += 120;
        else if (isPrefix) score += 60;
        else score += 20;

        matches.push({
          client,
          project,
          isSameClient,
          isExact,
          score,
        });
      }
    }

    matches.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.project.lastModifiedMs !== a.project.lastModifiedMs) {
        return b.project.lastModifiedMs - a.project.lastModifiedMs;
      }
      return a.project.name.localeCompare(b.project.name, undefined, { sensitivity: 'base' });
    });

    return matches.slice(0, 5);
  }, [clients, projectName, cleanClient]);

  const exactMatchProject = useMemo(
    () => matchingProjects.find((m) => m.isExact) ?? null,
    [matchingProjects]
  );

  // When an existing project matches the typed name, creating it in another location must use the present date
  const isDateLockedToPresent = Boolean(exactMatchProject);
  const effectiveDateStr = isDateLockedToPresent ? todayStr : dateStr;

  useEffect(() => {
    if (open && isDateLockedToPresent && dateStr !== todayStr) {
      setDateStr(todayStr);
    }
  }, [open, isDateLockedToPresent, dateStr, todayStr]);

  // Live preview of resolved [Year]/[Month]/[Date]/[Client]/[Project] hierarchy
  useEffect(() => {
    if (!open || !rootDir || typeof window.kimp === 'undefined') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void window.kimp
        .previewCreateProject({
          rootDir,
          clientName,
          projectName,
          dateStr: effectiveDateStr,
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
  }, [open, rootDir, clientName, projectName, effectiveDateStr]);

  if (!open) return null;

  const isClientLocked = Boolean(lockedClientName) && !isClientUnlocked;
  const sameLocationAlreadyExistsToday =
    Boolean(exactMatchProject) && Boolean(preview?.alreadyExisted) && effectiveDateStr === todayStr;

  const addSubfolderName = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => sanitizeFolderName(s))
      .filter(Boolean);
    if (parts.length === 0) return;

    setCustomSubfolders((prev) => {
      const seen = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const p of parts) {
        if (!seen.has(p.toLowerCase())) {
          seen.add(p.toLowerCase());
          next.push(p);
        }
      }
      return next;
    });
  };

  const handleAddSubfolderClick = () => {
    if (!subfolderInput.trim()) return;
    addSubfolderName(subfolderInput);
    setSubfolderInput('');
  };

  const handleApplyTemplate = () => {
    addSubfolderName(activeTemplate.folders.join(','));
  };

  const handleRemoveSubfolder = (name: string) => {
    setCustomSubfolders((prev) => prev.filter((item) => item !== name));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cleanClient) {
      setError('Please select or enter a valid Client name.');
      return;
    }
    if (!cleanProject) {
      setError('Please enter a valid Project name.');
      return;
    }

    // Include any unsubmitted text still typed in the custom subfolder input
    const finalSubfolders = [...customSubfolders];
    if (subfolderInput.trim()) {
      const seen = new Set(finalSubfolders.map((x) => x.toLowerCase()));
      for (const part of subfolderInput.split(',')) {
        const clean = sanitizeFolderName(part);
        if (clean && !seen.has(clean.toLowerCase())) {
          seen.add(clean.toLowerCase());
          finalSubfolders.push(clean);
        }
      }
    }

    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        rootDir,
        clientName: cleanClient,
        projectName: cleanProject,
        dateStr: effectiveDateStr,
        customSubfolders: finalSubfolders,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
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
        className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-[12px] bg-white p-6"
      >
        {/* Header */}
        <div className="mb-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949]">
              <FolderPlus className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">Create New Project</h2>
              <p className="text-xs text-[#5d6b69]">
                Auto-organizes into Year / Month / Date / Client / Project and reuses existing folders.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#e8eded] text-[#4c5f5c] transition-colors hover:bg-[#dce5e4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Row 1: Client + Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label
                  htmlFor="create-project-client"
                  className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]"
                >
                  Client
                </label>
                {lockedClientName && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsClientUnlocked((prev) => !prev);
                      if (isClientLocked) {
                        window.setTimeout(() => clientInputRef.current?.focus(), 20);
                      } else {
                        setClientName(lockedClientName);
                      }
                    }}
                    className="text-[11px] font-bold text-[#1a9383] transition-colors hover:text-[#055949]"
                  >
                    {isClientLocked ? 'Switch client' : 'Use current client'}
                  </button>
                )}
              </div>

              {isClientLocked ? (
                <div className="flex h-11 items-center justify-between rounded-[8px] bg-[#e2f2ef] px-3.5">
                  <span className="truncate text-sm font-bold text-[#055949]">
                    {clientName}
                  </span>
                  <span className="shrink-0 rounded-[6px] bg-[#1a9383] px-2 py-0.5 text-[10px] font-extrabold text-white">
                    Selected
                  </span>
                </div>
              ) : (
                <div ref={clientComboRef} className="relative">
                  <input
                    ref={clientInputRef}
                    id="create-project-client"
                    type="text"
                    value={clientName}
                    onChange={(e) => {
                      setClientName(e.target.value);
                      setClientDropdownOpen(e.target.value.trim().length > 0);
                    }}
                    placeholder="Select or type a client name…"
                    className="h-11 w-full rounded-[8px] bg-[#e8eded] pl-3.5 pr-9 text-sm font-semibold text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-[#edf7f5]"
                  />
                  {existingClients.length > 0 && (
                    <button
                      type="button"
                      aria-label="Toggle client list"
                      onClick={() => setClientDropdownOpen((prev) => !prev)}
                      className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[6px] text-[#5d6b69] transition-colors hover:bg-[#dce5e4]"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-150 ${
                          clientDropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                  )}

                  {clientDropdownOpen && existingClients.length > 0 && (
                    <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 rounded-[10px] bg-white p-1.5 shadow-[0_14px_34px_rgba(5,89,73,0.16)]">
                      <div className="max-h-44 space-y-0.5 overflow-y-auto">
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
                                  projectInputRef.current?.focus();
                                }}
                                className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-xs font-semibold transition-colors ${
                                  selected
                                    ? 'bg-[#1a9383] text-white'
                                    : 'text-[#0d211e] hover:bg-[#edf7f5]'
                                }`}
                              >
                                <span className="truncate">{client}</span>
                                {selected && <Check className="h-3.5 w-3.5 shrink-0" />}
                              </button>
                            );
                          })
                        ) : (
                          <div className="px-3 py-2 text-xs font-medium text-[#5d6b69]">
                            Press Create to add new client{' '}
                            <span className="font-bold text-[#055949]">
                              &ldquo;{cleanClient}&rdquo;
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center gap-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
                  Date
                </span>
                {isDateLockedToPresent && (
                  <span className="rounded-[5px] bg-[#e2f2ef] px-1.5 py-0.5 text-[10px] font-extrabold text-[#055949]">
                    Present Date
                  </span>
                )}
              </div>
              <div className="flex h-11 items-center">
                {isDateLockedToPresent ? (
                  <div
                    className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-[#e2f2ef] px-3.5 text-xs font-bold tabular-nums text-[#055949]"
                    title="Creating an existing project name in another location uses today's present date"
                  >
                    <Calendar className="h-3.5 w-3.5 text-[#1a9383]" />
                    <span>{todayStr}</span>
                  </div>
                ) : (
                  <CalendarPopover
                    value={dateStr}
                    availableDates={[]}
                    onChange={(next) => setDateStr(next || formatDateToday())}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Project Name */}
          <div>
            <label
              htmlFor="create-project-name"
              className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-[#5d6b69]"
            >
              Project Name
            </label>
            <input
              ref={projectInputRef}
              id="create-project-name"
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g., Heather Whitehouse 2026 Banner"
              className="h-11 w-full rounded-[8px] bg-[#e8eded] px-3.5 text-sm font-semibold text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-[#edf7f5]"
            />

            {/* Live Available / Matching Projects while typing */}
            {matchingProjects.length > 0 && (
              <div className="mt-2.5 rounded-[10px] bg-[#f4f6f6] p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b69]">
                    {exactMatchProject
                      ? 'Available Project Found'
                      : `Matching Projects (${matchingProjects.length})`}
                  </span>
                  {exactMatchProject && (
                    <span className="rounded-[5px] bg-[#fff3d6] px-2 py-0.5 text-[10px] font-extrabold text-[#946200]">
                      Open existing or create in {todayStr}
                    </span>
                  )}
                </div>

                <div className="space-y-1.5">
                  {matchingProjects.map(({ client, project, isSameClient, isExact }) => (
                    <div
                      key={project.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-[8px] px-3 py-2 ${
                        isExact ? 'bg-[#e2f2ef]' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[#1a9383]" />
                          <span className="truncate text-xs font-extrabold text-[#0d211e]">
                            {project.name}
                          </span>
                          <span
                            className={`rounded-[5px] px-1.5 py-0.5 text-[10px] font-bold ${
                              isSameClient
                                ? 'bg-[#1a9383] text-white'
                                : 'bg-[#e8eded] text-[#4c5f5c]'
                            }`}
                          >
                            {client.name}
                          </span>
                          <span className="rounded-[5px] bg-white/80 px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#055949]">
                            {project.latestVersionLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] font-medium text-[#5d6b69]">
                          {project.dateRangeLabel} · {project.totalFileCount}{' '}
                          {project.totalFileCount === 1 ? 'file' : 'files'} ·{' '}
                          <span className="font-mono text-[10px]">{project.folderPath}</span>
                        </p>
                      </div>

                      {onNavigateToProject && (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onNavigateToProject(client.id, project);
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-[7px] bg-[#055949] px-2.5 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-[#1a9383]"
                        >
                          Open Project
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {exactMatchProject && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-white px-3 py-2 text-[11px] text-[#4c5f5c]">
                    <span>
                      {sameLocationAlreadyExistsToday ? (
                        <>
                          <strong className="text-[#946200]">
                            Already exists in {cleanClient} for today ({todayStr}).
                          </strong>{' '}
                          Open the project above or switch client to create in another location.
                        </>
                      ) : (
                        <>
                          Want a separate folder instead? Creating below will place it in{' '}
                          <strong className="text-[#055949]">
                            {cleanClient || 'the selected client'} ({todayStr})
                          </strong>
                          .
                        </>
                      )}
                    </span>
                    {sameLocationAlreadyExistsToday && isClientLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsClientUnlocked(true);
                          window.setTimeout(() => clientInputRef.current?.focus(), 20);
                        }}
                        className="shrink-0 rounded-[6px] bg-[#e2f2ef] px-2.5 py-1 text-[11px] font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
                      >
                        Switch Client
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Row 3: Optional Custom Subfolders */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="create-project-subfolder"
                className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]"
              >
                Optional Custom Subfolders
              </label>
              <button
                type="button"
                onClick={handleApplyTemplate}
                className="inline-flex items-center gap-1 rounded-[6px] bg-[#e2f2ef] px-2 py-1 text-[11px] font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
              >
                <Sparkles className="h-3 w-3" />
                Add {activeTemplate.name}
              </button>
            </div>

            <div className="flex gap-2">
              <input
                id="create-project-subfolder"
                type="text"
                value={subfolderInput}
                onChange={(e) => setSubfolderInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSubfolderClick();
                  }
                }}
                placeholder="Type subfolder name (comma-separated allowed) and press Enter"
                className="h-10 flex-1 rounded-[8px] bg-[#e8eded] px-3 text-xs font-semibold text-[#0d211e] placeholder-[#7f8c8a] transition-colors focus:bg-[#edf7f5]"
              />
              <button
                type="button"
                onClick={handleAddSubfolderClick}
                disabled={!subfolderInput.trim()}
                className="inline-flex h-10 shrink-0 items-center gap-1 rounded-[8px] bg-[#e8eded] px-3.5 text-xs font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white disabled:text-[#a4a7aa] disabled:hover:bg-[#e8eded]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {customSubfolders.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {customSubfolders.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#e2f2ef] py-1 pl-2.5 pr-1.5 text-xs font-bold text-[#055949]"
                  >
                    <Folders className="h-3 w-3 text-[#1a9383]" />
                    {sub}
                    <button
                      type="button"
                      aria-label={`Remove ${sub}`}
                      onClick={() => handleRemoveSubfolder(sub)}
                      className="flex h-4 w-4 items-center justify-center rounded-[4px] text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Live Hierarchy Resolution Preview */}
          {preview && (
            <div className="rounded-[10px] bg-[#f4f6f6] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#5d6b69]">
                  Resolved Folder Hierarchy
                </span>
                {preview.alreadyExisted && cleanProject && (
                  <span className="rounded-[6px] bg-[#fff3d6] px-2 py-0.5 text-[10px] font-extrabold text-[#946200]">
                    Project folder already exists
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {preview.levels.map((lvl, idx) => (
                  <React.Fragment key={`${lvl.level}-${idx}`}>
                    {idx > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#a4a7aa]" />}
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-[7px] px-2 py-1 text-xs font-bold ${
                        lvl.reused
                          ? 'bg-[#e2f2ef] text-[#055949]'
                          : 'bg-[#1a9383] text-white'
                      }`}
                      title={lvl.reused ? 'Reusing existing folder on disk' : 'Will be created'}
                    >
                      <span className="max-w-[180px] truncate">{lvl.name}</span>
                      <span
                        className={`rounded-[4px] px-1 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${
                          lvl.reused
                            ? 'bg-white/75 text-[#055949]'
                            : 'bg-white/20 text-white'
                        }`}
                      >
                        {lvl.reused ? 'Reused' : 'New'}
                      </span>
                    </span>
                  </React.Fragment>
                ))}
              </div>

              <p
                className="mt-2 truncate font-mono text-[11px] font-medium text-[#5d6b69]"
                title={preview.projectPath}
              >
                {preview.projectPath}
              </p>
            </div>
          )}

          {error && (
            <div className="rounded-[8px] bg-[#ffe6e6] px-3.5 py-2.5 text-xs font-semibold text-[#9e1d23]">
              {error}
            </div>
          )}

          {/* Footer Actions */}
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
              disabled={
                submitting || !cleanClient || !cleanProject || sameLocationAlreadyExistsToday
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-[8px] bg-[#1a9383] px-5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] disabled:bg-[#a4a7aa]"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              {submitting
                ? 'Creating…'
                : exactMatchProject && !sameLocationAlreadyExistsToday
                  ? `Create in ${todayStr}`
                  : 'Create Project'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import {
  ArrowRight,
  Calendar,
  Clock,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  FolderSearch,
  Layers,
  Users,
  FileCode2,
} from 'lucide-react';
import {
  ClientSummary,
  ProjectSummary,
  ScannedFile,
  WorkspaceHierarchy,
} from '../shared/types';
import { formatRelativeDate } from '../shared/parser';
import { DesignerBadge, Tooltip } from './Tooltip';
import { FormatChip } from './FormatTile';
import heroBg from '../assets/hero-bg.jpg';

interface HomeDashboardProps {
  hierarchy: WorkspaceHierarchy;
  allFiles: ScannedFile[];
  designerMappings: Record<string, string>;
  onSelectClient: (client: ClientSummary) => void;
  onSelectProject: (clientId: string, project: ProjectSummary) => void;
  onViewAllClients: () => void;
  onOpenRootUncategorized: () => void;
  onFilterByFileType: (extUpper: string) => void;
  onFilterByDesigner: (designerCode: string) => void;
  onSelectRootFolder: () => void;
  onOpenFolderInExplorer: (folderPath: string) => void;
  onCreateProject: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  hierarchy,
  designerMappings,
  onSelectClient,
  onSelectProject,
  onViewAllClients,
  onOpenRootUncategorized,
  onSelectRootFolder,
  onOpenFolderInExplorer,
  onCreateProject,
}) => {
  const totalProjects = useMemo(
    () => hierarchy.clients.reduce((sum, c) => sum + c.projectCount, 0),
    [hierarchy.clients]
  );

  // Recent Projects across all clients sorted newest-first
  const recentProjects = useMemo(() => {
    const flattened: Array<{ clientId: string; project: ProjectSummary }> = [];
    for (const client of hierarchy.clients) {
      for (const project of client.projects) {
        flattened.push({ clientId: client.id, project });
      }
    }
    flattened.sort((a, b) => {
      if (b.project.lastModifiedMs !== a.project.lastModifiedMs) {
        return b.project.lastModifiedMs - a.project.lastModifiedMs;
      }
      return b.project.latestDateMs - a.project.latestDateMs;
    });
    return flattened.slice(0, 6);
  }, [hierarchy.clients]);

  // Recent Clients (already sorted by lastModifiedMs descending)
  const recentClients = useMemo(
    () => hierarchy.clients.slice(0, 8),
    [hierarchy.clients]
  );

  // Zero-Match Empty State
  if (hierarchy.clients.length === 0) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <div className="w-full max-w-[560px] rounded-[12px] bg-white px-8 py-12 text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-[12px] bg-[#e2f2ef] text-[#1a9383]">
            <FolderSearch className="h-7 w-7" />
          </div>
          <h2 className="text-xl font-extrabold tracking-tight text-[#0d211e]">
            No matching project files found in this directory
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#5d6b69]">
            Folders without matching project assets are automatically hidden. Rename or select a
            workspace containing files formatted as:
          </p>

          <div className="mt-5 rounded-[10px] bg-[#f4f6f6] px-4 py-3.5 text-left">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#a4a7aa]">
              Expected Filename Format
            </p>
            <p className="mt-1 break-all font-mono text-xs font-bold text-[#055949]">
              {'{ClientName}[-_]{ProjectName}(?:[-_]{Dimensions})?[-_]{DesignerShortName}[-_]{Date}(?:[-_]V{Version})?(?:[-_]R{Revision})?.{ext}'}
            </p>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-[#a4a7aa]">
              Example
            </p>
            <p className="mt-0.5 break-all font-mono text-xs font-semibold text-[#4c5f5c]">
              PrintsAndVinyl-Talkin&apos; Tacos Paper Towel and Soap Dispensers-1080x1350px-LM-03-Dec-2026-V1-R1.psd
            </p>
          </div>

          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex items-center gap-2 rounded-[8px] bg-[#1a9383] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#26a69a]"
            >
              <FolderPlus className="h-4 w-4" />
              Create Project
            </button>
            {hierarchy.rootUncategorizedFiles.length > 0 && (
              <button
                type="button"
                onClick={onOpenRootUncategorized}
                className="inline-flex items-center gap-2 rounded-[8px] bg-[#055949] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#1a9383]"
              >
                <FolderOpen className="h-4 w-4" />
                View {hierarchy.rootUncategorizedFiles.length} Uncategorized{' '}
                {hierarchy.rootUncategorizedFiles.length === 1 ? 'File' : 'Files'}
              </button>
            )}
            <button
              type="button"
              onClick={onSelectRootFolder}
              className="inline-flex items-center gap-2 rounded-[8px] bg-[#e8eded] px-5 py-3 text-sm font-bold text-[#055949] transition-colors hover:bg-[#dce5e4]"
            >
              <FolderOpen className="h-4 w-4" />
              Select Another Folder
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-6">
      {/* Studio Hero Banner */}
      <section
        className="relative overflow-hidden rounded-[12px] bg-[#055949] bg-cover bg-right bg-no-repeat p-7 text-white"
        style={{ backgroundImage: `url(${heroBg})` }}
      >
        {/* Subtle readability scrim so text & cards remain crisp over artwork */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#055949]/85 via-[#055949]/45 to-[#055949]/20" />

        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="max-w-xl">
            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {hierarchy.rootName}
            </h1>
            <p className="mt-1.5 text-sm text-[#e2f2ef]">
              Jump straight back into your latest client deliverables, active design projects, and
              versioned creative assets.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onCreateProject}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#1a9383] px-4 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
            >
              <FolderPlus className="h-4 w-4" />
              Create Project
            </button>

            <Tooltip label="Open workspace root in Explorer">
              <button
                type="button"
                aria-label="Open workspace root in Explorer"
                onClick={() => onOpenFolderInExplorer(hierarchy.rootDir)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#043e33]/85 text-white backdrop-blur-sm transition-colors hover:bg-[#1a9383]"
              >
                <ExternalLink className="h-4 w-4" />
              </button>
            </Tooltip>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="relative mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-[10px] bg-[#043e33]/85 px-4 py-3 backdrop-blur-sm">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9dd8ce]">
              <Users className="h-3 w-3" />
              Clients
            </span>
            <span className="mt-1 block text-2xl font-extrabold tabular-nums text-white">
              {hierarchy.clients.length}
            </span>
          </div>

          <div className="rounded-[10px] bg-[#043e33]/85 px-4 py-3 backdrop-blur-sm">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9dd8ce]">
              <FolderOpen className="h-3 w-3" />
              Projects
            </span>
            <span className="mt-1 block text-2xl font-extrabold tabular-nums text-white">
              {totalProjects}
            </span>
          </div>

          <div className="rounded-[10px] bg-[#043e33]/85 px-4 py-3 backdrop-blur-sm">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9dd8ce]">
              <Layers className="h-3 w-3" />
              Valid Assets
            </span>
            <span className="mt-1 block text-2xl font-extrabold tabular-nums text-white">
              {hierarchy.totalStructuredFiles}
            </span>
          </div>

          <div className="rounded-[10px] bg-[#043e33]/85 px-4 py-3 backdrop-blur-sm">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#9dd8ce]">
              <FileCode2 className="h-3 w-3" />
              Formats
            </span>
            <span className="mt-1 block text-2xl font-extrabold tabular-nums text-white">
              {hierarchy.allExtensions.length}
            </span>
          </div>
        </div>
      </section>

      {/* Recent Projects Section */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949]">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">Recent Projects</h2>
              <p className="text-xs text-[#5d6b69]">
                Latest active projects across all clients, ordered by recent updates
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {recentProjects.map(({ clientId, project }) => (
            <div
              key={project.id}
              onClick={() => onSelectProject(clientId, project)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectProject(clientId, project);
                }
              }}
              className="group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-5 transition-colors duration-150 hover:bg-[#edf7f5]"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate rounded-[6px] bg-[#e2f2ef] px-2.5 py-1 text-[11px] font-extrabold text-[#055949]">
                      {project.clientName}
                    </span>
                    <span className="shrink-0 rounded-[6px] bg-[#055949] px-2 py-1 text-[11px] font-bold tabular-nums text-white">
                      {project.latestVersionLabel}
                    </span>
                  </div>

                  <Tooltip label="Open project folder in Explorer">
                    <button
                      type="button"
                      aria-label={`Open ${project.name} in Explorer`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenFolderInExplorer(project.folderPath);
                      }}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#eef2f2] text-[#5d6b69] transition-colors hover:bg-[#1a9383] hover:text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  </Tooltip>
                </div>

                <h3
                  className="line-clamp-2 text-base font-extrabold leading-snug text-[#0d211e] group-hover:text-[#055949]"
                  title={project.name}
                >
                  {project.name}
                </h3>

                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs font-medium text-[#5d6b69]">
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#1a9383]" />
                    {project.latestDateStr}
                  </span>
                  <span className="tabular-nums text-[#a4a7aa]">
                    {project.totalFileCount}{' '}
                    {project.totalFileCount === 1 ? 'asset' : 'assets'}
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] bg-[#f4f6f6] px-3 py-2.5 transition-colors group-hover:bg-white">
                <div className="flex flex-wrap items-center gap-1.5">
                  {project.designers.slice(0, 3).map((code) => (
                    <DesignerBadge
                      key={code}
                      code={code}
                      fullName={designerMappings[code]}
                    />
                  ))}
                  {project.dimensionsList[0] && (
                    <span className="rounded-[6px] bg-[#a4a7aa] px-2 py-0.5 text-[10px] font-bold tabular-nums text-white">
                      {project.dimensionsList[0]}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  {project.extensions.slice(0, 3).map((ext) => (
                    <FormatChip key={ext} extensionUpper={ext} />
                  ))}
                  {project.extensions.length > 3 && (
                    <span className="rounded-[6px] bg-[#e8eded] px-1.5 py-0.5 text-[10px] font-bold text-[#5d6b69]">
                      +{project.extensions.length - 3}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Recent Clients Section */}
      <section className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#0d211e]">Recent Clients</h2>
              <p className="text-xs text-[#5d6b69]">
                Most recently updated client folders in your workspace
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onViewAllClients}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#e8eded] px-3.5 py-2 text-xs font-bold text-[#055949] transition-colors hover:bg-[#1a9383] hover:text-white"
          >
            View All Clients ({hierarchy.clients.length})
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {recentClients.map((client) => (
            <div
              key={client.id}
              onClick={() => onSelectClient(client)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectClient(client);
                }
              }}
              className="group flex cursor-pointer flex-col justify-between rounded-[12px] bg-white p-4 transition-colors duration-150 hover:bg-[#edf7f5]"
            >
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[8px] bg-[#e2f2ef] text-[#055949] transition-colors group-hover:bg-[#1a9383] group-hover:text-white">
                    <FolderOpen className="h-4 w-4" />
                  </div>
                  <button
                    type="button"
                    aria-label={`Open ${client.name} in Explorer`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenFolderInExplorer(client.folderPath);
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-[#eef2f2] text-[#5d6b69] transition-colors hover:bg-[#1a9383] hover:text-white"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>

                <h3
                  className="truncate text-sm font-extrabold text-[#0d211e] group-hover:text-[#055949]"
                  title={client.name}
                >
                  {client.name}
                </h3>

                <p className="mt-1 text-xs font-medium tabular-nums text-[#5d6b69]">
                  {client.projectCount}{' '}
                  {client.projectCount === 1 ? 'project' : 'projects'} ·{' '}
                  {client.totalFileCount} {client.totalFileCount === 1 ? 'file' : 'files'}
                </p>
              </div>

              <div className="mt-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {client.designers.slice(0, 2).map((code) => (
                    <DesignerBadge
                      key={code}
                      code={code}
                      fullName={designerMappings[code]}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-medium text-[#a4a7aa]">
                  {formatRelativeDate(client.lastModifiedMs)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};

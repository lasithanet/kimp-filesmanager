import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Home,
  LayoutGrid,
  Settings,
  Users,
  FolderSync,
} from 'lucide-react';
import { AppUpdateStatus, ClientSummary, WorkspaceHierarchy } from '../shared/types';
import { BrandLogo } from './BrandLogo';

interface SidebarProps {
  hierarchy: WorkspaceHierarchy | null;
  activeKind:
    | 'home'
    | 'clients'
    | 'client'
    | 'project'
    | 'date'
    | 'folder'
    | 'uncategorized'
    | 'settings';
  activeClientId?: string;
  isWatching: boolean;
  onGoHome: () => void;
  onGoAllClients: () => void;
  onSelectClient: (client: ClientSummary) => void;
  onSelectRootFolder: () => void;
  onOpenSettings: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  hierarchy,
  activeKind,
  activeClientId,
  onGoHome,
  onGoAllClients,
  onSelectClient,
  onSelectRootFolder,
  onOpenSettings,
}) => {
  const [updateReady, setUpdateReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    window.kimp
      .getUpdateStatus()
      .then((status: AppUpdateStatus) => {
        if (mounted) setUpdateReady(status.state === 'downloaded');
      })
      .catch(() => {});
    const unsubscribe = window.kimp.onUpdateStatus((status) => {
      setUpdateReady(status.state === 'downloaded');
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);
  return (
    <aside className="flex h-full w-[264px] shrink-0 flex-col bg-[#e8eded] px-4 py-5">
      {/* Brand Logo */}
      <div className="mb-6 flex items-center justify-between px-1.5">
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 rounded-[8px] p-1 text-left transition-opacity hover:opacity-85"
          title="Back to All Clients"
        >
          <BrandLogo className="h-8 w-auto" />
        </button>
      </div>

      {/* Active Workspace Switcher Card */}
      <div className="mb-5 rounded-[12px] bg-[#dce5e4] p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#4c5f5c]">
            Workspace Root
          </span>
          <button
            type="button"
            onClick={onSelectRootFolder}
            className="inline-flex items-center gap-1 rounded-[6px] bg-[#1a9383] px-2 py-0.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#26a69a]"
          >
            <FolderSync className="h-3 w-3" />
            Switch
          </button>
        </div>
        <p
          className="mt-1.5 truncate text-sm font-bold text-[#055949]"
          title={hierarchy?.rootDir ?? 'No folder selected'}
        >
          {hierarchy?.rootName ?? 'No folder selected'}
        </p>
        {hierarchy && (
          <p className="mt-0.5 truncate text-[11px] text-[#5d6b69]" title={hierarchy.rootDir}>
            {hierarchy.rootDir}
          </p>
        )}
      </div>

      {/* Primary Navigation */}
      <nav className="mb-4 space-y-1">
        <button
          type="button"
          onClick={onGoHome}
          className={`flex w-full items-center gap-2.5 rounded-[8px] px-3 py-2.5 text-sm font-semibold transition-colors ${
            activeKind === 'home'
              ? 'bg-[#1a9383] text-white'
              : 'bg-transparent text-[#0d211e] hover:bg-[#dce5e4]'
          }`}
        >
          <Home className="h-4 w-4" />
          Home
        </button>

        <button
          type="button"
          onClick={onGoAllClients}
          className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-sm font-semibold transition-colors ${
            activeKind === 'clients'
              ? 'bg-[#1a9383] text-white'
              : 'bg-transparent text-[#0d211e] hover:bg-[#dce5e4]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <LayoutGrid className="h-4 w-4" />
            All Clients
          </span>
          {hierarchy && (
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                activeKind === 'clients'
                  ? 'bg-[#055949] text-white'
                  : 'bg-[#dce5e4] text-[#4c5f5c]'
              }`}
            >
              {hierarchy.clients.length}
            </span>
          )}
        </button>
      </nav>

      {/* Clients Quick Jump List */}
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-2 flex items-center justify-between px-2">
          <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5d6b69]">
            <Users className="h-3.5 w-3.5 text-[#a4a7aa]" />
            Clients
          </span>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto pr-1">
          {hierarchy && hierarchy.clients.length > 0 ? (
            hierarchy.clients.map((client) => {
              const isSelected = activeKind !== 'settings' && activeClientId === client.id;
              return (
                <button
                  key={client.id}
                  type="button"
                  onClick={() => onSelectClient(client)}
                  className={`flex w-full items-center justify-between gap-2 rounded-[8px] px-3 py-2 text-left text-[13px] font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[#1a9383] text-white'
                      : 'bg-transparent text-[#223734] hover:bg-[#dce5e4]'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <FolderOpen
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-white' : 'text-[#1a9383]'
                      }`}
                    />
                    <span className="truncate">{client.name}</span>
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                      isSelected
                        ? 'bg-[#055949] text-white'
                        : 'bg-[#dce5e4] text-[#5d6b69]'
                    }`}
                  >
                    {client.totalFileCount}
                  </span>
                </button>
              );
            })
          ) : (
            <p className="px-3 py-4 text-xs text-[#5d6b69]">
              No clients discovered yet.
            </p>
          )}
        </div>
      </div>

      {/* Bottom Settings Button */}
      <div className="mt-4 pt-2">
        <button
          type="button"
          onClick={onOpenSettings}
          className={`flex w-full items-center justify-between rounded-[8px] px-3 py-2.5 text-sm font-semibold transition-colors ${
            activeKind === 'settings'
              ? 'bg-[#1a9383] text-white'
              : 'bg-[#dce5e4] text-[#0d211e] hover:bg-[#cfdcd9]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="h-4 w-4" />
            Settings &amp; Profiles
          </span>
          {updateReady && (
            <span className="rounded-full bg-[#1a9383] px-2 py-0.5 text-[10px] font-bold text-white">
              Update
            </span>
          )}
        </button>
      </div>
    </aside>
  );
};

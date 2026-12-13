import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Trash2,
  FolderTree,
  Plus,
  Check,
  SlidersHorizontal,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { AppSettings, AppUpdateStatus, FolderTemplate } from '../shared/types';
import { sanitizeFolderName } from '../shared/parser';
import { DesignerBadge } from './Tooltip';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
}) => {
  // Designer profile form
  const [newCode, setNewCode] = useState('');
  const [newFullName, setNewFullName] = useState('');

  // New folder template form
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateFolders, setNewTemplateFolders] = useState('');

  // Add folder to existing template
  const [folderInputByTemplate, setFolderInputByTemplate] = useState<Record<string, string>>({});

  // App update status
  const [updateStatus, setUpdateStatus] = useState<AppUpdateStatus | null>(null);

  useEffect(() => {
    let mounted = true;
    window.kimp
      .getUpdateStatus()
      .then((status) => {
        if (mounted) setUpdateStatus(status);
      })
      .catch(() => {});
    const unsubscribe = window.kimp.onUpdateStatus((status) => {
      setUpdateStatus(status);
    });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const handleCheckForUpdates = async () => {
    setUpdateStatus((prev) => ({
      state: 'checking',
      currentVersion: prev?.currentVersion ?? '',
    }));
    try {
      const next = await window.kimp.checkForUpdates();
      setUpdateStatus(next);
    } catch {
      // Errors are delivered via updateStatus
    }
  };

  const formatUpdateStatusText = (status: AppUpdateStatus | null): string => {
    if (!status) return 'Check GitHub Releases for new versions.';
    switch (status.state) {
      case 'idle':
        return 'Updates download automatically in the background and install silently on restart.';
      case 'checking':
        return 'Checking GitHub Releases for updates...';
      case 'available':
        return `Version v${status.version} is available — downloading in the background...`;
      case 'downloading':
        return `Downloading v${status.version} in background (${status.percent}%)...`;
      case 'downloaded':
        return `Version v${status.version} is ready — restart to update automatically (no setup wizard).`;
      case 'not-available':
        return `Already Updated (v${status.currentVersion})`;
      case 'unavailable-dev':
        return `Already Updated (v${status.currentVersion}) · Dev preview`;
      case 'error':
        return 'Unable to reach update server right now.';
    }
  };

  const isCheckingOrDownloading =
    updateStatus?.state === 'checking' || updateStatus?.state === 'downloading';

  const handleAddDesigner = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = newCode.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
    const cleanName = newFullName.trim();
    if (cleanCode.length < 2 || !cleanName) return;

    await onUpdateSettings({
      designerMappings: {
        ...settings.designerMappings,
        [cleanCode]: cleanName,
      },
    });
    setNewCode('');
    setNewFullName('');
  };

  const handleRemoveDesigner = async (code: string) => {
    const next = { ...settings.designerMappings };
    delete next[code];
    await onUpdateSettings({ designerMappings: next });
  };

  const handleSelectActiveTemplate = async (templateId: string) => {
    await onUpdateSettings({ activeTemplateId: templateId });
  };

  const handleAddFolderToTemplate = async (template: FolderTemplate) => {
    const raw = folderInputByTemplate[template.id] ?? '';
    const clean = sanitizeFolderName(raw);
    if (!clean || template.folders.includes(clean)) return;

    const updated = settings.folderTemplates.map((t) =>
      t.id === template.id ? { ...t, folders: [...t.folders, clean] } : t
    );
    await onUpdateSettings({ folderTemplates: updated });
    setFolderInputByTemplate((prev) => ({ ...prev, [template.id]: '' }));
  };

  const handleRemoveFolderFromTemplate = async (template: FolderTemplate, folderName: string) => {
    if (template.folders.length <= 1) return;
    const updated = settings.folderTemplates.map((t) =>
      t.id === template.id
        ? { ...t, folders: t.folders.filter((f) => f !== folderName) }
        : t
    );
    await onUpdateSettings({ folderTemplates: updated });
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newTemplateName.trim();
    const folders = newTemplateFolders
      .split(',')
      .map((s) => sanitizeFolderName(s))
      .filter(Boolean);
    if (!cleanName || folders.length === 0) return;

    const id = `tpl-${Date.now()}`;
    const created: FolderTemplate = {
      id,
      name: cleanName,
      folders: Array.from(new Set(folders)),
    };
    await onUpdateSettings({
      folderTemplates: [...settings.folderTemplates, created],
      activeTemplateId: id,
    });
    setNewTemplateName('');
    setNewTemplateFolders('');
  };

  const handleDeleteTemplate = async (id: string) => {
    if (settings.folderTemplates.length <= 1) return;
    const nextTemplates = settings.folderTemplates.filter((t) => t.id !== id);
    const nextActive =
      settings.activeTemplateId === id ? nextTemplates[0].id : settings.activeTemplateId;
    await onUpdateSettings({
      folderTemplates: nextTemplates,
      activeTemplateId: nextActive,
    });
  };

  const designerEntries = Object.entries(settings.designerMappings).sort(([a], [b]) =>
    a.localeCompare(b)
  );

  return (
    <div className="mx-auto max-w-[920px] space-y-8 pb-10">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0d211e]">
          Settings &amp; Profiles
        </h1>
        <p className="mt-1 text-sm text-[#5d6b69]">
          Configure designer short-code mappings, standard project folder templates, and default
          browsing preferences. Saved locally on your machine.
        </p>
      </div>

      {/* Section 1: Designer Profile Mapping */}
      <section className="rounded-[12px] bg-white p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949]">
            <UserPlus className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#0d211e]">
              Designer Profile Mappings
            </h2>
            <p className="text-xs text-[#5d6b69]">
              Map 2–4 letter filename short codes to full designer names (shown on badge hover).
            </p>
          </div>
        </div>

        <form onSubmit={handleAddDesigner} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            type="text"
            maxLength={4}
            value={newCode}
            onChange={(e) => setNewCode(e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())}
            placeholder="Code (e.g. JD)"
            className="h-10 rounded-[8px] bg-[#e8eded] px-3.5 text-sm font-extrabold uppercase text-[#055949] placeholder:normal-case placeholder:font-medium placeholder-[#7f8c8a] focus:bg-[#edf7f5] sm:col-span-3"
          />
          <input
            type="text"
            value={newFullName}
            onChange={(e) => setNewFullName(e.target.value)}
            placeholder="Full Designer Name"
            className="h-10 rounded-[8px] bg-[#e8eded] px-3.5 text-sm font-semibold text-[#0d211e] placeholder-[#7f8c8a] focus:bg-[#edf7f5] sm:col-span-6"
          />
          <button
            type="submit"
            disabled={newCode.length < 2 || !newFullName.trim()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[8px] bg-[#1a9383] px-4 text-xs font-bold text-white transition-colors hover:bg-[#26a69a] disabled:bg-[#a4a7aa] sm:col-span-3"
          >
            <Plus className="h-4 w-4" />
            Save Designer
          </button>
        </form>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {designerEntries.map(([code, fullName]) => (
            <div
              key={code}
              className="flex items-center justify-between gap-3 rounded-[10px] bg-[#f4f6f6] px-4 py-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <DesignerBadge code={code} fullName={fullName} size="md" />
                <span className="truncate text-sm font-bold text-[#0d211e]">{fullName}</span>
              </div>
              <button
                type="button"
                aria-label={`Remove ${code}`}
                onClick={() => handleRemoveDesigner(code)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#e8eded] text-[#5d6b69] transition-colors hover:bg-[#ffe6e6] hover:text-[#9e1d23]"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: Standard Project Folder Templates */}
      <section className="rounded-[12px] bg-white p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949]">
            <FolderTree className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#0d211e]">
              Quick Subfolder Template Presets
            </h2>
            <p className="text-xs text-[#5d6b69]">
              Choose the active preset created by the one-click &ldquo;Create Standard Project
              Folders&rdquo; button.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {settings.folderTemplates.map((template) => {
            const isActive = template.id === settings.activeTemplateId;
            return (
              <div
                key={template.id}
                className={`rounded-[12px] p-4 transition-colors ${
                  isActive ? 'bg-[#e2f2ef]' : 'bg-[#f4f6f6]'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSelectActiveTemplate(template.id)}
                      className={`inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-bold transition-colors ${
                        isActive
                          ? 'bg-[#055949] text-white'
                          : 'bg-white text-[#0d211e] hover:bg-[#1a9383] hover:text-white'
                      }`}
                    >
                      {isActive && <Check className="h-3.5 w-3.5" />}
                      {isActive ? 'Active Default' : 'Set as Default'}
                    </button>
                    <h3 className="text-sm font-extrabold text-[#0d211e]">{template.name}</h3>
                  </div>

                  {settings.folderTemplates.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete ${template.name}`}
                      onClick={() => handleDeleteTemplate(template.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-white text-[#5d6b69] transition-colors hover:bg-[#ffe6e6] hover:text-[#9e1d23]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Folder Chips */}
                <div className="mb-3 flex flex-wrap gap-2">
                  {template.folders.map((folderName) => (
                    <span
                      key={folderName}
                      className="inline-flex items-center gap-1.5 rounded-[8px] bg-white px-3 py-1.5 text-xs font-bold text-[#055949]"
                    >
                      {folderName}
                      {template.folders.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${folderName}`}
                          onClick={() => handleRemoveFolderFromTemplate(template, folderName)}
                          className="text-[#a4a7aa] transition-colors hover:text-[#9e1d23]"
                        >
                          ×
                        </button>
                      )}
                    </span>
                  ))}
                </div>

                {/* Add folder inline */}
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={folderInputByTemplate[template.id] ?? ''}
                    onChange={(e) =>
                      setFolderInputByTemplate((prev) => ({
                        ...prev,
                        [template.id]: e.target.value,
                      }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFolderToTemplate(template);
                      }
                    }}
                    placeholder="Add subfolder (e.g. 05_Final_Delivery)"
                    className="h-9 flex-1 rounded-[8px] bg-white px-3 text-xs font-semibold text-[#0d211e] placeholder-[#a4a7aa]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddFolderToTemplate(template)}
                    className="h-9 rounded-[8px] bg-[#1a9383] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#26a69a]"
                  >
                    + Add Folder
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Create New Custom Template */}
        <form
          onSubmit={handleCreateTemplate}
          className="rounded-[12px] bg-[#f4f6f6] p-4 space-y-3"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#5d6b69]">
            Create Custom Preset
          </p>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
            <input
              type="text"
              value={newTemplateName}
              onChange={(e) => setNewTemplateName(e.target.value)}
              placeholder="Preset Name (e.g. Social Media Kit)"
              className="h-10 rounded-[8px] bg-white px-3 text-xs font-semibold text-[#0d211e] placeholder-[#7f8c8a] sm:col-span-4"
            />
            <input
              type="text"
              value={newTemplateFolders}
              onChange={(e) => setNewTemplateFolders(e.target.value)}
              placeholder="Comma-separated folders: 01_Raw, 02_Designs, 03_Exports"
              className="h-10 rounded-[8px] bg-white px-3 text-xs font-semibold text-[#0d211e] placeholder-[#7f8c8a] sm:col-span-5"
            />
            <button
              type="submit"
              disabled={!newTemplateName.trim() || !newTemplateFolders.trim()}
              className="h-10 rounded-[8px] bg-[#055949] px-4 text-xs font-bold text-white transition-colors hover:bg-[#1a9383] disabled:bg-[#a4a7aa] sm:col-span-3"
            >
              Create Preset
            </button>
          </div>
        </form>
      </section>

      {/* Section 3: Default Browsing Preferences */}
      <section className="rounded-[12px] bg-white p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#e2f2ef] text-[#055949]">
            <SlidersHorizontal className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-[#0d211e]">Default View Preferences</h2>
            <p className="text-xs text-[#5d6b69]">
              Control how files open inside Date and Folder views by default.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-[10px] bg-[#f4f6f6] px-4 py-3.5">
            <span className="text-xs font-bold text-[#0d211e]">Date File Grouping</span>
            <div className="inline-flex rounded-[8px] bg-[#e8eded] p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ defaultViewMode: 'grouped' })}
                className={`rounded-[6px] px-3 py-1 text-xs font-bold ${
                  settings.defaultViewMode === 'grouped'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c]'
                }`}
              >
                Grouped
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ defaultViewMode: 'flat' })}
                className={`rounded-[6px] px-3 py-1 text-xs font-bold ${
                  settings.defaultViewMode === 'flat'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c]'
                }`}
              >
                Flat
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-[10px] bg-[#f4f6f6] px-4 py-3.5">
            <span className="text-xs font-bold text-[#0d211e]">Default Layout</span>
            <div className="inline-flex rounded-[8px] bg-[#e8eded] p-1">
              <button
                type="button"
                onClick={() => onUpdateSettings({ defaultLayout: 'grid' })}
                className={`rounded-[6px] px-3 py-1 text-xs font-bold ${
                  settings.defaultLayout === 'grid'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c]'
                }`}
              >
                Grid
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ defaultLayout: 'list' })}
                className={`rounded-[6px] px-3 py-1 text-xs font-bold ${
                  settings.defaultLayout === 'list'
                    ? 'bg-[#1a9383] text-white'
                    : 'text-[#4c5f5c]'
                }`}
              >
                List
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Software Updates */}
      <section className="rounded-[12px] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${
                updateStatus?.state === 'not-available' || updateStatus?.state === 'downloaded'
                  ? 'bg-[#d4f2e7] text-[#055949]'
                  : 'bg-[#e2f2ef] text-[#055949]'
              }`}
            >
              {updateStatus?.state === 'not-available' ? (
                <Check className="h-5 w-5" />
              ) : (
                <RefreshCw className={`h-5 w-5 ${isCheckingOrDownloading ? 'animate-spin' : ''}`} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-[#0d211e]">Software Updates</h2>
                {updateStatus?.currentVersion && (
                  <span className="rounded-full bg-[#e8eded] px-2.5 py-0.5 text-[11px] font-bold text-[#4c5f5c] tabular-nums">
                    v{updateStatus.currentVersion}
                  </span>
                )}
                {updateStatus?.state === 'not-available' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#d4f2e7] px-2.5 py-0.5 text-[11px] font-bold text-[#055949]">
                    <Check className="h-3 w-3" />
                    Latest
                  </span>
                )}
              </div>
              <p
                className={`mt-0.5 text-xs ${
                  updateStatus?.state === 'not-available'
                    ? 'font-semibold text-[#055949]'
                    : 'text-[#5d6b69]'
                }`}
              >
                {formatUpdateStatusText(updateStatus)}
              </p>
              {updateStatus?.state === 'downloading' && (
                <div className="mt-2 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-[#e8eded]">
                  <div
                    className="h-full rounded-full bg-[#1a9383] transition-all duration-300"
                    style={{ width: `${Math.max(4, Math.min(100, updateStatus.percent))}%` }}
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {updateStatus?.state === 'downloaded' && (
              <button
                type="button"
                onClick={() => window.kimp.installUpdate()}
                className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#1a9383] px-4 text-xs font-bold text-white transition-colors hover:bg-[#055949]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restart &amp; Update
              </button>
            )}
            <button
              type="button"
              onClick={handleCheckForUpdates}
              disabled={isCheckingOrDownloading}
              className="inline-flex h-10 items-center gap-2 rounded-[8px] bg-[#055949] px-4 text-xs font-bold text-white transition-colors hover:bg-[#1a9383] disabled:bg-[#a4a7aa]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isCheckingOrDownloading ? 'animate-spin' : ''}`} />
              {isCheckingOrDownloading ? 'Checking...' : 'Check for Updates'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};

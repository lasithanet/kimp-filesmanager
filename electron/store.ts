import fs from 'node:fs/promises';
import path from 'node:path';
import { AppSettings } from '../src/shared/types';

export const DEFAULT_SETTINGS: AppSettings = {
  lastRootDir: null,
  recentRootDirs: [],
  designerMappings: {},
  folderTemplates: [
    {
      id: 'standard-project',
      name: 'Standard Project Folders',
      folders: ['01_Source', '02_Exports', '03_Assets', '04_References'],
    },
    {
      id: 'motion-video',
      name: 'Motion & Video Pack',
      folders: ['01_Project_Files', '02_Footage', '03_Audio', '04_Renders', '05_Assets'],
    },
    {
      id: 'print-production',
      name: 'Print & Packaging',
      folders: ['01_Working_Files', '02_Print_Ready_PDF', '03_Mockups', '04_Client_Assets'],
    },
  ],
  activeTemplateId: 'standard-project',
  defaultViewMode: 'grouped',
  defaultLayout: 'grid',
  userCreatedFolders: [],
  userCreatedProjects: [],
  canvaProjectIds: [],
};

export class ConfigStore {
  private readonly filePath: string;
  private cache: AppSettings | null = null;

  constructor(configFilePath: string) {
    this.filePath = configFilePath;
  }

  async load(): Promise<AppSettings> {
    if (this.cache) return this.cache;

    try {
      const raw = await fs.readFile(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      this.cache = this.mergeWithDefaults(parsed);
      return this.cache;
    } catch {
      this.cache = structuredClone(DEFAULT_SETTINGS);
      return this.cache;
    }
  }

  async update(partial: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.load();
    const next = this.mergeWithDefaults({
      ...current,
      ...partial,
      designerMappings:
        partial.designerMappings !== undefined
          ? partial.designerMappings
          : current.designerMappings,
      folderTemplates:
        partial.folderTemplates !== undefined
          ? partial.folderTemplates
          : current.folderTemplates,
      recentRootDirs:
        partial.recentRootDirs !== undefined
          ? partial.recentRootDirs
          : current.recentRootDirs,
      canvaProjectIds:
        partial.canvaProjectIds !== undefined
          ? partial.canvaProjectIds
          : current.canvaProjectIds,
      userCreatedProjects:
        partial.userCreatedProjects !== undefined
          ? partial.userCreatedProjects
          : current.userCreatedProjects,
    });

    // Automatically push lastRootDir into recentRootDirs when updated
    if (partial.lastRootDir) {
      const normalized = path.resolve(partial.lastRootDir);
      next.lastRootDir = normalized;
      const deduped = [
        normalized,
        ...next.recentRootDirs.filter(
          (dir) => dir.toLowerCase() !== normalized.toLowerCase()
        ),
      ].slice(0, 8);
      next.recentRootDirs = deduped;
    }

    this.cache = next;
    await this.persist(next);
    return next;
  }

  private mergeWithDefaults(input: Partial<AppSettings>): AppSettings {
    const designerMappings: Record<string, string> = {
      ...DEFAULT_SETTINGS.designerMappings,
      ...(input.designerMappings ?? {}),
    };

    // If user intentionally supplied a custom designerMappings object (even deleting entries), honor it
    const finalMappings =
      input.designerMappings && typeof input.designerMappings === 'object'
        ? input.designerMappings
        : designerMappings;

    const templates =
      Array.isArray(input.folderTemplates) && input.folderTemplates.length > 0
        ? input.folderTemplates
        : structuredClone(DEFAULT_SETTINGS.folderTemplates);

    const activeTemplateId =
      typeof input.activeTemplateId === 'string' &&
      templates.some((t) => t.id === input.activeTemplateId)
        ? input.activeTemplateId
        : templates[0].id;

    return {
      lastRootDir: typeof input.lastRootDir === 'string' ? input.lastRootDir : null,
      recentRootDirs: Array.isArray(input.recentRootDirs)
        ? input.recentRootDirs.filter((x): x is string => typeof x === 'string')
        : [],
      designerMappings: finalMappings,
      folderTemplates: templates,
      activeTemplateId,
      defaultViewMode: input.defaultViewMode === 'flat' ? 'flat' : 'grouped',
      defaultLayout: input.defaultLayout === 'list' ? 'list' : 'grid',
      userCreatedFolders: Array.isArray(input.userCreatedFolders)
        ? input.userCreatedFolders.filter((x): x is string => typeof x === 'string')
        : [],
      userCreatedProjects: Array.isArray(input.userCreatedProjects)
        ? input.userCreatedProjects.filter(
            (p): p is NonNullable<AppSettings['userCreatedProjects']>[number] =>
              Boolean(
                p &&
                  typeof p === 'object' &&
                  typeof p.clientName === 'string' &&
                  typeof p.projectName === 'string' &&
                  typeof p.folderPath === 'string' &&
                  typeof p.dateStr === 'string'
              )
          )
        : [],
      canvaProjectIds: Array.isArray(input.canvaProjectIds)
        ? Array.from(new Set(input.canvaProjectIds.filter((x): x is string => typeof x === 'string')))
        : [],
    };
  }

  private async persist(data: AppSettings): Promise<void> {
    const dir = path.dirname(this.filePath);
    await fs.mkdir(dir, { recursive: true });
    const tmpPath = `${this.filePath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
    await fs.rename(tmpPath, this.filePath);
  }
}

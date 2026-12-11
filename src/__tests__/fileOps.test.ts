import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { scanWorkspaceDirectory } from '../../electron/scanner';
import { buildWorkspaceHierarchy } from '../shared/hierarchy';
import {
  createPhysicalFolder,
  createProjectHierarchy,
  createTemplateFolders,
  duplicateAndBumpFile,
  organizeDirectoryByFileType,
  renameFilesWithAssistant,
  resolveProjectHierarchyPath,
  undoOrganizeOperation,
} from '../../electron/fileOps';
import { ConfigStore } from '../../electron/store';

async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

describe('filesystem engine, fileOps, and ConfigStore integration', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kimp-test-'));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('scans file-first bottom-up: parses structured names, excludes non-matching files & empty/invalid folders, and preserves user-created folders inside valid parents', async () => {
    const clientDir = path.join(tmpDir, 'PrintsAndVinyl');
    const nestedJpgDir = path.join(clientDir, 'JPG');
    const userCreatedEmptyDir = path.join(clientDir, '01_Source');
    const emptyStrayFolder = path.join(tmpDir, 'RandomEmptyFolder');
    const nonMatchingFolder = path.join(tmpDir, 'PersonalPhotos');

    await fs.mkdir(nestedJpgDir, { recursive: true });
    await fs.mkdir(userCreatedEmptyDir, { recursive: true });
    await fs.mkdir(emptyStrayFolder, { recursive: true });
    await fs.mkdir(nonMatchingFolder, { recursive: true });

    // Valid structured file nested inside PrintsAndVinyl/JPG/
    await fs.writeFile(
      path.join(
        nestedJpgDir,
        "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-03-Dec-2026-V1-R1.jpg"
      ),
      'jpg-data'
    );
    // Non-matching files that must be strictly excluded
    await fs.writeFile(path.join(clientDir, 'rough-sketch.png'), 'png-data');
    await fs.writeFile(path.join(nonMatchingFolder, 'vacation_01.jpg'), 'vacation-data');
    await fs.writeFile(path.join(tmpDir, 'root-notes.txt'), 'notes');
    await fs.writeFile(path.join(clientDir, '.DS_Store'), 'junk');
    await fs.writeFile(path.join(clientDir, 'Thumbs.db'), 'junk');

    const res = await scanWorkspaceDirectory(tmpDir, {
      userCreatedFolders: [userCreatedEmptyDir],
    });

    // Only the 1 valid structured file is returned
    expect(res.files).toHaveLength(1);
    expect(res.files[0].parsed?.clientName).toBe('PrintsAndVinyl');
    expect(res.unmatchedFiles).toHaveLength(3);
    expect(res.totalScannedFiles).toBe(4); // ignores .DS_Store & Thumbs.db
    expect(res.ignoredFileCount).toBe(3);

    // Valid folders: PrintsAndVinyl (has nested valid file), JPG (has valid file), and 01_Source (user-created inside valid parent)
    // Excluded folders: RandomEmptyFolder, PersonalPhotos (only non-matching files)
    const folderNames = res.folders.map((f) => f.name).sort();
    expect(folderNames).toEqual(['01_Source', 'JPG', 'PrintsAndVinyl']);

    // If a root folder has ZERO matching files, even userCreatedFolders inside it are excluded
    const emptyRes = await scanWorkspaceDirectory(nonMatchingFolder);
    expect(emptyRes.files).toHaveLength(0);
    expect(emptyRes.folders).toHaveLength(0);

    // Underscore & trailing-delimiter project folder prefix + optional dimensions & no V/R
    const prefixFolder = path.join(tmpDir, "Acme_Summer Banner_");
    await fs.mkdir(prefixFolder, { recursive: true });
    await fs.writeFile(
      path.join(prefixFolder, 'Acme_Summer Banner_8.5x11in_LM_09-Dec-2026.pdf'),
      'pdf-data'
    );
    const prefixRes = await scanWorkspaceDirectory(tmpDir);
    expect(prefixRes.files.some((f) => f.parsed?.dimensions === '8.5x11in')).toBe(true);
    expect(prefixRes.folders.some((f) => f.name === 'Acme_Summer Banner_')).toBe(true);
  });

  it('ignores year/month/date ancestor folders when resolving Client/Project names and physical folders', async () => {
    const nestedProjectDir = path.join(
      tmpDir,
      '2026',
      'December 2026',
      'PrintsAndVinyl',
      "Talkin' Tacos",
      '02_Exports'
    );
    const dateOnlyDir = path.join(tmpDir, '2025', 'dec-2026', 'march');
    await fs.mkdir(nestedProjectDir, { recursive: true });
    await fs.mkdir(dateOnlyDir, { recursive: true });

    await fs.writeFile(
      path.join(nestedProjectDir, 'Front-Back-LM-03-Dec-2026-V1.png'),
      'png-data'
    );
    await fs.writeFile(
      path.join(dateOnlyDir, 'NordicBrew-Winter Can-LM-05-Dec-2026.ai'),
      'ai-data'
    );

    const scan = await scanWorkspaceDirectory(tmpDir);
    const h = buildWorkspaceHierarchy(scan);

    const clientNames = h.clients.map((c) => c.name).sort();
    expect(clientNames).toEqual(['NordicBrew', 'PrintsAndVinyl']);

    const pv = h.clients.find((c) => c.name === 'PrintsAndVinyl')!;
    expect(pv.hasPhysicalFolder).toBe(true);
    expect(path.basename(pv.folderPath)).toBe('PrintsAndVinyl');
    expect(pv.projects[0].name).toBe("Talkin' Tacos");
    expect(pv.projects[0].hasDedicatedFolder).toBe(true);
    expect(path.basename(pv.projects[0].folderPath)).toBe("Talkin' Tacos");
  });

  it('creates custom folders and standard project folder templates cleanly', async () => {
    const created = await createPhysicalFolder(tmpDir, '05_Feedback');
    expect(created.alreadyExisted).toBe(false);
    expect(await exists(path.join(tmpDir, '05_Feedback'))).toBe(true);

    const tpl1 = await createTemplateFolders(tmpDir, [
      '01_Source',
      '02_Exports',
      '03_Assets',
      '04_References',
    ]);
    expect(tpl1.created).toEqual(['01_Source', '02_Exports', '03_Assets', '04_References']);
    expect(tpl1.existed).toEqual([]);

    const tpl2 = await createTemplateFolders(tmpDir, [
      '01_Source',
      '02_Exports',
      '03_Assets',
      '04_References',
    ]);
    expect(tpl2.created).toEqual([]);
    expect(tpl2.existed).toHaveLength(4);
  });

  it('duplicates & bumps both Revision (V1-R2) and Version (V2-R1) with today date without overwriting', async () => {
    const src = path.join(tmpDir, 'Acme-Hero Banner-LM-01-Dec-2026-V1-R1.psd');
    await fs.writeFile(src, 'original-psd');

    const fixedToday = new Date(2026, 11, 9); // 09-Dec-2026
    const revBump1 = await duplicateAndBumpFile(src, 'revision', fixedToday);
    expect(revBump1.newName).toBe('Acme-Hero Banner-LM-09-Dec-2026-V1-R2.psd');
    expect(await fs.readFile(revBump1.newPath, 'utf-8')).toBe('original-psd');

    // Second revision bump from same V1-R1 must NOT overwrite V1-R2; bumps to V1-R3!
    const revBump2 = await duplicateAndBumpFile(src, 'revision', fixedToday);
    expect(revBump2.newName).toBe('Acme-Hero Banner-LM-09-Dec-2026-V1-R3.psd');

    // Version bump produces V2-R1 with today's date
    const verBump = await duplicateAndBumpFile(src, 'version', fixedToday);
    expect(verBump.newName).toBe('Acme-Hero Banner-LM-09-Dec-2026-V2-R1.psd');
  });

  it('organizes loose files by uppercase extension without touching subfolders, handles collisions safely, and undoes completely', async () => {
    // Existing subfolder that must NOT be touched
    const existingSub = path.join(tmpDir, '01_Source');
    await fs.mkdir(existingSub, { recursive: true });
    await fs.writeFile(path.join(existingSub, 'nested.jpg'), 'keep-nested');

    // Pre-existing JPG folder with a colliding file name!
    const existingJpgDir = path.join(tmpDir, 'JPG');
    await fs.mkdir(existingJpgDir, { recursive: true });
    await fs.writeFile(path.join(existingJpgDir, 'photo.jpg'), 'preexisting-jpg');

    // Loose files in tmpDir
    await fs.writeFile(path.join(tmpDir, 'photo.jpg'), 'new-loose-jpg');
    await fs.writeFile(path.join(tmpDir, 'banner.jpg'), 'banner-jpg');
    await fs.writeFile(path.join(tmpDir, 'logo.png'), 'logo-png');
    await fs.writeFile(path.join(tmpDir, 'layout.ai'), 'layout-ai');

    const org = await organizeDirectoryByFileType(tmpDir);
    expect(org.moves).toHaveLength(4);
    expect(org.collisionCount).toBe(1);
    expect(org.folderCounts).toEqual({ JPG: 2, PNG: 1, AI: 1 });
    // JPG existed beforehand, only PNG and AI should be marked newly created!
    expect(org.createdFolders.map((p) => path.basename(p)).sort()).toEqual(['AI', 'PNG']);

    // Verify pre-existing photo.jpg was NOT overwritten and colliding file became photo_1.jpg
    expect(await fs.readFile(path.join(existingJpgDir, 'photo.jpg'), 'utf-8')).toBe(
      'preexisting-jpg'
    );
    expect(await fs.readFile(path.join(existingJpgDir, 'photo_1.jpg'), 'utf-8')).toBe(
      'new-loose-jpg'
    );
    expect(await exists(path.join(tmpDir, 'PNG', 'logo.png'))).toBe(true);
    expect(await exists(path.join(tmpDir, 'AI', 'layout.ai'))).toBe(true);
    expect(await exists(path.join(existingSub, 'nested.jpg'))).toBe(true);

    // One-Click Undo!
    const undo = await undoOrganizeOperation(org);
    expect(undo.restoredCount).toBe(4);
    expect(undo.removedFolders.map((p) => path.basename(p)).sort()).toEqual(['AI', 'PNG']);

    // Original files restored with exact content, pre-existing JPG folder still intact!
    expect(await fs.readFile(path.join(tmpDir, 'photo.jpg'), 'utf-8')).toBe('new-loose-jpg');
    expect(await fs.readFile(path.join(existingJpgDir, 'photo.jpg'), 'utf-8')).toBe(
      'preexisting-jpg'
    );
    expect(await exists(path.join(tmpDir, 'PNG'))).toBe(false);
    expect(await exists(path.join(tmpDir, 'AI'))).toBe(false);
    expect(await exists(existingJpgDir)).toBe(true);
  });

  it('renames and copies files via Smart Naming Assistant', async () => {
    const rawFile = path.join(tmpDir, 'draft_image.png');
    await fs.writeFile(rawFile, 'pixels');

    const renamed = await renameFilesWithAssistant([
      {
        sourcePath: rawFile,
        targetDir: tmpDir,
        clientName: 'PrintsAndVinyl',
        projectName: "Talkin' Tacos Menu",
        designerCode: 'LM',
        dateStr: '09-Dec-2026',
        version: 1,
        revision: 1,
        mode: 'rename',
      },
    ]);

    expect(renamed[0].newName).toBe("PrintsAndVinyl-Talkin' Tacos Menu-LM-09-Dec-2026-V1-R1.png");
    expect(await exists(rawFile)).toBe(false);
    expect(await exists(renamed[0].newPath)).toBe(true);
  });

  it('persists settings & default folder templates in ConfigStore', async () => {
    const cfgPath = path.join(tmpDir, 'kimp-config.json');
    const store1 = new ConfigStore(cfgPath);
    const initial = await store1.load();
    expect(initial.designerMappings).toEqual({});
    expect(initial.folderTemplates[0].folders).toEqual([
      '01_Source',
      '02_Exports',
      '03_Assets',
      '04_References',
    ]);

    await store1.update({
      lastRootDir: tmpDir,
      designerMappings: { ...initial.designerMappings, AK: 'Amaya Perera' },
    });

    const store2 = new ConfigStore(cfgPath);
    const reloaded = await store2.load();
    expect(reloaded.lastRootDir).toBe(path.resolve(tmpDir));
    expect(reloaded.recentRootDirs[0]).toBe(path.resolve(tmpDir));
    expect(reloaded.designerMappings.AK).toBe('Amaya Perera');
  });

  it('creates project folder hierarchy [Year]/[Month]/[Date]/[Client]/[Project], fuzzy-reuses existing folders, supports custom subfolders, and surfaces new empty projects', async () => {
    // 1. Fresh workspace falls back to standard formats: YYYY / MMMM-YYYY / DD-MMMM-YYYY / Client / Project
    const fresh = await createProjectHierarchy({
      rootDir: tmpDir,
      clientName: 'AcmeStudio',
      projectName: 'Spring Campaign',
      dateStr: '01-Mar-2026',
      customSubfolders: ['01_Source', '02_Exports', 'Print Ready'],
    });

    expect(fresh.alreadyExisted).toBe(false);
    expect(fresh.projectPath).toBe(
      path.join(tmpDir, '2026', 'March-2026', '01-March-2026', 'AcmeStudio', 'Spring Campaign')
    );
    expect(await exists(fresh.projectPath)).toBe(true);
    expect(await exists(path.join(fresh.projectPath, '01_Source'))).toBe(true);
    expect(await exists(path.join(fresh.projectPath, '02_Exports'))).toBe(true);
    expect(await exists(path.join(fresh.projectPath, 'Print Ready'))).toBe(true);
    expect(fresh.customSubfoldersCreated).toEqual(['01_Source', '02_Exports', 'Print Ready']);

    // 2. Fuzzy reuse of existing shorthand Month/Date/Client folders (e.g. Sept-2026 / 1sept26 / LondonFlagShop)
    const fuzzyClientDir = path.join(tmpDir, '2026', 'Sept-2026', '1sept26', 'LondonFlagShop');
    await fs.mkdir(fuzzyClientDir, { recursive: true });

    const preview = await resolveProjectHierarchyPath({
      rootDir: tmpDir,
      clientName: 'londonflagshop',
      projectName: 'Autumn Banner',
      dateStr: '01-Sep-2026',
    });
    expect(preview.levels.map((l) => ({ level: l.level, name: l.name, reused: l.reused }))).toEqual([
      { level: 'year', name: '2026', reused: true },
      { level: 'month', name: 'Sept-2026', reused: true },
      { level: 'date', name: '1sept26', reused: true },
      { level: 'client', name: 'LondonFlagShop', reused: true },
      { level: 'project', name: 'Autumn Banner', reused: false },
    ]);

    const reusedRes = await createProjectHierarchy({
      rootDir: tmpDir,
      clientName: 'londonflagshop',
      projectName: 'Autumn Banner',
      dateStr: '01-Sep-2026',
    });
    expect(reusedRes.projectPath).toBe(path.join(fuzzyClientDir, 'Autumn Banner'));
    expect(await exists(reusedRes.projectPath)).toBe(true);
    // Did NOT create a duplicate September-2026 or 01-September-2026 folder
    expect(await exists(path.join(tmpDir, '2026', 'September-2026'))).toBe(false);
    expect(await exists(path.join(tmpDir, '2026', 'Sept-2026', '01-September-2026'))).toBe(false);

    // 3. When workspace root itself IS the Year folder (e.g. `.../2026`), reuse it without creating `2026/2026`
    const yearRoot = path.join(tmpDir, '2026');
    const dec11Client = path.join(yearRoot, 'December-2026', '11-Dec', 'LondonFlagShop');
    await fs.mkdir(dec11Client, { recursive: true });

    const inYearRoot = await createProjectHierarchy({
      rootDir: yearRoot,
      clientName: 'LondonFlagShop',
      projectName: 'Test Project',
      dateStr: '11-Dec-2026',
    });
    expect(inYearRoot.projectPath).toBe(path.join(dec11Client, 'Test Project'));
    expect(await exists(path.join(yearRoot, '2026'))).toBe(false);

    // 4. Empty newly created project + its custom subfolders are surfaced in scanner + hierarchy
    const scan = await scanWorkspaceDirectory(tmpDir, {
      userCreatedFolders: [
        ...fresh.levels.map((l) => l.fullPath),
        ...fresh.createdPaths,
      ],
      userCreatedProjects: [
        {
          clientName: fresh.clientName,
          projectName: fresh.projectName,
          folderPath: fresh.projectPath,
          dateStr: fresh.dateStr,
          createdAt: Date.now(),
        },
      ],
    });
    const h = buildWorkspaceHierarchy(scan);
    const acme = h.clients.find((c) => c.name === 'AcmeStudio');
    expect(acme).toBeDefined();
    expect(acme?.projects).toHaveLength(1);
    expect(acme?.projects[0].name).toBe('Spring Campaign');
    expect(acme?.projects[0].customSubfolders.map((f) => f.name).sort()).toEqual([
      '01_Source',
      '02_Exports',
      'Print Ready',
    ]);
  });
});

import { describe, it, expect } from 'vitest';
import { buildWorkspaceHierarchy, searchWorkspace } from '../shared/hierarchy';
import { parseCreativeFilename } from '../shared/parser';
import { ScannedFile, ScannedFolder, WorkspaceScanResult } from '../shared/types';

function makeFile(root: string, relPath: string, mtimeMs = 1000): ScannedFile {
  const parts = relPath.split('/');
  const name = parts[parts.length - 1];
  const relParent = parts.slice(0, -1).join('/');
  const parentDir = relParent ? `${root}/${relParent}` : root;
  const fullPath = `${root}/${relPath}`;
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '';
  return {
    id: fullPath,
    name,
    fullPath,
    relativePath: relPath,
    parentDir,
    relativeParentDir: relParent,
    extension: ext,
    extensionUpper: ext.toUpperCase(),
    isSupportedExtension: true,
    isImagePreviewable: ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext),
    size: 4096,
    mtimeMs,
    birthtimeMs: mtimeMs,
    parsed: parseCreativeFilename(name),
  };
}

function makeFolder(root: string, relPath: string, isUserCreated = false): ScannedFolder {
  const parts = relPath.split('/');
  const name = parts[parts.length - 1];
  const relParent = parts.slice(0, -1).join('/');
  return {
    name,
    fullPath: `${root}/${relPath}`,
    relativePath: relPath,
    parentDir: relParent ? `${root}/${relParent}` : root,
    relativeParentDir: relParent,
    mtimeMs: 1000,
    directFileCount: 0,
    directSubfolderCount: 0,
    totalFileCount: 0,
    isUserCreated,
  };
}

describe('buildWorkspaceHierarchy & searchWorkspace (strict file-first)', () => {
  const root = 'D:/Workspace';

  const scan: WorkspaceScanResult = {
    rootDir: root,
    rootName: 'Workspace',
    scannedAt: Date.now(),
    totalScannedFiles: 5,
    ignoredFileCount: 2,
    folders: [
      makeFolder(root, 'PrintsAndVinyl'),
      makeFolder(root, 'PrintsAndVinyl/01_Source', true),
      makeFolder(root, 'PrintsAndVinyl/02_Exports'),
      // Even if a stray folder somehow appeared in scan.folders with 0 files, hierarchy must NOT create a Client card for it
      makeFolder(root, 'EmptyNewClient'),
    ],
    files: [
      makeFile(
        root,
        "PrintsAndVinyl/PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-01-Dec-2026-V1-R1.ai",
        100
      ),
      makeFile(
        root,
        "PrintsAndVinyl/PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-03-Dec-2026-V1-R2.png",
        200
      ),
      makeFile(
        root,
        "PrintsAndVinyl/02_Exports/PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-AK-03-Dec-2026-V2-R1.jpg",
        300
      ),
      makeFile(root, 'PrintsAndVinyl/loose_reference_photo.png', 250),
      makeFile(root, 'root_unmatched_note.pdf', 150),
    ],
  };

  it('only creates Client cards from valid parsed files and excludes uncategorized/empty folders', () => {
    const h = buildWorkspaceHierarchy(scan);

    // Strictly only PrintsAndVinyl — EmptyNewClient has 0 valid parsed files and must NOT appear!
    expect(h.clients).toHaveLength(1);
    expect(h.rootUncategorizedFiles).toHaveLength(0);
    expect(h.totalUncategorizedFiles).toBe(0);

    const pv = h.clients[0];
    expect(pv.name).toBe('PrintsAndVinyl');
    expect(pv.projectCount).toBe(1);
    expect(pv.structuredFileCount).toBe(3);
    expect(pv.totalFileCount).toBe(3);
    expect(pv.customSubfolders.map((f) => f.name)).toEqual(['01_Source', '02_Exports']);

    const project = pv.projects[0];
    expect(project.name).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
    expect(project.latestVersionLabel).toBe('Latest: V2 • R1');
    expect(project.designers).toEqual(['AK', 'LM']);
    expect(project.extensions).toEqual(['AI', 'JPG', 'PNG']);
    expect(project.dateRangeLabel).toBe('01-Dec-2026 – 03-Dec-2026');

    // Dates sorted newest-first
    expect(project.dates.map((d) => d.dateStr)).toEqual(['03-Dec-2026', '01-Dec-2026']);

    const dec03 = project.dates[0];
    expect(dec03.fileCount).toBe(2);
    expect(dec03.highestLabel).toBe('V2 • R1');
    expect(dec03.versions.map((v) => v.label)).toEqual(['Version 02', 'Version 01']);
    expect(dec03.versions[0].revisions[0].label).toBe('Revision 01');
  });

  it('filters by client/project word-prefix search, designer, file type, and date', () => {
    const h = buildWorkspaceHierarchy(scan);
    const mappings = { LM: 'Lasitha Madhusanka', AK: 'Amaya Perera' };

    // First letter of 2nd word in project name ("Tacos" / "Towel") matches, while middle-of-word letter does not
    const bySecondWordStart = searchWorkspace(
      h,
      scan.files,
      { search: 't', designer: '', fileType: '', date: '' },
      mappings
    );
    expect(bySecondWordStart.projects).toHaveLength(1);
    expect(bySecondWordStart.files.length).toBeGreaterThan(0);

    const byMiddleLetter = searchWorkspace(
      h,
      scan.files,
      { search: 'z', designer: '', fileType: '', date: '' },
      mappings
    );
    expect(byMiddleLetter.clients).toHaveLength(0);
    expect(byMiddleLetter.projects).toHaveLength(0);
    expect(byMiddleLetter.files).toHaveLength(0);

    const byTypeAndDate = searchWorkspace(
      h,
      scan.files,
      { search: '', designer: 'AK', fileType: 'JPG', date: '03-Dec-2026' },
      mappings
    );
    expect(byTypeAndDate.files).toHaveLength(1);
    expect(byTypeAndDate.files[0].parsed?.version).toBe(2);
  });

  it('keeps organized extension folders visible in customSubfolders even when a single-file project lives inside one', () => {
    const organizedScan: WorkspaceScanResult = {
      rootDir: root,
      rootName: 'Workspace',
      scannedAt: Date.now(),
      totalScannedFiles: 2,
      ignoredFileCount: 0,
      folders: [
        makeFolder(root, 'PrintsAndVinyl'),
        makeFolder(root, 'PrintsAndVinyl/PDF'),
        makeFolder(root, 'PrintsAndVinyl/AI'),
      ],
      files: [
        makeFile(
          root,
          'PrintsAndVinyl/PDF/PrintsAndVinyl-Summer Promo-LM-28-Nov-2026-V1-R1.pdf',
          100
        ),
        makeFile(
          root,
          'PrintsAndVinyl/AI/PrintsAndVinyl-Main Logo-LM-03-Dec-2026-V1-R1.ai',
          200
        ),
      ],
    };

    const h = buildWorkspaceHierarchy(organizedScan);
    const pv = h.clients.find((c) => c.name === 'PrintsAndVinyl')!;
    expect(pv.projects).toHaveLength(2);
    expect(pv.customSubfolders.map((f) => f.name)).toEqual(['AI', 'PDF']);
  });

  it('groups Base (V1 without R#) and Standard / Unversioned (no V# or R#) files cleanly and collects dimensionsList', () => {
    const optScan: WorkspaceScanResult = {
      rootDir: root,
      rootName: 'Workspace',
      scannedAt: Date.now(),
      totalScannedFiles: 4,
      ignoredFileCount: 0,
      folders: [
        makeFolder(root, "PrintsAndVinyl-Talkin' Tacos_"),
      ],
      files: [
        makeFile(
          root,
          "PrintsAndVinyl-Talkin' Tacos_/PrintsAndVinyl-Talkin' Tacos-1080x1350px-LM-03-Dec-2026-V1-R1.psd",
          100
        ),
        makeFile(
          root,
          "PrintsAndVinyl-Talkin' Tacos_/PrintsAndVinyl-Talkin' Tacos-8.5x11in-LM-03-Dec-2026-V1.png",
          200
        ),
        makeFile(
          root,
          "PrintsAndVinyl-Talkin' Tacos_/PrintsAndVinyl-Talkin' Tacos-4x8ft-LM-03-Dec-2026.webp",
          300
        ),
      ],
    };

    const h = buildWorkspaceHierarchy(optScan);
    expect(h.clients).toHaveLength(1);
    const project = h.clients[0].projects[0];
    expect(project.hasDedicatedFolder).toBe(true);
    expect(project.dimensionsList).toEqual(['4x8ft', '8.5x11in', '1080x1350px']);

    const dec03 = project.dates[0];
    expect(dec03.dimensionsList).toEqual(['4x8ft', '8.5x11in', '1080x1350px']);
    expect(dec03.versions.map((v) => v.label)).toEqual([
      'Standard',
      'Version 01',
    ]);
    // Inside Standard: Base; inside Version 01: Revision 01 and Base!
    expect(dec03.versions[0].revisions[0].label).toBe('Base');
    expect(dec03.versions[1].revisions.map((r) => r.label)).toEqual([
      'Revision 01',
      'Base',
    ]);
  });

  it('assigns scan.unmatchedFiles to project.uncategorizedFiles, client.directUncategorizedFiles, and rootUncategorizedFiles', () => {
    const uncatScan: WorkspaceScanResult = {
      rootDir: root,
      rootName: 'Workspace',
      scannedAt: Date.now(),
      totalScannedFiles: 6,
      ignoredFileCount: 4,
      folders: [
        makeFolder(root, 'PrintsAndVinyl'),
        makeFolder(root, "PrintsAndVinyl/Talkin' Tacos"),
        makeFolder(root, 'PrintsAndVinyl/04_References'),
        makeFolder(root, 'OtherUnmatched'),
      ],
      files: [
        makeFile(
          root,
          "PrintsAndVinyl/Talkin' Tacos/PrintsAndVinyl-Talkin' Tacos-LM-09-Dec-2026-V1.ai",
          100
        ),
        makeFile(
          root,
          'PrintsAndVinyl/PrintsAndVinyl-Second Project-LM-09-Dec-2026-V1.ai',
          150
        ),
      ],
      unmatchedFiles: [
        makeFile(root, "PrintsAndVinyl/Talkin' Tacos/rough-sketch.jpg", 200),
        makeFile(root, "PrintsAndVinyl/Talkin' Tacos/Refs/inspo.png", 210),
        makeFile(root, 'PrintsAndVinyl/04_References/brand-guide.pdf', 220),
        makeFile(root, 'OtherUnmatched/stray-file.psd', 230),
      ],
    };

    const h = buildWorkspaceHierarchy(uncatScan);
    expect(h.totalUncategorizedFiles).toBe(4);
    expect(h.rootUncategorizedFiles.map((f) => f.name)).toEqual(['stray-file.psd']);

    const pv = h.clients[0];
    expect(pv.directUncategorizedFiles.map((f) => f.name)).toEqual(['brand-guide.pdf']);

    const talkinTacos = pv.projects.find((p) => p.name === "Talkin' Tacos")!;
    expect(talkinTacos.uncategorizedFiles.map((f) => f.name).sort()).toEqual([
      'inspo.png',
      'rough-sketch.jpg',
    ]);
  });

  it('updates folderPath and merges subfolders when a newer date location is created for an existing project', () => {
    const multiDateScan: WorkspaceScanResult = {
      rootDir: root,
      rootName: 'Workspace',
      scannedAt: Date.now(),
      totalScannedFiles: 1,
      ignoredFileCount: 0,
      folders: [
        makeFolder(root, '2026'),
        makeFolder(root, '2026/December 2026'),
        makeFolder(root, '2026/December 2026/03-Dec-2026'),
        makeFolder(root, '2026/December 2026/03-Dec-2026/Cat'),
        makeFolder(root, '2026/December 2026/03-Dec-2026/Cat/bat'),
        makeFolder(root, '2026/December 2026/14-Dec-2026', true),
        makeFolder(root, '2026/December 2026/14-Dec-2026/Cat', true),
        makeFolder(root, '2026/December 2026/14-Dec-2026/Cat/bat', true),
        makeFolder(root, '2026/December 2026/14-Dec-2026/Cat/bat/01_Source', true),
      ],
      files: [
        makeFile(
          root,
          '2026/December 2026/03-Dec-2026/Cat/bat/Cat-bat-LM-03-Dec-2026-V1-R1.ai',
          100
        ),
      ],
      userCreatedProjects: [
        {
          clientName: 'Cat',
          projectName: 'bat',
          folderPath: `${root}/2026/December 2026/14-Dec-2026/Cat/bat`,
          dateStr: '14-Dec-2026',
          createdAt: 5000,
        },
      ],
    };

    const h = buildWorkspaceHierarchy(multiDateScan);
    expect(h.clients).toHaveLength(1);
    const cat = h.clients[0];
    expect(cat.projects).toHaveLength(1);
    const bat = cat.projects[0];
    expect(bat.folderPath).toBe(`${root}/2026/December 2026/14-Dec-2026/Cat/bat`);
    expect(bat.customSubfolders.map((f) => f.name)).toEqual(['01_Source']);
    expect(bat.dates.map((d) => d.dateStr)).toEqual(['03-Dec-2026']);
  });
});

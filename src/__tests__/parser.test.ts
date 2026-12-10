import { describe, it, expect } from 'vitest';
import {
  buildCreativeFilename,
  extractFolderContext,
  formatDateToday,
  getFileDockCategory,
  isDateLikeFolderName,
  parseCreativeFilename,
  parseProjectFolderPrefix,
  suggestNextVersionRevision,
} from '../shared/parser';

describe('parseCreativeFilename (flexible right-to-left parser)', () => {
  it('1. Full (with Dimensions, Version & Revision)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-1080x1350px-LM-03-Dec-2026-V1-R1.psd"
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('PrintsAndVinyl');
    expect(res?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
    expect(res?.dimensions).toBe('1080x1350px');
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBe(1);
    expect(res?.revision).toBe(1);
    expect(res?.versionLabel).toBe('Version 01');
    expect(res?.revisionLabel).toBe('Revision 01');
    expect(res?.extension).toBe('psd');
  });

  it('2. Full (without Dimensions)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-03-Dec-2026-V1-R1.ai"
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('PrintsAndVinyl');
    expect(res?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
    expect(res?.dimensions).toBeNull();
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBe(1);
    expect(res?.revision).toBe(1);
    expect(res?.extension).toBe('ai');
  });

  it('3. Dimensions + Version (no Revision)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-1080x1350px-LM-03-Dec-2026-V1.png"
    );
    expect(res).not.toBeNull();
    expect(res?.dimensions).toBe('1080x1350px');
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBe(1);
    expect(res?.revision).toBeNull();
    expect(res?.versionLabel).toBe('Version 01');
    expect(res?.revisionLabel).toBeNull();
    expect(res?.extension).toBe('png');
  });

  it('4. Version only (no Dimensions, no Revision)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-03-Dec-2026-V1.jpg"
    );
    expect(res).not.toBeNull();
    expect(res?.dimensions).toBeNull();
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBe(1);
    expect(res?.revision).toBeNull();
    expect(res?.extension).toBe('jpg');
  });

  it('5. Dimensions only (no Version, no Revision)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-1080x1350px-LM-03-Dec-2026.pdf"
    );
    expect(res).not.toBeNull();
    expect(res?.dimensions).toBe('1080x1350px');
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBeNull();
    expect(res?.revision).toBeNull();
    expect(res?.versionLabel).toBeNull();
    expect(res?.revisionLabel).toBeNull();
    expect(res?.extension).toBe('pdf');
  });

  it('6. Core minimum (Date only — no Dimensions, Version, or Revision)', () => {
    const res = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-03-Dec-2026.webp"
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('PrintsAndVinyl');
    expect(res?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
    expect(res?.dimensions).toBeNull();
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('03-Dec-2026');
    expect(res?.version).toBeNull();
    expect(res?.revision).toBeNull();
    expect(res?.extension).toBe('webp');
  });

  it('7. Underscore delimiter variant (full & minimum)', () => {
    const full = parseCreativeFilename(
      "PrintsAndVinyl_Talkin' Tacos Paper Towel and Soap Dispensers_1080x1350px_LM_03-Dec-2026_V1_R1.ai"
    );
    expect(full).not.toBeNull();
    expect(full?.clientName).toBe('PrintsAndVinyl');
    expect(full?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
    expect(full?.dimensions).toBe('1080x1350px');
    expect(full?.designerCode).toBe('LM');
    expect(full?.dateStr).toBe('03-Dec-2026');
    expect(full?.version).toBe(1);
    expect(full?.revision).toBe(1);

    const min = parseCreativeFilename(
      "PrintsAndVinyl_Talkin' Tacos_LM_03_Dec_2026.gif"
    );
    expect(min).not.toBeNull();
    expect(min?.clientName).toBe('PrintsAndVinyl');
    expect(min?.projectName).toBe("Talkin' Tacos");
    expect(min?.dateStr).toBe('03-Dec-2026');
    expect(min?.version).toBeNull();
    expect(min?.revision).toBeNull();
  });

  it('supports px, in, ft, decimal dimensions, and uppercase/lowercase units', () => {
    const inDec = parseCreativeFilename('Acme-Flyer-8.5x11in-LM-03-Dec-2026-v2-r3.pdf');
    expect(inDec?.dimensions).toBe('8.5x11in');
    expect(inDec?.version).toBe(2);
    expect(inDec?.revision).toBe(3);

    const ftDim = parseCreativeFilename('Acme-Billboard-10X4FT-LM-03-Dec-2026.ai');
    expect(ftDim?.dimensions).toBe('10x4ft');

    const spaced = parseCreativeFilename('Acme-Banner-1920 × 1080 PX-LM-03-Dec-2026.png');
    expect(spaced?.dimensions).toBe('1920x1080px');
  });

  it('handles hyphens, underscores, apostrophes, and symbols inside ProjectName', () => {
    const res = parseCreativeFilename(
      "NordicBrew-Winter - Limited-Edition 12-oz Can's_2026-24x36in-ALEX-15-jan-2026-V12-R4.PSD"
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('NordicBrew');
    expect(res?.projectName).toBe("Winter - Limited-Edition 12-oz Can's_2026");
    expect(res?.dimensions).toBe('24x36in');
    expect(res?.designerCode).toBe('ALEX');
    expect(res?.dateStr).toBe('15-Jan-2026');
    expect(res?.version).toBe(12);
    expect(res?.revision).toBe(4);
    expect(res?.extension).toBe('psd');
  });

  it('parses folder prefixes with - or _ and strips trailing delimiters', () => {
    const h = parseProjectFolderPrefix(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-"
    );
    expect(h).toEqual({
      clientName: 'PrintsAndVinyl',
      projectName: "Talkin' Tacos Paper Towel and Soap Dispensers",
      normalizedName: "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers",
    });

    const u = parseProjectFolderPrefix(
      "PrintsAndVinyl_Talkin' Tacos Paper Towel and Soap Dispensers_"
    );
    expect(u).toEqual({
      clientName: 'PrintsAndVinyl',
      projectName: "Talkin' Tacos Paper Towel and Soap Dispensers",
      normalizedName: "PrintsAndVinyl_Talkin' Tacos Paper Towel and Soap Dispensers",
    });

    // Cross-verification keeps complex hyphenated folder project name cleanly intact
    const verified = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-Extra Note-LM-03-Dec-2026.ai",
      h
    );
    expect(verified?.clientName).toBe('PrintsAndVinyl');
    expect(verified?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");
  });

  it('maps accidental leading Revision, Version, and Page prefixes to "Canva Designs"', () => {
    const cases = [
      'R1-Summer Promo-LM-03-Dec-2026.png',
      'r2-Summer Promo-LM-03-Dec-2026-V1-R1.jpg',
      'V1-Instagram Post-1080x1350px-LM-03-Dec-2026.png',
      'v2_Carousel Slide_LM_03-Dec-2026.pdf',
      'Page 01-Brand Deck-LM-03-Dec-2026.png',
      'Page 02-Brand Deck-LM-03-Dec-2026-V1.png',
      'Page1-Flyer-LM-03-Dec-2026.jpg',
      'Page2-Flyer-LM-03-Dec-2026.jpg',
      'Pg01-Catalog-LM-03-Dec-2026.pdf',
      'Pg02_Catalog_LM_03-Dec-2026.pdf',
      'Pg 03-Catalog-LM-03-Dec-2026.pdf',
      'Page 01-LM-03-Dec-2026.png',
    ];

    for (const filename of cases) {
      const res = parseCreativeFilename(filename);
      expect(res, `Expected ${filename} to parse`).not.toBeNull();
      expect(res?.clientName).toBe('Canva Designs');
      expect(res?.projectName.length).toBeGreaterThan(0);
    }

    expect(parseCreativeFilename('Page 01-Brand Deck-LM-03-Dec-2026.png')?.projectName).toBe(
      'Brand Deck'
    );
    expect(parseCreativeFilename('Pg01-LM-03-Dec-2026.png')?.projectName).toBe('Pg01');
  });

  it('strips leading language prefixes (FR-, EN-, ES-, etc.) so real ClientName is extracted', () => {
    const res = parseCreativeFilename(
      'FR-jfbeaulieu_Trade-In Bonus_ $2,500 Off on Chevrolet_GMC 1500 (EN_FR)-LM-13-Jan-2026.png'
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('jfbeaulieu');
    expect(res?.projectName).toBe(
      'Trade-In Bonus_ $2,500 Off on Chevrolet_GMC 1500 (EN_FR)'
    );
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('13-Jan-2026');

    const enRes = parseCreativeFilename('EN_AcmeCorp_Summer Sale-1080x1080px-LM-03-Dec-2026-V1.jpg');
    expect(enRes?.clientName).toBe('AcmeCorp');
    expect(enRes?.projectName).toBe('Summer Sale');
  });

  it('supports all 11 creative file extensions case-insensitively', () => {
    const exts = [
      'ai',
      'psd',
      'jpg',
      'jpeg',
      'png',
      'prproj',
      'aep',
      'pdf',
      'webp',
      'gif',
      'fig',
      'AI',
      'PrProj',
      'WEBP',
    ];

    for (const ext of exts) {
      const res = parseCreativeFilename(`Acme-Brand Refresh-KM-09-Dec-2026-V2-R3.${ext}`);
      expect(res, `Expected .${ext} to parse`).not.toBeNull();
      expect(res?.extension).toBe(ext.toLowerCase());
      expect(res?.extensionUpper).toBe(ext.toUpperCase());
    }
  });

  it('rejects negative cases: random filenames, missing dates, unsupported extensions, invalid designers', () => {
    expect(parseCreativeFilename('Acme-Brand-LM-03-Dec-2026-V1-R1.txt')).toBeNull();
    expect(parseCreativeFilename('random_screenshot_2026.png')).toBeNull();
    expect(parseCreativeFilename('Acme-Brand-LM-V1-R1.ai')).toBeNull(); // missing date
    expect(parseCreativeFilename('ClientOnly-LM-03-Dec-2026-V1-R1.ai')).toBeNull(); // missing project
    expect(parseCreativeFilename('Client-Project-L-03-Dec-2026-V1-R1.ai')).toBeNull(); // 1-char designer
    expect(parseCreativeFilename('Client-Project-ABCDE-03-Dec-2026-V1-R1.ai')).toBeNull(); // 5-char designer
    expect(parseCreativeFilename('Client-Project-LM-31-Feb-2026-V1-R1.ai')).toBeNull(); // invalid calendar date
    expect(parseCreativeFilename('Client-Project-LM-03-Xyz-2026-V1-R1.ai')).toBeNull(); // invalid month
  });

  it('builds round-trip valid filenames via buildCreativeFilename (with/without dimensions, V/R)', () => {
    const full = buildCreativeFilename({
      clientName: 'PrintsAndVinyl',
      projectName: "Talkin' Tacos - Main Banner",
      dimensions: '1080x1350px',
      designerCode: 'lm',
      dateStr: '03-Dec-2026',
      version: 2,
      revision: 3,
      extension: '.PNG',
    });
    expect(full).toBe(
      "PrintsAndVinyl-Talkin' Tacos - Main Banner-1080x1350px-LM-03-Dec-2026-V2-R3.png"
    );

    const min = buildCreativeFilename({
      clientName: 'PrintsAndVinyl',
      projectName: 'Menu',
      designerCode: 'LM',
      dateStr: '03-Dec-2026',
      version: null,
      revision: null,
      extension: 'webp',
    });
    expect(min).toBe('PrintsAndVinyl-Menu-LM-03-Dec-2026.webp');
    expect(parseCreativeFilename(min)?.version).toBeNull();
  });

  it('suggests next revision based on highest existing versioned files', () => {
    expect(suggestNextVersionRevision([])).toEqual({ version: 1, revision: 1 });
    expect(
      suggestNextVersionRevision([{ version: null, revision: null }])
    ).toEqual({ version: 1, revision: 1 });
    expect(
      suggestNextVersionRevision([
        { version: 1, revision: null },
        { version: 2, revision: 1 },
        { version: 2, revision: 4 },
      ])
    ).toEqual({ version: 2, revision: 5 });
  });

  it('parses exported multi-page version suffixes like V1-01, V1-02, V2-1, V3_02 as versions', () => {
    const cases = [
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V1-01.jpg', version: 1, ext: 'jpg' },
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V1-02.jpg', version: 1, ext: 'jpg' },
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V2-01.jpg', version: 2, ext: 'jpg' },
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V2-1.png', version: 2, ext: 'png' },
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V3_02.pdf', version: 3, ext: 'pdf' },
      { file: 'PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-V1.ai', version: 1, ext: 'ai' },
    ];

    for (const tc of cases) {
      const res = parseCreativeFilename(tc.file);
      expect(res, `Expected ${tc.file} to parse`).not.toBeNull();
      expect(res?.clientName).toBe('PrintsAndVinyl');
      expect(res?.projectName).toBe('Mediclaimz Folders');
      expect(res?.designerCode).toBe('LM');
      expect(res?.dateStr).toBe('09-Nov-2026');
      expect(res?.version).toBe(tc.version);
      expect(res?.revision).toBeNull();
      expect(res?.extension).toBe(tc.ext);
    }
  });

  it('parses dimensions without unit initials (e.g. 1200x1200)', () => {
    const res = parseCreativeFilename(
      'LHUPE-OTF 15th Anniversary Logo-1200x1200-LM-27-Apr-2026-R3.ai'
    );
    expect(res).not.toBeNull();
    expect(res?.clientName).toBe('LHUPE');
    expect(res?.projectName).toBe('OTF 15th Anniversary Logo');
    expect(res?.dimensions).toBe('1200x1200');
    expect(res?.designerCode).toBe('LM');
    expect(res?.dateStr).toBe('27-Apr-2026');
    expect(res?.version).toBeNull();
    expect(res?.revision).toBe(3);
  });

  it('parses full month names in dates (e.g. April, March, December) and normalizes to 3-letter format', () => {
    const cases = [
      { file: 'Acme-Banner-LM-27-April-2026-R1.ai', dateStr: '27-Apr-2026' },
      { file: 'Acme-Banner-LM-05-March-2026-V2.pdf', dateStr: '05-Mar-2026' },
      { file: 'Acme-Banner-LM-09-December-2026-V1-R2.jpg', dateStr: '09-Dec-2026' },
      { file: 'Acme-Banner-LM-15-September-2026.png', dateStr: '15-Sep-2026' },
    ];

    for (const tc of cases) {
      const res = parseCreativeFilename(tc.file);
      expect(res, `Expected ${tc.file} to parse`).not.toBeNull();
      expect(res?.dateStr).toBe(tc.dateStr);
    }
  });

  it('detects mockup and preview suffixes after date or at end as Mockup category', () => {
    const mockupCases = [
      'Acme-Banner-LM-09-Dec-2026-mockup.jpg',
      'Acme-Banner-LM-09-Dec-2026-preview.png',
      'Acme-Banner-LM-09-Dec-2026-V1-mockup.jpg',
      'Acme-Banner-LM-09-Dec-2026-V1-R2-preview.png',
      'Acme-Banner-LM-09-Dec-2026-mockup-V1.jpg',
      'Acme-Banner-LM-09-Dec-2026-V1-01-mockup.jpg',
      "PrintsAndVinyl-Talkin' Tacos Paper Towel and Soap Dispensers-LM-09-Dec-2026-V3-SoapD-Preview.jpg",
    ];

    for (const name of mockupCases) {
      const res = parseCreativeFilename(name);
      expect(res, `Expected ${name} to parse`).not.toBeNull();
      expect(res?.isMockup).toBe(true);
      expect(
        getFileDockCategory({
          name,
          extension: res?.extension,
          extensionUpper: res?.extensionUpper,
          parsed: res,
        })
      ).toBe('MOCKUP');
    }

    // Project name containing "Mockup" BEFORE the date should NOT be treated as a mockup suffix
    const projectNamedMockup = parseCreativeFilename('Acme-Bottle Mockup-LM-09-Dec-2026-V1.ai');
    expect(projectNamedMockup).not.toBeNull();
    expect(projectNamedMockup?.isMockup).toBe(false);
    expect(
      getFileDockCategory({
        name: 'Acme-Bottle Mockup-LM-09-Dec-2026-V1.ai',
        extension: projectNamedMockup?.extension,
        extensionUpper: projectNamedMockup?.extensionUpper,
        parsed: projectNamedMockup,
      })
    ).toBe('AI');
  });

  it('parses .zip files and categorizes them as PACKAGES for drag-out dock', () => {
    const zipName = 'Acme-Brand Assets-LM-09-Dec-2026-V1.zip';
    const res = parseCreativeFilename(zipName);
    expect(res).not.toBeNull();
    expect(res?.extension).toBe('zip');
    expect(res?.extensionUpper).toBe('ZIP');
    expect(
      getFileDockCategory({
        name: zipName,
        extension: res?.extension,
        extensionUpper: res?.extensionUpper,
        parsed: res,
      })
    ).toBe('PACKAGES');
  });

  it('supports .svg, .eps, .indd, and Microsoft Office extensions', () => {
    const exts = [
      'svg',
      'eps',
      'indd',
      'doc',
      'docx',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'pps',
      'ppsx',
      'rtf',
    ];
    for (const ext of exts) {
      const res = parseCreativeFilename(`Acme-Brand Deck-LM-09-Dec-2026-V1.${ext}`);
      expect(res, `Expected .${ext} to parse`).not.toBeNull();
      expect(res?.extension).toBe(ext);
      expect(res?.extensionUpper).toBe(ext.toUpperCase());
    }
  });

  it('parses unversioned files without V# tags, including trailing page numbers and revisions', () => {
    const plain = parseCreativeFilename('PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026.ai');
    expect(plain).not.toBeNull();
    expect(plain?.version).toBeNull();
    expect(plain?.revision).toBeNull();
    expect(plain?.versionLabel).toBeNull();

    const paged = parseCreativeFilename('PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-01.jpg');
    expect(paged).not.toBeNull();
    expect(paged?.version).toBeNull();
    expect(paged?.revision).toBeNull();
    expect(paged?.dateStr).toBe('09-Nov-2026');

    const revPaged = parseCreativeFilename('PrintsAndVinyl-Mediclaimz Folders-LM-09-Nov-2026-R2-01.pdf');
    expect(revPaged).not.toBeNull();
    expect(revPaged?.version).toBeNull();
    expect(revPaged?.revision).toBe(2);
    expect(revPaged?.dateStr).toBe('09-Nov-2026');

    const descriptiveSuffix = parseCreativeFilename(
      'Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-01.pdf'
    );
    expect(descriptiveSuffix).not.toBeNull();
    expect(descriptiveSuffix?.clientName).toBe('Printsandvinyl');
    expect(descriptiveSuffix?.projectName).toBe('Talkin Tacos Food Display');
    expect(descriptiveSuffix?.dimensions).toBe('44x11in');
    expect(descriptiveSuffix?.designerCode).toBe('LM');
    expect(descriptiveSuffix?.dateStr).toBe('25-Nov-2026');
    expect(descriptiveSuffix?.version).toBeNull();
    expect(descriptiveSuffix?.revision).toBeNull();

    const suffixWithV = parseCreativeFilename(
      'Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-01-V1.jpg'
    );
    expect(suffixWithV?.dateStr).toBe('25-Nov-2026');
    expect(suffixWithV?.version).toBe(1);
    expect(suffixWithV?.revision).toBeNull();

    const suffixWithR = parseCreativeFilename(
      'Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-02-R1.jpg'
    );
    expect(suffixWithR?.dateStr).toBe('25-Nov-2026');
    expect(suffixWithR?.version).toBeNull();
    expect(suffixWithR?.revision).toBe(1);

    const suffixWithVR = parseCreativeFilename(
      'Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-01-V2-R3.png'
    );
    expect(suffixWithVR?.dateStr).toBe('25-Nov-2026');
    expect(suffixWithVR?.version).toBe(2);
    expect(suffixWithVR?.revision).toBe(3);
  });

  it('detects year, month, and date folder names and avoids false positives on real client/project names', () => {
    const dateFolders = [
      '2024',
      '2025',
      '2026',
      '2025-2026',
      'dec-2026',
      'dec2026',
      'december2026',
      'december-2026',
      'december 2026',
      'december_2026',
      'december26',
      'dec26',
      'dec-26',
      '2026 december',
      '2026-december',
      '2026_december',
      '2026december',
      '2026-dec',
      'march',
      'dec',
      'december',
      '12_Dec',
      '03 - March',
      '03-Dec-2026',
      '2026-12',
      '2026-12-03',
      '12-03-2026',
      'Dec 03 2026',
    ];
    for (const name of dateFolders) {
      expect(isDateLikeFolderName(name), `Expected "${name}" to be date-like`).toBe(true);
      expect(parseProjectFolderPrefix(name), `Expected "${name}" to be rejected as project prefix`).toBeNull();
    }

    const nonDateFolders = [
      'PrintsAndVinyl',
      "Talkin' Tacos",
      'March Madness Promo',
      'December Sale Campaign',
      '2026 Winter Catalog',
      'MayfairHotel',
      'AugustaGolf',
      'Studio26',
      'AcmeCorp-2026 Launch',
    ];
    for (const name of nonDateFolders) {
      expect(isDateLikeFolderName(name), `Expected "${name}" NOT to be date-like`).toBe(false);
    }
  });

  it('extracts Client & Project from ancestor folders while skipping year/month/date/utility folders', () => {
    const ctx1 = extractFolderContext([
      '2026',
      'December 2026',
      'PrintsAndVinyl',
      "Talkin' Tacos Paper Towel and Soap Dispensers",
      'JPG',
    ]);
    expect(ctx1?.clientName).toBe('PrintsAndVinyl');
    expect(ctx1?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");

    const ctx2 = extractFolderContext([
      '2025',
      'dec-2026',
      'dec26',
      '2026-december',
      'march',
      "PrintsAndVinyl-Talkin' Tacos-",
      '02_Exports',
    ]);
    expect(ctx2?.clientName).toBe('PrintsAndVinyl');
    expect(ctx2?.projectName).toBe("Talkin' Tacos");

    // Folders that are ONLY date/year/month return null (never become client/project names)
    expect(extractFolderContext(['2026', 'december2026', '03-Dec-2026'])).toBeNull();

    // Combining folder names + filenames: deliverable-named or page-prefixed file inside Client/Project folder
    const deliverableFile = parseCreativeFilename('Front-Back-LM-03-Dec-2026-V1.png', ctx1);
    expect(deliverableFile?.clientName).toBe('PrintsAndVinyl');
    expect(deliverableFile?.projectName).toBe("Talkin' Tacos Paper Towel and Soap Dispensers");

    const pageFileInClientFolder = parseCreativeFilename('Page 01-LM-03-Dec-2026.png', ctx1);
    expect(pageFileInClientFolder?.clientName).toBe('PrintsAndVinyl');
    expect(pageFileInClientFolder?.projectName).toBe(
      "Talkin' Tacos Paper Towel and Soap Dispensers"
    );

    // Date-only ancestor folders fall back cleanly to filename
    const dateOnlyFolderFile = parseCreativeFilename(
      'PrintsAndVinyl-Summer Promo-LM-03-Dec-2026.ai',
      extractFolderContext(['2026', 'december 2026', 'march'])
    );
    expect(dateOnlyFolderFile?.clientName).toBe('PrintsAndVinyl');
    expect(dateOnlyFolderFile?.projectName).toBe('Summer Promo');

    // Client folder containing underscore/hyphen (e.g. `jamiewells_jw`) must NOT split into `jamiewells` / `jw`
    const jamieCtx = extractFolderContext([
      '2026',
      'December-2026',
      '10-Dec',
      'jamiewells_jw',
      'Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel',
    ]);
    expect(jamieCtx?.clientName).toBe('jamiewells_jw');
    expect(jamieCtx?.projectName).toBe(
      'Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel'
    );

    const jamiePdf = parseCreativeFilename(
      'jamiewells_jw_Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel_1080x1350px_LM_10-DEC-2026.pdf',
      jamieCtx
    );
    const jamiePng = parseCreativeFilename(
      'Page01-jamiewells_jw_Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel_1080x1350px_LM_10-DEC-2026.png',
      jamieCtx
    );
    expect(jamiePdf?.clientName).toBe('jamiewells_jw');
    expect(jamiePdf?.projectName).toBe(
      'Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel'
    );
    expect(jamiePng?.clientName).toBe('jamiewells_jw');
    expect(jamiePng?.projectName).toBe(
      'Client Case Study 1 – Simcoe Muskoka Building (Leads) – Carousel'
    );

    // Single-level client folder with underscore (no project subfolder)
    const jamieSingleCtx = extractFolderContext(['2026', 'December-2026', '10-Dec', 'jamiewells_jw']);
    const jamieSingleFile = parseCreativeFilename(
      'jamiewells_jw_Client Case Study 1_1080x1350px_LM_10-DEC-2026.pdf',
      jamieSingleCtx
    );
    expect(jamieSingleFile?.clientName).toBe('jamiewells_jw');
    expect(jamieSingleFile?.projectName).toBe('Client Case Study 1');

    // Hyphenated client folder with project subfolder
    const cocaCtx = extractFolderContext(['2026', 'Dec-2026', 'Coca-Cola', 'Summer Campaign']);
    const cocaFile = parseCreativeFilename('Coca-Cola_Summer Campaign_LM_10-Dec-2026.ai', cocaCtx);
    expect(cocaFile?.clientName).toBe('Coca-Cola');
    expect(cocaFile?.projectName).toBe('Summer Campaign');

    // `{Client}-{Project}` parent folder with custom subfolder still maps to Client + Project
    const prefixParentCtx = extractFolderContext([
      '2026',
      'Dec-2026',
      "PrintsAndVinyl-Talkin' Tacos",
      'Drafts',
    ]);
    const prefixParentFile = parseCreativeFilename(
      "PrintsAndVinyl-Talkin' Tacos-LM-03-Dec-2026-V1.ai",
      prefixParentCtx
    );
    expect(prefixParentFile?.clientName).toBe('PrintsAndVinyl');
    expect(prefixParentFile?.projectName).toBe("Talkin' Tacos");

    // Canva folder containing standard-named files (with or without versions/revisions)
    const canvaTopCtx = extractFolderContext(['2026', 'December-2026', 'Canva']);
    expect(canvaTopCtx?.isCanvaContext).toBe(true);
    const canvaStdNoVer = parseCreativeFilename(
      'PrintsAndVinyl-Social Post-1080x1080px-LM-10-Dec-2026.png',
      canvaTopCtx
    );
    expect(canvaStdNoVer?.clientName).toBe('PrintsAndVinyl');
    expect(canvaStdNoVer?.projectName).toBe('Social Post');
    expect(canvaStdNoVer?.version).toBeNull();
    expect(canvaStdNoVer?.revision).toBeNull();
    expect(canvaStdNoVer?.isCanva).toBe(true);

    const canvaSubCtx = extractFolderContext([
      '2026',
      'December-2026',
      'jamiewells_jw',
      'Client Case Study 1',
      'Canva',
    ]);
    expect(canvaSubCtx?.clientName).toBe('jamiewells_jw');
    expect(canvaSubCtx?.projectName).toBe('Client Case Study 1');
    expect(canvaSubCtx?.isCanvaContext).toBe(true);
    const canvaSubFile = parseCreativeFilename(
      'jamiewells_jw_Client Case Study 1_1080x1350px_LM_10-DEC-2026.pdf',
      canvaSubCtx
    );
    expect(canvaSubFile?.clientName).toBe('jamiewells_jw');
    expect(canvaSubFile?.projectName).toBe('Client Case Study 1');
    expect(canvaSubFile?.isCanva).toBe(true);
  });

  it('formats dates consistently in DD-Mmm-YYYY', () => {
    const d = new Date(2026, 11, 9);
    expect(formatDateToday(d)).toBe('09-Dec-2026');
  });
});

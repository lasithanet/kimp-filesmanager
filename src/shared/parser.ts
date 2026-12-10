import {
  IMAGE_PREVIEW_EXTENSIONS,
  ParsedFileMetadata,
  SUPPORTED_EXTENSIONS,
} from './types';

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const FULL_MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
] as const;

const MONTH_INDEX_MAP: Record<string, number> = {
  ...Object.fromEntries(MONTHS.map((m, idx) => [m.toLowerCase(), idx])),
  ...Object.fromEntries(FULL_MONTHS.map((m, idx) => [m, idx])),
  sept: 8,
};

const SUPPORTED_EXT_SET = new Set<string>(SUPPORTED_EXTENSIONS);
const IMAGE_PREVIEW_EXT_SET = new Set<string>(IMAGE_PREVIEW_EXTENSIONS);

const EXT_REGEX = /\.(ai|psd|jpg|jpeg|png|prproj|aep|pdf|webp|gif|fig|zip|svg|eps|indd|doc|docx|xls|xlsx|ppt|pptx|pps|ppsx|rtf)$/i;
const MOCKUP_PREVIEW_REGEX = /[-_\s]+(?:mockups?|previews?)(?:[-_\s]*\d+)?$/i;
const REV_REGEX = /[-_]R(\d+)(?:[-_]\d+)?$/i;
const VER_REGEX = /[-_]V(\d+)(?:[-_]\d+)?$/i;
const DATE_REGEX = /[-_](\d{2})[-_]([A-Za-z]{3,9})[-_](\d{4})$/;
const DESIGNER_REGEX = /[-_]([A-Za-z]{2,4})$/;
const DIMENSIONS_REGEX =
  /[-_](\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(px|in|ft)?$/i;

const NON_CLIENT_PREFIX_REGEX =
  /^(?:r|rev|revision|v|ver|version|page|pg)\s*\d+$/i;

const LANGUAGE_PREFIX_SET = new Set([
  'en',
  'fr',
  'es',
  'de',
  'it',
  'pt',
  'nl',
  'ru',
  'ja',
  'jp',
  'zh',
  'ko',
  'ar',
  'pl',
  'tr',
  'sv',
  'da',
  'no',
  'fi',
]);

export const CANVA_DESIGNS_CLIENT = 'Canva Designs';

const MONTH_TOKEN =
  '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)';
const YEAR_4 = '(?:19|20)\\d{2}';
const YEAR_2_OR_4 = '(?:(?:19|20)\\d{2}|\\d{2})';
const DATE_SEP = '[-_\\s.,/]+';
const DATE_OPT_SEP = '[-_\\s.,/]*';

const DATE_LIKE_FOLDER_PATTERNS: RegExp[] = [
  // Pure 4-digit year or year range: 2024, 2025, 2026, 2025-2026
  new RegExp(`^${YEAR_4}(?:[-_\\s]+${YEAR_4})?$`, 'i'),
  // Month only (with optional numeric month prefix): march, dec, december, 12_Dec, 03 - March
  new RegExp(`^(?:\\d{1,2}[-_\\s.,]+)?${MONTH_TOKEN}$`, 'i'),
  // Month + Year (with or without separator, 2 or 4 digit year, optional leading day/month index):
  // dec-2026, dec2026, december2026, december-2026, december 2026, december26, dec26, 03-Dec-2026
  new RegExp(`^(?:\\d{1,2}[-_\\s.,]+)?${MONTH_TOKEN}${DATE_OPT_SEP}${YEAR_2_OR_4}$`, 'i'),
  // Year + Month (with or without separator, optional trailing day):
  // 2026 december, 2026-december, 2026december, 2026-dec, 2026dec, 2026-Dec-03
  new RegExp(`^${YEAR_4}${DATE_OPT_SEP}${MONTH_TOKEN}(?:${DATE_SEP}\\d{1,2})?$`, 'i'),
  // 2-digit Year + separator + Month: 26-dec, 26 december
  new RegExp(`^\\d{2}${DATE_SEP}${MONTH_TOKEN}$`, 'i'),
  // Month + Day (+ optional Year): Dec 03, Dec 3, 2026, December 03 2026, Dec-03-2026
  new RegExp(`^${MONTH_TOKEN}${DATE_SEP}\\d{1,2}(?:${DATE_SEP}${YEAR_2_OR_4})?$`, 'i'),
  // Numeric Year-Month or Year-Month-Day: 2026-12, 2026_12_03, 2026.12
  new RegExp(`^${YEAR_4}${DATE_SEP}(?:0?[1-9]|1[0-2])(?:${DATE_SEP}(?:0?[1-9]|[12]\\d|3[01]))?$`),
  // Numeric Month-Year: 12-2026, 03_2026
  new RegExp(`^(?:0?[1-9]|1[0-2])${DATE_SEP}${YEAR_4}$`),
  // Numeric Day-Month-Year or Month-Day-Year: 03-12-2026, 12-03-26, 03.12.2026
  new RegExp(`^(?:0?[1-9]|[12]\\d|3[01])${DATE_SEP}(?:0?[1-9]|[12]\\d|3[01])${DATE_SEP}${YEAR_2_OR_4}$`),
  // Compact YYYYMMDD: 20261203
  /^(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])$/,
];

const UTILITY_SUBFOLDER_SET = new Set([
  'source',
  'sources',
  'export',
  'exports',
  'asset',
  'assets',
  'reference',
  'references',
  'mockup',
  'mockups',
  'preview',
  'previews',
  'final',
  'finals',
  'print',
  'print ready',
  'print ready pdf',
  'web',
  'working',
  'working files',
  'project files',
  'client assets',
  'fonts',
  'links',
  'render',
  'renders',
  'footage',
  'audio',
  'backup',
  'backups',
  'archive',
  'archives',
  'old',
  'deliverable',
  'deliverables',
  'delivery',
  'draft',
  'drafts',
  'editable',
  'editable files',
  'vector',
  'vectors',
  'images',
  'photos',
  'videos',
  'documents',
  'docs',
  'templates',
  'output',
  'outputs',
  'raw',
  'tif',
  'tiff',
  'mp4',
  'mov',
]);

const GENERIC_CONTAINER_SET = new Set([
  'clients',
  'all clients',
  'projects',
  'all projects',
  'designs',
  'design',
  'design files',
  'work',
  'files',
  'active',
  'completed',
  'kimp',
  'my drive',
  'shared drives',
]);

/**
 * Returns true if a folder name represents a year, month, month+year, year+month, or date
 * (e.g., 2024, 2026, dec-2026, dec2026, december2026, december-2026, december 2026,
 * december26, dec26, 2026 december, 2026-december, march, dec, december, 03-Dec-2026).
 */
export function isDateLikeFolderName(name: string): boolean {
  if (!name || typeof name !== 'string') return false;
  const cleaned = name.trim().replace(/^[-_\s.,]+|[-_\s.,]+$/g, '');
  if (!cleaned) return false;
  return DATE_LIKE_FOLDER_PATTERNS.some((re) => re.test(cleaned));
}

const CANVA_FOLDER_REGEX =
  /^(?:\d{1,2}[-_\s.]+)?canva(?:[-_\s]+(?:designs?|files?|exports?|assets?|templates?|links?|projects?))?$/i;

/**
 * Returns true if a folder name represents a Canva folder (e.g., "Canva", "Canva Designs",
 * "01_Canva", "Canva Exports").
 */
export function isCanvaFolderName(name: string): boolean {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim().replace(/[-_]+$/, '').trim();
  if (!trimmed) return false;
  return CANVA_FOLDER_REGEX.test(trimmed);
}

/**
 * Returns true if a folder should be ignored when analyzing ancestor folder names
 * for Client Name and Project Name (years, dates, months, extension folders,
 * standard template/utility folders, Canva folders, language codes, and R#/V#/Page# folders).
 */
export function isIgnoredStructuralFolderName(name: string): boolean {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (isDateLikeFolderName(trimmed)) return true;
  if (isCanvaFolderName(trimmed)) return true;
  if (isNonClientPrefix(trimmed)) return true;
  if (isLanguagePrefix(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  if (SUPPORTED_EXT_SET.has(lower)) return true;

  // Strip optional leading template numbering like "01_Source" or "02 - Print Ready PDF"
  const normalizedUtility = lower
    .replace(/^\d{1,2}[-_\s.]+/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (UTILITY_SUBFOLDER_SET.has(normalizedUtility) || SUPPORTED_EXT_SET.has(normalizedUtility)) {
    return true;
  }

  return false;
}

export function isGenericContainerFolder(name: string): boolean {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ');
  return GENERIC_CONTAINER_SET.has(normalized);
}

export function isNonClientPrefix(segment: string): boolean {
  return NON_CLIENT_PREFIX_REGEX.test(segment.trim());
}

export function isLanguagePrefix(segment: string): boolean {
  return LANGUAGE_PREFIX_SET.has(segment.trim().toLowerCase());
}

export function isSupportedExtension(extWithoutDot: string): boolean {
  return SUPPORTED_EXT_SET.has(extWithoutDot.toLowerCase());
}

export function isImagePreviewExtension(extWithoutDot: string): boolean {
  return IMAGE_PREVIEW_EXT_SET.has(extWithoutDot.toLowerCase());
}

export function extractExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === filename.length - 1) return '';
  return filename.slice(lastDot + 1).toLowerCase();
}

export function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatVersionLabel(version: number | null): string {
  return version !== null ? `Version ${padTwo(version)}` : 'Standard';
}

export function formatRevisionLabel(revision: number | null): string {
  return revision !== null ? `Revision ${padTwo(revision)}` : 'Base';
}

export function formatVersionRevisionBadge(
  version: number | null,
  revision: number | null
): string {
  if (version !== null && revision !== null) return `V${version} • R${revision}`;
  if (version !== null) return `V${version} • Base`;
  if (revision !== null) return `Standard • R${revision}`;
  return 'Standard';
}

export function normalizeDimensions(raw: string): string | null {
  const match = raw
    .trim()
    .match(/^(\d+(?:\.\d+)?)\s*[xX×]\s*(\d+(?:\.\d+)?)\s*(px|in|ft)?$/i);
  if (!match) return null;
  const unit = match[3] ? match[3].toLowerCase() : '';
  return `${match[1]}x${match[2]}${unit}`;
}

export function parseDateString(dateStr: string): { normalized: string; timestamp: number } | null {
  const match = dateStr.trim().match(/^(\d{2})[-_]([A-Za-z]{3,9})[-_](\d{4})$/);
  if (!match) return null;

  const day = Number.parseInt(match[1], 10);
  const monthIdx = MONTH_INDEX_MAP[match[2].toLowerCase()];
  const year = Number.parseInt(match[3], 10);

  if (monthIdx === undefined || day < 1 || day > 31 || year < 1900 || year > 2999) {
    return null;
  }

  const dt = new Date(Date.UTC(year, monthIdx, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== monthIdx ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }

  const normalized = `${padTwo(day)}-${MONTHS[monthIdx]}-${year}`;
  return { normalized, timestamp: dt.getTime() };
}

export function formatDateToday(now: Date = new Date()): string {
  const day = padTwo(now.getDate());
  const month = MONTHS[now.getMonth()];
  const year = now.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatHumanDate(dateStr: string): string {
  const parsed = parseDateString(dateStr);
  if (!parsed) return dateStr;
  const dt = new Date(parsed.timestamp);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export interface FolderPrefixInfo {
  clientName: string;
  projectName: string | null;
  normalizedName: string;
  rawSingleFolder?: string;
  fromSingleDelimitedFolder?: boolean;
  firstPrefix?: { clientName: string; projectName: string } | null;
  isCanvaContext?: boolean;
}

function normMatchKey(value: string): string {
  return value.toLowerCase().replace(/[\s_-]+/g, '');
}

/**
 * Parses a project folder named with `{ClientName}-{ProjectName}` or `{ClientName}_{ProjectName}`,
 * stripping any trailing `-` or `_` (e.g., `PrintsAndVinyl-Talkin' Tacos...-_`).
 * Rejects year/date/month folders like `dec-2026` or `2026-december`.
 */
export function parseProjectFolderPrefix(folderName: string): {
  clientName: string;
  projectName: string;
  normalizedName: string;
} | null {
  if (!folderName || typeof folderName !== 'string') return null;
  const normalizedName = folderName.trim().replace(/[-_]+$/, '').trim();
  if (!normalizedName) return null;
  if (isIgnoredStructuralFolderName(normalizedName)) return null;

  const firstDelim = normalizedName.match(/[-_]/);
  if (!firstDelim || firstDelim.index === undefined) return null;

  const idx = firstDelim.index;
  if (idx <= 0 || idx >= normalizedName.length - 1) return null;

  const rawClient = normalizedName.slice(0, idx).trim();
  const projectName = normalizedName.slice(idx + 1).trim();
  if (!rawClient || !projectName) return null;
  if (isDateLikeFolderName(rawClient) || isDateLikeFolderName(projectName)) return null;

  const clientName = isNonClientPrefix(rawClient) ? CANVA_DESIGNS_CLIENT : rawClient;
  return { clientName, projectName, normalizedName };
}

/**
 * Extracts Client Name and optional Project Name from the ancestor folder chain
 * (from workspace root down to the file's parent directory), skipping any
 * year/date/month folders, extension folders, utility/template folders,
 * language folders, and Revision/Version/Page folders.
 */
export function extractFolderContext(ancestorFolderNames: string[]): FolderPrefixInfo | null {
  const hasCanvaAncestor = ancestorFolderNames.some((n) => isCanvaFolderName(n));

  const meaningful = ancestorFolderNames
    .map((n) => n.trim().replace(/[-_]+$/, '').trim())
    .filter((n) => n.length > 0 && !isIgnoredStructuralFolderName(n));

  // Strip leading generic containers (e.g., "Clients", "Projects") only if deeper semantic folders exist
  while (meaningful.length > 1 && isGenericContainerFolder(meaningful[0])) {
    meaningful.shift();
  }

  if (meaningful.length === 0) {
    if (hasCanvaAncestor) {
      return {
        clientName: '',
        projectName: null,
        normalizedName: '',
        isCanvaContext: true,
      };
    }
    return null;
  }

  if (meaningful.length === 1) {
    const single = meaningful[0];
    if (isGenericContainerFolder(single)) {
      return hasCanvaAncestor
        ? { clientName: '', projectName: null, normalizedName: '', isCanvaContext: true }
        : null;
    }
    const prefix = parseProjectFolderPrefix(single);
    if (prefix) {
      return {
        clientName: prefix.clientName,
        projectName: prefix.projectName,
        normalizedName: prefix.normalizedName,
        rawSingleFolder: single,
        fromSingleDelimitedFolder: true,
        isCanvaContext: hasCanvaAncestor,
      };
    }
    return {
      clientName: single,
      projectName: null,
      normalizedName: single,
      rawSingleFolder: single,
      isCanvaContext: hasCanvaAncestor,
    };
  }

  // 2+ semantic folders: treat meaningful[0] as Client and meaningful[1] as Project
  const first = meaningful[0];
  const second = meaningful[1];
  const firstPrefix = parseProjectFolderPrefix(first);
  const secondPrefix = parseProjectFolderPrefix(second);

  // If the second folder repeats the client prefix (e.g., `PrintsAndVinyl / PrintsAndVinyl-Talkin' Tacos`),
  // strip the repeated client prefix from the project name.
  if (secondPrefix && normMatchKey(secondPrefix.clientName) === normMatchKey(first)) {
    return {
      clientName: first,
      projectName: secondPrefix.projectName,
      normalizedName: `${first}-${secondPrefix.projectName}`,
      firstPrefix,
      isCanvaContext: hasCanvaAncestor,
    };
  }

  return {
    clientName: first,
    projectName: second,
    normalizedName: `${first}-${second}`,
    firstPrefix,
    isCanvaContext: hasCanvaAncestor,
  };
}

/**
 * Right-to-left parser for the Kimp creative asset naming convention:
 * {ClientName}[-_]{ProjectName}(?:[-_]{Dimensions})?[-_]{DesignerShortName}[-_]{Date}(?:[-_]V{Version})?(?:[-_]R{Revision})?.{ext}
 *
 * Parsing strictly from right to left ensures spaces, apostrophes, hyphens,
 * or underscores inside {ProjectName} never break extraction.
 */
export function parseCreativeFilename(
  filename: string,
  folderHint?: FolderPrefixInfo | null
): ParsedFileMetadata | null {
  if (!filename || typeof filename !== 'string') return null;

  // 1. Extension (Required, case-insensitive)
  const extMatch = filename.match(EXT_REGEX);
  if (!extMatch) return null;
  const extension = extMatch[1].toLowerCase();
  const extensionUpper = extension.toUpperCase();
  let remaining = filename.slice(0, extMatch.index);

  // 1b. Trailing Mockup / Preview tag (Optional, e.g. -mockup, -preview, -mockup-01)
  let isMockup = false;
  const trailingMockupMatch = remaining.match(MOCKUP_PREVIEW_REGEX);
  if (trailingMockupMatch) {
    isMockup = true;
    remaining = remaining.slice(0, trailingMockupMatch.index);

    // Allow optional descriptor segments between Date/Version and -Mockup/-Preview (e.g. -V3-SoapD-Preview)
    for (let i = 0; i < 3; i++) {
      if (
        REV_REGEX.test(remaining) ||
        VER_REGEX.test(remaining) ||
        DATE_REGEX.test(remaining)
      ) {
        break;
      }
      const extraSegment = remaining.match(/[-_][^-_]+$/);
      if (!extraSegment) break;
      remaining = remaining.slice(0, extraSegment.index);
    }
  }

  // 2. Revision (Optional, case-insensitive)
  let revision: number | null = null;
  const revMatch = remaining.match(REV_REGEX);
  if (revMatch) {
    const parsedRev = Number.parseInt(revMatch[1], 10);
    if (!Number.isFinite(parsedRev) || parsedRev < 0) return null;
    revision = parsedRev;
    remaining = remaining.slice(0, revMatch.index);
  }

  // 3. Version (Optional, case-insensitive)
  let version: number | null = null;
  const verMatch = remaining.match(VER_REGEX);
  if (verMatch) {
    const parsedVer = Number.parseInt(verMatch[1], 10);
    if (!Number.isFinite(parsedVer) || parsedVer < 0) return null;
    version = parsedVer;
    remaining = remaining.slice(0, verMatch.index);
  } else {
    // Allow trailing multi-page/export numbers (e.g. -01, -02) on unversioned files when directly after Date
    const unversionedPageMatch = remaining.match(/[-_](\d{1,3})$/);
    if (unversionedPageMatch) {
      const candidateWithoutPage = remaining.slice(0, unversionedPageMatch.index);
      if (DATE_REGEX.test(candidateWithoutPage)) {
        remaining = candidateWithoutPage;
      }
    }
  }

  // 3b. Mockup / Preview tag directly after Date (e.g. -09-Dec-2026-mockup-V1)
  if (!isMockup) {
    const afterDateMockupMatch = remaining.match(MOCKUP_PREVIEW_REGEX);
    if (afterDateMockupMatch) {
      isMockup = true;
      remaining = remaining.slice(0, afterDateMockupMatch.index);
    }
  }

  // 4. Date & 5. Designer Short Name (Required)
  let parsedDate: { normalized: string; timestamp: number } | null = null;
  let designerCode = '';

  const dateMatch = remaining.match(DATE_REGEX);
  if (dateMatch) {
    parsedDate = parseDateString(`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`);
    if (!parsedDate) return null;
    remaining = remaining.slice(0, dateMatch.index);

    const designerMatch = remaining.match(DESIGNER_REGEX);
    if (!designerMatch) return null;
    designerCode = designerMatch[1].toUpperCase();
    remaining = remaining.slice(0, designerMatch.index);
  } else {
    // Fallback for files with extra descriptive suffixes after the valid {Designer}[-_]{Date} prefix
    // e.g. Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-01-V1.jpg
    const matches = Array.from(
      remaining.matchAll(/[-_]([A-Za-z]{2,4})[-_](\d{2})[-_]([A-Za-z]{3,9})[-_](\d{4})(?=$|[-_])/g)
    );
    let matchedFallback: RegExpMatchArray | null = null;
    for (let i = matches.length - 1; i >= 0; i--) {
      const m = matches[i];
      const candidateDate = parseDateString(`${m[2]}-${m[3]}-${m[4]}`);
      if (candidateDate) {
        parsedDate = candidateDate;
        designerCode = m[1].toUpperCase();
        matchedFallback = m;
        break;
      }
    }
    if (!matchedFallback || !parsedDate || matchedFallback.index === undefined) {
      return null;
    }
    if (!isMockup && MOCKUP_PREVIEW_REGEX.test(remaining)) {
      isMockup = true;
    }
    remaining = remaining.slice(0, matchedFallback.index);
  }

  // 6. Dimensions / Size (Optional, case-insensitive; unit px/in/ft is also optional)
  let dimensions: string | null = null;
  const dimMatch = remaining.match(DIMENSIONS_REGEX);
  if (dimMatch) {
    const unit = dimMatch[3] ? dimMatch[3].toLowerCase() : '';
    dimensions = `${dimMatch[1]}x${dimMatch[2]}${unit}`;
    remaining = remaining.slice(0, dimMatch.index);
  }

  // 7. Client Name & Project Name (Combine filename prefix + semantic folder context)
  remaining = remaining.replace(/[-_]+$/, '').trim();
  if (!remaining) return null;

  // Strip accidental leading language or date/year/month prefix on the filename when followed by another segment
  for (let stripPass = 0; stripPass < 2; stripPass++) {
    const delim = remaining.match(/[-_]/);
    if (!delim || delim.index === undefined || delim.index <= 0 || delim.index >= remaining.length - 1) {
      break;
    }
    const lead = remaining.slice(0, delim.index).trim();
    const tail = remaining.slice(delim.index + 1).trim();
    if (tail && (isLanguagePrefix(lead) || isDateLikeFolderName(lead))) {
      remaining = tail;
    } else {
      break;
    }
  }

  let clientName = '';
  let projectName = '';

  // Extract filename-side candidate
  let fileClient: string | null = null;
  let fileProject: string | null = null;
  let fileIsNonClient = false;

  const firstDelim = remaining.match(/[-_]/);
  if (!firstDelim || firstDelim.index === undefined) {
    fileIsNonClient = isNonClientPrefix(remaining);
    fileProject = remaining;
  } else {
    const firstIdx = firstDelim.index;
    if (firstIdx > 0 && firstIdx < remaining.length - 1) {
      const rawFirst = remaining.slice(0, firstIdx).trim();
      const rawRest = remaining.slice(firstIdx + 1).trim();
      if (rawFirst && rawRest) {
        if (isNonClientPrefix(rawFirst)) {
          fileIsNonClient = true;
          fileProject = rawRest;
        } else {
          fileClient = rawFirst;
          fileProject = rawRest;
        }
      }
    }
  }

  // Consider semantic folder names (with all year/date/month/utility/Canva folders already excluded)
  if (folderHint && folderHint.clientName) {
    const remLower = remaining.toLowerCase();
    const hintClientLower = folderHint.clientName.toLowerCase();

    // Case 0: Direct Client Folder Prefix Match (highest priority for real Client folders,
    // including client names that contain underscores or hyphens like `jamiewells_jw` or `Coca-Cola`).
    if (
      !folderHint.fromSingleDelimitedFolder &&
      remLower.startsWith(hintClientLower) &&
      (remaining[folderHint.clientName.length] === '-' ||
        remaining[folderHint.clientName.length] === '_')
    ) {
      const afterHintClient = remaining.slice(folderHint.clientName.length + 1).trim();
      if (afterHintClient) {
        clientName = folderHint.clientName;
        if (folderHint.projectName) {
          const hintProjLower = folderHint.projectName.toLowerCase();
          const afterLower = afterHintClient.toLowerCase();
          if (
            isNonClientPrefix(afterHintClient) ||
            normMatchKey(afterHintClient) === normMatchKey(folderHint.projectName) ||
            afterLower.startsWith(`${hintProjLower}-`) ||
            afterLower.startsWith(`${hintProjLower}_`)
          ) {
            projectName = folderHint.projectName;
          } else {
            projectName = afterHintClient;
          }
        } else {
          projectName = afterHintClient;
        }
      }
    }

    // Case 1: Single delimited folder (e.g., `jamiewells_jw` or `Coca-Cola` vs `PrintsAndVinyl-Talkin' Tacos`)
    if (
      (!clientName || !projectName) &&
      folderHint.rawSingleFolder &&
      folderHint.fromSingleDelimitedFolder &&
      remLower.startsWith(folderHint.rawSingleFolder.toLowerCase()) &&
      (remaining[folderHint.rawSingleFolder.length] === '-' ||
        remaining[folderHint.rawSingleFolder.length] === '_')
    ) {
      const afterSingle = remaining.slice(folderHint.rawSingleFolder.length + 1).trim();
      if (afterSingle) {
        // A single-token handle with `_` or `-` and no spaces (e.g. `jamiewells_jw`, `Coca-Cola`)
        // followed by a project segment in the filename is the Client Name itself.
        if (!/\s/.test(folderHint.rawSingleFolder)) {
          clientName = folderHint.rawSingleFolder;
          projectName = afterSingle;
        } else if (folderHint.projectName) {
          clientName = folderHint.clientName;
          projectName = folderHint.projectName;
        }
      }
    }

    // Case 2: Parent folder itself had `{Client}-{Project}` prefix with a custom subfolder inside
    // (e.g., `PrintsAndVinyl-Talkin' Tacos / Drafts / PrintsAndVinyl-Talkin' Tacos-LM-03-Dec-2026.ai`).
    // Only apply when the filename's project segment also matches `firstPrefix.projectName`
    // (so a client folder like `jamiewells_jw / Client Case Study 1` is never split into `jamiewells` + `jw`).
    if (
      (!clientName || !projectName) &&
      folderHint.firstPrefix &&
      fileClient &&
      fileProject &&
      normMatchKey(fileClient) === normMatchKey(folderHint.firstPrefix.clientName) &&
      normMatchKey(fileProject).startsWith(normMatchKey(folderHint.firstPrefix.projectName))
    ) {
      clientName = folderHint.firstPrefix.clientName;
      projectName = folderHint.firstPrefix.projectName;
    }

    // Case 3: Filename's Client matches folder's Client (case/space/delimiter insensitive)
    if (
      (!clientName || !projectName) &&
      fileClient &&
      normMatchKey(fileClient) === normMatchKey(folderHint.clientName)
    ) {
      clientName = folderHint.clientName;
      if (folderHint.projectName) {
        const hintProjLower = folderHint.projectName.toLowerCase();
        const fpLower = (fileProject ?? '').toLowerCase();
        if (
          !fileProject ||
          isNonClientPrefix(fileProject) ||
          normMatchKey(fileProject) === normMatchKey(folderHint.projectName) ||
          fpLower.startsWith(`${hintProjLower}-`) ||
          fpLower.startsWith(`${hintProjLower}_`)
        ) {
          projectName = folderHint.projectName;
        } else {
          projectName = fileProject;
        }
      } else if (fileProject) {
        projectName = fileProject;
      }
    }

    // Case 4: Filename has NO client prefix (single segment, or accidental R#/V#/Page# prefix)
    if ((!clientName || !projectName) && !fileClient) {
      clientName = folderHint.clientName;
      if (folderHint.projectName) {
        projectName = folderHint.projectName;
      } else if (fileProject) {
        projectName = fileProject;
      }
    }

    // Case 5: Confirmed 2-level semantic folder (`Client / Project`, e.g. `2026/Dec-2026/PrintsAndVinyl/Talkin' Tacos/`)
    // Use folder's Client & Project so deliverable-named files like `Front-Back-LM-03-Dec-2026.png` or
    // `Talkin' Tacos-Banner-LM-03-Dec-2026.png` never spawn bogus clients like "Front" or "Talkin' Tacos".
    if (
      (!clientName || !projectName) &&
      folderHint.projectName &&
      !folderHint.fromSingleDelimitedFolder
    ) {
      clientName = folderHint.clientName;
      projectName = folderHint.projectName;
    }

    // Case 6: Single `{Client}-{Project}` folder where filename starts with project name or lacks client prefix
    if (
      (!clientName || !projectName) &&
      folderHint.projectName &&
      folderHint.fromSingleDelimitedFolder &&
      (normMatchKey(remaining).startsWith(normMatchKey(folderHint.projectName)) ||
        (fileClient && normMatchKey(fileClient) === normMatchKey(folderHint.projectName)))
    ) {
      clientName = folderHint.clientName;
      projectName = folderHint.projectName;
    }
  }

  // Fallback to filename-only extraction when no folder context matched
  if (!clientName || !projectName) {
    if (fileIsNonClient) {
      clientName = CANVA_DESIGNS_CLIENT;
      projectName = fileProject || remaining;
    } else if (fileClient && fileProject) {
      clientName = fileClient;
      projectName = fileProject;
    } else {
      return null;
    }
  }

  if (isNonClientPrefix(clientName)) {
    clientName = CANVA_DESIGNS_CLIENT;
  }

  if (!clientName || !projectName || isDateLikeFolderName(clientName)) return null;

  return {
    clientName,
    projectName,
    dimensions,
    designerCode,
    dateStr: parsedDate.normalized,
    dateTimestamp: parsedDate.timestamp,
    version,
    revision,
    versionLabel: version !== null ? formatVersionLabel(version) : null,
    revisionLabel: revision !== null ? formatRevisionLabel(revision) : null,
    extension,
    extensionUpper,
    isMockup,
    isCanva: Boolean(
      folderHint?.isCanvaContext ||
        clientName === CANVA_DESIGNS_CLIENT ||
        fileIsNonClient
    ),
  };
}

/**
 * Returns true if a filename represents a mockup/preview asset:
 * - Structured files with `mockup`/`preview` after the date or at the end
 * - Unstructured/loose files ending with `mockup`/`preview` before the extension
 */
export function isMockupFilename(filename: string): boolean {
  if (!filename || typeof filename !== 'string') return false;
  const parsed = parseCreativeFilename(filename);
  if (parsed) return Boolean(parsed.isMockup);
  const lastDot = filename.lastIndexOf('.');
  const stem = lastDot > 0 ? filename.slice(0, lastDot) : filename;
  return MOCKUP_PREVIEW_REGEX.test(stem);
}

/**
 * Returns the Quick Drag-Out Dock category key for a scanned file
 * (`MOCKUP` for mockup/preview files, otherwise the uppercase file extension).
 */
export function getFileDockCategory(file: {
  name: string;
  extension?: string;
  extensionUpper?: string;
  parsed?: { isMockup?: boolean } | null;
}): string {
  if (file.parsed?.isMockup || isMockupFilename(file.name)) {
    return 'MOCKUP';
  }
  const ext = (file.extensionUpper || file.extension || '').trim().toUpperCase();
  if (ext === 'ZIP') return 'PACKAGES';
  return ext;
}

export function buildCreativeFilename(params: {
  clientName: string;
  projectName: string;
  dimensions?: string | null;
  designerCode: string;
  dateStr: string;
  version: number | null;
  revision: number | null;
  extension: string;
}): string {
  const cleanClient = sanitizeSegment(params.clientName).replace(/[-_]/g, '');
  const cleanProject = sanitizeSegment(params.projectName);
  const cleanDim = params.dimensions ? normalizeDimensions(params.dimensions) : null;
  const cleanDesigner = params.designerCode.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
  const parsedDate = parseDateString(params.dateStr);
  const cleanDate = parsedDate ? parsedDate.normalized : formatDateToday();
  const ext = params.extension.replace(/^\.+/, '').toLowerCase();

  const parts = [cleanClient, cleanProject];
  if (cleanDim) parts.push(cleanDim);
  parts.push(cleanDesigner, cleanDate);
  if (params.version !== null && params.version > 0) {
    parts.push(`V${Math.floor(params.version)}`);
  }
  if (params.revision !== null && params.revision > 0) {
    parts.push(`R${Math.floor(params.revision)}`);
  }

  return `${parts.join('-')}.${ext}`;
}

export function sanitizeSegment(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeFolderName(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\.+$/, '')
    .trim();
}

export function compareVersionRevision(
  a: { version: number | null; revision: number | null },
  b: { version: number | null; revision: number | null }
): number {
  const av = a.version ?? -1;
  const bv = b.version ?? -1;
  if (av !== bv) return av - bv;
  const ar = a.revision ?? -1;
  const br = b.revision ?? -1;
  return ar - br;
}

export function suggestNextVersionRevision(
  existing: Array<{ version: number | null; revision: number | null }>
): { version: number; revision: number } {
  const versioned = existing.filter((e) => e.version !== null);
  if (versioned.length === 0) {
    return { version: 1, revision: 1 };
  }
  const highest = versioned.reduce((best, item) =>
    compareVersionRevision(item, best) > 0 ? item : best
  );
  return {
    version: highest.version ?? 1,
    revision: (highest.revision ?? 0) + 1,
  };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
  const gb = mb / 1024;
  return `${gb.toFixed(2)} GB`;
}

export function formatRelativeDate(mtimeMs: number): string {
  if (!mtimeMs) return '—';
  const dt = new Date(mtimeMs);
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

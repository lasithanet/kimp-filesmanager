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

export const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_INDEX_MAP: Record<string, number> = {
  ...Object.fromEntries(MONTHS.map((m, idx) => [m.toLowerCase(), idx])),
  ...Object.fromEntries(FULL_MONTHS.map((m, idx) => [m, idx])),
  sept: 8,
};

const SUPPORTED_EXT_SET = new Set<string>(SUPPORTED_EXTENSIONS);
const IMAGE_PREVIEW_EXT_SET = new Set<string>(IMAGE_PREVIEW_EXTENSIONS);

const EXT_REGEX = /\.(ai|psd|jpg|jpeg|png|prproj|aep|pdf|webp|gif|fig|zip|svg|eps|indd|doc|docx|xls|xlsx|ppt|pptx|pps|ppsx|rtf|mp4|mov|webm|mkv|avi|mp3|wav)$/i;
const MOCKUP_PREVIEW_REGEX = /[-_\s]+(?:mockups?|previews?)(?:[-_\s]*\d+)?$/i;
const REV_REGEX = /[-_]R(\d+)(?:[-_]\d+)?$/i;
const VER_REGEX = /[-_]V(\d+)(?:[-_]\d+)?$/i;
const DATE_REGEX = /[-_](\d{1,2})[-_]?([A-Za-z]{3,9})[-_]?(\d{4}|\d{2})$/;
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
  // Month only or Day + Month (with or without separator): march, dec, december, 11-Dec, 11Dec, 12_Dec, 03 - March
  new RegExp(`^(?:\\d{1,2}${DATE_OPT_SEP})?${MONTH_TOKEN}$`, 'i'),
  // Month + Year OR Day + Month + Year (with or without separators, 2 or 4 digit year):
  // dec-2026, dec2026, march2026, mar26, Mar-26, Sept-2026, 12apr2026, 1sept26, 02jan2026, 1-sep-2026, 03-March-2026
  new RegExp(`^(?:\\d{1,2}${DATE_OPT_SEP})?${MONTH_TOKEN}${DATE_OPT_SEP}${YEAR_2_OR_4}$`, 'i'),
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

function expandTwoOrFourDigitYear(raw: string): number {
  const n = Number.parseInt(raw, 10);
  if (raw.length === 2) {
    return n >= 80 ? 1900 + n : 2000 + n;
  }
  return n;
}

/**
 * Standard folder names for Create Project:
 * - Year:  YYYY          (e.g., 2026)
 * - Month: MMMM-YYYY     (e.g., March-2026, September-2026)
 * - Date:  DD-MMMM-YYYY  (e.g., 01-March-2026, 03-March-2026)
 */
export function formatStandardYearFolder(year: number): string {
  return String(year);
}

export function formatStandardMonthFolder(year: number, monthIdx: number): string {
  const monthName = FULL_MONTH_NAMES[monthIdx] ?? FULL_MONTH_NAMES[0];
  return `${monthName}-${year}`;
}

export function formatStandardDateFolder(
  year: number,
  monthIdx: number,
  day: number
): string {
  const monthName = FULL_MONTH_NAMES[monthIdx] ?? FULL_MONTH_NAMES[0];
  return `${padTwo(day)}-${monthName}-${year}`;
}

/**
 * Matches an existing Year folder (e.g., `2026`).
 */
export function matchesYearFolder(folderName: string, targetYear: number): boolean {
  if (!folderName || typeof folderName !== 'string') return false;
  const cleaned = folderName.trim().replace(/^[-_\s.,]+|[-_\s.,]+$/g, '');
  return /^\d{4}$/.test(cleaned) && Number.parseInt(cleaned, 10) === targetYear;
}

/**
 * Fuzzy-matches an existing Month folder for `(targetYear, targetMonthIdx)`.
 * Supports shorthand, full month names, `Sept`, case-insensitivity, optional/varied separators,
 * 2-digit or 4-digit years, reversed `YYYY-Month`, numeric `YYYY-MM`/`MM-YYYY`,
 * `MM-Month`, and pure month names inside a Year folder:
 * e.g. `March-2026`, `mar2026`, `march2026`, `mar26`, `Mar-26`, `Sept-2026`,
 * `2026-March`, `2026mar`, `03-March`, `March`, `2026-03`, `03-2026`.
 */
export function matchesMonthFolder(
  folderName: string,
  targetYear: number,
  targetMonthIdx: number
): boolean {
  if (!folderName || typeof folderName !== 'string') return false;
  const cleaned = folderName.trim().replace(/^[-_\s.,]+|[-_\s.,]+$/g, '');
  if (!cleaned) return false;

  const targetMonthNum = targetMonthIdx + 1;

  // 1. Month + optional sep + Year(2 or 4): mar2026, march2026, mar26, Mar-26, Sept-2026, December 2026
  const mMonthYear = cleaned.match(
    new RegExp(`^(${MONTH_TOKEN})${DATE_OPT_SEP}(${YEAR_2_OR_4})$`, 'i')
  );
  if (mMonthYear) {
    const idx = MONTH_INDEX_MAP[mMonthYear[1].toLowerCase()];
    const yr = expandTwoOrFourDigitYear(mMonthYear[2]);
    return idx === targetMonthIdx && yr === targetYear;
  }

  // 2. Year(4) + optional sep + Month: 2026-March, 2026 march, 2026mar
  const mYear4Month = cleaned.match(
    new RegExp(`^(${YEAR_4})${DATE_OPT_SEP}(${MONTH_TOKEN})$`, 'i')
  );
  if (mYear4Month) {
    const yr = Number.parseInt(mYear4Month[1], 10);
    const idx = MONTH_INDEX_MAP[mYear4Month[2].toLowerCase()];
    return idx === targetMonthIdx && yr === targetYear;
  }

  // 3. Year(2) + required sep + Month: 26-mar, 26 March
  const mYear2Month = cleaned.match(
    new RegExp(`^(\\d{2})${DATE_SEP}(${MONTH_TOKEN})$`, 'i')
  );
  if (mYear2Month) {
    const yr = expandTwoOrFourDigitYear(mYear2Month[1]);
    const idx = MONTH_INDEX_MAP[mYear2Month[2].toLowerCase()];
    if (idx === targetMonthIdx && yr === targetYear) return true;
    // Also handle `03-March`, `12_December` where leading number is the month number (1..12)
    const num = Number.parseInt(mYear2Month[1], 10);
    if (idx === targetMonthIdx && num === targetMonthNum) return true;
    return false;
  }

  // 4. Single-digit numeric month prefix + sep + Month: `3-March`, `3 - Mar`
  const mNumMonth = cleaned.match(
    new RegExp(`^(\\d{1,2})${DATE_SEP}(${MONTH_TOKEN})$`, 'i')
  );
  if (mNumMonth) {
    const num = Number.parseInt(mNumMonth[1], 10);
    const idx = MONTH_INDEX_MAP[mNumMonth[2].toLowerCase()];
    return idx === targetMonthIdx && num === targetMonthNum;
  }

  // 5. Pure Month name inside Year folder: `March`, `mar`, `Sept`, `December`
  const mPureMonth = cleaned.match(new RegExp(`^(${MONTH_TOKEN})$`, 'i'));
  if (mPureMonth) {
    return MONTH_INDEX_MAP[mPureMonth[1].toLowerCase()] === targetMonthIdx;
  }

  // 6. Numeric YYYY-MM or MM-YYYY: `2026-03`, `03-2026`, `2026_12`
  const mYearNumMonth = cleaned.match(new RegExp(`^(${YEAR_4})${DATE_SEP}(0?[1-9]|1[0-2])$`));
  if (mYearNumMonth) {
    return (
      Number.parseInt(mYearNumMonth[1], 10) === targetYear &&
      Number.parseInt(mYearNumMonth[2], 10) === targetMonthNum
    );
  }
  const mNumMonthYear = cleaned.match(new RegExp(`^(0?[1-9]|1[0-2])${DATE_SEP}(${YEAR_4})$`));
  if (mNumMonthYear) {
    return (
      Number.parseInt(mNumMonthYear[1], 10) === targetMonthNum &&
      Number.parseInt(mNumMonthYear[2], 10) === targetYear
    );
  }

  return false;
}

/**
 * Fuzzy-matches an existing Date folder for `(targetYear, targetMonthIdx, targetDay)`.
 * Supports shorthand, full month names, `Sept`, case-insensitivity, optional/varied separators,
 * 2-digit or 4-digit years, Day+Month (like `11-Dec`), Month+Day, ISO `YYYY-MM-DD`,
 * compact `YYYYMMDD`, `DD-MM-YYYY`, and bare day numbers inside a Month folder:
 * e.g. `01-March-2026`, `12apr2026`, `1sept26`, `02jan2026`, `1-sep-2026`, `11-Dec`, `11Dec`,
 * `Dec-11`, `Dec 11 2026`, `2026-12-11`, `11-12-2026`, `11`.
 */
export function matchesDateFolder(
  folderName: string,
  targetYear: number,
  targetMonthIdx: number,
  targetDay: number
): boolean {
  if (!folderName || typeof folderName !== 'string') return false;
  const cleaned = folderName.trim().replace(/^[-_\s.,]+|[-_\s.,]+$/g, '');
  if (!cleaned) return false;

  const targetMonthNum = targetMonthIdx + 1;

  // 1. Day + optional sep + Month + optional sep + Year(2 or 4):
  //    01-March-2026, 12apr2026, 1sept26, 02jan2026, 1-sep-2026, 11_Dec_26
  const mDayMonthYear = cleaned.match(
    new RegExp(`^(\\d{1,2})${DATE_OPT_SEP}(${MONTH_TOKEN})${DATE_OPT_SEP}(${YEAR_2_OR_4})$`, 'i')
  );
  if (mDayMonthYear) {
    const day = Number.parseInt(mDayMonthYear[1], 10);
    const idx = MONTH_INDEX_MAP[mDayMonthYear[2].toLowerCase()];
    const yr = expandTwoOrFourDigitYear(mDayMonthYear[3]);
    return day === targetDay && idx === targetMonthIdx && yr === targetYear;
  }

  // 2. Day + optional sep + Month (no year, e.g. `11-Dec`, `11Dec`, `1-Sep`, `01 March`, `1sept`)
  const mDayMonth = cleaned.match(
    new RegExp(`^(\\d{1,2})${DATE_OPT_SEP}(${MONTH_TOKEN})$`, 'i')
  );
  if (mDayMonth) {
    const day = Number.parseInt(mDayMonth[1], 10);
    const idx = MONTH_INDEX_MAP[mDayMonth[2].toLowerCase()];
    return day === targetDay && idx === targetMonthIdx;
  }

  // 3. Month + sep + Day (+ optional sep + Year): `Dec-11`, `Dec 11, 2026`, `March 01 2026`, `Sep-1-26`
  const mMonthDayYear = cleaned.match(
    new RegExp(
      `^(${MONTH_TOKEN})${DATE_SEP}(\\d{1,2})(?:${DATE_SEP}(${YEAR_2_OR_4}))?$`,
      'i'
    )
  );
  if (mMonthDayYear) {
    const idx = MONTH_INDEX_MAP[mMonthDayYear[1].toLowerCase()];
    const day = Number.parseInt(mMonthDayYear[2], 10);
    if (idx !== targetMonthIdx || day !== targetDay) return false;
    if (mMonthDayYear[3]) {
      return expandTwoOrFourDigitYear(mMonthDayYear[3]) === targetYear;
    }
    return true;
  }

  // 4. Year(4) + sep + Month + sep + Day: `2026-Dec-11`, `2026-March-01`
  const mYearMonthDay = cleaned.match(
    new RegExp(`^(${YEAR_4})${DATE_OPT_SEP}(${MONTH_TOKEN})${DATE_SEP}(\\d{1,2})$`, 'i')
  );
  if (mYearMonthDay) {
    const yr = Number.parseInt(mYearMonthDay[1], 10);
    const idx = MONTH_INDEX_MAP[mYearMonthDay[2].toLowerCase()];
    const day = Number.parseInt(mYearMonthDay[3], 10);
    return yr === targetYear && idx === targetMonthIdx && day === targetDay;
  }

  // 5. ISO numeric YYYY-MM-DD or compact YYYYMMDD
  const mIso = cleaned.match(
    new RegExp(`^(${YEAR_4})${DATE_SEP}(0?[1-9]|1[0-2])${DATE_SEP}(0?[1-9]|[12]\\d|3[01])$`)
  );
  if (mIso) {
    return (
      Number.parseInt(mIso[1], 10) === targetYear &&
      Number.parseInt(mIso[2], 10) === targetMonthNum &&
      Number.parseInt(mIso[3], 10) === targetDay
    );
  }

  const mCompact = cleaned.match(/^((?:19|20)\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/);
  if (mCompact) {
    return (
      Number.parseInt(mCompact[1], 10) === targetYear &&
      Number.parseInt(mCompact[2], 10) === targetMonthNum &&
      Number.parseInt(mCompact[3], 10) === targetDay
    );
  }

  // 6. Numeric DD-MM-YYYY (or DD-MM-YY)
  const mDmy = cleaned.match(
    new RegExp(`^(0?[1-9]|[12]\\d|3[01])${DATE_SEP}(0?[1-9]|1[0-2])${DATE_SEP}(${YEAR_2_OR_4})$`)
  );
  if (mDmy) {
    return (
      Number.parseInt(mDmy[1], 10) === targetDay &&
      Number.parseInt(mDmy[2], 10) === targetMonthNum &&
      expandTwoOrFourDigitYear(mDmy[3]) === targetYear
    );
  }

  // 7. Bare day number directly inside a Month folder: `11`, `01`, `3`
  if (/^\d{1,2}$/.test(cleaned)) {
    return Number.parseInt(cleaned, 10) === targetDay;
  }

  return false;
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
  const match = dateStr.trim().match(/^(\d{1,2})[-_]?([A-Za-z]{3,9})[-_]?(\d{4}|\d{2})$/);
  if (!match) return null;

  const day = Number.parseInt(match[1], 10);
  const monthIdx = MONTH_INDEX_MAP[match[2].toLowerCase()];
  const rawYear = Number.parseInt(match[3], 10);
  const year =
    match[3].length === 2 ? (rawYear >= 80 ? 1900 + rawYear : 2000 + rawYear) : rawYear;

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

function matchesValidDateSuffix(value: string): boolean {
  const m = value.match(DATE_REGEX);
  if (!m) return false;
  return parseDateString(`${m[1]}-${m[2]}-${m[3]}`) !== null;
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

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches `candidate` at the beginning of `text`, treating `-` and `_` dividers
 * and letter case flexibly, and requiring a delimiter (`-` or `_`) or end-of-string.
 */
function matchLeadingSegment(text: string, candidate: string): { rest: string } | null {
  const trimmed = candidate.trim();
  if (!trimmed) return null;
  const pattern = trimmed
    .split(/([-_]+)/)
    .map((part) => (/^[-_]+$/.test(part) ? '[-_]+' : escapeRegExp(part)))
    .join('');
  const re = new RegExp(`^${pattern}(?:[-_]+(.*)|$)`, 'i');
  const m = text.match(re);
  if (!m) return null;
  return { rest: (m[1] ?? '').trim() };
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
        matchesValidDateSuffix(remaining)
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
      if (matchesValidDateSuffix(candidateWithoutPage)) {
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

  // 4. Date & 5. Designer Short Name (Required unless Dimensions directly precede Date)
  let parsedDate: { normalized: string; timestamp: number } | null = null;
  let designerCode = '';

  const dateMatch = remaining.match(DATE_REGEX);
  if (dateMatch) {
    parsedDate = parseDateString(`${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`);
    if (!parsedDate) return null;
    remaining = remaining.slice(0, dateMatch.index);

    const designerMatch = remaining.match(DESIGNER_REGEX);
    if (designerMatch) {
      designerCode = designerMatch[1].toUpperCase();
      remaining = remaining.slice(0, designerMatch.index);
    } else if (!DIMENSIONS_REGEX.test(remaining)) {
      return null;
    }
  } else {
    // Fallback for files with extra descriptive suffixes after the valid {Designer}[-_]{Date} prefix
    // e.g. Printsandvinyl_Talkin Tacos Food Display_44x11in_LM_25-Nov-2026-Quick Glance Build Guide-All-01-V1.jpg
    const matches = Array.from(
      remaining.matchAll(
        /[-_]([A-Za-z]{2,4})[-_](\d{1,2})[-_]?([A-Za-z]{3,9})[-_]?(\d{4}|\d{2})(?=$|[-_])/g
      )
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
    if (folderHint.fromSingleDelimitedFolder && folderHint.rawSingleFolder) {
      // Single delimited folder at root (e.g., `jamiewells_jw`, `Coca-Cola`, or `PrintsAndVinyl-Talkin' Tacos`)
      const singleLead = matchLeadingSegment(remaining, folderHint.rawSingleFolder);
      if (singleLead) {
        if (!/\s/.test(folderHint.rawSingleFolder) && singleLead.rest) {
          clientName = folderHint.rawSingleFolder;
          projectName = singleLead.rest;
        } else {
          clientName = folderHint.clientName;
          projectName = folderHint.projectName || singleLead.rest || folderHint.rawSingleFolder;
        }
      } else if (
        fileClient &&
        normMatchKey(fileClient) === normMatchKey(folderHint.clientName)
      ) {
        clientName = folderHint.clientName;
        projectName = folderHint.projectName || fileProject || remaining;
      } else if (
        !fileClient ||
        (folderHint.projectName &&
          (normMatchKey(remaining).startsWith(normMatchKey(folderHint.projectName)) ||
            (fileClient && normMatchKey(fileClient) === normMatchKey(folderHint.projectName))))
      ) {
        clientName = folderHint.clientName;
        projectName = folderHint.projectName || fileProject || remaining;
      } else if (!/\s/.test(folderHint.rawSingleFolder)) {
        // Single-token delimited client handle (no spaces): folder wins if client names differ
        clientName = folderHint.rawSingleFolder;
        projectName = remaining;
      }
    } else {
      // Confirmed Client folder or 2-level `Client > Project` folder hierarchy
      const directClientMatch = matchLeadingSegment(remaining, folderHint.clientName);

      // Case A: Filename's leading client matches folder's full Client Name
      // (allowing `-` or `_` dividers interchangeably, e.g. `Cat_Shop` vs `cat-shop_test`).
      // Skip only when `directClientMatch.rest` is empty AND `folderHint.firstPrefix` explains
      // a combined `{Client}-{Project}` parent folder with a custom non-utility subfolder inside.
      if (
        directClientMatch &&
        (directClientMatch.rest.length > 0 || !folderHint.firstPrefix)
      ) {
        clientName = folderHint.clientName;
        projectName = folderHint.projectName || directClientMatch.rest || remaining;
      }

      // Case B: Explicit `{Client}-{Project} / Subfolder` prefix fallback where filename matches BOTH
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

      // Case C: Normalized Client match (e.g. spaces vs no spaces like `Prints And Vinyl` vs `PrintsAndVinyl`)
      if (
        (!clientName || !projectName) &&
        fileClient &&
        normMatchKey(fileClient) === normMatchKey(folderHint.clientName)
      ) {
        clientName = folderHint.clientName;
        projectName = folderHint.projectName || fileProject || remaining;
      }

      // Case D: Filename has NO client prefix (single segment, or accidental R#/V#/Page# prefix)
      if ((!clientName || !projectName) && !fileClient) {
        clientName = folderHint.clientName;
        let fallbackProject = fileProject || remaining;
        if (!folderHint.projectName && fileProject) {
          const strippedClientLead = matchLeadingSegment(fileProject, folderHint.clientName);
          if (strippedClientLead && strippedClientLead.rest) {
            fallbackProject = strippedClientLead.rest;
          }
        }
        projectName = folderHint.projectName || fallbackProject;
      }

      // Case E: Folder name and file name do NOT match for the client naming ->
      // always use ONLY the folder name as the Client Name (and project folder name if present).
      if (!clientName || !projectName) {
        clientName = folderHint.clientName;
        projectName = folderHint.projectName || remaining;
      }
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
  additionalText?: string | null;
  extension: string;
}): string {
  const cleanClient = sanitizeSegment(params.clientName).replace(/[-_]/g, '');
  const cleanProject = sanitizeSegment(params.projectName);
  const cleanDim = params.dimensions ? normalizeDimensions(params.dimensions) : null;
  const cleanDesigner = params.designerCode.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 4);
  const parsedDate = parseDateString(params.dateStr);
  const cleanDate = parsedDate ? parsedDate.normalized : formatDateToday();
  const cleanExtra = params.additionalText
    ? sanitizeSegment(params.additionalText).replace(/^[-_]+|[-_]+$/g, '')
    : '';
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
  if (cleanExtra) {
    parts.push(cleanExtra);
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

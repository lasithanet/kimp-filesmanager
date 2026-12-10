# Kimp Creative Asset & Client File Manager

A fast, flat-design desktop application built with **Electron**, **React**, **TypeScript**, **Tailwind CSS**, and **Vite** for browsing, organizing, and version-managing structured creative project assets on disk.

## Key Features

- **Right-to-Left Filename Parser** (`src/shared/parser.ts`): Parses `{ClientName}-{ProjectName}-{DesignerShortName}-{Date}-{Version}-{Revision}.{ext}` strictly from right to left so hyphens, spaces, apostrophes, and symbols inside `{ProjectName}` never break parsing. Supports `.ai`, `.psd`, `.jpg`, `.jpeg`, `.png`, `.prproj`, `.aep`, `.pdf`, `.webp`, `.gif`, `.fig` (case-insensitive).
- **4-Level Card Hierarchy & Live Sync**:
  - **Level 1 (Clients):** Solid cards showing project count, file count, last modified date, participating designers, file types, and one-click Explorer open.
  - **Level 2 (Projects & Subfolders):** Latest version/revision pill, designer badges with full-name hover tooltips, date range, file-type chips, custom physical subfolders, and uncategorized files.
  - **Level 3 (Dates):** Newest-first date cards with file counts and highest Version/Revision reached that day.
  - **Level 4 (Versions, Revisions & Files):** Grouped by `Version 01 / 02` and `Revision 01 / 02` with toggles for **Flat Grid** and **List** views, real image thumbnails (via secure `kimp-media://` protocol), solid-color typographic format tiles, double-click OS open, and a right-click context menu (**Open**, **Reveal in Explorer/Finder**, **Copy Formatted Name**, **Duplicate & Bump Revision / Version** with today's date).
- **Disk Folder Management & Smart Naming Assistant**:
  - Create custom physical folders (`+ New Folder`) and customizable **Standard Project Folders** templates (`01_Source`, `02_Exports`, `03_Assets`, `04_References`).
  - Drag and drop unformatted files directly into Client, Project, or Folder views to auto-format names with auto-incremented version/revision suggestions.
- **One-Click "Organize by File Type" + Undo**:
  - Moves loose files in the active directory into uppercase extension folders (`JPG`, `PNG`, `AI`, `PSD`, etc.) without touching existing subfolders or silently overwriting colliding filenames.
  - Displays a toast notification with **One-Click Undo** to restore files and clean up newly created empty folders.
- **Live Watching & Local Persistence**:
  - Watches the active root folder with `chokidar` for instant live updates.
  - Persists last opened root folder, recent workspaces, designer mappings (pre-seeded with `LM` → `Lasitha Madhusanka`), folder templates, and default view preferences locally in `userData/kimp-config.json`.

## Scripts

```bash
# Start Vite dev server + Electron desktop app with live reload
npm run dev

# Run TypeScript type checks
npm run typecheck

# Run unit & filesystem integration tests (Vitest)
npm test

# Production build (renderer + Electron main/preload)
npm run build

# Launch production build in Electron
npm start
```

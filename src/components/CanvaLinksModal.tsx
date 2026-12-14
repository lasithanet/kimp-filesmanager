import React, { useEffect, useState } from 'react';
import { ExternalLink, Link2, Loader2, Save, X } from './HugeIcons';
import { CanvaIcon } from './CanvaIcon';

interface CanvaLinksModalProps {
  open: boolean;
  projectDir: string | null;
  projectName: string;
  onClose: () => void;
  onSaved?: () => void;
}

export const CanvaLinksModal: React.FC<CanvaLinksModalProps> = ({
  open,
  projectDir,
  projectName,
  onClose,
  onSaved,
}) => {
  const [originalLink, setOriginalLink] = useState('');
  const [backupLink, setBackupLink] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !projectDir || typeof window.kimp === 'undefined') return;
    let cancelled = false;
    setLoading(true);
    setSaving(false);
    setError(null);

    void window.kimp
      .getCanvaLinks(projectDir)
      .then((rec) => {
        if (cancelled) return;
        setOriginalLink(rec?.originalLink ?? '');
        setBackupLink(rec?.backupLink ?? '');
      })
      .catch(() => {
        if (!cancelled) {
          setOriginalLink('');
          setBackupLink('');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, projectDir]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  if (!open || !projectDir) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalLink.trim() && !backupLink.trim()) {
      setError('Please enter at least one Canva link.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await window.kimp.saveCanvaLinks({
        projectDir,
        originalLink: originalLink.trim(),
        backupLink: backupLink.trim(),
      });
      onSaved?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save canva-links.txt');
    } finally {
      setSaving(false);
    }
  };

  const openExternal = (url: string) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    window.open(trimmed, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#062e26]/35 p-4 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-[500px] overflow-hidden rounded-[18px] bg-white shadow-[0_24px_60px_rgba(5,89,73,0.18)] ring-1 ring-[#d5e3e0]">
        <div className="flex items-center justify-between border-b border-[#e5efec] bg-[#f8fbfa] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-[#f0e6ff]">
              <CanvaIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#055949]">Canva Links</h2>
              <p className="max-w-[320px] truncate text-xs font-medium text-[#5c726f]">
                {projectName} • saved as <span className="font-mono">canva-links.txt</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#5c726f] transition-colors hover:bg-[#e5efec] hover:text-[#055949]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-[#5c726f]">
              <Loader2 className="h-4 w-4 animate-spin text-[#7d2ae8]" />
              Loading saved links…
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                  Original Canva Link
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8ba19e]" />
                    <input
                      type="url"
                      value={originalLink}
                      onChange={(e) => {
                        setOriginalLink(e.target.value);
                        setError(null);
                      }}
                      placeholder="https://www.canva.com/design/..."
                      className="w-full rounded-[10px] bg-[#eef5f3] py-2.5 pl-9 pr-3 text-sm font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#7d2ae8]/25"
                    />
                  </div>
                  {originalLink.trim() && (
                    <button
                      type="button"
                      onClick={() => openExternal(originalLink)}
                      title="Open link"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#f0e6ff] text-[#7d2ae8] transition-colors hover:bg-[#e4d2ff]"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-extrabold uppercase tracking-wider text-[#4c6662]">
                  Backup Canva Link
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8ba19e]" />
                    <input
                      type="url"
                      value={backupLink}
                      onChange={(e) => {
                        setBackupLink(e.target.value);
                        setError(null);
                      }}
                      placeholder="https://www.canva.com/design/..."
                      className="w-full rounded-[10px] bg-[#eef5f3] py-2.5 pl-9 pr-3 text-sm font-semibold text-[#055949] placeholder-[#7c8c89] outline-none transition-all focus:bg-white focus:ring-2 focus:ring-[#7d2ae8]/25"
                    />
                  </div>
                  {backupLink.trim() && (
                    <button
                      type="button"
                      onClick={() => openExternal(backupLink)}
                      title="Open link"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#f0e6ff] text-[#7d2ae8] transition-colors hover:bg-[#e4d2ff]"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              {error && (
                <div className="rounded-[10px] border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-[#e5efec] pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-[10px] px-4 py-2 text-xs font-bold text-[#4c6662] transition-colors hover:bg-[#e5efec]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || saving}
              className="inline-flex items-center gap-2 rounded-[10px] bg-[#7d2ae8] px-4 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#6a21c7] disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  Save Links
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

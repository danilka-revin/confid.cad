import React, { useRef, useState } from 'react';
import {
  Download,
  Eye,
  FolderOpen,
  GitBranch,
  Grid,
  Minus,
  Moon,
  Plus,
  Redo2,
  Save,
  Scissors,
  Search,
  Square,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DICTIONARY } from '../i18n/strings';
import {
  applyGitSelfUpdate,
  checkGitHubUpdates,
  closeDesktopWindow,
  isTauriDesktop,
  minimizeDesktopWindow,
  saveBinaryFileNativeOrDownload,
  toggleMaximizeDesktopWindow,
  type GitHubUpdateInfo,
} from '../lib/desktopBridge';
import { useStudioStore } from '../store/useStudioStore';
import type { ShadingMode } from '../types/cad';
import { cadKernel } from '../worker/kernelClient';

export const FramelessTitlebar: React.FC = () => {
  const locale = useStudioStore((s) => s.locale);
  const setLocale = useStudioStore((s) => s.setLocale);
  const theme = useStudioStore((s) => s.theme);
  const toggleTheme = useStudioStore((s) => s.toggleTheme);
  const soundEnabled = useStudioStore((s) => s.soundEnabled);
  const toggleSound = useStudioStore((s) => s.toggleSound);

  const tabs = useStudioStore((s) => s.tabs);
  const activeTabId = useStudioStore((s) => s.activeTabId);
  const switchTab = useStudioStore((s) => s.switchTab);
  const closeTab = useStudioStore((s) => s.closeTab);
  const createNewEmptyPart = useStudioStore((s) => s.createNewEmptyPart);
  const getActiveDoc = useStudioStore((s) => s.getActiveDoc);
  const openDocumentTab = useStudioStore((s) => s.openDocumentTab);
  const appendFeature = useStudioStore((s) => s.appendFeature);

  const shadingMode = useStudioStore((s) => s.shadingMode);
  const setShadingMode = useStudioStore((s) => s.setShadingMode);
  const showGrid = useStudioStore((s) => s.showGrid);
  const toggleGrid = useStudioStore((s) => s.toggleGrid);
  const gridSnapMm = useStudioStore((s) => s.gridSnapMm);
  const setGridSnapMm = useStudioStore((s) => s.setGridSnapMm);
  const sectionCutEnabled = useStudioStore((s) => s.sectionEnabled);
  const toggleSectionCut = useStudioStore((s) => s.toggleSectionCut);

  const undo = useStudioStore((s) => s.undo);
  const redo = useStudioStore((s) => s.redo);
  const undoCount = useStudioStore((s) => s.undoStack.length);
  const redoCount = useStudioStore((s) => s.redoStack.length);
  const setCommandPaletteOpen = useStudioStore((s) => s.setCommandPaletteOpen);
  const showToast = useStudioStore((s) => s.showToast);

  const t = DICTIONARY[locale];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [updateInfo, setUpdateInfo] = useState<GitHubUpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleSaveConfid = async () => {
    const doc = getActiveDoc();
    const bytes = new TextEncoder().encode(JSON.stringify(doc, null, 2)).buffer;
    await saveBinaryFileNativeOrDownload(bytes, doc.title, 'application/json');
    showToast(`${t.saveProject}: ${doc.title}`);
  };

  const handleExportFormat = async (fmt: 'step' | 'stl') => {
    const doc = getActiveDoc();
    try {
      const res = await cadKernel.exportFile(doc, fmt);
      const base = doc.title.replace(/\.(confid|kcad)$/i, '');
      await saveBinaryFileNativeOrDownload(res.bytes, `${base}.${res.ext}`, res.mime);
      showToast(`Exported ${base}.${res.ext}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.confid') || lower.endsWith('.kcad') || lower.endsWith('.json')) {
      const txt = await file.text();
      const parsed = JSON.parse(txt);
      await openDocumentTab(parsed);
      showToast(`Opened ${file.name}`);
      return;
    }

    if (lower.endsWith('.step') || lower.endsWith('.stp') || lower.endsWith('.stl')) {
      const buf = new Uint8Array(await file.arrayBuffer());
      let binary = '';
      for (let i = 0; i < buf.length; i++) binary += String.fromCharCode(buf[i]);
      const base64 = btoa(binary);
      const format = lower.endsWith('.stl') ? 'stl' : 'step';
      await appendFeature({
        id: `imp_${Date.now().toString(36)}`,
        name: `Import ${file.name}`,
        suppressed: false,
        kind: 'imported_brep',
        bodyName: file.name.replace(/\.\w+$/, ''),
        color: '#9aa0a8',
        format,
        fileContentBase64: base64,
      });
      showToast(`Imported ${file.name}`);
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    const info = await checkGitHubUpdates();
    setUpdateInfo(info);
    setCheckingUpdate(false);
    if (info.canSelfPull) {
      const out = await applyGitSelfUpdate();
      showToast(out);
    } else {
      showToast(`${info.versionOrBranch}: ${info.summary}`);
    }
  };

  const cycleShading = () => {
    const order: ShadingMode[] = ['studio', 'anodized', 'ceramic', 'zebra', 'wireframe'];
    const next = order[(order.indexOf(shadingMode) + 1) % order.length];
    setShadingMode(next);
  };

  const cycleSnap = () => {
    const order = [0, 0.5, 1, 5, 10];
    const next = order[(order.indexOf(gridSnapMm) + 1) % order.length] ?? 1;
    setGridSnapMm(next);
  };

  return (
    <header
      data-tauri-drag-region
      className="h-10 w-full bg-[var(--bg-deepest)] border-b border-[var(--border-hairline)] px-3 flex items-center justify-between gap-2 z-40 shrink-0"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".confid,.kcad,.json,.step,.stp,.stl"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Brand + File/Undo Strip + Multi-Part Document Tabs */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-[var(--border-hairline)] shrink-0">
          <div className="w-5 h-5 rounded-[5px] bg-[var(--accent)] flex items-center justify-center text-[var(--accent-ink)] font-mono-num text-[11px] font-semibold">
            C
          </div>
          <span className="text-[13px] font-medium tracking-tight text-[var(--text-primary)]">
            {t.appName}
          </span>
        </div>

        {/* File & Undo quick strip */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            title={t.openFile}
            className="h-7 px-2 rounded-[6px] tactile-control flex items-center gap-1 text-[12px] text-[var(--text-secondary)]"
          >
            <FolderOpen size={14} strokeWidth={1.5} />
          </button>
          <button
            onClick={handleSaveConfid}
            title={t.saveProject}
            className="h-7 px-2 rounded-[6px] tactile-control flex items-center gap-1 text-[12px] text-[var(--text-secondary)]"
          >
            <Save size={14} strokeWidth={1.5} />
          </button>
          <button
            onClick={() => handleExportFormat('step')}
            title={t.exportStep}
            className="h-7 px-2 rounded-[6px] tactile-control flex items-center gap-1 text-[11px] font-mono-num text-[var(--text-secondary)]"
          >
            <Download size={13} strokeWidth={1.5} />
            <span>STEP</span>
          </button>
          <button
            onClick={() => handleExportFormat('stl')}
            title={t.exportStl}
            className="h-7 px-2 rounded-[6px] tactile-control flex items-center gap-1 text-[11px] font-mono-num text-[var(--text-secondary)]"
          >
            <span>STL</span>
          </button>
          <button
            onClick={undo}
            disabled={undoCount === 0}
            title="Undo (Ctrl+Z)"
            className="h-7 w-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-35"
          >
            <Undo2 size={14} strokeWidth={1.5} />
          </button>
          <button
            onClick={redo}
            disabled={redoCount === 0}
            title="Redo (Ctrl+Y)"
            className="h-7 w-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)] disabled:opacity-35"
          >
            <Redo2 size={14} strokeWidth={1.5} />
          </button>
        </div>

        {/* Clean Empty-Project Tabs */}
        <div className="hidden lg:flex items-center gap-1 pl-2 border-l border-[var(--border-hairline)] overflow-x-auto max-w-[300px]">
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                onClick={() => switchTab(tab.id)}
                className={`h-7 px-2.5 rounded-[6px] flex items-center gap-1.5 text-[12px] cursor-pointer shrink-0 transition-colors ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-secondary)]'
                }`}
              >
                <span className="truncate max-w-[110px] font-mono-num text-[11px]">{tab.title}</span>
                {tabs.length > 1 && (
                  <button
                    onClick={(ev) => {
                      ev.stopPropagation();
                      closeTab(tab.id);
                    }}
                    className="opacity-60 hover:opacity-100"
                  >
                    <X size={11} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            onClick={createNewEmptyPart}
            title={t.newProject}
            className="h-7 w-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)] shrink-0"
          >
            <Plus size={13} strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Center Viewport Controls: Snap, Grid, Shading, Section Cut */}
      <div className="flex items-center gap-1">
        <button
          onClick={toggleGrid}
          title={t.gridToggle}
          className={`h-7 px-2 rounded-[6px] flex items-center gap-1 text-[11px] ${
            showGrid
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)]'
              : 'tactile-control text-[var(--text-muted)]'
          }`}
        >
          <Grid size={13} />
        </button>

        <button
          onClick={cycleSnap}
          className="h-7 px-2.5 rounded-[6px] tactile-control font-mono-num text-[11px] text-[var(--text-secondary)]"
          title={t.snapLabel}
        >
          {t.snapLabel}: {gridSnapMm === 0 ? 'Off' : `${gridSnapMm}mm`}
        </button>

        <button
          onClick={cycleShading}
          className="h-7 px-2.5 rounded-[6px] tactile-control flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]"
          title="Viewport Shading"
        >
          <Eye size={13} />
          <span>
            {{ studio: t.shadingStudio, anodized: t.shadingAnodized, ceramic: t.shadingCeramic, zebra: t.shadingZebra, wireframe: t.shadingWireframe }[shadingMode]}
          </span>
        </button>

        <button
          onClick={toggleSectionCut}
          title={t.sectionCut}
          className={`h-7 px-2 rounded-[6px] flex items-center gap-1 text-[11px] ${
            sectionCutEnabled
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]'
              : 'tactile-control text-[var(--text-secondary)]'
          }`}
        >
          <Scissors size={13} />
          <span className="hidden md:inline">{t.sectionCut}</span>
        </button>
      </div>

      {/* Right Command Search, Language, Theme & Native Window Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => setCommandPaletteOpen(true)}
          className="h-7 px-2.5 rounded-[6px] tactile-control flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]"
        >
          <Search size={13} strokeWidth={1.5} />
          <span className="hidden xl:inline">{t.commandSearch}</span>
        </button>

        <button
          onClick={handleCheckUpdate}
          disabled={checkingUpdate}
          title={updateInfo ? `${updateInfo.versionOrBranch}` : 'GitHub Sync'}
          className="h-7 px-2 rounded-[6px] tactile-control flex items-center gap-1 text-[11px] text-[var(--text-secondary)]"
        >
          <GitBranch size={13} strokeWidth={1.5} />
        </button>

        <button
          onClick={() => setLocale(locale === 'ru' ? 'en' : 'ru')}
          className="h-7 px-2 rounded-[6px] tactile-control font-mono-num text-[11px] uppercase text-[var(--text-secondary)]"
        >
          {locale}
        </button>

        <button
          onClick={toggleSound}
          className="h-7 w-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)]"
        >
          {soundEnabled ? <Volume2 size={13} strokeWidth={1.5} /> : <VolumeX size={13} strokeWidth={1.5} />}
        </button>

        <button
          onClick={toggleTheme}
          className="h-7 w-7 rounded-[6px] tactile-control flex items-center justify-center text-[var(--text-secondary)]"
        >
          {theme === 'dark' ? <Sun size={13} strokeWidth={1.5} /> : <Moon size={13} strokeWidth={1.5} />}
        </button>

        {isTauriDesktop() && (
          <div className="flex items-center pl-1 border-l border-[var(--border-hairline)]">
            <button
              onClick={minimizeDesktopWindow}
              className="w-7 h-7 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] rounded-[5px]"
            >
              <Minus size={13} />
            </button>
            <button
              onClick={toggleMaximizeDesktopWindow}
              className="w-7 h-7 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-raised)] rounded-[5px]"
            >
              <Square size={11} />
            </button>
            <button
              onClick={closeDesktopWindow}
              className="w-7 h-7 flex items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--negative)] hover:text-white rounded-[5px]"
            >
              <X size={13} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

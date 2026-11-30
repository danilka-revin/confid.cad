import React, { useEffect } from 'react';
import { Eye } from 'lucide-react';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { FramelessTitlebar } from './components/FramelessTitlebar';
import { InspectorIsland } from './components/InspectorIsland';
import { LeftModelingRail } from './components/LeftModelingRail';
import { OperationHudPopover } from './components/OperationHudPopover';
import { ParametricTimelineBar } from './components/ParametricTimelineBar';
import { ParametersModal } from './components/ParametersModal';
import { RadialOptionWheel } from './components/RadialOptionWheel';
import { SceneOutlinerIsland } from './components/SceneOutlinerIsland';
import { DICTIONARY } from './i18n/strings';
import { useStudioStore } from './store/useStudioStore';
import { BRepViewport3D } from './viewport/BRepViewport3D';

export const App: React.FC = () => {
  const zenMode = useStudioStore((s) => s.zenMode);
  const toggleZenMode = useStudioStore((s) => s.toggleZenMode);
  const statusToast = useStudioStore((s) => s.statusToast);
  const locale = useStudioStore((s) => s.locale);
  const t = DICTIONARY[locale];

  // Boot clean OpenCascade B-Rep session immediately into empty 3D viewport
  useEffect(() => {
    useStudioStore.getState().rebuildMesh();
  }, []);

  // Global Direct + Parametric 3D Modeling Shortcuts
  useEffect(() => {
    const isTyping = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const store = useStudioStore.getState();
      store.setKeyPressed(e.key, true);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        store.setCommandPaletteOpen(!store.commandPaletteOpen);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        store.createNewEmptyPart();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        if (!isTyping(e.target)) {
          e.preventDefault();
          store.duplicateSelectedBody();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (!isTyping(e.target)) {
          e.preventDefault();
          store.undo();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (!isTyping(e.target)) {
          e.preventDefault();
          store.redo();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (store.activeOperation) store.cancelActiveOperation();
        if (store.creationSession || store.activeTool.startsWith('draw_')) {
          store.setCreationSession(null);
          store.setActiveTool('select');
        }
        if (store.activeSketchId) store.finishActiveSketch();
        store.setRadialMenuPos(null);
        store.setCommandPaletteOpen(false);
        store.setParametersModalOpen(false);
        return;
      }

      if (e.key === 'Enter' && !store.commandPaletteOpen && !isTyping(e.target)) {
        if (store.activeOperation) {
          e.preventDefault();
          store.commitActiveOperation();
          return;
        }
        if (store.creationSession) {
          e.preventDefault();
          store.commitCreationSession();
          return;
        }
      }

      if (isTyping(e.target)) return;

      if (store.activeSketchId) {
        if (e.key === 'Delete' || e.key === 'Backspace') {
          const selectedIds = store.selectedSketchShapeIds.length
            ? [...store.selectedSketchShapeIds]
            : store.selectedSketchShapeId ? [store.selectedSketchShapeId] : [];
          if (selectedIds.length) {
            void (async () => {
              for (const shapeId of selectedIds) await store.deleteSketchShape(store.activeSketchId!, shapeId);
            })();
          }
          return;
        }
        if (e.key.toUpperCase() === 'V') {
          store.setActiveTool('sketch_select');
          return;
        }
        const sketchTools: Record<string, 'sketch_line' | 'sketch_arc' | 'sketch_ellipse' | 'sketch_rect' | 'sketch_circle' | 'sketch_slot' | 'sketch_polygon' | 'sketch_polyline'> = {
          '1': 'sketch_line',
          '7': 'sketch_arc',
          '8': 'sketch_ellipse',
          '2': 'sketch_rect',
          '3': 'sketch_circle',
          '4': 'sketch_slot',
          '5': 'sketch_polygon',
          '6': 'sketch_polyline',
        };
        const sketchTool = sketchTools[e.key];
        if (sketchTool) store.setActiveTool(sketchTool);
        else if (e.key.toUpperCase() === 'E') store.openOperationDialog('extrude');
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        store.deleteSelectedEntity();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        store.toggleZenMode();
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        store.setRadialMenuPos(
          store.radialMenuPos
            ? null
            : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
        );
        return;
      }

      switch (e.key.toUpperCase()) {
        case '1':
          store.setSelectionFilter('vertex');
          break;
        case '2':
          store.setSelectionFilter('edge');
          break;
        case '3':
          store.setSelectionFilter('face');
          break;
        case '4':
          store.setSelectionFilter('body');
          break;
        case 'V':
          store.setActiveTool('select');
          break;
        case 'G':
          store.setActiveTool('move');
          break;
        case 'R':
          store.setActiveTool('rotate');
          break;
        case 'B':
          store.setActiveTool('draw_box');
          break;
        case 'Y':
          store.setActiveTool('draw_cylinder');
          break;
        case 'O':
          store.setActiveTool('draw_sphere');
          break;
        case 'T':
          store.setActiveTool('draw_torus');
          break;
        case 'N':
          store.setActiveTool('draw_cone');
          break;
        case 'S':
          store.startSketchOnPlaneOrSelection();
          break;
        case 'E':
          store.openOperationDialog('extrude');
          break;
        case 'W':
          store.openOperationDialog('revolve');
          break;
        case 'L':
          store.openOperationDialog('loft');
          break;
        case 'U':
          store.openOperationDialog('pipe');
          break;
        case 'F':
          store.openOperationDialog('fillet');
          break;
        case 'C':
          store.openOperationDialog('chamfer');
          break;
        case 'Q':
          store.openOperationDialog('offset_face');
          break;
        case 'H':
          store.openOperationDialog('shell');
          break;
        case 'A':
          store.openOperationDialog('boolean');
          break;
        case 'K':
          store.openOperationDialog('split_body');
          break;
        case 'M':
          store.openOperationDialog('mirror');
          break;
        case 'P':
          store.openOperationDialog('circular_pattern');
          break;
        case 'J':
          store.openOperationDialog('linear_pattern');
          break;
        case 'D':
          store.openOperationDialog('draft');
          break;
        case 'X':
          store.setParametersModalOpen(true);
          break;
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      useStudioStore.getState().setKeyPressed(e.key, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden bg-[var(--bg-viewport)]">
      <FramelessTitlebar />

      <main className="relative flex-1 w-full overflow-hidden">
        {/* 100% Edge-to-Edge Interactive 3D B-Rep Viewport */}
        <BRepViewport3D />

        {/* Clean Ergonomic Side Layout (NO Bottom Toolbar!) */}
        {!zenMode && (
          <div className="pointer-events-none absolute inset-0 p-2.5 flex items-start justify-between gap-2.5">
            {/* Left Side: Vertical Modeling Rail + Scene Outliner */}
            <div className="flex items-start gap-2 h-full max-h-[calc(100vh-60px)]">
              <LeftModelingRail />
              <SceneOutlinerIsland />
            </div>

            {/* Top-Center Floating Operation / Sketch / Creation HUD + Compact Timeline */}
            <div className="flex flex-col items-center gap-2 pt-0.5">
              <OperationHudPopover />
              <ParametricTimelineBar />
            </div>

            {/* Right Side: Live Inspector & Measurements */}
            <div className="flex items-start h-full max-h-[calc(100vh-60px)]">
              <InspectorIsland />
            </div>
          </div>
        )}

        {/* Zen Mode Exit Pill */}
        {zenMode && (
          <button
            onClick={toggleZenMode}
            className="pointer-events-auto absolute top-3 left-3 z-30 tactile-island rounded-full px-3 py-1.5 flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <Eye size={13} />
            <span>{t.zenMode} (Tab)</span>
          </button>
        )}

        {/* Subtle Status Toast */}
        {statusToast && (
          <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-40 tactile-island rounded-full px-4 py-1.5 text-[12px] text-[var(--text-primary)] shadow-lg">
            {statusToast}
          </div>
        )}
      </main>

      <ParametersModal />
      <CommandPaletteModal />
      <RadialOptionWheel />
    </div>
  );
};

export default App;

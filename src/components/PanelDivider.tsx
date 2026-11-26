import { useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { MultiLayoutComponentId, State } from '../state/app-state';
import { loadLocal, saveLocal } from '../state/mcp-viewstate';
import { clamp } from '../state/mcp-tools-logic';

const panelOrder: MultiLayoutComponentId[] = ['editor', 'viewer', 'customizer'];
const minimum = 12;

function loadWidths(key: string, count: number): number[] {
  if (count < 2) return [];
  try {
    const widths = JSON.parse(loadLocal(key) ?? 'null');
    if (Array.isArray(widths) && widths.length === count &&
        widths.every(w => Number.isFinite(w) && w >= minimum - 1e-8) &&
        Math.abs(widths.reduce((sum, w) => sum + w, 0) - 100) < 1e-6) return widths;
  } catch { /* Invalid preferences fall back to equal widths. */ }
  return Array(count).fill(100 / count);
}

interface ResizeControl {
  width: number;
  maxWidth: number;
  resize: (width: number) => number;
}

export function usePanelWidths(layout: State['view']['layout']) {
  const visible = panelOrder.filter(id => layout.mode === 'multi' && layout[id]);
  const key = 'openscad-playground.panel-widths.v1.' + visible.join('-');
  const [sizes, setSizes] = useState<Record<string, number[]>>({});
  const count = visible.length;
  const saved = useMemo(() => loadWidths(key, count), [key, count]);
  const widths = sizes[key] ?? saved;
  // The viewer absorbs the difference, or the customizer if the viewer is hidden.
  const fill = visible.includes('viewer') ? visible.indexOf('viewer') : count - 1;

  return (id: 'editor' | 'customizer'): ResizeControl | undefined => {
    const index = visible.indexOf(id);
    if (count < 2 || index < 0 || index === fill) return;
    const pairWidth = widths[index] + widths[fill];
    const maxWidth = pairWidth - minimum;
    return {
      width: widths[index], maxWidth,
      resize(width) {
        const next = widths.slice();
        next[index] = clamp(width, minimum, maxWidth);
        next[fill] = pairWidth - next[index];
        setSizes(previous => ({ ...previous, [key]: next }));
        saveLocal(key, JSON.stringify(next));
        return next[index];
      },
    };
  };
}

type SidePanelProps = { id: 'editor' | 'customizer'; control?: ResizeControl; children: ReactNode };

export function SidePanel({ id, control, children }: SidePanelProps) {
  const ref = useRef<HTMLDivElement>(null);
  const saveNativeWidth = useEffectEvent((panel: HTMLDivElement) => {
    if (!control || !panel.style.width.endsWith('px')) return;
    const row = panel.parentElement!.getBoundingClientRect().width;
    if (!row) return;
    const width = panel.getBoundingClientRect().width * 100 / row;
    const percent = control.resize(width);
    panel.style.width = percent + '%';
  });

  useLayoutEffect(() => {
    const panel = ref.current!;
    let frame = 0;
    // Restore percentage widths after a native drag, outside the observer callback.
    const observer = new ResizeObserver(() => {
      if (panel.style.width.endsWith('px')) {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => saveNativeWidth(panel));
      }
    });
    observer.observe(panel, { box: 'border-box' });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  if (!control) return <div ref={ref} style={{ display: 'contents' }}>{children}</div>;
  const { width, maxWidth, resize } = control;
  const step = id === 'editor' ? 2 : -2;
  const keys: Record<string, number> = {
    ArrowLeft: width - step, ArrowRight: width + step, Home: minimum, End: maxWidth,
  };
  return (
    <div ref={ref} className="native-resizable-panel flex flex-column flex-none relative overflow-hidden" dir={id === 'editor' ? 'ltr' : 'rtl'}
      style={{ width: width + '%', minWidth: minimum + '%', maxWidth: maxWidth + '%' }}>
      {children}
      <span className="panel-grip-focus absolute bottom-0 pointer-events-none" role="separator" tabIndex={0}
        aria-label={'Resize ' + id} aria-orientation="vertical" aria-valuenow={Math.round(width)}
        aria-valuemin={minimum} aria-valuemax={Math.round(maxWidth)} aria-valuetext={Math.round(width) + '% wide'}
        onKeyDown={event => {
          if (!Object.hasOwn(keys, event.key)) return;
          event.preventDefault();
          resize(keys[event.key]);
        }} />
    </div>
  );
}

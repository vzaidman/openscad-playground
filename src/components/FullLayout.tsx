// Portions of this file are Copyright 2021 Google LLC, and licensed under GPL2+. See COPYING.

import React, { useContext } from 'react';
import { MultiLayoutComponentId } from '../state/app-state';
import EditorPanel from './EditorPanel';
import ViewerPanel, { ViewerPanelHandle } from './ViewerPanel';
import Footer from './Footer';
import { ModelContext } from './contexts';
import PanelSwitcher from './PanelSwitcher';
import { SidePanel, usePanelWidths } from './PanelDivider';
import { ConfirmDialog } from 'primereact/confirmdialog';
import CustomizerPanel from './CustomizerPanel';
import WasmStatusBanner from './WasmStatusBanner';

const panelLayers = {
  editor: { editor: 3, viewer: 1, customizer: 0 },
  viewer: { editor: 2, viewer: 3, customizer: 1 },
  customizer: { editor: 0, viewer: 1, customizer: 3 },
};

/** The full UI: tab bar, editor / viewer / customizer panels and footer. */
export default function FullLayout({viewerRef}: {viewerRef?: React.Ref<ViewerPanelHandle>}) {
  const model = useContext(ModelContext);
  if (!model) throw new Error('No model');
  const { layout } = model.state.view;
  const resizeControl = usePanelWidths(layout);

  function panelProps(id: MultiLayoutComponentId) {
    const single = layout.mode === 'single';
    const hidden = single && layout.focus !== id && id !== 'viewer';
    const style = single
      ? { flex: 1, zIndex: panelLayers[id][layout.focus] }
      : { flex: '1 1 0px', minWidth: 0, display: layout[id] ? 'flex' : 'none' };
    const className = [
      id !== 'viewer' && 'opacity-animated',
      single && 'absolute-fill',
      hidden && 'opacity-0',
    ].filter(Boolean).join(' ');
    return { className, style };
  }

  return (
    <div className="flex flex-column" style={{ flex: 1 }}>
      <PanelSwitcher />
      <WasmStatusBanner />
      <div className={layout.mode === 'multi' ? 'flex flex-row' : 'flex flex-column relative'} style={{ flex: 1 }}>
        <SidePanel id="editor" control={resizeControl('editor')}>
          <EditorPanel {...panelProps('editor')} />
        </SidePanel>
        <ViewerPanel ref={viewerRef} {...panelProps('viewer')} />
        <SidePanel id="customizer" control={resizeControl('customizer')}>
          <CustomizerPanel {...panelProps('customizer')} />
        </SidePanel>
      </div>
      <Footer />
      <ConfirmDialog />
    </div>
  );
}

import React, { useState, useEffect } from 'react';
import { TabletAppView } from './TabletAppView';
import { TermosInspecaoView } from './TermosInspecaoView';
import { PerfilAssistenciaView } from './PerfilAssistenciaView';

export type FiscalizacaoSubTab = 'eletronica' | 'termo_inspecao' | 'perfil_assistencia';

interface FiscalizacaoViewProps {
  initialTab?: FiscalizacaoSubTab;
  onTabChange?: (tab: FiscalizacaoSubTab) => void;
  onExitFiscalizacao?: () => void;
  isTopBarHidden?: boolean;
  onToggleTopBar?: () => void;
}

export const FiscalizacaoView: React.FC<FiscalizacaoViewProps> = ({
  initialTab = 'eletronica',
  onTabChange,
  onExitFiscalizacao,
  isTopBarHidden,
  onToggleTopBar
}) => {
  const [activeSubTab, setActiveSubTab] = useState<FiscalizacaoSubTab>(initialTab);

  useEffect(() => {
    if (initialTab) {
      setActiveSubTab(initialTab);
    }
  }, [initialTab]);

  const handleTabSelect = (tab: FiscalizacaoSubTab) => {
    setActiveSubTab(tab);
    if (onTabChange) {
      onTabChange(tab);
    }
  };

  // 1. Sub-seção: Termo de Inspeção (Todos os Termos, Intimações, Notificações, Autos, Filtros)
  if (activeSubTab === 'termo_inspecao') {
    return (
      <div className="relative animate-in fade-in duration-150">
        <TermosInspecaoView />
      </div>
    );
  }

  // 2. Sub-seção: Perfil de Assistência Farmacêutica
  if (activeSubTab === 'perfil_assistencia') {
    return (
      <div className="relative animate-in fade-in duration-150">
        <PerfilAssistenciaView />
      </div>
    );
  }

  // 3. Sub-seção: Fiscalização Eletrônica (Tablet App de Campo)
  return (
    <div className="relative animate-in fade-in duration-150">
      <TabletAppView 
        onSwitchToWebAdmin={() => handleTabSelect('termo_inspecao')}
        onExitFiscalizacao={onExitFiscalizacao}
        isTopBarHidden={isTopBarHidden}
        onToggleTopBar={onToggleTopBar}
      />
    </div>
  );
};

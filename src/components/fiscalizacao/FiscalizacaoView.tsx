import React, { useState, useEffect } from 'react';
import { TabletAppView } from './TabletAppView';
import { TermosInspecaoView } from './TermosInspecaoView';
import { PerfilAssistenciaView } from './PerfilAssistenciaView';
import { PafView } from './PafView';
import { AccessDeniedView } from '../common/AccessDeniedView';
import { AuthUser, UserRole } from '../../types';
import { storageService } from '../../services/storageService';
import { hasModulePermission } from '../../utils/permissionUtils';

export type FiscalizacaoSubTab = 'eletronica' | 'termo_inspecao' | 'perfil_assistencia' | 'paf';

interface FiscalizacaoViewProps {
  initialTab?: FiscalizacaoSubTab;
  initialPafId?: string | null;
  onTabChange?: (tab: FiscalizacaoSubTab) => void;
  onExitFiscalizacao?: () => void;
  isTopBarHidden?: boolean;
  onToggleTopBar?: () => void;
  currentRole?: UserRole;
  authUser?: AuthUser | null;
}

export const FiscalizacaoView: React.FC<FiscalizacaoViewProps> = ({
  initialTab = 'eletronica',
  initialPafId = null,
  onTabChange,
  onExitFiscalizacao,
  isTopBarHidden,
  onToggleTopBar,
  currentRole,
  authUser
}) => {
  const [activeSubTab, setActiveSubTab] = useState<FiscalizacaoSubTab>(initialTab);
  const [pendingPafId, setPendingPafId] = useState<string | null>(initialPafId);

  useEffect(() => {
    if (initialTab) {
      setActiveSubTab(initialTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialPafId) {
      setPendingPafId(initialPafId);
    }
  }, [initialPafId]);

  const handleTabSelect = (tab: FiscalizacaoSubTab) => {
    setActiveSubTab(tab);
    if (onTabChange) {
      onTabChange(tab);
    }
  };

  const handleOpenPafFromTermo = (pafId: string) => {
    setPendingPafId(pafId);
    handleTabSelect('paf');
  };

  const effectiveUser = authUser ?? storageService.getCurrentAuthUser();
  const canAccessPaf = hasModulePermission(effectiveUser, 'paf', currentRole);

  // 1. Sub-seção: Termo de Inspeção (Todos os Termos, Intimações, Notificações, Autos, Filtros)
  if (activeSubTab === 'termo_inspecao') {
    return (
      <div className="relative animate-in fade-in duration-150">
        <TermosInspecaoView onOpenPaf={handleOpenPafFromTermo} />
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

  // 3. Sub-seção: PAF – Processo Administrativo Fiscal (POP 002)
  if (activeSubTab === 'paf') {
    if (!canAccessPaf) {
      return (
        <AccessDeniedView
          attemptedSection="paf"
          authUser={effectiveUser}
          onNavigateToAllowed={() => {
            if (onExitFiscalizacao) onExitFiscalizacao();
            else handleTabSelect('eletronica');
          }}
        />
      );
    }

    return (
      <div className="relative animate-in fade-in duration-150">
        <PafView
          initialPafId={pendingPafId}
          currentRole={currentRole}
          authUser={effectiveUser}
        />
      </div>
    );
  }

  // 4. Sub-seção: Fiscalização Eletrônica (Tablet App de Campo)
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

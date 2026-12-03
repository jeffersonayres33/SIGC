import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Navbar, PafDevolutivaNotificationItem } from './components/Navbar';
import { Sidebar, MainSection } from './components/Sidebar';
import { DashboardView } from './components/dashboard/DashboardView';
import { ProfissionaisView } from './components/cadastros/ProfissionaisView';
import { EmpresasView } from './components/cadastros/EmpresasView';
import { CadastrosBasicosView } from './components/cadastros/CadastrosBasicosView';
import { FinanceiroView } from './components/financeiro/FinanceiroView';
import { JuridicoView } from './components/juridico/JuridicoView';
import { FiscalizacaoView, FiscalizacaoSubTab } from './components/fiscalizacao/FiscalizacaoView';
import { RelatoriosView } from './components/relatorios/RelatoriosView';
import { FormulariosView } from './components/formularios/FormulariosView';
import { ProtocolosView } from './components/protocolos/ProtocolosView';
import { PortalView } from './components/portal/PortalView';
import { MicrosservicosView } from './components/arquitetura/MicrosservicosView';
import { DevConfiguracaoView } from './components/configuracoes/DevConfiguracaoView';
import { ConfiguracoesView, ConfigTab } from './components/configuracoes/ConfiguracoesView';
import { BackupRestoreConfig } from './components/configuracoes/BackupRestoreConfig';
import { FuncionariosView } from './components/cadastros/FuncionariosView';
import { ConselheirosDiretoriaView } from './components/cadastros/ConselheirosDiretoriaView';
import { SitePublicoView } from './components/publico/SitePublicoView';
import { WebsiteAdminView, WebsiteSubTab } from './components/website/WebsiteAdminView';
import { TransparenciaAdminView } from './components/transparencia/TransparenciaAdminView';
import { PortalTransparenciaView } from './components/transparencia/PortalTransparenciaView';
import { LoginView } from './components/auth/LoginView';
import { ToastContainer } from './components/common/ToastContainer';

import { CrtModal } from './components/modals/CrtModal';
import { BoletoPixModal } from './components/modals/BoletoPixModal';
import { CdaModal } from './components/modals/CdaModal';
import { UserProfileModal } from './components/modals/UserProfileModal';
import { SupabaseManagerModal } from './components/common/SupabaseManagerModal';
import { SyncErrorModal } from './components/common/SyncErrorModal';

import { UserRole, Empresa, LancamentoFinanceiro, ProcessoCobranca, AuthUser } from './types';
import { storageService } from './services/storageService';
import { toastService } from './services/toastService';
import { hasModulePermission, getDefaultAllowedSection, getModuleName } from './utils/permissionUtils';
import {
  canUserGiveCienciaDevolutiva,
  getPendingDevolutivasCienciaPaf,
  resolveUserPafCompetencias
} from './utils/pafUtils';
import { AccessDeniedView } from './components/common/AccessDeniedView';

export default function App() {
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => storageService.getCurrentAuthUser());
  const [showLoginScreen, setShowLoginScreen] = useState(false);
  const [showPublicTransparencia, setShowPublicTransparencia] = useState(false);
  const [activeSection, setActiveSection] = useState<MainSection>(() => getDefaultAllowedSection(storageService.getCurrentAuthUser(), storageService.getCurrentAuthUser()?.role));
  const [configTab, setConfigTab] = useState<ConfigTab>('geral');
  const [cadastrosBasicosGroup, setCadastrosBasicosGroup] = useState<'PROFISSIONAIS' | 'EMPRESAS' | 'PROTOCOLOS' | 'FUNCIONARIOS' | 'ADMIN'>('PROFISSIONAIS');
  const [fiscalizacaoSubTab, setFiscalizacaoSubTab] = useState<FiscalizacaoSubTab>('eletronica');
  const [websiteSubTab, setWebsiteSubTab] = useState<WebsiteSubTab>('noticias');
  const [currentUserRole, setCurrentUserRole] = useState<UserRole>(() => {
    const saved = storageService.getCurrentAuthUser();
    return saved ? saved.role : 'ADMIN';
  });
  const [networkStatus, setNetworkStatus] = useState(storageService.getNetworkStatus());
  const [councilConfig, setCouncilConfig] = useState(storageService.getCouncilConfig());
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSupabaseModalOpen, setIsSupabaseModalOpen] = useState(false);
  const [isUserProfileOpen, setIsUserProfileOpen] = useState(false);
  const [syncErrors, setSyncErrors] = useState(storageService.getSyncErrors());
  const [isSyncErrorModalOpen, setIsSyncErrorModalOpen] = useState(false);
  const [storageTick, setStorageTick] = useState(0);
  const notifiedDevolutivasLoginRef = useRef<string | null>(null);

  // Modals state
  const [crtEmpresa, setCrtEmpresa] = useState<Empresa | null>(null);
  const [boletoLancamento, setBoletoLancamento] = useState<LancamentoFinanceiro | null>(null);
  const [cdaProcesso, setCdaProcesso] = useState<ProcessoCobranca | null>(null);

  // Immersive topbar state for Fiscalização Eletrônica
  const [isTopBarHidden, setIsTopBarHidden] = useState(false);
  const isFiscalizacaoEletronica = activeSection === 'fiscalizacao' && fiscalizacaoSubTab === 'eletronica';
  const prevIsEletronicaRef = useRef<boolean>(false);

  useEffect(() => {
    // When transitioning into Fiscalização Eletrônica, automatically slide topbars up
    if (isFiscalizacaoEletronica && !prevIsEletronicaRef.current) {
      setIsTopBarHidden(true);
    } else if (!isFiscalizacaoEletronica && prevIsEletronicaRef.current) {
      setIsTopBarHidden(false);
    }
    prevIsEletronicaRef.current = isFiscalizacaoEletronica;
  }, [isFiscalizacaoEletronica]);

  const handleExitFiscalizacao = () => {
    if (isTopBarHidden) {
      setIsTopBarHidden(false);
      toastService.info('Topos do SIGCON Exibidos', 'Barras superiores de navegação restauradas.');
    } else {
      setActiveSection('dashboard');
    }
  };

  useEffect(() => {
    let lastLength = storageService.getSyncErrors().length;
    const unsubscribe = storageService.subscribe(() => {
      setNetworkStatus(storageService.getNetworkStatus());
      setCouncilConfig(storageService.getCouncilConfig());
      setAuthUser(storageService.getCurrentAuthUser());
      setStorageTick(t => t + 1);
      
      const newErrors = storageService.getSyncErrors();
      setSyncErrors(newErrors);
      
      // Auto-open modal when a new database error occurs
      if (newErrors.length > lastLength) {
        setIsSyncErrorModalOpen(true);
      }
      lastLength = newErrors.length;
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const pafDevolutivaNotifications = useMemo<PafDevolutivaNotificationItem[]>(() => {
    if (!authUser) return [];
    const allPafs = storageService.getPafs();
    const funcionarios = storageService.getFuncionarios();
    const mandatosUsuario = storageService
      .getMandatosByProfissional(authUser.id, authUser.documentoLimpo || authUser.documento, authUser.numeroInscricao)
      .filter(m => storageService.isMandatoVigente(m));

    const accessInterno = resolveUserPafCompetencias({
      authUser,
      currentRole: currentUserRole,
      viewerContext: 'INTERNO',
      funcionarios,
      mandatosUsuario
    });
    const accessConselheiro = resolveUserPafCompetencias({
      authUser,
      currentRole: currentUserRole,
      viewerContext: 'PORTAL_CONSELHEIRO',
      funcionarios,
      mandatosUsuario
    });
    const accessDiretoria = resolveUserPafCompetencias({
      authUser,
      currentRole: currentUserRole,
      viewerContext: 'PORTAL_DIRETORIA',
      funcionarios,
      mandatosUsuario
    });

    const canPafInterno = hasModulePermission(authUser, 'paf', currentUserRole);
    const canConselheiro = hasModulePermission(authUser, 'portal_profissional_conselheiro', currentUserRole);
    const canDiretoria = hasModulePermission(authUser, 'portal_profissional_diretoria', currentUserRole);
    const isPortalUser = authUser.tipo === 'PROFISSIONAL' || currentUserRole === 'PORTAL_PROFISSIONAL';

    const items: PafDevolutivaNotificationItem[] = [];
    allPafs.forEach(paf => {
      const pending = getPendingDevolutivasCienciaPaf(paf);
      pending.forEach(dev => {
        let targetSection: 'paf' | 'conselheiro' | 'diretoria' | null = null;

        const isConselheiroScope =
          dev.destinoCompetencia === 'CONSELHEIRO' ||
          dev.solicitanteCompetencia === 'CONSELHEIRO' ||
          paf.faseAtual === 'AGUARDANDO_PLENARIA';
        const isDiretoriaScope =
          dev.destinoCompetencia === 'DIRETORIA' ||
          dev.solicitanteCompetencia === 'DIRETORIA' ||
          paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM' ||
          paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA';

        if (isPortalUser) {
          if (canConselheiro && isConselheiroScope && canUserGiveCienciaDevolutiva(paf, dev, accessConselheiro, authUser)) {
            targetSection = 'conselheiro';
          } else if (canDiretoria && isDiretoriaScope && canUserGiveCienciaDevolutiva(paf, dev, accessDiretoria, authUser)) {
            targetSection = 'diretoria';
          }
        } else {
          if (canPafInterno && canUserGiveCienciaDevolutiva(paf, dev, accessInterno, authUser)) {
            targetSection = 'paf';
          } else if (canConselheiro && isConselheiroScope && canUserGiveCienciaDevolutiva(paf, dev, accessConselheiro, authUser)) {
            targetSection = 'conselheiro';
          } else if (canDiretoria && isDiretoriaScope && canUserGiveCienciaDevolutiva(paf, dev, accessDiretoria, authUser)) {
            targetSection = 'diretoria';
          }
        }

        if (targetSection) {
          items.push({
            id: dev.id,
            pafId: paf.id,
            numeroProcessoFisc: paf.numeroProcessoFisc,
            empresaRazaoSocial: paf.empresaRazaoSocial,
            titulo: dev.titulo,
            resumo: dev.respostaTexto,
            respondidoPor: dev.respondidoPor,
            respondidoEm: dev.respondidoEm,
            targetSection
          });
        }
      });
    });

    return items;
  }, [authUser, currentUserRole, storageTick]);

  useEffect(() => {
    if (!authUser) {
      notifiedDevolutivasLoginRef.current = null;
      return;
    }
    const sessionKey = `${authUser.id}:${currentUserRole}`;
    if (pafDevolutivaNotifications.length > 0 && notifiedDevolutivasLoginRef.current !== sessionKey) {
      notifiedDevolutivasLoginRef.current = sessionKey;
      const primeiro = pafDevolutivaNotifications[0];
      toastService.warning(
        `${pafDevolutivaNotifications.length} Devolutiva(s) Aguardando Ciência no PAF`,
        `PAF ${primeiro.numeroProcessoFisc} (${primeiro.titulo}). Clique no sino no topo para abrir e dar ciência.`
      );
    }
  }, [authUser, currentUserRole, pafDevolutivaNotifications]);

  const handleOpenDevolutivaNotification = (item: PafDevolutivaNotificationItem) => {
    try {
      window.sessionStorage.setItem('sigcon_pending_open_paf', item.pafId);
    } catch {
      // ignore storage errors
    }
    if (item.targetSection === 'conselheiro') {
      setActiveSection('portal_profissional_conselheiro');
    } else if (item.targetSection === 'diretoria') {
      setActiveSection('portal_profissional_diretoria');
    } else {
      setActiveSection('fiscalizacao');
      setFiscalizacaoSubTab('paf');
    }
    window.setTimeout(() => {
      window.dispatchEvent(new CustomEvent('sigcon:open-paf', { detail: { pafId: item.pafId } }));
    }, 60);
  };

  const handleSyncOffline = () => {
    const syncedCount = storageService.syncOfflineQueue();
    setNetworkStatus(storageService.getNetworkStatus());
    if (syncedCount > 0) {
      toastService.success(
        'Sincronização Concluída',
        `${syncedCount} termos e autos fiscais sincronizados com o servidor central.`
      );
    } else {
      toastService.info('Fila Vazia', 'Nenhum registro pendente para sincronização.');
    }
  };

  // Se não houver usuário autenticado, a tela principal é o Site Oficial Público
  if (!authUser) {
    if (showLoginScreen) {
      return (
        <div className="min-h-screen bg-slate-900 font-sans selection:bg-blue-600 selection:text-white">
          <LoginView
            councilConfig={councilConfig}
            onBackToSite={() => setShowLoginScreen(false)}
            onLoginSuccess={(user) => {
              setAuthUser(user);
              setCurrentUserRole(user.role);
              setActiveSection(getDefaultAllowedSection(user, user.role));
              setShowLoginScreen(false);
            }}
          />
          <ToastContainer />
        </div>
      );
    }

    if (showPublicTransparencia) {
      return (
        <div className="min-h-screen bg-slate-50 font-sans selection:bg-blue-600 selection:text-white">
          <PortalTransparenciaView
            councilConfig={councilConfig}
            isStandalonePublic={true}
            onBackToSite={() => setShowPublicTransparencia(false)}
            onOpenLogin={() => setShowLoginScreen(true)}
          />
          <ToastContainer />
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-50 font-sans selection:bg-blue-600 selection:text-white">
        <SitePublicoView
          councilConfig={councilConfig}
          isStandalonePublic={true}
          onOpenLogin={() => setShowLoginScreen(true)}
          onOpenTransparencia={() => setShowPublicTransparencia(true)}
        />
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* Top Navigation with smooth slide-up / slide-down animation */}
      <div 
        className={`transition-all duration-500 ease-in-out transform origin-top z-30 shrink-0 ${
          isTopBarHidden && isFiscalizacaoEletronica
            ? '-translate-y-full max-h-0 opacity-0 overflow-hidden pointer-events-none' 
            : 'translate-y-0 max-h-48 opacity-100 overflow-visible'
        }`}
      >
        <Navbar
          currentRole={currentUserRole}
          onRoleChange={(role) => {
            setCurrentUserRole(role);
            const permTarget = activeSection === 'fiscalizacao' && fiscalizacaoSubTab === 'paf' ? 'paf' : activeSection;
            if (!hasModulePermission(authUser, permTarget, role)) {
              setActiveSection(getDefaultAllowedSection(authUser, role));
            }
          }}
          networkStatus={networkStatus}
          onSyncOffline={handleSyncOffline}
          activeModule={activeSection}
          councilConfig={councilConfig}
          onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)}
          onOpenSettings={() => {
            setActiveSection('configuracoes');
            setConfigTab('geral');
          }}
          onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          onOpenUserProfile={() => setIsUserProfileOpen(true)}
          authUser={authUser}
          pafDevolutivaNotifications={pafDevolutivaNotifications}
          onOpenDevolutivaNotification={handleOpenDevolutivaNotification}
          onLogout={() => {
            storageService.logout();
            setAuthUser(null);
            setShowLoginScreen(false);
            setShowPublicTransparencia(false);
            toastService.info('Sessão Encerrada', 'Você saiu do sistema com segurança.');
          }}
          onSwitchProfile={(targetTipo) => {
            const updatedUser = storageService.alternarPerfil(targetTipo);
            if (updatedUser) {
              setAuthUser(updatedUser);
              setCurrentUserRole(updatedUser.role);
              const nextSection: MainSection = targetTipo === 'PROFISSIONAL' ? 'portal_inscrito' : getDefaultAllowedSection(updatedUser, updatedUser.role);
              setActiveSection(nextSection);
              toastService.success(
                'Perfil Alternado com Sucesso!',
                targetTipo === 'PROFISSIONAL'
                  ? 'Você agora está operando no Portal do Profissional Inscrito (PF).'
                  : `Você agora está operando como ${updatedUser.cargoOuTitulo || 'Colaborador do Conselho'}.`
              );
            }
          }}
        />
      </div>

      {/* Main Workspace Body */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Collapsible Sidebar Drawer */}
        <Sidebar
          activeSection={activeSection}
          activeSubTab={
            activeSection === 'configuracoes' 
              ? configTab 
              : activeSection === 'fiscalizacao' 
              ? fiscalizacaoSubTab 
              : activeSection === 'website'
              ? websiteSubTab
              : cadastrosBasicosGroup
          }
          onSelectSection={(section, subTab) => {
            setActiveSection(section);
            if (section === 'configuracoes' && subTab) {
              setConfigTab(subTab as ConfigTab);
            }
            if (section === 'cadastros_basicos' && subTab) {
              setCadastrosBasicosGroup(subTab as any);
            }
            if (section === 'fiscalizacao' && subTab) {
              setFiscalizacaoSubTab(subTab as FiscalizacaoSubTab);
            }
            if (section === 'website') {
              setWebsiteSubTab((subTab as WebsiteSubTab) || 'noticias');
            }
          }}
          currentRole={currentUserRole}
          onRoleChange={(role) => {
            setCurrentUserRole(role);
            const permTarget = activeSection === 'fiscalizacao' && fiscalizacaoSubTab === 'paf' ? 'paf' : activeSection;
            if (!hasModulePermission(authUser, permTarget, role)) {
              setActiveSection(getDefaultAllowedSection(authUser, role));
            }
          }}
          onSwitchProfile={(targetTipo) => {
            const updatedUser = storageService.alternarPerfil(targetTipo);
            if (updatedUser) {
              setAuthUser(updatedUser);
              setCurrentUserRole(updatedUser.role);
              const nextSection: MainSection = targetTipo === 'PROFISSIONAL' ? 'portal_inscrito' : getDefaultAllowedSection(updatedUser, updatedUser.role);
              setActiveSection(nextSection);
              toastService.success(
                'Perfil Alternado com Sucesso!',
                targetTipo === 'PROFISSIONAL'
                  ? 'Você agora está operando no Portal do Profissional Inscrito (PF).'
                  : `Você agora está operando como ${updatedUser.cargoOuTitulo || 'Colaborador do Conselho'}.`
              );
            }
          }}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          councilConfig={councilConfig}
          onOpenSupabaseModal={() => setIsSupabaseModalOpen(true)}
          authUser={authUser}
        />

        {/* Content Area */}
        <main className={`flex-1 overflow-y-auto bg-slate-50 transition-all duration-300 ${
          isFiscalizacaoEletronica && isTopBarHidden 
            ? 'p-0' 
            : 'p-4 sm:p-6 lg:p-8'
        }`}>
          <div className={isFiscalizacaoEletronica && isTopBarHidden ? 'w-full' : 'max-w-7xl mx-auto'}>
            {!(
              activeSection === 'fiscalizacao' && fiscalizacaoSubTab === 'paf'
                ? hasModulePermission(authUser, 'paf', currentUserRole)
                : hasModulePermission(authUser, activeSection, currentUserRole)
            ) ? (
              <AccessDeniedView
                attemptedSection={activeSection === 'fiscalizacao' && fiscalizacaoSubTab === 'paf' ? 'paf' : activeSection}
                authUser={authUser}
                onNavigateToAllowed={(sec) => setActiveSection(sec)}
              />
            ) : (
              <>
                {activeSection === 'dashboard' && (
                  <DashboardView
                    onNavigate={(sec, subTab) => {
                      setActiveSection(sec);
                      if (sec === 'fiscalizacao') {
                        setFiscalizacaoSubTab((subTab as FiscalizacaoSubTab) || 'eletronica');
                      }
                    }}
                  />
                )}

                {activeSection === 'profissionais' && (
                  <ProfissionaisView onOpenBoletoPix={setBoletoLancamento} />
                )}

                {activeSection === 'empresas' && (
                  <EmpresasView onOpenCrtModal={setCrtEmpresa} onOpenBoletoPix={setBoletoLancamento} />
                )}

                {activeSection === 'conselheiros_diretoria' && (
                  <ConselheirosDiretoriaView />
                )}

                {activeSection === 'cadastros_basicos' && (
                  <CadastrosBasicosView 
                    key={cadastrosBasicosGroup} 
                    initialGroup={cadastrosBasicosGroup}
                    onNavigateToFuncionarios={() => setActiveSection('funcionarios')}
                  />
                )}

                {activeSection === 'financeiro' && (
                  <FinanceiroView onOpenBoletoPix={setBoletoLancamento} />
                )}

                {activeSection === 'cobranca_juridico' && (
                  <JuridicoView onOpenCdaModal={setCdaProcesso} />
                )}

                {activeSection === 'fiscalizacao' && (
                  <FiscalizacaoView 
                    initialTab={fiscalizacaoSubTab}
                    onTabChange={setFiscalizacaoSubTab}
                    onExitFiscalizacao={handleExitFiscalizacao}
                    isTopBarHidden={isTopBarHidden}
                    onToggleTopBar={() => setIsTopBarHidden(prev => !prev)}
                    currentRole={currentUserRole}
                    authUser={authUser}
                  />
                )}

                {activeSection === 'relatorios' && (
                  <RelatoriosView />
                )}

                {activeSection === 'formularios' && (
                  <FormulariosView />
                )}

                {activeSection === 'site_publico' && (
                  <SitePublicoView
                    onOpenTransparencia={() => setActiveSection('portal_transparencia')}
                  />
                )}

                {activeSection === 'website' && (
                  <WebsiteAdminView
                    key={websiteSubTab}
                    initialTab={websiteSubTab}
                    onTabChange={setWebsiteSubTab}
                    onPreviewSite={() => setActiveSection('site_publico')}
                  />
                )}

                {activeSection === 'transparencia' && (
                  <TransparenciaAdminView
                    onOpenPublicPortal={() => setActiveSection('portal_transparencia')}
                  />
                )}

                {activeSection === 'portal_transparencia' && (
                  <PortalTransparenciaView
                    councilConfig={councilConfig}
                    onBackToSite={() => setActiveSection('site_publico')}
                  />
                )}

                {activeSection === 'protocolos' && (
                  <ProtocolosView />
                )}

                {(activeSection === 'portal_inscrito' || activeSection === 'portal_inscrito_pf' || activeSection === 'portal_profissional_perfil') && (
                  <PortalView
                    viewMode="PROFISSIONAL"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_anuidade' && (
                  <PortalView
                    viewMode="ANUIDADE_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_protocolo' && (
                  <PortalView
                    viewMode="PROTOCOLO_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_requerimento' && (
                  <PortalView
                    viewMode="REQUERIMENTO_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_formularios' && (
                  <PortalView
                    viewMode="FORMULARIOS_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_conselheiro' && (
                  <PortalView
                    viewMode="CONSELHEIRO_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_profissional_diretoria' && (
                  <PortalView
                    viewMode="DIRETORIA_PF"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {(activeSection === 'portal_inscrito_pj' || activeSection === 'portal_empresa_perfil') && (
                  <PortalView
                    viewMode="EMPRESA"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_empresa_anuidade' && (
                  <PortalView
                    viewMode="ANUIDADE_PJ"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_empresa_protocolo' && (
                  <PortalView
                    viewMode="PROTOCOLO_PJ"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_empresa_requerimento' && (
                  <PortalView
                    viewMode="REQUERIMENTO_PJ"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'portal_empresa_formularios' && (
                  <PortalView
                    viewMode="FORMULARIOS_PJ"
                    onOpenBoletoPix={setBoletoLancamento}
                    onOpenCrtModal={setCrtEmpresa}
                  />
                )}

                {activeSection === 'configuracoes' && (
                  <ConfiguracoesView key={configTab} initialTab={configTab} />
                )}

                {activeSection === 'backup_restore' && (
                  <BackupRestoreConfig />
                )}

                {activeSection === 'funcionarios' && (
                  <FuncionariosView 
                    onNavigateToCadastrosBasicos={() => {
                      setActiveSection('cadastros_basicos');
                      setCadastrosBasicosGroup('FUNCIONARIOS');
                    }}
                  />
                )}

                {activeSection === 'admin' && (
                  <CadastrosBasicosView 
                    key="admin-view" 
                    initialGroup="ADMIN"
                  />
                )}

                {activeSection === 'dev_configuracao' && (
                  <DevConfiguracaoView />
                )}

                {activeSection === 'microsservicos' && (
                  <MicrosservicosView />
                )}
              </>
            )}
          </div>
        </main>
      </div>

      {/* Global Modals */}
      <CrtModal
        empresa={crtEmpresa}
        onClose={() => setCrtEmpresa(null)}
      />

      <BoletoPixModal
        lancamento={boletoLancamento}
        onClose={() => setBoletoLancamento(null)}
      />

      <CdaModal
        cobranca={cdaProcesso}
        onClose={() => setCdaProcesso(null)}
      />

      <UserProfileModal
        isOpen={isUserProfileOpen}
        onClose={() => setIsUserProfileOpen(false)}
        authUser={authUser}
        onUserUpdated={(updated) => setAuthUser(updated)}
      />

      <SupabaseManagerModal
        isOpen={isSupabaseModalOpen}
        onClose={() => setIsSupabaseModalOpen(false)}
      />

      <SyncErrorModal
        isOpen={isSyncErrorModalOpen}
        onClose={() => setIsSyncErrorModalOpen(false)}
        errors={syncErrors}
      />

      {/* Floating Diagnostics Button */}
      {syncErrors.length > 0 && (
        <button
          onClick={() => setIsSyncErrorModalOpen(true)}
          className="fixed bottom-5 left-5 z-40 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[10px] uppercase px-3 py-2 rounded-xl shadow-lg border border-rose-500 flex items-center space-x-1.5 animate-bounce transition-all cursor-pointer"
          title="Clique para diagnosticar falhas no Banco de Dados"
        >
          <span className="w-2 h-2 bg-white rounded-full animate-ping" />
          <span>{syncErrors.length} Erro(s) de Sincronismo</span>
        </button>
      )}

      {/* Global Toast Alerts */}
      <ToastContainer />
    </div>
  );
}

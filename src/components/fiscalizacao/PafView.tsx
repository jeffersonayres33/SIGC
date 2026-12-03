import React, { useState, useMemo, useEffect } from 'react';
import {
  Scale,
  Search,
  RefreshCw,
  Database,
  Sliders,
  Eye,
  Printer,
  Clock,
  FileSpreadsheet,
  ArrowUpDown,
  X,
  Save,
  Filter,
  GitBranch,
  Gavel,
  FileStack,
  Lock,
  Building2,
  UserCheck,
  AlertCircle,
  RotateCcw,
  Bell,
  CheckCircle2
} from 'lucide-react';
import { AuthUser, FasePAF, PafRegraVisual, ProcessoAdministrativoFiscal, UserRole } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  NATUREZAS_INFRACAO_POP,
  PAF_MACRO_ETAPAS,
  calcularDiasRestantesYmd,
  getActiveDiligenciaPaf,
  getDiligenciaTargetCompetencia,
  getMacroEtapaPAF,
  getPendingDevolutivasCienciaPaf,
  hasPendingDevolutivaCiencia,
  parseAnyDateToYmd,
  resolveResponsavelAtualPAF,
  resolveSetorAtualPAF,
  resolveUserPafCompetencias,
  ymdToBr
} from '../../utils/pafUtils';
import { hasModulePermission, hasPafProcessoIntegralAccess } from '../../utils/permissionUtils';
import {
  DEFAULT_PAF_REGRAS_VISUAIS,
  PAF_ROW_COLOR_STYLES,
  PafRuleEvaluationResult,
  evaluatePafVisualRules
} from '../../utils/pafRuleEngine';
import { printDossieCompletoPaf } from '../../utils/printPafDocumento';
import { openDocumentInPrintTab } from '../../utils/printDocumentInNewTab';
import { ModalDetalhePaf } from './ModalDetalhePaf';
import { ModalProcessoIntegralPaf } from './ModalProcessoIntegralPaf';
import { ModalSqlDatabasePaf } from './ModalSqlDatabasePaf';
import { PafMotorRegrasVisual } from './PafMotorRegrasVisual';
import { PafPlenariaPautaView } from './PafPlenariaPautaView';

interface PafViewProps {
  initialPafId?: string | null;
  currentRole?: UserRole;
  authUser?: AuthUser | null;
}

type SetorQueueFilter =
  | 'TODOS'
  | 'DEVOLUTIVA_CIENCIA'
  | 'NOVOS_AUTOS'
  | 'DEFESA_PENDENTE'
  | 'DILIGENCIA_SETORIAL'
  | 'CDA_ALERTA_120D'
  | 'FISCALIZACAO'
  | 'DIRETORIA_PLENARIA'
  | 'JURIDICO'
  | 'TESOURARIA'
  | 'ARQUIVADOS'
  | 'VENCIDOS';

type SortKey = 'numeroProcessoFisc' | 'dataInfracao' | 'empresaRazaoSocial' | 'faseAtual' | 'prazo';

export const PafView: React.FC<PafViewProps> = ({ initialPafId, currentRole, authUser }) => {
  const [tick, setTick] = useState(0);
  const [mainViewTab, setMainViewTab] = useState<'processos' | 'plenaria'>('processos');
  const [selectedPaf, setSelectedPaf] = useState<ProcessoAdministrativoFiscal | null>(null);
  const [selectedIntegralPaf, setSelectedIntegralPaf] = useState<ProcessoAdministrativoFiscal | null>(null);
  const [showSqlModal, setShowSqlModal] = useState(false);
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [configModalTab, setConfigModalTab] = useState<'parametros' | 'motor_regras'>('parametros');
  const [savingConfig, setSavingConfig] = useState(false);
  const [showFiltrosAvancados, setShowFiltrosAvancados] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [queueFilter, setQueueFilter] = useState<SetorQueueFilter>('TODOS');
  const [macroEtapaFilter, setMacroEtapaFilter] = useState<number | null>(null);
  const [faseFilter, setFaseFilter] = useState<string>('TODOS');
  const [naturezaFilter, setNaturezaFilter] = useState<string>('TODOS');
  const [localidadeFilter, setLocalidadeFilter] = useState<'TODOS' | 'CAPITAL' | 'INTERIOR'>('TODOS');
  const [reincidenteFilter, setReincidenteFilter] = useState<'TODOS' | 'SIM' | 'NAO'>('TODOS');

  // Sort
  const [sortKey, setSortKey] = useState<SortKey>('dataInfracao');
  const [sortAsc, setSortAsc] = useState(false);

  useEffect(() => {
    return storageService.subscribe(() => setTick(t => t + 1));
  }, []);

  const allPafs = useMemo(() => storageService.getPafs(), [tick]);
  const termos = useMemo(() => storageService.getTermosFiscalizacao(), [tick]);
  const council = storageService.getCouncilConfig();
  const diretoriaDocs = useMemo(() => storageService.getDiretoriaAtivaForDocs(), [tick]);
  const effectiveAuthUser = authUser ?? storageService.getCurrentAuthUser();
  const funcionarios = useMemo(() => storageService.getFuncionarios(), [tick]);
  const userPafAccess = useMemo(
    () =>
      resolveUserPafCompetencias({
        authUser: effectiveAuthUser,
        currentRole,
        viewerContext: 'INTERNO',
        funcionarios
      }),
    [effectiveAuthUser, currentRole, funcionarios]
  );
  const canConfigPaf = hasModulePermission(effectiveAuthUser, 'paf_parametros', currentRole);
  const canViewProcessoIntegral = hasPafProcessoIntegralAccess(effectiveAuthUser, currentRole, funcionarios);
  const canSyncAutos =
    userPafAccess.isFullAdminOverride || userPafAccess.competencias.includes('FISCALIZACAO');

  const handleOpenProcessoIntegral = (paf: ProcessoAdministrativoFiscal) => {
    if (!canViewProcessoIntegral) {
      toastService.warning(
        'Acesso não liberado',
        'O acesso ao Processo Integral do PAF exige liberação prévia pelo Administrador em Cadastro de Funcionário > Login, Senha & Módulos da Plataforma.'
      );
      return;
    }
    setSelectedIntegralPaf(paf);
  };

  const evaluationsByPafId = useMemo(() => {
    const map = new Map<string, PafRuleEvaluationResult>();
    allPafs.forEach(p => {
      map.set(p.id, evaluatePafVisualRules(p, council.pafRegrasVisuais));
    });
    return map;
  }, [allPafs, council.pafRegrasVisuais]);

  const activeSelectedPaf = useMemo(
    () => (selectedPaf ? allPafs.find(p => p.id === selectedPaf.id) || selectedPaf : null),
    [selectedPaf, allPafs]
  );
  const activeSelectedIntegralPaf = useMemo(
    () => (selectedIntegralPaf ? allPafs.find(p => p.id === selectedIntegralPaf.id) || selectedIntegralPaf : null),
    [selectedIntegralPaf, allPafs]
  );

  // Auto-open if initialPafId provided or via notification redirect
  useEffect(() => {
    if (initialPafId) {
      const found = allPafs.find(p => p.id === initialPafId);
      if (found) {
        setMainViewTab('processos');
        setSelectedPaf(found);
      }
    }
  }, [initialPafId, allPafs]);

  useEffect(() => {
    const tryConsumePendingOpen = () => {
      try {
        const pendingId = window.sessionStorage.getItem('sigcon_pending_open_paf');
        if (!pendingId) return;
        const found = allPafs.find(p => p.id === pendingId);
        if (found) {
          window.sessionStorage.removeItem('sigcon_pending_open_paf');
          setMainViewTab('processos');
          setSelectedPaf(found);
        }
      } catch {
        // ignore storage access issues
      }
    };
    tryConsumePendingOpen();

    const handler = (ev: Event) => {
      const customEv = ev as CustomEvent<{ pafId?: string }>;
      const targetId = customEv?.detail?.pafId;
      if (!targetId) return;
      const found = storageService.getPafs().find(p => p.id === targetId);
      if (found) {
        try {
          window.sessionStorage.removeItem('sigcon_pending_open_paf');
        } catch {
          // ignore
        }
        setMainViewTab('processos');
        setSelectedPaf(found);
      }
    };
    window.addEventListener('sigcon:open-paf', handler);
    return () => window.removeEventListener('sigcon:open-paf', handler);
  }, [allPafs]);

  // Config modal state
  const [cfgState, setCfgState] = useState({
    pafProximoNumeroFisc: council.pafProximoNumeroFisc ?? 1,
    pafProximoNumeroAutoMulta: council.pafProximoNumeroAutoMulta ?? 1,
    pafProximoNumeroVoto: council.pafProximoNumeroVoto ?? 1,
    pafPrazoDefesaDias: council.pafPrazoDefesaDias ?? 5,
    pafPrazoInstrucaoCapitalDias: council.pafPrazoInstrucaoCapitalDias ?? 15,
    pafPrazoInstrucaoInteriorDias: council.pafPrazoInstrucaoInteriorDias ?? 30,
    pafPrazoNotificacaoMultaDias: council.pafPrazoNotificacaoMultaDias ?? 15,
    pafPrazoRecursoCffDias: council.pafPrazoRecursoCffDias ?? 15,
    pafPrazoRemessaCffDias: council.pafPrazoRemessaCffDias ?? 60,
    pafPrazoDividaAtivaDias: council.pafPrazoDividaAtivaDias ?? 120,
    pafValorMulta1: council.pafValorMulta1 ?? 880,
    pafValorMulta2: council.pafValorMulta2 ?? 1760,
    pafValorMulta3: council.pafValorMulta3 ?? 2640,
    pafValorPorteRemessaCff: council.pafValorPorteRemessaCff ?? 93.80,
    pafRegrasVisuais: (council.pafRegrasVisuais !== undefined
      ? council.pafRegrasVisuais
      : DEFAULT_PAF_REGRAS_VISUAIS) as PafRegraVisual[]
  });

  useEffect(() => {
    if (showConfigModal) {
      setCfgState({
        pafProximoNumeroFisc: council.pafProximoNumeroFisc ?? 1,
        pafProximoNumeroAutoMulta: council.pafProximoNumeroAutoMulta ?? 1,
        pafProximoNumeroVoto: council.pafProximoNumeroVoto ?? 1,
        pafPrazoDefesaDias: council.pafPrazoDefesaDias ?? 5,
        pafPrazoInstrucaoCapitalDias: council.pafPrazoInstrucaoCapitalDias ?? 15,
        pafPrazoInstrucaoInteriorDias: council.pafPrazoInstrucaoInteriorDias ?? 30,
        pafPrazoNotificacaoMultaDias: council.pafPrazoNotificacaoMultaDias ?? 15,
        pafPrazoRecursoCffDias: council.pafPrazoRecursoCffDias ?? 15,
        pafPrazoRemessaCffDias: council.pafPrazoRemessaCffDias ?? 60,
        pafPrazoDividaAtivaDias: council.pafPrazoDividaAtivaDias ?? 120,
        pafValorMulta1: council.pafValorMulta1 ?? 880,
        pafValorMulta2: council.pafValorMulta2 ?? 1760,
        pafValorMulta3: council.pafValorMulta3 ?? 2640,
        pafValorPorteRemessaCff: council.pafValorPorteRemessaCff ?? 93.80,
        pafRegrasVisuais: (council.pafRegrasVisuais !== undefined
          ? council.pafRegrasVisuais
          : DEFAULT_PAF_REGRAS_VISUAIS) as PafRegraVisual[]
      });
    }
  }, [showConfigModal]);

  const autosSemPaf = useMemo(() => {
    const pafTermIds = new Set(allPafs.map(p => p.termoId));
    return termos.filter(t => Boolean(t.autoInfracaoGerado) && !pafTermIds.has(t.id)).length;
  }, [termos, allPafs]);

  const getPrazoAtivoPaf = (p: ProcessoAdministrativoFiscal): { dataYmd?: string; diasRestantes: number | null; label: string } => {
    switch (p.faseAtual) {
      case 'PRAZO_DEFESA':
        return { dataYmd: p.dataFimPrazoDefesa, diasRestantes: calcularDiasRestantesYmd(p.dataFimPrazoDefesa), label: 'Defesa 5d' };
      case 'AGUARDANDO_INSTRUCAO':
        return { dataYmd: p.dataLimiteInstrucao, diasRestantes: calcularDiasRestantesYmd(p.dataLimiteInstrucao), label: `Instrução ${p.prazoInstrucaoDias}d` };
      case 'AGUARDANDO_NOTIFICACAO_MULTA':
        return { dataYmd: p.prazoNotificacaoMultaLimite, diasRestantes: calcularDiasRestantesYmd(p.prazoNotificacaoMultaLimite), label: 'Multa 15d' };
      case 'PRAZO_RECURSO_CFF':
        return { dataYmd: p.prazoRecursoCffLimite, diasRestantes: calcularDiasRestantesYmd(p.prazoRecursoCffLimite), label: 'Recurso CFF 15d' };
      case 'RECURSO_CFF_PROTOCOLADO':
        return { dataYmd: p.recursoCffPrazoRemessaLimite, diasRestantes: calcularDiasRestantesYmd(p.recursoCffPrazoRemessaLimite), label: 'Remessa CFF 60d' };
      case 'EM_COBRANCA_TESOURARIA':
        return { dataYmd: p.dataLimiteDividaAtiva, diasRestantes: calcularDiasRestantesYmd(p.dataLimiteDividaAtiva), label: 'Dívida Ativa 120d' };
      case 'DIVIDA_ATIVA_JURIDICO':
        if (!p.modeloG?.acaoExecucaoNumero && p.dataLimiteDividaAtiva) {
          return { dataYmd: p.dataLimiteDividaAtiva, diasRestantes: calcularDiasRestantesYmd(p.dataLimiteDividaAtiva), label: 'Execução CDA 120d' };
        }
        return { diasRestantes: null, label: '---' };
      default:
        return { diasRestantes: null, label: '---' };
    }
  };

  const kpis = useMemo(() => {
    let fiscalizacao = 0;
    let diretoria = 0;
    let juridico = 0;
    let tesouraria = 0;
    let arquivados = 0;
    let vencidos = 0;
    let defesasPendentes = 0;
    let novosAutosFiscais = 0;
    let diligenciasSetoriais = 0;
    let devolutivasCiencia = 0;
    let cdaAlerta120d = 0;
    const macroCounts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    allPafs.forEach(p => {
      const ev = evaluationsByPafId.get(p.id);
      const macro = getMacroEtapaPAF(p);
      macroCounts[macro.etapaNumero] += 1;

      if (hasPendingDevolutivaCiencia(p)) {
        devolutivasCiencia += 1;
      }
      if (p.defesaPendenteAcao) {
        defesasPendentes += 1;
      }
      if (ev?.notifyBlueMenu || ev?.highlightBlueRow) {
        novosAutosFiscais += 1;
      }
      if (p.faseAtual === 'EM_DILIGENCIA_SETORIAL') {
        diligenciasSetoriais += 1;
        const activeDil = getActiveDiligenciaPaf(p);
        const comp = getDiligenciaTargetCompetencia(activeDil?.setorDestino);
        if (comp === 'FISCALIZACAO') fiscalizacao += 1;
        else if (comp === 'JURIDICO') juridico += 1;
        else if (comp === 'TESOURARIA') tesouraria += 1;
        else diretoria += 1;
      }
      if (['PRAZO_DEFESA', 'AGUARDANDO_INSTRUCAO', 'AGUARDANDO_NOTIFICACAO_MULTA', 'AGUARDANDO_AR_NOTIFICACAO', 'PRAZO_RECURSO_CFF', 'RECURSO_CFF_PROTOCOLADO'].includes(p.faseAtual)) {
        fiscalizacao += 1;
      }
      if (['AGUARDANDO_AD_REFERENDUM', 'AGUARDANDO_RELATOR_DIRETORIA', 'AGUARDANDO_PLENARIA'].includes(p.faseAtual)) {
        diretoria += 1;
      }
      if (['AGUARDANDO_PARECER_JURIDICO', 'DIVIDA_ATIVA_JURIDICO'].includes(p.faseAtual)) {
        juridico += 1;
      }
      if (p.faseAtual === 'EM_COBRANCA_TESOURARIA') {
        tesouraria += 1;
      }
      if (p.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && !p.modeloG?.acaoExecucaoNumero && p.dataLimiteDividaAtiva) {
        cdaAlerta120d += 1;
      }
      if (p.faseAtual === 'ARQUIVADO_DEFERIDO' || p.faseAtual === 'ARQUIVADO_PAGO') {
        arquivados += 1;
      }
      const pr = getPrazoAtivoPaf(p);
      if (pr.diasRestantes !== null && pr.diasRestantes < 0) {
        vencidos += 1;
      }
    });

    return {
      total: allPafs.length,
      devolutivasCiencia,
      defesasPendentes,
      novosAutosFiscais,
      diligenciasSetoriais,
      cdaAlerta120d,
      fiscalizacao,
      diretoria,
      juridico,
      tesouraria,
      arquivados,
      vencidos,
      macroCounts
    };
  }, [allPafs, evaluationsByPafId]);

  const filteredPafs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return allPafs
      .filter(p => {
        const ev = evaluationsByPafId.get(p.id);
        const dilTargetComp =
          p.faseAtual === 'EM_DILIGENCIA_SETORIAL'
            ? getDiligenciaTargetCompetencia(getActiveDiligenciaPaf(p)?.setorDestino)
            : null;
        if (queueFilter === 'DEVOLUTIVA_CIENCIA' && !hasPendingDevolutivaCiencia(p)) return false;
        if (queueFilter === 'DEFESA_PENDENTE' && !p.defesaPendenteAcao) return false;
        if (queueFilter === 'NOVOS_AUTOS' && !(ev?.notifyBlueMenu || ev?.highlightBlueRow)) return false;
        if (queueFilter === 'DILIGENCIA_SETORIAL' && p.faseAtual !== 'EM_DILIGENCIA_SETORIAL') return false;
        if (queueFilter === 'CDA_ALERTA_120D' && !(p.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && !p.modeloG?.acaoExecucaoNumero && p.dataLimiteDividaAtiva)) return false;
        if (
          queueFilter === 'FISCALIZACAO' &&
          !['PRAZO_DEFESA', 'AGUARDANDO_INSTRUCAO', 'AGUARDANDO_NOTIFICACAO_MULTA', 'AGUARDANDO_AR_NOTIFICACAO', 'PRAZO_RECURSO_CFF', 'RECURSO_CFF_PROTOCOLADO'].includes(p.faseAtual) &&
          dilTargetComp !== 'FISCALIZACAO'
        ) return false;
        if (
          queueFilter === 'DIRETORIA_PLENARIA' &&
          !['AGUARDANDO_AD_REFERENDUM', 'AGUARDANDO_RELATOR_DIRETORIA', 'AGUARDANDO_PLENARIA'].includes(p.faseAtual) &&
          dilTargetComp !== 'CADASTRO' &&
          dilTargetComp !== 'SECRETARIA_PLENARIO'
        ) return false;
        if (
          queueFilter === 'JURIDICO' &&
          !['AGUARDANDO_PARECER_JURIDICO', 'DIVIDA_ATIVA_JURIDICO'].includes(p.faseAtual) &&
          dilTargetComp !== 'JURIDICO'
        ) return false;
        if (queueFilter === 'TESOURARIA' && p.faseAtual !== 'EM_COBRANCA_TESOURARIA' && dilTargetComp !== 'TESOURARIA') return false;
        if (queueFilter === 'ARQUIVADOS' && p.faseAtual !== 'ARQUIVADO_DEFERIDO' && p.faseAtual !== 'ARQUIVADO_PAGO') return false;
        if (queueFilter === 'VENCIDOS') {
          const pr = getPrazoAtivoPaf(p);
          if (pr.diasRestantes === null || pr.diasRestantes >= 0) return false;
        }

        if (macroEtapaFilter !== null && getMacroEtapaPAF(p).etapaNumero !== macroEtapaFilter) return false;
        if (faseFilter !== 'TODOS' && p.faseAtual !== faseFilter) return false;
        if (naturezaFilter !== 'TODOS' && p.naturezaInfracao !== naturezaFilter) return false;
        if (localidadeFilter === 'CAPITAL' && p.isInterior) return false;
        if (localidadeFilter === 'INTERIOR' && !p.isInterior) return false;
        if (reincidenteFilter === 'SIM' && !p.reincidenciaVerificada) return false;
        if (reincidenteFilter === 'NAO' && p.reincidenciaVerificada) return false;

        if (q) {
          const setorInfo = resolveSetorAtualPAF(p);
          const respInfo = resolveResponsavelAtualPAF(p, diretoriaDocs);
          const haystack = [
            p.numeroProcessoFisc,
            p.numeroAutoInfracao,
            p.numeroTermo,
            p.numeroAutoMulta,
            p.codigoRastreamentoNotificacao,
            p.modeloG?.cdaNumero,
            p.modeloG?.acaoExecucaoNumero,
            p.defesaProtocoloNumero,
            p.empresaRazaoSocial,
            p.empresaCnpj,
            p.empresaInscricao,
            p.empresaCidade,
            p.fiscalNome,
            p.conselheiroRelatorNome,
            p.instruidoPor,
            setorInfo.setor,
            setorInfo.acaoCurta,
            respInfo.nome,
            respInfo.papel
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const devA = hasPendingDevolutivaCiencia(a);
        const devB = hasPendingDevolutivaCiencia(b);
        if (devA !== devB) {
          return devA ? -1 : 1;
        }
        if (Boolean(a.defesaPendenteAcao) !== Boolean(b.defesaPendenteAcao)) {
          return a.defesaPendenteAcao ? -1 : 1;
        }
        const evA = evaluationsByPafId.get(a.id);
        const evB = evaluationsByPafId.get(b.id);
        const isNewBlueA = Boolean(evA?.notifyBlueMenu || evA?.highlightBlueRow);
        const isNewBlueB = Boolean(evB?.notifyBlueMenu || evB?.highlightBlueRow);
        if (isNewBlueA !== isNewBlueB) {
          return isNewBlueA ? -1 : 1;
        }
        let cmp = 0;
        if (sortKey === 'numeroProcessoFisc') {
          cmp = (a.numeroProcessoFisc || '').localeCompare(b.numeroProcessoFisc || '');
        } else if (sortKey === 'empresaRazaoSocial') {
          cmp = (a.empresaRazaoSocial || '').localeCompare(b.empresaRazaoSocial || '');
        } else if (sortKey === 'faseAtual') {
          cmp = (FASES_PAF_META[a.faseAtual]?.stepOrder || 0) - (FASES_PAF_META[b.faseAtual]?.stepOrder || 0);
        } else if (sortKey === 'prazo') {
          const pa = getPrazoAtivoPaf(a).diasRestantes ?? 9999;
          const pb = getPrazoAtivoPaf(b).diasRestantes ?? 9999;
          cmp = pa - pb;
        } else {
          cmp = parseAnyDateToYmd(a.dataInfracao).localeCompare(parseAnyDateToYmd(b.dataInfracao));
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [
    allPafs,
    evaluationsByPafId,
    diretoriaDocs,
    queueFilter,
    macroEtapaFilter,
    faseFilter,
    naturezaFilter,
    localidadeFilter,
    reincidenteFilter,
    searchTerm,
    sortKey,
    sortAsc
  ]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const hasActiveFilters =
    queueFilter !== 'TODOS' ||
    macroEtapaFilter !== null ||
    faseFilter !== 'TODOS' ||
    naturezaFilter !== 'TODOS' ||
    localidadeFilter !== 'TODOS' ||
    reincidenteFilter !== 'TODOS' ||
    searchTerm.trim() !== '';

  const resetAllFilters = () => {
    setQueueFilter('TODOS');
    setMacroEtapaFilter(null);
    setFaseFilter('TODOS');
    setNaturezaFilter('TODOS');
    setLocalidadeFilter('TODOS');
    setReincidenteFilter('TODOS');
    setSearchTerm('');
  };

  const handleSincronizarAutos = () => {
    const criados = storageService.sincronizarPafsDosAutosExistentes();
    if (criados > 0) {
      toastService.success('PAFs Instaurados!', `${criados} Processo(s) Administrativo(s) Fiscal(is) gerado(s) a partir dos Autos de Infração.`);
    } else {
      toastService.info('Tudo Sincronizado', 'Todos os Autos de Infração já possuem PAF instaurado.');
    }
  };

  const handleChangePafRegras = async (nextRegras: PafRegraVisual[]) => {
    setCfgState(s => ({ ...s, pafRegrasVisuais: nextRegras }));
    const res = await storageService.updateCouncilConfig({ pafRegrasVisuais: nextRegras });
    if (res.ok) {
      toastService.success('Motor de Regras Atualizado!', 'Regra salva no banco de dados com sucesso.');
    } else {
      toastService.error(
        'Erro ao Salvar Regra no Supabase',
        res.missingPafRegrasColumn
          ? "A coluna paf_regras_visuais não está no cache do Supabase. Execute: NOTIFY pgrst, 'reload schema';"
          : res.error || 'Não foi possível gravar as regras no Supabase.'
      );
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    try {
      const res = await storageService.updateCouncilConfig({
        pafProximoNumeroFisc: Number(cfgState.pafProximoNumeroFisc) || 1,
        pafProximoNumeroAutoMulta: Number(cfgState.pafProximoNumeroAutoMulta) || 1,
        pafProximoNumeroVoto: Number(cfgState.pafProximoNumeroVoto) || 1,
        pafPrazoDefesaDias: Number(cfgState.pafPrazoDefesaDias) || 5,
        pafPrazoInstrucaoCapitalDias: Number(cfgState.pafPrazoInstrucaoCapitalDias) || 15,
        pafPrazoInstrucaoInteriorDias: Number(cfgState.pafPrazoInstrucaoInteriorDias) || 30,
        pafPrazoNotificacaoMultaDias: Number(cfgState.pafPrazoNotificacaoMultaDias) || 15,
        pafPrazoRecursoCffDias: Number(cfgState.pafPrazoRecursoCffDias) || 15,
        pafPrazoRemessaCffDias: Number(cfgState.pafPrazoRemessaCffDias) || 60,
        pafPrazoDividaAtivaDias: Number(cfgState.pafPrazoDividaAtivaDias) || 120,
        pafValorMulta1: Number(cfgState.pafValorMulta1) || 880,
        pafValorMulta2: Number(cfgState.pafValorMulta2) || 1760,
        pafValorMulta3: Number(cfgState.pafValorMulta3) || 2640,
        pafValorPorteRemessaCff: Number(cfgState.pafValorPorteRemessaCff) || 93.80,
        pafRegrasVisuais: cfgState.pafRegrasVisuais
      });
      if (!res.ok) {
        toastService.error(
          'Erro ao Salvar no Supabase',
          res.missingPafRegrasColumn
            ? "A coluna paf_regras_visuais não foi encontrada no cache do Supabase. Execute: NOTIFY pgrst, 'reload schema';"
            : res.error || 'Falha ao persistir configurações no Supabase.'
        );
        return;
      }
      setShowConfigModal(false);
      toastService.success('Parâmetros Atualizados!', 'Prazos, multas e Motor de Regras Visual do PAF salvos no banco.');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'PAF Nº',
      'AI Nº',
      'Termo Nº',
      'Data Infração',
      'Empresa',
      'CNPJ',
      'Município',
      'Setor Atual',
      'Relator / Funcionário / Diretor',
      'Etapa Atual',
      'Defesa',
      'Multa (R$)',
      'Situação'
    ];
    const rows = filteredPafs.map(p => {
      const setorInfo = resolveSetorAtualPAF(p);
      const respInfo = resolveResponsavelAtualPAF(p, diretoriaDocs);
      return [
        p.numeroProcessoFisc,
        p.numeroAutoInfracao,
        p.numeroTermo,
        p.dataInfracao,
        `"${(p.empresaRazaoSocial || '').replace(/"/g, '""')}"`,
        p.empresaCnpj,
        `${p.empresaCidade}/${p.empresaUf}`,
        `"${setorInfo.setor.replace(/"/g, '""')}"`,
        `"${respInfo.papel}: ${respInfo.nome.replace(/"/g, '""')}"`,
        `"${FASES_PAF_META[p.faseAtual]?.shortLabel || p.faseAtual}"`,
        p.classificacaoDefesa,
        String(p.valorMulta ?? 0),
        p.statusGeral
      ];
    });
    const csv = [header.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `relatorio_paf_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintRelatorio = () => {
    const html = `
      <h2 style="font-size: 13pt; margin-bottom: 6px;">Relatório Gerencial — PAF (Processo Administrativo Fiscal)</h2>
      <p style="font-size: 9pt; color: #475569; margin-bottom: 12px;">Total listado: ${filteredPafs.length} processo(s) • Gerado em ${new Date().toLocaleString('pt-BR')}</p>
      <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt;">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">PAF / AI</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Estabelecimento</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Setor Atual</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Relator / Funci / Diretor</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Etapa Atual</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: right;">Multa</th>
          </tr>
        </thead>
        <tbody>
          ${filteredPafs.map(p => {
            const setorInfo = resolveSetorAtualPAF(p);
            const respInfo = resolveResponsavelAtualPAF(p, diretoriaDocs);
            return `
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1;"><strong>${p.numeroProcessoFisc}</strong><br/><span style="color:#64748b;">AI ${p.numeroAutoInfracao} · ${p.dataInfracao}</span></td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${p.empresaRazaoSocial} (${p.empresaCidade}/${p.empresaUf})</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${setorInfo.setor}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;"><strong>${respInfo.papel}:</strong> ${respInfo.nome}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${FASES_PAF_META[p.faseAtual]?.shortLabel || p.faseAtual}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: right;">R$ ${Number(p.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
            </tr>
          `;
          }).join('')}
        </tbody>
      </table>
    `;
    openDocumentInPrintTab({
      title: 'Relatório PAF — Processo Administrativo Fiscal',
      subtitle: `${filteredPafs.length} processo(s) administrativo(s)`,
      councilSigla: council.sigla,
      councilNome: council.nomeCompleto,
      bodyHtml: html,
      autoPrint: false
    });
  };

  const pendingAlerts = [
    kpis.devolutivasCiencia > 0
      ? {
          id: 'DEVOLUTIVA_CIENCIA' as SetorQueueFilter,
          label: 'Devolutivas aguardando ciência',
          count: kpis.devolutivasCiencia,
          dotClass: 'bg-violet-600 animate-pulse',
          idleClass: 'bg-violet-50 text-violet-950 border-violet-300 hover:bg-violet-100',
          activeClass: 'bg-violet-600 text-white border-violet-600'
        }
      : null,
    kpis.novosAutosFiscais > 0
      ? {
          id: 'NOVOS_AUTOS' as SetorQueueFilter,
          label: 'Novos autos da fiscalização',
          count: kpis.novosAutosFiscais,
          dotClass: 'bg-sky-500',
          idleClass: 'bg-sky-50/70 text-sky-900 border-sky-200 hover:bg-sky-100/70',
          activeClass: 'bg-sky-600 text-white border-sky-600'
        }
      : null,
    kpis.defesasPendentes > 0
      ? {
          id: 'DEFESA_PENDENTE' as SetorQueueFilter,
          label: 'Defesas recebidas aguardando análise',
          count: kpis.defesasPendentes,
          dotClass: 'bg-amber-500',
          idleClass: 'bg-amber-50/80 text-amber-950 border-amber-200 hover:bg-amber-100/70',
          activeClass: 'bg-amber-500 text-slate-950 border-amber-500'
        }
      : null,
    kpis.diligenciasSetoriais > 0
      ? {
          id: 'DILIGENCIA_SETORIAL' as SetorQueueFilter,
          label: 'Diligências aguardando resposta',
          count: kpis.diligenciasSetoriais,
          dotClass: 'bg-orange-500',
          idleClass: 'bg-orange-50/80 text-orange-950 border-orange-200 hover:bg-orange-100/70',
          activeClass: 'bg-orange-600 text-white border-orange-600'
        }
      : null,
    kpis.cdaAlerta120d > 0
      ? {
          id: 'CDA_ALERTA_120D' as SetorQueueFilter,
          label: 'Dívida ativa sem execução (120d)',
          count: kpis.cdaAlerta120d,
          dotClass: 'bg-rose-500',
          idleClass: 'bg-rose-50/80 text-rose-950 border-rose-200 hover:bg-rose-100/70',
          activeClass: 'bg-rose-600 text-white border-rose-600'
        }
      : null
  ].filter(Boolean) as {
    id: SetorQueueFilter;
    label: string;
    count: number;
    dotClass: string;
    idleClass: string;
    activeClass: string;
  }[];

  const setorTabs: {
    id: SetorQueueFilter;
    label: string;
    count: number;
    accentDot: string;
  }[] = [
    { id: 'TODOS', label: 'Todos', count: kpis.total, accentDot: 'bg-slate-400' },
    { id: 'FISCALIZACAO', label: 'Fiscalização', count: kpis.fiscalizacao, accentDot: 'bg-sky-500' },
    { id: 'DIRETORIA_PLENARIA', label: 'Diretoria & Plenário', count: kpis.diretoria, accentDot: 'bg-amber-500' },
    { id: 'JURIDICO', label: 'Jurídico', count: kpis.juridico, accentDot: 'bg-purple-500' },
    { id: 'TESOURARIA', label: 'Tesouraria', count: kpis.tesouraria, accentDot: 'bg-rose-500' },
    { id: 'VENCIDOS', label: 'Prazos vencidos', count: kpis.vencidos, accentDot: 'bg-red-500' },
    { id: 'ARQUIVADOS', label: 'Concluídos', count: kpis.arquivados, accentDot: 'bg-emerald-500' }
  ];

  return (
    <div className="space-y-4">
      {/* Header minimalista e direto */}
      <div className="bg-white rounded-2xl border border-slate-200/90 px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              Processo Administrativo Fiscal (PAF)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Acompanhe em qual setor o processo está, quem é o responsável atual e o andamento de cada etapa.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canSyncAutos && (
            <button
              onClick={handleSincronizarAutos}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                autosSemPaf > 0
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                  : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Sincronizar Autos{autosSemPaf > 0 ? ` (${autosSemPaf})` : ''}</span>
            </button>
          )}
          {canConfigPaf && (
            <button
              onClick={() => {
                setConfigModalTab('parametros');
                setShowConfigModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 cursor-pointer"
              title="Configurar Parâmetros, Multas e Motor de Regras Visual"
            >
              <Sliders className="w-3.5 h-3.5 text-slate-500" />
              <span>Parâmetros</span>
            </button>
          )}
          <button
            onClick={() => setShowSqlModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold border border-slate-200 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-emerald-600" />
            <span>Banco SQL</span>
          </button>
        </div>
      </div>

      {/* Navegação principal: Processos vs Pauta do Plenário */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="bg-white rounded-xl border border-slate-200 p-1 inline-flex gap-1">
          <button
            type="button"
            onClick={() => setMainViewTab('processos')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mainViewTab === 'processos'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Processos em Trâmite</span>
            <span className={`text-[11px] font-bold tabular-nums ${mainViewTab === 'processos' ? 'text-indigo-100' : 'text-slate-400'}`}>
              {allPafs.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMainViewTab('plenaria')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              mainViewTab === 'plenaria'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Gavel className="w-3.5 h-3.5" />
            <span>Pauta do Plenário</span>
            {kpis.diretoria > 0 && (
              <span className={`text-[11px] font-bold tabular-nums ${mainViewTab === 'plenaria' ? 'text-indigo-100' : 'text-amber-600'}`}>
                {kpis.diretoria}
              </span>
            )}
          </button>
        </div>

        {hasActiveFilters && mainViewTab === 'processos' && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Limpar filtros ({filteredPafs.length} de {allPafs.length})
          </button>
        )}
      </div>

      {mainViewTab === 'plenaria' ? (
        <PafPlenariaPautaView
          allPafs={allPafs}
          currentRole={currentRole}
          onOpenPaf={paf => setSelectedPaf(paf)}
        />
      ) : (
        <>
          {kpis.devolutivasCiencia > 0 && (
            <div className="bg-violet-50 border-2 border-violet-300 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
                  <Bell className="w-5 h-5 animate-bounce" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-extrabold text-violet-950">
                      {kpis.devolutivasCiencia} processo(s) com retorno de Diligência ou Devolução aguardando Ciência
                    </h2>
                    <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-bold uppercase animate-pulse">
                      Ação Obrigatória
                    </span>
                  </div>
                  <p className="text-xs text-violet-800 mt-0.5">
                    Clique em <strong>Dar Ciência</strong> no processo destacado abaixo para visualizar o histórico da resposta e liberar a continuidade do rito.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setQueueFilter(queueFilter === 'DEVOLUTIVA_CIENCIA' ? 'TODOS' : 'DEVOLUTIVA_CIENCIA')
                  }
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                    queueFilter === 'DEVOLUTIVA_CIENCIA'
                      ? 'bg-violet-900 text-white border-violet-900'
                      : 'bg-white hover:bg-violet-100 text-violet-900 border-violet-300'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  <span>
                    {queueFilter === 'DEVOLUTIVA_CIENCIA'
                      ? 'Mostrar Todos'
                      : `Filtrar Devolutivas (${kpis.devolutivasCiencia})`}
                  </span>
                </button>
                {(() => {
                  const firstPending = allPafs.find(p => hasPendingDevolutivaCiencia(p));
                  if (!firstPending) return null;
                  return (
                    <button
                      type="button"
                      onClick={() => setSelectedPaf(firstPending)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-violet-600 hover:bg-violet-700 text-white shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Abrir PAF {firstPending.numeroProcessoFisc}</span>
                    </button>
                  );
                })()}
              </div>
            </div>
          )}

          {/* Linha do Tempo Intuitiva — 5 Etapas Simples */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 sm:p-4">
            <div className="flex items-center justify-between mb-2.5 px-0.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Visão Geral do Fluxo — Clique em uma etapa para filtrar
              </span>
              {macroEtapaFilter !== null && (
                <button
                  type="button"
                  onClick={() => setMacroEtapaFilter(null)}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  Mostrar todas as etapas
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {PAF_MACRO_ETAPAS.map(step => {
                const count = kpis.macroCounts[step.numero];
                const isSelected = macroEtapaFilter === step.numero;
                const stepColors: Record<1 | 2 | 3 | 4 | 5, { dot: string; active: string; idle: string }> = {
                  1: {
                    dot: 'bg-sky-500',
                    active: 'bg-sky-50 border-sky-300 text-sky-950',
                    idle: 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:bg-sky-50/40 hover:border-sky-200'
                  },
                  2: {
                    dot: 'bg-indigo-500',
                    active: 'bg-indigo-50 border-indigo-300 text-indigo-950',
                    idle: 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:bg-indigo-50/40 hover:border-indigo-200'
                  },
                  3: {
                    dot: 'bg-amber-500',
                    active: 'bg-amber-50 border-amber-300 text-amber-950',
                    idle: 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:bg-amber-50/40 hover:border-amber-200'
                  },
                  4: {
                    dot: 'bg-rose-500',
                    active: 'bg-rose-50 border-rose-300 text-rose-950',
                    idle: 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:bg-rose-50/40 hover:border-rose-200'
                  },
                  5: {
                    dot: 'bg-emerald-500',
                    active: 'bg-emerald-50 border-emerald-300 text-emerald-950',
                    idle: 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:bg-emerald-50/40 hover:border-emerald-200'
                  }
                };
                const palette = stepColors[step.numero];
                return (
                  <button
                    key={step.numero}
                    type="button"
                    onClick={() => setMacroEtapaFilter(isSelected ? null : step.numero)}
                    className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected ? palette.active : palette.idle
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold truncate">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`} />
                        <span className="truncate">{step.titulo}</span>
                      </span>
                      <span className="text-sm font-extrabold tabular-nums shrink-0">{count}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{step.descricao}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barra Unificada de Setores + Pendências */}
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 space-y-3">
            {/* Filas por Setor */}
            <div className="flex flex-wrap items-center gap-1.5">
              {setorTabs.map(tab => {
                const active = queueFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQueueFilter(tab.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${active ? 'bg-white' : tab.accentDot}`} />
                    <span>{tab.label}</span>
                    <span className={`text-[11px] font-bold tabular-nums ${active ? 'text-slate-300' : 'text-slate-400'}`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pendências (exibidas de forma limpa apenas se existirem) */}
            {pendingAlerts.length > 0 && (
              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                  Atenção:
                </span>
                {pendingAlerts.map(al => {
                  const active = queueFilter === al.id;
                  return (
                    <button
                      key={al.id}
                      type="button"
                      onClick={() => setQueueFilter(active ? 'TODOS' : al.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        active ? al.activeClass : al.idleClass
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${active ? 'bg-current' : al.dotClass}`} />
                      <span>{al.label}</span>
                      <span className="font-extrabold tabular-nums">({al.count})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Busca e Ações */}
            <div className="pt-2.5 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={e => setSearchTerm(e.target.value)}
                  placeholder="Buscar por Nº PAF, Auto de Infração, Empresa, CNPJ, Setor ou Relator/Funcionário..."
                  className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 outline-none transition-colors"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowFiltrosAvancados(!showFiltrosAvancados)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer transition-colors ${
                    showFiltrosAvancados ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <Filter className="w-3.5 h-3.5" />
                  Filtros
                </button>
                <button
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 hover:border-emerald-200 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  CSV
                </button>
                <button
                  onClick={handlePrintRelatorio}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir
                </button>
              </div>
            </div>

            {showFiltrosAvancados && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Etapa Específica</label>
                  <select
                    value={faseFilter}
                    onChange={e => setFaseFilter(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="TODOS">Todas as Etapas</option>
                    {(Object.keys(FASES_PAF_META) as FasePAF[]).map(fk => (
                      <option key={fk} value={fk}>{FASES_PAF_META[fk].shortLabel}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Natureza da Infração</label>
                  <select
                    value={naturezaFilter}
                    onChange={e => setNaturezaFilter(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="TODOS">Todas as Naturezas</option>
                    {NATUREZAS_INFRACAO_POP.map(n => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Localidade (Prazo Instrução)</label>
                  <select
                    value={localidadeFilter}
                    onChange={e => setLocalidadeFilter(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="TODOS">Capital e Interior</option>
                    <option value="CAPITAL">Capital (15 dias)</option>
                    <option value="INTERIOR">Interior (30 dias)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Reincidência (5 anos)</label>
                  <select
                    value={reincidenteFilter}
                    onChange={e => setReincidenteFilter(e.target.value as any)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                  >
                    <option value="TODOS">Todos</option>
                    <option value="SIM">Reincidentes</option>
                    <option value="NAO">Primários</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Lista Limpa de Processos */}
          <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden">
            {filteredPafs.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <Scale className="w-9 h-9 text-slate-300 mx-auto" />
                <h3 className="font-semibold text-sm text-slate-700">Nenhum processo encontrado</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {hasActiveFilters
                    ? 'Tente ajustar ou limpar os filtros aplicados para visualizar os processos.'
                    : 'Todo Termo de Inspeção finalizado com Auto de Infração gera um PAF automaticamente.'}
                </p>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Limpar filtros
                  </button>
                ) : (
                  autosSemPaf > 0 && (
                    <button
                      onClick={handleSincronizarAutos}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Instaurar {autosSemPaf} PAF(s) Pendente(s)
                    </button>
                  )
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/90 border-b border-slate-200 text-slate-500 font-semibold text-[11px] uppercase tracking-wider">
                    <tr>
                      <th onClick={() => handleSort('numeroProcessoFisc')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                        <span className="inline-flex items-center gap-1">Processo / Auto <ArrowUpDown className="w-3 h-3" /></span>
                      </th>
                      <th onClick={() => handleSort('empresaRazaoSocial')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                        <span className="inline-flex items-center gap-1">Estabelecimento <ArrowUpDown className="w-3 h-3" /></span>
                      </th>
                      <th className="px-4 py-3">
                        <span className="inline-flex items-center gap-1"><Building2 className="w-3.5 h-3.5 text-slate-400" /> Setor Atual</span>
                      </th>
                      <th className="px-4 py-3">
                        <span className="inline-flex items-center gap-1"><UserCheck className="w-3.5 h-3.5 text-slate-400" /> Relator / Funci / Diretor</span>
                      </th>
                      <th onClick={() => handleSort('faseAtual')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                        <span className="inline-flex items-center gap-1">Andamento <ArrowUpDown className="w-3 h-3" /></span>
                      </th>
                      <th onClick={() => handleSort('prazo')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                        <span className="inline-flex items-center gap-1">Prazo & Multa <ArrowUpDown className="w-3 h-3" /></span>
                      </th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPafs.map(paf => {
                      const meta = FASES_PAF_META[paf.faseAtual];
                      const prazo = getPrazoAtivoPaf(paf);
                      const setorAtual = resolveSetorAtualPAF(paf);
                      const responsavelAtual = resolveResponsavelAtualPAF(paf, diretoriaDocs);
                      const macro = getMacroEtapaPAF(paf);
                      const pendingDevs = getPendingDevolutivasCienciaPaf(paf);
                      const isDevolutivaPendente = pendingDevs.length > 0;
                      const isPendenteAcao = Boolean(paf.defesaPendenteAcao);
                      const ev = evaluationsByPafId.get(paf.id);
                      const isNovoAutoAzul = Boolean(ev?.highlightBlueRow || ev?.notifyBlueMenu);
                      const effectiveColor = isDevolutivaPendente
                        ? null
                        : isPendenteAcao
                        ? 'amarelo'
                        : ev?.rowColor || (isNovoAutoAzul ? 'azul' : null);
                      const colorStyle = effectiveColor ? PAF_ROW_COLOR_STYLES[effectiveColor] : null;
                      const alertTags = ev?.alerts || [];

                      // Destaque único e legível quando houver pendência imediata
                      const destaqueAviso = isDevolutivaPendente
                        ? {
                            texto: `Devolutiva p/ Dar Ciência (${pendingDevs.length})`,
                            subtitulo: pendingDevs[0]?.titulo,
                            cls: 'bg-violet-600 text-white border-violet-700 animate-pulse'
                          }
                        : isPendenteAcao
                        ? { texto: 'Defesa recebida — analisar', cls: 'bg-amber-100 text-amber-900 border-amber-200' }
                        : isNovoAutoAzul
                        ? { texto: 'Novo auto eletrônico', cls: 'bg-sky-100 text-sky-900 border-sky-200' }
                        : paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && !paf.modeloG?.acaoExecucaoNumero
                        ? { texto: 'CDA 120d sem execução', cls: 'bg-rose-100 text-rose-900 border-rose-200' }
                        : paf.modeloA?.cienciaPlenarioPendente
                        ? { texto: 'Ciência do Plenário pendente', cls: 'bg-violet-100 text-violet-900 border-violet-200' }
                        : alertTags.length > 0
                        ? { texto: alertTags[0], cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                        : null;

                      return (
                        <tr
                          key={paf.id}
                          onClick={() => setSelectedPaf(paf)}
                          className={`transition-colors cursor-pointer ${
                            isDevolutivaPendente
                              ? 'bg-violet-50/75 hover:bg-violet-100/80'
                              : isPendenteAcao
                              ? 'bg-amber-50/45 hover:bg-amber-50/80'
                              : isNovoAutoAzul
                              ? 'bg-sky-50/40 hover:bg-sky-50/75'
                              : 'hover:bg-slate-50/80'
                          }`}
                        >
                          {/* 1. Processo / Auto */}
                          <td className="px-4 py-3.5 whitespace-nowrap align-top">
                            <div className="flex items-center gap-2">
                              {isDevolutivaPendente ? (
                                <span
                                  className="w-2.5 h-2.5 rounded-full shrink-0 bg-violet-600 animate-ping"
                                  title="Retorno de Diligência/Devolução aguardando Ciência"
                                />
                              ) : (
                                colorStyle && (
                                  <span
                                    className={`w-2 h-2 rounded-full shrink-0 ${
                                      isPendenteAcao
                                        ? 'bg-amber-500'
                                        : isNovoAutoAzul
                                        ? 'bg-sky-500'
                                        : 'bg-indigo-500'
                                    }`}
                                    title={colorStyle.label}
                                  />
                                )
                              )}
                              <span className="font-mono font-bold text-slate-900 tabular-nums text-[13px]">
                                {paf.numeroProcessoFisc}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              AI {paf.numeroAutoInfracao} · {paf.dataInfracao}
                            </div>
                            {paf.numeroAutoMulta && (
                              <div className="text-[11px] text-amber-700 font-medium tabular-nums">
                                Multa nº {paf.numeroAutoMulta}
                              </div>
                            )}
                            {destaqueAviso && (
                              <div className="mt-1.5 space-y-0.5">
                                <div
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold max-w-[220px] truncate ${destaqueAviso.cls}`}
                                  title={destaqueAviso.subtitulo || destaqueAviso.texto}
                                >
                                  {isDevolutivaPendente && <Bell className="w-2.5 h-2.5 shrink-0" />}
                                  <span className="truncate">{destaqueAviso.texto}</span>
                                </div>
                                {isDevolutivaPendente && destaqueAviso.subtitulo && (
                                  <div className="text-[10px] text-violet-800 font-semibold max-w-[220px] truncate">
                                    {destaqueAviso.subtitulo}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* 2. Estabelecimento */}
                          <td className="px-4 py-3.5 align-top max-w-[260px]">
                            <div className="font-semibold text-slate-900 truncate" title={paf.empresaRazaoSocial}>
                              {paf.empresaRazaoSocial}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums truncate">
                              {paf.empresaCnpj} · {paf.empresaCidade}/{paf.empresaUf}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5 truncate" title={paf.naturezaInfracao}>
                              {paf.isInterior ? 'Interior (30d)' : 'Capital (15d)'} · {paf.naturezaInfracao}
                            </div>
                          </td>

                          {/* 3. Setor Atual */}
                          <td className="px-4 py-3.5 align-top min-w-[185px]">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${setorAtual.chipClass}`}>
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${setorAtual.dotClass}`} />
                              <span>{setorAtual.setor}</span>
                            </span>
                            <div className="text-[11px] text-slate-500 mt-1 leading-snug max-w-[210px]">
                              {setorAtual.acaoCurta}
                            </div>
                          </td>

                          {/* 4. Relator / Funcionário / Diretor */}
                          <td className="px-4 py-3.5 align-top min-w-[195px]">
                            <div className="flex items-center gap-1.5">
                              <span className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${responsavelAtual.badgeClass}`}>
                                {responsavelAtual.papel}
                              </span>
                              <span className="font-semibold text-slate-800 truncate max-w-[165px]" title={responsavelAtual.nome}>
                                {responsavelAtual.nome}
                              </span>
                            </div>
                            {responsavelAtual.contexto && (
                              <div className="text-[11px] text-slate-500 mt-1 truncate max-w-[210px]" title={responsavelAtual.contexto}>
                                {responsavelAtual.contexto}
                              </div>
                            )}
                          </td>

                          {/* 5. Andamento do Processo (5 passos simples + barra intuitiva) */}
                          <td className="px-4 py-3.5 align-top min-w-[185px]">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className={`text-[11px] font-semibold ${macro.textColorClass}`}>
                                {macro.titulo}
                              </span>
                              <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                                {macro.etapaNumero}/5
                              </span>
                            </div>
                            <div className="grid grid-cols-5 gap-1 w-full max-w-[170px]" title={`Passo ${macro.passoDetalhado} de 15`}>
                              {[1, 2, 3, 4, 5].map(idx => (
                                <span
                                  key={idx}
                                  className={`h-1.5 rounded-full transition-colors ${
                                    idx < macro.etapaNumero
                                      ? 'bg-emerald-500'
                                      : idx === macro.etapaNumero
                                      ? macro.barColorClass
                                      : 'bg-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1 truncate max-w-[195px]" title={meta.label}>
                              {meta.shortLabel}
                            </div>
                          </td>

                          {/* 6. Prazo & Multa */}
                          <td className="px-4 py-3.5 whitespace-nowrap align-top">
                            {prazo.diasRestantes !== null ? (
                              <div>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                                  prazo.diasRestantes < 0
                                    ? 'bg-rose-100 text-rose-800'
                                    : prazo.diasRestantes <= 3
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-sky-50 text-sky-800'
                                }`}>
                                  <Clock className="w-3 h-3" />
                                  {prazo.diasRestantes < 0 ? `${Math.abs(prazo.diasRestantes)}d vencido` : `${prazo.diasRestantes}d restantes`}
                                </span>
                                <div className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                                  {prazo.label}: {ymdToBr(prazo.dataYmd)}
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-400 text-[11px] font-medium">Sem prazo ativo</span>
                            )}
                            <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                              {paf.classificacaoDefesa === 'AGUARDANDO_PRAZO'
                                ? 'Em prazo'
                                : paf.classificacaoDefesa === 'SEM_DEFESA'
                                ? 'Sem defesa'
                                : paf.classificacaoDefesa === 'TEMPESTIVA'
                                ? 'Def. tempestiva'
                                : 'Def. intempestiva'}
                              {' · '}
                              <span className="font-semibold">
                                R$ {Number(paf.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </td>

                          {/* 7. Ações */}
                          <td className="px-4 py-3.5 text-right whitespace-nowrap align-middle" onClick={e => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() => setSelectedPaf(paf)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                                  isDevolutivaPendente
                                    ? 'bg-violet-600 hover:bg-violet-700 text-white shadow-xs'
                                    : isPendenteAcao
                                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
                                    : isNovoAutoAzul
                                    ? 'bg-sky-600 hover:bg-sky-700 text-white'
                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                }`}
                              >
                                {isDevolutivaPendente ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                {isDevolutivaPendente ? 'Dar Ciência' : isPendenteAcao ? 'Analisar' : isNovoAutoAzul ? 'Conferir' : 'Abrir'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenProcessoIntegral(paf)}
                                title={
                                  canViewProcessoIntegral
                                    ? 'Consultar Processo Integral'
                                    : 'Acesso ao Processo Integral requer liberação do Administrador'
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border whitespace-nowrap cursor-pointer transition-colors ${
                                  canViewProcessoIntegral
                                    ? 'bg-white hover:bg-emerald-50 text-emerald-700 border-slate-200 hover:border-emerald-200'
                                    : 'bg-slate-50 text-slate-400 border-slate-200'
                                }`}
                              >
                                {canViewProcessoIntegral ? (
                                  <FileStack className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>Integral</span>
                              </button>
                              <button
                                onClick={() => printDossieCompletoPaf(paf, council)}
                                className="p-1.5 bg-white hover:bg-slate-100 text-slate-600 rounded-lg border border-slate-200 cursor-pointer transition-colors"
                                title="Imprimir Dossiê Digital"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Detalhe / Cockpit PAF */}
      {activeSelectedPaf && (
        <ModalDetalhePaf
          paf={activeSelectedPaf}
          currentRole={currentRole}
          viewerContext="INTERNO"
          onClose={() => setSelectedPaf(null)}
          onDeleted={() => setSelectedPaf(null)}
        />
      )}

      {/* Modal Processo Integral do PAF */}
      {activeSelectedIntegralPaf && (
        <ModalProcessoIntegralPaf
          paf={activeSelectedIntegralPaf}
          currentRole={currentRole}
          onClose={() => setSelectedIntegralPaf(null)}
        />
      )}

      {/* Modal SQL */}
      <ModalSqlDatabasePaf
        isOpen={showSqlModal}
        onClose={() => setShowSqlModal(false)}
      />

      {/* Modal Parâmetros, Tabela de Multas & Motor de Regras Visual POP 002 */}
      {showConfigModal && canConfigPaf && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="bg-white border-b border-slate-200 px-5 py-4 text-slate-900 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <Sliders className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Parâmetros do PAF, Tabela de Multas & Motor de Regras Visual (POP 002)</h3>
                  <p className="text-[11px] text-slate-500">Prazos processuais, multas por reincidência, sequenciais e automações visuais SE → ENTÃO</p>
                </div>
              </div>
              <button onClick={() => setShowConfigModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Abas do Modal Parâmetros & Multas */}
            <div className="bg-slate-50/70 border-b border-slate-200 px-5 pt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfigModalTab('parametros')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  configModalTab === 'parametros'
                    ? 'bg-white text-indigo-700 border-indigo-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                Valores, Prazos & Numeração
              </button>
              <button
                type="button"
                onClick={() => setConfigModalTab('motor_regras')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                  configModalTab === 'motor_regras'
                    ? 'bg-white text-indigo-700 border-indigo-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Motor de Regras Visual (SE → ENTÃO)
                <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px] font-bold tabular-nums">
                  {cfgState.pafRegrasVisuais.filter(r => r.ativo).length}
                </span>
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {configModalTab === 'parametros' ? (
                <>
                  <div>
                    <h4 className="font-extrabold text-slate-800 uppercase text-[11px] mb-2">Tabela de Valores de Multa (Res. CFF nº 566/2014)</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">1ª Multa (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={cfgState.pafValorMulta1}
                          onChange={e => setCfgState(s => ({ ...s, pafValorMulta1: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">2ª Multa (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={cfgState.pafValorMulta2}
                          onChange={e => setCfgState(s => ({ ...s, pafValorMulta2: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">3ª+ Multa (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={cfgState.pafValorMulta3}
                          onChange={e => setCfgState(s => ({ ...s, pafValorMulta3: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Porte Remessa CFF (R$)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={cfgState.pafValorPorteRemessaCff}
                          onChange={e => setCfgState(s => ({ ...s, pafValorPorteRemessaCff: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-800 uppercase text-[11px] mb-2">Prazos Legais (Dias — POP 002)</h4>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Defesa (Contínuos)</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoDefesaDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoDefesaDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Instrução Capital</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoInstrucaoCapitalDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoInstrucaoCapitalDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Instrução Interior</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoInstrucaoInteriorDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoInstrucaoInteriorDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Emitir Multa pós-Plen.</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoNotificacaoMultaDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoNotificacaoMultaDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Recurso CFF pós-AR</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoRecursoCffDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoRecursoCffDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Remessa ao CFF</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoRemessaCffDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoRemessaCffDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Envio Dívida Ativa</label>
                        <input
                          type="number"
                          value={cfgState.pafPrazoDividaAtivaDias}
                          onChange={e => setCfgState(s => ({ ...s, pafPrazoDividaAtivaDias: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-slate-800 uppercase text-[11px] mb-2">Numeração Sequencial Automática</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Próx. Nº FISC</label>
                        <input
                          type="number"
                          value={cfgState.pafProximoNumeroFisc}
                          onChange={e => setCfgState(s => ({ ...s, pafProximoNumeroFisc: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Próx. Nº Auto de Multa</label>
                        <input
                          type="number"
                          value={cfgState.pafProximoNumeroAutoMulta}
                          onChange={e => setCfgState(s => ({ ...s, pafProximoNumeroAutoMulta: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Próx. Folha de Voto</label>
                        <input
                          type="number"
                          value={cfgState.pafProximoNumeroVoto}
                          onChange={e => setCfgState(s => ({ ...s, pafProximoNumeroVoto: Number(e.target.value) }))}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <PafMotorRegrasVisual
                  regras={cfgState.pafRegrasVisuais}
                  onChange={handleChangePafRegras}
                  allPafs={allPafs}
                />
              )}
            </div>

            <div className="bg-slate-50 px-5 py-3.5 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setShowConfigModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
              <button
                onClick={handleSaveConfig}
                disabled={savingConfig}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white rounded-lg text-xs font-bold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingConfig ? 'Salvando...' : 'Salvar Parâmetros'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

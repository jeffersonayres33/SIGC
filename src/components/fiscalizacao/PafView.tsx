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
  Bell,
  Gavel,
  FileStack,
  Lock
} from 'lucide-react';
import { AuthUser, FasePAF, PafRegraVisual, ProcessoAdministrativoFiscal, UserRole } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  NATUREZAS_INFRACAO_POP,
  calcularDiasRestantesYmd,
  getActiveDiligenciaPaf,
  getDiligenciaSetorLabel,
  getDiligenciaTargetCompetencia,
  parseAnyDateToYmd,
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

  // Auto-open if initialPafId provided
  useEffect(() => {
    if (initialPafId) {
      const found = allPafs.find(p => p.id === initialPafId);
      if (found) setSelectedPaf(found);
    }
  }, [initialPafId, allPafs]);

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
    let cdaAlerta120d = 0;

    allPafs.forEach(p => {
      const ev = evaluationsByPafId.get(p.id);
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
      defesasPendentes,
      novosAutosFiscais,
      diligenciasSetoriais,
      cdaAlerta120d,
      fiscalizacao,
      diretoria,
      juridico,
      tesouraria,
      arquivados,
      vencidos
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

        if (faseFilter !== 'TODOS' && p.faseAtual !== faseFilter) return false;
        if (naturezaFilter !== 'TODOS' && p.naturezaInfracao !== naturezaFilter) return false;
        if (localidadeFilter === 'CAPITAL' && p.isInterior) return false;
        if (localidadeFilter === 'INTERIOR' && !p.isInterior) return false;
        if (reincidenteFilter === 'SIM' && !p.reincidenciaVerificada) return false;
        if (reincidenteFilter === 'NAO' && p.reincidenciaVerificada) return false;

        if (q) {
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
            p.fiscalNome
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Prioridade 1: Defesas recebidas aguardando ação do funcionário (Amarelo)
        if (Boolean(a.defesaPendenteAcao) !== Boolean(b.defesaPendenteAcao)) {
          return a.defesaPendenteAcao ? -1 : 1;
        }
        // Prioridade 2: Novos PAFs gerados pela Fiscalização Eletrônica (Azul)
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
  }, [allPafs, evaluationsByPafId, queueFilter, faseFilter, naturezaFilter, localidadeFilter, reincidenteFilter, searchTerm, sortKey, sortAsc]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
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
    const header = ['PAF Nº', 'AI Nº', 'Termo Nº', 'Data Infração', 'Empresa', 'CNPJ', 'Município', 'Natureza', 'Defesa', 'Etapa Atual', 'Multa (R$)', 'Situação'];
    const rows = filteredPafs.map(p => [
      p.numeroProcessoFisc,
      p.numeroAutoInfracao,
      p.numeroTermo,
      p.dataInfracao,
      `"${(p.empresaRazaoSocial || '').replace(/"/g, '""')}"`,
      p.empresaCnpj,
      `${p.empresaCidade}/${p.empresaUf}`,
      `"${p.naturezaInfracao}"`,
      p.classificacaoDefesa,
      `"${FASES_PAF_META[p.faseAtual]?.shortLabel || p.faseAtual}"`,
      String(p.valorMulta ?? 0),
      p.statusGeral
    ]);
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
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">PAF Nº</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">AI Nº</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Data</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Estabelecimento</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Defesa</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Etapa Atual</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: right;">Multa</th>
          </tr>
        </thead>
        <tbody>
          ${filteredPafs.map(p => `
            <tr>
              <td style="padding: 5px; border: 1px solid #cbd5e1; font-weight: 700;">${p.numeroProcessoFisc}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${p.numeroAutoInfracao}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${p.dataInfracao}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${p.empresaRazaoSocial} (${p.empresaCidade}/${p.empresaUf})</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${p.classificacaoDefesa}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1;">${FASES_PAF_META[p.faseAtual]?.shortLabel || p.faseAtual}</td>
              <td style="padding: 5px; border: 1px solid #cbd5e1; text-align: right;">R$ ${Number(p.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
            </tr>
          `).join('')}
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="p-3 rounded-xl bg-indigo-600 text-white shadow-sm shrink-0">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
                PAF — Processo Administrativo Fiscal (100% Digital)
              </h1>
              <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-800 text-[11px] font-bold">
                POP 002 • Sem Papel
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Instauração automática via Auto de Infração, prazos contínuos (5d/15d/30d/120d), reincidência de 5 anos, Ad Referendum, Parecer Jurídico, Plenária, Auto de Multa, CFF e Dívida Ativa.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSyncAutos && (
            <button
              onClick={handleSincronizarAutos}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sincronizar Autos p/ PAF {autosSemPaf > 0 ? `(${autosSemPaf})` : ''}
            </button>
          )}
          {canConfigPaf && (
            <button
              onClick={() => {
                setConfigModalTab('parametros');
                setShowConfigModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-bold border border-slate-200 cursor-pointer"
              title="Configurar Parâmetros, Multas e Motor de Regras Visual (Permissão em Cadastro de Funcionário > Módulos da Plataforma)"
            >
              <Sliders className="w-3.5 h-3.5" />
              Parâmetros & Multas
            </button>
          )}
          <button
            onClick={() => setShowSqlModal(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            SQL do Banco
          </button>
        </div>
      </div>

      {/* Abas Principais: Processos Fiscais vs Pauta & Julgamento do Plenário */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 inline-flex flex-wrap gap-1 shadow-xs">
        <button
          type="button"
          onClick={() => setMainViewTab('processos')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
            mainViewTab === 'processos'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Scale className="w-3.5 h-3.5" />
          Processos Fiscais (PAF)
          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
            mainViewTab === 'processos' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
          }`}>
            {allPafs.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMainViewTab('plenaria')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
            mainViewTab === 'plenaria'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Gavel className="w-3.5 h-3.5" />
          Pauta & Julgamento do Plenário
          {kpis.diretoria > 0 && (
            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
              mainViewTab === 'plenaria' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
            }`}>
              {kpis.diretoria}
            </span>
          )}
        </button>
      </div>

      {mainViewTab === 'plenaria' ? (
        <PafPlenariaPautaView
          allPafs={allPafs}
          currentRole={currentRole}
          onOpenPaf={paf => setSelectedPaf(paf)}
        />
      ) : (
        <>
      {/* Banner Azul de Novos PAFs Gerados pela Fiscalização Eletrônica */}
      {kpis.novosAutosFiscais > 0 && (
        <div className="bg-blue-50 border-2 border-blue-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-blue-800 animate-pulse shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-extrabold text-blue-950 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                {kpis.novosAutosFiscais} Novo(s) PAF(s) Gerado(s) pela Fiscalização Eletrônica — Aguardando Conferência
              </p>
              <p className="text-[11px] text-blue-800">
                Os processos destacados em azul foram instaurados automaticamente a partir de Autos de Infração lavrados por fiscais.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQueueFilter(queueFilter === 'NOVOS_AUTOS' ? 'TODOS' : 'NOVOS_AUTOS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
              queueFilter === 'NOVOS_AUTOS'
                ? 'bg-blue-700 text-white border-blue-800'
                : 'bg-white text-blue-900 border-blue-300 hover:bg-blue-100'
            }`}
          >
            {queueFilter === 'NOVOS_AUTOS' ? 'Mostrar Todos os PAFs' : `Filtrar Novos Autos (${kpis.novosAutosFiscais})`}
          </button>
        </div>
      )}

      {/* Banner de Defesa Online Aguardando Ação */}
      {kpis.defesasPendentes > 0 && (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-amber-600 animate-pulse shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-extrabold text-amber-950">
                {kpis.defesasPendentes} Defesa(s) Administrativa(s) Recebida(s) Aguardando Ação do Funcionário
              </p>
              <p className="text-[11px] text-amber-800">
                Os processos destacados em amarelo no topo da tabela tiveram Defesa Administrativa protocolada e validada automaticamente via Portal.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQueueFilter(queueFilter === 'DEFESA_PENDENTE' ? 'TODOS' : 'DEFESA_PENDENTE')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
              queueFilter === 'DEFESA_PENDENTE'
                ? 'bg-amber-600 text-white border-amber-700'
                : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'
            }`}
          >
            {queueFilter === 'DEFESA_PENDENTE' ? 'Mostrar Todos os PAFs' : `Filtrar Pendentes (${kpis.defesasPendentes})`}
          </button>
        </div>
      )}

      {/* Banner de Diligência Setorial Aberta pelo Relator */}
      {kpis.diligenciasSetoriais > 0 && (
        <div className="bg-orange-50 border-2 border-orange-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full bg-orange-500 border-2 border-orange-700 animate-pulse shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-extrabold text-orange-950">
                {kpis.diligenciasSetoriais} Diligência(s) Solicitada(s) pelo Conselheiro Relator Aguardando Resposta Setorial
              </p>
              <p className="text-[11px] text-orange-800">
                Ao responder a diligência dentro do processo, o PAF retorna automaticamente para o mesmo Relator na Plenária (Passo 6).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQueueFilter(queueFilter === 'DILIGENCIA_SETORIAL' ? 'TODOS' : 'DILIGENCIA_SETORIAL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
              queueFilter === 'DILIGENCIA_SETORIAL'
                ? 'bg-orange-600 text-white border-orange-700'
                : 'bg-white text-orange-900 border-orange-300 hover:bg-orange-100'
            }`}
          >
            {queueFilter === 'DILIGENCIA_SETORIAL' ? 'Mostrar Todos os PAFs' : `Filtrar Diligências (${kpis.diligenciasSetoriais})`}
          </button>
        </div>
      )}

      {/* Banner de Controle de Prazo de 120 dias para Execução Fiscal / CDA */}
      {kpis.cdaAlerta120d > 0 && (
        <div className="bg-rose-50 border-2 border-rose-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start sm:items-center gap-3">
            <span className="w-3.5 h-3.5 rounded-full bg-rose-600 border-2 border-rose-800 animate-pulse shrink-0 mt-0.5 sm:mt-0" />
            <div>
              <p className="text-xs font-extrabold text-rose-950">
                {kpis.cdaAlerta120d} PAF(s) em Dívida Ativa sob Prazo de 120 dias sem Ação de Execução Fiscal (Modelo G)
              </p>
              <p className="text-[11px] text-rose-800">
                Preencha o Nº da CDA e o Nº da Ação de Execução Fiscal no Modelo G do processo para encerrar o alerta de vencimento de 120 dias.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQueueFilter(queueFilter === 'CDA_ALERTA_120D' ? 'TODOS' : 'CDA_ALERTA_120D')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors shrink-0 cursor-pointer ${
              queueFilter === 'CDA_ALERTA_120D'
                ? 'bg-rose-700 text-white border-rose-800'
                : 'bg-white text-rose-900 border-rose-300 hover:bg-rose-100'
            }`}
          >
            {queueFilter === 'CDA_ALERTA_120D' ? 'Mostrar Todos os PAFs' : `Filtrar CDA 120d (${kpis.cdaAlerta120d})`}
          </button>
        </div>
      )}

      {/* KPIs & Filas por Setor */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <button
          onClick={() => setQueueFilter('TODOS')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'TODOS' ? 'bg-slate-900 text-white border-slate-900 shadow-sm' : 'bg-white border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'TODOS' ? 'text-slate-300' : 'text-slate-500'}`}>Total PAFs</div>
          <div className="text-xl font-black mt-0.5">{kpis.total}</div>
        </button>

        <button
          onClick={() => setQueueFilter('FISCALIZACAO')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'FISCALIZACAO' ? 'bg-sky-700 text-white border-sky-700 shadow-sm' : 'bg-white border-slate-200 hover:border-sky-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'FISCALIZACAO' ? 'text-sky-100' : 'text-sky-700'}`}>Fiscalização</div>
          <div className="text-xl font-black mt-0.5">{kpis.fiscalizacao}</div>
        </button>

        <button
          onClick={() => setQueueFilter('DIRETORIA_PLENARIA')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'DIRETORIA_PLENARIA' ? 'bg-amber-600 text-white border-amber-600 shadow-sm' : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'DIRETORIA_PLENARIA' ? 'text-amber-100' : 'text-amber-700'}`}>Diretoria/Plenária</div>
          <div className="text-xl font-black mt-0.5">{kpis.diretoria}</div>
        </button>

        <button
          onClick={() => setQueueFilter('JURIDICO')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'JURIDICO' ? 'bg-purple-700 text-white border-purple-700 shadow-sm' : 'bg-white border-slate-200 hover:border-purple-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'JURIDICO' ? 'text-purple-100' : 'text-purple-700'}`}>Setor Jurídico</div>
          <div className="text-xl font-black mt-0.5">{kpis.juridico}</div>
        </button>

        <button
          onClick={() => setQueueFilter('TESOURARIA')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'TESOURARIA' ? 'bg-rose-700 text-white border-rose-700 shadow-sm' : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'TESOURARIA' ? 'text-rose-100' : 'text-rose-700'}`}>Tesouraria</div>
          <div className="text-xl font-black mt-0.5">{kpis.tesouraria}</div>
        </button>

        <button
          onClick={() => setQueueFilter('VENCIDOS')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'VENCIDOS' ? 'bg-red-700 text-white border-red-700 shadow-sm' : 'bg-white border-slate-200 hover:border-red-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'VENCIDOS' ? 'text-red-100' : 'text-red-700'}`}>Prazos Vencidos</div>
          <div className="text-xl font-black mt-0.5">{kpis.vencidos}</div>
        </button>

        <button
          onClick={() => setQueueFilter('ARQUIVADOS')}
          className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
            queueFilter === 'ARQUIVADOS' ? 'bg-emerald-700 text-white border-emerald-700 shadow-sm' : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className={`text-[10px] font-bold uppercase ${queueFilter === 'ARQUIVADOS' ? 'text-emerald-100' : 'text-emerald-700'}`}>Arquivados</div>
          <div className="text-xl font-black mt-0.5">{kpis.arquivados}</div>
        </button>
      </div>

      {/* Search & Actions Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por Nº PAF (FISC), AI, Termo, Auto de Multa, CNPJ, Razão Social, Município..."
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-300 focus:ring-2 focus:ring-indigo-500 outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setShowFiltrosAvancados(!showFiltrosAvancados)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                showFiltrosAvancados ? 'bg-indigo-50 text-indigo-700 border-indigo-300' : 'bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Filtros
            </button>
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              onClick={handlePrintRelatorio}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 rounded-xl text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Relatório
            </button>
          </div>
        </div>

        {showFiltrosAvancados && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Etapa Específica</label>
              <select
                value={faseFilter}
                onChange={e => setFaseFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="TODOS">Todas as Etapas</option>
                {(Object.keys(FASES_PAF_META) as FasePAF[]).map(fk => (
                  <option key={fk} value={fk}>{FASES_PAF_META[fk].shortLabel}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Natureza da Infração</label>
              <select
                value={naturezaFilter}
                onChange={e => setNaturezaFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="TODOS">Todas as Naturezas</option>
                {NATUREZAS_INFRACAO_POP.map(n => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Localidade (Prazo Instrução)</label>
              <select
                value={localidadeFilter}
                onChange={e => setLocalidadeFilter(e.target.value as any)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="TODOS">Capital e Interior</option>
                <option value="CAPITAL">Capital (15 dias)</option>
                <option value="INTERIOR">Interior (30 dias)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Reincidência (5 anos)</label>
              <select
                value={reincidenteFilter}
                onChange={e => setReincidenteFilter(e.target.value as any)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
              >
                <option value="TODOS">Todos</option>
                <option value="SIM">Reincidentes</option>
                <option value="NAO">Primários</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        {filteredPafs.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <Scale className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="font-bold text-sm text-slate-700">Nenhum PAF localizado</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Todo Termo de Inspeção finalizado com Auto de Infração gera um PAF automaticamente. Caso existam autos antigos sem PAF, clique em "Sincronizar Autos p/ PAF".
            </p>
            {autosSemPaf > 0 && (
              <button
                onClick={handleSincronizarAutos}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Instaurar {autosSemPaf} PAF(s) Pendente(s) Agora
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <tr>
                  <th onClick={() => handleSort('numeroProcessoFisc')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                    <span className="inline-flex items-center gap-1">PAF / AI <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                  <th onClick={() => handleSort('dataInfracao')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                    <span className="inline-flex items-center gap-1">Autuação <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                  <th onClick={() => handleSort('empresaRazaoSocial')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                    <span className="inline-flex items-center gap-1">Estabelecimento <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                  <th className="px-4 py-3">Defesa / Multa</th>
                  <th onClick={() => handleSort('faseAtual')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                    <span className="inline-flex items-center gap-1">Etapa Atual <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                  <th onClick={() => handleSort('prazo')} className="px-4 py-3 cursor-pointer hover:text-slate-900">
                    <span className="inline-flex items-center gap-1">Prazo Etapa <ArrowUpDown className="w-3 h-3" /></span>
                  </th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredPafs.map(paf => {
                  const meta = FASES_PAF_META[paf.faseAtual];
                  const prazo = getPrazoAtivoPaf(paf);
                  const isPendenteAcao = Boolean(paf.defesaPendenteAcao);
                  const ev = evaluationsByPafId.get(paf.id);
                  const isNovoAutoAzul = Boolean(ev?.highlightBlueRow || ev?.notifyBlueMenu);
                  const effectiveColor = isPendenteAcao
                    ? 'amarelo'
                    : ev?.rowColor || (isNovoAutoAzul ? 'azul' : null);
                  const colorStyle = effectiveColor ? PAF_ROW_COLOR_STYLES[effectiveColor] : null;
                  const alertTags = ev?.alerts || [];

                  return (
                    <tr
                      key={paf.id}
                      onClick={() => setSelectedPaf(paf)}
                      className={`transition-colors cursor-pointer ${
                        colorStyle ? colorStyle.rowClass : 'hover:bg-indigo-50/40'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          {isPendenteAcao && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-amber-400 border border-amber-600 animate-pulse shrink-0"
                              title="Nova defesa recebida aguardando ação do funcionário"
                            />
                          )}
                          {!isPendenteAcao && isNovoAutoAzul && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-blue-800 animate-pulse shrink-0"
                              title="Novo PAF gerado por Auto de Infração da Fiscalização Eletrônica"
                            />
                          )}
                          {!isPendenteAcao && !isNovoAutoAzul && colorStyle && (
                            <span
                              className={`w-2.5 h-2.5 rounded-full border shrink-0 ${colorStyle.dotClass}`}
                              title={`Regra visual ativa: ${colorStyle.label}`}
                            />
                          )}
                          <span
                            className={`font-mono font-extrabold ${
                              colorStyle ? colorStyle.titleTextClass : 'text-indigo-900'
                            }`}
                          >
                            {paf.numeroProcessoFisc}
                          </span>
                        </div>
                        <div className="text-[11px] text-rose-700 font-semibold">AI: {paf.numeroAutoInfracao}</div>
                        {paf.numeroAutoMulta && (
                          <div className="text-[10px] text-orange-700 font-bold">Multa: {paf.numeroAutoMulta}</div>
                        )}
                        {paf.codigoRastreamentoNotificacao && (
                          <div className="text-[10px] text-teal-800 font-mono font-bold">Rastreio: {paf.codigoRastreamentoNotificacao}</div>
                        )}
                        {isPendenteAcao && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-200/80 border border-amber-400 text-[10px] font-extrabold text-amber-950">
                            Defesa Recebida • Aguardando Ação
                          </div>
                        )}
                        {paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-orange-100 border border-orange-400 text-[10px] font-extrabold text-orange-950">
                            Diligência → {getDiligenciaSetorLabel(getActiveDiligenciaPaf(paf)?.setorDestino)}
                          </div>
                        )}
                        {paf.modeloA?.cienciaPlenarioPendente && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-100 border border-purple-300 text-[10px] font-bold text-purple-900">
                            Simples Ciência Pendente
                          </div>
                        )}
                        {paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && !paf.modeloG?.acaoExecucaoNumero && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-100 border border-rose-300 text-[10px] font-bold text-rose-900">
                            CDA 120d • Sem Execução
                          </div>
                        )}
                        {!isPendenteAcao && isNovoAutoAzul && (
                          <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-100 border border-blue-400 text-[10px] font-extrabold text-blue-950">
                            Novo Auto • Fiscalização Eletrônica
                          </div>
                        )}
                        {alertTags.length > 0 && !isPendenteAcao && !isNovoAutoAzul && (
                          <div
                            className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-bold max-w-[220px] truncate ${
                              colorStyle ? colorStyle.badgeClass : 'bg-slate-100 border-slate-300 text-slate-800'
                            }`}
                            title={alertTags.join(' • ')}
                          >
                            {alertTags[0]}
                          </div>
                        )}
                        {(ev?.setorTag || paf.setorAtribuidoRegra) && (
                          <div className="mt-0.5 text-[10px] font-semibold text-indigo-700">
                            Setor Regra: {ev?.setorTag || paf.setorAtribuidoRegra}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 tabular-nums">{paf.dataInfracao}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[150px]">{paf.fiscalNome}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 max-w-[260px] truncate">{paf.empresaRazaoSocial}</div>
                        <div className="text-[11px] text-slate-500">
                          {paf.empresaCnpj} • {paf.empresaCidade}/{paf.empresaUf}
                          <span className={`ml-1.5 font-bold ${paf.isInterior ? 'text-amber-700' : 'text-emerald-700'}`}>
                            ({paf.isInterior ? 'Interior' : 'Capital'})
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-bold text-slate-700">{paf.classificacaoDefesa}</div>
                        {paf.defesaProtocoloNumero && (
                          <div className="text-[10px] text-amber-800 font-semibold">Prot. {paf.defesaProtocoloNumero}</div>
                        )}
                        <div className="text-[11px] text-slate-500">
                          {paf.grauMulta ? `${paf.grauMulta}ª Multa` : '1ª Multa'} • R$ {Number(paf.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded-md border text-[11px] font-bold ${meta.badgeClass}`}>
                          {meta.shortLabel}
                        </span>
                        <div className="text-[10px] text-slate-500 mt-0.5">{meta.setorResponsavel}</div>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {prazo.diasRestantes !== null ? (
                          <div>
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold ${
                              prazo.diasRestantes < 0
                                ? 'bg-red-100 text-red-800'
                                : prazo.diasRestantes <= 3
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-sky-100 text-sky-800'
                            }`}>
                              <Clock className="w-3 h-3" />
                              {prazo.diasRestantes < 0 ? `${Math.abs(prazo.diasRestantes)}d vencido` : `${prazo.diasRestantes}d`}
                            </span>
                            <div className="text-[10px] text-slate-500 mt-0.5">{prazo.label}: {ymdToBr(prazo.dataYmd)}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Concluído</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenProcessoIntegral(paf)}
                            title={
                              canViewProcessoIntegral
                                ? 'Consultar Processo Integral (Ficha PJ, Auto, Defesa com Anexos e Decisões)'
                                : 'Acesso ao Processo Integral requer liberação prévia do Administrador'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                              canViewProcessoIntegral
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-500 border border-slate-200'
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
                            onClick={() => setSelectedPaf(paf)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                              isPendenteAcao
                                ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-xs'
                                : isNovoAutoAzul
                                ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {isPendenteAcao ? 'Analisar Defesa' : isNovoAutoAzul ? 'Conferir Auto' : 'Tramitar'}
                          </button>
                          <button
                            onClick={() => printDossieCompletoPaf(paf, council)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-200 cursor-pointer"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="bg-slate-900 px-5 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Sliders className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm">Parâmetros do PAF, Tabela de Multas & Motor de Regras Visual (POP 002)</h3>
                  <p className="text-[11px] text-slate-300">Prazos processuais, multas por reincidência, sequenciais e automações visuais SE → ENTÃO</p>
                </div>
              </div>
              <button onClick={() => setShowConfigModal(false)} className="p-1 hover:bg-white/10 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Abas do Modal Parâmetros & Multas */}
            <div className="bg-slate-100 border-b border-slate-200 px-5 pt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setConfigModalTab('parametros')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-bold border-b-2 transition-colors cursor-pointer ${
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
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-bold border-b-2 transition-colors cursor-pointer ${
                  configModalTab === 'motor_regras'
                    ? 'bg-white text-indigo-700 border-indigo-600'
                    : 'text-slate-600 border-transparent hover:text-slate-900'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                Motor de Regras Visual (SE → ENTÃO)
                <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold tabular-nums">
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

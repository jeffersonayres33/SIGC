import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Edit3,
  Eye,
  FileStack,
  Gavel,
  Landmark,
  Lock,
  Printer,
  RotateCcw,
  Scale,
  Send,
  ShieldAlert
} from 'lucide-react';
import { PafDiligenciaSetorDestino, PafEtapaId, ProcessoAdministrativoFiscal } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  PAF_ETAPAS_MAP,
  PAF_MACRO_ETAPAS,
  addDaysYmd,
  adicionarPecaPaginada,
  analisarReincidencia5Anos,
  canUserGiveCienciaDevolutiva,
  criarDiligenciaRelatorPAF,
  executarDevolucaoParaAlteracao,
  getActiveDiligenciaPaf,
  getDiligenciaSetorLabel,
  getEtapaCompletionInfo,
  getEtapaLockState,
  getEtapasAnterioresDevolviveis,
  getMacroEtapaPAF,
  getPendingDevolutivasCienciaPaf,
  hasPendingDevolutivaCiencia,
  markEtapaConcluida,
  proximoDiaUtilYmd,
  registrarCienciaDevolutivaPAF,
  registrarMovimentacaoPAF,
  reopenEtapaStatus,
  resolvePassoAtualPAF,
  resolveResponsavelAtualPAF,
  resolveSetorAtualPAF,
  resolveUserPafCompetencias,
  toYmd,
  ymdToBr
} from '../../utils/pafUtils';
import {
  buildHtmlModeloA,
  buildHtmlModeloB,
  buildHtmlModeloC,
  buildHtmlModeloD,
  printModeloAPaf,
  printModeloCPaf,
  printModeloDPaf
} from '../../utils/printPafDocumento';
import { hasPafProcessoIntegralAccess } from '../../utils/permissionUtils';
import { ModalDetalhePaf } from '../fiscalizacao/ModalDetalhePaf';
import { ModalProcessoIntegralPaf } from '../fiscalizacao/ModalProcessoIntegralPaf';
import { PafAssinaturaBox } from '../fiscalizacao/PafAssinaturaBox';

interface PortalConselheiroDiretoriaViewProps {
  mode: 'CONSELHEIRO' | 'DIRETORIA';
}

export const PortalConselheiroDiretoriaView: React.FC<PortalConselheiroDiretoriaViewProps> = ({ mode }) => {
  const [tick, setTick] = useState(0);
  const [selectedPafModal, setSelectedPafModal] = useState<ProcessoAdministrativoFiscal | null>(null);
  const [selectedProcessoIntegralPaf, setSelectedProcessoIntegralPaf] = useState<ProcessoAdministrativoFiscal | null>(null);
  const [activeQueueTab, setActiveQueueTab] = useState<'PENDENTES' | 'EM_DILIGENCIA' | 'CONCLUIDOS' | 'TODOS_PLENARIO' | 'SUSPENSAO_ART32'>('PENDENTES');

  // Form States — Conselheiro (Modelo D + Modelo B Diligência)
  const [pafVotoAtivoId, setPafVotoAtivoId] = useState<string | null>(null);
  const [isEditingVoto, setIsEditingVoto] = useState(false);
  const [tipoFolha, setTipoFolha] = useState<'DEFESA_ADMINISTRATIVA' | 'REMIDO'>('DEFESA_ADMINISTRATIVA');
  const [baseArt24, setBaseArt24] = useState(true);
  const [baseRes566, setBaseRes566] = useState(true);
  const [baseRes700, setBaseRes700] = useState(false);
  const [baseSumula, setBaseSumula] = useState(false);
  const [outraFundamentacao, setOutraFundamentacao] = useState('');
  const [relatorioFatos, setRelatorioFatos] = useState('');
  const [votoFundamentacao, setVotoFundamentacao] = useState('');
  const [votoConclusao, setVotoConclusao] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [motivoDeferimento, setMotivoDeferimento] = useState('');
  const [declaracaoNaoImpedimento, setDeclaracaoNaoImpedimento] = useState(false);
  const [modeloDAssinatura, setModeloDAssinatura] = useState<string | undefined>(undefined);

  // Solicitação de Diligência Digital
  const [showDiligenciaBox, setShowDiligenciaBox] = useState(false);
  const [diligenciaSetor, setDiligenciaSetor] = useState<PafDiligenciaSetorDestino>('');
  const [diligenciaMotivo, setDiligenciaMotivo] = useState('');

  // Form States — Diretoria (Modelo A / Modelo C / Art. 32 XXX)
  const [pafDiretoriaAtivoId, setPafDiretoriaAtivoId] = useState<string | null>(null);
  const [isEditingDiretoria, setIsEditingDiretoria] = useState(false);
  const [diretoriaEditTargetEtapa, setDiretoriaEditTargetEtapa] = useState<'ETAPA_AD_REFERENDUM' | 'ETAPA_DIRETORIA_RELATOR' | null>(null);
  const [selectedConselheiroId, setSelectedConselheiroId] = useState('');
  const [diretoriaDecisaoC, setDiretoriaDecisaoC] = useState<'DESIGNAR_RELATOR' | 'BAIXAR_DILIGENCIA' | 'REMESSA_PLENARIO'>('DESIGNAR_RELATOR');
  const [despachoDiretoriaTexto, setDespachoDiretoriaTexto] = useState('');
  const [modeloCAssinatura, setModeloCAssinatura] = useState<string | undefined>(undefined);
  const [adRefValorMulta, setAdRefValorMulta] = useState('');
  const [adRefObservacoes, setAdRefObservacoes] = useState('');
  const [adRefAssinatura, setAdRefAssinatura] = useState<string | undefined>(undefined);
  const [suspensaoMotivo, setSuspensaoMotivo] = useState('');
  const [art32Assinatura, setArt32Assinatura] = useState<string | undefined>(undefined);

  // Devolução para setor anterior
  const [showDevolucaoBox, setShowDevolucaoBox] = useState(false);
  const [devolucaoEtapaAlvo, setDevolucaoEtapaAlvo] = useState<PafEtapaId | ''>('');
  const [devolucaoMotivo, setDevolucaoMotivo] = useState('');

  useEffect(() => storageService.subscribe(() => setTick(t => t + 1)), []);

  const authUser = storageService.getCurrentAuthUser();
  const council = storageService.getCouncilConfig();
  const allPafs = useMemo(() => storageService.getPafs(), [tick]);
  const lancamentos = useMemo(() => storageService.getLancamentos(), [tick]);
  const conselheirosAtivos = useMemo(() => storageService.getConselheirosAtivos(), [tick]);
  const diretoriaDocs = useMemo(() => storageService.getDiretoriaAtivaForDocs(), [tick]);
  const setoresOrganizacionais = useMemo(
    () =>
      [...storageService.getCadastrosBasicos('SETOR_PROTOCOLO')]
        .filter(s => s.ativo !== false)
        .sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR')),
    [tick]
  );

  useEffect(() => {
    if (setoresOrganizacionais.length === 0) {
      if (!diligenciaSetor) setDiligenciaSetor('FISCALIZACAO');
      return;
    }
    const exists = setoresOrganizacionais.some(s => s.nome === diligenciaSetor || s.id === diligenciaSetor);
    if (!exists) {
      const def =
        setoresOrganizacionais.find(s => /fiscal|defis/i.test(s.nome) || (s.codigo || '').toUpperCase().includes('FISC')) ||
        setoresOrganizacionais[0];
      setDiligenciaSetor(def.nome);
    }
  }, [setoresOrganizacionais, diligenciaSetor]);

  const mandatosUsuario = useMemo(() => {
    if (!authUser) return [];
    return storageService
      .getMandatosByProfissional(authUser.id, authUser.documentoLimpo || authUser.documento, authUser.numeroInscricao)
      .filter(m => storageService.isMandatoVigente(m));
  }, [authUser, tick]);

  const meuMandato = useMemo(() => {
    if (mode === 'DIRETORIA') {
      return mandatosUsuario.find(m => m.tipoMandato === 'DIRETORIA') || null;
    }
    return (
      mandatosUsuario.find(
        m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
      ) || null
    );
  }, [mandatosUsuario, mode]);

  const viewerContext = mode === 'DIRETORIA' ? 'PORTAL_DIRETORIA' : 'PORTAL_CONSELHEIRO';
  const userAccess = useMemo(
    () =>
      resolveUserPafCompetencias({
        authUser,
        viewerContext,
        mandatosUsuario
      }),
    [authUser, viewerContext, mandatosUsuario]
  );

  const isInternalAdmin = authUser?.tipo !== 'PROFISSIONAL' && authUser?.tipo !== 'EMPRESA';
  const funcionariosInternos = useMemo(() => storageService.getFuncionarios(), [tick]);
  const regraCD = useMemo(() => storageService.getAcessosConselheirosDiretores(), [tick]);

  const canViewProcessoIntegral = useMemo(
    () => hasPafProcessoIntegralAccess(authUser, undefined, funcionariosInternos, mandatosUsuario, mode),
    [authUser, funcionariosInternos, mandatosUsuario, mode]
  );

  const canEmitirVotoModD = isInternalAdmin || regraCD.recursosConselheiro.emitirVotoModeloD !== false;
  const canSolicitarDiligencia = isInternalAdmin || regraCD.recursosConselheiro.solicitarDiligencias !== false;
  const canDevolverConselheiro = isInternalAdmin || regraCD.recursosConselheiro.devolverParaAlteracao !== false;

  const canDespacharModA = isInternalAdmin || regraCD.recursosDiretoria.despacharAdReferendumModeloA !== false;
  const canDespacharModC = isInternalAdmin || regraCD.recursosDiretoria.designarRelatorModeloC !== false;
  const canSuspenderArt32 = isInternalAdmin || regraCD.recursosDiretoria.suspenderDecisaoArt32 !== false;
  const canDevolverDiretoria = isInternalAdmin || regraCD.recursosDiretoria.devolverParaAlteracao !== false;

  const openProcessoIntegral = (p: ProcessoAdministrativoFiscal) => {
    if (!canViewProcessoIntegral) {
      toastService.warning(
        'Acesso não liberado',
        'O acesso ao Processo Integral do PAF exige liberação pelo Administrador (em Configuração > Inscrito > Conselheiros e Diretores).'
      );
      return;
    }
    setSelectedProcessoIntegralPaf(p);
  };

  // Sempre busca a versão viva no store para refletir imediatamente após salvar
  const pafDiretoriaAtivo = useMemo(
    () => (pafDiretoriaAtivoId ? allPafs.find(p => p.id === pafDiretoriaAtivoId) || null : null),
    [allPafs, pafDiretoriaAtivoId]
  );
  const pafVotoAtivo = useMemo(
    () => (pafVotoAtivoId ? allPafs.find(p => p.id === pafVotoAtivoId) || null : null),
    [allPafs, pafVotoAtivoId]
  );

  // Filas de PAFs — DIRETORIA
  const pafsDiretoriaPendentes = useMemo(
    () =>
      allPafs.filter(p => {
        if (p.faseAtual === 'AGUARDANDO_AD_REFERENDUM') {
          const info = getEtapaCompletionInfo(p, 'ETAPA_AD_REFERENDUM');
          return !info.concluida || Boolean(info.devolvidoParaAlteracao);
        }
        if (p.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA') {
          const info = getEtapaCompletionInfo(p, 'ETAPA_DIRETORIA_RELATOR');
          return (
            !info.concluida ||
            Boolean(info.devolvidoParaAlteracao) ||
            p.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA'
          );
        }
        return false;
      }),
    [allPafs]
  );

  const pafsDiretoriaConcluidos = useMemo(
    () =>
      allPafs.filter(p => {
        const modAInfo = getEtapaCompletionInfo(p, 'ETAPA_AD_REFERENDUM');
        const modCInfo = getEtapaCompletionInfo(p, 'ETAPA_DIRETORIA_RELATOR');
        const pendenteDir = pafsDiretoriaPendentes.some(pend => pend.id === p.id);
        if (pendenteDir) return false;
        return (
          (modAInfo.concluida && p.faseAtual !== 'AGUARDANDO_AD_REFERENDUM') ||
          (modCInfo.concluida && p.faseAtual !== 'AGUARDANDO_RELATOR_DIRETORIA') ||
          Boolean(p.suspensaoDiretoriaArt32?.suspenso)
        );
      }),
    [allPafs, pafsDiretoriaPendentes]
  );

  const pafsElegiveisSuspensaoArt32 = useMemo(
    () =>
      allPafs.filter(
        p =>
          p.resultadoJulgamento === 'DEFERIDO' &&
          !p.suspensaoDiretoriaArt32?.suspenso &&
          (p.faseAtual === 'ARQUIVADO_DEFERIDO' || p.faseAtual === 'AGUARDANDO_PLENARIA')
      ),
    [allPafs]
  );

  // Filas de PAFs — CONSELHEIRO
  const matchesRelatorUser = (p: ProcessoAdministrativoFiscal) => {
    if (isInternalAdmin) return Boolean(p.conselheiroRelatorNome || p.conselheiroRelatorId);
    const myCpf = (authUser?.documentoLimpo || authUser?.documento || '').replace(/\D/g, '');
    const myInsc = (authUser?.numeroInscricao || '').trim().toUpperCase();
    const myName = (authUser?.nome || '').trim().toUpperCase();
    const matchId = meuMandato?.profissionalId && p.conselheiroRelatorId === meuMandato.profissionalId;
    const matchCpf = myCpf && p.conselheiroRelatorCpf && p.conselheiroRelatorCpf.replace(/\D/g, '') === myCpf;
    const matchInsc = myInsc && p.conselheiroRelatorInscricao && p.conselheiroRelatorInscricao.trim().toUpperCase() === myInsc;
    const matchName = myName && p.conselheiroRelatorNome && p.conselheiroRelatorNome.trim().toUpperCase() === myName;
    return Boolean(matchId || matchCpf || matchInsc || matchName);
  };

  const pafsConselheiroMeus = useMemo(
    () =>
      allPafs.filter(p => {
        if (p.faseAtual !== 'AGUARDANDO_PLENARIA') return false;
        if (!matchesRelatorUser(p)) return false;
        const info = getEtapaCompletionInfo(p, 'ETAPA_VOTO_RELATOR');
        return !info.concluida || Boolean(info.devolvidoParaAlteracao);
      }),
    [allPafs, authUser, isInternalAdmin, meuMandato]
  );

  const pafsConselheiroEmDiligencia = useMemo(
    () =>
      allPafs.filter(p => {
        if (p.faseAtual !== 'EM_DILIGENCIA_SETORIAL') return false;
        return matchesRelatorUser(p);
      }),
    [allPafs, authUser, isInternalAdmin, meuMandato]
  );

  const pafsConselheiroConcluidos = useMemo(
    () =>
      allPafs.filter(p => {
        if (!matchesRelatorUser(p)) return false;
        const info = getEtapaCompletionInfo(p, 'ETAPA_VOTO_RELATOR');
        return info.concluida;
      }),
    [allPafs, authUser, isInternalAdmin, meuMandato]
  );

  const pafsEmPlenarioGeral = useMemo(
    () => allPafs.filter(p => p.faseAtual === 'AGUARDANDO_PLENARIA'),
    [allPafs]
  );

  const openVotoConselheiro = (paf: ProcessoAdministrativoFiscal, forceEdit = false) => {
    setPafVotoAtivoId(paf.id);
    setIsEditingVoto(forceEdit);
    setShowDiligenciaBox(false);
    setShowDevolucaoBox(false);
    setDevolucaoEtapaAlvo('');
    setDevolucaoMotivo('');
    setTipoFolha(paf.modeloD?.tipoFolha || 'DEFESA_ADMINISTRATIVA');
    setBaseArt24(paf.modeloD?.baseArt24Lei3820 ?? true);
    setBaseRes566(paf.modeloD?.baseResCff566 ?? true);
    setBaseRes700(paf.modeloD?.baseResCff700 ?? false);
    setBaseSumula(paf.modeloD?.baseJurisprudenciaSumula ?? false);
    setOutraFundamentacao(paf.modeloD?.outraFundamentacao || '');
    setRelatorioFatos(
      paf.modeloD?.relatorioFatos ||
        `Auto de Infração nº ${paf.numeroAutoInfracao} lavrado em ${paf.dataInfracao} (${paf.naturezaInfracao}). Defesa: ${paf.classificacaoDefesa}.`
    );
    setVotoFundamentacao(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto || '');
    setVotoConclusao(paf.modeloD?.votoConclusao || 'INDEFERIDO');
    setMotivoDeferimento(paf.modeloD?.motivoDeferimento || '');
    setDeclaracaoNaoImpedimento(Boolean(paf.modeloD?.declaracaoNaoImpedimento));
    setModeloDAssinatura(paf.modeloD?.assinaturaDataUrl);
    setDiligenciaMotivo('');
  };

  useEffect(() => {
    const tryOpenPaf = (pafId?: string | null) => {
      if (!pafId) return;
      const found = storageService.getPafs().find(x => x.id === pafId);
      if (!found) return;
      setActiveQueueTab('PENDENTES');
      if (mode === 'DIRETORIA') {
        openDiretoriaAction(found);
      } else {
        openVotoConselheiro(found, false);
      }
    };

    const pendingId = sessionStorage.getItem('sigcon_pending_open_paf');
    if (pendingId) {
      sessionStorage.removeItem('sigcon_pending_open_paf');
      tryOpenPaf(pendingId);
    }

    const handler = (e: Event) => {
      const detail = (e as CustomEvent<{ pafId?: string }>).detail;
      if (detail?.pafId) {
        sessionStorage.removeItem('sigcon_pending_open_paf');
        tryOpenPaf(detail.pafId);
      }
    };
    window.addEventListener('sigcon:open-paf', handler);
    return () => window.removeEventListener('sigcon:open-paf', handler);
  }, [mode, conselheirosAtivos.length]);

  const handleConfirmarCienciaDevolutivaPortal = (
    targetPaf: ProcessoAdministrativoFiscal,
    devolutivaId?: string
  ) => {
    const pendingList = getPendingDevolutivasCienciaPaf(targetPaf);
    const targetItems = devolutivaId
      ? pendingList.filter(d => d.id === devolutivaId)
      : pendingList;
    const allowed = targetItems.some(d =>
      canUserGiveCienciaDevolutiva(targetPaf, d, userAccess, authUser)
    );
    if (!allowed) {
      toastService.error(
        'Competência Restrita',
        'Apenas o responsável destinatário da devolutiva (ou administrador) pode confirmar ciência.'
      );
      return;
    }
    const clone: ProcessoAdministrativoFiscal = {
      ...targetPaf,
      motivosInfracao: [...(targetPaf.motivosInfracao || [])],
      defesaAnexos: [...(targetPaf.defesaAnexos || [])],
      pecasProcessuais: [...(targetPaf.pecasProcessuais || [])],
      movimentacoes: [...(targetPaf.movimentacoes || [])]
    };
    const res = registrarCienciaDevolutivaPAF(clone, {
      devolutivaId,
      usuario: authUser?.nome || (mode === 'DIRETORIA' ? 'Diretoria Executiva' : 'Conselheiro Relator'),
      setorLabel: mode === 'DIRETORIA' ? 'Portal da Diretoria' : 'Portal do Conselheiro'
    });
    if (!res.ok) return;
    storageService.savePaf(clone);
    toastService.success(
      res.count > 1 ? 'Ciências Registradas!' : 'Ciência Registrada!',
      'Devolutiva confirmada com sucesso. Os formulários e botões deste PAF foram liberados.'
    );
  };

  const handleSalvarVotoModeloD = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pafVotoAtivo) return;
    if (hasPendingDevolutivaCiencia(pafVotoAtivo)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva destacada no topo deste painel antes de protocolar o voto.'
      );
      return;
    }
    if (!canEmitirVotoModD) {
      toastService.warning(
        'Recurso Bloqueado',
        'A emissão de Folha de Voto (Modelo D) está bloqueada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }

    const lock = getEtapaLockState(pafVotoAtivo, 'ETAPA_VOTO_RELATOR', userAccess, authUser);
    if (!lock.canActNow && !lock.canEdit) {
      toastService.error(
        'Etapa Bloqueada',
        lock.lockedBySubsequentSector
          ? `Outro setor (${lock.lockedByOtherSectorName}) já deu andamento a este PAF.`
          : 'Você não possui competência para alterar esta etapa.'
      );
      return;
    }

    if (!declaracaoNaoImpedimento) {
      toastService.error('Declaração Obrigatória (Art. 16 RI)', 'Marque a declaração de não impedimento para emitir o Voto.');
      return;
    }
    if (!votoFundamentacao.trim()) {
      toastService.error('Fundamentação Obrigatória', 'Informe a fundamentação do voto do Conselheiro Relator.');
      return;
    }
    if (votoConclusao === 'DEFERIDO' && !motivoDeferimento.trim()) {
      toastService.error('Justificativa Obrigatória', 'Quando o voto for pelo DEFERIMENTO, informe o motivo legal do deferimento.');
      return;
    }
    if (!modeloDAssinatura) {
      toastService.error('Assinatura Obrigatória', 'Capture a assinatura digital do(a) Conselheiro(a) Relator(a) antes de assinar a Folha de Voto.');
      return;
    }

    const isEditMode = lock.concluida && !lock.isReturnedForEdit;
    const numVotoSeq =
      pafVotoAtivo.folhaVotoNumero ||
      `VOTO-${String(council.pafProximoNumeroVoto ?? 1).padStart(4, '0')}/${new Date().getFullYear()}`;
    if (!pafVotoAtivo.folhaVotoNumero) {
      storageService.updateCouncilConfig({ pafProximoNumeroVoto: (council.pafProximoNumeroVoto ?? 1) + 1 });
    }

    const nowStr = new Date().toLocaleString('pt-BR');
    const relatorNome = pafVotoAtivo.conselheiroRelatorNome || authUser?.nome || 'Conselheiro(a) Relator(a)';
    const updated: ProcessoAdministrativoFiscal = {
      ...pafVotoAtivo,
      motivosInfracao: [...(pafVotoAtivo.motivosInfracao || [])],
      defesaAnexos: [...(pafVotoAtivo.defesaAnexos || [])],
      pecasProcessuais: [...(pafVotoAtivo.pecasProcessuais || [])],
      movimentacoes: [...(pafVotoAtivo.movimentacoes || [])],
      folhaVotoNumero: numVotoSeq,
      votoRelatorTexto: votoFundamentacao.trim(),
      passoAtual: isEditMode ? pafVotoAtivo.passoAtual : 7,
      modeloD: {
        tipoFolha,
        numeroVoto: numVotoSeq,
        baseArt24Lei3820: baseArt24,
        baseResCff566: baseRes566,
        baseResCff700: baseRes700,
        baseJurisprudenciaSumula: baseSumula,
        outraFundamentacao: outraFundamentacao.trim() || undefined,
        relatorioFatos: relatorioFatos.trim(),
        votoFundamentacao: votoFundamentacao.trim(),
        votoConclusao,
        motivoDeferimento: votoConclusao === 'DEFERIDO' ? motivoDeferimento.trim() : undefined,
        declaracaoNaoImpedimento: true,
        conselheiroRelatorId: pafVotoAtivo.conselheiroRelatorId || meuMandato?.profissionalId,
        conselheiroRelatorNome: relatorNome,
        conselheiroRelatorInscricao:
          pafVotoAtivo.conselheiroRelatorInscricao || meuMandato?.profissionalInscricao || authUser?.numeroInscricao,
        dataVoto: pafVotoAtivo.modeloD?.dataVoto || toYmd(new Date()),
        assinaturaDataUrl: modeloDAssinatura,
        assinadoPor: relatorNome,
        assinadoEm: nowStr
      }
    };

    adicionarPecaPaginada(updated, {
      codigoAnexo: 'MODELO_D',
      titulo: isEditMode
        ? `Modelo D (Retificado) — Folha de Voto nº ${numVotoSeq}`
        : `Modelo D — Folha de Voto nº ${numVotoSeq}`,
      conteudoResumo: `Relator: ${relatorNome}. Conclusão: ${votoConclusao}. Assinatura digital + Declaração Art. 16 RI.`,
      conteudoCompletoHtml: buildHtmlModeloD(updated, council),
      assinadoPor: relatorNome,
      setorResponsavel: 'Conselheiro Relator / Plenário'
    });

    const mov = registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Portal do Conselheiro (Relatoria)',
      setorDestino: 'Plenário / Secretaria (Pauta de Julgamento)',
      faseNova: isEditMode ? updated.faseAtual : 'AGUARDANDO_PLENARIA',
      situacao: isEditMode
        ? `Voto Modelo D Retificado (${votoConclusao})`
        : `Voto Modelo D Assinado (${votoConclusao})`,
      descricao: isEditMode
        ? `Folha de Voto nº ${numVotoSeq} alterada pelo(a) Relator(a) ${relatorNome} (${votoConclusao}).`
        : `Folha de Voto nº ${numVotoSeq} assinada digitalmente por ${relatorNome} (${votoConclusao}) e encaminhada à Secretaria/Plenário.`,
      usuario: relatorNome,
      etapaId: 'ETAPA_VOTO_RELATOR',
      tipoMovimento: isEditMode ? 'EDICAO' : 'AVANCO'
    });

    markEtapaConcluida(updated, {
      etapaId: 'ETAPA_VOTO_RELATOR',
      usuario: relatorNome,
      setorOrigem: 'Conselheiro Relator',
      encaminhadoParaSetor: 'Secretaria / Plenário (Sessão de Julgamento)',
      encaminhadoParaCompetencia: 'SECRETARIA_PLENARIO',
      faseDestino: isEditMode ? updated.faseAtual : 'AGUARDANDO_PLENARIA',
      movSeq: mov.seq,
      isEditOnly: isEditMode
    });

    if (!isEditMode && updated.etapasStatus?.ETAPA_PLENARIA?.concluida) {
      reopenEtapaStatus(updated, 'ETAPA_PLENARIA', {
        motivo: `Voto do Relator atualizado para Sessão Plenária (${votoConclusao}).`,
        usuario: relatorNome,
        setorOrigem: 'Conselheiro Relator'
      });
    }

    storageService.savePaf(updated);
    setIsEditingVoto(false);
    toastService.success(
      isEditMode ? 'Voto Modelo D Atualizado!' : 'Voto Modelo D Assinado e Encaminhado!',
      `PAF ${updated.numeroProcessoFisc} concluído na relatoria e enviado ao Plenário.`
    );
  };

  const handleSolicitarDiligenciaConselheiro = () => {
    if (!pafVotoAtivo) return;
    if (hasPendingDevolutivaCiencia(pafVotoAtivo)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva pendente antes de solicitar nova diligência.'
      );
      return;
    }
    if (!canSolicitarDiligencia) {
      toastService.warning(
        'Recurso Bloqueado',
        'A solicitação de diligências pelos Conselheiros está bloqueada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }
    const lock = getEtapaLockState(pafVotoAtivo, 'ETAPA_VOTO_RELATOR', userAccess, authUser);
    if (!lock.canActNow && !lock.canEdit) {
      toastService.error('Ação Bloqueada', 'Outro setor já deu andamento ao PAF.');
      return;
    }
    if (!diligenciaMotivo.trim()) {
      toastService.error('Motivo Obrigatório', 'Descreva o objeto da diligência requisitada.');
      return;
    }

    const relatorNome = authUser?.nome || pafVotoAtivo.conselheiroRelatorNome || 'Conselheiro Relator';
    const chosenSetorVal = diligenciaSetor || setoresOrganizacionais[0]?.nome || 'FISCALIZACAO';
    const setorObj = setoresOrganizacionais.find(s => s.nome === chosenSetorVal || s.id === chosenSetorVal);
    const setorDestLabel = setorObj?.nome || getDiligenciaSetorLabel(chosenSetorVal);

    const updated: ProcessoAdministrativoFiscal = {
      ...pafVotoAtivo,
      motivosInfracao: [...(pafVotoAtivo.motivosInfracao || [])],
      defesaAnexos: [...(pafVotoAtivo.defesaAnexos || [])],
      pecasProcessuais: [...(pafVotoAtivo.pecasProcessuais || [])],
      movimentacoes: [...(pafVotoAtivo.movimentacoes || [])]
    };

    const reinc = analisarReincidencia5Anos(
      updated.empresaId,
      updated.empresaCnpj,
      updated.dataInfracao,
      updated.id,
      allPafs,
      lancamentos,
      council
    );

    criarDiligenciaRelatorPAF(updated, {
      setorDestino: setorDestLabel,
      setorDestinoId: setorObj?.id,
      setorDestinoNome: setorDestLabel,
      questionamento: diligenciaMotivo.trim(),
      solicitadoPor: relatorNome,
      solicitadoPorId: updated.conselheiroRelatorId || meuMandato?.profissionalId || authUser?.id,
      modeloBHtml: buildHtmlModeloB(updated, council, reinc)
    });

    storageService.savePaf(updated);
    setShowDiligenciaBox(false);
    setDiligenciaMotivo('');
    toastService.info(
      'Diligência Digital Enviada!',
      `PAF encaminhado ao setor ${setorDestLabel}. Retornará automaticamente para você após a resposta.`
    );
    setPafVotoAtivoId(null);
  };

  const openDiretoriaAction = (
    paf: ProcessoAdministrativoFiscal,
    editTarget: 'ETAPA_AD_REFERENDUM' | 'ETAPA_DIRETORIA_RELATOR' | null = null
  ) => {
    const dirInfo = getEtapaCompletionInfo(paf, 'ETAPA_DIRETORIA_RELATOR');
    const returnedFromDiligencia =
      paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA' &&
      !editTarget &&
      (paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
        Boolean(dirInfo.devolvidoParaAlteracao) ||
        Boolean(paf.modeloC?.respostaDiligenciaFiscalizacao));

    setPafDiretoriaAtivoId(paf.id);
    setIsEditingDiretoria(Boolean(editTarget));
    setDiretoriaEditTargetEtapa(editTarget);
    setShowDevolucaoBox(false);
    setDevolucaoEtapaAlvo('');
    setDevolucaoMotivo('');
    setSelectedConselheiroId(paf.conselheiroRelatorId || conselheirosAtivos[0]?.profissionalId || '');
    setDiretoriaDecisaoC(
      returnedFromDiligencia
        ? 'DESIGNAR_RELATOR'
        : (paf.modeloC?.diretoriaDecisao || 'DESIGNAR_RELATOR')
    );
    setDespachoDiretoriaTexto(
      returnedFromDiligencia ? '' : (paf.modeloC?.despachoDiretoriaTexto || '')
    );
    setModeloCAssinatura(
      returnedFromDiligencia ? undefined : paf.modeloC?.assinaturaDataUrl
    );
    setAdRefValorMulta(String(paf.modeloA?.valorMultaMinimo ?? paf.valorMulta ?? council.pafValorMulta1 ?? 880));
    setAdRefObservacoes(paf.modeloA?.observacoes || '');
    setAdRefAssinatura(paf.modeloA?.assinaturaDataUrl);
    setSuspensaoMotivo('');
    setArt32Assinatura(paf.suspensaoDiretoriaArt32?.assinaturaDataUrl);
  };

  const handleExecutarAdReferendum = () => {
    if (!pafDiretoriaAtivo) return;
    if (hasPendingDevolutivaCiencia(pafDiretoriaAtivo)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva destacada antes de registrar o despacho Ad Referendum.'
      );
      return;
    }
    if (!canDespacharModA) {
      toastService.warning(
        'Recurso Bloqueado',
        'O despacho Ad Referendum (Modelo A) está bloqueado pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }
    const lock = getEtapaLockState(pafDiretoriaAtivo, 'ETAPA_AD_REFERENDUM', userAccess, authUser);
    if (!lock.canActNow && !lock.canEdit) {
      toastService.error(
        'Etapa Bloqueada',
        lock.lockedBySubsequentSector
          ? `Outro setor (${lock.lockedByOtherSectorName}) já deu andamento ao PAF.`
          : 'Sem permissão para alterar o Ad Referendum.'
      );
      return;
    }
    if (!adRefAssinatura) {
      toastService.error('Assinatura Obrigatória', 'Capture a assinatura digital do(a) Diretor(a)/Presidente antes de emitir o Modelo A.');
      return;
    }

    const isEditMode = lock.concluida && !lock.isReturnedForEdit;
    const diretorNome = authUser?.nome || diretoriaDocs.presidente || 'Presidência';
    const nowStr = new Date().toLocaleString('pt-BR');
    const valorNum = Number(adRefValorMulta) || Number(pafDiretoriaAtivo.valorMulta || council.pafValorMulta1 || 880);
    const sitTipo: 'SEM_DEFESA' | 'DEFESA_INTEMPESTIVA' =
      pafDiretoriaAtivo.classificacaoDefesa === 'INTEMPESTIVA' ? 'DEFESA_INTEMPESTIVA' : 'SEM_DEFESA';
    const prazoMulta15d =
      pafDiretoriaAtivo.prazoNotificacaoMultaLimite ||
      proximoDiaUtilYmd(addDaysYmd(toYmd(new Date()), Number(council.pafPrazoNotificacaoMultaDias ?? 15)));

    const updated: ProcessoAdministrativoFiscal = {
      ...pafDiretoriaAtivo,
      motivosInfracao: [...(pafDiretoriaAtivo.motivosInfracao || [])],
      defesaAnexos: [...(pafDiretoriaAtivo.defesaAnexos || [])],
      pecasProcessuais: [...(pafDiretoriaAtivo.pecasProcessuais || [])],
      movimentacoes: [...(pafDiretoriaAtivo.movimentacoes || [])],
      tipoDecisao: 'AD_REFERENDUM',
      resultadoJulgamento: 'INDEFERIDO',
      justificativaDefesa: pafDiretoriaAtivo.classificacaoDefesa === 'INTEMPESTIVA' ? 'INTEMPESTIVA' : 'SEM JUSTIFICATIVA',
      dataRetornoFiscalizacao: pafDiretoriaAtivo.dataRetornoFiscalizacao || new Date().toLocaleDateString('pt-BR'),
      prazoNotificacaoMultaLimite: prazoMulta15d,
      valorMulta: valorNum,
      passoAtual: isEditMode ? pafDiretoriaAtivo.passoAtual : 8,
      modeloA: {
        ...(pafDiretoriaAtivo.modeloA || {}),
        situacaoTipo: sitTipo,
        valorMultaMinimo: valorNum,
        valorMultaMultiplicador: pafDiretoriaAtivo.grauMulta || 1,
        presidenteNome: diretorNome,
        dataAdReferendum: pafDiretoriaAtivo.modeloA?.dataAdReferendum || toYmd(new Date()),
        cienciaPlenarioPendente: pafDiretoriaAtivo.modeloA?.cienciaPlenarioPendente ?? true,
        despachoFinalDestino: 'NOTIFICACAO_MULTA',
        observacoes: adRefObservacoes.trim() || undefined,
        emitidoPor: pafDiretoriaAtivo.modeloA?.emitidoPor || diretorNome,
        emitidoEm: pafDiretoriaAtivo.modeloA?.emitidoEm || nowStr,
        assinaturaDataUrl: adRefAssinatura,
        assinadoPor: diretorNome,
        assinadoEm: nowStr
      }
    };

    adicionarPecaPaginada(updated, {
      codigoAnexo: 'MODELO_A',
      titulo: isEditMode
        ? `Modelo A (Retificado) — Despacho Ad Referendum`
        : `Modelo A — Despacho Ad Referendum (${sitTipo === 'SEM_DEFESA' ? 'Sem Defesa' : 'Defesa Intempestiva'})`,
      conteudoResumo: `Multa aplicada Ad Referendum no valor de R$ ${valorNum.toFixed(2)} com assinatura digital. Fiscalização liberada para Notificação de Multa (15d); Simples Ciência pendente na próxima Ata do Plenário.`,
      conteudoCompletoHtml: buildHtmlModeloA(updated, council, diretoriaDocs),
      assinadoPor: diretorNome,
      setorResponsavel: 'Diretoria / Presidência'
    });

    const mov = registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Portal da Diretoria',
      setorDestino: 'Setor de Fiscalização (Notificação de Multa 15d) + Simples Ciência Plenário',
      faseNova: isEditMode ? updated.faseAtual : 'AGUARDANDO_NOTIFICACAO_MULTA',
      situacao: isEditMode ? 'Ad Referendum Retificado (Modelo A)' : 'Ad Referendum (Modelo A) — Emitir Multa',
      descricao: isEditMode
        ? `Despacho Ad Referendum (Modelo A) atualizado por ${diretorNome} (R$ ${valorNum.toFixed(2)}).`
        : `Decisão Ad Referendum assinada digitalmente por ${diretorNome} (R$ ${valorNum.toFixed(2)}). Fiscalização liberada imediatamente para Notificação de Multa (15d até ${ymdToBr(prazoMulta15d)}); registro de Simples Ciência pendente em Ata do Plenário.`,
      usuario: diretorNome,
      etapaId: 'ETAPA_AD_REFERENDUM',
      tipoMovimento: isEditMode ? 'EDICAO' : 'AVANCO'
    });

    markEtapaConcluida(updated, {
      etapaId: 'ETAPA_AD_REFERENDUM',
      usuario: diretorNome,
      setorOrigem: 'Diretoria Executiva',
      encaminhadoParaSetor: 'Setor de Fiscalização (Notificação de Multa 15d) + Simples Ciência Plenário',
      encaminhadoParaCompetencia: 'FISCALIZACAO',
      faseDestino: isEditMode ? updated.faseAtual : 'AGUARDANDO_NOTIFICACAO_MULTA',
      movSeq: mov.seq,
      isEditOnly: isEditMode
    });

    storageService.savePaf(updated);
    setIsEditingDiretoria(false);
    setDiretoriaEditTargetEtapa(null);
    toastService.success(
      isEditMode ? 'Modelo A Atualizado!' : 'Modelo A Assinado! Fiscalização Liberada!',
      'Multa liberada para notificação (15d) e enviada ao Plenário apenas para Simples Ciência em Ata.'
    );
  };

  const handleExecutarModeloCDiretoria = () => {
    if (!pafDiretoriaAtivo) return;
    if (hasPendingDevolutivaCiencia(pafDiretoriaAtivo)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva destacada antes de emitir o despacho Modelo C.'
      );
      return;
    }
    if (!canDespacharModC) {
      toastService.warning(
        'Recurso Bloqueado',
        'A designação de Relator / despacho da Diretoria (Modelo C) está bloqueada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }
    const lock = getEtapaLockState(pafDiretoriaAtivo, 'ETAPA_DIRETORIA_RELATOR', userAccess, authUser);
    if (!lock.canActNow && !lock.canEdit) {
      toastService.error(
        'Etapa Bloqueada',
        lock.lockedBySubsequentSector
          ? `Outro setor (${lock.lockedByOtherSectorName}) já deu andamento ao PAF.`
          : 'Sem permissão para alterar este despacho.'
      );
      return;
    }

    const diretorNome = authUser?.nome || diretoriaDocs.presidente || 'Diretoria Executiva';
    const conselheiro = conselheirosAtivos.find(c => c.profissionalId === selectedConselheiroId);

    if (diretoriaDecisaoC === 'DESIGNAR_RELATOR' && !conselheiro) {
      toastService.error('Conselheiro Obrigatório', 'Selecione um Conselheiro vigente na lista.');
      return;
    }
    if (diretoriaDecisaoC === 'BAIXAR_DILIGENCIA' && !despachoDiretoriaTexto.trim()) {
      toastService.error('Despacho Obrigatório', 'Informe o motivo/questionamento da diligência para a Fiscalização.');
      return;
    }
    if (!modeloCAssinatura) {
      toastService.error('Assinatura Obrigatória', 'Capture a assinatura digital da Diretoria antes de emitir o Modelo C.');
      return;
    }

    const isEditMode = lock.concluida && !lock.isReturnedForEdit;
    const nowStr = new Date().toLocaleString('pt-BR');
    const novaFase =
      diretoriaDecisaoC === 'BAIXAR_DILIGENCIA' ? 'AGUARDANDO_INSTRUCAO' : 'AGUARDANDO_PLENARIA';
    const novoPasso = diretoriaDecisaoC === 'BAIXAR_DILIGENCIA' ? 3 : 6;
    const setorDestino =
      diretoriaDecisaoC === 'BAIXAR_DILIGENCIA'
        ? 'Departamento de Fiscalização (Diligência)'
        : diretoriaDecisaoC === 'REMESSA_PLENARIO'
        ? 'Plenário / Secretaria (Pauta Direta)'
        : `Conselheiro Relator (${conselheiro?.profissionalNome || 'Plenário'})`;

    const diligTextTrimmed = despachoDiretoriaTexto.trim();
    const updated: ProcessoAdministrativoFiscal = {
      ...pafDiretoriaAtivo,
      motivosInfracao: [...(pafDiretoriaAtivo.motivosInfracao || [])],
      defesaAnexos: [...(pafDiretoriaAtivo.defesaAnexos || [])],
      pecasProcessuais: [...(pafDiretoriaAtivo.pecasProcessuais || [])],
      movimentacoes: [...(pafDiretoriaAtivo.movimentacoes || [])],
      conselheiroRelatorId: conselheiro?.profissionalId || pafDiretoriaAtivo.conselheiroRelatorId,
      conselheiroRelatorCpf: conselheiro?.profissionalCpf || pafDiretoriaAtivo.conselheiroRelatorCpf,
      conselheiroRelatorInscricao: conselheiro?.profissionalInscricao || pafDiretoriaAtivo.conselheiroRelatorInscricao,
      conselheiroRelatorNome: conselheiro?.profissionalNome || pafDiretoriaAtivo.conselheiroRelatorNome,
      conselheiroRelatorDataDesignacao: pafDiretoriaAtivo.conselheiroRelatorDataDesignacao || toYmd(new Date()),
      diligenciasDeterminadas:
        diretoriaDecisaoC === 'BAIXAR_DILIGENCIA'
          ? (diligTextTrimmed || 'Diligência determinada pela Diretoria Executiva.')
          : undefined,
      passoAtual: isEditMode ? pafDiretoriaAtivo.passoAtual : novoPasso,
      modeloC: {
        ...(pafDiretoriaAtivo.modeloC || {}),
        diretoriaDecisao: diretoriaDecisaoC,
        motivoEnvio: diretoriaDecisaoC === 'BAIXAR_DILIGENCIA' ? 'DILIGENCIA' : 'DESIGNACAO_RELATOR',
        conselheiroRelatorId: conselheiro?.profissionalId,
        conselheiroRelatorNome: conselheiro?.profissionalNome,
        diretorAssinanteNome: diretorNome,
        diretorAssinanteCargo: meuMandato?.cargoDiretoria || 'Diretoria Executiva',
        dataDespachoDiretoria: toYmd(new Date()),
        despachoDiretoriaTexto: diligTextTrimmed || undefined,
        assinaturaDataUrl: modeloCAssinatura,
        assinadoPor: diretorNome,
        assinadoEm: nowStr
      }
    };

    adicionarPecaPaginada(updated, {
      codigoAnexo: 'MODELO_C',
      titulo: isEditMode ? 'Modelo C (Retificado) — Despacho da Diretoria' : 'Modelo C — Despacho da Diretoria',
      conteudoResumo:
        diretoriaDecisaoC === 'DESIGNAR_RELATOR'
          ? `Designado(a) Conselheiro(a) Relator(a): ${conselheiro?.profissionalNome} (Assinado digitalmente)`
          : diretoriaDecisaoC === 'BAIXAR_DILIGENCIA'
          ? `Processo baixado em diligência à Fiscalização: ${diligTextTrimmed}`
          : `Encaminhado ao Plenário.`,
      conteudoCompletoHtml: buildHtmlModeloC(updated, council, diretoriaDocs),
      assinadoPor: diretorNome,
      setorResponsavel: 'Diretoria Executiva'
    });

    const mov = registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Portal da Diretoria',
      setorDestino,
      faseNova: isEditMode ? updated.faseAtual : novaFase,
      situacao: isEditMode
        ? 'Despacho Diretoria Retificado (Modelo C)'
        : diretoriaDecisaoC === 'DESIGNAR_RELATOR'
        ? `Relator: ${conselheiro?.profissionalNome}`
        : diretoriaDecisaoC === 'BAIXAR_DILIGENCIA'
        ? 'BAIXADO EM DILIGÊNCIA (MODELO C)'
        : 'REMESSA AO PLENÁRIO (MODELO C)',
      descricao: isEditMode
        ? `Modelo C alterado por ${diretorNome} (${setorDestino}).`
        : diretoriaDecisaoC === 'DESIGNAR_RELATOR'
        ? `Modelo C assinado por ${diretorNome}: ${conselheiro?.profissionalNome} designado(a) como Relator(a). Etapa da Diretoria concluída.`
        : `Modelo C assinado por ${diretorNome}: ${diligTextTrimmed || 'Diligência determinada pela Diretoria.'}`,
      usuario: diretorNome,
      etapaId: 'ETAPA_DIRETORIA_RELATOR',
      tipoMovimento: isEditMode ? 'EDICAO' : 'AVANCO'
    });

    markEtapaConcluida(updated, {
      etapaId: 'ETAPA_DIRETORIA_RELATOR',
      usuario: diretorNome,
      setorOrigem: 'Diretoria Executiva',
      encaminhadoParaSetor: setorDestino,
      encaminhadoParaCompetencia:
        diretoriaDecisaoC === 'BAIXAR_DILIGENCIA'
          ? 'FISCALIZACAO'
          : diretoriaDecisaoC === 'REMESSA_PLENARIO'
          ? 'SECRETARIA_PLENARIO'
          : 'CONSELHEIRO',
      faseDestino: isEditMode ? updated.faseAtual : novaFase,
      movSeq: mov.seq,
      isEditOnly: isEditMode
    });

    if (!isEditMode) {
      if (diretoriaDecisaoC === 'BAIXAR_DILIGENCIA') {
        // Reabre explicitamente ETAPA_INSTRUCAO para que a Fiscalização possa responder à diligência
        reopenEtapaStatus(updated, 'ETAPA_INSTRUCAO', {
          motivo: diligTextTrimmed || 'Diligência determinada pela Diretoria Executiva.',
          usuario: diretorNome,
          setorOrigem: 'Diretoria Executiva'
        });
      } else {
        if (updated.etapasStatus?.ETAPA_VOTO_RELATOR?.concluida) {
          reopenEtapaStatus(updated, 'ETAPA_VOTO_RELATOR', {
            motivo: `Novo despacho da Diretoria (${setorDestino})`,
            usuario: diretorNome,
            setorOrigem: 'Diretoria Executiva'
          });
        }
        if (updated.etapasStatus?.ETAPA_PLENARIA?.concluida) {
          reopenEtapaStatus(updated, 'ETAPA_PLENARIA', {
            motivo: `Novo despacho da Diretoria (${setorDestino})`,
            usuario: diretorNome,
            setorOrigem: 'Diretoria Executiva'
          });
        }
      }
    }

    storageService.savePaf(updated);
    setIsEditingDiretoria(false);
    setDiretoriaEditTargetEtapa(null);
    toastService.success(
      isEditMode ? 'Modelo C Atualizado!' : 'Despacho Modelo C Assinado & Encaminhado!',
      `Etapa da Diretoria concluída e enviada para: ${setorDestino}.`
    );
  };

  const handleSuspenderArt32 = () => {
    if (!pafDiretoriaAtivo) return;
    if (hasPendingDevolutivaCiencia(pafDiretoriaAtivo)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva destacada antes de aplicar suspensão regimental.'
      );
      return;
    }
    if (!canSuspenderArt32) {
      toastService.warning(
        'Recurso Bloqueado',
        'A suspensão regimental Art. 32, XXX está bloqueada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }
    if (!suspensaoMotivo.trim()) {
      toastService.error('Motivo Obrigatório', 'Informe a fundamentação para suspensão com base no Art. 32, XXX do RI.');
      return;
    }
    if (!art32Assinatura) {
      toastService.error('Assinatura Obrigatória', 'Capture a assinatura digital para registrar a suspensão Art. 32, XXX.');
      return;
    }
    const diretorNome = authUser?.nome || diretoriaDocs.presidente || 'Diretoria';
    const nowStr = new Date().toLocaleString('pt-BR');
    const updated: ProcessoAdministrativoFiscal = {
      ...pafDiretoriaAtivo,
      motivosInfracao: [...(pafDiretoriaAtivo.motivosInfracao || [])],
      defesaAnexos: [...(pafDiretoriaAtivo.defesaAnexos || [])],
      pecasProcessuais: [...(pafDiretoriaAtivo.pecasProcessuais || [])],
      movimentacoes: [...(pafDiretoriaAtivo.movimentacoes || [])],
      statusGeral: 'EM TRÂMITE',
      passoAtual: 7,
      suspensaoDiretoriaArt32: {
        suspenso: true,
        motivo: suspensaoMotivo.trim(),
        dataSuspensao: toYmd(new Date()),
        autoridade: diretorNome,
        assinaturaDataUrl: art32Assinatura,
        assinadoPor: diretorNome,
        assinadoEm: nowStr
      },
      modeloE: pafDiretoriaAtivo.modeloE
        ? { ...pafDiretoriaAtivo.modeloE, suspensoDiretoriaArt32: true, suspensaoMotivo: suspensaoMotivo.trim() }
        : undefined
    };

    registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Portal da Diretoria',
      setorDestino: 'Plenário (Reexame Art. 32, XXX RI)',
      faseNova: 'AGUARDANDO_PLENARIA',
      situacao: 'Suspenso Art. 32, XXX RI',
      descricao: `Decisão Plenária suspensa pela Diretoria (Art. 32, XXX RI) por ${diretorNome}: ${suspensaoMotivo.trim()}`,
      usuario: diretorNome,
      etapaId: 'ETAPA_AD_REFERENDUM',
      tipoMovimento: 'AVANCO'
    });

    storageService.savePaf(updated);
    toastService.info('Suspensão Art. 32 Aplicada', 'PAF retornado ao Plenário para reexame.');
    setPafDiretoriaAtivoId(null);
  };

  const handleDevolverParaAlteracao = (targetPaf: ProcessoAdministrativoFiscal) => {
    if (hasPendingDevolutivaCiencia(targetPaf)) {
      toastService.warning(
        'Ciência Obrigatória na Devolutiva',
        'Confirme primeiro a ciência na devolutiva destacada antes de devolver o processo.'
      );
      return;
    }
    const canDevNow = mode === 'DIRETORIA' ? canDevolverDiretoria : canDevolverConselheiro;
    if (!canDevNow) {
      toastService.warning(
        'Recurso Bloqueado',
        'A devolução de etapa para setor anterior está bloqueada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores.'
      );
      return;
    }
    if (!devolucaoEtapaAlvo) {
      toastService.error('Etapa Obrigatória', 'Selecione qual etapa anterior precisa de alteração.');
      return;
    }
    const clone: ProcessoAdministrativoFiscal = {
      ...targetPaf,
      motivosInfracao: [...(targetPaf.motivosInfracao || [])],
      defesaAnexos: [...(targetPaf.defesaAnexos || [])],
      pecasProcessuais: [...(targetPaf.pecasProcessuais || [])],
      movimentacoes: [...(targetPaf.movimentacoes || [])]
    };
    const res = executarDevolucaoParaAlteracao(clone, {
      etapaAlvo: devolucaoEtapaAlvo as PafEtapaId,
      motivo: devolucaoMotivo,
      usuario: authUser?.nome || (mode === 'DIRETORIA' ? 'Diretoria' : 'Conselheiro Relator'),
      setorAtualLabel: mode === 'DIRETORIA' ? 'Diretoria Executiva' : 'Conselheiro Relator'
    });
    if (!res.ok) {
      toastService.error('Devolução não realizada', res.error || 'Verifique os campos.');
      return;
    }
    storageService.savePaf(clone);
    toastService.warning(
      'PAF Devolvido para Alteração',
      `O processo retornou para "${PAF_ETAPAS_MAP[devolucaoEtapaAlvo as PafEtapaId]?.titulo}".`
    );
    setShowDevolucaoBox(false);
    setDevolucaoMotivo('');
    setDevolucaoEtapaAlvo('');
    setPafDiretoriaAtivoId(null);
    setPafVotoAtivoId(null);
  };

  const queueList = useMemo(() => {
    const raw =
      mode === 'DIRETORIA'
        ? activeQueueTab === 'CONCLUIDOS'
          ? pafsDiretoriaConcluidos
          : activeQueueTab === 'SUSPENSAO_ART32'
          ? pafsElegiveisSuspensaoArt32
          : pafsDiretoriaPendentes
        : activeQueueTab === 'EM_DILIGENCIA'
        ? pafsConselheiroEmDiligencia
        : activeQueueTab === 'CONCLUIDOS'
        ? pafsConselheiroConcluidos
        : activeQueueTab === 'TODOS_PLENARIO'
        ? pafsEmPlenarioGeral
        : pafsConselheiroMeus;

    return [...raw].sort(
      (a, b) => Number(hasPendingDevolutivaCiencia(b)) - Number(hasPendingDevolutivaCiencia(a))
    );
  }, [
    mode,
    activeQueueTab,
    pafsDiretoriaPendentes,
    pafsDiretoriaConcluidos,
    pafsElegiveisSuspensaoArt32,
    pafsConselheiroMeus,
    pafsConselheiroEmDiligencia,
    pafsConselheiroConcluidos,
    pafsEmPlenarioGeral
  ]);

  const queuePendingDevolutivas = useMemo(
    () => queueList.filter(p => hasPendingDevolutivaCiencia(p)),
    [queueList]
  );

  const renderDevolutivaCienciaBannerPortal = (targetPaf: ProcessoAdministrativoFiscal) => {
    const pendingItems = getPendingDevolutivasCienciaPaf(targetPaf);
    const ackItems = (targetPaf.devolutivasCiencia || []).filter(d => !d.pendenteCiencia);

    if (pendingItems.length === 0) {
      if (ackItems.length === 0) return null;
      return (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-[11px] text-emerald-950 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>Devolutiva ciente:</strong> {ackItems[0].titulo} — confirmada por{' '}
            <strong>{ackItems[0].cientePor || 'Responsável'}</strong> em {ackItems[0].cienteEm || '---'}.
          </span>
        </div>
      );
    }

    const canAll = pendingItems.some(d =>
      canUserGiveCienciaDevolutiva(targetPaf, d, userAccess, authUser)
    );

    return (
      <div className="rounded-2xl border-2 border-violet-500 bg-linear-to-br from-violet-50 via-fuchsia-50/75 to-white p-4 shadow-md space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-violet-200 pb-2.5">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4 animate-bounce" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-violet-950">
                  Devolutiva / Retorno Aguardando Ciência Obrigatória
                </span>
                <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-extrabold uppercase">
                  {pendingItems.length === 1 ? '1 pendente' : `${pendingItems.length} pendentes`}
                </span>
              </div>
              <p className="text-[11px] text-violet-900 mt-0.5">
                Leia o retorno abaixo e clique em <strong>Dar Ciência na Devolutiva</strong> para liberar as ações deste PAF.
              </p>
            </div>
          </div>

          {pendingItems.length > 1 && canAll && (
            <button
              type="button"
              onClick={() => handleConfirmarCienciaDevolutivaPortal(targetPaf)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-violet-700 hover:bg-violet-800 text-white rounded-xl text-xs font-extrabold shadow-xs shrink-0 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Dar Ciência em Todas ({pendingItems.length})
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {pendingItems.map(dev => {
            const tipoLabel =
              dev.tipo === 'DILIGENCIA_RELATOR'
                ? 'Retorno de Diligência do Relator'
                : dev.tipo === 'DILIGENCIA_DIRETORIA'
                ? 'Retorno de Diligência da Diretoria'
                : 'Retorno de PAF Devolvido';
            const canThis = canUserGiveCienciaDevolutiva(targetPaf, dev, userAccess, authUser);
            return (
              <div key={dev.id} className="bg-white rounded-xl border border-violet-200 p-3 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-violet-100 text-violet-900 border border-violet-200 text-[10px] font-extrabold uppercase">
                      {tipoLabel}
                    </span>
                    <span className="font-bold text-slate-900">{dev.titulo}</span>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {dev.respondidoPor} · {dev.respondidoEm}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                  <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold">
                    Origem: {dev.setorOrigem}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-violet-500" />
                  <span className="px-2 py-0.5 rounded bg-violet-50 border border-violet-200 font-bold text-violet-900">
                    Destino: {dev.setorDestino}
                  </span>
                </div>

                {dev.solicitacaoOriginal && (
                  <div className="rounded-lg bg-amber-50/80 border border-amber-200 px-3 py-1.5 text-[11px] text-amber-950">
                    <strong>Solicitação original:</strong> {dev.solicitacaoOriginal}
                  </div>
                )}

                <div className="rounded-lg bg-violet-50/75 border border-violet-200 px-3 py-2 text-xs text-slate-900">
                  <div className="text-[10px] font-extrabold uppercase text-violet-800 mb-0.5">
                    Resposta / Alteração Realizada:
                  </div>
                  <p className="whitespace-pre-wrap font-medium leading-relaxed">{dev.respostaTexto}</p>
                </div>

                <div className="flex justify-end">
                  {canThis ? (
                    <button
                      type="button"
                      onClick={() => handleConfirmarCienciaDevolutivaPortal(targetPaf, dev.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-extrabold shadow-xs cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Dar Ciência na Devolutiva
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                      Aguardando ciência de: {dev.setorDestino}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  // Helper para renderizar o banner de conclusão + trava da Diretoria
  const renderDiretoriaCompletionOrForm = (paf: ProcessoAdministrativoFiscal) => {
    // Determina qual etapa da Diretoria estamos analisando
    const etapaId: 'ETAPA_AD_REFERENDUM' | 'ETAPA_DIRETORIA_RELATOR' | null = diretoriaEditTargetEtapa
      ? diretoriaEditTargetEtapa
      : paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM'
      ? 'ETAPA_AD_REFERENDUM'
      : paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA'
      ? 'ETAPA_DIRETORIA_RELATOR'
      : getEtapaCompletionInfo(paf, 'ETAPA_DIRETORIA_RELATOR').concluida
      ? 'ETAPA_DIRETORIA_RELATOR'
      : getEtapaCompletionInfo(paf, 'ETAPA_AD_REFERENDUM').concluida
      ? 'ETAPA_AD_REFERENDUM'
      : null;

    if (!etapaId) {
      return (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700">
          Este PAF encontra-se atualmente na fase <strong>{FASES_PAF_META[paf.faseAtual]?.label}</strong> ({FASES_PAF_META[paf.faseAtual]?.setorResponsavel}) e não possui despacho pendente da Diretoria.
        </div>
      );
    }

    const lock = getEtapaLockState(paf, etapaId, userAccess, authUser);
    const devOptions = getEtapasAnterioresDevolviveis(paf);

    // Se etapa já concluída e NÃO estamos em modo edição (ou já devolvida para alteração)
    if (lock.concluida && !lock.isReturnedForEdit && !isEditingDiretoria) {
      return (
        <div className="space-y-3">
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-extrabold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  Etapa da Diretoria Concluída ({etapaId === 'ETAPA_AD_REFERENDUM' ? 'Modelo A — Ad Referendum' : 'Modelo C — Despacho/Relator'})
                </span>
              </div>
              {etapaId === 'ETAPA_AD_REFERENDUM' ? (
                <button
                  type="button"
                  onClick={() => printModeloAPaf(paf, council, diretoriaDocs)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-emerald-300 text-emerald-900 rounded-lg font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir Modelo A
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => printModeloCPaf(paf, council, diretoriaDocs)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-emerald-300 text-emerald-900 rounded-lg font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimir Modelo C
                </button>
              )}
            </div>
            <p className="text-emerald-900">
              Concluída por <strong>{lock.completionInfo.concluidaPor || 'Diretoria'}</strong>
              {lock.completionInfo.concluidaEm ? ` em ${lock.completionInfo.concluidaEm}` : ''} →{' '}
              <strong>Encaminhada para: {lock.completionInfo.encaminhadoParaSetor || 'Próximo Setor'}</strong>.
            </p>
            {lock.completionInfo.editadoEm && (
              <p className="text-[11px] text-emerald-800">
                Última edição por {lock.completionInfo.editadoPor} em {lock.completionInfo.editadoEm}.
              </p>
            )}
            <div className="pt-1 flex flex-wrap items-center gap-2">
              {lock.canEdit ? (
                <button
                  type="button"
                  onClick={() => openDiretoriaAction(paf, etapaId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar Despacho da Diretoria
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg font-bold">
                  <Lock className="w-3.5 h-3.5 text-rose-600" />
                  Edição bloqueada — Outro setor ({lock.lockedByOtherSectorName || FASES_PAF_META[paf.faseAtual]?.setorResponsavel}) já deu andamento ao PAF.
                </span>
              )}
            </div>
          </div>
        </div>
      );
    }

    // Se etapa está devolvida, reaberta após diligência ou editável agora
    const isRetornoPosDiligencia =
      etapaId === 'ETAPA_DIRETORIA_RELATOR' &&
      (paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
        Boolean(paf.modeloC?.respostaDiligenciaFiscalizacao));
    return (
      <div className="space-y-4">
        {lock.isReturnedForEdit && (
          <div className={`p-3.5 border rounded-xl text-xs space-y-1 ${isRetornoPosDiligencia ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-amber-50 border-amber-300 text-amber-950'}`}>
            <div className="font-bold flex items-center gap-1.5">
              <CheckCircle2 className={`w-4 h-4 shrink-0 ${isRetornoPosDiligencia ? 'text-emerald-600' : 'text-amber-600'}`} />
              <span>
                {isRetornoPosDiligencia
                  ? 'Retorno da Fiscalização após Diligência — Pronto para Novo Despacho / Designação de Relator'
                  : 'Devolvido para Alteração'}
              </span>
            </div>
            {(paf.diligenciasDeterminadas || paf.modeloC?.despachoDiretoriaTexto) && isRetornoPosDiligencia && (
              <p className="text-[11px] opacity-90">
                <strong>Diligência solicitada anteriormente:</strong>{' '}
                {paf.diligenciasDeterminadas || paf.modeloC?.despachoDiretoriaTexto}
              </p>
            )}
            <p className="text-[11px]">
              <strong>{isRetornoPosDiligencia ? 'Resposta / Encaminhamento' : 'Motivo'}:</strong>{' '}
              {paf.modeloC?.respostaDiligenciaFiscalizacao ||
                lock.completionInfo.devolucaoMotivo ||
                paf.modeloC?.resumoFiscalizacao ||
                'Reencaminhado para nova decisão da Diretoria.'}
              {(paf.modeloC?.respondidoDiligenciaPor || lock.completionInfo.devolvidoPor) && (
                <span className="opacity-75">
                  {' '}
                  · por {paf.modeloC?.respondidoDiligenciaPor || lock.completionInfo.devolvidoPor}
                  {(paf.modeloC?.respondidoDiligenciaEm || lock.completionInfo.devolvidoEm)
                    ? ` (${paf.modeloC?.respondidoDiligenciaEm || lock.completionInfo.devolvidoEm})`
                    : ''}
                </span>
              )}
            </p>
          </div>
        )}

        {/* Devolução para setor anterior (somente enquanto a etapa atual ainda pertence à Diretoria e habilitada globalmente) */}
        {canDevolverDiretoria && (paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM' || paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA') && devOptions.length > 0 && (
          <div className={`bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2 ${hasPendingDevolutivaCiencia(paf) ? 'opacity-60 pointer-events-none' : ''}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-700">Encontrou inconsistência na instrução ou parecer anterior?</span>
              <button
                type="button"
                disabled={hasPendingDevolutivaCiencia(paf)}
                onClick={() => setShowDevolucaoBox(v => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {showDevolucaoBox ? 'Cancelar Devolução' : 'Devolver ao Setor Anterior para Alteração'}
              </button>
            </div>
            {showDevolucaoBox && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                <select
                  value={devolucaoEtapaAlvo}
                  onChange={e => setDevolucaoEtapaAlvo(e.target.value as any)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                >
                  <option value="">-- Etapa/Setor destino --</option>
                  {devOptions.map(op => (
                    <option key={op.id} value={op.id}>
                      {op.titulo} ({op.setorResponsavelLabel})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={devolucaoMotivo}
                  onChange={e => setDevolucaoMotivo(e.target.value)}
                  placeholder="Motivo/justificativa obrigatória da devolução..."
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                />
                <button
                  type="button"
                  onClick={() => handleDevolverParaAlteracao(paf)}
                  className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Confirmar Devolução
                </button>
              </div>
            )}
          </div>
        )}

        {etapaId === 'ETAPA_AD_REFERENDUM' && (!canDespacharModA ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              <strong>Modelo A (Ad Referendum) bloqueado globalmente:</strong> O Administrador restringiu este recurso para Diretores em <strong>Painel do Administrador &gt; Configuração &gt; Inscrito &gt; Conselheiros e Diretores</strong>.
            </span>
          </div>
        ) : (
          <fieldset disabled={hasPendingDevolutivaCiencia(paf)} className={`space-y-3 text-xs ${hasPendingDevolutivaCiencia(paf) ? 'opacity-60' : ''}`}>
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-900">
              <strong>Modelo A — Homologação Ad Referendum (Art. 7º, §1º Res. CFF 566/2012):</strong> Autos sem defesa ou com defesa intempestiva encaminhados pela Fiscalização.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Valor da Multa (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  value={adRefValorMulta}
                  onChange={e => setAdRefValorMulta(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Observações do Despacho</label>
                <input
                  type="text"
                  value={adRefObservacoes}
                  onChange={e => setAdRefObservacoes(e.target.value)}
                  placeholder="Ex: Aplicar multa mínima nos termos do Art. 13..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <PafAssinaturaBox
              label="Assinatura Digital da Presidência / Diretoria (Modelo A)"
              signerName={authUser?.nome || diretoriaDocs.presidente || 'Diretoria Executiva'}
              signerRole={meuMandato?.cargoDiretoria || 'Presidência / Diretoria'}
              signerDocument={authUser?.documentoLimpo || authUser?.documento}
              signatureDataUrl={adRefAssinatura}
              signedBy={paf.modeloA?.assinadoPor}
              signedAt={paf.modeloA?.assinadoEm}
              fallbackSignatureUrl={council.assinaturaPresidenteUrl}
              required
              onChange={setAdRefAssinatura}
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExecutarAdReferendum}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {isEditingDiretoria ? 'Salvar Alterações do Modelo A' : 'Assinar Modelo A (Liberar Multa + Simples Ciência)'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => printModeloAPaf(paf, council, diretoriaDocs)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Modelo A (PDF)</span>
              </button>
            </div>
          </fieldset>
        ))}

        {etapaId === 'ETAPA_DIRETORIA_RELATOR' && (!canDespacharModC ? (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              <strong>Modelo C (Designação de Relator / Despacho da Diretoria) bloqueado globalmente:</strong> O Administrador restringiu este recurso para Diretores em <strong>Painel do Administrador &gt; Configuração &gt; Inscrito &gt; Conselheiros e Diretores</strong>.
            </span>
          </div>
        ) : (
          <fieldset disabled={hasPendingDevolutivaCiencia(paf)} className={`space-y-3 text-xs ${hasPendingDevolutivaCiencia(paf) ? 'opacity-60' : ''}`}>
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg text-indigo-900">
              <strong>Modelo C — Despacho da Diretoria & Designação de Conselheiro Relator:</strong> Selecione um Conselheiro cadastrado e vigente para relatar a defesa tempestiva.
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Decisão da Diretoria *</label>
                <select
                  value={diretoriaDecisaoC}
                  onChange={e => setDiretoriaDecisaoC(e.target.value as any)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
                >
                  <option value="DESIGNAR_RELATOR">Designar Conselheiro Relator (Modelo D)</option>
                  <option value="BAIXAR_DILIGENCIA">Baixar em Diligência à Fiscalização</option>
                  <option value="REMESSA_PLENARIO">Remeter Direto à Pauta do Plenário</option>
                </select>
              </div>
              {diretoriaDecisaoC === 'DESIGNAR_RELATOR' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Conselheiro(a) Relator(a) Vigente *</label>
                  <select
                    value={selectedConselheiroId}
                    onChange={e => setSelectedConselheiroId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
                  >
                    <option value="">-- Selecione um Conselheiro --</option>
                    {conselheirosAtivos.map(c => (
                      <option key={c.id} value={c.profissionalId}>
                        {c.profissionalNome} ({c.profissionalInscricao})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Despacho / Determinações da Diretoria</label>
              <textarea
                rows={2}
                value={despachoDiretoriaTexto}
                onChange={e => setDespachoDiretoriaTexto(e.target.value)}
                placeholder="Informe orientações ao relator ou motivo da diligência..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>

            <PafAssinaturaBox
              label="Assinatura Digital da Diretoria (Modelo C)"
              signerName={authUser?.nome || diretoriaDocs.presidente || 'Diretoria Executiva'}
              signerRole={meuMandato?.cargoDiretoria || 'Diretoria Executiva'}
              signerDocument={authUser?.documentoLimpo || authUser?.documento}
              signatureDataUrl={modeloCAssinatura}
              signedBy={paf.modeloC?.assinadoPor}
              signedAt={paf.modeloC?.assinadoEm}
              fallbackSignatureUrl={council.assinaturaPresidenteUrl}
              required
              onChange={setModeloCAssinatura}
            />

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExecutarModeloCDiretoria}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>{isEditingDiretoria ? 'Salvar Alterações do Modelo C' : 'Assinar Modelo C & Encaminhar'}</span>
              </button>
              <button
                type="button"
                onClick={() => printModeloCPaf(paf, council, diretoriaDocs)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-lg cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Modelo C (PDF)</span>
              </button>
            </div>
          </fieldset>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho Institucional */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
            {mode === 'DIRETORIA' ? <Landmark className="w-5 h-5" /> : <Gavel className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-[11px] font-semibold text-indigo-700">
              Portal do Profissional · {mode === 'DIRETORIA' ? 'Diretoria Executiva' : 'Conselheiro / Plenário'}
            </div>
            <h1 className="text-lg font-bold text-slate-900 mt-0.5">
              {mode === 'DIRETORIA'
                ? 'Diretoria — Despachos, Designação de Relator e Ad Referendum (PAF)'
                : 'Conselheiro — Relatoria de PAF e Folha de Voto (Modelo D)'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {meuMandato
                ? `Mandato vigente: ${meuMandato.naturezaMandato === 'BIENIO' ? 'Biênio' : 'Quadriênio'} (${ymdToBr(meuMandato.dataInicio)} a ${ymdToBr(meuMandato.dataFim)})${meuMandato.cargoDiretoria ? ` · Cargo: ${meuMandato.cargoDiretoria}` : ''}`
                : isInternalAdmin
                ? 'Visualização administrativa/auditoria de filas da Diretoria e Plenário.'
                : 'Acesso vinculado ao seu mandato vigente no Conselho.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {queuePendingDevolutivas.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const first = queuePendingDevolutivas[0];
                if (mode === 'DIRETORIA') openDiretoriaAction(first);
                else openVotoConselheiro(first, false);
              }}
              className="px-3.5 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-extrabold shadow-sm flex items-center gap-2 cursor-pointer"
            >
              <Bell className="w-4 h-4 animate-bounce shrink-0" />
              <span>
                {queuePendingDevolutivas.length === 1
                  ? '1 Devolutiva p/ Dar Ciência'
                  : `${queuePendingDevolutivas.length} Devolutivas p/ Dar Ciência`}
              </span>
            </button>
          )}
          <div className="px-4 py-2 bg-slate-50/80 border border-slate-200/90 rounded-xl text-right">
            <div className="text-[11px] font-medium text-slate-500">Processos na Fila</div>
            <div className="text-lg font-bold text-slate-900 tabular-nums">{queueList.length}</div>
          </div>
        </div>
      </div>

      {queuePendingDevolutivas.length > 0 && (
        <div className="rounded-2xl border-2 border-violet-300 bg-violet-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-violet-950">
            <Bell className="w-4 h-4 text-violet-700 shrink-0" />
            <span>
              <strong>Atenção — Retorno / Devolutiva Aguardando Ciência:</strong>{' '}
              {queuePendingDevolutivas.length === 1
                ? `O PAF ${queuePendingDevolutivas[0].numeroProcessoFisc} recebeu retorno de solicitação e requer sua ciência ao abrir.`
                : `${queuePendingDevolutivas.length} processos receberam retorno de diligência ou devolução e requerem sua ciência.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const first = queuePendingDevolutivas[0];
              if (mode === 'DIRETORIA') openDiretoriaAction(first);
              else openVotoConselheiro(first, false);
            }}
            className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold shrink-0 cursor-pointer"
          >
            Abrir & Dar Ciência ({queuePendingDevolutivas[0].numeroProcessoFisc})
          </button>
        </div>
      )}

      {/* Abas */}
      <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        <div className="border-b border-slate-200 px-4 pt-2.5 flex flex-wrap gap-2">
          {mode === 'DIRETORIA' ? (
            <>
              <button
                type="button"
                onClick={() => setActiveQueueTab('PENDENTES')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'PENDENTES' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Aguardando Despacho / Ad Referendum ({pafsDiretoriaPendentes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveQueueTab('CONCLUIDOS')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'CONCLUIDOS' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Concluídos / Encaminhados ({pafsDiretoriaConcluidos.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveQueueTab('SUSPENSAO_ART32')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'SUSPENSAO_ART32' ? 'border-rose-600 text-rose-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Reexame / Suspensão Art. 32 XXX RI ({pafsElegiveisSuspensaoArt32.length})
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setActiveQueueTab('PENDENTES')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'PENDENTES' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Meus Processos p/ Relatoria ({pafsConselheiroMeus.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveQueueTab('EM_DILIGENCIA')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'EM_DILIGENCIA' ? 'border-amber-600 text-amber-800' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Processos em Diligência ({pafsConselheiroEmDiligencia.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveQueueTab('CONCLUIDOS')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'CONCLUIDOS' ? 'border-emerald-600 text-emerald-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Votos Concluídos / Encaminhados ({pafsConselheiroConcluidos.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveQueueTab('TODOS_PLENARIO')}
                className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer ${
                  activeQueueTab === 'TODOS_PLENARIO' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Em Pauta do Plenário ({pafsEmPlenarioGeral.length})
              </button>
            </>
          )}
        </div>

        {/* Lista de PAFs */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                <th className="px-4 py-3">PAF / Auto</th>
                <th className="px-4 py-3">Estabelecimento Autuado</th>
                <th className="px-4 py-3">Setor Atual & Andamento</th>
                <th className="px-4 py-3">Relator / Funci / Diretor</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {queueList.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-500">
                    Nenhum Processo Administrativo Fiscal localizado nesta fila.
                  </td>
                </tr>
              ) : (
                queueList.map(p => {
                  const faseMeta = FASES_PAF_META[p.faseAtual];
                  const passo = resolvePassoAtualPAF(p);
                  const setorAtual = resolveSetorAtualPAF(p);
                  const respAtual = resolveResponsavelAtualPAF(p, diretoriaDocs);
                  const macroEtapa = getMacroEtapaPAF(p);

                  const diretoriaEtapaId: 'ETAPA_AD_REFERENDUM' | 'ETAPA_DIRETORIA_RELATOR' =
                    p.faseAtual === 'AGUARDANDO_AD_REFERENDUM' || getEtapaCompletionInfo(p, 'ETAPA_AD_REFERENDUM').concluida
                      ? 'ETAPA_AD_REFERENDUM'
                      : 'ETAPA_DIRETORIA_RELATOR';

                  const myEtapaId: PafEtapaId =
                    mode === 'DIRETORIA' ? diretoriaEtapaId : 'ETAPA_VOTO_RELATOR';

                  const lock = getEtapaLockState(p, myEtapaId, userAccess, authUser);
                  const pendingDevsRow = getPendingDevolutivasCienciaPaf(p);
                  const hasDevolutivaPendente = pendingDevsRow.length > 0;

                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        hasDevolutivaPendente
                          ? 'bg-violet-50/75 hover:bg-violet-100/80'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 tabular-nums">{p.numeroProcessoFisc}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">AI {p.numeroAutoInfracao}</div>
                        {hasDevolutivaPendente && (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-extrabold animate-pulse">
                            <Bell className="w-3 h-3 shrink-0" />
                            <span>Devolutiva p/ Dar Ciência</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{p.empresaRazaoSocial}</div>
                        <div className="text-[11px] text-slate-500 tabular-nums">
                          {p.empresaCnpj} · {p.empresaCidade}/{p.empresaUf}
                        </div>
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${setorAtual.chipClass}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${setorAtual.dotClass}`} />
                            {setorAtual.setor}
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            Etapa {macroEtapa.etapaNumero}/5 · Passo {passo}/15
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-0.5 w-24">
                            {PAF_MACRO_ETAPAS.map(et => (
                              <span
                                key={et.numero}
                                className={`h-1 flex-1 rounded-full ${
                                  macroEtapa.etapaNumero === 5
                                    ? 'bg-emerald-500'
                                    : et.numero < macroEtapa.etapaNumero
                                    ? 'bg-emerald-500'
                                    : et.numero === macroEtapa.etapaNumero
                                    ? 'bg-indigo-500'
                                    : 'bg-slate-200'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">{faseMeta?.shortLabel || p.faseAtual}</span>
                        </div>
                        {p.faseAtual === 'EM_DILIGENCIA_SETORIAL' ? (
                          (() => {
                            const dil = getActiveDiligenciaPaf(p);
                            return (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-semibold">
                                Aguardando resposta: {dil ? getDiligenciaSetorLabel(dil.setorDestinoNome || dil.setorDestino) : 'Setor'}
                              </div>
                            );
                          })()
                        ) : lock.concluida && !lock.isReturnedForEdit ? (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-semibold">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>
                              Concluída → {lock.completionInfo.encaminhadoParaSetor || faseMeta?.setorResponsavel}
                            </span>
                            {lock.lockedBySubsequentSector && <Lock className="w-3 h-3 text-rose-600 ml-1" />}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500">{p.naturezaInfracao}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-800">{respAtual.nome}</div>
                        <div className="text-[11px] text-slate-500">
                          {respAtual.papel} · {p.classificacaoDefesa}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openProcessoIntegral(p)}
                            title={
                              canViewProcessoIntegral
                                ? 'Abrir Processo Integral (Ficha PJ, Auto, Defesa, Anexos e Decisões)'
                                : 'Acesso ao Processo Integral requer liberação prévia do Administrador'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                              canViewProcessoIntegral
                                ? 'bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800'
                                : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                            }`}
                          >
                            {canViewProcessoIntegral ? (
                              <FileStack className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>Processo Integral</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setSelectedPafModal(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg whitespace-nowrap cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Autos</span>
                          </button>

                          {mode === 'DIRETORIA' ? (
                            activeQueueTab === 'CONCLUIDOS' ? (
                              <button
                                type="button"
                                onClick={() => openDiretoriaAction(p, lock.canEdit ? diretoriaEtapaId : null)}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 font-bold rounded-lg cursor-pointer ${
                                  lock.canEdit
                                    ? 'bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                }`}
                              >
                                {lock.canEdit ? <Edit3 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5 text-slate-500" />}
                                <span>{lock.canEdit ? 'Editar / Ver Despacho' : 'Ver Despacho'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openDiretoriaAction(p)}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 text-white font-bold rounded-lg cursor-pointer ${
                                  hasDevolutivaPendente
                                    ? 'bg-violet-600 hover:bg-violet-700'
                                    : 'bg-indigo-600 hover:bg-indigo-700'
                                }`}
                              >
                                {hasDevolutivaPendente ? <Bell className="w-3.5 h-3.5" /> : <Scale className="w-3.5 h-3.5" />}
                                <span>{hasDevolutivaPendente ? 'Dar Ciência & Despachar' : 'Despachar'}</span>
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => openVotoConselheiro(p, lock.canEdit)}
                              className={`inline-flex items-center gap-1 px-3 py-1.5 font-bold rounded-lg cursor-pointer ${
                                hasDevolutivaPendente
                                  ? 'bg-violet-600 hover:bg-violet-700 text-white'
                                  : lock.concluida && !lock.isReturnedForEdit
                                  ? lock.canEdit
                                    ? 'bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800'
                                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              }`}
                            >
                              {hasDevolutivaPendente ? (
                                <Bell className="w-3.5 h-3.5" />
                              ) : lock.concluida && !lock.canEdit && !lock.isReturnedForEdit ? (
                                <Lock className="w-3.5 h-3.5 text-slate-500" />
                              ) : (
                                <Gavel className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {hasDevolutivaPendente
                                  ? 'Dar Ciência & Relatar'
                                  : lock.concluida && !lock.isReturnedForEdit
                                  ? lock.canEdit
                                    ? 'Editar Voto (Mod. D)'
                                    : 'Ver Voto (Bloqueado)'
                                  : 'Relatar / Votar (Mod. D)'}
                              </span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Painel de Ação da DIRETORIA (Modelo A / Modelo C / Art. 32 XXX) */}
      {mode === 'DIRETORIA' && pafDiretoriaAtivo && (() => {
        const setorDir = resolveSetorAtualPAF(pafDiretoriaAtivo);
        const respDir = resolveResponsavelAtualPAF(pafDiretoriaAtivo, diretoriaDocs);
        const macroDir = getMacroEtapaPAF(pafDiretoriaAtivo);
        return (
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold text-indigo-700">
                  Atuação da Diretoria · PAF <span className="font-mono tabular-nums">{pafDiretoriaAtivo.numeroProcessoFisc}</span>
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${setorDir.chipClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${setorDir.dotClass}`} />
                  {setorDir.setor}
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">Etapa {macroDir.etapaNumero}/5</span>
              </div>
              <div className="text-sm font-bold text-slate-900">{pafDiretoriaAtivo.empresaRazaoSocial}</div>
              <div className="text-[11px] text-slate-500">
                {respDir.papel}: <strong className="text-slate-700">{respDir.nome}</strong>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openProcessoIntegral(pafDiretoriaAtivo)}
                title={
                  canViewProcessoIntegral
                    ? 'Consultar Processo Integral completo para embasar o despacho'
                    : 'Acesso ao Processo Integral requer liberação prévia do Administrador'
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                  canViewProcessoIntegral
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                }`}
              >
                {canViewProcessoIntegral ? (
                  <FileStack className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>Processo Integral (Ficha PJ, AI, Defesa e Anexos)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPafDiretoriaAtivoId(null);
                  setIsEditingDiretoria(false);
                }}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
              >
                Fechar Painel
              </button>
            </div>
          </div>

          {renderDevolutivaCienciaBannerPortal(pafDiretoriaAtivo)}

          {renderDiretoriaCompletionOrForm(pafDiretoriaAtivo)}

          {(pafDiretoriaAtivo.resultadoJulgamento === 'DEFERIDO' || activeQueueTab === 'SUSPENSAO_ART32') &&
            !pafDiretoriaAtivo.suspensaoDiretoriaArt32?.suspenso && (
              !canSuspenderArt32 ? (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    <strong>Suspensão Art. 32, XXX bloqueada globalmente:</strong> Recurso desabilitado pelo Administrador em Configuração &gt; Inscrito &gt; Conselheiros e Diretores.
                  </span>
                </div>
              ) : (
              <div className="space-y-3 text-xs pt-3 border-t border-slate-200">
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
                  <strong>Suspensão Regimental (Art. 32, XXX do Regimento Interno):</strong> Caso haja vício ou divergência em decisão plenária pelo deferimento, a Diretoria pode suspender os efeitos e submeter o processo a reexame.
                </div>
                <textarea
                  rows={2}
                  value={suspensaoMotivo}
                  onChange={e => setSuspensaoMotivo(e.target.value)}
                  placeholder="Fundamentação da suspensão regimental (Art. 32, XXX RI)..."
                  className="w-full px-3 py-2 border border-rose-300 rounded-lg"
                />
                <PafAssinaturaBox
                  label="Assinatura Digital da Diretoria (Suspensão Art. 32, XXX RI)"
                  signerName={authUser?.nome || diretoriaDocs.presidente || 'Diretoria Executiva'}
                  signerRole={meuMandato?.cargoDiretoria || 'Diretoria Executiva'}
                  signerDocument={authUser?.documentoLimpo || authUser?.documento}
                  signatureDataUrl={art32Assinatura}
                  fallbackSignatureUrl={council.assinaturaPresidenteUrl}
                  required
                  onChange={setArt32Assinatura}
                />
                <button
                  type="button"
                  onClick={handleSuspenderArt32}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Assinar & Aplicar Suspensão Art. 32, XXX RI</span>
                </button>
              </div>
              )
            )}
        </div>
        );
      })()}

      {/* Painel do CONSELHEIRO — Folha de Voto Modelo D & Diligência Modelo B Sec. 4 */}
      {mode === 'CONSELHEIRO' && pafVotoAtivo && (() => {
        const votoLock = getEtapaLockState(pafVotoAtivo, 'ETAPA_VOTO_RELATOR', userAccess, authUser);
        const devOptions = getEtapasAnterioresDevolviveis(pafVotoAtivo);
        const showCompletedReadOnly = votoLock.concluida && !votoLock.isReturnedForEdit && !isEditingVoto;
        const setorVoto = resolveSetorAtualPAF(pafVotoAtivo);
        const respVoto = resolveResponsavelAtualPAF(pafVotoAtivo, diretoriaDocs);
        const macroVoto = getMacroEtapaPAF(pafVotoAtivo);

        return (
          <div className="bg-white border border-slate-200/90 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-slate-200">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-indigo-700">
                    Modelo D — Folha de Voto · PAF <span className="font-mono tabular-nums">{pafVotoAtivo.numeroProcessoFisc}</span>
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${setorVoto.chipClass}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${setorVoto.dotClass}`} />
                    {setorVoto.setor}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">Etapa {macroVoto.etapaNumero}/5</span>
                </div>
                <div className="text-sm font-bold text-slate-900">
                  {pafVotoAtivo.empresaRazaoSocial} <span className="text-slate-500 font-normal tabular-nums">({pafVotoAtivo.empresaCnpj})</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  {respVoto.papel}: <strong className="text-slate-700">{respVoto.nome}</strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openProcessoIntegral(pafVotoAtivo)}
                  title={
                    canViewProcessoIntegral
                      ? 'Consultar Processo Integral (Ficha PJ, Auto de Infração, Defesa com Anexos, Diligências)'
                      : 'Acesso ao Processo Integral requer liberação prévia do Administrador'
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                    canViewProcessoIntegral
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                  }`}
                >
                  {canViewProcessoIntegral ? (
                    <FileStack className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>Processo Integral</span>
                </button>
                {votoLock.canActNow && canSolicitarDiligencia && (
                  <button
                    type="button"
                    onClick={() => setShowDiligenciaBox(prev => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Solicitar Diligência (Mod. B)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => printModeloDPaf(pafVotoAtivo, council)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir Mod. D</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPafVotoAtivoId(null);
                    setIsEditingVoto(false);
                  }}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg cursor-pointer"
                >
                  Fechar
                </button>
              </div>
            </div>

            {renderDevolutivaCienciaBannerPortal(pafVotoAtivo)}

            {showCompletedReadOnly ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-extrabold text-emerald-950">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>Folha de Voto (Modelo D) Concluída e Assinada Digitalmente</span>
                </div>
                <p className="text-emerald-900">
                  Concluída por <strong>{votoLock.completionInfo.concluidaPor || pafVotoAtivo.conselheiroRelatorNome}</strong>
                  {votoLock.completionInfo.concluidaEm ? ` em ${votoLock.completionInfo.concluidaEm}` : ''} →{' '}
                  <strong>Encaminhada para: {votoLock.completionInfo.encaminhadoParaSetor || 'Plenário / Secretaria'}</strong>.
                </p>
                {pafVotoAtivo.modeloD?.assinaturaDataUrl && (
                  <div className="inline-flex items-center gap-3 bg-white border border-emerald-200 rounded-lg px-3 py-1.5">
                    <img src={pafVotoAtivo.modeloD.assinaturaDataUrl} alt="Assinatura do Relator" className="max-h-12" />
                    <span className="text-[11px] font-bold text-slate-700">
                      Conclusão: {pafVotoAtivo.modeloD.votoConclusao}
                    </span>
                  </div>
                )}
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  {votoLock.canEdit ? (
                    <button
                      type="button"
                      onClick={() => setIsEditingVoto(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Editar Voto (Modelo D)
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 text-slate-700 rounded-lg font-bold">
                      <Lock className="w-3.5 h-3.5 text-rose-600" />
                      Edição bloqueada — Outro setor ({votoLock.lockedByOtherSectorName || 'Plenário / Fiscalização'}) já deu andamento ao PAF.
                    </span>
                  )}
                </div>
              </div>
            ) : !votoLock.canActNow && !votoLock.canEdit ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
                <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  Acesso somente leitura: apenas o(a) Conselheiro(a) Relator(a) designado(a) (<strong>{pafVotoAtivo.conselheiroRelatorNome || 'não definido'}</strong>) pode emitir ou editar a Folha de Voto enquanto o Plenário não julgar.
                </span>
              </div>
            ) : (
              <>
                {votoLock.isReturnedForEdit && (
                  <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950">
                    <strong>Devolvido para Alteração</strong> por {votoLock.completionInfo.devolvidoPor || 'Plenário'}:{' '}
                    {votoLock.completionInfo.devolucaoMotivo}
                  </div>
                )}

                {canDevolverConselheiro && pafVotoAtivo.faseAtual === 'AGUARDANDO_PLENARIA' && devOptions.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-700">Devolver processo para alteração em setor anterior?</span>
                      <button
                        type="button"
                        onClick={() => setShowDevolucaoBox(v => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-100 hover:bg-amber-200 text-amber-950 rounded-lg font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {showDevolucaoBox ? 'Cancelar Devolução' : 'Devolver ao Setor Anterior'}
                      </button>
                    </div>
                    {showDevolucaoBox && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200">
                        <select
                          value={devolucaoEtapaAlvo}
                          onChange={e => setDevolucaoEtapaAlvo(e.target.value as any)}
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white font-semibold"
                        >
                          <option value="">-- Etapa/Setor destino --</option>
                          {devOptions.map(op => (
                            <option key={op.id} value={op.id}>
                              {op.titulo} ({op.setorResponsavelLabel})
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={devolucaoMotivo}
                          onChange={e => setDevolucaoMotivo(e.target.value)}
                          placeholder="Motivo obrigatório da devolução..."
                          className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleDevolverParaAlteracao(pafVotoAtivo)}
                          className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                        >
                          Confirmar Devolução
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {(() => {
                  const answeredDil = (pafVotoAtivo.diligenciasRelator || []).find(
                    d => d.status === 'RESPONDIDA_DEVOLVIDA'
                  );
                  if (!answeredDil) return null;
                  return (
                    <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-emerald-950">
                        <span>Diligência Digital Respondida & Devolvida pelo Setor</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-950 text-[10px]">
                          {getDiligenciaSetorLabel(answeredDil.setorDestinoNome || answeredDil.setorDestino)} • {answeredDil.respondidoEm}
                        </span>
                      </div>
                      <div className="bg-white/90 border border-emerald-200 rounded-lg p-2.5 space-y-1 text-slate-800">
                        <div>
                          <strong>Seu Questionamento:</strong> {answeredDil.questionamento}
                        </div>
                        <div>
                          <strong>Resposta ({answeredDil.respondidoPor}):</strong>{' '}
                          <span className="whitespace-pre-wrap">{answeredDil.respostaTexto}</span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {showDiligenciaBox && canSolicitarDiligencia && (
                  <fieldset disabled={hasPendingDevolutivaCiencia(pafVotoAtivo)} className={`p-4 bg-amber-50 border border-amber-200 rounded-xl space-y-3 text-xs ${hasPendingDevolutivaCiencia(pafVotoAtivo) ? 'opacity-60' : ''}`}>
                    <div className="font-extrabold text-amber-900 uppercase">
                      Solicitação de Diligência Digital
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-bold text-amber-900 mb-1">Setor Destino *</label>
                        <select
                          value={diligenciaSetor}
                          onChange={e => setDiligenciaSetor(e.target.value as PafDiligenciaSetorDestino)}
                          className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg font-semibold"
                        >
                          {setoresOrganizacionais.length > 0 ? (
                            setoresOrganizacionais.map(s => (
                              <option key={s.id} value={s.nome}>
                                {s.nome}
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="FISCALIZACAO">Fiscalização (DEFIS)</option>
                              <option value="JURIDICO">Setor Jurídico / Procuradoria</option>
                              <option value="TESOURARIA">Tesouraria / Financeiro</option>
                              <option value="CADASTRO">Cadastro / Registro</option>
                              <option value="SECRETARIA">Secretaria / Registro</option>
                            </>
                          )}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold text-amber-900 mb-1">Questionamento / Providência Solicitada *</label>
                        <input
                          type="text"
                          value={diligenciaMotivo}
                          onChange={e => setDiligenciaMotivo(e.target.value)}
                          placeholder="Ex: Juntar histórico de protocolo ou esclarecer horário declarado..."
                          className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleSolicitarDiligenciaConselheiro}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Enviar ao Setor em Diligência</span>
                    </button>
                  </fieldset>
                )}

                {!canEmitirVotoModD ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-700 flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      <strong>Folha de Voto (Modelo D) bloqueada globalmente:</strong> O Administrador desabilitou a emissão/edição de votos para Conselheiros em <strong>Painel do Administrador &gt; Configuração &gt; Inscrito &gt; Conselheiros e Diretores</strong>.
                    </span>
                  </div>
                ) : (
                <form onSubmit={handleSalvarVotoModeloD} className={`space-y-4 text-xs ${hasPendingDevolutivaCiencia(pafVotoAtivo) ? 'opacity-60 pointer-events-none' : ''}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Tipo de Folha de Voto</label>
                      <select
                        value={tipoFolha}
                        onChange={e => setTipoFolha(e.target.value as any)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                      >
                        <option value="DEFESA_ADMINISTRATIVA">Folha de Voto — Defesa Administrativa</option>
                        <option value="REMIDO">Folha de Voto — Processo Remido / Especial</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Conclusão do Voto *</label>
                      <select
                        value={votoConclusao}
                        onChange={e => setVotoConclusao(e.target.value as any)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-bold"
                      >
                        <option value="INDEFERIDO">INDEFERIDO (Manter Auto e Aplicar Multa)</option>
                        <option value="DEFERIDO">DEFERIDO (Acolher Defesa e Arquivar)</option>
                      </select>
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                    <div className="font-bold text-slate-800">Fundamentação Legal Aplicável:</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={baseArt24} onChange={e => setBaseArt24(e.target.checked)} />
                        <span>Art. 24 da Lei Federal nº 3.820/1960</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={baseRes566} onChange={e => setBaseRes566(e.target.checked)} />
                        <span>Resolução CFF nº 566/2012 (PAF)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={baseRes700} onChange={e => setBaseRes700(e.target.checked)} />
                        <span>Resolução CFF nº 700/2021 (Fiscalização)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={baseSumula} onChange={e => setBaseSumula(e.target.checked)} />
                        <span>Súmulas e Precedentes do CFF</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={outraFundamentacao}
                      onChange={e => setOutraFundamentacao(e.target.value)}
                      placeholder="Outra norma / artigo específico (opcional)"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg mt-1"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Relatório Sintético dos Fatos</label>
                    <textarea
                      rows={2}
                      value={relatorioFatos}
                      onChange={e => setRelatorioFatos(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Voto Fundamentado do Relator *</label>
                    <textarea
                      rows={4}
                      required
                      value={votoFundamentacao}
                      onChange={e => setVotoFundamentacao(e.target.value)}
                      placeholder="Redija a análise das alegações da defesa, provas anexadas e conclusão jurídica/técnica..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>

                  {votoConclusao === 'DEFERIDO' && (
                    <div>
                      <label className="block font-bold text-emerald-800 mb-1">Motivo Legal do Deferimento (Obrigatório) *</label>
                      <input
                        type="text"
                        required
                        value={motivoDeferimento}
                        onChange={e => setMotivoDeferimento(e.target.value)}
                        placeholder="Ex: Comprovada presença de RT substituta ou erro material no auto..."
                        className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-emerald-50/40"
                      />
                    </div>
                  )}

                  <label className="flex items-start gap-2.5 p-3.5 bg-blue-50 border border-blue-200 rounded-xl cursor-pointer">
                    <input
                      type="checkbox"
                      checked={declaracaoNaoImpedimento}
                      onChange={e => setDeclaracaoNaoImpedimento(e.target.checked)}
                      className="mt-0.5"
                    />
                    <span className="text-blue-950 font-semibold">
                      DECLARAÇÃO OBRIGATÓRIA DE NÃO IMPEDIMENTO (Art. 16, § único do Regimento Interno): Declaro não estar impedido(a) ou suspeito(a) para relatar e proferir voto neste Processo Administrativo Fiscal.
                    </span>
                  </label>

                  <PafAssinaturaBox
                    label="Assinatura Digital do(a) Conselheiro(a) Relator(a) (Modelo D)"
                    signerName={pafVotoAtivo.conselheiroRelatorNome || authUser?.nome || 'Conselheiro(a) Relator(a)'}
                    signerRole="Conselheiro(a) Relator(a)"
                    signerDocument={authUser?.documentoLimpo || authUser?.documento}
                    signatureDataUrl={modeloDAssinatura}
                    signedBy={pafVotoAtivo.modeloD?.assinadoPor}
                    signedAt={pafVotoAtivo.modeloD?.assinadoEm}
                    required
                    onChange={setModeloDAssinatura}
                  />

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={!declaracaoNaoImpedimento || hasPendingDevolutivaCiencia(pafVotoAtivo)}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold rounded-lg cursor-pointer transition-colors"
                    >
                      <Gavel className="w-4 h-4" />
                      <span>
                        {isEditingVoto ? 'Salvar Alterações do Voto (Mod. D)' : 'Assinar Folha de Voto (Modelo D) & Enviar à Pauta'}
                      </span>
                    </button>
                  </div>
                </form>
                )}
              </>
            )}
          </div>
        );
      })()}

      {selectedPafModal && (
        <ModalDetalhePaf
          paf={selectedPafModal}
          viewerContext={viewerContext}
          onClose={() => setSelectedPafModal(null)}
        />
      )}

      {selectedProcessoIntegralPaf && (
        <ModalProcessoIntegralPaf
          paf={selectedProcessoIntegralPaf}
          onClose={() => setSelectedProcessoIntegralPaf(null)}
        />
      )}
    </div>
  );
};

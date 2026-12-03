import React, { useState, useMemo, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  X,
  FileText,
  Printer,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Scale,
  Gavel,
  Building2,
  ShieldAlert,
  Send,
  DollarSign,
  Landmark,
  FileCheck2,
  History,
  Layers,
  Upload,
  Trash2,
  ArrowRight,
  Archive,
  BadgeAlert,
  Copy,
  Bell,
  GitBranch,
  Lock,
  Edit3,
  RotateCcw,
  ShieldCheck,
  QrCode,
  MessageSquareMore,
  FileStack,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  ProcessoAdministrativoFiscal,
  FasePAF,
  PafModeloBData,
  UserRole,
  PafEtapaId,
  PafDiligenciaSetorDestino
} from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  MATRIZ_15_PASSOS_PAF,
  PAF_ETAPAS_META,
  PAF_ETAPAS_MAP,
  PAF_MACRO_ETAPAS,
  PafViewerContext,
  analisarReincidencia5Anos,
  adicionarPecaPaginada,
  addDaysYmd,
  calcularDiasRestantesYmd,
  classificarDefesaPorData,
  criarDiligenciaRelatorPAF,
  executarDevolucaoParaAlteracao,
  gerarCodigoRastreamentoNotificacaoPAF,
  gerarQrCodePixPayloadPAF,
  getActiveDiligenciaPaf,
  getDiligenciaSetorLabel,
  getEtapaCompletionInfo,
  getEtapaLockState,
  getEtapasAnterioresDevolviveis,
  getMacroEtapaPAF,
  getPendingDevolutivasCienciaPaf,
  getResumoEmpresaPAF,
  markEtapaConcluida,
  parseAnyDateToYmd,
  proximoDiaUtilYmd,
  registrarCienciaDevolutivaPAF,
  registrarDevolutivaPendenteCiencia,
  registrarMovimentacaoPAF,
  reopenEtapaStatus,
  resolvePassoAtualPAF,
  resolveResponsavelAtualPAF,
  resolveSetorAtualPAF,
  resolveUserPafCompetencias,
  responderDiligenciaRelatorPAF,
  canUserGiveCienciaDevolutiva,
  canUserReturnPreviousStage,
  toYmd,
  ymdToBr
} from '../../utils/pafUtils';
import {
  buildCabecalhoConselho,
  buildHtmlModeloA,
  buildHtmlModeloB,
  buildHtmlModeloC,
  buildHtmlModeloD,
  buildHtmlModeloE,
  buildHtmlModeloF,
  buildHtmlModeloG,
  buildHtmlNotificacaoMulta,
  escapeHtml,
  printDossieCompletoPaf,
  printModeloAPaf,
  printModeloBPaf,
  printModeloCPaf,
  printModeloDPaf,
  printModeloEPaf,
  printModeloFPaf,
  printModeloGPaf,
  printNotificacaoMultaPaf,
  printPecaIndividualPaf
} from '../../utils/printPafDocumento';
import { hasPafProcessoIntegralAccess } from '../../utils/permissionUtils';
import { PafAssinaturaBox } from './PafAssinaturaBox';
import { ModalProcessoIntegralPaf } from './ModalProcessoIntegralPaf';

const PafQrCodeSvg: React.FC<{ payload: string; size?: number }> = ({ payload, size = 112 }) => {
  const rects = useMemo(() => {
    try {
      const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const items: { x: number; y: number }[] = [];
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.modules.get(r, c)) {
            items.push({ x: c, y: r });
          }
        }
      }
      return { count, items };
    } catch {
      return { count: 21, items: [] as { x: number; y: number }[] };
    }
  }, [payload]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`-2 -2 ${rects.count + 4} ${rects.count + 4}`}
      shapeRendering="crispEdges"
      className="bg-white rounded-lg border border-slate-200 p-1 shrink-0"
      aria-label="QR Code PIX da Multa PAF"
    >
      <rect x={-2} y={-2} width={rects.count + 4} height={rects.count + 4} fill="#ffffff" />
      {rects.items.map((pt, idx) => (
        <rect key={idx} x={pt.x} y={pt.y} width={1} height={1} fill="#0f172a" />
      ))}
    </svg>
  );
};

interface ModalDetalhePafProps {
  paf: ProcessoAdministrativoFiscal | null;
  onClose: () => void;
  onDeleted?: () => void;
  currentRole?: UserRole;
  viewerContext?: PafViewerContext;
}

type ModalTab = 'tramitacao' | 'autos' | 'historico' | 'cadastro';

export const ModalDetalhePaf: React.FC<ModalDetalhePafProps> = ({
  paf: initialPaf,
  onClose,
  onDeleted,
  currentRole,
  viewerContext = 'INTERNO'
}) => {
  const [tick, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<ModalTab>('tramitacao');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showProcessoIntegralModal, setShowProcessoIntegralModal] = useState(false);
  const [showMatrizDetalhada, setShowMatrizDetalhada] = useState(false);

  useEffect(() => {
    return storageService.subscribe(() => setTick(t => t + 1));
  }, []);

  const paf = useMemo(() => {
    if (!initialPaf) return null;
    return storageService.getPafById(initialPaf.id) || initialPaf;
  }, [initialPaf, tick]);

  const council = storageService.getCouncilConfig();
  const currentUser = storageService.getCurrentAuthUser();
  const usuarioNome = currentUser?.nome || 'Usuário SIGCON';

  const empresas = useMemo(() => storageService.getEmpresas(), [tick]);
  const protocolos = useMemo(() => storageService.getProtocolos(), [tick]);
  const lancamentos = useMemo(() => storageService.getLancamentos(), [tick]);
  const cobrancas = useMemo(() => storageService.getCobrancas(), [tick]);
  const allPafs = useMemo(() => storageService.getPafs(), [tick]);
  const funcionarios = useMemo(() => storageService.getFuncionarios(), [tick]);
  const conselheirosAtivos = useMemo(() => storageService.getConselheirosAtivos(), [tick]);
  const diretoriaDocs = useMemo(() => storageService.getDiretoriaAtivaForDocs(), [tick]);
  const setoresOrganizacionais = useMemo(
    () =>
      [...storageService.getCadastrosBasicos('SETOR_PROTOCOLO')]
        .filter(s => s.ativo !== false)
        .sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999) || a.nome.localeCompare(b.nome, 'pt-BR')),
    [tick]
  );

  const mandatosUsuario = useMemo(() => {
    if (!currentUser) return [];
    return storageService
      .getMandatosByProfissional(currentUser.id, currentUser.documentoLimpo || currentUser.documento, currentUser.numeroInscricao)
      .filter(m => storageService.isMandatoVigente(m));
  }, [currentUser, tick]);

  const userAccess = useMemo(
    () =>
      resolveUserPafCompetencias({
        authUser: currentUser,
        currentRole,
        viewerContext,
        funcionarios,
        mandatosUsuario
      }),
    [currentUser, currentRole, viewerContext, funcionarios, mandatosUsuario]
  );

  const canViewProcessoIntegral = useMemo(
    () => hasPafProcessoIntegralAccess(currentUser, currentRole, funcionarios, mandatosUsuario),
    [currentUser, currentRole, funcionarios, mandatosUsuario]
  );

  const handleOpenProcessoIntegral = () => {
    if (!canViewProcessoIntegral) {
      toastService.warning(
        'Acesso não liberado',
        'O acesso ao Processo Integral do PAF precisa ser liberado pelo Administrador (Cadastro de Funcionário para servidores ou Configuração > Inscrito > Conselheiros e Diretores).'
      );
      return;
    }
    setShowProcessoIntegralModal(true);
  };

  const empresa = useMemo(
    () => (paf ? empresas.find(e => e.id === paf.empresaId) : undefined),
    [empresas, paf]
  );

  const reincidencia = useMemo(() => {
    if (!paf) return null;
    return analisarReincidencia5Anos(
      paf.empresaId,
      paf.empresaCnpj,
      paf.dataInfracao,
      paf.id,
      allPafs,
      lancamentos,
      council
    );
  }, [paf, allPafs, lancamentos, council]);

  const protocolosEmpresa = useMemo(() => {
    if (!paf) return [];
    const cnpjClean = (paf.empresaCnpj || '').replace(/\D/g, '');
    return protocolos.filter((pr: any) => {
      const pDoc = String(pr.documentoInteressado || '').replace(/\D/g, '');
      return pr.vinculoId === paf.empresaId || (cnpjClean && pDoc === cnpjClean);
    });
  }, [protocolos, paf]);

  const lancamentosEmpresa = useMemo(() => {
    if (!paf) return [];
    const cnpjClean = (paf.empresaCnpj || '').replace(/\D/g, '');
    return lancamentos.filter(l => {
      const lDoc = (l.targetDoc || '').replace(/\D/g, '');
      return l.targetId === paf.empresaId || (cnpjClean && lDoc === cnpjClean);
    });
  }, [lancamentos, paf]);

  const lancamentoVinculado = useMemo(() => {
    if (!paf?.lancamentoFinanceiroId) return undefined;
    return lancamentos.find(l => l.id === paf.lancamentoFinanceiroId);
  }, [lancamentos, paf]);

  const cobrancaVinculada = useMemo(() => {
    if (!paf?.processoCobrancaId) return undefined;
    return cobrancas.find(c => c.id === paf.processoCobrancaId);
  }, [cobrancas, paf]);

  // --- Form states for POP 002 stages ---
  // Etapa 1: Defesa (ANEXO I)
  const [defesaProtocoloId, setDefesaProtocoloId] = useState('');
  const [defesaProtocoloNumero, setDefesaProtocoloNumero] = useState('');
  const [defesaDataProtocolo, setDefesaDataProtocolo] = useState(toYmd(new Date()));
  const [defesaRepresentante, setDefesaRepresentante] = useState('');
  const [defesaProcuracao, setDefesaProcuracao] = useState(false);
  const [defesaRtNome, setDefesaRtNome] = useState('');
  const [defesaRtInscricao, setDefesaRtInscricao] = useState('');
  const [defesaMotivos, setDefesaMotivos] = useState('');
  const [defesaDiligencias, setDefesaDiligencias] = useState('');
  const [defesaAnexos, setDefesaAnexos] = useState<{ nome: string; tamanho: number; tipo: string; url?: string }[]>([]);

  // Etapa 2: Ficha de Instrução (Modelo B — 7 Quesitos)
  const [modBQ1, setModBQ1] = useState<'SIM' | 'NAO' | 'NAO_APLICA'>('SIM');
  const [modBQ2, setModBQ2] = useState<'SIM' | 'NAO'>('SIM');
  const [modBQ5, setModBQ5] = useState<'SIM' | 'NAO' | 'NAO_APLICA'>('SIM');
  const [modBQ7, setModBQ7] = useState<'SIM' | 'NAO' | 'PARCIAL'>('NAO');
  const [modBResumo, setModBResumo] = useState('');

  // Etapa 3A: Ad Referendum (Diretoria — Modelo A)
  const [adRefResultado, setAdRefResultado] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [adRefReuniao, setAdRefReuniao] = useState('');
  const [adRefData, setAdRefData] = useState(toYmd(new Date()));
  const [adRefObservacao, setAdRefObservacao] = useState('');
  const [adRefAssinatura, setAdRefAssinatura] = useState<string | undefined>(undefined);

  // Etapa 3B: Jurídico (ANEXO IV)
  const [parecerSugestao, setParecerSugestao] = useState<'INDEFERIMENTO' | 'DEFERIMENTO' | 'DILIGENCIA'>('INDEFERIMENTO');
  const [parecerTexto, setParecerTexto] = useState('');

  // Etapa 2B: Resposta à diligência solicitada pela Diretoria
  const [respostaDiligenciaDirTexto, setRespostaDiligenciaDirTexto] = useState('');

  // Etapa 4: Diretoria -> Relator & Diligências (Modelo C)
  const [diretoriaDecisao, setDiretoriaDecisao] = useState<'DESIGNAR_RELATOR' | 'BAIXAR_DILIGENCIA' | 'REMESSA_PLENARIO'>('DESIGNAR_RELATOR');
  const [relatorId, setRelatorId] = useState('');
  const [relatorNome, setRelatorNome] = useState('');
  const [diligenciasTexto, setDiligenciasTexto] = useState('');
  const [despachoDiretoriaTexto, setDespachoDiretoriaTexto] = useState('');
  const [modeloCAssinatura, setModeloCAssinatura] = useState<string | undefined>(undefined);

  // Etapa 5: Plenária (Modelo D & Modelo E)
  const [plenariaReuniao, setPlenariaReuniao] = useState('');
  const [plenariaTipoReuniao, setPlenariaTipoReuniao] = useState<'ORDINARIA' | 'EXTRAORDINARIA'>('ORDINARIA');
  const [plenariaData, setPlenariaData] = useState(toYmd(new Date()));
  const [plenariaResultado, setPlenariaResultado] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [plenariaTipoVotacao, setPlenariaTipoVotacao] = useState<'UNANIMIDADE' | 'MAIORIA'>('UNANIMIDADE');
  const [plenariaPlacar, setPlenariaPlacar] = useState('');
  const [declaracaoNaoImpedimento, setDeclaracaoNaoImpedimento] = useState(false);
  const [motivoDeferimento, setMotivoDeferimento] = useState('');
  const [votoRelatorTexto, setVotoRelatorTexto] = useState('');
  const [modeloDAssinatura, setModeloDAssinatura] = useState<string | undefined>(undefined);
  const [modeloEPresAssinatura, setModeloEPresAssinatura] = useState<string | undefined>(undefined);
  const [modeloESecAssinatura, setModeloESecAssinatura] = useState<string | undefined>(undefined);
  const [suspensoArt32, setSuspensoArt32] = useState(false);
  const [suspensaoMotivo, setSuspensaoMotivo] = useState('');
  const [art32Assinatura, setArt32Assinatura] = useState<string | undefined>(undefined);

  // Etapa 6: Auto de Multa & Notificação
  const [valorMultaEdit, setValorMultaEdit] = useState<string>('');
  const [grauMultaEdit, setGrauMultaEdit] = useState<number>(1);
  const [complementoMulta, setComplementoMulta] = useState('');
  const [obsPadraoSiscon, setObsPadraoSiscon] = useState('');
  const [viaNotificacao, setViaNotificacao] = useState<'AMBOS' | 'EMAIL_PORTAL' | 'CORREIO_AR'>('AMBOS');

  // Etapa 7: AR Notificação
  const [arNumero, setArNumero] = useState('');
  const [arDataPostagem, setArDataPostagem] = useState(toYmd(new Date()));
  const [arDataJuntada, setArDataJuntada] = useState(toYmd(new Date()));

  // Etapa 8: Recurso CFF / Confissão / Sem Recurso (Modelo F / G)
  const [cffModo, setCffModo] = useState<'RECURSO' | 'CONFISSAO' | 'SEM_RECURSO'>('SEM_RECURSO');
  const [cffProtocolo, setCffProtocolo] = useState('');
  const [cffDataProtocolo, setCffDataProtocolo] = useState(toYmd(new Date()));
  const [cffPorteValor, setCffPorteValor] = useState<string>(String(council.pafValorPorteRemessaCff ?? 93.80));
  const [cffPortePago, setCffPortePago] = useState(true);
  const [cffDataRemessa, setCffDataRemessa] = useState(toYmd(new Date()));
  const [cffOficioRemessa, setCffOficioRemessa] = useState('');
  const [cffResultadoJulgamento, setCffResultadoJulgamento] = useState<'PROCEDENTE' | 'IMPROCEDENTE'>('IMPROCEDENTE');

  // Devolução para setor anterior & Edição inline de etapas concluídas
  const [showDevolucaoPanel, setShowDevolucaoPanel] = useState(false);
  const [devolucaoAlvo, setDevolucaoAlvo] = useState<PafEtapaId | ''>('');
  const [devolucaoMotivo, setDevolucaoMotivo] = useState('');
  const [editingEtapaId, setEditingEtapaId] = useState<PafEtapaId | null>(null);
  const [editDraft, setEditDraft] = useState<Record<string, any>>({});

  // Diligência Digital (Relator <-> Setores)
  const [showDiligenciaRelatorBox, setShowDiligenciaRelatorBox] = useState(false);
  const [diligenciaSetorDest, setDiligenciaSetorDest] = useState<PafDiligenciaSetorDestino>('');
  const [diligenciaQuestionamento, setDiligenciaQuestionamento] = useState('');
  const [dilRespostaTexto, setDilRespostaTexto] = useState('');
  const [dilRespostaAnexos, setDilRespostaAnexos] = useState<{ nome: string; tamanho: number; tipo: string; url?: string }[]>([]);

  useEffect(() => {
    if (setoresOrganizacionais.length === 0) {
      if (!diligenciaSetorDest) setDiligenciaSetorDest('FISCALIZACAO');
      return;
    }
    const exists = setoresOrganizacionais.some(s => s.nome === diligenciaSetorDest || s.id === diligenciaSetorDest);
    if (!exists) {
      const def =
        setoresOrganizacionais.find(s => /fiscal|defis/i.test(s.nome) || (s.codigo || '').toUpperCase().includes('FISC')) ||
        setoresOrganizacionais[0];
      setDiligenciaSetorDest(def.nome);
    }
  }, [setoresOrganizacionais, diligenciaSetorDest]);

  // Etapa 6: Dívida Ativa / Modelo G Interativo (Jurídico — 120d CDA)
  const [cdaNumeroEdit, setCdaNumeroEdit] = useState('');
  const [cdaDataEdit, setCdaDataEdit] = useState(toYmd(new Date()));
  const [acaoExecucaoEdit, setAcaoExecucaoEdit] = useState('');
  const [cdaObsJuridicoEdit, setCdaObsJuridicoEdit] = useState('');

  // Sync defaults when PAF changes
  useEffect(() => {
    if (!paf) return;
    if (reincidencia) {
      setValorMultaEdit(String(paf.valorMulta ?? reincidencia.valorMultaSugerido));
      setGrauMultaEdit(paf.grauMulta ?? reincidencia.grauMulta);
    }
    const hojeBr = new Date().toLocaleDateString('pt-BR');
    setObsPadraoSiscon(
      paf.observacaoPadraoSiscon ||
      `NOTIFICAÇÃO GERADA EM ${hojeBr} - INDEFERIDO.${paf.defesaProtocoloNumero ? ` PROT ${paf.defesaProtocoloNumero}` : ' SEM DEFESA'}`
    );
    setDefesaRtNome(paf.rtNome || '');
    setDefesaRtInscricao(paf.rtInscricao || '');
    setRelatorId(paf.conselheiroRelatorId || '');
    setRelatorNome(paf.conselheiroRelatorNome || '');
    setVotoRelatorTexto(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto || '');
    setDeclaracaoNaoImpedimento(Boolean(paf.modeloD?.declaracaoNaoImpedimento));
    setMotivoDeferimento(paf.modeloD?.motivoDeferimento || '');
    if (paf.modeloD?.votoConclusao) {
      setPlenariaResultado(paf.modeloD.votoConclusao);
    }
    setModBQ1(paf.modeloB?.quesito1EstabelecimentoRegular || 'SIM');
    setModBQ2(paf.modeloB?.quesito2Prazo5DiasRespeitado || 'SIM');
    setModBQ5(paf.modeloB?.quesito5RepresentatividadeComprovada || 'SIM');
    setModBQ7(paf.modeloB?.quesito7FatoRegularizadoPosteriormente || 'NAO');
    setModBResumo(paf.modeloB?.resumoInstrucao || '');

    // Pré-preenche se devolvido ou já existente
    setDefesaProtocoloNumero(paf.defesaProtocoloNumero || '');
    setDefesaDataProtocolo(paf.defesaDataProtocolo || toYmd(new Date()));
    setDefesaRepresentante(paf.defesaRepresentanteLegal || '');
    setDefesaProcuracao(Boolean(paf.defesaProcuracaoAnexada));
    setDefesaMotivos(paf.defesaMotivosFatoDireito || '');
    setDefesaDiligencias(paf.defesaPedidoDiligencias || '');
    setAdRefObservacao(paf.modeloA?.observacoes || '');
    setAdRefReuniao(paf.modeloA?.homologacaoPlenariaReuniao || '');
    if (paf.modeloA?.dataAdReferendum) setAdRefData(paf.modeloA.dataAdReferendum);
    setAdRefAssinatura(paf.modeloA?.assinaturaDataUrl);
    setParecerTexto(paf.parecerJuridicoTexto || '');
    if (
      paf.parecerJuridicoSugestao === 'INDEFERIMENTO' ||
      paf.parecerJuridicoSugestao === 'DEFERIMENTO' ||
      paf.parecerJuridicoSugestao === 'DILIGENCIA'
    ) {
      setParecerSugestao(paf.parecerJuridicoSugestao);
    }
    const returnedToDiretoriaFromDiligencia =
      paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA' &&
      (paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
        Boolean(paf.modeloC?.respostaDiligenciaFiscalizacao) ||
        Boolean(paf.etapasStatus?.ETAPA_DIRETORIA_RELATOR?.devolvidoParaAlteracao));

    setDiretoriaDecisao(
      returnedToDiretoriaFromDiligencia
        ? 'DESIGNAR_RELATOR'
        : (paf.modeloC?.diretoriaDecisao || 'DESIGNAR_RELATOR')
    );
    setDespachoDiretoriaTexto(
      returnedToDiretoriaFromDiligencia ? '' : (paf.modeloC?.despachoDiretoriaTexto || '')
    );
    setDiligenciasTexto(
      returnedToDiretoriaFromDiligencia ? '' : (paf.diligenciasDeterminadas || '')
    );
    setModeloCAssinatura(
      returnedToDiretoriaFromDiligencia ? undefined : paf.modeloC?.assinaturaDataUrl
    );
    setRespostaDiligenciaDirTexto('');
    setModeloDAssinatura(paf.modeloD?.assinaturaDataUrl);
    setModeloEPresAssinatura(paf.modeloE?.assinaturaPresidenteDataUrl || council.assinaturaPresidenteUrl || undefined);
    setModeloESecAssinatura(paf.modeloE?.assinaturaSecretarioDataUrl || council.assinaturaSecretarioGeralUrl || undefined);
    setArt32Assinatura(paf.suspensaoDiretoriaArt32?.assinaturaDataUrl);
    setPlenariaReuniao(paf.modeloE?.numeroReuniaoPlenaria || '');
    setPlenariaPlacar(paf.modeloE?.placarVotacao || '');
    setArNumero(paf.arNumeroRegistro || '');
    if (paf.arDataPostagem) setArDataPostagem(paf.arDataPostagem);
    if (paf.arDataJuntada) setArDataJuntada(paf.arDataJuntada);
    setEditingEtapaId(null);
    setShowDevolucaoPanel(false);
    setShowDiligenciaRelatorBox(false);
    setDiligenciaQuestionamento('');
    setDilRespostaTexto('');
    setDilRespostaAnexos([]);
    setCdaNumeroEdit(paf.modeloG?.cdaNumero || cobrancaVinculada?.numeroCDA || '');
    setCdaDataEdit(paf.modeloG?.dataInscricaoDividaAtiva || cobrancaVinculada?.dataCDA || toYmd(new Date()));
    setAcaoExecucaoEdit(paf.modeloG?.acaoExecucaoNumero || cobrancaVinculada?.numeroProcessoJudicial || '');
    setCdaObsJuridicoEdit(paf.modeloG?.observacoesJuridico || '');
  }, [paf?.id, paf?.faseAtual]);

  if (!paf) return null;

  const meta = FASES_PAF_META[paf.faseAtual];
  const setorAtualInfo = resolveSetorAtualPAF(paf);
  const respAtualInfo = resolveResponsavelAtualPAF(paf, diretoriaDocs);
  const macroEtapaInfo = getMacroEtapaPAF(paf);

  const lockDefesa = getEtapaLockState(paf, 'ETAPA_DEFESA', userAccess, currentUser);
  const lockInstrucao = getEtapaLockState(paf, 'ETAPA_INSTRUCAO', userAccess, currentUser);
  const lockAdRef = getEtapaLockState(paf, 'ETAPA_AD_REFERENDUM', userAccess, currentUser);
  const lockJuridico = getEtapaLockState(paf, 'ETAPA_PARECER_JURIDICO', userAccess, currentUser);
  const lockDirRelator = getEtapaLockState(paf, 'ETAPA_DIRETORIA_RELATOR', userAccess, currentUser);
  const lockVotoRelator = getEtapaLockState(paf, 'ETAPA_VOTO_RELATOR', userAccess, currentUser);
  const lockDiligencia = getEtapaLockState(paf, 'ETAPA_DILIGENCIA_SETORIAL', userAccess, currentUser);
  const lockPlenaria = getEtapaLockState(paf, 'ETAPA_PLENARIA', userAccess, currentUser);
  const lockMulta = getEtapaLockState(paf, 'ETAPA_NOTIFICACAO_MULTA', userAccess, currentUser);
  const lockAr = getEtapaLockState(paf, 'ETAPA_JUNTADA_AR', userAccess, currentUser);
  const lockPosAr = getEtapaLockState(paf, 'ETAPA_POS_AR_CFF', userAccess, currentUser);
  const lockResCff = getEtapaLockState(paf, 'ETAPA_RESULTADO_CFF', userAccess, currentUser);
  const lockTesouraria = getEtapaLockState(paf, 'ETAPA_TESOURARIA', userAccess, currentUser);
  const lockDividaAtiva = getEtapaLockState(paf, 'ETAPA_DIVIDA_ATIVA', userAccess, currentUser);

  const activeDiligencia = getActiveDiligenciaPaf(paf);
  const lastAnsweredDiligencia = (paf.diligenciasRelator || []).find(d => d.status === 'RESPONDIDA_DEVOLVIDA');

  const canConfirmarCiencia =
    userAccess.isFullAdminOverride ||
    userAccess.competencias.includes('FISCALIZACAO') ||
    userAccess.competencias.includes('SECRETARIA_PLENARIO');

  const canQuickForward =
    viewerContext === 'INTERNO' &&
    (userAccess.isFullAdminOverride ||
      userAccess.competencias.includes('FISCALIZACAO') ||
      (paf.faseAtual === 'AGUARDANDO_PARECER_JURIDICO' && userAccess.competencias.includes('JURIDICO')));

  const canReturnPrev = canUserReturnPreviousStage(paf, userAccess, currentUser);
  const etapasDevolviveis = canReturnPrev ? getEtapasAnterioresDevolviveis(paf) : [];

  const pendingDevolutivas = getPendingDevolutivasCienciaPaf(paf);
  const acknowledgedDevolutivas = (paf.devolutivasCiencia || []).filter(d => !d.pendenteCiencia);
  const requiresCienciaDevolutiva = pendingDevolutivas.length > 0;
  const canConfirmarDevolutiva = pendingDevolutivas.some(d =>
    canUserGiveCienciaDevolutiva(paf, d, userAccess, currentUser)
  );

  const ensureCienciaDevolutiva = (): boolean => {
    if (!requiresCienciaDevolutiva) return true;
    toastService.warning(
      'Ciência Obrigatória na Devolutiva',
      'Confirme a ciência na devolutiva destacada no topo desta tela antes de tramitar ou alterar esta etapa.'
    );
    return false;
  };

  const handleConfirmarCienciaDevolutiva = (devolutivaId?: string) => {
    const targetItems = devolutivaId
      ? pendingDevolutivas.filter(d => d.id === devolutivaId)
      : pendingDevolutivas;
    const allowed = targetItems.some(d =>
      canUserGiveCienciaDevolutiva(paf, d, userAccess, currentUser)
    );
    if (!allowed) {
      toastService.error(
        'Competência Restrita',
        'A ciência na devolutiva deve ser confirmada pelo setor ou relator destinatário do retorno (ou administrador).'
      );
      return;
    }
    const clone = clonePaf();
    const res = registrarCienciaDevolutivaPAF(clone, {
      devolutivaId,
      usuario: usuarioNome,
      setorLabel: userAccess.setorLabel
    });
    if (!res.ok) return;
    storageService.savePaf(clone);
    toastService.success(
      res.count > 1 ? 'Ciências Registradas!' : 'Ciência Registrada!',
      res.count > 1
        ? `${res.count} devolutivas confirmadas. A tramitação desta etapa foi liberada.`
        : 'Ciência na devolutiva confirmada. A tramitação desta etapa foi liberada.'
    );
  };

  const denyEtapaAction = (etapaId: PafEtapaId) => {
    const etapaMeta = PAF_ETAPAS_MAP[etapaId];
    const msg = `Ação exclusiva do setor: ${etapaMeta.setorResponsavelLabel}. Você possui acesso somente leitura nesta etapa.`;
    toastService.error('Competência Restrita', msg);
  };

  const clonePaf = (): ProcessoAdministrativoFiscal => ({
    ...paf,
    motivosInfracao: [...(paf.motivosInfracao || [])],
    defesaAnexos: [...(paf.defesaAnexos || [])],
    pecasProcessuais: [...(paf.pecasProcessuais || [])],
    movimentacoes: [...(paf.movimentacoes || [])]
  });

  const handleUploadDefesaAnexo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        setDefesaAnexos(prev => [
          ...prev,
          {
            nome: file.name,
            tamanho: file.size,
            tipo: file.type || 'application/octet-stream',
            url: typeof reader.result === 'string' ? reader.result : undefined
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  // --- ACTION HANDLERS ---

  const handleSelectProtocoloExistente = (protId: string) => {
    setDefesaProtocoloId(protId);
    const found = protocolos.find((pr: any) => pr.id === protId);
    if (found) {
      setDefesaProtocoloNumero(found.numeroProtocolo || '');
      if (found.dataAbertura) {
        setDefesaDataProtocolo(parseAnyDateToYmd(found.dataAbertura));
      }
      setDefesaRepresentante(found.interessado || '');
    }
  };

  const handleConfirmarCienciaDefesaOnline = () => {
    if (!canConfirmarCiencia) {
      toastService.error('Competência Restrita', 'Apenas Fiscalização ou Secretaria do Plenário pode confirmar ciência.');
      return;
    }
    const clone = clonePaf();
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: meta.setorResponsavel,
      faseNova: clone.faseAtual,
      situacao: 'DEFESA ONLINE RECEBIDA E ANALISADA',
      descricao: `Funcionário ${usuarioNome} confirmou ciência/recebimento da Defesa Administrativa online (Prot. ${clone.defesaProtocoloNumero || 'N/I'}).`,
      usuario: usuarioNome,
      tipoMovimento: 'CIENCIA'
    });
    storageService.savePaf(clone);
    toastService.success('Ciência Confirmada!', 'O alerta visual amarelo deste PAF foi concluído.');
  };

  const handleConfirmarCienciaNovoAuto = () => {
    if (!canConfirmarCiencia) {
      toastService.error('Competência Restrita', 'Apenas Fiscalização ou Secretaria do Plenário pode confirmar ciência.');
      return;
    }
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;
    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Fiscalização Eletrônica',
      setorDestino: meta.setorResponsavel,
      faseNova: clone.faseAtual,
      situacao: 'NOVO AUTO CONFERIDO PELO SETOR',
      descricao: `Funcionário ${usuarioNome} confirmou ciência/conferência do novo PAF instaurado a partir do Auto de Infração ${clone.numeroAutoInfracao} (Termo ${clone.numeroTermo}).`,
      usuario: usuarioNome,
      tipoMovimento: 'CIENCIA'
    });
    storageService.savePaf(clone);
    toastService.success('Conferência Registrada!', 'O alerta visual azul deste novo PAF foi concluído.');
  };

  const handleRegistrarDefesaAnexoI = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockDefesa.canActNow) {
      denyEtapaAction('ETAPA_DEFESA');
      return;
    }
    if (!defesaMotivos.trim()) {
      toastService.warning('Campo Obrigatório', 'Informe os motivos de fato e de direito apresentados na defesa.');
      return;
    }

    const protNum = defesaProtocoloNumero.trim() || `PROT-DEF-${new Date().getFullYear()}/${String(Math.floor(100 + Math.random() * 899))}`;
    const classif = classificarDefesaPorData(defesaDataProtocolo, paf.dataFimPrazoDefesa);
    const clone = clonePaf();

    clone.classificacaoDefesa = classif;
    clone.justificativaDefesa = classif === 'TEMPESTIVA' ? 'TEMPESTIVA_EM_ANALISE' : 'INTEMPESTIVA';
    clone.defesaProtocoloId = defesaProtocoloId || undefined;
    clone.defesaProtocoloNumero = protNum;
    clone.defesaDataProtocolo = defesaDataProtocolo;
    clone.defesaRepresentanteLegal = defesaRepresentante.trim() || paf.empresaRazaoSocial;
    clone.defesaProcuracaoAnexada = defesaProcuracao;
    clone.defesaProfissionalNome = defesaRtNome.trim() || undefined;
    clone.defesaProfissionalInscricao = defesaRtInscricao.trim() || undefined;
    clone.defesaMotivosFatoDireito = defesaMotivos.trim();
    clone.defesaPedidoDiligencias = defesaDiligencias.trim() || undefined;
    clone.defesaAnexos = defesaAnexos;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO I',
      titulo: `ANEXO I — Defesa Administrativa (${classif}) — Prot. ${protNum}`,
      conteudoResumo: `Defesa protocolada em ${ymdToBr(defesaDataProtocolo)} (${classif}). Representante: ${clone.defesaRepresentanteLegal}. Motivos: ${clone.defesaMotivosFatoDireito}`,
      conteudoCompletoHtml: `
        ${buildCabecalhoConselho(council, 'ANEXO I — FORMULÁRIO DIGITAL DE DEFESA ADMINISTRATIVA')}
        <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(clone.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Auto de Infração:</strong> ${escapeHtml(clone.numeroAutoInfracao)}</p>
        <p style="font-size: 9.5pt;"><strong>Protocolo:</strong> ${escapeHtml(protNum)} em ${escapeHtml(ymdToBr(defesaDataProtocolo))} — <strong>Classificação Automática (Prazo 5d até ${escapeHtml(ymdToBr(clone.dataFimPrazoDefesa))}): ${classif}</strong></p>
        <p style="font-size: 9.5pt;"><strong>Representante Legal:</strong> ${escapeHtml(clone.defesaRepresentanteLegal)} ${defesaProcuracao ? '(Procuração anexada)' : ''}</p>
        ${clone.defesaProfissionalNome ? `<p style="font-size: 9.5pt;"><strong>Farmacêutico RT / Envolvido:</strong> ${escapeHtml(clone.defesaProfissionalNome)} (${escapeHtml(clone.defesaProfissionalInscricao || '')})</p>` : ''}
        <div style="margin-top: 10px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
          <strong>Razões de Fato e de Direito:</strong>
          <p style="margin-top: 6px; font-size: 9.5pt;">${escapeHtml(clone.defesaMotivosFatoDireito)}</p>
          ${clone.defesaPedidoDiligencias ? `<p style="margin-top: 8px; font-size: 9pt;"><strong>Pedido de Diligências:</strong> ${escapeHtml(clone.defesaPedidoDiligencias)}</p>` : ''}
        </div>
      `,
      assinadoPor: `${clone.defesaRepresentanteLegal} (Recebido por ${usuarioNome})`,
      setorResponsavel: 'Protocolo / Fiscalização',
      anexosArquivos: defesaAnexos
    });

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: 'Setor de Fiscalização (Instrução)',
      faseNova: 'AGUARDANDO_INSTRUCAO',
      situacao: `DEFESA ${classif}`,
      descricao: `Defesa ANEXO I registrada (Prot. ${protNum} em ${ymdToBr(defesaDataProtocolo)}), classificada como ${classif}. Prazo de instrução (${clone.isInterior ? '30d Interior' : '15d Capital'}) até ${ymdToBr(clone.dataLimiteInstrucao)}.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_DEFESA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_DEFESA',
      usuario: usuarioNome,
      setorOrigem: userAccess.setorLabel,
      encaminhadoParaSetor: 'Setor de Fiscalização (Instrução — Modelo B)',
      encaminhadoParaCompetencia: 'FISCALIZACAO',
      faseDestino: 'AGUARDANDO_INSTRUCAO',
      movSeq: mov.seq
    });

    if (clone.etapasStatus?.ETAPA_INSTRUCAO?.concluida) {
      reopenEtapaStatus(clone, 'ETAPA_INSTRUCAO', {
        motivo: `Nova juntada/atualização na Etapa de Defesa (Prot. ${protNum}).`,
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
    }

    storageService.savePaf(clone);
    toastService.success('Defesa Registrada!', `Defesa classificada automaticamente como ${classif} e encaminhada para Instrução.`);
  };

  const handleEncerrarSemDefesa = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockDefesa.canActNow) {
      denyEtapaAction('ETAPA_DEFESA');
      return;
    }
    const clone = clonePaf();
    clone.classificacaoDefesa = 'SEM_DEFESA';
    clone.justificativaDefesa = 'SEM JUSTIFICATIVA';
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'CERT_PRAZO',
      titulo: 'Certidão de Decurso de Prazo Sem Defesa',
      conteudoResumo: `Certifica-se que o prazo de 5 dias contínuos de defesa (${ymdToBr(clone.dataInicioPrazoDefesa)} a ${ymdToBr(clone.dataFimPrazoDefesa)}) transcorreu in albis, sem protocolo de defesa administrativa. Enquadrado como SEM JUSTIFICATIVA (Seção 7.6 POP 002).`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Setor de Fiscalização'
    });

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: 'Setor de Fiscalização (Instrução)',
      faseNova: 'AGUARDANDO_INSTRUCAO',
      situacao: 'SEM DEFESA (SEM JUSTIFICATIVA)',
      descricao: `Prazo de 5 dias encerrado sem manifestação da empresa autuada. Apto à instrução para Homologação "Ad Referendum".`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_DEFESA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_DEFESA',
      usuario: usuarioNome,
      setorOrigem: userAccess.setorLabel,
      encaminhadoParaSetor: 'Setor de Fiscalização (Instrução — Modelo B)',
      encaminhadoParaCompetencia: 'FISCALIZACAO',
      faseDestino: 'AGUARDANDO_INSTRUCAO',
      movSeq: mov.seq
    });

    if (clone.etapasStatus?.ETAPA_INSTRUCAO?.concluida) {
      reopenEtapaStatus(clone, 'ETAPA_INSTRUCAO', {
        motivo: 'Decurso de prazo sem defesa certificado.',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
    }

    storageService.savePaf(clone);
    toastService.info('Prazo Encerrado Sem Defesa', 'PAF avançado para Instrução Digital.');
  };

  const handleEncaminharRapido = (destino: 'DIRETORIA_AD_REF' | 'DIRETORIA_RELATOR' | 'PLENARIO') => {
    if (!ensureCienciaDevolutiva()) return;
    if (!canQuickForward) {
      toastService.error('Competência Restrita', 'Você não possui permissão para encaminhamento rápido nesta fase do PAF.');
      return;
    }
    const clone = clonePaf();
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    const dataHojeYmd = toYmd(new Date());

    const etapaAtualOrigem: PafEtapaId | undefined =
      paf.faseAtual === 'AGUARDANDO_INSTRUCAO'
        ? 'ETAPA_INSTRUCAO'
        : paf.faseAtual === 'AGUARDANDO_PARECER_JURIDICO'
        ? 'ETAPA_PARECER_JURIDICO'
        : paf.faseAtual === 'PRAZO_DEFESA'
        ? 'ETAPA_DEFESA'
        : undefined;

    if (destino === 'DIRETORIA_AD_REF') {
      clone.passoAtual = 4;
      clone.modeloC = {
        ...(clone.modeloC || {}),
        dataEnvioFiscalizacao: dataHojeYmd,
        usuarioEnvioFiscalizacao: usuarioNome,
        motivoEnvio: 'HOMOLOGACAO',
        resumoFiscalizacao: `Encaminhado à Diretoria para Homologação Ad Referendum (Modelo A).`
      };
      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'Diretoria (Portal Diretoria — Ad Referendum)',
        faseNova: 'AGUARDANDO_AD_REFERENDUM',
        situacao: 'ENCAMINHADO À DIRETORIA',
        descricao: `PAF encaminhado à Diretoria por ${usuarioNome} para apreciação Ad Referendum.`,
        usuario: usuarioNome,
        etapaId: etapaAtualOrigem,
        tipoMovimento: 'AVANCO'
      });
      if (etapaAtualOrigem) {
        markEtapaConcluida(clone, {
          etapaId: etapaAtualOrigem,
          usuario: usuarioNome,
          setorOrigem: userAccess.setorLabel,
          encaminhadoParaSetor: 'Diretoria Executiva (Ad Referendum — Modelo A)',
          encaminhadoParaCompetencia: 'DIRETORIA',
          faseDestino: 'AGUARDANDO_AD_REFERENDUM',
          movSeq: mov.seq
        });
      }
      reopenEtapaStatus(clone, 'ETAPA_AD_REFERENDUM', {
        motivo: 'Encaminhado à Diretoria para Homologação Ad Referendum (Modelo A).',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
      storageService.savePaf(clone);
      toastService.success('Encaminhado à Diretoria!', 'Disponível na fila da Diretoria para Homologação Ad Referendum.');
      return;
    }

    if (destino === 'DIRETORIA_RELATOR') {
      const veioDeDiligenciaDir = clone.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA';
      const nowStr = new Date().toLocaleString('pt-BR');
      const respText =
        respostaDiligenciaDirTexto.trim() ||
        modBResumo.trim() ||
        (veioDeDiligenciaDir
          ? 'Diligência da Diretoria atendida pela Fiscalização e devolvida para designação de Relator.'
          : 'Encaminhado à Diretoria (Modelo C) para designação de Conselheiro Relator.');

      clone.passoAtual = 5;
      clone.modeloC = {
        ...(clone.modeloC || {}),
        dataEnvioFiscalizacao: dataHojeYmd,
        dataRetornoFiscalizacao: veioDeDiligenciaDir ? nowStr : clone.modeloC?.dataRetornoFiscalizacao,
        respostaDiligenciaFiscalizacao: veioDeDiligenciaDir ? respText : clone.modeloC?.respostaDiligenciaFiscalizacao,
        respondidoDiligenciaPor: veioDeDiligenciaDir ? usuarioNome : clone.modeloC?.respondidoDiligenciaPor,
        respondidoDiligenciaEm: veioDeDiligenciaDir ? nowStr : clone.modeloC?.respondidoDiligenciaEm,
        usuarioEnvioFiscalizacao: usuarioNome,
        motivoEnvio: 'DESIGNACAO_RELATOR',
        resumoFiscalizacao: respText
      };
      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'Diretoria (Portal Diretoria — Designar Relator)',
        faseNova: 'AGUARDANDO_RELATOR_DIRETORIA',
        situacao: veioDeDiligenciaDir ? 'DILIGÊNCIA ATENDIDA — RETORNO À DIRETORIA' : 'ENCAMINHADO À DIRETORIA (MODELO C)',
        descricao: veioDeDiligenciaDir
          ? `Diligência atendida por ${usuarioNome}: ${respText}`
          : `PAF encaminhado à Diretoria por ${usuarioNome} para designação de Conselheiro Relator.`,
        usuario: usuarioNome,
        etapaId: etapaAtualOrigem,
        tipoMovimento: 'AVANCO'
      });
      if (etapaAtualOrigem) {
        markEtapaConcluida(clone, {
          etapaId: etapaAtualOrigem,
          usuario: usuarioNome,
          setorOrigem: userAccess.setorLabel,
          encaminhadoParaSetor: 'Diretoria Executiva (Designação de Relator — Modelo C)',
          encaminhadoParaCompetencia: 'DIRETORIA',
          faseDestino: 'AGUARDANDO_RELATOR_DIRETORIA',
          movSeq: mov.seq,
          skipAutoDevolutiva: veioDeDiligenciaDir,
          retornoResumo: respText
        });
      }
      if (veioDeDiligenciaDir) {
        registrarDevolutivaPendenteCiencia(clone, {
          tipo: 'DILIGENCIA_DIRETORIA',
          titulo: 'Retorno de Diligência Solicitada pela Diretoria',
          setorOrigem: userAccess.setorLabel,
          setorDestino: 'Diretoria Executiva (Modelo C)',
          destinoCompetencia: 'DIRETORIA',
          solicitanteCompetencia: 'DIRETORIA',
          etapaOrigem: etapaAtualOrigem || 'ETAPA_INSTRUCAO',
          etapaDestino: 'ETAPA_DIRETORIA_RELATOR',
          solicitacaoOriginal: clone.diligenciasDeterminadas || clone.modeloC?.despachoDiretoriaTexto,
          respostaTexto: respText,
          respondidoPor: usuarioNome,
          respondidoEm: nowStr
        });
      }
      reopenEtapaStatus(clone, 'ETAPA_DIRETORIA_RELATOR', {
        motivo: respText,
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
      storageService.savePaf(clone);
      toastService.success('Encaminhado à Diretoria!', 'Disponível no Portal da Diretoria para designação de Relator (Modelo C).');
      return;
    }

    clone.passoAtual = 6;
    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: 'Plenário (Conselheiros)',
      faseNova: 'AGUARDANDO_PLENARIA',
      situacao: 'ENCAMINHADO AO PLENÁRIO',
      descricao: `PAF colocado em pauta do Plenário por ${usuarioNome}.`,
      usuario: usuarioNome,
      etapaId: etapaAtualOrigem,
      tipoMovimento: 'AVANCO'
    });
    if (etapaAtualOrigem) {
      markEtapaConcluida(clone, {
        etapaId: etapaAtualOrigem,
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Plenário (Conselheiros / Secretaria)',
        encaminhadoParaCompetencia: 'SECRETARIA_PLENARIO',
        faseDestino: 'AGUARDANDO_PLENARIA',
        movSeq: mov.seq
      });
    }
    if (clone.etapasStatus?.ETAPA_VOTO_RELATOR?.concluida) {
      reopenEtapaStatus(clone, 'ETAPA_VOTO_RELATOR', {
        motivo: 'PAF encaminhado novamente ao Plenário.',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
    }
    if (clone.etapasStatus?.ETAPA_PLENARIA?.concluida) {
      reopenEtapaStatus(clone, 'ETAPA_PLENARIA', {
        motivo: 'PAF encaminhado novamente ao Plenário.',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel
      });
    }
    storageService.savePaf(clone);
    toastService.success('Encaminhado ao Plenário!', 'Disponível no Portal do Conselheiro e em Pauta & Julgamento do Plenário.');
  };

  const handleConcluirInstrucaoAnexoII = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockInstrucao.canActNow) {
      denyEtapaAction('ETAPA_INSTRUCAO');
      return;
    }
    if (!reincidencia) return;
    const clone = clonePaf();
    const isSemOuIntempestiva =
      clone.classificacaoDefesa === 'SEM_DEFESA' ||
      clone.classificacaoDefesa === 'INTEMPESTIVA' ||
      clone.classificacaoDefesa === 'AGUARDANDO_PRAZO';

    const proximaFase: FasePAF = isSemOuIntempestiva
      ? 'AGUARDANDO_AD_REFERENDUM'
      : 'AGUARDANDO_RELATOR_DIRETORIA';

    const destinoLabel = isSemOuIntempestiva
      ? 'À Diretoria — Para Homologação "Ad Referendum" (Modelo A — Sem Defesa / Defesa Intempestiva)'
      : 'À Diretoria — Para Despacho (Modelo C) e Designação Direta de Conselheiro Relator (Rito 2 — Defesa Tempestiva)';

    const natUpper = (clone.naturezaInfracao || '').toUpperCase();
    const modeloBData: PafModeloBData = {
      ...(clone.modeloB || {}),
      autuacaoArt24SemRt: natUpper.includes('SEM RT') || natUpper.includes('SEM RESPONS'),
      autuacaoArt24SemRegistro: natUpper.includes('ILEGAL') || natUpper.includes('INSCRI'),
      autuacaoArt24AusenciaRt: natUpper.includes('AUSEN') || natUpper.includes('SUBSTIT') || natUpper.includes('CHI'),
      quesito1EstabelecimentoRegular: modBQ1,
      quesito2Prazo5DiasRespeitado: modBQ2,
      quesito3DefesaApresentada: clone.classificacaoDefesa === 'SEM_DEFESA' ? 'NAO' : 'SIM',
      quesito4DefesaTempestiva:
        clone.classificacaoDefesa === 'TEMPESTIVA'
          ? 'TEMPESTIVA'
          : clone.classificacaoDefesa === 'INTEMPESTIVA'
          ? 'INTEMPESTIVA'
          : 'SEM_DEFESA',
      quesito5RepresentatividadeComprovada: modBQ5,
      quesito6ReincidenciaApurada: reincidencia.reincidenciaVerificada,
      quesito7FatoRegularizadoPosteriormente: modBQ7,
      resumoInstrucao: modBResumo.trim() || undefined,
      destinoEncaminhamento: isSemOuIntempestiva ? 'AD_REFERENDUM_DIRETORIA' : 'DIRETORIA_RELATOR',
      emitidoPor: usuarioNome,
      emitidoEm: toYmd(new Date())
    };

    clone.modeloB = modeloBData;
    clone.passoAtual = isSemOuIntempestiva ? 4 : 5;
    clone.dataInstrucao = new Date().toLocaleString('pt-BR');
    clone.instruidoPor = usuarioNome;
    clone.reincidenciaVerificada = reincidencia.reincidenciaVerificada;
    clone.quantidadeMultas5Anos = reincidencia.quantidadeMultas5Anos;
    clone.grauMulta = reincidencia.grauMulta;
    clone.valorMulta = reincidencia.valorMultaSugerido;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    if (!isSemOuIntempestiva) {
      const veioDeDiligenciaDir = clone.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA';
      const nowStr = new Date().toLocaleString('pt-BR');
      const retornoTexto =
        respostaDiligenciaDirTexto.trim() ||
        modBResumo.trim() ||
        `Rito 2 — Defesa Tempestiva instruída via Modelo B e encaminhada diretamente à Diretoria para designação de Conselheiro Relator.`;

      clone.modeloC = {
        ...(clone.modeloC || {}),
        dataEnvioFiscalizacao: toYmd(new Date()),
        dataRetornoFiscalizacao: veioDeDiligenciaDir ? nowStr : clone.modeloC?.dataRetornoFiscalizacao,
        respostaDiligenciaFiscalizacao: veioDeDiligenciaDir ? retornoTexto : clone.modeloC?.respostaDiligenciaFiscalizacao,
        respondidoDiligenciaPor: veioDeDiligenciaDir ? usuarioNome : clone.modeloC?.respondidoDiligenciaPor,
        respondidoDiligenciaEm: veioDeDiligenciaDir ? nowStr : clone.modeloC?.respondidoDiligenciaEm,
        usuarioEnvioFiscalizacao: usuarioNome,
        motivoEnvio: 'DESIGNACAO_RELATOR',
        resumoFiscalizacao: retornoTexto
      };
    }

    // Modelo B — Ficha de Instrução
    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO B',
      titulo: `MODELO B — Ficha de Instrução do Processo (${isSemOuIntempestiva ? 'Rito 1: Ad Referendum' : 'Rito 2: Direto ao Relator'})`,
      conteudoResumo: `Instrução concluída em ${clone.dataInstrucao}. Reincidência 5 anos: ${reincidencia.reincidenciaVerificada ? `${reincidencia.quantidadeMultas5Anos} multa(s) - ${reincidencia.grauMulta}ª Multa` : 'Primário (1ª Multa)'}. Encaminhamento: ${destinoLabel}.`,
      conteudoCompletoHtml: buildHtmlModeloB(clone, council, reincidencia),
      assinadoPor: usuarioNome,
      setorResponsavel: 'Setor de Fiscalização'
    });

    // Folha Relatório de Posição Financeira & Reincidência (5 anos)
    const abertos = lancamentosEmpresa.filter(l => l.status !== 'Pago' && l.status !== 'Cancelado');
    const totalAberto = abertos.reduce((s, l) => s + Number(l.valorTotal || 0), 0);
    adicionarPecaPaginada(clone, {
      codigoAnexo: 'POS_FIN_REINC',
      titulo: 'Certidão de Posição Financeira e Reincidência (Últimos 5 Anos)',
      conteudoResumo: `Situação financeira: ${abertos.length} débito(s) em aberto (R$ ${totalAberto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}). Histórico de multas em 5 anos: ${reincidencia.quantidadeMultas5Anos} ocorrência(s) — Enquadramento: ${reincidencia.grauMulta}ª Multa (Valor base R$ ${reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}).`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Setor de Fiscalização'
    });

    const setorDest = isSemOuIntempestiva
      ? 'Diretoria Executiva (Ad Referendum — Modelo A)'
      : 'Diretoria Executiva (Designação de Relator — Modelo C)';
    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor de Fiscalização',
      setorDestino: setorDest,
      faseNova: proximaFase,
      situacao: isSemOuIntempestiva ? 'AGUARDANDO AD REFERENDUM (MOD. A)' : 'AGUARDANDO RELATOR (DIRETORIA — MOD. C)',
      descricao: `Ficha de Instrução (MODELO B) e Certidão de Reincidência juntadas aos autos. ${destinoLabel}`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_INSTRUCAO',
      tipoMovimento: 'AVANCO'
    });

    const veioDeDiligenciaDirConcl = !isSemOuIntempestiva && clone.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA';
    const respostaFinalInstrucao =
      respostaDiligenciaDirTexto.trim() ||
      modBResumo.trim() ||
      destinoLabel;

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_INSTRUCAO',
      usuario: usuarioNome,
      setorOrigem: 'Setor de Fiscalização (DEFIS)',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: 'DIRETORIA',
      faseDestino: proximaFase,
      movSeq: mov.seq,
      skipAutoDevolutiva: veioDeDiligenciaDirConcl,
      retornoResumo: respostaFinalInstrucao
    });

    if (veioDeDiligenciaDirConcl) {
      registrarDevolutivaPendenteCiencia(clone, {
        tipo: 'DILIGENCIA_DIRETORIA',
        titulo: 'Retorno de Diligência Solicitada pela Diretoria',
        setorOrigem: 'Departamento de Fiscalização (DEFIS)',
        setorDestino: 'Diretoria Executiva (Modelo C)',
        destinoCompetencia: 'DIRETORIA',
        solicitanteCompetencia: 'DIRETORIA',
        etapaOrigem: 'ETAPA_INSTRUCAO',
        etapaDestino: 'ETAPA_DIRETORIA_RELATOR',
        solicitacaoOriginal: clone.diligenciasDeterminadas || clone.modeloC?.despachoDiretoriaTexto,
        respostaTexto: respostaFinalInstrucao,
        respondidoPor: usuarioNome,
        respondidoEm: clone.dataInstrucao || new Date().toLocaleString('pt-BR')
      });
    }

    reopenEtapaStatus(clone, isSemOuIntempestiva ? 'ETAPA_AD_REFERENDUM' : 'ETAPA_DIRETORIA_RELATOR', {
      motivo: respostaFinalInstrucao,
      usuario: usuarioNome,
      setorOrigem: 'Setor de Fiscalização (DEFIS)'
    });

    storageService.savePaf(clone);
    setRespostaDiligenciaDirTexto('');
    toastService.success(
      'Instrução Digital Concluída!',
      `Modelo B juntado e autos encaminhados à Diretoria (${isSemOuIntempestiva ? 'Ad Referendum — Mod. A' : 'Designação Direta de Relator — Mod. C'}).`
    );
  };

  const handleResponderDiligenciaDiretoria = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockInstrucao.canActNow) {
      denyEtapaAction('ETAPA_INSTRUCAO');
      return;
    }
    const resposta = respostaDiligenciaDirTexto.trim();
    if (!resposta) {
      toastService.warning('Resposta Obrigatória', 'Informe a manifestação/resposta técnica da Fiscalização para a diligência solicitada pela Diretoria.');
      return;
    }
    const clone = clonePaf();
    const nowStr = new Date().toLocaleString('pt-BR');
    const perguntaAnterior =
      clone.diligenciasDeterminadas ||
      clone.modeloC?.despachoDiretoriaTexto ||
      lockInstrucao.completionInfo.devolucaoMotivo ||
      'Diligência solicitada pela Diretoria Executiva';

    clone.passoAtual = 5;
    clone.dataInstrucao = nowStr;
    clone.instruidoPor = usuarioNome;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    clone.modeloC = {
      ...(clone.modeloC || {}),
      dataEnvioFiscalizacao: toYmd(new Date()),
      dataRetornoFiscalizacao: nowStr,
      respostaDiligenciaFiscalizacao: resposta,
      respondidoDiligenciaPor: usuarioNome,
      respondidoDiligenciaEm: nowStr,
      usuarioEnvioFiscalizacao: usuarioNome,
      motivoEnvio: 'DESIGNACAO_RELATOR',
      resumoFiscalizacao: resposta
    };

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'RESP. DILIG.',
      titulo: 'Resposta da Fiscalização à Diligência da Diretoria',
      conteudoResumo: `Solicitação da Diretoria: "${perguntaAnterior}". Resposta da Fiscalização (${usuarioNome}): ${resposta}`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Departamento de Fiscalização (DEFIS)'
    });

    const setorDest = 'Diretoria Executiva (Designação de Relator — Modelo C)';
    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Departamento de Fiscalização (DEFIS)',
      setorDestino: setorDest,
      faseNova: 'AGUARDANDO_RELATOR_DIRETORIA',
      situacao: 'DILIGÊNCIA ATENDIDA — RETORNO À DIRETORIA',
      descricao: `Fiscalização (${usuarioNome}) respondeu à diligência da Diretoria e reencaminhou os autos para Designação de Relator: ${resposta}`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_INSTRUCAO',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_INSTRUCAO',
      usuario: usuarioNome,
      setorOrigem: 'Departamento de Fiscalização (DEFIS)',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: 'DIRETORIA',
      faseDestino: 'AGUARDANDO_RELATOR_DIRETORIA',
      movSeq: mov.seq,
      skipAutoDevolutiva: true,
      retornoResumo: resposta
    });

    registrarDevolutivaPendenteCiencia(clone, {
      tipo: 'DILIGENCIA_DIRETORIA',
      titulo: 'Retorno de Diligência Solicitada pela Diretoria',
      setorOrigem: 'Departamento de Fiscalização (DEFIS)',
      setorDestino: 'Diretoria Executiva (Modelo C)',
      destinoCompetencia: 'DIRETORIA',
      solicitanteCompetencia: 'DIRETORIA',
      etapaOrigem: 'ETAPA_INSTRUCAO',
      etapaDestino: 'ETAPA_DIRETORIA_RELATOR',
      solicitacaoOriginal: perguntaAnterior,
      respostaTexto: resposta,
      respondidoPor: usuarioNome,
      respondidoEm: nowStr
    });

    reopenEtapaStatus(clone, 'ETAPA_DIRETORIA_RELATOR', {
      motivo: `Diligência respondida pela Fiscalização: ${resposta}`,
      usuario: usuarioNome,
      setorOrigem: 'Departamento de Fiscalização (DEFIS)'
    });

    storageService.savePaf(clone);
    setRespostaDiligenciaDirTexto('');
    toastService.success(
      'Diligência Respondida & Devolvida à Diretoria!',
      'O PAF retornou para a fila da Diretoria Executiva (Portal Diretoria e etapa Modelo C).'
    );
  };

  const handleHomologarAdReferendum = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockAdRef.canActNow) {
      denyEtapaAction('ETAPA_AD_REFERENDUM');
      return;
    }
    if (!adRefAssinatura) {
      toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital da Diretoria antes de concluir o Modelo A (Ad Referendum).');
      return;
    }
    const clone = clonePaf();
    clone.tipoDecisao = 'AD_REFERENDUM';
    clone.resultadoJulgamento = adRefResultado;
    clone.dataPlenaria = ymdToBr(adRefData);
    clone.numeroReuniaoPlenaria = adRefReuniao.trim() || `DIR-ADREF-${new Date().getFullYear()}`;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    const presidenteDoc = diretoriaDocs.presidente || council.presidente || usuarioNome || 'Presidência CRF';
    const nowStr = new Date().toLocaleString('pt-BR');
    clone.modeloA = {
      situacaoTipo: clone.classificacaoDefesa === 'INTEMPESTIVA' ? 'DEFESA_INTEMPESTIVA' : 'SEM_DEFESA',
      valorMultaMinimo: clone.valorMulta ?? council.pafValorMulta1 ?? 880,
      valorMultaMultiplicador: clone.grauMulta ?? 1,
      presidenteNome: presidenteDoc,
      dataAdReferendum: adRefData,
      homologacaoPlenariaReuniao: adRefReuniao.trim() || undefined,
      homologacaoPlenariaData: undefined,
      cienciaPlenarioPendente: true,
      despachoFinalDestino: adRefResultado === 'DEFERIDO' ? 'ARQUIVADO' : 'NOTIFICACAO_MULTA',
      observacoes: adRefObservacao.trim() || undefined,
      emitidoPor: usuarioNome,
      emitidoEm: toYmd(new Date()),
      assinaturaDataUrl: adRefAssinatura,
      assinadoPor: usuarioNome,
      assinadoEm: nowStr
    };

    if (adRefResultado === 'DEFERIDO') {
      clone.justificativaDefesa = 'ACATADA';
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Deferido via Homologação Ad Referendum (${clone.numeroReuniaoPlenaria}). Pendente apenas Simples Ciência do Plenário.`;
      clone.statusGeral = 'ARQUIVADO';
      clone.passoAtual = 15;
    } else {
      clone.justificativaDefesa = clone.classificacaoDefesa === 'INTEMPESTIVA' ? 'INTEMPESTIVA' : 'SEM JUSTIFICATIVA';
      clone.dataRetornoFiscalizacao = new Date().toLocaleDateString('pt-BR');
      clone.prazoNotificacaoMultaLimite = proximoDiaUtilYmd(
        addDaysYmd(toYmd(new Date()), Number(council.pafPrazoNotificacaoMultaDias ?? 15))
      );
      clone.passoAtual = 8;
    }

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO A',
      titulo: `MODELO A — Homologação "Ad Referendum" com Certidão (${adRefResultado})`,
      conteudoResumo: `Decisão "Ad Referendum" da Diretoria assinada digitalmente por ${usuarioNome} em ${clone.dataPlenaria}: ${adRefResultado}. Fiscalização liberada imediatamente; Simples Ciência pendente na próxima Ata do Plenário. ${adRefObservacao || ''}`,
      conteudoCompletoHtml: buildHtmlModeloA(clone, council, diretoriaDocs),
      assinadoPor: `${usuarioNome}`,
      setorResponsavel: 'Diretoria Executiva'
    });

    const faseDestino: FasePAF = adRefResultado === 'DEFERIDO' ? 'ARQUIVADO_DEFERIDO' : 'AGUARDANDO_NOTIFICACAO_MULTA';
    const setorDest =
      adRefResultado === 'DEFERIDO'
        ? 'Arquivo Digital (Deferido Ad Referendum) • Simples Ciência Plenário'
        : 'Setor de Fiscalização (Notificação de Multa 15d) + Simples Ciência Plenário';

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Diretoria Executiva',
      setorDestino: setorDest,
      faseNova: faseDestino,
      situacao: adRefResultado === 'DEFERIDO' ? 'ARQUIVADO — DEFERIDO AD REFERENDUM' : 'INDEFERIDO AD REFERENDUM — EMITIR MULTA',
      descricao:
        adRefResultado === 'DEFERIDO'
          ? `Auto de Infração deferido/arquivado em Homologação Ad Referendum por ${usuarioNome}. Encaminhado à pauta apenas para Simples Ciência do Plenário.`
          : `Homologado Ad Referendum pelo INDEFERIMENTO por ${usuarioNome}. Fiscalização liberada de imediato (15d até ${ymdToBr(clone.prazoNotificacaoMultaLimite)} para Notificação de Multa); registro de Simples Ciência pendente em Ata do Plenário.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_AD_REFERENDUM',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_AD_REFERENDUM',
      usuario: usuarioNome,
      setorOrigem: 'Diretoria Executiva',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: adRefResultado === 'DEFERIDO' ? undefined : 'FISCALIZACAO',
      faseDestino,
      movSeq: mov.seq
    });

    storageService.savePaf(clone);
    toastService.success(
      'Modelo A Assinado & Concluído!',
      adRefResultado === 'DEFERIDO'
        ? 'Arquivado e enviado para Simples Ciência do Plenário.'
        : 'Fiscalização liberada para Notificação de Multa (15d); Simples Ciência pendente em Plenário.'
    );
  };

  const handleEmitirParecerJuridico = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockJuridico.canActNow) {
      denyEtapaAction('ETAPA_PARECER_JURIDICO');
      return;
    }
    if (!parecerTexto.trim()) {
      toastService.warning('Parecer Vazio', 'Descreva a fundamentação do Parecer Jurídico.');
      return;
    }
    const clone = clonePaf();
    clone.parecerJuridicoTexto = parecerTexto.trim();
    clone.parecerJuridicoData = new Date().toLocaleString('pt-BR');
    clone.parecerJuridicoResponsavel = usuarioNome;
    clone.parecerJuridicoSugestao = parecerSugestao;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    clone.passoAtual = 5;
    clone.modeloC = {
      ...(clone.modeloC || {}),
      dataEnvioFiscalizacao: toYmd(new Date()),
      usuarioEnvioFiscalizacao: usuarioNome,
      motivoEnvio: parecerSugestao === 'DILIGENCIA' ? 'DILIGENCIA' : 'DESIGNACAO_RELATOR',
      resumoFiscalizacao: `Parecer Jurídico opinando por ${parecerSugestao}.`
    };

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO IV',
      titulo: `ANEXO IV — Parecer Jurídico (Sugestão: ${parecerSugestao})`,
      conteudoResumo: `Parecer emitido em ${clone.parecerJuridicoData} por ${usuarioNome}. Sugestão: ${parecerSugestao}. Síntese: ${clone.parecerJuridicoTexto}`,
      conteudoCompletoHtml: `
        ${buildCabecalhoConselho(council, 'ANEXO IV — PARECER DA PROCURADORIA / SETOR JURÍDICO')}
        <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(clone.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Autuado:</strong> ${escapeHtml(clone.empresaRazaoSocial)}</p>
        <p style="font-size: 9.5pt;"><strong>Classificação da Defesa:</strong> ${escapeHtml(clone.classificacaoDefesa)} &nbsp;|&nbsp; <strong>Sugestão Jurídica:</strong> ${escapeHtml(parecerSugestao)}</p>
        <div style="margin-top: 10px; padding: 12px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc; font-size: 10pt; line-height: 1.6;">
          ${escapeHtml(clone.parecerJuridicoTexto)}
        </div>
      `,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Setor Jurídico'
    });

    const setorDest = 'Diretoria Executiva (Designação de Relator — Modelo C)';
    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor Jurídico',
      setorDestino: setorDest,
      faseNova: 'AGUARDANDO_RELATOR_DIRETORIA',
      situacao: 'PARECER JURÍDICO EMITIDO',
      descricao: `Parecer Jurídico (ANEXO IV) opinando por ${parecerSugestao}. Enviado à Diretoria para designação de Conselheiro Relator (Modelo C).`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_PARECER_JURIDICO',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_PARECER_JURIDICO',
      usuario: usuarioNome,
      setorOrigem: 'Setor Jurídico / Procuradoria',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: 'DIRETORIA',
      faseDestino: 'AGUARDANDO_RELATOR_DIRETORIA',
      movSeq: mov.seq
    });

    reopenEtapaStatus(clone, 'ETAPA_DIRETORIA_RELATOR', {
      motivo: `Parecer Jurídico opinando por ${parecerSugestao}.`,
      usuario: usuarioNome,
      setorOrigem: 'Setor Jurídico / Procuradoria'
    });

    storageService.savePaf(clone);
    toastService.success('Parecer Jurídico Concluído!', 'PAF encaminhado à Diretoria.');
  };

  const handleDesignarRelatorDiretoria = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockDirRelator.canActNow) {
      denyEtapaAction('ETAPA_DIRETORIA_RELATOR');
      return;
    }
    const isBaixaDiligencia = diretoriaDecisao === 'BAIXAR_DILIGENCIA';
    const isRemessaPlenario = diretoriaDecisao === 'REMESSA_PLENARIO';
    const selectedCons = conselheirosAtivos.find(c => c.profissionalId === relatorId || c.id === relatorId);
    const resolvedNome = (selectedCons?.profissionalNome || relatorNome).trim();

    if (diretoriaDecisao === 'DESIGNAR_RELATOR' && !resolvedNome) {
      toastService.warning('Informe o Relator', 'Selecione um Conselheiro ativo ou informe o nome do Conselheiro Relator designado.');
      return;
    }
    const textoDiligenciaFinal = (diligenciasTexto || despachoDiretoriaTexto).trim();
    if (isBaixaDiligencia && !textoDiligenciaFinal) {
      toastService.warning('Informe a Diligência', 'Descreva a diligência solicitada ao Departamento de Fiscalização.');
      return;
    }
    if (!modeloCAssinatura) {
      toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital da Diretoria antes de emitir o Modelo C.');
      return;
    }
    const clone = clonePaf();
    const nextVotoSeq = council.pafProximoNumeroVoto ?? 1;
    const folhaVoto = clone.folhaVotoNumero || `${String(nextVotoSeq).padStart(3, '0')}/${new Date().getFullYear()}`;
    if (!isBaixaDiligencia && !clone.folhaVotoNumero) {
      storageService.updateCouncilConfig({ pafProximoNumeroVoto: nextVotoSeq + 1 });
    }

    const nowStr = new Date().toLocaleString('pt-BR');
    if (resolvedNome) {
      clone.conselheiroRelatorId = selectedCons?.profissionalId || clone.conselheiroRelatorId;
      clone.conselheiroRelatorCpf = selectedCons?.profissionalCpf || clone.conselheiroRelatorCpf;
      clone.conselheiroRelatorInscricao = selectedCons?.profissionalInscricao || clone.conselheiroRelatorInscricao;
      clone.conselheiroRelatorNome = resolvedNome;
      clone.conselheiroRelatorDataDesignacao = clone.conselheiroRelatorDataDesignacao || new Date().toLocaleDateString('pt-BR');
    }
    if (!isBaixaDiligencia) {
      clone.folhaVotoNumero = folhaVoto;
    }
    clone.diligenciasDeterminadas = isBaixaDiligencia ? textoDiligenciaFinal : undefined;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    clone.passoAtual = isBaixaDiligencia ? 3 : 6;

    const todayYmd = toYmd(new Date());
    clone.modeloC = {
      ...(clone.modeloC || {}),
      dataEnvioFiscalizacao: clone.modeloC?.dataEnvioFiscalizacao || todayYmd,
      usuarioEnvioFiscalizacao: clone.modeloC?.usuarioEnvioFiscalizacao || usuarioNome,
      motivoEnvio: isBaixaDiligencia ? 'DILIGENCIA' : 'DESIGNACAO_RELATOR',
      diretoriaDecisao,
      conselheiroRelatorId: isBaixaDiligencia ? undefined : (clone.conselheiroRelatorId || selectedCons?.profissionalId),
      conselheiroRelatorNome: isBaixaDiligencia ? undefined : resolvedNome || clone.conselheiroRelatorNome,
      diretorAssinanteNome: usuarioNome || diretoriaDocs.presidente,
      diretorAssinanteCargo: 'Diretoria Executiva',
      dataDespachoDiretoria: todayYmd,
      despachoDiretoriaTexto:
        despachoDiretoriaTexto.trim() ||
        (isBaixaDiligencia
          ? `Diligência à Fiscalização: ${textoDiligenciaFinal}`
          : isRemessaPlenario
          ? 'Encaminhado diretamente à pauta do Plenário.'
          : `Designado Conselheiro Relator ${resolvedNome} para relatoria e voto (Modelo D).`),
      assinaturaDataUrl: modeloCAssinatura,
      assinadoPor: usuarioNome,
      assinadoEm: nowStr
    };

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO C',
      titulo: isBaixaDiligencia
        ? 'MODELO C — Despacho da Diretoria (Baixa em Diligência à Fiscalização)'
        : `MODELO C — Folha de Despacho e Designação de Relator (${resolvedNome || 'Plenário'}) — Voto nº ${folhaVoto}`,
      conteudoResumo: isBaixaDiligencia
        ? `Baixado em diligência para Fiscalização por ${usuarioNome}: ${textoDiligenciaFinal}`
        : `Conselheiro Relator designado em ${clone.conselheiroRelatorDataDesignacao}: ${resolvedNome || 'Plenário'}${clone.conselheiroRelatorInscricao ? ` (${clone.conselheiroRelatorInscricao})` : ''}. Folha de Voto nº ${folhaVoto}. Assinado digitalmente por ${usuarioNome}.`,
      conteudoCompletoHtml: buildHtmlModeloC(clone, council, diretoriaDocs),
      assinadoPor: usuarioNome,
      setorResponsavel: 'Diretoria Executiva'
    });

    const setorDest = isBaixaDiligencia
      ? 'Departamento de Fiscalização (Diligência)'
      : isRemessaPlenario
      ? 'Plenário / Secretaria (Pauta Direta)'
      : `Conselheiro Relator (${resolvedNome}) / Plenário`;
    const faseDest: FasePAF = isBaixaDiligencia ? 'AGUARDANDO_INSTRUCAO' : 'AGUARDANDO_PLENARIA';

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Diretoria Executiva',
      setorDestino: setorDest,
      faseNova: faseDest,
      situacao: isBaixaDiligencia ? 'BAIXADO EM DILIGÊNCIA (MODELO C)' : 'RELATOR DESIGNADO — EM PAUTA DE PLENÁRIA',
      descricao: isBaixaDiligencia
        ? `Diretoria baixou os autos em diligência para Fiscalização (Modelo C assinado por ${usuarioNome}): ${textoDiligenciaFinal}`
        : `Conselheiro Relator ${resolvedNome || 'Plenário'} designado (Modelo C / Folha de Voto ${folhaVoto}) com assinatura digital de ${usuarioNome}. Etapa da Diretoria concluída.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_DIRETORIA_RELATOR',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_DIRETORIA_RELATOR',
      usuario: usuarioNome,
      setorOrigem: 'Diretoria Executiva',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: isBaixaDiligencia ? 'FISCALIZACAO' : isRemessaPlenario ? 'SECRETARIA_PLENARIO' : 'CONSELHEIRO',
      faseDestino: faseDest,
      movSeq: mov.seq
    });

    if (isBaixaDiligencia) {
      reopenEtapaStatus(clone, 'ETAPA_INSTRUCAO', {
        motivo: textoDiligenciaFinal,
        usuario: usuarioNome,
        setorOrigem: 'Diretoria Executiva'
      });
    } else {
      if (clone.etapasStatus?.ETAPA_VOTO_RELATOR?.concluida) {
        reopenEtapaStatus(clone, 'ETAPA_VOTO_RELATOR', {
          motivo: `Novo despacho da Diretoria (${setorDest}).`,
          usuario: usuarioNome,
          setorOrigem: 'Diretoria Executiva'
        });
      }
      if (clone.etapasStatus?.ETAPA_PLENARIA?.concluida) {
        reopenEtapaStatus(clone, 'ETAPA_PLENARIA', {
          motivo: `Novo despacho da Diretoria (${setorDest}).`,
          usuario: usuarioNome,
          setorOrigem: 'Diretoria Executiva'
        });
      }
    }

    storageService.savePaf(clone);
    toastService.success('Despacho Modelo C Assinado & Concluído!', `Encaminhado para: ${setorDest}.`);
  };

  const handleSalvarVotoRelatorModeloD = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockVotoRelator.canActNow) {
      denyEtapaAction('ETAPA_VOTO_RELATOR');
      return;
    }
    if (!declaracaoNaoImpedimento) {
      toastService.warning('Declaração Art. 16 Obrigatória', 'Confirme a Declaração de Não Impedimento/Suspeição (Art. 16 § único do Regimento Interno).');
      return;
    }
    if (!votoRelatorTexto.trim()) {
      toastService.warning('Voto do Relator', 'Informe a fundamentação do voto (Modelo D).');
      return;
    }
    if (plenariaResultado === 'DEFERIDO' && !motivoDeferimento.trim()) {
      toastService.warning('Motivo do Deferimento', 'Conforme Art. 11/12 da Res. CFF 566/2012, informe o motivo do deferimento.');
      return;
    }
    if (!modeloDAssinatura) {
      toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital do Conselheiro Relator antes de protocolar o Modelo D.');
      return;
    }

    const clone = clonePaf();
    const nowStr = new Date().toLocaleString('pt-BR');
    const relatorAssinante = clone.conselheiroRelatorNome || usuarioNome;
    clone.votoRelatorTexto = votoRelatorTexto.trim();
    clone.passoAtual = 7;

    clone.modeloD = {
      ...(clone.modeloD || {}),
      tipoFolha: clone.modeloD?.tipoFolha || 'DEFESA_ADMINISTRATIVA',
      numeroVoto: clone.folhaVotoNumero,
      baseArt24Lei3820: clone.modeloD?.baseArt24Lei3820 ?? true,
      baseResCff566: clone.modeloD?.baseResCff566 ?? true,
      baseResCff700: clone.modeloD?.baseResCff700 ?? false,
      baseJurisprudenciaSumula: clone.modeloD?.baseJurisprudenciaSumula ?? false,
      relatorioFatos:
        clone.modeloD?.relatorioFatos ||
        `Auto de Infração ${clone.numeroAutoInfracao} (${clone.naturezaInfracao}). Defesa: ${clone.classificacaoDefesa}.`,
      votoFundamentacao: votoRelatorTexto.trim(),
      votoConclusao: plenariaResultado,
      motivoDeferimento: plenariaResultado === 'DEFERIDO' ? motivoDeferimento.trim() : undefined,
      declaracaoNaoImpedimento: true,
      conselheiroRelatorId: clone.conselheiroRelatorId,
      conselheiroRelatorNome: relatorAssinante,
      conselheiroRelatorInscricao: clone.conselheiroRelatorInscricao,
      dataVoto: clone.modeloD?.dataVoto || toYmd(new Date()),
      assinaturaDataUrl: modeloDAssinatura,
      assinadoPor: relatorAssinante,
      assinadoEm: nowStr
    };

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO D',
      titulo: `MODELO D — Folha de Voto nº ${clone.folhaVotoNumero || 'S/N'} (${plenariaResultado})`,
      conteudoResumo: `Relator: ${relatorAssinante} (Declaração Art. 16 RI confirmada e assinado digitalmente). Conclusão: ${plenariaResultado}.`,
      conteudoCompletoHtml: buildHtmlModeloD(clone, council),
      assinadoPor: relatorAssinante,
      setorResponsavel: 'Conselheiro Relator'
    });

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: `Conselheiro Relator (${relatorAssinante})`,
      setorDestino: 'Plenário / Secretaria (Sessão de Julgamento)',
      faseNova: 'AGUARDANDO_PLENARIA',
      situacao: `VOTO RELATOR PROTOCOLADO (${plenariaResultado})`,
      descricao: `Folha de Voto (Modelo D) assinada digitalmente por ${relatorAssinante} concluindo pelo ${plenariaResultado}. Encaminhado ao Plenário para julgamento.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_VOTO_RELATOR',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_VOTO_RELATOR',
      usuario: relatorAssinante,
      setorOrigem: `Conselheiro Relator (${relatorAssinante})`,
      encaminhadoParaSetor: 'Plenário / Secretaria (Sessão de Julgamento — Modelo E)',
      encaminhadoParaCompetencia: 'SECRETARIA_PLENARIO',
      faseDestino: 'AGUARDANDO_PLENARIA',
      movSeq: mov.seq
    });

    if (clone.etapasStatus?.ETAPA_PLENARIA?.concluida) {
      reopenEtapaStatus(clone, 'ETAPA_PLENARIA', {
        motivo: `Nova Folha de Voto (Modelo D) protocolada por ${relatorAssinante}.`,
        usuario: usuarioNome,
        setorOrigem: `Conselheiro Relator (${relatorAssinante})`
      });
    }

    storageService.savePaf(clone);
    toastService.success('Folha de Voto (Modelo D) Assinada!', 'Voto enviado ao Plenário. Sua etapa de relatoria foi concluída.');
  };

  const handleSolicitarDiligenciaRelatorModal = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockVotoRelator.canActNow) {
      denyEtapaAction('ETAPA_VOTO_RELATOR');
      return;
    }
    if (!diligenciaQuestionamento.trim()) {
      toastService.warning('Questionamento Obrigatório', 'Descreva o questionamento ou a solicitação de diligência ao setor destino.');
      return;
    }
    const chosenSetorVal = diligenciaSetorDest || setoresOrganizacionais[0]?.nome || 'FISCALIZACAO';
    const setorObj = setoresOrganizacionais.find(s => s.nome === chosenSetorVal || s.id === chosenSetorVal);
    const setorLabelFinal = setorObj?.nome || getDiligenciaSetorLabel(chosenSetorVal);

    const clone = clonePaf();
    criarDiligenciaRelatorPAF(clone, {
      setorDestino: setorLabelFinal,
      setorDestinoId: setorObj?.id,
      setorDestinoNome: setorLabelFinal,
      questionamento: diligenciaQuestionamento.trim(),
      solicitadoPor: clone.conselheiroRelatorNome || usuarioNome,
      solicitadoPorId: clone.conselheiroRelatorId || currentUser?.id
    });
    storageService.savePaf(clone);
    setShowDiligenciaRelatorBox(false);
    setDiligenciaQuestionamento('');
    toastService.success(
      'Diligência Digital Solicitada!',
      `Autos encaminhados para ${setorLabelFinal}. Retornará automaticamente ao Relator após a resposta.`
    );
  };

  const handleUploadDiligenciaAnexo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    Array.from(files).forEach((file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        setDilRespostaAnexos(prev => [
          ...prev,
          {
            nome: file.name,
            tamanho: file.size,
            tipo: file.type || 'application/octet-stream',
            url: typeof reader.result === 'string' ? reader.result : undefined
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleResponderDiligenciaSetorial = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockDiligencia.canActNow) {
      denyEtapaAction('ETAPA_DILIGENCIA_SETORIAL');
      return;
    }
    const clone = clonePaf();
    const res = responderDiligenciaRelatorPAF(clone, {
      diligenciaId: activeDiligencia?.id,
      respostaTexto: dilRespostaTexto,
      respondidoPor: usuarioNome,
      anexosResposta: dilRespostaAnexos
    });
    if (!res.ok) {
      toastService.warning('Resposta Obrigatória', res.error || 'Informe o esclarecimento técnico.');
      return;
    }
    storageService.savePaf(clone);
    setDilRespostaTexto('');
    setDilRespostaAnexos([]);
    toastService.success(
      'Diligência Respondida & Devolvida!',
      `O PAF retornou automaticamente para a caixa do Conselheiro Relator ${clone.conselheiroRelatorNome || ''}.`
    );
  };

  const handleRegistrarDecisaoPlenaria = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockPlenaria.canActNow) {
      denyEtapaAction('ETAPA_PLENARIA');
      return;
    }
    const votoJaExiste = Boolean(paf.modeloD?.votoFundamentacao);
    if (!votoJaExiste && !declaracaoNaoImpedimento) {
      toastService.warning('Declaração Art. 16 Obrigatória', 'Confirme a Declaração de Não Impedimento/Suspeição (Art. 16 § único do Regimento Interno) antes de registrar o julgamento.');
      return;
    }
    if (!votoRelatorTexto.trim() && !paf.modeloD?.votoFundamentacao) {
      toastService.warning('Voto do Relator', 'Informe a fundamentação do voto e decisão da Plenária.');
      return;
    }
    if (plenariaResultado === 'DEFERIDO' && !motivoDeferimento.trim() && !paf.modeloD?.motivoDeferimento) {
      toastService.warning('Motivo do Deferimento', 'Conforme Art. 11/12 da Res. CFF 566/2012, informe o motivo do deferimento/arquivamento.');
      return;
    }
    if (suspensoArt32 && !art32Assinatura) {
      toastService.warning('Assinatura Art. 32 Obrigatória', 'Capture a assinatura digital da Diretoria para registrar a suspensão Art. 32, XXX.');
      return;
    }

    const clone = clonePaf();
    const nowStr = new Date().toLocaleString('pt-BR');
    const votoTextoFinal = (votoRelatorTexto || clone.modeloD?.votoFundamentacao || '').trim();
    const motivoDefFinal = (motivoDeferimento || clone.modeloD?.motivoDeferimento || '').trim();

    clone.tipoDecisao = 'DECISAO_PLENARIA';
    clone.resultadoJulgamento = plenariaResultado;
    clone.dataPlenaria = ymdToBr(plenariaData);
    clone.numeroReuniaoPlenaria = plenariaReuniao.trim() || `PLEN-${new Date().getFullYear()}`;
    clone.votoRelatorTexto = votoTextoFinal;
    clone.suspensaoDiretoriaArt32 = suspensoArt32
      ? {
          suspenso: true,
          motivo: suspensaoMotivo.trim() || 'Art. 32 XXX RI',
          dataSuspensao: toYmd(new Date()),
          autoridade: usuarioNome,
          assinaturaDataUrl: art32Assinatura,
          assinadoPor: usuarioNome,
          assinadoEm: nowStr
        }
      : undefined;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    if (!clone.modeloD?.votoFundamentacao) {
      clone.modeloD = {
        ...(clone.modeloD || {}),
        tipoFolha: clone.modeloD?.tipoFolha || 'DEFESA_ADMINISTRATIVA',
        numeroVoto: clone.folhaVotoNumero,
        baseArt24Lei3820: clone.modeloD?.baseArt24Lei3820 ?? true,
        baseResCff566: clone.modeloD?.baseResCff566 ?? true,
        baseResCff700: clone.modeloD?.baseResCff700 ?? false,
        baseJurisprudenciaSumula: clone.modeloD?.baseJurisprudenciaSumula ?? false,
        relatorioFatos: clone.modeloD?.relatorioFatos || `Auto de Infração ${clone.numeroAutoInfracao} (${clone.naturezaInfracao}). Defesa: ${clone.classificacaoDefesa}.`,
        votoFundamentacao: votoTextoFinal,
        votoConclusao: plenariaResultado,
        motivoDeferimento: plenariaResultado === 'DEFERIDO' ? motivoDefFinal : undefined,
        declaracaoNaoImpedimento: true,
        conselheiroRelatorId: clone.conselheiroRelatorId,
        conselheiroRelatorNome: clone.conselheiroRelatorNome || usuarioNome,
        conselheiroRelatorInscricao: clone.conselheiroRelatorInscricao,
        dataVoto: clone.modeloD?.dataVoto || toYmd(new Date()),
        assinaturaDataUrl: modeloDAssinatura || clone.modeloD?.assinaturaDataUrl
      };
    }

    clone.modeloE = {
      numeroReuniaoPlenaria: clone.numeroReuniaoPlenaria,
      tipoReuniao: plenariaTipoReuniao,
      dataReuniao: plenariaData,
      tipoApreciacao: 'JULGAMENTO_RECURSO_DEFESA',
      resultadoPlenario: plenariaResultado,
      tipoVotacao: plenariaTipoVotacao,
      placarVotacao: plenariaPlacar.trim() || undefined,
      votoVencedorResumo: votoTextoFinal,
      suspensoDiretoriaArt32: suspensoArt32,
      suspensaoMotivo: suspensoArt32 ? (suspensaoMotivo.trim() || 'Art. 32, inc. XXX do RI') : undefined,
      secretarioGeralNome: diretoriaDocs.secretarioGeral || council.secretarioGeral,
      presidenteNome: diretoriaDocs.presidente || council.presidente,
      assinaturaPresidenteDataUrl: modeloEPresAssinatura,
      assinaturaSecretarioDataUrl: modeloESecAssinatura,
      emitidoPor: usuarioNome,
      emitidoEm: toYmd(new Date())
    };

    if (plenariaResultado === 'DEFERIDO') {
      clone.justificativaDefesa = 'ACATADA';
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Defesa ACATADA (Deferida) na Reunião Plenária ${clone.numeroReuniaoPlenaria} em ${clone.dataPlenaria}.`;
      clone.statusGeral = 'ARQUIVADO';
      clone.passoAtual = 15;
    } else {
      clone.justificativaDefesa = 'NÃO ACATADA';
      clone.dataRetornoFiscalizacao = new Date().toLocaleDateString('pt-BR');
      clone.prazoNotificacaoMultaLimite = proximoDiaUtilYmd(
        addDaysYmd(toYmd(new Date()), Number(council.pafPrazoNotificacaoMultaDias ?? 15))
      );
      clone.passoAtual = 8;
    }

    if (!votoJaExiste) {
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO D',
        titulo: `MODELO D — Folha de Voto nº ${clone.folhaVotoNumero || 'S/N'} (${plenariaResultado})`,
        conteudoResumo: `Relator: ${clone.conselheiroRelatorNome || usuarioNome} (Declaração Art. 16 RI confirmada). Conclusão: ${plenariaResultado}.`,
        conteudoCompletoHtml: buildHtmlModeloD(clone, council),
        assinadoPor: `${clone.conselheiroRelatorNome || usuarioNome}`,
        setorResponsavel: 'Plenária / Conselheiro Relator'
      });
    }

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO E',
      titulo: `MODELO E — Certidão de Ata de Plenária (${clone.numeroReuniaoPlenaria} — ${plenariaResultado})`,
      conteudoResumo: `Reunião ${plenariaTipoReuniao} ${clone.numeroReuniaoPlenaria} (${clone.dataPlenaria}). Deliberação por ${plenariaTipoVotacao}: ${plenariaResultado}.`,
      conteudoCompletoHtml: buildHtmlModeloE(clone, council, diretoriaDocs),
      assinadoPor: `${diretoriaDocs.secretarioGeral || usuarioNome} / ${diretoriaDocs.presidente || ''}`,
      setorResponsavel: 'Plenária / Secretaria'
    });

    const faseDestino: FasePAF = plenariaResultado === 'DEFERIDO' ? 'ARQUIVADO_DEFERIDO' : 'AGUARDANDO_NOTIFICACAO_MULTA';
    const setorDest =
      plenariaResultado === 'DEFERIDO'
        ? 'Arquivo Digital (Deferido em Plenária)'
        : 'Setor de Fiscalização (Emitir Multa 15d)';

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Plenária / Secretaria',
      setorDestino: setorDest,
      faseNova: faseDestino,
      situacao:
        plenariaResultado === 'DEFERIDO'
          ? 'ARQUIVADO — DEFESA ACATADA (DEFERIDO)'
          : 'INDEFERIDO EM PLENÁRIA — EMITIR MULTA',
      descricao:
        plenariaResultado === 'DEFERIDO'
          ? `Plenária acatou a defesa (${plenariaTipoVotacao}) e arquivou o PAF (${clone.numeroReuniaoPlenaria}).`
          : `Decisão Plenária INDEFERIDA (${clone.numeroReuniaoPlenaria}, ${plenariaTipoVotacao}). Prazo de 15 dias até ${ymdToBr(clone.prazoNotificacaoMultaLimite)} para Notificação de Multa.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_PLENARIA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_PLENARIA',
      usuario: usuarioNome,
      setorOrigem: 'Plenária / Secretaria',
      encaminhadoParaSetor: setorDest,
      encaminhadoParaCompetencia: plenariaResultado === 'DEFERIDO' ? undefined : 'FISCALIZACAO',
      faseDestino,
      movSeq: mov.seq
    });

    storageService.savePaf(clone);
    toastService.success('Decisão Plenária (Modelo E) Registrada!', `Julgamento: ${plenariaResultado} (${plenariaTipoVotacao}).`);
  };

  const handleGerarAutoMultaENotificacao = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockMulta.canActNow) {
      denyEtapaAction('ETAPA_NOTIFICACAO_MULTA');
      return;
    }
    const valNum = Number(String(valorMultaEdit).replace(',', '.'));
    if (isNaN(valNum) || valNum <= 0) {
      toastService.warning('Valor Inválido', 'Informe um valor de multa válido.');
      return;
    }

    const updated = storageService.gerarAutoMultaENotificacaoPaf(paf.id, {
      valorMulta: valNum,
      grauMulta: grauMultaEdit,
      complemento: complementoMulta,
      observacaoPadrao: obsPadraoSiscon,
      viaEnvio: viaNotificacao,
      usuario: usuarioNome
    });
    if (!updated) return;
    updated.novoAutoPendenteAcao = false;

    adicionarPecaPaginada(updated, {
      codigoAnexo: 'NOTIF_MULTA',
      titulo: `Notificação de Multa nº ${updated.numeroAutoMulta} (${updated.grauMulta}ª Multa — R$ ${valNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`,
      conteudoResumo: `${updated.observacaoPadraoSiscon}. Valor: R$ ${valNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}. Enviada via ${viaNotificacao}.`,
      conteudoCompletoHtml: buildHtmlNotificacaoMulta(updated, council),
      assinadoPor: `${council.vicePresidente || council.presidente || 'Vice-Presidência'} (Emitido por ${usuarioNome})`,
      setorResponsavel: 'Setor de Fiscalização'
    });

    const mov = registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Setor de Fiscalização',
      setorDestino: 'Secretaria / Fiscalização (Aguardando AR)',
      faseNova: 'AGUARDANDO_AR_NOTIFICACAO',
      situacao: 'NOTIFICAÇÃO DE MULTA EMITIDA',
      descricao: `Auto de Multa ${updated.numeroAutoMulta} gerado (R$ ${valNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} — ${updated.grauMulta}ª Multa). Observação: "${updated.observacaoPadraoSiscon}". Aguardando retorno/juntada do AR.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_NOTIFICACAO_MULTA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(updated, {
      etapaId: 'ETAPA_NOTIFICACAO_MULTA',
      usuario: usuarioNome,
      setorOrigem: 'Setor de Fiscalização (DEFIS)',
      encaminhadoParaSetor: 'Secretaria / Fiscalização (Juntada de AR)',
      encaminhadoParaCompetencia: 'SECRETARIA_PLENARIO',
      faseDestino: 'AGUARDANDO_AR_NOTIFICACAO',
      movSeq: mov.seq
    });

    storageService.savePaf(updated);
    toastService.success('Notificação de Multa Emitida!', `Auto de Multa ${updated.numeroAutoMulta} gerado e numerado nos autos.`);
  };

  const handleRegistrarJuntadaAR = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockAr.canActNow) {
      denyEtapaAction('ETAPA_JUNTADA_AR');
      return;
    }
    if (!arNumero.trim()) {
      toastService.warning('Número do AR', 'Informe o código de rastreio / registro postal ou comprovante de ciência eletrônica.');
      return;
    }
    const clone = clonePaf();
    const diasRecurso = Number(council.pafPrazoRecursoCffDias ?? 15);
    const prazoRecursoLimite = proximoDiaUtilYmd(addDaysYmd(arDataJuntada, diasRecurso));

    clone.arNumeroRegistro = arNumero.trim();
    clone.arDataPostagem = arDataPostagem;
    clone.arDataJuntada = arDataJuntada;
    clone.prazoRecursoCffLimite = prazoRecursoLimite;
    clone.novoAutoPendenteAcao = false;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'JUNTADA_AR',
      titulo: `Juntada de AR / Comprovante de Ciência (${clone.arNumeroRegistro})`,
      conteudoResumo: `AR ${clone.arNumeroRegistro} postado em ${ymdToBr(arDataPostagem)} e juntado em ${ymdToBr(arDataJuntada)}. Início da contagem do prazo de 15 dias para Recurso ao CFF até ${ymdToBr(prazoRecursoLimite)}.`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Secretaria / Fiscalização'
    });

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: 'Fiscalização / Prazo Recurso CFF (15d)',
      faseNova: 'PRAZO_RECURSO_CFF',
      situacao: 'PRAZO RECURSO CFF (15 DIAS)',
      descricao: `AR ${clone.arNumeroRegistro} juntado em ${ymdToBr(arDataJuntada)}. Prazo de 15 dias corridos para recurso ao CFF ou confissão de dívida até ${ymdToBr(prazoRecursoLimite)}.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_JUNTADA_AR',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_JUNTADA_AR',
      usuario: usuarioNome,
      setorOrigem: userAccess.setorLabel,
      encaminhadoParaSetor: 'Fiscalização / Jurídico (Prazo Recurso CFF 15d)',
      encaminhadoParaCompetencia: 'FISCALIZACAO',
      faseDestino: 'PRAZO_RECURSO_CFF',
      movSeq: mov.seq
    });

    storageService.savePaf(clone);
    toastService.success('AR Juntado!', `Prazo de 15 dias para Recurso ao CFF calculado até ${ymdToBr(prazoRecursoLimite)}.`);
  };

  const handleProcessarPosAR = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockPosAr.canActNow) {
      denyEtapaAction('ETAPA_POS_AR_CFF');
      return;
    }
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;
    const todayYmd = toYmd(new Date());

    if (cffModo === 'CONFISSAO') {
      clone.confissaoDividaSolicitada = true;
      clone.confissaoDividaData = new Date().toLocaleDateString('pt-BR');
      clone.confissaoDividaResponsavel = usuarioNome;
      clone.passoAtual = 13;

      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 10, isConfissaoDivida: true });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(todayYmd, Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';
      clone.modeloG = {
        ...(clone.modeloG || {}),
        origemCobranca: 'CONFISSAO_DIVIDA',
        dataDespachoFiscalizacao: todayYmd,
        fiscalResponsavel: usuarioNome,
        valorMultaCobrar: Number(clone.boletoValor || clone.valorMulta || 0),
        dataRecebimentoTesouraria: todayYmd,
        tesoureiroResponsavel: diretoriaDocs.tesoureiro || council.tesoureiro,
        boletoNumero: lanc?.id,
        boletoVencimento: clone.boletoDataVencimento,
        situacaoPagamento: 'AGUARDANDO_VENCIMENTO'
      };

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO G / CONFISSÃO',
        titulo: 'Termo de Confissão de Dívida & MODELO G (Despacho à Tesouraria)',
        conteudoResumo: `Estabelecimento optou pelo pagamento antecipado dentro do prazo recursal de 15 dias. Boleto emitido (Vencimento: ${clone.boletoDataVencimento || 'N/I'}, R$ ${Number(clone.boletoValor || clone.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}).`,
        conteudoCompletoHtml: buildHtmlModeloG(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'Setor Jurídico / Tesouraria'
      });

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'AGUARDANDO PAGAMENTO (CONFISSÃO)',
        descricao: `Confissão de dívida registrada e Despacho Modelo G gerado. Boleto emitido no Financeiro com vencimento em ${clone.boletoDataVencimento}.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_POS_AR_CFF',
        tipoMovimento: 'AVANCO'
      });

      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_POS_AR_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Tesouraria / Financeiro (Modelo G — Cobrança)',
        encaminhadoParaCompetencia: 'TESOURARIA',
        faseDestino: 'EM_COBRANCA_TESOURARIA',
        movSeq: mov.seq
      });

      storageService.savePaf(clone);
      toastService.success('Confissão de Dívida & Modelo G Gerados!', 'Lançamento financeiro disponível na Tesouraria.');
      return;
    }

    if (cffModo === 'SEM_RECURSO') {
      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 30 });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(todayYmd, Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';
      clone.passoAtual = 13;
      clone.modeloG = {
        ...(clone.modeloG || {}),
        origemCobranca: 'SEM_RECURSO_15D',
        dataDespachoFiscalizacao: todayYmd,
        fiscalResponsavel: usuarioNome,
        valorMultaCobrar: Number(clone.boletoValor || clone.valorMulta || 0),
        dataRecebimentoTesouraria: todayYmd,
        tesoureiroResponsavel: diretoriaDocs.tesoureiro || council.tesoureiro,
        boletoNumero: lanc?.id,
        boletoVencimento: clone.boletoDataVencimento,
        situacaoPagamento: 'AGUARDANDO_VENCIMENTO'
      };

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO G',
        titulo: 'MODELO G — Certidão de Não Interposição de Recurso ao CFF & Despacho à Tesouraria',
        conteudoResumo: `Transcorrido o prazo de 15 dias pós-AR (até ${ymdToBr(clone.prazoRecursoCffLimite)}) sem interposição de recurso ao CFF. Emitido boleto na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, vencimento ${clone.boletoDataVencimento}).`,
        conteudoCompletoHtml: buildHtmlModeloG(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'Fiscalização / Tesouraria'
      });

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'EM COBRANÇA — MODELO G / BOLETO EMITIDO',
        descricao: `Sem recurso ao CFF. Despacho Modelo G e boleto gerados na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}). Prazo máx. Dívida Ativa: ${ymdToBr(clone.dataLimiteDividaAtiva)}.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_POS_AR_CFF',
        tipoMovimento: 'AVANCO'
      });

      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_POS_AR_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Tesouraria / Financeiro (Modelo G — Cobrança)',
        encaminhadoParaCompetencia: 'TESOURARIA',
        faseDestino: 'EM_COBRANCA_TESOURARIA',
        movSeq: mov.seq
      });

      storageService.savePaf(clone);
      toastService.success('Modelo G Gerado e Enviado à Tesouraria!', 'Boleto de Multa gerado no módulo Financeiro.');
      return;
    }

    // MODO: RECURSO AO CFF (MODELO F — Res. 566/2012 & PAF 2019 60 dias)
    const protCff = cffProtocolo.trim() || `CFF-${new Date().getFullYear()}/${String(Math.floor(100 + Math.random() * 899))}`;
    const porteNum = Number(String(cffPorteValor).replace(',', '.')) || Number(council.pafValorPorteRemessaCff ?? 93.80);
    const limite = clone.prazoRecursoCffLimite || todayYmd;
    const tempestivo = parseAnyDateToYmd(cffDataProtocolo) <= parseAnyDateToYmd(limite);
    const diasRemessaCff = Number(council.pafPrazoRemessaCffDias ?? 60);
    const prazoRemessaLimite = proximoDiaUtilYmd(addDaysYmd(cffDataProtocolo, diasRemessaCff));

    const situacaoTriagem = !tempestivo
      ? 'SITUACAO_3_INTEMPESTIVO'
      : cffPortePago
      ? 'SITUACAO_1_TEMPESTIVO_COM_PREPARO'
      : 'SITUACAO_2_TEMPESTIVO_SEM_PREPARO';

    clone.recursoCffProtocolado = true;
    clone.recursoCffNumeroProtocolo = protCff;
    clone.recursoCffDataProtocolo = cffDataProtocolo;
    clone.recursoCffTempestivo = tempestivo;
    clone.recursoCffPorteRemessaValor = porteNum;
    clone.recursoCffPorteRemessaPago = cffPortePago;
    clone.recursoCffPrazoRemessaLimite = prazoRemessaLimite;
    clone.recursoCffResultado = 'PENDENTE';
    clone.modeloF = {
      situacaoTriagem,
      dataCienciaAr: clone.arDataJuntada,
      dataProtocoloRecurso: cffDataProtocolo,
      numeroProtocoloRecurso: protCff,
      preparoPago: cffPortePago,
      valorPreparo: porteNum,
      prazoRemessaCffDias: diasRemessaCff,
      prazoRemessaCffLimite: prazoRemessaLimite,
      emitidoPor: usuarioNome,
      emitidoEm: todayYmd
    };

    const aptoRemessa = tempestivo && cffPortePago;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO F',
      titulo: `MODELO F — Certidão de Recurso Administrativo (${aptoRemessa ? 'Situação 1 — Remessa CFF 60d' : !tempestivo ? 'Situação 3 — Intempestivo' : 'Situação 2 — Sem Preparo'})`,
      conteudoResumo: `Recurso ao CFF Prot. ${protCff} em ${ymdToBr(cffDataProtocolo)} (Limite: ${ymdToBr(limite)}). Tempestividade: ${tempestivo ? 'TEMPESTIVO' : 'INTEMPESTIVO'}. Porte de Remessa (R$ ${porteNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}): ${cffPortePago ? 'PAGO' : 'NÃO PAGO'}.`,
      conteudoCompletoHtml: buildHtmlModeloF(clone, council),
      assinadoPor: usuarioNome,
      setorResponsavel: 'Fiscalização'
    });

    if (aptoRemessa) {
      clone.passoAtual = 11;
      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'CFF — Conselho Federal de Farmácia',
        faseNova: 'RECURSO_CFF_PROTOCOLADO',
        situacao: 'EM GRAU DE RECURSO NO CFF',
        descricao: `Recurso tempestivo com Porte de Remessa quitado (Modelo F — Situação 1). Prazo de ${diasRemessaCff} dias para remessa digital até ${ymdToBr(prazoRemessaLimite)}.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_POS_AR_CFF',
        tipoMovimento: 'AVANCO'
      });
      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_POS_AR_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'CFF — Conselho Federal de Farmácia (Remessa 60d)',
        encaminhadoParaCompetencia: 'FISCALIZACAO',
        faseDestino: 'RECURSO_CFF_PROTOCOLADO',
        movSeq: mov.seq
      });
      storageService.savePaf(clone);
      toastService.success('Modelo F (Situação 1) Gerado!', `Recurso apto à remessa ao CFF em até ${diasRemessaCff} dias.`);
    } else {
      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 30 });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(todayYmd, Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';
      clone.passoAtual = 13;
      clone.modeloG = {
        ...(clone.modeloG || {}),
        origemCobranca: !tempestivo ? 'RECURSO_INTEMPESTIVO' : 'RECURSO_SEM_PREPARO',
        dataDespachoFiscalizacao: todayYmd,
        fiscalResponsavel: usuarioNome,
        valorMultaCobrar: Number(clone.boletoValor || clone.valorMulta || 0),
        dataRecebimentoTesouraria: todayYmd,
        tesoureiroResponsavel: diretoriaDocs.tesoureiro || council.tesoureiro,
        boletoNumero: lanc?.id,
        boletoVencimento: clone.boletoDataVencimento,
        situacaoPagamento: 'AGUARDANDO_VENCIMENTO'
      };

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: userAccess.setorLabel,
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'RECURSO INADMITIDO — MODELO F/G COBRANÇA',
        descricao: `Recurso não recebido (${!tempestivo ? 'Situação 3: intempestivo' : 'Situação 2: sem pagamento do porte de remessa'}). Despacho Modelo G e boleto gerados na Tesouraria.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_POS_AR_CFF',
        tipoMovimento: 'AVANCO'
      });
      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_POS_AR_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Tesouraria / Financeiro (Modelo G — Cobrança)',
        encaminhadoParaCompetencia: 'TESOURARIA',
        faseDestino: 'EM_COBRANCA_TESOURARIA',
        movSeq: mov.seq
      });
      storageService.savePaf(clone);
      toastService.warning('Recurso Inadmitido (Modelo F)', 'Enviado à Tesouraria (Modelo G) para cobrança.');
    }
  };

  const handleRegistrarResultadoCff = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockResCff.canActNow) {
      denyEtapaAction('ETAPA_RESULTADO_CFF');
      return;
    }
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;
    clone.recursoCffDataRemessa = ymdToBr(cffDataRemessa);
    clone.recursoCffResultado = cffResultadoJulgamento;
    const todayYmd = toYmd(new Date());
    if (clone.modeloF) {
      clone.modeloF = {
        ...clone.modeloF,
        dataRemessaCff: cffDataRemessa,
        oficioRemessaNumero: cffOficioRemessa.trim() || clone.modeloF.oficioRemessaNumero
      };
    }

    if (cffResultadoJulgamento === 'PROCEDENTE') {
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Recurso ao CFF julgado PROCEDENTE (Prot. ${clone.recursoCffNumeroProtocolo}).`;
      clone.statusGeral = 'ARQUIVADO';
      clone.passoAtual = 15;

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ACORDAO_CFF',
        titulo: 'Decisão Final do CFF — Recurso PROCEDENTE (Arquivamento)',
        conteudoResumo: `O Conselho Federal de Farmácia deu provimento ao recurso ${clone.recursoCffNumeroProtocolo}. Processo arquivado sem aplicação de multa.`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'CFF / Arquivo Digital'
      });

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: 'CFF / Fiscalização',
        setorDestino: 'Arquivo Digital (PAF)',
        faseNova: 'ARQUIVADO_DEFERIDO',
        situacao: 'ARQUIVADO — CFF PROCEDENTE',
        descricao: `Decisão final do CFF favorável ao autuado. PAF encerrado.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_RESULTADO_CFF',
        tipoMovimento: 'AVANCO'
      });

      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_RESULTADO_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Arquivo Digital (CFF Procedente)',
        faseDestino: 'ARQUIVADO_DEFERIDO',
        movSeq: mov.seq
      });

      storageService.savePaf(clone);
      toastService.success('PAF Arquivado!', 'Recurso julgado procedente pelo CFF.');
    } else {
      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 30 });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(todayYmd, Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';
      clone.passoAtual = 13;
      clone.modeloG = {
        ...(clone.modeloG || {}),
        origemCobranca: 'CFF_IMPROCEDENTE',
        dataDespachoFiscalizacao: todayYmd,
        fiscalResponsavel: usuarioNome,
        valorMultaCobrar: Number(clone.boletoValor || clone.valorMulta || 0),
        dataRecebimentoTesouraria: todayYmd,
        tesoureiroResponsavel: diretoriaDocs.tesoureiro || council.tesoureiro,
        boletoNumero: lanc?.id,
        boletoVencimento: clone.boletoDataVencimento,
        situacaoPagamento: 'AGUARDANDO_VENCIMENTO'
      };

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO G / CFF',
        titulo: 'Decisão CFF IMPROCEDENTE & MODELO G (Remessa à Tesouraria)',
        conteudoResumo: `O CFF manteve a penalidade (Improcedente). Emitido boleto na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, vencimento ${clone.boletoDataVencimento}).`,
        conteudoCompletoHtml: buildHtmlModeloG(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'CFF / Tesouraria'
      });

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: 'CFF / Fiscalização',
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'CFF IMPROCEDENTE — BOLETO EMITIDO',
        descricao: `Recurso improvido pelo CFF. Despacho Modelo G e boleto gerados na Tesouraria.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_RESULTADO_CFF',
        tipoMovimento: 'AVANCO'
      });

      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_RESULTADO_CFF',
        usuario: usuarioNome,
        setorOrigem: userAccess.setorLabel,
        encaminhadoParaSetor: 'Tesouraria / Financeiro (Modelo G — Cobrança)',
        encaminhadoParaCompetencia: 'TESOURARIA',
        faseDestino: 'EM_COBRANCA_TESOURARIA',
        movSeq: mov.seq
      });

      storageService.savePaf(clone);
      toastService.info('Recurso Improcedente', 'Modelo G e boleto de multa gerados na Tesouraria.');
    }
  };

  const handleConfirmarPagamentoBoleto = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockTesouraria.canActNow) {
      denyEtapaAction('ETAPA_TESOURARIA');
      return;
    }
    const todayYmd = toYmd(new Date());
    if (!lancamentoVinculado) {
      const lanc = storageService.gerarLancamentoMultaPaf(paf.id, { diasVencimento: 30 });
      if (lanc) {
        const clone = clonePaf();
        clone.lancamentoFinanceiroId = lanc.id;
        clone.passoAtual = 15;
        clone.modeloG = {
          ...(clone.modeloG || {}),
          situacaoPagamento: 'PAGA',
          dataPagamento: todayYmd,
          valorPago: lanc.valorTotal
        };
        storageService.savePaf(clone);
        storageService.baixarLancamento(lanc.id, 'Quitação Direta PAF');
      }
    } else {
      const clone = clonePaf();
      clone.passoAtual = 15;
      clone.modeloG = {
        ...(clone.modeloG || {}),
        situacaoPagamento: 'PAGA',
        dataPagamento: todayYmd,
        valorPago: lancamentoVinculado.valorTotal
      };
      storageService.savePaf(clone);
      storageService.baixarLancamento(lancamentoVinculado.id, 'Baixa / Quitação no PAF');
    }
    toastService.success('Multa Quitada!', 'Boleto baixado e PAF arquivado automaticamente.');
  };

  const handleEnviarDividaAtiva = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockTesouraria.canActNow) {
      denyEtapaAction('ETAPA_TESOURARIA');
      return;
    }
    const cob = storageService.encaminharPafDividaAtiva(paf.id, usuarioNome);
    if (cob) {
      const fresh = storageService.getPafById(paf.id);
      if (fresh) {
        const todayYmd = toYmd(new Date());
        fresh.passoAtual = 15;
        fresh.modeloG = {
          ...(fresh.modeloG || {}),
          situacaoPagamento: 'NAO_PAGA',
          dataEncaminhamentoJuridico: todayYmd,
          procuradorResponsavel: usuarioNome,
          cdaNumero: cob.numeroCDA || fresh.modeloG?.cdaNumero,
          dataInscricaoDividaAtiva: cob.dataCDA || todayYmd
        };
        storageService.savePaf(fresh);
      }
      toastService.success('Encaminhado à Dívida Ativa!', `Processo de Cobrança criado para lavratura de CDA no módulo Jurídico.`);
    }
  };

  const handleSalvarModeloGDividaAtiva = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!lockDividaAtiva.hasCompetency && !userAccess.isFullAdminOverride) {
      denyEtapaAction('ETAPA_DIVIDA_ATIVA');
      return;
    }
    if (!cdaNumeroEdit.trim() && !acaoExecucaoEdit.trim()) {
      toastService.warning('Dados da CDA', 'Informe o Número da CDA ou o Número da Ação de Execução Fiscal.');
      return;
    }
    const clone = clonePaf();
    const todayYmd = toYmd(new Date());
    clone.passoAtual = 15;
    clone.modeloG = {
      ...(clone.modeloG || {}),
      situacaoPagamento: 'NAO_PAGA',
      dataEncaminhamentoJuridico: clone.modeloG?.dataEncaminhamentoJuridico || todayYmd,
      procuradorResponsavel: usuarioNome,
      cdaNumero: cdaNumeroEdit.trim() || clone.modeloG?.cdaNumero,
      dataInscricaoDividaAtiva: cdaDataEdit || clone.modeloG?.dataInscricaoDividaAtiva || todayYmd,
      acaoExecucaoNumero: acaoExecucaoEdit.trim() || undefined,
      observacoesJuridico: cdaObsJuridicoEdit.trim() || undefined
    };

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO G / CDA',
      titulo: `MODELO G — Atualização Jurídica / CDA ${clone.modeloG.cdaNumero || 'S/N'}`,
      conteudoResumo: `CDA nº ${clone.modeloG.cdaNumero || '---'} inscrita em ${ymdToBr(clone.modeloG.dataInscricaoDividaAtiva) || '---'}. Execução Fiscal: ${clone.modeloG.acaoExecucaoNumero || 'Pendente de ajuizamento'}.`,
      conteudoCompletoHtml: buildHtmlModeloG(clone, council, diretoriaDocs),
      assinadoPor: usuarioNome,
      setorResponsavel: 'Setor Jurídico / Procuradoria'
    });

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor Jurídico / Procuradoria',
      setorDestino: clone.modeloG.acaoExecucaoNumero ? 'Execução Fiscal Ajuizada' : 'Setor Jurídico (CDA Lavrada)',
      faseNova: 'DIVIDA_ATIVA_JURIDICO',
      situacao: clone.modeloG.acaoExecucaoNumero ? 'EXECUÇÃO FISCAL AJUIZADA' : 'CDA INSCRITA EM DÍVIDA ATIVA',
      descricao: `Modelo G atualizado por ${usuarioNome}. CDA: ${clone.modeloG.cdaNumero || 'N/I'}${clone.modeloG.acaoExecucaoNumero ? ` • Execução Fiscal nº ${clone.modeloG.acaoExecucaoNumero}` : ''}.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_DIVIDA_ATIVA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_DIVIDA_ATIVA',
      usuario: usuarioNome,
      setorOrigem: 'Setor Jurídico / Procuradoria',
      encaminhadoParaSetor: clone.modeloG.acaoExecucaoNumero ? `Execução Fiscal (${clone.modeloG.acaoExecucaoNumero})` : 'Cobrança Judicial / Execução Fiscal',
      encaminhadoParaCompetencia: 'JURIDICO',
      faseDestino: 'DIVIDA_ATIVA_JURIDICO',
      movSeq: mov.seq
    });

    if (cobrancaVinculada) {
      storageService.saveCobranca({
        ...cobrancaVinculada,
        numeroCDA: clone.modeloG.cdaNumero || cobrancaVinculada.numeroCDA,
        dataCDA: clone.modeloG.dataInscricaoDividaAtiva || cobrancaVinculada.dataCDA,
        numeroProcessoJudicial: clone.modeloG.acaoExecucaoNumero || cobrancaVinculada.numeroProcessoJudicial,
        faseCobranca: clone.modeloG.acaoExecucaoNumero ? 'Execução Fiscal' : 'CDA Emitida'
      });
    }

    storageService.savePaf(clone);
    toastService.success(
      'Modelo G / Dívida Ativa Salvo!',
      clone.modeloG.acaoExecucaoNumero
        ? 'Execução Fiscal registrada e alerta de 120 dias concluído.'
        : 'Dados da CDA salvos e sincronizados com o módulo Jurídico.'
    );
  };

  const handleDevolverEtapaAnterior = () => {
    if (!ensureCienciaDevolutiva()) return;
    if (!canReturnPrev) {
      toastService.error('Competência Restrita', 'Apenas o setor que está atualmente com o PAF pode devolvê-lo para alteração.');
      return;
    }
    if (!devolucaoAlvo) {
      toastService.warning('Selecione a Etapa', 'Escolha qual etapa anterior deverá ser devolvida para alteração.');
      return;
    }
    const clone = clonePaf();
    const res = executarDevolucaoParaAlteracao(clone, {
      etapaAlvo: devolucaoAlvo,
      motivo: devolucaoMotivo,
      usuario: usuarioNome,
      setorAtualLabel: userAccess.setorLabel
    });
    if (!res.ok) {
      toastService.warning('Motivo Obrigatório', res.error || 'Informe a justificativa da devolução.');
      return;
    }
    storageService.savePaf(clone);
    setShowDevolucaoPanel(false);
    setDevolucaoAlvo('');
    setDevolucaoMotivo('');
    toastService.success('Devolvido para Alteração!', 'O setor responsável pela etapa selecionada já pode editar os dados.');
  };

  const openEditEtapa = (etapaId: PafEtapaId) => {
    const lock = getEtapaLockState(paf, etapaId, userAccess, currentUser);
    if (!lock.canEdit) {
      toastService.error(
        'Edição Bloqueada',
        lock.lockedBySubsequentSector
          ? `Outro setor (${lock.lockedByOtherSectorName}) já deu andamento ao PAF. Solicite a devolução para alterar.`
          : 'Você não possui competência para editar esta etapa.'
      );
      return;
    }
    setEditingEtapaId(etapaId);
    if (etapaId === 'ETAPA_DEFESA') {
      setEditDraft({
        protocoloNumero: paf.defesaProtocoloNumero || '',
        dataProtocolo: paf.defesaDataProtocolo || toYmd(new Date()),
        representante: paf.defesaRepresentanteLegal || '',
        motivos: paf.defesaMotivosFatoDireito || '',
        diligencias: paf.defesaPedidoDiligencias || ''
      });
    } else if (etapaId === 'ETAPA_INSTRUCAO') {
      setEditDraft({
        q1: paf.modeloB?.quesito1EstabelecimentoRegular || 'SIM',
        q2: paf.modeloB?.quesito2Prazo5DiasRespeitado || 'SIM',
        q5: paf.modeloB?.quesito5RepresentatividadeComprovada || 'SIM',
        q7: paf.modeloB?.quesito7FatoRegularizadoPosteriormente || 'NAO',
        resumo: paf.modeloB?.resumoInstrucao || ''
      });
    } else if (etapaId === 'ETAPA_AD_REFERENDUM') {
      setEditDraft({
        resultado: paf.modeloA?.despachoFinalDestino === 'ARQUIVADO' ? 'DEFERIDO' : 'INDEFERIDO',
        reuniao: paf.modeloA?.homologacaoPlenariaReuniao || paf.numeroReuniaoPlenaria || '',
        data: paf.modeloA?.dataAdReferendum || toYmd(new Date()),
        observacoes: paf.modeloA?.observacoes || '',
        assinatura: paf.modeloA?.assinaturaDataUrl
      });
    } else if (etapaId === 'ETAPA_PARECER_JURIDICO') {
      setEditDraft({
        sugestao: paf.parecerJuridicoSugestao || 'INDEFERIMENTO',
        texto: paf.parecerJuridicoTexto || ''
      });
    } else if (etapaId === 'ETAPA_DIRETORIA_RELATOR') {
      setEditDraft({
        relatorId: paf.conselheiroRelatorId || '',
        relatorNome: paf.conselheiroRelatorNome || '',
        diligencias: paf.diligenciasDeterminadas || '',
        despachoTexto: paf.modeloC?.despachoDiretoriaTexto || '',
        assinatura: paf.modeloC?.assinaturaDataUrl
      });
    } else if (etapaId === 'ETAPA_VOTO_RELATOR') {
      setEditDraft({
        votoTexto: paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto || '',
        conclusao: paf.modeloD?.votoConclusao || 'INDEFERIDO',
        motivoDeferimento: paf.modeloD?.motivoDeferimento || '',
        naoImpedimento: Boolean(paf.modeloD?.declaracaoNaoImpedimento),
        assinatura: paf.modeloD?.assinaturaDataUrl
      });
    } else if (etapaId === 'ETAPA_PLENARIA') {
      setEditDraft({
        reuniao: paf.modeloE?.numeroReuniaoPlenaria || paf.numeroReuniaoPlenaria || '',
        tipoReuniao: paf.modeloE?.tipoReuniao || 'ORDINARIA',
        data: paf.modeloE?.dataReuniao || toYmd(new Date()),
        resultado: paf.modeloE?.resultadoPlenario || 'INDEFERIDO',
        tipoVotacao: paf.modeloE?.tipoVotacao || 'UNANIMIDADE',
        placar: paf.modeloE?.placarVotacao || '',
        assinaturaPres: paf.modeloE?.assinaturaPresidenteDataUrl || council.assinaturaPresidenteUrl,
        assinaturaSec: paf.modeloE?.assinaturaSecretarioDataUrl || council.assinaturaSecretarioGeralUrl
      });
    } else if (etapaId === 'ETAPA_NOTIFICACAO_MULTA') {
      setEditDraft({
        observacaoPadrao: paf.observacaoPadraoSiscon || '',
        complemento: paf.complementoAutoMulta || '',
        via: paf.notificacaoMultaVia || 'AMBOS'
      });
    } else if (etapaId === 'ETAPA_JUNTADA_AR') {
      setEditDraft({
        arNumero: paf.arNumeroRegistro || '',
        arDataPostagem: paf.arDataPostagem || toYmd(new Date()),
        arDataJuntada: paf.arDataJuntada || toYmd(new Date())
      });
    }
  };

  const handleSaveEditedEtapa = (etapaId: PafEtapaId) => {
    const lock = getEtapaLockState(paf, etapaId, userAccess, currentUser);
    if (!lock.canEdit) {
      toastService.error('Edição Bloqueada', 'Outro setor já deu andamento ao PAF.');
      return;
    }
    const clone = clonePaf();
    const completion = getEtapaCompletionInfo(clone, etapaId);
    const nowStr = new Date().toLocaleString('pt-BR');
    const keepFase = clone.faseAtual;

    if (etapaId === 'ETAPA_DEFESA') {
      if (!String(editDraft.motivos || '').trim()) {
        toastService.warning('Campo Obrigatório', 'Informe os motivos de fato e de direito.');
        return;
      }
      clone.defesaProtocoloNumero = String(editDraft.protocoloNumero || clone.defesaProtocoloNumero || '');
      clone.defesaDataProtocolo = String(editDraft.dataProtocolo || clone.defesaDataProtocolo || '');
      clone.defesaRepresentanteLegal = String(editDraft.representante || clone.defesaRepresentanteLegal || '');
      clone.defesaMotivosFatoDireito = String(editDraft.motivos || '').trim();
      clone.defesaPedidoDiligencias = String(editDraft.diligencias || '').trim() || undefined;
      if (clone.defesaDataProtocolo) {
        clone.classificacaoDefesa = classificarDefesaPorData(clone.defesaDataProtocolo, clone.dataFimPrazoDefesa);
      }
    } else if (etapaId === 'ETAPA_INSTRUCAO') {
      clone.modeloB = {
        ...(clone.modeloB || {
          autuacaoArt24SemRt: false,
          autuacaoArt24SemRegistro: false,
          autuacaoArt24AusenciaRt: false,
          quesito1EstabelecimentoRegular: 'SIM',
          quesito2Prazo5DiasRespeitado: 'SIM',
          quesito3DefesaApresentada: 'SIM',
          quesito4DefesaTempestiva: 'TEMPESTIVA',
          quesito5RepresentatividadeComprovada: 'SIM',
          quesito6ReincidenciaApurada: false,
          quesito7FatoRegularizadoPosteriormente: 'NAO',
          destinoEncaminhamento: 'PARECER_JURIDICO'
        }),
        quesito1EstabelecimentoRegular: editDraft.q1 || 'SIM',
        quesito2Prazo5DiasRespeitado: editDraft.q2 || 'SIM',
        quesito5RepresentatividadeComprovada: editDraft.q5 || 'SIM',
        quesito7FatoRegularizadoPosteriormente: editDraft.q7 || 'NAO',
        resumoInstrucao: String(editDraft.resumo || '').trim() || undefined
      };
      if (reincidencia) {
        adicionarPecaPaginada(clone, {
          codigoAnexo: 'MODELO B',
          titulo: 'MODELO B (Retificado) — Ficha de Instrução',
          conteudoResumo: `Retificado por ${usuarioNome} em ${nowStr}.`,
          conteudoCompletoHtml: buildHtmlModeloB(clone, council, reincidencia),
          assinadoPor: usuarioNome,
          setorResponsavel: 'Setor de Fiscalização'
        });
      }
    } else if (etapaId === 'ETAPA_AD_REFERENDUM') {
      if (!editDraft.assinatura) {
        toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital da Diretoria.');
        return;
      }
      clone.numeroReuniaoPlenaria = String(editDraft.reuniao || clone.numeroReuniaoPlenaria || '');
      clone.dataPlenaria = ymdToBr(String(editDraft.data || toYmd(new Date())));
      clone.modeloA = {
        ...(clone.modeloA || {
          situacaoTipo: 'SEM_DEFESA',
          valorMultaMinimo: clone.valorMulta ?? 880,
          valorMultaMultiplicador: clone.grauMulta ?? 1,
          presidenteNome: usuarioNome,
          dataAdReferendum: String(editDraft.data || toYmd(new Date())),
          despachoFinalDestino: 'NOTIFICACAO_MULTA'
        }),
        homologacaoPlenariaReuniao: clone.numeroReuniaoPlenaria,
        dataAdReferendum: String(editDraft.data || toYmd(new Date())),
        observacoes: String(editDraft.observacoes || '').trim() || undefined,
        assinaturaDataUrl: editDraft.assinatura,
        assinadoPor: usuarioNome,
        assinadoEm: nowStr
      };
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO A',
        titulo: 'MODELO A (Retificado) — Ad Referendum',
        conteudoResumo: `Retificado e assinado digitalmente por ${usuarioNome}.`,
        conteudoCompletoHtml: buildHtmlModeloA(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'Diretoria Executiva'
      });
    } else if (etapaId === 'ETAPA_PARECER_JURIDICO') {
      if (!String(editDraft.texto || '').trim()) {
        toastService.warning('Parecer Vazio', 'Informe a fundamentação do parecer jurídico.');
        return;
      }
      clone.parecerJuridicoSugestao = editDraft.sugestao || 'INDEFERIMENTO';
      clone.parecerJuridicoTexto = String(editDraft.texto || '').trim();
      clone.parecerJuridicoData = nowStr;
      clone.parecerJuridicoResponsavel = usuarioNome;
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ANEXO IV',
        titulo: `ANEXO IV (Retificado) — Parecer Jurídico (${clone.parecerJuridicoSugestao})`,
        conteudoResumo: `Retificado por ${usuarioNome} em ${nowStr}.`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'Setor Jurídico'
      });
    } else if (etapaId === 'ETAPA_DIRETORIA_RELATOR') {
      if (!editDraft.assinatura) {
        toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital da Diretoria.');
        return;
      }
      const selectedCons = conselheirosAtivos.find(c => c.profissionalId === editDraft.relatorId || c.id === editDraft.relatorId);
      const resNome = (selectedCons?.profissionalNome || editDraft.relatorNome || clone.conselheiroRelatorNome || '').trim();
      clone.conselheiroRelatorId = selectedCons?.profissionalId || clone.conselheiroRelatorId;
      clone.conselheiroRelatorCpf = selectedCons?.profissionalCpf || clone.conselheiroRelatorCpf;
      clone.conselheiroRelatorInscricao = selectedCons?.profissionalInscricao || clone.conselheiroRelatorInscricao;
      clone.conselheiroRelatorNome = resNome;
      clone.diligenciasDeterminadas = String(editDraft.diligencias || '').trim() || undefined;
      clone.modeloC = {
        ...(clone.modeloC || {}),
        conselheiroRelatorId: clone.conselheiroRelatorId,
        conselheiroRelatorNome: resNome,
        despachoDiretoriaTexto: String(editDraft.despachoTexto || '').trim() || clone.modeloC?.despachoDiretoriaTexto,
        assinaturaDataUrl: editDraft.assinatura,
        assinadoPor: usuarioNome,
        assinadoEm: nowStr
      };
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO C',
        titulo: `MODELO C (Retificado) — Despacho da Diretoria (${resNome})`,
        conteudoResumo: `Retificado e assinado por ${usuarioNome} em ${nowStr}.`,
        conteudoCompletoHtml: buildHtmlModeloC(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'Diretoria Executiva'
      });
    } else if (etapaId === 'ETAPA_VOTO_RELATOR') {
      if (!editDraft.naoImpedimento) {
        toastService.warning('Declaração Art. 16 Obrigatória', 'Confirme a Declaração de Não Impedimento.');
        return;
      }
      if (!editDraft.assinatura) {
        toastService.warning('Assinatura Obrigatória', 'Capture a assinatura digital do Conselheiro Relator.');
        return;
      }
      clone.votoRelatorTexto = String(editDraft.votoTexto || '').trim();
      clone.modeloD = {
        ...(clone.modeloD || {
          tipoFolha: 'DEFESA_ADMINISTRATIVA',
          baseArt24Lei3820: true,
          baseResCff566: true,
          baseResCff700: false,
          baseJurisprudenciaSumula: false,
          declaracaoNaoImpedimento: true
        }),
        votoFundamentacao: clone.votoRelatorTexto,
        votoConclusao: editDraft.conclusao || 'INDEFERIDO',
        motivoDeferimento: editDraft.conclusao === 'DEFERIDO' ? String(editDraft.motivoDeferimento || '').trim() : undefined,
        declaracaoNaoImpedimento: true,
        assinaturaDataUrl: editDraft.assinatura,
        assinadoPor: clone.conselheiroRelatorNome || usuarioNome,
        assinadoEm: nowStr
      };
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO D',
        titulo: `MODELO D (Retificado) — Folha de Voto`,
        conteudoResumo: `Voto retificado por ${usuarioNome} em ${nowStr}. Conclusão: ${clone.modeloD.votoConclusao}.`,
        conteudoCompletoHtml: buildHtmlModeloD(clone, council),
        assinadoPor: clone.conselheiroRelatorNome || usuarioNome,
        setorResponsavel: 'Conselheiro Relator'
      });
    } else if (etapaId === 'ETAPA_PLENARIA') {
      clone.numeroReuniaoPlenaria = String(editDraft.reuniao || clone.numeroReuniaoPlenaria || '');
      clone.dataPlenaria = ymdToBr(String(editDraft.data || toYmd(new Date())));
      clone.resultadoJulgamento = editDraft.resultado || clone.resultadoJulgamento;
      clone.modeloE = {
        ...(clone.modeloE || {
          numeroReuniaoPlenaria: clone.numeroReuniaoPlenaria,
          tipoReuniao: 'ORDINARIA',
          dataReuniao: String(editDraft.data || toYmd(new Date())),
          tipoApreciacao: 'JULGAMENTO_RECURSO_DEFESA',
          resultadoPlenario: 'INDEFERIDO',
          tipoVotacao: 'UNANIMIDADE'
        }),
        numeroReuniaoPlenaria: clone.numeroReuniaoPlenaria,
        tipoReuniao: editDraft.tipoReuniao || 'ORDINARIA',
        dataReuniao: String(editDraft.data || toYmd(new Date())),
        resultadoPlenario: editDraft.resultado || 'INDEFERIDO',
        tipoVotacao: editDraft.tipoVotacao || 'UNANIMIDADE',
        placarVotacao: String(editDraft.placar || '').trim() || undefined,
        assinaturaPresidenteDataUrl: editDraft.assinaturaPres,
        assinaturaSecretarioDataUrl: editDraft.assinaturaSec
      };
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO E',
        titulo: `MODELO E (Retificado) — Certidão de Ata de Plenária`,
        conteudoResumo: `Ata retificada por ${usuarioNome} em ${nowStr}.`,
        conteudoCompletoHtml: buildHtmlModeloE(clone, council, diretoriaDocs),
        assinadoPor: usuarioNome,
        setorResponsavel: 'Plenária / Secretaria'
      });
    } else if (etapaId === 'ETAPA_NOTIFICACAO_MULTA') {
      clone.observacaoPadraoSiscon = String(editDraft.observacaoPadrao || '').trim();
      clone.complementoAutoMulta = String(editDraft.complemento || '').trim() || undefined;
      clone.notificacaoMultaVia = editDraft.via || clone.notificacaoMultaVia;
    } else if (etapaId === 'ETAPA_JUNTADA_AR') {
      clone.arNumeroRegistro = String(editDraft.arNumero || '').trim();
      clone.arDataPostagem = String(editDraft.arDataPostagem || clone.arDataPostagem || '');
      clone.arDataJuntada = String(editDraft.arDataJuntada || clone.arDataJuntada || '');
      if (clone.arDataJuntada) {
        const diasRecurso = Number(council.pafPrazoRecursoCffDias ?? 15);
        clone.prazoRecursoCffLimite = proximoDiaUtilYmd(addDaysYmd(clone.arDataJuntada, diasRecurso));
      }
    }

    const openDevs = (clone.devolucoesAlteracao || []).filter(
      d => d.etapaAlvo === etapaId && !d.retornadoEm
    );
    const hasOpenReturn = openDevs.length > 0;
    const targetFase =
      hasOpenReturn && openDevs[0].faseAnterior
        ? openDevs[0].faseAnterior
        : keepFase;
    const destSetor =
      hasOpenReturn && openDevs[0].setorOrigem
        ? openDevs[0].setorOrigem
        : completion.encaminhadoParaSetor || 'Próximo Setor';
    const destComp =
      hasOpenReturn && openDevs[0].solicitadoPorCompetencia
        ? openDevs[0].solicitadoPorCompetencia
        : completion.encaminhadoParaCompetencia;

    const etapaMeta = PAF_ETAPAS_MAP[etapaId];
    const resumoEdit =
      String(
        editDraft.resumo ||
          editDraft.texto ||
          editDraft.despachoTexto ||
          editDraft.votoTexto ||
          editDraft.observacoes ||
          editDraft.motivos ||
          ''
      ).trim() ||
      `Etapa "${etapaMeta.titulo}" alterada por ${usuarioNome} (${userAccess.setorLabel}).`;

    const mov = registrarMovimentacaoPAF(clone, {
      setorOrigem: userAccess.setorLabel,
      setorDestino: destSetor,
      faseNova: targetFase,
      situacao: hasOpenReturn
        ? `RETORNO DE DEVOLUÇÃO (${etapaMeta.modelo || etapaMeta.titulo})`
        : `ETAPA EDITADA (${etapaMeta.modelo || etapaMeta.titulo})`,
      descricao: hasOpenReturn
        ? `Etapa "${etapaMeta.titulo}" retificada por ${usuarioNome} (${userAccess.setorLabel}) e devolvida para ${destSetor}: ${resumoEdit}`
        : `Etapa "${etapaMeta.titulo}" alterada por ${usuarioNome} (${userAccess.setorLabel}).`,
      usuario: usuarioNome,
      etapaId,
      tipoMovimento: hasOpenReturn ? 'AVANCO' : 'EDICAO'
    });

    markEtapaConcluida(clone, {
      etapaId,
      usuario: usuarioNome,
      setorOrigem: userAccess.setorLabel || etapaMeta.setorResponsavelLabel,
      encaminhadoParaSetor: destSetor,
      encaminhadoParaCompetencia: destComp,
      faseDestino: targetFase,
      movSeq: mov.seq,
      isEditOnly: !hasOpenReturn,
      retornoResumo: resumoEdit
    });

    storageService.savePaf(clone);
    setEditingEtapaId(null);
    toastService.success(
      hasOpenReturn ? 'Alteração Concluída & Devolvida!' : 'Etapa Atualizada!',
      hasOpenReturn
        ? `As correções em "${etapaMeta.titulo}" foram salvas e retornaram para ciência de ${destSetor}.`
        : `Alterações em "${etapaMeta.titulo}" salvas com sucesso.`
    );
  };

  const handleDelete = () => {
    if (!userAccess.canDeletePaf) {
      toastService.error('Permissão Negada', 'Apenas a Administração Geral pode excluir um PAF.');
      return;
    }
    const res = storageService.deletePaf(paf.id);
    toastService.success(
      res.deletedTermo ? 'PAF e Auto de Infração Excluídos' : 'PAF Excluído',
      res.deletedTermo
        ? `O processo ${paf.numeroProcessoFisc} e o Auto de Infração/Termo ${res.deletedTermoNumero || paf.numeroAutoInfracao || ''} foram removidos.`
        : `O processo ${paf.numeroProcessoFisc} foi removido.`
    );
    setConfirmDelete(false);
    onDeleted?.();
    onClose();
  };

  const conselheirosOpcoes = funcionarios
    .filter(f => f.ativo && (f.cargoNome?.toUpperCase().includes('CONSELH') || f.cargoNome?.toUpperCase().includes('DIRET') || f.setorNome?.toUpperCase().includes('DIRETORIA')))
    .map(f => f.nome);

  //Prazo ativo para exibição no cabeçalho
  const getPrazoBadge = () => {
    if (paf.faseAtual === 'PRAZO_DEFESA') {
      const d = calcularDiasRestantesYmd(paf.dataFimPrazoDefesa);
      return d !== null ? { label: `Prazo Defesa: ${ymdToBr(paf.dataFimPrazoDefesa)}`, dias: d } : null;
    }
    if (paf.faseAtual === 'AGUARDANDO_INSTRUCAO') {
      const d = calcularDiasRestantesYmd(paf.dataLimiteInstrucao);
      return d !== null ? { label: `Limite Instrução: ${ymdToBr(paf.dataLimiteInstrucao)}`, dias: d } : null;
    }
    if (paf.faseAtual === 'AGUARDANDO_NOTIFICACAO_MULTA' && paf.prazoNotificacaoMultaLimite) {
      const d = calcularDiasRestantesYmd(paf.prazoNotificacaoMultaLimite);
      return d !== null ? { label: `Emitir Multa até: ${ymdToBr(paf.prazoNotificacaoMultaLimite)}`, dias: d } : null;
    }
    if (paf.faseAtual === 'PRAZO_RECURSO_CFF' && paf.prazoRecursoCffLimite) {
      const d = calcularDiasRestantesYmd(paf.prazoRecursoCffLimite);
      return d !== null ? { label: `Prazo CFF até: ${ymdToBr(paf.prazoRecursoCffLimite)}`, dias: d } : null;
    }
    if (paf.faseAtual === 'EM_COBRANCA_TESOURARIA' && paf.dataLimiteDividaAtiva) {
      const d = calcularDiasRestantesYmd(paf.dataLimiteDividaAtiva);
      return d !== null ? { label: `Limite Dívida Ativa: ${ymdToBr(paf.dataLimiteDividaAtiva)}`, dias: d } : null;
    }
    if (paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && paf.dataLimiteDividaAtiva && !paf.modeloG?.acaoExecucaoNumero) {
      const d = calcularDiasRestantesYmd(paf.dataLimiteDividaAtiva);
      return d !== null ? { label: `Execução CDA 120d: ${ymdToBr(paf.dataLimiteDividaAtiva)}`, dias: d } : null;
    }
    return null;
  };

  const prazoInfo = getPrazoBadge();
  const concludedEtapas = PAF_ETAPAS_META.filter(et => getEtapaCompletionInfo(paf, et.id).concluida);

  const renderStageAccessBanner = (
    etapaId: PafEtapaId,
    lock: ReturnType<typeof getEtapaLockState>
  ) => {
    const etapaMeta = PAF_ETAPAS_MAP[etapaId];
    if (requiresCienciaDevolutiva && lock.canActNow) {
      return (
        <div className="rounded-xl border-2 border-violet-300 bg-violet-50/90 p-3.5 text-xs text-violet-950 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-extrabold text-xs text-violet-950">
              Tramitação aguardando ciência na devolutiva destacada acima
            </div>
            <p className="text-[11px] text-violet-800">
              Este processo recebeu retorno de diligência ou de devolução ao setor anterior. Confirme a ciência no card em destaque no topo para liberar os formulários e botões desta etapa.
            </p>
          </div>
        </div>
      );
    }
    if (lock.isReturnedForEdit && lock.canActNow) {
      return (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
          <RotateCcw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold text-xs text-amber-950">
              Etapa devolvida para alteração — Edição liberada
            </div>
            <p className="text-[11px] text-amber-900">
              Devolvida por <strong>{lock.completionInfo.devolvidoPor || 'Setor'}</strong> (
              {lock.completionInfo.devolvidoPorSetor || 'Setor Posterior'}) em{' '}
              {lock.completionInfo.devolvidoEm || '---'}.{' '}
              {lock.completionInfo.devolucaoMotivo && (
                <>Motivo: <strong>"{lock.completionInfo.devolucaoMotivo}"</strong></>
              )}
            </p>
          </div>
        </div>
      );
    }

    if (lock.canActNow) return null;

    if (lock.lockedBySubsequentSector) {
      return (
        <div className="rounded-xl border border-rose-200 bg-rose-50/75 p-3.5 text-xs text-rose-950 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-xs text-rose-950">
              Etapa bloqueada — Outro setor já deu andamento
            </div>
            <p className="text-[11px] text-rose-800 mt-0.5">
              O setor <strong>{lock.lockedByOtherSectorName}</strong> já tramitou etapas posteriores. Não é possível avançar ou alterar esta etapa, a menos que o setor atual devolva o PAF para alteração.
            </p>
          </div>
        </div>
      );
    }

    if (lock.concluida) {
      return (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/75 p-3.5 text-xs text-emerald-950 flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-xs text-emerald-950">
              Etapa concluída e encaminhada
            </div>
            <p className="text-[11px] text-emerald-900 mt-0.5">
              Concluída por <strong>{lock.completionInfo.concluidaPor || 'Responsável'}</strong> em{' '}
              <strong>{lock.completionInfo.concluidaEm || '---'}</strong> → Encaminhada para:{' '}
              <strong>{lock.completionInfo.encaminhadoParaSetor || 'Próximo Setor'}</strong>. Sua atuação nesta fase já foi finalizada.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 flex items-start gap-2.5">
        <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
        <div>
          <div className="font-bold text-xs text-slate-800">
            Modo somente leitura — Competência de outro setor
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Esta etapa é de responsabilidade de <strong>{etapaMeta.setorResponsavelLabel}</strong>. Seu acesso atual ({userAccess.setorLabel}) permite apenas visualização.
          </p>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[95vh] sm:max-h-[94vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header Executivo Minimalista */}
        <div className="shrink-0 bg-white border-b border-slate-200 px-4 py-3.5 sm:px-5 sm:py-4 text-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] text-slate-500">
              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200/80 font-mono text-xs font-bold text-indigo-700 tabular-nums">
                PAF {paf.numeroProcessoFisc}
              </span>
              <span className="font-medium text-slate-700 tabular-nums">
                AI {paf.numeroAutoInfracao}
              </span>
              <span>·</span>
              <span className="tabular-nums">TI {paf.numeroTermo}</span>
              <span>·</span>
              <span className={`font-semibold ${paf.isInterior ? 'text-amber-700' : 'text-emerald-700'}`}>
                {paf.isInterior ? 'Interior (30d)' : 'Capital (15d)'}
              </span>
              {prazoInfo && (
                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums ${
                  prazoInfo.dias < 0
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : prazoInfo.dias <= 3
                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                    : 'bg-sky-50 border-sky-200 text-sky-800'
                }`}>
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{prazoInfo.label} ({prazoInfo.dias < 0 ? `${Math.abs(prazoInfo.dias)}d vencido` : `${prazoInfo.dias}d restantes`})</span>
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight break-words leading-snug">
              {paf.empresaRazaoSocial}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 break-words tabular-nums">
              CNPJ {paf.empresaCnpj} · Insc. {council.sigla}: {paf.empresaInscricao} · {paf.empresaCidade}/{paf.empresaUf} · {paf.naturezaInfracao}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              onClick={handleOpenProcessoIntegral}
              title={
                canViewProcessoIntegral
                  ? 'Abrir Processo Integral (Ficha PJ, Teor do AI, Defesa com Anexos e Decisões)'
                  : 'Acesso ao Processo Integral requer liberação prévia pelo Administrador'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                canViewProcessoIntegral
                  ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-2xs'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-500 border border-slate-200'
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
              onClick={() => printDossieCompletoPaf(paf, council)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>Imprimir Dossiê ({paf.pecasProcessuais?.length || 0} fls)</span>
            </button>
            {userAccess.canDeletePaf && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="p-2 rounded-xl bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                title="Excluir PAF e Auto de Infração vinculado"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Container Responsivo: Em telas pequenas permite rolagem contínua sem comprimir Etapa Atual/Abas; em sm+ mantém Status Bar e Abas fixas */}
        <div className="flex-1 min-h-0 overflow-y-auto sm:overflow-hidden flex flex-col">
          {/* Barra de Resumo Simples: Setor Atual, Relator/Funci/Diretor, Etapa e Reincidência */}
          <div className="shrink-0 bg-slate-50/90 border-b border-slate-200 px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 min-w-0">
              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Setor Atual:</span>
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-semibold ${setorAtualInfo.chipClass}`}>
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${setorAtualInfo.dotClass}`} />
                  {setorAtualInfo.setor}
                </span>
              </div>

              <span className="hidden sm:inline text-slate-300">|</span>

              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Com quem está:</span>
                <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${respAtualInfo.badgeClass}`}>
                  {respAtualInfo.papel}
                </span>
                <strong className="text-slate-900 font-semibold">{respAtualInfo.nome}</strong>
              </div>

              <span className="hidden sm:inline text-slate-300">|</span>

              <div className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500">Fase:</span>
                <span className={`font-semibold ${macroEtapaInfo.textColorClass}`}>
                  {macroEtapaInfo.etapaNumero}/5 · {meta.shortLabel}
                </span>
              </div>

              <span className="hidden md:inline text-slate-300">|</span>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/80 border border-indigo-200 text-indigo-800 font-semibold text-[11px]">
                <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                <span>Seu Acesso: {userAccess.setorLabel}</span>
              </span>

              {requiresCienciaDevolutiva && (
                <button
                  type="button"
                  onClick={() => setActiveTab('tramitacao')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-violet-600 hover:bg-violet-700 text-white font-bold text-[11px] shadow-xs animate-pulse cursor-pointer"
                >
                  <Bell className="w-3 h-3 shrink-0" />
                  <span>
                    {pendingDevolutivas.length === 1
                      ? '1 Devolutiva p/ Dar Ciência'
                      : `${pendingDevolutivas.length} Devolutivas p/ Dar Ciência`}
                  </span>
                </button>
              )}
            </div>

            {reincidencia && (
              <div className={`px-2.5 py-1 rounded-md border font-semibold text-[11px] flex items-center gap-1.5 ${
                reincidencia.reincidenciaVerificada
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}>
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span className="tabular-nums">
                  {reincidencia.reincidenciaVerificada
                    ? `Reincidente (${reincidencia.quantidadeMultas5Anos} multa(s) em 5 anos • ${reincidencia.grauMulta}ª Multa • R$ ${reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`
                    : `Primário em 5 anos (1ª Multa • R$ ${reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`}
                </span>
              </div>
            )}
          </div>

          {/* Tabs */}
          <div className="shrink-0 sticky top-0 z-10 sm:static flex border-b border-slate-200 bg-white px-3 sm:px-5 gap-1 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('tramitacao')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-[11px] sm:text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer shrink-0 ${
                activeTab === 'tramitacao'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Scale className="w-4 h-4 shrink-0" />
              <span>Tramitação & Ações da Etapa</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('autos')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-[11px] sm:text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer shrink-0 ${
                activeTab === 'autos'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span>Autos Digitais Paginados ({paf.pecasProcessuais?.length || 0} fls)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('historico')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-[11px] sm:text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer shrink-0 ${
                activeTab === 'historico'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <History className="w-4 h-4 shrink-0" />
              <span>Histórico de Movimentações ({paf.movimentacoes?.length || 0})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cadastro')}
              className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2.5 sm:py-3 text-[11px] sm:text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer shrink-0 ${
                activeTab === 'cadastro'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Cadastro, Posição Financeira & Reincidência</span>
            </button>
          </div>

          {/* Body */}
          <div className="sm:flex-1 sm:min-h-0 sm:overflow-y-auto p-3.5 sm:p-5 bg-slate-50/70 space-y-4 sm:space-y-5">
            {activeTab === 'tramitacao' && (
              <div className="space-y-4 sm:space-y-5">
                {requiresCienciaDevolutiva && (
                  <div className="rounded-2xl border-2 border-violet-500 bg-linear-to-br from-violet-50 via-fuchsia-50/80 to-white p-4 sm:p-5 shadow-md space-y-3.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-violet-200 pb-3">
                      <div className="flex items-start gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                          <Bell className="w-5 h-5 animate-bounce" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-extrabold text-violet-950">
                              Devolutiva / Retorno de Solicitação Aguardando Ciência
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-violet-600 text-white text-[10px] font-extrabold uppercase tracking-wide">
                              {pendingDevolutivas.length === 1
                                ? '1 pendente'
                                : `${pendingDevolutivas.length} pendentes`}
                            </span>
                          </div>
                          <p className="text-xs text-violet-900 mt-0.5">
                            Confira o retorno abaixo e clique em <strong>Dar Ciência na Devolutiva</strong> para registrar o recebimento e liberar os botões desta etapa.
                          </p>
                        </div>
                      </div>

                      {pendingDevolutivas.length > 1 && canConfirmarDevolutiva && (
                        <button
                          type="button"
                          onClick={() => handleConfirmarCienciaDevolutiva()}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-violet-700 hover:bg-violet-800 text-white rounded-xl text-xs font-extrabold shadow-sm shrink-0 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Dar Ciência em Todas ({pendingDevolutivas.length})
                        </button>
                      )}
                    </div>

                    <div className="space-y-3">
                      {pendingDevolutivas.map(dev => {
                        const tipoLabel =
                          dev.tipo === 'DILIGENCIA_RELATOR'
                            ? 'Retorno de Diligência do Relator'
                            : dev.tipo === 'DILIGENCIA_DIRETORIA'
                            ? 'Retorno de Diligência da Diretoria'
                            : 'Retorno de PAF Devolvido ao Setor Anterior';
                        const canThisItem = canUserGiveCienciaDevolutiva(
                          paf,
                          dev,
                          userAccess,
                          currentUser
                        );
                        return (
                          <div
                            key={dev.id}
                            className="bg-white rounded-xl border border-violet-200 p-3.5 sm:p-4 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-md bg-violet-100 text-violet-900 border border-violet-200 text-[10px] font-extrabold uppercase">
                                  {tipoLabel}
                                </span>
                                <span className="text-xs font-bold text-slate-900">
                                  {dev.titulo}
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold text-slate-500 tabular-nums shrink-0">
                                {dev.respondidoPor} · {dev.respondidoEm}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-slate-700">
                                Origem: {dev.setorOrigem}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-violet-500" />
                              <span className="px-2 py-0.5 rounded bg-violet-50 border border-violet-200 font-bold text-violet-900">
                                Destino: {dev.setorDestino}
                              </span>
                            </div>

                            {dev.solicitacaoOriginal && (
                              <div className="rounded-lg bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-xs text-amber-950">
                                <span className="font-bold">Solicitação / Motivo Original:</span>{' '}
                                <span className="whitespace-pre-wrap">{dev.solicitacaoOriginal}</span>
                              </div>
                            )}

                            <div className="rounded-lg bg-violet-50/70 border border-violet-200 px-3 py-2.5 text-xs text-slate-900">
                              <div className="text-[11px] font-extrabold uppercase text-violet-800 mb-0.5">
                                Retorno / Resposta / Alteração Realizada:
                              </div>
                              <p className="whitespace-pre-wrap leading-relaxed font-medium">
                                {dev.respostaTexto}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              {canThisItem ? (
                                <button
                                  type="button"
                                  onClick={() => handleConfirmarCienciaDevolutiva(dev.id)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-extrabold shadow-sm cursor-pointer"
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
                )}

                {!requiresCienciaDevolutiva && acknowledgedDevolutivas.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-950">
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">
                        <strong>Última devolutiva ciente:</strong> {acknowledgedDevolutivas[0].titulo} — ciente por{' '}
                        <strong>{acknowledgedDevolutivas[0].cientePor || 'Responsável'}</strong> em{' '}
                        {acknowledgedDevolutivas[0].cienteEm || '---'}.
                      </span>
                    </div>
                  </div>
                )}

                {paf.novoAutoPendenteAcao && (
                  <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-4 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-sky-600 shrink-0 mt-1.5" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-sky-950">
                              <Bell className="w-3.5 h-3.5 text-sky-600" />
                              Novo PAF Gerado por Auto de Infração (Fiscalização Eletrônica)
                            </span>
                            <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-900 font-mono text-[10px] font-semibold">
                              AI {paf.numeroAutoInfracao} · Termo {paf.numeroTermo}
                            </span>
                          </div>
                          <p className="text-[11px] text-sky-900 mt-1">
                            Lavrado por <strong>{paf.fiscalNome}</strong> em <strong>{paf.dataInfracao}</strong>
                            {paf.novoAutoCriadoEm ? ` (Instaurado em ${paf.novoAutoCriadoEm})` : ''}.
                            Prazo de defesa de {council.pafPrazoDefesaDias ?? 5} dias contínuos até{' '}
                            <strong>{ymdToBr(paf.dataFimPrazoDefesa)}</strong>.
                          </p>
                          {(paf.alertaRegraTexto || paf.setorAtribuidoRegra || (paf.regrasAplicadas && paf.regrasAplicadas.length > 0)) && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-800 font-semibold">
                                <GitBranch className="w-3 h-3" />
                                Regra: {paf.regrasAplicadas?.join(', ') || 'Regra Ativa'}
                              </span>
                              {paf.setorAtribuidoRegra && (
                                <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-900 font-semibold">
                                  Setor: {paf.setorAtribuidoRegra}
                                </span>
                              )}
                              {paf.alertaRegraTexto && (
                                <span className="px-2 py-0.5 rounded bg-white border border-sky-200 text-sky-900 font-medium">
                                  {paf.alertaRegraTexto}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      {canConfirmarCiencia ? (
                        <button
                          type="button"
                          onClick={handleConfirmarCienciaNovoAuto}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmar Conferência
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-sky-200 text-sky-900 text-[11px] font-semibold shrink-0">
                          Aguardando conferência (Fiscalização/Secretaria)
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {paf.defesaPendenteAcao && (
                  <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0 mt-1.5" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-amber-950">
                              Defesa Administrativa Recebida — Aguardando Análise
                            </span>
                            {paf.defesaProtocoloNumero && (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 font-mono text-[10px] font-semibold">
                                Prot. {paf.defesaProtocoloNumero}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900 text-[10px] font-semibold">
                              {paf.classificacaoDefesa}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-900 mt-1">
                            Recebida em <strong>{paf.defesaRecebidaEm || ymdToBr(paf.defesaDataProtocolo)}</strong> por{' '}
                            <strong>{paf.defesaRepresentanteLegal || paf.empresaRazaoSocial}</strong>. ANEXO I já juntado aos autos.
                          </p>
                        </div>
                      </div>
                      {canConfirmarCiencia ? (
                        <button
                          type="button"
                          onClick={handleConfirmarCienciaDefesaOnline}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmar Recebimento
                        </button>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-amber-900 text-[11px] font-semibold shrink-0">
                          Aguardando análise (Fiscalização/Secretaria)
                        </span>
                      )}
                    </div>
                    {paf.defesaMotivosFatoDireito && (
                      <div className="bg-white/95 border border-amber-200/80 rounded-lg p-3 text-[11px] text-slate-800 space-y-1">
                        <div className="font-semibold text-amber-950">Resumo das Razões Apresentadas:</div>
                        <p className="whitespace-pre-wrap leading-relaxed">{paf.defesaMotivosFatoDireito}</p>
                        {paf.defesaPedidoDiligencias && (
                          <p className="text-slate-600 pt-1">
                            <strong>Pedidos / Diligências:</strong> {paf.defesaPedidoDiligencias}
                          </p>
                        )}
                        {(paf.defesaAnexos?.length || 0) > 0 && (
                          <p className="text-indigo-700 font-semibold pt-1">
                            {paf.defesaAnexos!.length} anexo(s) comprobatório(s) juntado(s) na aba "Autos Digitais Paginados".
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Andamento Simplificado em 5 Etapas + Detalhe Opcional (15 Passos POP 002) & Modelos */}
                <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3.5 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                          Andamento do Processo
                        </h3>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200/70 text-[11px] font-semibold text-indigo-700 tabular-nums">
                          Etapa {macroEtapaInfo.etapaNumero}/5 · Passo {resolvePassoAtualPAF(paf)}/15
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {MATRIZ_15_PASSOS_PAF.find(s => s.passo === resolvePassoAtualPAF(paf))?.titulo} —{' '}
                        <span className="text-slate-600 font-medium">{setorAtualInfo.acaoCurta}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canQuickForward && !['AGUARDANDO_AD_REFERENDUM', 'AGUARDANDO_RELATOR_DIRETORIA', 'AGUARDANDO_PLENARIA', 'ARQUIVADO_DEFERIDO', 'ARQUIVADO_PAGO'].includes(paf.faseAtual) && (
                        <>
                          <button
                            type="button"
                            disabled={requiresCienciaDevolutiva}
                            onClick={() => handleEncaminharRapido('DIRETORIA_RELATOR')}
                            className="px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 disabled:opacity-45 border border-violet-200 text-violet-800 text-[11px] font-semibold cursor-pointer transition-colors"
                            title="Enviar este PAF para a fila da Diretoria (Portal da Diretoria)"
                          >
                            Encaminhar Diretoria
                          </button>
                          <button
                            type="button"
                            disabled={requiresCienciaDevolutiva}
                            onClick={() => handleEncaminharRapido('PLENARIO')}
                            className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 disabled:opacity-45 border border-sky-200 text-sky-800 text-[11px] font-semibold cursor-pointer transition-colors"
                            title="Colocar este PAF em pauta no Plenário (Conselheiros)"
                          >
                            Encaminhar Plenário
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowMatrizDetalhada(v => !v)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold cursor-pointer transition-colors"
                      >
                        {showMatrizDetalhada ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>{showMatrizDetalhada ? 'Ocultar 15 passos' : 'Ver 15 passos'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Trilha Intuitiva em 5 Etapas */}
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                    {PAF_MACRO_ETAPAS.map(step => {
                      const finished = paf.faseAtual === 'ARQUIVADO_DEFERIDO' || paf.faseAtual === 'ARQUIVADO_PAGO';
                      const done = finished || macroEtapaInfo.etapaNumero > step.numero;
                      const active = !finished && macroEtapaInfo.etapaNumero === step.numero;
                      return (
                        <div
                          key={step.numero}
                          className={`rounded-xl border px-3 py-2.5 transition-colors ${
                            active
                              ? 'bg-indigo-50/75 border-indigo-300 text-indigo-950'
                              : done
                              ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                              : 'bg-slate-50/70 border-slate-200/80 text-slate-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold">
                              {step.numero}. {step.titulo}
                            </span>
                            {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                            {active && <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0" />}
                          </div>
                          <div className="text-[11px] mt-0.5 leading-snug opacity-85">
                            {step.descricao}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Matriz Detalhada 15 Passos (Opcional / Expansível) */}
                  {showMatrizDetalhada && (
                    <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-15 gap-1 text-[10px] pt-1">
                      {MATRIZ_15_PASSOS_PAF.map(s => {
                        const currentStep = resolvePassoAtualPAF(paf);
                        const done = currentStep > s.passo;
                        const active = currentStep === s.passo;
                        return (
                          <div
                            key={s.passo}
                            title={`Passo ${s.passo}: ${s.titulo} (${s.setor}) — ${s.descricao}`}
                            className={`px-1.5 py-1.5 rounded-lg border text-center font-semibold transition-colors leading-tight ${
                              active
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : done
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-50 text-slate-500 border-slate-200'
                            }`}
                          >
                            <div className="tabular-nums">{s.passo}</div>
                            <div className="text-[9px] truncate">{s.modelo ? `Mod.${s.modelo}` : s.setor.split('/')[0].trim()}</div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Barra de Impressão Rápida — Modelos Oficiais (A a G) */}
                  <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 mr-1">Documentos:</span>
                    <button
                      type="button"
                      onClick={() => printModeloAPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50/80 hover:bg-amber-100 border border-amber-200/80 text-amber-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. A (Ad Ref.)
                    </button>
                    <button
                      type="button"
                      onClick={() => reincidencia && printModeloBPaf(paf, council, reincidencia)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50/80 hover:bg-indigo-100 border border-indigo-200/80 text-indigo-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. B (Instrução)
                    </button>
                    <button
                      type="button"
                      onClick={() => printModeloCPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-50/80 hover:bg-violet-100 border border-violet-200/80 text-violet-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. C (Despacho)
                    </button>
                    <button
                      type="button"
                      onClick={() => printModeloDPaf(paf, council)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50/80 hover:bg-sky-100 border border-sky-200/80 text-sky-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. D (Voto)
                    </button>
                    <button
                      type="button"
                      onClick={() => printModeloEPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50/80 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. E (Ata Plen.)
                    </button>
                    <button
                      type="button"
                      onClick={() => printModeloFPaf(paf, council)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-50/80 hover:bg-cyan-100 border border-cyan-200/80 text-cyan-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. F (Rec. CFF)
                    </button>
                    <button
                      type="button"
                      onClick={() => printModeloGPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50/80 hover:bg-rose-100 border border-rose-200/80 text-rose-900 text-[11px] font-semibold cursor-pointer transition-colors"
                    >
                      <Printer className="w-3 h-3" /> Mod. G (Cob./DA)
                    </button>
                  </div>
                </div>

              {/* ETAPA 1: PRAZO DE DEFESA (5 DIAS) */}
              {paf.faseAtual === 'PRAZO_DEFESA' && (
                <div className="space-y-3">
                  {renderStageAccessBanner('ETAPA_DEFESA', lockDefesa)}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className={`lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs ${!lockDefesa.canActNow ? 'opacity-70' : ''}`}>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <h3 className="font-bold text-sm text-slate-900">
                            Protocolar Defesa Administrativa (ANEXO I Digital)
                          </h3>
                          <p className="text-xs text-slate-500">
                            Prazo de 5 dias contínuos: <strong>{ymdToBr(paf.dataInicioPrazoDefesa)}</strong> até <strong>{ymdToBr(paf.dataFimPrazoDefesa)}</strong> (classificação Tempestiva/Intempestiva automática).
                          </p>
                        </div>
                      </div>
                      <fieldset disabled={!lockDefesa.canActNow || requiresCienciaDevolutiva} className="space-y-4">

                    {protocolosEmpresa.length > 0 && (
                      <div className="bg-sky-50 border border-sky-200 rounded-lg p-3">
                        <label className="block text-xs font-bold text-sky-900 mb-1">
                          Vincular Protocolo Existente do Estabelecimento (Opcional)
                        </label>
                        <select
                          value={defesaProtocoloId}
                          onChange={e => handleSelectProtocoloExistente(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-sky-300 bg-white"
                        >
                          <option value="">-- Gerar protocolo automático ou informar manualmente --</option>
                          {protocolosEmpresa.map((pr: any) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.numeroProtocolo} — {pr.tipo} ({pr.dataAbertura})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Nº do Protocolo da Defesa</label>
                        <input
                          type="text"
                          value={defesaProtocoloNumero}
                          onChange={e => setDefesaProtocoloNumero(e.target.value)}
                          placeholder="Auto se vazio (ex: PROT-DEF-2026/...)"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data de Protocolo da Defesa *</label>
                        <input
                          type="date"
                          value={defesaDataProtocolo}
                          onChange={e => setDefesaDataProtocolo(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                        <div className="mt-1 text-[11px] font-bold">
                          Classificação prevista:{' '}
                          <span className={classificarDefesaPorData(defesaDataProtocolo, paf.dataFimPrazoDefesa) === 'TEMPESTIVA' ? 'text-emerald-700' : 'text-rose-700'}>
                            {classificarDefesaPorData(defesaDataProtocolo, paf.dataFimPrazoDefesa)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Representante Legal / Signatário</label>
                        <input
                          type="text"
                          value={defesaRepresentante}
                          onChange={e => setDefesaRepresentante(e.target.value)}
                          placeholder="Sócio Administrador / Procurador"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={defesaProcuracao}
                            onChange={e => setDefesaProcuracao(e.target.checked)}
                            className="rounded border-slate-300 text-indigo-600"
                          />
                          Procuração / Contrato Social Anexado
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Farmacêutico RT / Envolvido (Opcional)</label>
                        <input
                          type="text"
                          value={defesaRtNome}
                          onChange={e => setDefesaRtNome(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Inscrição CRF do Farmacêutico</label>
                        <input
                          type="text"
                          value={defesaRtInscricao}
                          onChange={e => setDefesaRtInscricao(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Motivos de Fato e de Direito (ANEXO I) *</label>
                      <textarea
                        rows={4}
                        value={defesaMotivos}
                        onChange={e => setDefesaMotivos(e.target.value)}
                        placeholder="Descreva os argumentos e justificativas apresentadas na defesa..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Pedidos / Diligências Solicitadas (Opcional)</label>
                      <input
                        type="text"
                        value={defesaDiligencias}
                        onChange={e => setDefesaDiligencias(e.target.value)}
                        placeholder="Ex: Juntada de atestado médico, nova vistoria, revisão de horário..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Anexos Digitais da Defesa (PDF/Imagens)</label>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Upload className="w-4 h-4 text-indigo-600" />
                        Anexar Documentos Comprobatórios
                        <input type="file" multiple onChange={handleUploadDefesaAnexo} className="hidden" />
                      </label>
                      {defesaAnexos.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {defesaAnexos.map((ax, i) => (
                            <span key={i} className="px-2 py-1 rounded bg-indigo-50 border border-indigo-200 text-[11px] font-semibold text-indigo-800">
                              {ax.nome}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!lockDefesa.canActNow}
                      onClick={handleRegistrarDefesaAnexoI}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      Registrar Defesa (ANEXO I) & Avançar p/ Instrução
                    </button>
                      </fieldset>
                  </div>

                  {/* Decurso Sem Defesa */}
                  <div className={`bg-amber-50/70 rounded-xl border border-amber-200 p-5 flex flex-col justify-between space-y-4 ${!lockDefesa.canActNow ? 'opacity-70' : ''}`}>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                        <AlertTriangle className="w-5 h-5 text-amber-600" />
                        Decurso de Prazo Sem Defesa
                      </div>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        Caso o estabelecimento não tenha apresentado defesa escrita no prazo legal de <strong>5 dias contínuos</strong> (encerrado em <strong>{ymdToBr(paf.dataFimPrazoDefesa)}</strong>), certifique o decurso de prazo para instrução direta via <strong>Homologação "Ad Referendum"</strong> (Seção 7.6 do POP 002).
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!lockDefesa.canActNow || requiresCienciaDevolutiva}
                      onClick={handleEncerrarSemDefesa}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      Certificar Sem Defesa & Ir para Instrução
                    </button>
                  </div>
                </div>
                </div>
              )}

              {/* ETAPA 2: AGUARDANDO INSTRUÇÃO (MODELO B — 7 QUESITOS) */}
              {paf.faseAtual === 'AGUARDANDO_INSTRUCAO' && reincidencia && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_INSTRUCAO', lockInstrucao)}

                  {(paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
                    (lockInstrucao.isReturnedForEdit &&
                      (Boolean(paf.diligenciasDeterminadas) || Boolean(paf.modeloC?.despachoDiretoriaTexto)))) && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-extrabold text-amber-950 uppercase">
                          <MessageSquareMore className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>Diligência Determinada pela Diretoria Executiva (Modelo C)</span>
                        </div>
                        {paf.modeloC?.diretorAssinanteNome && (
                          <span className="px-2 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px] font-bold">
                            Solicitado por {paf.modeloC.diretorAssinanteNome}
                          </span>
                        )}
                      </div>
                      <div className="bg-white rounded-lg border border-amber-200 p-3 text-xs text-slate-800 whitespace-pre-wrap">
                        <strong>Solicitação / Questionamento:</strong>{' '}
                        {paf.diligenciasDeterminadas ||
                          paf.modeloC?.despachoDiretoriaTexto ||
                          lockInstrucao.completionInfo.devolucaoMotivo ||
                          'Responder diligência solicitada pela Diretoria Executiva.'}
                      </div>
                      <fieldset disabled={!lockInstrucao.canActNow || requiresCienciaDevolutiva} className="space-y-2.5">
                        <div>
                          <label className="block text-xs font-bold text-amber-950 mb-1">
                            Resposta Técnica da Fiscalização à Diligência da Diretoria *
                          </label>
                          <textarea
                            rows={3}
                            value={respostaDiligenciaDirTexto}
                            onChange={e => setRespostaDiligenciaDirTexto(e.target.value)}
                            placeholder="Descreva os esclarecimentos, vistorias ou documentos levantados pela Fiscalização para devolver à Diretoria..."
                            className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={!lockInstrucao.canActNow}
                          onClick={handleResponderDiligenciaDiretoria}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Registrar Resposta da Diligência & Devolver à Diretoria
                        </button>
                      </fieldset>
                    </div>
                  )}

                  <div className="border-b border-slate-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Instrução Digital — MODELO B (Ficha de Instrução de Processo — Res. CFF 566/12)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Conferência automática dos 7 quesitos objetivos, reincidência de 5 anos e bifurcação Art. 7º.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => printModeloBPaf(paf, council, reincidencia)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Pré-visualizar Modelo B
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Quesitos 3 & 4 — Defesa Apurada</div>
                      <div className="text-sm font-extrabold text-slate-900 mt-1">{paf.classificacaoDefesa}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {paf.defesaProtocoloNumero ? `Prot. ${paf.defesaProtocoloNumero}` : 'Sem protocolo de defesa'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Quesito 6 — Reincidência (5 anos)</div>
                      <div className={`text-sm font-extrabold mt-1 ${reincidencia.reincidenciaVerificada ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {reincidencia.reincidenciaVerificada
                          ? `${reincidencia.grauMulta}ª Multa (${reincidencia.quantidadeMultas5Anos} anterior(es))`
                          : 'Primário (1ª Multa)'}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                        Base sugerida: R$ {reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50">
                      <div className="text-[11px] font-bold uppercase text-indigo-700">Bifurcação Automática (Ritos 1 e 2)</div>
                      <div className="text-sm font-extrabold text-indigo-950 mt-1">
                        {paf.classificacaoDefesa === 'TEMPESTIVA'
                          ? 'Diretoria — Relator Direto (Mod. C)'
                          : 'Diretoria — Ad Referendum (Mod. A)'}
                      </div>
                      <div className="text-xs text-indigo-700 mt-0.5">
                        Prazo instrução: {paf.prazoInstrucaoDias} dias ({paf.isInterior ? 'Interior' : 'Capital'})
                      </div>
                    </div>
                  </div>

                  {/* Quesitos editáveis do Modelo B */}
                  <fieldset disabled={!lockInstrucao.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockInstrucao.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">1. Estabelecimento regular?</label>
                      <select value={modBQ1} onChange={e => setModBQ1(e.target.value as any)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white">
                        <option value="SIM">Sim</option>
                        <option value="NAO">Não</option>
                        <option value="NAO_APLICA">Não se aplica</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">2. Prazo legal 5 dias observado?</label>
                      <select value={modBQ2} onChange={e => setModBQ2(e.target.value as any)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white">
                        <option value="SIM">Sim</option>
                        <option value="NAO">Não</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">5. Representatividade comprovada?</label>
                      <select value={modBQ5} onChange={e => setModBQ5(e.target.value as any)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white">
                        <option value="SIM">Sim</option>
                        <option value="NAO">Não</option>
                        <option value="NAO_APLICA">Não se aplica (sem defesa)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">7. Regularizado posteriormente?</label>
                      <select value={modBQ7} onChange={e => setModBQ7(e.target.value as any)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white">
                        <option value="NAO">Não</option>
                        <option value="SIM">Sim (Regularizado)</option>
                        <option value="PARCIAL">Parcial</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Observações / Síntese da Instrução (Modelo B — Opcional)</label>
                    <textarea
                      rows={2}
                      value={modBResumo}
                      onChange={e => setModBResumo(e.target.value)}
                      placeholder="Informações complementares da ficha de instrução..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!lockInstrucao.canActNow}
                    onClick={handleConcluirInstrucaoAnexoII}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    Gerar MODELO B, Juntar Reincidência & Encaminhar
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 3A: AD REFERENDUM (MODELO A — SEM DEFESA / INTEMPESTIVA) */}
              {paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM' && (
                <div className="bg-white rounded-xl border border-amber-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_AD_REFERENDUM', lockAdRef)}
                  <div className="border-b border-amber-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Diretoria — MODELO A: Homologação "Ad Referendum" com Certidão
                      </h3>
                      <p className="text-xs text-slate-500">
                        Processo sem defesa ou com defesa intempestiva. Registre a decisão da Presidência/Diretoria com assinatura digital.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleOpenProcessoIntegral}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                          canViewProcessoIntegral
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                        }`}
                      >
                        {canViewProcessoIntegral ? <FileStack className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                        <span>Consultar Processo Integral</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => printModeloAPaf(paf, council, diretoriaDocs)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Imprimir Modelo A
                      </button>
                    </div>
                  </div>

                  <fieldset disabled={!lockAdRef.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockAdRef.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Decisão Ad Referendum</label>
                        <select
                          value={adRefResultado}
                          onChange={e => setAdRefResultado(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                        >
                          <option value="INDEFERIDO">INDEFERIDO — Aplicar Penalidade de Multa</option>
                          <option value="DEFERIDO">DEFERIDO — Anular/Arquivar PAF</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Nº Reunião Diretoria/Plenária</label>
                        <input
                          type="text"
                          value={adRefReuniao}
                          onChange={e => setAdRefReuniao(e.target.value)}
                          placeholder="Ex: 520ª Reunião Plenária"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data da Homologação</label>
                        <input
                          type="date"
                          value={adRefData}
                          onChange={e => setAdRefData(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Despacho / Observação da Diretoria</label>
                      <textarea
                        rows={3}
                        value={adRefObservacao}
                        onChange={e => setAdRefObservacao(e.target.value)}
                        placeholder="Ex: Homologado Ad Referendum da Diretoria pela manutenção do Auto de Infração por ausência de defesa tempestiva..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <PafAssinaturaBox
                      label="Assinatura Digital da Diretoria — MODELO A (Ad Referendum)"
                      signerName={usuarioNome}
                      signerRole="Diretoria Executiva"
                      signerDocument={currentUser?.documento}
                      signatureDataUrl={adRefAssinatura}
                      signedBy={paf.modeloA?.assinadoPor}
                      signedAt={paf.modeloA?.assinadoEm}
                      required
                      disabled={!lockAdRef.canActNow}
                      onChange={setAdRefAssinatura}
                    />

                    <button
                      type="button"
                      disabled={!lockAdRef.canActNow}
                      onClick={handleHomologarAdReferendum}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      Assinar & Registrar Homologação (MODELO A)
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 3B: SETOR JURÍDICO (DEFESA TEMPESTIVA - ANEXO IV) */}
              {paf.faseAtual === 'AGUARDANDO_PARECER_JURIDICO' && (
                <div className="bg-white rounded-xl border border-purple-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_PARECER_JURIDICO', lockJuridico)}
                  <div className="border-b border-purple-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Setor Jurídico — Análise da Defesa Tempestiva e Parecer (ANEXO IV)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Defesa registrada (Prot. {paf.defesaProtocoloNumero}). Razões alegadas: <em>"{paf.defesaMotivosFatoDireito || '---'}"</em>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenProcessoIntegral}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                        canViewProcessoIntegral
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                      }`}
                    >
                      {canViewProcessoIntegral ? <FileStack className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                      <span>Consultar Processo Integral (AI + Defesa + Anexos)</span>
                    </button>
                  </div>

                  <fieldset disabled={!lockJuridico.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockJuridico.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Conclusão / Sugestão Jurídica</label>
                      <select
                        value={parecerSugestao}
                        onChange={e => setParecerSugestao(e.target.value as any)}
                        className="w-full sm:w-96 px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                      >
                        <option value="INDEFERIMENTO">Pelo INDEFERIMENTO da Defesa (Manutenção do AI)</option>
                        <option value="DEFERIMENTO">Pelo DEFERIMENTO da Defesa (Anulação do AI)</option>
                        <option value="DILIGENCIA">Pela Realização de DILIGÊNCIA Complementar</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Fundamentação do Parecer Jurídico *</label>
                      <textarea
                        rows={5}
                        value={parecerTexto}
                        onChange={e => setParecerTexto(e.target.value)}
                        placeholder="Redija o Parecer Jurídico analisando preliminares, tempestividade, mérito e legislação aplicável (Lei 3.820/60, Res. CFF 566/2012, 700/2021)..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!lockJuridico.canActNow}
                      onClick={handleEmitirParecerJuridico}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Scale className="w-4 h-4" />
                      Emitir Parecer Jurídico & Enviar à Diretoria
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 4: DIRETORIA DESIGNA CONSELHEIRO RELATOR (MODELO C) */}
              {paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA' && (
                <div className="bg-white rounded-xl border border-violet-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_DIRETORIA_RELATOR', lockDirRelator)}
                  <div className="border-b border-violet-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Diretoria — MODELO C: Folha de Despacho & Designação de Conselheiro Relator
                      </h3>
                      <p className="text-xs text-slate-500">
                        {paf.parecerJuridicoSugestao ? (
                          <>Parecer Jurídico opinou por: <strong>{paf.parecerJuridicoSugestao}</strong>.</>
                        ) : (
                          <><strong>Rito 2 (Defesa Tempestiva):</strong> Encaminhamento Direto pós-Instrução (Modelo B).</>
                        )}{' '}
                        Selecione um Conselheiro ativo cadastrado em "Conselheiros e Diretoria".
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleOpenProcessoIntegral}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                          canViewProcessoIntegral
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                        }`}
                      >
                        {canViewProcessoIntegral ? <FileStack className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                        <span>Consultar Processo Integral</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => printModeloCPaf(paf, council, diretoriaDocs)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 border border-violet-200 text-violet-900 text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Imprimir Modelo C
                      </button>
                    </div>
                  </div>

                  {(paf.modeloC?.respostaDiligenciaFiscalizacao ||
                    paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA') && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50/85 p-3.5 text-xs text-emerald-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>Retorno da Fiscalização após Diligência da Diretoria</span>
                      </div>
                      <p className="text-[11px]">
                        <strong>Resposta / Encaminhamento:</strong>{' '}
                        {paf.modeloC?.respostaDiligenciaFiscalizacao ||
                          paf.modeloC?.resumoFiscalizacao ||
                          'Reencaminhado pela Fiscalização após atendimento da diligência.'}
                        {paf.modeloC?.respondidoDiligenciaPor && (
                          <span className="opacity-75">
                            {' '}· por {paf.modeloC.respondidoDiligenciaPor} ({paf.modeloC.respondidoDiligenciaEm || '---'})
                          </span>
                        )}
                      </p>
                    </div>
                  )}

                  <fieldset disabled={!lockDirRelator.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockDirRelator.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Decisão da Diretoria (Modelo C) *</label>
                        <select
                          value={diretoriaDecisao}
                          onChange={e => setDiretoriaDecisao(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                        >
                          <option value="DESIGNAR_RELATOR">Designar Conselheiro Relator (Modelo D)</option>
                          <option value="BAIXAR_DILIGENCIA">Baixar em Diligência à Fiscalização</option>
                          <option value="REMESSA_PLENARIO">Remeter Direto à Pauta do Plenário</option>
                        </select>
                      </div>

                      {diretoriaDecisao === 'DESIGNAR_RELATOR' && (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Conselheiro Relator Ativo *</label>
                        {conselheirosAtivos.length > 0 ? (
                          <select
                            value={relatorId}
                            onChange={e => {
                              const id = e.target.value;
                              setRelatorId(id);
                              const found = conselheirosAtivos.find(c => c.profissionalId === id || c.id === id);
                              if (found) setRelatorNome(found.profissionalNome);
                            }}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                          >
                            <option value="">-- Selecione o Conselheiro Relator --</option>
                            {conselheirosAtivos.map(c => (
                              <option key={c.id} value={c.profissionalId}>
                                {c.profissionalNome} (CRF: {c.profissionalInscricao} • {c.tipoMandato === 'CONSELHEIRO_FEDERAL' ? 'Federal' : 'Regional'})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <>
                            <input
                              type="text"
                              list="lista-conselheiros-paf"
                              value={relatorNome}
                              onChange={e => setRelatorNome(e.target.value)}
                              placeholder="Cadastre mandatos em Conselheiros e Diretoria ou digite..."
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                            />
                            <datalist id="lista-conselheiros-paf">
                              {conselheirosOpcoes.map((nome, i) => (
                                <option key={i} value={nome} />
                              ))}
                            </datalist>
                          </>
                        )}
                      </div>
                      )}

                      {diretoriaDecisao === 'BAIXAR_DILIGENCIA' && (
                      <div>
                        <label className="block text-xs font-bold text-amber-900 mb-1">Diligências Determinadas à Fiscalização *</label>
                        <input
                          type="text"
                          value={diligenciasTexto}
                          onChange={e => setDiligenciasTexto(e.target.value)}
                          placeholder="Descreva o que a Fiscalização deve apurar/esclarecer..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-amber-50/40"
                        />
                      </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Texto do Despacho da Diretoria (Modelo C — Opcional)</label>
                      <input
                        type="text"
                        value={despachoDiretoriaTexto}
                        onChange={e => setDespachoDiretoriaTexto(e.target.value)}
                        placeholder={
                          diretoriaDecisao === 'BAIXAR_DILIGENCIA'
                            ? 'Orientações complementares à Fiscalização...'
                            : 'Ex: Encaminhe-se ao Conselheiro Relator para análise e emissão de Folha de Voto (Modelo D).'
                        }
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <PafAssinaturaBox
                      label="Assinatura Digital da Diretoria — MODELO C (Despacho)"
                      signerName={usuarioNome}
                      signerRole="Diretoria Executiva"
                      signerDocument={currentUser?.documento}
                      signatureDataUrl={modeloCAssinatura}
                      signedBy={paf.modeloC?.assinadoPor}
                      signedAt={paf.modeloC?.assinadoEm}
                      required
                      disabled={!lockDirRelator.canActNow}
                      onChange={setModeloCAssinatura}
                    />

                    <button
                      type="button"
                      disabled={!lockDirRelator.canActNow}
                      onClick={handleDesignarRelatorDiretoria}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <FileText className="w-4 h-4" />
                      {diretoriaDecisao === 'BAIXAR_DILIGENCIA'
                        ? 'Assinar MODELO C & Baixar em Diligência à Fiscalização'
                        : diretoriaDecisao === 'REMESSA_PLENARIO'
                        ? 'Assinar MODELO C & Remeter ao Plenário'
                        : 'Assinar MODELO C & Enviar ao Conselheiro Relator'}
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 5: JULGAMENTO EM PLENÁRIA — DIVIDIDO EM 5A (CONSELHEIRO RELATOR — MODELO D) E 5B (SECRETARIA/PLENÁRIO — MODELO E) */}
              {paf.faseAtual === 'AGUARDANDO_PLENARIA' && (
                <div className="space-y-4">
                  {/* BLOCO 5A: VOTO DO CONSELHEIRO RELATOR (MODELO D) */}
                  <div className="bg-white rounded-xl border border-indigo-200 p-5 space-y-4 shadow-xs">
                    {renderStageAccessBanner('ETAPA_VOTO_RELATOR', lockVotoRelator)}
                    <div className="border-b border-indigo-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          5A. Conselheiro Relator — MODELO D (Folha de Voto)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Relator Designado: <strong>{paf.conselheiroRelatorNome || 'A definir'}</strong> • Folha de Voto: <strong>{paf.folhaVotoNumero || 'S/N'}</strong>
                          {paf.modeloD?.votoConclusao && (
                            <span className="ml-2 px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[10px]">
                              Voto Protocolado: {paf.modeloD.votoConclusao}
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleOpenProcessoIntegral}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                            canViewProcessoIntegral
                              ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-500'
                          }`}
                        >
                          {canViewProcessoIntegral ? <FileStack className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 shrink-0" />}
                          <span>Consultar Processo Integral (Ficha PJ + AI + Defesa + Anexos)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => printModeloDPaf(paf, council)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 text-xs font-bold whitespace-nowrap cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" /> Imprimir Mod. D
                        </button>
                      </div>
                    </div>

                    {lastAnsweredDiligencia && (
                      <div className="rounded-xl border border-emerald-300 bg-emerald-50/80 p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-950 uppercase">
                            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                            Diligência Digital Respondida & Devolvida ao Relator
                          </span>
                          <span className="px-2 py-0.5 rounded bg-emerald-200 text-emerald-950 text-[10px] font-bold">
                            {getDiligenciaSetorLabel(lastAnsweredDiligencia.setorDestinoNome || lastAnsweredDiligencia.setorDestino)} • {lastAnsweredDiligencia.respondidoEm}
                          </span>
                        </div>
                        <div className="text-xs text-slate-800 space-y-1 bg-white/90 rounded-lg border border-emerald-200 p-3">
                          <div>
                            <strong>Questionamento:</strong> {lastAnsweredDiligencia.questionamento}
                          </div>
                          <div>
                            <strong>Resposta ({lastAnsweredDiligencia.respondidoPor}):</strong>{' '}
                            <span className="whitespace-pre-wrap">{lastAnsweredDiligencia.respostaTexto}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    <fieldset disabled={!lockVotoRelator.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockVotoRelator.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Conclusão do Voto do Relator</label>
                          <select
                            value={plenariaResultado}
                            onChange={e => setPlenariaResultado(e.target.value as any)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                          >
                            <option value="INDEFERIDO">INDEFERIDO (Manter Auto / Aplicar Multa)</option>
                            <option value="DEFERIDO">DEFERIDO (Acatar Defesa / Arquivar PAF)</option>
                          </select>
                        </div>
                        {plenariaResultado === 'DEFERIDO' && (
                          <div>
                            <label className="block text-xs font-bold text-emerald-800 mb-1">Motivo do Deferimento (Art. 11/12 Res. 566/12) *</label>
                            <input
                              type="text"
                              value={motivoDeferimento}
                              onChange={e => setMotivoDeferimento(e.target.value)}
                              placeholder="Ex: Comprovação de justificativa legal acolhida..."
                              className="w-full px-3 py-2 text-xs rounded-lg border border-emerald-300 bg-emerald-50/40"
                            />
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Fundamentação do Voto do Relator (Modelo D) *</label>
                        <textarea
                          rows={4}
                          value={votoRelatorTexto}
                          onChange={e => setVotoRelatorTexto(e.target.value)}
                          placeholder="Transcreva o relatório e o voto fundamentado do Conselheiro Relator..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>

                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <label className="flex items-start gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={declaracaoNaoImpedimento}
                            onChange={e => setDeclaracaoNaoImpedimento(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300 text-indigo-600"
                          />
                          <span>
                            Declaração Obrigatória de Não Impedimento/Suspeição (Art. 16 § único RI): O Conselheiro Relator declara não possuir vínculo, parentesco ou impedimento legal com o estabelecimento autuado.
                          </span>
                        </label>
                      </div>

                      <PafAssinaturaBox
                        label="Assinatura Digital do Conselheiro Relator — MODELO D (Folha de Voto)"
                        signerName={paf.conselheiroRelatorNome || usuarioNome}
                        signerRole="Conselheiro Relator"
                        signerDocument={paf.conselheiroRelatorCpf || currentUser?.documento}
                        signatureDataUrl={modeloDAssinatura}
                        signedBy={paf.modeloD?.assinadoPor}
                        signedAt={paf.modeloD?.assinadoEm}
                        required
                        disabled={!lockVotoRelator.canActNow}
                        onChange={setModeloDAssinatura}
                      />

                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          disabled={!lockVotoRelator.canActNow}
                          onClick={handleSalvarVotoRelatorModeloD}
                          className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                        >
                          <FileCheck2 className="w-4 h-4" />
                          Assinar e Protocolar Folha de Voto (MODELO D) & Enviar ao Plenário
                        </button>
                        <button
                          type="button"
                          disabled={!lockVotoRelator.canActNow}
                          onClick={() => setShowDiligenciaRelatorBox(v => !v)}
                          className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-50 hover:bg-amber-100 border border-amber-300 disabled:opacity-50 text-amber-900 rounded-xl text-xs font-bold cursor-pointer"
                        >
                          <MessageSquareMore className="w-4 h-4" />
                          {showDiligenciaRelatorBox ? 'Fechar Diligência' : 'Solicitar Diligência Digital'}
                        </button>
                      </div>

                      {showDiligenciaRelatorBox && (
                        <div className="bg-amber-50/80 border border-amber-300 rounded-xl p-4 space-y-3">
                          <div className="text-xs font-extrabold text-amber-950">
                            Solicitação de Diligência Digital
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-bold text-slate-800 mb-1">Setor Destino *</label>
                              <select
                                value={diligenciaSetorDest}
                                onChange={e => setDiligenciaSetorDest(e.target.value as PafDiligenciaSetorDestino)}
                                className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white font-semibold"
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
                              <label className="block text-xs font-bold text-slate-800 mb-1">Questionamento / Esclarecimento Solicitado *</label>
                              <textarea
                                rows={2}
                                value={diligenciaQuestionamento}
                                onChange={e => setDiligenciaQuestionamento(e.target.value)}
                                placeholder="Ex: Verificar se houve protocolo de baixa de RT anterior à lavratura do Auto..."
                                className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white"
                              />
                            </div>
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setShowDiligenciaRelatorBox(false)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={handleSolicitarDiligenciaRelatorModal}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" /> Enviar ao Setor em Diligência
                            </button>
                          </div>
                        </div>
                      )}
                    </fieldset>
                  </div>

                  {/* BLOCO 5B: JULGAMENTO EM SESSÃO PLENÁRIA (MODELO E) */}
                  <div className="bg-white rounded-xl border border-blue-200 p-5 space-y-4 shadow-xs">
                    {renderStageAccessBanner('ETAPA_PLENARIA', lockPlenaria)}
                    <div className="border-b border-blue-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          5B. Secretaria / Plenário — MODELO E (Certidão de Ata de Plenária e Despacho)
                        </h3>
                        <p className="text-xs text-slate-500">
                          Registre a deliberação colegiada da Sessão Plenária após o voto do Relator.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => printModeloEPaf(paf, council, diretoriaDocs)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-xs font-bold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" /> Imprimir Mod. E
                      </button>
                    </div>

                    <fieldset disabled={!lockPlenaria.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockPlenaria.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Resultado da Plenária</label>
                          <select
                            value={plenariaResultado}
                            onChange={e => setPlenariaResultado(e.target.value as any)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                          >
                            <option value="INDEFERIDO">INDEFERIDO (Manter Auto / Multar)</option>
                            <option value="DEFERIDO">DEFERIDO (Anular Auto / Arquivar)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Tipo / Nº Reunião Plenária</label>
                          <div className="flex gap-1.5">
                            <select
                              value={plenariaTipoReuniao}
                              onChange={e => setPlenariaTipoReuniao(e.target.value as any)}
                              className="w-28 px-2 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                            >
                              <option value="ORDINARIA">Ordinária</option>
                              <option value="EXTRAORDINARIA">Extraord.</option>
                            </select>
                            <input
                              type="text"
                              value={plenariaReuniao}
                              onChange={e => setPlenariaReuniao(e.target.value)}
                              placeholder="Ex: 521ª"
                              className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-300"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Data da Sessão Plenária</label>
                          <input
                            type="date"
                            value={plenariaData}
                            onChange={e => setPlenariaData(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Votação / Placar</label>
                          <div className="flex gap-1.5">
                            <select
                              value={plenariaTipoVotacao}
                              onChange={e => setPlenariaTipoVotacao(e.target.value as any)}
                              className="flex-1 px-2 py-2 text-xs rounded-lg border border-slate-300 bg-white font-semibold"
                            >
                              <option value="UNANIMIDADE">Unanimidade</option>
                              <option value="MAIORIA">Maioria</option>
                            </select>
                            <input
                              type="text"
                              value={plenariaPlacar}
                              onChange={e => setPlenariaPlacar(e.target.value)}
                              placeholder="Placar"
                              className="w-20 px-2 py-2 text-xs rounded-lg border border-slate-300"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                        <label className="flex items-start gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={suspensoArt32}
                            onChange={e => setSuspensoArt32(e.target.checked)}
                            className="mt-0.5 rounded border-slate-300 text-amber-600"
                          />
                          <span>Registrar Suspensão de Efeitos pela Diretoria (Art. 32, inciso XXX do RI — Ad Referendum da Plenária)</span>
                        </label>
                        {suspensoArt32 && (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={suspensaoMotivo}
                              onChange={e => setSuspensaoMotivo(e.target.value)}
                              placeholder="Fundamentação da suspensão Art. 32 XXX..."
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-amber-300 bg-white"
                            />
                            <PafAssinaturaBox
                              label="Assinatura Digital da Diretoria — Suspensão Art. 32, XXX"
                              signerName={usuarioNome}
                              signerRole="Diretoria Executiva (Art. 32 XXX)"
                              signerDocument={currentUser?.documento}
                              signatureDataUrl={art32Assinatura}
                              signedBy={paf.suspensaoDiretoriaArt32?.assinadoPor}
                              signedAt={paf.suspensaoDiretoriaArt32?.assinadoEm}
                              required
                              disabled={!lockPlenaria.canActNow}
                              onChange={setArt32Assinatura}
                            />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <PafAssinaturaBox
                          label="Assinatura do(a) Presidente (Modelo E — Opcional)"
                          signerName={diretoriaDocs.presidente || council.presidente || 'Presidência'}
                          signerRole="Presidente"
                          signatureDataUrl={modeloEPresAssinatura}
                          fallbackSignatureUrl={council.assinaturaPresidenteUrl}
                          disabled={!lockPlenaria.canActNow}
                          onChange={setModeloEPresAssinatura}
                        />
                        <PafAssinaturaBox
                          label="Assinatura do(a) Secretário(a)-Geral (Modelo E — Opcional)"
                          signerName={diretoriaDocs.secretarioGeral || council.secretarioGeral || 'Secretaria-Geral'}
                          signerRole="Secretário-Geral"
                          signatureDataUrl={modeloESecAssinatura}
                          fallbackSignatureUrl={council.assinaturaSecretarioGeralUrl}
                          disabled={!lockPlenaria.canActNow}
                          onChange={setModeloESecAssinatura}
                        />
                      </div>

                      <button
                        type="button"
                        disabled={!lockPlenaria.canActNow}
                        onClick={handleRegistrarDecisaoPlenaria}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                      >
                        <Gavel className="w-4 h-4" />
                        Registrar Julgamento em Plenária (MODELO E)
                      </button>
                    </fieldset>
                  </div>
                </div>
              )}

              {/* ETAPA 5-DILIGÊNCIA: LOOP FECHADO DE DILIGÊNCIA SETORIAL */}
              {paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' && !activeDiligencia && (
                <div className="bg-white rounded-2xl border border-amber-300 p-5 space-y-3 shadow-xs">
                  <div className="text-sm font-bold text-amber-950 flex items-center gap-2">
                    <MessageSquareMore className="w-4 h-4 text-amber-600" />
                    Diligência Digital Pendente — {paf.modeloB?.diligenciaDestinoSetor || 'Setor Designado'}
                  </div>
                  <p className="text-xs text-slate-700">
                    {paf.modeloB?.diligenciaMotivo || paf.diligenciasDeterminadas || 'Solicitação de diligência registrada pelo Conselheiro Relator.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const clone = clonePaf();
                      const nowStr = new Date().toLocaleString('pt-BR');
                      const newDilig = {
                        id: `dilig-rec-${Date.now()}`,
                        pafId: clone.id,
                        setorDestino: clone.modeloB?.diligenciaDestinoSetor || 'FISCALIZACAO',
                        setorDestinoNome: clone.modeloB?.diligenciaDestinoSetor || 'Fiscalização',
                        questionamento: clone.modeloB?.diligenciaMotivo || clone.diligenciasDeterminadas || 'Diligência em aberto',
                        solicitadoPor: clone.conselheiroRelatorNome || 'Conselheiro Relator',
                        solicitadoEm: nowStr,
                        relatorIdRetorno: clone.conselheiroRelatorId,
                        relatorNomeRetorno: clone.conselheiroRelatorNome,
                        relatorCpfRetorno: clone.conselheiroRelatorCpf,
                        relatorInscricaoRetorno: clone.conselheiroRelatorInscricao,
                        status: 'EM_DILIGENCIA_SETORIAL' as const
                      };
                      clone.diligenciasRelator = [newDilig, ...(clone.diligenciasRelator || [])];
                      clone.diligenciaAtivaId = newDilig.id;
                      storageService.savePaf(clone);
                      toastService.success('Diligência Restaurada', 'Formulário de resposta habilitado.');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Habilitar Formulário de Resposta da Diligência
                  </button>
                </div>
              )}
              {paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' && activeDiligencia && (
                <div className="bg-white rounded-2xl border border-amber-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_DILIGENCIA_SETORIAL', lockDiligencia)}
                  <div className="border-b border-amber-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-amber-950 flex items-center gap-2">
                        <MessageSquareMore className="w-4 h-4 text-amber-600" />
                        Diligência Digital Solicitada pelo Conselheiro Relator → {getDiligenciaSetorLabel(activeDiligencia.setorDestinoNome || activeDiligencia.setorDestino)}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Solicitada por <strong>{activeDiligencia.solicitadoPor}</strong> em <strong>{activeDiligencia.solicitadoEm}</strong>. Após responder, os autos retornam automaticamente para o mesmo Relator ({paf.conselheiroRelatorNome || activeDiligencia.relatorNomeRetorno || 'Designado'}).
                      </p>
                    </div>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 text-amber-900 font-bold text-[11px]">
                      Setor Acionado: {getDiligenciaSetorLabel(activeDiligencia.setorDestinoNome || activeDiligencia.setorDestino)}
                    </span>
                  </div>

                  <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 text-xs text-slate-900">
                    <div className="text-[11px] font-extrabold uppercase text-amber-800 mb-1">Questionamento do Relator:</div>
                    <p className="whitespace-pre-wrap leading-relaxed">{activeDiligencia.questionamento}</p>
                  </div>

                  <fieldset disabled={!lockDiligencia.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockDiligencia.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Resposta / Esclarecimento Técnico do Setor *</label>
                      <textarea
                        rows={4}
                        value={dilRespostaTexto}
                        onChange={e => setDilRespostaTexto(e.target.value)}
                        placeholder="Informe os fatos apurados, documentos consultados e esclarecimentos solicitados pelo Relator..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Anexos Comprobatórios da Diligência (Opcional)</label>
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Upload className="w-4 h-4 text-amber-600" />
                        Anexar Documentos / Certidões
                        <input type="file" multiple onChange={handleUploadDiligenciaAnexo} className="hidden" />
                      </label>
                      {dilRespostaAnexos.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {dilRespostaAnexos.map((ax, i) => (
                            <span key={i} className="px-2 py-1 rounded bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                              {ax.nome}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!lockDiligencia.canActNow}
                      onClick={handleResponderDiligenciaSetorial}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Responder Diligência & Devolver Automaticamente ao Relator
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 6: EMITIR AUTO DE MULTA & NOTIFICAÇÃO DE MULTA (15 DIAS) */}
              {paf.faseAtual === 'AGUARDANDO_NOTIFICACAO_MULTA' && (
                <div className="bg-white rounded-xl border border-orange-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_NOTIFICACAO_MULTA', lockMulta)}
                  <div className="border-b border-orange-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Fiscalização — Emissão de Auto de Multa & Notificação Oficial (Seção 8 e 8.1 POP 002)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Prazo de 15 dias após retorno da Plenária/Diretoria. Reincidência calculada automaticamente em 5 anos.
                      </p>
                    </div>
                    {paf.prazoNotificacaoMultaLimite && (
                      <span className="px-2.5 py-1 rounded-lg bg-orange-100 border border-orange-300 text-orange-950 font-bold text-[11px]">
                        Prazo 15d até {ymdToBr(paf.prazoNotificacaoMultaLimite)} ({(() => {
                          const d = calcularDiasRestantesYmd(paf.prazoNotificacaoMultaLimite);
                          return d === null ? '--' : d < 0 ? `${Math.abs(d)}d vencido` : `${d}d restantes`;
                        })()})
                      </span>
                    )}
                  </div>

                  {/* Prévia Digital PIX QR Code & Rastreio */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <PafQrCodeSvg payload={gerarQrCodePixPayloadPAF(paf, council)} size={96} />
                      <div className="space-y-1 text-xs">
                        <div className="inline-flex items-center gap-1.5 font-extrabold text-slate-900">
                          <QrCode className="w-4 h-4 text-indigo-600" />
                          Guia PIX & Rastreamento Digital da Notificação
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Código de Rastreio: <strong className="font-mono text-indigo-900">{gerarCodigoRastreamentoNotificacaoPAF(paf)}</strong>
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(gerarQrCodePixPayloadPAF(paf, council));
                              toastService.success('PIX Copiado!', 'Código PIX Copia e Cola copiado.');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-800 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copiar PIX Copia e Cola
                          </button>
                          <button
                            type="button"
                            onClick={() => printNotificacaoMultaPaf(paf, council)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-300 hover:bg-orange-100 text-[11px] font-bold text-orange-900 cursor-pointer"
                          >
                            <Printer className="w-3 h-3" /> Imprimir Notificação (QR/Rastreio)
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <fieldset disabled={!lockMulta.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockMulta.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Enquadramento (Reincidência 5 Anos)</label>
                        <select
                          value={grauMultaEdit}
                          onChange={e => {
                            const g = Number(e.target.value);
                            setGrauMultaEdit(g);
                            const suggested =
                              g === 1
                                ? council.pafValorMulta1 ?? 880
                                : g === 2
                                ? council.pafValorMulta2 ?? 1760
                                : council.pafValorMulta3 ?? 2640;
                            setValorMultaEdit(String(suggested));
                          }}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                        >
                          <option value={1}>1ª Multa (Primário) — R$ {(council.pafValorMulta1 ?? 880).toFixed(2)}</option>
                          <option value={2}>2ª Multa (1ª Reincidência) — R$ {(council.pafValorMulta2 ?? 1760).toFixed(2)}</option>
                          <option value={3}>3ª+ Multa (Reincidência Reiterada) — R$ {(council.pafValorMulta3 ?? 2640).toFixed(2)}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Valor da Multa (R$) *</label>
                        <input
                          type="number"
                          step="0.01"
                          value={valorMultaEdit}
                          onChange={e => setValorMultaEdit(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold text-rose-700"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Via de Notificação</label>
                        <select
                          value={viaNotificacao}
                          onChange={e => setViaNotificacao(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        >
                          <option value="AMBOS">E-mail / Portal PJ + Correio (AR)</option>
                          <option value="EMAIL_PORTAL">Somente E-mail / Portal Digital</option>
                          <option value="CORREIO_AR">Somente Correio Postal (AR)</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Observação Padronizada (POP p. 28)</label>
                      <input
                        type="text"
                        value={obsPadraoSiscon}
                        onChange={e => setObsPadraoSiscon(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Complemento do Auto de Multa (Opcional — POP p. 33)</label>
                      <textarea
                        rows={2}
                        value={complementoMulta}
                        onChange={e => setComplementoMulta(e.target.value)}
                        placeholder="Texto complementar caso haja exigência específica na deliberação plenária..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!lockMulta.canActNow}
                      onClick={handleGerarAutoMultaENotificacao}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      Gerar Auto de Multa & Emitir Notificação Oficial
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 7: AGUARDANDO JUNTADA DO AR */}
              {paf.faseAtual === 'AGUARDANDO_AR_NOTIFICACAO' && (
                <div className="bg-white rounded-xl border border-yellow-300 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_JUNTADA_AR', lockAr)}
                  <div className="border-b border-yellow-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Notificação Enviada (Auto de Multa {paf.numeroAutoMulta}) — Registrar AR / Ciência
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ao juntar o AR ou ciência eletrônica, inicia-se automaticamente o prazo de 15 dias para Recurso ao CFF (Seção 8.2).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => printNotificacaoMultaPaf(paf, council)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-yellow-50 hover:bg-yellow-100 border border-yellow-300 text-yellow-900 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimir Notificação (QR/Rastreio)
                    </button>
                  </div>

                  {/* Card PIX QR Code + Código de Rastreio Digital */}
                  <div className="rounded-xl border border-yellow-200 bg-yellow-50/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <PafQrCodeSvg payload={gerarQrCodePixPayloadPAF(paf, council)} size={104} />
                      <div className="space-y-1 text-xs">
                        <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-indigo-600" />
                          Notificação Digital — QR Code PIX & Rastreamento
                        </div>
                        <div className="text-[11px] text-slate-700">
                          Rastreio Digital: <strong className="font-mono text-indigo-900">{gerarCodigoRastreamentoNotificacaoPAF(paf)}</strong>
                          {paf.notificacaoMultaEnviadaEm && <> • Emitida em {paf.notificacaoMultaEnviadaEm}</>}
                        </div>
                        <div className="text-[11px] text-slate-600 tabular-nums">
                          Valor da Multa: <strong>R$ {Number(paf.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(gerarQrCodePixPayloadPAF(paf, council));
                            toastService.success('PIX Copiado!', 'Código PIX Copia e Cola copiado.');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-[11px] font-bold text-slate-800 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Copiar PIX Copia e Cola
                        </button>
                      </div>
                    </div>
                  </div>

                  <fieldset disabled={!lockAr.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockAr.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Código AR / Protocolo Ciência *</label>
                        <input
                          type="text"
                          value={arNumero}
                          onChange={e => setArNumero(e.target.value)}
                          placeholder="Ex: BR123456789AM ou CIÊNCIA-PORTAL"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data de Postagem / Envio</label>
                        <input
                          type="date"
                          value={arDataPostagem}
                          onChange={e => setArDataPostagem(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data de Recebimento / Juntada *</label>
                        <input
                          type="date"
                          value={arDataJuntada}
                          onChange={e => setArDataJuntada(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!lockAr.canActNow}
                      onClick={handleRegistrarJuntadaAR}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      Juntar AR nos Autos & Abrir Prazo de 15 Dias (CFF)
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 8: PRAZO DE 15 DIAS PARA RECURSO AO CFF / CONFISSÃO DE DÍVIDA / TESOURARIA */}
              {paf.faseAtual === 'PRAZO_RECURSO_CFF' && (
                <div className="bg-white rounded-xl border border-amber-300 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_POS_AR_CFF', lockPosAr)}
                  <div className="border-b border-amber-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Pós-AR (Prazo 15 Dias até {ymdToBr(paf.prazoRecursoCffLimite)}) — Recurso CFF, Confissão de Dívida ou Cobrança
                    </h3>
                    <p className="text-xs text-slate-500">
                      Escolha o desfecho após a juntada do AR ({paf.arNumeroRegistro}).
                    </p>
                  </div>

                  <fieldset disabled={!lockPosAr.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockPosAr.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => setCffModo('SEM_RECURSO')}
                        className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                          cffModo === 'SEM_RECURSO'
                            ? 'bg-rose-50 border-rose-500 text-rose-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        1. Sem Recurso (15d Expirados)
                        <div className="text-[11px] font-normal mt-0.5">Emitir boleto na Tesouraria</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCffModo('CONFISSAO')}
                        className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                          cffModo === 'CONFISSAO'
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        2. Confissão de Dívida (&lt; 15d)
                        <div className="text-[11px] font-normal mt-0.5">Pagamento antecipado via Jurídico/Tesouraria</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => setCffModo('RECURSO')}
                        className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                          cffModo === 'RECURSO'
                            ? 'bg-cyan-50 border-cyan-500 text-cyan-900'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                      >
                        3. Recurso ao CFF (MODELO F)
                        <div className="text-[11px] font-normal mt-0.5">Triagem Situações 1, 2 ou 3 + Porte de Remessa</div>
                      </button>
                    </div>

                    {cffModo === 'RECURSO' && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 bg-cyan-50/50 p-4 rounded-xl border border-cyan-200">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Nº Protocolo Recurso CFF</label>
                          <input
                            type="text"
                            value={cffProtocolo}
                            onChange={e => setCffProtocolo(e.target.value)}
                            placeholder="Auto se vazio"
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Data Protocolo</label>
                          <input
                            type="date"
                            value={cffDataProtocolo}
                            onChange={e => setCffDataProtocolo(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Porte de Remessa (R$)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={cffPorteValor}
                            onChange={e => setCffPorteValor(e.target.value)}
                            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white"
                          />
                        </div>
                        <div className="flex items-end pb-2">
                          <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={cffPortePago}
                              onChange={e => setCffPortePago(e.target.checked)}
                              className="rounded border-slate-300 text-cyan-600"
                            />
                            Porte de Remessa Pago
                          </label>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!lockPosAr.canActNow}
                      onClick={handleProcessarPosAR}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <ArrowRight className="w-4 h-4" />
                      {cffModo === 'RECURSO'
                        ? 'Gerar MODELO F (Triagem CFF: Situações 1–3)'
                        : cffModo === 'CONFISSAO'
                        ? 'Lavrar Confissão de Dívida & Modelo G (Tesouraria)'
                        : 'Certificar Sem Recurso & Gerar Modelo G (Tesouraria)'}
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 9: RECURSO PROTOCOLADO NO CFF (60 DIAS - PAF 2019 PASSO 12) */}
              {paf.faseAtual === 'RECURSO_CFF_PROTOCOLADO' && (
                <div className="bg-white rounded-xl border border-cyan-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_RESULTADO_CFF', lockResCff)}
                  <div className="border-b border-cyan-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Recurso ao CFF ({paf.recursoCffNumeroProtocolo}) — Remessa (60 dias até {ymdToBr(paf.recursoCffPrazoRemessaLimite)}) & Resultado
                      </h3>
                      <p className="text-xs text-slate-500">
                        Passo 12 do PAF 2019 (Res. CFF 566/12): remessa dos autos ao CFF no prazo de 60 dias.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => printModeloFPaf(paf, council)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-cyan-900 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimir Modelo F
                    </button>
                  </div>

                  <fieldset disabled={!lockResCff.canActNow || requiresCienciaDevolutiva} className={`space-y-4 ${(!lockResCff.canActNow || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data da Remessa Digital ao CFF</label>
                        <input
                          type="date"
                          value={cffDataRemessa}
                          onChange={e => setCffDataRemessa(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Nº Ofício de Remessa (Opcional)</label>
                        <input
                          type="text"
                          value={cffOficioRemessa}
                          onChange={e => setCffOficioRemessa(e.target.value)}
                          placeholder="Ex: OF. 042/2026-FISC"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Decisão Final do CFF</label>
                        <select
                          value={cffResultadoJulgamento}
                          onChange={e => setCffResultadoJulgamento(e.target.value as any)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                        >
                          <option value="IMPROCEDENTE">IMPROCEDENTE — Manter Multa & Gerar Modelo G (Tesouraria)</option>
                          <option value="PROCEDENTE">PROCEDENTE — Anular Multa & Arquivar PAF</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!lockResCff.canActNow}
                      onClick={handleRegistrarResultadoCff}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Gavel className="w-4 h-4" />
                      Registrar Decisão Final do CFF
                    </button>
                  </fieldset>
                </div>
              )}

              {/* ETAPA 10: EM COBRANÇA NA TESOURARIA */}
              {paf.faseAtual === 'EM_COBRANCA_TESOURARIA' && (
                <div className="bg-white rounded-xl border border-rose-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_TESOURARIA', lockTesouraria)}
                  <div className="border-b border-rose-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Tesouraria / Financeiro — Boleto de Multa Emitido (Prazo Dívida Ativa: 120d até {ymdToBr(paf.dataLimiteDividaAtiva)})
                      </h3>
                      <p className="text-xs text-slate-500">
                        Se pago na Tesouraria, o PAF é arquivado automaticamente. Se inadimplente, encaminhe ao Setor Jurídico (Dívida Ativa / CDA).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Auto de Multa</div>
                      <div className="text-sm font-extrabold text-slate-900 mt-1">{paf.numeroAutoMulta || paf.numeroAutoInfracao}</div>
                      <div className="text-xs text-slate-600">Valor: R$ {Number(lancamentoVinculado?.valorTotal ?? paf.boletoValor ?? paf.valorMulta ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Vencimento / Status</div>
                      <div className="text-sm font-extrabold text-rose-700 mt-1">{lancamentoVinculado?.dataVencimento || paf.boletoDataVencimento || '---'}</div>
                      <div className="text-xs text-slate-600">Status Financeiro: {lancamentoVinculado?.status || 'Pendente'}</div>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Linha Digitável / PIX</div>
                      <div className="text-[11px] font-mono text-slate-700 truncate mt-1">
                        {lancamentoVinculado?.linhaDigitavel || 'Gerado no módulo Financeiro'}
                      </div>
                      {lancamentoVinculado?.pixCopiaECola && (
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(lancamentoVinculado.pixCopiaECola || '');
                            toastService.success('PIX Copiado!', 'Código PIX Copia e Cola copiado.');
                          }}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline cursor-pointer"
                        >
                          <Copy className="w-3 h-3" /> Copiar PIX Copia e Cola
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button
                      type="button"
                      disabled={!lockTesouraria.canActNow || requiresCienciaDevolutiva}
                      onClick={handleConfirmarPagamentoBoleto}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <DollarSign className="w-4 h-4" />
                      Confirmar Pagamento / Baixar Boleto & Arquivar PAF
                    </button>
                    <button
                      type="button"
                      disabled={!lockTesouraria.canActNow || requiresCienciaDevolutiva}
                      onClick={handleEnviarDividaAtiva}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Landmark className="w-4 h-4" />
                      Inadimplente — Enviar p/ Dívida Ativa (Jurídico / CDA)
                    </button>
                  </div>
                </div>
              )}

              {/* ETAPA 6 / DÍVIDA ATIVA INTERATIVA (JURÍDICO — MODELO G & ALERTA CDA 120 DIAS) */}
              {paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' && (
                <div className="bg-white rounded-2xl border border-rose-200 p-5 space-y-4 shadow-xs">
                  {renderStageAccessBanner('ETAPA_DIVIDA_ATIVA', lockDividaAtiva)}
                  <div className="border-b border-red-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-red-950 flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-red-700" />
                        Setor Jurídico — MODELO G / Dívida Ativa & Controle de CDA (Prazo 120 Dias)
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Encaminhado ao Setor Jurídico em <strong>{paf.dataEncaminhamentoDividaAtiva || ymdToBr(paf.modeloG?.dataEncaminhamentoJuridico) || '---'}</strong>.
                        {cobrancaVinculada?.faseCobranca && <> Cobrança: <strong>{cobrancaVinculada.faseCobranca}</strong>.</>}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => printModeloGPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-900 text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Imprimir Modelo G / Espelho CDA
                    </button>
                  </div>

                  {paf.dataLimiteDividaAtiva && !paf.modeloG?.acaoExecucaoNumero && (
                    (() => {
                      const d120 = calcularDiasRestantesYmd(paf.dataLimiteDividaAtiva);
                      const isVencido = d120 !== null && d120 < 0;
                      const isCritico = d120 !== null && d120 <= 30;
                      return (
                        <div className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
                          isVencido
                            ? 'bg-red-100 border-red-400 text-red-950'
                            : isCritico
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}>
                          <BadgeAlert className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <div className="font-extrabold uppercase tracking-wide text-[11px]">
                              {isVencido
                                ? `Alerta Crítico — Prazo de 120 Dias da CDA Vencido há ${Math.abs(d120 || 0)} dia(s)`
                                : `Controle de Prazo CDA (120 Dias): Vence em ${ymdToBr(paf.dataLimiteDividaAtiva)} (${d120}d restantes)`}
                            </div>
                            <p className="text-[11px] mt-0.5">
                              Registre o número da Certidão de Dívida Ativa (CDA) e o nº da Ação de Execução Fiscal para encerrar este alerta de expiração.
                            </p>
                          </div>
                        </div>
                      );
                    })()
                  )}

                  <fieldset disabled={(!lockDividaAtiva.hasCompetency && !userAccess.isFullAdminOverride) || requiresCienciaDevolutiva} className={`space-y-4 ${((!lockDividaAtiva.hasCompetency && !userAccess.isFullAdminOverride) || requiresCienciaDevolutiva) ? 'opacity-70' : ''}`}>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Número da CDA *</label>
                        <input
                          type="text"
                          value={cdaNumeroEdit}
                          onChange={e => setCdaNumeroEdit(e.target.value)}
                          placeholder="Ex: CDA-2026/0012"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Data Inscrição Dívida Ativa</label>
                        <input
                          type="date"
                          value={cdaDataEdit}
                          onChange={e => setCdaDataEdit(e.target.value)}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Nº Ação de Execução Fiscal</label>
                        <input
                          type="text"
                          value={acaoExecucaoEdit}
                          onChange={e => setAcaoExecucaoEdit(e.target.value)}
                          placeholder="Ex: 1004521-88.2026.4.01.3200"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Observações da Procuradoria Jurídica (Modelo G)</label>
                      <textarea
                        rows={2}
                        value={cdaObsJuridicoEdit}
                        onChange={e => setCdaObsJuridicoEdit(e.target.value)}
                        placeholder="Providências de cobrança, protesto em cartório ou distribuição da Execução Fiscal..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!lockDividaAtiva.hasCompetency && !userAccess.isFullAdminOverride}
                      onClick={handleSalvarModeloGDividaAtiva}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Landmark className="w-4 h-4" />
                      Salvar CDA / Execução Fiscal (Modelo G)
                    </button>
                  </fieldset>
                </div>
              )}

              {(paf.faseAtual === 'ARQUIVADO_DEFERIDO' || paf.faseAtual === 'ARQUIVADO_PAGO') && (
                <div className="rounded-xl border p-5 space-y-3 bg-emerald-50 border-emerald-300">
                  <div className="flex items-center gap-2.5">
                    <Archive className="w-6 h-6 text-emerald-700" />
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900">{meta.label}</h3>
                      <p className="text-xs text-slate-700 mt-0.5">
                        Arquivado em {paf.dataArquivamento || paf.updatedAt}. Motivo: {paf.motivoArquivamento || 'Processo concluído.'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* DEVOLVER PARA SETOR ANTERIOR PARA ALTERAÇÃO */}
              {canReturnPrev && etapasDevolviveis.length > 0 && (
                <div className="bg-white rounded-xl border border-amber-200 p-4 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                        <RotateCcw className="w-4 h-4 text-amber-600" />
                        Devolver PAF para Setor Anterior para Alteração
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Caso seja necessária retificação em uma etapa já concluída por setor anterior, devolva os autos liberando a edição.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDevolucaoPanel(v => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {showDevolucaoPanel ? 'Fechar Devolução' : 'Devolver ao Setor Anterior'}
                    </button>
                  </div>

                  {showDevolucaoPanel && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-3.5 space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">Etapa / Setor de Destino *</label>
                        <select
                          value={devolucaoAlvo}
                          onChange={e => setDevolucaoAlvo(e.target.value as PafEtapaId | '')}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white font-semibold"
                        >
                          <option value="">-- Selecione a etapa anterior para liberação de alteração --</option>
                          {etapasDevolviveis.map(et => (
                            <option key={et.id} value={et.id}>
                              {et.titulo} ({et.setorResponsavelLabel})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">Justificativa / Motivo da Devolução *</label>
                        <textarea
                          rows={2}
                          value={devolucaoMotivo}
                          onChange={e => setDevolucaoMotivo(e.target.value)}
                          placeholder="Descreva o que precisa ser corrigido ou complementado pelo setor anterior..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-amber-300 bg-white"
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setShowDevolucaoPanel(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={handleDevolverEtapaAnterior}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Confirmar Devolução para Alteração
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* RESUMO DE ETAPAS CONCLUÍDAS, ENCAMINHAMENTOS & EDIÇÃO POR COMPETÊNCIA */}
              {concludedEtapas.length > 0 && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
                  <div className="border-b border-slate-100 pb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        Etapas Concluídas, Encaminhamentos & Edição por Competência
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Cada usuário visualiza todas as etapas, porém só pode editar etapas da sua própria competência e enquanto outro setor não houver dado andamento.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {concludedEtapas.map(et => {
                      const etLock = getEtapaLockState(paf, et.id, userAccess, currentUser);
                      const info = etLock.completionInfo;
                      const isEditing = editingEtapaId === et.id;

                      return (
                        <div key={et.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {et.modelo && (
                                  <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[10px]">
                                    {et.modelo}
                                  </span>
                                )}
                                <span className="font-bold text-xs text-slate-900">{et.titulo}</span>
                              </div>
                              <div className="text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5 inline-block">
                                Concluída por <strong>{info.concluidaPor || 'Responsável'}</strong> em{' '}
                                <strong>{info.concluidaEm || '---'}</strong> → Encaminhada para:{' '}
                                <strong>{info.encaminhadoParaSetor || 'Próximo Setor'}</strong>
                                {info.editadoPor && (
                                  <span className="text-slate-600 ml-1">
                                    (Editada por {info.editadoPor} em {info.editadoEm})
                                  </span>
                                )}
                              </div>
                              {info.devolvidoParaAlteracao && (
                                <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1">
                                  Devolvida para alteração por {info.devolvidoPor || 'Setor'}: {info.devolucaoMotivo}
                                </div>
                              )}
                            </div>

                            <div className="shrink-0">
                              {etLock.canEdit ? (
                                !isEditing && (
                                  <button
                                    type="button"
                                    onClick={() => openEditEtapa(et.id)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Editar Etapa
                                  </button>
                                )
                              ) : etLock.lockedBySubsequentSector ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  Bloqueado: {etLock.lockedByOtherSectorName} já deu andamento
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 text-[10px] font-bold">
                                  <Lock className="w-3 h-3 shrink-0" />
                                  Somente Leitura ({et.setorResponsavelLabel})
                                </span>
                              )}
                            </div>
                          </div>

                          {isEditing && (
                            <div className="bg-white border border-indigo-200 rounded-xl p-3.5 space-y-3">
                              <div className="text-[11px] font-extrabold uppercase text-indigo-800">
                                Editando: {et.titulo}
                              </div>

                              {et.id === 'ETAPA_DEFESA' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Nº Protocolo</label>
                                      <input
                                        type="text"
                                        value={editDraft.protocoloNumero || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, protocoloNumero: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Data Protocolo</label>
                                      <input
                                        type="date"
                                        value={editDraft.dataProtocolo || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, dataProtocolo: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Representante Legal</label>
                                      <input
                                        type="text"
                                        value={editDraft.representante || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, representante: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Motivos de Fato e de Direito *</label>
                                    <textarea
                                      rows={3}
                                      value={editDraft.motivos || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, motivos: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Pedidos / Diligências</label>
                                    <input
                                      type="text"
                                      value={editDraft.diligencias || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, diligencias: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              {et.id === 'ETAPA_INSTRUCAO' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">1. Estab. Regular</label>
                                      <select
                                        value={editDraft.q1 || 'SIM'}
                                        onChange={e => setEditDraft(d => ({ ...d, q1: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      >
                                        <option value="SIM">Sim</option>
                                        <option value="NAO">Não</option>
                                        <option value="NAO_APLICA">N/A</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">2. Prazo 5d</label>
                                      <select
                                        value={editDraft.q2 || 'SIM'}
                                        onChange={e => setEditDraft(d => ({ ...d, q2: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      >
                                        <option value="SIM">Sim</option>
                                        <option value="NAO">Não</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">5. Represent.</label>
                                      <select
                                        value={editDraft.q5 || 'SIM'}
                                        onChange={e => setEditDraft(d => ({ ...d, q5: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      >
                                        <option value="SIM">Sim</option>
                                        <option value="NAO">Não</option>
                                        <option value="NAO_APLICA">N/A</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">7. Regularizado</label>
                                      <select
                                        value={editDraft.q7 || 'NAO'}
                                        onChange={e => setEditDraft(d => ({ ...d, q7: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      >
                                        <option value="NAO">Não</option>
                                        <option value="SIM">Sim</option>
                                        <option value="PARCIAL">Parcial</option>
                                      </select>
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Resumo da Instrução</label>
                                    <textarea
                                      rows={2}
                                      value={editDraft.resumo || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, resumo: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              {et.id === 'ETAPA_AD_REFERENDUM' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Nº Reunião</label>
                                      <input
                                        type="text"
                                        value={editDraft.reuniao || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, reuniao: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Data</label>
                                      <input
                                        type="date"
                                        value={editDraft.data || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, data: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Observações</label>
                                    <textarea
                                      rows={2}
                                      value={editDraft.observacoes || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, observacoes: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <PafAssinaturaBox
                                    label="Assinatura Digital — Modelo A"
                                    signerName={usuarioNome}
                                    signerRole="Diretoria Executiva"
                                    signerDocument={currentUser?.documento}
                                    signatureDataUrl={editDraft.assinatura}
                                    required
                                    onChange={url => setEditDraft(d => ({ ...d, assinatura: url }))}
                                  />
                                </div>
                              )}

                              {et.id === 'ETAPA_PARECER_JURIDICO' && (
                                <div className="space-y-2.5">
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Sugestão Jurídica</label>
                                    <select
                                      value={editDraft.sugestao || 'INDEFERIMENTO'}
                                      onChange={e => setEditDraft(d => ({ ...d, sugestao: e.target.value }))}
                                      className="w-full sm:w-80 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-bold"
                                    >
                                      <option value="INDEFERIMENTO">INDEFERIMENTO</option>
                                      <option value="DEFERIMENTO">DEFERIMENTO</option>
                                      <option value="DILIGENCIA">DILIGÊNCIA</option>
                                    </select>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Fundamentação *</label>
                                    <textarea
                                      rows={3}
                                      value={editDraft.texto || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, texto: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              {et.id === 'ETAPA_DIRETORIA_RELATOR' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Conselheiro Relator</label>
                                      {conselheirosAtivos.length > 0 ? (
                                        <select
                                          value={editDraft.relatorId || ''}
                                          onChange={e => {
                                            const id = e.target.value;
                                            const found = conselheirosAtivos.find(c => c.profissionalId === id || c.id === id);
                                            setEditDraft(d => ({
                                              ...d,
                                              relatorId: id,
                                              relatorNome: found?.profissionalNome || d.relatorNome
                                            }));
                                          }}
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                        >
                                          <option value="">-- Selecionar Conselheiro --</option>
                                          {conselheirosAtivos.map(c => (
                                            <option key={c.id} value={c.profissionalId}>
                                              {c.profissionalNome}
                                            </option>
                                          ))}
                                        </select>
                                      ) : (
                                        <input
                                          type="text"
                                          value={editDraft.relatorNome || ''}
                                          onChange={e => setEditDraft(d => ({ ...d, relatorNome: e.target.value }))}
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                        />
                                      )}
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Diligências</label>
                                      <input
                                        type="text"
                                        value={editDraft.diligencias || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, diligencias: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Despacho da Diretoria</label>
                                    <input
                                      type="text"
                                      value={editDraft.despachoTexto || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, despachoTexto: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <PafAssinaturaBox
                                    label="Assinatura Digital — Modelo C"
                                    signerName={usuarioNome}
                                    signerRole="Diretoria Executiva"
                                    signerDocument={currentUser?.documento}
                                    signatureDataUrl={editDraft.assinatura}
                                    required
                                    onChange={url => setEditDraft(d => ({ ...d, assinatura: url }))}
                                  />
                                </div>
                              )}

                              {et.id === 'ETAPA_VOTO_RELATOR' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Conclusão do Voto</label>
                                      <select
                                        value={editDraft.conclusao || 'INDEFERIDO'}
                                        onChange={e => setEditDraft(d => ({ ...d, conclusao: e.target.value }))}
                                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 font-bold"
                                      >
                                        <option value="INDEFERIDO">INDEFERIDO</option>
                                        <option value="DEFERIDO">DEFERIDO</option>
                                      </select>
                                    </div>
                                    {editDraft.conclusao === 'DEFERIDO' && (
                                      <div>
                                        <label className="block text-[11px] font-bold text-slate-700 mb-1">Motivo do Deferimento</label>
                                        <input
                                          type="text"
                                          value={editDraft.motivoDeferimento || ''}
                                          onChange={e => setEditDraft(d => ({ ...d, motivoDeferimento: e.target.value }))}
                                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                        />
                                      </div>
                                    )}
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Fundamentação do Voto *</label>
                                    <textarea
                                      rows={3}
                                      value={editDraft.votoTexto || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, votoTexto: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(editDraft.naoImpedimento)}
                                      onChange={e => setEditDraft(d => ({ ...d, naoImpedimento: e.target.checked }))}
                                    />
                                    Declaração de Não Impedimento (Art. 16 RI)
                                  </label>
                                  <PafAssinaturaBox
                                    label="Assinatura Digital do Conselheiro Relator — Modelo D"
                                    signerName={paf.conselheiroRelatorNome || usuarioNome}
                                    signerRole="Conselheiro Relator"
                                    signerDocument={paf.conselheiroRelatorCpf || currentUser?.documento}
                                    signatureDataUrl={editDraft.assinatura}
                                    required
                                    onChange={url => setEditDraft(d => ({ ...d, assinatura: url }))}
                                  />
                                </div>
                              )}

                              {et.id === 'ETAPA_PLENARIA' && (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Resultado</label>
                                      <select
                                        value={editDraft.resultado || 'INDEFERIDO'}
                                        onChange={e => setEditDraft(d => ({ ...d, resultado: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300 font-bold"
                                      >
                                        <option value="INDEFERIDO">INDEFERIDO</option>
                                        <option value="DEFERIDO">DEFERIDO</option>
                                      </select>
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Reunião</label>
                                      <input
                                        type="text"
                                        value={editDraft.reuniao || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, reuniao: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Data</label>
                                      <input
                                        type="date"
                                        value={editDraft.data || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, data: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">Placar</label>
                                      <input
                                        type="text"
                                        value={editDraft.placar || ''}
                                        onChange={e => setEditDraft(d => ({ ...d, placar: e.target.value }))}
                                        className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-300"
                                      />
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <PafAssinaturaBox
                                      label="Assinatura Presidente (Modelo E)"
                                      signerName={diretoriaDocs.presidente || council.presidente || 'Presidente'}
                                      signerRole="Presidente"
                                      signatureDataUrl={editDraft.assinaturaPres}
                                      onChange={url => setEditDraft(d => ({ ...d, assinaturaPres: url }))}
                                    />
                                    <PafAssinaturaBox
                                      label="Assinatura Secretário-Geral (Modelo E)"
                                      signerName={diretoriaDocs.secretarioGeral || council.secretarioGeral || 'Secretário-Geral'}
                                      signerRole="Secretário-Geral"
                                      signatureDataUrl={editDraft.assinaturaSec}
                                      onChange={url => setEditDraft(d => ({ ...d, assinaturaSec: url }))}
                                    />
                                  </div>
                                </div>
                              )}

                              {et.id === 'ETAPA_NOTIFICACAO_MULTA' && (
                                <div className="space-y-2.5">
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Observação Padronizada</label>
                                    <input
                                      type="text"
                                      value={editDraft.observacaoPadrao || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, observacaoPadrao: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Complemento</label>
                                    <textarea
                                      rows={2}
                                      value={editDraft.complemento || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, complemento: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              {et.id === 'ETAPA_JUNTADA_AR' && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Código AR</label>
                                    <input
                                      type="text"
                                      value={editDraft.arNumero || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, arNumero: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Data Postagem</label>
                                    <input
                                      type="date"
                                      value={editDraft.arDataPostagem || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, arDataPostagem: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1">Data Juntada</label>
                                    <input
                                      type="date"
                                      value={editDraft.arDataJuntada || ''}
                                      onChange={e => setEditDraft(d => ({ ...d, arDataJuntada: e.target.value }))}
                                      className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300"
                                    />
                                  </div>
                                </div>
                              )}

                              <div className="flex justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setEditingEtapaId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditedEtapa(et.id)}
                                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                                >
                                  Salvar Alterações da Etapa
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ABA 2: AUTOS DIGITAIS PAGINADOS (FOLHA A FOLHA) */}
          {activeTab === 'autos' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-4 rounded-2xl border border-slate-200/90 shadow-xs">
                <div className="text-xs text-slate-600">
                  <strong className="text-slate-900">Autos Digitais 100% Paginados:</strong> Cada peça gerada recebe numeração sequencial de folha e hash de autenticidade digital.
                </div>
                <button
                  onClick={() => printDossieCompletoPaf(paf, council)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold cursor-pointer transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir Dossiê Integral
                </button>
              </div>

              {[...(paf.pecasProcessuais || [])]
                .sort((a, b) => a.folhaNumero - b.folhaNumero)
                .map(peca => (
                  <div key={peca.id} className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-3">
                      <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200/80 font-mono text-xs font-bold tabular-nums shrink-0">
                        FL. {String(peca.folhaNumero).padStart(2, '0')}
                      </span>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {peca.codigoAnexo && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[10px]">
                              {peca.codigoAnexo}
                            </span>
                          )}
                          <h4 className="font-bold text-sm text-slate-900">{peca.titulo}</h4>
                        </div>
                        <p className="text-xs text-slate-600">{peca.conteudoResumo}</p>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3 tabular-nums">
                          <span>Setor: <strong className="text-slate-700">{peca.setorResponsavel}</strong></span>
                          <span>Assinado por: <strong className="text-slate-700">{peca.assinadoPor}</strong> em {peca.dataHora}</span>
                          <span className="font-mono text-indigo-700">Hash: {peca.hashDigital}</span>
                        </div>
                        {peca.anexosArquivos && peca.anexosArquivos.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {peca.anexosArquivos.map((ax, i) => (
                              <span key={i} className="px-2 py-0.5 bg-slate-50 rounded-md text-[11px] text-slate-700 border border-slate-200">
                                📎 {ax.nome}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => printPecaIndividualPaf(peca, paf, council)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-xl text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir Folha
                    </button>
                  </div>
                ))}
            </div>
          )}

          {/* ABA 3: HISTÓRICO DE MOVIMENTAÇÕES */}
          {activeTab === 'historico' && (
            <div className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 text-[11px] font-semibold">
                    <tr>
                      <th className="px-3 sm:px-4 py-3">Seq</th>
                      <th className="px-3 sm:px-4 py-3">Data/Hora</th>
                      <th className="px-3 sm:px-4 py-3">Origem → Destino</th>
                      <th className="px-3 sm:px-4 py-3">Situação</th>
                      <th className="px-3 sm:px-4 py-3">Descrição</th>
                      <th className="px-3 sm:px-4 py-3">Usuário</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {[...(paf.movimentacoes || [])].map(m => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-3 sm:px-4 py-3 font-mono font-bold text-slate-700 tabular-nums">#{m.seq}</td>
                        <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-slate-600 tabular-nums">{m.dataHora}</td>
                        <td className="px-3 sm:px-4 py-3 font-semibold text-slate-800">{m.setorOrigem} → {m.setorDestino}</td>
                        <td className="px-3 sm:px-4 py-3">
                          <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200/70 font-semibold text-[10px]">
                            {m.situacao}
                          </span>
                        </td>
                        <td className="px-3 sm:px-4 py-3 text-slate-600">{m.descricao}</td>
                        <td className="px-3 sm:px-4 py-3 font-medium text-slate-700">{m.usuario}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ABA 4: CADASTRO, POSIÇÃO FINANCEIRA E REINCIDÊNCIA (5 ANOS) */}
          {activeTab === 'cadastro' && reincidencia && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-2.5 text-xs shadow-xs">
                <h4 className="font-bold text-sm text-slate-900">Identificação do Estabelecimento & RT</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-slate-700">
                  <div><strong>Razão Social:</strong> {paf.empresaRazaoSocial}</div>
                  <div><strong>CNPJ / Inscrição:</strong> {paf.empresaCnpj} • {paf.empresaInscricao}</div>
                  <div><strong>Endereço:</strong> {paf.empresaEndereco || '---'}, {paf.empresaBairro || ''} — {paf.empresaCidade}/{paf.empresaUf}</div>
                  <div><strong>Responsável(is) Técnico(s):</strong> {getResumoEmpresaPAF(empresa, paf)}</div>
                  <div><strong>E-mail p/ Notificações:</strong> {empresa?.email || paf.empresaEmail || 'Não cadastrado'}</div>
                  <div><strong>Natureza Infração:</strong> {paf.naturezaInfracao}</div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                <h4 className="font-bold text-sm text-slate-900">
                  Histórico de Reincidência — Últimos 5 Anos (Res. CFF nº 566/2014)
                </h4>
                {reincidencia.pafsAnteriores5Anos.length === 0 && reincidencia.lancamentosMultaEmpresa.length === 0 ? (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Nenhuma penalidade anterior localizada nos últimos 5 anos (Empresa Primária — 1ª Multa).
                  </div>
                ) : (
                  <div className="space-y-2">
                    {reincidencia.pafsAnteriores5Anos.map((pa, idx) => (
                      <div key={idx} className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 flex justify-between items-center">
                        <div>
                          <strong>PAF {pa.numeroProcessoFisc}</strong> (AI {pa.numeroAutoInfracao}) — Infração em {pa.dataInfracao}
                        </div>
                        <span className="font-bold text-rose-800">R$ {pa.valorMulta.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                      </div>
                    ))}
                    {reincidencia.lancamentosMultaEmpresa.map(l => (
                      <div key={l.id} className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex justify-between items-center">
                        <div>
                          <strong>{l.descricao}</strong> — Emissão: {l.dataEmissao} ({l.status})
                        </div>
                        <span className="font-bold text-amber-900">R$ {Number(l.valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
                <h4 className="font-bold text-sm text-slate-900">Posição Financeira Geral do Estabelecimento</h4>
                {lancamentosEmpresa.length === 0 ? (
                  <p className="text-slate-500">Nenhum lançamento financeiro registrado para esta empresa.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                        <tr>
                          <th className="px-3 py-2">Tipo / Descrição</th>
                          <th className="px-3 py-2">Exercício</th>
                          <th className="px-3 py-2">Vencimento</th>
                          <th className="px-3 py-2">Valor</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {lancamentosEmpresa.map(l => (
                          <tr key={l.id}>
                            <td className="px-3 py-2 font-semibold">{l.tipo} — {l.descricao}</td>
                            <td className="px-3 py-2">{l.exercicio}</td>
                            <td className="px-3 py-2">{l.dataVencimento}</td>
                            <td className="px-3 py-2 font-bold">R$ {Number(l.valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                            <td className="px-3 py-2">
                              <span className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                l.status === 'Pago' ? 'bg-emerald-100 text-emerald-800' : l.status === 'Vencido' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {l.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>

      {/* Modal de Confirmação de Exclusão Conjunta (PAF + Auto de Infração) */}
      {confirmDelete && (() => {
        const linkedTermo = paf.termoId
          ? storageService.getTermosFiscalizacao().find(t => t.id === paf.termoId)
          : undefined;
        const aiDisplay = paf.numeroAutoInfracao || linkedTermo?.numeroAutoInfracao || paf.numeroTermo || linkedTermo?.numeroTermo;
        return (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setConfirmDelete(false)}
          >
            <div
              className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 space-y-3 text-xs">
                <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center">
                  <Trash2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-black text-slate-900">
                  Confirmar Exclusão do PAF e Auto de Infração
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  Tem certeza que deseja excluir o PAF nº <strong className="font-mono text-slate-900">{paf.numeroProcessoFisc}</strong> ({paf.empresaRazaoSocial})? Esta ação não poderá ser desfeita.
                </p>
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 flex items-start space-x-2.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed">
                    <span className="font-black block uppercase text-[11px] text-rose-800">
                      Atenção: Exclusão Conjunta de Auto de Infração
                    </span>
                    Ao excluir este PAF, o <strong>Auto de Infração / Termo de Fiscalização{aiDisplay ? ` (${aiDisplay})` : ''}</strong> vinculado também será excluído permanentemente da Fiscalização Eletrônica e da seção Termos de Inspeção/Visita.
                  </div>
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end space-x-2 text-xs">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl font-bold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-bold cursor-pointer"
                >
                  Excluir PAF e Auto de Infração
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {showProcessoIntegralModal && (
        <ModalProcessoIntegralPaf
          paf={paf}
          currentRole={currentRole}
          onClose={() => setShowProcessoIntegralModal(false)}
        />
      )}
    </div>
  );
};

import React, { useState, useMemo, useEffect } from 'react';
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
  GitBranch
} from 'lucide-react';
import {
  ProcessoAdministrativoFiscal,
  FasePAF
} from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  analisarReincidencia5Anos,
  adicionarPecaPaginada,
  addDaysYmd,
  calcularDiasRestantesYmd,
  classificarDefesaPorData,
  getResumoEmpresaPAF,
  parseAnyDateToYmd,
  proximoDiaUtilYmd,
  registrarMovimentacaoPAF,
  toYmd,
  ymdToBr
} from '../../utils/pafUtils';
import {
  buildCabecalhoConselho,
  buildHtmlAnexoIIInstrucao,
  buildHtmlNotificacaoMulta,
  escapeHtml,
  printDossieCompletoPaf,
  printPecaIndividualPaf
} from '../../utils/printPafDocumento';

interface ModalDetalhePafProps {
  paf: ProcessoAdministrativoFiscal | null;
  onClose: () => void;
  onDeleted?: () => void;
}

type ModalTab = 'tramitacao' | 'autos' | 'historico' | 'cadastro';

export const ModalDetalhePaf: React.FC<ModalDetalhePafProps> = ({ paf: initialPaf, onClose, onDeleted }) => {
  const [tick, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<ModalTab>('tramitacao');
  const [confirmDelete, setConfirmDelete] = useState(false);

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

  // Etapa 3A: Ad Referendum (Diretoria)
  const [adRefResultado, setAdRefResultado] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [adRefReuniao, setAdRefReuniao] = useState('');
  const [adRefData, setAdRefData] = useState(toYmd(new Date()));
  const [adRefObservacao, setAdRefObservacao] = useState('');

  // Etapa 3B: Jurídico (ANEXO IV)
  const [parecerSugestao, setParecerSugestao] = useState<'INDEFERIMENTO' | 'DEFERIMENTO' | 'DILIGENCIA'>('INDEFERIMENTO');
  const [parecerTexto, setParecerTexto] = useState('');

  // Etapa 4: Diretoria -> Relator & Diligências (ANEXO V/VI)
  const [relatorNome, setRelatorNome] = useState('');
  const [diligenciasTexto, setDiligenciasTexto] = useState('');

  // Etapa 5: Plenária (ANEXO IX / VIII)
  const [plenariaReuniao, setPlenariaReuniao] = useState('');
  const [plenariaData, setPlenariaData] = useState(toYmd(new Date()));
  const [plenariaResultado, setPlenariaResultado] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [votoRelatorTexto, setVotoRelatorTexto] = useState('');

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

  // Etapa 8: Recurso CFF / Confissão / Sem Recurso
  const [cffModo, setCffModo] = useState<'RECURSO' | 'CONFISSAO' | 'SEM_RECURSO'>('SEM_RECURSO');
  const [cffProtocolo, setCffProtocolo] = useState('');
  const [cffDataProtocolo, setCffDataProtocolo] = useState(toYmd(new Date()));
  const [cffPorteValor, setCffPorteValor] = useState<string>(String(council.pafValorPorteRemessaCff ?? 93.80));
  const [cffPortePago, setCffPortePago] = useState(true);
  const [cffDataRemessa, setCffDataRemessa] = useState(toYmd(new Date()));
  const [cffResultadoJulgamento, setCffResultadoJulgamento] = useState<'PROCEDENTE' | 'IMPROCEDENTE'>('IMPROCEDENTE');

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
  }, [paf?.id, paf?.faseAtual]);

  if (!paf) return null;

  const meta = FASES_PAF_META[paf.faseAtual];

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
    const clone = clonePaf();
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;
    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor de Fiscalização / Atendimento',
      setorDestino: meta.setorResponsavel,
      faseNova: clone.faseAtual,
      situacao: 'DEFESA ONLINE RECEBIDA E ANALISADA',
      descricao: `Funcionário ${usuarioNome} confirmou ciência/recebimento da Defesa Administrativa online (Prot. ${clone.defesaProtocoloNumero || 'N/I'}).`,
      usuario: usuarioNome
    });
    storageService.savePaf(clone);
    toastService.success('Ciência Confirmada!', 'O alerta visual amarelo deste PAF foi concluído.');
  };

  const handleConfirmarCienciaNovoAuto = () => {
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;
    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Fiscalização Eletrônica',
      setorDestino: meta.setorResponsavel,
      faseNova: clone.faseAtual,
      situacao: 'NOVO AUTO CONFERIDO PELO SETOR',
      descricao: `Funcionário ${usuarioNome} confirmou ciência/conferência do novo PAF instaurado a partir do Auto de Infração ${clone.numeroAutoInfracao} (Termo ${clone.numeroTermo}).`,
      usuario: usuarioNome
    });
    storageService.savePaf(clone);
    toastService.success('Conferência Registrada!', 'O alerta visual azul deste novo PAF foi concluído.');
  };

  const handleRegistrarDefesaAnexoI = () => {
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

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Protocolo / Autuado',
      setorDestino: 'Setor de Fiscalização (Instrução)',
      faseNova: 'AGUARDANDO_INSTRUCAO',
      situacao: `DEFESA ${classif}`,
      descricao: `Defesa ANEXO I registrada (Prot. ${protNum} em ${ymdToBr(defesaDataProtocolo)}), classificada como ${classif}. Prazo de instrução (${clone.isInterior ? '30d Interior' : '15d Capital'}) até ${ymdToBr(clone.dataLimiteInstrucao)}.`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.success('Defesa Registrada!', `Defesa classificada automaticamente como ${classif} e encaminhada para Instrução.`);
  };

  const handleEncerrarSemDefesa = () => {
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

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Fiscalização / Protocolo',
      setorDestino: 'Setor de Fiscalização (Instrução)',
      faseNova: 'AGUARDANDO_INSTRUCAO',
      situacao: 'SEM DEFESA (SEM JUSTIFICATIVA)',
      descricao: `Prazo de 5 dias encerrado sem manifestação da empresa autuada. Apto à instrução para Homologação "Ad Referendum".`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.info('Prazo Encerrado Sem Defesa', 'PAF avançado para Instrução Digital.');
  };

  const handleConcluirInstrucaoAnexoII = () => {
    if (!reincidencia) return;
    const clone = clonePaf();
    const isSemOuIntempestiva =
      clone.classificacaoDefesa === 'SEM_DEFESA' ||
      clone.classificacaoDefesa === 'INTEMPESTIVA' ||
      clone.classificacaoDefesa === 'AGUARDANDO_PRAZO';

    const proximaFase: FasePAF = isSemOuIntempestiva
      ? 'AGUARDANDO_AD_REFERENDUM'
      : 'AGUARDANDO_PARECER_JURIDICO';

    const destinoLabel = isSemOuIntempestiva
      ? 'À Diretoria — Para Homologação "Ad Referendum" (Sem Defesa / Defesa Intempestiva - Seção 7.6 POP 002)'
      : 'Ao Setor Jurídico — Para Análise e Emissão de Parecer Jurídico (Defesa Tempestiva - Seção 7.7 POP 002)';

    clone.dataInstrucao = new Date().toLocaleString('pt-BR');
    clone.instruidoPor = usuarioNome;
    clone.reincidenciaVerificada = reincidencia.reincidenciaVerificada;
    clone.quantidadeMultas5Anos = reincidencia.quantidadeMultas5Anos;
    clone.grauMulta = reincidencia.grauMulta;
    clone.valorMulta = reincidencia.valorMultaSugerido;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    // Folha ANEXO II (Instrução)
    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO II',
      titulo: `ANEXO II — Folha de Instrução Digital (${isSemOuIntempestiva ? 'Via Ad Referendum' : 'Via Jurídico'})`,
      conteudoResumo: `Instrução concluída em ${clone.dataInstrucao}. Reincidência 5 anos: ${reincidencia.reincidenciaVerificada ? `${reincidencia.quantidadeMultas5Anos} multa(s) - ${reincidencia.grauMulta}ª Multa` : 'Primário (1ª Multa)'}. Encaminhamento: ${destinoLabel}.`,
      conteudoCompletoHtml: buildHtmlAnexoIIInstrucao(clone, council, reincidencia, destinoLabel),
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

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor de Fiscalização',
      setorDestino: isSemOuIntempestiva ? 'Diretoria / Secretaria (Ad Referendum)' : 'Setor Jurídico',
      faseNova: proximaFase,
      situacao: isSemOuIntempestiva ? 'AGUARDANDO AD REFERENDUM' : 'AGUARDANDO PARECER JURÍDICO',
      descricao: `Instrução Digital (ANEXO II) e Certidão de Reincidência juntadas aos autos. ${destinoLabel}`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.success('Instrução Digital Concluída!', `Autos encaminhados para ${isSemOuIntempestiva ? 'Diretoria (Ad Referendum)' : 'Setor Jurídico'}.`);
  };

  const handleHomologarAdReferendum = () => {
    const clone = clonePaf();
    clone.tipoDecisao = 'AD_REFERENDUM';
    clone.resultadoJulgamento = adRefResultado;
    clone.dataPlenaria = ymdToBr(adRefData);
    clone.numeroReuniaoPlenaria = adRefReuniao.trim() || `REU-DIR-${new Date().getFullYear()}`;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    if (adRefResultado === 'DEFERIDO') {
      clone.justificativaDefesa = 'ACATADA';
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Deferido via Homologação Ad Referendum (${clone.numeroReuniaoPlenaria}).`;
      clone.statusGeral = 'ARQUIVADO';
    } else {
      clone.justificativaDefesa = clone.classificacaoDefesa === 'INTEMPESTIVA' ? 'INTEMPESTIVA' : 'SEM JUSTIFICATIVA';
      clone.dataRetornoFiscalizacao = new Date().toLocaleDateString('pt-BR');
      clone.prazoNotificacaoMultaLimite = proximoDiaUtilYmd(
        addDaysYmd(toYmd(new Date()), Number(council.pafPrazoNotificacaoMultaDias ?? 15))
      );
    }

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO III / VII',
      titulo: `ANEXO III & ANEXO VII — Homologação "Ad Referendum" (${adRefResultado})`,
      conteudoResumo: `Decisão "Ad Referendum" da Diretoria e ciência da Plenária (${clone.numeroReuniaoPlenaria} em ${clone.dataPlenaria}): ${adRefResultado}. ${adRefObservacao || ''}`,
      assinadoPor: `${council.presidente || 'Diretoria'} (Lançado por ${usuarioNome})`,
      setorResponsavel: 'Diretoria / Plenária'
    });

    if (adRefResultado === 'DEFERIDO') {
      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Diretoria / Plenária',
        setorDestino: 'Arquivo Digital (PAF)',
        faseNova: 'ARQUIVADO_DEFERIDO',
        situacao: 'ARQUIVADO — DEFERIDO AD REFERENDUM',
        descricao: `Auto de Infração anulado/deferido em Homologação Ad Referendum (${clone.numeroReuniaoPlenaria}).`,
        usuario: usuarioNome
      });
    } else {
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ANEXO VIII',
        titulo: 'ANEXO VIII — Guia de Devolução à Fiscalização (Aplicação de Penalidade)',
        conteudoResumo: `Processo devolvido à Fiscalização para emissão do Auto de Multa e Notificação no prazo máximo de ${council.pafPrazoNotificacaoMultaDias ?? 15} dias (até ${ymdToBr(clone.prazoNotificacaoMultaLimite)}).`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'Secretaria / Plenária'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Diretoria / Plenária',
        setorDestino: 'Setor de Fiscalização (Emitir Multa 15d)',
        faseNova: 'AGUARDANDO_NOTIFICACAO_MULTA',
        situacao: 'INDEFERIDO AD REFERENDUM — EMITIR MULTA',
        descricao: `Homologado Ad Referendum pelo INDEFERIMENTO (${clone.numeroReuniaoPlenaria}). Prazo de 15 dias até ${ymdToBr(clone.prazoNotificacaoMultaLimite)} para Notificação de Multa.`,
        usuario: usuarioNome
      });
    }

    storageService.savePaf(clone);
    toastService.success('Ad Referendum Registrado!', `Decisão: ${adRefResultado}.`);
  };

  const handleEmitirParecerJuridico = () => {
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

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Setor Jurídico',
      setorDestino: 'Diretoria / Secretaria (Designar Relator)',
      faseNova: 'AGUARDANDO_RELATOR_DIRETORIA',
      situacao: 'PARECER JURÍDICO EMITIDO',
      descricao: `Parecer Jurídico (ANEXO IV) opinando por ${parecerSugestao}. Enviado à Diretoria para designação de Conselheiro Relator.`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.success('Parecer Jurídico Juntado!', 'PAF encaminhado à Diretoria.');
  };

  const handleDesignarRelatorDiretoria = () => {
    if (!relatorNome.trim()) {
      toastService.warning('Informe o Relator', 'Informe o nome do Conselheiro Relator designado.');
      return;
    }
    const clone = clonePaf();
    const nextVotoSeq = council.pafProximoNumeroVoto ?? 1;
    const folhaVoto = `${String(nextVotoSeq).padStart(3, '0')}/${new Date().getFullYear()}`;
    storageService.updateCouncilConfig({ pafProximoNumeroVoto: nextVotoSeq + 1 });

    clone.conselheiroRelatorNome = relatorNome.trim();
    clone.conselheiroRelatorDataDesignacao = new Date().toLocaleDateString('pt-BR');
    clone.folhaVotoNumero = folhaVoto;
    clone.diligenciasDeterminadas = diligenciasTexto.trim() || undefined;
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO V / VI',
      titulo: `ANEXO V & ANEXO VI — Designação de Relator (${clone.conselheiroRelatorNome}) e Folha de Voto nº ${folhaVoto}`,
      conteudoResumo: `Conselheiro Relator designado em ${clone.conselheiroRelatorDataDesignacao}: ${clone.conselheiroRelatorNome}. Folha de Voto nº ${folhaVoto}. ${clone.diligenciasDeterminadas ? `Diligências: ${clone.diligenciasDeterminadas}` : 'Sem diligências adicionais.'}`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Diretoria / Secretaria'
    });

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Diretoria / Secretaria',
      setorDestino: 'Plenária (Conselheiro Relator)',
      faseNova: 'AGUARDANDO_PLENARIA',
      situacao: 'EM PAUTA DE PLENÁRIA',
      descricao: `Conselheiro Relator ${clone.conselheiroRelatorNome} designado (Folha de Voto ${folhaVoto}). Processo em pauta para julgamento em Plenária.`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.success('Relator Designado!', 'PAF colocado em pauta para Julgamento em Plenária.');
  };

  const handleRegistrarDecisaoPlenaria = () => {
    if (!votoRelatorTexto.trim()) {
      toastService.warning('Voto do Relator', 'Informe a fundamentação do voto e decisão da Plenária.');
      return;
    }
    const clone = clonePaf();
    clone.tipoDecisao = 'DECISAO_PLENARIA';
    clone.resultadoJulgamento = plenariaResultado;
    clone.dataPlenaria = ymdToBr(plenariaData);
    clone.numeroReuniaoPlenaria = plenariaReuniao.trim() || `PLEN-${new Date().getFullYear()}`;
    clone.votoRelatorTexto = votoRelatorTexto.trim();
    clone.defesaPendenteAcao = false;
    clone.novoAutoPendenteAcao = false;

    if (plenariaResultado === 'DEFERIDO') {
      clone.justificativaDefesa = 'ACATADA';
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Defesa ACATADA (Deferida) na Reunião Plenária ${clone.numeroReuniaoPlenaria} em ${clone.dataPlenaria}.`;
      clone.statusGeral = 'ARQUIVADO';
    } else {
      clone.justificativaDefesa = 'NÃO ACATADA';
      clone.dataRetornoFiscalizacao = new Date().toLocaleDateString('pt-BR');
      clone.prazoNotificacaoMultaLimite = proximoDiaUtilYmd(
        addDaysYmd(toYmd(new Date()), Number(council.pafPrazoNotificacaoMultaDias ?? 15))
      );
    }

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO IX / VOTO',
      titulo: `Voto do Relator e ANEXO IX — Decisão Plenária (${plenariaResultado})`,
      conteudoResumo: `Reunião Plenária ${clone.numeroReuniaoPlenaria} (${clone.dataPlenaria}). Relator: ${clone.conselheiroRelatorNome || 'Plenário'}. Decisão: ${plenariaResultado} (${clone.justificativaDefesa}). Voto: ${clone.votoRelatorTexto}`,
      assinadoPor: `${clone.conselheiroRelatorNome || 'Plenário'} / ${usuarioNome}`,
      setorResponsavel: 'Plenária / Secretaria'
    });

    if (plenariaResultado === 'DEFERIDO') {
      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Plenária',
        setorDestino: 'Arquivo Digital (PAF)',
        faseNova: 'ARQUIVADO_DEFERIDO',
        situacao: 'ARQUIVADO — DEFESA ACATADA (DEFERIDO)',
        descricao: `Plenária acatou a defesa e arquivou o PAF (${clone.numeroReuniaoPlenaria}).`,
        usuario: usuarioNome
      });
    } else {
      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ANEXO VIII',
        titulo: 'ANEXO VIII — Guia de Devolução à Fiscalização (Aplicação de Penalidade)',
        conteudoResumo: `Defesa NÃO ACATADA em Plenária (${clone.numeroReuniaoPlenaria}). Retornado à Fiscalização para emissão de Auto e Notificação de Multa até ${ymdToBr(clone.prazoNotificacaoMultaLimite)}.`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'Secretaria / Plenária'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Plenária / Secretaria',
        setorDestino: 'Setor de Fiscalização (Emitir Multa 15d)',
        faseNova: 'AGUARDANDO_NOTIFICACAO_MULTA',
        situacao: 'INDEFERIDO EM PLENÁRIA — EMITIR MULTA',
        descricao: `Decisão Plenária INDEFERIDA (${clone.numeroReuniaoPlenaria}). Prazo de 15 dias até ${ymdToBr(clone.prazoNotificacaoMultaLimite)} para Notificação de Multa.`,
        usuario: usuarioNome
      });
    }

    storageService.savePaf(clone);
    toastService.success('Decisão Plenária Registrada!', `Julgamento: ${plenariaResultado}.`);
  };

  const handleGerarAutoMultaENotificacao = () => {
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

    registrarMovimentacaoPAF(updated, {
      setorOrigem: 'Setor de Fiscalização',
      setorDestino: 'Secretaria / Correios (Aguardando AR)',
      faseNova: 'AGUARDANDO_AR_NOTIFICACAO',
      situacao: 'NOTIFICAÇÃO DE MULTA EMITIDA',
      descricao: `Auto de Multa ${updated.numeroAutoMulta} gerado (R$ ${valNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} — ${updated.grauMulta}ª Multa). Observação: "${updated.observacaoPadraoSiscon}". Aguardando retorno/juntada do AR.`,
      usuario: usuarioNome
    });

    storageService.savePaf(updated);
    toastService.success('Notificação de Multa Emitida!', `Auto de Multa ${updated.numeroAutoMulta} gerado e numerado nos autos.`);
  };

  const handleRegistrarJuntadaAR = () => {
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

    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Secretaria / Fiscalização',
      setorDestino: 'Fiscalização / Prazo Recurso CFF (15d)',
      faseNova: 'PRAZO_RECURSO_CFF',
      situacao: 'PRAZO RECURSO CFF (15 DIAS)',
      descricao: `AR ${clone.arNumeroRegistro} juntado em ${ymdToBr(arDataJuntada)}. Prazo de 15 dias corridos para recurso ao CFF ou confissão de dívida até ${ymdToBr(prazoRecursoLimite)}.`,
      usuario: usuarioNome
    });

    storageService.savePaf(clone);
    toastService.success('AR Juntado!', `Prazo de 15 dias para Recurso ao CFF calculado até ${ymdToBr(prazoRecursoLimite)}.`);
  };

  const handleProcessarPosAR = () => {
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;

    if (cffModo === 'CONFISSAO') {
      clone.confissaoDividaSolicitada = true;
      clone.confissaoDividaData = new Date().toLocaleDateString('pt-BR');
      clone.confissaoDividaResponsavel = usuarioNome;

      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 10, isConfissaoDivida: true });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(toYmd(new Date()), Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'CONFISSAO_DIVIDA',
        titulo: 'Termo de Confissão de Dívida e Emissão Antecipada de Guia (Seção 8.2)',
        conteudoResumo: `Estabelecimento optou pelo pagamento antecipado dentro do prazo recursal de 15 dias. Termo lavrado pelo Setor Jurídico/Fiscalização e boleto emitido (Vencimento: ${clone.boletoDataVencimento || 'N/I'}, R$ ${Number(clone.boletoValor || clone.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}).`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'Setor Jurídico / Tesouraria'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Setor Jurídico / Fiscalização',
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'AGUARDANDO PAGAMENTO (CONFISSÃO)',
        descricao: `Confissão de dívida registrada. Boleto emitido no Financeiro com vencimento em ${clone.boletoDataVencimento}.`,
        usuario: usuarioNome
      });

      storageService.savePaf(clone);
      toastService.success('Confissão de Dívida & Boleto Gerados!', 'Lançamento financeiro disponível na Tesouraria.');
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
      clone.dataLimiteDividaAtiva = addDaysYmd(toYmd(new Date()), Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'CERT_SEM_REC_CFF',
        titulo: 'Certidão de Não Interposição de Recurso ao CFF e Remessa à Tesouraria',
        conteudoResumo: `Transcorrido o prazo de 15 dias pós-AR (até ${ymdToBr(clone.prazoRecursoCffLimite)}) sem interposição de recurso ao CFF. Emitido boleto na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, vencimento ${clone.boletoDataVencimento}).`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'Fiscalização / Tesouraria'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Setor de Fiscalização',
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'EM COBRANÇA — BOLETO EMITIDO',
        descricao: `Sem recurso ao CFF. Boleto gerado na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}). Prazo máx. Dívida Ativa: ${ymdToBr(clone.dataLimiteDividaAtiva)}.`,
        usuario: usuarioNome
      });

      storageService.savePaf(clone);
      toastService.success('Enviado à Tesouraria!', 'Boleto de Multa gerado no módulo Financeiro.');
      return;
    }

    // MODO: RECURSO AO CFF (ANEXO X)
    const protCff = cffProtocolo.trim() || `CFF-${new Date().getFullYear()}/${String(Math.floor(100 + Math.random() * 899))}`;
    const porteNum = Number(String(cffPorteValor).replace(',', '.')) || Number(council.pafValorPorteRemessaCff ?? 93.80);
    const limite = clone.prazoRecursoCffLimite || toYmd(new Date());
    const tempestivo = parseAnyDateToYmd(cffDataProtocolo) <= parseAnyDateToYmd(limite);
    const prazoRemessaLimite = proximoDiaUtilYmd(
      addDaysYmd(cffDataProtocolo, Number(council.pafPrazoRemessaCffDias ?? 30))
    );

    clone.recursoCffProtocolado = true;
    clone.recursoCffNumeroProtocolo = protCff;
    clone.recursoCffDataProtocolo = cffDataProtocolo;
    clone.recursoCffTempestivo = tempestivo;
    clone.recursoCffPorteRemessaValor = porteNum;
    clone.recursoCffPorteRemessaPago = cffPortePago;
    clone.recursoCffPrazoRemessaLimite = prazoRemessaLimite;
    clone.recursoCffResultado = 'PENDENTE';

    const aptoRemessa = tempestivo && cffPortePago;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO X',
      titulo: `ANEXO X — Certidão de Tempestividade e Porte de Remessa ao CFF (${aptoRemessa ? 'APTO' : 'INADMISSÍVEL'})`,
      conteudoResumo: `Recurso ao CFF Prot. ${protCff} em ${ymdToBr(cffDataProtocolo)} (Limite: ${ymdToBr(limite)}). Tempestividade: ${tempestivo ? 'TEMPESTIVO' : 'INTEMPESTIVO'}. Porte de Remessa (R$ ${porteNum.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}): ${cffPortePago ? 'PAGO' : 'NÃO PAGO'}.`,
      assinadoPor: usuarioNome,
      setorResponsavel: 'Fiscalização'
    });

    if (aptoRemessa) {
      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Fiscalização',
        setorDestino: 'CFF — Conselho Federal de Farmácia',
        faseNova: 'RECURSO_CFF_PROTOCOLADO',
        situacao: 'EM GRAU DE RECURSO NO CFF',
        descricao: `Recurso tempestivo com Porte de Remessa quitado. Prazo de 30 dias para remessa digital até ${ymdToBr(prazoRemessaLimite)}.`,
        usuario: usuarioNome
      });
      storageService.savePaf(clone);
      toastService.success('ANEXO X Gerado!', 'Recurso apto à remessa e julgamento no CFF.');
    } else {
      const lanc = storageService.gerarLancamentoMultaPaf(clone.id, { diasVencimento: 30 });
      if (lanc) {
        clone.lancamentoFinanceiroId = lanc.id;
        clone.boletoDataEmissao = lanc.dataEmissao;
        clone.boletoDataVencimento = lanc.dataVencimento;
        clone.boletoValor = lanc.valorTotal;
      }
      clone.dataLimiteDividaAtiva = addDaysYmd(toYmd(new Date()), Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Fiscalização',
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'RECURSO INADMITIDO — COBRANÇA',
        descricao: `Recurso não recebido por ${!tempestivo ? 'intempestividade' : 'falta de pagamento do porte de remessa'}. Boleto gerado na Tesouraria.`,
        usuario: usuarioNome
      });
      storageService.savePaf(clone);
      toastService.warning('Recurso Inadmitido (POP 002)', 'Enviado à Tesouraria para geração de boleto.');
    }
  };

  const handleRegistrarResultadoCff = () => {
    const clone = clonePaf();
    clone.novoAutoPendenteAcao = false;
    clone.recursoCffDataRemessa = ymdToBr(cffDataRemessa);
    clone.recursoCffResultado = cffResultadoJulgamento;

    if (cffResultadoJulgamento === 'PROCEDENTE') {
      clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
      clone.motivoArquivamento = `Recurso ao CFF julgado PROCEDENTE (Prot. ${clone.recursoCffNumeroProtocolo}).`;
      clone.statusGeral = 'ARQUIVADO';

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ACORDAO_CFF',
        titulo: 'Decisão Final do CFF — Recurso PROCEDENTE (Arquivamento)',
        conteudoResumo: `O Conselho Federal de Farmácia deu provimento ao recurso ${clone.recursoCffNumeroProtocolo}. Processo arquivado sem aplicação de multa.`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'CFF / Arquivo Digital'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'CFF — Conselho Federal',
        setorDestino: 'Arquivo Digital (PAF)',
        faseNova: 'ARQUIVADO_DEFERIDO',
        situacao: 'ARQUIVADO — CFF PROCEDENTE',
        descricao: `Decisão final do CFF favorável ao autuado. PAF encerrado.`,
        usuario: usuarioNome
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
      clone.dataLimiteDividaAtiva = addDaysYmd(toYmd(new Date()), Number(council.pafPrazoDividaAtivaDias ?? 120));
      clone.statusGeral = 'AGUARDANDO PAGAMENTO';

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'ACORDAO_CFF',
        titulo: 'Decisão Final do CFF — Recurso IMPROCEDENTE (Remessa à Tesouraria)',
        conteudoResumo: `O CFF manteve a penalidade (Improcedente). Emitido boleto na Tesouraria (R$ ${Number(clone.boletoValor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}, vencimento ${clone.boletoDataVencimento}).`,
        assinadoPor: usuarioNome,
        setorResponsavel: 'CFF / Tesouraria'
      });

      registrarMovimentacaoPAF(clone, {
        setorOrigem: 'CFF — Conselho Federal',
        setorDestino: 'Tesouraria / Financeiro',
        faseNova: 'EM_COBRANCA_TESOURARIA',
        situacao: 'CFF IMPROCEDENTE — BOLETO EMITIDO',
        descricao: `Recurso improvido pelo CFF. Boleto gerado na Tesouraria.`,
        usuario: usuarioNome
      });

      storageService.savePaf(clone);
      toastService.info('Recurso Improcedente', 'Boleto de multa gerado na Tesouraria.');
    }
  };

  const handleConfirmarPagamentoBoleto = () => {
    if (!lancamentoVinculado) {
      const lanc = storageService.gerarLancamentoMultaPaf(paf.id, { diasVencimento: 30 });
      if (lanc) {
        const clone = clonePaf();
        clone.lancamentoFinanceiroId = lanc.id;
        storageService.savePaf(clone);
        storageService.baixarLancamento(lanc.id, 'Quitação Direta PAF');
      }
    } else {
      storageService.baixarLancamento(lancamentoVinculado.id, 'Baixa / Quitação no PAF');
    }
    toastService.success('Multa Quitada!', 'Boleto baixado e PAF arquivado automaticamente.');
  };

  const handleEnviarDividaAtiva = () => {
    const cob = storageService.encaminharPafDividaAtiva(paf.id, usuarioNome);
    if (cob) {
      toastService.success('Encaminhado à Dívida Ativa!', `Processo de Cobrança criado para lavratura de CDA no módulo Jurídico.`);
    }
  };

  const handleDelete = () => {
    storageService.deletePaf(paf.id);
    toastService.success('PAF Excluído', `O processo ${paf.numeroProcessoFisc} foi removido.`);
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
    return null;
  };

  const prazoInfo = getPrazoBadge();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[95vh] sm:max-h-[94vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        {/* Header Executivo */}
        <div className="shrink-0 bg-linear-to-r from-slate-900 via-indigo-950 to-slate-900 px-3.5 py-3 sm:px-5 sm:py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/30 border border-indigo-400/40 font-mono text-[11px] sm:text-xs font-extrabold text-indigo-100">
                PAF {paf.numeroProcessoFisc}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-rose-500/25 border border-rose-400/30 text-[10px] sm:text-[11px] font-bold text-rose-100">
                AI: {paf.numeroAutoInfracao}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] sm:text-[11px] font-medium text-slate-200">
                TI: {paf.numeroTermo}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold ${paf.isInterior ? 'bg-amber-500/30 text-amber-100' : 'bg-emerald-500/30 text-emerald-100'}`}>
                {paf.isInterior ? 'INTERIOR (30d)' : 'CAPITAL (15d)'}
              </span>
              {prazoInfo && (
                <span className={`px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold inline-flex items-center gap-1 ${
                  prazoInfo.dias < 0
                    ? 'bg-red-600 text-white'
                    : prazoInfo.dias <= 3
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-sky-500/30 text-sky-100'
                }`}>
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>{prazoInfo.label} ({prazoInfo.dias < 0 ? `${Math.abs(prazoInfo.dias)}d vencido` : `${prazoInfo.dias}d restantes`})</span>
                </span>
              )}
            </div>
            <h2 className="text-sm sm:text-lg font-extrabold tracking-tight break-words leading-snug">
              {paf.empresaRazaoSocial}
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-300 break-words">
              CNPJ: {paf.empresaCnpj} • Insc. {council.sigla}: {paf.empresaInscricao} • {paf.empresaCidade}/{paf.empresaUf} • {paf.naturezaInfracao}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
            <button
              type="button"
              onClick={() => printDossieCompletoPaf(paf, council)}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[11px] sm:text-xs font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Imprimir Dossiê ({paf.pecasProcessuais?.length || 0} fls)</span>
            </button>
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="p-1.5 sm:p-2 rounded-lg bg-white/10 hover:bg-rose-600 text-slate-200 hover:text-white transition-colors cursor-pointer"
                title="Excluir PAF"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-1 bg-rose-900/90 px-2 py-1 rounded-lg border border-rose-400">
                <span className="text-[11px] font-bold text-white">Confirmar?</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-2 py-0.5 bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-bold rounded cursor-pointer"
                >
                  Sim
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-0.5 bg-slate-700 hover:bg-slate-600 text-white text-[11px] rounded cursor-pointer"
                >
                  Não
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 sm:p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Fechar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Container Responsivo: Em telas pequenas permite rolagem contínua sem comprimir Etapa Atual/Abas; em sm+ mantém Status Bar e Abas fixas */}
        <div className="flex-1 min-h-0 overflow-y-auto sm:overflow-hidden flex flex-col">
          {/* Status Bar + Reincidência Banner */}
          <div className="shrink-0 bg-slate-50 border-b border-slate-200 px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <span className="text-slate-600 font-bold">Etapa Atual:</span>
              <span className={`px-2.5 py-0.5 rounded-md border font-bold text-[11px] sm:text-xs ${meta.badgeClass}`}>
                {meta.label}
              </span>
              <span className="hidden sm:inline text-slate-400">•</span>
              <span className="text-slate-600">
                Setor Responsável: <strong className="text-slate-900">{meta.setorResponsavel}</strong>
              </span>
            </div>

            {reincidencia && (
              <div className={`px-2.5 py-1 rounded-md border font-bold text-[11px] sm:text-xs flex items-center gap-1.5 ${
                reincidencia.reincidenciaVerificada
                  ? 'bg-rose-50 border-rose-300 text-rose-800'
                  : 'bg-emerald-50 border-emerald-300 text-emerald-800'
              }`}>
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {reincidencia.reincidenciaVerificada
                    ? `Reincidente (${reincidencia.quantidadeMultas5Anos} multa(s) em 5 anos • ${reincidencia.grauMulta}ª Multa • Base R$ ${reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`
                    : `Primário em 5 anos (1ª Multa • Base R$ ${reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })})`}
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
                {paf.novoAutoPendenteAcao && (
                  <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-4 space-y-2.5 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-3 h-3 rounded-full bg-blue-600 border border-blue-800 animate-pulse shrink-0 mt-1" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-blue-950 uppercase tracking-wide">
                              <Bell className="w-3.5 h-3.5 text-blue-700" />
                              Novo PAF Gerado por Auto de Infração (Fiscalização Eletrônica)
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-100 border border-blue-300 text-blue-900 font-mono text-[10px] font-bold">
                              AI {paf.numeroAutoInfracao} • Termo {paf.numeroTermo}
                            </span>
                          </div>
                          <p className="text-[11px] text-blue-900 mt-1">
                            Lavrado por <strong>{paf.fiscalNome}</strong> em <strong>{paf.dataInfracao}</strong>
                            {paf.novoAutoCriadoEm ? ` (Instaurado em ${paf.novoAutoCriadoEm})` : ''}.
                            Prazo de defesa de {council.pafPrazoDefesaDias ?? 5} dias contínuos até{' '}
                            <strong>{ymdToBr(paf.dataFimPrazoDefesa)}</strong>.
                          </p>
                          {(paf.alertaRegraTexto || paf.setorAtribuidoRegra || (paf.regrasAplicadas && paf.regrasAplicadas.length > 0)) && (
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px]">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-800 font-bold">
                                <GitBranch className="w-3 h-3" />
                                Motor de Regras: {paf.regrasAplicadas?.join(', ') || 'Regra Ativa'}
                              </span>
                              {paf.setorAtribuidoRegra && (
                                <span className="px-2 py-0.5 rounded bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold">
                                  Setor: {paf.setorAtribuidoRegra}
                                </span>
                              )}
                              {paf.alertaRegraTexto && (
                                <span className="px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-900 font-semibold">
                                  {paf.alertaRegraTexto}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmarCienciaNovoAuto}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-extrabold shadow-xs shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirmar Ciência / Concluir Alerta Azul
                      </button>
                    </div>
                  </div>
                )}

                {paf.defesaPendenteAcao && (
                  <div className="bg-amber-50 border-2 border-amber-300 rounded-xl p-4 space-y-3 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <span className="w-3 h-3 rounded-full bg-amber-400 border border-amber-600 animate-pulse shrink-0 mt-1" />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-extrabold text-amber-950 uppercase tracking-wide">
                              Defesa Administrativa Recebida via Portal — Aguardando Ação
                            </span>
                            {paf.defesaProtocoloNumero && (
                              <span className="px-2 py-0.5 rounded bg-amber-200 text-amber-950 font-mono text-[10px] font-bold">
                                Prot. {paf.defesaProtocoloNumero}
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-amber-900 text-[10px] font-bold">
                              {paf.classificacaoDefesa}
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-900 mt-1">
                            Recebida em <strong>{paf.defesaRecebidaEm || ymdToBr(paf.defesaDataProtocolo)}</strong> por{' '}
                            <strong>{paf.defesaRepresentanteLegal || paf.empresaRazaoSocial}</strong>. ANEXO I já juntado aos autos digitais paginados.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleConfirmarCienciaDefesaOnline}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 rounded-lg text-xs font-extrabold shadow-xs shrink-0 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Confirmar Ciência / Concluir Alerta
                      </button>
                    </div>
                    {paf.defesaMotivosFatoDireito && (
                      <div className="bg-white/90 border border-amber-200 rounded-lg p-3 text-[11px] text-slate-800 space-y-1">
                        <div className="font-bold text-amber-950">Resumo das Razões Apresentadas:</div>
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

                {/* Linha do Tempo Visual Resumida POP 002 */}
                <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 mb-2.5 sm:mb-3">
                    Fluxo Digital POP 002 — Progresso do Processo
                  </div>
                  <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 lg:grid-cols-10 gap-1.5 text-[10px]">
                    {[
                      { step: 1, title: '1. Defesa (5d)' },
                      { step: 2, title: '2. Instrução' },
                      { step: 3, title: '3. Jur./Ad Ref.' },
                      { step: 4, title: '4. Relator' },
                      { step: 5, title: '5. Plenária' },
                      { step: 6, title: '6. Multa (15d)' },
                      { step: 7, title: '7. AR Notif.' },
                      { step: 8, title: '8. CFF (15d)' },
                      { step: 9, title: '9. Tesouraria' },
                      { step: 10, title: '10. Fim/DA' }
                    ].map(s => {
                      const currentStep = meta.stepOrder;
                      const done = currentStep > s.step;
                      const active = currentStep === s.step;
                      return (
                        <div
                          key={s.step}
                          className={`px-2 py-1.5 rounded-lg border text-center font-bold transition-colors ${
                            active
                              ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                              : done
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-50 text-slate-500 border-slate-200'
                          }`}
                        >
                          {s.title}
                        </div>
                      );
                    })}
                  </div>
                </div>

              {/* ETAPA 1: PRAZO DE DEFESA (5 DIAS) */}
              {paf.faseAtual === 'PRAZO_DEFESA' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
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
                      onClick={handleRegistrarDefesaAnexoI}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <FileCheck2 className="w-4 h-4" />
                      Registrar Defesa (ANEXO I) & Avançar p/ Instrução
                    </button>
                  </div>

                  {/* Decurso Sem Defesa */}
                  <div className="bg-amber-50/70 rounded-xl border border-amber-200 p-5 flex flex-col justify-between space-y-4">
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
                      onClick={handleEncerrarSemDefesa}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Clock className="w-4 h-4" />
                      Certificar Sem Defesa & Ir para Instrução
                    </button>
                  </div>
                </div>
              )}

              {/* ETAPA 2: AGUARDANDO INSTRUÇÃO (ANEXO II) */}
              {paf.faseAtual === 'AGUARDANDO_INSTRUCAO' && reincidencia && (
                <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-slate-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Instrução Digital Automatizada — ANEXO II (Seção 7.5 POP 002)
                    </h3>
                    <p className="text-xs text-slate-500">
                      O sistema verificou automaticamente os últimos 5 anos de reincidência e a posição financeira para instruir os autos.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Defesa Apurada</div>
                      <div className="text-sm font-extrabold text-slate-900 mt-1">{paf.classificacaoDefesa}</div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        {paf.defesaProtocoloNumero ? `Prot. ${paf.defesaProtocoloNumero}` : 'Sem protocolo de defesa'}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50">
                      <div className="text-[11px] font-bold uppercase text-slate-500">Reincidência (5 anos — Res. 566/14)</div>
                      <div className={`text-sm font-extrabold mt-1 ${reincidencia.reincidenciaVerificada ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {reincidencia.reincidenciaVerificada
                          ? `${reincidencia.grauMulta}ª Multa (${reincidencia.quantidadeMultas5Anos} anterior(es))`
                          : 'Primário (1ª Multa)'}
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Base sugerida: R$ {reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50">
                      <div className="text-[11px] font-bold uppercase text-indigo-700">Rota Automática POP 002</div>
                      <div className="text-sm font-extrabold text-indigo-950 mt-1">
                        {paf.classificacaoDefesa === 'TEMPESTIVA'
                          ? 'Setor Jurídico (ANEXO IV)'
                          : 'Diretoria — Ad Referendum (ANEXO III)'}
                      </div>
                      <div className="text-xs text-indigo-700 mt-0.5">
                        Prazo instrução: {paf.prazoInstrucaoDias} dias ({paf.isInterior ? 'Interior' : 'Capital'})
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={handleConcluirInstrucaoAnexoII}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    Gerar ANEXO II, Juntar Reincidência & Encaminhar
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* ETAPA 3A: AD REFERENDUM (SEM DEFESA / INTEMPESTIVA) */}
              {paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM' && (
                <div className="bg-white rounded-xl border border-amber-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-amber-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Diretoria / Secretaria — Homologação "Ad Referendum" (ANEXO III & ANEXO VII — Seção 7.6)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Processo sem defesa ou com defesa intempestiva. Registre a homologação da Diretoria e ciência da Plenária.
                    </p>
                  </div>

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

                  <button
                    onClick={handleHomologarAdReferendum}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Gavel className="w-4 h-4" />
                    Registrar Homologação (ANEXO III / VII) & Prosseguir
                  </button>
                </div>
              )}

              {/* ETAPA 3B: SETOR JURÍDICO (DEFESA TEMPESTIVA - ANEXO IV) */}
              {paf.faseAtual === 'AGUARDANDO_PARECER_JURIDICO' && (
                <div className="bg-white rounded-xl border border-purple-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-purple-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Setor Jurídico — Análise da Defesa Tempestiva e Parecer (ANEXO IV — Seção 7.7)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Defesa registrada (Prot. {paf.defesaProtocoloNumero}). Razões alegadas: <em>"{paf.defesaMotivosFatoDireito || '---'}"</em>
                    </p>
                  </div>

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
                    <label className="block text-xs font-bold text-slate-700 mb-1">Fundamentação do Parecer Jurídico (ANEXO IV) *</label>
                    <textarea
                      rows={5}
                      value={parecerTexto}
                      onChange={e => setParecerTexto(e.target.value)}
                      placeholder="Redija o Parecer Jurídico analisando preliminares, tempestividade, mérito e legislação aplicável (Lei 3.820/60, Res. CFF 566/2014, 600/2014, 700/2021)..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                    />
                  </div>

                  <button
                    onClick={handleEmitirParecerJuridico}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Scale className="w-4 h-4" />
                    Emitir Parecer Jurídico (ANEXO IV) & Enviar à Diretoria
                  </button>
                </div>
              )}

              {/* ETAPA 4: DIRETORIA DESIGNA CONSELHEIRO RELATOR (ANEXO V/VI) */}
              {paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA' && (
                <div className="bg-white rounded-xl border border-violet-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-violet-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Diretoria / Secretaria — Diligências e Designação de Conselheiro Relator (ANEXO V & VI)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Parecer Jurídico opinou por: <strong>{paf.parecerJuridicoSugestao}</strong>. Designe o Conselheiro Relator para pauta em Plenária.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Conselheiro Relator Designado *</label>
                      <input
                        type="text"
                        list="lista-conselheiros-paf"
                        value={relatorNome}
                        onChange={e => setRelatorNome(e.target.value)}
                        placeholder="Digite ou selecione o nome do Conselheiro..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                      <datalist id="lista-conselheiros-paf">
                        {conselheirosOpcoes.map((nome, i) => (
                          <option key={i} value={nome} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Diligências Determinadas (Opcional)</label>
                      <input
                        type="text"
                        value={diligenciasTexto}
                        onChange={e => setDiligenciasTexto(e.target.value)}
                        placeholder="Se houver diligência prévia, especifique..."
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleDesignarRelatorDiretoria}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <FileText className="w-4 h-4" />
                    Gerar Folha de Voto (ANEXO V/VI) & Colocar em Pauta na Plenária
                  </button>
                </div>
              )}

              {/* ETAPA 5: JULGAMENTO EM PLENÁRIA (ANEXO IX / VIII) */}
              {paf.faseAtual === 'AGUARDANDO_PLENARIA' && (
                <div className="bg-white rounded-xl border border-blue-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-blue-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Plenária — Registro de Voto do Relator e Decisão Final (ANEXO IX / VIII)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Relator: <strong>{paf.conselheiroRelatorNome}</strong> • Folha de Voto: <strong>{paf.folhaVotoNumero}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Resultado da Plenária</label>
                      <select
                        value={plenariaResultado}
                        onChange={e => setPlenariaResultado(e.target.value as any)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                      >
                        <option value="INDEFERIDO">INDEFERIDO (Defesa NÃO ACATADA — Multar)</option>
                        <option value="DEFERIDO">DEFERIDO (Defesa ACATADA — Arquivar)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">Nº Reunião Plenária</label>
                      <input
                        type="text"
                        value={plenariaReuniao}
                        onChange={e => setPlenariaReuniao(e.target.value)}
                        placeholder="Ex: 521ª Plenária Ordinária"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                      />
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
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Voto do Conselheiro Relator e Deliberação do Plenário *</label>
                    <textarea
                      rows={4}
                      value={votoRelatorTexto}
                      onChange={e => setVotoRelatorTexto(e.target.value)}
                      placeholder="Transcreva o voto fundamentado aprovado por unanimidade/maioria pelo Plenário..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300"
                    />
                  </div>

                  <button
                    onClick={handleRegistrarDecisaoPlenaria}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Gavel className="w-4 h-4" />
                    Registrar Julgamento em Plenária
                  </button>
                </div>
              )}

              {/* ETAPA 6: EMITIR AUTO DE MULTA & NOTIFICAÇÃO DE MULTA (15 DIAS) */}
              {paf.faseAtual === 'AGUARDANDO_NOTIFICACAO_MULTA' && (
                <div className="bg-white rounded-xl border border-orange-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-orange-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Fiscalização — Emissão de Auto de Multa & Notificação Oficial (Seção 8 e 8.1 POP 002)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Prazo de 15 dias após retorno da Plenária/Diretoria. Reincidência calculada automaticamente em 5 anos.
                    </p>
                  </div>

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
                    onClick={handleGerarAutoMultaENotificacao}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    Gerar Auto de Multa & Emitir Notificação Oficial
                  </button>
                </div>
              )}

              {/* ETAPA 7: AGUARDANDO JUNTADA DO AR */}
              {paf.faseAtual === 'AGUARDANDO_AR_NOTIFICACAO' && (
                <div className="bg-white rounded-xl border border-yellow-300 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-yellow-100 pb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-sm text-slate-900">
                        Notificação Enviada (Auto de Multa {paf.numeroAutoMulta}) — Registrar AR / Ciência
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ao juntar o AR ou ciência eletrônica, inicia-se automaticamente o prazo de 15 dias para Recurso ao CFF (Seção 8.2).
                      </p>
                    </div>
                  </div>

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
                    onClick={handleRegistrarJuntadaAR}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <FileCheck2 className="w-4 h-4" />
                    Juntar AR nos Autos & Abrir Prazo de 15 Dias (CFF)
                  </button>
                </div>
              )}

              {/* ETAPA 8: PRAZO DE 15 DIAS PARA RECURSO AO CFF / CONFISSÃO DE DÍVIDA / TESOURARIA */}
              {paf.faseAtual === 'PRAZO_RECURSO_CFF' && (
                <div className="bg-white rounded-xl border border-amber-300 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-amber-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Pós-AR (Prazo 15 Dias até {ymdToBr(paf.prazoRecursoCffLimite)}) — Recurso CFF, Confissão de Dívida ou Cobrança
                    </h3>
                    <p className="text-xs text-slate-500">
                      Escolha o desfecho após a juntada do AR ({paf.arNumeroRegistro}).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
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
                      onClick={() => setCffModo('RECURSO')}
                      className={`p-3 rounded-xl border text-left text-xs font-bold cursor-pointer ${
                        cffModo === 'RECURSO'
                          ? 'bg-cyan-50 border-cyan-500 text-cyan-900'
                          : 'bg-slate-50 border-slate-200 text-slate-600'
                      }`}
                    >
                      3. Recurso ao CFF (ANEXO X)
                      <div className="text-[11px] font-normal mt-0.5">Verificar tempestividade + Porte de Remessa</div>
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
                    onClick={handleProcessarPosAR}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4" />
                    {cffModo === 'RECURSO'
                      ? 'Gerar ANEXO X (Tempestividade e Porte)'
                      : cffModo === 'CONFISSAO'
                      ? 'Lavrar Confissão de Dívida & Emitir Boleto'
                      : 'Certificar Sem Recurso & Emitir Boleto na Tesouraria'}
                  </button>
                </div>
              )}

              {/* ETAPA 9: RECURSO PROTOCOLADO NO CFF */}
              {paf.faseAtual === 'RECURSO_CFF_PROTOCOLADO' && (
                <div className="bg-white rounded-xl border border-cyan-200 p-5 space-y-4 shadow-xs">
                  <div className="border-b border-cyan-100 pb-3">
                    <h3 className="font-bold text-sm text-slate-900">
                      Recurso ao CFF ({paf.recursoCffNumeroProtocolo}) — Remessa (30d até {ymdToBr(paf.recursoCffPrazoRemessaLimite)}) & Resultado
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                      <label className="block text-xs font-bold text-slate-700 mb-1">Decisão Final do CFF</label>
                      <select
                        value={cffResultadoJulgamento}
                        onChange={e => setCffResultadoJulgamento(e.target.value as any)}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 font-bold"
                      >
                        <option value="IMPROCEDENTE">IMPROCEDENTE — Manter Multa & Gerar Boleto na Tesouraria</option>
                        <option value="PROCEDENTE">PROCEDENTE — Anular Multa & Arquivar PAF</option>
                      </select>
                    </div>
                  </div>

                  <button
                    onClick={handleRegistrarResultadoCff}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                  >
                    <Gavel className="w-4 h-4" />
                    Registrar Decisão Final do CFF
                  </button>
                </div>
              )}

              {/* ETAPA 10: EM COBRANÇA NA TESOURARIA */}
              {paf.faseAtual === 'EM_COBRANCA_TESOURARIA' && (
                <div className="bg-white rounded-xl border border-rose-200 p-5 space-y-4 shadow-xs">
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
                      onClick={handleConfirmarPagamentoBoleto}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <DollarSign className="w-4 h-4" />
                      Confirmar Pagamento / Baixar Boleto & Arquivar PAF
                    </button>
                    <button
                      onClick={handleEnviarDividaAtiva}
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-700 hover:bg-red-800 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer"
                    >
                      <Landmark className="w-4 h-4" />
                      Inadimplente — Enviar p/ Dívida Ativa (Jurídico / CDA)
                    </button>
                  </div>
                </div>
              )}

              {/* ETAPAS FINAIS: DÍVIDA ATIVA OU ARQUIVADO */}
              {(paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' || paf.faseAtual === 'ARQUIVADO_DEFERIDO' || paf.faseAtual === 'ARQUIVADO_PAGO') && (
                <div className={`rounded-xl border p-5 space-y-3 ${
                  paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
                    ? 'bg-red-50 border-red-300'
                    : 'bg-emerald-50 border-emerald-300'
                }`}>
                  <div className="flex items-center gap-2.5">
                    {paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO' ? (
                      <BadgeAlert className="w-6 h-6 text-red-700" />
                    ) : (
                      <Archive className="w-6 h-6 text-emerald-700" />
                    )}
                    <div>
                      <h3 className="font-extrabold text-sm text-slate-900">{meta.label}</h3>
                      <p className="text-xs text-slate-700 mt-0.5">
                        {paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
                          ? `Encaminhado ao Setor Jurídico em ${paf.dataEncaminhamentoDividaAtiva}. Fase atual da cobrança: ${cobrancaVinculada?.faseCobranca || 'Inscrição Dívida Ativa'}${cobrancaVinculada?.numeroCDA ? ` • CDA nº ${cobrancaVinculada.numeroCDA}` : ''}.`
                          : `Arquivado em ${paf.dataArquivamento || paf.updatedAt}. Motivo: ${paf.motivoArquivamento || 'Processo concluído.'}`}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ABA 2: AUTOS DIGITAIS PAGINADOS (FOLHA A FOLHA) */}
          {activeTab === 'autos' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-3.5 rounded-xl border border-slate-200">
                <div className="text-xs text-slate-600">
                  <strong>Autos Digitais 100% Paginados:</strong> Cada peça gerada recebe numeração sequencial de folha e hash de autenticidade digital.
                </div>
                <button
                  onClick={() => printDossieCompletoPaf(paf, council)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Imprimir Dossiê Integral
                </button>
              </div>

              {[...(paf.pecasProcessuais || [])]
                .sort((a, b) => a.folhaNumero - b.folhaNumero)
                .map(peca => (
                  <div key={peca.id} className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-3">
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-mono text-xs font-extrabold shrink-0">
                        FL. {String(peca.folhaNumero).padStart(2, '0')}
                      </span>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {peca.codigoAnexo && (
                            <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 font-bold text-[10px]">
                              {peca.codigoAnexo}
                            </span>
                          )}
                          <h4 className="font-bold text-sm text-slate-900">{peca.titulo}</h4>
                        </div>
                        <p className="text-xs text-slate-600">{peca.conteudoResumo}</p>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-3">
                          <span>Setor: <strong>{peca.setorResponsavel}</strong></span>
                          <span>Assinado por: <strong>{peca.assinadoPor}</strong> em {peca.dataHora}</span>
                          <span className="font-mono text-indigo-700">Hash: {peca.hashDigital}</span>
                        </div>
                        {peca.anexosArquivos && peca.anexosArquivos.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {peca.anexosArquivos.map((ax, i) => (
                              <span key={i} className="px-2 py-0.5 bg-slate-100 rounded text-[11px] text-slate-700 border border-slate-200">
                                📎 {ax.nome}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      onClick={() => printPecaIndividualPaf(peca, paf, council)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold shrink-0 cursor-pointer"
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
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-left text-xs">
                  <thead className="bg-slate-100 text-slate-600 uppercase text-[11px]">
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
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-3 sm:px-4 py-3 font-mono font-bold text-slate-700">#{m.seq}</td>
                        <td className="px-3 sm:px-4 py-3 whitespace-nowrap text-slate-600">{m.dataHora}</td>
                        <td className="px-3 sm:px-4 py-3 font-semibold text-slate-800">{m.setorOrigem} → {m.setorDestino}</td>
                        <td className="px-3 sm:px-4 py-3">
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold text-[10px]">
                            {m.situacao}
                          </span>
                        </td>
                        <td className="px-3 sm:px-4 py-3 text-slate-600">{m.descricao}</td>
                        <td className="px-3 sm:px-4 py-3 font-semibold text-slate-700">{m.usuario}</td>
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
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
                <h4 className="font-bold text-sm text-slate-900">Identificação do Estabelecimento & RT</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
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
    </div>
  );
};

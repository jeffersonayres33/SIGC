import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileCheck2,
  FileStack,
  FileText,
  Gavel,
  History,
  Image as ImageIcon,
  Landmark,
  Layers,
  Lock,
  MessageSquareMore,
  Paperclip,
  Printer,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  X
} from 'lucide-react';
import { ProcessoAdministrativoFiscal, UserRole } from '../../types';
import { DEFAULT_HORARIOS_FUNCIONAMENTO, storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import { maskCNPJ, maskCPF } from '../../utils/documentUtils';
import {
  downloadOriginalAttachment,
  formatAttachmentSize,
  isValidDownloadableUrl,
  resolveSafePreviewUrl
} from '../../services/fileStorageService';
import {
  FASES_PAF_META,
  analisarReincidencia5Anos,
  getDiligenciaSetorLabel,
  resolvePassoAtualPAF,
  ymdToBr
} from '../../utils/pafUtils';
import { hasPafProcessoIntegralAccess } from '../../utils/permissionUtils';
import { printPecaIndividualPaf, printProcessoIntegralPaf } from '../../utils/printPafDocumento';

interface ModalProcessoIntegralPafProps {
  paf: ProcessoAdministrativoFiscal | null;
  onClose: () => void;
  currentRole?: UserRole;
}

interface UnifiedAttachmentItem {
  key: string;
  nome: string;
  tipo: string;
  tamanho?: number;
  tamanhoBytes?: number;
  url?: string;
  origem: string;
}

type IntegralSectionId =
  | 'sec-capa'
  | 'sec-ficha-empresa'
  | 'sec-auto'
  | 'sec-defesa'
  | 'sec-instrucao'
  | 'sec-diretoria'
  | 'sec-diligencias'
  | 'sec-julgamento'
  | 'sec-pecas-historico';

export const ModalProcessoIntegralPaf: React.FC<ModalProcessoIntegralPafProps> = ({
  paf: initialPaf,
  onClose,
  currentRole
}) => {
  const [tick, setTick] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSection, setActiveSection] = useState<IntegralSectionId>('sec-capa');
  const [expandedPecaIds, setExpandedPecaIds] = useState<Record<string, boolean>>({});
  const [previewDoc, setPreviewDoc] = useState<{
    nome: string;
    tipo: string;
    url: string;
    isPdf: boolean;
    isImage: boolean;
    rawItem: UnifiedAttachmentItem;
  } | null>(null);
  const previewRevokeRef = useRef<(() => void) | null>(null);

  useEffect(() => storageService.subscribe(() => setTick(t => t + 1)), []);

  useEffect(() => {
    return () => {
      if (previewRevokeRef.current) {
        previewRevokeRef.current();
        previewRevokeRef.current = null;
      }
    };
  }, []);

  const currentUser = storageService.getCurrentAuthUser();
  const funcionarios = useMemo(() => storageService.getFuncionarios(), [tick]);
  const mandatosUsuario = useMemo(() => {
    if (!currentUser) return [];
    return storageService
      .getMandatosByProfissional(
        currentUser.id,
        currentUser.documentoLimpo || currentUser.documento,
        currentUser.numeroInscricao
      )
      .filter(m => storageService.isMandatoVigente(m));
  }, [currentUser, tick]);

  const canAccessIntegral = useMemo(
    () => hasPafProcessoIntegralAccess(currentUser, currentRole, funcionarios, mandatosUsuario),
    [currentUser, currentRole, funcionarios, mandatosUsuario]
  );

  const livePaf = useMemo(() => {
    if (!initialPaf) return null;
    return storageService.getPafById(initialPaf.id) || initialPaf;
  }, [initialPaf, tick]);

  const council = storageService.getCouncilConfig();
  const diretoriaDocs = useMemo(() => storageService.getDiretoriaAtivaForDocs(), [tick]);
  const allPafs = useMemo(() => storageService.getPafs(), [tick]);
  const lancamentos = useMemo(() => storageService.getLancamentos(), [tick]);
  const empresas = useMemo(() => storageService.getEmpresas(), [tick]);
  const profissionais = useMemo(() => storageService.getProfissionais(), [tick]);

  const empresa = useMemo(() => {
    if (!livePaf) return undefined;
    const cleanPafCnpj = (livePaf.empresaCnpj || '').replace(/\D/g, '');
    return (
      empresas.find(e => e.id === livePaf.empresaId) ||
      (cleanPafCnpj
        ? empresas.find(e => (e.cnpj || '').replace(/\D/g, '') === cleanPafCnpj)
        : undefined) ||
      (livePaf.empresaInscricao
        ? empresas.find(e => e.inscricao === livePaf.empresaInscricao)
        : undefined)
    );
  }, [empresas, livePaf]);

  const termo = useMemo(() => {
    if (!livePaf) return undefined;
    const termos = storageService.getTermosFiscalizacao();
    return (
      termos.find(t => t.id === livePaf.termoId) ||
      (livePaf.numeroAutoInfracao
        ? termos.find(t => t.numeroAutoInfracao === livePaf.numeroAutoInfracao)
        : undefined) ||
      (livePaf.numeroTermo ? termos.find(t => t.numeroTermo === livePaf.numeroTermo) : undefined)
    );
  }, [livePaf, tick]);

  const protocoloDefesa = useMemo(() => {
    if (!livePaf) return undefined;
    const protos = storageService.getProtocolos();
    return (
      (livePaf.defesaProtocoloId ? protos.find(p => p.id === livePaf.defesaProtocoloId) : undefined) ||
      (livePaf.defesaProtocoloNumero
        ? protos.find(p => p.numeroProtocolo === livePaf.defesaProtocoloNumero)
        : undefined)
    );
  }, [livePaf, tick]);

  const respostaDefesa = useMemo(() => {
    if (!livePaf) return undefined;
    const respostas = storageService.getRespostasFormularios();
    return (
      (livePaf.defesaRespostaFormularioId
        ? respostas.find(r => r.id === livePaf.defesaRespostaFormularioId)
        : undefined) ||
      (livePaf.defesaProtocoloNumero
        ? respostas.find(r => r.protocoloGerado === livePaf.defesaProtocoloNumero)
        : undefined)
    );
  }, [livePaf, tick]);

  const reincidencia = useMemo(() => {
    if (!livePaf) return null;
    return analisarReincidencia5Anos(
      livePaf.empresaId,
      livePaf.empresaCnpj,
      livePaf.dataInfracao,
      livePaf.id,
      allPafs,
      lancamentos,
      council
    );
  }, [livePaf, allPafs, lancamentos, council]);

  const unifiedDefesaAnexos = useMemo<UnifiedAttachmentItem[]>(() => {
    if (!livePaf) return [];
    const map = new Map<string, UnifiedAttachmentItem>();
    const add = (
      ax: { nome: string; tipo?: string; tamanho?: number; tamanhoBytes?: number; url?: string },
      origem: string
    ) => {
      if (!ax?.nome) return;
      const key = `${ax.nome.trim().toLowerCase()}::${ax.url || ''}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          nome: ax.nome,
          tipo: ax.tipo || 'application/octet-stream',
          tamanho: ax.tamanho,
          tamanhoBytes: ax.tamanhoBytes,
          url: ax.url,
          origem
        });
      }
    };

    (livePaf.defesaAnexos || []).forEach(ax => add(ax, 'Defesa PAF'));
    (livePaf.pecasProcessuais || []).forEach(peca => {
      if (peca.codigoAnexo === 'ANEXO I' && Array.isArray(peca.anexosArquivos)) {
        peca.anexosArquivos.forEach(ax => add(ax, `Peça ${peca.codigoAnexo} (Fl. ${peca.folhaNumero})`));
      }
    });
    (protocoloDefesa?.anexosDetalhados || []).forEach(ax => add(ax, 'Protocolo da Defesa'));
    (respostaDefesa?.anexos || []).forEach(ax => add(ax, 'Formulário Portal'));

    return Array.from(map.values());
  }, [livePaf, protocoloDefesa, respostaDefesa]);

  const fotosAuto = useMemo(() => {
    if (!termo) return [];
    return Array.from(new Set([...(termo.fotosComprovantes || []), ...(termo.fotoEvidencias || [])])).filter(
      Boolean
    );
  }, [termo]);

  const pecasOrdenadas = useMemo(() => {
    if (!livePaf) return [];
    return [...(livePaf.pecasProcessuais || [])].sort((a, b) => a.folhaNumero - b.folhaNumero);
  }, [livePaf]);

  const movimentacoesOrdenadas = useMemo(() => {
    if (!livePaf) return [];
    return [...(livePaf.movimentacoes || [])].sort((a, b) => a.seq - b.seq);
  }, [livePaf]);

  if (!livePaf) return null;

  const q = searchQuery.trim().toLowerCase();
  const matchesSearch = (...parts: Array<string | number | undefined | null>) => {
    if (!q) return true;
    return parts.some(p =>
      String(p ?? '')
        .toLowerCase()
        .includes(q)
    );
  };

  const jumpTo = (id: IntegralSectionId) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const closePreview = () => {
    if (previewRevokeRef.current) {
      previewRevokeRef.current();
      previewRevokeRef.current = null;
    }
    setPreviewDoc(null);
  };

  const handleOpenPreview = async (item: UnifiedAttachmentItem) => {
    if (!isValidDownloadableUrl(item.url)) {
      toastService.warning(
        'Arquivo Indisponível para Visualização',
        'Este anexo contém apenas os metadados locais e não possui bytes armazenados.'
      );
      return;
    }
    const resolved = await resolveSafePreviewUrl(item.url, item.tipo, item.nome);
    if (!resolved.url) {
      toastService.error('Erro ao Abrir Anexo', 'Não foi possível gerar a pré-visualização do arquivo.');
      return;
    }
    if (previewRevokeRef.current) {
      previewRevokeRef.current();
    }
    previewRevokeRef.current = resolved.revoke || null;
    const lowerName = item.nome.toLowerCase();
    const lowerType = (item.tipo || '').toLowerCase();
    const isPdf = lowerType.includes('pdf') || lowerName.endsWith('.pdf');
    const isImage =
      lowerType.startsWith('image/') ||
      /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lowerName) ||
      String(item.url || '').startsWith('data:image/');

    setPreviewDoc({
      nome: item.nome,
      tipo: item.tipo,
      url: resolved.url,
      isPdf,
      isImage,
      rawItem: item
    });
  };

  const handleDownloadAttachment = async (item: UnifiedAttachmentItem) => {
    const res = await downloadOriginalAttachment(item);
    if (!res.ok) {
      toastService.error('Falha no Download', res.reason || 'Não foi possível baixar o anexo.');
    }
  };

  const handleOpenFotoEvidence = (src: string, idx: number) => {
    handleOpenPreview({
      key: `foto-${idx}`,
      nome: `Evidencia_Auto_${livePaf.numeroAutoInfracao || livePaf.numeroTermo}_${idx + 1}.jpg`,
      tipo: 'image/jpeg',
      url: src,
      origem: 'Fiscalização Eletrônica'
    });
  };

  if (!canAccessIntegral) {
    return (
      <div
        className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4"
          onClick={e => e.stopPropagation()}
        >
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Acesso ao Processo Integral Bloqueado
            </h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              A visualização do <strong>Processo Integral do PAF</strong> (ficha completa do estabelecimento, teor do Auto de Infração, Defesa com anexos, Instrução e Diligências) exige liberação prévia pelo <strong>Administrador do Sistema</strong> nas permissões do PAF.
            </p>
          </div>
          <div className="flex justify-end pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer"
            >
              Entendi
            </button>
          </div>
        </div>
      </div>
    );
  }

  const faseMeta = FASES_PAF_META[livePaf.faseAtual];
  const passoAtual = resolvePassoAtualPAF(livePaf);
  const diligencias = livePaf.diligenciasRelator || [];

  const formExtraEntries = Object.entries(
    respostaDefesa?.respostas ||
      respostaDefesa?.dadosCampos ||
      protocoloDefesa?.conteudoCompletoFormulario ||
      {}
  ).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '' && typeof v !== 'object');

  const navItems: { id: IntegralSectionId; label: string; count?: number; icon: React.ReactNode }[] = [
    { id: 'sec-capa', label: '1. Capa & Síntese', icon: <FileStack className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-ficha-empresa', label: '2. Ficha do Estabelecimento', count: empresa?.responsaveisTecnicos?.length, icon: <Building2 className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-auto', label: '3. Teor do Auto / Termo', count: fotosAuto.length || undefined, icon: <FileText className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-defesa', label: '4. Defesa & Anexos', count: unifiedDefesaAnexos.length, icon: <Paperclip className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-instrucao', label: '5. Instrução (Mod. B)', icon: <FileCheck2 className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-diretoria', label: '6. Diretoria (A/C/Art.32)', icon: <Landmark className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-diligencias', label: '7. Diligências', count: diligencias.length, icon: <MessageSquareMore className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-julgamento', label: '8. Voto / Plenária / CFF', icon: <Gavel className="w-3.5 h-3.5 shrink-0" /> },
    { id: 'sec-pecas-historico', label: '9. Peças & Histórico', count: pecasOrdenadas.length, icon: <Layers className="w-3.5 h-3.5 shrink-0" /> }
  ];

  const autuacaoOcorrencias = [
    termo?.autuacaoSemRt && 'Estabelecimento sem Responsável Técnico (RT)',
    termo?.autuacaoAusente && 'Ausência do RT durante o horário declarado',
    termo?.autuacaoChi && 'Carga horária de assistência insuficiente (CHI)',
    termo?.autuacaoSemSubstituto && 'Falta de Farmacêutico Substituto',
    termo?.autuacaoIlegal && 'Exercício irregular / ilegal constatado',
    termo?.autuacaoPrivativas && 'Atividades privativas sem assistência farmacêutica'
  ].filter(Boolean) as string[];

  const docCheckLabels: Record<string, string> = {
    crtAfixada: 'CRT afixada em local visível',
    manualBoasPraticas: 'Manual de Boas Práticas',
    livroControlados: 'Livro / Registro de Controlados (SNGPC)',
    autorizacaoAnvisa: 'Autorização ANVISA (AFE)',
    alvaraSanitario: 'Alvará Sanitário vigente',
    licencaAmbiental: 'Licença Ambiental / PGRSS'
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-2 sm:p-4 bg-slate-950/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-7xl h-[94vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="bg-slate-900 text-white px-4 sm:px-6 py-3.5 shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-sky-300">
              <FileStack className="w-4 h-4 shrink-0" />
              <span>Processo Integral do PAF</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-white">{livePaf.numeroProcessoFisc}</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-amber-300">AI {livePaf.numeroAutoInfracao || 'S/N'}</span>
              <span className="text-slate-500">•</span>
              <span className="font-mono text-slate-300">Termo {livePaf.numeroTermo || 'S/N'}</span>
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-white truncate mt-0.5">
              {livePaf.empresaRazaoSocial}
            </h2>
            <p className="text-[11px] text-slate-300 tabular-nums">
              CNPJ {livePaf.empresaCnpj} • Insc. {council.sigla}: {livePaf.empresaInscricao} • Passo {passoAtual}/15 ({faseMeta?.shortLabel || livePaf.faseAtual})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filtrar teor, defesa, anexo..."
                className="pl-8 pr-3 py-1.5 bg-slate-800 border border-slate-700 rounded-lg text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500 w-48 sm:w-56"
              />
            </div>

            <button
              type="button"
              onClick={() =>
                printProcessoIntegralPaf({
                  paf: livePaf,
                  termo,
                  empresa,
                  profissionais,
                  council,
                  reincidencia,
                  protocoloDefesa,
                  respostaDefesa,
                  diretoriaDocs
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Imprimir Processo Integral</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer transition-colors"
              title="Fechar Processo Integral"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden bg-slate-50">
          {/* Index Rail */}
          <aside className="w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 overflow-x-auto lg:overflow-y-auto p-2.5 lg:p-3 flex lg:flex-col gap-1">
            <div className="hidden lg:block px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Índice Cronológico dos Autos
            </div>
            {navItems.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => jumpTo(item.id)}
                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  activeSection === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono tabular-nums text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      activeSection === item.id ? 'bg-white/15 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            ))}

            <div className="hidden lg:block mt-auto pt-3 border-t border-slate-100 px-2 text-[11px] text-slate-500 space-y-1">
              <div className="font-bold text-slate-700 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span>Consulta Autorizada</span>
              </div>
              <p className="text-[10px] leading-relaxed">
                Documento consolidado em tempo real para fundamentação de despachos, pareceres e votos.
              </p>
            </div>
          </aside>

          {/* Main Dossier Stream */}
          <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* 1. CAPA & SÍNTESE */}
            <section id="sec-capa" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    1. Capa Processual & Síntese da Autuação
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                    PAF {livePaf.numeroProcessoFisc} — {livePaf.empresaRazaoSocial}
                  </h3>
                </div>
                <span className={`px-2.5 py-1 rounded-md border text-[11px] font-bold ${faseMeta?.badgeClass || 'bg-slate-100 text-slate-700 border-slate-200'}`}>
                  {faseMeta?.label || livePaf.faseAtual}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Estabelecimento / CNPJ</div>
                  <div className="font-bold text-slate-900 mt-0.5">{livePaf.empresaRazaoSocial}</div>
                  <div className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                    {livePaf.empresaCnpj} • Insc. {livePaf.empresaInscricao}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Localidade & Prazo Instrução</div>
                  <div className="font-bold text-slate-900 mt-0.5">
                    {livePaf.empresaCidade}/{livePaf.empresaUf}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {livePaf.isInterior ? 'Interior (30 dias)' : 'Capital (15 dias)'}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Data da Infração / Defesa</div>
                  <div className="font-bold text-slate-900 tabular-nums mt-0.5">{livePaf.dataInfracao}</div>
                  <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                    Prazo 5d: {ymdToBr(livePaf.dataInicioPrazoDefesa)} a {ymdToBr(livePaf.dataFimPrazoDefesa)}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Situação da Defesa & Relatoria</div>
                  <div className="font-bold text-slate-900 mt-0.5">{livePaf.classificacaoDefesa}</div>
                  <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                    Relator: {livePaf.conselheiroRelatorNome || 'Não designado'}
                  </div>
                </div>
              </div>

              {reincidencia && (
                <div
                  className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                    reincidencia.reincidenciaVerificada
                      ? 'bg-rose-50 border-rose-200 text-rose-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <span className="flex items-center gap-2 font-bold">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    {reincidencia.reincidenciaVerificada
                      ? `Reincidente em 60 meses (${reincidencia.quantidadeMultas5Anos} multa(s) anterior(es) — ${reincidencia.grauMulta}ª Multa)`
                      : 'Estabelecimento Primário nos últimos 5 anos (1ª Multa)'}
                  </span>
                  <span className="font-mono font-bold tabular-nums">
                    Valor Base Sugerido: R$ {reincidencia.valorMultaSugerido.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              )}
            </section>

            {/* 2. FICHA DO ESTABELECIMENTO (PJ — DETALHES COMPLETOS) */}
            {matchesSearch(
              empresa?.razaoSocial || livePaf.empresaRazaoSocial,
              empresa?.nomeFantasia,
              empresa?.cnpj || livePaf.empresaCnpj,
              empresa?.inscricao || livePaf.empresaInscricao,
              empresa?.tipoEstabelecimento,
              empresa?.tipoEmpresa,
              empresa?.categoria,
              empresa?.categoriaEmpresa,
              empresa?.naturezaAtividade,
              empresa?.endereco,
              empresa?.bairro,
              empresa?.cidade || livePaf.empresaCidade,
              empresa?.numeroCRT,
              empresa?.email,
              ...(empresa?.responsaveisTecnicos || []).flatMap(rt => [rt.profissionalNome, rt.profissionalInscricao, rt.cargo]),
              ...(empresa?.socios || []).flatMap(s => [s.nome, s.cpf, s.tipo])
            ) && (
              <section id="sec-ficha-empresa" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                        2. Ficha Completa do Estabelecimento (Cadastro PJ)
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 uppercase truncate">
                        {empresa?.razaoSocial || livePaf.empresaRazaoSocial}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                        <span className="font-bold text-blue-700">{empresa?.inscricao || livePaf.empresaInscricao}</span>
                        <span>•</span>
                        <span>{maskCNPJ(empresa?.cnpj || livePaf.empresaCnpj)}</span>
                        {empresa?.situacao && (
                          <>
                            <span>•</span>
                            <span className="font-sans font-semibold text-slate-700">{empresa.situacao}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  {empresa && (
                    <span
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-bold uppercase ${
                        empresa.condicao === 'Regular'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-rose-50 text-rose-800 border-rose-200'
                      }`}
                    >
                      Condição: {empresa.condicao}
                    </span>
                  )}
                </div>

                {!empresa ? (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
                    <div className="font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Estabelecimento não localizado na base cadastral atual pelo ID/CNPJ</span>
                    </div>
                    <p>
                      Dados básicos registrados no PAF: <strong>{livePaf.empresaRazaoSocial}</strong> • CNPJ{' '}
                      <span className="font-mono">{maskCNPJ(livePaf.empresaCnpj)}</span> • Insc.{' '}
                      <span className="font-mono">{livePaf.empresaInscricao}</span> • {livePaf.empresaCidade}/{livePaf.empresaUf}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 text-xs">
                    {/* Diagnóstico de Regularidade Sanitária */}
                    <div
                      className={`p-3.5 rounded-xl border space-y-1.5 ${
                        empresa.condicao === 'Regular'
                          ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                          : 'bg-rose-50/80 border-rose-300 text-rose-950'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-b border-black/10 pb-1.5">
                        <span className="font-extrabold uppercase text-xs">
                          AUDITORIA {council.sigla}: CONDIÇÃO {empresa.condicao}
                        </span>
                        <div className="flex items-center gap-2 font-mono tabular-nums text-[10px] font-bold">
                          <span>FUNCIONAMENTO: {empresa.cargaHorariaFuncionamentoSemanal || 0}H/SEM</span>
                          <span>•</span>
                          <span>ASSISTÊNCIA RTS: {empresa.cargaHorariaAssistenciaSemanal || 0}H/SEM</span>
                        </div>
                      </div>
                      <p className="text-[11px] font-semibold text-slate-800 leading-relaxed">
                        {empresa.justificativaCondicao ||
                          (empresa.condicao === 'Regular'
                            ? `O estabelecimento cumpre integralmente as exigências de assistência farmacêutica para ${empresa.cidade}.`
                            : 'Carga horária de assistência farmacêutica insuficiente ou sem farmacêutico RT habilitado.')}
                      </p>
                    </div>

                    {/* Bloqueio Cadastral Ativo (se houver) */}
                    {empresa.bloqueado && (
                      <div className="p-4 rounded-xl border border-red-300 bg-red-50 text-red-950 space-y-1.5 uppercase text-xs">
                        <div className="flex items-center justify-between font-bold pb-1.5 border-b border-red-200">
                          <span className="flex items-center space-x-1.5 text-red-700">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>ESTABELECIMENTO COM BLOQUEIO CADASTRAL ATIVO</span>
                          </span>
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white font-bold text-[10px]">BLOQUEADO</span>
                        </div>
                        <div>
                          <span className="text-slate-500">MOTIVO DO BLOQUEIO:</span>{' '}
                          <strong className="text-red-900">{empresa.motivoBloqueio || 'NÃO INFORMADO'}</strong>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono tabular-nums">
                          <div>
                            <span className="text-slate-500">DATA BLOQUEIO:</span> {empresa.dataBloqueio || '-'}
                          </div>
                          <div>
                            <span className="text-slate-500">PREVISÃO DESBLOQUEIO:</span> {empresa.dataDesbloqueioPrevista || 'NÃO INFORMADA'}
                          </div>
                        </div>
                        <div>
                          <span className="text-slate-500">AUTORIDADE RESPONSÁVEL:</span> {empresa.usuarioBloqueio || '-'}
                        </div>
                        {empresa.observacoesBloqueio && (
                          <div>
                            <span className="text-slate-500">JUSTIFICATIVA:</span> {empresa.observacoesBloqueio}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Dados do Estabelecimento + Certidão, Regularidade & Parâmetros */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5 uppercase">
                        <div className="font-bold text-blue-900 uppercase text-[10px] pb-1 border-b border-slate-200">
                          DADOS DO ESTABELECIMENTO
                        </div>
                        <div><span className="text-slate-400">FANTASIA:</span> <strong className="text-slate-800">{empresa.nomeFantasia || '-'}</strong></div>
                        <div><span className="text-slate-400">RAMO / TIPO ESTAB:</span> <span className="text-slate-800 font-bold">{empresa.tipoEstabelecimento || '-'}</span></div>
                        <div><span className="text-slate-400">TIPO EMPRESA:</span> <span className="text-slate-800">{empresa.tipoEmpresa || '-'}</span></div>
                        <div><span className="text-slate-400">CATEGORIA:</span> <span className="text-slate-800">{empresa.categoria || '-'}</span></div>
                        <div><span className="text-slate-400">CATEGORIA EMPRESA:</span> <span className="text-slate-800">{empresa.categoriaEmpresa || empresa.categoria || 'NÃO INFORMADO'}</span></div>
                        <div><span className="text-slate-400">NATUREZA DA ATIVIDADE:</span> <span className="text-slate-800 font-semibold">{empresa.naturezaAtividade || 'NÃO INFORMADA'}</span></div>
                        <div><span className="text-slate-400">CAPITAL SOCIAL:</span> <span className="text-slate-800 font-mono tabular-nums">R$ {Number(empresa.capitalSocial || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span></div>
                        <div><span className="text-slate-400">ENDEREÇO:</span> <span className="text-slate-800">{empresa.endereco}, {empresa.bairro} - {empresa.cidade}/{empresa.uf} (CEP: {empresa.cep})</span></div>
                        {empresa.zona && <div><span className="text-slate-400">ZONA:</span> <span className="text-slate-800 font-semibold">{empresa.zona}</span></div>}
                        {empresa.complemento && <div><span className="text-slate-400">COMPLEMENTO:</span> <span className="text-slate-800">{empresa.complemento}</span></div>}
                      </div>

                      <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5 uppercase">
                        <div className="font-bold text-blue-900 uppercase text-[10px] pb-1 border-b border-slate-200">
                          CERTIDÃO, REGULARIDADE & PARÂMETROS
                        </div>
                        <div><span className="text-slate-400">NÚMERO CRT:</span> <strong className="text-slate-800 font-mono">{empresa.numeroCRT || '-'}</strong></div>
                        <div><span className="text-slate-400">VALIDADE CRT:</span> <span className="text-slate-800 tabular-nums">{empresa.validadeCRT || '-'}</span></div>
                        <div><span className="text-slate-400">PROCESSO:</span> <span className="text-slate-800 font-mono">{empresa.numeroProcesso || '-'}</span></div>
                        <div><span className="text-slate-400">ASSISTÊNCIA PLENA:</span> <span className="font-bold text-emerald-700">{empresa.assistenciaPlena ? 'SIM (COBERTURA INTEGRAL)' : 'PARCIAL'}</span></div>
                        <div><span className="text-slate-400">TELEFONE:</span> <span className="text-slate-800 font-mono">{empresa.telefone || '-'}</span></div>
                        <div><span className="text-slate-400">E-MAIL:</span> <span className="text-slate-800 lowercase font-mono">{empresa.email || '-'}</span></div>

                        <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[10px] font-bold text-slate-600">
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">ISENTO ANUIDADE?</span>
                            <span className={empresa.isentoAnuidade ? 'text-indigo-700' : 'text-slate-500'}>{empresa.isentoAnuidade ? 'SIM' : 'NÃO'}</span>
                          </div>
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">ANUIDADE REDUZIDA?</span>
                            <span className={empresa.anuidadeReduzida ? 'text-purple-700' : 'text-slate-500'}>{empresa.anuidadeReduzida ? 'SIM' : 'NÃO'}</span>
                          </div>
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">ISENTO CERTIF.?</span>
                            <span className={empresa.isentoTaxaCertificado ? 'text-blue-700' : 'text-slate-500'}>{empresa.isentoTaxaCertificado ? 'SIM' : 'NÃO'}</span>
                          </div>
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">RECADASTRO?</span>
                            <span className={empresa.recadastrado ? 'text-emerald-700' : 'text-slate-500'}>
                              {empresa.recadastrado ? `SIM (${empresa.dataRecadastramento || '-'})` : 'NÃO'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1.5 text-[10px] font-bold text-slate-600">
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">PLANTÃO / HORÁRIO:</span>
                            <span className="text-slate-800 font-mono text-[9px]">{empresa.horarioPlantao || 'NÃO CONFIGURADO'}</span>
                          </div>
                          <div className="p-1.5 rounded bg-slate-100 flex flex-col justify-center">
                            <span className="text-[8px] text-slate-400">HORAS DE TOLERÂNCIA:</span>
                            <span className="text-slate-800 font-mono tabular-nums text-[10px]">{empresa.horasTolerancia || 0} HORAS</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Horário de Funcionamento da Empresa */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 uppercase text-[11px] flex items-center space-x-1.5">
                          <Clock className="w-4 h-4 text-blue-600" />
                          <span>Horário de Funcionamento do Estabelecimento</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded-md">
                          {empresa.cargaHorariaFuncionamentoSemanal || 0}H / SEMANA
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                        {DEFAULT_HORARIOS_FUNCIONAMENTO.map((defHf, hIdx) => {
                          const hf =
                            (empresa.horariosFuncionamento || []).find(
                              h => h.dia.toLowerCase().slice(0, 3) === defHf.dia.toLowerCase().slice(0, 3)
                            ) || defHf;
                          const isAtivo = hf.ativo !== false && (hf.inicio1 || hf.inicio2);
                          return (
                            <div
                              key={hIdx}
                              className={`p-2 rounded-xl border text-center ${
                                isAtivo
                                  ? 'bg-blue-50/70 border-blue-200 text-blue-950'
                                  : 'bg-slate-100 border-slate-200 text-slate-400'
                              }`}
                            >
                              <div className="font-bold uppercase text-[10px]">{hf.dia}</div>
                              <div className="text-[9px] font-mono tabular-nums mt-0.5">
                                {isAtivo ? (
                                  <>
                                    {hf.inicio1 && hf.fim1 ? `${hf.inicio1}-${hf.fim1}` : ''}
                                    {hf.inicio2 && hf.fim2 ? (
                                      <>
                                        <br />
                                        {hf.inicio2}-{hf.fim2}
                                      </>
                                    ) : (
                                      ''
                                    )}
                                  </>
                                ) : (
                                  'FECHADO'
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Quadro Técnico (RT) com Horários Individuais */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 uppercase text-[11px] flex items-center space-x-1.5">
                          <UserCheck className="w-4 h-4 text-emerald-600" />
                          <span>Quadro de Farmacêuticos & Assistência Técnica (RTs)</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 bg-emerald-50 text-emerald-700 font-bold rounded-md">
                          {empresa.responsaveisTecnicos?.length || 0} PROFISSIONAIS
                        </span>
                      </div>

                      {!empresa.responsaveisTecnicos || empresa.responsaveisTecnicos.length === 0 ? (
                        <p className="text-rose-600 font-semibold uppercase text-[11px] py-1">
                          ATENÇÃO: ESTE ESTABELECIMENTO ESTÁ SEM RESPONSÁVEL TÉCNICO VINCULADO!
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {empresa.responsaveisTecnicos.map((rt, idx) => {
                            const prof = profissionais.find(
                              p => p.id === rt.profissionalId || p.inscricao === rt.profissionalInscricao
                            );
                            const impedimento = prof ? storageService.isProfissionalImpedidoRT(prof) : { impedido: false };
                            const isBlockedOrImpeded = prof ? Boolean(prof.bloqueado || impedimento.impedido) : false;

                            return (
                              <div
                                key={idx}
                                className={`p-3 rounded-xl border space-y-1.5 ${
                                  isBlockedOrImpeded ? 'bg-rose-50/80 border-rose-300' : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-slate-900 uppercase">{rt.profissionalNome}</span>
                                      {isBlockedOrImpeded && (
                                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white font-bold text-[9px] uppercase flex items-center gap-1">
                                          <ShieldAlert className="w-3 h-3" />
                                          <span>{prof?.bloqueado ? 'PROFISSIONAL BLOQUEADO' : `IMPEDIDO (${prof?.situacao})`}</span>
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-slate-500 font-mono block">
                                      INSCRIÇÃO: {rt.profissionalInscricao} | FUNÇÃO: {rt.cargo} | VÍNCULO: {rt.situacaoVinculo || 'CTPS'}
                                    </span>
                                    {isBlockedOrImpeded && (
                                      <p className="text-[10px] text-rose-700 font-bold uppercase mt-1">
                                        Vínculo mantido, porém a hora trabalhada NÃO ESTÁ SENDO COMPUTADA (Profissional bloqueado ou em situação impeditiva).
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-lg border ${
                                      isBlockedOrImpeded
                                        ? 'bg-rose-100 text-rose-800 border-rose-300 line-through'
                                        : 'bg-white text-emerald-700 border-emerald-200'
                                    }`}
                                  >
                                    {isBlockedOrImpeded ? '0h (Não computada)' : `${rt.cargaHorariaSemanal}h / sem`}
                                  </span>
                                </div>

                                <div className="grid grid-cols-7 gap-1 text-[9px] font-mono tabular-nums text-center pt-1 border-t border-slate-200/60">
                                  {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(dia => {
                                    const h = rt.horarios?.find(item => item.dia.toLowerCase().startsWith(dia.toLowerCase()));
                                    const isActive = h && h.ativo !== false && h.inicio1;
                                    return (
                                      <div
                                        key={dia}
                                        className={`p-1 rounded ${
                                          isActive ? 'bg-emerald-100/70 text-emerald-900 font-bold' : 'bg-slate-200/50 text-slate-400'
                                        }`}
                                      >
                                        <div>{dia}</div>
                                        <div className="text-[8px]">{isActive ? `${h.inicio1}-${h.fim1}` : '-'}</div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Quadro Societário (QSA) */}
                    <div className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900 uppercase text-[11px] flex items-center space-x-1.5">
                          <Users className="w-4 h-4 text-blue-600" />
                          <span>Quadro de Sócios e Administradores (QSA)</span>
                        </span>
                        <span className="text-[10px] font-mono tabular-nums px-2 py-0.5 bg-blue-50 text-blue-700 font-bold rounded-md">
                          {empresa.socios?.length || 0} SÓCIOS REGISTRADOS
                        </span>
                      </div>

                      {!empresa.socios || empresa.socios.length === 0 ? (
                        <p className="text-slate-400 italic uppercase text-[11px] py-1">Nenhum sócio informado.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {empresa.socios.map((s, idx) => (
                            <div
                              key={idx}
                              className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-bold text-slate-900 uppercase">{s.nome}</span>
                                <span className="text-[10px] text-slate-500 font-mono block">
                                  CPF: {maskCPF(s.cpf)} | TIPO: {s.tipo}
                                </span>
                              </div>
                              <span className="text-xs font-mono tabular-nums font-bold text-blue-700 px-2.5 py-1 bg-blue-50 rounded-md">
                                {s.participacaoPct}%
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 3. TEOR DO AUTO DE INFRAÇÃO / TERMO */}
            {matchesSearch(
              livePaf.numeroAutoInfracao,
              livePaf.numeroTermo,
              livePaf.naturezaInfracao,
              termo?.relatoFiscal,
              termo?.observacao,
              termo?.outrasObservacoesGerais,
              termo?.notificacaoTexto,
              termo?.rtNomePresente,
              ...(termo?.infracoesIdentificadas || []),
              ...(termo?.artigosIncorridos || [])
            ) && (
              <section id="sec-auto" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-700">
                      3. Teor Integral do Auto de Infração & Termo de Inspeção
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                      AI nº {termo?.numeroAutoInfracao || livePaf.numeroAutoInfracao || '---'} • Termo nº {termo?.numeroTermo || livePaf.numeroTermo || '---'}
                    </h3>
                  </div>
                  <div className="text-xs text-slate-600 font-mono tabular-nums">
                    Fiscal: <strong className="text-slate-900 font-sans">{termo?.fiscalNome || livePaf.fiscalNome}</strong>
                    {(termo?.fiscalMatricula || livePaf.fiscalMatricula) && ` (Mat. ${termo?.fiscalMatricula || livePaf.fiscalMatricula})`}
                  </div>
                </div>

                {!termo && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Termo de fiscalização original não localizado localmente; exibindo os dados capitulados registrados no PAF.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Data / Hora / Estabelecimento</div>
                    <div className="font-bold text-slate-900 tabular-nums mt-0.5">
                      {termo?.dataFiscalizacao || livePaf.dataInfracao}{' '}
                      {termo?.horaFiscalizacao ? `às ${termo.horaFiscalizacao}` : ''}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      Encontrava-se: <strong>{termo?.encontrava || 'Aberta'}</strong>
                      {termo?.motivoFechada ? ` (${termo.motivoFechada})` : ''}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Assistência Farmacêutica (RT)</div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {termo?.rtSituacao || (termo?.presencaRT ? 'Presente' : 'Ver relato do auto')}
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5">
                      {termo?.rtNomePresente || termo?.rtPresenteNome || livePaf.rtNome || 'RT não informado no termo'}
                      {(termo?.rtCrfPresente || livePaf.rtInscricao) && ` • CRF ${termo?.rtCrfPresente || livePaf.rtInscricao}`}
                    </div>
                    {termo?.motivoAusenciaRT && (
                      <div className="text-[11px] text-rose-700 mt-0.5">Motivo: {termo.motivoAusenciaRT}</div>
                    )}
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-[10px] font-bold uppercase text-slate-500">Natureza da Infração</div>
                    <div className="font-bold text-rose-900 mt-0.5">{livePaf.naturezaInfracao}</div>
                    {termo?.hashValidacaoDigital && (
                      <div className="text-[10px] font-mono text-slate-500 mt-1 truncate" title={termo.hashValidacaoDigital}>
                        Hash: {termo.hashValidacaoDigital}
                      </div>
                    )}
                  </div>
                </div>

                {/* Enquadramentos, Infrações e Artigos */}
                {(autuacaoOcorrencias.length > 0 ||
                  (termo?.infracoesIdentificadas?.length || 0) > 0 ||
                  (termo?.artigosIncorridos?.length || 0) > 0 ||
                  livePaf.motivosInfracao.length > 0) && (
                  <div className="p-3.5 bg-rose-50/60 border border-rose-200 rounded-lg space-y-2 text-xs">
                    <div className="font-bold text-rose-950 uppercase text-[11px]">
                      Capitulação, Enquadramentos e Infrações Identificadas
                    </div>
                    {autuacaoOcorrencias.length > 0 && (
                      <div className="text-rose-900">
                        <strong>Ocorrências assinaladas:</strong> {autuacaoOcorrencias.join(' • ')}
                      </div>
                    )}
                    {((termo?.infracoesIdentificadas?.length || 0) > 0 || livePaf.motivosInfracao.length > 0) && (
                      <ul className="list-disc pl-5 text-slate-800 space-y-0.5">
                        {Array.from(
                          new Set([...(termo?.infracoesIdentificadas || []), ...livePaf.motivosInfracao])
                        ).map((inf, idx) => (
                          <li key={idx}>{inf}</li>
                        ))}
                      </ul>
                    )}
                    {(termo?.artigosIncorridos?.length || 0) > 0 && (
                      <div className="text-slate-700">
                        <strong>Artigos incorridos:</strong> {termo!.artigosIncorridos!.join(', ')}
                      </div>
                    )}
                  </div>
                )}

                {/* Relato Integral do Fiscal */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs">
                  <div className="font-bold uppercase text-[11px] text-slate-700">
                    Relato Integral do Fiscal / Teor do Auto de Infração
                  </div>
                  <p className="text-slate-900 whitespace-pre-wrap leading-relaxed">
                    {termo?.relatoFiscal ||
                      termo?.observacao ||
                      termo?.outrasObservacoesGerais ||
                      'Sem relato adicional transcrito além da natureza/motivos da autuação.'}
                  </p>
                  {termo?.autuacaoOutrasObservacoes && (
                    <div className="pt-2 border-t border-slate-200 text-slate-700">
                      <strong>Observações da Autuação:</strong> {termo.autuacaoOutrasObservacoes}
                    </div>
                  )}
                  {termo?.notificacaoTexto && (
                    <div className="pt-2 border-t border-slate-200 text-slate-700">
                      <strong>Notificação ({termo.numeroNotificacao || 'S/N'}):</strong> {termo.notificacaoTexto}
                      {termo.notificacaoObservacoes ? ` — ${termo.notificacaoObservacoes}` : ''}
                    </div>
                  )}
                  {termo?.intimacaoOutrasObservacoes && (
                    <div className="pt-2 border-t border-slate-200 text-slate-700">
                      <strong>Intimação ({termo.numeroIntimacao || 'S/N'}):</strong> {termo.intimacaoOutrasObservacoes}
                    </div>
                  )}
                  {termo?.orientacoesFiscais && (
                    <div className="pt-2 border-t border-slate-200 text-slate-700">
                      <strong>Orientações Fiscais:</strong> {termo.orientacoesFiscais}
                    </div>
                  )}
                </div>

                {/* Documentos Verificados */}
                {termo?.documentosVerificados && Object.keys(termo.documentosVerificados).length > 0 && (
                  <div className="space-y-1.5 text-xs">
                    <div className="font-bold uppercase text-[11px] text-slate-600">
                      Documentos Verificados na Inspeção
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {Object.entries(termo.documentosVerificados)
                        .filter(([, v]) => v !== undefined)
                        .map(([key, val]) => (
                          <div
                            key={key}
                            className="px-3 py-2 rounded-lg border border-slate-200 bg-white flex items-center justify-between gap-2"
                          >
                            <span className="text-slate-700 truncate">{docCheckLabels[key] || key}</span>
                            <span className={`font-bold ${val ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {val ? 'Sim' : 'Não'}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Assinaturas & Recusa */}
                {termo && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs pt-1">
                    <div className="p-3 border border-slate-200 rounded-lg bg-white space-y-1">
                      <div className="font-bold text-slate-700">Assinatura do Fiscal Autuante</div>
                      {termo.assinaturaFiscal ? (
                        <img src={termo.assinaturaFiscal} alt="Assinatura Fiscal" className="max-h-16 border border-slate-100 rounded" />
                      ) : (
                        <div className="text-slate-400">Assinatura eletrônica não capturada em imagem</div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        {termo.fiscalAssinanteNome || termo.fiscalNome}
                        {termo.assinaturaFiscalDataHora ? ` • ${termo.assinaturaFiscalDataHora}` : ''}
                      </div>
                    </div>
                    <div className="p-3 border border-slate-200 rounded-lg bg-white space-y-1">
                      <div className="font-bold text-slate-700">Ciência / Assinatura do Estabelecimento</div>
                      {termo.recusaAssinatura ? (
                        <div className="p-2 bg-rose-50 border border-rose-200 rounded text-rose-800 font-semibold">
                          Recusa de Assinatura: {termo.motivoRecusa || termo.observacaoRecusa || 'Recusou assinar.'}
                        </div>
                      ) : termo.assinaturaEstabelecimento || termo.assinaturaNotificado || termo.assinaturaResponsavel ? (
                        <img
                          src={termo.assinaturaEstabelecimento || termo.assinaturaNotificado || termo.assinaturaResponsavel}
                          alt="Assinatura Notificado"
                          className="max-h-16 border border-slate-100 rounded"
                        />
                      ) : (
                        <div className="text-slate-400">Sem imagem de assinatura capturada</div>
                      )}
                      {(termo.atendenteNome || termo.nomeSignatarioNotificado) && (
                        <div className="text-[11px] text-slate-500">
                          Recebido por: {termo.nomeSignatarioNotificado || termo.atendenteNome}
                          {(termo.cargoSignatarioNotificado || termo.atendenteCargo) &&
                            ` (${termo.cargoSignatarioNotificado || termo.atendenteCargo})`}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Evidências Fotográficas */}
                {fotosAuto.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold uppercase text-[11px] text-slate-600 flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-slate-500" />
                      <span>Evidências Fotográficas do Auto ({fotosAuto.length})</span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {fotosAuto.map((src, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleOpenFotoEvidence(src, idx)}
                          className="group relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100 hover:border-sky-500 cursor-pointer text-left"
                        >
                          <img src={src} alt={`Evidência ${idx + 1}`} className="w-full h-28 object-cover" />
                          <div className="px-2 py-1 bg-white border-t border-slate-200 text-[10px] font-bold text-slate-700 flex items-center justify-between">
                            <span>Foto #{idx + 1}</span>
                            <Eye className="w-3 h-3 text-sky-600" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* 3. DEFESA ADMINISTRATIVA & ANEXOS */}
            {matchesSearch(
              livePaf.classificacaoDefesa,
              livePaf.defesaProtocoloNumero,
              livePaf.defesaRepresentanteLegal,
              livePaf.defesaMotivosFatoDireito,
              livePaf.defesaPedidoDiligencias,
              ...unifiedDefesaAnexos.map(a => a.nome)
            ) && (
              <section id="sec-defesa" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                      4. Defesa Administrativa (Anexo I) & Anexos Comprobatórios
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {livePaf.defesaProtocoloNumero
                        ? `Protocolo ${livePaf.defesaProtocoloNumero} • ${livePaf.classificacaoDefesa}`
                        : `Situação: ${livePaf.classificacaoDefesa}`}
                    </h3>
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    Anexos juntados: <strong className="text-slate-900">{unifiedDefesaAnexos.length}</strong>
                  </div>
                </div>

                {!livePaf.defesaMotivosFatoDireito && !livePaf.defesaProtocoloNumero && unifiedDefesaAnexos.length === 0 ? (
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                    Nenhuma defesa administrativa foi apresentada até o momento ({livePaf.classificacaoDefesa}).
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Classificação & Protocolo</div>
                        <div className="font-bold text-slate-900 mt-0.5">{livePaf.classificacaoDefesa}</div>
                        <div className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                          {livePaf.defesaDataProtocolo ? `Protocolado em ${ymdToBr(livePaf.defesaDataProtocolo)}` : 'Data não informada'}
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Representante Legal</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {livePaf.defesaRepresentanteLegal || protocoloDefesa?.interessado || '---'}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Procuração anexada: <strong>{livePaf.defesaProcuracaoAnexada ? 'Sim' : 'Não'}</strong>
                        </div>
                      </div>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <div className="text-[10px] font-bold uppercase text-slate-500">Farmacêutico RT / Envolvido</div>
                        <div className="font-bold text-slate-900 mt-0.5">
                          {livePaf.defesaProfissionalNome || 'Não informado'}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {livePaf.defesaProfissionalInscricao || '---'}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5 text-xs">
                      <div className="font-bold uppercase text-[11px] text-slate-700">
                        Razões de Fato e de Direito Apresentadas na Defesa
                      </div>
                      <p className="text-slate-900 whitespace-pre-wrap leading-relaxed">
                        {livePaf.defesaMotivosFatoDireito || '---'}
                      </p>
                      {livePaf.defesaPedidoDiligencias && (
                        <div className="pt-2 border-t border-slate-200 text-slate-800">
                          <strong>Pedidos / Diligências Requeridas pela Autuada:</strong>{' '}
                          <span className="whitespace-pre-wrap">{livePaf.defesaPedidoDiligencias}</span>
                        </div>
                      )}
                    </div>

                    {formExtraEntries.length > 0 && (
                      <div className="p-4 bg-white border border-slate-200 rounded-lg space-y-2 text-xs">
                        <div className="font-bold uppercase text-[11px] text-slate-600">
                          Dados Completos Preenchidos no Formulário de Defesa Online
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {formExtraEntries.map(([k, v]) => (
                            <div key={k} className="p-2 bg-slate-50 border border-slate-200 rounded">
                              <div className="text-[10px] font-bold text-slate-500 uppercase">{k}</div>
                              <div className="text-slate-900 whitespace-pre-wrap mt-0.5">{String(v)}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Anexos da Defesa com Preview + Download */}
                    <div className="space-y-2">
                      <div className="font-bold uppercase text-[11px] text-slate-700 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Documentos Anexados à Defesa Administrativa ({unifiedDefesaAnexos.length})</span>
                      </div>

                      {unifiedDefesaAnexos.length === 0 ? (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                          Nenhum arquivo anexo encontrado para esta defesa.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden bg-white">
                          {unifiedDefesaAnexos.map(ax => {
                            const downloadable = isValidDownloadableUrl(ax.url);
                            return (
                              <div
                                key={ax.key}
                                className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:bg-slate-50"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{ax.nome}</div>
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    {ax.origem} • {ax.tipo} • {formatAttachmentSize(ax)}
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <button
                                    type="button"
                                    disabled={!downloadable}
                                    onClick={() => handleOpenPreview(ax)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-50 hover:bg-sky-100 disabled:opacity-40 text-sky-900 border border-sky-200 rounded-lg font-bold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Visualizar</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!downloadable}
                                    onClick={() => handleDownloadAttachment(ax)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-800 border border-slate-300 rounded-lg font-bold whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Baixar</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </section>
            )}

            {/* 4. INSTRUÇÃO PROCESSUAL (MODELO B) */}
            {matchesSearch(
              livePaf.instruidoPor,
              livePaf.modeloB?.resumoInstrucao,
              livePaf.modeloB?.observacoesEncaminhamento
            ) && (
              <section id="sec-instrucao" className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                      5. Instrução Digital (Modelo B — 7 Quesitos)
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {livePaf.modeloB ? `Instruído por ${livePaf.instruidoPor || livePaf.modeloB.emitidoPor || 'Fiscalização'}` : 'Aguardando Instrução'}
                    </h3>
                  </div>
                  {livePaf.dataInstrucao && (
                    <span className="text-xs text-slate-500 tabular-nums">Em {livePaf.dataInstrucao}</span>
                  )}
                </div>

                {!livePaf.modeloB ? (
                  <p className="text-xs text-slate-500">Ficha de instrução Modelo B ainda não preenchida.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q1. Estabelecimento regular:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito1EstabelecimentoRegular || '---'}</strong>
                      </div>
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q2. Prazo 5d respeitado:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito2Prazo5DiasRespeitado || '---'}</strong>
                      </div>
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q3. Defesa apresentada:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito3DefesaApresentada || '---'}</strong>
                      </div>
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q4. Classificação defesa:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito4DefesaTempestiva || '---'}</strong>
                      </div>
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q5. Representatividade:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito5RepresentatividadeComprovada || '---'}</strong>
                      </div>
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg">
                        <span className="text-slate-500">Q7. Regularizado depois:</span>{' '}
                        <strong className="text-slate-900">{livePaf.modeloB.quesito7FatoRegularizadoPosteriormente || '---'}</strong>
                      </div>
                    </div>
                    {livePaf.modeloB.resumoInstrucao && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <strong className="block text-slate-700 mb-1">Resumo / Observações da Instrução:</strong>
                        <p className="text-slate-900 whitespace-pre-wrap">{livePaf.modeloB.resumoInstrucao}</p>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* 6. DESPACHOS DA DIRETORIA */}
            {matchesSearch(
              livePaf.modeloA?.observacoes,
              livePaf.modeloC?.despachoDiretoriaTexto,
              livePaf.modeloC?.conselheiroRelatorNome,
              livePaf.suspensaoDiretoriaArt32?.motivo
            ) && (
              <section id="sec-diretoria" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                    6. Despachos da Diretoria (Modelos A, C e Art. 32 XXX)
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                    Atos da Presidência e Diretoria Executiva
                  </h3>
                </div>

                {!livePaf.modeloA && !livePaf.modeloC && !livePaf.suspensaoDiretoriaArt32?.suspenso ? (
                  <p className="text-xs text-slate-500">Nenhum despacho da Diretoria registrado até o momento.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {livePaf.modeloA && (
                      <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-lg space-y-1.5">
                        <div className="font-bold text-amber-950">
                          Modelo A — Ad Referendum ({livePaf.modeloA.situacaoTipo})
                        </div>
                        <div>
                          Valor multa: <strong>R$ {Number(livePaf.modeloA.valorMultaMinimo || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong> • Data: {ymdToBr(livePaf.modeloA.dataAdReferendum) || '---'} • Destino: {livePaf.modeloA.despachoFinalDestino || '---'}
                        </div>
                        {livePaf.modeloA.observacoes && <p className="text-slate-800">{livePaf.modeloA.observacoes}</p>}
                        {livePaf.modeloA.assinaturaDataUrl && (
                          <img src={livePaf.modeloA.assinaturaDataUrl} alt="Assinatura Modelo A" className="max-h-12 mt-1 border border-amber-200 rounded bg-white p-1" />
                        )}
                      </div>
                    )}

                    {livePaf.modeloC && (
                      <div className="p-3.5 bg-violet-50/70 border border-violet-200 rounded-lg space-y-1.5">
                        <div className="font-bold text-violet-950">
                          Modelo C — Despacho da Diretoria ({livePaf.modeloC.diretoriaDecisao || 'Designação'})
                        </div>
                        <div>
                          Relator Designado: <strong>{livePaf.modeloC.conselheiroRelatorNome || livePaf.conselheiroRelatorNome || '---'}</strong> • Diretor(a): {livePaf.modeloC.diretorAssinanteNome || '---'} ({ymdToBr(livePaf.modeloC.dataDespachoDiretoria) || '---'})
                        </div>
                        {livePaf.modeloC.despachoDiretoriaTexto && (
                          <p className="text-slate-800 whitespace-pre-wrap">{livePaf.modeloC.despachoDiretoriaTexto}</p>
                        )}
                        {livePaf.modeloC.assinaturaDataUrl && (
                          <img src={livePaf.modeloC.assinaturaDataUrl} alt="Assinatura Modelo C" className="max-h-12 mt-1 border border-violet-200 rounded bg-white p-1" />
                        )}
                      </div>
                    )}

                    {livePaf.suspensaoDiretoriaArt32?.suspenso && (
                      <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-lg space-y-1">
                        <div className="font-bold text-rose-900">
                          Suspensão Regimental (Art. 32, XXX RI) — {livePaf.suspensaoDiretoriaArt32.dataSuspensao}
                        </div>
                        <p className="text-rose-900">{livePaf.suspensaoDiretoriaArt32.motivo || '---'}</p>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* 7. DILIGÊNCIAS SETORIAIS */}
            {matchesSearch(
              livePaf.diligenciasDeterminadas,
              ...diligencias.flatMap(d => [d.setorDestino, d.questionamento, d.respostaTexto, d.solicitadoPor, d.respondidoPor])
            ) && (
              <section id="sec-diligencias" className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-orange-700">
                      7. Diligências Setoriais & Respostas ({diligencias.length})
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                      Pedidos de Esclarecimento e Devoluções Técnicas
                    </h3>
                  </div>
                </div>

                {diligencias.length === 0 && !livePaf.diligenciasDeterminadas ? (
                  <p className="text-xs text-slate-500">Nenhuma diligência registrada neste PAF.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {livePaf.diligenciasDeterminadas && (
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                        <strong>Diligências Determinadas:</strong> {livePaf.diligenciasDeterminadas}
                      </div>
                    )}
                    {diligencias.map(dil => (
                      <div key={dil.id} className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">
                            Destino: {getDiligenciaSetorLabel(dil.setorDestino)}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-700">
                            {dil.status}
                          </span>
                        </div>
                        <div className="p-2.5 bg-white border border-slate-200 rounded-lg">
                          <div className="text-[10px] font-bold uppercase text-slate-500">
                            Questionamento ({dil.solicitadoPor} em {dil.solicitadoEm})
                          </div>
                          <p className="text-slate-900 whitespace-pre-wrap mt-0.5">{dil.questionamento}</p>
                        </div>
                        {dil.respostaTexto && (
                          <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg">
                            <div className="text-[10px] font-bold uppercase text-emerald-800">
                              Resposta Setorial ({dil.respondidoPor || 'Setor'} em {dil.respondidoEm || '---'})
                            </div>
                            <p className="text-emerald-950 whitespace-pre-wrap mt-0.5">{dil.respostaTexto}</p>
                          </div>
                        )}
                        {(dil.anexosResposta?.length || 0) > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {dil.anexosResposta!.map((ax, i) => {
                              const item: UnifiedAttachmentItem = {
                                key: `dil-${dil.id}-${i}`,
                                nome: ax.nome,
                                tipo: ax.tipo,
                                tamanho: ax.tamanho,
                                url: ax.url,
                                origem: `Diligência (${getDiligenciaSetorLabel(dil.setorDestino)})`
                              };
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  onClick={() => handleOpenPreview(item)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-slate-300 hover:border-sky-400 rounded-lg text-[11px] font-semibold text-slate-800 cursor-pointer"
                                >
                                  <Paperclip className="w-3 h-3 text-sky-600" />
                                  <span>{ax.nome}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 8. VOTO DO RELATOR, PLENÁRIA, RECURSO CFF & COBRANÇA */}
            {matchesSearch(
              livePaf.votoRelatorTexto,
              livePaf.modeloD?.relatorioFatos,
              livePaf.modeloD?.votoFundamentacao,
              livePaf.modeloE?.votoVencedorResumo,
              livePaf.modeloF?.certidaoTexto,
              livePaf.modeloG?.cdaNumero
            ) && (
              <section id="sec-julgamento" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                    8. Voto do Relator (Mod. D), Decisão Plenária (Mod. E), Recursos & Cobrança (Mod. F/G)
                  </div>
                  <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                    Julgamento e Fase Pós-Julgamento
                  </h3>
                </div>

                {!livePaf.modeloD && !livePaf.votoRelatorTexto && !livePaf.modeloE && !livePaf.modeloF && !livePaf.modeloG ? (
                  <p className="text-xs text-slate-500">Ainda não há voto de relator ou decisão plenária registrada.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {(livePaf.modeloD || livePaf.votoRelatorTexto) && (
                      <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-lg space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-blue-950">
                            Modelo D — Folha de Voto {livePaf.modeloD?.numeroVoto || livePaf.folhaVotoNumero || ''}
                          </span>
                          <span className="font-bold text-blue-900">
                            Conclusão: {livePaf.modeloD?.votoConclusao || livePaf.resultadoJulgamento}
                          </span>
                        </div>
                        {livePaf.modeloD?.relatorioFatos && (
                          <p className="text-slate-800 whitespace-pre-wrap">
                            <strong>Relatório:</strong> {livePaf.modeloD.relatorioFatos}
                          </p>
                        )}
                        <p className="text-slate-900 whitespace-pre-wrap leading-relaxed">
                          <strong>Voto Fundamentado:</strong> {livePaf.modeloD?.votoFundamentacao || livePaf.votoRelatorTexto}
                        </p>
                        {livePaf.modeloD?.assinaturaDataUrl && (
                          <img src={livePaf.modeloD.assinaturaDataUrl} alt="Assinatura Modelo D" className="max-h-12 border border-blue-200 rounded bg-white p-1" />
                        )}
                      </div>
                    )}

                    {livePaf.modeloE && (
                      <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-1">
                        <div className="font-bold text-emerald-950">
                          Modelo E — Certidão Plenária • Reunião {livePaf.modeloE.numeroReuniaoPlenaria || livePaf.numeroReuniaoPlenaria} ({ymdToBr(livePaf.modeloE.dataReuniao || livePaf.dataPlenaria)})
                        </div>
                        <div>
                          Resultado: <strong>{livePaf.modeloE.resultadoPlenario}</strong> • Votação: {livePaf.modeloE.tipoVotacao} {livePaf.modeloE.placarVotacao ? `(${livePaf.modeloE.placarVotacao})` : ''}
                        </div>
                        {livePaf.modeloE.votoVencedorResumo && <p>{livePaf.modeloE.votoVencedorResumo}</p>}
                      </div>
                    )}

                    {livePaf.modeloF && (
                      <div className="p-3.5 bg-cyan-50/70 border border-cyan-200 rounded-lg space-y-1">
                        <div className="font-bold text-cyan-950">
                          Modelo F — Recurso ao CFF ({livePaf.modeloF.situacaoTriagem})
                        </div>
                        <div>
                          Protocolo: {livePaf.modeloF.numeroProtocoloRecurso || '---'} • Preparo: {livePaf.modeloF.preparoPago ? 'Pago' : 'Pendente'}
                        </div>
                        {livePaf.modeloF.certidaoTexto && <p>{livePaf.modeloF.certidaoTexto}</p>}
                      </div>
                    )}

                    {livePaf.modeloG && (
                      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                        <div className="font-bold text-slate-900">
                          Modelo G — Cobrança e Dívida Ativa
                        </div>
                        <div className="tabular-nums">
                          Valor: R$ {Number(livePaf.modeloG.valorMultaCobrar ?? livePaf.valorMulta ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} • Situação: {livePaf.modeloG.situacaoPagamento || '---'} • CDA: {livePaf.modeloG.cdaNumero || '---'}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* 9. PEÇAS DIGITAIS PAGINADAS & HISTÓRICO */}
            <section id="sec-pecas-historico" className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="pb-3 border-b border-slate-100">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  9. Peças Digitais Paginadas ({pecasOrdenadas.length} fls) & Histórico ({movimentacoesOrdenadas.length})
                </div>
                <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                  Autos Eletrônicos Paginados e Trilha Cronológica
                </h3>
              </div>

              <div className="space-y-2">
                {pecasOrdenadas
                  .filter(p => matchesSearch(p.titulo, p.codigoAnexo, p.conteudoResumo, p.assinadoPor))
                  .map(peca => {
                    const expanded = Boolean(expandedPecaIds[peca.id]);
                    return (
                      <div key={peca.id} className="border border-slate-200 rounded-lg overflow-hidden">
                        <div className="p-3 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => setExpandedPecaIds(prev => ({ ...prev, [peca.id]: !prev[peca.id] }))}
                            className="flex items-center gap-2 text-left font-bold text-slate-900 cursor-pointer"
                          >
                            {expanded ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                            <span className="font-mono tabular-nums px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px]">
                              FL. {String(peca.folhaNumero).padStart(2, '0')}
                            </span>
                            <span>{peca.titulo}</span>
                          </button>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-slate-500 tabular-nums">{peca.dataHora}</span>
                            <button
                              type="button"
                              onClick={() => printPecaIndividualPaf(peca, livePaf, council)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-white hover:bg-slate-100 border border-slate-300 rounded text-[11px] font-bold text-slate-700 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" /> Imprimir
                            </button>
                          </div>
                        </div>
                        {expanded && (
                          <div className="p-3.5 bg-white border-t border-slate-200 space-y-2 text-xs">
                            <p className="text-slate-800 whitespace-pre-wrap">{peca.conteudoResumo}</p>
                            <div className="text-[11px] text-slate-500 font-mono">
                              Assinado por: {peca.assinadoPor} • Setor: {peca.setorResponsavel} • Hash: {peca.hashDigital}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>

              {/* Histórico */}
              <div className="pt-3 border-t border-slate-200 space-y-2">
                <div className="font-bold uppercase text-[11px] text-slate-600 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Histórico Completo de Movimentações ({movimentacoesOrdenadas.length})</span>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Seq</th>
                        <th className="px-3 py-2">Data/Hora</th>
                        <th className="px-3 py-2">Origem → Destino</th>
                        <th className="px-3 py-2">Descrição</th>
                        <th className="px-3 py-2">Responsável</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {movimentacoesOrdenadas
                        .filter(m => matchesSearch(m.descricao, m.setorOrigem, m.setorDestino, m.usuario, m.situacao))
                        .map(m => (
                          <tr key={m.id}>
                            <td className="px-3 py-2 font-mono tabular-nums text-slate-500">{m.seq}</td>
                            <td className="px-3 py-2 font-mono tabular-nums whitespace-nowrap text-slate-600">{m.dataHora}</td>
                            <td className="px-3 py-2 font-semibold text-slate-800">
                              {m.setorOrigem} → {m.setorDestino}
                            </td>
                            <td className="px-3 py-2 text-slate-700">{m.descricao}</td>
                            <td className="px-3 py-2 text-slate-600 whitespace-nowrap">{m.usuario}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </main>
        </div>
      </div>

      {/* Inline Attachment Preview Overlay */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[80] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={closePreview}
        >
          <div
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{previewDoc.nome}</div>
                <div className="text-[10px] text-slate-300">{previewDoc.rawItem.origem} • {previewDoc.tipo}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleDownloadAttachment(previewDoc.rawItem)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar Original</span>
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 bg-slate-100 flex items-center justify-center p-3 overflow-auto">
              {previewDoc.isImage ? (
                <img src={previewDoc.url} alt={previewDoc.nome} className="max-w-full max-h-full object-contain rounded shadow-sm" />
              ) : previewDoc.isPdf ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.nome}
                  className="w-full h-full rounded-lg border border-slate-300 bg-white"
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-md text-center space-y-3 text-xs">
                  <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                  <div className="font-bold text-slate-900">Pré-visualização não suportada pelo navegador</div>
                  <p className="text-slate-600">
                    Este tipo de arquivo ({previewDoc.tipo}) pode ser baixado diretamente no seu dispositivo clicando abaixo.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(previewDoc.rawItem)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Arquivo Original</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

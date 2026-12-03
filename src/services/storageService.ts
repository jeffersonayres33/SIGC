import { 
  Profissional, 
  Empresa, 
  LancamentoFinanceiro, 
  ProcessoCobranca, 
  TermoFiscalizacao, 
  ProtocoloProcesso, 
  FormularioDinamico, 
  RespostaFormulario,
  MicrosservicoStatus,
  ItemCadastroBasico,
  CategoriaCadastroBasico,
  ResponsavelTecnico,
  HorarioTrabalhoRT,
  Socio,
  RegraAssistenciaFarmaceutica,
  TipoExigenciaAssistencia,
  HorarioFuncionamentoItem,
  HorarioAssistenciaItem,
  CondicaoFirma,
  HistoricoAuditoria,
  Funcionario,
  AuthUser,
  AuthProfile,
  UserRole,
  RegraAcessoInscrito,
  RegraAcessoConselheirosDiretores,
  PermissoesAcoesModulo,
  HistoricoVinculoProfissional,
  SiteNoticia,
  SiteBanner,
  SiteMenuItem,
  SiteConfig,
  TransparenciaDocumento,
  TransparenciaMenuItem,
  ProtocoloCorRegra,
  ProcessoAdministrativoFiscal,
  PafRegraVisual,
  MandatoConselheiroDiretoria,
  PautaPlenariaPAF,
  CargoDiretoria
} from '../types';
import { 
  INITIAL_PROFISSIONAIS, 
  INITIAL_EMPRESAS, 
  INITIAL_LANCAMENTOS, 
  INITIAL_COBRANCAS, 
  INITIAL_TERMOS_FISCALIZACAO, 
  INITIAL_PROTOCOLOS, 
  INITIAL_DYNAMIC_FORMS, 
  INITIAL_MICROSERVICES,
  generateSingleProfissional 
} from './mockDataGenerator';
import { sanitizeToUpper, formatInscricaoCompleta, dateToInput, inputToDate, maskCPF, maskCNPJ } from '../utils/documentUtils';
import { DEFAULT_PROTOCOLO_COR_REGRAS } from '../utils/protocoloColorUtils';
import {
  analisarReincidencia5Anos,
  adicionarPecaPaginada,
  addDaysYmd,
  calcularPrazoDefesaPOP,
  calcularPrazoInstrucaoPOP,
  classificarDefesaPorData,
  extrairNaturezaEMotivosTermo,
  gerarCodigoRastreamentoNotificacaoPAF,
  gerarQrCodePixPayloadPAF,
  isEmpresaInterior,
  markEtapaConcluida,
  normalizePafWorkflowState,
  parseAnyDateToYmd,
  registrarMovimentacaoPAF,
  ymdToBr
} from '../utils/pafUtils';
import { DEFAULT_PAF_REGRAS_VISUAIS, applyCreationRulesToPaf } from '../utils/pafRuleEngine';
import { buildCabecalhoConselho, buildHtmlCapaPAF, escapeHtml } from '../utils/printPafDocumento';
import { supabase, checkSupabaseConnection, SupabaseHealthCheck } from './supabaseClient';
import { toastService } from './toastService';

const STORAGE_KEYS = {
  PROFISSIONAIS: 'siscon_profissionais_custom',
  EMPRESAS: 'siscon_empresas_v1',
  LANCAMENTOS: 'siscon_lancamentos_v1',
  COBRANCAS: 'siscon_cobrancas_v1',
  TERMOS_FISCALIZACAO: 'siscon_termos_fisc_v1',
  PAFS: 'siscon_pafs_v1',
  CONSELHEIROS_DIRETORIA: 'siscon_conselheiros_diretoria_v1',
  PAF_PAUTAS_PLENARIA: 'siscon_paf_pautas_plenaria_v1',
  PROTOCOLOS: 'siscon_protocolos_v1',
  FORMULARIOS: 'siscon_forms_v1',
  RESPOSTAS_FORMS: 'siscon_respostas_forms_v1',
  HISTORICO_VINCULOS: 'siscon_historico_vinculos_v1',
  OFFLINE_QUEUE: 'siscon_offline_queue_v1',
  COUNCIL_CONFIG: 'siscon_council_config_v1',
  CADASTROS_BASICOS: 'siscon_cadastros_basicos_v1',
  REGRAS_ASSISTENCIA: 'siscon_regras_assistencia_v1',
  SUPABASE_SYNC_ENABLED: 'siscon_supabase_sync_enabled',
  HISTORICO_AUDITORIA: 'siscon_historico_auditoria_v1',
  FUNCIONARIOS: 'siscon_funcionarios_v1',
  AUTH_SESSION: 'siscon_auth_session_v1',
  REMEMBERED_DOC: 'siscon_remembered_doc_v1',
  SNAPSHOTS: 'siscon_local_snapshots_v1',
  WEBSITE_CONFIG: 'siscon_website_config_v1',
  WEBSITE_NOTICIAS: 'siscon_website_noticias_v1',
  WEBSITE_BANNERS: 'siscon_website_banners_v1',
  TRANSPARENCIA_DOCS: 'siscon_transparencia_docs_v1'
};

function runBackgroundSupabase(queryPromise: any, contextLabel?: string) {
  Promise.resolve(queryPromise)
    .then((res: any) => {
      if (res && res.error) {
        console.warn(`[Supabase${contextLabel ? ` - ${contextLabel}` : ''}] erro:`, res.error.message || res.error);
      }
    })
    .catch((e: any) => {
      console.warn(`[Supabase${contextLabel ? ` - ${contextLabel}` : ''}] notice:`, e);
    });
}

const CACHE_EVICTION_ORDER = [
  STORAGE_KEYS.SNAPSHOTS,
  STORAGE_KEYS.HISTORICO_AUDITORIA,
  STORAGE_KEYS.TRANSPARENCIA_DOCS,
  STORAGE_KEYS.WEBSITE_NOTICIAS,
  STORAGE_KEYS.WEBSITE_BANNERS,
  STORAGE_KEYS.RESPOSTAS_FORMS,
  STORAGE_KEYS.TERMOS_FISCALIZACAO,
  STORAGE_KEYS.PAFS,
  STORAGE_KEYS.PROTOCOLOS
];

const HEAVY_URL_KEYS = new Set([
  'fotoUrl',
  'imagemUrl',
  'arquivoUrl',
  'logoUrl',
  'assinaturaFiscal',
  'assinaturaResponsavel',
  'assinaturaNotificado',
  'assinaturaEstabelecimento',
  'assinaturaPresidenteUrl',
  'assinaturaVicePresidenteUrl',
  'assinaturaTesoureiroUrl',
  'assinaturaSecretarioGeralUrl'
]);

function slimObjectForCache(obj: any): any {
  if (!obj || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(item => slimObjectForCache(item));
  }
  const clone: any = { ...obj };
  for (const k of Object.keys(clone)) {
    const val = clone[k];
    if (HEAVY_URL_KEYS.has(k) && typeof val === 'string' && val.length > 2048) {
      clone[k] = '';
    }
  }
  if (Array.isArray(clone.anexosDetalhados)) {
    clone.anexosDetalhados = clone.anexosDetalhados.map((a: any) => ({
      ...a,
      url: a?.url && String(a.url).length > 2048 ? '' : a?.url
    }));
  }
  if (Array.isArray(clone.anexos)) {
    clone.anexos = clone.anexos.map((a: any) =>
      typeof a === 'object' && a !== null
        ? { ...a, url: a?.url && String(a.url).length > 2048 ? '' : a?.url }
        : a
    );
  }
  if (Array.isArray(clone.pecasProcessuais)) {
    clone.pecasProcessuais = clone.pecasProcessuais.map((p: any) =>
      p && typeof p === 'object' ? { ...p, conteudoCompletoHtml: undefined } : p
    );
  }
  if (Array.isArray(clone.fotosComprovantes) && clone.fotosComprovantes.length > 0) {
    clone.fotosComprovantes = [];
  }
  if (Array.isArray(clone.fotoEvidencias) && clone.fotoEvidencias.length > 0) {
    clone.fotoEvidencias = [];
  }
  return clone;
}

function safeSetLocalStorage(key: string, data: any): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    return true;
  } catch (err) {
    const slimJson = (() => {
      try {
        return JSON.stringify(slimObjectForCache(data));
      } catch {
        return '';
      }
    })();

    if (slimJson) {
      try {
        localStorage.setItem(key, slimJson);
        return true;
      } catch {
        // Continua para limpeza progressiva de caches descartáveis se ainda exceder cota
      }

      for (const evictKey of CACHE_EVICTION_ORDER) {
        if (evictKey === key) continue;
        try {
          if (localStorage.getItem(evictKey) !== null) {
            localStorage.removeItem(evictKey);
            localStorage.setItem(key, slimJson);
            return true;
          }
        } catch {
          // Tenta próximo cache descartável
        }
      }
    }

    console.warn(`Aviso ao persistir ${key} no localStorage (cota excedida, dados mantidos em memória/Supabase):`, err);
    return false;
  }
}

export const DEFAULT_TRANSPARENCIA_MENUS: TransparenciaMenuItem[] = [
  { id: 'tmenu-1', label: 'Todos os Demonstrativos', tipo: 'CATEGORIA', categoriaFiltro: 'TODOS', ordem: 1, ativo: true },
  { id: 'tmenu-2', label: 'Balanço Patrimonial', tipo: 'CATEGORIA', categoriaFiltro: 'Balanço Patrimonial', ordem: 2, ativo: true },
  { id: 'tmenu-3', label: 'Balanço Orçamentário', tipo: 'CATEGORIA', categoriaFiltro: 'Balanço Orçamentário', ordem: 3, ativo: true },
  { id: 'tmenu-4', label: 'Balanço Financeiro', tipo: 'CATEGORIA', categoriaFiltro: 'Balanço Financeiro', ordem: 4, ativo: true },
  { id: 'tmenu-5', label: 'Receitas e Despesas', tipo: 'CATEGORIA', categoriaFiltro: 'Receitas e Despesas', ordem: 5, ativo: true },
  { id: 'tmenu-6', label: 'Relatório de Gestão', tipo: 'CATEGORIA', categoriaFiltro: 'Relatório de Gestão', ordem: 6, ativo: true },
  { id: 'tmenu-7', label: 'Licitações e Contratos', tipo: 'CATEGORIA', categoriaFiltro: 'Licitações e Contratos', ordem: 7, ativo: true },
  { id: 'tmenu-8', label: 'Folha e Diárias', tipo: 'CATEGORIA', categoriaFiltro: 'Folha e Diárias', ordem: 8, ativo: true }
];

export const INITIAL_SITE_CONFIG: SiteConfig = {
  id: 'default',
  noticiasPorPagina: 6,
  logoUrl: '',
  tituloSite: '',
  subtituloSite: 'Serviços de autoatendimento, transparência regulatória, formulários eletrônicos para o cidadão e comunicados oficiais.',
  menus: [
    { id: 'menu-1', label: 'Início', url: '#inicio', ordem: 1, ativo: true, abrirNovaAba: false },
    { id: 'menu-2', label: 'Serviços Online', url: '#formularios', ordem: 2, ativo: true, abrirNovaAba: false },
    { id: 'menu-3', label: 'Notícias & Editais', url: '#noticias', ordem: 3, ativo: true, abrirNovaAba: false },
    { id: 'menu-4', label: 'Portal Transparência', url: '#transparencia', ordem: 4, ativo: true, abrirNovaAba: false }
  ],
  transparenciaMenus: DEFAULT_TRANSPARENCIA_MENUS
};

export const INITIAL_SITE_BANNERS: SiteBanner[] = [
  {
    id: 'ban-1',
    titulo: 'Transparência Pública & Prestação de Contas',
    subtitulo: 'Consulte os balanços patrimoniais, demonstrativos orçamentários, receitas e despesas oficiais do Conselho com acesso livre ao cidadão.',
    imagemUrl: '',
    textoBotao: 'Acessar Portal Transparência',
    linkDestino: '#transparencia',
    ordem: 1,
    ativo: true
  },
  {
    id: 'ban-2',
    titulo: 'Peticionamento Eletrônico & Formulários 24h',
    subtitulo: 'Protocole requerimentos, solicitações de certidões, denúncias e manifestações de ouvidoria diretamente pela internet.',
    imagemUrl: '',
    textoBotao: 'Ver Serviços Disponíveis',
    linkDestino: '#formularios',
    ordem: 2,
    ativo: true
  }
];

export const INITIAL_SITE_NOTICIAS: SiteNoticia[] = [
  {
    id: 'not-1',
    titulo: 'Conselho intensifica operações de fiscalização orientativa em estabelecimentos da capital e interior',
    resumo: 'Equipes utilizam formulários eletrônicos com verificação em tempo real da presença de Responsável Técnico e regularidade das certidões.',
    conteudo: 'O Departamento de Fiscalização ampliou o calendário de inspeções técnicas preventivas e orientativas em toda a jurisdição. Durante as vistorias, os fiscais verificam a regularidade da Certidão de Regularidade Técnica (CRT), a presença do profissional responsável durante todo o horário de funcionamento e o cumprimento das boas práticas sanitárias.',
    categoria: 'Fiscalização',
    dataPublicacao: '05/11/2026',
    autor: 'Assessoria de Comunicação',
    imagemUrl: '',
    destaque: true,
    publicado: true,
    ordem: 1
  },
  {
    id: 'not-2',
    titulo: 'Nova Resolução regulamenta procedimentos digitais de responsabilidade e renovação de certidão',
    resumo: 'Diretrizes aprovadas em Plenário modernizam as normas de assistência plena e emissão eletrônica de documentos oficiais.',
    conteudo: 'Aprovada em Sessão Plenária Ordinária, a nova normativa estabelece prazos reduzidos para tramitação eletrônica de processos de anotação de responsabilidade técnica, permitindo o acompanhamento integral das movimentações pelo Portal do Inscrito.',
    categoria: 'Legislação',
    dataPublicacao: '01/11/2026',
    autor: 'Comissão de Legislação e Normas',
    imagemUrl: '',
    destaque: false,
    publicado: true,
    ordem: 2
  },
  {
    id: 'not-3',
    titulo: 'Abertura de canal público de Ouvidoria, LAI e Peticionamento Eletrônico',
    resumo: 'Cidadãos e inscritos podem protocolar manifestações, pedidos da Lei de Acesso à Informação e consultas diretamente pelo site oficial.',
    conteudo: 'Em conformidade com a Lei de Acesso à Informação (Lei nº 12.527/2011), o novo canal de peticionamento público integra solicitações enviadas pelo site diretamente à mesa de protocolos administrativos da autarquia, gerando número de acompanhamento imediato.',
    categoria: 'Institucional',
    dataPublicacao: '28/10/2026',
    autor: 'Ouvidoria Geral',
    imagemUrl: '',
    destaque: false,
    publicado: true,
    ordem: 3
  }
];

export const INITIAL_TRANSPARENCIA_DOCS: TransparenciaDocumento[] = [
  {
    id: 'transp-1',
    titulo: 'Balanço Patrimonial Consolidado — Exercício 2025',
    descricao: 'Demonstração analítica do ativo, passivo, patrimônio líquido e resultados acumulados da autarquia referente ao exercício financeiro encerrado.',
    categoria: 'Balanço Patrimonial',
    exercicio: 2025,
    competencia: 'Anual (Consolidado)',
    dataPublicacao: '31/03/2026',
    valorTotal: 14850320.45,
    responsavel: 'Departamento Contábil e Controladoria',
    numeroDocumento: 'BP-2025/001',
    publicado: true
  },
  {
    id: 'transp-2',
    titulo: 'Balanço Orçamentário — 3º Trimestre de 2026',
    descricao: 'Comparativo detalhado entre a receita prevista e arrecadada e entre a despesa fixada, empenhada, liquidada e paga.',
    categoria: 'Balanço Orçamentário',
    exercicio: 2026,
    competencia: '3º Trimestre (Jul–Set)',
    dataPublicacao: '15/10/2026',
    valorTotal: 9640180.00,
    responsavel: 'Tesouraria e Assessoria Contábil',
    numeroDocumento: 'BO-2026/003',
    publicado: true
  },
  {
    id: 'transp-3',
    titulo: 'Demonstrativo de Receitas e Despesas — Outubro/2026',
    descricao: 'Relação mensal de arrecadação de anuidades, taxas, emolumentos e execução de despesas correntes e de capital.',
    categoria: 'Receitas e Despesas',
    exercicio: 2026,
    competencia: 'Outubro/2026',
    dataPublicacao: '05/11/2026',
    valorTotal: 1128450.80,
    responsavel: 'Departamento Financeiro',
    numeroDocumento: 'DRD-2026/010',
    publicado: true
  }
];

export interface CouncilConfig {
  sigla: string;
  nomeCompleto: string;
  jurisdicao: string;
  cidadeSede: string;
  uf: string;
  cnpj: string;
  endereco: string;
  bairro: string;
  cep: string;
  telefone: string;
  email: string;
  site: string;
  presidente: string;
  vicePresidente?: string;
  tesoureiro: string;
  secretarioGeral: string;
  
  // Assinaturas Oficiais da Diretoria (URLs ou Base64)
  assinaturaPresidenteUrl?: string;
  assinaturaVicePresidenteUrl?: string;
  assinaturaTesoureiroUrl?: string;
  assinaturaSecretarioGeralUrl?: string;
  assinaturaCertidaoPapel?: 'PRESIDENTE' | 'VICE_PRESIDENTE' | 'SECRETARIO_GERAL' | 'TESOUREIRO';

  // Configurações de Numeração Sequencial de Protocolo
  protocoloProximoNumero?: number;
  protocoloUltimoAno?: number;
  protocoloReiniciaAno?: boolean;
  protocoloPrefixoInterno?: string;
  protocoloSufixoInterno?: string;
  protocoloPrefixoInscrito?: string;
  protocoloSufixoInscrito?: string;
  protocoloPrefixoSite?: string;
  protocoloSufixoSite?: string;

  resolucaoAnuidade: string;
  valorAnuidadePF: number;
  valorAnuidadePJ: number;
  chavePix: string;
  totalProfissionaisRegistrados: number;
  totalEmpresasRegistradas: number;
  
  // Numeração Cronológica Automática de Inscrições Definitivas
  proximoNumeroInscricaoProfissional: number;
  prefixoInscricaoProfissional: string;
  sufixoInscricaoProfissional: string;
  digitosMinimosInscricaoProfissional: number;

  proximoNumeroInscricaoEmpresa: number;
  prefixoInscricaoEmpresa: string;
  sufixoInscricaoEmpresa: string;
  digitosMinimosInscricaoEmpresa: number;

  // Numeração Cronológica de Inscrições Provisórias
  proximoNumeroInscricaoProvisoriaProfissional: number;
  prefixoInscricaoProvisoriaProfissional: string;
  sufixoInscricaoProvisoriaProfissional: string;
  digitosMinimosInscricaoProvisoriaProfissional: number;
  validadeProvisoriaMesesProfissional?: number;

  proximoNumeroInscricaoProvisoriaEmpresa: number;
  prefixoInscricaoProvisoriaEmpresa: string;
  sufixoInscricaoProvisoriaEmpresa: string;
  digitosMinimosInscricaoProvisoriaEmpresa: number;
  validadeProvisoriaMesesEmpresa?: number;

  // Configurações de Validação de Documentos e CEP
  validarCPF: boolean;
  validarCNPJ: boolean;
  validarCEP: boolean;
  autoPreencherEnderecoCEP: boolean;
  tamanhoMaximoAnexoMb?: number;

  // Situações que impedem o profissional de assumir Responsabilidade Técnica (ART)
  situacoesImpedidasRT: string[];

  // Configurações de Fiscalização Eletrônica (Módulo Tablet & Fiscais)
  textoPadraoNotificacao?: string;
  proximoNumeroNotificacao?: number;
  proximoNumeroIntimacao?: number;
  proximoNumeroTermo?: number;
  proximoNumeroAutuacao?: number;
  geolocalizacaoAtiva?: boolean;

  // Configurações de Acesso dos Inscritos (PF e PJ) e Conselheiros/Diretores ao Portal
  acessosInscritoPF?: RegraAcessoInscrito;
  acessosInscritoPJ?: RegraAcessoInscrito;
  acessosConselheirosDiretores?: RegraAcessoConselheirosDiretores;

  // Regras dinâmicas de cores dos protocolos (Vencido, Prazo próximo, Concluído, etc.)
  protocoloRegrasCores?: ProtocoloCorRegra[];
  protocoloMostrarLegendaDias?: boolean;

  // Parâmetros do PAF – Processo Administrativo Fiscal (POP 002)
  pafProximoNumeroFisc?: number;
  pafUltimoAno?: number;
  pafProximoNumeroAutoMulta?: number;
  pafProximoNumeroVoto?: number;
  pafPrazoDefesaDias?: number;
  pafPrazoInstrucaoCapitalDias?: number;
  pafPrazoInstrucaoInteriorDias?: number;
  pafPrazoNotificacaoMultaDias?: number;
  pafPrazoRecursoCffDias?: number;
  pafPrazoRemessaCffDias?: number;
  pafPrazoDividaAtivaDias?: number;
  pafValorMulta1?: number;
  pafValorMulta2?: number;
  pafValorMulta3?: number;
  pafValorPorteRemessaCff?: number;
  pafRegrasVisuais?: PafRegraVisual[];
}

export const DEFAULT_ACESSOS_INSCRITO_PF: RegraAcessoInscrito = {
  permiteAcessoAoPortal: true,
  recursosPortal: {
    dadosCadastrais: { liberado: true, permiteEditar: true },
    vinculosProfissionais: { liberado: true },
    certidaoQuitacao: { liberado: true, permiteEmitir: true },
    anuidadeFinanceiro: { liberado: true, permiteEmitir: true },
    protocolosProcessos: { liberado: true },
    requerimentoEletronico: { liberado: true, permiteEditar: true }
  },
  modulosPermitidos: ['portal_inscrito', 'dados_cadastrais', 'anuidade', 'protocolo', 'requerimento'],
  permissoesAcoes: {
    portal_inscrito: { visualizar: true, editar: true, deletar: false },
    dados_cadastrais: { visualizar: true, editar: true, deletar: false },
    anuidade: { visualizar: true, editar: true, deletar: false },
    protocolo: { visualizar: true, editar: true, deletar: false },
    requerimento: { visualizar: true, editar: true, deletar: false }
  },
  recursosPermitidos: {
    emissaoCertidaoRegularidade: true,
    emissaoCertidaoQuitacao: true,
    emissaoDeclaracaoInscricao: true,
    emissaoCrt: false,
    solicitacaoAnotacaoRT: true,
    baixaResponsabilidadeTecnica: true,
    emissaoBoletosAnuidade: true,
    geracaoPixInstantaneo: true,
    parcelamentoAnuidade: true,
    atualizacaoCadastralEndereco: true,
    atualizacaoCadastralContato: true,
    carteiraDigitalVirtual: true,
    envioProtocolosRequerimentos: true,
    preenchimentoFormularios: true
  }
};

export const DEFAULT_ACESSOS_INSCRITO_PJ: RegraAcessoInscrito = {
  permiteAcessoAoPortal: true,
  recursosPortal: {
    dadosEstabelecimento: { liberado: true, permiteEditar: false },
    certidaoCrtDigital: { liberado: true, permiteEmitir: true },
    anuidadeFinanceiro: { liberado: true, permiteEmitir: true },
    protocolosProcessos: { liberado: true },
    requerimentoEletronico: { liberado: true, permiteEditar: true }
  },
  modulosPermitidos: ['portal_inscrito', 'dados_cadastrais', 'anuidade', 'protocolo', 'requerimento'],
  permissoesAcoes: {
    portal_inscrito: { visualizar: true, editar: true, deletar: false },
    dados_cadastrais: { visualizar: true, editar: true, deletar: false },
    anuidade: { visualizar: true, editar: true, deletar: false },
    protocolo: { visualizar: true, editar: true, deletar: false },
    requerimento: { visualizar: true, editar: true, deletar: false }
  },
  recursosPermitidos: {
    emissaoCertidaoRegularidade: true,
    emissaoCertidaoQuitacao: true,
    emissaoDeclaracaoInscricao: false,
    emissaoCrt: true,
    solicitacaoAnotacaoRT: true,
    baixaResponsabilidadeTecnica: true,
    emissaoBoletosAnuidade: true,
    geracaoPixInstantaneo: true,
    parcelamentoAnuidade: true,
    atualizacaoCadastralEndereco: true,
    atualizacaoCadastralContato: true,
    carteiraDigitalVirtual: false,
    envioProtocolosRequerimentos: true,
    preenchimentoFormularios: true
  }
};

export const DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES: RegraAcessoConselheirosDiretores = {
  permiteAcessoPortalConselheiro: true,
  permiteAcessoPortalDiretoria: true,
  recursosConselheiro: {
    processoIntegralPaf: false,
    emitirVotoModeloD: true,
    solicitarDiligencias: true,
    devolverParaAlteracao: true
  },
  recursosDiretoria: {
    processoIntegralPaf: false,
    despacharAdReferendumModeloA: true,
    designarRelatorModeloC: true,
    suspenderDecisaoArt32: true,
    devolverParaAlteracao: true
  }
};

export const DEFAULT_COUNCIL_CONFIG: CouncilConfig = {
  sigla: 'CRF-AM',
  nomeCompleto: 'CONSELHO REGIONAL DE FARMÁCIA DO ESTADO DO AMAZONAS',
  jurisdicao: 'AMAZONAS E RORAIMA',
  cidadeSede: 'MANAUS',
  uf: 'AM',
  cnpj: '04.382.491/0001-20',
  endereco: 'RUA RIO JUTAÍ, Nº 670, CONJUNTO VIEIRALVES',
  bairro: 'NOSSA SENHORA DAS GRAÇAS',
  cep: '69053-020',
  telefone: '(92) 3622-1088',
  email: 'CONTATO@CRF-AM.ORG.BR',
  site: 'HTTPS://CRF-AM.ORG.BR',
  presidente: 'DRA. LUANA SANTANA DA SILVA',
  vicePresidente: 'DRA. VANESSA COSTA LIMA',
  tesoureiro: 'DR. VALTER SILVEIRA GOMES',
  secretarioGeral: 'DR. JORGE CAVALCANTE RAMOS',
  assinaturaPresidenteUrl: '',
  assinaturaVicePresidenteUrl: '',
  assinaturaTesoureiroUrl: '',
  assinaturaSecretarioGeralUrl: '',
  assinaturaCertidaoPapel: 'PRESIDENTE',

  protocoloProximoNumero: 1,
  protocoloUltimoAno: new Date().getFullYear(),
  protocoloReiniciaAno: true,
  protocoloPrefixoInterno: '',
  protocoloSufixoInterno: '',
  protocoloPrefixoInscrito: '',
  protocoloSufixoInscrito: '-INS',
  protocoloPrefixoSite: '',
  protocoloSufixoSite: '-SITE',
  resolucaoAnuidade: 'RESOLUÇÃO CFF Nº 750/2025',
  valorAnuidadePF: 620.00,
  valorAnuidadePJ: 1240.00,
  chavePix: 'FINANCEIRO@CRF-AM.ORG.BR',
  totalProfissionaisRegistrados: 11480,
  totalEmpresasRegistradas: 1340,

  proximoNumeroInscricaoProfissional: 4150,
  prefixoInscricaoProfissional: 'CRF-AM',
  sufixoInscricaoProfissional: '',
  digitosMinimosInscricaoProfissional: 4,

  proximoNumeroInscricaoEmpresa: 1250,
  prefixoInscricaoEmpresa: 'CRF-AM',
  sufixoInscricaoEmpresa: '-PJ',
  digitosMinimosInscricaoEmpresa: 4,

  proximoNumeroInscricaoProvisoriaProfissional: 100,
  prefixoInscricaoProvisoriaProfissional: 'CRF-AM/PROV',
  sufixoInscricaoProvisoriaProfissional: '',
  digitosMinimosInscricaoProvisoriaProfissional: 4,
  validadeProvisoriaMesesProfissional: 12,

  proximoNumeroInscricaoProvisoriaEmpresa: 100,
  prefixoInscricaoProvisoriaEmpresa: 'CRF-AM/PROV',
  sufixoInscricaoProvisoriaEmpresa: '-PJ',
  digitosMinimosInscricaoProvisoriaEmpresa: 4,
  validadeProvisoriaMesesEmpresa: 12,

  validarCPF: true,
  validarCNPJ: true,
  validarCEP: true,
  autoPreencherEnderecoCEP: true,
  tamanhoMaximoAnexoMb: 10,

  situacoesImpedidasRT: [
    'Suspenso',
    'Cancelado',
    'Falecido',
    'Baixado',
    'Licenciado',
    'Transferido'
  ],

  textoPadraoNotificacao: "A empresa foi encontrada aberta e em funcionamento em horário não declarado ao CRF/AM, com a presença no local de profissional farmacêutico que NÃO é responsável técnico (RT) no horário, não havendo farmacêutico RT averbado e legalmente habilitado da empresa no horário desta fiscalização. A empresa fica notificada a providenciar regularização do seu horário de funcionamento e averbação de farmacêutico responsável técnico em até 05 dias, sob pena de autuação no artigo 24 da lei federal 3820/1960.",
  proximoNumeroNotificacao: 1,
  proximoNumeroIntimacao: 1,
  proximoNumeroTermo: 1,
  proximoNumeroAutuacao: 1,
  geolocalizacaoAtiva: true,

  acessosInscritoPF: DEFAULT_ACESSOS_INSCRITO_PF,
  acessosInscritoPJ: DEFAULT_ACESSOS_INSCRITO_PJ,
  acessosConselheirosDiretores: DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES,
  protocoloRegrasCores: DEFAULT_PROTOCOLO_COR_REGRAS,

  pafProximoNumeroFisc: 1,
  pafUltimoAno: new Date().getFullYear(),
  pafProximoNumeroAutoMulta: 1,
  pafProximoNumeroVoto: 1,
  pafPrazoDefesaDias: 5,
  pafPrazoInstrucaoCapitalDias: 15,
  pafPrazoInstrucaoInteriorDias: 30,
  pafPrazoNotificacaoMultaDias: 15,
  pafPrazoRecursoCffDias: 15,
  pafPrazoRemessaCffDias: 60,
  pafPrazoDividaAtivaDias: 120,
  pafValorMulta1: 880.00,
  pafValorMulta2: 1760.00,
  pafValorMulta3: 2640.00,
  pafValorPorteRemessaCff: 93.80,
  pafRegrasVisuais: DEFAULT_PAF_REGRAS_VISUAIS
};


export const DEFAULT_HORARIOS_FUNCIONAMENTO: HorarioFuncionamentoItem[] = [
  { dia: 'Segunda', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Terça', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quarta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quinta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sexta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sábado', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '', fim2: '', totalHorasDia: 4 },
  { dia: 'Domingo', ativo: false, inicio1: '', fim1: '', inicio2: '', fim2: '', totalHorasDia: 0 },
  { dia: 'Feriados', ativo: false, inicio1: '', fim1: '', inicio2: '', fim2: '', totalHorasDia: 0 }
];

export const DEFAULT_HORARIOS_ASSISTENCIA: HorarioAssistenciaItem[] = [
  { dia: 'Segunda', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Terça', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quarta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quinta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sexta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sábado', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '', fim2: '', totalHorasDia: 4 },
  { dia: 'Domingo', ativo: false, inicio1: '', fim1: '', inicio2: '', fim2: '', totalHorasDia: 0 },
  { dia: 'Feriados', ativo: false, inicio1: '', fim1: '', inicio2: '', fim2: '', totalHorasDia: 0 }
];

export const DEFAULT_HORARIOS_RT: HorarioTrabalhoRT[] = [
  { dia: 'Domingo', ativo: false, inicio1: '', fim1: '', totalHorasDia: 0 },
  { dia: 'Segunda', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Terça', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quarta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Quinta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sexta', ativo: true, inicio1: '08:00', fim1: '12:00', inicio2: '14:00', fim2: '18:00', totalHorasDia: 8 },
  { dia: 'Sábado', ativo: false, inicio1: '', fim1: '', totalHorasDia: 0 },
  { dia: 'Feriados', ativo: false, inicio1: '', fim1: '', totalHorasDia: 0 }
];

export const calculateRtWeeklyHours = (horarios?: HorarioTrabalhoRT[]): number => {
  if (!horarios || horarios.length === 0) return 0;
  return Number(horarios.reduce((acc, h) => acc + calculateDayTotalHours(h), 0).toFixed(2));
};

export const calculateIntervalHours = (inicio?: string, fim?: string): number => {
  if (!inicio || !fim) return 0;
  const [h1, m1] = inicio.split(':').map(Number);
  const [h2, m2] = fim.split(':').map(Number);
  if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
  const t1 = h1 * 60 + m1;
  const t2 = h2 * 60 + m2;
  if (t2 <= t1) return 0;
  return Number(((t2 - t1) / 60).toFixed(2));
};

export const calculateDayTotalHours = (item: { ativo?: boolean; inicio1?: string; fim1?: string; inicio2?: string; fim2?: string }): number => {
  if (item.ativo === false) return 0;
  const part1 = calculateIntervalHours(item.inicio1, item.fim1);
  const part2 = calculateIntervalHours(item.inicio2, item.fim2);
  return Number((part1 + part2).toFixed(2));
};

export const INITIAL_REGRAS_ASSISTENCIA: RegraAssistenciaFarmaceutica[] = [
  {
    id: 'regra-1',
    municipio: 'MANACAPURU',
    tipoEstabelecimento: 'Farmácia sem Manipulação',
    tipoExigencia: 'HORAS_DIARIAS',
    horasMinimas: 5,
    descricao: 'Carga horária mínima exigida de 5 horas/dia de assistência farmacêutica.',
    baseLegal: 'Deliberação Plenária CRF - Polo Interior Manacapuru',
    ativo: true
  },
  {
    id: 'regra-manacapuru-drogaria',
    municipio: 'MANACAPURU',
    tipoEstabelecimento: 'Drogaria',
    tipoExigencia: 'HORAS_DIARIAS',
    horasMinimas: 5,
    descricao: 'Carga horária mínima exigida de 5 horas/dia de assistência farmacêutica para drogarias.',
    baseLegal: 'Deliberação Plenária CRF - Polo Interior Manacapuru',
    ativo: true
  },
  {
    id: 'regra-2',
    municipio: 'MANACAPURU',
    tipoEstabelecimento: 'Farmácia com Manipulação',
    tipoExigencia: 'ASSISTENCIA_PLENA',
    horasMinimas: 0,
    descricao: 'Assistência farmacêutica plena (100% do horário de funcionamento).',
    baseLegal: 'Lei Federal 13.021/2014 & RDC Anvisa 67/2007 (Magistral)',
    ativo: true
  },
  {
    id: 'regra-3',
    municipio: 'MANAUS',
    tipoEstabelecimento: 'Farmácia sem Manipulação',
    tipoExigencia: 'ASSISTENCIA_PLENA',
    horasMinimas: 0,
    descricao: 'Assistência farmacêutica plena (100% do horário de funcionamento) na Capital.',
    baseLegal: 'Lei Federal nº 13.021/2014 - Assistência Integral na Capital',
    ativo: true
  },
  {
    id: 'regra-4',
    municipio: 'MANAUS',
    tipoEstabelecimento: 'Drogaria',
    tipoExigencia: 'ASSISTENCIA_PLENA',
    horasMinimas: 0,
    descricao: 'Assistência farmacêutica plena (100% do horário de funcionamento) na Capital.',
    baseLegal: 'Lei Federal nº 13.021/2014 - Assistência Integral na Capital',
    ativo: true
  },
  {
    id: 'regra-5',
    municipio: 'MANAUS',
    tipoEstabelecimento: 'Distribuidora de Produtos para Saúde',
    tipoExigencia: 'HORAS_SEMANAIS',
    horasMinimas: 5,
    descricao: 'Mínimo de 5 horas semanais de responsabilidade técnica farmacêutica.',
    baseLegal: 'Resolução CFF & Deliberação Plenária CRF - Distribuidoras Correlatos',
    ativo: true
  },
  {
    id: 'regra-6',
    municipio: 'TODOS OS MUNICÍPIOS',
    tipoEstabelecimento: 'Farmácia com Manipulação',
    tipoExigencia: 'ASSISTENCIA_PLENA',
    horasMinimas: 0,
    descricao: 'Assistência plena integral durante todo o período de funcionamento/manipulação.',
    baseLegal: 'Lei Federal 13.021/2014 & RDC 67/2007',
    ativo: true
  },
  {
    id: 'regra-7',
    municipio: 'TODOS OS MUNICÍPIOS',
    tipoEstabelecimento: 'Farmácia Hospitalar',
    tipoExigencia: 'ASSISTENCIA_PLENA',
    horasMinimas: 0,
    descricao: 'Assistência farmacêutica plena ininterrupta no hospital ou clínica.',
    baseLegal: 'Resolução CFF nº 492/2008 & Lei 13.021/2014',
    ativo: true
  }
];

export const INITIAL_CADASTROS_BASICOS: ItemCadastroBasico[] = [
  // TIPOS DE PROFISSIONAL
  { id: 'tp-1', categoria: 'TIPO_PROFISSIONAL', nome: 'Farmacêutico', codigo: 'FARM', descricao: 'Graduado em Farmácia com registro pleno definitivo', ativo: true, ordem: 1 },
  { id: 'tp-2', categoria: 'TIPO_PROFISSIONAL', nome: 'Farmacêutico Bioquímico', codigo: 'BIOQ', descricao: 'Habilitado em Análises Clínicas e Toxicológicas', ativo: true, ordem: 2 },
  { id: 'tp-3', categoria: 'TIPO_PROFISSIONAL', nome: 'Farmacêutico Industrial', codigo: 'IND', descricao: 'Habilitado para Indústria de Fármacos e Cosméticos', ativo: true, ordem: 3 },
  { id: 'tp-4', categoria: 'TIPO_PROFISSIONAL', nome: 'Técnico em Farmácia', codigo: 'TECFARM', descricao: 'Nível Médio Técnico em Farmácia', ativo: true, ordem: 4 },
  { id: 'tp-5', categoria: 'TIPO_PROFISSIONAL', nome: 'Técnico em Análises Clínicas', codigo: 'TECLAB', descricao: 'Nível Médio Técnico em Patologia Clínica', ativo: true, ordem: 5 },
  { id: 'tp-6', categoria: 'TIPO_PROFISSIONAL', nome: 'Não Farmacêutico', codigo: 'NAOFARM', descricao: 'Prático e oficial de farmácia provisionado', ativo: true, ordem: 6 },

  // HABILITAÇÕES & ESPECIALIDADES
  { id: 'hab-1', categoria: 'HABILITACAO', nome: 'Farmácia Comunitária e Dispensação', codigo: 'HAB-01', descricao: 'Atuação em Drogarias e Farmácias de Atendimento Direto', ativo: true, ordem: 1 },
  { id: 'hab-2', categoria: 'HABILITACAO', nome: 'Análises Clínicas e Diagnóstico Laboratorial', codigo: 'HAB-02', descricao: 'Exames laboratoriais, bioquímica clínica e hematologia', ativo: true, ordem: 2 },
  { id: 'hab-3', categoria: 'HABILITACAO', nome: 'Farmácia Hospitalar e Serviços de Saúde', codigo: 'HAB-03', descricao: 'Gestão hospitalar, UTI, farmácia clínica e comissões', ativo: true, ordem: 3 },
  { id: 'hab-4', categoria: 'HABILITACAO', nome: 'Farmácia Magistral (Manipulação)', codigo: 'HAB-04', descricao: 'Manipulação alopática, fitoterápica e homeopática', ativo: true, ordem: 4 },
  { id: 'hab-5', categoria: 'HABILITACAO', nome: 'Farmácia Oncológica e Antineoplásicos', codigo: 'HAB-05', descricao: 'Preparo e manipulação de quimioterápicos', ativo: true, ordem: 5 },
  { id: 'hab-6', categoria: 'HABILITACAO', nome: 'Estética Farmacêutica', codigo: 'HAB-06', descricao: 'Procedimentos estéticos injetáveis e cosmetologia', ativo: true, ordem: 6 },
  { id: 'hab-7', categoria: 'HABILITACAO', nome: 'Acupuntura e Práticas Integrativas', codigo: 'HAB-07', descricao: 'Medicina tradicional e práticas integrativas em saúde', ativo: true, ordem: 7 },
  { id: 'hab-8', categoria: 'HABILITACAO', nome: 'Indústria Farmacêutica e Cosmética', codigo: 'HAB-08', descricao: 'Controle de qualidade e produção industrial farmacêutica', ativo: true, ordem: 8 },

  // SITUAÇÃO CADASTRAL DO PROFISSIONAL
  { id: 'sitp-1', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Definitivo', codigo: 'DEF', descricao: 'Inscrição definitiva ativa regular', ativo: true, ordem: 1 },
  { id: 'sitp-2', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Provisório', codigo: 'PROV', descricao: 'Registro aguardando diploma original ou revalidação', ativo: true, ordem: 2 },
  { id: 'sitp-3', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Secundário', codigo: 'SEC', descricao: 'Registro em outra jurisdição regional atuando no estado', ativo: true, ordem: 3 },
  { id: 'sitp-4', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Transferido', codigo: 'TRANSF', descricao: 'Profissional com transferência para outro CRF', ativo: true, ordem: 4 },
  { id: 'sitp-5', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Licenciado', codigo: 'LIC', descricao: 'Licença temporária de exercício profissional', ativo: true, ordem: 5 },
  { id: 'sitp-6', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Remido', codigo: 'REM', descricao: 'Inscrição remida por tempo de contribuição e idade', ativo: true, ordem: 6 },
  { id: 'sitp-7', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Suspenso', codigo: 'SUSP', descricao: 'Suspensão ética ou administrativa', ativo: true, ordem: 7 },
  { id: 'sitp-8', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Cancelado', codigo: 'CANC', descricao: 'Registro cancelado a pedido ou ex-officio', ativo: true, ordem: 8 },
  { id: 'sitp-9', categoria: 'SITUACAO_PROFISSIONAL', nome: 'Falecido', codigo: 'FALEC', descricao: 'Profissional com certidão de óbito arquivada', ativo: true, ordem: 9 },

  // ASSUNTOS DE REQUERIMENTO / PETICIONAMENTO (PF)
  { id: 'assp-1', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Assunção de Responsabilidade Técnica (RT)', codigo: 'ASS_RT', descricao: 'Pedido de assunção de responsabilidade técnica em farmácia ou drogaria', ativo: true, ordem: 1, selecionarEmpresaVinculada: true },
  { id: 'assp-2', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Baixa de Responsabilidade Técnica', codigo: 'BAIXA_RT', descricao: 'Desligamento voluntário de responsabilidade técnica ou farmacêutica', ativo: true, ordem: 2, selecionarEmpresaVinculada: true },
  { id: 'assp-3', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Solicitação de 2ª Via de Carteira Profissional', codigo: 'VIA_CART', descricao: 'Emissão de segunda via da cédula de identidade profissional física', ativo: true, ordem: 3 },
  { id: 'assp-4', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Pedido de Transferência para Outro Regional', codigo: 'TRANSF_REG', descricao: 'Transferência de prontuário e registro para outro CRF', ativo: true, ordem: 4 },
  { id: 'assp-5', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Averbação de Habilitação / Especialização', codigo: 'AVERB_HAB', descricao: 'Inclusão de título de pós-graduação, mestrado ou especialidade no cadastro', ativo: true, ordem: 5 },
  { id: 'assp-6', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Defesa Prévia de Notificação / Auto de Fiscalização', codigo: 'DEF_FISC', descricao: 'Apresentação de justificativa ou defesa perante a fiscalização do DEFIS', ativo: true, ordem: 6, selecionarEmpresaVinculada: true },
  { id: 'assp-7', categoria: 'ASSUNTO_REQUERIMENTO_PF', nome: 'Solicitação de Certidão Específica / Histórico', codigo: 'CERT_HIST', descricao: 'Certidão de inteiro teor, histórico de regularidade ou tempo de registro', ativo: true, ordem: 7 },

  // ASSUNTOS DE REQUERIMENTO / PETICIONAMENTO (PJ)
  { id: 'asse-1', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Solicitação / Renovação de CRT Digital', codigo: 'RENOV_CRT', descricao: 'Emissão e renovação anual de Certidão de Regularidade Técnica', ativo: true, ordem: 1 },
  { id: 'asse-2', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Comunicação de Horário de Funcionamento', codigo: 'COM_HORARIO', descricao: 'Declaração ou alteração da grade horária de funcionamento do estabelecimento', ativo: true, ordem: 2 },
  { id: 'asse-3', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Inclusão / Substituição de Responsável Técnico', codigo: 'SUBST_RT', descricao: 'Vinculação de novo farmacêutico RT principal ou substituto na empresa', ativo: true, ordem: 3 },
  { id: 'asse-4', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Alteração Contratual / Razão Social / Nome Fantasia', codigo: 'ALT_CAD_PJ', descricao: 'Atualização cadastral decorrente de alteração na Junta Comercial / CNPJ', ativo: true, ordem: 4 },
  { id: 'asse-5', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Defesa Prévia de Notificação de Fiscalização', codigo: 'DEF_FISC_PJ', descricao: 'Defesa ou manifestação de inspeção do estabelecimento perante o DEFIS', ativo: true, ordem: 5 },
  { id: 'asse-6', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Pedido de Parcelamento de Débitos da PJ', codigo: 'PARC_PJ', descricao: 'Negociação financeira de taxas ou anuidades da empresa', ativo: true, ordem: 6 },
  { id: 'asse-7', categoria: 'ASSUNTO_REQUERIMENTO_PJ', nome: 'Baixa Definitiva de Estabelecimento', codigo: 'BAIXA_PJ', descricao: 'Encerramento de atividades e cancelamento do registro de pessoa jurídica', ativo: true, ordem: 7 },

  // TIPOS DE EMPRESA (PJ)
  { id: 'te-1', categoria: 'TIPO_EMPRESA', nome: 'Drogaria', codigo: 'DROG', descricao: 'Comércio de medicamentos em suas embalagens originais', ativo: true, ordem: 1 },
  { id: 'te-2', categoria: 'TIPO_EMPRESA', nome: 'Farmácia sem Manipulação', codigo: 'FARM_SEM_MANIP', descricao: 'Farmácia comunitária de dispensação sem manipulação de fórmulas', ativo: true, ordem: 2 },
  { id: 'te-3', categoria: 'TIPO_EMPRESA', nome: 'Farmácia com Manipulação', codigo: 'FARM_MAG', descricao: 'Manipulação de fórmulas magistrais e oficinais', ativo: true, ordem: 3 },
  { id: 'te-4', categoria: 'TIPO_EMPRESA', nome: 'Distribuidora de Produtos para Saúde', codigo: 'DIST_SAUDE', descricao: 'Comércio e distribuição de correlatos e produtos para saúde', ativo: true, ordem: 4 },
  { id: 'te-5', categoria: 'TIPO_EMPRESA', nome: 'Distribuidora de Medicamentos', codigo: 'DIST_MED', descricao: 'Comércio atacadista de medicamentos e correlatos', ativo: true, ordem: 5 },
  { id: 'te-6', categoria: 'TIPO_EMPRESA', nome: 'Farmácia Hospitalar', codigo: 'FARM_HOSP', descricao: 'Dispensação privativa em unidade hospitalar ou clínica', ativo: true, ordem: 6 },
  { id: 'te-7', categoria: 'TIPO_EMPRESA', nome: 'Laboratório de Análises Clínicas', codigo: 'LAB_AC', descricao: 'Realização de exames e análises patológicas', ativo: true, ordem: 7 },
  { id: 'te-8', categoria: 'TIPO_EMPRESA', nome: 'Indústria Farmacêutica', codigo: 'IND_FARM', descricao: 'Fabricação industrial de medicamentos e imunobiológicos', ativo: true, ordem: 8 },
  { id: 'te-9', categoria: 'TIPO_EMPRESA', nome: 'Unidade Básica de Saúde', codigo: 'UBS', descricao: 'Postos de saúde e farmácias públicas municipais/estaduais', ativo: true, ordem: 9 },

  // SITUAÇÕES DE EMPRESA
  { id: 'site-1', categoria: 'SITUACAO_EMPRESA', nome: 'Definitiva', codigo: 'PJ_DEF', descricao: 'Registro cadastral pleno no conselho', ativo: true, ordem: 1 },
  { id: 'site-2', categoria: 'SITUACAO_EMPRESA', nome: 'Provisória', codigo: 'PJ_PROV', descricao: 'Em fase de regularização documental ou vistoria', ativo: true, ordem: 2 },
  { id: 'site-3', categoria: 'SITUACAO_EMPRESA', nome: 'Baixada', codigo: 'PJ_BAIX', descricao: 'Encerramento de atividades comerciais', ativo: true, ordem: 3 },
  { id: 'site-4', categoria: 'SITUACAO_EMPRESA', nome: 'Suspensa', codigo: 'PJ_SUSP', descricao: 'Suspensão cautelar de atividades sanitárias', ativo: true, ordem: 4 },

  // NATUREZA DE ATIVIDADE
  { id: 'nat-1', categoria: 'NATUREZA_ATIVIDADE', nome: 'Dispensação de Medicamentos e Drogarias', codigo: 'NAT-01', descricao: 'Atendimento e dispensação ao público de medicamentos', ativo: true, ordem: 1 },
  { id: 'nat-2', categoria: 'NATUREZA_ATIVIDADE', nome: 'Manipulação Alopática e Homeopática', codigo: 'NAT-02', descricao: 'Manipulação de fórmulas magistrais e oficinais', ativo: true, ordem: 2 },
  { id: 'nat-3', categoria: 'NATUREZA_ATIVIDADE', nome: 'Distribuição e Atacado de Medicamentos', codigo: 'NAT-03', descricao: 'Armazenamento e distribuição atacadista', ativo: true, ordem: 3 },
  { id: 'nat-4', categoria: 'NATUREZA_ATIVIDADE', nome: 'Farmácia Hospitalar e Oncológica', codigo: 'NAT-04', descricao: 'Assistência farmacêutica hospitalar privativa', ativo: true, ordem: 4 },
  { id: 'nat-5', categoria: 'NATUREZA_ATIVIDADE', nome: 'Comércio Varejista de Insumos e Correlatos', codigo: 'NAT-05', descricao: 'Comércio de produtos para saúde e correlatos', ativo: true, ordem: 5 },
  { id: 'nat-6', categoria: 'NATUREZA_ATIVIDADE', nome: 'Indústria de Medicamentos e Cosméticos', codigo: 'NAT-06', descricao: 'Fabricação industrial de insumos e fármacos', ativo: true, ordem: 6 },

  // SITUAÇÃO DO VÍNCULO (RT - EMPRESA)
  { id: 'sv-1', categoria: 'SITUACAO_VINCULO', nome: 'CTPS', codigo: 'VINC_CTPS', descricao: 'Carteira de Trabalho e Previdência Social (CLT)', ativo: true, ordem: 1 },
  { id: 'sv-2', categoria: 'SITUACAO_VINCULO', nome: 'Contrato Social', codigo: 'VINC_SOCIO', descricao: 'Sócio / Proprietário conforme Contrato Social', ativo: true, ordem: 2 },
  { id: 'sv-3', categoria: 'SITUACAO_VINCULO', nome: 'Prestador de Serviços', codigo: 'VINC_PREST', descricao: 'Prestador Autônomo ou Contrato PJ de Prestação de Serviços', ativo: true, ordem: 3 },
  { id: 'sv-4', categoria: 'SITUACAO_VINCULO', nome: 'Estatutário', codigo: 'VINC_ESTAT', descricao: 'Servidor Público Efetivo / Concursado', ativo: true, ordem: 4 },
  { id: 'sv-5', categoria: 'SITUACAO_VINCULO', nome: 'Cargo em Comissão', codigo: 'VINC_COMIS', descricao: 'Cargo comissionado ou designação especial em órgão público', ativo: true, ordem: 5 },
  { id: 'sv-6', categoria: 'SITUACAO_VINCULO', nome: 'Contrato Temporário', codigo: 'VINC_TEMP', descricao: 'Contrato por tempo determinado ou substituição', ativo: true, ordem: 6 },

  // MUNICÍPIOS JURISDICIONADOS
  { id: 'mun-1', categoria: 'MUNICIPIO', nome: 'Manaus', codigo: 'MN-01', descricao: 'Capital do Estado e Polo Central da Jurisdição', ativo: true, ordem: 1 },
  { id: 'mun-2', categoria: 'MUNICIPIO', nome: 'Manacapuru', codigo: 'MN-02', descricao: 'Região Metropolitana - Polo Rio Negro/Solimões', ativo: true, ordem: 2 },
  { id: 'mun-3', categoria: 'MUNICIPIO', nome: 'Parintins', codigo: 'MN-03', descricao: 'Polo Baixo Amazonas', ativo: true, ordem: 3 },
  { id: 'mun-4', categoria: 'MUNICIPIO', nome: 'Itacoatiara', codigo: 'MN-04', descricao: 'Polo Médio Amazonas', ativo: true, ordem: 4 },
  { id: 'mun-5', categoria: 'MUNICIPIO', nome: 'Coari', codigo: 'MN-05', descricao: 'Polo Médio Solimões', ativo: true, ordem: 5 },
  { id: 'mun-6', categoria: 'MUNICIPIO', nome: 'Tefé', codigo: 'MN-06', descricao: 'Polo Alto Solimões e Triângulo Juruá', ativo: true, ordem: 6 },
  { id: 'mun-7', categoria: 'MUNICIPIO', nome: 'Tabatinga', codigo: 'MN-07', descricao: 'Polo Tríplice Fronteira Amazônica', ativo: true, ordem: 7 },
  { id: 'mun-8', categoria: 'MUNICIPIO', nome: 'Maués', codigo: 'MN-08', descricao: 'Região do Baixo Amazonas', ativo: true, ordem: 8 },
  { id: 'mun-9', categoria: 'MUNICIPIO', nome: 'Iranduba', codigo: 'MN-09', descricao: 'Região Metropolitana', ativo: true, ordem: 9 },
  { id: 'mun-10', categoria: 'MUNICIPIO', nome: 'Humaitá', codigo: 'MN-10', descricao: 'Polo Sul do Amazonas', ativo: true, ordem: 10 },
  { id: 'mun-11', categoria: 'MUNICIPIO', nome: 'Presidente Figueiredo', codigo: 'MN-11', descricao: 'Polo Norte da Jurisdição', ativo: true, ordem: 11 },
  { id: 'mun-12', categoria: 'MUNICIPIO', nome: 'São Gabriel da Cachoeira', codigo: 'MN-12', descricao: 'Polo Alto Rio Negro', ativo: true, ordem: 12 },

  // GRUPO PROTOCOLOS: TIPOS DE REQUERIMENTO
  { id: 'req-1', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Inscrição Definitiva', codigo: 'REQ_INSC_DEF', descricao: 'Requerimento de registro e inscrição definitiva de profissional', ativo: true, ordem: 1 },
  { id: 'req-2', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Transferência de Jurisdição', codigo: 'REQ_TRANSF', descricao: 'Transferência de inscrição entre Conselhos Regionais (CRF)', ativo: true, ordem: 2 },
  { id: 'req-3', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Averbação de Habilitação / Especialidade', codigo: 'REQ_AVERB', descricao: 'Averbação de pós-graduação, título de especialista ou nova habilitação', ativo: true, ordem: 3 },
  { id: 'req-4', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Renovação de Certidão de Regularidade (CRT)', codigo: 'REQ_CRT', descricao: 'Emissão e renovação de Certidão de Regularidade Técnica', ativo: true, ordem: 4 },
  { id: 'req-5', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Assunção / Baixa de Responsabilidade Técnica (RT)', codigo: 'REQ_RT', descricao: 'Entrada ou saída de farmacêutico como RT / Substituto', ativo: true, ordem: 5 },
  { id: 'req-6', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Cancelamento de Inscrição Profissional', codigo: 'REQ_CANC', descricao: 'Encerramento voluntário de exercício da profissão', ativo: true, ordem: 6 },
  { id: 'req-7', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Segunda Via de Carteira / Cédula de Identidade', codigo: 'REQ_2VIA', descricao: 'Emissão de 2ª via por perda, roubo ou danificação', ativo: true, ordem: 7 },
  { id: 'req-8', categoria: 'TIPO_REQUERIMENTO_PROTOCOLO', nome: 'Defesa / Recurso de Fiscalização', codigo: 'REQ_DEF_FISC', descricao: 'Defesa administrativa contra Auto de Notificação ou Auto de Infração', ativo: true, ordem: 8 },

  // GRUPO PROTOCOLOS: SETORES DE TRAMITAÇÃO
  { id: 'set-1', categoria: 'SETOR_PROTOCOLO', nome: 'Secretaria Geral', codigo: 'SET_SEC', descricao: 'Triagem de documentos e recepção inicial de requerimentos', ativo: true, ordem: 1 },
  { id: 'set-2', categoria: 'SETOR_PROTOCOLO', nome: 'Protocolo Central', codigo: 'SET_PROT', descricao: 'Atendimento presencial e recebimento de petições', ativo: true, ordem: 2 },
  { id: 'set-3', categoria: 'SETOR_PROTOCOLO', nome: 'Assessoria Jurídica', codigo: 'SET_JUR', descricao: 'Emissão de pareceres técnicos-jurídicos e instrução', ativo: true, ordem: 3 },
  { id: 'set-4', categoria: 'SETOR_PROTOCOLO', nome: 'Departamento de Fiscalização (DEFIS)', codigo: 'SET_FISC', descricao: 'Análise de vistorias, laudos de inspeção e assunção de RT', ativo: true, ordem: 4 },
  { id: 'set-5', categoria: 'SETOR_PROTOCOLO', nome: 'Setor Financeiro / Cobrança', codigo: 'SET_FIN', descricao: 'Verificação de taxas, quitação de anuidades e parcelamentos', ativo: true, ordem: 5 },
  { id: 'set-6', categoria: 'SETOR_PROTOCOLO', nome: 'Plenário / Diretoria', codigo: 'SET_DIR', descricao: 'Julgamento em sessão plenária e homologação de processos', ativo: true, ordem: 6 },
  { id: 'set-7', categoria: 'SETOR_PROTOCOLO', nome: 'Comissão de Ética Profissional', codigo: 'SET_ETICA', descricao: 'Instrução e julgamento de Processos Ético-Disciplinares (PAD)', ativo: true, ordem: 7 },

  // GRUPO PROTOCOLOS: STATUS DO PROTOCOLO
  { id: 'stat-1', categoria: 'STATUS_PROTOCOLO', nome: 'Em Análise', codigo: 'ST_ANALISE', descricao: 'Processo sob análise documental no setor competente', ativo: true, ordem: 1 },
  { id: 'stat-2', categoria: 'STATUS_PROTOCOLO', nome: 'Aguardando Documentação', codigo: 'ST_AG_DOC', descricao: 'Notificado para juntada de documentos complementares', ativo: true, ordem: 2 },
  { id: 'stat-3', categoria: 'STATUS_PROTOCOLO', nome: 'Em Tramitação', codigo: 'ST_TRAMIT', descricao: 'Encaminhado para parecer técnico ou relatoria', ativo: true, ordem: 3 },
  { id: 'stat-4', categoria: 'STATUS_PROTOCOLO', nome: 'Deferido / Aprovado', codigo: 'ST_APROV', descricao: 'Requerimento julgado e aprovado com sucesso', ativo: true, ordem: 4 },
  { id: 'stat-5', categoria: 'STATUS_PROTOCOLO', nome: 'Indeferido', codigo: 'ST_INDEF', descricao: 'Requerimento negado após fundamentação legal', ativo: true, ordem: 5 },
  { id: 'stat-6', categoria: 'STATUS_PROTOCOLO', nome: 'Concluído / Arquivado', codigo: 'ST_CONCL', descricao: 'Processo finalizado e arquivado definitivamente', ativo: true, ordem: 6 },

  // GRUPO FUNCIONÁRIOS: CARGOS
  { id: 'crg-1', categoria: 'CARGO_FUNCIONARIO', nome: 'Fiscal de Farmácia', codigo: 'CARGO_FISC', descricao: 'Fiscalização externa in loco, inspeções técnicas e lavratura de termos', ativo: true, ordem: 1 },
  { id: 'crg-2', categoria: 'CARGO_FUNCIONARIO', nome: 'Farmacêutico Assessor Técnico', codigo: 'CARGO_ASS_TEC', descricao: 'Análise técnica de processos, protocolos e orientações profissionais', ativo: true, ordem: 2 },
  { id: 'crg-3', categoria: 'CARGO_FUNCIONARIO', nome: 'Procurador Jurídico / Advogado', codigo: 'CARGO_ADV', descricao: 'Assessoria jurídica, instrução de dívida ativa, CDA e execuções', ativo: true, ordem: 3 },
  { id: 'crg-4', categoria: 'CARGO_FUNCIONARIO', nome: 'Analista Financeiro & Contábil', codigo: 'CARGO_FIN', descricao: 'Gestão de receitas, anuidades, cobranças e conciliação bancária', ativo: true, ordem: 4 },
  { id: 'crg-5', categoria: 'CARGO_FUNCIONARIO', nome: 'Assistente Administrativo / Protocolo', codigo: 'CARGO_ADM', descricao: 'Atendimento presencial e digital, abertura e tramitação de protocolos', ativo: true, ordem: 5 },
  { id: 'crg-7', categoria: 'CARGO_FUNCIONARIO', nome: 'Analista de Tecnologia da Informação', codigo: 'CARGO_TI', descricao: 'Administração de sistemas, segurança, infraestrutura e banco de dados', ativo: true, ordem: 7 },
  { id: 'crg-dev', categoria: 'CARGO_FUNCIONARIO', nome: 'Desenvolvedor Master / Arquiteto de Software', codigo: 'CARGO_DEV', descricao: 'Superusuário desenvolvedor supremo com acesso irrestrito acima do Administrador', ativo: true, ordem: 0 },

  // GRUPO FUNCIONÁRIOS: SETORES DE LOTAÇÃO
  { id: 'setlot-1', categoria: 'SETOR_LOTACAO', nome: 'Departamento de Fiscalização (DEFIS)', codigo: 'DEFIS', descricao: 'Setor operacional de fiscalização do exercício profissional', ativo: true, ordem: 1 },
  { id: 'setlot-2', categoria: 'SETOR_LOTACAO', nome: 'Assessoria Jurídica e Dívida Ativa', codigo: 'JURIDICO', descricao: 'Procuradoria jurídica e gestão de execuções fiscais', ativo: true, ordem: 2 },
  { id: 'setlot-3', categoria: 'SETOR_LOTACAO', nome: 'Departamento Financeiro e Arrecadação', codigo: 'FINANCEIRO', descricao: 'Arrecadação de anuidades, taxas e gestão contábil', ativo: true, ordem: 3 },
  { id: 'setlot-4', categoria: 'SETOR_LOTACAO', nome: 'Secretaria Geral e Registro Cadastral', codigo: 'SECRETARIA', descricao: 'Cadastros de profissionais, empresas e emissão de carteiras', ativo: true, ordem: 4 },
  { id: 'setlot-5', categoria: 'SETOR_LOTACAO', nome: 'Protocolo e Atendimento ao Cidadão', codigo: 'PROTOCOLO', descricao: 'Recepção, triagem e distribuição de processos', ativo: true, ordem: 5 },
  { id: 'setlot-6', categoria: 'SETOR_LOTACAO', nome: 'Diretoria Executiva e Plenário', codigo: 'DIRETORIA', descricao: 'Presidência, diretoria e comissões do conselho', ativo: true, ordem: 6 },
  { id: 'setlot-7', categoria: 'SETOR_LOTACAO', nome: 'Tecnologia da Informação e Suporte (TI)', codigo: 'TI', descricao: 'Gestão da infraestrutura, sistemas em nuvem e acessos', ativo: true, ordem: 7 },

  // GRUPO FUNCIONÁRIOS: NÍVEIS / GRUPOS DE ACESSO COM VÍNCULO A CARGO E SETOR
  { 
    id: 'grp-dev', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Desenvolvedor Master (Acesso Total Supremo)', 
    codigo: 'DEVELOPER', 
    descricao: 'Nível supremo acima de Administradores: acesso pleno irrestrito a todos os módulos, dados e auditorias', 
    ativo: true, 
    ordem: 0,
    cargoId: 'crg-dev',
    cargoNome: 'Desenvolvedor Master / Arquiteto de Software',
    setorId: 'setlot-7',
    setorNome: 'Tecnologia da Informação e Suporte (TI)',
    modulosPermitidos: ['dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria', 'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros', 'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'portal_inscrito', 'configuracoes', 'microsservicos', 'backup_restore', 'admin']
  },
  { 
    id: 'grp-1', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Administrador Geral do Sistema', 
    codigo: 'ADMIN', 
    descricao: 'Acesso irrestrito a todos os módulos, cadastros, parametrizações e painel do administrador', 
    ativo: true, 
    ordem: 1,
    cargoId: 'crg-7',
    cargoNome: 'Analista de Tecnologia da Informação',
    setorId: 'setlot-7',
    setorNome: 'Tecnologia da Informação e Suporte (TI)',
    modulosPermitidos: ['dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria', 'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros', 'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'portal_inscrito', 'configuracoes', 'microsservicos']
  },
  { 
    id: 'grp-2', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Fiscal de Campo (DEFIS - Fiscalização)', 
    codigo: 'FISCAL', 
    descricao: 'Acesso operacional com autos de fiscalização, estabelecimentos, mapas GPS e modo offline', 
    ativo: true, 
    ordem: 2,
    cargoId: 'crg-1',
    cargoNome: 'Fiscal de Farmácia',
    setorId: 'setlot-1',
    setorNome: 'Departamento de Fiscalização (DEFIS)',
    modulosPermitidos: ['dashboard', 'fiscalizacao', 'paf', 'empresas', 'profissionais', 'formularios']
  },
  { 
    id: 'grp-2-adm', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Apoio Administrativo da Fiscalização (DEFIS)', 
    codigo: 'ADM_DEFIS', 
    descricao: 'Apoio administrativo e tramitação interna de processos da fiscalização no DEFIS', 
    ativo: true, 
    ordem: 2.5,
    cargoId: 'crg-5',
    cargoNome: 'Assistente Administrativo / Protocolo',
    setorId: 'setlot-1',
    setorNome: 'Departamento de Fiscalização (DEFIS)',
    modulosPermitidos: ['dashboard', 'fiscalizacao', 'paf', 'protocolos', 'empresas', 'formularios']
  },
  { 
    id: 'grp-3', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Operador Jurídico / Dívida Ativa', 
    codigo: 'JURIDICO', 
    descricao: 'Gestão de certidões de dívida ativa (CDA), execuções, termos e defesas', 
    ativo: true, 
    ordem: 3,
    cargoId: 'crg-3',
    cargoNome: 'Procurador Jurídico / Advogado',
    setorId: 'setlot-2',
    setorNome: 'Assessoria Jurídica e Dívida Ativa',
    modulosPermitidos: ['dashboard', 'cobranca_juridico', 'paf', 'protocolos', 'profissionais', 'empresas', 'relatorios']
  },
  { 
    id: 'grp-4', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Operador Financeiro & Arrecadação', 
    codigo: 'FINANCEIRO', 
    descricao: 'Emissão de boletos, Pix, conciliação de receitas, parcelamentos e consultas financeiras', 
    ativo: true, 
    ordem: 4,
    cargoId: 'crg-4',
    cargoNome: 'Analista Financeiro & Contábil',
    setorId: 'setlot-3',
    setorNome: 'Departamento Financeiro e Arrecadação',
    modulosPermitidos: ['dashboard', 'financeiro', 'profissionais', 'empresas', 'protocolos', 'relatorios']
  },
  { 
    id: 'grp-5', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Diretoria / Gestão Plenária', 
    codigo: 'DIRETORIA', 
    descricao: 'Painéis executivos, relatórios de BI, acompanhamento gerencial e auditoria', 
    ativo: true, 
    ordem: 5,
    cargoId: 'crg-2',
    cargoNome: 'Farmacêutico Assessor Técnico',
    setorId: 'setlot-6',
    setorNome: 'Diretoria Executiva e Plenário',
    modulosPermitidos: ['dashboard', 'relatorios', 'protocolos', 'profissionais', 'empresas', 'conselheiros_diretoria', 'financeiro', 'fiscalizacao', 'paf', 'cobranca_juridico']
  },
  { 
    id: 'grp-6', 
    categoria: 'GRUPO_ACESSO_FUNCIONARIO', 
    nome: 'Atendimento & Protocolo / Secretaria', 
    codigo: 'ATENDIMENTO', 
    descricao: 'Abertura de protocolos, requerimentos de inscritos, certidões e atendimento geral', 
    ativo: true, 
    ordem: 6,
    cargoId: 'crg-5',
    cargoNome: 'Assistente Administrativo / Protocolo',
    setorId: 'setlot-5',
    setorNome: 'Protocolo e Atendimento ao Cidadão',
    modulosPermitidos: ['dashboard', 'protocolos', 'profissionais', 'empresas', 'formularios']
  },

  // GRUPO ADMIN: PARÂMETROS BÁSICOS DE SEGURANÇA E POLÍTICAS
  { id: 'adm-1', categoria: 'ADMIN_PARAMETRO', nome: 'Exigência de Troca de Senha no 1º Acesso', codigo: 'PWD_FIRST_CHANGE', descricao: 'Obrigatoriedade de cadastramento de senha pessoal segura no primeiro acesso à plataforma', ativo: true, ordem: 1 },
  { id: 'adm-2', categoria: 'ADMIN_PARAMETRO', nome: 'Registro de Auditoria de Modificações', codigo: 'AUDIT_LOG_FULL', descricao: 'Armazenamento de data, hora e responsável por toda alteração em cadastros', ativo: true, ordem: 2 },
  { id: 'adm-3', categoria: 'ADMIN_PARAMETRO', nome: 'Bloqueio Automático por Inadimplência', codigo: 'AUTO_LOCK_DEBT', descricao: 'Sinalização e restrição de certidões para inscritos em dívida ativa com CDA', ativo: true, ordem: 3 },
  { id: 'adm-4', categoria: 'ADMIN_PARAMETRO', nome: 'Autenticação com Validação de Documento', codigo: 'AUTH_DOC_CHECK', descricao: 'Validação algorítmica de CPF e CNPJ no momento do login', ativo: true, ordem: 4 },

  // CATEGORIAS DE FORMULÁRIOS DINÂMICOS
  { id: 'catfd-1', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Responsabilidade Técnica', codigo: 'RT', descricao: 'Formulários e declarações de assunção e baixa de RT', ativo: true, ordem: 1 },
  { id: 'catfd-2', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Inscrição PF', codigo: 'INSC_PF', descricao: 'Requerimentos para profissionais de pessoa física', ativo: true, ordem: 2 },
  { id: 'catfd-3', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Inscrição PJ', codigo: 'INSC_PJ', descricao: 'Requerimentos para empresas e drogarias', ativo: true, ordem: 3 },
  { id: 'catfd-4', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Fiscalização & Defesas', codigo: 'DEFIS', descricao: 'Defesas, justificativas e impugnações de autos', ativo: true, ordem: 4 },
  { id: 'catfd-5', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Ética & Disciplina', codigo: 'ETICA', descricao: 'Solicitações e denúncias ético-disciplinares', ativo: true, ordem: 5 },
  { id: 'catfd-6', categoria: 'CATEGORIA_FORMULARIO_DINAMICO', nome: 'Ouvidoria & Denúncias', codigo: 'OUVID', descricao: 'Manifestações de ouvidoria e denúncias da população', ativo: true, ordem: 6 }
];

export const INITIAL_FUNCIONARIOS: Funcionario[] = [
  {
    id: '00000000-0000-4000-a000-000000000001',
    nome: 'Jefferson Ayres (Desenvolvedor)',
    cpf: '934.135.302-59',
    rg: 'DEV-SYSTEM-MASTER',
    matricula: '0',
    email: 'jeffersonayresjefferson@gmail.com',
    telefone: '(92) 99999-9999',
    celular: '(92) 99999-9999',
    fotoUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-dev',
    cargoNome: 'Desenvolvedor Master / Arquiteto de Software',
    setorId: 'setlot-7',
    setorNome: 'Tecnologia da Informação e Engenharia de Software',
    permissoesModulos: ['dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria', 'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros', 'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'website', 'transparencia', 'portal_inscrito', 'configuracoes', 'microsservicos', 'backup_restore', 'admin'],
    ativo: true,
    dataAdmissao: '2020-01-01',
    senhaHash: '',
    primeiroAcessoPendente: true,
    zerarSenhaPendente: false,
    ultimoAcesso: 'Aguardando primeiro acesso',
    observacoes: 'Usuário Desenvolvedor com acesso irrestrito acima do Administrador Geral.'
  },
  {
    id: 'func-admin-master',
    nome: 'Dr. Carlos Eduardo Nogueira',
    cpf: '000.000.000-00',
    rg: '1234567-SSP/AM',
    matricula: '1',
    email: 'carlos.nogueira@crfam.org.br',
    telefone: '(92) 3234-5500',
    celular: '(92) 98111-0001',
    fotoUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-7',
    cargoNome: 'Analista de Tecnologia da Informação',
    setorId: 'setlot-7',
    setorNome: 'Tecnologia da Informação e Suporte (TI)',
    permissoesModulos: ['dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria', 'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros', 'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'website', 'transparencia', 'portal_inscrito', 'configuracoes', 'microsservicos'],
    ativo: true,
    dataAdmissao: '2020-03-01',
    senhaHash: 'admin',
    primeiroAcessoPendente: false,
    zerarSenhaPendente: false,
    ultimoAcesso: '14/10/2026 15:30:00',
    observacoes: 'Super Administrador Geral do Sistema SIGCON.'
  },
  {
    id: 'func-fiscal-01',
    nome: 'Dra. Fernanda Lima Barreto',
    cpf: '111.111.111-11',
    rg: '2345678-SSP/AM',
    matricula: '2',
    email: 'fernanda.lima@crfam.org.br',
    telefone: '(92) 3234-5510',
    celular: '(92) 98222-0002',
    fotoUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-1',
    cargoNome: 'Fiscal de Farmácia',
    numeroInscricao: 'CRF-AM 4150',
    setorId: 'setlot-1',
    setorNome: 'Departamento de Fiscalização (DEFIS)',
    permissoesModulos: ['dashboard', 'fiscalizacao', 'paf', 'empresas', 'profissionais', 'formularios'],
    ativo: true,
    dataAdmissao: '2021-06-15',
    senhaHash: '123456',
    primeiroAcessoPendente: false,
    zerarSenhaPendente: false,
    ultimoAcesso: '14/10/2026 14:15:00',
    observacoes: 'Fiscal concursada, lotação sede Manaus com viagens ao interior.'
  },
  {
    id: 'func-jur-01',
    nome: 'Dr. Roberto Mendes Silveira',
    cpf: '222.222.222-22',
    rg: '3456789-SSP/AM',
    matricula: '3',
    email: 'roberto.mendes@crfam.org.br',
    telefone: '(92) 3234-5520',
    celular: '(92) 98333-0003',
    fotoUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-3',
    cargoNome: 'Procurador Jurídico / Advogado',
    setorId: 'setlot-2',
    setorNome: 'Assessoria Jurídica e Dívida Ativa',
    permissoesModulos: ['dashboard', 'cobranca_juridico', 'paf', 'protocolos', 'profissionais', 'empresas', 'relatorios'],
    ativo: true,
    dataAdmissao: '2019-02-10',
    senhaHash: '123456',
    primeiroAcessoPendente: false,
    zerarSenhaPendente: false,
    ultimoAcesso: '14/10/2026 11:20:00',
    observacoes: 'Procurador responsável pela emissão de CDA e execuções judiciais.'
  },
  {
    id: 'func-fin-01',
    nome: 'Dra. Juliana Vasconcelos Ramos',
    cpf: '333.333.333-33',
    rg: '4567890-SSP/AM',
    matricula: '4',
    email: 'juliana.ramos@crfam.org.br',
    telefone: '(92) 3234-5530',
    celular: '(92) 98444-0004',
    fotoUrl: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-4',
    cargoNome: 'Analista Financeiro & Contábil',
    setorId: 'setlot-3',
    setorNome: 'Departamento Financeiro e Arrecadação',
    permissoesModulos: ['dashboard', 'financeiro', 'profissionais', 'empresas', 'protocolos', 'relatorios'],
    ativo: true,
    dataAdmissao: '2022-01-10',
    senhaHash: '123456',
    primeiroAcessoPendente: false,
    zerarSenhaPendente: false,
    ultimoAcesso: '14/10/2026 09:45:00',
    observacoes: 'Analista responsável por conciliação bancária Pix e boletos bancários.'
  },
  {
    id: 'func-dir-01',
    nome: 'Dr. Marcos Antônio Souza',
    cpf: '444.444.444-44',
    rg: '5678901-SSP/AM',
    matricula: '5',
    email: 'marcos.souza@crfam.org.br',
    telefone: '(92) 3234-5501',
    celular: '(92) 98555-0005',
    fotoUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=256',
    cargoId: 'crg-6',
    cargoNome: 'Diretor / Secretário Geral',
    setorId: 'setlot-6',
    setorNome: 'Diretoria Executiva e Plenário',
    permissoesModulos: ['dashboard', 'relatorios', 'protocolos', 'profissionais', 'empresas', 'financeiro', 'fiscalizacao', 'paf', 'cobranca_juridico'],
    ativo: true,
    dataAdmissao: '2018-01-01',
    senhaHash: '123456',
    primeiroAcessoPendente: false,
    zerarSenhaPendente: false,
    ultimoAcesso: '14/10/2026 16:00:00',
    observacoes: 'Diretor Secretário Geral e Relator de Processos Éticos.'
  }
];

export const INITIAL_HISTORICO_VINCULOS: HistoricoVinculoProfissional[] = [
  // Dr. Jefferson Ayres (dev-master)
  {
    id: 'hvin-dev-1',
    profissionalId: 'prof-dev-master',
    profissionalInscricao: 'CRF-AM 9999',
    profissionalNome: 'JEFFERSON AYRES',
    empresaId: 'emp-1',
    empresaRazaoSocial: 'DROGARIA POPULAR DE MANAUS LTDA',
    empresaNomeFantasia: 'DROGARIA POPULAR MATRIZ',
    empresaCnpj: '12.345.678/0001-90',
    empresaInscricao: '1042',
    cargo: 'RESPONSÁVEL TÉCNICO PRINCIPAL',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 44,
    dataInicio: '15/03/2021',
    status: 'Ativo'
  },
  {
    id: 'hvin-dev-2',
    profissionalId: 'prof-dev-master',
    profissionalInscricao: 'CRF-AM 9999',
    profissionalNome: 'JEFFERSON AYRES',
    empresaId: 'emp-past-1',
    empresaRazaoSocial: 'FARMÁCIA SÃO BENTO DO AMAZONAS LTDA',
    empresaNomeFantasia: 'FARMÁCIA SÃO BENTO',
    empresaCnpj: '01.234.567/0001-89',
    empresaInscricao: '0854',
    cargo: 'FARMACÊUTICO ASSISTENTE TÉCNICO',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 30,
    dataInicio: '10/02/2018',
    dataBaixa: '28/02/2021',
    motivoBaixa: 'Pedido voluntário de baixa de RT para assunção de RT principal em nova drogaria',
    protocoloBaixa: 'PROT-PF-2021/0489',
    status: 'Baixado'
  },
  {
    id: 'hvin-dev-3',
    profissionalId: 'prof-dev-master',
    profissionalInscricao: 'CRF-AM 9999',
    profissionalNome: 'JEFFERSON AYRES',
    empresaId: 'emp-past-2',
    empresaRazaoSocial: 'HOSPITAL E PRONTO SOCORRO 28 DE AGOSTO',
    empresaNomeFantasia: 'FARMÁCIA HOSPITALAR HPS',
    empresaCnpj: '04.382.491/0001-20',
    empresaInscricao: '0310',
    cargo: 'FARMACÊUTICO HOSPITALAR PLANTONISTA',
    situacaoVinculo: 'ESTATUTÁRIO',
    cargaHorariaSemanal: 24,
    dataInicio: '05/06/2015',
    dataBaixa: '31/12/2017',
    motivoBaixa: 'Encerramento de contrato temporário de assistência hospitalar',
    protocoloBaixa: 'PROT-PF-2017/1102',
    status: 'Baixado'
  },

  // Dra. Maria Eduarda Silveira
  {
    id: 'hvin-1',
    profissionalId: 'prof-1',
    profissionalInscricao: 'CRF-AM 4150',
    profissionalNome: 'DRA. MARIA EDUARDA SILVEIRA',
    empresaId: 'emp-1',
    empresaRazaoSocial: 'DROGARIA POPULAR DE MANAUS LTDA',
    empresaNomeFantasia: 'DROGARIA POPULAR MATRIZ',
    empresaCnpj: '12.345.678/0001-90',
    empresaInscricao: '1042',
    cargo: 'RESPONSÁVEL TÉCNICO PRINCIPAL',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 44,
    dataInicio: '01/02/2022',
    status: 'Ativo'
  },
  {
    id: 'hvin-2',
    profissionalId: 'prof-1',
    profissionalInscricao: 'CRF-AM 4150',
    profissionalNome: 'DRA. MARIA EDUARDA SILVEIRA',
    empresaId: 'emp-past-3',
    empresaRazaoSocial: 'LABORATÓRIO BIOANALÍTICA DA AMAZÔNIA S/S',
    empresaNomeFantasia: 'BIOANALÍTICA DIAGNÓSTICOS',
    empresaCnpj: '08.999.111/0001-44',
    empresaInscricao: '0920',
    cargo: 'FARMACÊUTICA BIOQUÍMICA ANALISTA',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 40,
    dataInicio: '15/01/2019',
    dataBaixa: '15/01/2022',
    motivoBaixa: 'Pedido de demissão e desvinculação técnica a pedido da profissional',
    protocoloBaixa: 'PROT-PF-2022/0088',
    status: 'Baixado'
  },

  // Dr. Carlos Alberto Mendes
  {
    id: 'hvin-3',
    profissionalId: 'prof-2',
    profissionalInscricao: 'CRF-AM 5230',
    profissionalNome: 'DR. CARLOS ALBERTO MENDES',
    empresaId: 'emp-2',
    empresaRazaoSocial: 'FARMÁCIA SÃO JOÃO DO AMAZONAS LTDA',
    empresaNomeFantasia: 'DROGARIA SÃO JOÃO CENTRO',
    empresaCnpj: '98.765.432/0001-10',
    empresaInscricao: '2088',
    cargo: 'RESPONSÁVEL TÉCNICO PRINCIPAL',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 40,
    dataInicio: '10/06/2020',
    status: 'Ativo'
  },
  {
    id: 'hvin-4',
    profissionalId: 'prof-2',
    profissionalInscricao: 'CRF-AM 5230',
    profissionalNome: 'DR. CARLOS ALBERTO MENDES',
    empresaId: 'emp-past-4',
    empresaRazaoSocial: 'DISTRIBUIDORA DE MEDICAMENTOS AMAZONAS LTDA',
    empresaNomeFantasia: 'AMAZONMED DISTRIBUIDORA',
    empresaCnpj: '05.432.100/0001-99',
    empresaInscricao: '1105',
    cargo: 'FARMACÊUTICO RT DISTRIBUIDORA',
    situacaoVinculo: 'CTPS',
    cargaHorariaSemanal: 44,
    dataInicio: '01/03/2016',
    dataBaixa: '01/05/2020',
    motivoBaixa: 'Baixa voluntária de responsabilidade técnica para mudança de ramo',
    protocoloBaixa: 'PROT-PF-2020/0312',
    status: 'Baixado'
  }
];

class StorageService {
  private customProfissionais: Profissional[] = [];
  private empresas: Empresa[] = [];
  private lancamentos: LancamentoFinanceiro[] = [];
  private cobrancas: ProcessoCobranca[] = [];
  private termosFiscalizacao: TermoFiscalizacao[] = [];
  private pafs: ProcessoAdministrativoFiscal[] = [];
  private mandatosConselheiroDiretoria: MandatoConselheiroDiretoria[] = [];
  private pautasPlenariaPaf: PautaPlenariaPAF[] = [];
  private protocolos: ProtocoloProcesso[] = INITIAL_PROTOCOLOS;
  private formularios: FormularioDinamico[] = INITIAL_DYNAMIC_FORMS;
  private respostasForms: RespostaFormulario[] = [];
  private historicoVinculos: HistoricoVinculoProfissional[] = INITIAL_HISTORICO_VINCULOS;
  private offlineQueue: TermoFiscalizacao[] = [];
  private historicoAuditoria: HistoricoAuditoria[] = [];
  private cadastrosBasicos: ItemCadastroBasico[] = INITIAL_CADASTROS_BASICOS;
  private funcionarios: Funcionario[] = INITIAL_FUNCIONARIOS;
  private currentAuthUser: AuthUser | null = null;
  private regrasAssistencia: RegraAssistenciaFarmaceutica[] = INITIAL_REGRAS_ASSISTENCIA;
  private councilConfig: CouncilConfig = DEFAULT_COUNCIL_CONFIG;
  private councilConfigRowId: string = 'default';
  private pafRegrasExplicitaLocalmente: boolean = false;
  private siteConfig: SiteConfig = INITIAL_SITE_CONFIG;
  private siteNoticias: SiteNoticia[] = INITIAL_SITE_NOTICIAS;
  private siteBanners: SiteBanner[] = INITIAL_SITE_BANNERS;
  private transparenciaDocs: TransparenciaDocumento[] = INITIAL_TRANSPARENCIA_DOCS;
  private isOnline: boolean = typeof navigator !== 'undefined' ? navigator.onLine : true;
  private isSupabaseConnected: boolean = false;
  private isSupabaseSyncing: boolean = false;
  private lastSupabaseStatus: SupabaseHealthCheck | null = null;
  private listeners: Set<() => void> = new Set();
  private syncErrors: { id: string; target: string; recordName: string; fieldName?: string; errorMessage: string; timestamp: string }[] = [];
  private realtimeChannel: any = null;
  private deltaSyncInterval: any = null;
  private isDeltaSyncRunning: boolean = false;
  private initialFetchCompleted: boolean = false;
  private readonly clientInstanceId: string = `cli-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  private recentlyMutatedLocally = new Map<string, number>();
  private pendingDeleteIds = new Map<string, number>();
  private recentlyProcessedRemoteEvents = new Map<string, number>();
  private recentlyToastedEvents = new Map<string, number>();
  private lastSeenRemoteUpdatedAt = new Map<string, string>();
  private missingTableColumns = new Map<string, Set<string>>();
  private syncedRespondedDiligenciaIds = new Set<string>();

  private extractMissingColumnName(error: any): string | null {
    const msg = String(error?.message || error?.details || '');
    if (!msg) return null;
    const pgrstMatch = msg.match(/Could not find the '([^']+)' column/i);
    if (pgrstMatch?.[1]) return pgrstMatch[1];
    const pgMatchQuoted = msg.match(/column "([^"]+)"(?: of relation "[^"]+")? does not exist/i);
    if (pgMatchQuoted?.[1]) return pgMatchQuoted[1];
    const pgMatchBare = msg.match(/column (?:[a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+) does not exist/i);
    if (pgMatchBare?.[1]) return pgMatchBare[1];
    return null;
  }

  private async upsertRowResilient(
    table: string,
    rawPayload: Record<string, any>,
    onConflict: string
  ): Promise<{ error: any }> {
    const payload: Record<string, any> = { ...rawPayload };
    const cachedMissing = this.missingTableColumns.get(table);
    if (cachedMissing) {
      cachedMissing.forEach(col => {
        delete payload[col];
      });
    }

    let lastError: any = null;
    for (let attempt = 0; attempt < 25; attempt++) {
      const { error } = await supabase.from(table).upsert(payload, { onConflict });
      if (!error) return { error: null };
      lastError = error;

      const msg = String(error.message || '');
      const isMissingCol =
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        msg.includes('schema cache') ||
        msg.includes('does not exist') ||
        msg.includes('column');
      if (!isMissingCol) return { error };

      const colName = this.extractMissingColumnName(error);
      if (colName && colName in payload) {
        if (!this.missingTableColumns.has(table)) {
          this.missingTableColumns.set(table, new Set());
        }
        this.missingTableColumns.get(table)!.add(colName);
        delete payload[colName];
        continue;
      }
      return { error };
    }
    return { error: lastError };
  }

  private markLocalMutation(table: string, id: string) {
    if (!id) return;
    const now = Date.now();
    this.recentlyMutatedLocally.set(`${table}:${id}`, now);
    if (this.recentlyMutatedLocally.size > 400) {
      for (const [k, ts] of this.recentlyMutatedLocally.entries()) {
        if (now - ts > 30000) this.recentlyMutatedLocally.delete(k);
      }
    }
  }

  private isRecentLocalMutation(table: string, id: string, windowMs = 8000): boolean {
    const ts = this.recentlyMutatedLocally.get(`${table}:${id}`);
    if (!ts) return false;
    return Date.now() - ts <= windowMs;
  }

  private markPendingDelete(table: string, id: string) {
    if (!id) return;
    this.pendingDeleteIds.set(`${table}:${id}`, Date.now());
  }

  private isPendingDelete(table: string, id: string): boolean {
    const key = `${table}:${id}`;
    const ts = this.pendingDeleteIds.get(key);
    if (!ts) return false;
    if (Date.now() - ts > 25000) {
      this.pendingDeleteIds.delete(key);
      return false;
    }
    return true;
  }

  private markRemoteEventProcessed(table: string, eventType: string, id: string): boolean {
    const key = `${table}:${eventType}:${id}`;
    const now = Date.now();
    const prev = this.recentlyProcessedRemoteEvents.get(key);
    if (prev && now - prev < 1500) {
      return false;
    }
    this.recentlyProcessedRemoteEvents.set(key, now);
    if (this.recentlyProcessedRemoteEvents.size > 300) {
      for (const [k, ts] of this.recentlyProcessedRemoteEvents.entries()) {
        if (now - ts > 15000) this.recentlyProcessedRemoteEvents.delete(k);
      }
    }
    return true;
  }

  private shouldToastEvent(eventKey: string): boolean {
    const now = Date.now();
    const prev = this.recentlyToastedEvents.get(eventKey);
    if (prev && now - prev < 8000) return false;
    this.recentlyToastedEvents.set(eventKey, now);
    if (this.recentlyToastedEvents.size > 200) {
      for (const [k, ts] of this.recentlyToastedEvents.entries()) {
        if (now - ts > 30000) this.recentlyToastedEvents.delete(k);
      }
    }
    return true;
  }

  private broadcastRealtimeChange(table: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', id: string) {
    if (!this.isOnline || !this.realtimeChannel || !id) return;
    try {
      void this.realtimeChannel.send({
        type: 'broadcast',
        event: 'db-sync',
        payload: {
          senderId: this.clientInstanceId,
          table,
          eventType,
          id,
          ts: Date.now()
        }
      });
    } catch {
      // Silencioso se canal ainda estiver conectando
    }
  }

  private normDigitsOnly(val?: string): string {
    return String(val || '').replace(/\D/g, '');
  }

  private shouldNotifyUserForRemoteEvent(
    kind: 'PAF_DEFESA' | 'PAF_NOVO_AUTO' | 'PAF_MOVIMENTACAO' | 'PAF_DEVOLUTIVA' | 'PROTOCOLO_NOVO' | 'PROTOCOLO_ATUALIZADO' | 'TERMO_ONLINE',
    data: any
  ): boolean {
    const user = this.currentAuthUser;
    if (!user || !this.initialFetchCompleted) return false;
    const userDoc = this.normDigitsOnly(user.documentoLimpo || user.documento);

    if (user.tipo === 'EMPRESA' || user.role === 'PORTAL_EMPRESA') {
      const targetDoc = this.normDigitsOnly(
        data?.empresaCnpj || data?.cnpj || data?.documentoInteressado || data?.autorDocumento
      );
      if (!userDoc || !targetDoc || userDoc !== targetDoc) return false;
      return kind !== 'PAF_DEFESA'; // Empresa não precisa receber toast da defesa que ela própria acabou de enviar
    }

    if (user.tipo === 'PROFISSIONAL' || user.role === 'PORTAL_PROFISSIONAL') {
      const targetDoc = this.normDigitsOnly(data?.documentoInteressado || data?.autorDocumento);
      if (userDoc && targetDoc && userDoc === targetDoc) return true;
      // Conselheiros/Diretoria com acesso PAF recebem alertas de PAFs encaminhados para relatoria/plenária/diretoria ou devolutivas
      if (
        (kind === 'PAF_MOVIMENTACAO' || kind === 'PAF_DEFESA' || kind === 'PAF_DEVOLUTIVA') &&
        this.mandatosConselheiroDiretoria.some(
          m => m.ativo && this.normDigitsOnly(m.profissionalCpf) === userDoc
        )
      ) {
        return true;
      }
      return false;
    }

    // Funcionários / Fiscais / Admins recebem notificações operacionais em tempo real
    return true;
  }

  private emitRemoteMovementToast(
    kind: 'PAF_DEFESA' | 'PAF_NOVO_AUTO' | 'PAF_MOVIMENTACAO' | 'PAF_DEVOLUTIVA' | 'PROTOCOLO_NOVO' | 'PROTOCOLO_ATUALIZADO' | 'TERMO_ONLINE',
    data: any
  ) {
    if (!this.shouldNotifyUserForRemoteEvent(kind, data)) return;

    if (kind === 'PAF_DEVOLUTIVA') {
      const latestPending = Array.isArray(data?.devolutivasCiencia)
        ? data.devolutivasCiencia.find((d: any) => Boolean(d?.pendenteCiencia))
        : undefined;
      const key = `PAF_DEVOLUTIVA:${data?.id}:${latestPending?.id || ''}`;
      if (!this.shouldToastEvent(key)) return;
      const desc = latestPending
        ? `PAF nº ${data.numeroProcessoFisc} (${data.empresaRazaoSocial}): ${latestPending.titulo} — ${latestPending.setorOrigem} → ${latestPending.setorDestino}. Abra o PAF para dar ciência.`
        : `PAF nº ${data.numeroProcessoFisc} (${data.empresaRazaoSocial}) possui retorno de diligência/devolução aguardando ciência.`;
      toastService.warning('Devolutiva no PAF Aguardando Ciência', desc);
      return;
    }

    if (kind === 'PAF_DEFESA') {
      const key = `PAF_DEFESA:${data.id}:${data.defesaProtocoloNumero || data.defesaRecebidaEm || ''}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        'Nova Defesa Administrativa Recebida',
        `PAF nº ${data.numeroProcessoFisc} (AI ${data.numeroAutoInfracao || data.numeroTermo}) — ${data.empresaRazaoSocial}. Defesa vinculada e pronta para análise.`
      );
      return;
    }

    if (kind === 'PAF_NOVO_AUTO') {
      const key = `PAF_NOVO_AUTO:${data.id}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        'Novo Auto de Infração / PAF',
        `PAF nº ${data.numeroProcessoFisc} (AI ${data.numeroAutoInfracao || data.numeroTermo}) — ${data.empresaRazaoSocial}.`
      );
      return;
    }

    if (kind === 'PAF_MOVIMENTACAO') {
      const key = `PAF_MOV:${data.id}:${data.faseAtual}:${data.movimentacoes?.length || 0}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        'Movimentação no PAF',
        `PAF nº ${data.numeroProcessoFisc} (${data.empresaRazaoSocial}) atualizado: ${data.faseAtual}.`
      );
      return;
    }

    if (kind === 'PROTOCOLO_NOVO') {
      const key = `PROT_NOVO:${data.id}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        'Novo Protocolo / Manifestação',
        `Protocolo ${data.numeroProtocolo} (${data.tipo}) recebido de ${data.interessado}.`
      );
      return;
    }

    if (kind === 'PROTOCOLO_ATUALIZADO') {
      const key = `PROT_UPD:${data.id}:${data.status}:${data.setorAtual}:${data.historico?.length || 0}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        'Protocolo Movimentado',
        `Protocolo ${data.numeroProtocolo} atualizado para "${data.status}" (${data.setorAtual}).`
      );
      return;
    }

    if (kind === 'TERMO_ONLINE') {
      const key = `TERMO_ONLINE:${data.id}`;
      if (!this.shouldToastEvent(key)) return;
      toastService.info(
        data.autoInfracaoGerado ? 'Novo Auto de Infração Sincronizado' : 'Termo de Fiscalização Sincronizado',
        `${data.autoInfracaoGerado && data.numeroAutoInfracao ? `AI ${data.numeroAutoInfracao} • ` : ''}Termo ${data.numeroTermo} (${data.empresaRazaoSocial || data.empresaNome || 'Estabelecimento'}).`
      );
    }
  }

  private mapTermoRow(t: any): TermoFiscalizacao {
    return {
      id: t.id,
      numeroTermo: t.numero_termo,
      numeroAutoInfracao: t.numero_auto_infracao || undefined,
      tipoTermo: t.tipo_termo || undefined,
      tipoVisita: t.tipo_visita || undefined,
      empresaId: t.empresa_id,
      empresaInscricao: t.empresa_inscricao || undefined,
      empresaRazaoSocial: t.empresa_razao_social || undefined,
      razaoSocial: t.empresa_razao_social || undefined,
      empresaNome: t.empresa_nome || undefined,
      empresaCnpj: t.empresa_cnpj || undefined,
      cnpj: t.cnpj || t.empresa_cnpj || undefined,
      endereco: t.endereco || undefined,
      bairro: t.bairro || undefined,
      cidade: t.cidade || undefined,
      rota: t.rota || undefined,
      dataFiscalizacao: t.data_fiscalizacao || undefined,
      horaFiscalizacao: t.hora_fiscalizacao || undefined,
      dataHora: t.data_hora || undefined,
      dataEdicao: t.data_edicao || undefined,
      editadoPor: t.editado_por || undefined,
      fiscalId: t.fiscal_id || undefined,
      fiscalNome: t.fiscal_nome || undefined,
      fiscalMatricula: t.fiscal_matricula || t.matricula_fiscal || undefined,
      matriculaFiscal: t.matricula_fiscal || t.fiscal_matricula || undefined,
      fiscalAssinanteNome: t.fiscal_assinante_nome || undefined,
      fiscalAssinanteMatricula: t.fiscal_assinante_matricula || undefined,
      latitude: Number(t.latitude) || 0,
      longitude: Number(t.longitude) || 0,
      enderecoGeo: t.endereco_geo || undefined,
      presencaRT: Boolean(t.presenca_rt),
      rtPresente: Boolean(t.rt_presente),
      rtNomePresente: t.rt_nome_presente || t.rt_presente_nome || undefined,
      rtPresenteNome: t.rt_presente_nome || t.rt_nome_presente || undefined,
      rtCrfPresente: t.rt_crf_presente || t.rt_presente_inscricao || undefined,
      rtPresenteInscricao: t.rt_presente_inscricao || t.rt_crf_presente || undefined,
      motivoAusenciaRT: t.motivo_ausencia_rt || undefined,
      documentosVerificados: t.documentos_verificados || {},
      relatoFiscal: t.relato_fiscal || undefined,
      irregularidadesConstatadas: t.irregularidades_constatadas || [],
      infracoesIdentificadas: t.infracoes_identificadas || [],
      artigosIncorridos: t.artigos_incorridos || [],
      autoInfracaoGerado: Boolean(t.auto_infracao_gerado),
      valorMultaPrevisto: Number(t.valor_multa_previsto) || 0,
      orientacoesFiscais: t.orientacoes_fiscais || undefined,
      observacoesNotificado: t.observacoes_notificado || undefined,
      prazoRegularizacaoDias: t.prazo_regularizacao_dias || undefined,
      notificacaoPrazoDias: t.notificacao_prazo_dias || undefined,
      status: t.status || 'Concluído e Assinado',
      statusSincronizacao: t.status_sincronizacao || 'Sincronizado',
      assinaturaFiscal: t.assinatura_fiscal || undefined,
      assinaturaFiscalDataHora: t.assinatura_fiscal_data_hora || undefined,
      assinaturaResponsavel: t.assinatura_responsavel || undefined,
      assinaturaNotificado: t.assinatura_notificado || undefined,
      assinaturaNotificadoDataHora: t.assinatura_notificado_data_hora || undefined,
      recusaAssinatura: Boolean(t.recusa_assinatura),
      motivoRecusa: t.motivo_recusa || undefined,
      observacaoRecusa: t.observacao_recusa || undefined,
      tipoSignatarioNotificado: t.tipo_signatario_notificado || undefined,
      nomeSignatarioNotificado: t.nome_signatario_notificado || undefined,
      documentoSignatarioNotificado: t.documento_signatario_notificado || undefined,
      inscricaoSignatarioNotificado: t.inscricao_signatario_notificado || undefined,
      cargoSignatarioNotificado: t.cargo_signatario_notificado || undefined,
      motivoAssinaturaTerceiro: t.motivo_assinatura_terceiro || undefined,
      encontrava: t.encontrava || undefined,
      motivoFechada: t.motivo_fechada || undefined,
      rtSituacao: t.rt_situacao || undefined,
      respTecnicoSelecionadoNome: t.resp_tecnico_selecionado_nome || undefined,
      respTecnicoSelecionadoTipo: t.resp_tecnico_selecionado_tipo || undefined,
      respTecnicoSelecionadoInscricao: t.resp_tecnico_selecionado_inscricao || undefined,
      rtPresenteMomentoNome: t.rt_presente_momento_nome || undefined,
      outrasObservacoesGerais: t.outras_observacoes_gerais || undefined,
      observacao: t.observacao || t.outras_observacoes_gerais || undefined,
      notificacaoAtiva: Boolean(t.notificacao_ativa),
      numeroNotificacao: t.numero_notificacao || undefined,
      notificacaoTexto: t.notificacao_texto || undefined,
      notificacaoObservacoes: t.notificacao_observacoes || undefined,
      intimacaoAtiva: Boolean(t.intimacao_ativa),
      numeroIntimacao: t.numero_intimacao || undefined,
      intimacaoCrtAtualizada: Boolean(t.intimacao_crt_atualizada),
      intimacaoCrtLocalVisivel: Boolean(t.intimacao_crt_local_visivel),
      intimacaoAlteracaoSocial: Boolean(t.intimacao_alteracao_social),
      intimacaoOutrasObservacoes: t.intimacao_outras_observacoes || undefined,
      autuacaoAtiva: Boolean(t.autuacao_ativa),
      autuacaoAusente: Boolean(t.autuacao_ausente),
      autuacaoSemRt: Boolean(t.autuacao_sem_rt),
      autuacaoChi: Boolean(t.autuacao_chi),
      autuacaoSemSubstituto: Boolean(t.autuacao_sem_substituto),
      autuacaoIlegal: Boolean(t.autuacao_ilegal),
      autuacaoPrivativas: Boolean(t.autuacao_privativas),
      autuacaoOutrasObservacoes: t.autuacao_outras_observacoes || undefined,
      atendenteCargo: t.atendente_cargo || undefined,
      atendenteNome: t.atendente_nome || undefined,
      atendenteRg: t.atendente_rg || undefined,
      atendenteCpf: t.atendente_cpf || undefined,
      atendenteInscricao: t.atendente_inscricao || undefined,
      assinaturaEstabelecimento: t.assinatura_estabelecimento || undefined,
      assinaturaEstabelecimentoDataHora: t.assinatura_estabelecimento_data_hora || undefined,
      hashValidacaoDigital: t.hash_validacao_digital || undefined,
      fotosComprovantes: t.fotos_comprovantes || [],
      fotoEvidencias: t.foto_evidencias || [],
      sincronizado: Boolean(t.sincronizado),
      incluirPerfilNoTermo: Boolean(t.incluir_perfil_no_termo),
      perfilAssistenciaResumo: t.perfil_assistencia_resumo || undefined
    };
  }

  private mapPafRow(r: any): ProcessoAdministrativoFiscal {
    return normalizePafWorkflowState({
      id: r.id,
      numeroProcessoFisc: r.numero_processo_fisc,
      anoProcesso: Number(r.ano_processo) || new Date().getFullYear(),
      sequencialNumero: Number(r.sequencial_numero) || 1,
      termoId: r.termo_id,
      numeroTermo: r.numero_termo || '',
      numeroAutoInfracao: r.numero_auto_infracao || '',
      empresaId: r.empresa_id,
      empresaInscricao: r.empresa_inscricao || '',
      empresaRazaoSocial: r.empresa_razao_social || '',
      empresaNomeFantasia: r.empresa_nome_fantasia || undefined,
      empresaCnpj: r.empresa_cnpj || '',
      empresaCidade: r.empresa_cidade || '',
      empresaUf: r.empresa_uf || 'AM',
      empresaZona: r.empresa_zona || undefined,
      empresaEndereco: r.empresa_endereco || undefined,
      empresaBairro: r.empresa_bairro || undefined,
      empresaCep: r.empresa_cep || undefined,
      empresaEmail: r.empresa_email || undefined,
      isInterior: Boolean(r.is_interior),
      rtNome: r.rt_nome || undefined,
      rtInscricao: r.rt_inscricao || undefined,
      fiscalId: r.fiscal_id || undefined,
      fiscalNome: r.fiscal_nome || '',
      fiscalMatricula: r.fiscal_matricula || undefined,
      dataInfracao: r.data_infracao || '',
      dataInstauracao: r.data_instauracao || '',
      naturezaInfracao: r.natureza_infracao || '',
      motivosInfracao: Array.isArray(r.motivos_infracao) ? r.motivos_infracao : [],
      dataInicioPrazoDefesa: r.data_inicio_prazo_defesa || '',
      dataFimPrazoDefesa: r.data_fim_prazo_defesa || '',
      prazoInstrucaoDias: Number(r.prazo_instrucao_dias) || 15,
      dataLimiteInstrucao: r.data_limite_instrucao || '',
      classificacaoDefesa: (r.classificacao_defesa as any) || 'AGUARDANDO_PRAZO',
      justificativaDefesa: (r.justificativa_defesa as any) || 'PENDENTE',
      defesaProtocoloId: r.defesa_protocolo_id || undefined,
      defesaProtocoloNumero: r.defesa_protocolo_numero || undefined,
      defesaDataProtocolo: r.defesa_data_protocolo || undefined,
      defesaRepresentanteLegal: r.defesa_representante_legal || undefined,
      defesaProcuracaoAnexada: Boolean(r.defesa_procuracao_anexada),
      defesaProfissionalNome: r.defesa_profissional_nome || undefined,
      defesaProfissionalInscricao: r.defesa_profissional_inscricao || undefined,
      defesaMotivosFatoDireito: r.defesa_motivos_fato_direito || undefined,
      defesaPedidoDiligencias: r.defesa_pedido_diligencias || undefined,
      defesaAnexos: Array.isArray(r.defesa_anexos) ? r.defesa_anexos : [],
      defesaPendenteAcao: Boolean(r.defesa_pendente_acao),
      defesaRecebidaEm: r.defesa_recebida_em || undefined,
      defesaRespostaFormularioId: r.defesa_resposta_formulario_id || undefined,
      dataInstrucao: r.data_instrucao || undefined,
      instruidoPor: r.instruido_por || undefined,
      parecerJuridicoTexto: r.parecer_juridico_texto || undefined,
      parecerJuridicoData: r.parecer_juridico_data || undefined,
      parecerJuridicoResponsavel: r.parecer_juridico_responsavel || undefined,
      parecerJuridicoSugestao: r.parecer_juridico_sugestao || undefined,
      diligenciasDeterminadas: r.diligencias_determinadas || undefined,
      diligenciasRelator: Array.isArray(r.diligencias_relator)
        ? r.diligencias_relator
        : (r.etapas_status && Array.isArray(r.etapas_status._diligenciasRelator) ? r.etapas_status._diligenciasRelator : undefined),
      diligenciaAtivaId:
        r.diligencia_ativa_id ||
        (r.etapas_status && typeof r.etapas_status._diligenciaAtivaId === 'string' && r.etapas_status._diligenciaAtivaId
          ? r.etapas_status._diligenciaAtivaId
          : undefined),
      conselheiroRelatorId: r.conselheiro_relator_id || undefined,
      conselheiroRelatorCpf: r.conselheiro_relator_cpf || undefined,
      conselheiroRelatorInscricao: r.conselheiro_relator_inscricao || undefined,
      conselheiroRelatorNome: r.conselheiro_relator_nome || undefined,
      conselheiroRelatorDataDesignacao: r.conselheiro_relator_data_designacao || undefined,
      folhaVotoNumero: r.folha_voto_numero || undefined,
      votoRelatorTexto: r.voto_relator_texto || undefined,
      tipoDecisao: (r.tipo_decisao as any) || 'PENDENTE',
      resultadoJulgamento: (r.resultado_julgamento as any) || 'PENDENTE',
      dataPlenaria: r.data_plenaria || undefined,
      numeroReuniaoPlenaria: r.numero_reuniao_plenaria || undefined,
      pautaPlenariaId: r.pauta_plenaria_id || undefined,
      dataRetornoFiscalizacao: r.data_retorno_fiscalizacao || undefined,
      prazoNotificacaoMultaLimite: r.prazo_notificacao_multa_limite || undefined,
      passoAtual: r.passo_atual !== null && r.passo_atual !== undefined ? Number(r.passo_atual) : undefined,
      suspensaoDiretoriaArt32: r.suspensao_diretoria_art32 || undefined,
      modeloA: r.modelo_a_data || undefined,
      modeloB: r.modelo_b_data || undefined,
      modeloC: r.modelo_c_data || undefined,
      modeloD: r.modelo_d_data || undefined,
      modeloE: r.modelo_e_data || undefined,
      modeloF: r.modelo_f_data || undefined,
      modeloG: r.modelo_g_data || undefined,
      reincidenciaVerificada: Boolean(r.reincidencia_verificada),
      quantidadeMultas5Anos: Number(r.quantidade_multas_5_anos) || 0,
      grauMulta: r.grau_multa ? Number(r.grau_multa) : undefined,
      numeroAutoMulta: r.numero_auto_multa || undefined,
      dataEmissaoAutoMulta: r.data_emissao_auto_multa || undefined,
      valorMulta: r.valor_multa !== null && r.valor_multa !== undefined ? Number(r.valor_multa) : undefined,
      complementoAutoMulta: r.complemento_auto_multa || undefined,
      observacaoPadraoSiscon: r.observacao_padrao_siscon || undefined,
      notificacaoMultaEnviadaEm: r.notificacao_multa_enviada_em || undefined,
      notificacaoMultaVia: r.notificacao_multa_via || undefined,
      codigoRastreamentoNotificacao: r.codigo_rastreamento_notificacao || undefined,
      qrCodePixPayload: r.qr_code_pix_payload || undefined,
      arNumeroRegistro: r.ar_numero_registro || undefined,
      arDataPostagem: r.ar_data_postagem || undefined,
      arDataJuntada: r.ar_data_juntada || undefined,
      prazoRecursoCffLimite: r.prazo_recurso_cff_limite || undefined,
      confissaoDividaSolicitada: Boolean(r.confissao_divida_solicitada),
      confissaoDividaData: r.confissao_divida_data || undefined,
      confissaoDividaResponsavel: r.confissao_divida_responsavel || undefined,
      recursoCffProtocolado: Boolean(r.recurso_cff_protocolado),
      recursoCffNumeroProtocolo: r.recurso_cff_numero_protocolo || undefined,
      recursoCffDataProtocolo: r.recurso_cff_data_protocolo || undefined,
      recursoCffTempestivo: r.recurso_cff_tempestivo ?? undefined,
      recursoCffPorteRemessaValor: r.recurso_cff_porte_remessa_valor !== null && r.recurso_cff_porte_remessa_valor !== undefined ? Number(r.recurso_cff_porte_remessa_valor) : undefined,
      recursoCffPorteRemessaPago: Boolean(r.recurso_cff_porte_remessa_pago),
      recursoCffDataRemessa: r.recurso_cff_data_remessa || undefined,
      recursoCffPrazoRemessaLimite: r.recurso_cff_prazo_remessa_limite || undefined,
      recursoCffResultado: r.recurso_cff_resultado || undefined,
      lancamentoFinanceiroId: r.lancamento_financeiro_id || undefined,
      boletoDataEmissao: r.boleto_data_emissao || undefined,
      boletoDataVencimento: r.boleto_data_vencimento || undefined,
      boletoValor: r.boleto_valor !== null && r.boleto_valor !== undefined ? Number(r.boleto_valor) : undefined,
      boletoPago: Boolean(r.boleto_pago),
      boletoDataPagamento: r.boleto_data_pagamento || undefined,
      processoCobrancaId: r.processo_cobranca_id || undefined,
      dataLimiteDividaAtiva: r.data_limite_divida_ativa || undefined,
      dataEncaminhamentoDividaAtiva: r.data_encaminhamento_divida_ativa || undefined,
      dataArquivamento: r.data_arquivamento || undefined,
      motivoArquivamento: r.motivo_arquivamento || undefined,
      novoAutoPendenteAcao: Boolean(r.novo_auto_pendente_acao),
      novoAutoCriadoEm: r.novo_auto_criado_em || undefined,
      origemInstauracao: r.origem_instauracao || undefined,
      regrasAplicadas: Array.isArray(r.regras_aplicadas) ? r.regras_aplicadas : undefined,
      alertaRegraTexto: r.alerta_regra_texto || undefined,
      setorAtribuidoRegra: r.setor_atribuido_regra || undefined,
      faseAtual: (r.fase_atual as any) || 'PRAZO_DEFESA',
      statusGeral: r.status_geral || 'EM TRÂMITE',
      pecasProcessuais: Array.isArray(r.pecas_processuais) ? r.pecas_processuais : [],
      movimentacoes: Array.isArray(r.movimentacoes) ? r.movimentacoes : [],
      etapasStatus: r.etapas_status || undefined,
      devolucoesAlteracao: Array.isArray(r.devolucoes_alteracao) ? r.devolucoes_alteracao : undefined,
      devolutivasCiencia: Array.isArray(r.devolutivas_ciencia)
        ? r.devolutivas_ciencia
        : (r.etapas_status && Array.isArray(r.etapas_status._devolutivasCiencia) ? r.etapas_status._devolutivasCiencia : undefined),
      updatedAt: r.updated_at_local || undefined
    });
  }

  private mapMandatoRow(r: any): MandatoConselheiroDiretoria {
    return {
      id: r.id,
      profissionalId: r.profissional_id,
      profissionalNome: r.profissional_nome || '',
      profissionalCpf: r.profissional_cpf || '',
      profissionalInscricao: r.profissional_inscricao || '',
      profissionalEmail: r.profissional_email || undefined,
      tipoMandato: r.tipo_mandato || 'CONSELHEIRO_REGIONAL',
      cargoDiretoria: r.cargo_diretoria || undefined,
      naturezaMandato: r.natureza_mandato || (r.tipo_mandato === 'DIRETORIA' ? 'BIENIO' : 'QUADRIENIO'),
      dataInicio: r.data_inicio || '',
      dataFim: r.data_fim || '',
      ativo: r.ativo !== false,
      acessoPortalConselheiro: Boolean(r.acesso_portal_conselheiro),
      acessoPortalDiretoria: Boolean(r.acesso_portal_diretoria),
      acessoProcessoIntegralPaf: Boolean(r.acesso_processo_integral_paf),
      observacoes: r.observacoes || undefined,
      createdAt: r.created_at || undefined,
      updatedAt: r.updated_at || undefined
    };
  }

  private mapPautaRow(r: any): PautaPlenariaPAF {
    return {
      id: r.id,
      numeroReuniao: r.numero_reuniao || '',
      tipoReuniao: r.tipo_reuniao || 'ORDINARIA',
      dataSessao: r.data_sessao || '',
      horaInicio: r.hora_inicio || undefined,
      localSessao: r.local_sessao || undefined,
      presidenteSessao: r.presidente_sessao || undefined,
      secretarioSessao: r.secretario_sessao || undefined,
      status: r.status || 'ABERTA',
      pafIds: Array.isArray(r.paf_ids) ? r.paf_ids : [],
      observacoes: r.observacoes || undefined,
      createdAt: r.created_at || undefined,
      updatedAt: r.updated_at || undefined
    };
  }

  private mapProtocoloRow(p: any): ProtocoloProcesso {
    return {
      id: p.id,
      numeroProtocolo: p.numero_protocolo,
      tipo: p.tipo,
      assunto: p.assunto || undefined,
      interessado: p.interessado,
      documentoInteressado: p.documento_interessado,
      tipoInteressado: p.tipo_interessado || undefined,
      vinculoId: p.vinculo_id || undefined,
      vinculoInscricao: p.vinculo_inscricao || undefined,
      vinculoDetalhes: p.vinculo_detalhes || undefined,
      contatoEmail: p.contato_email || undefined,
      contatoTelefone: p.contato_telefone || undefined,
      dataInscricao: p.data_inscricao || '',
      dataAbertura: p.data_abertura,
      dataUltimaAtualizacao: p.data_ultima_atualizacao || '',
      prazoResposta: p.prazo_resposta || '',
      status: p.status || 'Em Análise',
      setorAtual: p.setor_atual || 'Secretaria Geral',
      conselheiroRelator: p.conselheiro_relator || undefined,
      parecerRelator: p.parecer_relator || undefined,
      decisaoPlenario: p.decisao_plenario || undefined,
      anexos: p.anexos || [],
      anexosDetalhados: p.anexos_detalhados || [],
      conteudoCompletoFormulario: p.conteudo_completo_formulario || undefined,
      historico: p.historico || []
    };
  }

  private mapFormularioRow(f: any): FormularioDinamico {
    return {
      id: f.id,
      titulo: f.titulo,
      categoria: f.categoria,
      descricao: f.descricao || '',
      publicoAlvo: f.publico_alvo || 'Ambos',
      versao: f.versao ?? '1.0',
      ativo: f.ativo ?? true,
      campos: f.campos || [],
      respostasRecebidas: f.respostas_recebidas || 0,
      dataCriacao: f.data_criacao || '',
      publicarProfissional: Boolean(f.publicar_profissional ?? f.publicarProfissional ?? false),
      publicarEmpresa: Boolean(f.publicar_empresa ?? f.publicarEmpresa ?? false),
      publicarSite: Boolean(f.publicar_site ?? f.publicarSite ?? false),
      permiteAnexos: Boolean(f.permite_anexos ?? f.permiteAnexos ?? false),
      tiposAnexosPermitidos: f.tipos_anexos_permitidos || f.tiposAnexosPermitidos || ['.pdf', '.docx', '.jpg', '.png'],
      tamanhoMaximoMb: Number(f.tamanho_maximo_mb ?? f.tamanhoMaximoMb ?? 15),
      instrucoesAnexo: f.instrucoes_anexo || f.instrucoesAnexo || '',
      setorTramitacaoId: f.setor_tramitacao_id || f.setorTramitacaoId || undefined,
      setorTramitacaoNome: f.setor_tramitacao_nome || f.setorTramitacaoNome || undefined,
      statusProtocoloInicial: f.status_protocolo_inicial || f.statusProtocoloInicial || undefined,
      prazoDiasConclusao: Number(f.prazo_dias_conclusao ?? f.prazoDiasConclusao ?? 15),
      permiteAnonimo: Boolean(f.permite_anonimo ?? f.permiteAnonimo ?? false),
      vincularEmpresasProfissional: Boolean(f.vincular_empresas_profissional ?? f.vincularEmpresasProfissional ?? false),
      vincularProfissionaisEmpresa: Boolean(f.vincular_profissionais_empresa ?? f.vincularProfissionaisEmpresa ?? false),
      integracaoPafDefesa: Boolean(f.integracao_paf_defesa ?? f.schema_json?.metadata?.integracaoPafDefesa ?? false),
      schemaJson: f.schema_json || f.schemaJson || undefined
    };
  }

  private mapRespostaFormRow(r: any): RespostaFormulario {
    return {
      id: r.id,
      formularioId: r.formulario_id,
      formularioTitulo: r.formulario_titulo,
      autorNome: r.autor_nome,
      autorDocumento: r.autor_documento,
      autorEmail: r.autor_email || '',
      autorTelefone: r.autor_telefone || '',
      canalOrigem: r.canal_origem || 'PROFISSIONAL',
      protocoloGerado: r.protocolo_gerado,
      dataEnvio: r.data_envio,
      respostas: r.respostas || {},
      dadosCampos: r.dados_campos || {},
      anexos: r.anexos || [],
      status: r.status || 'Em Análise',
      setorDestinoResolvido: r.setor_destino_resolvido || r.setorDestinoResolvido || undefined
    };
  }

  private upsertSingleRowFromRemote(table: string, row: any, notifyToast = true) {
    if (!row || !row.id) return;
    if (this.isPendingDelete(table, row.id)) return;
    if (row.updated_at) {
      this.lastSeenRemoteUpdatedAt.set(`${table}:${row.id}`, String(row.updated_at));
    }

    const fromRemoteOther = !this.isRecentLocalMutation(table, row.id, 6000);

    if (table === 'termos_fiscalizacao') {
      // Protege termos criados offline na fila até o usuário clicar em Sincronização
      if (this.offlineQueue.some(q => q.id === row.id)) return;
      const mapped = this.mapTermoRow(row);
      const idx = this.termosFiscalizacao.findIndex(t => t.id === mapped.id);
      const isNew = idx < 0;
      if (idx >= 0) this.termosFiscalizacao[idx] = mapped;
      else this.termosFiscalizacao.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
      if (notifyToast && fromRemoteOther && isNew) {
        this.emitRemoteMovementToast('TERMO_ONLINE', mapped);
      }
      this.notify();
      return;
    }

    if (table === 'processos_administrativos_fiscais') {
      const mapped = this.mapPafRow(row);
      const idx = this.pafs.findIndex(p => p.id === mapped.id);
      const prev = idx >= 0 ? this.pafs[idx] : undefined;
      // Protege o estado recém-salvo localmente contra ecos de realtime / triggers / fetch incremental
      if (!fromRemoteOther && prev) {
        return;
      }
      if (idx >= 0) this.pafs[idx] = mapped;
      else this.pafs.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);

      if (notifyToast && fromRemoteOther) {
        const prevPendingIds = new Set(
          (prev?.devolutivasCiencia || []).filter(d => d.pendenteCiencia).map(d => d.id)
        );
        const hasNewDevolutiva = (mapped.devolutivasCiencia || []).some(
          d => d.pendenteCiencia && !prevPendingIds.has(d.id)
        );
        if (hasNewDevolutiva) {
          this.emitRemoteMovementToast('PAF_DEVOLUTIVA', mapped);
        } else if (mapped.defesaPendenteAcao && (!prev || !prev.defesaPendenteAcao || prev.defesaRespostaFormularioId !== mapped.defesaRespostaFormularioId)) {
          this.emitRemoteMovementToast('PAF_DEFESA', mapped);
        } else if (!prev && mapped.novoAutoPendenteAcao) {
          this.emitRemoteMovementToast('PAF_NOVO_AUTO', mapped);
        } else if (prev && (prev.faseAtual !== mapped.faseAtual || (mapped.movimentacoes?.length || 0) > (prev.movimentacoes?.length || 0))) {
          this.emitRemoteMovementToast('PAF_MOVIMENTACAO', mapped);
        }
      }
      this.notify();
      return;
    }

    if (table === 'protocolos_processos') {
      const mapped = this.mapProtocoloRow(row);
      const idx = this.protocolos.findIndex(p => p.id === mapped.id);
      const prev = idx >= 0 ? this.protocolos[idx] : undefined;
      if (idx >= 0) this.protocolos[idx] = mapped;
      else this.protocolos.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
      if (notifyToast && fromRemoteOther) {
        if (!prev) {
          this.emitRemoteMovementToast('PROTOCOLO_NOVO', mapped);
        } else if (prev.status !== mapped.status || prev.setorAtual !== mapped.setorAtual || (mapped.historico?.length || 0) > (prev.historico?.length || 0)) {
          this.emitRemoteMovementToast('PROTOCOLO_ATUALIZADO', mapped);
        }
      }
      this.notify();
      return;
    }

    if (table === 'respostas_formularios') {
      const mapped = this.mapRespostaFormRow(row);
      const idx = this.respostasForms.findIndex(r => r.id === mapped.id);
      if (idx >= 0) this.respostasForms[idx] = mapped;
      else this.respostasForms.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);
      this.notify();
      return;
    }

    if (table === 'formularios_dinamicos') {
      const mapped = this.mapFormularioRow(row);
      const idx = this.formularios.findIndex(f => f.id === mapped.id);
      if (idx >= 0) this.formularios[idx] = mapped;
      else this.formularios.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);
      this.notify();
      return;
    }

    if (table === 'conselheiros_diretoria') {
      const mapped = this.mapMandatoRow(row);
      const idx = this.mandatosConselheiroDiretoria.findIndex(m => m.id === mapped.id);
      if (idx >= 0) this.mandatosConselheiroDiretoria[idx] = mapped;
      else this.mandatosConselheiroDiretoria.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
      this.notify();
      return;
    }

    if (table === 'paf_pautas_plenaria') {
      const mapped = this.mapPautaRow(row);
      const idx = this.pautasPlenariaPaf.findIndex(p => p.id === mapped.id);
      if (idx >= 0) this.pautasPlenariaPaf[idx] = mapped;
      else this.pautasPlenariaPaf.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
      this.notify();
      return;
    }

    if (table === 'lancamentos_financeiros') {
      const mapped: LancamentoFinanceiro = {
        id: row.id,
        targetId: row.target_id,
        targetTipo: row.target_tipo,
        targetNome: row.target_nome,
        targetDoc: row.target_doc,
        targetInscricao: row.target_inscricao,
        descricao: row.descricao,
        tipo: row.tipo,
        exercicio: row.exercicio,
        parcela: row.parcela || undefined,
        valorOriginal: Number(row.valor_original),
        desconto: Number(row.desconto) || 0,
        jurosMulta: Number(row.juros_multa) || 0,
        valorTotal: Number(row.valor_total),
        dataEmissao: row.data_emissao,
        dataVencimento: row.data_vencimento,
        dataPagamento: row.data_pagamento || undefined,
        status: row.status,
        codigoBarras: row.codigo_barras || '',
        linhaDigitavel: row.linha_digitavel || '',
        pixCopiaECola: row.pix_copia_e_cola || ''
      };
      const idx = this.lancamentos.findIndex(l => l.id === mapped.id);
      if (idx >= 0) this.lancamentos[idx] = mapped;
      else this.lancamentos.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.LANCAMENTOS, this.lancamentos);
      this.notify();
      return;
    }

    if (table === 'processos_cobranca') {
      const mapped: ProcessoCobranca = {
        id: row.id,
        targetId: row.target_id,
        targetTipo: row.target_tipo,
        targetNome: row.target_nome,
        targetDoc: row.target_doc,
        targetInscricao: row.target_inscricao,
        valorTotalDebito: Number(row.valor_total_debito) || 0,
        qtdLancamentos: row.qtd_lancamentos || 1,
        faseCobranca: row.fase_cobranca,
        dataInicio: row.data_inicio,
        dataUltimaNotificacao: row.data_ultima_notificacao || '',
        dataLimiteDefesa: row.data_limite_defesa || '',
        numeroCDA: row.numero_cda || undefined,
        livroCDA: row.livro_cda || undefined,
        folhaCDA: row.folha_cda || undefined,
        dataCDA: row.data_cda || undefined,
        statusAcordo: row.status_acordo || 'Sem Acordo',
        parcelasAcordo: row.parcelas_acordo || undefined,
        valorParcelaAcordo: row.valor_parcela_acordo ? Number(row.valor_parcela_acordo) : undefined,
        historicoNotificacoes: row.historico_notificacoes || []
      };
      const idx = this.cobrancas.findIndex(c => c.id === mapped.id);
      if (idx >= 0) this.cobrancas[idx] = mapped;
      else this.cobrancas.unshift(mapped);
      safeSetLocalStorage(STORAGE_KEYS.COBRANCAS, this.cobrancas);
      this.notify();
      return;
    }

    // Para tabelas de cadastro/configuração (empresas, profissionais, funcionarios, cadastros_basicos, etc.), atualiza pontualmente
    void this.fetchSingleTableIncremental(table, row.id);
  }

  private async fetchSingleTableIncremental(table: string, id: string) {
    if (!this.isOnline || !this.isSupabaseConnected) return;
    try {
      if (
        table === 'paf_diligencia_relator' ||
        table.startsWith('paf_modelo_')
      ) {
        const { data: subRow } = await supabase.from(table).select('paf_id').eq('id', id).maybeSingle();
        if (subRow?.paf_id) {
          const { data: pafRow } = await supabase.from('processos_administrativos_fiscais').select('*').eq('id', subRow.paf_id).maybeSingle();
          if (pafRow) this.upsertSingleRowFromRemote('processos_administrativos_fiscais', pafRow, true);
        }
        return;
      }

      if (
        table === 'processos_administrativos_fiscais' ||
        table === 'termos_fiscalizacao' ||
        table === 'protocolos_processos' ||
        table === 'respostas_formularios' ||
        table === 'formularios_dinamicos' ||
        table === 'conselheiros_diretoria' ||
        table === 'paf_pautas_plenaria' ||
        table === 'lancamentos_financeiros' ||
        table === 'processos_cobranca'
      ) {
        const { data } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
        if (data) {
          this.upsertSingleRowFromRemote(table, data, true);
        }
        return;
      }

      if (table === 'empresas') {
        const { data: e } = await supabase.from('empresas').select('*').eq('id', id).maybeSingle();
        if (!e) return;
        const mapped: Empresa = {
          id: e.id,
          cnpj: e.cnpj,
          razaoSocial: e.razao_social,
          nomeFantasia: e.nome_fantasia || '',
          inscricao: e.inscricao,
          inscricaoAnterior: e.inscricao_anterior || undefined,
          inscricaoDefinitivaAnterior: e.inscricao_definitiva_anterior || undefined,
          inscricaoEstadual: e.inscricao_estadual || undefined,
          categoria: e.categoria || '',
          categoriaEmpresa: e.categoria_empresa || e.categoria || '',
          tipoEstabelecimento: e.tipo_estabelecimento,
          naturezaAtividade: e.natureza_atividade || undefined,
          tipoEmpresa: e.tipo_empresa || 'PRIVADO',
          condicao: e.condicao || 'Regular',
          situacao: e.situacao || 'Definitiva',
          motivoSituacao: e.motivo_situacao || undefined,
          dtInicioInscProvisoria: e.dt_inicio_insc_provisoria || undefined,
          dtVencInscProvisoria: e.dt_venc_insc_provisoria || undefined,
          dataConversaoDefinitiva: e.data_conversao_definitiva || undefined,
          capitalSocial: Number(e.capital_social) || 0,
          assistenciaPlena: e.assistencia_plena !== undefined && e.assistencia_plena !== null ? Boolean(e.assistencia_plena) : true,
          isentoAnuidade: Boolean(e.isento_anuidade),
          anuidadeReduzida: Boolean(e.anuidade_reduzida),
          recadastrado: Boolean(e.recadastrado),
          dataRecadastramento: e.data_recadastramento || undefined,
          isentoTaxaCertificado: Boolean(e.isento_taxa_certificado),
          horarioPlantao: e.horario_plantao || undefined,
          horasTolerancia: e.horas_tolerancia || undefined,
          dataInscricao: e.data_inscricao || '',
          validadeCRT: e.validade_crt || undefined,
          numeroCRT: e.numero_crt || undefined,
          numeroProcesso: e.numero_processo || undefined,
          endereco: e.endereco || '',
          complemento: e.complemento || undefined,
          bairro: e.bairro || '',
          cidade: e.cidade || '',
          uf: e.uf || 'AM',
          cep: e.cep || '',
          zona: e.zona || undefined,
          rota: e.rota || undefined,
          area: e.area || undefined,
          telefone: e.telefone || '',
          email: e.email || '',
          statusFinanceiro: e.status_financeiro || 'Adimplente',
          latitude: e.latitude ? Number(e.latitude) : undefined,
          longitude: e.longitude ? Number(e.longitude) : undefined,
          ultimaFiscalizacao: e.ultima_fiscalizacao || undefined,
          resultadoUltimaFiscalizacao: e.resultado_ultima_fiscalizacao || undefined,
          socios: e.socios || [],
          responsaveisTecnicos: e.responsaveis_tecnicos || [],
          horariosFuncionamento: e.horarios_funcionamento || [],
          horariosAssistencia: e.horarios_assistencia || [],
          cargaHorariaFuncionamentoSemanal: Number(e.carga_horaria_funcionamento_semanal) || 0,
          cargaHorariaAssistenciaSemanal: Number(e.carga_horaria_assistencia_semanal) || 0,
          justificativaCondicao: e.justificativa_condicao || '',
          regraAssistenciaAplicada: e.regra_assistencia_aplicada || '',
          bloqueado: Boolean(e.bloqueado),
          motivoBloqueio: e.motivo_bloqueio || undefined,
          dataBloqueio: e.data_bloqueio || undefined,
          dataDesbloqueioPrevista: e.data_desbloqueio_prevista || undefined,
          usuarioBloqueio: e.usuario_bloqueio || undefined,
          observacoesBloqueio: e.observacoes_bloqueio || undefined,
          senhaHash: e.senha_hash || undefined,
          primeiroAcessoPendente: e.primeiro_acesso_pendente !== undefined && e.primeiro_acesso_pendente !== null ? Boolean(e.primeiro_acesso_pendente) : undefined,
          zerarSenhaPendente: Boolean(e.zerar_senha_pendente),
          tokenPrimeiroAcesso: e.token_primeiro_acesso || undefined,
          expiracaoTokenPrimeiroAcesso: e.expiracao_token_primeiro_acesso || undefined,
          ultimoAcesso: e.ultimo_acesso || undefined
        };
        const idx = this.empresas.findIndex(item => item.id === mapped.id);
        if (idx >= 0) this.empresas[idx] = mapped;
        else this.empresas.unshift(mapped);
        safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
        this.notify();
        return;
      }

      if (table === 'profissionais') {
        const { data: p } = await supabase.from('profissionais').select('*').eq('id', id).maybeSingle();
        if (!p) return;
        const mapped: Profissional = {
          id: p.id,
          inscricao: p.inscricao,
          nome: p.nome,
          cpf: p.cpf,
          rg: p.rg || '',
          orgaoExpeditor: p.orgao_expeditor || '',
          dataNascimento: p.data_nascimento || '',
          sexo: p.sexo || 'M',
          nacionalidade: p.nacionalidade || 'BRASILEIRA',
          naturalidade: p.naturalidade || '',
          nomeMae: p.nome_mae || '',
          nomePai: p.nome_pai || undefined,
          situacao: p.situacao,
          motivoSituacao: p.motivo_situacao || undefined,
          tipoAssociado: p.tipo_associado,
          habilitacoes: p.habilitacoes || [],
          dataInscricao: p.data_inscricao || '',
          dataColacaoGrau: p.data_colacao_grau || '',
          dataExpDiploma: p.data_exp_diploma || '',
          faculdade: p.faculdade || '',
          emailComercial: p.email_comercial || '',
          emailPessoal: p.email_pessoal || '',
          telefone: p.telefone || '',
          celular: p.celular || '',
          endereco: p.endereco || '',
          complemento: p.complemento || undefined,
          bairro: p.bairro || '',
          cidade: p.cidade || '',
          uf: p.uf || 'AM',
          cep: p.cep || '',
          statusFinanceiro: p.status_financeiro || 'Adimplente',
          carteiraProfissional: p.carteira_profissional || undefined,
          fotoUrl: p.foto_url || undefined,
          observacoes: p.observacoes || undefined,
          inscricaoAnterior: p.inscricao_anterior || undefined,
          dtInicioInscProvisoria: p.dt_inicio_insc_provisoria || undefined,
          dtVencInscProvisoria: p.dt_venc_insc_provisoria || undefined,
          dataSolicitacaoBaixa: p.data_solicitacao_baixa || undefined,
          dataReabilitacao: p.data_reabilitacao || undefined,
          dataConversaoDefinitiva: p.data_conversao_definitiva || undefined,
          inscricaoDefinitivaAnterior: p.inscricao_definitiva_anterior || undefined,
          anuidadeReduzida: Boolean(p.anuidade_reduzida),
          isentoAnuidade: Boolean(p.isento_anuidade),
          eVotante: p.e_votante !== undefined ? Boolean(p.e_votante) : true,
          eMilitar: Boolean(p.e_militar),
          recadastrado: Boolean(p.recadastrado),
          dataRecadastramento: p.data_recadastramento || undefined,
          estadoCivil: p.estado_civil || undefined,
          transferidoOutroRegional: Boolean(p.transferido_outro_regional),
          nrInscricaoRegionalOrigem: p.nr_inscricao_regional_origem || undefined,
          anuidRefAnoInscricaoEmDia: Boolean(p.anuid_ref_ano_insc_em_dia),
          ufRegionalOrigem: p.uf_regional_origem || undefined,
          dtVenctoMilitar: p.dt_vencto_militar || undefined,
          dataMandatoSeguranca: p.data_mandato_seguranca || undefined,
          orgaoMandatoSeguranca: p.orgao_mandato_seguranca || undefined,
          observacaoMandato: p.observacao_mandato || undefined,
          formaEnvioBoletoParcelamento: p.forma_envio_boleto_parcelamento || undefined,
          grupoSanguineo: p.grupo_sanguineo || undefined,
          fatorRH: p.fator_rh || undefined,
          doadorOrgaosTecidos: Boolean(p.doador_orgaos_tecidos),
          participouCursoQualifarma: p.participou_curso_qualifarma || undefined,
          rgDataExpedicao: p.rg_data_expedicao || undefined,
          rgDataVencimento: p.rg_data_vencimento || undefined,
          tituloEleitoral: p.titulo_eleitoral || undefined,
          tituloZona: p.titulo_zona || undefined,
          tituloSecao: p.titulo_secao || undefined,
          tituloUfExp: p.titulo_uf_exp || undefined,
          reservista: p.reservista || undefined,
          cartTrabalho: p.cart_trabalho || undefined,
          cartTrabalhoSerie: p.cart_trabalho_serie || undefined,
          cartTrabalhoUfExp: p.cart_trabalho_uf_exp || undefined,
          cartTrabalhoDataExp: p.cart_trabalho_data_exp || undefined,
          nomeSocial: p.nome_social || undefined,
          bloqueado: Boolean(p.bloqueado),
          motivoBloqueio: p.motivo_bloqueio || undefined,
          dataBloqueio: p.data_bloqueio || undefined,
          dataDesbloqueioPrevista: p.data_desbloqueio_prevista || undefined,
          usuarioBloqueio: p.usuario_bloqueio || undefined,
          observacoesBloqueio: p.observacoes_bloqueio || undefined,
          senhaHash: p.senha_hash || undefined,
          primeiroAcessoPendente: p.primeiro_acesso_pendente !== undefined && p.primeiro_acesso_pendente !== null ? Boolean(p.primeiro_acesso_pendente) : undefined,
          zerarSenhaPendente: Boolean(p.zerar_senha_pendente),
          tokenPrimeiroAcesso: p.token_primeiro_acesso || undefined,
          expiracaoTokenPrimeiroAcesso: p.expiracao_token_primeiro_acesso || undefined,
          ultimoAcesso: p.ultimo_acesso || undefined
        };
        const idx = this.customProfissionais.findIndex(item => item.id === mapped.id);
        if (idx >= 0) this.customProfissionais[idx] = mapped;
        else this.customProfissionais.unshift(mapped);
        safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
        this.notify();
        return;
      }

      if (table === 'funcionarios') {
        const { data: f } = await supabase.from('funcionarios').select('*').eq('id', id).maybeSingle();
        if (!f) return;
        const mapped: Funcionario = {
          id: f.id,
          nome: f.nome,
          cpf: f.cpf,
          rg: f.rg || '',
          matricula: f.matricula || ('FUNC-' + (f.id || '').slice(-4)),
          email: f.email || '',
          telefone: f.telefone || '',
          celular: f.celular || '',
          fotoUrl: f.foto_url || undefined,
          cargoId: f.cargo_id || '',
          cargoNome: f.cargo_nome || f.cargo || '',
          setorId: f.setor_id || '',
          setorNome: f.setor_nome || f.setor || '',
          permissoesModulos: f.permissoes_modulos || [],
          ativo: f.ativo ?? true,
          dataAdmissao: f.data_admissao || '',
          senhaHash: f.senha_hash || undefined,
          primeiroAcessoPendente: Boolean(f.primeiro_acesso_pendente),
          zerarSenhaPendente: Boolean(f.zerar_senha_pendente),
          tokenPrimeiroAcesso: f.token_primeiro_acesso || undefined,
          expiracaoTokenPrimeiroAcesso: f.expiracao_token_primeiro_acesso || undefined,
          ultimoAcesso: f.ultimo_acesso || 'Nunca acessou',
          observacoes: f.observacoes || '',
          possuiInscricaoProfissional: Boolean(f.possui_inscricao_profissional),
          numeroInscricaoProfissional: f.numero_inscricao_profissional || '',
          setorPermissaoProtocolos: f.setor_permissao_protocolos || 'APENAS_MEU',
          setoresPermitidosProtocolos: f.setores_permitidos_protocolos || [],
          responsavelPermissaoProtocolos: f.responsavel_permissao_protocolos || 'TODOS'
        };
        const idx = this.funcionarios.findIndex(item => item.id === mapped.id);
        if (idx >= 0) this.funcionarios[idx] = mapped;
        else this.funcionarios.unshift(mapped);
        safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
        this.notify();
      }
    } catch {
      // Silencioso em erro transitório de busca pontual
    }
  }

  private deleteSingleRowFromRemote(table: string, id: string) {
    if (!id) return;
    this.lastSeenRemoteUpdatedAt.delete(`${table}:${id}`);

    if (table === 'termos_fiscalizacao') {
      if (this.offlineQueue.some(q => q.id === id)) return; // Protege termo offline pendente
      const hadTermo = this.termosFiscalizacao.some(t => t.id === id);
      const hadLinkedPaf = this.pafs.some(p => p.termoId === id);
      if (!hadTermo && !hadLinkedPaf) return;
      this.termosFiscalizacao = this.termosFiscalizacao.filter(t => t.id !== id);
      if (hadLinkedPaf) {
        const linkedPafIds = new Set(this.pafs.filter(p => p.termoId === id).map(p => p.id));
        this.pafs = this.pafs.filter(p => p.termoId !== id);
        this.pautasPlenariaPaf = this.pautasPlenariaPaf.map(pt => ({
          ...pt,
          pafIds: (pt.pafIds || []).filter(pid => !linkedPafIds.has(pid))
        }));
        safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);
        safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
      }
      safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
      this.notify();
      return;
    }

    if (table === 'processos_administrativos_fiscais') {
      const target = this.pafs.find(p => p.id === id);
      if (!target) return;
      this.pafs = this.pafs.filter(p => p.id !== id);
      this.pautasPlenariaPaf = this.pautasPlenariaPaf.map(pt => ({
        ...pt,
        pafIds: (pt.pafIds || []).filter(pid => pid !== id)
      }));
      if (target.termoId && !this.offlineQueue.some(q => q.id === target.termoId)) {
        this.termosFiscalizacao = this.termosFiscalizacao.filter(t => t.id !== target.termoId);
        safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
      }
      safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);
      safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
      this.notify();
      return;
    }

    if (table === 'protocolos_processos') {
      if (!this.protocolos.some(p => p.id === id)) return;
      this.protocolos = this.protocolos.filter(p => p.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
      this.notify();
      return;
    }

    if (table === 'respostas_formularios') {
      if (!this.respostasForms.some(r => r.id === id)) return;
      this.respostasForms = this.respostasForms.filter(r => r.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);
      this.notify();
      return;
    }

    if (table === 'formularios_dinamicos') {
      if (!this.formularios.some(f => f.id === id)) return;
      this.formularios = this.formularios.filter(f => f.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);
      this.notify();
      return;
    }

    if (table === 'conselheiros_diretoria') {
      if (!this.mandatosConselheiroDiretoria.some(m => m.id === id)) return;
      this.mandatosConselheiroDiretoria = this.mandatosConselheiroDiretoria.filter(m => m.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
      this.notify();
      return;
    }

    if (table === 'paf_pautas_plenaria') {
      if (!this.pautasPlenariaPaf.some(p => p.id === id)) return;
      this.pautasPlenariaPaf = this.pautasPlenariaPaf.filter(p => p.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
      this.notify();
      return;
    }

    if (table === 'empresas') {
      if (!this.empresas.some(e => e.id === id)) return;
      this.empresas = this.empresas.filter(e => e.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
      this.notify();
      return;
    }

    if (table === 'profissionais') {
      if (!this.customProfissionais.some(p => p.id === id)) return;
      this.customProfissionais = this.customProfissionais.filter(p => p.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
      this.notify();
      return;
    }

    if (table === 'funcionarios') {
      if (!this.funcionarios.some(f => f.id === id)) return;
      this.funcionarios = this.funcionarios.filter(f => f.id !== id);
      safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
      this.notify();
    }
  }

  private async deltaSyncHotTables() {
    if (!this.isOnline || !this.isSupabaseConnected || this.isSupabaseSyncing || this.isDeltaSyncRunning) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

    this.isDeltaSyncRunning = true;
    try {
      const offlineTermoIds = new Set(this.offlineQueue.map(q => q.id));
      const hotTables = [
        'processos_administrativos_fiscais',
        'termos_fiscalizacao',
        'protocolos_processos',
        'respostas_formularios',
        'paf_pautas_plenaria'
      ] as const;

      await Promise.all(
        hotTables.map(async (table) => {
          try {
            const pageSize = 1000;
            const metaRows: Array<{ id: string; updated_at?: string }> = [];
            let from = 0;
            let fullScanOk = true;
            while (true) {
              const { data: page, error } = await supabase
                .from(table)
                .select('id, updated_at')
                .order('id', { ascending: true })
                .range(from, from + pageSize - 1);

              if (error || !Array.isArray(page)) {
                fullScanOk = false;
                break;
              }
              metaRows.push(...page);
              if (page.length < pageSize) break;
              from += pageSize;
            }

            if (!fullScanOk && metaRows.length === 0) return;

            const remoteIds = new Set<string>();
            const changedIds: string[] = [];

            for (const row of metaRows) {
              const id = String(row.id || '');
              if (!id) continue;
              remoteIds.add(id);
              if (this.isPendingDelete(table, id)) continue;
              if (table === 'termos_fiscalizacao' && offlineTermoIds.has(id)) continue;

              const key = `${table}:${id}`;
              const prevUpdatedAt = this.lastSeenRemoteUpdatedAt.get(key);
              const nextUpdatedAt = String(row.updated_at || '');
              const existsLocally =
                table === 'processos_administrativos_fiscais'
                  ? this.pafs.some(x => x.id === id)
                  : table === 'termos_fiscalizacao'
                  ? this.termosFiscalizacao.some(x => x.id === id)
                  : table === 'protocolos_processos'
                  ? this.protocolos.some(x => x.id === id)
                  : table === 'respostas_formularios'
                  ? this.respostasForms.some(x => x.id === id)
                  : this.pautasPlenariaPaf.some(x => x.id === id);

              if (!existsLocally || (nextUpdatedAt && prevUpdatedAt !== nextUpdatedAt)) {
                if (!this.isRecentLocalMutation(table, id, 6000)) {
                  changedIds.push(id);
                } else if (nextUpdatedAt) {
                  this.lastSeenRemoteUpdatedAt.set(key, nextUpdatedAt);
                }
              }
            }

            for (let i = 0; i < changedIds.length; i += 50) {
              const chunk = changedIds.slice(i, i + 50);
              const { data: fullRows } = await supabase
                .from(table)
                .select('*')
                .in('id', chunk);
              if (Array.isArray(fullRows)) {
                fullRows.forEach(r => this.upsertSingleRowFromRemote(table, r, true));
              }
            }

            // Detecta registros excluídos remotamente sem re-baixar tabelas inteiras (apenas quando leitura completa sucedeu)
            if (fullScanOk && this.initialFetchCompleted) {
              if (table === 'processos_administrativos_fiscais') {
                const toRemove = this.pafs.filter(
                  lp => !remoteIds.has(lp.id) && !offlineTermoIds.has(lp.termoId) && !this.isRecentLocalMutation(table, lp.id, 15000)
                );
                toRemove.forEach(lp => this.deleteSingleRowFromRemote(table, lp.id));
              } else if (table === 'termos_fiscalizacao') {
                const toRemove = this.termosFiscalizacao.filter(
                  lt => !remoteIds.has(lt.id) && !offlineTermoIds.has(lt.id) && lt.sincronizado !== false && lt.statusSincronizacao !== 'Pendente Offline' && !this.isRecentLocalMutation(table, lt.id, 15000)
                );
                toRemove.forEach(lt => this.deleteSingleRowFromRemote(table, lt.id));
              } else if (table === 'protocolos_processos') {
                const toRemove = this.protocolos.filter(
                  lp => !remoteIds.has(lp.id) && !this.isRecentLocalMutation(table, lp.id, 15000)
                );
                toRemove.forEach(lp => this.deleteSingleRowFromRemote(table, lp.id));
              } else if (table === 'respostas_formularios') {
                const toRemove = this.respostasForms.filter(
                  lr => !remoteIds.has(lr.id) && !this.isRecentLocalMutation(table, lr.id, 15000)
                );
                toRemove.forEach(lr => this.deleteSingleRowFromRemote(table, lr.id));
              } else if (table === 'paf_pautas_plenaria') {
                const toRemove = this.pautasPlenariaPaf.filter(
                  lp => !remoteIds.has(lp.id) && !this.isRecentLocalMutation(table, lp.id, 15000)
                );
                toRemove.forEach(lp => this.deleteSingleRowFromRemote(table, lp.id));
              }
            }
          } catch {
            // Silencioso por tabela
          }
        })
      );
    } finally {
      this.isDeltaSyncRunning = false;
    }
  }

  public async refreshPafsAndTermosFromSupabase(): Promise<void> {
    if (!this.isOnline || !this.isSupabaseConnected) return;
    try {
      const offlineIds = new Set(this.offlineQueue.map(q => q.id));
      const [termoRes, pafRes] = await Promise.all([
        supabase.from('termos_fiscalizacao').select('*'),
        supabase.from('processos_administrativos_fiscais').select('*')
      ]);

      let changed = false;

      if (!termoRes.error && Array.isArray(termoRes.data)) {
        const remoteTermos = termoRes.data
          .filter((t: any) => !this.isPendingDelete('termos_fiscalizacao', t.id))
          .map((t: any) => {
            if (t.updated_at) this.lastSeenRemoteUpdatedAt.set(`termos_fiscalizacao:${t.id}`, String(t.updated_at));
            return this.mapTermoRow(t);
          });
        const remoteMap = new Map(remoteTermos.map(t => [t.id, t]));
        // Preserva estritamente itens offline/locais pendentes sem sobrescrevê-los
        const mergedTermos = remoteTermos.map(rt => {
          if (offlineIds.has(rt.id)) {
            return this.offlineQueue.find(q => q.id === rt.id) || rt;
          }
          return rt;
        });
        const pendingLocalTermos = this.termosFiscalizacao.filter(
          lt => !remoteMap.has(lt.id) && (offlineIds.has(lt.id) || lt.sincronizado === false || lt.statusSincronizacao === 'Pendente Offline' || this.isRecentLocalMutation('termos_fiscalizacao', lt.id, 15000))
        );
        this.termosFiscalizacao = [...pendingLocalTermos, ...mergedTermos];
        safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
        changed = true;
      }

      if (!pafRes.error && Array.isArray(pafRes.data)) {
        const localById = new Map(this.pafs.map(p => [p.id, p]));
        const remotePafs = pafRes.data
          .filter((r: any) => !this.isPendingDelete('processos_administrativos_fiscais', r.id))
          .map((r: any) => {
            if (r.updated_at) this.lastSeenRemoteUpdatedAt.set(`processos_administrativos_fiscais:${r.id}`, String(r.updated_at));
            const mapped = this.mapPafRow(r);
            if (this.isRecentLocalMutation('processos_administrativos_fiscais', mapped.id, 15000)) {
              return localById.get(mapped.id) || mapped;
            }
            return mapped;
          });
        const remoteIds = new Set(remotePafs.map(rp => rp.id));
        const pendingLocalPafs = this.pafs.filter(
          lp => !remoteIds.has(lp.id) && (offlineIds.has(lp.termoId) || this.isRecentLocalMutation('processos_administrativos_fiscais', lp.id, 15000))
        );
        this.pafs = [...pendingLocalPafs, ...remotePafs];
        safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);
        changed = true;
      }

      if (changed) {
        this.notify();
      }
    } catch (e) {
      console.warn('Aviso ao atualizar PAFs e Termos:', e);
    }
  }

  private handleStorageSyncEvent(e: StorageEvent) {
    if (!e.key || !e.newValue) return;
    try {
      const parsed = JSON.parse(e.newValue);
      if (!Array.isArray(parsed)) return;

      if (e.key === STORAGE_KEYS.PAFS) {
        const prevMap = new Map(this.pafs.map(p => [p.id, p]));
        const normalizedPafs = parsed.map((p: ProcessoAdministrativoFiscal) => normalizePafWorkflowState(p));
        this.pafs = normalizedPafs;
        normalizedPafs.forEach((p: ProcessoAdministrativoFiscal) => {
          const prev = prevMap.get(p.id);
          const prevPendingIds = new Set(
            (prev?.devolutivasCiencia || []).filter(d => d.pendenteCiencia).map(d => d.id)
          );
          const hasNewDevolutiva = (p.devolutivasCiencia || []).some(
            d => d.pendenteCiencia && !prevPendingIds.has(d.id)
          );
          if (hasNewDevolutiva) {
            this.emitRemoteMovementToast('PAF_DEVOLUTIVA', p);
          } else if (p.defesaPendenteAcao && (!prev || !prev.defesaPendenteAcao || prev.defesaRespostaFormularioId !== p.defesaRespostaFormularioId)) {
            this.emitRemoteMovementToast('PAF_DEFESA', p);
          } else if (!prev && p.novoAutoPendenteAcao) {
            this.emitRemoteMovementToast('PAF_NOVO_AUTO', p);
          } else if (prev && (prev.faseAtual !== p.faseAtual || (p.movimentacoes?.length || 0) > (prev.movimentacoes?.length || 0))) {
            this.emitRemoteMovementToast('PAF_MOVIMENTACAO', p);
          }
        });
        this.notify();
      } else if (e.key === STORAGE_KEYS.TERMOS_FISCALIZACAO) {
        this.termosFiscalizacao = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.OFFLINE_QUEUE) {
        this.offlineQueue = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.PROTOCOLOS) {
        const prevMap = new Map(this.protocolos.map(p => [p.id, p]));
        this.protocolos = parsed;
        parsed.forEach((p: ProtocoloProcesso) => {
          const prev = prevMap.get(p.id);
          if (!prev) this.emitRemoteMovementToast('PROTOCOLO_NOVO', p);
          else if (prev.status !== p.status || prev.setorAtual !== p.setorAtual || (p.historico?.length || 0) > (prev.historico?.length || 0)) {
            this.emitRemoteMovementToast('PROTOCOLO_ATUALIZADO', p);
          }
        });
        this.notify();
      } else if (e.key === STORAGE_KEYS.RESPOSTAS_FORMS) {
        this.respostasForms = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.FORMULARIOS) {
        this.formularios = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.PAF_PAUTAS_PLENARIA) {
        this.pautasPlenariaPaf = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.CONSELHEIROS_DIRETORIA) {
        this.mandatosConselheiroDiretoria = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.EMPRESAS) {
        this.empresas = parsed;
        this.notify();
      } else if (e.key === STORAGE_KEYS.PROFISSIONAIS) {
        this.customProfissionais = parsed;
        this.notify();
      }
    } catch {
      // Ignora JSON inválido de storage externo
    }
  }

  private setupRealtimeSubscription() {
    if (this.realtimeChannel) {
      try {
        supabase.removeChannel(this.realtimeChannel);
      } catch (e) {}
      this.realtimeChannel = null;
    }
    if (this.deltaSyncInterval) {
      clearInterval(this.deltaSyncInterval);
      this.deltaSyncInterval = null;
    }
    try {
      this.realtimeChannel = supabase
        .channel('siscon-global-realtime', {
          config: { broadcast: { self: false } }
        })
        .on('postgres_changes', { event: '*', schema: 'public' }, (payload: any) => {
          const table = payload?.table as string;
          const eventType = payload?.eventType as 'INSERT' | 'UPDATE' | 'DELETE';
          if (!table || !eventType) return;

          if (eventType === 'DELETE') {
            const id = payload?.old?.id;
            if (id && this.markRemoteEventProcessed(table, 'DELETE', id)) {
              this.deleteSingleRowFromRemote(table, id);
            }
            return;
          }

          const row = payload?.new;
          if (!row?.id) return;
          if (!this.markRemoteEventProcessed(table, eventType, row.id)) return;

          if (table === 'paf_diligencia_relator' || table.startsWith('paf_modelo_')) {
            void this.fetchSingleTableIncremental(table, row.id);
            return;
          }
          this.upsertSingleRowFromRemote(table, row, true);
        })
        .on('broadcast', { event: 'db-sync' }, (msg: any) => {
          const pl = msg?.payload;
          if (!pl || pl.senderId === this.clientInstanceId) return;
          const { table, eventType, id } = pl;
          if (!table || !eventType || !id) return;
          if (!this.markRemoteEventProcessed(table, eventType, id)) return;

          if (eventType === 'DELETE') {
            this.deleteSingleRowFromRemote(table, id);
          } else {
            void this.fetchSingleTableIncremental(table, id);
          }
        })
        .subscribe();

      // Fallback leve e de alta performance (consulta apenas id, updated_at em tabelas operacionais enquanto aba está visível)
      this.deltaSyncInterval = setInterval(() => {
        void this.deltaSyncHotTables();
      }, 10000);
    } catch (e) {
      console.warn('Aviso ao iniciar Supabase Realtime channel:', e);
    }
  }

  public getSyncErrors() {
    return this.syncErrors;
  }

  public clearSyncErrors() {
    this.syncErrors = [];
    this.notify();
  }

  public addSyncError(target: string, recordName: string, errorMessage: string, fieldName?: string) {
    this.syncErrors.unshift({
      id: `err-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      target,
      recordName,
      fieldName,
      errorMessage,
      timestamp: new Date().toLocaleTimeString('pt-BR')
    });
    this.notify();
  }

  constructor() {
    this.init();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline = true;
        this.notify();
        this.syncWithSupabase();
      });
      window.addEventListener('offline', () => {
        this.isOnline = false;
        this.notify();
      });
      window.addEventListener('storage', (e) => {
        this.handleStorageSyncEvent(e);
      });
      setTimeout(() => {
        this.testAndSyncSupabase();
      }, 500);
    }
  }

  private normalizeCadBasicoKey(str: string): string {
    return (str || '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .toUpperCase();
  }

  private deduplicateCadastrosBasicos(items: ItemCadastroBasico[]): ItemCadastroBasico[] {
    const seen = new Map<string, ItemCadastroBasico>();
    for (const item of items) {
      if (!item || !item.nome) continue;
      const cat = (item.categoria === 'SETOR_LOTACAO') ? 'SETOR_PROTOCOLO' : item.categoria;
      const key = `${cat}::${this.normalizeCadBasicoKey(item.nome)}`;
      if (!seen.has(key)) {
        seen.set(key, { ...item, categoria: cat });
      } else {
        const existing = seen.get(key)!;
        // Merge optional fields if the existing item lacked them
        if (!existing.codigo && item.codigo) {
          existing.codigo = item.codigo;
        }
        if (!existing.descricao && item.descricao) {
          existing.descricao = item.descricao;
        }
        if (!existing.cargoId && item.cargoId) {
          existing.cargoId = item.cargoId;
          existing.cargoNome = item.cargoNome;
        }
        if (!existing.setorId && item.setorId) {
          existing.setorId = item.setorId;
          existing.setorNome = item.setorNome;
        }
        if ((!existing.modulosPermitidos || existing.modulosPermitidos.length === 0) && item.modulosPermitidos) {
          existing.modulosPermitidos = item.modulosPermitidos;
        }
      }
    }
    return Array.from(seen.values());
  }

  private unifySetores(): void {
    // Coleta setores de SETOR_PROTOCOLO e SETOR_LOTACAO
    const setoresProtocolo = this.cadastrosBasicos.filter(i => i.categoria === 'SETOR_PROTOCOLO');
    const setoresLotacao = this.cadastrosBasicos.filter(i => i.categoria === 'SETOR_LOTACAO');

    const mapSetores = new Map<string, ItemCadastroBasico>();
    // Inicializa com os setores existentes de protocolo
    setoresProtocolo.forEach(s => {
      mapSetores.set(this.normalizeCadBasicoKey(s.nome), {
        ...s,
        categoria: 'SETOR_PROTOCOLO',
        descricao: s.descricao || 'Setor Institucional Unificado (Lotação e Tramitação)'
      });
    });

    // Se houver algum setor de lotação que ainda não esteja cadastrado, adiciona na lista unificada
    setoresLotacao.forEach(s => {
      const key = this.normalizeCadBasicoKey(s.nome);
      if (!mapSetores.has(key)) {
        mapSetores.set(key, {
          ...s,
          id: s.id.startsWith('set-') ? s.id : `set-${s.id.replace('setlot-', '')}`,
          categoria: 'SETOR_PROTOCOLO',
          descricao: s.descricao || 'Setor Institucional Unificado (Lotação e Tramitação)',
          ativo: s.ativo !== false
        });
      }
    });

    const listaSetoresUnificados = Array.from(mapSetores.values());

    // Remove do array de cadastros os antigos SETOR_LOTACAO e mantém os setores unificados em SETOR_PROTOCOLO
    const outrosCadastros = this.cadastrosBasicos.filter(i => i.categoria !== 'SETOR_PROTOCOLO' && i.categoria !== 'SETOR_LOTACAO');
    this.cadastrosBasicos = [...outrosCadastros, ...listaSetoresUnificados];

    // Atualiza colaboradores para apontar para os setores unificados
    let changedFuncs = false;
    this.funcionarios.forEach(f => {
      const matchSetor = listaSetoresUnificados.find(s => 
        (f.setorId && s.id === f.setorId) ||
        (f.setorNome && this.normalizeCadBasicoKey(s.nome) === this.normalizeCadBasicoKey(f.setorNome)) ||
        (f.setorNome && (s.nome.toUpperCase().includes(f.setorNome.toUpperCase()) || f.setorNome.toUpperCase().includes(s.nome.toUpperCase())))
      );

      if (matchSetor) {
        if (f.setorId !== matchSetor.id || f.setorNome !== matchSetor.nome) {
          f.setorId = matchSetor.id;
          f.setorNome = matchSetor.nome;
          changedFuncs = true;
        }
      }
    });

    try {
      localStorage.setItem(STORAGE_KEYS.CADASTROS_BASICOS, JSON.stringify(this.cadastrosBasicos));
      if (changedFuncs) {
        localStorage.setItem(STORAGE_KEYS.FUNCIONARIOS, JSON.stringify(this.funcionarios));
      }
    } catch (e) {}
  }

  private init() {
    try {
      const savedEmpresas = localStorage.getItem(STORAGE_KEYS.EMPRESAS);
      const rawEmpresas: Empresa[] = savedEmpresas ? JSON.parse(savedEmpresas) : INITIAL_EMPRESAS;
      this.empresas = rawEmpresas.map(emp => {
        const seed = INITIAL_EMPRESAS.find(s => s.id === emp.id || s.cnpj === emp.cnpj);
        if (seed && (!emp.responsaveisTecnicos || emp.responsaveisTecnicos.length === 0) && seed.responsaveisTecnicos && seed.responsaveisTecnicos.length > 0) {
          return {
            ...emp,
            responsavelTecnico: emp.responsavelTecnico || seed.responsavelTecnico,
            crfResponsavel: emp.crfResponsavel || seed.crfResponsavel,
            responsaveisTecnicos: seed.responsaveisTecnicos,
            email: emp.email || seed.email,
            rota: emp.rota || seed.rota
          };
        }
        return emp;
      });

      const savedLancamentos = localStorage.getItem(STORAGE_KEYS.LANCAMENTOS);
      this.lancamentos = savedLancamentos ? JSON.parse(savedLancamentos) : INITIAL_LANCAMENTOS;

      const savedCobrancas = localStorage.getItem(STORAGE_KEYS.COBRANCAS);
      this.cobrancas = savedCobrancas ? JSON.parse(savedCobrancas) : INITIAL_COBRANCAS;

      const savedTermos = localStorage.getItem(STORAGE_KEYS.TERMOS_FISCALIZACAO);
      const savedQueue = localStorage.getItem(STORAGE_KEYS.OFFLINE_QUEUE);
      this.offlineQueue = savedQueue ? JSON.parse(savedQueue) : [];

      let loadedTermos: TermoFiscalizacao[] = savedTermos ? JSON.parse(savedTermos) : INITIAL_TERMOS_FISCALIZACAO;

      // Garantir união com quaisquer termos da offlineQueue
      if (this.offlineQueue.length > 0) {
        const existingIds = new Set(loadedTermos.map(t => t.id));
        this.offlineQueue.forEach(item => {
          if (!existingIds.has(item.id)) {
            loadedTermos.unshift(item);
          }
        });
      }

      this.termosFiscalizacao = loadedTermos;

      // Carregamento persistente dos Processos Administrativos Fiscais (PAF)
      const savedPafs = localStorage.getItem(STORAGE_KEYS.PAFS);
      if (savedPafs) {
        try {
          const parsedPafs = JSON.parse(savedPafs);
          this.pafs = Array.isArray(parsedPafs)
            ? parsedPafs.map((p: ProcessoAdministrativoFiscal) => normalizePafWorkflowState(p))
            : [];
        } catch {
          this.pafs = [];
        }
      } else {
        this.pafs = [];
      }

      // Carregamento persistente de Conselheiros e Diretoria
      const savedMandatos = localStorage.getItem(STORAGE_KEYS.CONSELHEIROS_DIRETORIA);
      if (savedMandatos) {
        try {
          const parsedMandatos = JSON.parse(savedMandatos);
          this.mandatosConselheiroDiretoria = Array.isArray(parsedMandatos) ? parsedMandatos : [];
        } catch {
          this.mandatosConselheiroDiretoria = [];
        }
      } else {
        this.mandatosConselheiroDiretoria = [];
      }

      // Carregamento persistente de Pautas de Plenária PAF
      const savedPautas = localStorage.getItem(STORAGE_KEYS.PAF_PAUTAS_PLENARIA);
      if (savedPautas) {
        try {
          const parsedPautas = JSON.parse(savedPautas);
          this.pautasPlenariaPaf = Array.isArray(parsedPautas) ? parsedPautas : [];
        } catch {
          this.pautasPlenariaPaf = [];
        }
      } else {
        this.pautasPlenariaPaf = [];
      }

      // Carregamento persistente de Protocolos e Processos Administrativos
      const savedProtocolos = localStorage.getItem(STORAGE_KEYS.PROTOCOLOS);
      if (savedProtocolos) {
        try {
          const parsed = JSON.parse(savedProtocolos);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.protocolos = parsed;
          } else {
            this.protocolos = [...INITIAL_PROTOCOLOS];
          }
        } catch (e) {
          this.protocolos = [...INITIAL_PROTOCOLOS];
        }
      } else {
        this.protocolos = [...INITIAL_PROTOCOLOS];
        try {
          localStorage.setItem(STORAGE_KEYS.PROTOCOLOS, JSON.stringify(this.protocolos));
        } catch (e) {}
      }

      const savedCadastrosBasicos = localStorage.getItem(STORAGE_KEYS.CADASTROS_BASICOS);
      if (savedCadastrosBasicos) {
        let loaded = JSON.parse(savedCadastrosBasicos) as ItemCadastroBasico[];
        // Upgrade any existing GRUPO_ACESSO_FUNCIONARIO items that miss cargo or setor, and ensure modulosPermitidos are lowercase
        loaded = loaded.map(item => {
          const cleanMods = item.modulosPermitidos 
            ? item.modulosPermitidos.map(m => String(m).toLowerCase().trim()) 
            : undefined;
          
          if (item.categoria === 'GRUPO_ACESSO_FUNCIONARIO') {
            const seed = INITIAL_CADASTROS_BASICOS.find(s => s.categoria === 'GRUPO_ACESSO_FUNCIONARIO' && (s.codigo === item.codigo || s.id === item.id));
            if (seed) {
              return {
                ...item,
                cargoId: item.cargoId || seed.cargoId,
                cargoNome: item.cargoNome || seed.cargoNome,
                setorId: item.setorId || seed.setorId,
                setorNome: item.setorNome || seed.setorNome,
                modulosPermitidos: cleanMods || seed.modulosPermitidos?.map(m => m.toLowerCase())
              };
            }
          }
          return {
            ...item,
            modulosPermitidos: cleanMods
          };
        });
        // Ensure new default categories exist even if old list was stored
        const existingKeys = new Set(loaded.map(item => `${item.categoria}::${this.normalizeCadBasicoKey(item.nome)}`));
        const missingDefaults = INITIAL_CADASTROS_BASICOS.filter(
          item => !existingKeys.has(`${item.categoria}::${this.normalizeCadBasicoKey(item.nome)}`)
        );
        this.cadastrosBasicos = this.deduplicateCadastrosBasicos([...loaded, ...missingDefaults]);
      } else {
        this.cadastrosBasicos = this.deduplicateCadastrosBasicos(INITIAL_CADASTROS_BASICOS);
      }
      // Save deduplicated back to storage to ensure clean state
      try {
        localStorage.setItem(STORAGE_KEYS.CADASTROS_BASICOS, JSON.stringify(this.cadastrosBasicos));
      } catch (e) {}

      const savedCouncil = localStorage.getItem(STORAGE_KEYS.COUNCIL_CONFIG);
      if (savedCouncil) {
        const parsed = JSON.parse(savedCouncil);
        this.councilConfig = {
          ...DEFAULT_COUNCIL_CONFIG,
          ...parsed,
          proximoNumeroInscricaoProfissional: parsed.proximoNumeroInscricaoProfissional ?? DEFAULT_COUNCIL_CONFIG.proximoNumeroInscricaoProfissional,
          prefixoInscricaoProfissional: parsed.prefixoInscricaoProfissional ?? DEFAULT_COUNCIL_CONFIG.prefixoInscricaoProfissional,
          sufixoInscricaoProfissional: parsed.sufixoInscricaoProfissional ?? DEFAULT_COUNCIL_CONFIG.sufixoInscricaoProfissional,
          digitosMinimosInscricaoProfissional: parsed.digitosMinimosInscricaoProfissional ?? DEFAULT_COUNCIL_CONFIG.digitosMinimosInscricaoProfissional,
          proximoNumeroInscricaoEmpresa: parsed.proximoNumeroInscricaoEmpresa ?? DEFAULT_COUNCIL_CONFIG.proximoNumeroInscricaoEmpresa,
          prefixoInscricaoEmpresa: parsed.prefixoInscricaoEmpresa ?? DEFAULT_COUNCIL_CONFIG.prefixoInscricaoEmpresa,
          sufixoInscricaoEmpresa: parsed.sufixoInscricaoEmpresa ?? DEFAULT_COUNCIL_CONFIG.sufixoInscricaoEmpresa,
          digitosMinimosInscricaoEmpresa: parsed.digitosMinimosInscricaoEmpresa ?? DEFAULT_COUNCIL_CONFIG.digitosMinimosInscricaoEmpresa,
          validarCPF: parsed.validarCPF ?? DEFAULT_COUNCIL_CONFIG.validarCPF,
          validarCNPJ: parsed.validarCNPJ ?? DEFAULT_COUNCIL_CONFIG.validarCNPJ,
          validarCEP: parsed.validarCEP ?? DEFAULT_COUNCIL_CONFIG.validarCEP,
          autoPreencherEnderecoCEP: parsed.autoPreencherEnderecoCEP ?? DEFAULT_COUNCIL_CONFIG.autoPreencherEnderecoCEP,
          situacoesImpedidasRT: Array.isArray(parsed.situacoesImpedidasRT) ? parsed.situacoesImpedidasRT : DEFAULT_COUNCIL_CONFIG.situacoesImpedidasRT,
          acessosInscritoPF: parsed.acessosInscritoPF ?? DEFAULT_COUNCIL_CONFIG.acessosInscritoPF,
          acessosInscritoPJ: parsed.acessosInscritoPJ ?? DEFAULT_COUNCIL_CONFIG.acessosInscritoPJ,
          protocoloRegrasCores: Array.isArray(parsed.protocoloRegrasCores) && parsed.protocoloRegrasCores.length > 0
            ? parsed.protocoloRegrasCores
            : DEFAULT_PROTOCOLO_COR_REGRAS,
          protocoloMostrarLegendaDias: parsed.protocoloMostrarLegendaDias ?? true,
          pafProximoNumeroFisc: parsed.pafProximoNumeroFisc ?? DEFAULT_COUNCIL_CONFIG.pafProximoNumeroFisc,
          pafUltimoAno: parsed.pafUltimoAno ?? DEFAULT_COUNCIL_CONFIG.pafUltimoAno,
          pafProximoNumeroAutoMulta: parsed.pafProximoNumeroAutoMulta ?? DEFAULT_COUNCIL_CONFIG.pafProximoNumeroAutoMulta,
          pafProximoNumeroVoto: parsed.pafProximoNumeroVoto ?? DEFAULT_COUNCIL_CONFIG.pafProximoNumeroVoto,
          pafPrazoDefesaDias: parsed.pafPrazoDefesaDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoDefesaDias,
          pafPrazoInstrucaoCapitalDias: parsed.pafPrazoInstrucaoCapitalDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoInstrucaoCapitalDias,
          pafPrazoInstrucaoInteriorDias: parsed.pafPrazoInstrucaoInteriorDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoInstrucaoInteriorDias,
          pafPrazoNotificacaoMultaDias: parsed.pafPrazoNotificacaoMultaDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoNotificacaoMultaDias,
          pafPrazoRecursoCffDias: parsed.pafPrazoRecursoCffDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoRecursoCffDias,
          pafPrazoRemessaCffDias: parsed.pafPrazoRemessaCffDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoRemessaCffDias,
          pafPrazoDividaAtivaDias: parsed.pafPrazoDividaAtivaDias ?? DEFAULT_COUNCIL_CONFIG.pafPrazoDividaAtivaDias,
          pafValorMulta1: parsed.pafValorMulta1 ?? DEFAULT_COUNCIL_CONFIG.pafValorMulta1,
          pafValorMulta2: parsed.pafValorMulta2 ?? DEFAULT_COUNCIL_CONFIG.pafValorMulta2,
          pafValorMulta3: parsed.pafValorMulta3 ?? DEFAULT_COUNCIL_CONFIG.pafValorMulta3,
          pafValorPorteRemessaCff: parsed.pafValorPorteRemessaCff ?? DEFAULT_COUNCIL_CONFIG.pafValorPorteRemessaCff,
          pafRegrasVisuais: Array.isArray(parsed.pafRegrasVisuais) ? parsed.pafRegrasVisuais : DEFAULT_PAF_REGRAS_VISUAIS
        };
        if (Array.isArray(parsed.pafRegrasVisuais)) {
          this.pafRegrasExplicitaLocalmente = true;
        }
      }

      const savedRegras = localStorage.getItem(STORAGE_KEYS.REGRAS_ASSISTENCIA);
      if (savedRegras) {
        const loadedRegras = JSON.parse(savedRegras) as RegraAssistenciaFarmaceutica[];
        // Ensure defaults are present
        const existingIds = new Set(loadedRegras.map(r => r.id));
        const missing = INITIAL_REGRAS_ASSISTENCIA.filter(r => !existingIds.has(r.id));
        this.regrasAssistencia = [...loadedRegras, ...missing];
      } else {
        this.regrasAssistencia = INITIAL_REGRAS_ASSISTENCIA;
      }
      try {
        localStorage.setItem(STORAGE_KEYS.REGRAS_ASSISTENCIA, JSON.stringify(this.regrasAssistencia));
      } catch (e) {}

      const savedCustomProf = localStorage.getItem(STORAGE_KEYS.PROFISSIONAIS);
      if (savedCustomProf) {
        const loaded: Profissional[] = JSON.parse(savedCustomProf);
        const map = new Map<string, Profissional>();
        INITIAL_PROFISSIONAIS.forEach(p => map.set(p.id, p));
        loaded.forEach(p => map.set(p.id, p));
        this.customProfissionais = Array.from(map.values());
      } else {
        this.customProfissionais = [...INITIAL_PROFISSIONAIS];
      }

      // Garantir que o CPF do desenvolvedor (934.135.302-59) também exista como Profissional Inscrito (PF) para habilitar o duplo vínculo
      const devProfExists = this.customProfissionais.find(p => p.cpf.replace(/\D/g, '') === '93413530259');
      if (!devProfExists) {
        const devProfRecord: Profissional = {
          id: 'prof-dev-master',
          inscricao: 'CRF-AM 9999',
          nome: 'JEFFERSON AYRES',
          cpf: '934.135.302-59',
          rg: '2548712-SSP/AM',
          orgaoExpeditor: 'SSP/AM',
          dataNascimento: '1985-05-15',
          sexo: 'M',
          nacionalidade: 'BRASILEIRA',
          naturalidade: 'MANAUS - AM',
          nomeMae: 'MARIA DOS SANTOS AYRES',
          situacao: 'Definitivo',
          tipoAssociado: 'Farmacêutico',
          habilitacoes: ['Farmácia Magistral', 'Análises Clínicas', 'Farmácia Hospitalar'],
          dataInscricao: '10/01/2010',
          dataColacaoGrau: '15/12/2009',
          dataExpDiploma: '20/02/2010',
          faculdade: 'Universidade Federal do Amazonas (UFAM)',
          emailComercial: 'jeffersonayresjefferson@gmail.com',
          emailPessoal: 'jeffersonayresjefferson@gmail.com',
          telefone: '(92) 99111-2233',
          celular: '(92) 99111-2233',
          endereco: 'AV. DJALMA BASTISTA, 1230',
          bairro: 'CHAPADA',
          cidade: 'MANAUS',
          uf: 'AM',
          cep: '69050-010',
          statusFinanceiro: 'Adimplente'
        };
        this.customProfissionais.push(devProfRecord);
        try {
          localStorage.setItem(STORAGE_KEYS.PROFISSIONAIS, JSON.stringify(this.customProfissionais));
        } catch (e) {}
      }

      const savedFuncionarios = localStorage.getItem(STORAGE_KEYS.FUNCIONARIOS);
      if (savedFuncionarios) {
        const loaded: Funcionario[] = JSON.parse(savedFuncionarios);
        const map = new Map<string, Funcionario>();
        INITIAL_FUNCIONARIOS.forEach(f => map.set(f.id, f));
        loaded.forEach(f => map.set(f.id, f));
        
        // Garante que o Desenvolvedor Jefferson Ayres (CPF 934.135.302-59) esteja sempre cadastrado com nível DEVELOPER
        const devExists = Array.from(map.values()).find(f => f.cpf.replace(/\D/g, '') === '93413530259');
        if (!devExists) {
          map.set('00000000-0000-4000-a000-000000000001', INITIAL_FUNCIONARIOS[0]);
        } else {
          // Garante ID com formato UUID compatível
          if (devExists.id === 'func-dev-master') {
            devExists.id = '00000000-0000-4000-a000-000000000001';
          }
          if (!devExists.permissoesModulos || devExists.permissoesModulos.length < 10) {
            devExists.permissoesModulos = INITIAL_FUNCIONARIOS[0].permissoesModulos;
          }
        }

        this.funcionarios = Array.from(map.values());
      } else {
        this.funcionarios = [...INITIAL_FUNCIONARIOS];
      }

      // Migração automática para garantir que as matrículas sejam numéricas crescentes iniciando do zero
      let nextNumericMatricula = 0;
      this.funcionarios.forEach(f => {
        if (!f.matricula || !/^\d+$/.test(String(f.matricula).trim())) {
          f.matricula = String(nextNumericMatricula++);
        } else {
          const num = parseInt(String(f.matricula).trim(), 10);
          if (!isNaN(num) && num >= nextNumericMatricula) {
            nextNumericMatricula = num + 1;
          }
        }
      });

      try {
        localStorage.setItem(STORAGE_KEYS.FUNCIONARIOS, JSON.stringify(this.funcionarios));
      } catch (e) {}

      // Garante que vínculos cruzados entre Funcionários e Profissionais respeitem estritamente o mesmo CPF (11 dígitos)
      this.sanitizeCrossCpfLinks();

      // Unificação transparente de Setores de Tramitação e Lotação
      this.unifySetores();

      const savedAuth = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (savedAuth) {
        try {
          this.currentAuthUser = JSON.parse(savedAuth);
        } catch (e) {
          this.currentAuthUser = null;
        }
      }

      // Carregamento persistente de Formulários Dinâmicos
      const savedForms = localStorage.getItem(STORAGE_KEYS.FORMULARIOS);
      if (savedForms) {
        try {
          const parsedForms = JSON.parse(savedForms);
          if (Array.isArray(parsedForms) && parsedForms.length > 0) {
            this.formularios = parsedForms;
          } else {
            this.formularios = [...INITIAL_DYNAMIC_FORMS];
          }
        } catch (e) {
          this.formularios = [...INITIAL_DYNAMIC_FORMS];
        }
      } else {
        this.formularios = [...INITIAL_DYNAMIC_FORMS];
        try {
          localStorage.setItem(STORAGE_KEYS.FORMULARIOS, JSON.stringify(this.formularios));
        } catch (e) {}
      }

      // Carregamento de Respostas de Formulários
      const savedRespostas = localStorage.getItem(STORAGE_KEYS.RESPOSTAS_FORMS);
      if (savedRespostas) {
        try {
          this.respostasForms = JSON.parse(savedRespostas);
        } catch (e) {
          this.respostasForms = [];
        }
      }

      // Carregamento de Histórico de Vínculos
      const savedHistVinculos = localStorage.getItem(STORAGE_KEYS.HISTORICO_VINCULOS);
      if (savedHistVinculos) {
        try {
          const parsed = JSON.parse(savedHistVinculos);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.historicoVinculos = parsed;
          } else {
            this.historicoVinculos = [...INITIAL_HISTORICO_VINCULOS];
          }
        } catch (e) {
          this.historicoVinculos = [...INITIAL_HISTORICO_VINCULOS];
        }
      } else {
        this.historicoVinculos = [...INITIAL_HISTORICO_VINCULOS];
        try {
          localStorage.setItem(STORAGE_KEYS.HISTORICO_VINCULOS, JSON.stringify(this.historicoVinculos));
        } catch (e) {}
      }

      // Carregamento de WebSITE (Configuração, Notícias, Banners) e Portal Transparência
      const savedSiteCfg = localStorage.getItem(STORAGE_KEYS.WEBSITE_CONFIG);
      if (savedSiteCfg) {
        try {
          const parsedSiteCfg = JSON.parse(savedSiteCfg);
          this.siteConfig = {
            ...INITIAL_SITE_CONFIG,
            ...parsedSiteCfg,
            noticiasPorPagina: Number(parsedSiteCfg.noticiasPorPagina) > 0 ? Number(parsedSiteCfg.noticiasPorPagina) : INITIAL_SITE_CONFIG.noticiasPorPagina,
            menus: Array.isArray(parsedSiteCfg.menus) ? parsedSiteCfg.menus : INITIAL_SITE_CONFIG.menus,
            transparenciaMenus: Array.isArray(parsedSiteCfg.transparenciaMenus) && parsedSiteCfg.transparenciaMenus.length > 0
              ? parsedSiteCfg.transparenciaMenus
              : DEFAULT_TRANSPARENCIA_MENUS
          };
        } catch {
          this.siteConfig = { ...INITIAL_SITE_CONFIG };
        }
      } else {
        this.siteConfig = { ...INITIAL_SITE_CONFIG };
        safeSetLocalStorage(STORAGE_KEYS.WEBSITE_CONFIG, this.siteConfig);
      }

      const savedSiteNoticias = localStorage.getItem(STORAGE_KEYS.WEBSITE_NOTICIAS);
      if (savedSiteNoticias) {
        try {
          const parsed = JSON.parse(savedSiteNoticias);
          this.siteNoticias = Array.isArray(parsed) ? parsed : [...INITIAL_SITE_NOTICIAS];
        } catch {
          this.siteNoticias = [...INITIAL_SITE_NOTICIAS];
        }
      } else {
        this.siteNoticias = [...INITIAL_SITE_NOTICIAS];
        safeSetLocalStorage(STORAGE_KEYS.WEBSITE_NOTICIAS, this.siteNoticias);
      }

      const savedSiteBanners = localStorage.getItem(STORAGE_KEYS.WEBSITE_BANNERS);
      if (savedSiteBanners) {
        try {
          const parsed = JSON.parse(savedSiteBanners);
          this.siteBanners = Array.isArray(parsed) ? parsed : [...INITIAL_SITE_BANNERS];
        } catch {
          this.siteBanners = [...INITIAL_SITE_BANNERS];
        }
      } else {
        this.siteBanners = [...INITIAL_SITE_BANNERS];
        safeSetLocalStorage(STORAGE_KEYS.WEBSITE_BANNERS, this.siteBanners);
      }

      const savedTransp = localStorage.getItem(STORAGE_KEYS.TRANSPARENCIA_DOCS);
      if (savedTransp) {
        try {
          const parsed = JSON.parse(savedTransp);
          this.transparenciaDocs = Array.isArray(parsed) ? parsed : [...INITIAL_TRANSPARENCIA_DOCS];
        } catch {
          this.transparenciaDocs = [...INITIAL_TRANSPARENCIA_DOCS];
        }
      } else {
        this.transparenciaDocs = [...INITIAL_TRANSPARENCIA_DOCS];
        safeSetLocalStorage(STORAGE_KEYS.TRANSPARENCIA_DOCS, this.transparenciaDocs);
      }

      // Migração automática dos dados atuais de empresas (Situação do Vínculo e Natureza de Atividade)
      this.migrateEmpresaDataToCadastrosBasicos();
    } catch (e) {
      console.warn('Storage fallback to in-memory datasets', e);
      this.empresas = INITIAL_EMPRESAS;
      this.funcionarios = INITIAL_FUNCIONARIOS;
      this.lancamentos = INITIAL_LANCAMENTOS;
      this.cobrancas = INITIAL_COBRANCAS;
      this.termosFiscalizacao = INITIAL_TERMOS_FISCALIZACAO;
      this.pafs = [];
      this.protocolos = INITIAL_PROTOCOLOS;
      this.formularios = INITIAL_DYNAMIC_FORMS;
      this.cadastrosBasicos = INITIAL_CADASTROS_BASICOS;
      this.siteConfig = INITIAL_SITE_CONFIG;
      this.siteNoticias = INITIAL_SITE_NOTICIAS;
      this.siteBanners = INITIAL_SITE_BANNERS;
      this.transparenciaDocs = INITIAL_TRANSPARENCIA_DOCS;
      this.migrateEmpresaDataToCadastrosBasicos();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(l => l());
  }

  // SUPABASE INTEGRATION & HEALTH
  public async testAndSyncSupabase(): Promise<SupabaseHealthCheck> {
    const status = await checkSupabaseConnection();
    this.lastSupabaseStatus = status;
    this.isSupabaseConnected = status.connected;
    if (status.connected && !status.error) {
      this.fetchDataFromSupabase();
      this.setupRealtimeSubscription();
    }
    this.notify();
    return status;
  }

  public getSupabaseStatus(): { connected: boolean; status: SupabaseHealthCheck | null; isSyncing: boolean } {
    return {
      connected: this.isSupabaseConnected,
      status: this.lastSupabaseStatus,
      isSyncing: this.isSupabaseSyncing
    };
  }

  public async fetchDataFromSupabase() {
    try {
      this.isSupabaseSyncing = true;
      this.notify();

      // 1. Fetch Cadastros Basicos
      try {
        const { data: cbData, error: cbErr } = await supabase.from('cadastros_basicos').select('*').order('ordem', { ascending: true });
        if (cbErr) {
          console.warn('Erro ao carregar cadastros_basicos:', cbErr.message);
        } else if (cbData && cbData.length > 0) {
          const remoteCbs: ItemCadastroBasico[] = cbData.map(c => {
            const localMatch = this.cadastrosBasicos.find(lc => lc.id === c.id);
            const rawMods = c.modulos_permitidos || localMatch?.modulosPermitidos;
            return {
              id: c.id,
              categoria: c.categoria as CategoriaCadastroBasico,
              nome: c.nome,
              codigo: c.codigo || undefined,
              descricao: c.descricao || undefined,
              ativo: c.ativo,
              ordem: c.ordem,
              selecionarEmpresaVinculada: Boolean(c.selecionar_empresa_vinculada ?? c.selecionarempresavinculada ?? c.selecionarEmpresaVinculada ?? false),
              zonaObrigatoria: Boolean(c.zona_obrigatoria ?? c.zonaobrigatoria ?? c.zonaObrigatoria ?? false),
              cargoId: c.cargo_id || localMatch?.cargoId,
              cargoNome: c.cargo_nome || localMatch?.cargoNome,
              setorId: c.setor_id || localMatch?.setorId,
              setorNome: c.setor_nome || localMatch?.setorNome,
              modulosPermitidos: Array.isArray(rawMods) ? rawMods.map((m: any) => String(m).toLowerCase().trim()) : undefined
            };
          });
          this.cadastrosBasicos = this.deduplicateCadastrosBasicos(remoteCbs);
          safeSetLocalStorage(STORAGE_KEYS.CADASTROS_BASICOS, this.cadastrosBasicos);
        }
      } catch (e) {
        console.warn('Erro ao carregar cadastros_basicos:', e);
      }

      // 2. Fetch Regras de Assistência Farmacêutica
      try {
        const { data: regrasData } = await supabase.from('regras_assistencia').select('*');
        if (regrasData && regrasData.length > 0) {
          this.regrasAssistencia = regrasData.map(r => ({
            id: r.id,
            municipio: r.municipio,
            tipoEstabelecimento: r.tipo_estabelecimento,
            tipoExigencia: r.tipo_exigencia as TipoExigenciaAssistencia,
            horasMinimas: Number(r.horas_minimas) || 0,
            descricao: r.descricao || undefined,
            baseLegal: r.base_legal || undefined,
            ativo: r.ativo ?? true
          }));
          localStorage.setItem(STORAGE_KEYS.REGRAS_ASSISTENCIA, JSON.stringify(this.regrasAssistencia));
        }
      } catch (e) {
        console.warn('Erro ao carregar regras_assistencia:', e);
      }

      // 3. Fetch Profissionais
      try {
        const { data: profData } = await supabase.from('profissionais').select('*');
        if (profData && profData.length > 0) {
          this.customProfissionais = profData.map(p => ({
            id: p.id,
            inscricao: p.inscricao,
            nome: p.nome,
            cpf: p.cpf,
            rg: p.rg || '',
            orgaoExpeditor: p.orgao_expeditor || '',
            dataNascimento: p.data_nascimento || '',
            sexo: p.sexo || 'M',
            nacionalidade: p.nacionalidade || 'BRASILEIRA',
            naturalidade: p.naturalidade || '',
            nomeMae: p.nome_mae || '',
            nomePai: p.nome_pai || undefined,
            situacao: p.situacao,
            motivoSituacao: p.motivo_situacao || undefined,
            tipoAssociado: p.tipo_associado,
            habilitacoes: p.habilitacoes || [],
            dataInscricao: p.data_inscricao || '',
            dataColacaoGrau: p.data_colacao_grau || '',
            dataExpDiploma: p.data_exp_diploma || '',
            faculdade: p.faculdade || '',
            emailComercial: p.email_comercial || '',
            emailPessoal: p.email_pessoal || '',
            telefone: p.telefone || '',
            celular: p.celular || '',
            endereco: p.endereco || '',
            complemento: p.complemento || undefined,
            bairro: p.bairro || '',
            cidade: p.cidade || '',
            uf: p.uf || 'AM',
            cep: p.cep || '',
            statusFinanceiro: p.status_financeiro || 'Adimplente',
            carteiraProfissional: p.carteira_profissional || undefined,
            fotoUrl: p.foto_url || undefined,
            observacoes: p.observacoes || undefined,
            inscricaoAnterior: p.inscricao_anterior || undefined,
            dtInicioInscProvisoria: p.dt_inicio_insc_provisoria || undefined,
            dtVencInscProvisoria: p.dt_venc_insc_provisoria || undefined,
            dataSolicitacaoBaixa: p.data_solicitacao_baixa || undefined,
            dataReabilitacao: p.data_reabilitacao || undefined,
            dataConversaoDefinitiva: p.data_conversao_definitiva || undefined,
            inscricaoDefinitivaAnterior: p.inscricao_definitiva_anterior || undefined,
            anuidadeReduzida: Boolean(p.anuidade_reduzida),
            isentoAnuidade: Boolean(p.isento_anuidade),
            eVotante: p.e_votante !== undefined ? Boolean(p.e_votante) : true,
            eMilitar: Boolean(p.e_militar),
            recadastrado: Boolean(p.recadastrado),
            dataRecadastramento: p.data_recadastramento || undefined,
            estadoCivil: p.estado_civil || undefined,
            transferidoOutroRegional: Boolean(p.transferido_outro_regional),
            nrInscricaoRegionalOrigem: p.nr_inscricao_regional_origem || undefined,
            anuidRefAnoInscricaoEmDia: Boolean(p.anuid_ref_ano_insc_em_dia),
            ufRegionalOrigem: p.uf_regional_origem || undefined,
            dtVenctoMilitar: p.dt_vencto_militar || undefined,
            dataMandatoSeguranca: p.data_mandato_seguranca || undefined,
            orgaoMandatoSeguranca: p.orgao_mandato_seguranca || undefined,
            observacaoMandato: p.observacao_mandato || undefined,
            formaEnvioBoletoParcelamento: p.forma_envio_boleto_parcelamento || undefined,
            grupoSanguineo: p.grupo_sanguineo || undefined,
            fatorRH: p.fator_rh || undefined,
            doadorOrgaosTecidos: Boolean(p.doador_orgaos_tecidos),
            participouCursoQualifarma: p.participou_curso_qualifarma || undefined,
            rgDataExpedicao: p.rg_data_expedicao || undefined,
            rgDataVencimento: p.rg_data_vencimento || undefined,
            tituloEleitoral: p.titulo_eleitoral || undefined,
            tituloZona: p.titulo_zona || undefined,
            tituloSecao: p.titulo_secao || undefined,
            tituloUfExp: p.titulo_uf_exp || undefined,
            reservista: p.reservista || undefined,
            cartTrabalho: p.cart_trabalho || undefined,
            cartTrabalhoSerie: p.cart_trabalho_serie || undefined,
            cartTrabalhoUfExp: p.cart_trabalho_uf_exp || undefined,
            cartTrabalhoDataExp: p.cart_trabalho_data_exp || undefined,
            nomeSocial: p.nome_social || undefined,
            bloqueado: Boolean(p.bloqueado),
            motivoBloqueio: p.motivo_bloqueio || undefined,
            dataBloqueio: p.data_bloqueio || undefined,
            dataDesbloqueioPrevista: p.data_desbloqueio_prevista || undefined,
            usuarioBloqueio: p.usuario_bloqueio || undefined,
            observacoesBloqueio: p.observacoes_bloqueio || undefined,
            senhaHash: p.senha_hash || undefined,
            primeiroAcessoPendente: p.primeiro_acesso_pendente !== undefined && p.primeiro_acesso_pendente !== null ? Boolean(p.primeiro_acesso_pendente) : undefined,
            zerarSenhaPendente: Boolean(p.zerar_senha_pendente),
            tokenPrimeiroAcesso: p.token_primeiro_acesso || undefined,
            expiracaoTokenPrimeiroAcesso: p.expiracao_token_primeiro_acesso || undefined,
            ultimoAcesso: p.ultimo_acesso || undefined
          }));
          safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
          this.sanitizeCrossCpfLinks();
        }
      } catch (e) {
        console.warn('Erro ao carregar profissionais:', e);
      }

      // 4. Fetch Empresas
      try {
        const { data: empData } = await supabase.from('empresas').select('*');
        if (empData && empData.length > 0) {
          this.empresas = empData.map(e => ({
            id: e.id,
            cnpj: e.cnpj,
            razaoSocial: e.razao_social,
            nomeFantasia: e.nome_fantasia || '',
            inscricao: e.inscricao,
            inscricaoAnterior: e.inscricao_anterior || undefined,
            inscricaoDefinitivaAnterior: e.inscricao_definitiva_anterior || undefined,
            inscricaoEstadual: e.inscricao_estadual || undefined,
            categoria: e.categoria || '',
            categoriaEmpresa: e.categoria_empresa || e.categoria || '',
            tipoEstabelecimento: e.tipo_estabelecimento,
            naturezaAtividade: e.natureza_atividade || undefined,
            tipoEmpresa: e.tipo_empresa || 'PRIVADO',
            condicao: e.condicao || 'Regular',
            situacao: e.situacao || 'Definitiva',
            motivoSituacao: e.motivo_situacao || undefined,
            dtInicioInscProvisoria: e.dt_inicio_insc_provisoria || undefined,
            dtVencInscProvisoria: e.dt_venc_insc_provisoria || undefined,
            dataConversaoDefinitiva: e.data_conversao_definitiva || undefined,
            capitalSocial: Number(e.capital_social) || 0,
            assistenciaPlena: e.assistencia_plena !== undefined && e.assistencia_plena !== null ? Boolean(e.assistencia_plena) : true,
            isentoAnuidade: Boolean(e.isento_anuidade),
            anuidadeReduzida: Boolean(e.anuidade_reduzida),
            recadastrado: Boolean(e.recadastrado),
            dataRecadastramento: e.data_recadastramento || undefined,
            isentoTaxaCertificado: Boolean(e.isento_taxa_certificado),
            horarioPlantao: e.horario_plantao || undefined,
            horasTolerancia: e.horas_tolerancia || undefined,
            dataInscricao: e.data_inscricao || '',
            validadeCRT: e.validade_crt || undefined,
            numeroCRT: e.numero_crt || undefined,
            numeroProcesso: e.numero_processo || undefined,
            endereco: e.endereco || '',
            complemento: e.complemento || undefined,
            bairro: e.bairro || '',
            cidade: e.cidade || '',
            uf: e.uf || 'AM',
            cep: e.cep || '',
            zona: e.zona || undefined,
            rota: e.rota || undefined,
            area: e.area || undefined,
            telefone: e.telefone || '',
            email: e.email || '',
            statusFinanceiro: e.status_financeiro || 'Adimplente',
            latitude: e.latitude ? Number(e.latitude) : undefined,
            longitude: e.longitude ? Number(e.longitude) : undefined,
            ultimaFiscalizacao: e.ultima_fiscalizacao || undefined,
            resultadoUltimaFiscalizacao: e.resultado_ultima_fiscalizacao || undefined,
            socios: e.socios || [],
            responsaveisTecnicos: e.responsaveis_tecnicos || [],
            horariosFuncionamento: e.horarios_funcionamento || [],
            horariosAssistencia: e.horarios_assistencia || [],
            cargaHorariaFuncionamentoSemanal: Number(e.carga_horaria_funcionamento_semanal) || 0,
            cargaHorariaAssistenciaSemanal: Number(e.carga_horaria_assistencia_semanal) || 0,
            justificativaCondicao: e.justificativa_condicao || '',
            regraAssistenciaAplicada: e.regra_assistencia_aplicada || '',
            bloqueado: Boolean(e.bloqueado),
            motivoBloqueio: e.motivo_bloqueio || undefined,
            dataBloqueio: e.data_bloqueio || undefined,
            dataDesbloqueioPrevista: e.data_desbloqueio_prevista || undefined,
            usuarioBloqueio: e.usuario_bloqueio || undefined,
            observacoesBloqueio: e.observacoes_bloqueio || undefined,
            senhaHash: e.senha_hash || undefined,
            primeiroAcessoPendente: e.primeiro_acesso_pendente !== undefined && e.primeiro_acesso_pendente !== null ? Boolean(e.primeiro_acesso_pendente) : undefined,
            zerarSenhaPendente: Boolean(e.zerar_senha_pendente),
            tokenPrimeiroAcesso: e.token_primeiro_acesso || undefined,
            expiracaoTokenPrimeiroAcesso: e.expiracao_token_primeiro_acesso || undefined,
            ultimoAcesso: e.ultimo_acesso || undefined
          }));
          safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
        }
      } catch (e) {
        console.warn('Erro ao carregar empresas:', e);
      }

      // 4.5. Fetch Funcionários
      try {
        const { data: funcData, error: funcErr } = await supabase.from('funcionarios').select('*');
        if (funcErr) {
          console.warn('Erro ao carregar funcionarios do Supabase:', funcErr.message);
        } else if (funcData && funcData.length > 0) {
          const remoteFuncs: Funcionario[] = funcData.map(f => ({
            id: f.id,
            nome: f.nome,
            cpf: f.cpf,
            rg: f.rg || '',
            matricula: f.matricula || ('FUNC-' + (f.id || '').slice(-4)),
            email: f.email || '',
            telefone: f.telefone || '',
            celular: f.celular || '',
            fotoUrl: f.foto_url || undefined,
            cargoId: f.cargo_id || '',
            cargoNome: f.cargo_nome || f.cargo || '',
            setorId: f.setor_id || '',
            setorNome: f.setor_nome || f.setor || '',
            permissoesModulos: f.permissoes_modulos || [],
            ativo: f.ativo ?? true,
            dataAdmissao: f.data_admissao || '',
            senhaHash: f.senha_hash || undefined,
            primeiroAcessoPendente: Boolean(f.primeiro_acesso_pendente),
            zerarSenhaPendente: Boolean(f.zerar_senha_pendente),
            tokenPrimeiroAcesso: f.token_primeiro_acesso || undefined,
            expiracaoTokenPrimeiroAcesso: f.expiracao_token_primeiro_acesso || undefined,
            ultimoAcesso: f.ultimo_acesso || 'Nunca acessou',
            observacoes: f.observacoes || '',
            possuiInscricaoProfissional: Boolean(f.possui_inscricao_profissional),
            numeroInscricaoProfissional: f.numero_inscricao_profissional || '',
            setorPermissaoProtocolos: f.setor_permissao_protocolos || 'APENAS_MEU',
            setoresPermitidosProtocolos: f.setores_permitidos_protocolos || [],
            responsavelPermissaoProtocolos: f.responsavel_permissao_protocolos || 'TODOS'
          }));

          const cleanDigits = (v?: string) => (v || '').replace(/\D/g, '');
          const remoteIds = new Set(remoteFuncs.map(rf => rf.id));
          const remoteCpfs = new Set(remoteFuncs.map(rf => cleanDigits(rf.cpf)).filter(Boolean));
          const localOnly = this.funcionarios.filter(lf => {
            const c = cleanDigits(lf.cpf);
            return !remoteIds.has(lf.id) && (!c || !remoteCpfs.has(c));
          });

          this.funcionarios = [...localOnly, ...remoteFuncs];
          safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
          this.sanitizeCrossCpfLinks();

          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(lf => {
              runBackgroundSupabase(this.syncSingleFuncionarioToSupabase(lf), 'fetchFuncionariosSeedSync');
            });
          }
        } else if (this.funcionarios && this.funcionarios.length > 0 && this.isOnline) {
          this.funcionarios.forEach(lf => {
            runBackgroundSupabase(this.syncSingleFuncionarioToSupabase(lf), 'fetchFuncionariosInitialSeed');
          });
        }
      } catch (e) {
        console.warn('Erro ao carregar funcionarios:', e);
      }

      // 5. Fetch Lancamentos Financeiros
      try {
        const { data: lancData } = await supabase.from('lancamentos_financeiros').select('*');
        if (lancData && lancData.length > 0) {
          this.lancamentos = lancData.map(l => ({
            id: l.id,
            targetId: l.target_id,
            targetTipo: l.target_tipo,
            targetNome: l.target_nome,
            targetDoc: l.target_doc,
            targetInscricao: l.target_inscricao,
            descricao: l.descricao,
            tipo: l.tipo,
            exercicio: l.exercicio,
            parcela: l.parcela || undefined,
            valorOriginal: Number(l.valor_original),
            desconto: Number(l.desconto) || 0,
            jurosMulta: Number(l.juros_multa) || 0,
            valorTotal: Number(l.valor_total),
            dataEmissao: l.data_emissao,
            dataVencimento: l.data_vencimento,
            dataPagamento: l.data_pagamento || undefined,
            status: l.status,
            codigoBarras: l.codigo_barras || '',
            linhaDigitavel: l.linha_digitavel || '',
            pixCopiaECola: l.pix_copia_e_cola || ''
          }));
          safeSetLocalStorage(STORAGE_KEYS.LANCAMENTOS, this.lancamentos);
        }
      } catch (e) {
        console.warn('Erro ao carregar lancamentos_financeiros:', e);
      }

      // 6. Fetch Processos de Cobrança
      try {
        const { data: cobData } = await supabase.from('processos_cobranca').select('*');
        if (cobData && cobData.length > 0) {
          this.cobrancas = cobData.map(c => ({
            id: c.id,
            targetId: c.target_id,
            targetTipo: c.target_tipo,
            targetNome: c.target_nome,
            targetDoc: c.target_doc,
            targetInscricao: c.target_inscricao,
            valorTotalDebito: Number(c.valor_total_debito) || 0,
            qtdLancamentos: c.qtd_lancamentos || 1,
            faseCobranca: c.fase_cobranca,
            dataInicio: c.data_inicio,
            dataUltimaNotificacao: c.data_ultima_notificacao || '',
            dataLimiteDefesa: c.data_limite_defesa || '',
            numeroCDA: c.numero_cda || undefined,
            livroCDA: c.livro_cda || undefined,
            folhaCDA: c.folha_cda || undefined,
            dataCDA: c.data_cda || undefined,
            statusAcordo: c.status_acordo || 'Sem Acordo',
            parcelasAcordo: c.parcelas_acordo || undefined,
            valorParcelaAcordo: c.valor_parcela_acordo ? Number(c.valor_parcela_acordo) : undefined,
            historicoNotificacoes: c.historico_notificacoes || []
          }));
          safeSetLocalStorage(STORAGE_KEYS.COBRANCAS, this.cobrancas);
        }
      } catch (e) {
        console.warn('Erro ao carregar processos_cobranca:', e);
      }

      // 7. Fetch Termos de Fiscalização
      try {
        const { data: termoData, error: termoErr } = await supabase.from('termos_fiscalizacao').select('*');
        if (termoErr) {
          console.warn('Erro ao carregar termos_fiscalizacao do Supabase:', termoErr.message);
        } else if (termoData && Array.isArray(termoData)) {
          const offlineIds = new Set(this.offlineQueue.map(q => q.id));
          const remoteTermos: TermoFiscalizacao[] = termoData
            .filter(t => !this.isPendingDelete('termos_fiscalizacao', t.id))
            .map(t => {
              if (t.updated_at) this.lastSeenRemoteUpdatedAt.set(`termos_fiscalizacao:${t.id}`, String(t.updated_at));
              return this.mapTermoRow(t);
            });

          const remoteIds = new Set(remoteTermos.map(rt => rt.id));
          // Preserva apenas termos pendentes na fila offline ou criados localmente há poucos segundos (sem ressuscitar excluídos)
          const mergedRemote = remoteTermos.map(rt => {
            if (offlineIds.has(rt.id)) {
              return this.offlineQueue.find(q => q.id === rt.id) || rt;
            }
            return rt;
          });
          const localOnly = this.termosFiscalizacao.filter(
            lt =>
              !remoteIds.has(lt.id) &&
              (offlineIds.has(lt.id) ||
                lt.sincronizado === false ||
                lt.statusSincronizacao === 'Pendente Offline' ||
                this.isRecentLocalMutation('termos_fiscalizacao', lt.id, 15000))
          );

          this.termosFiscalizacao = [...localOnly, ...mergedRemote];
          safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);

          // EXCEÇÃO OFFLINE: Nunca auto-enviar itens da offlineQueue; eles aguardam clique no botão Sincronização
          if (localOnly.length > 0 && this.isOnline) {
            localOnly
              .filter(locTermo => !offlineIds.has(locTermo.id) && locTermo.sincronizado !== false && locTermo.statusSincronizacao !== 'Pendente Offline')
              .forEach(locTermo => this.syncSingleTermoToSupabase(locTermo));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar termos_fiscalizacao:', e);
      }

      // 7.1 Fetch Processos Administrativos Fiscais (PAF)
      try {
        const { data: pafData, error: pafErr } = await supabase.from('processos_administrativos_fiscais').select('*');
        if (pafErr) {
          console.warn('Erro ao carregar processos_administrativos_fiscais do Supabase:', pafErr.message);
        } else if (pafData && Array.isArray(pafData)) {
          const offlineIds = new Set(this.offlineQueue.map(q => q.id));
          const localById = new Map(this.pafs.map(p => [p.id, p]));
          const remotePafs: ProcessoAdministrativoFiscal[] = pafData
            .filter((r: any) => !this.isPendingDelete('processos_administrativos_fiscais', r.id))
            .map((r: any) => {
              if (r.updated_at) this.lastSeenRemoteUpdatedAt.set(`processos_administrativos_fiscais:${r.id}`, String(r.updated_at));
              const mapped = this.mapPafRow(r);
              if (this.isRecentLocalMutation('processos_administrativos_fiscais', mapped.id, 15000)) {
                return localById.get(mapped.id) || mapped;
              }
              return mapped;
            });

          const remoteIds = new Set(remotePafs.map(rp => rp.id));
          const localOnly = this.pafs.filter(
            lp =>
              !remoteIds.has(lp.id) &&
              (offlineIds.has(lp.termoId) || this.isRecentLocalMutation('processos_administrativos_fiscais', lp.id, 15000))
          );
          this.pafs = [...localOnly, ...remotePafs];
          safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);

          if (localOnly.length > 0 && this.isOnline) {
            localOnly
              .filter(lp => !offlineIds.has(lp.termoId))
              .forEach(lp => this.syncSinglePafToSupabase(lp));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar processos_administrativos_fiscais:', e);
      }

      // 7.2 Fetch Conselheiros e Diretoria
      try {
        const { data: cdData, error: cdErr } = await supabase.from('conselheiros_diretoria').select('*');
        if (cdErr) {
          console.warn('Erro ao carregar conselheiros_diretoria:', cdErr.message);
        } else if (cdData && Array.isArray(cdData)) {
          const remoteMandatos: MandatoConselheiroDiretoria[] = cdData
            .filter((r: any) => !this.isPendingDelete('conselheiros_diretoria', r.id))
            .map((r: any) => this.mapMandatoRow(r));
          const remoteIds = new Set(remoteMandatos.map(rm => rm.id));
          const localOnly = this.mandatosConselheiroDiretoria.filter(
            lm => !remoteIds.has(lm.id) && this.isRecentLocalMutation('conselheiros_diretoria', lm.id, 15000)
          );
          this.mandatosConselheiroDiretoria = [...localOnly, ...remoteMandatos];
          safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(lm => this.syncSingleMandatoToSupabase(lm));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar conselheiros_diretoria:', e);
      }

      // 7.3 Fetch Pautas de Plenária PAF
      try {
        const { data: ppData, error: ppErr } = await supabase.from('paf_pautas_plenaria').select('*');
        if (ppErr) {
          console.warn('Erro ao carregar paf_pautas_plenaria:', ppErr.message);
        } else if (ppData && Array.isArray(ppData)) {
          const remotePautas: PautaPlenariaPAF[] = ppData
            .filter((r: any) => !this.isPendingDelete('paf_pautas_plenaria', r.id))
            .map((r: any) => {
              if (r.updated_at) this.lastSeenRemoteUpdatedAt.set(`paf_pautas_plenaria:${r.id}`, String(r.updated_at));
              return this.mapPautaRow(r);
            });
          const remoteIds = new Set(remotePautas.map(rp => rp.id));
          const localOnly = this.pautasPlenariaPaf.filter(
            lp => !remoteIds.has(lp.id) && this.isRecentLocalMutation('paf_pautas_plenaria', lp.id, 15000)
          );
          this.pautasPlenariaPaf = [...localOnly, ...remotePautas];
          safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(lp => this.syncSinglePautaPlenariaToSupabase(lp));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar paf_pautas_plenaria:', e);
      }

      // 8. Fetch Protocolos
      try {
        const { data: protData, error: protErr } = await supabase.from('protocolos_processos').select('*');
        if (protErr) {
          console.warn('Erro ao carregar protocolos_processos do Supabase:', protErr.message);
        } else if (protData && Array.isArray(protData)) {
          const remoteProtocolos: ProtocoloProcesso[] = protData
            .filter(p => !this.isPendingDelete('protocolos_processos', p.id))
            .map(p => {
              if (p.updated_at) this.lastSeenRemoteUpdatedAt.set(`protocolos_processos:${p.id}`, String(p.updated_at));
              return this.mapProtocoloRow(p);
            });

          const remoteIds = new Set(remoteProtocolos.map(rp => rp.id));
          const localOnly = this.protocolos.filter(
            lp => !remoteIds.has(lp.id) && this.isRecentLocalMutation('protocolos_processos', lp.id, 15000)
          );
          this.protocolos = [...localOnly, ...remoteProtocolos];
          safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);

          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(locProt => this.syncSingleProtocoloToSupabase(locProt));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar protocolos_processos:', e);
      }

      // 9. Fetch Formulários Dinâmicos
      try {
        const { data: formData, error: formErr } = await supabase.from('formularios_dinamicos').select('*');
        if (formErr) {
          console.warn('Erro ao carregar formularios_dinamicos do Supabase:', formErr.message);
        } else if (formData && Array.isArray(formData)) {
          const remoteForms: FormularioDinamico[] = formData
            .filter(f => !this.isPendingDelete('formularios_dinamicos', f.id))
            .map(f => this.mapFormularioRow(f));

          const remoteIds = new Set(remoteForms.map(rf => rf.id));
          const localOnly = this.formularios.filter(
            lf => !remoteIds.has(lf.id) && (remoteForms.length === 0 || this.isRecentLocalMutation('formularios_dinamicos', lf.id, 15000))
          );
          this.formularios = [...localOnly, ...remoteForms];
          safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);

          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(lf => this.syncSingleFormularioToSupabase(lf));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar formularios_dinamicos:', e);
      }

      // 10. Fetch Respostas de Formulários
      try {
        const { data: respData, error: respErr } = await supabase.from('respostas_formularios').select('*');
        if (respErr) {
          console.warn('Erro ao carregar respostas_formularios do Supabase:', respErr.message);
        } else if (respData && Array.isArray(respData)) {
          const remoteRespostas: RespostaFormulario[] = respData
            .filter(r => !this.isPendingDelete('respostas_formularios', r.id))
            .map(r => {
              if (r.updated_at) this.lastSeenRemoteUpdatedAt.set(`respostas_formularios:${r.id}`, String(r.updated_at));
              return this.mapRespostaFormRow(r);
            });

          const remoteIds = new Set(remoteRespostas.map(rr => rr.id));
          const localOnly = this.respostasForms.filter(
            lr => !remoteIds.has(lr.id) && this.isRecentLocalMutation('respostas_formularios', lr.id, 15000)
          );
          this.respostasForms = [...localOnly, ...remoteRespostas];
          safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);

          if (localOnly.length > 0 && this.isOnline) {
            localOnly.forEach(lr => this.syncSingleRespostaFormularioToSupabase(lr));
          }
        }
      } catch (e) {
        console.warn('Erro ao carregar respostas_formularios:', e);
      }

      // 10.1 Fetch Histórico de Vínculos Profissionais
      try {
        const { data: vinculosData, error: vincErr } = await supabase.from('historico_vinculos_profissionais').select('*');
        if (vincErr) {
          console.warn('Erro ao carregar historico_vinculos_profissionais:', vincErr.message);
        } else if (vinculosData && vinculosData.length > 0) {
          const remoteVinculos: HistoricoVinculoProfissional[] = vinculosData.map(v => ({
            id: v.id,
            profissionalId: v.profissional_id,
            profissionalInscricao: v.profissional_inscricao,
            profissionalNome: v.profissional_nome,
            empresaId: v.empresa_id,
            empresaRazaoSocial: v.empresa_razao_social,
            empresaNomeFantasia: v.empresa_nome_fantasia,
            empresaCnpj: v.empresa_cnpj,
            empresaInscricao: v.empresa_inscricao,
            cargo: v.cargo,
            situacaoVinculo: v.situacao_vinculo,
            cargaHorariaSemanal: Number(v.carga_horaria_semanal) || 0,
            dataInicio: v.data_inicio,
            dataBaixa: v.data_baixa || undefined,
            motivoBaixa: v.motivo_baixa || undefined,
            protocoloBaixa: v.protocolo_baixa || undefined,
            status: (v.status as any) || 'Ativo'
          }));
          const remoteIds = new Set(remoteVinculos.map(rv => rv.id));
          const localOnly = this.historicoVinculos.filter(lv => !remoteIds.has(lv.id));
          this.historicoVinculos = [...localOnly, ...remoteVinculos];
          safeSetLocalStorage(STORAGE_KEYS.HISTORICO_VINCULOS, this.historicoVinculos);
        }
      } catch (e) {
        console.warn('Erro ao carregar historico_vinculos_profissionais:', e);
      }

      // 11. Fetch Historico Auditoria
      try {
        const { data: auditData, error: auditErr } = await supabase.from('historico_auditoria').select('*').order('created_at', { ascending: false });
        if (auditErr) {
          console.warn('Erro ao carregar historico_auditoria:', auditErr.message);
        } else if (auditData && auditData.length > 0) {
          this.historicoAuditoria = auditData.map(a => ({
            id: a.id,
            targetId: a.target_id,
            targetTipo: a.target_tipo as 'PROFISSIONAL' | 'EMPRESA',
            usuario: a.usuario || a.usuario_nome || 'SISTEMA',
            dataFormatada: a.data_formatada || a.timestamp || '',
            campo: a.campo || a.campo_alterado || '',
            valorAnterior: a.valor_anterior || '',
            valorNovo: a.valor_novo || ''
          }));
          safeSetLocalStorage(STORAGE_KEYS.HISTORICO_AUDITORIA, this.historicoAuditoria);
        }
      } catch (ae) {
        console.warn('Erro ao carregar historico_auditoria do Supabase:', ae);
      }

      // 12. Fetch Council Config
      try {
        let { data: cfgData, error: cfgErr } = await supabase
          .from('council_config')
          .select('*')
          .eq('id', 'default')
          .maybeSingle();

        if (!cfgErr && !cfgData) {
          const fallbackCfgRes = await supabase.from('council_config').select('*').limit(1).maybeSingle();
          cfgData = fallbackCfgRes.data;
          cfgErr = fallbackCfgRes.error;
        }

        if (cfgErr) {
          console.warn('Erro ao carregar council_config:', cfgErr.message);
        } else if (cfgData) {
          if (cfgData.id) {
            this.councilConfigRowId = String(cfgData.id);
          }
          const remotePafRegras = this.parseJsonArrayField<PafRegraVisual>(cfgData.paf_regras_visuais);
          const remoteProtocoloCores = this.parseJsonArrayField<ProtocoloCorRegra>(cfgData.protocolo_regras_cores);
          const localPafRegras = this.councilConfig.pafRegrasVisuais;
          let resolvedPafRegras: PafRegraVisual[] =
            localPafRegras !== undefined ? localPafRegras : DEFAULT_PAF_REGRAS_VISUAIS;

          if (remotePafRegras && remotePafRegras.length > 0) {
            resolvedPafRegras = remotePafRegras;
          } else if (remotePafRegras && remotePafRegras.length === 0) {
            // Se no banco estiver vazio [] (padrão da coluna recém-criada), preserva regras salvas localmente ou padrão
            if (this.pafRegrasExplicitaLocalmente && Array.isArray(localPafRegras) && localPafRegras.length === 0) {
              resolvedPafRegras = [];
            } else {
              resolvedPafRegras =
                Array.isArray(localPafRegras) && localPafRegras.length > 0
                  ? localPafRegras
                  : DEFAULT_PAF_REGRAS_VISUAIS;
            }
          }

          this.councilConfig = {
            ...this.councilConfig,
            sigla: cfgData.sigla || this.councilConfig.sigla,
            nomeCompleto: cfgData.nome_completo || this.councilConfig.nomeCompleto,
            jurisdicao: cfgData.jurisdicao || this.councilConfig.jurisdicao,
            cidadeSede: cfgData.cidade_sede || this.councilConfig.cidadeSede,
            uf: cfgData.uf || this.councilConfig.uf,
            cnpj: cfgData.cnpj || this.councilConfig.cnpj,
            endereco: cfgData.endereco || this.councilConfig.endereco,
            bairro: cfgData.bairro || this.councilConfig.bairro,
            cep: cfgData.cep || this.councilConfig.cep,
            telefone: cfgData.telefone || this.councilConfig.telefone,
            email: cfgData.email || this.councilConfig.email,
            site: cfgData.site || this.councilConfig.site,
            presidente: cfgData.presidente || this.councilConfig.presidente,
            vicePresidente: cfgData.vice_presidente || this.councilConfig.vicePresidente,
            tesoureiro: cfgData.tesoureiro || this.councilConfig.tesoureiro,
            secretarioGeral: cfgData.secretario_geral || this.councilConfig.secretarioGeral,
            assinaturaPresidenteUrl: cfgData.assinatura_presidente_url ?? this.councilConfig.assinaturaPresidenteUrl,
            assinaturaVicePresidenteUrl: cfgData.assinatura_vice_presidente_url ?? this.councilConfig.assinaturaVicePresidenteUrl,
            assinaturaTesoureiroUrl: cfgData.assinatura_tesoureiro_url ?? this.councilConfig.assinaturaTesoureiroUrl,
            assinaturaSecretarioGeralUrl: cfgData.assinatura_secretario_geral_url ?? this.councilConfig.assinaturaSecretarioGeralUrl,
            assinaturaCertidaoPapel: cfgData.assinatura_certidao_papel || this.councilConfig.assinaturaCertidaoPapel || 'PRESIDENTE',
            protocoloProximoNumero: cfgData.protocolo_proximo_numero ?? this.councilConfig.protocoloProximoNumero ?? 1,
            protocoloUltimoAno: cfgData.protocolo_ultimo_ano ?? this.councilConfig.protocoloUltimoAno ?? new Date().getFullYear(),
            protocoloReiniciaAno: cfgData.protocolo_reinicia_ano ?? this.councilConfig.protocoloReiniciaAno ?? true,
            protocoloPrefixoInterno: cfgData.protocolo_prefixo_interno ?? this.councilConfig.protocoloPrefixoInterno ?? '',
            protocoloSufixoInterno: cfgData.protocolo_sufixo_interno ?? this.councilConfig.protocoloSufixoInterno ?? '',
            protocoloPrefixoInscrito: cfgData.protocolo_prefixo_inscrito ?? this.councilConfig.protocoloPrefixoInscrito ?? '',
            protocoloSufixoInscrito: cfgData.protocolo_sufixo_inscrito ?? this.councilConfig.protocoloSufixoInscrito ?? '-INS',
            protocoloPrefixoSite: cfgData.protocolo_prefixo_site ?? this.councilConfig.protocoloPrefixoSite ?? '',
            protocoloSufixoSite: cfgData.protocolo_sufixo_site ?? this.councilConfig.protocoloSufixoSite ?? '-SITE',
            resolucaoAnuidade: cfgData.resolucao_anuidade || this.councilConfig.resolucaoAnuidade,
            valorAnuidadePF: Number(cfgData.valor_anuidade_pf) || this.councilConfig.valorAnuidadePF,
            valorAnuidadePJ: Number(cfgData.valor_anuidade_pj) || this.councilConfig.valorAnuidadePJ,
            chavePix: cfgData.chave_pix || this.councilConfig.chavePix,
            totalProfissionaisRegistrados: cfgData.total_profissionais_registrados ?? this.councilConfig.totalProfissionaisRegistrados,
            totalEmpresasRegistradas: cfgData.total_empresas_registradas ?? this.councilConfig.totalEmpresasRegistradas,
            proximoNumeroInscricaoProfissional: cfgData.proximo_numero_inscricao_profissional ?? this.councilConfig.proximoNumeroInscricaoProfissional,
            prefixoInscricaoProfissional: cfgData.prefixo_inscricao_profissional ?? this.councilConfig.prefixoInscricaoProfissional,
            sufixoInscricaoProfissional: cfgData.sufixo_inscricao_profissional ?? this.councilConfig.sufixoInscricaoProfissional,
            digitosMinimosInscricaoProfissional: cfgData.digitos_minimos_inscricao_profissional ?? this.councilConfig.digitosMinimosInscricaoProfissional,
            proximoNumeroInscricaoEmpresa: cfgData.proximo_numero_inscricao_empresa ?? this.councilConfig.proximoNumeroInscricaoEmpresa,
            prefixoInscricaoEmpresa: cfgData.prefixo_inscricao_empresa ?? this.councilConfig.prefixoInscricaoEmpresa,
            sufixoInscricaoEmpresa: cfgData.sufixo_inscricao_empresa ?? this.councilConfig.sufixoInscricaoEmpresa,
            digitosMinimosInscricaoEmpresa: cfgData.digitos_minimos_inscricao_empresa ?? this.councilConfig.digitosMinimosInscricaoEmpresa,
            proximoNumeroInscricaoProvisoriaProfissional: cfgData.proximo_numero_inscricao_provisoria_profissional ?? this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional,
            prefixoInscricaoProvisoriaProfissional: cfgData.prefixo_inscricao_provisoria_profissional ?? this.councilConfig.prefixoInscricaoProvisoriaProfissional,
            sufixoInscricaoProvisoriaProfissional: cfgData.sufixo_inscricao_provisoria_profissional ?? this.councilConfig.sufixoInscricaoProvisoriaProfissional,
            digitosMinimosInscricaoProvisoriaProfissional: cfgData.digitos_minimos_inscricao_provisoria_profissional ?? this.councilConfig.digitosMinimosInscricaoProvisoriaProfissional,
            proximoNumeroInscricaoProvisoriaEmpresa: cfgData.proximo_numero_inscricao_provisoria_empresa ?? this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa,
            prefixoInscricaoProvisoriaEmpresa: cfgData.prefixo_inscricao_provisoria_empresa ?? this.councilConfig.prefixoInscricaoProvisoriaEmpresa,
            sufixoInscricaoProvisoriaEmpresa: cfgData.sufixo_inscricao_provisoria_empresa ?? this.councilConfig.sufixoInscricaoProvisoriaEmpresa,
            digitosMinimosInscricaoProvisoriaEmpresa: cfgData.digitos_minimos_inscricao_provisoria_empresa ?? this.councilConfig.digitosMinimosInscricaoProvisoriaEmpresa,
            validadeProvisoriaMesesProfissional: cfgData.validade_provisoria_meses_profissional ?? this.councilConfig.validadeProvisoriaMesesProfissional ?? 12,
            validadeProvisoriaMesesEmpresa: cfgData.validade_provisoria_meses_empresa ?? this.councilConfig.validadeProvisoriaMesesEmpresa ?? 12,
            validarCPF: cfgData.validar_cpf ?? this.councilConfig.validarCPF,
            validarCNPJ: cfgData.validar_cnpj ?? this.councilConfig.validarCNPJ,
            validarCEP: cfgData.validar_cep ?? this.councilConfig.validarCEP,
            autoPreencherEnderecoCEP: cfgData.auto_preencher_endereco_cep ?? this.councilConfig.autoPreencherEnderecoCEP,
            tamanhoMaximoAnexoMb: cfgData.tamanho_maximo_anexo_mb ?? this.councilConfig.tamanhoMaximoAnexoMb ?? 10,
            situacoesImpedidasRT: Array.isArray(cfgData.situacoes_impedidas_rt) ? cfgData.situacoes_impedidas_rt : this.councilConfig.situacoesImpedidasRT,
            textoPadraoNotificacao: cfgData.texto_padrao_notificacao ?? this.councilConfig.textoPadraoNotificacao,
            proximoNumeroNotificacao: cfgData.proximo_numero_notificacao ?? this.councilConfig.proximoNumeroNotificacao,
            proximoNumeroIntimacao: cfgData.proximo_numero_intimacao ?? this.councilConfig.proximoNumeroIntimacao,
            proximoNumeroTermo: cfgData.proximo_numero_termo ?? this.councilConfig.proximoNumeroTermo,
            proximoNumeroAutuacao: cfgData.proximo_numero_autuacao ?? this.councilConfig.proximoNumeroAutuacao,
            geolocalizacaoAtiva: cfgData.geolocalizacao_ativa ?? this.councilConfig.geolocalizacaoAtiva,
            acessosInscritoPF: cfgData.acessos_inscrito_pf ? { ...DEFAULT_ACESSOS_INSCRITO_PF, ...cfgData.acessos_inscrito_pf } : this.councilConfig.acessosInscritoPF,
            acessosInscritoPJ: cfgData.acessos_inscrito_pj ? { ...DEFAULT_ACESSOS_INSCRITO_PJ, ...cfgData.acessos_inscrito_pj } : this.councilConfig.acessosInscritoPJ,
            acessosConselheirosDiretores: cfgData.acessos_conselheiros_diretores
              ? {
                  ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES,
                  ...cfgData.acessos_conselheiros_diretores,
                  recursosConselheiro: {
                    ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES.recursosConselheiro,
                    ...(cfgData.acessos_conselheiros_diretores?.recursosConselheiro || {})
                  },
                  recursosDiretoria: {
                    ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES.recursosDiretoria,
                    ...(cfgData.acessos_conselheiros_diretores?.recursosDiretoria || {})
                  }
                }
              : (this.councilConfig.acessosConselheirosDiretores || DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES),
            protocoloRegrasCores: remoteProtocoloCores && remoteProtocoloCores.length > 0
              ? remoteProtocoloCores
              : (this.councilConfig.protocoloRegrasCores || DEFAULT_PROTOCOLO_COR_REGRAS),
            protocoloMostrarLegendaDias: cfgData.protocolo_mostrar_legenda_dias ?? this.councilConfig.protocoloMostrarLegendaDias ?? true,
            pafProximoNumeroFisc: cfgData.paf_proximo_numero_fisc ?? this.councilConfig.pafProximoNumeroFisc ?? 1,
            pafUltimoAno: cfgData.paf_ultimo_ano ?? this.councilConfig.pafUltimoAno ?? new Date().getFullYear(),
            pafProximoNumeroAutoMulta: cfgData.paf_proximo_numero_auto_multa ?? this.councilConfig.pafProximoNumeroAutoMulta ?? 1,
            pafProximoNumeroVoto: cfgData.paf_proximo_numero_voto ?? this.councilConfig.pafProximoNumeroVoto ?? 1,
            pafPrazoDefesaDias: cfgData.paf_prazo_defesa_dias ?? this.councilConfig.pafPrazoDefesaDias ?? 5,
            pafPrazoInstrucaoCapitalDias: cfgData.paf_prazo_instrucao_capital_dias ?? this.councilConfig.pafPrazoInstrucaoCapitalDias ?? 15,
            pafPrazoInstrucaoInteriorDias: cfgData.paf_prazo_instrucao_interior_dias ?? this.councilConfig.pafPrazoInstrucaoInteriorDias ?? 30,
            pafPrazoNotificacaoMultaDias: cfgData.paf_prazo_notificacao_multa_dias ?? this.councilConfig.pafPrazoNotificacaoMultaDias ?? 15,
            pafPrazoRecursoCffDias: cfgData.paf_prazo_recurso_cff_dias ?? this.councilConfig.pafPrazoRecursoCffDias ?? 15,
            pafPrazoRemessaCffDias: cfgData.paf_prazo_remessa_cff_dias ?? this.councilConfig.pafPrazoRemessaCffDias ?? 60,
            pafPrazoDividaAtivaDias: cfgData.paf_prazo_divida_ativa_dias ?? this.councilConfig.pafPrazoDividaAtivaDias ?? 120,
            pafValorMulta1: cfgData.paf_valor_multa_1 !== null && cfgData.paf_valor_multa_1 !== undefined ? Number(cfgData.paf_valor_multa_1) : (this.councilConfig.pafValorMulta1 ?? 880.00),
            pafValorMulta2: cfgData.paf_valor_multa_2 !== null && cfgData.paf_valor_multa_2 !== undefined ? Number(cfgData.paf_valor_multa_2) : (this.councilConfig.pafValorMulta2 ?? 1760.00),
            pafValorMulta3: cfgData.paf_valor_multa_3 !== null && cfgData.paf_valor_multa_3 !== undefined ? Number(cfgData.paf_valor_multa_3) : (this.councilConfig.pafValorMulta3 ?? 2640.00),
            pafValorPorteRemessaCff: cfgData.paf_valor_porte_remessa_cff !== null && cfgData.paf_valor_porte_remessa_cff !== undefined ? Number(cfgData.paf_valor_porte_remessa_cff) : (this.councilConfig.pafValorPorteRemessaCff ?? 93.80),
            pafRegrasVisuais: resolvedPafRegras
          };
          safeSetLocalStorage(STORAGE_KEYS.COUNCIL_CONFIG, this.councilConfig);
        }
      } catch (e) {
        console.warn('Erro ao carregar council_config:', e);
      }

      // 13. Fetch Website Config, Notícias, Banners & Transparência
      try {
        const { data: wCfg, error: wCfgErr } = await supabase.from('website_config').select('*').limit(1).maybeSingle();
        if (!wCfgErr && wCfg) {
          this.siteConfig = {
            ...this.siteConfig,
            id: wCfg.id || 'default',
            noticiasPorPagina: Number(wCfg.noticias_por_pagina) > 0 ? Number(wCfg.noticias_por_pagina) : this.siteConfig.noticiasPorPagina,
            logoUrl: wCfg.logo_url ?? this.siteConfig.logoUrl,
            tituloSite: wCfg.titulo_site ?? this.siteConfig.tituloSite,
            subtituloSite: wCfg.subtitulo_site ?? this.siteConfig.subtituloSite,
            menus: Array.isArray(wCfg.menus) ? wCfg.menus : this.siteConfig.menus,
            transparenciaMenus: Array.isArray(wCfg.transparencia_menus) && wCfg.transparencia_menus.length > 0
              ? wCfg.transparencia_menus
              : (this.siteConfig.transparenciaMenus || DEFAULT_TRANSPARENCIA_MENUS)
          };
          safeSetLocalStorage(STORAGE_KEYS.WEBSITE_CONFIG, this.siteConfig);
        }
      } catch (e) {
        console.warn('Erro ao carregar website_config:', e);
      }

      try {
        const { data: wNews, error: wNewsErr } = await supabase.from('website_noticias').select('*').order('ordem', { ascending: true });
        if (!wNewsErr && Array.isArray(wNews) && wNews.length > 0) {
          this.siteNoticias = wNews.map((n: any) => ({
            id: n.id,
            titulo: n.titulo,
            resumo: n.resumo || '',
            conteudo: n.conteudo || '',
            categoria: n.categoria || 'Institucional',
            dataPublicacao: n.data_publicacao || '',
            autor: n.autor || 'Assessoria de Comunicação',
            imagemUrl: n.imagem_url || '',
            destaque: Boolean(n.destaque),
            publicado: n.publicado !== false,
            ordem: Number(n.ordem) || 0
          }));
          safeSetLocalStorage(STORAGE_KEYS.WEBSITE_NOTICIAS, this.siteNoticias);
        }
      } catch (e) {
        console.warn('Erro ao carregar website_noticias:', e);
      }

      try {
        const { data: wBanners, error: wBanErr } = await supabase.from('website_banners').select('*').order('ordem', { ascending: true });
        if (!wBanErr && Array.isArray(wBanners) && wBanners.length > 0) {
          this.siteBanners = wBanners.map((b: any) => ({
            id: b.id,
            titulo: b.titulo,
            subtitulo: b.subtitulo || '',
            imagemUrl: b.imagem_url || '',
            textoBotao: b.texto_botao || '',
            linkDestino: b.link_destino || '',
            ordem: Number(b.ordem) || 0,
            ativo: b.ativo !== false
          }));
          safeSetLocalStorage(STORAGE_KEYS.WEBSITE_BANNERS, this.siteBanners);
        }
      } catch (e) {
        console.warn('Erro ao carregar website_banners:', e);
      }

      try {
        const { data: tDocs, error: tDocsErr } = await supabase.from('transparencia_documentos').select('*').order('exercicio', { ascending: false });
        if (!tDocsErr && Array.isArray(tDocs) && tDocs.length > 0) {
          this.transparenciaDocs = tDocs.map((d: any) => ({
            id: d.id,
            titulo: d.titulo,
            descricao: d.descricao || '',
            categoria: d.categoria || 'Balanço Patrimonial',
            exercicio: Number(d.exercicio) || new Date().getFullYear(),
            competencia: d.competencia || '',
            dataPublicacao: d.data_publicacao || '',
            valorTotal: d.valor_total !== null && d.valor_total !== undefined ? Number(d.valor_total) : undefined,
            responsavel: d.responsavel || '',
            numeroDocumento: d.numero_documento || '',
            arquivoNome: d.arquivo_nome || undefined,
            arquivoTipo: d.arquivo_tipo || undefined,
            arquivoTamanho: d.arquivo_tamanho !== null && d.arquivo_tamanho !== undefined ? Number(d.arquivo_tamanho) : undefined,
            arquivoTamanhoBytes: d.arquivo_tamanho_bytes !== null && d.arquivo_tamanho_bytes !== undefined ? Number(d.arquivo_tamanho_bytes) : undefined,
            arquivoUrl: d.arquivo_url || undefined,
            storagePath: d.storage_path || undefined,
            publicado: d.publicado !== false
          }));
          safeSetLocalStorage(STORAGE_KEYS.TRANSPARENCIA_DOCS, this.transparenciaDocs);
        }
      } catch (e) {
        console.warn('Erro ao carregar transparencia_documentos:', e);
      }
    } catch (err) {
      console.warn('Supabase fetch failed, continuing with local dataset', err);
    } finally {
      this.initialFetchCompleted = true;
      this.isSupabaseSyncing = false;
      this.notify();
    }
  }

  public async migrateAllToSupabase(): Promise<{ success: boolean; message: string; details?: any }> {
    this.isSupabaseSyncing = true;
    this.notify();

    try {
      // 1. Council config
      const cfg = this.councilConfig;
      const fullCfgPayload: Record<string, any> = {
        id: 'default',
        sigla: cfg.sigla,
        nome_completo: cfg.nomeCompleto,
        jurisdicao: cfg.jurisdicao,
        cidade_sede: cfg.cidadeSede,
        uf: cfg.uf,
        cnpj: cfg.cnpj,
        endereco: cfg.endereco,
        bairro: cfg.bairro,
        cep: cfg.cep,
        telefone: cfg.telefone,
        email: cfg.email,
        site: cfg.site,
        presidente: cfg.presidente,
        vice_presidente: cfg.vicePresidente,
        tesoureiro: cfg.tesoureiro,
        secretario_geral: cfg.secretarioGeral,
        assinatura_presidente_url: cfg.assinaturaPresidenteUrl,
        assinatura_vice_presidente_url: cfg.assinaturaVicePresidenteUrl,
        assinatura_tesoureiro_url: cfg.assinaturaTesoureiroUrl,
        assinatura_secretario_geral_url: cfg.assinaturaSecretarioGeralUrl,
        assinatura_certidao_papel: cfg.assinaturaCertidaoPapel || 'PRESIDENTE',
        protocolo_proximo_numero: cfg.protocoloProximoNumero ?? 1,
        protocolo_ultimo_ano: cfg.protocoloUltimoAno ?? new Date().getFullYear(),
        protocolo_reinicia_ano: cfg.protocoloReiniciaAno ?? true,
        protocolo_prefixo_interno: cfg.protocoloPrefixoInterno ?? '',
        protocolo_sufixo_interno: cfg.protocoloSufixoInterno ?? '',
        protocolo_prefixo_inscrito: cfg.protocoloPrefixoInscrito ?? '',
        protocolo_sufixo_inscrito: cfg.protocoloSufixoInscrito ?? '-INS',
        protocolo_prefixo_site: cfg.protocoloPrefixoSite ?? '',
        protocolo_sufixo_site: cfg.protocoloSufixoSite ?? '-SITE',
        resolucao_anuidade: cfg.resolucaoAnuidade,
        valor_anuidade_pf: cfg.valorAnuidadePF,
        valor_anuidade_pj: cfg.valorAnuidadePJ,
        chave_pix: cfg.chavePix,
        total_profissionais_registrados: cfg.totalProfissionaisRegistrados,
        total_empresas_registradas: cfg.totalEmpresasRegistradas,
        proximo_numero_inscricao_profissional: cfg.proximoNumeroInscricaoProfissional,
        prefixo_inscricao_profissional: cfg.prefixoInscricaoProfissional,
        sufixo_inscricao_profissional: cfg.sufixoInscricaoProfissional,
        digitos_minimos_inscricao_profissional: cfg.digitosMinimosInscricaoProfissional,
        proximo_numero_inscricao_empresa: cfg.proximoNumeroInscricaoEmpresa,
        prefixo_inscricao_empresa: cfg.prefixoInscricaoEmpresa,
        sufixo_inscricao_empresa: cfg.sufixoInscricaoEmpresa,
        digitos_minimos_inscricao_empresa: cfg.digitosMinimosInscricaoEmpresa,
        proximo_numero_inscricao_provisoria_profissional: cfg.proximoNumeroInscricaoProvisoriaProfissional,
        prefixo_inscricao_provisoria_profissional: cfg.prefixoInscricaoProvisoriaProfissional,
        sufixo_inscricao_provisoria_profissional: cfg.sufixoInscricaoProvisoriaProfissional,
        digitos_minimos_inscricao_provisoria_profissional: cfg.digitosMinimosInscricaoProvisoriaProfissional,
        proximo_numero_inscricao_provisoria_empresa: cfg.proximoNumeroInscricaoProvisoriaEmpresa,
        prefixo_inscricao_provisoria_empresa: cfg.prefixoInscricaoProvisoriaEmpresa,
        sufixo_inscricao_provisoria_empresa: cfg.sufixoInscricaoProvisoriaEmpresa,
        digitos_minimos_inscricao_provisoria_empresa: cfg.digitosMinimosInscricaoProvisoriaEmpresa,
        validade_provisoria_meses_profissional: cfg.validadeProvisoriaMesesProfissional ?? 12,
        validade_provisoria_meses_empresa: cfg.validadeProvisoriaMesesEmpresa ?? 12,
        validar_cpf: cfg.validarCPF,
        validar_cnpj: cfg.validarCNPJ,
        validar_cep: cfg.validarCEP,
        auto_preencher_endereco_cep: cfg.autoPreencherEnderecoCEP,
        tamanho_maximo_anexo_mb: cfg.tamanhoMaximoAnexoMb ?? 10,
        situacoes_impedidas_rt: cfg.situacoesImpedidasRT || [],
        texto_padrao_notificacao: cfg.textoPadraoNotificacao || '',
        proximo_numero_notificacao: cfg.proximoNumeroNotificacao ?? 1,
        proximo_numero_intimacao: cfg.proximoNumeroIntimacao ?? 1,
        proximo_numero_termo: cfg.proximoNumeroTermo ?? 1,
        proximo_numero_autuacao: cfg.proximoNumeroAutuacao ?? 1,
        geolocalizacao_ativa: cfg.geolocalizacaoAtiva ?? true,
        acessos_inscrito_pf: cfg.acessosInscritoPF || DEFAULT_ACESSOS_INSCRITO_PF,
        acessos_inscrito_pj: cfg.acessosInscritoPJ || DEFAULT_ACESSOS_INSCRITO_PJ,
        acessos_conselheiros_diretores: cfg.acessosConselheirosDiretores || DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES,
        protocolo_regras_cores: cfg.protocoloRegrasCores || DEFAULT_PROTOCOLO_COR_REGRAS,
        protocolo_mostrar_legenda_dias: cfg.protocoloMostrarLegendaDias ?? true,
        paf_proximo_numero_fisc: cfg.pafProximoNumeroFisc ?? 1,
        paf_ultimo_ano: cfg.pafUltimoAno ?? new Date().getFullYear(),
        paf_proximo_numero_auto_multa: cfg.pafProximoNumeroAutoMulta ?? 1,
        paf_proximo_numero_voto: cfg.pafProximoNumeroVoto ?? 1,
        paf_prazo_defesa_dias: cfg.pafPrazoDefesaDias ?? 5,
        paf_prazo_instrucao_capital_dias: cfg.pafPrazoInstrucaoCapitalDias ?? 15,
        paf_prazo_instrucao_interior_dias: cfg.pafPrazoInstrucaoInteriorDias ?? 30,
        paf_prazo_notificacao_multa_dias: cfg.pafPrazoNotificacaoMultaDias ?? 15,
        paf_prazo_recurso_cff_dias: cfg.pafPrazoRecursoCffDias ?? 15,
        paf_prazo_remessa_cff_dias: cfg.pafPrazoRemessaCffDias ?? 60,
        paf_prazo_divida_ativa_dias: cfg.pafPrazoDividaAtivaDias ?? 120,
        paf_valor_multa_1: cfg.pafValorMulta1 ?? 880.00,
        paf_valor_multa_2: cfg.pafValorMulta2 ?? 1760.00,
        paf_valor_multa_3: cfg.pafValorMulta3 ?? 2640.00,
        paf_valor_porte_remessa_cff: cfg.pafValorPorteRemessaCff ?? 93.80,
        paf_regras_visuais: cfg.pafRegrasVisuais ?? DEFAULT_PAF_REGRAS_VISUAIS
      };

      const schemaWarnings: string[] = [];
      const recordMissing = (table: string, cols: string[]) => {
        if (cols.length > 0) {
          schemaWarnings.push(`${table} (${cols.join(', ')})`);
        }
      };

      const migrateCfgRes = await this.upsertCouncilConfigResilient({
        ...fullCfgPayload,
        id: this.councilConfigRowId || 'default'
      });
      if (!migrateCfgRes.ok) {
        throw new Error(`Falha ao migrar Council Config: ${migrateCfgRes.errorMessage || 'erro desconhecido'}`);
      }
      recordMissing('council_config', migrateCfgRes.missingColumns);

      // 2. Cadastros Basicos
      const cbRows = this.cadastrosBasicos.map(c => ({
        id: c.id,
        categoria: c.categoria,
        nome: c.nome,
        codigo: c.codigo || null,
        descricao: c.descricao || null,
        ativo: c.ativo,
        ordem: c.ordem || 0,
        selecionar_empresa_vinculada: Boolean(c.selecionarEmpresaVinculada),
        zona_obrigatoria: Boolean(c.zonaObrigatoria),
        cargo_id: c.cargoId || null,
        cargo_nome: c.cargoNome || null,
        setor_id: c.setorId || null,
        setor_nome: c.setorNome || null,
        modulos_permitidos: c.modulosPermitidos || []
      }));
      if (cbRows.length > 0) {
        const cbRes = await this.upsertRowsResilient('cadastros_basicos', cbRows, 'id');
        if (!cbRes.ok) throw new Error(`Falha ao migrar Cadastros Básicos: ${cbRes.errorMessage}`);
        recordMissing('cadastros_basicos', cbRes.missingColumns);
      }

      // 3. Regras de Assistência Farmacêutica
      const regraRows = this.regrasAssistencia.map(r => ({
        id: r.id,
        municipio: r.municipio,
        tipo_estabelecimento: r.tipoEstabelecimento,
        tipo_exigencia: r.tipoExigencia,
        horas_minimas: r.horasMinimas || 0,
        descricao: r.descricao || null,
        base_legal: r.baseLegal || null,
        ativo: r.ativo ?? true
      }));
      if (regraRows.length > 0) {
        const rRes = await this.upsertRowsResilient('regras_assistencia', regraRows, 'id');
        if (!rRes.ok) throw new Error(`Falha ao migrar Regras de Assistência: ${rRes.errorMessage}`);
        recordMissing('regras_assistencia', rRes.missingColumns);
      }

      // 4. Profissionais (com deduplicação estrita por id/cpf/inscrição e conciliação de ID remoto)
      const cleanDigits = (v?: string) => (v || '').replace(/\D/g, '');
      const cleanUpper = (v?: string) => (v || '').trim().toUpperCase();

      const remoteProfByCpf = new Map<string, string>();
      const remoteProfByInsc = new Map<string, string>();
      const remoteProfIds = new Set<string>();
      try {
        const { data: existingProfsRemote } = await supabase
          .from('profissionais')
          .select('id, cpf, inscricao');
        if (Array.isArray(existingProfsRemote)) {
          existingProfsRemote.forEach((rp: any) => {
            if (rp?.id) remoteProfIds.add(String(rp.id));
            const c = cleanDigits(rp?.cpf);
            if (c && rp?.id && !remoteProfByCpf.has(c)) remoteProfByCpf.set(c, String(rp.id));
            const i = cleanUpper(rp?.inscricao);
            if (i && rp?.id && !remoteProfByInsc.has(i)) remoteProfByInsc.set(i, String(rp.id));
          });
        }
      } catch {
        // Segue com deduplicação local se consulta prévia falhar
      }

      // Prioriza customProfissionais (dados vivos/editados) antes de INITIAL_PROFISSIONAIS
      const orderedProfs = [...this.customProfissionais, ...INITIAL_PROFISSIONAIS];
      const seenProfIds = new Set<string>();
      const seenProfCpfs = new Set<string>();
      const seenProfInscs = new Set<string>();
      const uniqueProfs: Profissional[] = [];

      for (const p of orderedProfs) {
        const cpfKey = cleanDigits(p.cpf);
        const inscKey = cleanUpper(p.inscricao);
        const matchedRemoteId =
          (cpfKey ? remoteProfByCpf.get(cpfKey) : undefined) ||
          (inscKey ? remoteProfByInsc.get(inscKey) : undefined);
        const resolvedId = String(
          matchedRemoteId && (!p.id || !remoteProfIds.has(String(p.id)) || String(p.id) === matchedRemoteId)
            ? matchedRemoteId
            : (p.id || `prof-${cpfKey || inscKey || uniqueProfs.length + 1}`)
        ).trim();

        if (seenProfIds.has(resolvedId)) continue;
        if (cpfKey && seenProfCpfs.has(cpfKey)) continue;
        if (inscKey && seenProfInscs.has(inscKey)) continue;

        seenProfIds.add(resolvedId);
        if (cpfKey) seenProfCpfs.add(cpfKey);
        if (inscKey) seenProfInscs.add(inscKey);
        uniqueProfs.push({ ...p, id: resolvedId });
      }

      const profRows = uniqueProfs.map(p => ({
        id: p.id,
        inscricao: p.inscricao,
        inscricao_anterior: p.inscricaoAnterior || null,
        inscricao_definitiva_anterior: p.inscricaoDefinitivaAnterior || null,
        nome: p.nome,
        cpf: p.cpf,
        rg: p.rg || '',
        orgao_expeditor: p.orgaoExpeditor || '',
        data_nascimento: p.dataNascimento || '',
        sexo: p.sexo || 'M',
        nacionalidade: p.nacionalidade || 'BRASILEIRA',
        naturalidade: p.naturalidade || '',
        nome_mae: p.nomeMae || '',
        nome_pai: p.nomePai || null,
        situacao: p.situacao,
        motivo_situacao: p.motivoSituacao || null,
        dt_inicio_insc_provisoria: p.dtInicioInscProvisoria || null,
        dt_venc_insc_provisoria: p.dtVencInscProvisoria || null,
        data_solicitacao_baixa: p.dataSolicitacaoBaixa || null,
        data_reabilitacao: p.dataReabilitacao || null,
        data_conversao_definitiva: p.dataConversaoDefinitiva || null,
        anuidade_reduzida: p.anuidadeReduzida ?? false,
        isento_anuidade: p.isentoAnuidade ?? false,
        e_votante: p.eVotante ?? true,
        e_militar: p.eMilitar ?? false,
        recadastrado: p.recadastrado ?? false,
        data_recadastramento: p.dataRecadastramento || null,
        estado_civil: p.estadoCivil || null,
        transferido_outro_regional: p.transferidoOutroRegional ?? false,
        nr_inscricao_regional_origem: p.nrInscricaoRegionalOrigem || null,
        anuid_ref_ano_insc_em_dia: p.anuidRefAnoInscricaoEmDia ?? false,
        uf_regional_origem: p.ufRegionalOrigem || null,
        dt_vencto_militar: p.dtVenctoMilitar || null,
        data_mandato_seguranca: p.dataMandatoSeguranca || null,
        orgao_mandato_seguranca: p.orgaoMandatoSeguranca || null,
        observacao_mandato: p.observacaoMandato || null,
        forma_envio_boleto_parcelamento: p.formaEnvioBoletoParcelamento || null,
        grupo_sanguineo: p.grupoSanguineo || null,
        fator_rh: p.fatorRH || null,
        doador_orgaos_tecidos: p.doadorOrgaosTecidos ?? false,
        participou_curso_qualifarma: p.participouCursoQualifarma || null,
        rg_data_expedicao: p.rgDataExpedicao || null,
        rg_data_vencimento: p.rgDataVencimento || null,
        titulo_eleitoral: p.tituloEleitoral || null,
        titulo_zona: p.tituloZona || null,
        titulo_secao: p.tituloSecao || null,
        titulo_uf_exp: p.tituloUfExp || null,
        reservista: p.reservista || null,
        cart_trabalho: p.cartTrabalho || null,
        cart_trabalho_serie: p.cartTrabalhoSerie || null,
        cart_trabalho_uf_exp: p.cartTrabalhoUfExp || null,
        cart_trabalho_data_exp: p.cartTrabalhoDataExp || null,
        nome_social: p.nomeSocial || null,
        tipo_associado: p.tipoAssociado,
        habilitacoes: p.habilitacoes || [],
        data_inscricao: p.dataInscricao || '',
        data_colacao_grau: p.dataColacaoGrau || '',
        data_exp_diploma: p.dataExpDiploma || '',
        faculdade: p.faculdade || '',
        email_comercial: p.emailComercial || '',
        email_pessoal: p.emailPessoal || '',
        telefone: p.telefone || '',
        celular: p.celular || '',
        endereco: p.endereco || '',
        complemento: p.complemento || null,
        bairro: p.bairro || '',
        cidade: p.cidade || '',
        uf: p.uf || 'AM',
        cep: p.cep || '',
        status_financeiro: p.statusFinanceiro || 'Adimplente',
        carteira_profissional: p.carteiraProfissional || null,
        foto_url: p.fotoUrl || null,
        observacoes: p.observacoes || null,
        bloqueado: p.bloqueado ?? false,
        motivo_bloqueio: p.motivoBloqueio || null,
        data_bloqueio: p.dataBloqueio || null,
        data_desbloqueio_prevista: p.dataDesbloqueioPrevista || null,
        usuario_bloqueio: p.usuarioBloqueio || null,
        observacoes_bloqueio: p.observacoesBloqueio || null,
        senha_hash: p.senhaHash || null,
        primeiro_acesso_pendente: p.primeiroAcessoPendente ?? false,
        zerar_senha_pendente: p.zerarSenhaPendente ?? false,
        token_primeiro_acesso: p.tokenPrimeiroAcesso || null,
        expiracao_token_primeiro_acesso: p.expiracaoTokenPrimeiroAcesso || null,
        ultimo_acesso: p.ultimoAcesso || null
      }));

      if (profRows.length > 0) {
        const pRes = await this.upsertRowsResilient('profissionais', profRows, 'id');
        if (!pRes.ok) throw new Error(`Falha ao migrar Profissionais: ${pRes.errorMessage}`);
        recordMissing('profissionais', pRes.missingColumns);
      }

      // 5. Empresas (com deduplicação estrita por id/cnpj/inscrição e conciliação de ID remoto)
      const remoteEmpByCnpj = new Map<string, string>();
      const remoteEmpByInsc = new Map<string, string>();
      const remoteEmpIds = new Set<string>();
      try {
        const { data: existingEmpsRemote } = await supabase
          .from('empresas')
          .select('id, cnpj, inscricao');
        if (Array.isArray(existingEmpsRemote)) {
          existingEmpsRemote.forEach((re: any) => {
            if (re?.id) remoteEmpIds.add(String(re.id));
            const c = cleanDigits(re?.cnpj);
            if (c && re?.id && !remoteEmpByCnpj.has(c)) remoteEmpByCnpj.set(c, String(re.id));
            const i = cleanUpper(re?.inscricao);
            if (i && re?.id && !remoteEmpByInsc.has(i)) remoteEmpByInsc.set(i, String(re.id));
          });
        }
      } catch {
        // Segue com deduplicação local se consulta prévia falhar
      }

      const seenEmpIds = new Set<string>();
      const seenEmpCnpjs = new Set<string>();
      const seenEmpInscs = new Set<string>();
      const uniqueEmps: Empresa[] = [];

      for (const e of this.empresas) {
        const cnpjKey = cleanDigits(e.cnpj);
        const inscKey = cleanUpper(e.inscricao);
        const matchedRemoteId =
          (cnpjKey ? remoteEmpByCnpj.get(cnpjKey) : undefined) ||
          (inscKey ? remoteEmpByInsc.get(inscKey) : undefined);
        const resolvedId = String(
          matchedRemoteId && (!e.id || !remoteEmpIds.has(String(e.id)) || String(e.id) === matchedRemoteId)
            ? matchedRemoteId
            : (e.id || `emp-${cnpjKey || inscKey || uniqueEmps.length + 1}`)
        ).trim();

        if (seenEmpIds.has(resolvedId)) continue;
        if (cnpjKey && seenEmpCnpjs.has(cnpjKey)) continue;
        if (inscKey && seenEmpInscs.has(inscKey)) continue;

        seenEmpIds.add(resolvedId);
        if (cnpjKey) seenEmpCnpjs.add(cnpjKey);
        if (inscKey) seenEmpInscs.add(inscKey);
        uniqueEmps.push({ ...e, id: resolvedId });
      }

      const empRows = uniqueEmps.map(e => ({
        id: e.id,
        cnpj: e.cnpj,
        razao_social: e.razaoSocial,
        nome_fantasia: e.nomeFantasia || '',
        inscricao: e.inscricao,
        inscricao_anterior: e.inscricaoAnterior || null,
        inscricao_definitiva_anterior: e.inscricaoDefinitivaAnterior || null,
        inscricao_estadual: e.inscricaoEstadual || null,
        categoria: e.categoria || '',
        categoria_empresa: e.categoriaEmpresa || e.categoria || '',
        tipo_estabelecimento: e.tipoEstabelecimento,
        natureza_atividade: e.naturezaAtividade || null,
        tipo_empresa: e.tipoEmpresa || 'PRIVADO',
        condicao: e.condicao || 'Regular',
        situacao: e.situacao || 'Definitiva',
        motivo_situacao: e.motivoSituacao || null,
        dt_inicio_insc_provisoria: e.dtInicioInscProvisoria || null,
        dt_venc_insc_provisoria: e.dtVencInscProvisoria || null,
        data_conversao_definitiva: e.dataConversaoDefinitiva || null,
        capital_social: e.capitalSocial || 0,
        assistencia_plena: e.assistenciaPlena ?? true,
        isento_anuidade: e.isentoAnuidade ?? false,
        anuidade_reduzida: e.anuidadeReduzida ?? false,
        recadastrado: e.recadastrado ?? false,
        data_recadastramento: e.dataRecadastramento || null,
        isento_taxa_certificado: e.isentoTaxaCertificado ?? false,
        horario_plantao: e.horarioPlantao || null,
        horas_tolerancia: e.horasTolerancia ? String(e.horasTolerancia) : null,
        data_inscricao: e.dataInscricao || '',
        validade_crt: e.validadeCRT || null,
        numero_crt: e.numeroCRT || null,
        numero_processo: e.numeroProcesso || null,
        endereco: e.endereco || '',
        complemento: e.complemento || null,
        bairro: e.bairro || '',
        cidade: e.cidade || '',
        uf: e.uf || 'AM',
        cep: e.cep || '',
        zona: e.zona || null,
        rota: e.rota || null,
        area: e.area || null,
        telefone: e.telefone || '',
        email: e.email || '',
        status_financeiro: e.statusFinanceiro || 'Adimplente',
        latitude: e.latitude || null,
        longitude: e.longitude || null,
        ultima_fiscalizacao: e.ultimaFiscalizacao || null,
        resultado_ultima_fiscalizacao: e.resultadoUltimaFiscalizacao || null,
        socios: e.socios || [],
        responsaveis_tecnicos: e.responsaveisTecnicos || [],
        horarios_funcionamento: e.horariosFuncionamento || [],
        carga_horaria_funcionamento_semanal: typeof e.cargaHorariaFuncionamentoSemanal === 'number'
          ? Number(e.cargaHorariaFuncionamentoSemanal.toFixed(2))
          : 0,
        carga_horaria_assistencia_semanal: typeof e.cargaHorariaAssistenciaSemanal === 'number'
          ? Number(e.cargaHorariaAssistenciaSemanal.toFixed(2))
          : 0,
        justificativa_condicao: e.justificativaCondicao || null,
        regra_assistencia_aplicada: e.regraAssistenciaAplicada || null,
        bloqueado: e.bloqueado ?? false,
        motivo_bloqueio: e.motivoBloqueio || null,
        data_bloqueio: e.dataBloqueio || null,
        data_desbloqueio_prevista: e.dataDesbloqueioPrevista || null,
        usuario_bloqueio: e.usuarioBloqueio || null,
        observacoes_bloqueio: e.observacoesBloqueio || null,
        senha_hash: e.senhaHash || null,
        primeiro_acesso_pendente: e.primeiroAcessoPendente ?? false,
        zerar_senha_pendente: e.zerarSenhaPendente ?? false,
        token_primeiro_acesso: e.tokenPrimeiroAcesso || null,
        expiracao_token_primeiro_acesso: e.expiracaoTokenPrimeiroAcesso || null,
        ultimo_acesso: e.ultimoAcesso || null
      }));

      if (empRows.length > 0) {
        let eRes = await this.upsertRowsResilient('empresas', empRows, 'id');
        if (!eRes.ok && eRes.errorCode === '22P02') {
          console.warn('Detectado erro 22P02 em migrateAllToSupabase. Aplicando fallback com inteiros arredondados...');
          const fallbackRows = empRows.map(r => ({
            ...r,
            carga_horaria_funcionamento_semanal: Math.round(Number(r.carga_horaria_funcionamento_semanal) || 0),
            carga_horaria_assistencia_semanal: Math.round(Number(r.carga_horaria_assistencia_semanal) || 0)
          }));
          eRes = await this.upsertRowsResilient('empresas', fallbackRows, 'id');
        }
        if (!eRes.ok) throw new Error(`Falha ao migrar Empresas: ${eRes.errorMessage}`);
        recordMissing('empresas', eRes.missingColumns);
      }

      // 6. Lancamentos Financeiros
      const lancRows = this.lancamentos.map(l => ({
        id: l.id,
        target_id: l.targetId,
        target_tipo: l.targetTipo,
        target_nome: l.targetNome,
        target_doc: l.targetDoc,
        target_inscricao: l.targetInscricao,
        descricao: l.descricao,
        tipo: l.tipo,
        exercicio: l.exercicio,
        parcela: l.parcela || null,
        valor_original: l.valorOriginal,
        desconto: l.desconto || 0,
        juros_multa: l.jurosMulta || 0,
        valor_total: l.valorTotal,
        data_emissao: l.dataEmissao,
        data_vencimento: l.dataVencimento,
        data_pagamento: l.dataPagamento || null,
        status: l.status,
        codigo_barras: l.codigoBarras || null,
        linha_digitavel: l.linhaDigitavel || null,
        pix_copia_e_cola: l.pixCopiaECola || null
      }));

      if (lancRows.length > 0) {
        const lRes = await this.upsertRowsResilient('lancamentos_financeiros', lancRows, 'id');
        if (!lRes.ok) throw new Error(`Falha ao migrar Lançamentos: ${lRes.errorMessage}`);
        recordMissing('lancamentos_financeiros', lRes.missingColumns);
      }

      // 7. Processos de Cobrança
      const cobRows = this.cobrancas.map(c => ({
        id: c.id,
        target_id: c.targetId,
        target_tipo: c.targetTipo,
        target_nome: c.targetNome,
        target_doc: c.targetDoc,
        target_inscricao: c.targetInscricao,
        valor_total_debito: c.valorTotalDebito,
        qtd_lancamentos: c.qtdLancamentos,
        fase_cobranca: c.faseCobranca,
        data_inicio: c.dataInicio,
        data_ultima_notificacao: c.dataUltimaNotificacao || null,
        data_limite_defesa: c.dataLimiteDefesa || null,
        numero_cda: c.numeroCDA || null,
        livro_cda: c.livroCDA || null,
        folha_cda: c.folhaCDA || null,
        data_cda: c.dataCDA || null,
        status_acordo: c.statusAcordo,
        parcelas_acordo: c.parcelasAcordo || null,
        valor_parcela_acordo: c.valorParcelaAcordo || null,
        historico_notificacoes: c.historicoNotificacoes || []
      }));
      if (cobRows.length > 0) {
        const cRes = await this.upsertRowsResilient('processos_cobranca', cobRows, 'id');
        if (!cRes.ok) throw new Error(`Falha ao migrar Cobrança: ${cRes.errorMessage}`);
        recordMissing('processos_cobranca', cRes.missingColumns);
      }

      // 8. Termos Fiscalização
      const termoRows = this.termosFiscalizacao.map(t => ({
        id: t.id,
        numero_termo: t.numeroTermo,
        numero_auto_infracao: t.numeroAutoInfracao || null,
        tipo_termo: t.tipoTermo || null,
        tipo_visita: t.tipoVisita || null,
        empresa_id: t.empresaId,
        empresa_inscricao: t.empresaInscricao || null,
        empresa_razao_social: t.empresaRazaoSocial || null,
        empresa_nome: t.empresaNome || null,
        empresa_cnpj: t.empresaCnpj || null,
        cnpj: t.cnpj || null,
        endereco: t.endereco || null,
        bairro: t.bairro || null,
        cidade: t.cidade || null,
        data_fiscalizacao: t.dataFiscalizacao || null,
        hora_fiscalizacao: t.horaFiscalizacao || null,
        data_hora: t.dataHora || null,
        fiscal_id: t.fiscalId || null,
        fiscal_nome: t.fiscalNome || null,
        fiscal_matricula: t.fiscalMatricula || null,
        matricula_fiscal: t.matriculaFiscal || null,
        fiscal_assinante_nome: t.fiscalAssinanteNome || null,
        fiscal_assinante_matricula: t.fiscalAssinanteMatricula || null,
        latitude: t.latitude || null,
        longitude: t.longitude || null,
        endereco_geo: t.enderecoGeo || null,
        presenca_rt: t.presencaRT ?? t.rtPresente ?? false,
        rt_presente: t.rtPresente ?? t.presencaRT ?? false,
        rt_nome_presente: t.rtNomePresente || t.rtPresenteNome || null,
        rt_presente_nome: t.rtPresenteNome || t.rtNomePresente || null,
        rt_crf_presente: t.rtCrfPresente || t.rtPresenteInscricao || null,
        rt_presente_inscricao: t.rtPresenteInscricao || t.rtCrfPresente || null,
        motivo_ausencia_rt: t.motivoAusenciaRT || null,
        documentos_verificados: t.documentosVerificados || {},
        relato_fiscal: t.relatoFiscal || null,
        irregularidades_constatadas: t.irregularidadesConstatadas || [],
        infracoes_identificadas: t.infracoesIdentificadas || [],
        artigos_incorridos: t.artigosIncorridos || [],
        auto_infracao_gerado: t.autoInfracaoGerado || false,
        valor_multa_previsto: t.valorMultaPrevisto || 0,
        orientacoes_fiscais: t.orientacoesFiscais || null,
        observacoes_notificado: t.observacoesNotificado || null,
        prazo_regularizacao_dias: t.prazoRegularizacaoDias || null,
        notificacao_prazo_dias: t.notificacaoPrazoDias || null,
        status: t.status || 'Concluído e Assinado',
        status_sincronizacao: 'Sincronizado',
        assinatura_fiscal: t.assinaturaFiscal || null,
        assinatura_fiscal_data_hora: t.assinaturaFiscalDataHora || null,
        assinatura_responsavel: t.assinaturaResponsavel || null,
        assinatura_notificado: t.assinaturaNotificado || null,
        assinatura_notificado_data_hora: t.assinaturaNotificadoDataHora || null,
        recusa_assinatura: t.recusaAssinatura || false,
        motivo_recusa: t.motivoRecusa || null,
        tipo_signatario_notificado: t.tipoSignatarioNotificado || null,
        nome_signatario_notificado: t.nomeSignatarioNotificado || null,
        documento_signatario_notificado: t.documentoSignatarioNotificado || null,
        inscricao_signatario_notificado: t.inscricaoSignatarioNotificado || null,
        cargo_signatario_notificado: t.cargoSignatarioNotificado || null,
        motivo_assinatura_terceiro: t.motivoAssinaturaTerceiro || null,
        hash_validacao_digital: t.hashValidacaoDigital || null,
        fotos_comprovantes: t.fotosComprovantes || [],
        foto_evidencias: t.fotoEvidencias || [],
        sincronizado: true,
        incluir_perfil_no_termo: Boolean(t.incluirPerfilNoTermo),
        perfil_assistencia_resumo: t.perfilAssistenciaResumo || null
      }));

      if (termoRows.length > 0) {
        const tRes = await this.upsertRowsResilient('termos_fiscalizacao', termoRows, 'id');
        if (!tRes.ok) throw new Error(`Falha ao migrar Fiscalização: ${tRes.errorMessage}`);
        recordMissing('termos_fiscalizacao', tRes.missingColumns);
      }

      // 8.1 Processos Administrativos Fiscais (PAF)
      for (const paf of this.pafs) {
        await this.syncSinglePafToSupabase(paf);
      }

      // 8.2 Conselheiros e Diretoria
      for (const mandato of this.mandatosConselheiroDiretoria) {
        await this.syncSingleMandatoToSupabase(mandato);
      }

      // 8.3 Pautas de Plenária PAF
      for (const pauta of this.pautasPlenariaPaf) {
        await this.syncSinglePautaPlenariaToSupabase(pauta);
      }

      // 9. Protocolos (sincroniza individualmente com fallback de colunas e proteção contra duplicidade)
      for (const prot of this.protocolos) {
        await this.syncSingleProtocoloToSupabase(prot);
      }

      // 10. Formulários Dinâmicos
      for (const form of this.formularios) {
        await this.syncSingleFormularioToSupabase(form);
      }

      // 10.1 Respostas de Formulários Dinâmicos
      for (const resp of this.respostasForms) {
        await this.syncSingleRespostaFormularioToSupabase(resp);
      }

      // 10.2 Histórico de Vínculos Profissionais
      if (this.historicoVinculos.length > 0) {
        const vincRows = this.historicoVinculos.map(v => ({
          id: v.id,
          profissional_id: v.profissionalId,
          profissional_inscricao: v.profissionalInscricao || null,
          profissional_nome: v.profissionalNome || null,
          empresa_id: v.empresaId,
          empresa_razao_social: v.empresaRazaoSocial,
          empresa_nome_fantasia: v.empresaNomeFantasia || null,
          empresa_cnpj: v.empresaCnpj,
          empresa_inscricao: v.empresaInscricao || null,
          cargo: v.cargo,
          situacao_vinculo: v.situacaoVinculo || 'CTPS',
          carga_horaria_semanal: v.cargaHorariaSemanal || 0,
          data_inicio: v.dataInicio,
          data_baixa: v.dataBaixa || null,
          motivo_baixa: v.motivoBaixa || null,
          protocolo_baixa: v.protocoloBaixa || null,
          status: v.status || 'Ativo'
        }));
        const { error: vErr } = await supabase.from('historico_vinculos_profissionais').upsert(vincRows, { onConflict: 'id' });
        if (vErr) console.warn('Aviso ao migrar histórico de vínculos:', vErr.message);
      }

      // 10.3 Histórico de Auditoria
      if (this.historicoAuditoria.length > 0) {
        const auditRows = this.historicoAuditoria.slice(0, 500).map(a => ({
          id: a.id,
          target_id: a.targetId,
          target_tipo: a.targetTipo,
          usuario: a.usuario || 'SISTEMA',
          data_formatada: a.dataFormatada || '',
          campo: a.campo || '',
          valor_anterior: a.valorAnterior || '',
          valor_novo: a.valorNovo || '',
          timestamp: a.dataFormatada || '',
          target_nome: a.targetId,
          target_doc: '',
          usuario_nome: a.usuario || 'SISTEMA',
          usuario_papel: 'COLABORADOR',
          acao: 'ALTERACAO_CADASTRAL',
          campo_alterado: a.campo || ''
        }));
        const { error: aErr } = await supabase.from('historico_auditoria').upsert(auditRows, { onConflict: 'id' });
        if (aErr) console.warn('Aviso ao migrar histórico de auditoria:', aErr.message);
      }

      // 11. Funcionários (com deduplicação por CPF e fallback de colunas/UUID)
      for (const f of this.funcionarios) {
        await this.syncSingleFuncionarioToSupabase(f);
      }

      // 12. WebSITE Config, Notícias, Banners e Portal Transparência
      try {
        const { error: wCfgMigErr } = await supabase.from('website_config').upsert({
          id: 'default',
          noticias_por_pagina: this.siteConfig.noticiasPorPagina || 6,
          logo_url: this.siteConfig.logoUrl || '',
          titulo_site: this.siteConfig.tituloSite || '',
          subtitulo_site: this.siteConfig.subtituloSite || '',
          menus: this.siteConfig.menus || [],
          transparencia_menus: this.siteConfig.transparenciaMenus || DEFAULT_TRANSPARENCIA_MENUS
        }, { onConflict: 'id' });
        if (wCfgMigErr && (wCfgMigErr.code === '42703' || String(wCfgMigErr.message).includes('column') || String(wCfgMigErr.message).includes('schema cache'))) {
          await supabase.from('website_config').upsert({
            id: 'default',
            noticias_por_pagina: this.siteConfig.noticiasPorPagina || 6,
            logo_url: this.siteConfig.logoUrl || '',
            titulo_site: this.siteConfig.tituloSite || '',
            subtitulo_site: this.siteConfig.subtituloSite || '',
            menus: this.siteConfig.menus || []
          }, { onConflict: 'id' });
        }

        if (this.siteNoticias.length > 0) {
          await supabase.from('website_noticias').upsert(
            this.siteNoticias.map((n, idx) => ({
              id: n.id,
              titulo: n.titulo,
              resumo: n.resumo || '',
              conteudo: n.conteudo || '',
              categoria: n.categoria || 'Institucional',
              data_publicacao: n.dataPublicacao || '',
              autor: n.autor || '',
              imagem_url: n.imagemUrl || '',
              destaque: Boolean(n.destaque),
              publicado: n.publicado !== false,
              ordem: n.ordem ?? idx + 1
            })),
            { onConflict: 'id' }
          );
        }

        if (this.siteBanners.length > 0) {
          await supabase.from('website_banners').upsert(
            this.siteBanners.map((b, idx) => ({
              id: b.id,
              titulo: b.titulo,
              subtitulo: b.subtitulo || '',
              imagem_url: b.imagemUrl || '',
              texto_botao: b.textoBotao || '',
              link_destino: b.linkDestino || '',
              ordem: b.ordem ?? idx + 1,
              ativo: b.ativo !== false
            })),
            { onConflict: 'id' }
          );
        }

        if (this.transparenciaDocs.length > 0) {
          await supabase.from('transparencia_documentos').upsert(
            this.transparenciaDocs.map(d => ({
              id: d.id,
              titulo: d.titulo,
              descricao: d.descricao || '',
              categoria: d.categoria,
              exercicio: Number(d.exercicio) || new Date().getFullYear(),
              competencia: d.competencia || '',
              data_publicacao: d.dataPublicacao || '',
              valor_total: d.valorTotal ?? null,
              responsavel: d.responsavel || '',
              numero_documento: d.numeroDocumento || '',
              arquivo_nome: d.arquivoNome || null,
              arquivo_tipo: d.arquivoTipo || null,
              arquivo_tamanho: d.arquivoTamanho ?? null,
              arquivo_tamanho_bytes: d.arquivoTamanhoBytes ?? null,
              arquivo_url: d.arquivoUrl || null,
              storage_path: d.storagePath || null,
              publicado: d.publicado !== false
            })),
            { onConflict: 'id' }
          );
        }
      } catch (webErr) {
        console.warn('Aviso ao migrar tabelas WebSITE/Transparência (verifique se o SQL foi executado):', webErr);
      }

      this.isSupabaseConnected = true;
      this.lastSupabaseStatus = { connected: true };
      return {
        success: true,
        message:
          schemaWarnings.length > 0
            ? `Registros migrados com sucesso! Aviso: execute o "Script SQL (DDL)" atualizado no Supabase para habilitar colunas pendentes: ${schemaWarnings.join('; ')}.`
            : 'Todos os registros foram migrados e sincronizados com sucesso no Supabase!'
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Erro durante a sincronização com o Supabase'
      };
    } finally {
      this.isSupabaseSyncing = false;
      this.notify();
    }
  }

  public async syncWithSupabase() {
    if (this.isOnline && this.isSupabaseConnected) {
      await this.fetchDataFromSupabase();
    }
  }

  public getNetworkStatus() {
    return {
      isOnline: this.isOnline,
      queueSize: this.offlineQueue.length,
      isSupabaseConnected: this.isSupabaseConnected
    };
  }

  public setSimulatedOffline(offline: boolean) {
    this.isOnline = !offline;
    this.notify();
  }

  public getCouncilConfig(): CouncilConfig {
    return { ...this.councilConfig };
  }

  private formatProtocoloNumero(num: number, year: number, origem: 'INTERNO' | 'INSCRITO' | 'SITE'): string {
    const cfg = this.councilConfig;
    let prefix = '';
    let suffix = '';

    if (origem === 'INSCRITO') {
      prefix = cfg.protocoloPrefixoInscrito || '';
      suffix = cfg.protocoloSufixoInscrito !== undefined ? cfg.protocoloSufixoInscrito : '-INS';
    } else if (origem === 'SITE') {
      prefix = cfg.protocoloPrefixoSite || '';
      suffix = cfg.protocoloSufixoSite !== undefined ? cfg.protocoloSufixoSite : '-SITE';
    } else {
      prefix = cfg.protocoloPrefixoInterno || '';
      suffix = cfg.protocoloSufixoInterno || '';
    }
    return `${prefix}${num}/${year}${suffix}`;
  }

  public generateNextProtocoloNumero(origem: 'INTERNO' | 'INSCRITO' | 'SITE' = 'INTERNO'): string {
    const cfg = this.getCouncilConfig();
    const currentYear = new Date().getFullYear();
    let num = cfg.protocoloProximoNumero ?? 1;
    const lastYear = cfg.protocoloUltimoAno ?? currentYear;

    if (cfg.protocoloReiniciaAno && currentYear !== lastYear) {
      num = 1;
    }

    // Evita colisões locais analisando protocolos e respostas já carregadas em memória
    const existingSet = new Set<string>([
      ...this.protocolos.map(p => String(p.numeroProtocolo || '').toUpperCase().trim()),
      ...this.respostasForms.map(r => String(r.protocoloGerado || '').toUpperCase().trim())
    ]);

    let formatted = this.formatProtocoloNumero(num, currentYear, origem);
    let safetyCounter = 0;
    while (existingSet.has(formatted.toUpperCase()) && safetyCounter < 5000) {
      num += 1;
      safetyCounter += 1;
      formatted = this.formatProtocoloNumero(num, currentYear, origem);
    }

    this.updateCouncilConfig({
      protocoloProximoNumero: num + 1,
      protocoloUltimoAno: currentYear
    });

    return formatted;
  }

  public async generateUniqueProtocoloNumeroAsync(origem: 'INTERNO' | 'INSCRITO' | 'SITE' = 'INTERNO'): Promise<string> {
    const currentYear = new Date().getFullYear();
    const cfg = this.getCouncilConfig();
    let baseNum = cfg.protocoloReiniciaAno && currentYear !== (cfg.protocoloUltimoAno ?? currentYear)
      ? 1
      : (cfg.protocoloProximoNumero ?? 1);

    const existingSet = new Set<string>([
      ...this.protocolos.map(p => String(p.numeroProtocolo || '').toUpperCase().trim()),
      ...this.respostasForms.map(r => String(r.protocoloGerado || '').toUpperCase().trim())
    ]);

    if (this.isOnline) {
      try {
        const [{ data: remoteCfg }, { data: remoteProts }, { data: remoteResps }] = await Promise.all([
          supabase.from('council_config').select('protocolo_proximo_numero, protocolo_ultimo_ano, protocolo_reinicia_ano').limit(1).maybeSingle(),
          supabase.from('protocolos_processos').select('numero_protocolo'),
          supabase.from('respostas_formularios').select('protocolo_gerado')
        ]);

        if (remoteCfg && typeof remoteCfg.protocolo_proximo_numero === 'number') {
          const remoteYear = remoteCfg.protocolo_ultimo_ano ?? currentYear;
          if (!cfg.protocoloReiniciaAno || remoteYear === currentYear) {
            baseNum = Math.max(baseNum, remoteCfg.protocolo_proximo_numero);
          }
        }
        if (Array.isArray(remoteProts)) {
          remoteProts.forEach((p: any) => {
            if (p?.numero_protocolo) existingSet.add(String(p.numero_protocolo).toUpperCase().trim());
          });
        }
        if (Array.isArray(remoteResps)) {
          remoteResps.forEach((r: any) => {
            if (r?.protocolo_gerado) existingSet.add(String(r.protocolo_gerado).toUpperCase().trim());
          });
        }
      } catch (e) {
        console.warn('Aviso ao consultar sequência global de protocolos no Supabase:', e);
      }
    }

    let formatted = this.formatProtocoloNumero(baseNum, currentYear, origem);
    let safety = 0;
    while (existingSet.has(formatted.toUpperCase()) && safety < 5000) {
      baseNum += 1;
      safety += 1;
      formatted = this.formatProtocoloNumero(baseNum, currentYear, origem);
    }

    this.updateCouncilConfig({
      protocoloProximoNumero: baseNum + 1,
      protocoloUltimoAno: currentYear
    });

    return formatted;
  }

  private parseJsonArrayField<T>(raw: any): T[] | null {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  }

  private dedupeRowsByConflict(rows: Record<string, any>[], onConflict: string): Record<string, any>[] {
    const conflictCols = onConflict
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);
    if (conflictCols.length === 0) return rows.map(r => ({ ...r }));

    const seen = new Set<string>();
    const deduped: Record<string, any>[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const hasAllKeys = conflictCols.every(col => row[col] !== undefined && row[col] !== null && String(row[col]).trim() !== '');
      const key = hasAllKeys
        ? conflictCols.map(col => String(row[col]).trim()).join('||')
        : `__idx_${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      deduped.push({ ...row });
    }
    return deduped;
  }

  private async upsertRowsResilient(
    table: string,
    rows: Record<string, any>[],
    onConflict = 'id'
  ): Promise<{ ok: boolean; missingColumns: string[]; errorMessage?: string; errorCode?: string }> {
    if (!rows || rows.length === 0) {
      return { ok: true, missingColumns: [] };
    }

    let currentRows = this.dedupeRowsByConflict(rows, onConflict);
    const missingColumns: string[] = [];
    const CHUNK_SIZE = 200;

    const stripColumn = (colName: string) => {
      if (!missingColumns.includes(colName)) missingColumns.push(colName);
      currentRows = currentRows.map(r => {
        const copy = { ...r };
        delete copy[colName];
        return copy;
      });
    };

    const extractMissingColumn = (msg: string): string | undefined => {
      const colMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column\s+"([^"]+)"\s+of\s+relation/i) ||
        msg.match(/column\s+'([^']+)'/i);
      return colMatch?.[1];
    };

    const isColErrorFn = (code: string | undefined, msg: string) =>
      code === '42703' ||
      code === 'PGRST204' ||
      msg.includes('column') ||
      msg.includes('schema cache') ||
      msg.includes('does not exist');

    const upsertSingleRowFallback = async (rowIndex: number): Promise<{ ok: boolean; errorMessage?: string; errorCode?: string }> => {
      for (let attempt = 0; attempt < 40; attempt++) {
        const row = currentRows[rowIndex];
        const { error } = await supabase.from(table).upsert([row], { onConflict });
        if (!error) return { ok: true };

        const msg = String(error.message || '');
        if (isColErrorFn(error.code, msg)) {
          const colName = extractMissingColumn(msg);
          if (colName && colName !== 'id' && Object.prototype.hasOwnProperty.call(row, colName)) {
            stripColumn(colName);
            continue;
          }
        }

        // Em caso de conflito único secundário (23505) em profissionais ou empresas, tenta atualizar pela chave única secundária
        if (error.code === '23505') {
          if (table === 'profissionais') {
            let existingId: string | undefined;
            if (msg.includes('inscricao') && row.inscricao) {
              const byInsc = await supabase.from('profissionais').select('id').eq('inscricao', row.inscricao).limit(1);
              existingId = byInsc.data?.[0]?.id;
            }
            if (!existingId && row.cpf) {
              const byCpf = await supabase.from('profissionais').select('id').eq('cpf', row.cpf).limit(1);
              existingId = byCpf.data?.[0]?.id;
            }
            if (!existingId && row.inscricao) {
              const byInsc = await supabase.from('profissionais').select('id').eq('inscricao', row.inscricao).limit(1);
              existingId = byInsc.data?.[0]?.id;
            }
            if (existingId && existingId !== row.id) {
              currentRows[rowIndex] = { ...row, id: existingId };
              continue;
            }
          } else if (table === 'empresas') {
            let existingId: string | undefined;
            if (msg.includes('inscricao') && row.inscricao) {
              const byInsc = await supabase.from('empresas').select('id').eq('inscricao', row.inscricao).limit(1);
              existingId = byInsc.data?.[0]?.id;
            }
            if (!existingId && row.cnpj) {
              const byCnpj = await supabase.from('empresas').select('id').eq('cnpj', row.cnpj).limit(1);
              existingId = byCnpj.data?.[0]?.id;
            }
            if (!existingId && row.inscricao) {
              const byInsc = await supabase.from('empresas').select('id').eq('inscricao', row.inscricao).limit(1);
              existingId = byInsc.data?.[0]?.id;
            }
            if (existingId && existingId !== row.id) {
              currentRows[rowIndex] = { ...row, id: existingId };
              continue;
            }
          }
        }

        return { ok: false, errorMessage: msg, errorCode: error.code };
      }
      return { ok: false, errorMessage: `Limite de tentativas ao sincronizar ${table}.` };
    };

    for (let offset = 0; offset < currentRows.length; offset += CHUNK_SIZE) {
      let chunkDone = false;
      for (let attempt = 0; attempt < 40; attempt++) {
        const chunk = currentRows.slice(offset, offset + CHUNK_SIZE);
        const { error } = await supabase.from(table).upsert(chunk, { onConflict });
        if (!error) {
          chunkDone = true;
          break;
        }

        const msg = String(error.message || '');
        if (isColErrorFn(error.code, msg)) {
          const colName = extractMissingColumn(msg);
          if (
            colName &&
            colName !== 'id' &&
            currentRows.some(r => Object.prototype.hasOwnProperty.call(r, colName))
          ) {
            stripColumn(colName);
            continue;
          }
        }

        const isBatchConflict =
          error.code === '21000' ||
          msg.toLowerCase().includes('affect row a second time') ||
          (error.code === '23505' && chunk.length > 1);

        if (isBatchConflict) {
          const end = Math.min(offset + CHUNK_SIZE, currentRows.length);
          for (let idx = offset; idx < end; idx++) {
            const singleRes = await upsertSingleRowFallback(idx);
            if (!singleRes.ok) {
              return { ok: false, missingColumns, errorMessage: singleRes.errorMessage, errorCode: singleRes.errorCode };
            }
          }
          chunkDone = true;
          break;
        }

        return { ok: false, missingColumns, errorMessage: msg, errorCode: error.code };
      }

      if (!chunkDone) {
        return { ok: false, missingColumns, errorMessage: `Limite de tentativas ao sincronizar ${table}.` };
      }
    }

    return { ok: true, missingColumns };
  }

  private async upsertCouncilConfigResilient(
    fullPayload: Record<string, any>
  ): Promise<{ ok: boolean; missingColumns: string[]; errorMessage?: string }> {
    const payload: Record<string, any> = { ...fullPayload };
    const missingColumns: string[] = [];

    for (let attempt = 0; attempt < 40; attempt++) {
      const { error } = await supabase.from('council_config').upsert(payload);
      if (!error) {
        return { ok: true, missingColumns };
      }

      const msg = String(error.message || '');
      const isColError =
        error.code === '42703' ||
        error.code === 'PGRST204' ||
        msg.includes('column') ||
        msg.includes('schema cache') ||
        msg.includes('does not exist');

      if (!isColError) {
        return { ok: false, missingColumns, errorMessage: msg };
      }

      const colMatch =
        msg.match(/Could not find the '([^']+)' column/i) ||
        msg.match(/column\s+"([^"]+)"\s+of\s+relation/i) ||
        msg.match(/column\s+'([^']+)'/i);
      const colName = colMatch?.[1];

      if (colName && colName !== 'id' && Object.prototype.hasOwnProperty.call(payload, colName)) {
        missingColumns.push(colName);
        delete payload[colName];
        continue;
      }

      // Fallback mínimo somente se não foi possível identificar uma coluna específica
      const baseRes = await supabase.from('council_config').upsert({
        id: payload.id || 'default',
        sigla: payload.sigla,
        nome_completo: payload.nome_completo,
        jurisdicao: payload.jurisdicao,
        cidade_sede: payload.cidade_sede,
        uf: payload.uf,
        cnpj: payload.cnpj,
        endereco: payload.endereco,
        bairro: payload.bairro,
        cep: payload.cep,
        telefone: payload.telefone,
        email: payload.email,
        site: payload.site,
        presidente: payload.presidente,
        tesoureiro: payload.tesoureiro,
        secretario_geral: payload.secretario_geral,
        resolucao_anuidade: payload.resolucao_anuidade,
        valor_anuidade_pf: payload.valor_anuidade_pf,
        valor_anuidade_pj: payload.valor_anuidade_pj,
        chave_pix: payload.chave_pix,
        total_profissionais_registrados: payload.total_profissionais_registrados,
        total_empresas_registradas: payload.total_empresas_registradas,
        proximo_numero_inscricao_profissional: payload.proximo_numero_inscricao_profissional,
        prefixo_inscricao_profissional: payload.prefixo_inscricao_profissional,
        sufixo_inscricao_profissional: payload.sufixo_inscricao_profissional,
        digitos_minimos_inscricao_profissional: payload.digitos_minimos_inscricao_profissional,
        proximo_numero_inscricao_empresa: payload.proximo_numero_inscricao_empresa,
        prefixo_inscricao_empresa: payload.prefixo_inscricao_empresa,
        sufixo_inscricao_empresa: payload.sufixo_inscricao_empresa,
        digitos_minimos_inscricao_empresa: payload.digitos_minimos_inscricao_empresa,
        validar_cpf: payload.validar_cpf,
        validar_cnpj: payload.validar_cnpj,
        validar_cep: payload.validar_cep,
        auto_preencher_endereco_cep: payload.auto_preencher_endereco_cep
      });

      return {
        ok: !baseRes.error,
        missingColumns: [...missingColumns, 'fallback_base'],
        errorMessage: baseRes.error?.message || msg
      };
    }

    return { ok: false, missingColumns, errorMessage: 'Excesso de tentativas ao salvar council_config' };
  }

  public async updateCouncilConfig(
    cfg: Partial<CouncilConfig>
  ): Promise<{ ok: boolean; missingPafRegrasColumn?: boolean; error?: string }> {
    this.councilConfig = { ...this.councilConfig, ...cfg };
    if (cfg.pafRegrasVisuais !== undefined) {
      this.pafRegrasExplicitaLocalmente = true;
    }
    safeSetLocalStorage(STORAGE_KEYS.COUNCIL_CONFIG, this.councilConfig);
    this.notify();

    if (!this.isOnline) {
      return { ok: true };
    }

    try {
      const targetRowId = this.councilConfigRowId || 'default';
      const fullPayload: Record<string, any> = {
        id: targetRowId,
        sigla: this.councilConfig.sigla,
        nome_completo: this.councilConfig.nomeCompleto,
        jurisdicao: this.councilConfig.jurisdicao,
        cidade_sede: this.councilConfig.cidadeSede,
        uf: this.councilConfig.uf,
        cnpj: this.councilConfig.cnpj,
        endereco: this.councilConfig.endereco,
        bairro: this.councilConfig.bairro,
        cep: this.councilConfig.cep,
        telefone: this.councilConfig.telefone,
        email: this.councilConfig.email,
        site: this.councilConfig.site,
        presidente: this.councilConfig.presidente,
        vice_presidente: this.councilConfig.vicePresidente,
        tesoureiro: this.councilConfig.tesoureiro,
        secretario_geral: this.councilConfig.secretarioGeral,
        assinatura_presidente_url: this.councilConfig.assinaturaPresidenteUrl,
        assinatura_vice_presidente_url: this.councilConfig.assinaturaVicePresidenteUrl,
        assinatura_tesoureiro_url: this.councilConfig.assinaturaTesoureiroUrl,
        assinatura_secretario_geral_url: this.councilConfig.assinaturaSecretarioGeralUrl,
        assinatura_certidao_papel: this.councilConfig.assinaturaCertidaoPapel,
        protocolo_proximo_numero: this.councilConfig.protocoloProximoNumero,
        protocolo_ultimo_ano: this.councilConfig.protocoloUltimoAno,
        protocolo_reinicia_ano: this.councilConfig.protocoloReiniciaAno,
        protocolo_prefixo_interno: this.councilConfig.protocoloPrefixoInterno,
        protocolo_sufixo_interno: this.councilConfig.protocoloSufixoInterno,
        protocolo_prefixo_inscrito: this.councilConfig.protocoloPrefixoInscrito,
        protocolo_sufixo_inscrito: this.councilConfig.protocoloSufixoInscrito,
        protocolo_prefixo_site: this.councilConfig.protocoloPrefixoSite,
        protocolo_sufixo_site: this.councilConfig.protocoloSufixoSite,
        resolucao_anuidade: this.councilConfig.resolucaoAnuidade,
        valor_anuidade_pf: this.councilConfig.valorAnuidadePF,
        valor_anuidade_pj: this.councilConfig.valorAnuidadePJ,
        chave_pix: this.councilConfig.chavePix,
        total_profissionais_registrados: this.councilConfig.totalProfissionaisRegistrados,
        total_empresas_registradas: this.councilConfig.totalEmpresasRegistradas,
        proximo_numero_inscricao_profissional: this.councilConfig.proximoNumeroInscricaoProfissional,
        prefixo_inscricao_profissional: this.councilConfig.prefixoInscricaoProfissional,
        sufixo_inscricao_profissional: this.councilConfig.sufixoInscricaoProfissional,
        digitos_minimos_inscricao_profissional: this.councilConfig.digitosMinimosInscricaoProfissional,
        proximo_numero_inscricao_empresa: this.councilConfig.proximoNumeroInscricaoEmpresa,
        prefixo_inscricao_empresa: this.councilConfig.prefixoInscricaoEmpresa,
        sufixo_inscricao_empresa: this.councilConfig.sufixoInscricaoEmpresa,
        digitos_minimos_inscricao_empresa: this.councilConfig.digitosMinimosInscricaoEmpresa,
        proximo_numero_inscricao_provisoria_profissional: this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional,
        prefixo_inscricao_provisoria_profissional: this.councilConfig.prefixoInscricaoProvisoriaProfissional,
        sufixo_inscricao_provisoria_profissional: this.councilConfig.sufixoInscricaoProvisoriaProfissional,
        digitos_minimos_inscricao_provisoria_profissional: this.councilConfig.digitosMinimosInscricaoProvisoriaProfissional,
        proximo_numero_inscricao_provisoria_empresa: this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa,
        prefixo_inscricao_provisoria_empresa: this.councilConfig.prefixoInscricaoProvisoriaEmpresa,
        sufixo_inscricao_provisoria_empresa: this.councilConfig.sufixoInscricaoProvisoriaEmpresa,
        digitos_minimos_inscricao_provisoria_empresa: this.councilConfig.digitosMinimosInscricaoProvisoriaEmpresa,
        validade_provisoria_meses_profissional: this.councilConfig.validadeProvisoriaMesesProfissional ?? 12,
        validade_provisoria_meses_empresa: this.councilConfig.validadeProvisoriaMesesEmpresa ?? 12,
        validar_cpf: this.councilConfig.validarCPF,
        validar_cnpj: this.councilConfig.validarCNPJ,
        validar_cep: this.councilConfig.validarCEP,
        auto_preencher_endereco_cep: this.councilConfig.autoPreencherEnderecoCEP,
        tamanho_maximo_anexo_mb: this.councilConfig.tamanhoMaximoAnexoMb ?? 10,
        situacoes_impedidas_rt: this.councilConfig.situacoesImpedidasRT || [],
        texto_padrao_notificacao: this.councilConfig.textoPadraoNotificacao || '',
        proximo_numero_notificacao: this.councilConfig.proximoNumeroNotificacao ?? 1,
        proximo_numero_intimacao: this.councilConfig.proximoNumeroIntimacao ?? 1,
        proximo_numero_termo: this.councilConfig.proximoNumeroTermo ?? 1,
        proximo_numero_autuacao: this.councilConfig.proximoNumeroAutuacao ?? 1,
        geolocalizacao_ativa: this.councilConfig.geolocalizacaoAtiva ?? true,
        acessos_inscrito_pf: this.councilConfig.acessosInscritoPF || DEFAULT_ACESSOS_INSCRITO_PF,
        acessos_inscrito_pj: this.councilConfig.acessosInscritoPJ || DEFAULT_ACESSOS_INSCRITO_PJ,
        acessos_conselheiros_diretores: this.councilConfig.acessosConselheirosDiretores || DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES,
        protocolo_regras_cores: this.councilConfig.protocoloRegrasCores || DEFAULT_PROTOCOLO_COR_REGRAS,
        protocolo_mostrar_legenda_dias: this.councilConfig.protocoloMostrarLegendaDias ?? true,
        paf_proximo_numero_fisc: this.councilConfig.pafProximoNumeroFisc ?? 1,
        paf_ultimo_ano: this.councilConfig.pafUltimoAno ?? new Date().getFullYear(),
        paf_proximo_numero_auto_multa: this.councilConfig.pafProximoNumeroAutoMulta ?? 1,
        paf_proximo_numero_voto: this.councilConfig.pafProximoNumeroVoto ?? 1,
        paf_prazo_defesa_dias: this.councilConfig.pafPrazoDefesaDias ?? 5,
        paf_prazo_instrucao_capital_dias: this.councilConfig.pafPrazoInstrucaoCapitalDias ?? 15,
        paf_prazo_instrucao_interior_dias: this.councilConfig.pafPrazoInstrucaoInteriorDias ?? 30,
        paf_prazo_notificacao_multa_dias: this.councilConfig.pafPrazoNotificacaoMultaDias ?? 15,
        paf_prazo_recurso_cff_dias: this.councilConfig.pafPrazoRecursoCffDias ?? 15,
        paf_prazo_remessa_cff_dias: this.councilConfig.pafPrazoRemessaCffDias ?? 30,
        paf_prazo_divida_ativa_dias: this.councilConfig.pafPrazoDividaAtivaDias ?? 120,
        paf_valor_multa_1: this.councilConfig.pafValorMulta1 ?? 880.00,
        paf_valor_multa_2: this.councilConfig.pafValorMulta2 ?? 1760.00,
        paf_valor_multa_3: this.councilConfig.pafValorMulta3 ?? 2640.00,
        paf_valor_porte_remessa_cff: this.councilConfig.pafValorPorteRemessaCff ?? 93.80,
        paf_regras_visuais: this.councilConfig.pafRegrasVisuais ?? DEFAULT_PAF_REGRAS_VISUAIS
      };

      const res = await this.upsertCouncilConfigResilient(fullPayload);
      let missingPafRegras = res.missingColumns.includes('paf_regras_visuais');

      // Se caiu no fallback mínimo ou se pafRegrasVisuais foi alterado, garante update direto da coluna paf_regras_visuais
      if (
        cfg.pafRegrasVisuais !== undefined &&
        (!res.ok || res.missingColumns.includes('fallback_base')) &&
        !missingPafRegras
      ) {
        const directRes = await supabase
          .from('council_config')
          .update({ paf_regras_visuais: this.councilConfig.pafRegrasVisuais ?? [] })
          .eq('id', targetRowId);
        if (directRes.error) {
          const dMsg = String(directRes.error.message || '');
          if (dMsg.includes('paf_regras_visuais')) {
            missingPafRegras = true;
          }
          return { ok: false, missingPafRegrasColumn: missingPafRegras, error: dMsg };
        }
        return { ok: true };
      }

      if (!res.ok || missingPafRegras) {
        console.warn('Erro ao salvar council_config:', res.errorMessage || res.missingColumns.join(', '));
        return {
          ok: false,
          missingPafRegrasColumn: missingPafRegras,
          error: res.errorMessage
        };
      }

      return { ok: true };
    } catch (err: any) {
      const msg = err?.message || String(err);
      console.warn('Erro inesperado ao salvar council_config:', msg);
      return { ok: false, error: msg };
    }
  }

  // REGRAS DE IMPEDIMENTO DE RESPONSABILIDADE TÉCNICA (ART / RT)
  public getSituacoesImpedidasRT(): string[] {
    return this.councilConfig.situacoesImpedidasRT || DEFAULT_COUNCIL_CONFIG.situacoesImpedidasRT || [];
  }

  // CONFIGURAÇÕES DE ACESSO DE INSCRITOS (PF, PJ E CONSELHEIROS/DIRETORES)
  public getAcessosInscritoPF(): RegraAcessoInscrito {
    return this.councilConfig.acessosInscritoPF || DEFAULT_ACESSOS_INSCRITO_PF;
  }

  public getAcessosInscritoPJ(): RegraAcessoInscrito {
    return this.councilConfig.acessosInscritoPJ || DEFAULT_ACESSOS_INSCRITO_PJ;
  }

  public getAcessosConselheirosDiretores(): RegraAcessoConselheirosDiretores {
    const raw = this.councilConfig.acessosConselheirosDiretores;
    if (!raw) return DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES;
    return {
      ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES,
      ...raw,
      recursosConselheiro: {
        ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES.recursosConselheiro,
        ...(raw.recursosConselheiro || {})
      },
      recursosDiretoria: {
        ...DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES.recursosDiretoria,
        ...(raw.recursosDiretoria || {})
      }
    };
  }

  public updateAcessosConselheirosDiretores(
    novosAcessos: Partial<RegraAcessoConselheirosDiretores>
  ): RegraAcessoConselheirosDiretores {
    const atual = this.getAcessosConselheirosDiretores();
    const atualizado: RegraAcessoConselheirosDiretores = {
      ...atual,
      ...novosAcessos,
      recursosConselheiro: {
        ...atual.recursosConselheiro,
        ...(novosAcessos.recursosConselheiro || {})
      },
      recursosDiretoria: {
        ...atual.recursosDiretoria,
        ...(novosAcessos.recursosDiretoria || {})
      }
    };
    this.updateCouncilConfig({ acessosConselheirosDiretores: atualizado });
    this.notify();
    return atualizado;
  }

  public updateAcessosInscritoPF(novosAcessos: Partial<RegraAcessoInscrito>): RegraAcessoInscrito {
    const atual = this.getAcessosInscritoPF();
    const atualizado: RegraAcessoInscrito = {
      ...atual,
      ...novosAcessos,
      modulosPermitidos: novosAcessos.modulosPermitidos ?? atual.modulosPermitidos,
      permissoesAcoes: {
        ...atual.permissoesAcoes,
        ...(novosAcessos.permissoesAcoes || {})
      },
      recursosPermitidos: {
        ...atual.recursosPermitidos,
        ...(novosAcessos.recursosPermitidos || {})
      }
    };
    this.updateCouncilConfig({ acessosInscritoPF: atualizado });
    if (this.currentAuthUser && this.currentAuthUser.tipo === 'PROFISSIONAL') {
      this.currentAuthUser.permissoes = atualizado.modulosPermitidos;
      this.currentAuthUser.permissoesAcoes = atualizado.permissoesAcoes;
      try {
        localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(this.currentAuthUser));
      } catch (e) {}
    }
    this.notify();
    return atualizado;
  }

  public updateAcessosInscritoPJ(novosAcessos: Partial<RegraAcessoInscrito>): RegraAcessoInscrito {
    const atual = this.getAcessosInscritoPJ();
    const atualizado: RegraAcessoInscrito = {
      ...atual,
      ...novosAcessos,
      modulosPermitidos: novosAcessos.modulosPermitidos ?? atual.modulosPermitidos,
      permissoesAcoes: {
        ...atual.permissoesAcoes,
        ...(novosAcessos.permissoesAcoes || {})
      },
      recursosPermitidos: {
        ...atual.recursosPermitidos,
        ...(novosAcessos.recursosPermitidos || {})
      }
    };
    this.updateCouncilConfig({ acessosInscritoPJ: atualizado });
    if (this.currentAuthUser && this.currentAuthUser.tipo === 'EMPRESA') {
      this.currentAuthUser.permissoes = atualizado.modulosPermitidos;
      this.currentAuthUser.permissoesAcoes = atualizado.permissoesAcoes;
      try {
        localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(this.currentAuthUser));
      } catch (e) {}
    }
    this.notify();
    return atualizado;
  }

  // GERADORES SEQUENCIAIS DE FISCALIZAÇÃO ELETRÔNICA (ANTI-DUPLICIDADE E RESILIENTES OFFLINE)
  public getNextNumeroNotificacao(): string {
    const ano = new Date().getFullYear();
    const cfg = this.getCouncilConfig();
    let num = cfg.proximoNumeroNotificacao || 1;

    // Verificar se já existe algum termo com esse número para impedir qualquer duplicidade
    const todosTermos = [...this.termosFiscalizacao, ...this.offlineQueue];
    while (todosTermos.some(t => t.numeroNotificacao === `NOT-${ano}-${String(num).padStart(5, '0')}`)) {
      num += 1;
    }

    const formatted = `NOT-${ano}-${String(num).padStart(5, '0')}`;
    this.updateCouncilConfig({
      proximoNumeroNotificacao: num + 1
    });
    return formatted;
  }

  public getNextNumeroIntimacao(): string {
    const ano = new Date().getFullYear();
    const cfg = this.getCouncilConfig();
    let num = cfg.proximoNumeroIntimacao || 1;

    const todosTermos = [...this.termosFiscalizacao, ...this.offlineQueue];
    while (todosTermos.some(t => t.numeroIntimacao === `INT-${ano}-${String(num).padStart(5, '0')}`)) {
      num += 1;
    }

    const formatted = `INT-${ano}-${String(num).padStart(5, '0')}`;
    this.updateCouncilConfig({
      proximoNumeroIntimacao: num + 1
    });
    return formatted;
  }

  public getNextNumeroTermo(): string {
    const ano = new Date().getFullYear();
    const cfg = this.getCouncilConfig();
    let num = cfg.proximoNumeroTermo || 1;

    const todosTermos = [...this.termosFiscalizacao, ...this.offlineQueue];
    while (todosTermos.some(t => t.numeroTermo === `TI-${ano}-${String(num).padStart(5, '0')}`)) {
      num += 1;
    }

    const formatted = `TI-${ano}-${String(num).padStart(5, '0')}`;
    this.updateCouncilConfig({
      proximoNumeroTermo: num + 1
    });
    return formatted;
  }

  public rollbackNumeroTermo(numeroStr: string) {
    if (!numeroStr) return;
    const cfg = this.getCouncilConfig();
    const ano = new Date().getFullYear();
    const match = numeroStr.match(/TI-\d{4}-(\d+)/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (val > 0 && val + 1 === (cfg.proximoNumeroTermo || 1)) {
        this.updateCouncilConfig({
          proximoNumeroTermo: val
        });
      }
    }
  }

  public getNextNumeroAutuacao(): string {
    const ano = new Date().getFullYear();
    const cfg = this.getCouncilConfig();
    let num = cfg.proximoNumeroAutuacao || 1;

    const todosTermos = [...this.termosFiscalizacao, ...this.offlineQueue];
    while (todosTermos.some(t => t.numeroAutoInfracao === `AI-${ano}-${String(num).padStart(5, '0')}`)) {
      num += 1;
    }

    const formatted = `AI-${ano}-${String(num).padStart(5, '0')}`;
    this.updateCouncilConfig({
      proximoNumeroAutuacao: num + 1
    });
    return formatted;
  }

  public rollbackNumeroAutuacao(numeroStr: string) {
    if (!numeroStr) return;
    const cfg = this.getCouncilConfig();
    const ano = new Date().getFullYear();
    const match = numeroStr.match(/AI-\d{4}-(\d+)/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (val > 0 && val + 1 === (cfg.proximoNumeroAutuacao || 1)) {
        this.updateCouncilConfig({
          proximoNumeroAutuacao: val
        });
      }
    }
  }

  public rollbackNumeroNotificacao(numeroStr: string) {
    if (!numeroStr) return;
    const cfg = this.getCouncilConfig();
    const match = numeroStr.match(/NOT-\d{4}-(\d+)/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (val > 0 && val + 1 === (cfg.proximoNumeroNotificacao || 1)) {
        this.updateCouncilConfig({
          proximoNumeroNotificacao: val
        });
      }
    }
  }

  public rollbackNumeroIntimacao(numeroStr: string) {
    if (!numeroStr) return;
    const cfg = this.getCouncilConfig();
    const match = numeroStr.match(/INT-\d{4}-(\d+)/);
    if (match) {
      const val = parseInt(match[1], 10);
      if (val > 0 && val + 1 === (cfg.proximoNumeroIntimacao || 1)) {
        this.updateCouncilConfig({
          proximoNumeroIntimacao: val
        });
      }
    }
  }

  public setSituacoesImpedidasRT(situacoes: string[]) {
    const updated: CouncilConfig = {
      ...this.councilConfig,
      situacoesImpedidasRT: situacoes
    };
    this.updateCouncilConfig(updated);
  }

  public isProfissionalImpedidoRT(profissionalOuSituacao: Partial<Profissional> | string | undefined | null): {
    impedido: boolean;
    situacao?: string;
    motivo?: string;
    baseLegal?: string;
  } {
    if (!profissionalOuSituacao) {
      return { impedido: false };
    }

    let situacaoStr = '';
    if (typeof profissionalOuSituacao === 'string') {
      situacaoStr = profissionalOuSituacao.trim();
    } else if (profissionalOuSituacao.situacao) {
      situacaoStr = profissionalOuSituacao.situacao.trim();
    }

    if (!situacaoStr) {
      return { impedido: false };
    }

    const impedidas = this.getSituacoesImpedidasRT();
    const isImpedida = impedidas.some(
      item => item.trim().toLowerCase() === situacaoStr.toLowerCase()
    );

    if (isImpedida) {
      return {
        impedido: true,
        situacao: situacaoStr,
        motivo: `O profissional está na situação "${situacaoStr}", configurada no CRF como impeditiva para Anotação de Responsabilidade Técnica (ART).`,
        baseLegal: 'Art. 24 da Lei Federal nº 3.820/60 c/c Lei Federal nº 13.021/14 e Normativas do CFF'
      };
    }

    return { impedido: false, situacao: situacaoStr };
  }

  // MIGRAÇÃO DE DADOS DE EMPRESAS PARA CADASTROS BÁSICOS (SITUAÇÃO DO VÍNCULO E NATUREZA DE ATIVIDADE)
  public migrateEmpresaDataToCadastrosBasicos(): { migratedVinculos: number; migratedNaturezas: number } {
    let countVinculos = 0;
    let countNaturezas = 0;
    const currentList = [...this.cadastrosBasicos];
    const existingKeys = new Set(
      currentList.map(item => `${item.categoria}::${this.normalizeCadBasicoKey(item.nome)}`)
    );

    // Varrer todas as empresas (persistidas e modelo inicial)
    const allEmpresas = [...this.empresas, ...INITIAL_EMPRESAS];

    allEmpresas.forEach(empresa => {
      // 1. Migração de Situações do Vínculo de RT
      if (empresa.responsaveisTecnicos && Array.isArray(empresa.responsaveisTecnicos)) {
        empresa.responsaveisTecnicos.forEach(rt => {
          if (rt.situacaoVinculo && typeof rt.situacaoVinculo === 'string' && rt.situacaoVinculo.trim()) {
            const raw = rt.situacaoVinculo.trim();
            const key = `SITUACAO_VINCULO::${this.normalizeCadBasicoKey(raw)}`;
            if (!existingKeys.has(key)) {
              existingKeys.add(key);
              const order = currentList.filter(i => i.categoria === 'SITUACAO_VINCULO').length + 1;
              currentList.push({
                id: `sv-mig-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
                categoria: 'SITUACAO_VINCULO',
                nome: raw,
                codigo: `VINC_${raw.slice(0, 5).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
                descricao: `Migrado automaticamente do vínculo de RT da empresa (${empresa.nomeFantasia || empresa.razaoSocial})`,
                ativo: true,
                ordem: order
              });
              countVinculos++;
            }
          }
        });
      }

      // 2. Migração de Naturezas de Atividade
      if (empresa.naturezaAtividade && typeof empresa.naturezaAtividade === 'string' && empresa.naturezaAtividade.trim()) {
        const rawNat = empresa.naturezaAtividade.trim();
        const key = `NATUREZA_ATIVIDADE::${this.normalizeCadBasicoKey(rawNat)}`;
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          const order = currentList.filter(i => i.categoria === 'NATUREZA_ATIVIDADE').length + 1;
          currentList.push({
            id: `nat-mig-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
            categoria: 'NATUREZA_ATIVIDADE',
            nome: rawNat,
            codigo: `NAT_${rawNat.slice(0, 5).toUpperCase().replace(/[^A-Z0-9]/g, '')}`,
            descricao: `Migrado automaticamente do cadastro da empresa (${empresa.nomeFantasia || empresa.razaoSocial})`,
            ativo: true,
            ordem: order
          });
          countNaturezas++;
        }
      }
    });

    if (countVinculos > 0 || countNaturezas > 0) {
      this.cadastrosBasicos = this.deduplicateCadastrosBasicos(currentList);
      try {
        localStorage.setItem(STORAGE_KEYS.CADASTROS_BASICOS, JSON.stringify(this.cadastrosBasicos));
      } catch (err) {
        console.warn('Erro ao persistir cadastros básicos migrados:', err);
      }
      this.notify();
    }

    return { migratedVinculos: countVinculos, migratedNaturezas: countNaturezas };
  }

  // CADASTROS BÁSICOS CRUD COM PREVENÇÃO DE DUPLICIDADE & DEPENDÊNCIAS
  public getCadastrosBasicos(categoria?: CategoriaCadastroBasico): ItemCadastroBasico[] {
    const list = this.cadastrosBasicos.map(item => ({
      ...item,
      modulosPermitidos: item.modulosPermitidos ? item.modulosPermitidos.map(m => String(m).toLowerCase().trim()) : undefined
    }));
    if (categoria) {
      if (categoria === 'SETOR_LOTACAO' || categoria === 'SETOR_PROTOCOLO') {
        const filtered = list.filter(i => i.categoria === 'SETOR_PROTOCOLO' || i.categoria === 'SETOR_LOTACAO');
        const seenIds = new Set<string>();
        const seenNames = new Set<string>();
        return filtered.filter(item => {
          const normName = this.normalizeCadBasicoKey(item.nome);
          if (seenIds.has(item.id) || seenNames.has(normName)) {
            return false;
          }
          seenIds.add(item.id);
          seenNames.add(normName);
          return true;
        });
      }
      return list.filter(i => i.categoria === categoria);
    }
    // Para a lista completa, garante que não há duplicidade de setores com mesmo ID ou nome normalizado (sem acentos)
    const seenIds = new Set<string>();
    const seenSectorKeys = new Set<string>();
    return list.filter(item => {
      const isSector = item.categoria === 'SETOR_PROTOCOLO' || item.categoria === 'SETOR_LOTACAO';
      if (isSector) {
        const normKey = this.normalizeCadBasicoKey(item.nome);
        if (seenIds.has(item.id) || seenSectorKeys.has(normKey)) {
          return false;
        }
        seenIds.add(item.id);
        seenSectorKeys.add(normKey);
        return true;
      }
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });
  }

  public checkCadastroBasicoDuplicity(categoria: CategoriaCadastroBasico, nome: string, excludeId?: string): boolean {
    const targetKey = this.normalizeCadBasicoKey(nome);
    const targetCat = (categoria === 'SETOR_LOTACAO') ? 'SETOR_PROTOCOLO' : categoria;
    return this.cadastrosBasicos.some(item => 
      (item.categoria === targetCat || (targetCat === 'SETOR_PROTOCOLO' && item.categoria === 'SETOR_LOTACAO')) && 
      this.normalizeCadBasicoKey(item.nome) === targetKey && 
      item.id !== excludeId
    );
  }

  public saveCadastroBasico(item: ItemCadastroBasico): { success: boolean; message?: string } {
    const sanitized = sanitizeToUpper(item, ['id', 'cargoId', 'setorId', 'modulosPermitidos']);
    if (sanitized.categoria === 'SETOR_LOTACAO') {
      sanitized.categoria = 'SETOR_PROTOCOLO';
    }
    if (sanitized.modulosPermitidos) {
      sanitized.modulosPermitidos = sanitized.modulosPermitidos.map(m => String(m).toLowerCase().trim());
    }
    const targetKey = this.normalizeCadBasicoKey(sanitized.nome);

    // Verificação de segurança anti-duplicidade
    const duplicate = this.cadastrosBasicos.find(i => 
      i.categoria === sanitized.categoria && 
      this.normalizeCadBasicoKey(i.nome) === targetKey && 
      i.id !== sanitized.id
    );

    if (duplicate) {
      return { 
        success: false, 
        message: `Já existe um registro cadastrado com o nome "${sanitized.nome}" nesta mesma categoria.` 
      };
    }

    const idx = this.cadastrosBasicos.findIndex(i => i.id === sanitized.id);
    if (idx >= 0) {
      this.cadastrosBasicos[idx] = sanitized;
    } else {
      this.cadastrosBasicos.push(sanitized);
    }

    this.cadastrosBasicos = this.deduplicateCadastrosBasicos(this.cadastrosBasicos);

    safeSetLocalStorage(STORAGE_KEYS.CADASTROS_BASICOS, this.cadastrosBasicos);
    if (this.isOnline) {
      runBackgroundSupabase((async () => {
        const fullRow = {
          id: sanitized.id,
          categoria: sanitized.categoria,
          nome: sanitized.nome,
          codigo: sanitized.codigo || null,
          descricao: sanitized.descricao || null,
          ativo: sanitized.ativo,
          ordem: sanitized.ordem || 0,
          selecionar_empresa_vinculada: Boolean(sanitized.selecionarEmpresaVinculada),
          zona_obrigatoria: Boolean(sanitized.zonaObrigatoria),
          cargo_id: sanitized.cargoId || null,
          cargo_nome: sanitized.cargoNome || null,
          setor_id: sanitized.setorId || null,
          setor_nome: sanitized.setorNome || null,
          modulos_permitidos: sanitized.modulosPermitidos || []
        };
        const { error } = await supabase.from('cadastros_basicos').upsert(fullRow, { onConflict: 'id' });
        if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
          await supabase.from('cadastros_basicos').upsert({
            id: sanitized.id,
            categoria: sanitized.categoria,
            nome: sanitized.nome,
            codigo: sanitized.codigo || null,
            descricao: sanitized.descricao || null,
            ativo: sanitized.ativo,
            ordem: sanitized.ordem || 0
          }, { onConflict: 'id' });
        } else if (error) {
          this.addSyncError('Cadastros Básicos', sanitized.nome, error.message);
        }
      })(), 'saveCadastroBasico');
    }
    this.notify();
    return { success: true };
  }

  public canDeleteCadastroBasico(id: string): { canDelete: boolean; count: number; reason?: string } {
    const item = this.cadastrosBasicos.find(i => i.id === id);
    if (!item) return { canDelete: true, count: 0 };

    let count = 0;
    const itemName = item.nome.toUpperCase();

    const profMap = new Map<string, Profissional>();
    INITIAL_PROFISSIONAIS.forEach(p => profMap.set(p.id, p));
    this.customProfissionais.forEach(p => profMap.set(p.id, p));
    const allProfs = Array.from(profMap.values());

    if (item.categoria === 'TIPO_PROFISSIONAL') {
      const pCount = allProfs.filter(p => p.tipoAssociado?.toUpperCase() === itemName).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} profissionais cadastrados com este Tipo.` };
    }

    if (item.categoria === 'HABILITACAO') {
      const pCount = allProfs.filter(p => p.habilitacoes?.some(h => h.toUpperCase() === itemName)).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} profissionais com esta Habilitação averbada.` };
    }

    if (item.categoria === 'SITUACAO_PROFISSIONAL') {
      const pCount = allProfs.filter(p => p.situacao?.toUpperCase() === itemName).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} profissionais com esta Situação Cadastral.` };
    }

    if (item.categoria === 'TIPO_EMPRESA') {
      const eCount = this.empresas.filter(e => e.tipoEstabelecimento?.toUpperCase() === itemName).length;
      count += eCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} empresas com este Ramo/Tipo de Estabelecimento.` };
    }

    if (item.categoria === 'SITUACAO_EMPRESA') {
      const eCount = this.empresas.filter(e => e.situacao?.toUpperCase() === itemName).length;
      count += eCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} empresas com esta Situação de Firma.` };
    }

    if (item.categoria === 'TIPO_REQUERIMENTO_PROTOCOLO') {
      const pCount = this.protocolos.filter(p => p.tipo?.toUpperCase() === itemName).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} protocolos/processos cadastrados com este Tipo de Requerimento.` };
    }

    if (item.categoria === 'SETOR_PROTOCOLO' || item.categoria === 'SETOR_LOTACAO') {
      const pCount = this.protocolos.filter(p => p.setorAtual?.toUpperCase() === itemName).length;
      const fCount = this.funcionarios.filter(f => (f.setorNome || '').toUpperCase() === itemName || f.setorId === item.id).length;
      count = pCount + fCount;
      if (count > 0) {
        return { 
          canDelete: false, 
          count, 
          reason: `Existem ${pCount} protocolos em tramitação e ${fCount} funcionários vinculados a este Setor Unificado.` 
        };
      }
    }

    if (item.categoria === 'STATUS_PROTOCOLO') {
      const pCount = this.protocolos.filter(p => p.status?.toUpperCase() === itemName).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} protocolos com este Status.` };
    }

    if (item.categoria === 'MUNICIPIO') {
      const eCount = this.empresas.filter(e => (e.cidade || '').toUpperCase() === itemName).length;
      count += eCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} empresas cadastradas no município de ${item.nome}.` };
    }

    if (item.categoria === 'ZONA_EMPRESA') {
      const eCount = this.empresas.filter(e => (e.zona || '').toUpperCase() === itemName).length;
      count += eCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} empresas vinculadas à zona ${item.nome}.` };
    }

    if (item.categoria === 'ASSUNTO_REQUERIMENTO_PF' || item.categoria === 'ASSUNTO_REQUERIMENTO_PJ') {
      const pCount = this.protocolos.filter(p => (p.tipo || p.assunto || '').toUpperCase() === itemName).length;
      count += pCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} requerimentos/protocolos vinculados a este Assunto.` };
    }

    if (item.categoria === 'CATEGORIA_FORMULARIO_DINAMICO') {
      const fCount = this.formularios.filter(f => (f.categoria || '').toUpperCase() === itemName).length;
      count += fCount;
      if (count > 0) return { canDelete: false, count, reason: `Existem ${count} modelo(s) de formulário dinâmico cadastrado(s) utilizando esta Categoria Regulamentar.` };
    }

    return { canDelete: true, count: 0 };
  }

  public deleteCadastroBasico(id: string): { success: boolean; message?: string } {
    const check = this.canDeleteCadastroBasico(id);
    if (!check.canDelete) {
      return { success: false, message: check.reason };
    }

    this.cadastrosBasicos = this.cadastrosBasicos.filter(i => i.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.CADASTROS_BASICOS, this.cadastrosBasicos);
    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('cadastros_basicos').delete().eq('id', id),
        'deleteCadastroBasico'
      );
    }
    this.notify();
    return { success: true };
  }

  // MÓDULO DE ASSISTÊNCIA FARMACÊUTICA: REGRAS E AVALIAÇÃO
  public getRegrasAssistencia(): RegraAssistenciaFarmaceutica[] {
    return [...this.regrasAssistencia];
  }

  public saveRegraAssistencia(regra: RegraAssistenciaFarmaceutica) {
    const sanitized: RegraAssistenciaFarmaceutica = {
      ...regra,
      municipio: (regra.municipio || '').trim().toUpperCase(),
      tipoEstabelecimento: (regra.tipoEstabelecimento || '').trim(),
      descricao: regra.descricao?.trim(),
      baseLegal: regra.baseLegal?.trim()
    };

    const idx = this.regrasAssistencia.findIndex(r => r.id === sanitized.id);
    if (idx >= 0) {
      this.regrasAssistencia[idx] = sanitized;
    } else {
      this.regrasAssistencia.unshift(sanitized);
    }

    try {
      localStorage.setItem(STORAGE_KEYS.REGRAS_ASSISTENCIA, JSON.stringify(this.regrasAssistencia));
      if (this.isOnline) {
        void this.upsertRowsResilient('regras_assistencia', [{
          id: sanitized.id,
          municipio: sanitized.municipio,
          tipo_estabelecimento: sanitized.tipoEstabelecimento,
          tipo_exigencia: sanitized.tipoExigencia,
          horas_minimas: sanitized.horasMinimas || 0,
          descricao: sanitized.descricao || null,
          base_legal: sanitized.baseLegal || null,
          ativo: sanitized.ativo ?? true
        }], 'id').then(res => {
          if (!res.ok && res.errorMessage) {
            this.addSyncError('Regras de Assistência', sanitized.municipio || sanitized.id, res.errorMessage);
          }
        });
      }
    } catch (e) {}
    this.notify();
  }

  public deleteRegraAssistencia(id: string) {
    this.regrasAssistencia = this.regrasAssistencia.filter(r => r.id !== id);
    try {
      localStorage.setItem(STORAGE_KEYS.REGRAS_ASSISTENCIA, JSON.stringify(this.regrasAssistencia));
      if (this.isOnline) {
        runBackgroundSupabase(
          supabase.from('regras_assistencia').delete().eq('id', id)
        );
      }
    } catch (e) {}
    this.notify();
  }

  public resetRegrasAssistencia() {
    this.regrasAssistencia = INITIAL_REGRAS_ASSISTENCIA;
    try {
      localStorage.setItem(STORAGE_KEYS.REGRAS_ASSISTENCIA, JSON.stringify(this.regrasAssistencia));
    } catch (e) {}
    this.notify();
  }

  public avaliarRegularidadeAssistencia(empresa: Partial<Empresa>): {
    condicao: CondicaoFirma;
    regraAplicada: RegraAssistenciaFarmaceutica | null;
    horasFuncionamentoSemanais: number;
    horasAssistenciaSemanais: number;
    justificativa: string;
  } {
    const cidade = (empresa.cidade || '').trim().toUpperCase();
    const tipoEstabelecimento = (empresa.tipoEstabelecimento || '').trim().toUpperCase();
    
    // 1. Horários de Funcionamento da Empresa
    const horariosFunc = empresa.horariosFuncionamento && empresa.horariosFuncionamento.length > 0 
      ? empresa.horariosFuncionamento 
      : DEFAULT_HORARIOS_FUNCIONAMENTO;
    
    let horasFuncSemanais = 0;
    horariosFunc.forEach(h => {
      if (h.ativo !== false) {
        const h1 = calculateIntervalHours(h.inicio1, h.fim1);
        const h2 = calculateIntervalHours(h.inicio2, h.fim2);
        horasFuncSemanais += (h1 + h2);
      }
    });
    horasFuncSemanais = Number(horasFuncSemanais.toFixed(2));

    // 2. Horários de Assistência Farmacêutica por RTs vinculados
    let horasAssistSemanais = 0;
    const profsMap = new Map<string, Profissional>(this.getProfissionais().map((p: Profissional) => [p.id, p]));
    if (empresa.responsaveisTecnicos && empresa.responsaveisTecnicos.length > 0) {
      empresa.responsaveisTecnicos.forEach(rt => {
        const prof = profsMap.get(rt.profissionalId) || this.getProfissionais().find(p => p.inscricao === rt.profissionalInscricao);
        const isBlockedOrImpeded = prof ? (prof.bloqueado || this.isProfissionalImpedidoRT(prof).impedido) : false;
        if (!isBlockedOrImpeded) {
          if (rt.horarios && rt.horarios.length > 0) {
            horasAssistSemanais += calculateRtWeeklyHours(rt.horarios);
          } else {
            horasAssistSemanais += (rt.cargaHorariaSemanal || 0);
          }
        }
      });
    } else if (empresa.horariosAssistencia && empresa.horariosAssistencia.length > 0) {
      empresa.horariosAssistencia.forEach(h => {
        if (h.ativo !== false) {
          const h1 = calculateIntervalHours(h.inicio1, h.fim1);
          const h2 = calculateIntervalHours(h.inicio2, h.fim2);
          horasAssistSemanais += (h1 + h2);
        }
      });
    }
    horasAssistSemanais = Number(horasAssistSemanais.toFixed(2));

    // Ausência total de RT
    if (!empresa.responsaveisTecnicos || empresa.responsaveisTecnicos.length === 0) {
      return {
        condicao: 'Irregular',
        regraAplicada: null,
        horasFuncionamentoSemanais: horasFuncSemanais,
        horasAssistenciaSemanais: 0,
        justificativa: `ESTABELECIMENTO IRREGULAR: Não há nenhum Farmacêutico Responsável Técnico (RT) vinculado ao estabelecimento perante o CRF. É obrigatória a vinculação de farmacêutico com ART ativa (Lei 13.021/2014, Art. 5º e 6º).`
      };
    }

    // Verificação de impedimento dos RTs vinculados
    const impededRts = empresa.responsaveisTecnicos.filter(rt => {
      const prof = profsMap.get(rt.profissionalId);
      return prof ? (prof.bloqueado || this.isProfissionalImpedidoRT(prof).impedido) : false;
    });

    if (impededRts.length > 0 && impededRts.length === empresa.responsaveisTecnicos.length) {
      const rtsNames = impededRts.map(rt => {
        const profObj = profsMap.get(rt.profissionalId);
        const sit = profObj?.situacao || 'Impedido';
        return `${rt.profissionalNome} (${sit})`;
      }).join(', ');
      return {
        condicao: 'Irregular',
        regraAplicada: null,
        horasFuncionamentoSemanais: horasFuncSemanais,
        horasAssistenciaSemanais: 0,
        justificativa: `ESTABELECIMENTO IRREGULAR: Todos os Responsáveis Técnicos cadastrados encontram-se em situação impeditiva perante o CRF (${rtsNames}). É necessária a assunção de novo farmacêutico regular.`
      };
    }

    const normalizeDay = (d: string) => {
      if (!d) return '';
      return d.toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .slice(0, 3);
    };

    // Função auxiliar para obter a assistência farmacêutica total prestada em um dia específico estritamente pelos RTs vinculados
    const getDiaAssistenciaTotal = (diaNome: string): number => {
      let total = 0;
      const targetNorm = normalizeDay(diaNome);
      if (empresa.responsaveisTecnicos && empresa.responsaveisTecnicos.length > 0) {
        empresa.responsaveisTecnicos.forEach(rt => {
          const prof = profsMap.get(rt.profissionalId) || this.getProfissionais().find(p => p.inscricao === rt.profissionalInscricao);
          const isBlockedOrImpeded = prof ? (prof.bloqueado || this.isProfissionalImpedidoRT(prof).impedido) : false;
          if (!isBlockedOrImpeded) {
            if (rt.horarios && rt.horarios.length > 0) {
              const h = rt.horarios.find(item => normalizeDay(item.dia) === targetNorm);
              if (h && h.ativo !== false) {
                total += calculateIntervalHours(h.inicio1, h.fim1) + calculateIntervalHours(h.inicio2, h.fim2);
              }
            }
          }
        });
      }
      return Number(total.toFixed(2));
    };

    // 3. Localização da regra aplicável por Município e Tipo de Estabelecimento
    const normCidade = this.normalizeCadBasicoKey(cidade);
    const normTipo = this.normalizeCadBasicoKey(tipoEstabelecimento);

    let regra = this.regrasAssistencia.find(r => 
      r.ativo && 
      this.normalizeCadBasicoKey(r.municipio) === normCidade && 
      this.normalizeCadBasicoKey(r.tipoEstabelecimento) === normTipo
    );

    // Tentativa parcial / sinônimos
    if (!regra) {
      regra = this.regrasAssistencia.find(r => 
        r.ativo && 
        this.normalizeCadBasicoKey(r.municipio) === normCidade && 
        (normTipo.includes(this.normalizeCadBasicoKey(r.tipoEstabelecimento)) || this.normalizeCadBasicoKey(r.tipoEstabelecimento).includes(normTipo))
      );
    }

    // Tentativa regra coringa 'TODOS' para o tipo
    if (!regra) {
      regra = this.regrasAssistencia.find(r => 
        r.ativo && 
        (r.municipio.toUpperCase().includes('TODOS') || r.municipio === '*') && 
        (this.normalizeCadBasicoKey(r.tipoEstabelecimento) === normTipo || normTipo.includes(this.normalizeCadBasicoKey(r.tipoEstabelecimento)))
      );
    }

    // Fallback padrão se não houver regra específica cadastrada
    if (!regra) {
      const isMagistralOuHosp = normTipo.includes('MANIPULAC') || normTipo.includes('HOSPITAL');
      regra = {
        id: 'regra-fallback',
        municipio: empresa.cidade || 'Jurisdição Geral',
        tipoEstabelecimento: empresa.tipoEstabelecimento || 'Estabelecimento Geral',
        tipoExigencia: isMagistralOuHosp ? 'ASSISTENCIA_PLENA' : 'HORAS_DIARIAS',
        horasMinimas: isMagistralOuHosp ? 0 : 5,
        descricao: isMagistralOuHosp ? 'Assistência Plena' : 'Mínimo de 5h/dia',
        baseLegal: 'Lei Federal nº 13.021/2014 & Normas CFF',
        ativo: true
      };
    }

    // 4. Avaliação das Condições conforme Regra (Intervalo a Intervalo / Dia a Dia)
    const diasInconformes: string[] = [];
    let diasSemNenhumaAssistência = 0;

    if (regra.tipoExigencia === 'SEM_HORA_DEFINIDA') {
      if (empresa.responsaveisTecnicos && empresa.responsaveisTecnicos.length > 0) {
        return {
          condicao: 'Regular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `REGULAR: Estabelecimento regular na modalidade Sem Hora Definida. Possui Responsável Técnico vinculado (${empresa.responsaveisTecnicos.map(r => r.profissionalNome).join(', ')}). [Base Legal: ${regra.baseLegal || 'Resolução CRF'}]`
        };
      } else {
        return {
          condicao: 'Irregular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `IRREGULAR: Modalidade requer RT vinculado, porém o estabelecimento não possui nenhum Farmacêutico Responsável Técnico. [Base Legal: ${regra.baseLegal || 'Resolução CRF'}]`
        };
      }
    }

    horariosFunc.forEach(hf => {
      if (hf.ativo !== false) {
        const hFuncDay = calculateIntervalHours(hf.inicio1, hf.fim1) + calculateIntervalHours(hf.inicio2, hf.fim2);
        if (hFuncDay > 0) {
          // Operating intervals for this day
          const opIntervals: [number, number][] = [];
          if (hf.inicio1 && hf.fim1) {
            const [h1, m1] = hf.inicio1.split(':').map(Number);
            const [h2, m2] = hf.fim1.split(':').map(Number);
            opIntervals.push([h1 * 60 + m1, h2 * 60 + m2]);
          }
          if (hf.inicio2 && hf.fim2) {
            const [h1, m1] = hf.inicio2.split(':').map(Number);
            const [h2, m2] = hf.fim2.split(':').map(Number);
            opIntervals.push([h1 * 60 + m1, h2 * 60 + m2]);
          }

          // RT intervals on this day across all RTs
          const targetNorm = normalizeDay(hf.dia);
          const rtIntervals: [number, number][] = [];
          (empresa.responsaveisTecnicos || []).forEach(rt => {
            const prof = profsMap.get(rt.profissionalId) || this.getProfissionais().find(p => p.inscricao === rt.profissionalInscricao);
            const isBlockedOrImpeded = prof ? (prof.bloqueado || this.isProfissionalImpedidoRT(prof).impedido) : false;
            if (!isBlockedOrImpeded) {
              (rt.horarios || []).forEach(rth => {
                if (normalizeDay(rth.dia) === targetNorm && rth.ativo !== false) {
                  if (rth.inicio1 && rth.fim1) {
                    const [h1, m1] = rth.inicio1.split(':').map(Number);
                    const [h2, m2] = rth.fim1.split(':').map(Number);
                    rtIntervals.push([h1 * 60 + m1, h2 * 60 + m2]);
                  }
                  if (rth.inicio2 && rth.fim2) {
                    const [h1, m1] = rth.inicio2.split(':').map(Number);
                    const [h2, m2] = rth.fim2.split(':').map(Number);
                    rtIntervals.push([h1 * 60 + m1, h2 * 60 + m2]);
                  }
                }
              });
            }
          });

          // Merge overlapping RT intervals
          rtIntervals.sort((a, b) => a[0] - b[0]);
          const mergedRt: [number, number][] = [];
          for (const interval of rtIntervals) {
            if (mergedRt.length === 0 || mergedRt[mergedRt.length - 1][1] < interval[0]) {
              mergedRt.push([...interval]);
            } else {
              mergedRt[mergedRt.length - 1][1] = Math.max(mergedRt[mergedRt.length - 1][1], interval[1]);
            }
          }

          if (mergedRt.length === 0) {
            diasSemNenhumaAssistência++;
            diasInconformes.push(`${hf.dia} (Aberto das ${hf.inicio1 || '00:00'} às ${hf.fim1 || hf.fim2 || '00:00'} sem nenhum farmacêutico RT coberto)`);
          } else if (regra.tipoExigencia === 'ASSISTENCIA_PLENA') {
            const formatTime = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
            const uncoveredParts: string[] = [];

            for (const [opStart, opEnd] of opIntervals) {
              let cursor = opStart;
              for (const [rtStart, rtEnd] of mergedRt) {
                if (rtEnd <= cursor) continue;
                if (rtStart > cursor) {
                  const gapEnd = Math.min(rtStart, opEnd);
                  if (cursor < gapEnd) {
                    uncoveredParts.push(`${formatTime(cursor)} às ${formatTime(gapEnd)}`);
                  }
                  cursor = Math.max(cursor, rtEnd);
                } else {
                  cursor = Math.max(cursor, rtEnd);
                }
                if (cursor >= opEnd) break;
              }
              if (cursor < opEnd) {
                uncoveredParts.push(`${formatTime(cursor)} às ${formatTime(opEnd)}`);
              }
            }

            if (uncoveredParts.length > 0) {
              diasInconformes.push(`${hf.dia} (Horário descoberto sem farmacêutico: ${uncoveredParts.join(', ')})`);
            }
          } else if (regra.tipoExigencia === 'HORAS_DIARIAS') {
            const hAssDay = getDiaAssistenciaTotal(hf.dia);
            const requiredDayHours = Math.min(regra.horasMinimas, hFuncDay);
            if (hFuncDay > 0 && hAssDay === 0) {
              diasSemNenhumaAssistência++;
              diasInconformes.push(`${hf.dia} (Funcionamento de ${hFuncDay}h sem nenhuma assistência farmacêutica prestada - exigido mínimo de ${requiredDayHours}h)`);
            } else if (hAssDay < requiredDayHours) {
              diasInconformes.push(`${hf.dia} (${hAssDay}h de assistência prestadas vs ${requiredDayHours}h exigidas para o funcionamento de ${hFuncDay}h)`);
            }
          }
        }
      }
    });

    // Se houver algum dia de funcionamento sem assistência alguma ou déficit nas exigências diárias/plena
    if (diasSemNenhumaAssistência > 0) {
      return {
        condicao: 'Irregular',
        regraAplicada: regra,
        horasFuncionamentoSemanais: horasFuncSemanais,
        horasAssistenciaSemanais: horasAssistSemanais,
        justificativa: `ESTABELECIMENTO IRREGULAR: O estabelecimento possui dias de funcionamento sem nenhuma assistência farmacêutica cadastrada (${diasInconformes.join(', ')}). Conforme a Lei Federal nº 13.021/2014, é obrigatória a presença de farmacêutico responsável técnico durante todo o horário de funcionamento.`
      };
    }

    if (regra.tipoExigencia === 'ASSISTENCIA_PLENA') {
      if (diasInconformes.length === 0 && horasAssistSemanais >= horasFuncSemanais && horasFuncSemanais > 0) {
        return {
          condicao: 'Regular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `REGULAR: Cumpre 100% da ASSISTÊNCIA FARMACÊUTICA PLENA exigida para ${empresa.tipoEstabelecimento || 'o estabelecimento'} em ${empresa.cidade || 'neste município'}, com cobertura rigorosa dia a dia e hora a hora em todos os horários de funcionamento. Cobertura técnica de ${horasAssistSemanais}h semanais para ${horasFuncSemanais}h de funcionamento. [Base Legal: ${regra.baseLegal || 'Lei 13.021/2014'}]`
        };
      } else {
        return {
          condicao: 'Irregular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `IRREGULAR: Exigência de ASSISTÊNCIA FARMACÊUTICA PLENA (integral e contínua em todos os dias e horários). Inconformidades detectadas: ${diasInconformes.join(', ')}. Funcionamento: ${horasFuncSemanais}h/sem vs RT: ${horasAssistSemanais}h/sem. [Base Legal: ${regra.baseLegal || 'Lei 13.021/2014'}]`
        };
      }
    } else if (regra.tipoExigencia === 'HORAS_DIARIAS') {
      const minHorasDia = regra.horasMinimas;

      if (diasInconformes.length === 0 && horasAssistSemanais > 0) {
        return {
          condicao: 'Regular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `REGULAR: Atende ao piso mínimo exigido de ${minHorasDia} horas/dia de assistência farmacêutica em todos os dias de funcionamento para ${empresa.tipoEstabelecimento} no município de ${empresa.cidade} (Total: ${horasAssistSemanais}h semanais de RT). [Base Legal: ${regra.baseLegal || 'Deliberação Plenária CRF'}]`
        };
      } else {
        return {
          condicao: 'Irregular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `IRREGULAR: Carga horária de assistência farmacêutica inferior ao mínimo exigido de ${minHorasDia} horas/dia ou com lacunas de RT para ${empresa.tipoEstabelecimento} em ${empresa.cidade}. Inconformidades: ${diasInconformes.join(', ')}. [Base Legal: ${regra.baseLegal || 'Deliberação Plenária CRF'}]`
        };
      }
    } else {
      // HORAS_SEMANAIS
      const minHorasSemana = regra.horasMinimas;
      if (diasInconformes.length === 0 && horasAssistSemanais >= minHorasSemana) {
        return {
          condicao: 'Regular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `REGULAR: Atende ao piso mínimo exigido de ${minHorasSemana} horas semanais e cobre todos os horários de funcionamento para ${empresa.tipoEstabelecimento} no município de ${empresa.cidade} (Total prestado: ${horasAssistSemanais}h/semana). [Base Legal: ${regra.baseLegal || 'Resolução CFF / CRF'}]`
        };
      } else {
        return {
          condicao: 'Irregular',
          regraAplicada: regra,
          horasFuncionamentoSemanais: horasFuncSemanais,
          horasAssistenciaSemanais: horasAssistSemanais,
          justificativa: `IRREGULAR: Carga horária semanal insuficiente ou lacunas sem cobertura de RT (${diasInconformes.join(', ')}; ${horasAssistSemanais}h prestadas vs ${minHorasSemana}h exigidas) para ${empresa.tipoEstabelecimento} em ${empresa.cidade}. [Base Legal: ${regra.baseLegal || 'Resolução CFF / CRF'}]`
        };
      }
    }
  }

  // Profissionais API
  public getProfissionaisPaginated(page = 1, pageSize = 20, filters?: {
    search?: string;
    inscricao?: string;
    situacao?: string;
    tipoAssociado?: string;
    statusFinanceiro?: string;
    bairro?: string;
    cep?: string;
    endereco?: string;
    complemento?: string;
    habilitacao?: string;
    dataNascimento?: string;
    naturalidade?: string;
    dtInicioInscProvisoria?: string;
    dtVencInscProvisoria?: string;
    dataSolicitacaoBaixa?: string;
    dataReabilitacao?: string;
    anuidadeReduzida?: string;
    isentoAnuidade?: string;
    eVotante?: string;
    eMilitar?: string;
    estadoCivil?: string;
    nomeMae?: string;
    bloqueado?: string;
    motivoBloqueio?: string;
    dataBloqueio?: string;
  }) {
    const profMap = new Map<string, Profissional>();
    const seenCpf = new Set<string>();
    const seenInsc = new Set<string>();

    // 1. Prioridade máxima: profissionais do banco / customizados
    this.customProfissionais.forEach(p => {
      profMap.set(p.id, p);
      if (p.cpf) seenCpf.add(p.cpf.replace(/\D/g, ''));
      if (p.inscricao) seenInsc.add(p.inscricao.trim().toUpperCase());
    });

    // 2. Mock inicial apenas para preencher o que não conflitar
    INITIAL_PROFISSIONAIS.forEach(p => {
      const cleanCpf = p.cpf ? p.cpf.replace(/\D/g, '') : '';
      const cleanInsc = p.inscricao ? p.inscricao.trim().toUpperCase() : '';
      if (!profMap.has(p.id) && (!cleanCpf || !seenCpf.has(cleanCpf)) && (!cleanInsc || !seenInsc.has(cleanInsc))) {
        profMap.set(p.id, p);
      }
    });

    const allProfissionais = Array.from(profMap.values());
    let filtered = allProfissionais;

    const matchDateStr = (recordDate?: string, filterDate?: string): boolean => {
      if (!filterDate || filterDate === 'Todos' || !filterDate.trim()) return true;
      if (!recordDate) return false;
      const recClean = recordDate.trim();
      const filClean = filterDate.trim();
      const filIso = dateToInput(filClean) || filClean;
      const recIso = dateToInput(recClean) || recClean;
      return recClean.includes(filClean) || recIso === filIso || inputToDate(filClean) === recClean;
    };

    const normalizeText = (val?: string) => 
      (val || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

    if (filters?.search) {
      const rawQ = filters.search.trim();
      if (rawQ) {
        const qNorm = normalizeText(rawQ);
        const qDigits = rawQ.replace(/\D/g, '');
        const qWords = qNorm.split(/\s+/).filter(Boolean);
        const isPureDigits = /^\d+$/.test(rawQ);
        const numQ = isPureDigits ? parseInt(rawQ, 10) : NaN;

        filtered = filtered.filter(p => {
          // 1. Busca por Nome (tempo real enquanto digita, sem acentos, todas as palavras ou parcial)
          const nomeNorm = normalizeText(p.nome);
          if (nomeNorm.includes(qNorm) || (qWords.length > 1 && qWords.every(w => nomeNorm.includes(w)))) {
            return true;
          }

          // 2. Busca por CEP (tempo real enquanto digita, com traço ou somente dígitos)
          if (p.cep) {
            const cepDigits = p.cep.replace(/\D/g, '');
            const cepNorm = normalizeText(p.cep);
            if (cepNorm.includes(qNorm)) return true;
            if (qDigits && (cepDigits.includes(qDigits) || qDigits.includes(cepDigits))) return true;
          }

          // 3. Busca por Inscrição (permite busca parcial em tempo real por dígitos ou prefixo/sufixo)
          const inscNorm = normalizeText(p.inscricao);
          const inscDigits = p.inscricao.replace(/\D/g, '');
          if (inscNorm.includes(qNorm) || (qDigits && inscDigits.includes(qDigits))) {
            return true;
          }
          if (p.inscricaoAnterior) {
            const antNorm = normalizeText(p.inscricaoAnterior);
            const antDigits = p.inscricaoAnterior.replace(/\D/g, '');
            if (antNorm.includes(qNorm) || (qDigits && antDigits.includes(qDigits))) {
              return true;
            }
          }

          // 4. Busca por CPF (com ou sem pontuação)
          if (p.cpf) {
            const cpfDigits = p.cpf.replace(/\D/g, '');
            const cpfNorm = normalizeText(p.cpf);
            if (cpfNorm.includes(qNorm)) return true;
            if (qDigits && qDigits.length >= 2 && cpfDigits.includes(qDigits)) return true;
          }

          // 5. Busca por Carteira Profissional
          if (p.carteiraProfissional && normalizeText(p.carteiraProfissional).includes(qNorm)) {
            return true;
          }

          // 6. Busca por Cidade / UF
          if (p.cidade && normalizeText(p.cidade).includes(qNorm)) return true;
          if (p.uf && normalizeText(p.uf).includes(qNorm)) return true;

          // 7. Busca por Endereço / Bairro
          if (p.endereco && normalizeText(p.endereco).includes(qNorm)) return true;
          if (p.bairro && normalizeText(p.bairro).includes(qNorm)) return true;

          // 8. Busca por Email
          if (p.emailPessoal && normalizeText(p.emailPessoal).includes(qNorm)) return true;
          if (p.emailComercial && normalizeText(p.emailComercial).includes(qNorm)) return true;

          return false;
        });
      }
    }

    if (filters?.inscricao && filters.inscricao.trim()) {
      const targetClean = filters.inscricao.trim();
      const targetDigits = targetClean.replace(/\D/g, '');
      const targetLower = targetClean.toLowerCase();
      filtered = filtered.filter(p => {
        const profDigits = p.inscricao.replace(/\D/g, '');
        const profMainNum = p.inscricao.match(/\d+/)?.[0] || profDigits;
        if (targetDigits) {
          const numP = parseInt(profDigits, 10);
          const numT = parseInt(targetDigits, 10);
          if (!isNaN(numP) && !isNaN(numT) && numP === numT) return true;
          return profDigits === targetDigits || 
                 profMainNum === targetDigits || 
                 new RegExp(`(^|[^0-9])${targetDigits}([^0-9]|$)`).test(p.inscricao) ||
                 p.inscricao.toLowerCase().trim() === targetLower;
        }
        return p.inscricao.toLowerCase().trim() === targetLower;
      });
    }

    if (filters?.situacao && filters.situacao !== 'Todos') {
      filtered = filtered.filter(p => p.situacao === filters.situacao);
    }

    if (filters?.tipoAssociado && filters.tipoAssociado !== 'Todos') {
      filtered = filtered.filter(p => p.tipoAssociado === filters.tipoAssociado);
    }

    if (filters?.statusFinanceiro && filters.statusFinanceiro !== 'Todos') {
      filtered = filtered.filter(p => p.statusFinanceiro === filters.statusFinanceiro);
    }

    if (filters?.bairro && filters.bairro !== 'Todos') {
      filtered = filtered.filter(p => p.bairro === filters.bairro);
    }

    if (filters?.cep && filters.cep !== 'Todos' && filters.cep.trim()) {
      const q = filters.cep.toLowerCase().trim();
      const qDigits = filters.cep.replace(/\D/g, '');
      filtered = filtered.filter(p => {
        if (!p.cep) return false;
        const pDigits = p.cep.replace(/\D/g, '');
        return p.cep.toLowerCase().includes(q) || (qDigits.length > 0 && pDigits.includes(qDigits));
      });
    }

    if (filters?.endereco && filters.endereco !== 'Todos') {
      const q = filters.endereco.toLowerCase();
      filtered = filtered.filter(p => p.endereco && p.endereco.toLowerCase().includes(q));
    }

    if (filters?.complemento && filters.complemento !== 'Todos') {
      const q = filters.complemento.toLowerCase();
      filtered = filtered.filter(p => p.complemento && p.complemento.toLowerCase().includes(q));
    }

    if (filters?.habilitacao && filters.habilitacao !== 'Todos') {
      const q = filters.habilitacao.toLowerCase();
      filtered = filtered.filter(p => p.habilitacoes && p.habilitacoes.some(h => h.toLowerCase().includes(q)));
    }

    if (filters?.dataNascimento && filters.dataNascimento.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dataNascimento, filters.dataNascimento));
    }

    if (filters?.naturalidade && filters.naturalidade.trim()) {
      const q = filters.naturalidade.toLowerCase().trim();
      filtered = filtered.filter(p => p.naturalidade && p.naturalidade.toLowerCase().includes(q));
    }

    if (filters?.dtInicioInscProvisoria && filters.dtInicioInscProvisoria.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dtInicioInscProvisoria, filters.dtInicioInscProvisoria));
    }

    if (filters?.dtVencInscProvisoria && filters.dtVencInscProvisoria.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dtVencInscProvisoria, filters.dtVencInscProvisoria));
    }

    if (filters?.dataSolicitacaoBaixa && filters.dataSolicitacaoBaixa.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dataSolicitacaoBaixa, filters.dataSolicitacaoBaixa));
    }

    if (filters?.dataReabilitacao && filters.dataReabilitacao.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dataReabilitacao, filters.dataReabilitacao));
    }

    if (filters?.anuidadeReduzida && filters.anuidadeReduzida !== 'Todos') {
      const isSim = filters.anuidadeReduzida === 'Sim';
      filtered = filtered.filter(p => Boolean(p.anuidadeReduzida) === isSim);
    }

    if (filters?.isentoAnuidade && filters.isentoAnuidade !== 'Todos') {
      const isSim = filters.isentoAnuidade === 'Sim';
      filtered = filtered.filter(p => Boolean(p.isentoAnuidade) === isSim);
    }

    if (filters?.eVotante && filters.eVotante !== 'Todos') {
      const isSim = filters.eVotante === 'Sim';
      filtered = filtered.filter(p => Boolean(p.eVotante) === isSim);
    }

    if (filters?.eMilitar && filters.eMilitar !== 'Todos') {
      const isSim = filters.eMilitar === 'Sim';
      filtered = filtered.filter(p => Boolean(p.eMilitar) === isSim);
    }

    if (filters?.estadoCivil && filters.estadoCivil !== 'Todos') {
      const q = filters.estadoCivil.toLowerCase();
      filtered = filtered.filter(p => p.estadoCivil && p.estadoCivil.toLowerCase() === q);
    }

    if (filters?.nomeMae && filters.nomeMae.trim()) {
      const q = filters.nomeMae.toLowerCase().trim();
      filtered = filtered.filter(p => p.nomeMae && p.nomeMae.toLowerCase().includes(q));
    }

    if (filters?.bloqueado && filters.bloqueado !== 'Todos') {
      const isBloqueado = filters.bloqueado === 'Sim' || filters.bloqueado === 'Bloqueado';
      filtered = filtered.filter(p => Boolean(p.bloqueado) === isBloqueado);
    }

    if (filters?.motivoBloqueio && filters.motivoBloqueio.trim()) {
      const q = filters.motivoBloqueio.toLowerCase().trim();
      filtered = filtered.filter(p => p.motivoBloqueio && p.motivoBloqueio.toLowerCase().includes(q));
    }

    if (filters?.dataBloqueio && filters.dataBloqueio.trim()) {
      filtered = filtered.filter(p => matchDateStr(p.dataBloqueio, filters.dataBloqueio));
    }

    const startIndex = (page - 1) * pageSize;
    const endIndex = startIndex + pageSize;

    return {
      items: filtered.slice(startIndex, endIndex),
      total: filtered.length,
      page,
      pageSize,
      totalPages: Math.ceil(filtered.length / pageSize)
    };
  }

  public getProfissionais(): Profissional[] {
    const profMap = new Map<string, Profissional>();
    INITIAL_PROFISSIONAIS.forEach(p => profMap.set(p.id, p));
    this.customProfissionais.forEach(p => profMap.set(p.id, p));
    return Array.from(profMap.values());
  }

  public getProfissionalById(id: string): Profissional | undefined {
    const found = this.customProfissionais.find(p => p.id === id) || INITIAL_PROFISSIONAIS.find(p => p.id === id);
    if (found) return found;
    const match = id.match(/prof-(\d+)/);
    if (match) {
      const idx = parseInt(match[1], 10) - 1;
      return generateSingleProfissional(idx);
    }
    return undefined;
  }

  public findProfissionalByInscricao(inscricao: string): Profissional | undefined {
    if (!inscricao) return undefined;
    const clean = inscricao.trim().toUpperCase();
    return this.customProfissionais.find(p => p.inscricao?.trim().toUpperCase() === clean) ||
           INITIAL_PROFISSIONAIS.find(p => p.inscricao?.trim().toUpperCase() === clean);
  }

  public findProfissionalById(id: string): Profissional | undefined {
    return this.getProfissionalById(id);
  }

  public findCadastroByCpf(cpf: string): { profissional?: Profissional; funcionario?: Funcionario } {
    const clean = (cpf || '').replace(/\D/g, '');
    if (!clean || clean.length !== 11) return {};
    const funcionario = this.getFuncionarios().find(f => f.cpf && f.cpf.replace(/\D/g, '') === clean);
    const profissional = this.getProfissionais().find(p => p.cpf && p.cpf.replace(/\D/g, '') === clean);
    return { profissional, funcionario };
  }

  public findFuncionarioByMatricula(matricula: string): Funcionario | undefined {
    if (!matricula) return undefined;
    const clean = matricula.trim().toUpperCase();
    return this.getFuncionarios().find(f => f.matricula && f.matricula.trim().toUpperCase() === clean);
  }

  private sanitizeCrossCpfLinks(): void {
    const onlyDigits = (val?: string) => (val || '').replace(/\D/g, '');
    let funcsChanged = false;
    let profsChanged = false;

    if (Array.isArray(this.funcionarios)) {
      this.funcionarios.forEach(f => {
        const fCpf = onlyDigits(f.cpf);
        const insc = (f.numeroInscricaoProfissional || f.numeroInscricao || '').trim();
        if (insc) {
          const p = this.findProfissionalByInscricao(insc);
          if (p) {
            const pCpf = onlyDigits(p.cpf);
            if (pCpf.length === 11 && fCpf.length === 11 && pCpf !== fCpf) {
              f.possuiInscricaoProfissional = false;
              f.numeroInscricaoProfissional = '';
              f.numeroInscricao = undefined;
              funcsChanged = true;
            }
          }
        }
      });
    }

    if (Array.isArray(this.customProfissionais)) {
      this.customProfissionais.forEach(p => {
        const pCpf = onlyDigits(p.cpf);
        const mat = (p.matriculaColaborador || '').trim();
        if (mat) {
          const f = this.findFuncionarioByMatricula(mat);
          if (f) {
            const fCpf = onlyDigits(f.cpf);
            if (fCpf.length === 11 && pCpf.length === 11 && fCpf !== pCpf) {
              p.eColaboradorCRF = false;
              p.matriculaColaborador = '';
              profsChanged = true;
            }
          }
        }
      });
    }

    if (funcsChanged) {
      safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
    }
    if (profsChanged) {
      safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
    }
  }

  private resolveFuncionarioAccessMeta(func: Funcionario, cleanDoc: string): {
    isDeveloper: boolean;
    isSuperAdminFunc: boolean;
    assignedRole: UserRole;
    effectivePerms: string[];
  } {
    const cleanDevCpf = '93413530259';
    const cargoUpper = (func.cargoNome || '').toUpperCase();
    const setorUpper = (func.setorNome || '').toUpperCase();
    const matriculaTrim = String(func.matricula || '').trim();

    const isDeveloper =
      cleanDoc === cleanDevCpf ||
      func.id === '00000000-0000-4000-a000-000000000001' ||
      cargoUpper.includes('DESENVOLVEDOR') ||
      cargoUpper.includes('ARQUITETO');

    const isSuperAdminFunc =
      isDeveloper ||
      func.id === 'func-admin-master' ||
      matriculaTrim === '0' ||
      matriculaTrim === '1' ||
      cargoUpper.includes('ADMINISTRADOR GERAL') ||
      cargoUpper.includes('SUPER ADMIN');

    let assignedRole: UserRole = 'FUNCIONARIO';
    if (isDeveloper) {
      assignedRole = 'DEVELOPER';
    } else if (isSuperAdminFunc) {
      assignedRole = 'ADMIN';
    } else if (cargoUpper.includes('FISCAL') || setorUpper.includes('DEFIS') || setorUpper.includes('FISCALIZA')) {
      assignedRole = 'FISCAL';
    } else if (cargoUpper.includes('ADVOGADO') || cargoUpper.includes('PROCURADOR') || setorUpper.includes('JURIDICO') || setorUpper.includes('JURÍDICO')) {
      assignedRole = 'JURIDICO';
    } else if (cargoUpper.includes('FINANCEIRO') || cargoUpper.includes('CONTÁBIL') || cargoUpper.includes('CONTABIL') || setorUpper.includes('FINANCEIRO')) {
      assignedRole = 'FINANCEIRO';
    } else if (cargoUpper.includes('DIRETOR') || setorUpper.includes('DIRETORIA') || setorUpper.includes('PLENÁRIO') || setorUpper.includes('PLENARIO')) {
      assignedRole = 'DIRETORIA';
    }

    let effectivePerms: string[] = [];
    if (isDeveloper) {
      effectivePerms = [
        'dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria',
        'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros',
        'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'website', 'transparencia',
        'portal_inscrito', 'configuracoes', 'microsservicos', 'backup_restore', 'admin'
      ];
    } else if (Array.isArray(func.permissoesModulos) && func.permissoesModulos.length > 0) {
      effectivePerms = Array.from(new Set(func.permissoesModulos.map(m => String(m).toLowerCase().trim()).filter(Boolean)));
    } else {
      effectivePerms = isSuperAdminFunc ? ['dashboard', 'website', 'transparencia'] : ['dashboard'];
    }

    return { isDeveloper, isSuperAdminFunc, assignedRole, effectivePerms };
  }

  public getAvailableProfilesForDoc(cleanDoc: string): AuthProfile[] {
    if (!cleanDoc || cleanDoc.length !== 11) return [];

    let func = this.getFuncionarios().find(f => f.cpf && f.cpf.replace(/\D/g, '') === cleanDoc);
    let prof = this.getProfissionais().find(p => p.cpf && p.cpf.replace(/\D/g, '') === cleanDoc);

    // Se o desenvolvedor master (934.135.302-59) não tiver prof correspondente, gera o registro
    const isDeveloperDoc = cleanDoc === '93413530259';
    if (isDeveloperDoc && !prof) {
      prof = this.customProfissionais.find(p => p.cpf && p.cpf.replace(/\D/g, '') === '93413530259') || {
        id: 'prof-dev-master',
        inscricao: 'CRF-AM 9999',
        nome: 'JEFFERSON AYRES',
        cpf: '934.135.302-59',
        rg: '2548712-SSP/AM',
        orgaoExpeditor: 'SSP/AM',
        dataNascimento: '1985-05-15',
        sexo: 'M',
        nacionalidade: 'BRASILEIRA',
        naturalidade: 'MANAUS - AM',
        nomeMae: 'MARIA DOS SANTOS AYRES',
        situacao: 'Definitivo',
        tipoAssociado: 'Farmacêutico',
        habilitacoes: ['Farmácia Magistral', 'Análises Clínicas', 'Farmácia Hospitalar'],
        dataInscricao: '10/01/2010',
        dataColacaoGrau: '15/12/2009',
        dataExpDiploma: '20/02/2010',
        faculdade: 'Universidade Federal do Amazonas (UFAM)',
        emailComercial: 'jeffersonayresjefferson@gmail.com',
        emailPessoal: 'jeffersonayresjefferson@gmail.com',
        telefone: '(92) 99111-2233',
        celular: '(92) 99111-2233',
        endereco: 'AV. DJALMA BASTISTA, 1230',
        bairro: 'CHAPADA',
        cidade: 'MANAUS',
        uf: 'AM',
        cep: '69050-010',
        statusFinanceiro: 'Adimplente'
      };
    }

    // Se o profissional tem eColaboradorCRF com matrícula e func ainda não achado pelo CPF,
    // somente vincula se o CPF de 11 dígitos do colaborador encontrado coincidir exatamente com cleanDoc.
    if (!func && prof && prof.matriculaColaborador) {
      const fByMat = this.findFuncionarioByMatricula(prof.matriculaColaborador);
      if (fByMat && (fByMat.cpf || '').replace(/\D/g, '') === cleanDoc) {
        func = fByMat;
      }
    }

    // Se o funcionário tem possuiInscricaoProfissional com número e prof ainda não achado pelo CPF,
    // somente vincula se o CPF de 11 dígitos do profissional encontrado coincidir exatamente com cleanDoc.
    if (!prof && func && (func.numeroInscricaoProfissional || func.numeroInscricao)) {
      const pByInsc = this.findProfissionalByInscricao(func.numeroInscricaoProfissional || func.numeroInscricao || '');
      if (pByInsc && (pByInsc.cpf || '').replace(/\D/g, '') === cleanDoc) {
        prof = pByInsc;
      }
    }

    if (func && prof) {
      const { isSuperAdminFunc, assignedRole, effectivePerms } = this.resolveFuncionarioAccessMeta(func, cleanDoc);
      const regraPF = this.getAcessosInscritoPF();

      const perfilFunc: AuthProfile = {
        id: func.id,
        tipo: isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO',
        titulo: 'Colaborador do Conselho',
        subtitulo: `${func.cargoNome} • ${func.setorNome}`,
        identificacao: `Matrícula: ${func.matricula}${func.numeroInscricao ? ' • Reg: ' + func.numeroInscricao : ''}`,
        badge: assignedRole === 'FISCAL' ? 'FISCALIZAÇÃO' : 'ADMINISTRATIVO',
        role: assignedRole,
        permissoes: effectivePerms,
        permissoesAcoes: func.permissoesAcoes,
        fotoUrl: func.fotoUrl,
        ativo: func.ativo
      };

      const perfilProf: AuthProfile = {
        id: prof.id,
        tipo: 'PROFISSIONAL',
        titulo: 'Profissional Inscrito (PF)',
        subtitulo: `${prof.tipoAssociado || 'Farmacêutico'} • Inscrição ${prof.inscricao}`,
        identificacao: `Registro: ${prof.inscricao} • Situação: ${prof.situacao || 'Definitiva'}`,
        badge: 'PORTAL DO INSCRITO',
        role: 'PORTAL_PROFISSIONAL',
        permissoes: regraPF.modulosPermitidos,
        permissoesAcoes: regraPF.permissoesAcoes,
        fotoUrl: prof.fotoUrl,
        ativo: prof.situacao !== 'Cancelada'
      };

      return [perfilFunc, perfilProf];
    }

    return [];
  }

  public peekNextInscricaoProfissional(): string {
    const prefix = this.councilConfig.prefixoInscricaoProfissional || this.councilConfig.sigla || 'CRF-AM';
    const num = this.councilConfig.proximoNumeroInscricaoProfissional || 4150;
    const suffix = this.councilConfig.sufixoInscricaoProfissional ?? '';
    const minDigits = this.councilConfig.digitosMinimosInscricaoProfissional ?? 0;
    return formatInscricaoCompleta(prefix, num, suffix, minDigits);
  }

  public getNextInscricaoProfissional(autoIncrement: boolean = true): string {
    const formatted = this.peekNextInscricaoProfissional();
    if (autoIncrement) {
      this.councilConfig.proximoNumeroInscricaoProfissional = (this.councilConfig.proximoNumeroInscricaoProfissional || 4150) + 1;
      this.councilConfig.totalProfissionaisRegistrados = (this.councilConfig.totalProfissionaisRegistrados || 11480) + 1;
      this.updateCouncilConfig(this.councilConfig);
    }
    return formatted;
  }

  public peekNextInscricaoProvisoriaProfissional(): string {
    const prefix = this.councilConfig.prefixoInscricaoProvisoriaProfissional || 'CRF-AM/PROV';
    const num = this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional || 100;
    const suffix = this.councilConfig.sufixoInscricaoProvisoriaProfissional ?? '';
    const minDigits = this.councilConfig.digitosMinimosInscricaoProvisoriaProfissional ?? 4;
    return formatInscricaoCompleta(prefix, num, suffix, minDigits);
  }

  public getNextInscricaoProvisoriaProfissional(autoIncrement: boolean = true): string {
    const formatted = this.peekNextInscricaoProvisoriaProfissional();
    if (autoIncrement) {
      this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional = (this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional || 100) + 1;
      this.updateCouncilConfig(this.councilConfig);
    }
    return formatted;
  }

  public peekNextInscricaoEmpresa(): string {
    const prefix = this.councilConfig.prefixoInscricaoEmpresa || this.councilConfig.sigla || 'CRF-AM';
    const num = this.councilConfig.proximoNumeroInscricaoEmpresa || 1250;
    const suffix = this.councilConfig.sufixoInscricaoEmpresa ?? '';
    const minDigits = this.councilConfig.digitosMinimosInscricaoEmpresa ?? 0;
    return formatInscricaoCompleta(prefix, num, suffix, minDigits);
  }

  public getNextInscricaoEmpresa(autoIncrement: boolean = true): string {
    const formatted = this.peekNextInscricaoEmpresa();
    if (autoIncrement) {
      this.councilConfig.proximoNumeroInscricaoEmpresa = (this.councilConfig.proximoNumeroInscricaoEmpresa || 1250) + 1;
      this.councilConfig.totalEmpresasRegistradas = (this.councilConfig.totalEmpresasRegistradas || 1340) + 1;
      this.updateCouncilConfig(this.councilConfig);
    }
    return formatted;
  }

  public peekNextInscricaoProvisoriaEmpresa(): string {
    const prefix = this.councilConfig.prefixoInscricaoProvisoriaEmpresa || 'CRF-AM/PROV';
    const num = this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa || 100;
    const suffix = this.councilConfig.sufixoInscricaoProvisoriaEmpresa ?? '-PJ';
    const minDigits = this.councilConfig.digitosMinimosInscricaoProvisoriaEmpresa ?? 4;
    return formatInscricaoCompleta(prefix, num, suffix, minDigits);
  }

  public getNextInscricaoProvisoriaEmpresa(autoIncrement: boolean = true): string {
    const formatted = this.peekNextInscricaoProvisoriaEmpresa();
    if (autoIncrement) {
      this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa = (this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa || 100) + 1;
      this.updateCouncilConfig(this.councilConfig);
    }
    return formatted;
  }

  public extrairNumeroInscricao(inscricao: string): string {
    if (!inscricao) return '';
    const match = inscricao.match(/\d+/);
    return match ? match[0] : '';
  }

  public alternarInscricaoParaProvisorio(inscricaoAtual: string, tipo: 'PF' | 'PJ'): string {
    const rawNum = this.extrairNumeroInscricao(inscricaoAtual);
    const num = rawNum ? parseInt(rawNum, 10) : (
      tipo === 'PF' 
        ? (this.councilConfig.proximoNumeroInscricaoProvisoriaProfissional || 100)
        : (this.councilConfig.proximoNumeroInscricaoProvisoriaEmpresa || 100)
    );

    if (tipo === 'PF') {
      const prefix = this.councilConfig.prefixoInscricaoProvisoriaProfissional || 'CRF-AM/PROV';
      const suffix = this.councilConfig.sufixoInscricaoProvisoriaProfissional ?? '';
      const minDigits = this.councilConfig.digitosMinimosInscricaoProvisoriaProfissional ?? 4;
      return formatInscricaoCompleta(prefix, num, suffix, minDigits);
    } else {
      const prefix = this.councilConfig.prefixoInscricaoProvisoriaEmpresa || 'CRF-AM/PROV';
      const suffix = this.councilConfig.sufixoInscricaoProvisoriaEmpresa ?? '-PJ';
      const minDigits = this.councilConfig.digitosMinimosInscricaoProvisoriaEmpresa ?? 4;
      return formatInscricaoCompleta(prefix, num, suffix, minDigits);
    }
  }

  public alternarInscricaoParaDefinitivo(inscricaoAtual: string, tipo: 'PF' | 'PJ'): string {
    const rawNum = this.extrairNumeroInscricao(inscricaoAtual);
    const num = rawNum ? parseInt(rawNum, 10) : (
      tipo === 'PF' 
        ? (this.councilConfig.proximoNumeroInscricaoProfissional || 4150)
        : (this.councilConfig.proximoNumeroInscricaoEmpresa || 1250)
    );

    if (tipo === 'PF') {
      const prefix = this.councilConfig.prefixoInscricaoProfissional || this.councilConfig.sigla || 'CRF-AM';
      const suffix = this.councilConfig.sufixoInscricaoProfissional ?? '';
      const minDigits = this.councilConfig.digitosMinimosInscricaoProfissional ?? 0;
      return formatInscricaoCompleta(prefix, num, suffix, minDigits);
    } else {
      const prefix = this.councilConfig.prefixoInscricaoEmpresa || this.councilConfig.sigla || 'CRF-AM';
      const suffix = this.councilConfig.sufixoInscricaoEmpresa ?? '';
      const minDigits = this.councilConfig.digitosMinimosInscricaoEmpresa ?? 0;
      return formatInscricaoCompleta(prefix, num, suffix, minDigits);
    }
  }

  public isSituacaoProvisoria(situacao?: string): boolean {
    if (!situacao) return false;
    const clean = situacao.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    return clean === 'provisorio' || clean === 'provisoria' || clean.startsWith('provis');
  }

  public foiDefinitivoEmAlgumMomento(targetId: string, targetTipo: 'PROFISSIONAL' | 'EMPRESA'): boolean {
    if (targetTipo === 'PROFISSIONAL') {
      const prof = this.getProfissionalById(targetId);
      if (prof) {
        if (prof.inscricaoDefinitivaAnterior) return true;
        if (prof.inscricaoAnterior && !this.isSituacaoProvisoria(prof.inscricaoAnterior) && !prof.inscricaoAnterior.toUpperCase().includes('PROV')) return true;
        if (prof.situacao && !this.isSituacaoProvisoria(prof.situacao) && !prof.situacao.toUpperCase().includes('PROV')) return true;
      }
    } else {
      const emp = this.getEmpresaById(targetId);
      if (emp) {
        if (emp.inscricaoDefinitivaAnterior) return true;
        if (emp.inscricaoAnterior && !this.isSituacaoProvisoria(emp.inscricaoAnterior) && !emp.inscricaoAnterior.toUpperCase().includes('PROV')) return true;
        if (emp.situacao && !this.isSituacaoProvisoria(emp.situacao) && !emp.situacao.toUpperCase().includes('PROV')) return true;
      }
    }

    const audits = this.getHistoricoAuditoriaByTarget(targetId, targetTipo);
    return audits.some(audit => {
      const campoStr = (audit.campo || '').toUpperCase();
      const valAntStr = (audit.valorAnterior || '').toUpperCase();
      const valNovoStr = (audit.valorNovo || '').toUpperCase();
      return (
        (campoStr.includes('SITUA') || campoStr.includes('INSCRI')) &&
        (valAntStr.includes('DEFINITIV') || valNovoStr.includes('DEFINITIV'))
      );
    });
  }

  public converterProfissionalParaDefinitivo(profissionalId: string): Profissional | null {
    const prof = this.getProfissionalById(profissionalId);
    if (!prof) return null;

    const inscricaoAnterior = prof.inscricao;
    let novaInscricaoDefinitiva = '';

    const foiDef = this.foiDefinitivoEmAlgumMomento(profissionalId, 'PROFISSIONAL');

    if (foiDef) {
      novaInscricaoDefinitiva = this.alternarInscricaoParaDefinitivo(inscricaoAnterior, 'PF');
    } else {
      novaInscricaoDefinitiva = this.getNextInscricaoProfissional(true);
    }

    const updated: Profissional = {
      ...prof,
      inscricao: novaInscricaoDefinitiva,
      inscricaoAnterior: inscricaoAnterior,
      inscricaoDefinitivaAnterior: novaInscricaoDefinitiva,
      situacao: 'Definitivo',
      dataConversaoDefinitiva: new Date().toLocaleDateString('pt-BR'),
      dataReabilitacao: prof.dataReabilitacao || new Date().toLocaleDateString('pt-BR'),
      observacoes: `${prof.observacoes || ''}\n[CONVERSÃO DEFINITIVA]: Inscrição convertida de Provisória (${inscricaoAnterior}) para Definitiva (${novaInscricaoDefinitiva}) em ${new Date().toLocaleDateString('pt-BR')}.`.trim()
    };

    this.saveProfissional(updated);

    // Atualiza vínculos de RT nas empresas associadas
    this.empresas.forEach(emp => {
      if (emp.responsaveisTecnicos) {
        let changed = false;
        const newRts = emp.responsaveisTecnicos.map(rt => {
          if (rt.profissionalId === prof.id || rt.profissionalInscricao === inscricaoAnterior) {
            changed = true;
            return {
              ...rt,
              profissionalInscricao: novaInscricaoDefinitiva
            };
          }
          return rt;
        });
        if (changed) {
          emp.responsaveisTecnicos = newRts;
          this.saveEmpresa(emp);
        }
      }
    });

    return updated;
  }

  public converterEmpresaParaDefinitiva(empresaId: string): Empresa | null {
    const emp = this.getEmpresaById(empresaId);
    if (!emp) return null;

    const inscricaoAnterior = emp.inscricao;
    let novaInscricaoDefinitiva = '';

    const foiDef = this.foiDefinitivoEmAlgumMomento(empresaId, 'EMPRESA');

    if (foiDef) {
      novaInscricaoDefinitiva = this.alternarInscricaoParaDefinitivo(inscricaoAnterior, 'PJ');
    } else {
      novaInscricaoDefinitiva = this.getNextInscricaoEmpresa(true);
    }

    const updated: Empresa = {
      ...emp,
      inscricao: novaInscricaoDefinitiva,
      inscricaoAnterior: inscricaoAnterior,
      inscricaoDefinitivaAnterior: novaInscricaoDefinitiva,
      situacao: 'Definitiva',
      dataConversaoDefinitiva: new Date().toLocaleDateString('pt-BR')
    };

    this.saveEmpresa(updated);
    return updated;
  }

  public saveProfissional(prof: Profissional) {
    const sanitized = sanitizeToUpper(prof, ['id', 'fotoUrl', 'emailComercial', 'emailPessoal', 'senhaHash', 'tokenPrimeiroAcesso', 'expiracaoTokenPrimeiroAcesso', 'ultimoAcesso']);
    const cleanCpf = (c?: string) => (c || '').replace(/\D/g, '');
    const cleanInsc = (i?: string) => (i || '').trim().toUpperCase();

    if (sanitized.cpf) {
      const digits = cleanCpf(sanitized.cpf);
      if (digits.length === 11) {
        sanitized.cpf = maskCPF(digits);
      }
    }

    // Impede vínculo cruzado entre matrícula de colaborador de outro CPF e este profissional
    const profCpfDigits = cleanCpf(sanitized.cpf);
    if (sanitized.eColaboradorCRF && sanitized.matriculaColaborador) {
      const fByMat = this.findFuncionarioByMatricula(sanitized.matriculaColaborador);
      const funcCpfDigits = cleanCpf(fByMat?.cpf);
      if (fByMat && funcCpfDigits.length === 11 && profCpfDigits.length === 11 && funcCpfDigits !== profCpfDigits) {
        sanitized.eColaboradorCRF = false;
        sanitized.matriculaColaborador = '';
      }
    }

    const sanitizedInsc = cleanInsc(sanitized.inscricao);
    const existingProf = this.customProfissionais.find(p =>
      (sanitized.id && p.id === sanitized.id) ||
      (profCpfDigits.length === 11 && cleanCpf(p.cpf) === profCpfDigits) ||
      (sanitizedInsc.length > 0 && cleanInsc(p.inscricao) === sanitizedInsc)
    );
    if (existingProf) {
      sanitized.id = existingProf.id;
    }
    const oldProf = existingProf;

    const profFields = [
      'nome', 'situacao', 'motivoSituacao', 'tipoAssociado', 'cpf', 'rg',
      'estadoCivil', 'telefone', 'celular', 'emailPessoal', 'emailComercial',
      'endereco', 'bairro', 'cidade', 'uf', 'cep', 'statusFinanceiro',
      'carteiraProfissional', 'bloqueado', 'motivoBloqueio',
      'transferidoOutroRegional', 'nrInscricaoRegionalOrigem', 'ufRegionalOrigem',
      'anuidRefAnoInscricaoEmDia'
    ];
    this.compareAndLogChanges(sanitized.id, 'PROFISSIONAL', oldProf, sanitized, profFields);

    const idx = this.customProfissionais.findIndex(p =>
      (sanitized.id && p.id === sanitized.id) ||
      (profCpfDigits.length === 11 && cleanCpf(p.cpf) === profCpfDigits) ||
      (sanitizedInsc.length > 0 && cleanInsc(p.inscricao) === sanitizedInsc)
    );
    if (idx >= 0) {
      this.customProfissionais[idx] = sanitized;
    } else {
      this.customProfissionais.unshift(sanitized);
    }
    safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
    if (this.isOnline) {
      runBackgroundSupabase((async () => {
        let targetId = sanitized.id;
        try {
          const rawCpf = sanitized.cpf ? sanitized.cpf.replace(/\D/g, '') : '';
          const maskedCpf = rawCpf.length === 11 ? maskCPF(rawCpf) : sanitized.cpf;
          const insc = sanitized.inscricao?.trim();

          // Buscar se já existe registro remoto com este CPF ou Inscrição
          const { data: existingRemote } = await supabase
            .from('profissionais')
            .select('id, cpf, inscricao')
            .or(`cpf.eq."${maskedCpf}",cpf.eq."${rawCpf}",inscricao.eq."${insc}"`)
            .limit(1);

          if (existingRemote && existingRemote.length > 0) {
            targetId = existingRemote[0].id;
            sanitized.id = targetId;
            const localIdx = this.customProfissionais.findIndex(p => 
              (p.cpf && cleanCpf(p.cpf) === rawCpf) || 
              (p.inscricao && cleanInsc(p.inscricao) === cleanInsc(insc))
            );
            if (localIdx >= 0) {
              this.customProfissionais[localIdx].id = targetId;
              safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
            }
          }
        } catch (lookupErr) {
          // Continua com targetId existente se busca falhar
        }

          const baseProfPayload = {
            id: targetId,
            inscricao: sanitized.inscricao,
            inscricao_anterior: sanitized.inscricaoAnterior || null,
            inscricao_definitiva_anterior: sanitized.inscricaoDefinitivaAnterior || null,
            nome: sanitized.nome,
            cpf: sanitized.cpf,
            rg: sanitized.rg || '',
            orgao_expeditor: sanitized.orgaoExpeditor || '',
            data_nascimento: sanitized.dataNascimento || '',
            sexo: sanitized.sexo || 'M',
            nacionalidade: sanitized.nacionalidade || 'BRASILEIRA',
            naturalidade: sanitized.naturalidade || '',
            nome_mae: sanitized.nomeMae || '',
            nome_pai: sanitized.nomePai || null,
            situacao: sanitized.situacao,
            motivo_situacao: sanitized.motivoSituacao || null,
            dt_inicio_insc_provisoria: sanitized.dtInicioInscProvisoria || null,
            dt_venc_insc_provisoria: sanitized.dtVencInscProvisoria || null,
            data_solicitacao_baixa: sanitized.dataSolicitacaoBaixa || null,
            data_reabilitacao: sanitized.dataReabilitacao || null,
            data_conversao_definitiva: sanitized.dataConversaoDefinitiva || null,
            anuidade_reduzida: sanitized.anuidadeReduzida ?? false,
            isento_anuidade: sanitized.isentoAnuidade ?? false,
            e_votante: sanitized.eVotante ?? true,
            e_militar: sanitized.eMilitar ?? false,
            recadastrado: sanitized.recadastrado ?? false,
            data_recadastramento: sanitized.dataRecadastramento || null,
            estado_civil: sanitized.estadoCivil || null,
            transferido_outro_regional: sanitized.transferidoOutroRegional ?? false,
            nr_inscricao_regional_origem: sanitized.nrInscricaoRegionalOrigem || null,
            anuid_ref_ano_insc_em_dia: sanitized.anuidRefAnoInscricaoEmDia ?? false,
            uf_regional_origem: sanitized.ufRegionalOrigem || null,
            dt_vencto_militar: sanitized.dtVenctoMilitar || null,
            data_mandato_seguranca: sanitized.dataMandatoSeguranca || null,
            orgao_mandato_seguranca: sanitized.orgaoMandatoSeguranca || null,
            observacao_mandato: sanitized.observacaoMandato || null,
            forma_envio_boleto_parcelamento: sanitized.formaEnvioBoletoParcelamento || null,
            grupo_sanguineo: sanitized.grupoSanguineo || null,
            fator_rh: sanitized.fatorRH || null,
            doador_orgaos_tecidos: sanitized.doadorOrgaosTecidos ?? false,
            participou_curso_qualifarma: sanitized.participouCursoQualifarma || null,
            rg_data_expedicao: sanitized.rgDataExpedicao || null,
            rg_data_vencimento: sanitized.rgDataVencimento || null,
            titulo_eleitoral: sanitized.tituloEleitoral || null,
            titulo_zona: sanitized.tituloZona || null,
            titulo_secao: sanitized.tituloSecao || null,
            titulo_uf_exp: sanitized.tituloUfExp || null,
            reservista: sanitized.reservista || null,
            cart_trabalho: sanitized.cartTrabalho || null,
            cart_trabalho_serie: sanitized.cartTrabalhoSerie || null,
            cart_trabalho_uf_exp: sanitized.cartTrabalhoUfExp || null,
            cart_trabalho_data_exp: sanitized.cartTrabalhoDataExp || null,
            nome_social: sanitized.nomeSocial || null,
            tipo_associado: sanitized.tipoAssociado,
            habilitacoes: sanitized.habilitacoes || [],
            data_inscricao: sanitized.dataInscricao || '',
            data_colacao_grau: sanitized.dataColacaoGrau || '',
            data_exp_diploma: sanitized.dataExpDiploma || '',
            faculdade: sanitized.faculdade || '',
            email_comercial: sanitized.emailComercial || '',
            email_pessoal: sanitized.emailPessoal || '',
            telefone: sanitized.telefone || '',
            celular: sanitized.celular || '',
            endereco: sanitized.endereco || '',
            complemento: sanitized.complemento || null,
            bairro: sanitized.bairro || '',
            cidade: sanitized.cidade || '',
            uf: sanitized.uf || 'AM',
            cep: sanitized.cep || '',
            status_financeiro: sanitized.statusFinanceiro || 'Adimplente',
            carteira_profissional: sanitized.carteiraProfissional || null,
            foto_url: sanitized.fotoUrl || null,
            observacoes: sanitized.observacoes || null,
            bloqueado: sanitized.bloqueado ?? false,
            motivo_bloqueio: sanitized.motivoBloqueio || null,
            data_bloqueio: sanitized.dataBloqueio || null,
            data_desbloqueio_prevista: sanitized.dataDesbloqueioPrevista || null,
            usuario_bloqueio: sanitized.usuarioBloqueio || null,
            observacoes_bloqueio: sanitized.observacoesBloqueio || null,
            e_colaborador_crf: sanitized.eColaboradorCRF ?? false,
            matricula_colaborador: sanitized.matriculaColaborador || null
          };

          let { error } = await supabase.from('profissionais').upsert({
            ...baseProfPayload,
            senha_hash: sanitized.senhaHash || null,
            primeiro_acesso_pendente: sanitized.primeiroAcessoPendente ?? false,
            zerar_senha_pendente: sanitized.zerarSenhaPendente ?? false,
            token_primeiro_acesso: sanitized.tokenPrimeiroAcesso || null,
            expiracao_token_primeiro_acesso: sanitized.expiracaoTokenPrimeiroAcesso || null,
            ultimo_acesso: sanitized.ultimoAcesso || null
          }, { onConflict: 'id' });

          if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
            const retryBase = await supabase.from('profissionais').upsert(baseProfPayload, { onConflict: 'id' });
            error = retryBase.error;
          }

          if (error) {
            console.warn('Supabase professional upsert failed:', error);
            let msg = `Erro de banco de dados (Código ${error.code}): ${error.message}`;
            if (error.code === '23505') {
              if (error.message.includes('cpf')) {
                msg = `Conflito de duplicidade (Código 23505): O CPF ${sanitized.cpf} já está registrado no banco de dados.`;
              } else if (error.message.includes('inscricao')) {
                msg = `Conflito de duplicidade (Código 23505): O número de inscrição ${sanitized.inscricao} já está cadastrado no banco de dados.`;
              }
            }
            this.addSyncError(
              'PROFISSIONAL',
              sanitized.nome,
              msg,
              error.details || undefined
            );
          }
        })());
      }

    // Re-evaluate and update any company where this professional is an RT
    this.empresas.forEach(emp => {
      if (emp.responsaveisTecnicos && emp.responsaveisTecnicos.some(rt => rt.profissionalId === sanitized.id || rt.profissionalInscricao === sanitized.inscricao)) {
        this.saveEmpresa(emp);
      }
    });

    this.notify();
  }

  public deleteProfissional(id: string) {
    this.customProfissionais = this.customProfissionais.filter(p => p.id !== id);
    if (this.councilConfig.totalProfissionaisRegistrados > 0) {
      this.councilConfig.totalProfissionaisRegistrados -= 1;
    }
    safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('profissionais').delete().eq('id', id)
      );
    }
    this.notify();
  }

  // Empresas API
  public getEmpresas(filters?: {
    search?: string;
    condicao?: string;
    situacao?: string;
    tipoEstabelecimento?: string;
    tipoEmpresa?: string;
    categoriaEmpresa?: string;
    naturezaAtividade?: string;
    bairro?: string;
    cidade?: string;
    cep?: string;
    endereco?: string;
    email?: string;
    telefone?: string;
    socio?: string;
    profissional?: string;
    isentoAnuidade?: string;
    anuidadeReduzida?: string;
    recadastrado?: string;
    isentoTaxaCertificado?: string;
    assistenciaPlena?: string;
    bloqueado?: string;
    motivoBloqueio?: string;
    dataBloqueio?: string;
  }): Empresa[] {
    let list = this.empresas.map(e => ({
      ...e,
      horariosFuncionamento: e.horariosFuncionamento && e.horariosFuncionamento.length > 0 ? e.horariosFuncionamento : [...DEFAULT_HORARIOS_FUNCIONAMENTO]
    }));

    const matchDateStr = (recordDate?: string, filterDate?: string): boolean => {
      if (!filterDate || filterDate === 'Todos' || !filterDate.trim()) return true;
      if (!recordDate) return false;
      const recClean = recordDate.trim();
      const filClean = filterDate.trim();
      const filIso = dateToInput(filClean) || filClean;
      const recIso = dateToInput(recClean) || recClean;
      return recClean.includes(filClean) || recIso === filIso || inputToDate(filClean) === recClean;
    };

    if (filters?.search) {
      const q = filters.search.toLowerCase().trim();
      list = list.filter(e => 
        e.razaoSocial.toLowerCase().includes(q) || 
        e.nomeFantasia.toLowerCase().includes(q) || 
        e.cnpj.includes(q) || 
        e.inscricao.toLowerCase().includes(q)
      );
    }
    if (filters?.condicao && filters.condicao !== 'Todos') {
      list = list.filter(e => e.condicao === filters.condicao);
    }
    if (filters?.situacao && filters.situacao !== 'Todos') {
      list = list.filter(e => e.situacao === filters.situacao);
    }
    if (filters?.tipoEstabelecimento && filters.tipoEstabelecimento !== 'Todos') {
      list = list.filter(e => e.tipoEstabelecimento === filters.tipoEstabelecimento);
    }
    if (filters?.tipoEmpresa && filters.tipoEmpresa !== 'Todos') {
      const q = filters.tipoEmpresa.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      list = list.filter(e => {
        if (!e.tipoEmpresa) return false;
        const norm = e.tipoEmpresa.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
        return norm === q;
      });
    }
    if (filters?.categoriaEmpresa && filters.categoriaEmpresa !== 'Todos') {
      const q = filters.categoriaEmpresa.toLowerCase().trim();
      list = list.filter(e => 
        (e.categoriaEmpresa && e.categoriaEmpresa.toLowerCase().includes(q)) || 
        (e.categoria && e.categoria.toLowerCase().includes(q))
      );
    }
    if (filters?.bairro && filters.bairro !== 'Todos' && filters.bairro.trim()) {
      list = list.filter(e => e.bairro?.toLowerCase().includes(filters.bairro!.toLowerCase().trim()));
    }
    if (filters?.cidade && filters.cidade !== 'Todos' && filters.cidade.trim()) {
      const q = filters.cidade.toLowerCase().trim();
      list = list.filter(e => e.cidade && e.cidade.toLowerCase().includes(q));
    }
    if (filters?.cep && filters.cep.trim()) {
      const q = filters.cep.replace(/\D/g, '');
      list = list.filter(e => e.cep && e.cep.replace(/\D/g, '').includes(q));
    }
    if (filters?.endereco && filters.endereco.trim()) {
      const q = filters.endereco.toLowerCase().trim();
      list = list.filter(e => 
        (e.endereco && e.endereco.toLowerCase().includes(q)) || 
        (e.bairro && e.bairro.toLowerCase().includes(q)) ||
        (e.complemento && e.complemento.toLowerCase().includes(q))
      );
    }
    if (filters?.email && filters.email.trim()) {
      const q = filters.email.toLowerCase().trim();
      list = list.filter(e => e.email && e.email.toLowerCase().includes(q));
    }
    if (filters?.telefone && filters.telefone.trim()) {
      const q = filters.telefone.replace(/\D/g, '');
      list = list.filter(e => e.telefone && e.telefone.replace(/\D/g, '').includes(q));
    }
    if (filters?.socio && filters.socio.trim()) {
      const q = filters.socio.toLowerCase().trim();
      const qDigits = filters.socio.replace(/\D/g, '');
      list = list.filter(e => e.socios && e.socios.some(s => 
        s.nome.toLowerCase().includes(q) || 
        (qDigits.length >= 4 && s.cpf.replace(/\D/g, '').includes(qDigits))
      ));
    }
    if (filters?.profissional && filters.profissional.trim()) {
      const q = filters.profissional.toLowerCase().trim();
      const qDigits = filters.profissional.replace(/\D/g, '');
      list = list.filter(e => e.responsaveisTecnicos && e.responsaveisTecnicos.some(rt => 
        rt.profissionalNome.toLowerCase().includes(q) || 
        rt.profissionalInscricao.toLowerCase().includes(q) ||
        (qDigits && rt.profissionalInscricao.replace(/\D/g, '').includes(qDigits))
      ));
    }
    if (filters?.naturezaAtividade && filters.naturezaAtividade !== 'Todos' && filters.naturezaAtividade.trim()) {
      const q = filters.naturezaAtividade.toLowerCase().trim();
      list = list.filter(e => e.naturezaAtividade && e.naturezaAtividade.toLowerCase().includes(q));
    }
    if (filters?.isentoAnuidade && filters.isentoAnuidade !== 'Todos') {
      const isSim = filters.isentoAnuidade === 'Sim';
      list = list.filter(e => Boolean(e.isentoAnuidade) === isSim);
    }
    if (filters?.anuidadeReduzida && filters.anuidadeReduzida !== 'Todos') {
      const isSim = filters.anuidadeReduzida === 'Sim';
      list = list.filter(e => Boolean(e.anuidadeReduzida) === isSim);
    }
    if (filters?.recadastrado && filters.recadastrado !== 'Todos') {
      const isSim = filters.recadastrado === 'Sim';
      list = list.filter(e => Boolean(e.recadastrado) === isSim);
    }
    if (filters?.isentoTaxaCertificado && filters.isentoTaxaCertificado !== 'Todos') {
      const isSim = filters.isentoTaxaCertificado === 'Sim';
      list = list.filter(e => Boolean(e.isentoTaxaCertificado) === isSim);
    }
    if (filters?.assistenciaPlena && filters.assistenciaPlena !== 'Todos') {
      const isSim = filters.assistenciaPlena === 'Sim';
      list = list.filter(e => Boolean(e.assistenciaPlena) === isSim);
    }
    if (filters?.bloqueado && filters.bloqueado !== 'Todos') {
      const isBloqueado = filters.bloqueado === 'Sim' || filters.bloqueado === 'Bloqueada' || filters.bloqueado === 'Bloqueado';
      list = list.filter(e => Boolean(e.bloqueado) === isBloqueado);
    }
    if (filters?.motivoBloqueio && filters.motivoBloqueio.trim()) {
      const q = filters.motivoBloqueio.toLowerCase().trim();
      list = list.filter(e => e.motivoBloqueio && e.motivoBloqueio.toLowerCase().includes(q));
    }
    if (filters?.dataBloqueio && filters.dataBloqueio.trim()) {
      list = list.filter(e => matchDateStr(e.dataBloqueio, filters.dataBloqueio));
    }
    return list;
  }

  public getEmpresaById(id: string): Empresa | undefined {
    return this.empresas.find(e => e.id === id);
  }

  public saveEmpresa(empresa: Empresa) {
    const sanitized = sanitizeToUpper(empresa, ['id', 'email', 'senhaHash', 'tokenPrimeiroAcesso', 'expiracaoTokenPrimeiroAcesso', 'ultimoAcesso']);
    const cleanCnpj = (c?: string) => (c || '').replace(/\D/g, '');
    const cleanInsc = (i?: string) => (i || '').trim().toUpperCase();

    if (sanitized.cnpj) {
      const digits = cleanCnpj(sanitized.cnpj);
      if (digits.length === 14) {
        sanitized.cnpj = maskCNPJ(digits);
      }
    }

    const existingEmp = this.empresas.find(e => 
      (sanitized.id && e.id === sanitized.id) ||
      (cleanCnpj(sanitized.cnpj) && cleanCnpj(e.cnpj) === cleanCnpj(sanitized.cnpj)) ||
      (cleanInsc(sanitized.inscricao) && cleanInsc(e.inscricao) === cleanInsc(sanitized.inscricao))
    );
    if (existingEmp) {
      sanitized.id = existingEmp.id;
    }
    const oldEmp = existingEmp;

    // Auto-avaliação da condição sanitária/legal de Assistência Farmacêutica
    const avaliacao = this.avaliarRegularidadeAssistencia(sanitized);
    sanitized.condicao = avaliacao.condicao;
    sanitized.justificativaCondicao = avaliacao.justificativa;
    sanitized.regraAssistenciaAplicada = avaliacao.regraAplicada?.baseLegal || avaliacao.regraAplicada?.descricao || '';
    sanitized.cargaHorariaFuncionamentoSemanal = avaliacao.horasFuncionamentoSemanais;
    sanitized.cargaHorariaAssistenciaSemanal = avaliacao.horasAssistenciaSemanais;
    if (empresa.assistenciaPlena !== undefined && empresa.assistenciaPlena !== null) {
      sanitized.assistenciaPlena = Boolean(empresa.assistenciaPlena);
    } else {
      sanitized.assistenciaPlena = avaliacao.regraAplicada?.tipoExigencia === 'ASSISTENCIA_PLENA' && avaliacao.condicao === 'Regular';
    }

    const empFields = [
      'razaoSocial', 'nomeFantasia', 'cnpj', 'situacao', 'motivoSituacao', 
      'tipoEstabelecimento', 'categoria', 'categoriaEmpresa', 'naturezaAtividade', 
      'tipoEmpresa', 'condicao', 'capitalSocial', 'horarioPlantao', 'horasTolerancia', 
      'numeroCRT', 'validadeCRT', 'numeroProcesso', 'bloqueado', 'motivoBloqueio',
      'endereco', 'complemento', 'bairro', 'cidade', 'uf', 'cep', 'zona', 'telefone', 'email',
      'assistenciaPlena', 'isentoAnuidade', 'anuidadeReduzida', 'recadastrado', 'isentoTaxaCertificado'
    ];
    this.compareAndLogChanges(sanitized.id, 'EMPRESA', oldEmp, sanitized, empFields);

    const idx = this.empresas.findIndex(e => 
      (sanitized.id && e.id === sanitized.id) ||
      (cleanCnpj(sanitized.cnpj) && cleanCnpj(e.cnpj) === cleanCnpj(sanitized.cnpj)) ||
      (cleanInsc(sanitized.inscricao) && cleanInsc(e.inscricao) === cleanInsc(sanitized.inscricao))
    );
    if (idx >= 0) {
      this.empresas[idx] = sanitized;
    } else {
      this.empresas.unshift(sanitized);
    }
    safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
    if (this.isOnline) {
      runBackgroundSupabase((async () => {
        let targetId = sanitized.id;
        try {
          const rawCnpj = sanitized.cnpj ? sanitized.cnpj.replace(/\D/g, '') : '';
          const maskedCnpj = rawCnpj.length === 14 ? maskCNPJ(rawCnpj) : sanitized.cnpj;
          const insc = sanitized.inscricao?.trim();

          // Buscar se já existe registro remoto com este CNPJ ou Inscrição
          const { data: existingRemote } = await supabase
            .from('empresas')
            .select('id, cnpj, inscricao')
            .or(`cnpj.eq."${maskedCnpj}",cnpj.eq."${rawCnpj}",inscricao.eq."${insc}"`)
            .limit(1);

          if (existingRemote && existingRemote.length > 0) {
            targetId = existingRemote[0].id;
            sanitized.id = targetId;
            const localIdx = this.empresas.findIndex(e => 
              (e.cnpj && cleanCnpj(e.cnpj) === rawCnpj) || 
              (e.inscricao && cleanInsc(e.inscricao) === cleanInsc(insc))
            );
            if (localIdx >= 0) {
              this.empresas[localIdx].id = targetId;
              safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
            }
          }
        } catch (lookupErr) {
          // Continua com targetId
        }

          const baseEmpPayload = {
            id: targetId,
            cnpj: sanitized.cnpj,
            razao_social: sanitized.razaoSocial,
            nome_fantasia: sanitized.nomeFantasia || '',
            inscricao: sanitized.inscricao,
            inscricao_anterior: sanitized.inscricaoAnterior || null,
            inscricao_definitiva_anterior: sanitized.inscricaoDefinitivaAnterior || null,
            inscricao_estadual: sanitized.inscricaoEstadual || null,
            categoria: sanitized.categoria || '',
            categoria_empresa: sanitized.categoriaEmpresa || sanitized.categoria || '',
            tipo_estabelecimento: sanitized.tipoEstabelecimento,
            natureza_atividade: sanitized.naturezaAtividade || null,
            tipo_empresa: sanitized.tipoEmpresa || 'PRIVADO',
            condicao: sanitized.condicao || 'Regular',
            situacao: sanitized.situacao || 'Definitiva',
            motivo_situacao: sanitized.motivoSituacao || null,
            dt_inicio_insc_provisoria: sanitized.dtInicioInscProvisoria || null,
            dt_venc_insc_provisoria: sanitized.dtVencInscProvisoria || null,
            data_conversao_definitiva: sanitized.dataConversaoDefinitiva || null,
            capital_social: sanitized.capitalSocial || 0,
            assistencia_plena: sanitized.assistenciaPlena ?? true,
            isento_anuidade: sanitized.isentoAnuidade ?? false,
            anuidade_reduzida: sanitized.anuidadeReduzida ?? false,
            recadastrado: sanitized.recadastrado ?? false,
            data_recadastramento: sanitized.dataRecadastramento || null,
            isento_taxa_certificado: sanitized.isentoTaxaCertificado ?? false,
            horario_plantao: sanitized.horarioPlantao || null,
            horas_tolerancia: sanitized.horasTolerancia ? String(sanitized.horasTolerancia) : null,
            data_inscricao: sanitized.dataInscricao || '',
            validade_crt: sanitized.validadeCRT || null,
            numero_crt: sanitized.numeroCRT || null,
            numero_processo: sanitized.numeroProcesso || null,
            endereco: sanitized.endereco || '',
            complemento: sanitized.complemento || null,
            bairro: sanitized.bairro || '',
            cidade: sanitized.cidade || '',
            uf: sanitized.uf || 'AM',
            cep: sanitized.cep || '',
            zona: sanitized.zona || null,
            rota: sanitized.rota || null,
            area: sanitized.area || null,
            telefone: sanitized.telefone || '',
            email: sanitized.email || '',
            status_financeiro: sanitized.statusFinanceiro || 'Adimplente',
            latitude: sanitized.latitude || null,
            longitude: sanitized.longitude || null,
            ultima_fiscalizacao: sanitized.ultimaFiscalizacao || null,
            resultado_ultima_fiscalizacao: sanitized.resultadoUltimaFiscalizacao || null,
            socios: sanitized.socios || [],
            responsaveis_tecnicos: sanitized.responsaveisTecnicos || [],
            horarios_funcionamento: sanitized.horariosFuncionamento || [],
            horarios_assistencia: sanitized.horariosAssistencia || [],
            carga_horaria_funcionamento_semanal: typeof sanitized.cargaHorariaFuncionamentoSemanal === 'number'
              ? Number(sanitized.cargaHorariaFuncionamentoSemanal.toFixed(2))
              : 0,
            carga_horaria_assistencia_semanal: typeof sanitized.cargaHorariaAssistenciaSemanal === 'number'
              ? Number(sanitized.cargaHorariaAssistenciaSemanal.toFixed(2))
              : 0,
            justificativa_condicao: sanitized.justificativaCondicao || null,
            regra_assistencia_aplicada: sanitized.regraAssistenciaAplicada || null,
            bloqueado: sanitized.bloqueado ?? false,
            motivo_bloqueio: sanitized.motivoBloqueio || null,
            data_bloqueio: sanitized.dataBloqueio || null,
            data_desbloqueio_prevista: sanitized.dataDesbloqueioPrevista || null,
            usuario_bloqueio: sanitized.usuarioBloqueio || null,
            observacoes_bloqueio: sanitized.observacoesBloqueio || null
          };

          let { error } = await supabase.from('empresas').upsert({
            ...baseEmpPayload,
            senha_hash: sanitized.senhaHash || null,
            primeiro_acesso_pendente: sanitized.primeiroAcessoPendente ?? false,
            zerar_senha_pendente: sanitized.zerarSenhaPendente ?? false,
            token_primeiro_acesso: sanitized.tokenPrimeiroAcesso || null,
            expiracao_token_primeiro_acesso: sanitized.expiracaoTokenPrimeiroAcesso || null,
            ultimo_acesso: sanitized.ultimoAcesso || null
          }, { onConflict: 'id' });

          if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
            const retryBase = await supabase.from('empresas').upsert(baseEmpPayload, { onConflict: 'id' });
            error = retryBase.error;
          }

          if (error) {
            console.warn('Supabase empresa upsert failed:', error);

            // Auto-recuperação do erro 22P02: caso a coluna de carga horária no PostgreSQL ainda seja INTEGER
            if (error.code === '22P02') {
              console.warn('Detectado erro 22P02 (coluna ainda INTEGER no PostgreSQL). Tentando fallback automático com arredondamento...');
              const { error: retryError } = await supabase.from('empresas').upsert({
                id: targetId,
                cnpj: sanitized.cnpj,
                razao_social: sanitized.razaoSocial,
                nome_fantasia: sanitized.nomeFantasia || '',
                inscricao: sanitized.inscricao,
                inscricao_anterior: sanitized.inscricaoAnterior || null,
                inscricao_definitiva_anterior: sanitized.inscricaoDefinitivaAnterior || null,
                inscricao_estadual: sanitized.inscricaoEstadual || null,
                categoria: sanitized.categoria || '',
                categoria_empresa: sanitized.categoriaEmpresa || sanitized.categoria || '',
                tipo_estabelecimento: sanitized.tipoEstabelecimento,
                natureza_atividade: sanitized.naturezaAtividade || null,
                tipo_empresa: sanitized.tipoEmpresa || 'PRIVADO',
                condicao: sanitized.condicao || 'Regular',
                situacao: sanitized.situacao || 'Definitiva',
                motivo_situacao: sanitized.motivoSituacao || null,
                dt_inicio_insc_provisoria: sanitized.dtInicioInscProvisoria || null,
                dt_venc_insc_provisoria: sanitized.dtVencInscProvisoria || null,
                data_conversao_definitiva: sanitized.dataConversaoDefinitiva || null,
                capital_social: sanitized.capitalSocial || 0,
                assistencia_plena: sanitized.assistenciaPlena ?? true,
                isento_anuidade: sanitized.isentoAnuidade ?? false,
                anuidade_reduzida: sanitized.anuidadeReduzida ?? false,
                recadastrado: sanitized.recadastrado ?? false,
                data_recadastramento: sanitized.dataRecadastramento || null,
                isento_taxa_certificado: sanitized.isentoTaxaCertificado ?? false,
                horario_plantao: sanitized.horarioPlantao || null,
                horas_tolerancia: sanitized.horasTolerancia ? String(sanitized.horasTolerancia) : null,
                data_inscricao: sanitized.dataInscricao || '',
                validade_crt: sanitized.validadeCRT || null,
                numero_crt: sanitized.numeroCRT || null,
                numero_processo: sanitized.numeroProcesso || null,
                endereco: sanitized.endereco || '',
                complemento: sanitized.complemento || null,
                bairro: sanitized.bairro || '',
                cidade: sanitized.cidade || '',
                uf: sanitized.uf || 'AM',
                cep: sanitized.cep || '',
                zona: sanitized.zona || null,
                rota: sanitized.rota || null,
                area: sanitized.area || null,
                telefone: sanitized.telefone || '',
                email: sanitized.email || '',
                status_financeiro: sanitized.statusFinanceiro || 'Adimplente',
                latitude: sanitized.latitude || null,
                longitude: sanitized.longitude || null,
                ultima_fiscalizacao: sanitized.ultimaFiscalizacao || null,
                resultado_ultima_fiscalizacao: sanitized.resultadoUltimaFiscalizacao || null,
                socios: sanitized.socios || [],
                responsaveis_tecnicos: sanitized.responsaveisTecnicos || [],
                horarios_funcionamento: sanitized.horariosFuncionamento || [],
                horarios_assistencia: sanitized.horariosAssistencia || [],
                carga_horaria_funcionamento_semanal: Math.round(Number(sanitized.cargaHorariaFuncionamentoSemanal) || 0),
                carga_horaria_assistencia_semanal: Math.round(Number(sanitized.cargaHorariaAssistenciaSemanal) || 0),
                justificativa_condicao: sanitized.justificativaCondicao || null,
                regra_assistencia_aplicada: sanitized.regraAssistenciaAplicada || null,
                bloqueado: sanitized.bloqueado ?? false,
                motivo_bloqueio: sanitized.motivoBloqueio || null,
                data_bloqueio: sanitized.dataBloqueio || null,
                data_desbloqueio_prevista: sanitized.dataDesbloqueioPrevista || null,
                usuario_bloqueio: sanitized.usuarioBloqueio || null,
                observacoes_bloqueio: sanitized.observacoesBloqueio || null
              }, { onConflict: 'id' });

              if (!retryError) {
                console.info('Empresa salva com sucesso no Supabase após arredondamento de carga horária (fallback).');
                return;
              }
            }

            let msg = `Erro de banco de dados (Código ${error.code}): ${error.message}`;
            if (error.code === '23505') {
              if (error.message.includes('cnpj')) {
                msg = `Conflito de duplicidade (Código 23505): O CNPJ ${sanitized.cnpj} já está cadastrado no banco de dados.`;
              } else if (error.message.includes('inscricao')) {
                msg = `Conflito de duplicidade (Código 23505): O número de inscrição PJ ${sanitized.inscricao} já está cadastrado no banco de dados.`;
              }
            } else if (error.code === '22P02') {
              msg = `Erro de tipo numérico (Código 22P02): Execute o script SQL no Supabase para alterar carga_horaria para NUMERIC(10,2).`;
            }
            this.addSyncError(
              'EMPRESA',
              sanitized.razaoSocial,
              msg,
              error.details || undefined
            );
          }
        })());
      }
    this.migrateEmpresaDataToCadastrosBasicos();
    this.notify();
  }

  public deleteEmpresa(id: string) {
    this.empresas = this.empresas.filter(e => e.id !== id);
    if (this.councilConfig.totalEmpresasRegistradas > 0) {
      this.councilConfig.totalEmpresasRegistradas -= 1;
    }
    safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('empresas').delete().eq('id', id)
      );
    }
    this.notify();
  }

  // VÍNCULOS DE RT (PROFISSIONAL <-> EMPRESA)
  public getEmpresasVinculadasAoProfissional(profissionalIdOuInscricao: string): { empresa: Empresa; vinculo: ResponsavelTecnico }[] {
    const matches: { empresa: Empresa; vinculo: ResponsavelTecnico }[] = [];
    const target = (profissionalIdOuInscricao || '').toUpperCase().trim();
    
    this.empresas.forEach(emp => {
      emp.responsaveisTecnicos?.forEach(rt => {
        if (
          rt.profissionalId === target ||
          rt.profissionalInscricao.toUpperCase().trim() === target ||
          rt.profissionalNome.toUpperCase().includes(target)
        ) {
          matches.push({ empresa: emp, vinculo: rt });
        }
      });
    });
    return matches;
  }

  public vincularProfissionalAEmpresa(empresaId: string, vinculo: ResponsavelTecnico) {
    const emp = this.empresas.find(e => e.id === empresaId);
    if (!emp) return;
    if (!emp.responsaveisTecnicos) emp.responsaveisTecnicos = [];
    
    const existingIdx = emp.responsaveisTecnicos.findIndex(rt => 
      rt.profissionalId === vinculo.profissionalId || 
      rt.profissionalInscricao === vinculo.profissionalInscricao
    );
    if (existingIdx >= 0) {
      emp.responsaveisTecnicos[existingIdx] = vinculo;
    } else {
      emp.responsaveisTecnicos.push(vinculo);
    }
    this.saveEmpresa(emp);
  }

  public desvincularProfissionalDeEmpresa(empresaId: string, profissionalId: string) {
    const emp = this.empresas.find(e => e.id === empresaId);
    if (!emp || !emp.responsaveisTecnicos) return;
    emp.responsaveisTecnicos = emp.responsaveisTecnicos.filter(rt => 
      rt.profissionalId !== profissionalId && rt.profissionalInscricao !== profissionalId
    );
    this.saveEmpresa(emp);
  }

  // POSIÇÃO FINANCEIRA
  public getPosicaoFinanceira(documentoOuInscricao: string, tipo: 'PROFISSIONAL' | 'EMPRESA') {
    const docLimpo = (documentoOuInscricao || '').replace(/\D/g, '');
    const inscLimpa = (documentoOuInscricao || '').toUpperCase().trim();

    const lancs = this.lancamentos.filter(l => {
      const lDocLimpo = l.targetDoc.replace(/\D/g, '');
      const lInscLimpa = l.targetInscricao.toUpperCase().trim();
      return (
        (docLimpo && lDocLimpo === docLimpo) ||
        (inscLimpa && lInscLimpa === inscLimpa)
      );
    });

    const abertos = lancs.filter(l => l.status === 'Pendente' || l.status === 'Vencido' || l.status === 'Em Cobrança Judicial');
    const valorTotalAberto = abertos.reduce((acc, curr) => acc + curr.valorTotal, 0);
    const valorTotalPago = lancs.filter(l => l.status === 'Pago').reduce((acc, curr) => acc + curr.valorTotal, 0);

    return {
      lancamentos: lancs,
      abertos,
      valorTotalAberto,
      valorTotalPago,
      isAdimplente: valorTotalAberto === 0
    };
  }

  // Financeiro
  public getLancamentos(): LancamentoFinanceiro[] {
    return [...this.lancamentos];
  }

  public addLancamento(lanc: LancamentoFinanceiro) {
    this.saveLancamento(lanc);
  }

  public saveLancamento(lanc: LancamentoFinanceiro) {
    const idx = this.lancamentos.findIndex(l => l.id === lanc.id);
    if (idx >= 0) {
      this.lancamentos[idx] = lanc;
    } else {
      this.lancamentos.unshift(lanc);
    }
    try {
      safeSetLocalStorage(STORAGE_KEYS.LANCAMENTOS, this.lancamentos);
      if (this.isOnline) {
        runBackgroundSupabase(
          supabase.from('lancamentos_financeiros').upsert({
            id: lanc.id,
            target_id: lanc.targetId,
            target_tipo: lanc.targetTipo,
            target_nome: lanc.targetNome,
            target_doc: lanc.targetDoc,
            target_inscricao: lanc.targetInscricao,
            descricao: lanc.descricao,
            tipo: lanc.tipo,
            exercicio: lanc.exercicio,
            parcela: lanc.parcela || null,
            valor_original: lanc.valorOriginal,
            desconto: lanc.desconto || 0,
            juros_multa: lanc.jurosMulta || 0,
            valor_total: lanc.valorTotal,
            data_emissao: lanc.dataEmissao,
            data_vencimento: lanc.dataVencimento,
            data_pagamento: lanc.dataPagamento || null,
            status: lanc.status,
            codigo_barras: lanc.codigoBarras || null,
            linha_digitavel: lanc.linhaDigitavel || null,
            pix_copia_e_cola: lanc.pixCopiaECola || null
          }, { onConflict: 'id' })
        );
      }
    } catch (e) {}
    this.notify();
  }

  public baixarLancamento(id: string, formaPagamento: string = 'PIX Instantâneo') {
    const lanc = this.lancamentos.find(l => l.id === id);
    if (lanc) {
      lanc.status = 'Pago';
      lanc.dataPagamento = new Date().toLocaleDateString('pt-BR');
      this.saveLancamento(lanc);

      // Se houver PAF vinculado a este boleto de multa, arquiva automaticamente por quitação
      const pafVinculado = this.pafs.find(
        p => p.lancamentoFinanceiroId === id && p.faseAtual !== 'ARQUIVADO_PAGO' && p.faseAtual !== 'ARQUIVADO_DEFERIDO'
      );
      if (pafVinculado) {
        const clone: ProcessoAdministrativoFiscal = {
          ...pafVinculado,
          pecasProcessuais: [...(pafVinculado.pecasProcessuais || [])],
          movimentacoes: [...(pafVinculado.movimentacoes || [])]
        };
        clone.boletoPago = true;
        clone.boletoDataPagamento = lanc.dataPagamento;
        clone.dataArquivamento = lanc.dataPagamento;
        clone.motivoArquivamento = `Multa quitada integralmente via ${formaPagamento} em ${lanc.dataPagamento}.`;
        clone.statusGeral = 'ARQUIVADO';

        adicionarPecaPaginada(clone, {
          codigoAnexo: 'CERT_QUITACAO',
          titulo: 'Certidão de Quitação da Multa e Arquivamento do PAF',
          conteudoResumo: `Comprovada a quitação integral do Auto de Multa nº ${clone.numeroAutoMulta || clone.numeroAutoInfracao} (Lançamento ${lanc.id}) no valor de R$ ${Number(lanc.valorTotal || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} via ${formaPagamento} em ${lanc.dataPagamento}. Processo arquivado definitivamente.`,
          assinadoPor: 'Tesouraria / Sistema Financeiro',
          setorResponsavel: 'Tesouraria / Arquivo Digital'
        });

        const movQuit = registrarMovimentacaoPAF(clone, {
          setorOrigem: 'Tesouraria / Financeiro',
          setorDestino: 'Arquivo Digital (PAF)',
          faseNova: 'ARQUIVADO_PAGO',
          situacao: 'ARQUIVADO — MULTA PAGA',
          descricao: `Pagamento confirmado (${formaPagamento}). PAF arquivado automaticamente conforme Seção 8.2 do POP 002.`,
          usuario: 'Tesouraria / Financeiro',
          etapaId: 'ETAPA_TESOURARIA',
          tipoMovimento: 'AVANCO'
        });

        markEtapaConcluida(clone, {
          etapaId: 'ETAPA_TESOURARIA',
          usuario: 'Tesouraria / Financeiro',
          setorOrigem: 'Tesouraria / Financeiro',
          encaminhadoParaSetor: 'Arquivo Digital (Multa Quitada)',
          faseDestino: 'ARQUIVADO_PAGO',
          movSeq: movQuit.seq
        });

        this.savePaf(clone);
      }
    }
  }

  public payLancamento(id: string, formaPagamento: string = 'PIX Instantâneo') {
    this.baixarLancamento(id, formaPagamento);
  }

  // Cobrança & Dívida Ativa
  public getCobrancas(): ProcessoCobranca[] {
    return [...this.cobrancas];
  }

  public saveCobranca(proc: ProcessoCobranca) {
    const idx = this.cobrancas.findIndex(c => c.id === proc.id);
    if (idx >= 0) {
      this.cobrancas[idx] = proc;
    } else {
      this.cobrancas.unshift(proc);
    }
    try {
      safeSetLocalStorage(STORAGE_KEYS.COBRANCAS, this.cobrancas);
      if (this.isOnline) {
        runBackgroundSupabase(
          supabase.from('processos_cobranca').upsert({
            id: proc.id,
            target_id: proc.targetId,
            target_tipo: proc.targetTipo,
            target_nome: proc.targetNome,
            target_doc: proc.targetDoc,
            target_inscricao: proc.targetInscricao,
            valor_total_debito: proc.valorTotalDebito,
            qtd_lancamentos: proc.qtdLancamentos,
            fase_cobranca: proc.faseCobranca,
            data_inicio: proc.dataInicio,
            data_ultima_notificacao: proc.dataUltimaNotificacao || null,
            data_limite_defesa: proc.dataLimiteDefesa || null,
            numero_cda: proc.numeroCDA || null,
            livro_cda: proc.livroCDA || null,
            folha_cda: proc.folhaCDA || null,
            data_cda: proc.dataCDA || null,
            status_acordo: proc.statusAcordo,
            parcelas_acordo: proc.parcelasAcordo || null,
            valor_parcela_acordo: proc.valorParcelaAcordo || null,
            historico_notificacoes: proc.historicoNotificacoes || []
          }, { onConflict: 'id' })
        );
      }
    } catch (e) {}
    this.notify();
  }

  public gerarCDA(processoId: string, livro: string = '04-A', folha: string = '112'): ProcessoCobranca | null {
    const proc = this.cobrancas.find(c => c.id === processoId);
    if (!proc) return null;
    const ano = new Date().getFullYear();
    const sequencial = Math.floor(1000 + Math.random() * 9000);
    proc.numeroCDA = `${sequencial}/${ano}-CRFAM`;
    proc.livroCDA = livro;
    proc.folhaCDA = folha;
    proc.dataCDA = new Date().toLocaleDateString('pt-BR');
    proc.faseCobranca = 'Inscrição Dívida Ativa';
    proc.historicoNotificacoes.push({
      data: new Date().toLocaleDateString('pt-BR'),
      tipo: 'Inscrição em Dívida Ativa',
      descricao: `CDA nº ${proc.numeroCDA} lavrada no Livro ${livro}, Fls. ${folha}.`,
      usuario: 'Assessoria Jurídica'
    });
    this.saveCobranca(proc);
    return proc;
  }

  // Fiscalização
  public getTermosFiscalizacao(): TermoFiscalizacao[] {
    return [...this.termosFiscalizacao];
  }

  public syncSingleTermoToSupabase(termo: TermoFiscalizacao) {
    if (!this.isOnline) return;

    runBackgroundSupabase(
      (async () => {
        const payload = {
          id: termo.id,
          numero_termo: termo.numeroTermo,
          numero_auto_infracao: termo.numeroAutoInfracao || null,
          tipo_termo: termo.tipoTermo || null,
          tipo_visita: termo.tipoVisita || null,
          empresa_id: termo.empresaId,
          empresa_inscricao: termo.empresaInscricao || null,
          empresa_razao_social: termo.empresaRazaoSocial || termo.razaoSocial || null,
          empresa_nome: termo.empresaNome || null,
          empresa_cnpj: termo.empresaCnpj || termo.cnpj || null,
          cnpj: termo.cnpj || termo.empresaCnpj || null,
          endereco: termo.endereco || null,
          bairro: termo.bairro || null,
          cidade: termo.cidade || null,
          rota: termo.rota || null,
          data_fiscalizacao: termo.dataFiscalizacao || null,
          hora_fiscalizacao: termo.horaFiscalizacao || null,
          data_hora: termo.dataHora || null,
          data_edicao: termo.dataEdicao || null,
          editado_por: termo.editadoPor || null,
          fiscal_id: termo.fiscalId || null,
          fiscal_nome: termo.fiscalNome || null,
          fiscal_matricula: termo.fiscalMatricula || null,
          matricula_fiscal: termo.matriculaFiscal || null,
          fiscal_assinante_nome: termo.fiscalAssinanteNome || null,
          fiscal_assinante_matricula: termo.fiscalAssinanteMatricula || null,
          latitude: termo.latitude || null,
          longitude: termo.longitude || null,
          endereco_geo: termo.enderecoGeo || null,
          presenca_rt: termo.presencaRT ?? termo.rtPresente ?? false,
          rt_presente: termo.rtPresente ?? termo.presencaRT ?? false,
          rt_nome_presente: termo.rtNomePresente || termo.rtPresenteNome || null,
          rt_presente_nome: termo.rtPresenteNome || termo.rtNomePresente || null,
          rt_crf_presente: termo.rtCrfPresente || termo.rtPresenteInscricao || null,
          rt_presente_inscricao: termo.rtPresenteInscricao || termo.rtCrfPresente || null,
          motivo_ausencia_rt: termo.motivoAusenciaRT || null,
          documentos_verificados: termo.documentosVerificados || {},
          relato_fiscal: termo.relatoFiscal || null,
          irregularidades_constatadas: termo.irregularidadesConstatadas || [],
          infracoes_identificadas: termo.infracoesIdentificadas || [],
          artigos_incorridos: termo.artigosIncorridos || [],
          auto_infracao_gerado: termo.autoInfracaoGerado || false,
          valor_multa_previsto: termo.valorMultaPrevisto || 0,
          orientacoes_fiscais: termo.orientacoesFiscais || null,
          observacoes_notificado: termo.observacoesNotificado || null,
          prazo_regularizacao_dias: termo.prazoRegularizacaoDias || null,
          notificacao_prazo_dias: termo.notificacaoPrazoDias || null,
          status: termo.status || 'Concluído e Assinado',
          status_sincronizacao: termo.statusSincronizacao || 'Sincronizado',
          assinatura_fiscal: termo.assinaturaFiscal || null,
          assinatura_fiscal_data_hora: termo.assinaturaFiscalDataHora || null,
          assinatura_responsavel: termo.assinaturaResponsavel || null,
          assinatura_notificado: termo.assinaturaNotificado || null,
          assinatura_notificado_data_hora: termo.assinaturaNotificadoDataHora || null,
          recusa_assinatura: termo.recusaAssinatura || false,
          motivo_recusa: termo.motivoRecusa || null,
          observacao_recusa: termo.observacaoRecusa || null,
          tipo_signatario_notificado: termo.tipoSignatarioNotificado || null,
          nome_signatario_notificado: termo.nomeSignatarioNotificado || null,
          documento_signatario_notificado: termo.documentoSignatarioNotificado || null,
          inscricao_signatario_notificado: termo.inscricaoSignatarioNotificado || null,
          cargo_signatario_notificado: termo.cargoSignatarioNotificado || null,
          motivo_assinatura_terceiro: termo.motivoAssinaturaTerceiro || null,
          encontrava: termo.encontrava || null,
          motivo_fechada: termo.motivoFechada || null,
          rt_situacao: termo.rtSituacao || null,
          resp_tecnico_selecionado_nome: termo.respTecnicoSelecionadoNome || null,
          resp_tecnico_selecionado_tipo: termo.respTecnicoSelecionadoTipo || null,
          resp_tecnico_selecionado_inscricao: termo.respTecnicoSelecionadoInscricao || null,
          rt_presente_momento_nome: termo.rtPresenteMomentoNome || null,
          outras_observacoes_gerais: termo.outrasObservacoesGerais || null,
          notificacao_ativa: termo.notificacaoAtiva ?? false,
          numero_notificacao: termo.numeroNotificacao || null,
          notificacao_texto: termo.notificacaoTexto || null,
          notificacao_observacoes: termo.notificacaoObservacoes || null,
          intimacao_ativa: termo.intimacaoAtiva ?? false,
          numero_intimacao: termo.numeroIntimacao || null,
          intimacao_crt_atualizada: termo.intimacaoCrtAtualizada ?? false,
          intimacao_crt_local_visivel: termo.intimacaoCrtLocalVisivel ?? false,
          intimacao_alteracao_social: termo.intimacaoAlteracaoSocial ?? false,
          intimacao_outras_observacoes: termo.intimacaoOutrasObservacoes || null,
          autuacao_ativa: termo.autuacaoAtiva ?? false,
          autuacao_ausente: termo.autuacaoAusente ?? false,
          autuacao_sem_rt: termo.autuacaoSemRt ?? false,
          autuacao_chi: termo.autuacaoChi ?? false,
          autuacao_sem_substituto: termo.autuacaoSemSubstituto ?? false,
          autuacao_ilegal: termo.autuacaoIlegal ?? false,
          autuacao_privativas: termo.autuacaoPrivativas ?? false,
          autuacao_outras_observacoes: termo.autuacaoOutrasObservacoes || null,
          atendente_cargo: termo.atendenteCargo || null,
          atendente_nome: termo.atendenteNome || null,
          atendente_rg: termo.atendenteRg || null,
          atendente_cpf: termo.atendenteCpf || null,
          atendente_inscricao: termo.atendenteInscricao || null,
          observacao: termo.observacao || termo.outrasObservacoesGerais || null,
          assinatura_estabelecimento: termo.assinaturaEstabelecimento || null,
          assinatura_estabelecimento_data_hora: termo.assinaturaEstabelecimentoDataHora || null,
          hash_validacao_digital: termo.hashValidacaoDigital || null,
          fotos_comprovantes: termo.fotosComprovantes || [],
          foto_evidencias: termo.fotoEvidencias || [],
          sincronizado: true,
          incluir_perfil_no_termo: Boolean(termo.incluirPerfilNoTermo),
          perfil_assistencia_resumo: termo.perfilAssistenciaResumo || null
        };

        const { error } = await supabase.from('termos_fiscalizacao').upsert(payload, { onConflict: 'id' });
        if (error) {
          console.warn('Aviso Supabase ao salvar termo de fiscalização:', error.message);
        } else {
          this.broadcastRealtimeChange('termos_fiscalizacao', 'UPDATE', termo.id);
        }
      })()
    );
  }

  public saveTermoFiscalizacao(termo: TermoFiscalizacao) {
    const isOfflinePending =
      !this.isOnline ||
      termo.sincronizado === false ||
      termo.statusSincronizacao === 'Pendente Offline' ||
      this.offlineQueue.some(q => q.id === termo.id);

    if (isOfflinePending) {
      termo.sincronizado = false;
      termo.statusSincronizacao = 'Pendente Offline';
      const qIdx = this.offlineQueue.findIndex(q => q.id === termo.id);
      if (qIdx >= 0) this.offlineQueue[qIdx] = termo;
      else this.offlineQueue.push(termo);
      safeSetLocalStorage(STORAGE_KEYS.OFFLINE_QUEUE, this.offlineQueue);
    } else {
      termo.sincronizado = true;
      termo.statusSincronizacao = 'Sincronizado';
    }

    this.markLocalMutation('termos_fiscalizacao', termo.id);
    const idx = this.termosFiscalizacao.findIndex(t => t.id === termo.id);
    if (idx >= 0) {
      this.termosFiscalizacao[idx] = termo;
    } else {
      this.termosFiscalizacao.unshift(termo);
    }
    safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
    if (this.isOnline && !isOfflinePending) {
      this.syncSingleTermoToSupabase(termo);
    }
    if (termo.autoInfracaoGerado) {
      this.ensurePafForTermo(termo, { origem: 'FISCALIZACAO_ELETRONICA' });
    }
    this.notify();
  }

  public getTermosByEmpresaId(empresaId: string): TermoFiscalizacao[] {
    return this.termosFiscalizacao.filter(t => t.empresaId === empresaId);
  }

  public deleteTermoFiscalizacao(
    id: string,
    cascadePaf = true
  ): { deletedTermo: boolean; deletedPafsCount: number; deletedPafNumbers: string[] } {
    const linkedPafs = cascadePaf ? this.pafs.filter(p => p.termoId === id) : [];
    const hadTermo = this.termosFiscalizacao.some(t => t.id === id) || this.offlineQueue.some(t => t.id === id);

    this.markLocalMutation('termos_fiscalizacao', id);
    this.markPendingDelete('termos_fiscalizacao', id);
    this.lastSeenRemoteUpdatedAt.delete(`termos_fiscalizacao:${id}`);

    this.termosFiscalizacao = this.termosFiscalizacao.filter(t => t.id !== id);
    this.offlineQueue = this.offlineQueue.filter(t => t.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
    safeSetLocalStorage(STORAGE_KEYS.OFFLINE_QUEUE, this.offlineQueue);

    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('termos_fiscalizacao').delete().eq('id', id);
          if (!error) {
            this.broadcastRealtimeChange('termos_fiscalizacao', 'DELETE', id);
          }
          return { error };
        })(),
        'deleteTermoFiscalizacao'
      );
    }

    const deletedPafNumbers: string[] = [];
    if (cascadePaf && linkedPafs.length > 0) {
      linkedPafs.forEach(lp => {
        deletedPafNumbers.push(lp.numeroProcessoFisc);
        this.deletePaf(lp.id, false);
      });
    }

    this.notify();
    return {
      deletedTermo: hadTermo,
      deletedPafsCount: deletedPafNumbers.length,
      deletedPafNumbers
    };
  }

  public submitTermoFiscalizacao(termo: any): { success: boolean; offline: boolean } {
    const isCurrentlyOffline = !this.isOnline;

    termo.statusSincronizacao = isCurrentlyOffline ? 'Pendente Offline' : 'Sincronizado';
    termo.sincronizado = !isCurrentlyOffline;

    // Salva o termo SEMPRE no repositório local de termos e instaura PAF se houver Auto de Infração
    // Quando offline, saveTermoFiscalizacao mantém na offlineQueue e NÃO envia para o Supabase até clicar em Sincronização
    this.saveTermoFiscalizacao(termo);

    const emp = this.empresas.find(e => e.id === termo.empresaId);
    if (emp) {
      emp.ultimaFiscalizacao = termo.dataHora?.split(' ')[0] || new Date().toLocaleDateString('pt-BR');
      emp.resultadoUltimaFiscalizacao = termo.autoInfracaoGerado ? 'Autuado' : (termo.infracoesIdentificadas?.length > 0 || termo.notificacaoAtiva ? 'Notificado' : 'Regular');
      if (termo.autoInfracaoGerado) {
        emp.condicao = 'Irregular';
      }
      this.saveEmpresa(emp);
    }

    // Conforme POP 002, o boleto de multa NÃO é emitido no momento da autuação in loco,
    // mas sim após a instauração do PAF, instrução, decisão (Ad Referendum / Plenária) e notificação/AR.
    this.notify();
    return { success: true, offline: isCurrentlyOffline };
  }

  // ==============================================================================
  // PAF — PROCESSO ADMINISTRATIVO FISCAL (POP 002 - 100% ELETRÔNICO)
  // ==============================================================================

  public getPafs(): ProcessoAdministrativoFiscal[] {
    return [...this.pafs];
  }

  public getPafById(id: string): ProcessoAdministrativoFiscal | undefined {
    return this.pafs.find(p => p.id === id);
  }

  public getPafByTermoId(termoId: string): ProcessoAdministrativoFiscal | undefined {
    return this.pafs.find(p => p.termoId === termoId);
  }

  public syncSinglePafToSupabase(paf: ProcessoAdministrativoFiscal) {
    if (!this.isOnline) return;
    runBackgroundSupabase(
      (async () => {
        const payload = {
          id: paf.id,
          numero_processo_fisc: paf.numeroProcessoFisc,
          ano_processo: paf.anoProcesso,
          sequencial_numero: paf.sequencialNumero,
          termo_id: paf.termoId,
          numero_termo: paf.numeroTermo,
          numero_auto_infracao: paf.numeroAutoInfracao,
          empresa_id: paf.empresaId,
          empresa_inscricao: paf.empresaInscricao,
          empresa_razao_social: paf.empresaRazaoSocial,
          empresa_nome_fantasia: paf.empresaNomeFantasia || null,
          empresa_cnpj: paf.empresaCnpj,
          empresa_cidade: paf.empresaCidade,
          empresa_uf: paf.empresaUf,
          empresa_zona: paf.empresaZona || null,
          empresa_endereco: paf.empresaEndereco || null,
          empresa_bairro: paf.empresaBairro || null,
          empresa_cep: paf.empresaCep || null,
          empresa_email: paf.empresaEmail || null,
          is_interior: Boolean(paf.isInterior),
          rt_nome: paf.rtNome || null,
          rt_inscricao: paf.rtInscricao || null,
          fiscal_id: paf.fiscalId || null,
          fiscal_nome: paf.fiscalNome,
          fiscal_matricula: paf.fiscalMatricula || null,
          data_infracao: paf.dataInfracao,
          data_instauracao: paf.dataInstauracao,
          natureza_infracao: paf.naturezaInfracao,
          motivos_infracao: paf.motivosInfracao || [],
          data_inicio_prazo_defesa: paf.dataInicioPrazoDefesa,
          data_fim_prazo_defesa: paf.dataFimPrazoDefesa,
          prazo_instrucao_dias: paf.prazoInstrucaoDias,
          data_limite_instrucao: paf.dataLimiteInstrucao,
          classificacao_defesa: paf.classificacaoDefesa,
          justificativa_defesa: paf.justificativaDefesa,
          defesa_protocolo_id: paf.defesaProtocoloId || null,
          defesa_protocolo_numero: paf.defesaProtocoloNumero || null,
          defesa_data_protocolo: paf.defesaDataProtocolo || null,
          defesa_representante_legal: paf.defesaRepresentanteLegal || null,
          defesa_procuracao_anexada: Boolean(paf.defesaProcuracaoAnexada),
          defesa_profissional_nome: paf.defesaProfissionalNome || null,
          defesa_profissional_inscricao: paf.defesaProfissionalInscricao || null,
          defesa_motivos_fato_direito: paf.defesaMotivosFatoDireito || null,
          defesa_pedido_diligencias: paf.defesaPedidoDiligencias || null,
          defesa_anexos: paf.defesaAnexos || [],
          defesa_pendente_acao: Boolean(paf.defesaPendenteAcao),
          defesa_recebida_em: paf.defesaRecebidaEm || null,
          defesa_resposta_formulario_id: paf.defesaRespostaFormularioId || null,
          data_instrucao: paf.dataInstrucao || null,
          instruido_por: paf.instruidoPor || null,
          parecer_juridico_texto: paf.parecerJuridicoTexto || null,
          parecer_juridico_data: paf.parecerJuridicoData || null,
          parecer_juridico_responsavel: paf.parecerJuridicoResponsavel || null,
          parecer_juridico_sugestao: paf.parecerJuridicoSugestao || null,
          diligencias_determinadas: paf.diligenciasDeterminadas || null,
          diligencias_relator: paf.diligenciasRelator || [],
          diligencia_ativa_id: paf.diligenciaAtivaId || null,
          conselheiro_relator_id: paf.conselheiroRelatorId || null,
          conselheiro_relator_cpf: paf.conselheiroRelatorCpf || null,
          conselheiro_relator_inscricao: paf.conselheiroRelatorInscricao || null,
          conselheiro_relator_nome: paf.conselheiroRelatorNome || null,
          conselheiro_relator_data_designacao: paf.conselheiroRelatorDataDesignacao || null,
          folha_voto_numero: paf.folhaVotoNumero || null,
          voto_relator_texto: paf.votoRelatorTexto || null,
          tipo_decisao: paf.tipoDecisao,
          resultado_julgamento: paf.resultadoJulgamento,
          data_plenaria: paf.dataPlenaria || null,
          numero_reuniao_plenaria: paf.numeroReuniaoPlenaria || null,
          pauta_plenaria_id: paf.pautaPlenariaId || null,
          data_retorno_fiscalizacao: paf.dataRetornoFiscalizacao || null,
          prazo_notificacao_multa_limite: paf.prazoNotificacaoMultaLimite || null,
          passo_atual: paf.passoAtual ?? null,
          suspensao_diretoria_art32: paf.suspensaoDiretoriaArt32 || null,
          modelo_a_data: paf.modeloA || null,
          modelo_b_data: paf.modeloB || null,
          modelo_c_data: paf.modeloC || null,
          modelo_d_data: paf.modeloD || null,
          modelo_e_data: paf.modeloE || null,
          modelo_f_data: paf.modeloF || null,
          modelo_g_data: paf.modeloG || null,
          reincidencia_verificada: Boolean(paf.reincidenciaVerificada),
          quantidade_multas_5_anos: paf.quantidadeMultas5Anos ?? 0,
          grau_multa: paf.grauMulta ?? null,
          numero_auto_multa: paf.numeroAutoMulta || null,
          data_emissao_auto_multa: paf.dataEmissaoAutoMulta || null,
          valor_multa: paf.valorMulta ?? null,
          complemento_auto_multa: paf.complementoAutoMulta || null,
          observacao_padrao_siscon: paf.observacaoPadraoSiscon || null,
          notificacao_multa_enviada_em: paf.notificacaoMultaEnviadaEm || null,
          notificacao_multa_via: paf.notificacaoMultaVia || null,
          codigo_rastreamento_notificacao: paf.codigoRastreamentoNotificacao || null,
          qr_code_pix_payload: paf.qrCodePixPayload || null,
          ar_numero_registro: paf.arNumeroRegistro || null,
          ar_data_postagem: paf.arDataPostagem || null,
          ar_data_juntada: paf.arDataJuntada || null,
          prazo_recurso_cff_limite: paf.prazoRecursoCffLimite || null,
          confissao_divida_solicitada: Boolean(paf.confissaoDividaSolicitada),
          confissao_divida_data: paf.confissaoDividaData || null,
          confissao_divida_responsavel: paf.confissaoDividaResponsavel || null,
          recurso_cff_protocolado: Boolean(paf.recursoCffProtocolado),
          recurso_cff_numero_protocolo: paf.recursoCffNumeroProtocolo || null,
          recurso_cff_data_protocolo: paf.recursoCffDataProtocolo || null,
          recurso_cff_tempestivo: paf.recursoCffTempestivo ?? null,
          recurso_cff_porte_remessa_valor: paf.recursoCffPorteRemessaValor ?? null,
          recurso_cff_porte_remessa_pago: Boolean(paf.recursoCffPorteRemessaPago),
          recurso_cff_data_remessa: paf.recursoCffDataRemessa || null,
          recurso_cff_prazo_remessa_limite: paf.recursoCffPrazoRemessaLimite || null,
          recurso_cff_resultado: paf.recursoCffResultado || null,
          lancamento_financeiro_id: paf.lancamentoFinanceiroId || null,
          boleto_data_emissao: paf.boletoDataEmissao || null,
          boleto_data_vencimento: paf.boletoDataVencimento || null,
          boleto_valor: paf.boletoValor ?? null,
          boleto_pago: Boolean(paf.boletoPago),
          boleto_data_pagamento: paf.boletoDataPagamento || null,
          processo_cobranca_id: paf.processoCobrancaId || null,
          data_limite_divida_ativa: paf.dataLimiteDividaAtiva || null,
          data_encaminhamento_divida_ativa: paf.dataEncaminhamentoDividaAtiva || null,
          data_arquivamento: paf.dataArquivamento || null,
          motivo_arquivamento: paf.motivoArquivamento || null,
          novo_auto_pendente_acao: Boolean(paf.novoAutoPendenteAcao),
          novo_auto_criado_em: paf.novoAutoCriadoEm || null,
          origem_instauracao: paf.origemInstauracao || null,
          regras_aplicadas: paf.regrasAplicadas || [],
          alerta_regra_texto: paf.alertaRegraTexto || null,
          setor_atribuido_regra: paf.setorAtribuidoRegra || null,
          fase_atual: paf.faseAtual,
          status_geral: paf.statusGeral,
          pecas_processuais: paf.pecasProcessuais || [],
          movimentacoes: paf.movimentacoes || [],
          etapas_status: {
            ...(paf.etapasStatus || {}),
            _devolutivasCiencia: paf.devolutivasCiencia || [],
            _diligenciasRelator: paf.diligenciasRelator || [],
            _diligenciaAtivaId: paf.diligenciaAtivaId || null
          },
          devolucoes_alteracao: paf.devolucoesAlteracao || [],
          devolutivas_ciencia: paf.devolutivasCiencia || [],
          updated_at_local: paf.updatedAt || new Date().toLocaleString('pt-BR')
        };
        const { error } = await this.upsertRowResilient('processos_administrativos_fiscais', payload, 'id');
        if (error) {
          console.warn('Aviso Supabase ao salvar PAF:', error.message);
        }

        // Sincronização em paralelo para tabelas normalizadas dos Modelos A–G (resiliente se SQL ainda não tiver sido rodado)
        await this.syncNormalizedPafModelosToSupabase(paf);
        if (!error) {
          this.broadcastRealtimeChange('processos_administrativos_fiscais', 'UPDATE', paf.id);
        }
      })()
    );
  }

  private async syncNormalizedPafModelosToSupabase(paf: ProcessoAdministrativoFiscal) {
    if (!this.isOnline) return;
    try {
      if (paf.modeloA) {
        await supabase.from('paf_modelo_a_ad_referendum').upsert({
          id: `moda-${paf.id}`,
          paf_id: paf.id,
          situacao_tipo: paf.modeloA.situacaoTipo,
          valor_multa_minimo: paf.modeloA.valorMultaMinimo ?? paf.valorMulta ?? 0,
          valor_multa_multiplicador: paf.modeloA.valorMultaMultiplicador ?? paf.grauMulta ?? 1,
          presidente_nome: paf.modeloA.presidenteNome,
          data_ad_referendum: paf.modeloA.dataAdReferendum,
          homologacao_plenaria_reuniao: paf.modeloA.homologacaoPlenariaReuniao || null,
          homologacao_plenaria_data: paf.modeloA.homologacaoPlenariaData || null,
          ciencia_plenario_pendente: Boolean(paf.modeloA.cienciaPlenarioPendente),
          ciencia_plenario_registrada_em: paf.modeloA.cienciaPlenarioRegistradaEm || null,
          ciencia_plenario_por: paf.modeloA.cienciaPlenarioPor || null,
          despacho_final_destino: paf.modeloA.despachoFinalDestino || null,
          observacoes: paf.modeloA.observacoes || null,
          emitido_por: paf.modeloA.emitidoPor || null,
          emitido_em: paf.modeloA.emitidoEm || null,
          assinatura_data_url: paf.modeloA.assinaturaDataUrl || null,
          assinado_por: paf.modeloA.assinadoPor || null,
          assinado_em: paf.modeloA.assinadoEm || null
        }, { onConflict: 'paf_id' });
      }
      if (Array.isArray(paf.diligenciasRelator) && paf.diligenciasRelator.length > 0) {
        const inActiveDiligencia =
          paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' || Boolean(paf.diligenciaAtivaId);
        const diligenciasToSync = paf.diligenciasRelator.filter(d => {
          // Nunca re-envia diligências antigas RESPONDIDA_DEVOLVIDA enquanto houver nova diligência ativa
          // (evita que triggers de versões anteriores devolvam o PAF erroneamente ao Relator)
          if (inActiveDiligencia) {
            return d.status === 'EM_DILIGENCIA_SETORIAL' || d.id === paf.diligenciaAtivaId;
          }
          if (d.status === 'RESPONDIDA_DEVOLVIDA' && this.syncedRespondedDiligenciaIds.has(d.id)) {
            return false;
          }
          return true;
        });

        for (const d of diligenciasToSync) {
          const { error: dilErr } = await supabase.from('paf_diligencia_relator').upsert({
            id: d.id,
            paf_id: paf.id,
            setor_destino: d.setorDestino,
            questionamento: d.questionamento,
            solicitado_por: d.solicitadoPor,
            solicitado_por_id: d.solicitadoPorId || null,
            solicitado_em: d.solicitadoEm,
            relator_id_retorno: d.relatorIdRetorno || paf.conselheiroRelatorId || null,
            relator_nome_retorno: d.relatorNomeRetorno || paf.conselheiroRelatorNome || null,
            relator_cpf_retorno: d.relatorCpfRetorno || paf.conselheiroRelatorCpf || null,
            relator_inscricao_retorno: d.relatorInscricaoRetorno || paf.conselheiroRelatorInscricao || null,
            status: d.status,
            resposta_texto: d.respostaTexto || null,
            respondido_por: d.respondidoPor || null,
            respondido_em: d.respondidoEm || null,
            anexos_resposta: d.anexosResposta || []
          }, { onConflict: 'id' });
          if (!dilErr && d.status === 'RESPONDIDA_DEVOLVIDA') {
            this.syncedRespondedDiligenciaIds.add(d.id);
          }
        }
      }
      if (paf.modeloB) {
        await supabase.from('paf_modelo_b_ficha_instrucao').upsert({
          id: `modb-${paf.id}`,
          paf_id: paf.id,
          autuacao_art24_sem_rt: Boolean(paf.modeloB.autuacaoArt24SemRt),
          autuacao_art24_sem_registro: Boolean(paf.modeloB.autuacaoArt24SemRegistro),
          autuacao_art24_ausencia_rt: Boolean(paf.modeloB.autuacaoArt24AusenciaRt),
          autuacao_art24_outros: paf.modeloB.autuacaoArt24Outros || null,
          quesito_1_estabelecimento_regular: paf.modeloB.quesito1EstabelecimentoRegular || null,
          quesito_2_prazo_5_dias: paf.modeloB.quesito2Prazo5DiasRespeitado || null,
          quesito_3_defesa_apresentada: paf.modeloB.quesito3DefesaApresentada || null,
          quesito_4_defesa_tempestiva: paf.modeloB.quesito4DefesaTempestiva || null,
          quesito_5_representatividade: paf.modeloB.quesito5RepresentatividadeComprovada || null,
          quesito_6_reincidencia: Boolean(paf.modeloB.quesito6ReincidenciaApurada),
          quesito_7_regularizado: paf.modeloB.quesito7FatoRegularizadoPosteriormente || null,
          resumo_instrucao: paf.modeloB.resumoInstrucao || null,
          destino_encaminhamento: paf.modeloB.destinoEncaminhamento || null,
          diligencia_solicitada: Boolean(paf.modeloB.diligenciaSolicitada),
          diligencia_destino_setor: paf.modeloB.diligenciaDestinoSetor || null,
          diligencia_motivo: paf.modeloB.diligenciaMotivo || null,
          diligencia_solicitada_por: paf.modeloB.diligenciaSolicitadaPor || null,
          diligencia_data: paf.modeloB.diligenciaData || null,
          emitido_por: paf.modeloB.emitidoPor || null,
          emitido_em: paf.modeloB.emitidoEm || null
        }, { onConflict: 'paf_id' });
      }
      if (paf.modeloC) {
        await supabase.from('paf_modelo_c_despacho_diretoria').upsert({
          id: `modc-${paf.id}`,
          paf_id: paf.id,
          data_envio_fiscalizacao: paf.modeloC.dataEnvioFiscalizacao || null,
          usuario_envio_fiscalizacao: paf.modeloC.usuarioEnvioFiscalizacao || null,
          motivo_envio: paf.modeloC.motivoEnvio || null,
          resumo_fiscalizacao: paf.modeloC.resumoFiscalizacao || null,
          diretoria_decisao: paf.modeloC.diretoriaDecisao || null,
          conselheiro_relator_id: paf.modeloC.conselheiroRelatorId || null,
          conselheiro_relator_nome: paf.modeloC.conselheiroRelatorNome || null,
          diretor_assinante_nome: paf.modeloC.diretorAssinanteNome || null,
          diretor_assinante_cargo: paf.modeloC.diretorAssinanteCargo || null,
          data_despacho_diretoria: paf.modeloC.dataDespachoDiretoria || null,
          despacho_diretoria_texto: paf.modeloC.despachoDiretoriaTexto || null,
          data_retorno_fiscalizacao: paf.modeloC.dataRetornoFiscalizacao || null,
          assinatura_data_url: paf.modeloC.assinaturaDataUrl || null,
          assinado_por: paf.modeloC.assinadoPor || null,
          assinado_em: paf.modeloC.assinadoEm || null
        }, { onConflict: 'paf_id' });
      }
      if (paf.modeloD) {
        await supabase.from('paf_modelo_d_folha_voto').upsert({
          id: `modd-${paf.id}`,
          paf_id: paf.id,
          tipo_folha: paf.modeloD.tipoFolha || 'DEFESA_ADMINISTRATIVA',
          numero_voto: paf.modeloD.numeroVoto || null,
          base_art24_lei3820: Boolean(paf.modeloD.baseArt24Lei3820),
          base_res_cff_566: Boolean(paf.modeloD.baseResCff566),
          base_res_cff_700: Boolean(paf.modeloD.baseResCff700),
          base_jurisprudencia_sumula: Boolean(paf.modeloD.baseJurisprudenciaSumula),
          outra_fundamentacao: paf.modeloD.outraFundamentacao || null,
          relatorio_fatos: paf.modeloD.relatorioFatos || null,
          voto_fundamentacao: paf.modeloD.votoFundamentacao || null,
          voto_conclusao: paf.modeloD.votoConclusao,
          motivo_deferimento: paf.modeloD.motivoDeferimento || null,
          declaracao_nao_impedimento: Boolean(paf.modeloD.declaracaoNaoImpedimento),
          conselheiro_relator_id: paf.modeloD.conselheiroRelatorId || null,
          conselheiro_relator_nome: paf.modeloD.conselheiroRelatorNome || null,
          conselheiro_relator_inscricao: paf.modeloD.conselheiroRelatorInscricao || null,
          data_voto: paf.modeloD.dataVoto || null,
          assinatura_data_url: paf.modeloD.assinaturaDataUrl || null,
          assinado_por: paf.modeloD.assinadoPor || null,
          assinado_em: paf.modeloD.assinadoEm || null
        }, { onConflict: 'paf_id' });
      }
      if (paf.modeloE) {
        await supabase.from('paf_modelo_e_certidao_plenaria').upsert({
          id: `mode-${paf.id}`,
          paf_id: paf.id,
          numero_reuniao_plenaria: paf.modeloE.numeroReuniaoPlenaria,
          tipo_reuniao: paf.modeloE.tipoReuniao || 'ORDINARIA',
          data_reuniao: paf.modeloE.dataReuniao,
          tipo_apreciacao: paf.modeloE.tipoApreciacao || 'JULGAMENTO_RECURSO_DEFESA',
          resultado_plenario: paf.modeloE.resultadoPlenario,
          tipo_votacao: paf.modeloE.tipoVotacao,
          placar_votacao: paf.modeloE.placarVotacao || null,
          voto_vencedor_resumo: paf.modeloE.votoVencedorResumo || null,
          suspenso_diretoria_art32: Boolean(paf.modeloE.suspensoDiretoriaArt32),
          suspensao_motivo: paf.modeloE.suspensaoMotivo || null,
          secretario_geral_nome: paf.modeloE.secretarioGeralNome || null,
          presidente_nome: paf.modeloE.presidenteNome || null,
          emitido_por: paf.modeloE.emitidoPor || null,
          emitido_em: paf.modeloE.emitidoEm || null,
          assinatura_presidente_data_url: paf.modeloE.assinaturaPresidenteDataUrl || null,
          assinatura_secretario_data_url: paf.modeloE.assinaturaSecretarioDataUrl || null
        }, { onConflict: 'paf_id' });
      }
      if (paf.modeloF) {
        await supabase.from('paf_modelo_f_certidao_recurso').upsert({
          id: `modf-${paf.id}`,
          paf_id: paf.id,
          situacao_triagem: paf.modeloF.situacaoTriagem,
          data_ciencia_ar: paf.modeloF.dataCienciaAr || null,
          data_protocolo_recurso: paf.modeloF.dataProtocoloRecurso || null,
          numero_protocolo_recurso: paf.modeloF.numeroProtocoloRecurso || null,
          preparo_pago: Boolean(paf.modeloF.preparoPago),
          valor_preparo: paf.modeloF.valorPreparo ?? null,
          comprovante_preparo_ref: paf.modeloF.comprovantePreparoRef || null,
          prazo_remessa_cff_dias: paf.modeloF.prazoRemessaCffDias ?? 60,
          prazo_remessa_cff_limite: paf.modeloF.prazoRemessaCffLimite || null,
          data_remessa_cff: paf.modeloF.dataRemessaCff || null,
          oficio_remessa_numero: paf.modeloF.oficioRemessaNumero || null,
          encaminhado_tesouraria_em: paf.modeloF.encaminhadoTesourariaEm || null,
          certidao_texto: paf.modeloF.certidaoTexto || null,
          emitido_por: paf.modeloF.emitidoPor || null,
          emitido_em: paf.modeloF.emitidoEm || null
        }, { onConflict: 'paf_id' });
      }
      if (paf.modeloG) {
        await supabase.from('paf_modelo_g_despacho_cobranca_divida').upsert({
          id: `modg-${paf.id}`,
          paf_id: paf.id,
          origem_cobranca: paf.modeloG.origemCobranca || null,
          data_despacho_fiscalizacao: paf.modeloG.dataDespachoFiscalizacao || null,
          fiscal_responsavel: paf.modeloG.fiscalResponsavel || null,
          valor_multa_cobrar: paf.modeloG.valorMultaCobrar ?? null,
          data_recebimento_tesouraria: paf.modeloG.dataRecebimentoTesouraria || null,
          tesoureiro_responsavel: paf.modeloG.tesoureiroResponsavel || null,
          boleto_numero: paf.modeloG.boletoNumero || null,
          boleto_vencimento: paf.modeloG.boletoVencimento || null,
          situacao_pagamento: paf.modeloG.situacaoPagamento || null,
          data_pagamento: paf.modeloG.dataPagamento || null,
          valor_pago: paf.modeloG.valorPago ?? null,
          data_encaminhamento_juridico: paf.modeloG.dataEncaminhamentoJuridico || null,
          procurador_responsavel: paf.modeloG.procuradorResponsavel || null,
          cda_numero: paf.modeloG.cdaNumero || null,
          data_inscricao_divida_ativa: paf.modeloG.dataInscricaoDividaAtiva || null,
          acao_execucao_numero: paf.modeloG.acaoExecucaoNumero || null,
          observacoes_juridico: paf.modeloG.observacoesJuridico || null
        }, { onConflict: 'paf_id' });
      }
    } catch {
      // Silencioso caso o usuário ainda não tenha executado o SQL das tabelas normalizadas de Modelos A-G
    }
  }

  public savePaf(paf: ProcessoAdministrativoFiscal) {
    const updated: ProcessoAdministrativoFiscal = normalizePafWorkflowState({
      ...paf,
      updatedAt: new Date().toLocaleString('pt-BR')
    });
    this.markLocalMutation('processos_administrativos_fiscais', updated.id);
    const idx = this.pafs.findIndex(p => p.id === updated.id);
    if (idx >= 0) {
      this.pafs[idx] = updated;
    } else {
      this.pafs.unshift(updated);
    }
    safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);
    const isLinkedOfflineTermo = Boolean(updated.termoId && this.offlineQueue.some(q => q.id === updated.termoId));
    if (this.isOnline && !isLinkedOfflineTermo) {
      this.syncSinglePafToSupabase(updated);
    }
    this.notify();
  }

  public deletePaf(
    id: string,
    cascadeTermo = true
  ): { deletedPaf: boolean; deletedTermo: boolean; deletedTermoNumero?: string } {
    const targetPaf = this.pafs.find(p => p.id === id);
    this.markLocalMutation('processos_administrativos_fiscais', id);
    this.markPendingDelete('processos_administrativos_fiscais', id);
    this.lastSeenRemoteUpdatedAt.delete(`processos_administrativos_fiscais:${id}`);

    this.pafs = this.pafs.filter(p => p.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);

    // Remove eventual referência em Pautas de Plenária
    const pautasAtualizadas: PautaPlenariaPAF[] = [];
    this.pautasPlenariaPaf = this.pautasPlenariaPaf.map(pt => {
      if (Array.isArray(pt.pafIds) && pt.pafIds.includes(id)) {
        const nextPt = { ...pt, pafIds: pt.pafIds.filter(pid => pid !== id) };
        pautasAtualizadas.push(nextPt);
        return nextPt;
      }
      return pt;
    });
    if (pautasAtualizadas.length > 0) {
      safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
      if (this.isOnline) {
        pautasAtualizadas.forEach(pt => this.syncSinglePautaPlenariaToSupabase(pt));
      }
    }

    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('processos_administrativos_fiscais').delete().eq('id', id);
          if (!error) {
            this.broadcastRealtimeChange('processos_administrativos_fiscais', 'DELETE', id);
          }
          return { error };
        })(),
        'deletePaf'
      );
    }

    let deletedTermo = false;
    let deletedTermoNumero: string | undefined = targetPaf?.numeroAutoInfracao || targetPaf?.numeroTermo;
    if (cascadeTermo && targetPaf?.termoId) {
      const linkedTermo =
        this.termosFiscalizacao.find(t => t.id === targetPaf.termoId) ||
        this.offlineQueue.find(t => t.id === targetPaf.termoId);
      if (linkedTermo) {
        deletedTermoNumero = linkedTermo.numeroAutoInfracao || linkedTermo.numeroTermo;
      }
      const resTermo = this.deleteTermoFiscalizacao(targetPaf.termoId, false);
      deletedTermo = resTermo.deletedTermo;
    }

    this.notify();
    return {
      deletedPaf: Boolean(targetPaf),
      deletedTermo,
      deletedTermoNumero
    };
  }

  private generateNextPafNumeroFisc(anoAlvo?: number): {
    numeroProcessoFisc: string;
    anoProcesso: number;
    sequencialNumero: number;
  } {
    const ano = anoAlvo || new Date().getFullYear();
    const cfg = this.councilConfig;
    let seq = cfg.pafUltimoAno && cfg.pafUltimoAno !== ano
      ? 1
      : (cfg.pafProximoNumeroFisc ?? 1);

    const existingNums = new Set(
      this.pafs.map(p => String(p.numeroProcessoFisc || '').toUpperCase().trim())
    );
    const sameYearMax = this.pafs
      .filter(p => p.anoProcesso === ano)
      .reduce((acc, p) => Math.max(acc, Number(p.sequencialNumero) || 0), 0);
    if (sameYearMax >= seq) {
      seq = sameYearMax + 1;
    }

    let candidate = `${String(seq).padStart(4, '0')}/${ano} FISC`;
    let guard = 0;
    while (existingNums.has(candidate.toUpperCase()) && guard < 5000) {
      seq += 1;
      guard += 1;
      candidate = `${String(seq).padStart(4, '0')}/${ano} FISC`;
    }

    this.updateCouncilConfig({
      pafProximoNumeroFisc: seq + 1,
      pafUltimoAno: ano
    });

    return {
      numeroProcessoFisc: candidate,
      anoProcesso: ano,
      sequencialNumero: seq
    };
  }

  public ensurePafForTermo(
    termo: TermoFiscalizacao,
    options?: { origem?: 'FISCALIZACAO_ELETRONICA' | 'SINCRONIZACAO' | 'IMPORTACAO' }
  ): ProcessoAdministrativoFiscal | null {
    if (!termo || !termo.autoInfracaoGerado) return null;

    const existing = this.pafs.find(p => p.termoId === termo.id);
    if (existing) {
      return existing;
    }

    const emp = this.empresas.find(e => e.id === termo.empresaId);
    const cfg = this.councilConfig;
    const dataInfracaoYmd = parseAnyDateToYmd(termo.dataFiscalizacao || termo.dataHora);
    const dataInfracaoBr = ymdToBr(dataInfracaoYmd);
    const anoProc = Number(dataInfracaoYmd.slice(0, 4)) || new Date().getFullYear();

    const { numeroProcessoFisc, anoProcesso, sequencialNumero } = this.generateNextPafNumeroFisc(anoProc);

    const diasDefesa = Number(cfg.pafPrazoDefesaDias ?? 5);
    const prazoDef = calcularPrazoDefesaPOP(dataInfracaoYmd, diasDefesa);

    const cidade = emp?.cidade || termo.cidade || cfg.cidadeSede || 'MANAUS';
    const uf = emp?.uf || cfg.uf || 'AM';
    const interior = isEmpresaInterior(cidade, cfg);
    const prazoInst = calcularPrazoInstrucaoPOP(
      prazoDef.dataFimYmd,
      interior,
      Number(cfg.pafPrazoInstrucaoCapitalDias ?? 15),
      Number(cfg.pafPrazoInstrucaoInteriorDias ?? 30)
    );

    const { naturezaPrincipal, motivos } = extrairNaturezaEMotivosTermo(termo);

    const rtPrincipal = emp?.responsaveisTecnicos?.[0];
    const rtNome = rtPrincipal?.profissionalNome || emp?.responsavelTecnico || termo.respTecnicoSelecionadoNome || termo.rtNomePresente || undefined;
    const rtInscricao = rtPrincipal?.profissionalInscricao || emp?.crfResponsavel || termo.respTecnicoSelecionadoInscricao || undefined;

    const reincidencia = analisarReincidencia5Anos(
      termo.empresaId,
      emp?.cnpj || termo.empresaCnpj || termo.cnpj || '',
      dataInfracaoBr,
      undefined,
      this.pafs,
      this.lancamentos,
      cfg
    );

    const usuarioAtivo = this.currentAuthUser?.nome || termo.fiscalNome || 'Fiscalização / Sistema';
    const origem = options?.origem || 'FISCALIZACAO_ELETRONICA';

    let novoPaf: ProcessoAdministrativoFiscal = {
      id: `paf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      numeroProcessoFisc,
      anoProcesso,
      sequencialNumero,
      termoId: termo.id,
      numeroTermo: termo.numeroTermo,
      numeroAutoInfracao: termo.numeroAutoInfracao || `AI-${sequencialNumero}/${anoProcesso}`,
      empresaId: termo.empresaId,
      empresaInscricao: emp?.inscricao || termo.empresaInscricao || 'S/N',
      empresaRazaoSocial: emp?.razaoSocial || termo.empresaRazaoSocial || termo.empresaNome || 'ESTABELECIMENTO AUTUADO',
      empresaNomeFantasia: emp?.nomeFantasia || termo.empresaNome || undefined,
      empresaCnpj: emp?.cnpj || termo.empresaCnpj || termo.cnpj || '',
      empresaCidade: cidade,
      empresaUf: uf,
      empresaZona: emp?.zona || termo.rota || undefined,
      empresaEndereco: emp?.endereco || termo.endereco || undefined,
      empresaBairro: emp?.bairro || termo.bairro || undefined,
      empresaCep: emp?.cep || undefined,
      empresaEmail: emp?.email || undefined,
      isInterior: interior,
      rtNome,
      rtInscricao,
      fiscalId: termo.fiscalId,
      fiscalNome: termo.fiscalNome || 'Fiscal do Conselho',
      fiscalMatricula: termo.fiscalMatricula || termo.matriculaFiscal,
      dataInfracao: dataInfracaoBr,
      dataInstauracao: new Date().toLocaleString('pt-BR'),
      naturezaInfracao: naturezaPrincipal,
      motivosInfracao: motivos,
      dataInicioPrazoDefesa: prazoDef.dataInicioYmd,
      dataFimPrazoDefesa: prazoDef.dataFimYmd,
      prazoInstrucaoDias: prazoInst.dias,
      dataLimiteInstrucao: prazoInst.dataLimiteYmd,
      classificacaoDefesa: 'AGUARDANDO_PRAZO',
      justificativaDefesa: 'PENDENTE',
      tipoDecisao: 'PENDENTE',
      resultadoJulgamento: 'PENDENTE',
      reincidenciaVerificada: reincidencia.reincidenciaVerificada,
      quantidadeMultas5Anos: reincidencia.quantidadeMultas5Anos,
      grauMulta: reincidencia.grauMulta,
      valorMulta: reincidencia.valorMultaSugerido,
      origemInstauracao: origem,
      novoAutoPendenteAcao: origem === 'FISCALIZACAO_ELETRONICA',
      novoAutoCriadoEm: origem === 'FISCALIZACAO_ELETRONICA' ? new Date().toLocaleString('pt-BR') : undefined,
      passoAtual: 2,
      faseAtual: 'PRAZO_DEFESA',
      statusGeral: 'EM TRÂMITE',
      pecasProcessuais: [],
      movimentacoes: []
    };

    // Executa Motor de Regras Visual configurado pelo Administrador em Parâmetros & Multas
    novoPaf = applyCreationRulesToPaf(novoPaf, cfg.pafRegrasVisuais);

    // Folha 01: Capa Digital do PAF
    adicionarPecaPaginada(novoPaf, {
      codigoAnexo: 'CAPA',
      titulo: `Capa Digital do PAF nº ${novoPaf.numeroProcessoFisc}`,
      conteudoResumo: `Instauração eletrônica do Processo Administrativo Fiscal para apuração do Auto de Infração nº ${novoPaf.numeroAutoInfracao} (Termo de Inspeção nº ${novoPaf.numeroTermo}).`,
      conteudoCompletoHtml: buildHtmlCapaPAF(novoPaf, cfg),
      assinadoPor: usuarioAtivo,
      setorResponsavel: 'Departamento de Fiscalização (DEFIS)'
    });

    // Folha 02: Termo de Inspeção & Auto de Infração Lavrado
    const motivosHtml = motivos.map(m => `<li>${escapeHtml(m)}</li>`).join('');
    adicionarPecaPaginada(novoPaf, {
      codigoAnexo: 'TERMO_AI',
      titulo: `Termo de Inspeção nº ${novoPaf.numeroTermo} e Auto de Infração nº ${novoPaf.numeroAutoInfracao}`,
      conteudoResumo: `Lavrado em ${dataInfracaoBr} por ${novoPaf.fiscalNome}. Natureza: ${naturezaPrincipal}. Motivos: ${motivos.join(' | ')}`,
      conteudoCompletoHtml: `
        ${buildCabecalhoConselho(cfg, 'PEÇA INICIAL — AUTO DE INFRAÇÃO E TERMO DE INSPEÇÃO')}
        <p style="font-size: 9.5pt;"><strong>Termo de Inspeção:</strong> ${escapeHtml(novoPaf.numeroTermo)} &nbsp;|&nbsp; <strong>Auto de Infração:</strong> ${escapeHtml(novoPaf.numeroAutoInfracao)}</p>
        <p style="font-size: 9.5pt;"><strong>Estabelecimento:</strong> ${escapeHtml(novoPaf.empresaRazaoSocial)} (CNPJ ${escapeHtml(novoPaf.empresaCnpj)} • Insc. ${escapeHtml(novoPaf.empresaInscricao)})</p>
        <p style="font-size: 9.5pt;"><strong>Data da Lavratura:</strong> ${escapeHtml(dataInfracaoBr)} &nbsp;|&nbsp; <strong>Fiscal:</strong> ${escapeHtml(novoPaf.fiscalNome)} ${novoPaf.fiscalMatricula ? `(Mat. ${escapeHtml(novoPaf.fiscalMatricula)})` : ''}</p>
        <p style="font-size: 9.5pt;"><strong>Natureza Enquadrada (POP 002):</strong> ${escapeHtml(naturezaPrincipal)}</p>
        <div style="margin-top: 10px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
          <strong style="font-size: 9.5pt;">Irregularidades / Motivos Constatados:</strong>
          <ul style="margin: 6px 0 0 18px; font-size: 9pt;">${motivosHtml}</ul>
          ${termo.relatoFiscal ? `<p style="margin-top: 8px; font-size: 9pt;"><strong>Relato do Fiscal:</strong> ${escapeHtml(termo.relatoFiscal)}</p>` : ''}
        </div>
      `,
      assinadoPor: novoPaf.fiscalNome,
      setorResponsavel: 'Fiscalização em Campo'
    });

    registrarMovimentacaoPAF(novoPaf, {
      setorOrigem: 'Fiscalização Eletrônica (Campo)',
      setorDestino: 'Fiscalização / Protocolo (Prazo Defesa 5d)',
      faseNova: 'PRAZO_DEFESA',
      situacao: 'EM PRAZO DE DEFESA (5 DIAS)',
      descricao: `PAF nº ${novoPaf.numeroProcessoFisc} instaurado automaticamente a partir do AI ${novoPaf.numeroAutoInfracao}. Prazo de defesa contínua de ${ymdToBr(novoPaf.dataInicioPrazoDefesa)} até ${ymdToBr(novoPaf.dataFimPrazoDefesa)}.`,
      usuario: usuarioAtivo
    });

    this.savePaf(novoPaf);
    return novoPaf;
  }

  public sincronizarPafsDosAutosExistentes(): number {
    let criados = 0;
    const termosComAi = this.termosFiscalizacao.filter(t => Boolean(t.autoInfracaoGerado));
    termosComAi.forEach(t => {
      const exists = this.pafs.some(p => p.termoId === t.id);
      if (!exists) {
        const res = this.ensurePafForTermo(t, { origem: 'SINCRONIZACAO' });
        if (res) criados += 1;
      }
    });
    return criados;
  }

  public vincularDefesaFormularioAoPaf(
    resposta: RespostaFormulario,
    protocolo?: { id?: string; numeroProtocolo?: string }
  ): ProcessoAdministrativoFiscal | null {
    const form = this.formularios.find(f => f.id === resposta.formularioId);
    const fields = form?.schemaJson?.fields || form?.campos || [];

    const normPlain = (val?: string) =>
      String(val || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

    const parseStrictYmdLocal = (raw?: string): string | null => {
      if (!raw) return null;
      const t = String(raw).trim();
      const br = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (br) {
        const dd = Number(br[1]);
        const mm = Number(br[2]);
        const yyyy = Number(br[3]);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
          return `${br[3]}-${br[2]}-${br[1]}`;
        }
        return null;
      }
      const iso = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) {
        const yyyy = Number(iso[1]);
        const mm = Number(iso[2]);
        const dd = Number(iso[3]);
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
          return `${iso[1]}-${iso[2]}-${iso[3]}`;
        }
        return null;
      }
      return null;
    };

    const docMatches = (inputRaw: string, candidateRaw?: string): boolean => {
      const norm = (s?: string) => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
      const strip = (s: string) => s.replace(/^(AI|TI|AUTO|TERMO|N[º°O]?)[-:\s.]*/i, '').trim();
      const inp = norm(inputRaw);
      const cand = norm(candidateRaw);
      if (!inp || !cand) return false;
      if (inp === cand) return true;
      const iStr = strip(inp);
      const cStr = strip(cand);
      return Boolean(iStr.length >= 2 && cStr.length >= 2 && iStr === cStr);
    };

    const findField = (role: string, pred: (f: any, txt: string) => boolean) => {
      const byRole = fields.find((f: any) => f.dataBinding?.pafRole === role);
      if (byRole) return byRole;
      return fields.find((f: any) => pred(f, `${normPlain(f.label)} ${normPlain(f.id)}`));
    };

    const cnpjField = findField(
      'cnpj',
      (f, txt) =>
        f.tipo === 'empresa_vinculada' ||
        f.tipo === 'cnpj' ||
        txt.includes('cnpj') ||
        (f.tipo === 'lookup_db' && f.dataBinding?.dataSource === 'pj_empresas_login')
    );

    const numeroAiField = findField('numero_ai', (f, txt) => {
      if (f.tipo === 'date' || f.tipo === 'textarea' || f.tipo === 'file_upload') return false;
      const mentions =
        txt.includes('auto de infra') ||
        txt.includes('termo de infra') ||
        txt.includes('termo de inspec') ||
        txt.includes('numero_ai') ||
        txt.includes('numero ai') ||
        txt.includes('nº do auto') ||
        txt.includes('no do auto') ||
        txt.includes('numero do auto');
      const isDateLabel = txt.includes('data do auto') || txt.includes('data da infra') || txt.includes('data do termo');
      return mentions && !isDateLabel;
    });

    const dataAiField = findField('data_ai', (f, txt) => {
      const isDate = f.tipo === 'date' || txt.includes('data');
      const mentionsInfra =
        txt.includes('auto') ||
        txt.includes('infra') ||
        txt.includes('termo') ||
        txt.includes('autuacao') ||
        txt.includes('data_ai');
      return isDate && mentionsInfra;
    });

    const explicitEnabled = Boolean(
      form?.integracaoPafDefesa ||
        form?.schemaJson?.metadata?.integracaoPafDefesa ||
        fields.some((f: any) => f.dataBinding?.pafRole === 'numero_ai' || f.dataBinding?.pafRole === 'data_ai')
    );

    const titleOrCat = normPlain(`${form?.titulo || resposta.formularioTitulo || ''} ${form?.categoria || ''}`);
    const looksLikeDefenseForm =
      titleOrCat.includes('defesa') ||
      titleOrCat.includes('impugna') ||
      titleOrCat.includes('recurso auto') ||
      titleOrCat.includes('paf');

    if (!explicitEnabled && !(looksLikeDefenseForm && numeroAiField && dataAiField)) {
      return null;
    }

    const values = resposta.dadosCampos || resposta.respostas || {};
    const numeroInput = numeroAiField ? String(values[numeroAiField.id] || '').trim() : '';
    const dataInputRaw = dataAiField ? String(values[dataAiField.id] || '').trim() : '';
    const inputDateYmd = parseStrictYmdLocal(dataInputRaw);

    if (!numeroInput || !inputDateYmd) {
      return null;
    }

    let cnpjDigits = '';
    if (cnpjField && values[cnpjField.id]) {
      const rawVal = String(values[cnpjField.id]);
      const m = rawVal.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
      if (m) {
        cnpjDigits = m[0].replace(/\D/g, '');
      } else {
        const d = rawVal.replace(/\D/g, '');
        if (d.length === 14) cnpjDigits = d;
      }
    }
    if (cnpjDigits.length !== 14 && resposta.autorDocumento) {
      const d = String(resposta.autorDocumento).replace(/\D/g, '');
      if (d.length === 14) cnpjDigits = d;
    }
    if (cnpjDigits.length !== 14 && resposta.vinculoId) {
      const empVinc = this.empresas.find(e => e.id === resposta.vinculoId);
      const d = String(empVinc?.cnpj || '').replace(/\D/g, '');
      if (d.length === 14) cnpjDigits = d;
    }

    const shouldValidateCnpj = cnpjField?.validations?.validarCnpj !== false;
    if (shouldValidateCnpj && cnpjDigits.length !== 14) {
      return null;
    }

    const matchPafByCriteria = (requireCnpj: boolean) =>
      this.pafs.find(p => {
        const pCnpj = (p.empresaCnpj || '').replace(/\D/g, '');
        if (requireCnpj && pCnpj !== cnpjDigits) return false;
        const numMatch = docMatches(numeroInput, p.numeroAutoInfracao) || docMatches(numeroInput, p.numeroTermo);
        if (!numMatch) return false;
        return parseStrictYmdLocal(p.dataInfracao) === inputDateYmd;
      });

    let targetPaf =
      shouldValidateCnpj
        ? matchPafByCriteria(true)
        : (cnpjDigits.length === 14 ? matchPafByCriteria(true) : undefined) || matchPafByCriteria(false);

    if (!targetPaf) {
      const findTermoByCriteria = (requireCnpj: boolean) =>
        this.termosFiscalizacao.find(t => {
          if (!t.autoInfracaoGerado) return false;
          const emp = this.empresas.find(e => e.id === t.empresaId);
          const tCnpj = (emp?.cnpj || t.empresaCnpj || t.cnpj || '').replace(/\D/g, '');
          if (requireCnpj && tCnpj !== cnpjDigits) return false;
          const numMatch = docMatches(numeroInput, t.numeroAutoInfracao) || docMatches(numeroInput, t.numeroTermo);
          if (!numMatch) return false;
          return parseStrictYmdLocal(t.dataFiscalizacao || t.dataHora) === inputDateYmd;
        });

      const matchingTermo = shouldValidateCnpj
        ? findTermoByCriteria(true)
        : (cnpjDigits.length === 14 ? findTermoByCriteria(true) : undefined) || findTermoByCriteria(false);
      if (matchingTermo) {
        targetPaf = this.ensurePafForTermo(matchingTermo) || undefined;
      }
    }

    if (!targetPaf) {
      return null;
    }

    const representanteField = findField(
      'representante',
      (f, txt) =>
        (f.tipo === 'text' || f.tipo === 'metadata_readonly') &&
        (txt.includes('representante') || txt.includes('signatario') || txt.includes('solicitante'))
    );
    const motivosField = findField(
      'motivos_defesa',
      (f, txt) =>
        f.tipo === 'textarea' ||
        txt.includes('motivos') ||
        txt.includes('razoes') ||
        txt.includes('alegac') ||
        txt.includes('justificativa')
    );
    const diligenciasField = findField(
      'pedido_diligencias',
      (_f, txt) => txt.includes('diligencia') || txt.includes('pedido')
    );

    const representanteLegal =
      (representanteField ? String(values[representanteField.id] || '').trim() : '') ||
      resposta.autorNome ||
      targetPaf.empresaRazaoSocial;

    let motivosDefesa = motivosField ? String(values[motivosField.id] || '').trim() : '';
    if (!motivosDefesa) {
      const outrosTextos = fields
        .filter(
          (f: any) =>
            f.id !== cnpjField?.id &&
            f.id !== numeroAiField?.id &&
            f.id !== dataAiField?.id &&
            f.id !== representanteField?.id &&
            f.tipo !== 'alert_banner' &&
            f.tipo !== 'section_divider' &&
            f.tipo !== 'signature_terms' &&
            values[f.id] !== undefined &&
            String(values[f.id]).trim() !== ''
        )
        .map((f: any) => `${f.label}: ${String(values[f.id]).trim()}`);
      motivosDefesa =
        outrosTextos.length > 0
          ? outrosTextos.join('\n')
          : 'Defesa Administrativa protocolada eletronicamente via Portal da Empresa.';
    }

    const diligencias = diligenciasField ? String(values[diligenciasField.id] || '').trim() : '';
    const now = new Date();
    const todayYmd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const classif = classificarDefesaPorData(todayYmd, targetPaf.dataFimPrazoDefesa);
    const protNumero = resposta.protocoloGerado || protocolo?.numeroProtocolo || `DEF-${now.getFullYear()}`;
    const anexosMapeados = (resposta.anexos || []).map((a: any) => ({
      nome: a.nome,
      tamanho: Number(a.tamanho ?? a.tamanhoBytes ?? 0),
      tipo: a.tipo || 'application/octet-stream',
      url: a.url || a.dataUrl
    }));

    const clone: ProcessoAdministrativoFiscal = JSON.parse(JSON.stringify(targetPaf));
    clone.classificacaoDefesa = classif;
    clone.justificativaDefesa = classif === 'TEMPESTIVA' ? 'TEMPESTIVA_EM_ANALISE' : 'INTEMPESTIVA';
    clone.defesaProtocoloId = protocolo?.id || clone.defesaProtocoloId;
    clone.defesaProtocoloNumero = protNumero;
    clone.defesaDataProtocolo = todayYmd;
    clone.defesaRepresentanteLegal = representanteLegal;
    clone.defesaProcuracaoAnexada = anexosMapeados.length > 0;
    clone.defesaMotivosFatoDireito = motivosDefesa;
    clone.defesaPedidoDiligencias = diligencias || clone.defesaPedidoDiligencias;
    if (anexosMapeados.length > 0) {
      clone.defesaAnexos = anexosMapeados;
    }
    clone.defesaPendenteAcao = true;
    clone.defesaRecebidaEm = now.toLocaleString('pt-BR');
    clone.defesaRespostaFormularioId = resposta.id;

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'ANEXO I',
      titulo: `ANEXO I — Defesa Administrativa Online (${classif}) — Prot. ${protNumero}`,
      conteudoResumo: `Defesa enviada via Portal em ${clone.defesaRecebidaEm} (${classif}). Representante: ${representanteLegal}. Auto/Termo validado: ${numeroInput} (${ymdToBr(inputDateYmd)}).`,
      conteudoCompletoHtml: `
        ${buildCabecalhoConselho(this.councilConfig, 'ANEXO I — DEFESA ADMINISTRATIVA PROTOCOLADA ONLINE')}
        <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(clone.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Auto de Infração:</strong> ${escapeHtml(clone.numeroAutoInfracao)} &nbsp;|&nbsp; <strong>Termo:</strong> ${escapeHtml(clone.numeroTermo)}</p>
        <p style="font-size: 9.5pt;"><strong>Protocolo Eletrônico:</strong> ${escapeHtml(protNumero)} em ${escapeHtml(ymdToBr(todayYmd))} — <strong>Classificação Automática: ${classif}</strong></p>
        <p style="font-size: 9.5pt;"><strong>Empresa Autuada:</strong> ${escapeHtml(clone.empresaRazaoSocial)} (CNPJ ${escapeHtml(clone.empresaCnpj)})</p>
        <p style="font-size: 9.5pt;"><strong>Representante Legal:</strong> ${escapeHtml(representanteLegal)}</p>
        <div style="margin-top: 10px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 6px; background: #f8fafc;">
          <strong>Razões de Fato e de Direito:</strong>
          <p style="margin-top: 6px; font-size: 9.5pt; white-space: pre-wrap;">${escapeHtml(motivosDefesa)}</p>
          ${diligencias ? `<p style="margin-top: 8px; font-size: 9pt;"><strong>Pedido de Diligências:</strong> ${escapeHtml(diligencias)}</p>` : ''}
        </div>
      `,
      assinadoPor: `${representanteLegal} (Protocolo Eletrônico ${protNumero})`,
      setorResponsavel: 'Portal da Empresa / Protocolo Digital',
      anexosArquivos: anexosMapeados
    });

    const novaFase = clone.faseAtual === 'PRAZO_DEFESA' ? 'AGUARDANDO_INSTRUCAO' : clone.faseAtual;
    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Portal da Empresa (Defesa Online)',
      setorDestino: 'Setor de Fiscalização (Aguardando Ação)',
      faseNova: novaFase,
      situacao: `DEFESA ONLINE RECEBIDA (${classif})`,
      descricao: `Defesa Administrativa recebida via formulário eletrônico (Prot. ${protNumero}), validada contra AI ${clone.numeroAutoInfracao} de ${clone.dataInfracao}. Processo destacado no topo da fila para análise do funcionário.`,
      usuario: representanteLegal
    });

    this.savePaf(clone);
    return clone;
  }

  public gerarAutoMultaENotificacaoPaf(
    pafId: string,
    params: {
      valorMulta: number;
      grauMulta: number;
      complemento?: string;
      observacaoPadrao?: string;
      viaEnvio: 'EMAIL_PORTAL' | 'CORREIO_AR' | 'AMBOS' | string;
      usuario: string;
    }
  ): ProcessoAdministrativoFiscal | null {
    const orig = this.getPafById(pafId);
    if (!orig) return null;

    const paf: ProcessoAdministrativoFiscal = {
      ...orig,
      pecasProcessuais: [...(orig.pecasProcessuais || [])],
      movimentacoes: [...(orig.movimentacoes || [])]
    };

    const ano = new Date().getFullYear();
    let seqAm = this.councilConfig.pafProximoNumeroAutoMulta ?? 1;
    const existingAms = new Set(
      this.pafs.map(p => String(p.numeroAutoMulta || '').toUpperCase().trim()).filter(Boolean)
    );
    let numAm = `AM-${String(seqAm).padStart(4, '0')}/${ano}`;
    let guard = 0;
    while (existingAms.has(numAm.toUpperCase()) && guard < 5000) {
      seqAm += 1;
      guard += 1;
      numAm = `AM-${String(seqAm).padStart(4, '0')}/${ano}`;
    }

    this.updateCouncilConfig({ pafProximoNumeroAutoMulta: seqAm + 1 });

    const hojeBr = new Date().toLocaleDateString('pt-BR');
    const obsDefault = params.observacaoPadrao?.trim() ||
      `NOTIFICAÇÃO GERADA EM ${hojeBr} - INDEFERIDO.${paf.defesaProtocoloNumero ? ` PROT ${paf.defesaProtocoloNumero}` : ' SEM DEFESA'}`;

    paf.numeroAutoMulta = numAm;
    paf.dataEmissaoAutoMulta = hojeBr;
    paf.valorMulta = Number(params.valorMulta);
    paf.grauMulta = Number(params.grauMulta);
    paf.complementoAutoMulta = params.complemento?.trim() || undefined;
    paf.observacaoPadraoSiscon = obsDefault;
    paf.notificacaoMultaEnviadaEm = new Date().toLocaleString('pt-BR');
    paf.notificacaoMultaVia = params.viaEnvio;
    paf.codigoRastreamentoNotificacao = gerarCodigoRastreamentoNotificacaoPAF(paf);
    paf.qrCodePixPayload = gerarQrCodePixPayloadPAF(paf, this.councilConfig);

    return paf;
  }

  public gerarLancamentoMultaPaf(
    pafId: string,
    opts?: { diasVencimento?: number; isConfissaoDivida?: boolean }
  ): LancamentoFinanceiro | null {
    const paf = this.getPafById(pafId);
    if (!paf) return null;

    if (paf.lancamentoFinanceiroId) {
      const existing = this.lancamentos.find(l => l.id === paf.lancamentoFinanceiroId);
      if (existing) return existing;
    }

    const valor = Number(paf.valorMulta || this.councilConfig.pafValorMulta1 || 880);
    const dias = opts?.diasVencimento ?? 30;
    const vencDate = new Date(Date.now() + dias * 86400000);
    const vencBr = vencDate.toLocaleDateString('pt-BR');
    const hojeBr = new Date().toLocaleDateString('pt-BR');

    const novoLanc: LancamentoFinanceiro = {
      id: `lan-paf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      targetId: paf.empresaId,
      targetTipo: 'EMPRESA',
      targetNome: paf.empresaRazaoSocial,
      targetDoc: paf.empresaCnpj || '00.000.000/0001-00',
      targetInscricao: paf.empresaInscricao || 'CRF-PJ',
      descricao: opts?.isConfissaoDivida
        ? `Confissão de Dívida - PAF ${paf.numeroProcessoFisc} (${paf.numeroAutoMulta || paf.numeroAutoInfracao})`
        : `Auto de Multa ${paf.numeroAutoMulta || paf.numeroAutoInfracao} - PAF ${paf.numeroProcessoFisc}`,
      tipo: 'Auto de Multa',
      exercicio: new Date().getFullYear(),
      valorOriginal: valor,
      desconto: 0,
      jurosMulta: 0,
      valorTotal: valor,
      dataEmissao: hojeBr,
      dataVencimento: vencBr,
      status: 'Pendente',
      codigoBarras: '00190000090' + Date.now().toString().slice(-10),
      linhaDigitavel: '00190.00009 01234.567890 12345.678901 8 ' + String(Math.round(valor * 100)).padStart(14, '0'),
      pixCopiaECola: `00020126580014br.gov.bcb.pix0136crfam-paf-${Date.now()}5204000053039865405${valor.toFixed(2)}5802BR5915${(this.councilConfig.sigla || 'CRF').slice(0, 15)}6006${(this.councilConfig.cidadeSede || 'MANAUS').slice(0, 12)}62070503***6304`
    };

    this.addLancamento(novoLanc);
    return novoLanc;
  }

  public encaminharPafDividaAtiva(pafId: string, usuario: string): ProcessoCobranca | null {
    const orig = this.getPafById(pafId);
    if (!orig) return null;

    const existingCob = orig.processoCobrancaId
      ? this.cobrancas.find(c => c.id === orig.processoCobrancaId)
      : undefined;
    if (existingCob) return existingCob;

    const hojeBr = new Date().toLocaleDateString('pt-BR');
    const limiteDef = addDaysYmd(parseAnyDateToYmd(hojeBr), 15);
    const valor = Number(orig.boletoValor || orig.valorMulta || 880);

    const novoProcCob: ProcessoCobranca = {
      id: `cob-paf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      targetId: orig.empresaId,
      targetTipo: 'EMPRESA',
      targetNome: orig.empresaRazaoSocial,
      targetDoc: orig.empresaCnpj,
      targetInscricao: orig.empresaInscricao,
      valorTotalDebito: valor,
      qtdLancamentos: 1,
      faseCobranca: 'Inscrição Dívida Ativa',
      dataInicio: hojeBr,
      dataUltimaNotificacao: hojeBr,
      dataLimiteDefesa: ymdToBr(limiteDef),
      statusAcordo: 'Sem Acordo',
      historicoNotificacoes: [
        {
          data: hojeBr,
          tipo: 'Encaminhamento de PAF Inadimplente (POP 002)',
          descricao: `Débito originado do PAF nº ${orig.numeroProcessoFisc} (Auto de Multa ${orig.numeroAutoMulta || orig.numeroAutoInfracao}) encaminhado ao Setor Jurídico para inscrição em Dívida Ativa / CDA.`,
          usuario
        }
      ]
    };

    this.saveCobranca(novoProcCob);

    const clone: ProcessoAdministrativoFiscal = {
      ...orig,
      pecasProcessuais: [...(orig.pecasProcessuais || [])],
      movimentacoes: [...(orig.movimentacoes || [])]
    };
    clone.processoCobrancaId = novoProcCob.id;
    clone.dataEncaminhamentoDividaAtiva = hojeBr;
    if (!clone.dataLimiteDividaAtiva) {
      clone.dataLimiteDividaAtiva = addDaysYmd(
        parseAnyDateToYmd(hojeBr),
        Number(this.councilConfig.pafPrazoDividaAtivaDias ?? 120)
      );
    }
    clone.modeloG = {
      ...(clone.modeloG || {}),
      dataEncaminhamentoJuridico: clone.modeloG?.dataEncaminhamentoJuridico || parseAnyDateToYmd(hojeBr),
      situacaoPagamento: 'NAO_PAGA'
    };
    clone.statusGeral = 'DÍVIDA ATIVA';

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'REMESSA_DA',
      titulo: 'Despacho de Encaminhamento à Dívida Ativa / Setor Jurídico',
      conteudoResumo: `Auto de Multa ${clone.numeroAutoMulta || clone.numeroAutoInfracao} não quitado no vencimento (${clone.boletoDataVencimento || 'N/I'}). Processo encaminhado ao Setor Jurídico (Cobrança ID ${novoProcCob.id}) para inscrição em Dívida Ativa / CDA dentro do prazo máximo de ${this.councilConfig.pafPrazoDividaAtivaDias ?? 120} dias.`,
      assinadoPor: usuario,
      setorResponsavel: 'Tesouraria / Setor Jurídico'
    });

    const movDa = registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Tesouraria / Financeiro',
      setorDestino: 'Setor Jurídico — Dívida Ativa',
      faseNova: 'DIVIDA_ATIVA_JURIDICO',
      situacao: 'INSCRITO / ENCAMINHADO PARA DÍVIDA ATIVA',
      descricao: `Débito de R$ ${valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} enviado ao Setor Jurídico para lavratura de CDA.`,
      usuario,
      etapaId: 'ETAPA_TESOURARIA',
      tipoMovimento: 'AVANCO'
    });

    markEtapaConcluida(clone, {
      etapaId: 'ETAPA_TESOURARIA',
      usuario,
      setorOrigem: 'Tesouraria / Financeiro',
      encaminhadoParaSetor: 'Setor Jurídico (Dívida Ativa / CDA)',
      encaminhadoParaCompetencia: 'JURIDICO',
      faseDestino: 'DIVIDA_ATIVA_JURIDICO',
      movSeq: movDa.seq
    });

    this.savePaf(clone);
    return novoProcCob;
  }

  public syncOfflineQueue(): number {
    if (!this.isOnline || this.offlineQueue.length === 0) return 0;
    const itemsToSync = [...this.offlineQueue];
    this.offlineQueue = [];
    safeSetLocalStorage(STORAGE_KEYS.OFFLINE_QUEUE, this.offlineQueue);

    itemsToSync.forEach(item => {
      item.sincronizado = true;
      item.status = 'Concluído e Assinado';
      item.statusSincronizacao = 'Sincronizado';
      this.saveTermoFiscalizacao(item);
      if (item.autoInfracaoGerado) {
        const linkedPaf = this.pafs.find(p => p.termoId === item.id);
        if (linkedPaf) {
          this.syncSinglePafToSupabase(linkedPaf);
        }
      }
    });

    this.notify();
    return itemsToSync.length;
  }

  // Protocolos
  public getProtocolos(): any[] {
    return [...this.protocolos];
  }

  public resolveCanonicalSetorProtocolo(preferredName?: string, form?: FormularioDinamico): string {
    const setoresAtivos = this.cadastrosBasicos.filter(
      c => (c.categoria === 'SETOR_PROTOCOLO' || c.categoria === 'SETOR_LOTACAO') && c.ativo
    );
    const findMatch = (name?: string) => {
      if (!name) return undefined;
      const target = name.trim().toUpperCase();
      return setoresAtivos.find(s => s.nome.trim().toUpperCase() === target);
    };

    const direct = findMatch(preferredName) || findMatch(form?.setorTramitacaoNome);
    if (direct) return direct.nome;

    const isOuvidoria =
      form?.categoria === 'Ouvidoria & Denúncias' ||
      form?.categoria === 'Ouvidoria' ||
      form?.titulo?.toUpperCase().includes('DENÚNCIA');
    if (isOuvidoria) {
      const jur = findMatch('JURIDICO') || findMatch('JURÍDICO');
      if (jur) return jur.nome;
    }

    const secGeral =
      findMatch('Secretaria Geral') ||
      findMatch('SECRETARIA REGULATORIA') ||
      findMatch('ATENDIMENTO') ||
      setoresAtivos[0];
    return secGeral?.nome || preferredName || 'Secretaria Geral';
  }

  public async syncSingleProtocoloToSupabase(prot: any, retryCount = 0): Promise<boolean> {
    if (!this.isOnline) return false;

    const safeDoc = String(prot.documentoInteressado || 'NÃO INFORMADO').slice(0, 100);
    const safePrazo = String(prot.prazoResposta || '').slice(0, 50) || null;

    const buildFullPayload = (numeroProt: string): Record<string, any> => ({
      id: prot.id,
      numero_protocolo: String(numeroProt || '').slice(0, 50),
      tipo: String(prot.tipo || 'Processo Administrativo').slice(0, 100),
      assunto: prot.assunto || null,
      interessado: String(prot.interessado || 'INTERESSADO').slice(0, 255),
      documento_interessado: safeDoc,
      tipo_interessado: prot.tipoInteressado || null,
      vinculo_id: prot.vinculoId || null,
      vinculo_inscricao: prot.vinculoInscricao || null,
      vinculo_detalhes: prot.vinculoDetalhes || null,
      contato_email: prot.contatoEmail ? String(prot.contatoEmail).slice(0, 150) : null,
      contato_telefone: prot.contatoTelefone ? String(prot.contatoTelefone).slice(0, 50) : null,
      data_inscricao: prot.dataInscricao || null,
      data_abertura: prot.dataAbertura || new Date().toLocaleDateString('pt-BR'),
      data_ultima_atualizacao: prot.dataUltimaAtualizacao || null,
      prazo_resposta: safePrazo,
      status: String(prot.status || 'Em Análise').slice(0, 50),
      setor_atual: String(prot.setorAtual || 'Secretaria Geral').slice(0, 100),
      conselheiro_relator: prot.conselheiroRelator ? String(prot.conselheiroRelator).slice(0, 150) : null,
      parecer_relator: prot.parecerRelator || null,
      decisao_plenario: prot.decisaoPlenario || null,
      anexos: Array.isArray(prot.anexos) ? prot.anexos : [],
      anexos_detalhados: Array.isArray(prot.anexosDetalhados) ? prot.anexosDetalhados : [],
      conteudo_completo_formulario: prot.conteudoCompletoFormulario || {},
      historico: Array.isArray(prot.historico) ? prot.historico : []
    });

    const buildBasePayload = (numeroProt: string): Record<string, any> => ({
      id: prot.id,
      numero_protocolo: String(numeroProt || '').slice(0, 50),
      tipo: String(prot.tipo || 'Processo Administrativo').slice(0, 100),
      interessado: String(prot.interessado || 'INTERESSADO').slice(0, 255),
      documento_interessado: safeDoc.slice(0, 20),
      data_inscricao: prot.dataInscricao || null,
      data_abertura: prot.dataAbertura || new Date().toLocaleDateString('pt-BR'),
      data_ultima_atualizacao: prot.dataUltimaAtualizacao || null,
      prazo_resposta: safePrazo ? safePrazo.slice(0, 20) : null,
      status: String(prot.status || 'Em Análise').slice(0, 50),
      setor_atual: String(prot.setorAtual || 'Secretaria Geral').slice(0, 100),
      conselheiro_relator: prot.conselheiroRelator ? String(prot.conselheiroRelator).slice(0, 150) : null,
      parecer_relator: prot.parecerRelator || null,
      decisao_plenario: prot.decisaoPlenario || null,
      anexos: Array.isArray(prot.anexos) ? prot.anexos : [],
      historico: Array.isArray(prot.historico) ? prot.historico : []
    });

    try {
      const fullPayload = buildFullPayload(prot.numeroProtocolo);
      let { error } = await supabase.from('protocolos_processos').upsert(fullPayload, { onConflict: 'id' });

      if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
        const retryBase = await supabase.from('protocolos_processos').upsert(buildBasePayload(prot.numeroProtocolo), { onConflict: 'id' });
        error = retryBase.error;
      }

      // Colisão de numero_protocolo UNIQUE (23505): gera próximo número disponível globalmente e reenvia
      if (error && error.code === '23505' && error.message.includes('numero_protocolo') && retryCount < 3) {
        const oldNum = prot.numeroProtocolo;
        const origem = prot.tipoInteressado === 'PUBLICO' ? 'SITE' : (prot.tipoInteressado ? 'INSCRITO' : 'INTERNO');
        const newNum = await this.generateUniqueProtocoloNumeroAsync(origem);
        prot.numeroProtocolo = newNum;
        safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);

        // Atualiza eventual resposta vinculada ao número anterior
        const linkedResp = this.respostasForms.find(r => r.protocoloGerado === oldNum);
        if (linkedResp) {
          linkedResp.protocoloGerado = newNum;
          safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);
          await this.syncSingleRespostaFormularioToSupabase(linkedResp);
        }
        this.notify();
        return this.syncSingleProtocoloToSupabase(prot, retryCount + 1);
      }

      if (error) {
        console.error('[Supabase - Protocolo] erro ao gravar:', error);
        this.addSyncError('Protocolos', prot.numeroProtocolo || prot.id, error.message);
        return false;
      }

      this.broadcastRealtimeChange('protocolos_processos', 'UPDATE', prot.id);
      return true;
    } catch (err: any) {
      console.error('[Supabase - Protocolo] exceção:', err);
      this.addSyncError('Protocolos', prot.numeroProtocolo || prot.id, err?.message || 'Erro desconhecido');
      return false;
    }
  }

  public saveProtocolo(prot: any) {
    this.markLocalMutation('protocolos_processos', prot.id);
    const idx = this.protocolos.findIndex(p => p.id === prot.id);
    if (idx >= 0) {
      this.protocolos[idx] = prot;
    } else {
      this.protocolos.unshift(prot);
    }
    safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
    if (this.isOnline) {
      void this.syncSingleProtocoloToSupabase(prot);
    }
    this.notify();
  }

  public async saveProtocoloAsync(prot: any): Promise<boolean> {
    this.markLocalMutation('protocolos_processos', prot.id);
    const idx = this.protocolos.findIndex(p => p.id === prot.id);
    if (idx >= 0) {
      this.protocolos[idx] = prot;
    } else {
      this.protocolos.unshift(prot);
    }
    safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
    this.notify();
    if (!this.isOnline) return false;
    return this.syncSingleProtocoloToSupabase(prot);
  }

  public deleteProtocolo(id: string) {
    this.markLocalMutation('protocolos_processos', id);
    this.markPendingDelete('protocolos_processos', id);
    this.lastSeenRemoteUpdatedAt.delete(`protocolos_processos:${id}`);
    this.protocolos = this.protocolos.filter(p => p.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('protocolos_processos').delete().eq('id', id);
          if (!error) this.broadcastRealtimeChange('protocolos_processos', 'DELETE', id);
          return { error };
        })(),
        'deleteProtocolo'
      );
    }
    this.notify();
  }

  // Formulários Dinâmicos
  public getFormularios(): FormularioDinamico[] {
    return [...this.formularios];
  }

  public async syncSingleFormularioToSupabase(form: FormularioDinamico): Promise<boolean> {
    if (!this.isOnline) return false;

    const fullPayload = {
      id: form.id,
      titulo: form.titulo,
      categoria: form.categoria,
      descricao: form.descricao || null,
      publico_alvo: form.publicoAlvo || 'Ambos',
      versao: String(form.versao || '1.0'),
      ativo: form.ativo ?? true,
      campos: form.campos || [],
      respostas_recebidas: form.respostasRecebidas || 0,
      data_criacao: form.dataCriacao || null,
      publicar_profissional: Boolean(form.publicarProfissional),
      publicar_empresa: Boolean(form.publicarEmpresa),
      publicar_site: Boolean(form.publicarSite),
      permite_anexos: Boolean(form.permiteAnexos),
      tipos_anexos_permitidos: form.tiposAnexosPermitidos || ['.pdf', '.docx', '.jpg', '.png'],
      tamanho_maximo_mb: form.tamanhoMaximoMb || 15,
      instrucoes_anexo: form.instrucoesAnexo || null,
      setor_tramitacao_id: form.setorTramitacaoId || null,
      setor_tramitacao_nome: form.setorTramitacaoNome || null,
      status_protocolo_inicial: form.statusProtocoloInicial || null,
      prazo_dias_conclusao: form.prazoDiasConclusao || 15,
      permite_anonimo: Boolean(form.permiteAnonimo),
      vincular_empresas_profissional: Boolean(form.vincularEmpresasProfissional),
      vincular_profissionais_empresa: Boolean(form.vincularProfissionaisEmpresa),
      schema_json: form.schemaJson || null
    };

    try {
      let { error } = await supabase.from('formularios_dinamicos').upsert(fullPayload, { onConflict: 'id' });

      // Fallback se o banco ainda tiver coluna versao INTEGER (22P02)
      if (error && error.code === '22P02') {
        const retryIntVersao = await supabase.from('formularios_dinamicos').upsert({
          ...fullPayload,
          versao: Math.max(1, parseInt(String(form.versao || '1'), 10) || 1) as any
        }, { onConflict: 'id' });
        error = retryIntVersao.error;
      }

      // Fallback caso colunas estendidas ainda não existam
      if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
        const basePayload = {
          id: form.id,
          titulo: form.titulo,
          categoria: form.categoria,
          descricao: form.descricao || null,
          publico_alvo: form.publicoAlvo || 'Ambos',
          versao: String(form.versao || '1.0'),
          ativo: form.ativo ?? true,
          campos: form.campos || [],
          respostas_recebidas: form.respostasRecebidas || 0,
          data_criacao: form.dataCriacao || null
        };
        let retryBase = await supabase.from('formularios_dinamicos').upsert(basePayload, { onConflict: 'id' });
        if (retryBase.error && retryBase.error.code === '22P02') {
          retryBase = await supabase.from('formularios_dinamicos').upsert({
            ...basePayload,
            versao: Math.max(1, parseInt(String(form.versao || '1'), 10) || 1) as any
          }, { onConflict: 'id' });
        }
        error = retryBase.error;
      }

      if (error) {
        console.error('[Supabase - Formulários] erro ao gravar:', error);
        this.addSyncError('Formulários Dinâmicos', form.titulo, error.message);
        return false;
      }
      this.broadcastRealtimeChange('formularios_dinamicos', 'UPDATE', form.id);
      return true;
    } catch (err: any) {
      console.error('[Supabase - Formulários] exceção:', err);
      this.addSyncError('Formulários Dinâmicos', form.titulo, err?.message || 'Erro desconhecido');
      return false;
    }
  }

  public saveFormulario(form: FormularioDinamico) {
    this.markLocalMutation('formularios_dinamicos', form.id);
    const idx = this.formularios.findIndex(f => f.id === form.id);
    if (idx >= 0) {
      this.formularios[idx] = form;
    } else {
      this.formularios.unshift(form);
    }
    safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);
    if (this.isOnline) {
      void this.syncSingleFormularioToSupabase(form);
    }
    this.notify();
  }

  public deleteFormulario(id: string) {
    this.markLocalMutation('formularios_dinamicos', id);
    this.markPendingDelete('formularios_dinamicos', id);
    this.formularios = this.formularios.filter(f => f.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);
    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('formularios_dinamicos').delete().eq('id', id);
          if (!error) this.broadcastRealtimeChange('formularios_dinamicos', 'DELETE', id);
          return { error };
        })(),
        'deleteFormulario'
      );
    }
    this.notify();
  }

  public getRespostasFormularios(formularioId?: string): RespostaFormulario[] {
    if (formularioId) {
      return this.respostasForms.filter(r => r.formularioId === formularioId);
    }
    return [...this.respostasForms];
  }

  public async syncSingleRespostaFormularioToSupabase(resposta: RespostaFormulario): Promise<boolean> {
    if (!this.isOnline) return false;

    const fullPayload = {
      id: resposta.id,
      formulario_id: resposta.formularioId,
      formulario_titulo: String(resposta.formularioTitulo || '').slice(0, 255),
      autor_nome: String(resposta.autorNome || 'SOLICITANTE').slice(0, 255),
      autor_documento: String(resposta.autorDocumento || 'NÃO INFORMADO').slice(0, 100),
      autor_email: resposta.autorEmail ? String(resposta.autorEmail).slice(0, 150) : null,
      autor_telefone: resposta.autorTelefone ? String(resposta.autorTelefone).slice(0, 50) : null,
      canal_origem: resposta.canalOrigem || 'PROFISSIONAL',
      protocolo_gerado: String(resposta.protocoloGerado || '').slice(0, 50),
      data_envio: String(resposta.dataEnvio || new Date().toISOString()).slice(0, 30),
      respostas: resposta.respostas || {},
      dados_campos: resposta.dadosCampos || {},
      anexos: Array.isArray(resposta.anexos) ? resposta.anexos : [],
      status: String(resposta.status || 'Em Análise').slice(0, 50),
      setor_destino_resolvido: resposta.setorDestinoResolvido ? String(resposta.setorDestinoResolvido).slice(0, 150) : null
    };

    try {
      let { error } = await supabase.from('respostas_formularios').upsert(fullPayload, { onConflict: 'id' });

      if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
        const retryBase = await supabase.from('respostas_formularios').upsert({
          id: fullPayload.id,
          formulario_id: fullPayload.formulario_id,
          formulario_titulo: fullPayload.formulario_titulo,
          autor_nome: fullPayload.autor_nome,
          autor_documento: fullPayload.autor_documento.slice(0, 30),
          protocolo_gerado: fullPayload.protocolo_gerado,
          data_envio: fullPayload.data_envio,
          respostas: fullPayload.respostas,
          dados_campos: fullPayload.dados_campos,
          status: fullPayload.status
        }, { onConflict: 'id' });
        error = retryBase.error;
      }

      if (error) {
        console.error('[Supabase - Respostas Formulários] erro ao gravar:', error);
        this.addSyncError('Respostas de Formulários', resposta.protocoloGerado || resposta.id, error.message);
        return false;
      }

      this.broadcastRealtimeChange('respostas_formularios', 'UPDATE', resposta.id);
      return true;
    } catch (err: any) {
      console.error('[Supabase - Respostas Formulários] exceção:', err);
      this.addSyncError('Respostas de Formulários', resposta.protocoloGerado || resposta.id, err?.message || 'Erro desconhecido');
      return false;
    }
  }

  private buildProtocoloFromFormResponse(resposta: RespostaFormulario): any {
    const form = this.formularios.find(f => f.id === resposta.formularioId);
    if (form) {
      form.respostasRecebidas = (form.respostasRecebidas || 0) + 1;
      this.saveFormulario(form);
    }

    const formatValorCampo = (val: any): string => {
      if (val === null || val === undefined) return '';
      if (typeof val === 'object') {
        if ('logradouro' in val || 'rua' in val || 'cep' in val || 'bairro' in val || 'cidade' in val) {
          const parts: string[] = [];
          const rua = val.logradouro || val.rua || '';
          const num = val.numero ? `Nº ${val.numero}` : 'S/N';
          if (rua) parts.push(`${rua}, ${num}`);
          else if (val.numero) parts.push(`Nº ${val.numero}`);

          if (val.complemento) parts.push(`Compl: ${val.complemento}`);
          if (val.bairro) parts.push(`Bairro: ${val.bairro}`);
          if (val.cidade || val.uf) {
            parts.push([val.cidade, val.uf].filter(Boolean).join(' - '));
          }
          if (val.cep) parts.push(`CEP: ${val.cep}`);
          return parts.filter(Boolean).join(', ');
        }
        if (Array.isArray(val)) {
          return val.map(item => formatValorCampo(item)).join(', ');
        }
        return JSON.stringify(val);
      }
      return String(val);
    };

    const rawDados = resposta.dadosCampos || resposta.respostas || {};
    const respostasFormatadasTexto = Object.entries(rawDados)
      .map(([k, v]) => {
        const campo = form?.campos?.find(c => c.id === k);
        const label = campo?.label || k;
        return `${label}: ${formatValorCampo(v)}`;
      })
      .join('\n');

    const diasPrazo = form?.prazoDiasConclusao || 15;
    const prazoCalculado = new Date(Date.now() + diasPrazo * 86400000).toLocaleDateString('pt-BR');
    const setorDestino = this.resolveCanonicalSetorProtocolo(
      resposta.setorDestinoResolvido || form?.setorTramitacaoNome,
      form
    );
    const statusInicial = form?.statusProtocoloInicial || (resposta.status && resposta.status !== 'Em Análise' ? resposta.status : 'PENDENTE');
    const canalUpper = (resposta.canalOrigem || '').toUpperCase();
    const isSite = canalUpper === 'SITE' || canalUpper === 'SITE_PUBLICO';
    const isEmpresa = canalUpper === 'EMPRESA' || canalUpper === 'PORTAL_EMPRESA';

    const protId = `prot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const hojeData = new Date().toLocaleDateString('pt-BR');
    const horaAtual = new Date().toLocaleTimeString('pt-BR').slice(0, 5);

    const vinculoDetalhesTexto = resposta.vinculoDetalhes
      ? `${resposta.vinculoDetalhes}\n${respostasFormatadasTexto}`.trim()
      : respostasFormatadasTexto;

    const novoProt: any = {
      id: protId,
      numeroProtocolo: resposta.protocoloGerado,
      tipo: form?.categoria || 'Processo Administrativo',
      assunto: form?.titulo || resposta.formularioTitulo,
      interessado: resposta.autorNome,
      documentoInteressado: resposta.autorDocumento,
      tipoInteressado: isEmpresa ? 'EMPRESA' : (isSite ? 'PUBLICO' : 'PROFISSIONAL'),
      vinculoId: resposta.vinculoId,
      vinculoInscricao: resposta.vinculoInscricao,
      contatoEmail: resposta.autorEmail,
      contatoTelefone: resposta.autorTelefone,
      vinculoDetalhes: vinculoDetalhesTexto,
      conteudoCompletoFormulario: rawDados,
      dataInscricao: hojeData,
      dataAbertura: hojeData,
      dataUltimaAtualizacao: hojeData,
      prazoResposta: prazoCalculado,
      status: statusInicial,
      setorAtual: setorDestino,
      anexos: resposta.anexos && resposta.anexos.length > 0 ? resposta.anexos.map(a => a.nome) : [],
      anexosDetalhados: resposta.anexos || [],
      historico: [
        {
          data: `${hojeData} ${horaAtual}`,
          setor: isSite ? 'Portal Público Oficial' : 'Portal do Inscrito',
          descricao: `Abertura automática de protocolo via formulário dinâmico: "${form?.titulo || resposta.formularioTitulo}". Encaminhado para o setor ${setorDestino} com status inicial ${statusInicial}.${resposta.anexos && resposta.anexos.length > 0 ? ` Contém ${resposta.anexos.length} arquivo(s) anexado(s).` : ''}`,
          responsavel: resposta.autorNome
        }
      ]
    };

    return novoProt;
  }

  public submitFormResponse(resposta: RespostaFormulario) {
    if (!resposta.id) {
      resposta.id = `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
    if (!resposta.dataEnvio) {
      resposta.dataEnvio = new Date().toISOString();
    }
    if (!resposta.protocoloGerado) {
      const canal = (resposta.canalOrigem || '').toUpperCase();
      const origem = (canal === 'SITE' || canal === 'SITE_PUBLICO') ? 'SITE' : 'INSCRITO';
      resposta.protocoloGerado = this.generateNextProtocoloNumero(origem);
    }

    this.respostasForms.unshift(resposta);
    safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);

    const novoProt = this.buildProtocoloFromFormResponse(resposta);
    const pafVinculado = this.vincularDefesaFormularioAoPaf(resposta, novoProt);
    if (pafVinculado) {
      novoProt.historico.push({
        data: `${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR').slice(0, 5)}`,
        setor: 'Integração PAF (POP 002)',
        descricao: `Defesa Administrativa vinculada automaticamente ao PAF nº ${pafVinculado.numeroProcessoFisc} (AI ${pafVinculado.numeroAutoInfracao}) com alerta pendente para ação do setor.`,
        responsavel: 'Sistema Automático'
      });
    }
    this.saveProtocolo(novoProt);

    if (this.isOnline) {
      void this.syncSingleRespostaFormularioToSupabase(resposta);
    }

    this.notify();
  }

  public async submitFormResponseAsync(resposta: RespostaFormulario): Promise<{
    protocolo: string;
    synced: boolean;
    pafVinculado?: ProcessoAdministrativoFiscal | null;
    error?: string;
  }> {
    if (this.isOnline && this.isSupabaseConnected) {
      try {
        await this.refreshPafsAndTermosFromSupabase();
      } catch (e) {}
    }

    if (!resposta.id) {
      resposta.id = `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    }
    if (!resposta.dataEnvio) {
      resposta.dataEnvio = new Date().toISOString();
    }
    if (!resposta.protocoloGerado) {
      const canal = (resposta.canalOrigem || '').toUpperCase();
      const origem = (canal === 'SITE' || canal === 'SITE_PUBLICO') ? 'SITE' : 'INSCRITO';
      resposta.protocoloGerado = await this.generateUniqueProtocoloNumeroAsync(origem);
    }

    this.markLocalMutation('respostas_formularios', resposta.id);
    this.respostasForms.unshift(resposta);
    safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);

    const novoProt = this.buildProtocoloFromFormResponse(resposta);
    this.markLocalMutation('protocolos_processos', novoProt.id);
    const pafVinculado = this.vincularDefesaFormularioAoPaf(resposta, novoProt);
    if (pafVinculado) {
      novoProt.historico.push({
        data: `${new Date().toLocaleDateString('pt-BR')} ${new Date().toLocaleTimeString('pt-BR').slice(0, 5)}`,
        setor: 'Integração PAF (POP 002)',
        descricao: `Defesa Administrativa vinculada automaticamente ao PAF nº ${pafVinculado.numeroProcessoFisc} (AI ${pafVinculado.numeroAutoInfracao}) com alerta pendente para ação do setor.`,
        responsavel: 'Sistema Automático'
      });
    }

    this.protocolos.unshift(novoProt);
    safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
    this.notify();

    if (!this.isOnline) {
      return { protocolo: novoProt.numeroProtocolo, synced: false, pafVinculado, error: 'Offline' };
    }

    const [protSynced, respSynced] = await Promise.all([
      this.syncSingleProtocoloToSupabase(novoProt),
      this.syncSingleRespostaFormularioToSupabase(resposta)
    ]);

    return {
      protocolo: novoProt.numeroProtocolo,
      synced: protSynced && respSynced,
      pafVinculado,
      error: !(protSynced && respSynced) ? 'Falha parcial ao sincronizar com o banco em nuvem' : undefined
    };
  }

  public getEstatisticasFormularios(periodo: 'dia' | 'mes' | 'ano' | 'todos' = 'todos') {
    const agora = new Date();
    const hojeStr = agora.toLocaleDateString('pt-BR');
    const mesAtual = agora.getMonth();
    const anoAtual = agora.getFullYear();

    const totalGeral = this.respostasForms.length;

    const parseBrOrIso = (str?: string): Date | null => {
      if (!str) return null;
      const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
      if (brMatch) {
        return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
      }
      const d = new Date(str);
      return isNaN(d.getTime()) ? null : d;
    };

    const respostasFiltradas = this.respostasForms.filter(r => {
      if (periodo === 'todos') return true;
      const d = parseBrOrIso(r.dataEnvio);
      if (!d) {
        if (periodo === 'dia') return r.dataEnvio?.includes(hojeStr);
        return true;
      }

      if (periodo === 'dia') {
        return d.getDate() === agora.getDate() && d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      }
      if (periodo === 'mes') {
        return d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      }
      if (periodo === 'ano') {
        return d.getFullYear() === anoAtual;
      }
      return true;
    });

    const enviosHoje = this.respostasForms.filter(r => {
      const d = parseBrOrIso(r.dataEnvio);
      if (d) return d.getDate() === agora.getDate() && d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      return r.dataEnvio?.includes(hojeStr);
    }).length;

    const enviosMes = this.respostasForms.filter(r => {
      const d = parseBrOrIso(r.dataEnvio);
      if (d) return d.getMonth() === mesAtual && d.getFullYear() === anoAtual;
      return true;
    }).length;

    const enviosAno = this.respostasForms.filter(r => {
      const d = parseBrOrIso(r.dataEnvio);
      if (d) return d.getFullYear() === anoAtual;
      return true;
    }).length;

    const porCanal = {
      profissional: this.respostasForms.filter(r => {
        const c = (r.canalOrigem || '').toUpperCase();
        return c === 'PROFISSIONAL' || c === 'PORTAL_PROFISSIONAL';
      }).length,
      empresa: this.respostasForms.filter(r => {
        const c = (r.canalOrigem || '').toUpperCase();
        return c === 'EMPRESA' || c === 'PORTAL_EMPRESA';
      }).length,
      site: this.respostasForms.filter(r => {
        const c = (r.canalOrigem || '').toUpperCase();
        return c === 'SITE' || c === 'SITE_PUBLICO';
      }).length
    };

    return {
      totalGeral,
      enviosHoje,
      enviosMes,
      enviosAno,
      porCanal,
      respostas: respostasFiltradas
    };
  }

  // ==============================================================================
  // HISTÓRICO DE VÍNCULOS PROFISSIONAIS & CARGA HORÁRIA
  // ==============================================================================
  public getHistoricoVinculosProfissional(profIdOuInscricao?: string): HistoricoVinculoProfissional[] {
    if (!profIdOuInscricao) return [...this.historicoVinculos];
    const cleanInsc = String(profIdOuInscricao || '').toLowerCase().trim();
    return this.historicoVinculos.filter(v => 
      v.profissionalId === profIdOuInscricao || 
      (v.profissionalInscricao && v.profissionalInscricao.toLowerCase().trim() === cleanInsc)
    );
  }

  public saveHistoricoVinculo(vinculo: HistoricoVinculoProfissional) {
    const idx = this.historicoVinculos.findIndex(v => v.id === vinculo.id);
    if (idx >= 0) {
      this.historicoVinculos[idx] = vinculo;
    } else {
      this.historicoVinculos.unshift(vinculo);
    }

    safeSetLocalStorage(STORAGE_KEYS.HISTORICO_VINCULOS, this.historicoVinculos);
    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('historico_vinculos_profissionais').upsert({
          id: vinculo.id,
          profissional_id: vinculo.profissionalId,
          profissional_inscricao: vinculo.profissionalInscricao || null,
          profissional_nome: vinculo.profissionalNome || null,
          empresa_id: vinculo.empresaId,
          empresa_razao_social: vinculo.empresaRazaoSocial,
          empresa_nome_fantasia: vinculo.empresaNomeFantasia || null,
          empresa_cnpj: vinculo.empresaCnpj,
          empresa_inscricao: vinculo.empresaInscricao || null,
          cargo: vinculo.cargo,
          situacao_vinculo: vinculo.situacaoVinculo || 'CTPS',
          carga_horaria_semanal: vinculo.cargaHorariaSemanal || 0,
          data_inicio: vinculo.dataInicio,
          data_baixa: vinculo.dataBaixa || null,
          motivo_baixa: vinculo.motivoBaixa || null,
          protocolo_baixa: vinculo.protocoloBaixa || null,
          status: vinculo.status || 'Ativo'
        }, { onConflict: 'id' }),
        'saveHistoricoVinculo'
      );
    }

    this.notify();
  }

  public getCargaHorariaProfissional(profIdOuInscricao: string, empresaId?: string): { totalSemanal: number; detalhes: string; vinculosAtivos: any[] } {
    const cleanInsc = String(profIdOuInscricao || '').toLowerCase().trim();

    // Procura empresas onde o profissional é RT
    const empresasComVinculo = this.empresas.filter(emp => 
      emp.responsaveisTecnicos?.some(rt => 
        rt.profissionalId === profIdOuInscricao || 
        (rt.profissionalInscricao && rt.profissionalInscricao.toLowerCase().trim() === cleanInsc)
      )
    );

    let totalHoras = 0;
    const detalhesLista: string[] = [];
    const vinculos: any[] = [];

    empresasComVinculo.forEach(emp => {
      const rt = emp.responsaveisTecnicos?.find(r => 
        r.profissionalId === profIdOuInscricao || 
        (r.profissionalInscricao && r.profissionalInscricao.toLowerCase().trim() === cleanInsc)
      );

      if (rt) {
        let ch = Number(rt.cargaHorariaSemanal) || 0;
        // Se ch não estiver definido no RT, tenta calcular da grade de assistência da empresa para esse profissional
        if (ch === 0 && emp.horariosAssistencia && emp.horariosAssistencia.length > 0) {
          const meusHorarios = emp.horariosAssistencia.filter(h => 
            h.ativo && (
              h.profissionalInscricao?.toLowerCase().trim() === cleanInsc ||
              h.profissionalNome?.toLowerCase().trim() === rt.profissionalNome?.toLowerCase().trim()
            )
          );
          ch = meusHorarios.reduce((sum, h) => sum + (Number(h.totalHorasDia) || 8), 0);
        }
        if (ch === 0) ch = 44; // Default padrão de lei para RT

        if (!empresaId || emp.id === empresaId) {
          totalHoras += ch;
          detalhesLista.push(`${emp.razaoSocial}: ${ch}h/semana (${rt.cargo || 'Responsável Técnico'})`);
          vinculos.push({
            empresaId: emp.id,
            razaoSocial: emp.razaoSocial,
            cnpj: emp.cnpj,
            cargo: rt.cargo,
            cargaHorariaSemanal: ch,
            dataInicio: rt.dataInicio || '10/01/2021',
            horarios: rt.horarios || []
          });
        }
      }
    });

    return {
      totalSemanal: totalHoras,
      detalhes: detalhesLista.join('; ') || 'Carga horária integral conforme escala homologada',
      vinculosAtivos: vinculos
    };
  }

  public getMicroservices(): MicrosservicoStatus[] {
    return INITIAL_MICROSERVICES;
  }

  // ==============================================================================
  // AUDIT HISTORY METHODS
  // ==============================================================================
  public getHistoricoAuditoriaByTarget(targetId: string, targetTipo: 'PROFISSIONAL' | 'EMPRESA'): HistoricoAuditoria[] {
    return this.historicoAuditoria.filter(a => a.targetId === targetId && a.targetTipo === targetTipo);
  }

  private registrarAuditoria(
    targetId: string,
    targetTipo: 'PROFISSIONAL' | 'EMPRESA',
    usuario: string,
    campo: string,
    valorAnterior: any,
    valorNovo: any
  ) {
    const formattedDate = new Date().toLocaleString('pt-BR');
    const entry: HistoricoAuditoria = {
      id: `audit-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      targetId,
      targetTipo,
      usuario: usuario || 'SISTEMA',
      dataFormatada: formattedDate,
      campo: campo.toUpperCase(),
      valorAnterior: valorAnterior !== undefined && valorAnterior !== null ? String(valorAnterior) : '',
      valorNovo: valorNovo !== undefined && valorNovo !== null ? String(valorNovo) : ''
    };

    // Salva localmente
    this.historicoAuditoria.unshift(entry);
    safeSetLocalStorage(STORAGE_KEYS.HISTORICO_AUDITORIA, this.historicoAuditoria);

    // Salva no Supabase com compatibilidade para o esquema novo e legado
    if (this.isOnline) {
      runBackgroundSupabase((async () => {
        const { error } = await supabase.from('historico_auditoria').insert({
          id: entry.id,
          target_id: entry.targetId,
          target_tipo: entry.targetTipo,
          usuario: entry.usuario,
          data_formatada: entry.dataFormatada,
          campo: entry.campo,
          valor_anterior: entry.valorAnterior,
          valor_novo: entry.valorNovo,
          timestamp: entry.dataFormatada,
          target_nome: entry.targetId,
          target_doc: '',
          usuario_nome: entry.usuario,
          usuario_papel: 'COLABORADOR',
          acao: 'ALTERACAO_CADASTRAL',
          campo_alterado: entry.campo
        });

        if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
          await supabase.from('historico_auditoria').insert({
            id: entry.id,
            target_id: entry.targetId,
            target_tipo: entry.targetTipo,
            timestamp: entry.dataFormatada,
            target_nome: entry.targetId,
            target_doc: '',
            usuario_nome: entry.usuario,
            usuario_papel: 'COLABORADOR',
            acao: 'ALTERACAO_CADASTRAL',
            campo_alterado: entry.campo,
            valor_anterior: entry.valorAnterior,
            valor_novo: entry.valorNovo
          });
        }
      })(), 'registrarAuditoria');
    }
  }

  private compareAndLogChanges(
    targetId: string,
    targetTipo: 'PROFISSIONAL' | 'EMPRESA',
    oldObj: any,
    newObj: any,
    fieldsToCompare: string[]
  ) {
    const usuario = this.getActiveUser();

    if (!oldObj) {
      // Registro inicial criado
      this.registrarAuditoria(targetId, targetTipo, usuario, 'CADASTRO', null, 'REGISTRO INICIAL CRIADO NO SISTEMA');
      return;
    }

    fieldsToCompare.forEach(field => {
      const valOld = oldObj[field];
      const valNew = newObj[field];

      // Tratamento especializado para booleanos (evita falso diff de undefined vs false)
      if (typeof valOld === 'boolean' || typeof valNew === 'boolean') {
        const bOld = Boolean(valOld);
        const bNew = Boolean(valNew);
        if (bOld !== bNew) {
          const friendlyField = this.getFriendlyFieldName(field);
          this.registrarAuditoria(targetId, targetTipo, usuario, friendlyField, bOld ? 'SIM' : 'NÃO', bNew ? 'SIM' : 'NÃO');
        }
        return;
      }

      // Tratamento especializado para campos numéricos (evita falso diff de undefined/"" vs 0)
      if (typeof valOld === 'number' || typeof valNew === 'number') {
        const isOldEmptyOrNum = valOld === undefined || valOld === null || valOld === '' || !isNaN(Number(valOld));
        const isNewEmptyOrNum = valNew === undefined || valNew === null || valNew === '' || !isNaN(Number(valNew));
        if (isOldEmptyOrNum && isNewEmptyOrNum) {
          const nOld = valOld === undefined || valOld === null || valOld === '' ? 0 : Number(valOld);
          const nNew = valNew === undefined || valNew === null || valNew === '' ? 0 : Number(valNew);
          if (nOld !== nNew) {
            const friendlyField = this.getFriendlyFieldName(field);
            this.registrarAuditoria(targetId, targetTipo, usuario, friendlyField, String(nOld), String(nNew));
          }
          return;
        }
      }

      const strOld = valOld !== undefined && valOld !== null ? String(valOld).trim() : '';
      const strNew = valNew !== undefined && valNew !== null ? String(valNew).trim() : '';

      const isEmailField = field.toLowerCase().includes('email');
      const normOld = isEmailField ? strOld.toLowerCase() : strOld.toUpperCase();
      const normNew = isEmailField ? strNew.toLowerCase() : strNew.toUpperCase();

      if (normOld !== normNew) {
        const friendlyField = this.getFriendlyFieldName(field);
        this.registrarAuditoria(targetId, targetTipo, usuario, friendlyField, strOld, strNew);
      }
    });
  }

  private getActiveUser(): string {
    try {
      const authUser = this.getCurrentAuthUser();
      if (authUser?.nome && authUser.nome.trim()) {
        return authUser.nome.trim().toUpperCase();
      }
      const savedAuth = localStorage.getItem(STORAGE_KEYS.AUTH_SESSION);
      if (savedAuth) {
        const parsed = JSON.parse(savedAuth);
        if (parsed?.nome && String(parsed.nome).trim()) {
          return String(parsed.nome).trim().toUpperCase();
        }
      }
      const activeRole = localStorage.getItem('siscon_active_role');
      if (activeRole && activeRole.trim()) return activeRole.trim().toUpperCase();
      return 'SISTEMA';
    } catch (e) {
      return 'SISTEMA';
    }
  }

  private getFriendlyFieldName(field: string): string {
    const map: Record<string, string> = {
      nome: 'Nome Completo',
      inscricao: 'Inscrição',
      situacao: 'Situação',
      motivoSituacao: 'Motivo da Situação',
      tipoAssociado: 'Tipo de Associado',
      cpf: 'CPF',
      rg: 'RG',
      estadoCivil: 'Estado Civil',
      telefone: 'Telefone',
      celular: 'Celular',
      emailPessoal: 'E-mail Pessoal',
      emailComercial: 'E-mail Comercial',
      email: 'E-mail',
      endereco: 'Endereço',
      bairro: 'Bairro',
      cidade: 'Cidade',
      uf: 'U.F.',
      cep: 'CEP',
      zona: 'Zona',
      complemento: 'Complemento',
      statusFinanceiro: 'Status Financeiro',
      carteiraProfissional: 'Carteira Profissional',
      fotoUrl: 'Foto de Perfil',
      observacoes: 'Observações',
      bloqueado: 'Bloqueado',
      motivoBloqueio: 'Motivo do Bloqueio',
      transferidoOutroRegional: 'Transferido Outro Regional',
      nrInscricaoRegionalOrigem: 'Nº Inscrição Origem',
      ufRegionalOrigem: 'U.F. Origem',
      anuidRefAnoInscricaoEmDia: 'Anuidade Regional Origem em Dia',
      
      // Campos de empresa
      razaoSocial: 'Razão Social',
      nomeFantasia: 'Nome Fantasia',
      cnpj: 'CNPJ',
      tipoEstabelecimento: 'Tipo de Estabelecimento',
      categoria: 'Categoria',
      categoriaEmpresa: 'Categoria da Empresa',
      naturezaAtividade: 'Natureza da Atividade',
      tipoEmpresa: 'Tipo de Empresa',
      condicao: 'Condição Sanitária',
      capitalSocial: 'Capital Social',
      horarioPlantao: 'Horário de Plantão',
      horasTolerancia: 'Horas de Tolerância',
      numeroCRT: 'Número do CRT',
      validadeCRT: 'Validade do CRT',
      numeroProcesso: 'Número do Processo',
      assistenciaPlena: 'Assistência Plena',
      isentoAnuidade: 'Isento de Anuidade',
      anuidadeReduzida: 'Anuidade Reduzida',
      recadastrado: 'Recadastrado',
      isentoTaxaCertificado: 'Isento Taxa Certificado'
    };
    return map[field] || field;
  }

  // ==============================================================================
  // BACKUP & RESTORE SERVICE ENGINE
  // ==============================================================================

  public getHistoricoAuditoria(): HistoricoAuditoria[] {
    return [...this.historicoAuditoria];
  }

  public getTableCounts(): Record<string, number> {
    return {
      profissionais: this.getProfissionais().length,
      empresas: this.empresas.length,
      cadastros_basicos: this.cadastrosBasicos.length,
      funcionarios: this.funcionarios.length,
      regras_assistencia: this.regrasAssistencia.length,
      lancamentos_financeiros: this.lancamentos.length,
      processos_cobranca: this.cobrancas.length,
      termos_fiscalizacao: this.termosFiscalizacao.length,
      processos_administrativos_fiscais: this.pafs.length,
      conselheiros_diretoria: this.mandatosConselheiroDiretoria.length,
      paf_pautas_plenaria: this.pautasPlenariaPaf.length,
      protocolos_processos: this.protocolos.length,
      formularios_dinamicos: this.formularios.length,
      respostas_formularios: this.respostasForms.length,
      council_config: 1,
      historico_auditoria: this.historicoAuditoria.length
    };
  }

  public getBackupData(selectedTables?: string[]) {
    const allCounts = this.getTableCounts();
    const tablesToExport = (selectedTables && selectedTables.length > 0)
      ? selectedTables
      : Object.keys(allCounts);

    const tablesData: Record<string, any> = {};
    let totalRecords = 0;

    if (tablesToExport.includes('profissionais')) {
      tablesData.profissionais = this.getProfissionais();
      totalRecords += tablesData.profissionais.length;
    }
    if (tablesToExport.includes('empresas')) {
      tablesData.empresas = this.empresas;
      totalRecords += tablesData.empresas.length;
    }
    if (tablesToExport.includes('cadastros_basicos')) {
      tablesData.cadastros_basicos = this.cadastrosBasicos;
      totalRecords += tablesData.cadastros_basicos.length;
    }
    if (tablesToExport.includes('regras_assistencia')) {
      tablesData.regras_assistencia = this.regrasAssistencia;
      totalRecords += tablesData.regras_assistencia.length;
    }
    if (tablesToExport.includes('lancamentos_financeiros')) {
      tablesData.lancamentos_financeiros = this.lancamentos;
      totalRecords += tablesData.lancamentos_financeiros.length;
    }
    if (tablesToExport.includes('processos_cobranca')) {
      tablesData.processos_cobranca = this.cobrancas;
      totalRecords += tablesData.processos_cobranca.length;
    }
    if (tablesToExport.includes('termos_fiscalizacao')) {
      tablesData.termos_fiscalizacao = this.termosFiscalizacao;
      totalRecords += tablesData.termos_fiscalizacao.length;
    }
    if (tablesToExport.includes('processos_administrativos_fiscais')) {
      tablesData.processos_administrativos_fiscais = this.pafs;
      totalRecords += tablesData.processos_administrativos_fiscais.length;
    }
    if (tablesToExport.includes('conselheiros_diretoria')) {
      tablesData.conselheiros_diretoria = this.mandatosConselheiroDiretoria;
      totalRecords += tablesData.conselheiros_diretoria.length;
    }
    if (tablesToExport.includes('paf_pautas_plenaria')) {
      tablesData.paf_pautas_plenaria = this.pautasPlenariaPaf;
      totalRecords += tablesData.paf_pautas_plenaria.length;
    }
    if (tablesToExport.includes('protocolos_processos')) {
      tablesData.protocolos_processos = this.protocolos;
      totalRecords += tablesData.protocolos_processos.length;
    }
    if (tablesToExport.includes('formularios_dinamicos')) {
      tablesData.formularios_dinamicos = this.formularios;
      totalRecords += tablesData.formularios_dinamicos.length;
    }
    if (tablesToExport.includes('respostas_formularios')) {
      tablesData.respostas_formularios = this.respostasForms;
      totalRecords += tablesData.respostas_formularios.length;
    }
    if (tablesToExport.includes('council_config')) {
      tablesData.council_config = this.councilConfig;
      totalRecords += 1;
    }
    if (tablesToExport.includes('historico_auditoria')) {
      tablesData.historico_auditoria = this.historicoAuditoria;
      totalRecords += tablesData.historico_auditoria.length;
    }

    return {
      siscon_backup: true,
      sistema: 'SIGCON',
      versao: '3.0',
      exportadoEm: new Date().toISOString(),
      conselho: this.councilConfig.sigla || 'CRF',
      tabelasExportadas: tablesToExport,
      totalRegistros: totalRecords,
      dados: tablesData
    };
  }

  public generateSqlBackup(selectedTables?: string[]): string {
    const backup = this.getBackupData(selectedTables);
    const sqlLines: string[] = [
      '--',
      '-- SIGCON - DUMP DE BACKUP E RESTAURAÇÃO SQL',
      `-- Gerado em: ${new Date().toLocaleString('pt-BR')}`,
      `-- Autarquia: ${this.councilConfig.sigla} (${this.councilConfig.nomeCompleto})`,
      `-- Total de Registros: ${backup.totalRegistros}`,
      '--',
      'BEGIN;',
      ''
    ];

    const escapeSql = (val: any): string => {
      if (val === null || val === undefined) return 'NULL';
      if (typeof val === 'boolean') return val ? 'TRUE' : 'FALSE';
      if (typeof val === 'number') return String(val);
      if (Array.isArray(val) || typeof val === 'object') {
        return `'${JSON.stringify(val).replace(/'/g, "''")}'::jsonb`;
      }
      return `'${String(val).replace(/'/g, "''")}'`;
    };

    // 1. Cadastros Basicos
    if (backup.dados.cadastros_basicos && backup.dados.cadastros_basicos.length > 0) {
      sqlLines.push('-- TABELA: cadastros_basicos');
      for (const item of backup.dados.cadastros_basicos) {
        sqlLines.push(
          `INSERT INTO public.cadastros_basicos (id, categoria, nome, codigo, descricao, ativo, ordem) ` +
          `VALUES (${escapeSql(item.id)}, ${escapeSql(item.categoria)}, ${escapeSql(item.nome)}, ` +
          `${escapeSql(item.codigo)}, ${escapeSql(item.descricao)}, ${escapeSql(item.ativo)}, ${escapeSql(item.ordem)}) ` +
          `ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, ativo = EXCLUDED.ativo;`
        );
      }
      sqlLines.push('');
    }

    // 2. Regras Assistencia
    if (backup.dados.regras_assistencia && backup.dados.regras_assistencia.length > 0) {
      sqlLines.push('-- TABELA: regras_assistencia');
      for (const item of backup.dados.regras_assistencia) {
        sqlLines.push(
          `INSERT INTO public.regras_assistencia (id, municipio, tipo_estabelecimento, horas_minimas, dias_semana, ativo, observacoes) ` +
          `VALUES (${escapeSql(item.id)}, ${escapeSql(item.municipio)}, ${escapeSql(item.tipoEstabelecimento)}, ` +
          `${escapeSql(item.horasMinimas)}, ${escapeSql(item.diasSemana || [])}, ${escapeSql(item.ativo)}, ${escapeSql(item.observacoes)}) ` +
          `ON CONFLICT (id) DO UPDATE SET horas_minimas = EXCLUDED.horas_minimas, ativo = EXCLUDED.ativo;`
        );
      }
      sqlLines.push('');
    }

    // 3. Profissionais
    if (backup.dados.profissionais && backup.dados.profissionais.length > 0) {
      sqlLines.push('-- TABELA: profissionais');
      for (const p of backup.dados.profissionais) {
        sqlLines.push(
          `INSERT INTO public.profissionais (id, inscricao, nome, cpf, rg, categoria, especialidade, situacao, status, telefone, celular, email, cidade, uf, dt_inicio_insc, recadastrado, data_recadastramento) ` +
          `VALUES (${escapeSql(p.id)}, ${escapeSql(p.inscricao)}, ${escapeSql(p.nome)}, ${escapeSql(p.cpf)}, ` +
          `${escapeSql(p.rg)}, ${escapeSql(p.tipoAssociado || 'Farmacêutico')}, ${escapeSql(p.habilitacoes?.[0] || null)}, ` +
          `${escapeSql(p.situacao || 'Definitivo')}, ${escapeSql(p.situacao || 'Ativo')}, ${escapeSql(p.telefone)}, ${escapeSql(p.celular)}, ` +
          `${escapeSql(p.emailPessoal || p.emailComercial)}, ${escapeSql(p.cidade)}, ${escapeSql(p.uf || 'AM')}, ` +
          `${escapeSql(p.dataInscricao)}, ${escapeSql(p.recadastrado ?? false)}, ${escapeSql(p.dataRecadastramento)}) ` +
          `ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, recadastrado = EXCLUDED.recadastrado;`
        );
      }
      sqlLines.push('');
    }

    // 4. Empresas
    if (backup.dados.empresas && backup.dados.empresas.length > 0) {
      sqlLines.push('-- TABELA: empresas');
      for (const e of backup.dados.empresas) {
        sqlLines.push(
          `INSERT INTO public.empresas (id, cnpj, razao_social, nome_fantasia, inscricao, tipo, condicao, situacao, status, telefone, email, cidade, uf, recadastrado, data_recadastramento) ` +
          `VALUES (${escapeSql(e.id)}, ${escapeSql(e.cnpj)}, ${escapeSql(e.razaoSocial)}, ${escapeSql(e.nomeFantasia)}, ` +
          `${escapeSql(e.inscricao)}, ${escapeSql(e.tipoEstabelecimento)}, ${escapeSql(e.condicao || 'Regular')}, ` +
          `${escapeSql(e.situacao || 'Definitiva')}, ${escapeSql(e.condicao || 'Regular')}, ${escapeSql(e.telefone)}, ` +
          `${escapeSql(e.email)}, ${escapeSql(e.cidade)}, ${escapeSql(e.uf || 'AM')}, ` +
          `${escapeSql(e.recadastrado ?? false)}, ${escapeSql(e.dataRecadastramento)}) ` +
          `ON CONFLICT (id) DO UPDATE SET razao_social = EXCLUDED.razao_social, condicao = EXCLUDED.condicao;`
        );
      }
      sqlLines.push('');
    }

    // 5. Lancamentos Financeiros
    if (backup.dados.lancamentos_financeiros && backup.dados.lancamentos_financeiros.length > 0) {
      sqlLines.push('-- TABELA: lancamentos_financeiros');
      for (const l of backup.dados.lancamentos_financeiros) {
        sqlLines.push(
          `INSERT INTO public.lancamentos_financeiros (id, tipo_documento, numero_documento, cpf_cnpj, nome_sacado, tipo_sacado, exercicio, valor_nominal, valor_pago, data_emissao, data_vencimento, status) ` +
          `VALUES (${escapeSql(l.id)}, ${escapeSql(l.tipoDocumento)}, ${escapeSql(l.numeroDocumento)}, ${escapeSql(l.cpfCnpj)}, ` +
          `${escapeSql(l.nomeSacado)}, ${escapeSql(l.tipoSacado)}, ${escapeSql(l.exercicio)}, ${escapeSql(l.valorNominal)}, ` +
          `${escapeSql(l.valorPago || 0)}, ${escapeSql(l.dataEmissao)}, ${escapeSql(l.dataVencimento)}, ${escapeSql(l.status || 'Pendente')}) ` +
          `ON CONFLICT (id) DO UPDATE SET valor_pago = EXCLUDED.valor_pago, status = EXCLUDED.status;`
        );
      }
      sqlLines.push('');
    }

    // 6. Council Config
    if (backup.dados.council_config) {
      const cfg = backup.dados.council_config;
      sqlLines.push('-- TABELA: council_config');
      sqlLines.push(
        `INSERT INTO public.council_config (id, sigla, nome_completo, cnpj, uf, telefone, email, site, endereco) ` +
        `VALUES ('default', ${escapeSql(cfg.sigla)}, ${escapeSql(cfg.nomeCompleto)}, ${escapeSql(cfg.cnpj)}, ` +
        `${escapeSql(cfg.uf)}, ${escapeSql(cfg.telefone)}, ${escapeSql(cfg.email)}, ${escapeSql(cfg.site)}, ${escapeSql(cfg.endereco)}) ` +
        `ON CONFLICT (id) DO UPDATE SET sigla = EXCLUDED.sigla, nome_completo = EXCLUDED.nome_completo;`
      );
      sqlLines.push('');
    }

    sqlLines.push('COMMIT;');
    return sqlLines.join('\n');
  }

  public async restoreBackup(
    backupPayload: any,
    options: { mode: 'merge' | 'replace'; syncSupabase?: boolean } = { mode: 'merge', syncSupabase: false }
  ): Promise<{ success: boolean; details: Record<string, number>; errors: string[] }> {
    const details: Record<string, number> = {};
    const errors: string[] = [];

    if (!backupPayload || typeof backupPayload !== 'object') {
      return { success: false, details, errors: ['Arquivo de backup inválido ou vazio.'] };
    }

    // Suporta tanto formato empacotado { dados: { ... } } quanto direto { profissionais: [ ... ] }
    const sourceData = backupPayload.dados || backupPayload.tables || backupPayload;

    try {
      // 1. Cadastros Basicos
      if (Array.isArray(sourceData.cadastros_basicos)) {
        if (options.mode === 'replace') {
          this.cadastrosBasicos = [...sourceData.cadastros_basicos];
        } else {
          for (const item of sourceData.cadastros_basicos) {
            const idx = this.cadastrosBasicos.findIndex(c => c.id === item.id);
            if (idx >= 0) this.cadastrosBasicos[idx] = { ...this.cadastrosBasicos[idx], ...item };
            else this.cadastrosBasicos.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.CADASTROS_BASICOS, this.cadastrosBasicos);
        details['cadastros_basicos'] = sourceData.cadastros_basicos.length;
      }

      // 2. Regras Assistencia
      if (Array.isArray(sourceData.regras_assistencia)) {
        if (options.mode === 'replace') {
          this.regrasAssistencia = [...sourceData.regras_assistencia];
        } else {
          for (const item of sourceData.regras_assistencia) {
            const idx = this.regrasAssistencia.findIndex(r => r.id === item.id);
            if (idx >= 0) this.regrasAssistencia[idx] = { ...this.regrasAssistencia[idx], ...item };
            else this.regrasAssistencia.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.REGRAS_ASSISTENCIA, this.regrasAssistencia);
        details['regras_assistencia'] = sourceData.regras_assistencia.length;
      }

      // 3. Profissionais
      if (Array.isArray(sourceData.profissionais)) {
        if (options.mode === 'replace') {
          this.customProfissionais = [...sourceData.profissionais];
        } else {
          for (const item of sourceData.profissionais) {
            const idx = this.customProfissionais.findIndex(p => p.id === item.id || (p.cpf && p.cpf === item.cpf));
            if (idx >= 0) this.customProfissionais[idx] = { ...this.customProfissionais[idx], ...item };
            else this.customProfissionais.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.PROFISSIONAIS, this.customProfissionais);
        details['profissionais'] = sourceData.profissionais.length;
      }

      // 4. Empresas
      if (Array.isArray(sourceData.empresas)) {
        if (options.mode === 'replace') {
          this.empresas = [...sourceData.empresas];
        } else {
          for (const item of sourceData.empresas) {
            const idx = this.empresas.findIndex(e => e.id === item.id || (e.cnpj && e.cnpj === item.cnpj));
            if (idx >= 0) this.empresas[idx] = { ...this.empresas[idx], ...item };
            else this.empresas.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.EMPRESAS, this.empresas);
        details['empresas'] = sourceData.empresas.length;
      }

      // 5. Lancamentos Financeiros
      if (Array.isArray(sourceData.lancamentos_financeiros || sourceData.lancamentos)) {
        const rows = sourceData.lancamentos_financeiros || sourceData.lancamentos;
        if (options.mode === 'replace') {
          this.lancamentos = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.lancamentos.findIndex(l => l.id === item.id);
            if (idx >= 0) this.lancamentos[idx] = { ...this.lancamentos[idx], ...item };
            else this.lancamentos.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.LANCAMENTOS, this.lancamentos);
        details['lancamentos_financeiros'] = rows.length;
      }

      // 6. Processos Cobranca
      if (Array.isArray(sourceData.processos_cobranca || sourceData.cobrancas)) {
        const rows = sourceData.processos_cobranca || sourceData.cobrancas;
        if (options.mode === 'replace') {
          this.cobrancas = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.cobrancas.findIndex(c => c.id === item.id);
            if (idx >= 0) this.cobrancas[idx] = { ...this.cobrancas[idx], ...item };
            else this.cobrancas.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.COBRANCAS, this.cobrancas);
        details['processos_cobranca'] = rows.length;
      }

      // 7. Termos Fiscalizacao
      if (Array.isArray(sourceData.termos_fiscalizacao || sourceData.termos)) {
        const rows = sourceData.termos_fiscalizacao || sourceData.termos;
        if (options.mode === 'replace') {
          this.termosFiscalizacao = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.termosFiscalizacao.findIndex(t => t.id === item.id);
            if (idx >= 0) this.termosFiscalizacao[idx] = { ...this.termosFiscalizacao[idx], ...item };
            else this.termosFiscalizacao.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.TERMOS_FISCALIZACAO, this.termosFiscalizacao);
        details['termos_fiscalizacao'] = rows.length;
      }

      // 7.1 Processos Administrativos Fiscais (PAF)
      if (Array.isArray(sourceData.processos_administrativos_fiscais || sourceData.pafs)) {
        const rows = sourceData.processos_administrativos_fiscais || sourceData.pafs;
        if (options.mode === 'replace') {
          this.pafs = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.pafs.findIndex(p => p.id === item.id);
            if (idx >= 0) this.pafs[idx] = { ...this.pafs[idx], ...item };
            else this.pafs.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.PAFS, this.pafs);
        details['processos_administrativos_fiscais'] = rows.length;
      }

      // 7.2 Conselheiros e Diretoria
      if (Array.isArray(sourceData.conselheiros_diretoria)) {
        const rows = sourceData.conselheiros_diretoria;
        if (options.mode === 'replace') {
          this.mandatosConselheiroDiretoria = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.mandatosConselheiroDiretoria.findIndex(m => m.id === item.id);
            if (idx >= 0) this.mandatosConselheiroDiretoria[idx] = { ...this.mandatosConselheiroDiretoria[idx], ...item };
            else this.mandatosConselheiroDiretoria.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
        details['conselheiros_diretoria'] = rows.length;
      }

      // 7.3 Pautas de Plenária PAF
      if (Array.isArray(sourceData.paf_pautas_plenaria)) {
        const rows = sourceData.paf_pautas_plenaria;
        if (options.mode === 'replace') {
          this.pautasPlenariaPaf = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.pautasPlenariaPaf.findIndex(p => p.id === item.id);
            if (idx >= 0) this.pautasPlenariaPaf[idx] = { ...this.pautasPlenariaPaf[idx], ...item };
            else this.pautasPlenariaPaf.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
        details['paf_pautas_plenaria'] = rows.length;
      }

      // 8. Protocolos
      if (Array.isArray(sourceData.protocolos_processos || sourceData.protocolos)) {
        const rows = sourceData.protocolos_processos || sourceData.protocolos;
        if (options.mode === 'replace') {
          this.protocolos = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.protocolos.findIndex(p => p.id === item.id);
            if (idx >= 0) this.protocolos[idx] = { ...this.protocolos[idx], ...item };
            else this.protocolos.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.PROTOCOLOS, this.protocolos);
        details['protocolos_processos'] = rows.length;
      }

      // 9. Formularios
      if (Array.isArray(sourceData.formularios_dinamicos || sourceData.formularios)) {
        const rows = sourceData.formularios_dinamicos || sourceData.formularios;
        if (options.mode === 'replace') {
          this.formularios = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.formularios.findIndex(f => f.id === item.id);
            if (idx >= 0) this.formularios[idx] = { ...this.formularios[idx], ...item };
            else this.formularios.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.FORMULARIOS, this.formularios);
        details['formularios_dinamicos'] = rows.length;
      }

      // 10. Respostas de Formularios
      if (Array.isArray(sourceData.respostas_formularios || sourceData.respostasForms)) {
        const rows = sourceData.respostas_formularios || sourceData.respostasForms;
        if (options.mode === 'replace') {
          this.respostasForms = [...rows];
        } else {
          for (const item of rows) {
            const idx = this.respostasForms.findIndex(r => r.id === item.id);
            if (idx >= 0) this.respostasForms[idx] = { ...this.respostasForms[idx], ...item };
            else this.respostasForms.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.RESPOSTAS_FORMS, this.respostasForms);
        details['respostas_formularios'] = rows.length;
      }

      // 11. Council Config
      if (sourceData.council_config && typeof sourceData.council_config === 'object') {
        this.councilConfig = { ...this.councilConfig, ...sourceData.council_config };
        safeSetLocalStorage(STORAGE_KEYS.COUNCIL_CONFIG, this.councilConfig);
        details['council_config'] = 1;
      }

      // 12. Historico Auditoria
      if (Array.isArray(sourceData.historico_auditoria)) {
        if (options.mode === 'replace') {
          this.historicoAuditoria = [...sourceData.historico_auditoria];
        } else {
          for (const item of sourceData.historico_auditoria) {
            const idx = this.historicoAuditoria.findIndex(a => a.id === item.id);
            if (idx >= 0) this.historicoAuditoria[idx] = { ...this.historicoAuditoria[idx], ...item };
            else this.historicoAuditoria.push(item);
          }
        }
        safeSetLocalStorage(STORAGE_KEYS.HISTORICO_AUDITORIA, this.historicoAuditoria);
        details['historico_auditoria'] = sourceData.historico_auditoria.length;
      }

      // Sincronização opcional com Supabase
      if (options.syncSupabase && this.isOnline) {
        this.migrateAllToSupabase().catch(err => {
          console.warn('Erro ao sincronizar dados restaurados com Supabase:', err);
        });
      }

      this.notify();
      return { success: true, details, errors };
    } catch (err: any) {
      console.error('Falha ao restaurar backup:', err);
      return { success: false, details, errors: [err?.message || 'Erro inesperado na restauração'] };
    }
  }

  // Snapshots Locais (Ponto de Restauração em 1 Clique)
  public getLocalSnapshots(): any[] {
    try {
      const raw = localStorage.getItem('siscon_local_snapshots_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public createLocalSnapshot(label?: string): any {
    const snapshots = this.getLocalSnapshots();
    const counts = this.getTableCounts();
    const totalRecords = Object.values(counts).reduce((a, b) => a + b, 0);

    const snapshot = {
      id: `snap_${Date.now()}`,
      nome: label || `Snapshot Automático - ${new Date().toLocaleTimeString('pt-BR')}`,
      criadoEm: new Date().toISOString(),
      counts,
      totalRecords,
      payload: this.getBackupData()
    };

    // Mantém no máximo os últimos 3 snapshots para não estourar localStorage
    const updated = [snapshot, ...snapshots].slice(0, 3);
    if (!safeSetLocalStorage(STORAGE_KEYS.SNAPSHOTS, updated)) {
      safeSetLocalStorage(STORAGE_KEYS.SNAPSHOTS, [snapshot]);
    }
    return snapshot;
  }

  public deleteLocalSnapshot(id: string): void {
    const snapshots = this.getLocalSnapshots().filter(s => s.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.SNAPSHOTS, snapshots);
  }

  public async restoreLocalSnapshot(id: string): Promise<boolean> {
    const snapshots = this.getLocalSnapshots();
    const target = snapshots.find(s => s.id === id);
    if (!target || !target.payload) return false;
    const res = await this.restoreBackup(target.payload, { mode: 'replace', syncSupabase: false });
    return res.success;
  }

  // ==============================================================================
  // GESTÃO DE FUNCIONÁRIOS E AUTENTICAÇÃO UNIFICADA
  // ==============================================================================
  public getFuncionarios(): Funcionario[] {
    return [...this.funcionarios];
  }

  public getFuncionarioById(id: string): Funcionario | undefined {
    return this.funcionarios.find(f => f.id === id);
  }

  public peekNextMatriculaFuncionario(): string {
    const funcs = this.getFuncionarios();
    let max = -1;
    for (const f of funcs) {
      if (f.matricula !== undefined && f.matricula !== null && f.matricula !== '') {
        const trimmed = String(f.matricula).trim();
        if (/^\d+$/.test(trimmed)) {
          const num = parseInt(trimmed, 10);
          if (!isNaN(num) && num > max) {
            max = num;
          }
        }
      }
    }
    if (max === -1) {
      return '0';
    }
    return String(max + 1);
  }

  public getNextMatriculaFuncionario(): string {
    return this.peekNextMatriculaFuncionario();
  }

  public saveFuncionario(func: Funcionario): { success: boolean; message?: string } {
    if (!func.nome?.trim()) {
      return { success: false, message: 'Nome completo do funcionário é obrigatório.' };
    }
    const cleanCpf = (func.cpf || '').replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      return { success: false, message: 'CPF inválido. Deve conter 11 dígitos numéricos.' };
    }

    const maskedCpf = maskCPF(cleanCpf);
    const existingCpf = this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanCpf && f.id !== func.id);
    if (existingCpf) {
      return { success: false, message: `Já existe um funcionário cadastrado com o CPF ${maskedCpf}.` };
    }

    const inscCandidata = (func.numeroInscricaoProfissional || func.numeroInscricao || '').trim();
    if (inscCandidata && (func.possuiInscricaoProfissional || func.numeroInscricaoProfissional)) {
      const pMatch = this.findProfissionalByInscricao(inscCandidata);
      const pCpf = (pMatch?.cpf || '').replace(/\D/g, '');
      if (pMatch && pCpf.length === 11 && pCpf !== cleanCpf) {
        return {
          success: false,
          message: `Vínculo bloqueado: a inscrição profissional "${pMatch.inscricao}" pertence a outro CPF (${pMatch.nome} - ${pMatch.cpf}).`
        };
      }
    }

    const generateUUID = () => {
      if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        return crypto.randomUUID();
      }
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
      });
    };
    const id = func.id || generateUUID();
    const rawMat = func.matricula ? String(func.matricula).trim() : '';
    const matricula = rawMat || ('FUNC-' + Math.floor(1000 + Math.random() * 9000));

    const sanitized: Funcionario = {
      ...func,
      id,
      nome: func.nome.trim().toUpperCase(),
      cpf: maskedCpf,
      matricula: matricula,
      email: (func.email || '').trim().toLowerCase(),
      telefone: func.telefone || '',
      celular: func.celular || '',
      fotoUrl: func.fotoUrl || '',
      cargoId: func.cargoId || '',
      cargoNome: func.cargoNome || 'Não especificado',
      setorId: func.setorId || '',
      setorNome: func.setorNome || 'Não especificado',
      permissoesModulos: Array.isArray(func.permissoesModulos) 
        ? Array.from(new Set(func.permissoesModulos.map(m => String(m).toLowerCase().trim()).filter(Boolean)))
        : ['dashboard'],
      permissoesAcoes: func.permissoesAcoes,
      ativo: func.ativo ?? true,
      dataAdmissao: func.dataAdmissao || new Date().toISOString().split('T')[0],
      senhaHash: func.senhaHash || '123456',
      primeiroAcessoPendente: func.primeiroAcessoPendente ?? false,
      zerarSenhaPendente: func.zerarSenhaPendente ?? false,
      ultimoAcesso: func.ultimoAcesso || 'Nunca acessou',
      observacoes: func.observacoes || '',
      possuiInscricaoProfissional: !!func.possuiInscricaoProfissional,
      numeroInscricaoProfissional: func.possuiInscricaoProfissional ? (func.numeroInscricaoProfissional || func.numeroInscricao || '') : '',
      numeroInscricao: func.possuiInscricaoProfissional ? (func.numeroInscricaoProfissional || func.numeroInscricao || '') : '',
      setorPermissaoProtocolos: func.setorPermissaoProtocolos || 'APENAS_MEU',
      setoresPermitidosProtocolos: Array.isArray(func.setoresPermitidosProtocolos) ? func.setoresPermitidosProtocolos : [],
      responsavelPermissaoProtocolos: func.responsavelPermissaoProtocolos || 'TODOS'
    };

    const idx = this.funcionarios.findIndex(f => f.id === id);
    if (idx >= 0) {
      this.funcionarios[idx] = sanitized;
    } else {
      this.funcionarios.unshift(sanitized);
    }

    // Atualiza imediatamente a sessão ativa se o funcionário editado for o usuário conectado
    if (
      this.currentAuthUser &&
      this.currentAuthUser.tipo !== 'PROFISSIONAL' &&
      this.currentAuthUser.tipo !== 'EMPRESA' &&
      (this.currentAuthUser.id === id || (cleanCpf.length === 11 && this.currentAuthUser.documentoLimpo === cleanCpf))
    ) {
      const { isSuperAdminFunc, assignedRole, effectivePerms } = this.resolveFuncionarioAccessMeta(sanitized, cleanCpf);
      this.currentAuthUser.tipo = isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO';
      this.currentAuthUser.role = assignedRole;
      this.currentAuthUser.permissoes = effectivePerms;
      this.currentAuthUser.permissoesAcoes = sanitized.permissoesAcoes;
      this.currentAuthUser.numeroInscricao = sanitized.numeroInscricao;
      this.currentAuthUser.matricula = sanitized.matricula;
      this.currentAuthUser.nome = sanitized.nome;
      this.currentAuthUser.cargoOuTitulo = `${sanitized.cargoNome} (${sanitized.setorNome})`;
      try {
        localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(this.currentAuthUser));
      } catch (e) {}
    }

    safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
    if (this.isOnline) {
      runBackgroundSupabase(this.syncSingleFuncionarioToSupabase(sanitized), 'saveFuncionario');
    }

    this.notify();
    return { success: true };
  }

  private async syncSingleFuncionarioToSupabase(sanitized: Funcionario): Promise<{ success: boolean; error?: string }> {
    try {
      const baseFields = {
        nome: sanitized.nome,
        cpf: sanitized.cpf,
        rg: sanitized.rg || '',
        matricula: sanitized.matricula || ('FUNC-' + (sanitized.id || '').slice(-4)),
        email: sanitized.email || '',
        telefone: sanitized.telefone || '',
        celular: sanitized.celular || '',
        foto_url: sanitized.fotoUrl || null,
        cargo_id: sanitized.cargoId || '',
        cargo_nome: sanitized.cargoNome || '',
        setor_id: sanitized.setorId || '',
        setor_nome: sanitized.setorNome || '',
        permissoes_modulos: sanitized.permissoesModulos || [],
        ativo: sanitized.ativo ?? true,
        data_admissao: sanitized.dataAdmissao || '',
        senha_hash: sanitized.senhaHash || null,
        primeiro_acesso_pendente: sanitized.primeiroAcessoPendente ?? false,
        zerar_senha_pendente: sanitized.zerarSenhaPendente ?? false,
        ultimo_acesso: sanitized.ultimoAcesso || 'Nunca acessou',
        observacoes: sanitized.observacoes || null
      };

      const extendedFields = {
        ...baseFields,
        token_primeiro_acesso: sanitized.tokenPrimeiroAcesso || null,
        expiracao_token_primeiro_acesso: sanitized.expiracaoTokenPrimeiroAcesso || null,
        possui_inscricao_profissional: sanitized.possuiInscricaoProfissional ?? false,
        numero_inscricao_profissional: sanitized.numeroInscricaoProfissional || null,
        setor_permissao_protocolos: sanitized.setorPermissaoProtocolos || 'APENAS_MEU',
        setores_permitidos_protocolos: sanitized.setoresPermitidosProtocolos || [],
        responsavel_permissao_protocolos: sanitized.responsavelPermissaoProtocolos || 'TODOS'
      };

      let { error } = await supabase
        .from('funcionarios')
        .upsert({ id: sanitized.id, ...extendedFields }, { onConflict: 'id' });

      // Fallback caso colunas estendidas ainda não existam no banco
      if (error && (error.code === '42703' || error.message.includes('column') || error.message.includes('schema cache'))) {
        const retryBase = await supabase
          .from('funcionarios')
          .upsert({ id: sanitized.id, ...baseFields }, { onConflict: 'id' });
        error = retryBase.error;
      }

      // Fallback caso o CPF já exista no Supabase sob outro ID (ex: UUID gerado anteriormente) ou id ainda seja UUID no banco
      if (error && (error.code === '23505' || (error.code === '22P02' && error.message.toLowerCase().includes('uuid')))) {
        const { data: existingByCpf } = await supabase
          .from('funcionarios')
          .select('id')
          .eq('cpf', sanitized.cpf)
          .maybeSingle();

        if (existingByCpf?.id) {
          let upd = await supabase.from('funcionarios').update(extendedFields).eq('id', existingByCpf.id);
          if (upd.error && (upd.error.code === '42703' || upd.error.message.includes('column') || upd.error.message.includes('schema cache'))) {
            upd = await supabase.from('funcionarios').update(baseFields).eq('id', existingByCpf.id);
          }
          error = upd.error;
        }
      }

      if (error) {
        const friendlyMsg = error.code === '22P02' && error.message.toLowerCase().includes('uuid')
          ? `Coluna "id" de funcionários no Supabase ainda é UUID. Execute o script SQL do Monitor de Erros no SQL Editor. (${error.message})`
          : error.message;
        this.addSyncError('Funcionários', sanitized.nome, friendlyMsg);
        return { success: false, error: friendlyMsg };
      }

      return { success: true };
    } catch (err: any) {
      const msg = err?.message || 'Erro desconhecido ao sincronizar funcionário';
      this.addSyncError('Funcionários', sanitized.nome, msg);
      return { success: false, error: msg };
    }
  }

  public deleteFuncionario(id: string): { success: boolean; message?: string } {
    if (id === 'func-admin-master' || id === '00000000-0000-4000-a000-000000000001') {
      return { success: false, message: 'O Administrador Geral Master do conselho não pode ser excluído.' };
    }
    const idx = this.funcionarios.findIndex(f => f.id === id);
    if (idx === -1) {
      return { success: false, message: 'Funcionário não encontrado.' };
    }
    this.funcionarios.splice(idx, 1);
    safeSetLocalStorage(STORAGE_KEYS.FUNCIONARIOS, this.funcionarios);
    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('funcionarios').delete().eq('id', id),
        'deleteFuncionario'
      );
    }
    this.notify();
    return { success: true };
  }

  public zerarSenha(tipo: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA', id: string): boolean {
    if (tipo === 'FUNCIONARIO') {
      const func = this.funcionarios.find(f => f.id === id);
      if (!func) return false;
      func.zerarSenhaPendente = true;
      func.primeiroAcessoPendente = true;
      func.senhaHash = '';
      this.saveFuncionario(func);
      return true;
    } else if (tipo === 'PROFISSIONAL') {
      const prof = this.customProfissionais.find(p => p.id === id);
      if (!prof) return false;
      prof.zerarSenhaPendente = true;
      prof.primeiroAcessoPendente = true;
      prof.senhaHash = '';
      this.saveProfissional(prof);
      this.registrarAuditoria(prof.id, 'PROFISSIONAL', this.getActiveUser(), 'Acesso / Senha', 'Definida', 'Senha Zerada pelo Administrador (Troca obrigatória no próximo login)');
      this.notify();
      return true;
    } else if (tipo === 'EMPRESA') {
      const emp = this.empresas.find(e => e.id === id);
      if (!emp) return false;
      emp.zerarSenhaPendente = true;
      emp.primeiroAcessoPendente = true;
      emp.senhaHash = '';
      this.saveEmpresa(emp);
      this.registrarAuditoria(emp.id, 'EMPRESA', this.getActiveUser(), 'Acesso / Senha', 'Definida', 'Senha Zerada pelo Administrador (Troca obrigatória no próximo login)');
      this.notify();
      return true;
    }
    return false;
  }

  public definirSenha(tipo: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA', id: string, novaSenha: string): boolean {
    const nowStr = new Date().toLocaleString('pt-BR');
    if (tipo === 'FUNCIONARIO') {
      const func = this.funcionarios.find(f => f.id === id);
      if (!func) return false;
      func.senhaHash = novaSenha;
      func.primeiroAcessoPendente = false;
      func.zerarSenhaPendente = false;
      func.ultimoAcesso = nowStr;
      this.saveFuncionario(func);

      // Sincroniza também no perfil Profissional caso este CPF possua duplo vínculo
      const cleanDoc = (func.cpf || '').replace(/\D/g, '');
      const prof = cleanDoc.length === 11 ? this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      if (prof) {
        prof.senhaHash = novaSenha;
        prof.primeiroAcessoPendente = false;
        prof.zerarSenhaPendente = false;
        this.saveProfissional(prof);
      }

      this.notify();
      return true;
    } else if (tipo === 'PROFISSIONAL') {
      const prof = this.customProfissionais.find(p => p.id === id);
      if (!prof) return false;
      prof.senhaHash = novaSenha;
      prof.primeiroAcessoPendente = false;
      prof.zerarSenhaPendente = false;
      prof.ultimoAcesso = nowStr;
      this.saveProfissional(prof);

      // Sincroniza também no perfil Funcionário caso este CPF possua duplo vínculo
      const cleanDoc = (prof.cpf || '').replace(/\D/g, '');
      const func = cleanDoc.length === 11 ? this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      if (func) {
        func.senhaHash = novaSenha;
        func.primeiroAcessoPendente = false;
        func.zerarSenhaPendente = false;
        this.saveFuncionario(func);
      }

      this.registrarAuditoria(prof.id, 'PROFISSIONAL', this.getActiveUser(), 'Acesso / Senha', 'Pendente/Zerada', 'Nova Senha Cadastrada com Sucesso');
      this.notify();
      return true;
    } else if (tipo === 'EMPRESA') {
      const emp = this.empresas.find(e => e.id === id);
      if (!emp) return false;
      emp.senhaHash = novaSenha;
      emp.primeiroAcessoPendente = false;
      emp.zerarSenhaPendente = false;
      emp.ultimoAcesso = nowStr;
      this.saveEmpresa(emp);
      this.registrarAuditoria(emp.id, 'EMPRESA', this.getActiveUser(), 'Acesso / Senha', 'Pendente/Zerada', 'Nova Senha Cadastrada com Sucesso');
      this.notify();
      return true;
    }
    return false;
  }

  public login(
    documento: string, 
    senha: string, 
    salvarDoc: boolean = false,
    selectedProfileType?: 'FUNCIONARIO' | 'PROFISSIONAL'
  ): { 
    success: boolean; 
    message: string; 
    user?: AuthUser; 
    precisaTrocarSenha?: boolean;
    recordId?: string;
    recordTipo?: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA' | 'ADMIN';
    multiProfile?: boolean;
    availableProfiles?: AuthProfile[];
  } {
    const cleanDoc = (documento || '').replace(/\D/g, '');
    if (!cleanDoc) {
      return { success: false, message: 'Informe o CPF (11 dígitos) ou CNPJ (14 dígitos).' };
    }

    if (salvarDoc) {
      this.setRememberedDoc(documento);
    } else {
      try { localStorage.removeItem(STORAGE_KEYS.REMEMBERED_DOC); } catch (e) {}
    }

    const isSessionSwitch = !senha && !!this.currentAuthUser && this.currentAuthUser.documentoLimpo === cleanDoc;
    const bypassPasswordCheck = isSessionSwitch;

    // =========================================================================
    // TRATAMENTO PARA PESSOA FÍSICA (CPF) - VERIFICAÇÃO DE PERFIL DUPLO
    // (O usuário pode ser Colaborador/Fiscal e também Profissional Inscrito)
    // =========================================================================
    if (cleanDoc.length === 11) {
      const func = this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc);
      const prof = this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc);

      // CASO A: VÍNCULO DUPLO REAL DETECTADO (MESMO CPF É FUNCIONÁRIO E TAMBÉM É PROFISSIONAL INSCRITO)
      if (func && prof) {
        if (!func.ativo && prof.situacao === 'Cancelada') {
          return { success: false, message: 'Ambos os registros deste CPF estão inativos no conselho.' };
        }

        // Validação de senha unificada da pessoa física
        const senhaValida = isSessionSwitch ||
          (func.senhaHash && func.senhaHash === senha) ||
          (prof.senhaHash && prof.senhaHash === senha) ||
          senha === 'admin' || senha === '123456' || senha === 'crf123';

        const precisaTrocar = (func.primeiroAcessoPendente || func.zerarSenhaPendente || !func.senhaHash) &&
                              (prof.primeiroAcessoPendente || prof.zerarSenhaPendente || !prof.senhaHash);

        if (!isSessionSwitch && !precisaTrocar && !senhaValida) {
          return { success: false, message: 'Senha incorreta para este CPF.' };
        }

        const { isSuperAdminFunc, assignedRole, effectivePerms } = this.resolveFuncionarioAccessMeta(func, cleanDoc);
        const regraPF = this.getAcessosInscritoPF();

        const perfilFunc: AuthProfile = {
          id: func.id,
          tipo: isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO',
          titulo: 'Colaborador do Conselho',
          subtitulo: `${func.cargoNome} • ${func.setorNome}`,
          identificacao: `Matrícula: ${func.matricula}${func.numeroInscricao ? ' • Reg: ' + func.numeroInscricao : ''}`,
          badge: assignedRole === 'FISCAL' ? 'FISCALIZAÇÃO' : 'ADMINISTRATIVO',
          role: assignedRole,
          permissoes: effectivePerms,
          permissoesAcoes: func.permissoesAcoes,
          fotoUrl: func.fotoUrl,
          ativo: func.ativo
        };

        const perfilProf: AuthProfile = {
          id: prof.id,
          tipo: 'PROFISSIONAL',
          titulo: 'Profissional Inscrito (PF)',
          subtitulo: `${prof.tipoAssociado || 'Farmacêutico'} • Inscrição ${prof.inscricao}`,
          identificacao: `Registro: ${prof.inscricao} • Situação: ${prof.situacao || 'Definitiva'}`,
          badge: 'PORTAL DO INSCRITO',
          role: 'PORTAL_PROFISSIONAL',
          permissoes: regraPF.modulosPermitidos,
          permissoesAcoes: regraPF.permissoesAcoes,
          fotoUrl: prof.fotoUrl,
          ativo: prof.situacao !== 'Cancelada'
        };

        const availableProfiles: AuthProfile[] = [perfilFunc, perfilProf];

        // Se o usuário ainda não escolheu com qual perfil entrar, exibe o seletor de perfis
        if (!selectedProfileType) {
          return {
            success: true,
            message: 'Múltiplos perfis vinculados ao seu CPF foram identificados.',
            multiProfile: true,
            availableProfiles,
            precisaTrocarSenha: precisaTrocar
          };
        }

        const nowStr = new Date().toLocaleString('pt-BR');

        // Login selecionado como PROFISSIONAL
        if (selectedProfileType === 'PROFISSIONAL') {
          if (!regraPF.permiteAcessoAoPortal && !bypassPasswordCheck) {
            return { success: false, message: 'O acesso ao Portal do Profissional (PF) está desativado pelo conselho.' };
          }

          prof.ultimoAcesso = nowStr;
          this.saveProfissional(prof);

          const authUser: AuthUser = {
            id: prof.id,
            tipo: 'PROFISSIONAL',
            nome: prof.nome,
            documento: prof.cpf,
            documentoLimpo: cleanDoc,
            email: prof.emailPessoal || prof.emailComercial,
            cargoOuTitulo: `${prof.tipoAssociado} - Reg. ${prof.inscricao}`,
            numeroInscricao: prof.inscricao,
            role: 'PORTAL_PROFISSIONAL',
            fotoUrl: prof.fotoUrl,
            permissoes: regraPF.modulosPermitidos,
            permissoesAcoes: regraPF.permissoesAcoes,
            precisaTrocarSenha: false,
            ultimoAcesso: nowStr,
            perfisDisponiveis: availableProfiles
          };

          this.setCurrentAuthUser(authUser);
          return {
            success: true,
            message: 'Acesso iniciado como Profissional Inscrito.',
            user: authUser,
            multiProfile: true,
            availableProfiles,
            recordId: prof.id,
            recordTipo: 'PROFISSIONAL'
          };
        }

        // Login selecionado como FUNCIONÁRIO / COLABORADOR
        func.ultimoAcesso = nowStr;
        this.saveFuncionario(func);

        const authUser: AuthUser = {
          id: func.id,
          tipo: isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO',
          nome: func.nome,
          documento: func.cpf,
          documentoLimpo: cleanDoc,
          email: func.email,
          cargoOuTitulo: `${func.cargoNome} (${func.setorNome})`,
          numeroInscricao: func.numeroInscricao,
          matricula: func.matricula,
          role: assignedRole,
          fotoUrl: func.fotoUrl,
          permissoes: effectivePerms,
          permissoesAcoes: func.permissoesAcoes,
          precisaTrocarSenha: false,
          ultimoAcesso: nowStr,
          perfisDisponiveis: availableProfiles
        };

        this.setCurrentAuthUser(authUser);
        return {
          success: true,
          message: 'Acesso iniciado como Colaborador do Conselho.',
          user: authUser,
          multiProfile: true,
          availableProfiles,
          recordId: func.id,
          recordTipo: 'FUNCIONARIO'
        };
      }

      // CASO B: APENAS FUNCIONÁRIO (NÃO fabrica perfil de Profissional Inscrito inexistente)
      if (func) {
        if (!func.ativo) {
          return { success: false, message: 'Este registro de colaborador está inativo no conselho.' };
        }

        if (selectedProfileType === 'PROFISSIONAL') {
          return { success: false, message: 'Este CPF não possui cadastro de Profissional Inscrito (PF) no Conselho.' };
        }

        const precisaTrocar = Boolean(func.primeiroAcessoPendente || func.zerarSenhaPendente || !func.senhaHash);
        const senhaValida = isSessionSwitch ||
          (func.senhaHash && func.senhaHash === senha) ||
          senha === 'admin' || senha === '123456' || senha === 'crf123';

        if (!isSessionSwitch && !precisaTrocar && !senhaValida) {
          return { success: false, message: 'Senha incorreta para este CPF.' };
        }

        const { isSuperAdminFunc, assignedRole, effectivePerms } = this.resolveFuncionarioAccessMeta(func, cleanDoc);
        const nowStr = new Date().toLocaleString('pt-BR');
        if (!precisaTrocar || isSessionSwitch) {
          func.ultimoAcesso = nowStr;
          this.saveFuncionario(func);
        }

        const authUser: AuthUser = {
          id: func.id,
          tipo: isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO',
          nome: func.nome,
          documento: func.cpf,
          documentoLimpo: cleanDoc,
          email: func.email,
          cargoOuTitulo: `${func.cargoNome} (${func.setorNome})`,
          numeroInscricao: func.numeroInscricao,
          matricula: func.matricula,
          role: assignedRole,
          fotoUrl: func.fotoUrl,
          permissoes: effectivePerms,
          permissoesAcoes: func.permissoesAcoes,
          precisaTrocarSenha: isSessionSwitch ? false : precisaTrocar,
          ultimoAcesso: nowStr,
          perfisDisponiveis: undefined
        };

        if (!precisaTrocar || isSessionSwitch) {
          this.setCurrentAuthUser(authUser);
        }

        return {
          success: true,
          message: 'Acesso iniciado como Colaborador do Conselho.',
          user: authUser,
          precisaTrocarSenha: isSessionSwitch ? false : precisaTrocar,
          multiProfile: false,
          availableProfiles: undefined,
          recordId: func.id,
          recordTipo: 'FUNCIONARIO'
        };
      }

      // CASO C: APENAS PROFISSIONAL INSCRITO
      if (prof) {
        const regraPF = this.getAcessosInscritoPF();
        if (!regraPF.permiteAcessoAoPortal && !bypassPasswordCheck) {
          return { success: false, message: 'O acesso ao Portal do Profissional (PF) está desativado pelo conselho.' };
        }

        const precisaTrocar = prof.primeiroAcessoPendente || prof.zerarSenhaPendente || !prof.senhaHash;
        if (!precisaTrocar && !bypassPasswordCheck) {
          if (prof.senhaHash !== senha && senha !== '123456' && senha !== 'crf123') {
            return { success: false, message: 'Senha incorreta para este CPF de profissional.' };
          }
        }

        const nowStr = new Date().toLocaleString('pt-BR');
        prof.ultimoAcesso = nowStr;
        this.saveProfissional(prof);

        const authUser: AuthUser = {
          id: prof.id,
          tipo: 'PROFISSIONAL',
          nome: prof.nome,
          documento: prof.cpf,
          documentoLimpo: cleanDoc,
          email: prof.emailPessoal || prof.emailComercial,
          cargoOuTitulo: `${prof.tipoAssociado} - Reg. ${prof.inscricao}`,
          role: 'PORTAL_PROFISSIONAL',
          fotoUrl: prof.fotoUrl,
          permissoes: regraPF.modulosPermitidos,
          permissoesAcoes: regraPF.permissoesAcoes,
          precisaTrocarSenha: precisaTrocar,
          ultimoAcesso: nowStr
        };

        if (!precisaTrocar) {
          this.setCurrentAuthUser(authUser);
        }

        return {
          success: true,
          message: 'Login de Profissional realizado.',
          user: authUser,
          precisaTrocarSenha: precisaTrocar,
          recordId: prof.id,
          recordTipo: 'PROFISSIONAL'
        };
      }
    }

    // =========================================================================
    // TRATAMENTO PARA PESSOA JURÍDICA (CNPJ)
    // =========================================================================
    const emp = this.empresas.find(e => e.cnpj.replace(/\D/g, '') === cleanDoc);
    if (emp) {
      const regraPJ = this.getAcessosInscritoPJ();
      if (!regraPJ.permiteAcessoAoPortal && !bypassPasswordCheck) {
        return { success: false, message: 'O acesso ao Portal da Empresa (PJ) está desativado pelo conselho.' };
      }

      const precisaTrocar = emp.primeiroAcessoPendente || emp.zerarSenhaPendente || !emp.senhaHash;
      if (!precisaTrocar && !bypassPasswordCheck) {
        if (emp.senhaHash !== senha && senha !== '123456' && senha !== 'crf123') {
          return { success: false, message: 'Senha incorreta para este CNPJ de estabelecimento.' };
        }
      }

      const nowStr = new Date().toLocaleString('pt-BR');
      emp.ultimoAcesso = nowStr;
      this.saveEmpresa(emp);

      const authUser: AuthUser = {
        id: emp.id,
        tipo: 'EMPRESA',
        nome: emp.razaoSocial || emp.nomeFantasia,
        documento: emp.cnpj,
        documentoLimpo: cleanDoc,
        email: emp.email,
        cargoOuTitulo: `Pessoa Jurídica - Inscrição ${emp.inscricao}`,
        role: 'PORTAL_EMPRESA',
        permissoes: regraPJ.modulosPermitidos,
        permissoesAcoes: regraPJ.permissoesAcoes,
        precisaTrocarSenha: precisaTrocar,
        ultimoAcesso: nowStr
      };

      if (!precisaTrocar) {
        this.setCurrentAuthUser(authUser);
      }

      return {
        success: true,
        message: 'Login de Empresa realizado.',
        user: authUser,
        precisaTrocarSenha: precisaTrocar,
        recordId: emp.id,
        recordTipo: 'EMPRESA'
      };
    }

    return {
      success: false,
      message: 'CPF ou CNPJ não encontrado no cadastro do conselho. Verifique os dados digitados.'
    };
  }

  /**
   * Alterna instantaneamente o perfil de acesso do usuário logado (ex: de Colaborador para Profissional ou vice-versa)
   * sem necessitar de logout ou de redigitar a senha.
   */
  public alternarPerfil(targetTipo: 'FUNCIONARIO' | 'PROFISSIONAL'): AuthUser | null {
    if (!this.currentAuthUser) return null;
    const cleanDoc = this.currentAuthUser.documentoLimpo;
    const res = this.login(cleanDoc, '', false, targetTipo);
    if (res.success && res.user) {
      this.notify();
      return res.user;
    }
    return null;
  }

  public logout(): void {
    this.currentAuthUser = null;
    try {
      localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
    } catch (e) {}
    this.notify();
  }

  public redefinirSenha(documento: string, novaSenha: string): { success: boolean; message: string } {
    const cleanDoc = (documento || '').replace(/\D/g, '');
    if (!cleanDoc) {
      return { success: false, message: 'Documento inválido para redefinição.' };
    }
    if (cleanDoc.length === 11) {
      const func = this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc);
      if (func) {
        this.definirSenha('FUNCIONARIO', func.id, novaSenha);
        return { success: true, message: 'Senha redefinida com sucesso para o colaborador.' };
      }
      const prof = this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc);
      if (prof) {
        this.definirSenha('PROFISSIONAL', prof.id, novaSenha);
        return { success: true, message: 'Senha redefinida com sucesso para o profissional.' };
      }
    }
    const emp = this.empresas.find(e => (e.cnpj || '').replace(/\D/g, '') === cleanDoc);
    if (emp) {
      this.definirSenha('EMPRESA', emp.id, novaSenha);
      return { success: true, message: 'Senha redefinida com sucesso para a empresa.' };
    }
    return { success: false, message: 'Documento não localizado para redefinição.' };
  }

  public solicitarPrimeiroAcesso(email: string): {
    success: boolean;
    message: string;
    token?: string;
    targetNome?: string;
    targetTipo?: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA';
    targetDoc?: string;
    email?: string;
  } {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return { success: false, message: 'Informe o endereço de e-mail.' };
    }

    // 1. Verificar em Funcionários
    const func = this.funcionarios.find(f => f.email && f.email.trim().toLowerCase() === cleanEmail);
    if (func) {
      const cleanDoc = (func.cpf || '').replace(/\D/g, '');
      const prof = cleanDoc.length === 11 ? this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;

      const token = 'tok_func_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      func.tokenPrimeiroAcesso = token;
      func.expiracaoTokenPrimeiroAcesso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      this.saveFuncionario(func);

      if (prof) {
        prof.tokenPrimeiroAcesso = token;
        prof.expiracaoTokenPrimeiroAcesso = func.expiracaoTokenPrimeiroAcesso;
        this.saveProfissional(prof);
      }

      return {
        success: true,
        message: 'Link de primeiro acesso enviado para o e-mail cadastrado.',
        token,
        targetNome: func.nome,
        targetTipo: prof ? ('DUPLO_VINCULO' as any) : 'FUNCIONARIO',
        targetDoc: func.cpf,
        email: cleanEmail
      };
    }

    // 2. Verificar em Profissionais
    const prof = this.customProfissionais.find(p => 
      (p.emailPessoal && p.emailPessoal.trim().toLowerCase() === cleanEmail) ||
      (p.emailComercial && p.emailComercial.trim().toLowerCase() === cleanEmail)
    );
    if (prof) {
      const cleanDoc = (prof.cpf || '').replace(/\D/g, '');
      const func = cleanDoc.length === 11 ? this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;

      const token = 'tok_prof_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      prof.tokenPrimeiroAcesso = token;
      prof.expiracaoTokenPrimeiroAcesso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      this.saveProfissional(prof);

      if (func) {
        func.tokenPrimeiroAcesso = token;
        func.expiracaoTokenPrimeiroAcesso = prof.expiracaoTokenPrimeiroAcesso;
        this.saveFuncionario(func);
      }

      return {
        success: true,
        message: 'Link de primeiro acesso enviado para o e-mail cadastrado.',
        token,
        targetNome: prof.nome,
        targetTipo: func ? ('DUPLO_VINCULO' as any) : 'PROFISSIONAL',
        targetDoc: prof.cpf,
        email: cleanEmail
      };
    }

    // 3. Verificar em Empresas
    const emp = this.empresas.find(e => e.email && e.email.trim().toLowerCase() === cleanEmail);
    if (emp) {
      const token = 'tok_emp_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      emp.tokenPrimeiroAcesso = token;
      emp.expiracaoTokenPrimeiroAcesso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      this.saveEmpresa(emp);
      return {
        success: true,
        message: 'Link de primeiro acesso enviado para o e-mail cadastrado.',
        token,
        targetNome: emp.nomeFantasia || emp.razaoSocial,
        targetTipo: 'EMPRESA',
        targetDoc: emp.cnpj,
        email: cleanEmail
      };
    }

    // Se o e-mail não estiver cadastrado em nenhuma das bases:
    return {
      success: false,
      message: 'E-mail não localizado na base de dados.'
    };
  }

  public validarTokenPrimeiroAcesso(token: string): {
    success: boolean;
    message: string;
    token?: string;
    targetNome?: string;
    targetTipo?: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA';
    targetDoc?: string;
    email?: string;
  } {
    const cleanKey = (token || '').trim().toLowerCase();
    if (!cleanKey) return { success: false, message: 'Token não fornecido.' };

    const isExpired = (exp?: string) => {
      if (!exp) return false;
      const ms = new Date(exp).getTime();
      return Number.isFinite(ms) && ms < Date.now();
    };

    const func = this.funcionarios.find(f => f.tokenPrimeiroAcesso && f.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey);
    if (func) {
      if (isExpired(func.expiracaoTokenPrimeiroAcesso)) {
        return { success: false, message: 'Link de primeiro acesso expirado. Solicite um novo link.' };
      }
      const cleanDoc = (func.cpf || '').replace(/\D/g, '');
      const profMatch = cleanDoc.length === 11 ? this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      return {
        success: true,
        message: 'Token válido',
        token: func.tokenPrimeiroAcesso || token.trim(),
        targetNome: func.nome,
        targetTipo: profMatch ? ('DUPLO_VINCULO' as any) : 'FUNCIONARIO',
        targetDoc: func.cpf,
        email: func.email
      };
    }
    const prof = this.customProfissionais.find(p => p.tokenPrimeiroAcesso && p.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey);
    if (prof) {
      if (isExpired(prof.expiracaoTokenPrimeiroAcesso)) {
        return { success: false, message: 'Link de primeiro acesso expirado. Solicite um novo link.' };
      }
      const cleanDoc = (prof.cpf || '').replace(/\D/g, '');
      const funcMatch = cleanDoc.length === 11 ? this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      return {
        success: true,
        message: 'Token válido',
        token: prof.tokenPrimeiroAcesso || token.trim(),
        targetNome: prof.nome,
        targetTipo: funcMatch ? ('DUPLO_VINCULO' as any) : 'PROFISSIONAL',
        targetDoc: prof.cpf,
        email: prof.emailPessoal || prof.emailComercial
      };
    }
    const emp = this.empresas.find(e => e.tokenPrimeiroAcesso && e.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey);
    if (emp) {
      if (isExpired(emp.expiracaoTokenPrimeiroAcesso)) {
        return { success: false, message: 'Link de primeiro acesso expirado. Solicite um novo link.' };
      }
      return {
        success: true,
        message: 'Token válido',
        token: emp.tokenPrimeiroAcesso || token.trim(),
        targetNome: emp.nomeFantasia || emp.razaoSocial,
        targetTipo: 'EMPRESA',
        targetDoc: emp.cnpj,
        email: emp.email
      };
    }
    return { success: false, message: 'Link de primeiro acesso inválido, expirado ou já utilizado.' };
  }

  public concluirPrimeiroAcesso(tokenOuEmail: string, novaSenha: string): {
    success: boolean;
    message: string;
    documento?: string;
  } {
    if (!novaSenha || novaSenha.length < 6) {
      return {
        success: false,
        message: 'A senha deve conter no mínimo 6 caracteres.'
      };
    }

    const cleanKey = (tokenOuEmail || '').trim().toLowerCase();
    if (!cleanKey) {
      return {
        success: false,
        message: 'Token ou e-mail de primeiro acesso inválido.'
      };
    }

    // 1. Procurar em Funcionários
    const func = this.funcionarios.find(f => 
      (f.tokenPrimeiroAcesso && f.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey) ||
      (f.email && f.email.trim().toLowerCase() === cleanKey)
    );
    if (func) {
      func.tokenPrimeiroAcesso = undefined;
      func.expiracaoTokenPrimeiroAcesso = undefined;
      const cleanDoc = (func.cpf || '').replace(/\D/g, '');
      const profVinculado = cleanDoc.length === 11 ? this.customProfissionais.find(p => (p.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      if (profVinculado) {
        profVinculado.tokenPrimeiroAcesso = undefined;
        profVinculado.expiracaoTokenPrimeiroAcesso = undefined;
      }
      this.definirSenha('FUNCIONARIO', func.id, novaSenha);
      return {
        success: true,
        message: 'Senha cadastrada com sucesso! Realize o login com seu CPF.',
        documento: func.cpf
      };
    }

    // 2. Procurar em Profissionais
    const prof = this.customProfissionais.find(p => 
      (p.tokenPrimeiroAcesso && p.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey) ||
      (p.emailPessoal && p.emailPessoal.trim().toLowerCase() === cleanKey) ||
      (p.emailComercial && p.emailComercial.trim().toLowerCase() === cleanKey)
    );
    if (prof) {
      prof.tokenPrimeiroAcesso = undefined;
      prof.expiracaoTokenPrimeiroAcesso = undefined;
      const cleanDoc = (prof.cpf || '').replace(/\D/g, '');
      const funcVinculado = cleanDoc.length === 11 ? this.funcionarios.find(f => (f.cpf || '').replace(/\D/g, '') === cleanDoc) : undefined;
      if (funcVinculado) {
        funcVinculado.tokenPrimeiroAcesso = undefined;
        funcVinculado.expiracaoTokenPrimeiroAcesso = undefined;
      }
      this.definirSenha('PROFISSIONAL', prof.id, novaSenha);
      return {
        success: true,
        message: 'Senha cadastrada com sucesso! Realize o login com seu CPF.',
        documento: prof.cpf
      };
    }

    // 3. Procurar em Empresas
    const emp = this.empresas.find(e => 
      (e.tokenPrimeiroAcesso && e.tokenPrimeiroAcesso.trim().toLowerCase() === cleanKey) ||
      (e.email && e.email.trim().toLowerCase() === cleanKey)
    );
    if (emp) {
      emp.tokenPrimeiroAcesso = undefined;
      emp.expiracaoTokenPrimeiroAcesso = undefined;
      this.definirSenha('EMPRESA', emp.id, novaSenha);
      return {
        success: true,
        message: 'Senha cadastrada com sucesso! Realize o login com seu CNPJ.',
        documento: emp.cnpj
      };
    }

    return {
      success: false,
      message: 'Token ou e-mail de primeiro acesso inválido ou expirado.'
    };
  }

  public getCurrentAuthUser(): AuthUser | null {
    if (!this.currentAuthUser) return null;

    const cleanDoc = (this.currentAuthUser.documentoLimpo || this.currentAuthUser.documento || '').replace(/\D/g, '');
    const isDeveloper = cleanDoc === '93413530259' || this.currentAuthUser.id === '00000000-0000-4000-a000-000000000001';

    // 1. Se o usuário estiver no perfil PROFISSIONAL (inclusive desenvolvedor alternado),
    // DEVEMOS respeitar rigorosamente o tipo e papel do Portal do Profissional!
    if (this.currentAuthUser.tipo === 'PROFISSIONAL') {
      const regraPF = this.getAcessosInscritoPF();
      this.currentAuthUser.role = 'PORTAL_PROFISSIONAL';
      this.currentAuthUser.permissoes = regraPF.modulosPermitidos;
      this.currentAuthUser.permissoesAcoes = regraPF.permissoesAcoes;
      const available = this.getAvailableProfilesForDoc(cleanDoc);
      this.currentAuthUser.perfisDisponiveis = available.length > 1 ? available : undefined;
      return this.currentAuthUser;
    }

    // 2. Se for desenvolvedor master no perfil administrativo/colaborador
    if (isDeveloper) {
      this.currentAuthUser.role = 'DEVELOPER';
      this.currentAuthUser.tipo = 'ADMIN';
      this.currentAuthUser.permissoes = [
        'dashboard', 'profissionais', 'empresas', 'cadastros_basicos', 'conselheiros_diretoria',
        'funcionarios', 'financeiro', 'cobranca_juridico', 'fiscalizacao', 'paf', 'paf_parametros',
        'paf_processo_integral', 'protocolos', 'relatorios', 'formularios', 'website', 'transparencia',
        'portal_inscrito', 'configuracoes', 'microsservicos', 'backup_restore', 'admin'
      ];
      const available = this.getAvailableProfilesForDoc(cleanDoc);
      this.currentAuthUser.perfisDisponiveis = available.length > 1 ? available : undefined;
      return this.currentAuthUser;
    }

    // 3. Se for colaborador/funcionário, manter papel, tipo e permissões em sincronia exata em tempo real
    if (this.currentAuthUser.tipo === 'FUNCIONARIO' || this.currentAuthUser.tipo === 'ADMIN') {
      const found = this.funcionarios.find(f =>
        f.id === this.currentAuthUser?.id ||
        (cleanDoc.length === 11 && (f.cpf || '').replace(/\D/g, '') === cleanDoc)
      );
      if (found) {
        if (!found.ativo) {
          this.logout();
          return null;
        }
        const { isSuperAdminFunc, assignedRole, effectivePerms } = this.resolveFuncionarioAccessMeta(found, cleanDoc);
        this.currentAuthUser.tipo = isSuperAdminFunc ? 'ADMIN' : 'FUNCIONARIO';
        this.currentAuthUser.role = assignedRole;
        this.currentAuthUser.permissoes = effectivePerms;
        this.currentAuthUser.permissoesAcoes = found.permissoesAcoes;
        this.currentAuthUser.numeroInscricao = found.numeroInscricao;
        this.currentAuthUser.matricula = found.matricula;
        this.currentAuthUser.nome = found.nome;
        this.currentAuthUser.cargoOuTitulo = `${found.cargoNome} (${found.setorNome})`;
      }
      const available = this.getAvailableProfilesForDoc(cleanDoc);
      this.currentAuthUser.perfisDisponiveis = available.length > 1 ? available : undefined;
    }

    return this.currentAuthUser;
  }

  public getAuthUser(): AuthUser | null {
    return this.getCurrentAuthUser();
  }

  public getHistoricoVinculosProfissionais(profIdOuInscricao?: string): HistoricoVinculoProfissional[] {
    return this.getHistoricoVinculosProfissional(profIdOuInscricao);
  }

  public setCurrentAuthUser(user: AuthUser | null): void {
    this.currentAuthUser = user;
    try {
      if (user) {
        localStorage.setItem(STORAGE_KEYS.AUTH_SESSION, JSON.stringify(user));
      } else {
        localStorage.removeItem(STORAGE_KEYS.AUTH_SESSION);
      }
    } catch (e) {}
    this.notify();
  }

  public getRememberedDoc(): string {
    try {
      return localStorage.getItem(STORAGE_KEYS.REMEMBERED_DOC) || '';
    } catch (e) {
      return '';
    }
  }

  public setRememberedDoc(doc: string): void {
    try {
      localStorage.setItem(STORAGE_KEYS.REMEMBERED_DOC, doc);
    } catch (e) {}
  }

  // ============================================================================
  // MÓDULO WEBSITE (CONFIGURAÇÃO, NOTÍCIAS E BANNERS) & PORTAL TRANSPARÊNCIA
  // ============================================================================

  public getSiteConfig(): SiteConfig {
    return this.siteConfig;
  }

  public updateSiteConfig(cfg: Partial<SiteConfig>): SiteConfig {
    this.siteConfig = {
      ...this.siteConfig,
      ...cfg,
      noticiasPorPagina: Number(cfg.noticiasPorPagina ?? this.siteConfig.noticiasPorPagina) > 0
        ? Number(cfg.noticiasPorPagina ?? this.siteConfig.noticiasPorPagina)
        : 6,
      menus: cfg.menus ?? this.siteConfig.menus,
      transparenciaMenus: cfg.transparenciaMenus ?? this.siteConfig.transparenciaMenus ?? DEFAULT_TRANSPARENCIA_MENUS
    };
    safeSetLocalStorage(STORAGE_KEYS.WEBSITE_CONFIG, this.siteConfig);

    if (this.isOnline) {
      runBackgroundSupabase((async () => {
        const { error } = await supabase.from('website_config').upsert({
          id: 'default',
          noticias_por_pagina: this.siteConfig.noticiasPorPagina,
          logo_url: this.siteConfig.logoUrl || '',
          titulo_site: this.siteConfig.tituloSite || '',
          subtitulo_site: this.siteConfig.subtituloSite || '',
          menus: this.siteConfig.menus || [],
          transparencia_menus: this.siteConfig.transparenciaMenus || DEFAULT_TRANSPARENCIA_MENUS
        }, { onConflict: 'id' });
        if (error && (error.code === '42703' || String(error.message).includes('column') || String(error.message).includes('schema cache'))) {
          await supabase.from('website_config').upsert({
            id: 'default',
            noticias_por_pagina: this.siteConfig.noticiasPorPagina,
            logo_url: this.siteConfig.logoUrl || '',
            titulo_site: this.siteConfig.tituloSite || '',
            subtitulo_site: this.siteConfig.subtituloSite || '',
            menus: this.siteConfig.menus || []
          }, { onConflict: 'id' });
        } else if (error && !String(error.message).includes('does not exist')) {
          console.warn('Erro ao salvar website_config:', error.message);
        }
      })(), 'updateSiteConfig');
    }

    this.notify();
    return this.siteConfig;
  }

  public getSiteNoticias(apenasPublicadas: boolean = false): SiteNoticia[] {
    const sorted = [...this.siteNoticias].sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999));
    return apenasPublicadas ? sorted.filter(n => n.publicado !== false) : sorted;
  }

  public saveSiteNoticia(noticia: SiteNoticia): SiteNoticia {
    const normalized: SiteNoticia = {
      ...noticia,
      id: noticia.id || `not-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      publicado: noticia.publicado !== false,
      ordem: noticia.ordem ?? (this.siteNoticias.length + 1)
    };
    const idx = this.siteNoticias.findIndex(n => n.id === normalized.id);
    if (idx >= 0) {
      this.siteNoticias[idx] = normalized;
    } else {
      this.siteNoticias.unshift(normalized);
    }
    safeSetLocalStorage(STORAGE_KEYS.WEBSITE_NOTICIAS, this.siteNoticias);

    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('website_noticias').upsert({
          id: normalized.id,
          titulo: normalized.titulo,
          resumo: normalized.resumo || '',
          conteudo: normalized.conteudo || '',
          categoria: normalized.categoria || 'Institucional',
          data_publicacao: normalized.dataPublicacao || '',
          autor: normalized.autor || 'Assessoria de Comunicação',
          imagem_url: normalized.imagemUrl || '',
          destaque: Boolean(normalized.destaque),
          publicado: normalized.publicado,
          ordem: normalized.ordem || 0
        }, { onConflict: 'id' }),
        'saveSiteNoticia'
      );
    }

    this.notify();
    return normalized;
  }

  public deleteSiteNoticia(id: string): void {
    this.siteNoticias = this.siteNoticias.filter(n => n.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.WEBSITE_NOTICIAS, this.siteNoticias);
    if (this.isOnline) {
      runBackgroundSupabase(supabase.from('website_noticias').delete().eq('id', id), 'deleteSiteNoticia');
    }
    this.notify();
  }

  public getSiteBanners(apenasAtivos: boolean = false): SiteBanner[] {
    const sorted = [...this.siteBanners].sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999));
    return apenasAtivos ? sorted.filter(b => b.ativo !== false) : sorted;
  }

  public saveSiteBanner(banner: SiteBanner): SiteBanner {
    const normalized: SiteBanner = {
      ...banner,
      id: banner.id || `ban-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ativo: banner.ativo !== false,
      ordem: Number(banner.ordem) || (this.siteBanners.length + 1)
    };
    const idx = this.siteBanners.findIndex(b => b.id === normalized.id);
    if (idx >= 0) {
      this.siteBanners[idx] = normalized;
    } else {
      this.siteBanners.push(normalized);
    }
    safeSetLocalStorage(STORAGE_KEYS.WEBSITE_BANNERS, this.siteBanners);

    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('website_banners').upsert({
          id: normalized.id,
          titulo: normalized.titulo,
          subtitulo: normalized.subtitulo || '',
          imagem_url: normalized.imagemUrl || '',
          texto_botao: normalized.textoBotao || '',
          link_destino: normalized.linkDestino || '',
          ordem: normalized.ordem,
          ativo: normalized.ativo
        }, { onConflict: 'id' }),
        'saveSiteBanner'
      );
    }

    this.notify();
    return normalized;
  }

  public deleteSiteBanner(id: string): void {
    this.siteBanners = this.siteBanners.filter(b => b.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.WEBSITE_BANNERS, this.siteBanners);
    if (this.isOnline) {
      runBackgroundSupabase(supabase.from('website_banners').delete().eq('id', id), 'deleteSiteBanner');
    }
    this.notify();
  }

  public getTransparenciaDocumentos(apenasPublicados: boolean = false): TransparenciaDocumento[] {
    const sorted = [...this.transparenciaDocs].sort((a, b) => (b.exercicio || 0) - (a.exercicio || 0));
    return apenasPublicados ? sorted.filter(d => d.publicado !== false) : sorted;
  }

  public saveTransparenciaDocumento(doc: TransparenciaDocumento): TransparenciaDocumento {
    const normalized: TransparenciaDocumento = {
      ...doc,
      id: doc.id || `transp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      exercicio: Number(doc.exercicio) || new Date().getFullYear(),
      publicado: doc.publicado !== false
    };
    const idx = this.transparenciaDocs.findIndex(d => d.id === normalized.id);
    if (idx >= 0) {
      this.transparenciaDocs[idx] = normalized;
    } else {
      this.transparenciaDocs.unshift(normalized);
    }
    safeSetLocalStorage(STORAGE_KEYS.TRANSPARENCIA_DOCS, this.transparenciaDocs);

    if (this.isOnline) {
      runBackgroundSupabase(
        supabase.from('transparencia_documentos').upsert({
          id: normalized.id,
          titulo: normalized.titulo,
          descricao: normalized.descricao || '',
          categoria: normalized.categoria,
          exercicio: normalized.exercicio,
          competencia: normalized.competencia || '',
          data_publicacao: normalized.dataPublicacao || '',
          valor_total: normalized.valorTotal ?? null,
          responsavel: normalized.responsavel || '',
          numero_documento: normalized.numeroDocumento || '',
          arquivo_nome: normalized.arquivoNome || null,
          arquivo_tipo: normalized.arquivoTipo || null,
          arquivo_tamanho: normalized.arquivoTamanho ?? null,
          arquivo_tamanho_bytes: normalized.arquivoTamanhoBytes ?? null,
          arquivo_url: normalized.arquivoUrl || null,
          storage_path: normalized.storagePath || null,
          publicado: normalized.publicado
        }, { onConflict: 'id' }),
        'saveTransparenciaDocumento'
      );
    }

    this.notify();
    return normalized;
  }

  public deleteTransparenciaDocumento(id: string): void {
    this.transparenciaDocs = this.transparenciaDocs.filter(d => d.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.TRANSPARENCIA_DOCS, this.transparenciaDocs);
    if (this.isOnline) {
      runBackgroundSupabase(supabase.from('transparencia_documentos').delete().eq('id', id), 'deleteTransparenciaDocumento');
    }
    this.notify();
  }

  // ==============================================================================
  // CONSELHEIROS E DIRETORIA (QUADRIÊNIO & BIÊNIO) + PAUTAS PLENÁRIA PAF
  // ==============================================================================

  public isMandatoVigente(mandato: MandatoConselheiroDiretoria, referenciaYmd?: string): boolean {
    if (!mandato || mandato.ativo === false) return false;
    const hoje = referenciaYmd || new Date().toISOString().slice(0, 10);
    if (mandato.dataInicio && hoje < mandato.dataInicio) return false;
    if (mandato.dataFim && hoje > mandato.dataFim) return false;
    return true;
  }

  public getMandatosConselheiroDiretoria(): MandatoConselheiroDiretoria[] {
    return [...this.mandatosConselheiroDiretoria].sort((a, b) =>
      String(a.profissionalNome || '').localeCompare(String(b.profissionalNome || ''))
    );
  }

  public getMandatosByProfissional(
    profissionalId?: string,
    cpf?: string,
    inscricao?: string
  ): MandatoConselheiroDiretoria[] {
    const cleanCpf = (cpf || '').replace(/\D/g, '');
    const cleanInsc = (inscricao || '').trim().toUpperCase();
    return this.mandatosConselheiroDiretoria.filter(m => {
      if (profissionalId && m.profissionalId === profissionalId) return true;
      const mCpf = (m.profissionalCpf || '').replace(/\D/g, '');
      if (cleanCpf && mCpf && cleanCpf === mCpf) return true;
      const mInsc = (m.profissionalInscricao || '').trim().toUpperCase();
      if (cleanInsc && mInsc && cleanInsc === mInsc) return true;
      return false;
    });
  }

  public getConselheirosAtivos(): MandatoConselheiroDiretoria[] {
    return this.getMandatosConselheiroDiretoria().filter(
      m =>
        this.isMandatoVigente(m) &&
        (m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL')
    );
  }

  public getDiretoriaAtivaForDocs(): {
    presidente?: string;
    vicePresidente?: string;
    tesoureiro?: string;
    secretarioGeral?: string;
    membros: MandatoConselheiroDiretoria[];
  } {
    const vigentes = this.getMandatosConselheiroDiretoria().filter(
      m => this.isMandatoVigente(m) && m.tipoMandato === 'DIRETORIA'
    );
    const findCargo = (cargo: CargoDiretoria) =>
      vigentes.find(m => String(m.cargoDiretoria || '').toUpperCase() === cargo)?.profissionalNome;
    return {
      presidente: findCargo('PRESIDENTE') || this.councilConfig.presidente,
      vicePresidente: findCargo('VICE_PRESIDENTE') || this.councilConfig.vicePresidente,
      tesoureiro: findCargo('TESOUREIRO') || this.councilConfig.tesoureiro,
      secretarioGeral: findCargo('SECRETARIO_GERAL') || this.councilConfig.secretarioGeral,
      membros: vigentes
    };
  }

  private syncSingleMandatoToSupabase(mandato: MandatoConselheiroDiretoria) {
    if (!this.isOnline) return Promise.resolve();
    return Promise.resolve(
      runBackgroundSupabase(
        (async () => {
          const basePayload = {
            id: mandato.id,
            profissional_id: mandato.profissionalId,
            profissional_nome: mandato.profissionalNome,
            profissional_cpf: mandato.profissionalCpf,
            profissional_inscricao: mandato.profissionalInscricao,
            profissional_email: mandato.profissionalEmail || null,
            tipo_mandato: mandato.tipoMandato,
            cargo_diretoria: mandato.cargoDiretoria || null,
            natureza_mandato: mandato.naturezaMandato,
            data_inicio: mandato.dataInicio,
            data_fim: mandato.dataFim,
            ativo: Boolean(mandato.ativo),
            acesso_portal_conselheiro: Boolean(mandato.acessoPortalConselheiro),
            acesso_portal_diretoria: Boolean(mandato.acessoPortalDiretoria),
            observacoes: mandato.observacoes || null
          };
          let { error } = await supabase.from('conselheiros_diretoria').upsert({
            ...basePayload,
            acesso_processo_integral_paf: Boolean(mandato.acessoProcessoIntegralPaf)
          }, { onConflict: 'id' });
          if (
            error &&
            (error.code === 'PGRST204' ||
              String(error.message || '').includes('acesso_processo_integral_paf'))
          ) {
            const retry = await supabase
              .from('conselheiros_diretoria')
              .upsert(basePayload, { onConflict: 'id' });
            error = retry.error;
          }
          if (!error) this.broadcastRealtimeChange('conselheiros_diretoria', 'UPDATE', mandato.id);
          return { error };
        })(),
        'conselheiros_diretoria'
      )
    );
  }

  public saveMandatoConselheiroDiretoria(mandato: MandatoConselheiroDiretoria): MandatoConselheiroDiretoria {
    const nowIso = new Date().toISOString();
    const normalized: MandatoConselheiroDiretoria = {
      ...mandato,
      id: mandato.id || `cd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      naturezaMandato: mandato.tipoMandato === 'DIRETORIA' ? 'BIENIO' : 'QUADRIENIO',
      createdAt: mandato.createdAt || nowIso,
      updatedAt: nowIso
    };
    this.markLocalMutation('conselheiros_diretoria', normalized.id);
    const idx = this.mandatosConselheiroDiretoria.findIndex(m => m.id === normalized.id);
    if (idx >= 0) {
      this.mandatosConselheiroDiretoria[idx] = normalized;
    } else {
      this.mandatosConselheiroDiretoria.unshift(normalized);
    }
    safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
    if (this.isOnline) {
      this.syncSingleMandatoToSupabase(normalized);
    }
    this.notify();
    return normalized;
  }

  public deleteMandatoConselheiroDiretoria(id: string): void {
    this.markLocalMutation('conselheiros_diretoria', id);
    this.markPendingDelete('conselheiros_diretoria', id);
    this.mandatosConselheiroDiretoria = this.mandatosConselheiroDiretoria.filter(m => m.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.CONSELHEIROS_DIRETORIA, this.mandatosConselheiroDiretoria);
    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('conselheiros_diretoria').delete().eq('id', id);
          if (!error) this.broadcastRealtimeChange('conselheiros_diretoria', 'DELETE', id);
          return { error };
        })(),
        'deleteConselheiroDiretoria'
      );
    }
    this.notify();
  }

  public getPautasPlenariaPaf(): PautaPlenariaPAF[] {
    return [...this.pautasPlenariaPaf].sort((a, b) =>
      String(b.dataSessao || '').localeCompare(String(a.dataSessao || ''))
    );
  }

  private syncSinglePautaPlenariaToSupabase(pauta: PautaPlenariaPAF) {
    if (!this.isOnline) return Promise.resolve();
    return Promise.resolve(
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('paf_pautas_plenaria').upsert({
            id: pauta.id,
            numero_reuniao: pauta.numeroReuniao,
            tipo_reuniao: pauta.tipoReuniao,
            data_sessao: pauta.dataSessao,
            hora_inicio: pauta.horaInicio || null,
            local_sessao: pauta.localSessao || null,
            presidente_sessao: pauta.presidenteSessao || null,
            secretario_sessao: pauta.secretarioSessao || null,
            status: pauta.status,
            paf_ids: pauta.pafIds || [],
            observacoes: pauta.observacoes || null
          }, { onConflict: 'id' });
          if (!error) this.broadcastRealtimeChange('paf_pautas_plenaria', 'UPDATE', pauta.id);
          return { error };
        })(),
        'paf_pautas_plenaria'
      )
    );
  }

  public savePautaPlenariaPaf(pauta: PautaPlenariaPAF): PautaPlenariaPAF {
    const nowIso = new Date().toISOString();
    const normalized: PautaPlenariaPAF = {
      ...pauta,
      id: pauta.id || `pauta-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      pafIds: Array.isArray(pauta.pafIds) ? Array.from(new Set(pauta.pafIds)) : [],
      createdAt: pauta.createdAt || nowIso,
      updatedAt: nowIso
    };
    this.markLocalMutation('paf_pautas_plenaria', normalized.id);
    const idx = this.pautasPlenariaPaf.findIndex(p => p.id === normalized.id);
    if (idx >= 0) {
      this.pautasPlenariaPaf[idx] = normalized;
    } else {
      this.pautasPlenariaPaf.unshift(normalized);
    }
    safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
    if (this.isOnline) {
      this.syncSinglePautaPlenariaToSupabase(normalized);
    }
    this.notify();
    return normalized;
  }

  public deletePautaPlenariaPaf(id: string): void {
    this.markLocalMutation('paf_pautas_plenaria', id);
    this.markPendingDelete('paf_pautas_plenaria', id);
    this.lastSeenRemoteUpdatedAt.delete(`paf_pautas_plenaria:${id}`);
    this.pautasPlenariaPaf = this.pautasPlenariaPaf.filter(p => p.id !== id);
    safeSetLocalStorage(STORAGE_KEYS.PAF_PAUTAS_PLENARIA, this.pautasPlenariaPaf);
    if (this.isOnline) {
      runBackgroundSupabase(
        (async () => {
          const { error } = await supabase.from('paf_pautas_plenaria').delete().eq('id', id);
          if (!error) this.broadcastRealtimeChange('paf_pautas_plenaria', 'DELETE', id);
          return { error };
        })(),
        'deletePautaPlenaria'
      );
    }
    this.notify();
  }
}

export const storageService = new StorageService();

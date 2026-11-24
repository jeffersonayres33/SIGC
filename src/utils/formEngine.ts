import {
  AuthUser,
  Empresa,
  FormConditionalRule,
  FormFieldConfig,
  FormularioDinamico,
  FormSectionConfig,
  HistoricoVinculoProfissional,
  ProcessoAdministrativoFiscal,
  Profissional,
  SmartFormSchema,
  TermoFiscalizacao,
} from '../types';
import { storageService } from '../services/storageService';
import { maskCNPJ, validateCNPJ, validateCPF } from './documentUtils';

export type FormSimulationMode = 'REAL' | 'MOCK_PJ_MULTI' | 'MOCK_PF' | 'MOCK_PUBLICO';

export interface ResolvedEmpresaOption {
  id: string;
  value: string;
  label: string;
  razaoSocial: string;
  cnpj: string;
  inscricao: string;
  endereco: string;
  horarioFuncionamento: string;
  statusRegularidade: string;
  certidaoValidade: string;
  certidaoVencida: boolean;
  raw?: Empresa;
}

export interface ResolvedProfissionalOption {
  id: string;
  value: string;
  label: string;
  nome: string;
  cpf: string;
  crf: string;
  email: string;
  cargo: string;
  cargaHoraria: string;
  empresaCnpj?: string;
  raw?: Profissional;
}

export interface ResolvedFormContext {
  mode: FormSimulationMode;
  authUser: AuthUser | null;
  empresas: Empresa[];
  profissionais: Profissional[];
  vinculos: HistoricoVinculoProfissional[];
  pafs: ProcessoAdministrativoFiscal[];
  termos: TermoFiscalizacao[];
}

export interface EvaluatedRuleAlert {
  id: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  linkLabel?: string;
  linkUrl?: string;
  blocking: boolean;
}

export interface PafValidationResult {
  active: boolean;
  status: 'IDLE' | 'VALID' | 'ERROR';
  matchedPafId?: string;
  matchedTermoId?: string;
  numeroProcessoFisc?: string;
  numeroAutoInfracao?: string;
  numeroTermo?: string;
  dataInfracao?: string;
  empresaRazaoSocial?: string;
  empresaCnpj?: string;
  classificacaoPrevista?: 'TEMPESTIVA' | 'INTEMPESTIVA';
  dataFimPrazoDefesa?: string;
  message?: string;
  fieldErrors: Record<string, string[]>;
}

export interface EvaluatedFormState {
  visibleMap: Record<string, boolean>;
  requiredMap: Record<string, boolean>;
  disabledMap: Record<string, boolean>;
  globalAlerts: EvaluatedRuleAlert[];
  fieldAlerts: Record<string, EvaluatedRuleAlert[]>;
  isBlockedByRule: boolean;
  blockingReasons: string[];
  resolvedDestinationSector: string;
  matchedSectorRules: { ruleName: string; sectorName: string }[];
  validationErrors: Record<string, string[]>;
  selectedMetadataMap: Record<string, Record<string, any>>;
  pafValidation?: PafValidationResult;
}

// ============================================================================
// DATASET MOCKADO PARA TESTE IMEDIATO DE MULTI-VÍNCULO (PJ COM 2 CNPJS) E PF
// ============================================================================
const MOCK_EMPRESAS_MULTI_PJ: Empresa[] = [
  {
    id: 'mock-emp-matriz',
    cnpj: '12.345.678/0001-90',
    razaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA MATRIZ LTDA',
    nomeFantasia: 'DROGARIA CENTRAL - MATRIZ',
    inscricao: 'PJ-10421',
    categoria: 'Comércio Farmacêutico',
    tipoEstabelecimento: 'Drogaria',
    naturezaAtividade: 'Comércio Varejista de Produtos Farmacêuticos',
    tipoEmpresa: 'PRIVADO',
    condicao: 'Regular',
    situacao: 'Definitiva',
    statusFinanceiro: 'Adimplente',
    assistenciaPlena: true,
    isentoAnuidade: false,
    anuidadeReduzida: false,
    horarioPlantao: '08:00 às 22:00 (Seg a Sáb)',
    dataInscricao: '2018-03-10',
    validadeCRT: '31/12/2026',
    numeroCRT: 'CRT-2026/01421',
    endereco: 'Av. Djalma Batista, nº 1661 - Chapada',
    bairro: 'Chapada',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69050-010',
    telefone: '(92) 3234-9000',
    email: 'matriz@drogariacentral.com.br',
    socios: [],
    horariosFuncionamento: [
      { dia: 'Segunda', inicio1: '08:00', fim1: '22:00', ativo: true },
      { dia: 'Terça', inicio1: '08:00', fim1: '22:00', ativo: true },
      { dia: 'Quarta', inicio1: '08:00', fim1: '22:00', ativo: true },
      { dia: 'Quinta', inicio1: '08:00', fim1: '22:00', ativo: true },
      { dia: 'Sexta', inicio1: '08:00', fim1: '22:00', ativo: true },
      { dia: 'Sábado', inicio1: '08:00', fim1: '18:00', ativo: true },
    ],
    horariosAssistencia: [],
    cargaHorariaFuncionamentoSemanal: 80,
    cargaHorariaAssistenciaSemanal: 80,
    responsaveisTecnicos: [
      {
        profissionalId: 'mock-prof-1',
        profissionalNome: 'DR. CARLOS EDUARDO MENDES',
        profissionalInscricao: 'CRF-AM 4102',
        cargo: 'RESPONSÁVEL TÉCNICO',
        cargaHorariaSemanal: 40,
        dataInicio: '2021-02-01',
      },
      {
        profissionalId: 'mock-prof-2',
        profissionalNome: 'DRA. JULIANA FERREIRA LIMA',
        profissionalInscricao: 'CRF-AM 5318',
        cargo: 'RT ASSISTENTE',
        cargaHorariaSemanal: 40,
        dataInicio: '2022-07-15',
      },
    ],
  },
  {
    id: 'mock-emp-filial',
    cnpj: '12.345.678/0002-71',
    razaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA FILIAL NORTE LTDA',
    nomeFantasia: 'DROGARIA CENTRAL - FILIAL NORTE',
    inscricao: 'PJ-10895',
    categoria: 'Comércio Farmacêutico',
    tipoEstabelecimento: 'Drogaria',
    naturezaAtividade: 'Comércio Varejista de Produtos Farmacêuticos',
    tipoEmpresa: 'PRIVADO',
    condicao: 'Irregular / Certidão Vencida',
    situacao: 'Definitiva',
    statusFinanceiro: 'Inadimplente',
    assistenciaPlena: false,
    isentoAnuidade: false,
    anuidadeReduzida: false,
    horarioPlantao: '07:00 às 19:00 (Seg a Sáb)',
    dataInscricao: '2020-08-22',
    validadeCRT: '15/01/2025',
    numeroCRT: 'CRT-2024/08812',
    endereco: 'Av. Max Teixeira, nº 3410 - Cidade Nova',
    bairro: 'Cidade Nova',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69093-770',
    telefone: '(92) 3581-2200',
    email: 'filialnorte@drogariacentral.com.br',
    socios: [],
    horariosFuncionamento: [
      { dia: 'Segunda', inicio1: '07:00', fim1: '19:00', ativo: true },
    ],
    horariosAssistencia: [],
    cargaHorariaFuncionamentoSemanal: 72,
    cargaHorariaAssistenciaSemanal: 60,
    responsaveisTecnicos: [
      {
        profissionalId: 'mock-prof-3',
        profissionalNome: 'DR. ROBERTO ALMEIDA SOUZA',
        profissionalInscricao: 'CRF-AM 2980',
        cargo: 'RESPONSÁVEL TÉCNICO',
        cargaHorariaSemanal: 40,
        dataInicio: '2020-09-01',
      },
      {
        profissionalId: 'mock-prof-4',
        profissionalNome: 'DRA. MARINA COSTA SILVA',
        profissionalInscricao: 'CRF-AM 6120',
        cargo: 'RT SUBSTITUTO',
        cargaHorariaSemanal: 20,
        dataInicio: '2023-01-10',
      },
    ],
  },
];

const MOCK_PROFISSIONAIS_MULTI: Profissional[] = [
  {
    id: 'mock-prof-1',
    cpf: '111.222.333-44',
    rg: '1234567-8',
    orgaoExpeditor: 'SSP/AM',
    dataNascimento: '1988-05-14',
    sexo: 'M',
    nacionalidade: 'Brasileira',
    naturalidade: 'Manaus/AM',
    nomeMae: 'Maria Mendes',
    nome: 'DR. CARLOS EDUARDO MENDES',
    inscricao: 'CRF-AM 4102',
    tipoAssociado: 'Farmacêutico',
    dataInscricao: '2017-04-12',
    dataColacaoGrau: '2016-12-15',
    dataExpDiploma: '2017-02-20',
    faculdade: 'UFAM',
    emailPessoal: 'carlos.mendes@farmacia.org.br',
    emailComercial: 'rt.matriz@drogariacentral.com.br',
    telefone: '(92) 99100-1010',
    celular: '(92) 99100-1010',
    endereco: 'Rua Acre, 120',
    bairro: 'Vieiralves',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69053-130',
    situacao: 'Definitivo',
    statusFinanceiro: 'Adimplente',
    habilitacoes: ['Farmácia Clínica', 'Prescrição Farmacêutica'],
  },
  {
    id: 'mock-prof-2',
    cpf: '222.333.444-55',
    rg: '2345678-9',
    orgaoExpeditor: 'SSP/AM',
    dataNascimento: '1991-09-22',
    sexo: 'F',
    nacionalidade: 'Brasileira',
    naturalidade: 'Manaus/AM',
    nomeMae: 'Ana Ferreira',
    nome: 'DRA. JULIANA FERREIRA LIMA',
    inscricao: 'CRF-AM 5318',
    tipoAssociado: 'Farmacêutico',
    dataInscricao: '2019-08-19',
    dataColacaoGrau: '2019-06-10',
    dataExpDiploma: '2019-07-15',
    faculdade: 'UEA',
    emailPessoal: 'juliana.lima@farmacia.org.br',
    emailComercial: 'assistente.matriz@drogariacentral.com.br',
    telefone: '(92) 99200-2020',
    celular: '(92) 99200-2020',
    endereco: 'Av. Constantino Nery, 800',
    bairro: 'Centro',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69010-160',
    situacao: 'Definitivo',
    statusFinanceiro: 'Adimplente',
    habilitacoes: ['Dispensação'],
  },
  {
    id: 'mock-prof-3',
    cpf: '333.444.555-66',
    rg: '3456789-0',
    orgaoExpeditor: 'SSP/AM',
    dataNascimento: '1984-03-08',
    sexo: 'M',
    nacionalidade: 'Brasileira',
    naturalidade: 'Belém/PA',
    nomeMae: 'Cláudia Almeida',
    nome: 'DR. ROBERTO ALMEIDA SOUZA',
    inscricao: 'CRF-AM 2980',
    tipoAssociado: 'Farmacêutico',
    dataInscricao: '2015-02-05',
    dataColacaoGrau: '2014-12-20',
    dataExpDiploma: '2015-01-15',
    faculdade: 'UFPA',
    emailPessoal: 'roberto.souza@farmacia.org.br',
    emailComercial: 'rt.filial@drogariacentral.com.br',
    telefone: '(92) 99300-3030',
    celular: '(92) 99300-3030',
    endereco: 'Rua Fortaleza, 45',
    bairro: 'Adrianópolis',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69057-080',
    situacao: 'Definitivo',
    statusFinanceiro: 'Adimplente',
    habilitacoes: ['Atenção Farmacêutica'],
  },
  {
    id: 'mock-prof-4',
    cpf: '444.555.666-77',
    rg: '4567890-1',
    orgaoExpeditor: 'SSP/AM',
    dataNascimento: '1994-11-30',
    sexo: 'F',
    nacionalidade: 'Brasileira',
    naturalidade: 'Manaus/AM',
    nomeMae: 'Helena Costa',
    nome: 'DRA. MARINA COSTA SILVA',
    inscricao: 'CRF-AM 6120',
    tipoAssociado: 'Farmacêutico',
    dataInscricao: '2021-11-11',
    dataColacaoGrau: '2021-08-20',
    dataExpDiploma: '2021-10-01',
    faculdade: 'UFAM',
    emailPessoal: 'marina.silva@farmacia.org.br',
    emailComercial: 'substituta.filial@drogariacentral.com.br',
    telefone: '(92) 99400-4040',
    celular: '(92) 99400-4040',
    endereco: 'Rua Paraíba, 310',
    bairro: 'Adrianópolis',
    cidade: 'Manaus',
    uf: 'AM',
    cep: '69057-020',
    situacao: 'Definitivo',
    statusFinanceiro: 'Adimplente',
    habilitacoes: ['Vigilância Sanitária'],
  },
];

const MOCK_VINCULOS_MULTI: HistoricoVinculoProfissional[] = [
  {
    id: 'mock-vinc-1',
    profissionalId: 'mock-prof-1',
    profissionalInscricao: 'CRF-AM 4102',
    profissionalNome: 'DR. CARLOS EDUARDO MENDES',
    empresaId: 'mock-emp-matriz',
    empresaRazaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA MATRIZ LTDA',
    empresaCnpj: '12.345.678/0001-90',
    empresaInscricao: 'PJ-10421',
    cargo: 'Diretor Técnico (RT)',
    cargaHorariaSemanal: 40,
    dataInicio: '2021-02-01',
    status: 'Ativo',
  },
  {
    id: 'mock-vinc-2',
    profissionalId: 'mock-prof-2',
    profissionalInscricao: 'CRF-AM 5318',
    profissionalNome: 'DRA. JULIANA FERREIRA LIMA',
    empresaId: 'mock-emp-matriz',
    empresaRazaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA MATRIZ LTDA',
    empresaCnpj: '12.345.678/0001-90',
    empresaInscricao: 'PJ-10421',
    cargo: 'Assistente Técnica',
    cargaHorariaSemanal: 40,
    dataInicio: '2022-07-15',
    status: 'Ativo',
  },
  {
    id: 'mock-vinc-3',
    profissionalId: 'mock-prof-3',
    profissionalInscricao: 'CRF-AM 2980',
    profissionalNome: 'DR. ROBERTO ALMEIDA SOUZA',
    empresaId: 'mock-emp-filial',
    empresaRazaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA FILIAL NORTE LTDA',
    empresaCnpj: '12.345.678/0002-71',
    empresaInscricao: 'PJ-10895',
    cargo: 'Diretor Técnico (RT)',
    cargaHorariaSemanal: 40,
    dataInicio: '2020-09-01',
    status: 'Ativo',
  },
  {
    id: 'mock-vinc-4',
    profissionalId: 'mock-prof-4',
    profissionalInscricao: 'CRF-AM 6120',
    profissionalNome: 'DRA. MARINA COSTA SILVA',
    empresaId: 'mock-emp-filial',
    empresaRazaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA FILIAL NORTE LTDA',
    empresaCnpj: '12.345.678/0002-71',
    empresaInscricao: 'PJ-10895',
    cargo: 'Farmacêutica Substituta',
    cargaHorariaSemanal: 20,
    dataInicio: '2023-01-10',
    status: 'Ativo',
  },
];

const MOCK_PAFS_MULTI: ProcessoAdministrativoFiscal[] = [
  {
    id: 'mock-paf-1',
    numeroProcessoFisc: '0099/2026 FISC',
    anoProcesso: 2026,
    sequencialNumero: 99,
    termoId: 'mock-termo-99',
    numeroTermo: 'TI-2026/0099',
    numeroAutoInfracao: 'AI-2026/0099',
    empresaId: 'mock-emp-matriz',
    empresaInscricao: 'PJ-10421',
    empresaRazaoSocial: 'DROGARIA CENTRAL DA AMAZÔNIA MATRIZ LTDA',
    empresaCnpj: '12.345.678/0001-90',
    empresaCidade: 'Manaus',
    empresaUf: 'AM',
    isInterior: false,
    fiscalNome: 'FISCAL DEMONSTRAÇÃO',
    dataInfracao: new Date().toLocaleDateString('pt-BR'),
    dataInstauracao: new Date().toLocaleString('pt-BR'),
    naturezaInfracao: '3 - Ausência de Responsável Técnico (Ausente)',
    motivosInfracao: ['Ausência do Farmacêutico Responsável Técnico em vistoria de rotina'],
    dataInicioPrazoDefesa: new Date().toISOString().slice(0, 10),
    dataFimPrazoDefesa: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    prazoInstrucaoDias: 15,
    dataLimiteInstrucao: new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10),
    classificacaoDefesa: 'AGUARDANDO_PRAZO',
    justificativaDefesa: 'PENDENTE',
    tipoDecisao: 'PENDENTE',
    resultadoJulgamento: 'PENDENTE',
    faseAtual: 'PRAZO_DEFESA',
    statusGeral: 'EM TRÂMITE',
    pecasProcessuais: [],
    movimentacoes: [],
  },
];

export function resolveFormContext(mode: FormSimulationMode = 'REAL'): ResolvedFormContext {
  const realPafs = storageService.getPafs();
  const realTermos = storageService.getTermosFiscalizacao();

  if (mode === 'MOCK_PJ_MULTI') {
    return {
      mode,
      authUser: {
        id: 'mock-emp-matriz',
        nome: 'DROGARIA CENTRAL DA AMAZÔNIA (GRUPO MULTI-CNPJ)',
        documento: '12.345.678/0001-90',
        documentoLimpo: '12345678000190',
        email: 'regulatorio@drogariacentral.com.br',
        tipo: 'EMPRESA',
        role: 'PORTAL_EMPRESA',
        permissoes: ['portal_inscrito'],
        numeroInscricao: 'PJ-10421',
        cargoOuTitulo: 'Representante Legal Multi-Estabelecimentos',
      },
      empresas: [...MOCK_EMPRESAS_MULTI_PJ, ...storageService.getEmpresas()],
      profissionais: MOCK_PROFISSIONAIS_MULTI,
      vinculos: MOCK_VINCULOS_MULTI,
      pafs: [...MOCK_PAFS_MULTI, ...realPafs],
      termos: realTermos,
    };
  }

  if (mode === 'MOCK_PF') {
    return {
      mode,
      authUser: {
        id: 'mock-prof-1',
        nome: 'DR. CARLOS EDUARDO MENDES',
        documento: '111.222.333-44',
        documentoLimpo: '11122233344',
        email: 'carlos.mendes@farmacia.org.br',
        tipo: 'PROFISSIONAL',
        role: 'PORTAL_PROFISSIONAL',
        permissoes: ['portal_inscrito'],
        numeroInscricao: 'CRF-AM 4102',
        cargoOuTitulo: 'Farmacêutico Inscrito',
      },
      empresas: MOCK_EMPRESAS_MULTI_PJ,
      profissionais: MOCK_PROFISSIONAIS_MULTI,
      vinculos: MOCK_VINCULOS_MULTI,
      pafs: realPafs,
      termos: realTermos,
    };
  }

  if (mode === 'MOCK_PUBLICO') {
    return {
      mode,
      authUser: null,
      empresas: storageService.getEmpresas(),
      profissionais: storageService.getProfissionais(),
      vinculos: storageService.getHistoricoVinculosProfissionais(),
      pafs: realPafs,
      termos: realTermos,
    };
  }

  return {
    mode: 'REAL',
    authUser: storageService.getCurrentAuthUser(),
    empresas: storageService.getEmpresas(),
    profissionais: storageService.getProfissionais(),
    vinculos: storageService.getHistoricoVinculosProfissionais(),
    pafs: realPafs,
    termos: realTermos,
  };
}

export function normalizeFormSchema(form: FormularioDinamico): SmartFormSchema {
  if (form.schemaJson && form.schemaJson.schemaVersion === '2.0') {
    return {
      ...form.schemaJson,
      metadata: {
        ...form.schemaJson.metadata,
        title: form.titulo || form.schemaJson.metadata.title,
        description: form.descricao || form.schemaJson.metadata.description,
        category: form.categoria || form.schemaJson.metadata.category,
        defaultSector: form.setorTramitacaoNome || form.schemaJson.metadata.defaultSector || 'SECRETARIA REGULATÓRIA',
        initialStatus: form.statusProtocoloInicial || form.schemaJson.metadata.initialStatus || 'EM ANÁLISE PROTOCOLO',
        slaDays: form.prazoDiasConclusao || form.schemaJson.metadata.slaDays || 15,
        allowAnonymous: Boolean(form.permiteAnonimo),
        integracaoPafDefesa: Boolean(form.integracaoPafDefesa ?? form.schemaJson.metadata.integracaoPafDefesa),
        version: Number(form.versao || form.schemaJson.metadata.version || 1),
      },
      fields: form.campos && form.campos.length > 0 ? form.campos : form.schemaJson.fields || [],
      sections: form.schemaJson.sections || [{ id: 'sec-1', title: 'Dados do Peticionamento' }],
      rules: form.schemaJson.rules || [],
    };
  }

  const targetAudience: 'PF' | 'PJ' | 'AMBOS' =
    form.publicarProfissional && form.publicarEmpresa
      ? 'AMBOS'
      : form.publicarEmpresa
      ? 'PJ'
      : form.publicarProfissional
      ? 'PF'
      : 'AMBOS';

  return {
    schemaVersion: '2.0',
    metadata: {
      title: form.titulo,
      description: form.descricao || '',
      category: form.categoria || 'Geral',
      targetAudience,
      defaultSector: form.setorTramitacaoNome || 'SECRETARIA REGULATÓRIA',
      initialStatus: form.statusProtocoloInicial || 'EM ANÁLISE PROTOCOLO',
      slaDays: form.prazoDiasConclusao || 15,
      allowAnonymous: Boolean(form.permiteAnonimo),
      integracaoPafDefesa: Boolean(form.integracaoPafDefesa),
      version: Number(form.versao || 1),
      updatedAt: new Date().toISOString(),
    },
    sections: [{ id: 'sec-1', title: 'Dados Principais da Solicitação' }],
    fields: (form.campos || []).map((c) => ({
      ...c,
      sectionId: c.sectionId || 'sec-1',
    })),
    rules: [],
  };
}

// ============================================================================
// EXEMPLO REAL CRF: SOLICITAÇÃO DE ALTERAÇÃO DE RESPONSABILIDADE TÉCNICA
// ============================================================================
export function createPresetAlteracaoRtCrf(): FormularioDinamico {
  const sections: FormSectionConfig[] = [
    {
      id: 'sec-solicitante',
      title: '1. Identificação do Solicitante e Estabelecimento',
      description: 'Dados da sessão autenticada e seleção do estabelecimento farmacêutico (CNPJ).',
    },
    {
      id: 'sec-rt',
      title: '2. Seleção do Farmacêutico e Enquadramento Regulatório',
      description: 'Consulta em cascata de RTs vinculados ao CNPJ selecionado e carga horária.',
    },
    {
      id: 'sec-docs',
      title: '3. Documentação e Termo de Responsabilidade',
      description: 'Anexos comprobatórios obrigatórios e aceite formal.',
    },
  ];

  const fields: FormFieldConfig[] = [
    {
      id: 'f_tipo_solicitacao',
      sectionId: 'sec-solicitante',
      label: 'Natureza da Solicitação',
      tipo: 'select',
      obrigatorio: true,
      larguraCol: '6',
      opcoes: ['Assunção / Alteração de RT', 'Baixa de RT', 'Denúncia de Irregularidade'],
      ajuda: 'Define automaticamente o setor de destino do protocolo no CRF.',
    },
    {
      id: 'f_solicitante_nome',
      sectionId: 'sec-solicitante',
      label: 'Nome do Usuário Autenticado',
      tipo: 'text',
      obrigatorio: true,
      somenteLeitura: true,
      larguraCol: '6',
      dataBinding: { sessionVar: '{{user.nome}}' },
    },
    {
      id: 'f_solicitante_email',
      sectionId: 'sec-solicitante',
      label: 'E-mail para Notificações do Protocolo',
      tipo: 'email',
      obrigatorio: true,
      larguraCol: '6',
      dataBinding: { sessionVar: '{{user.email}}' },
    },
    {
      id: 'f_empresa_cnpj',
      sectionId: 'sec-solicitante',
      label: 'Estabelecimento / Filial Vinculada (CNPJ)',
      tipo: 'empresa_vinculada',
      obrigatorio: true,
      larguraCol: '6',
      dataBinding: { dataSource: 'pj_empresas_login' },
      ajuda: 'Selecione o CNPJ específico (Matriz ou Filial) para carregar a equipe farmacêutica correspondente.',
    },
    {
      id: 'f_meta_razao',
      sectionId: 'sec-solicitante',
      label: 'Razão Social (Preenchimento Automático)',
      tipo: 'metadata_readonly',
      obrigatorio: false,
      somenteLeitura: true,
      larguraCol: '6',
      dataBinding: { autoFillFromFieldId: 'f_empresa_cnpj', autoFillProperty: 'razaoSocial' },
    },
    {
      id: 'f_meta_status',
      sectionId: 'sec-solicitante',
      label: 'Status de Regularidade & CRT',
      tipo: 'metadata_readonly',
      obrigatorio: false,
      somenteLeitura: true,
      larguraCol: '6',
      dataBinding: { autoFillFromFieldId: 'f_empresa_cnpj', autoFillProperty: 'statusRegularidade' },
    },
    {
      id: 'f_meta_endereco',
      sectionId: 'sec-solicitante',
      label: 'Endereço do Estabelecimento',
      tipo: 'metadata_readonly',
      obrigatorio: false,
      somenteLeitura: true,
      larguraCol: '6',
      dataBinding: { autoFillFromFieldId: 'f_empresa_cnpj', autoFillProperty: 'endereco' },
    },
    {
      id: 'f_meta_horario',
      sectionId: 'sec-solicitante',
      label: 'Horário de Funcionamento Declarado',
      tipo: 'metadata_readonly',
      obrigatorio: false,
      somenteLeitura: true,
      larguraCol: '6',
      dataBinding: { autoFillFromFieldId: 'f_empresa_cnpj', autoFillProperty: 'horarioFuncionamento' },
    },
    {
      id: 'f_profissional_rt',
      sectionId: 'sec-rt',
      label: 'Selecione o Farmacêutico Responsável Técnico (Cascata por CNPJ)',
      tipo: 'profissional_vinculado',
      obrigatorio: true,
      larguraCol: '12',
      dataBinding: {
        dataSource: 'pj_profissionais_por_cnpj',
        dependsOnFieldId: 'f_empresa_cnpj',
      },
      ajuda: 'Lista atualizada automaticamente conforme o CNPJ escolhido no campo acima.',
    },
    {
      id: 'f_carga_horaria',
      sectionId: 'sec-rt',
      label: 'Carga Horária Semanal de Assistência (Horas)',
      tipo: 'number',
      obrigatorio: true,
      larguraCol: '6',
      placeholder: 'Ex: 40',
      validations: { min: 1, max: 60 },
    },
    {
      id: 'f_motivo_baixa',
      sectionId: 'sec-rt',
      label: 'Motivo da Baixa / Rescisão Contratual',
      tipo: 'textarea',
      obrigatorio: false,
      larguraCol: '12',
      placeholder: 'Descreva o motivo formal e a data do desligamento do profissional...',
    },
    {
      id: 'f_aviso_rt',
      sectionId: 'sec-docs',
      label: 'Orientações Regulatórias (Deliberação CRF)',
      tipo: 'alert_banner',
      obrigatorio: false,
      larguraCol: '12',
      alertConfig: {
        variant: 'info',
        title: 'Assistência Farmacêutica Obrigatória',
        body: 'Nos termos da Lei nº 13.021/2014, a carga horária mínima semanal do RT para abertura regular é de 20 horas semanais, devendo cobrir integralmente o horário de funcionamento.',
      },
    },
    {
      id: 'f_anexo_ctps',
      sectionId: 'sec-docs',
      label: 'Comprovante de Vínculo / Rescisão (CTPS ou Contrato PDF/Imagem)',
      tipo: 'file_upload',
      obrigatorio: false,
      larguraCol: '12',
      validations: { allowedMimeTypes: ['.pdf', '.jpg', '.jpeg', '.png'], maxSizeMb: 10 },
    },
    {
      id: 'f_termo_ciencia',
      sectionId: 'sec-docs',
      label: 'Termo de Ciência e Veracidade das Informações',
      tipo: 'signature_terms',
      obrigatorio: true,
      larguraCol: '12',
      termsText:
        'Declaro, sob as penas da lei e do Código de Ética Farmacêutica, que as informações e documentos anexados neste requerimento eletrônico são verdadeiros e refletem a real assistência técnica do estabelecimento.',
    },
  ];

  const rules: FormConditionalRule[] = [
    {
      id: 'rule-show-motivo-baixa',
      name: 'Exibir e exigir motivo quando for Baixa de RT',
      active: true,
      condition: {
        sourceType: 'field',
        sourceFieldId: 'f_tipo_solicitacao',
        operator: 'equals',
        value: 'Baixa de RT',
      },
      actions: [
        { type: 'SHOW', targetFieldId: 'f_motivo_baixa' },
        { type: 'REQUIRE', targetFieldId: 'f_motivo_baixa' },
        { type: 'ROUTE_SECTOR', sectorName: 'Setor de Registro' },
      ],
    },
    {
      id: 'rule-hide-motivo-baixa',
      name: 'Ocultar motivo quando não for Baixa de RT',
      active: true,
      condition: {
        sourceType: 'field',
        sourceFieldId: 'f_tipo_solicitacao',
        operator: 'not_equals',
        value: 'Baixa de RT',
      },
      actions: [
        { type: 'HIDE', targetFieldId: 'f_motivo_baixa' },
        { type: 'OPTIONAL', targetFieldId: 'f_motivo_baixa' },
      ],
    },
    {
      id: 'rule-route-denuncia',
      name: 'Direcionar Denúncia para Fiscalização',
      active: true,
      condition: {
        sourceType: 'field',
        sourceFieldId: 'f_tipo_solicitacao',
        operator: 'equals',
        value: 'Denúncia de Irregularidade',
      },
      actions: [{ type: 'ROUTE_SECTOR', sectorName: 'Fiscalização' }],
    },
    {
      id: 'rule-min-carga-horaria',
      name: 'Bloquear se carga horária menor que 20h semanais',
      active: true,
      condition: {
        sourceType: 'field',
        sourceFieldId: 'f_carga_horaria',
        operator: 'less_than',
        value: '20',
      },
      actions: [
        {
          type: 'ALERT_ERROR_BLOCK',
          targetFieldId: 'f_carga_horaria',
          message:
            'Carga horária semanal inferior ao mínimo legal (20 horas). Ajuste a carga horária para prosseguir com o protocolo.',
        },
      ],
    },
    {
      id: 'rule-certidao-vencida',
      name: 'Bloquear se estabelecimento com certidão vencida ou irregular',
      active: true,
      condition: {
        sourceType: 'lookup_meta',
        sourceFieldId: 'f_empresa_cnpj',
        metaProperty: 'statusRegularidade',
        operator: 'contains',
        value: 'Irregular',
      },
      actions: [
        {
          type: 'ALERT_ERROR_BLOCK',
          targetFieldId: 'f_empresa_cnpj',
          message:
            'O estabelecimento selecionado encontra-se com Certidão de Regularidade vencida ou pendência cadastral. Regularize antes de solicitar alteração.',
          linkLabel: 'Acessar Regularização Financeira / CRT',
          linkUrl: '#regularizacao',
        },
      ],
    },
  ];

  const schemaJson: SmartFormSchema = {
    schemaVersion: '2.0',
    metadata: {
      title: 'Solicitação de Alteração de Responsabilidade Técnica (Modelo Inteligente)',
      description:
        'Requerimento digital com consulta multi-CNPJ, cascata automática de farmacêuticos vinculados, preenchimento de metadados e roteamento condicional.',
      category: 'Responsabilidade Técnica',
      targetAudience: 'PJ',
      defaultSector: 'Secretaria Regulatória',
      initialStatus: 'EM ANÁLISE PROTOCOLO',
      slaDays: 15,
      allowAnonymous: false,
      version: 2,
      updatedAt: new Date().toISOString(),
    },
    sections,
    fields,
    rules,
  };

  return {
    id: `form-rt-smart-${Date.now()}`,
    titulo: schemaJson.metadata.title,
    categoria: schemaJson.metadata.category,
    descricao: schemaJson.metadata.description,
    publicoAlvo: 'PJ',
    versao: 2,
    ativo: true,
    campos: fields,
    respostasRecebidas: 0,
    dataCriacao: new Date().toLocaleDateString('pt-BR'),
    publicarProfissional: false,
    publicarEmpresa: true,
    publicarSite: false,
    setorTramitacaoNome: 'Secretaria Regulatória',
    statusProtocoloInicial: 'EM ANÁLISE PROTOCOLO',
    prazoDiasConclusao: 15,
    permiteAnonimo: false,
    vincularEmpresasProfissional: false,
    vincularProfissionaisEmpresa: true,
    permiteAnexos: true,
    tiposAnexosPermitidos: ['.pdf', '.jpg', '.jpeg', '.png'],
    tamanhoMaximoMb: 10,
    instrucoesAnexo: 'Anexe os comprovantes digitais solicitados em formato PDF ou imagem legível.',
    schemaJson,
  };
}

// ============================================================================
// PRESET CRF: DEFESA ADMINISTRATIVA DE AUTO DE INFRAÇÃO (INTEGRAÇÃO DIRETA PAF)
// ============================================================================
export function createPresetDefesaAutoInfracaoCrf(): FormularioDinamico {
  const sections: FormSectionConfig[] = [
    {
      id: 'sec-autuacao',
      title: '1. Identificação da Empresa e Validação do Auto de Infração',
      description:
        'O sistema confere em tempo real o CNPJ, o Número do Auto/Termo de Infração e a Data da Infração diretamente no PAF.',
    },
    {
      id: 'sec-defesa',
      title: '2. Razões da Defesa Administrativa (ANEXO I — POP 002)',
      description: 'Apresente os argumentos de fato e de direito e eventuais anexos comprobatórios.',
    },
  ];

  const fields: FormFieldConfig[] = [
    {
      id: 'f_defesa_aviso_paf',
      sectionId: 'sec-autuacao',
      label: 'Validação Eletrônica Automática — POP 002',
      tipo: 'alert_banner',
      obrigatorio: false,
      larguraCol: '12',
      alertConfig: {
        variant: 'info',
        title: 'Protocolo Integrado ao Processo Administrativo Fiscal (PAF)',
        body: 'Informe exatamente o CNPJ do estabelecimento autuado, o Número do Auto de Infração (ou Termo de Inspeção autuado) e a Data da Infração. Somente após a validação cruzada dos dados a defesa será aceita e juntada automaticamente ao PAF.',
      },
    },
    {
      id: 'f_defesa_cnpj',
      sectionId: 'sec-autuacao',
      label: 'CNPJ do Estabelecimento Autuado',
      tipo: 'cnpj',
      obrigatorio: true,
      larguraCol: '6',
      placeholder: '00.000.000/0000-00',
      dataBinding: { sessionVar: '{{user.cnpj}}', pafRole: 'cnpj' },
      ajuda: 'Preenchido automaticamente ao acessar pelo Portal da Empresa (PJ).',
    },
    {
      id: 'f_defesa_representante',
      sectionId: 'sec-autuacao',
      label: 'Representante Legal / Signatário da Defesa',
      tipo: 'text',
      obrigatorio: true,
      larguraCol: '6',
      placeholder: 'Nome completo do sócio administrador ou procurador',
      dataBinding: { sessionVar: '{{user.nome}}', pafRole: 'representante' },
    },
    {
      id: 'f_defesa_numero_ai',
      sectionId: 'sec-autuacao',
      label: 'Número do Auto de Infração / Termo de Inspeção',
      tipo: 'text',
      obrigatorio: true,
      larguraCol: '6',
      placeholder: 'Ex: AI-2026/0001 ou TI-2026/0001',
      dataBinding: { pafRole: 'numero_ai' },
      ajuda: 'Digite o número exato constante no Auto de Infração ou Termo de Inspeção.',
    },
    {
      id: 'f_defesa_data_ai',
      sectionId: 'sec-autuacao',
      label: 'Data do Auto de Infração',
      tipo: 'date',
      obrigatorio: true,
      larguraCol: '6',
      dataBinding: { pafRole: 'data_ai' },
      ajuda: 'Data exata da lavratura do Auto de Infração pelo fiscal.',
    },
    {
      id: 'f_defesa_motivos',
      sectionId: 'sec-defesa',
      label: 'Motivos de Fato e de Direito (Razões da Defesa)',
      tipo: 'textarea',
      obrigatorio: true,
      larguraCol: '12',
      placeholder: 'Exponha detalhadamente as justificativas e fundamentos jurídicos da defesa...',
      dataBinding: { pafRole: 'motivos_defesa' },
    },
    {
      id: 'f_defesa_diligencias',
      sectionId: 'sec-defesa',
      label: 'Pedidos / Diligências Solicitadas (Opcional)',
      tipo: 'text',
      obrigatorio: false,
      larguraCol: '12',
      placeholder: 'Ex: Juntada de atestado médico, nova vistoria ou revisão de horário...',
      dataBinding: { pafRole: 'pedido_diligencias' },
    },
    {
      id: 'f_defesa_anexos',
      sectionId: 'sec-defesa',
      label: 'Documentos Comprobatórios (Procuração, Atestados, Comprovantes)',
      tipo: 'file_upload',
      obrigatorio: false,
      larguraCol: '12',
      validations: { allowedMimeTypes: ['.pdf', '.jpg', '.jpeg', '.png'], maxSizeMb: 10 },
    },
    {
      id: 'f_defesa_termo_ciencia',
      sectionId: 'sec-defesa',
      label: 'Declaração de Autenticidade e Protocolo Digital',
      tipo: 'signature_terms',
      obrigatorio: true,
      larguraCol: '12',
      termsText:
        'Declaro que as informações e documentos anexados correspondem fielmente à Defesa Administrativa referente ao Auto de Infração indicado, assumindo integral responsabilidade jurídica pelo protocolo eletrônico junto ao PAF.',
    },
  ];

  const schemaJson: SmartFormSchema = {
    schemaVersion: '2.0',
    metadata: {
      title: 'Defesa Administrativa — Auto de Infração (Integração PAF)',
      description:
        'Formulário oficial para apresentação de Defesa Administrativa por estabelecimentos autuados, com validação cruzada automática (CNPJ + Nº AI/Termo + Data) e juntada direta ao PAF.',
      category: 'Fiscalização & Defesas',
      targetAudience: 'PJ',
      defaultSector: 'Fiscalização',
      initialStatus: 'DEFESA PROTOCOLADA (PAF)',
      slaDays: 15,
      allowAnonymous: false,
      integracaoPafDefesa: true,
      version: 1,
      updatedAt: new Date().toISOString(),
    },
    sections,
    fields,
    rules: [],
  };

  return {
    id: `form-defesa-paf-${Date.now()}`,
    titulo: schemaJson.metadata.title,
    categoria: schemaJson.metadata.category,
    descricao: schemaJson.metadata.description,
    publicoAlvo: 'PJ',
    versao: 1,
    ativo: true,
    campos: fields,
    respostasRecebidas: 0,
    dataCriacao: new Date().toLocaleDateString('pt-BR'),
    publicarProfissional: false,
    publicarEmpresa: true,
    publicarSite: false,
    setorTramitacaoNome: 'Fiscalização',
    statusProtocoloInicial: 'DEFESA PROTOCOLADA (PAF)',
    prazoDiasConclusao: 15,
    permiteAnonimo: false,
    integracaoPafDefesa: true,
    vincularEmpresasProfissional: false,
    vincularProfissionaisEmpresa: false,
    permiteAnexos: true,
    tiposAnexosPermitidos: ['.pdf', '.jpg', '.jpeg', '.png'],
    tamanhoMaximoMb: 10,
    instrucoesAnexo: 'Anexe procuração, documentos comprobatórios e justificativas em PDF ou imagem.',
    schemaJson,
  };
}

// ============================================================================
// RESOLUÇÃO DE DADOS, CASCATA E SESSÃO
// ============================================================================

function formatEmpresaHorario(emp: Empresa): string {
  if (emp.horarioPlantao) return emp.horarioPlantao;
  const ativos = (emp.horariosFuncionamento || []).filter((h) => h.ativo);
  if (ativos.length > 0) {
    return `${ativos[0].inicio1} às ${ativos[0].fim1} (${ativos.length} dias/sem)`;
  }
  return emp.cargaHorariaFuncionamentoSemanal
    ? `${emp.cargaHorariaFuncionamentoSemanal}h semanais`
    : 'Não informado';
}

function isCertidaoVencida(validade?: string, condicao?: string): boolean {
  const condUpper = (condicao || '').toUpperCase();
  if (condUpper.includes('IRREGULAR') || condUpper.includes('VENCID') || condUpper.includes('SUSPENS')) {
    return true;
  }
  if (!validade) return false;
  const brMatch = validade.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  let dt: Date | null = null;
  if (brMatch) {
    dt = new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]), 23, 59, 59);
  } else {
    const parsed = new Date(validade);
    if (!isNaN(parsed.getTime())) dt = parsed;
  }
  return dt ? dt.getTime() < Date.now() : false;
}

function buildEmpresaOption(emp: Empresa): ResolvedEmpresaOption {
  const vencida = isCertidaoVencida(emp.validadeCRT, emp.condicao);
  const statusText = `${emp.condicao || 'Regular'}${emp.validadeCRT ? ` (CRT até ${emp.validadeCRT})` : ''}`;
  const enderecoText = [emp.endereco, emp.bairro, emp.cidade && emp.uf ? `${emp.cidade}/${emp.uf}` : emp.cidade]
    .filter(Boolean)
    .join(' — ');
  return {
    id: emp.id,
    value: `${emp.razaoSocial} (CNPJ: ${emp.cnpj}${emp.inscricao ? ` • Insc: ${emp.inscricao}` : ''})`,
    label: `${emp.razaoSocial} — CNPJ: ${emp.cnpj}${emp.inscricao ? ` • Insc: ${emp.inscricao}` : ''} (${emp.tipoEstabelecimento || 'Estabelecimento'})`,
    razaoSocial: emp.razaoSocial,
    cnpj: emp.cnpj,
    inscricao: emp.inscricao || '',
    endereco: enderecoText || 'Endereço não cadastrado',
    horarioFuncionamento: formatEmpresaHorario(emp),
    statusRegularidade: statusText,
    certidaoValidade: emp.validadeCRT || 'Não emitida',
    certidaoVencida: vencida,
    raw: emp,
  };
}

export function resolveEmpresasForPJLogin(context: ResolvedFormContext): ResolvedEmpresaOption[] {
  const { authUser, empresas } = context;
  const isPJLoggedIn = Boolean(
    authUser && (authUser.tipo === 'EMPRESA' || authUser.role === 'PORTAL_EMPRESA')
  );
  if (!isPJLoggedIn || !authUser) return [];

  // Em simulação PJ Multi-CNPJ, todas as empresas do grupo (raiz CNPJ de 8 dígitos ou CNPJ exato) vinculadas ao login aparecem
  const cnpjClean = (authUser.documentoLimpo || authUser.documento || '').replace(/\D/g, '');
  if (cnpjClean.length !== 14) return [];

  if (context.mode === 'MOCK_PJ_MULTI') {
    const root8 = cnpjClean.slice(0, 8);
    return empresas
      .filter((e) => (e.cnpj || '').replace(/\D/g, '').startsWith(root8))
      .map(buildEmpresaOption);
  }

  return empresas
    .filter((e) => (e.cnpj || '').replace(/\D/g, '') === cnpjClean)
    .map(buildEmpresaOption);
}

export function resolveEmpresasForPFLogin(context: ResolvedFormContext): ResolvedEmpresaOption[] {
  const { authUser, empresas, profissionais, vinculos } = context;
  const isPFLoggedIn = Boolean(
    authUser && (authUser.tipo === 'PROFISSIONAL' || authUser.role === 'PORTAL_PROFISSIONAL')
  );
  if (!isPFLoggedIn || !authUser) return [];

  const docClean = (authUser.documentoLimpo || authUser.documento || '').replace(/\D/g, '');
  const profRecord = profissionais.find(
    (p) =>
      p.id === authUser.id ||
      (docClean && (p.cpf || '').replace(/\D/g, '') === docClean) ||
      (authUser.numeroInscricao && p.inscricao === authUser.numeroInscricao)
  );
  const profId = profRecord?.id || authUser.id || '';
  const inscClean = String(authUser.numeroInscricao || profRecord?.inscricao || '').trim().toUpperCase();
  const profNome = String(profRecord?.nome || authUser.nome || '').trim().toUpperCase();

  const matchesProf = (rtId?: string, rtInsc?: string, rtNome?: string) => {
    if (profId && rtId && rtId === profId) return true;
    if (inscClean && rtInsc && String(rtInsc).trim().toUpperCase() === inscClean) return true;
    if (profNome && rtNome && String(rtNome).trim().toUpperCase() === profNome) return true;
    return false;
  };

  const results: ResolvedEmpresaOption[] = [];
  const seen = new Set<string>();

  empresas.forEach((emp) => {
    const isRT = (emp.responsaveisTecnicos || []).some((rt) =>
      matchesProf(rt.profissionalId, rt.profissionalInscricao, rt.profissionalNome)
    );
    const isSocio = Boolean(docClean && (emp.socios || []).some((s) => (s.cpf || '').replace(/\D/g, '') === docClean));
    const hasVinc = vinculos.some(
      (v) =>
        v.status === 'Ativo' &&
        matchesProf(v.profissionalId, v.profissionalInscricao, v.profissionalNome) &&
        (v.empresaId === emp.id || (v.empresaCnpj || '').replace(/\D/g, '') === (emp.cnpj || '').replace(/\D/g, ''))
    );
    if ((isRT || isSocio || hasVinc) && !seen.has(emp.id)) {
      seen.add(emp.id);
      results.push(buildEmpresaOption(emp));
    }
  });

  vinculos
    .filter((v) => v.status === 'Ativo' && matchesProf(v.profissionalId, v.profissionalInscricao, v.profissionalNome))
    .forEach((v) => {
      const key = v.empresaId || v.empresaCnpj;
      if (!seen.has(key) && !results.some((r) => r.cnpj.replace(/\D/g, '') === (v.empresaCnpj || '').replace(/\D/g, ''))) {
        seen.add(key);
        results.push({
          id: key,
          value: `${v.empresaRazaoSocial} — CNPJ: ${v.empresaCnpj}`,
          label: `${v.empresaRazaoSocial} — CNPJ: ${v.empresaCnpj} (${v.cargo || 'Vínculo Ativo'})`,
          razaoSocial: v.empresaRazaoSocial,
          cnpj: v.empresaCnpj,
          inscricao: v.empresaInscricao || '',
          endereco: 'Conforme cadastro PJ',
          horarioFuncionamento: `${v.cargaHorariaSemanal || 0}h/sem`,
          statusRegularidade: 'Regular',
          certidaoValidade: '-',
          certidaoVencida: false,
        });
      }
    });

  return results;
}

function extractCnpjFromSelectedValue(val: any): string {
  if (!val) return '';
  const match = String(val).match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/);
  if (match) return match[0].replace(/\D/g, '');
  const digits = String(val).replace(/\D/g, '');
  return digits.length === 14 ? digits : '';
}

export function resolveProfissionaisForPJ(
  context: ResolvedFormContext,
  selectedParentEmpresaValue?: any
): ResolvedProfissionalOption[] {
  const { authUser, empresas, profissionais, vinculos } = context;
  const isPJLoggedIn = Boolean(
    authUser && (authUser.tipo === 'EMPRESA' || authUser.role === 'PORTAL_EMPRESA')
  );
  if (!isPJLoggedIn || !authUser) return [];

  // Se houver campo pai (cascata), usa o CNPJ da empresa selecionada no Campo 1!
  let targetEmpresas: Empresa[] = [];
  if (selectedParentEmpresaValue !== undefined) {
    const parentValStr = String(selectedParentEmpresaValue || '').trim();
    if (!parentValStr) {
      // Campo pai existe mas ainda não selecionou CNPJ -> lista vazia até selecionar
      return [];
    }
    const parentOpts = resolveEmpresasForPJLogin(context);
    const matchedOpt = parentOpts.find((o) => o.value === parentValStr);
    if (matchedOpt?.raw) {
      targetEmpresas = [matchedOpt.raw];
    } else {
      const cnpjFromParent = extractCnpjFromSelectedValue(parentValStr);
      if (cnpjFromParent) {
        targetEmpresas = empresas.filter((e) => (e.cnpj || '').replace(/\D/g, '') === cnpjFromParent);
      }
    }
  } else {
    const cnpjClean = (authUser.documentoLimpo || authUser.documento || '').replace(/\D/g, '');
    if (cnpjClean.length !== 14) return [];
    targetEmpresas = empresas.filter((e) => (e.cnpj || '').replace(/\D/g, '') === cnpjClean);
  }

  if (targetEmpresas.length === 0) return [];

  const targetCnpjs = new Set(targetEmpresas.map((e) => (e.cnpj || '').replace(/\D/g, '')));
  const targetIds = new Set(targetEmpresas.map((e) => e.id));

  const linkedProfs: ResolvedProfissionalOption[] = [];
  const seenKeys = new Set<string>();

  targetEmpresas.forEach((emp) => {
    (emp.responsaveisTecnicos || []).forEach((rt) => {
      const insc = String(rt.profissionalInscricao || '').trim();
      const profObj = profissionais.find(
        (p) => p.id === rt.profissionalId || (insc && String(p.inscricao || '').trim() === insc)
      );
      const nome = String(rt.profissionalNome || profObj?.nome || '').trim();
      const dedupKey = insc ? `insc:${insc.toUpperCase()}` : `nome:${nome.toUpperCase()}`;
      if ((nome || insc) && !seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        linkedProfs.push({
          id: rt.profissionalId || profObj?.id || `rt-${dedupKey}`,
          value: `${nome} (CRF: ${insc || profObj?.inscricao || '-'})`,
          label: `${nome} — CRF: ${insc || profObj?.inscricao || '-'} (${rt.cargo || 'Responsável Técnico'})`,
          nome: nome || 'Profissional',
          cpf: profObj?.cpf || '',
          crf: insc || profObj?.inscricao || '-',
          email: profObj?.emailPessoal || profObj?.emailComercial || '',
          cargo: rt.cargo || 'Responsável Técnico',
          cargaHoraria: rt.cargaHorariaSemanal ? `${rt.cargaHorariaSemanal}h/sem` : '',
          empresaCnpj: emp.cnpj,
          raw: profObj,
        });
      }
    });
  });

  vinculos
    .filter(
      (v) =>
        v.status === 'Ativo' &&
        (targetCnpjs.has((v.empresaCnpj || '').replace(/\D/g, '')) || targetIds.has(v.empresaId))
    )
    .forEach((v) => {
      const insc = String(v.profissionalInscricao || '').trim();
      const profObj = profissionais.find(
        (p) => p.id === v.profissionalId || (insc && String(p.inscricao || '').trim() === insc)
      );
      const nome = String(v.profissionalNome || profObj?.nome || '').trim();
      const dedupKey = insc ? `insc:${insc.toUpperCase()}` : `nome:${nome.toUpperCase()}`;
      if ((nome || insc) && !seenKeys.has(dedupKey)) {
        seenKeys.add(dedupKey);
        linkedProfs.push({
          id: v.profissionalId || profObj?.id || `vinc-${v.id}`,
          value: `${nome} (CRF: ${insc || profObj?.inscricao || '-'})`,
          label: `${nome} — CRF: ${insc || profObj?.inscricao || '-'} (${v.cargo || 'Assistente Farmacêutico'})`,
          nome: nome || 'Profissional',
          cpf: profObj?.cpf || '',
          crf: insc || profObj?.inscricao || '-',
          email: profObj?.emailPessoal || profObj?.emailComercial || '',
          cargo: v.cargo || 'Assistente Farmacêutico',
          cargaHoraria: v.cargaHorariaSemanal ? `${v.cargaHorariaSemanal}h/sem` : '',
          empresaCnpj: v.empresaCnpj,
          raw: profObj,
        });
      }
    });

  return linkedProfs;
}

export function resolveSessionVariableValue(sessionVar: string | undefined, context: ResolvedFormContext): string {
  if (!sessionVar || sessionVar === 'none' || !context.authUser) return '';
  const u = context.authUser;
  switch (sessionVar) {
    case '{{user.nome}}':
      return u.nome || '';
    case '{{user.cpf}}':
      return u.tipo === 'PROFISSIONAL' || u.tipo === 'FUNCIONARIO' ? u.documento || '' : '';
    case '{{user.cnpj}}':
      return u.tipo === 'EMPRESA' ? u.documento || '' : '';
    case '{{user.crf}}':
      return u.numeroInscricao || '';
    case '{{user.email}}':
      return u.email || '';
    case '{{user.telefone}}': {
      const prof = context.profissionais.find((p) => p.id === u.id || p.cpf === u.documento);
      const emp = context.empresas.find((e) => e.id === u.id || e.cnpj === u.documento);
      return prof?.celular || prof?.telefone || emp?.telefone || '';
    }
    case '{{user.tipo}}':
      return u.tipo || '';
    default:
      return '';
  }
}

export function getSelectedLookupMetadata(
  sourceField: FormFieldConfig,
  selectedValue: any,
  allValues: Record<string, any>,
  context: ResolvedFormContext
): Record<string, any> {
  if (!selectedValue) return {};
  const strVal = String(selectedValue);

  if (
    sourceField.tipo === 'empresa_vinculada' ||
    (sourceField.tipo === 'lookup_db' && sourceField.dataBinding?.dataSource === 'pj_empresas_login')
  ) {
    const match = resolveEmpresasForPJLogin(context).find((o) => o.value === strVal);
    return match ? { ...match } : {};
  }

  if (
    sourceField.tipo === 'empresas_profissional_vinculado' ||
    (sourceField.tipo === 'lookup_db' && sourceField.dataBinding?.dataSource === 'pf_empresas_vinculadas')
  ) {
    const match = resolveEmpresasForPFLogin(context).find((o) => o.value === strVal);
    return match ? { ...match } : {};
  }

  if (
    sourceField.tipo === 'profissional_vinculado' ||
    (sourceField.tipo === 'lookup_db' && sourceField.dataBinding?.dataSource === 'pj_profissionais_por_cnpj')
  ) {
    const parentVal = sourceField.dataBinding?.dependsOnFieldId
      ? allValues[sourceField.dataBinding.dependsOnFieldId]
      : undefined;
    const match = resolveProfissionaisForPJ(context, parentVal).find((o) => o.value === strVal);
    return match ? { ...match } : {};
  }

  return {};
}

// ============================================================================
// MOTOR DE REGRAS CONDICIONAIS E VALIDAÇÃO (DETERMINÍSTICO / SEM LOOPS)
// ============================================================================

function checkCondition(
  rule: FormConditionalRule,
  values: Record<string, any>,
  fields: FormFieldConfig[],
  context: ResolvedFormContext,
  selectedMetadataMap: Record<string, Record<string, any>>
): boolean {
  const { sourceType, sourceFieldId, metaProperty, operator, value } = rule.condition;
  let actualRaw: any = '';

  if (sourceType === 'session') {
    actualRaw = resolveSessionVariableValue(sourceFieldId, context);
  } else if (sourceType === 'lookup_meta') {
    const meta = selectedMetadataMap[sourceFieldId] || {};
    actualRaw = metaProperty ? meta[metaProperty] : '';
  } else {
    actualRaw = values[sourceFieldId];
  }

  const actualStr = actualRaw === null || actualRaw === undefined ? '' : String(actualRaw).trim();
  const targetStr = (value || '').trim();

  switch (operator) {
    case 'is_empty':
      return actualStr === '' || (Array.isArray(actualRaw) && actualRaw.length === 0);
    case 'is_not_empty':
      return actualStr !== '' && (!Array.isArray(actualRaw) || actualRaw.length > 0);
    case 'equals':
      return actualStr.toLowerCase() === targetStr.toLowerCase();
    case 'not_equals':
      return actualStr.toLowerCase() !== targetStr.toLowerCase();
    case 'contains':
      return actualStr.toLowerCase().includes(targetStr.toLowerCase());
    case 'greater_than': {
      const a = Number(actualStr.replace(',', '.'));
      const b = Number(targetStr.replace(',', '.'));
      return !isNaN(a) && !isNaN(b) && actualStr !== '' && a > b;
    }
    case 'less_than': {
      const a = Number(actualStr.replace(',', '.'));
      const b = Number(targetStr.replace(',', '.'));
      return !isNaN(a) && !isNaN(b) && actualStr !== '' && a < b;
    }
    case 'is_valid':
    case 'is_invalid': {
      const field = fields.find((f) => f.id === sourceFieldId);
      let valid = actualStr !== '';
      if (field?.tipo === 'cpf') valid = validateCPF(actualStr.replace(/\D/g, ''));
      else if (field?.tipo === 'cnpj') {
        const cleanDigits = actualStr.replace(/\D/g, '');
        valid = field.validations?.validarCnpj === false ? cleanDigits.length === 14 : validateCNPJ(cleanDigits);
      } else if (field?.tipo === 'email') valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(actualStr);
      return operator === 'is_valid' ? valid : !valid;
    }
    default:
      return false;
  }
}

export function evaluateFormState(
  schema: SmartFormSchema,
  values: Record<string, any>,
  context: ResolvedFormContext
): EvaluatedFormState {
  const visibleMap: Record<string, boolean> = {};
  const requiredMap: Record<string, boolean> = {};
  const disabledMap: Record<string, boolean> = {};
  const fieldAlerts: Record<string, EvaluatedRuleAlert[]> = {};
  const globalAlerts: EvaluatedRuleAlert[] = [];
  const blockingReasons: string[] = [];
  const matchedSectorRules: { ruleName: string; sectorName: string }[] = [];
  const validationErrors: Record<string, string[]> = {};
  const selectedMetadataMap: Record<string, Record<string, any>> = {};

  schema.fields.forEach((f) => {
    visibleMap[f.id] = true;
    requiredMap[f.id] = Boolean(f.obrigatorio);
    disabledMap[f.id] = Boolean(f.somenteLeitura);
    selectedMetadataMap[f.id] = getSelectedLookupMetadata(f, values[f.id], values, context);
  });

  let resolvedDestinationSector = schema.metadata.defaultSector || 'SECRETARIA REGULATÓRIA';

  (schema.rules || []).forEach((rule) => {
    if (!rule.active) return;
    const matched = checkCondition(rule, values, schema.fields, context, selectedMetadataMap);
    if (!matched) return;

    (rule.actions || []).forEach((action, idx) => {
      switch (action.type) {
        case 'SHOW':
          if (action.targetFieldId) visibleMap[action.targetFieldId] = true;
          break;
        case 'HIDE':
          if (action.targetFieldId) visibleMap[action.targetFieldId] = false;
          break;
        case 'REQUIRE':
          if (action.targetFieldId) requiredMap[action.targetFieldId] = true;
          break;
        case 'OPTIONAL':
          if (action.targetFieldId) requiredMap[action.targetFieldId] = false;
          break;
        case 'LOCK':
          if (action.targetFieldId) disabledMap[action.targetFieldId] = true;
          break;
        case 'UNLOCK':
          if (action.targetFieldId) disabledMap[action.targetFieldId] = false;
          break;
        case 'ROUTE_SECTOR':
          if (action.sectorName && action.sectorName.trim()) {
            resolvedDestinationSector = action.sectorName.trim();
            matchedSectorRules.push({
              ruleName: rule.name || 'Regra Condicional',
              sectorName: resolvedDestinationSector,
            });
          }
          break;
        case 'ALERT_INFO':
        case 'ALERT_WARNING':
        case 'ALERT_ERROR_BLOCK': {
          const severity =
            action.type === 'ALERT_INFO' ? 'info' : action.type === 'ALERT_WARNING' ? 'warning' : 'error';
          const blocking = action.type === 'ALERT_ERROR_BLOCK';
          const alertObj: EvaluatedRuleAlert = {
            id: `${rule.id}-${idx}`,
            severity,
            message: action.message || 'Condição de regra ativada.',
            linkLabel: action.linkLabel,
            linkUrl: action.linkUrl,
            blocking,
          };
          if (action.targetFieldId) {
            if (!fieldAlerts[action.targetFieldId]) fieldAlerts[action.targetFieldId] = [];
            fieldAlerts[action.targetFieldId].push(alertObj);
          } else {
            globalAlerts.push(alertObj);
          }
          if (blocking) {
            blockingReasons.push(alertObj.message);
          }
          break;
        }
      }
    });
  });

  // Validações intrínsecas por campo visível
  schema.fields.forEach((f) => {
    if (!visibleMap[f.id]) return;
    const errs: string[] = [];
    const val = values[f.id];
    const strVal = val === null || val === undefined ? '' : String(val).trim();

    if (strVal !== '' && f.validations) {
      if (f.validations.regex) {
        try {
          const rx = new RegExp(f.validations.regex);
          if (!rx.test(strVal)) {
            errs.push(f.validations.regexMessage || 'Formato inválido para este campo.');
          }
        } catch {
          // Ignora regex malformada durante edição
        }
      }
      if (f.tipo === 'number') {
        const num = Number(strVal.replace(',', '.'));
        if (!isNaN(num)) {
          if (f.validations.min !== undefined && num < f.validations.min) {
            errs.push(`Valor mínimo permitido: ${f.validations.min}.`);
          }
          if (f.validations.max !== undefined && num > f.validations.max) {
            errs.push(`Valor máximo permitido: ${f.validations.max}.`);
          }
        }
      }
      if (f.validations.minLength !== undefined && strVal.length < f.validations.minLength) {
        errs.push(`Mínimo de ${f.validations.minLength} caracteres.`);
      }
      if (f.validations.maxLength !== undefined && strVal.length > f.validations.maxLength) {
        errs.push(`Máximo de ${f.validations.maxLength} caracteres.`);
      }
    }

    if (f.tipo === 'cpf' && strVal.replace(/\D/g, '').length === 11 && !validateCPF(strVal.replace(/\D/g, ''))) {
      errs.push('CPF inválido segundo dígitos verificadores.');
    }
    if (
      f.tipo === 'cnpj' &&
      f.validations?.validarCnpj !== false &&
      strVal.replace(/\D/g, '').length === 14 &&
      !validateCNPJ(strVal.replace(/\D/g, ''))
    ) {
      errs.push('CNPJ inválido segundo dígitos verificadores.');
    }

    if (errs.length > 0) {
      validationErrors[f.id] = errs;
    }
  });

  const pafValidation = validatePafDefenseSubmission(schema, values, context);
  if (pafValidation.active && pafValidation.status === 'ERROR') {
    Object.entries(pafValidation.fieldErrors).forEach(([fid, ferrs]) => {
      if (!validationErrors[fid]) validationErrors[fid] = [];
      ferrs.forEach((msg) => {
        if (!validationErrors[fid].includes(msg)) validationErrors[fid].push(msg);
      });
    });
  }

  return {
    visibleMap,
    requiredMap,
    disabledMap,
    globalAlerts,
    fieldAlerts,
    isBlockedByRule: blockingReasons.length > 0,
    blockingReasons,
    resolvedDestinationSector,
    matchedSectorRules,
    validationErrors,
    selectedMetadataMap,
    pafValidation,
  };
}

// ============================================================================
// VALIDAÇÃO CRUZADA DE DEFESA ADMINISTRATIVA CONTRA PAF / AUTO DE INFRAÇÃO
// ============================================================================

function normStrPlain(val?: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function parseStrictDateToYmd(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  const brMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    const dd = Number(brMatch[1]);
    const mm = Number(brMatch[2]);
    const yyyy = Number(brMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
      return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
    }
    return null;
  }
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const yyyy = Number(isoMatch[1]);
    const mm = Number(isoMatch[2]);
    const dd = Number(isoMatch[3]);
    if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31 && yyyy >= 1900 && yyyy <= 2100) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    return null;
  }
  return null;
}

function normalizeDocCode(val?: string): string {
  return String(val || '').trim().toUpperCase().replace(/\s+/g, '');
}

function stripDocPrefix(val: string): string {
  return val.replace(/^(AI|TI|AUTO|TERMO|N[º°O]?)[-:\s.]*/i, '').trim();
}

function docCodesMatch(inputRaw: string, candidateRaw?: string): boolean {
  const input = normalizeDocCode(inputRaw);
  const cand = normalizeDocCode(candidateRaw);
  if (!input || !cand) return false;
  if (input === cand) return true;
  const iStripped = stripDocPrefix(input);
  const cStripped = stripDocPrefix(cand);
  return Boolean(iStripped.length >= 2 && cStripped.length >= 2 && iStripped === cStripped);
}

export interface DetectedPafDefenseMapping {
  enabled: boolean;
  cnpjField?: FormFieldConfig;
  numeroAiField?: FormFieldConfig;
  dataAiField?: FormFieldConfig;
  representanteField?: FormFieldConfig;
  motivosField?: FormFieldConfig;
  diligenciasField?: FormFieldConfig;
}

export function detectPafDefenseMapping(schema: SmartFormSchema): DetectedPafDefenseMapping {
  const fields = schema.fields || [];
  const findByRoleOrHeuristic = (
    role: string,
    predicate: (f: FormFieldConfig, labelNorm: string) => boolean
  ): FormFieldConfig | undefined => {
    const byRole = fields.find((f) => f.dataBinding?.pafRole === role);
    if (byRole) return byRole;
    return fields.find((f) => predicate(f, normStrPlain(f.label) + ' ' + normStrPlain(f.id)));
  };

  const cnpjField = findByRoleOrHeuristic(
    'cnpj',
    (f, txt) =>
      f.tipo === 'empresa_vinculada' ||
      f.tipo === 'cnpj' ||
      txt.includes('cnpj') ||
      (f.tipo === 'lookup_db' && f.dataBinding?.dataSource === 'pj_empresas_login')
  );

  const numeroAiField = findByRoleOrHeuristic('numero_ai', (f, txt) => {
    if (f.tipo === 'date' || f.tipo === 'textarea' || f.tipo === 'file_upload') return false;
    const mentionsAiOrTermo =
      txt.includes('auto de infra') ||
      txt.includes('termo de infra') ||
      txt.includes('termo de inspec') ||
      txt.includes('numero_ai') ||
      txt.includes('numero ai') ||
      txt.includes('nº do auto') ||
      txt.includes('no do auto') ||
      txt.includes('numero do auto');
    const isDateLabel = txt.includes('data do auto') || txt.includes('data da infra') || txt.includes('data do termo');
    return mentionsAiOrTermo && !isDateLabel;
  });

  const dataAiField = findByRoleOrHeuristic('data_ai', (f, txt) => {
    const isDate = f.tipo === 'date' || txt.includes('data');
    const mentionsInfra =
      txt.includes('auto') ||
      txt.includes('infra') ||
      txt.includes('termo') ||
      txt.includes('autuacao') ||
      txt.includes('data_ai');
    return isDate && mentionsInfra;
  });

  const representanteField = findByRoleOrHeuristic(
    'representante',
    (f, txt) =>
      (f.tipo === 'text' || f.tipo === 'metadata_readonly') &&
      (txt.includes('representante') || txt.includes('signatario') || txt.includes('solicitante'))
  );

  const motivosField = findByRoleOrHeuristic(
    'motivos_defesa',
    (f, txt) =>
      f.tipo === 'textarea' ||
      txt.includes('motivos') ||
      txt.includes('razoes') ||
      txt.includes('alegac') ||
      txt.includes('justificativa')
  );

  const diligenciasField = findByRoleOrHeuristic(
    'pedido_diligencias',
    (_f, txt) => txt.includes('diligencia') || txt.includes('pedido')
  );

  const explicitEnabled = Boolean(
    schema.metadata?.integracaoPafDefesa ||
      fields.some((f) => f.dataBinding?.pafRole === 'numero_ai' || f.dataBinding?.pafRole === 'data_ai')
  );

  const titleOrCat = normStrPlain(`${schema.metadata?.title || ''} ${schema.metadata?.category || ''}`);
  const looksLikeDefenseForm =
    titleOrCat.includes('defesa') ||
    titleOrCat.includes('impugna') ||
    titleOrCat.includes('recurso auto') ||
    titleOrCat.includes('paf');

  const heuristicEnabled = Boolean(looksLikeDefenseForm && numeroAiField && dataAiField);
  const enabled = explicitEnabled || heuristicEnabled;

  return {
    enabled,
    cnpjField,
    numeroAiField,
    dataAiField,
    representanteField,
    motivosField,
    diligenciasField,
  };
}

export function resolveFormCnpjDigits(
  mapping: DetectedPafDefenseMapping,
  values: Record<string, any>,
  context: ResolvedFormContext
): string {
  if (mapping.cnpjField) {
    const digits = extractCnpjFromSelectedValue(values[mapping.cnpjField.id]);
    if (digits.length === 14) return digits;
    const rawDigits = String(values[mapping.cnpjField.id] || '').replace(/\D/g, '');
    if (rawDigits.length === 14) return rawDigits;
  }
  if (
    context.authUser &&
    (context.authUser.tipo === 'EMPRESA' || context.authUser.role === 'PORTAL_EMPRESA')
  ) {
    const authDigits = (context.authUser.documentoLimpo || context.authUser.documento || '').replace(/\D/g, '');
    if (authDigits.length === 14) return authDigits;
  }
  return '';
}

export function validatePafDefenseSubmission(
  schema: SmartFormSchema,
  values: Record<string, any>,
  context: ResolvedFormContext
): PafValidationResult {
  const mapping = detectPafDefenseMapping(schema);
  if (!mapping.enabled) {
    return { active: false, status: 'IDLE', fieldErrors: {} };
  }

  const numeroInput = mapping.numeroAiField ? String(values[mapping.numeroAiField.id] || '').trim() : '';
  const dataInput = mapping.dataAiField ? String(values[mapping.dataAiField.id] || '').trim() : '';
  const cnpjDigits = resolveFormCnpjDigits(mapping, values, context);
  const shouldValidateCnpj = mapping.cnpjField?.validations?.validarCnpj !== false;
  const fieldErrors: Record<string, string[]> = {};

  if (!numeroInput && !dataInput) {
    return {
      active: true,
      status: 'IDLE',
      empresaCnpj: cnpjDigits ? maskCNPJ(cnpjDigits) : undefined,
      message: shouldValidateCnpj
        ? 'Informe o CNPJ, o Número e a Data do Auto/Termo de Infração para validar o processo.'
        : 'Informe o Número e a Data do Auto/Termo de Infração para validar o processo (validação de CNPJ desativada).',
      fieldErrors,
    };
  }

  const targetNumErrorId = mapping.numeroAiField?.id || mapping.cnpjField?.id || '_global';
  const targetDataErrorId = mapping.dataAiField?.id || mapping.numeroAiField?.id || '_global';
  const targetCnpjErrorId = mapping.cnpjField?.id || targetNumErrorId;

  if (shouldValidateCnpj && cnpjDigits.length !== 14) {
    fieldErrors[targetCnpjErrorId] = [
      'CNPJ do estabelecimento autuado inválido ou não informado. Faça login no Portal da Empresa (PJ) ou preencha o CNPJ completo (14 dígitos).',
    ];
    return {
      active: true,
      status: 'ERROR',
      message: fieldErrors[targetCnpjErrorId][0],
      fieldErrors,
    };
  }

  const formattedCnpj = cnpjDigits.length === 14 ? maskCNPJ(cnpjDigits) : undefined;

  // Construir catálogo unificado de Autos de Infração (PAFs existentes + Termos autuados)
  interface CandidateAi {
    pafId?: string;
    termoId: string;
    numeroProcessoFisc?: string;
    numeroAutoInfracao: string;
    numeroTermo: string;
    dataInfracaoYmd: string | null;
    dataInfracaoBr: string;
    empresaRazaoSocial: string;
    empresaCnpj: string;
    dataFimPrazoDefesa?: string;
    faseAtual?: string;
  }

  const buildCandidates = (filterByCnpj: boolean): CandidateAi[] => {
    const list: CandidateAi[] = [];
    const covered = new Set<string>();

    (context.pafs || []).forEach((paf) => {
      const pCnpj = (paf.empresaCnpj || '').replace(/\D/g, '');
      if (filterByCnpj && pCnpj !== cnpjDigits) return;
      if (paf.termoId) covered.add(paf.termoId);
      const ymd = parseStrictDateToYmd(paf.dataInfracao);
      list.push({
        pafId: paf.id,
        termoId: paf.termoId,
        numeroProcessoFisc: paf.numeroProcessoFisc,
        numeroAutoInfracao: paf.numeroAutoInfracao,
        numeroTermo: paf.numeroTermo,
        dataInfracaoYmd: ymd,
        dataInfracaoBr: paf.dataInfracao,
        empresaRazaoSocial: paf.empresaRazaoSocial,
        empresaCnpj: paf.empresaCnpj || formattedCnpj || '',
        dataFimPrazoDefesa: paf.dataFimPrazoDefesa,
        faseAtual: paf.faseAtual,
      });
    });

    (context.termos || []).forEach((t) => {
      if (!t.autoInfracaoGerado || covered.has(t.id)) return;
      const emp = (context.empresas || []).find((e) => e.id === t.empresaId);
      const tCnpj = (emp?.cnpj || t.empresaCnpj || t.cnpj || '').replace(/\D/g, '');
      if (filterByCnpj && tCnpj !== cnpjDigits) return;
      const rawDate = t.dataFiscalizacao || t.dataHora || '';
      const ymd = parseStrictDateToYmd(rawDate);
      list.push({
        termoId: t.id,
        numeroAutoInfracao: t.numeroAutoInfracao || '',
        numeroTermo: t.numeroTermo || '',
        dataInfracaoYmd: ymd,
        dataInfracaoBr: ymd ? `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${ymd.slice(0, 4)}` : rawDate,
        empresaRazaoSocial: emp?.razaoSocial || t.empresaRazaoSocial || t.empresaNome || 'ESTABELECIMENTO AUTUADO',
        empresaCnpj: emp?.cnpj || t.empresaCnpj || t.cnpj || formattedCnpj || '',
      });
    });

    return list;
  };

  let candidates = shouldValidateCnpj
    ? buildCandidates(true)
    : cnpjDigits.length === 14
    ? buildCandidates(true)
    : buildCandidates(false);

  // Se validação de CNPJ estiver desativada e não houve correspondência pelo CNPJ digitado, busca por Nº + Data em toda a base
  if (!shouldValidateCnpj && candidates.length === 0) {
    candidates = buildCandidates(false);
  }

  if (candidates.length === 0) {
    fieldErrors[targetNumErrorId] = [
      shouldValidateCnpj && formattedCnpj
        ? `Nenhum Auto de Infração ou PAF localizado no sistema para o CNPJ ${formattedCnpj}.`
        : 'Nenhum Auto de Infração ou PAF localizado no sistema.',
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetNumErrorId][0],
      fieldErrors,
    };
  }

  if (!numeroInput) {
    fieldErrors[targetNumErrorId] = [
      'Informe o Número do Auto de Infração ou Termo de Inspeção para validar a defesa.',
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetNumErrorId][0],
      fieldErrors,
    };
  }

  let matchedNumCandidates = candidates.filter(
    (c) => docCodesMatch(numeroInput, c.numeroAutoInfracao) || docCodesMatch(numeroInput, c.numeroTermo)
  );

  if (!shouldValidateCnpj && matchedNumCandidates.length === 0 && cnpjDigits.length === 14) {
    matchedNumCandidates = buildCandidates(false).filter(
      (c) => docCodesMatch(numeroInput, c.numeroAutoInfracao) || docCodesMatch(numeroInput, c.numeroTermo)
    );
  }

  if (matchedNumCandidates.length === 0) {
    fieldErrors[targetNumErrorId] = [
      shouldValidateCnpj && formattedCnpj
        ? `O número "${numeroInput}" não corresponde a nenhum Auto de Infração ou Termo autuado para o CNPJ ${formattedCnpj}.`
        : `O número "${numeroInput}" não corresponde a nenhum Auto de Infração ou Termo autuado no sistema.`,
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetNumErrorId][0],
      fieldErrors,
    };
  }

  if (!dataInput) {
    fieldErrors[targetDataErrorId] = [
      'Informe a Data do Auto de Infração para confirmar a correspondência do registro.',
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetDataErrorId][0],
      fieldErrors,
    };
  }

  const inputDateYmd = parseStrictDateToYmd(dataInput);
  if (!inputDateYmd) {
    fieldErrors[targetDataErrorId] = [
      'Data do Auto de Infração inválida. Utilize o formato DD/MM/AAAA ou selecione no calendário.',
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetDataErrorId][0],
      fieldErrors,
    };
  }

  const exactMatch = matchedNumCandidates.find((c) => c.dataInfracaoYmd === inputDateYmd);
  if (!exactMatch) {
    const refDoc = matchedNumCandidates[0].numeroAutoInfracao || matchedNumCandidates[0].numeroTermo;
    fieldErrors[targetDataErrorId] = [
      shouldValidateCnpj && formattedCnpj
        ? `A data informada não confere com a lavratura do registro ${refDoc} para o CNPJ ${formattedCnpj}.`
        : `A data informada não confere com a lavratura do registro ${refDoc}.`,
    ];
    return {
      active: true,
      status: 'ERROR',
      empresaCnpj: formattedCnpj,
      message: fieldErrors[targetDataErrorId][0],
      fieldErrors,
    };
  }

  const todayYmd = new Date().toISOString().slice(0, 10);
  const classificacaoPrevista: 'TEMPESTIVA' | 'INTEMPESTIVA' =
    exactMatch.dataFimPrazoDefesa && todayYmd > exactMatch.dataFimPrazoDefesa
      ? 'INTEMPESTIVA'
      : 'TEMPESTIVA';

  return {
    active: true,
    status: 'VALID',
    matchedPafId: exactMatch.pafId,
    matchedTermoId: exactMatch.termoId,
    numeroProcessoFisc: exactMatch.numeroProcessoFisc,
    numeroAutoInfracao: exactMatch.numeroAutoInfracao,
    numeroTermo: exactMatch.numeroTermo,
    dataInfracao: exactMatch.dataInfracaoBr,
    empresaRazaoSocial: exactMatch.empresaRazaoSocial,
    empresaCnpj: exactMatch.empresaCnpj,
    classificacaoPrevista,
    dataFimPrazoDefesa: exactMatch.dataFimPrazoDefesa,
    message: `Auto de Infração validado: ${exactMatch.numeroAutoInfracao || exactMatch.numeroTermo}${exactMatch.numeroProcessoFisc ? ` • PAF nº ${exactMatch.numeroProcessoFisc}` : ''} • Lavrado em ${exactMatch.dataInfracaoBr} (${exactMatch.empresaRazaoSocial}).`,
    fieldErrors: {},
  };
}


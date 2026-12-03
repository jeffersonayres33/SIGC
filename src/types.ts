export type UserRole = 
  | 'DEVELOPER'
  | 'ADMIN'
  | 'FUNCIONARIO'
  | 'FISCAL'
  | 'JURIDICO'
  | 'FINANCEIRO'
  | 'DIRETORIA'
  | 'PORTAL_PROFISSIONAL'
  | 'PORTAL_EMPRESA';

export type SituacaoProfissional = 
  | 'Definitivo'
  | 'Provisório'
  | 'Transferido'
  | 'Falecido'
  | 'Jubilado'
  | 'Secundário'
  | 'Temporário'
  | 'Cancelado'
  | 'Baixado'
  | 'Licenciado'
  | 'Suspenso'
  | 'Remido'
  | string;

export type TipoAssociado = 
  | 'Farmacêutico'
  | 'Farmacêutico Bioquímico'
  | 'Farmacêutico Industrial'
  | 'Técnico em Farmácia'
  | 'Técnico em Análises Clínicas'
  | 'Não Farmacêutico'
  | string;

export type CondicaoFirma = 
  | 'Regular'
  | 'Irregular'
  | 'Ilegal'
  | 'Inativa'
  | 'Interditada'
  | 'Em Processo'
  | string;

export type TipoEmpresa = 
  | 'PRIVADO'
  | 'PÚBLICO'
  | 'FILANTRÓPICO'
  | string;

export type SituacaoFirma = 
  | 'Definitiva'
  | 'Provisória'
  | 'Fechada Mot. Desc.'
  | 'Extinta'
  | 'Temporária'
  | 'Baixada'
  | 'Suspensa'
  | string;

export type TipoSignatarioNotificado = 
  | 'RT' 
  | 'PROPRIETARIO' 
  | 'GERENTE' 
  | 'FUNCIONARIO' 
  | 'OUTRO' 
  | string;

export type CategoriaCadastroBasico = 
  | 'TIPO_PROFISSIONAL'
  | 'HABILITACAO'
  | 'SITUACAO_PROFISSIONAL'
  | 'TIPO_EMPRESA'
  | 'SITUACAO_EMPRESA'
  | 'MUNICIPIO'
  | 'NATUREZA_ATIVIDADE'
  | 'SITUACAO_VINCULO'
  | 'TIPO_REQUERIMENTO_PROTOCOLO'
  | 'SETOR_PROTOCOLO'
  | 'STATUS_PROTOCOLO'
  | 'MOTIVO_SITUACAO_EMPRESA'
  | 'MOTIVO_SITUACAO_PROFISSIONAL'
  | 'ASSUNTO_REQUERIMENTO_PF'
  | 'ASSUNTO_REQUERIMENTO_PJ'
  | 'CARGO_FUNCIONARIO'
  | 'SETOR_LOTACAO'
  | 'GRUPO_ACESSO_FUNCIONARIO'
  | 'CATEGORIA_FORMULARIO_DINAMICO'
  | 'ZONA_EMPRESA'
  | 'ADMIN_PARAMETRO';

export interface ItemCadastroBasico {
  id: string;
  categoria: CategoriaCadastroBasico;
  nome: string;
  codigo?: string;
  descricao?: string;
  ativo: boolean;
  ordem?: number;
  modulosPermitidos?: string[];
  cargoId?: string;
  cargoNome?: string;
  setorId?: string;
  setorNome?: string;
  selecionarEmpresaVinculada?: boolean;
  zonaObrigatoria?: boolean;
}

export type TipoExigenciaAssistencia = 'ASSISTENCIA_PLENA' | 'HORAS_DIARIAS' | 'HORAS_SEMANAIS' | 'SEM_HORA_DEFINIDA';

export interface RegraAssistenciaFarmaceutica {
  id: string;
  municipio: string;
  tipoEstabelecimento: string;
  tipoExigencia: TipoExigenciaAssistencia;
  horasMinimas: number;
  descricao?: string;
  baseLegal?: string;
  ativo: boolean;
}

export interface HorarioFuncionamentoItem {
  dia: 'Segunda' | 'Terça' | 'Quarta' | 'Quinta' | 'Sexta' | 'Sábado' | 'Domingo' | 'Feriados' | string;
  ativo: boolean;
  inicio1: string;
  fim1: string;
  inicio2?: string;
  fim2?: string;
  totalHorasDia?: number;
}

export interface HorarioAssistenciaItem {
  dia: 'Segunda' | 'Terça' | 'Quarta' | 'Quinta' | 'Sexta' | 'Sábado' | 'Domingo' | 'Feriados' | string;
  ativo: boolean;
  inicio1: string;
  fim1: string;
  inicio2?: string;
  fim2?: string;
  profissionalNome?: string;
  profissionalInscricao?: string;
  totalHorasDia?: number;
}

export interface Socio {
  nome: string;
  cpf: string;
  rg?: string;
  participacaoPct: number;
  tipo: 'Administrador' | 'Cotista' | 'Investidor' | string;
}

export interface HorarioTrabalhoRT {
  dia: 'Domingo' | 'Segunda' | 'Terça' | 'Quarta' | 'Quinta' | 'Sexta' | 'Sábado' | 'Feriados' | string;
  ativo?: boolean;
  inicio1: string;
  fim1: string;
  inicio2?: string;
  fim2?: string;
  totalHorasDia?: number;
}

export interface ResponsavelTecnico {
  profissionalId: string;
  profissionalInscricao: string;
  profissionalNome: string;
  tipo?: 'F' | 'O' | string; // F = Farmacêutico
  cargo: 'RESPONSÁVEL TÉCNICO' | 'RT PRINCIPAL' | 'RT SUBSTITUTO' | 'RT ASSISTENTE' | 'RT PLANTONISTA' | string;
  situacaoVinculo?: 'CTPS' | 'CONTRATO SOCIAL' | 'PRESTADOR DE SERVIÇOS' | 'ESTATUTÁRIO' | string;
  dataInicio: string;
  cargaHorariaSemanal: number;
  horarios?: HorarioTrabalhoRT[];
}

export interface Profissional {
  id: string;
  inscricao: string;
  inscricaoAnterior?: string;
  inscricaoDefinitivaAnterior?: string;
  nome: string;
  cpf: string;
  rg: string;
  orgaoExpeditor: string;
  dataNascimento: string;
  sexo: 'M' | 'F' | 'Outro' | string;
  nacionalidade: string;
  naturalidade: string;
  nomeMae: string;
  nomePai?: string;
  situacao: SituacaoProfissional;
  motivoSituacao?: string;
  dtInicioInscProvisoria?: string;
  dtVencInscProvisoria?: string;
  dataSolicitacaoBaixa?: string;
  dataReabilitacao?: string;
  dataConversaoDefinitiva?: string;
  transferidoOutroRegional?: boolean;
  nrInscricaoRegionalOrigem?: string;
  anuidRefAnoInscricaoEmDia?: boolean;
  ufRegionalOrigem?: string;
  anuidadeReduzida?: boolean;
  isentoAnuidade?: boolean;
  eVotante?: boolean;
  eMilitar?: boolean;
  dtVenctoMilitar?: string;
  recadastrado?: boolean;
  dataRecadastramento?: string;
  estadoCivil?: string;
  dataMandatoSeguranca?: string;
  orgaoMandatoSeguranca?: string;
  observacaoMandato?: string;
  formaEnvioBoletoParcelamento?: string;
  grupoSanguineo?: string;
  fatorRH?: string;
  doadorOrgaosTecidos?: boolean;
  participouCursoQualifarma?: string;
  rgDataExpedicao?: string;
  rgDataVencimento?: string;
  tituloEleitoral?: string;
  tituloZona?: string;
  tituloSecao?: string;
  tituloUfExp?: string;
  reservista?: string;
  cartTrabalho?: string;
  cartTrabalhoSerie?: string;
  cartTrabalhoUfExp?: string;
  cartTrabalhoDataExp?: string;
  nomeSocial?: string;
  tipoAssociado: TipoAssociado;
  habilitacoes?: string[];
  dataInscricao: string;
  dataColacaoGrau: string;
  dataExpDiploma: string;
  faculdade: string;
  emailComercial: string;
  emailPessoal: string;
  telefone: string;
  celular: string;
  endereco: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  statusFinanceiro?: 'Adimplente' | 'Inadimplente' | 'Isento' | 'Parcelamento' | string;
  carteiraProfissional?: string;
  fotoUrl?: string;
  observacoes?: string;
  bloqueado?: boolean;
  motivoBloqueio?: string;
  dataBloqueio?: string;
  dataDesbloqueioPrevista?: string;
  usuarioBloqueio?: string;
  observacoesBloqueio?: string;
  senhaHash?: string;
  primeiroAcessoPendente?: boolean;
  zerarSenhaPendente?: boolean;
  tokenPrimeiroAcesso?: string;
  expiracaoTokenPrimeiroAcesso?: string;
  ultimoAcesso?: string;
  eColaboradorCRF?: boolean;
  matriculaColaborador?: string;
}

export interface Empresa {
  id: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  inscricao: string;
  inscricaoAnterior?: string;
  inscricaoDefinitivaAnterior?: string;
  inscricaoEstadual?: string;
  categoria: string;
  categoriaEmpresa?: string;
  tipoEstabelecimento: string;
  naturezaAtividade?: string;
  tipoEmpresa: TipoEmpresa | string;
  condicao: CondicaoFirma | string;
  situacao: SituacaoFirma | string;
  motivoSituacao?: string;
  dtInicioInscProvisoria?: string;
  dtVencInscProvisoria?: string;
  dataConversaoDefinitiva?: string;
  capitalSocial?: number;
  assistenciaPlena: boolean;
  isentoAnuidade?: boolean;
  anuidadeReduzida?: boolean;
  recadastrado?: boolean;
  dataRecadastramento?: string;
  isentoTaxaCertificado?: boolean;
  horarioPlantao?: string;
  horasTolerancia?: number | string;
  dataInscricao: string;
  validadeCRT?: string;
  numeroCRT?: string;
  numeroProcesso?: string;
  endereco: string;
  complemento?: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  zona?: string;
  rota?: string;
  area?: string;
  telefone: string;
  email: string;
  socios?: Socio[];
  responsaveisTecnicos?: ResponsavelTecnico[];
  responsavelTecnico?: string;
  crfResponsavel?: string;
  statusFinanceiro?: 'Adimplente' | 'Inadimplente' | 'Em Cobrança' | string;
  latitude?: number;
  longitude?: number;
  ultimaFiscalizacao?: string;
  resultadoUltimaFiscalizacao?: 'Regular' | 'Notificado' | 'Autuado' | string;
  horariosFuncionamento?: HorarioFuncionamentoItem[];
  horariosAssistencia?: HorarioAssistenciaItem[];
  cargaHorariaFuncionamentoSemanal?: number;
  cargaHorariaAssistenciaSemanal?: number;
  justificativaCondicao?: string;
  regraAssistenciaAplicada?: string;
  bloqueado?: boolean;
  motivoBloqueio?: string;
  dataBloqueio?: string;
  dataDesbloqueioPrevista?: string;
  usuarioBloqueio?: string;
  observacoesBloqueio?: string;
  senhaHash?: string;
  primeiroAcessoPendente?: boolean;
  zerarSenhaPendente?: boolean;
  tokenPrimeiroAcesso?: string;
  expiracaoTokenPrimeiroAcesso?: string;
  ultimoAcesso?: string;
}

export interface LancamentoFinanceiro {
  id: string;
  targetId: string;
  targetTipo: 'PROFISSIONAL' | 'EMPRESA';
  targetNome: string;
  targetDoc: string;
  targetInscricao: string;
  descricao: string;
  tipo: 'Anuidade' | 'Taxa ART' | 'Taxa CRT' | 'Taxa Inscrição' | 'Auto de Multa' | 'Certidão' | 'Parcelamento' | string;
  exercicio: number;
  parcela?: string;
  valorOriginal: number;
  desconto: number;
  jurosMulta: number;
  valorTotal: number;
  dataEmissao: string;
  dataVencimento: string;
  dataPagamento?: string;
  status: 'Pendente' | 'Pago' | 'Vencido' | 'Cancelado' | 'Parcelado' | 'Em Cobrança Judicial' | string;
  codigoBarras: string;
  linhaDigitavel: string;
  pixCopiaECola: string;
}

export interface ProcessoCobranca {
  id: string;
  targetId: string;
  targetTipo: 'PROFISSIONAL' | 'EMPRESA';
  targetNome: string;
  targetDoc: string;
  targetInscricao: string;
  valorTotalDebito: number;
  qtdLancamentos: number;
  faseCobranca: 'Notificação Amigável' | 'Carta de 30 Dias' | 'Notificação Extrajudicial' | 'Inscrição Dívida Ativa' | 'Protesto em Cartório' | 'Execução Fiscal' | string;
  dataInicio: string;
  dataUltimaNotificacao: string;
  dataLimiteDefesa: string;
  numeroCDA?: string;
  livroCDA?: string;
  folhaCDA?: string;
  dataCDA?: string;
  numeroProcessoJudicial?: string;
  statusAcordo: 'Sem Acordo' | 'Acordo Solicitado' | 'Acordo Firmado' | 'Acordo Rompido' | string;
  parcelasAcordo?: number;
  valorParcelaAcordo?: number;
  historicoNotificacoes: {
    data: string;
    tipo: string;
    descricao: string;
    usuario: string;
  }[];
}

export interface TermoFiscalizacao {
  id: string;
  numeroTermo: string;
  numeroAutoInfracao?: string;
  tipoTermo?: string;
  tipoVisita?: string;
  empresaId: string;
  empresaInscricao?: string;
  empresaRazaoSocial?: string;
  razaoSocial?: string;
  empresaNome?: string;
  empresaCnpj?: string;
  cnpj?: string;
  endereco?: string;
  bairro?: string;
  cidade?: string;
  rota?: string;
  dataFiscalizacao?: string;
  horaFiscalizacao?: string;
  dataHora?: string;
  dataEdicao?: string;
  editadoPor?: string;
  fiscalId?: string;
  fiscalNome?: string;
  fiscalMatricula?: string;
  matriculaFiscal?: string;
  fiscalAssinanteNome?: string;
  fiscalAssinanteMatricula?: string;
  fiscalNumeroInscricao?: string;
  latitude?: number | null;
  longitude?: number | null;
  enderecoGeo?: string;
  presencaRT?: boolean;
  rtPresente?: boolean;
  rtNomePresente?: string;
  rtPresenteNome?: string;
  rtCrfPresente?: string;
  rtPresenteInscricao?: string;
  motivoAusenciaRT?: string;
  documentosVerificados?: {
    crtAfixada?: boolean;
    manualBoasPraticas?: boolean;
    livroControlados?: boolean;
    autorizacaoAnvisa?: boolean;
    alvaraSanitario?: boolean;
    licencaAmbiental?: boolean;
    [key: string]: boolean | undefined;
  };
  relatoFiscal?: string;
  irregularidadesConstatadas?: string[];
  infracoesIdentificadas?: string[];
  artigosIncorridos?: string[];
  autoInfracaoGerado?: boolean;
  valorMultaPrevisto?: number;
  orientacoesFiscais?: string;
  observacoesNotificado?: string;
  prazoRegularizacaoDias?: number;
  notificacaoPrazoDias?: number;
  status?: string;
  statusSincronizacao?: string;
  assinaturaFiscal?: string;
  assinaturaFiscalDataHora?: string;
  assinaturaResponsavel?: string;
  assinaturaNotificado?: string;
  assinaturaNotificadoDataHora?: string;
  recusaAssinatura?: boolean;
  motivoRecusa?: string;
  tipoSignatarioNotificado?: string;
  nomeSignatarioNotificado?: string;
  documentoSignatarioNotificado?: string;
  inscricaoSignatarioNotificado?: string;
  cargoSignatarioNotificado?: string;
  motivoAssinaturaTerceiro?: string;
  hashValidacaoDigital?: string;
  fotosComprovantes?: string[];
  fotoEvidencias?: string[];
  sincronizado?: boolean;

  // Campos específicos do App Mobile / Tablet dos Fiscais de Campo
  encontrava?: 'Aberta' | 'Fechada' | string;
  motivoFechada?: string;
  rtSituacao?: 'Presente' | 'Ausente' | 'Não possui' | 'Não possui Farm.Sub ou A.T' | 'Fiscalização Realizada fora do HAT' | 'Dentro do prazo de 30 dias' | string;
  respTecnicoSelecionadoNome?: string;
  respTecnicoSelecionadoTipo?: string;
  respTecnicoSelecionadoInscricao?: string;
  rtPresenteMomentoNome?: string;
  outrasObservacoesGerais?: string;
  observacao?: string;

  // Notificação
  notificacaoAtiva?: boolean;
  numeroNotificacao?: string;
  notificacaoTexto?: string;
  notificacaoObservacoes?: string;

  // Intimação
  intimacaoAtiva?: boolean;
  numeroIntimacao?: string;
  intimacaoCrtAtualizada?: boolean;
  intimacaoCrtLocalVisivel?: boolean;
  intimacaoAlteracaoSocial?: boolean;
  intimacaoOutrasObservacoes?: string;

  // Autuação (Auto de Infração)
  autuacaoAtiva?: boolean;
  autuacaoAusente?: boolean;
  autuacaoSemRt?: boolean;
  autuacaoChi?: boolean;
  autuacaoSemSubstituto?: boolean;
  autuacaoIlegal?: boolean;
  autuacaoPrivativas?: boolean;
  autuacaoOutrasObservacoes?: string;

  // Informações prestadas por
  atendenteCargo?: string;
  atendenteNome?: string;
  atendenteRg?: string;
  atendenteCpf?: string;
  atendenteInscricao?: string;

  // Assinaturas Digitais do Tablet
  assinaturaEstabelecimento?: string;
  assinaturaEstabelecimentoDataHora?: string;
  observacaoRecusa?: string;

  // Perfil de Assistência incluído opcionalmente no termo
  incluirPerfilNoTermo?: boolean;
  perfilAssistenciaResumo?: string;
}

export type PerfilAssistenciaNumero = 1 | 2 | 3 | 4 | 5;

export interface PerfilAssistenciaResultado {
  empresaId: string;
  perfil: PerfilAssistenciaNumero;
  perfilTitulo: string;
  perfilDescricao: string;
  percentualPresenca: number;
  totalInspecoes: number;
  presentes: number;
  ausentes: number;
  outros: number;
  ehIrregularOuIlegal: boolean;
  periodoLabel: string;
  dataInicioIso: string | null;
  dataFimIso: string | null;
  termosNoPeriodo: TermoFiscalizacao[];
}

export interface RelatorioFiltro {
  tipo: 'profissionais' | 'empresas' | 'financeiro' | 'fiscalizacao' | 'juridico';
  dataInicio?: string;
  dataFim?: string;
  situacao?: string;
  categoria?: string;
  municipio?: string;
  formato: 'PDF' | 'EXCEL' | 'CSV';
}

export interface ProtocoloProcesso {
  id: string;
  numeroProtocolo: string;
  tipo: string;
  assunto?: string;
  interessado: string;
  documentoInteressado: string;
  tipoInteressado?: 'PROFISSIONAL' | 'EMPRESA' | 'PUBLICO';
  vinculoId?: string;
  vinculoInscricao?: string;
  vinculoDetalhes?: string;
  contatoEmail?: string;
  contatoTelefone?: string;
  dataInscricao: string;
  dataAbertura: string;
  dataUltimaAtualizacao: string;
  prazoResposta: string;
  status: 'Em Análise' | 'Aguardando Documentação' | 'Aprovado' | 'Indeferido' | 'Concluído' | string;
  setorAtual: string;
  conselheiroRelator?: string;
  parecerRelator?: string;
  decisaoPlenario?: string;
  anexos: string[];
  anexosDetalhados?: {
    nome: string;
    tamanho: number;
    tamanhoBytes?: number;
    tipo: string;
    url?: string;
    storagePath?: string;
    armazenamento?: 'SUPABASE_STORAGE' | 'DATA_URL';
    dataUpload?: string;
  }[];
  conteudoCompletoFormulario?: Record<string, any>;
  historico: {
    data: string;
    setor: string;
    descricao: string;
    responsavel: string;
  }[];
}

export type FormSessionVar =
  | 'none'
  | '{{user.nome}}'
  | '{{user.cpf}}'
  | '{{user.cnpj}}'
  | '{{user.crf}}'
  | '{{user.email}}'
  | '{{user.telefone}}'
  | '{{user.tipo}}';

export type FormDataSourceType =
  | 'none'
  | 'pj_empresas_login'
  | 'pj_profissionais_por_cnpj'
  | 'pf_empresas_vinculadas'
  | 'cadastros_basicos';

export type FormAutoFillProperty =
  | 'none'
  | 'razaoSocial'
  | 'cnpj'
  | 'inscricao'
  | 'endereco'
  | 'horarioFuncionamento'
  | 'statusRegularidade'
  | 'certidaoValidade'
  | 'nome'
  | 'cpf'
  | 'crf'
  | 'email'
  | 'cargaHoraria';

export type FormRuleOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'greater_than'
  | 'less_than'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_valid'
  | 'is_invalid';

export type FormRuleActionType =
  | 'SHOW'
  | 'HIDE'
  | 'REQUIRE'
  | 'OPTIONAL'
  | 'LOCK'
  | 'UNLOCK'
  | 'ALERT_INFO'
  | 'ALERT_WARNING'
  | 'ALERT_ERROR_BLOCK'
  | 'ROUTE_SECTOR';

export interface FormFieldValidation {
  regex?: string;
  regexMessage?: string;
  min?: number;
  max?: number;
  minLength?: number;
  maxLength?: number;
  allowedMimeTypes?: string[];
  maxSizeMb?: number;
  validarCnpj?: boolean;
}

export type FormPafRole =
  | 'none'
  | 'cnpj'
  | 'numero_ai'
  | 'data_ai'
  | 'representante'
  | 'motivos_defesa'
  | 'pedido_diligencias';

export interface FormDataBinding {
  sessionVar?: FormSessionVar;
  dataSource?: FormDataSourceType;
  cadastroCategoria?: string;
  dependsOnFieldId?: string;
  autoFillFromFieldId?: string;
  autoFillProperty?: FormAutoFillProperty;
  pafRole?: FormPafRole;
}

export interface FormRuleAction {
  type: FormRuleActionType;
  targetFieldId?: string;
  message?: string;
  linkLabel?: string;
  linkUrl?: string;
  sectorName?: string;
}

export interface FormConditionalRule {
  id: string;
  name?: string;
  active: boolean;
  condition: {
    sourceType: 'field' | 'session' | 'lookup_meta';
    sourceFieldId: string;
    metaProperty?: string;
    operator: FormRuleOperator;
    value: string;
  };
  actions: FormRuleAction[];
}

export interface FormSectionConfig {
  id: string;
  title: string;
  description?: string;
}

export interface FormFieldConfig {
  id: string;
  sectionId?: string;
  label: string;
  tipo:
    | 'text'
    | 'number'
    | 'email'
    | 'date'
    | 'select'
    | 'multiselect'
    | 'textarea'
    | 'radio'
    | 'checkbox'
    | 'cpf'
    | 'cnpj'
    | 'endereco_cep'
    | 'file_upload'
    | 'empresa_vinculada'
    | 'profissional_vinculado'
    | 'empresas_profissional_vinculado'
    | 'lookup_db'
    | 'metadata_readonly'
    | 'alert_banner'
    | 'section_divider'
    | 'signature_terms'
    | string;
  obrigatorio: boolean;
  somenteLeitura?: boolean;
  opcoes?: string[];
  placeholder?: string;
  ajuda?: string;
  larguraCol?: number | string;
  validations?: FormFieldValidation;
  dataBinding?: FormDataBinding;
  alertConfig?: {
    variant: 'info' | 'warning' | 'error';
    title: string;
    body: string;
  };
  termsText?: string;
}

export interface SmartFormSchema {
  schemaVersion: '2.0';
  metadata: {
    title: string;
    description: string;
    category: string;
    targetAudience: 'PF' | 'PJ' | 'AMBOS';
    defaultSector: string;
    initialStatus: string;
    slaDays: number;
    allowAnonymous: boolean;
    integracaoPafDefesa?: boolean;
    version: number;
    updatedAt: string;
  };
  sections: FormSectionConfig[];
  fields: FormFieldConfig[];
  rules: FormConditionalRule[];
}

export interface HistoricoVinculoProfissional {
  id: string;
  profissionalId: string;
  profissionalInscricao?: string;
  profissionalNome?: string;
  empresaId: string;
  empresaRazaoSocial: string;
  empresaNomeFantasia?: string;
  empresaCnpj: string;
  empresaInscricao?: string;
  cargo: string;
  situacaoVinculo?: string;
  cargaHorariaSemanal: number;
  dataInicio: string;
  dataBaixa?: string;
  motivoBaixa?: string;
  protocoloBaixa?: string;
  status: 'Ativo' | 'Baixado' | 'Suspenso';
}

export type FormularioCampo = FormFieldConfig;

export interface FormularioDinamico {
  id: string;
  titulo: string;
  categoria: string;
  descricao: string;
  publicoAlvo?: string;
  versao: string | number;
  ativo: boolean;
  campos: FormFieldConfig[];
  respostasRecebidas: number;
  dataCriacao: string;
  
  // Destinos de publicação
  publicarProfissional?: boolean;
  publicarEmpresa?: boolean;
  publicarSite?: boolean;

  // Configuração de Tramitação Automática de Protocolos
  setorTramitacaoId?: string;
  setorTramitacaoNome?: string;
  statusProtocoloInicial?: string;
  prazoDiasConclusao?: number; // Prazo limite em dias para conclusão do processo
  permiteAnonimo?: boolean; // Habilitar envio de denúncia/manifestação anônima

  // Vínculos ao Peticionamento
  vincularEmpresasProfissional?: boolean;
  vincularProfissionaisEmpresa?: boolean;

  // Configuração de Anexos
  permiteAnexos?: boolean;
  tiposAnexosPermitidos?: string[]; // ['.pdf', '.docx', '.jpg', '.png']
  tamanhoMaximoMb?: number;
  instrucoesAnexo?: string;

  // Integração Automática com PAF (Defesa Administrativa)
  integracaoPafDefesa?: boolean;

  // Schema JSON v2.0 Estruturado (Blocos, Data Binding, Regras Condicionais)
  schemaJson?: SmartFormSchema;
}

export interface RespostaFormulario {
  id: string;
  formularioId: string;
  formularioTitulo: string;
  autorNome: string;
  autorDocumento: string;
  autorEmail?: string;
  autorTelefone?: string;
  canalOrigem?: 'PROFISSIONAL' | 'EMPRESA' | 'SITE' | string;
  protocoloGerado: string;
  setorDestinoResolvido?: string;
  vinculoId?: string;
  vinculoInscricao?: string;
  vinculoDetalhes?: string;
  dataEnvio: string; // ISO ou DD/MM/AAAA HH:mm
  respostas?: Record<string, any>;
  dadosCampos?: Record<string, any>;
  anexos?: {
    nome: string;
    tamanho: number;
    tamanhoBytes?: number;
    tipo: string;
    url?: string;
    storagePath?: string;
    armazenamento?: 'SUPABASE_STORAGE' | 'DATA_URL';
    dataUpload?: string;
  }[];
  status: 'Em Análise' | 'Aprovado' | 'Indeferido' | 'Concluído' | 'Pendente' | string;
}

export interface MicrosservicoStatus {
  id: string;
  nome: string;
  descricao: string;
  rota?: string;
  rotaGateway?: string;
  status: 'ONLINE' | 'DEGRADADO' | 'OFFLINE' | 'HEALTHY' | string;
  versao: string;
  latenciaMediaMs: number;
  uptimePct?: number;
  requisicoesHoje?: number;
  rps?: number;
  cpuPct?: number;
  memoriaPct?: number;
  memoriaMb?: number;
  instanciasAtivas?: number;
  tecnologias?: string[];
  [key: string]: any;
}

export interface HistoricoAuditoria {
  id: string;
  targetId: string;
  targetTipo: 'PROFISSIONAL' | 'EMPRESA';
  usuario: string;
  dataAlteracao?: string;
  dataFormatada: string;
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
}

export interface PermissoesAcoesModulo {
  visualizar: boolean;
  editar: boolean;
  deletar: boolean;
}

export interface RecursoConfigPortal {
  liberado: boolean;
  permiteEditar?: boolean;
  permiteEmitir?: boolean;
}

export interface RegraAcessoInscrito {
  permiteAcessoAoPortal: boolean;
  recursosPortal?: {
    // Recursos PF
    dadosCadastrais?: RecursoConfigPortal;
    vinculosProfissionais?: RecursoConfigPortal;
    certidaoQuitacao?: RecursoConfigPortal;
    anuidadeFinanceiro?: RecursoConfigPortal;
    protocolosProcessos?: RecursoConfigPortal;
    requerimentoEletronico?: RecursoConfigPortal;

    // Recursos PJ
    dadosEstabelecimento?: RecursoConfigPortal;
    certidaoCrtDigital?: RecursoConfigPortal;

    [key: string]: RecursoConfigPortal | undefined;
  };
  modulosPermitidos: string[];
  permissoesAcoes: Record<string, PermissoesAcoesModulo>;
  recursosPermitidos: {
    emissaoCertidaoRegularidade?: boolean;
    emissaoCertidaoQuitacao?: boolean;
    emissaoDeclaracaoInscricao?: boolean;
    emissaoCrt?: boolean;
    solicitacaoAnotacaoRT?: boolean;
    baixaResponsabilidadeTecnica?: boolean;
    emissaoBoletosAnuidade?: boolean;
    geracaoPixInstantaneo?: boolean;
    parcelamentoAnuidade?: boolean;
    atualizacaoCadastralEndereco?: boolean;
    atualizacaoCadastralContato?: boolean;
    carteiraDigitalVirtual?: boolean;
    envioProtocolosRequerimentos?: boolean;
    preenchimentoFormularios?: boolean;
    [key: string]: boolean | undefined;
  };
}

export interface RegraAcessoConselheirosDiretores {
  permiteAcessoPortalConselheiro: boolean;
  permiteAcessoPortalDiretoria: boolean;
  recursosConselheiro: {
    processoIntegralPaf: boolean;
    emitirVotoModeloD: boolean;
    solicitarDiligencias: boolean;
    devolverParaAlteracao: boolean;
  };
  recursosDiretoria: {
    processoIntegralPaf: boolean;
    despacharAdReferendumModeloA: boolean;
    designarRelatorModeloC: boolean;
    suspenderDecisaoArt32: boolean;
    devolverParaAlteracao: boolean;
  };
}

export interface Funcionario {
  id: string;
  nome: string;
  cpf: string;
  rg?: string;
  matricula: string;
  email: string;
  telefone?: string;
  celular?: string;
  fotoUrl?: string;
  cargoId: string;
  cargoNome: string;
  numeroInscricao?: string; // Número de Inscrição / CRF do Fiscal
  setorId: string;
  setorNome: string;
  permissoesModulos: string[];
  permissoesAcoes?: Record<string, PermissoesAcoesModulo>; // Controle granular de Visualizar, Editar e Deletar por módulo
  ativo: boolean;
  dataAdmissao: string;
  senhaHash?: string;
  primeiroAcessoPendente?: boolean;
  zerarSenhaPendente?: boolean;
  tokenPrimeiroAcesso?: string;
  expiracaoTokenPrimeiroAcesso?: string;
  ultimoAcesso?: string;
  observacoes?: string;
  possuiInscricaoProfissional?: boolean;
  numeroInscricaoProfissional?: string;
  setorPermissaoProtocolos?: 'APENAS_MEU' | 'TODOS' | 'CUSTOMIZADO';
  setoresPermitidosProtocolos?: string[];
  responsavelPermissaoProtocolos?: 'APENAS_EU' | 'MEU_SETOR' | 'TODOS';
}

export interface AuthProfile {
  id: string;
  tipo: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA' | 'ADMIN';
  titulo: string; // Ex: 'Colaborador do Conselho' ou 'Profissional Inscrito (PF)'
  subtitulo: string; // Ex: 'Fiscal de Farmácia - DEFIS' ou 'Farmacêutico - Reg. CRF-AM 4150'
  identificacao: string; // Ex: 'Matrícula: FISC-042' ou 'Inscrição: 4150'
  badge: string; // Ex: 'FISCALIZAÇÃO' ou 'PORTAL DO INSCRITO'
  role: UserRole;
  permissoes: string[];
  permissoesAcoes?: Record<string, PermissoesAcoesModulo>;
  fotoUrl?: string;
  ativo?: boolean;
}

export interface AuthUser {
  id: string;
  tipo: 'FUNCIONARIO' | 'PROFISSIONAL' | 'EMPRESA' | 'ADMIN';
  nome: string;
  documento: string; // CPF ou CNPJ formatado
  documentoLimpo: string; // apenas dígitos
  email?: string;
  cargoOuTitulo?: string;
  numeroInscricao?: string;
  matricula?: string;
  role: UserRole;
  fotoUrl?: string;
  permissoes?: string[];
  permissoesAcoes?: Record<string, PermissoesAcoesModulo>; // Controle granular ativo para a sessão
  precisaTrocarSenha?: boolean;
  ultimoAcesso?: string;
  perfisDisponiveis?: AuthProfile[]; // Preenido quando o mesmo CPF possui vínculo de Funcionário e Profissional
}

export interface SiteNoticia {
  id: string;
  titulo: string;
  resumo: string;
  conteudo: string;
  categoria: string;
  dataPublicacao: string;
  autor: string;
  imagemUrl?: string;
  destaque?: boolean;
  publicado: boolean;
  ordem?: number;
}

export interface SiteBanner {
  id: string;
  titulo: string;
  subtitulo?: string;
  imagemUrl?: string;
  textoBotao?: string;
  linkDestino?: string;
  ordem: number;
  ativo: boolean;
}

export interface SiteMenuItem {
  id: string;
  label: string;
  url: string;
  ordem: number;
  ativo: boolean;
  abrirNovaAba?: boolean;
}

export interface TransparenciaMenuItem {
  id: string;
  label: string;
  tipo: 'CATEGORIA' | 'LINK_EXTERNO';
  categoriaFiltro?: string;
  url?: string;
  descricao?: string;
  ordem: number;
  ativo: boolean;
  abrirNovaAba?: boolean;
}

export interface SiteConfig {
  id?: string;
  noticiasPorPagina: number;
  logoUrl?: string;
  tituloSite?: string;
  subtituloSite?: string;
  menus: SiteMenuItem[];
  transparenciaMenus?: TransparenciaMenuItem[];
}

export type ProtocoloCorOpcao =
  | 'vermelho'
  | 'amarelo'
  | 'cinza'
  | 'verde'
  | 'azul'
  | 'laranja'
  | 'roxo';

export type ProtocoloCorEscopo = 'TODOS' | 'STATUS' | 'SETOR' | 'TIPO_INTERESSADO';
export type ProtocoloCorCondicao = 'VENCIDO' | 'PRAZO_RESTANTE' | 'STATUS_IGUAL';
export type ProtocoloCorOperador = 'MENOR_IGUAL' | 'MENOR' | 'IGUAL' | 'MAIOR_IGUAL';

export interface ProtocoloCorRegra {
  id: string;
  nome: string;
  ativo: boolean;
  ordem: number;
  escopo: ProtocoloCorEscopo;
  escopoValor?: string;
  condicao: ProtocoloCorCondicao;
  operador?: ProtocoloCorOperador;
  percentualLimite?: number;
  statusAlvo?: string;
  cor: ProtocoloCorOpcao;
  mostrarLegendaDias?: boolean;
}

export interface TransparenciaDocumento {
  id: string;
  titulo: string;
  descricao?: string;
  categoria: string;
  exercicio: number;
  competencia?: string;
  dataPublicacao: string;
  valorTotal?: number;
  responsavel?: string;
  numeroDocumento?: string;
  arquivoNome?: string;
  arquivoTipo?: string;
  arquivoTamanho?: number;
  arquivoTamanhoBytes?: number;
  arquivoUrl?: string;
  storagePath?: string;
  publicado: boolean;
}

export type ClassificacaoDefesaPAF =
  | 'AGUARDANDO_PRAZO'
  | 'TEMPESTIVA'
  | 'INTEMPESTIVA'
  | 'SEM_DEFESA';

export type JustificativaDefesaPAF =
  | 'PENDENTE'
  | 'TEMPESTIVA_EM_ANALISE'
  | 'SEM JUSTIFICATIVA'
  | 'INTEMPESTIVA'
  | 'NÃO ACATADA'
  | 'ACATADA';

export type TipoDecisaoPAF = 'PENDENTE' | 'AD_REFERENDUM' | 'DECISAO_PLENARIA';

export type ResultadoJulgamentoPAF = 'PENDENTE' | 'DEFERIDO' | 'INDEFERIDO';

export type FasePAF =
  | 'PRAZO_DEFESA'
  | 'AGUARDANDO_INSTRUCAO'
  | 'AGUARDANDO_AD_REFERENDUM'
  | 'AGUARDANDO_PARECER_JURIDICO'
  | 'AGUARDANDO_RELATOR_DIRETORIA'
  | 'EM_DILIGENCIA_SETORIAL'
  | 'AGUARDANDO_PLENARIA'
  | 'AGUARDANDO_NOTIFICACAO_MULTA'
  | 'AGUARDANDO_AR_NOTIFICACAO'
  | 'PRAZO_RECURSO_CFF'
  | 'RECURSO_CFF_PROTOCOLADO'
  | 'EM_COBRANCA_TESOURARIA'
  | 'DIVIDA_ATIVA_JURIDICO'
  | 'ARQUIVADO_DEFERIDO'
  | 'ARQUIVADO_PAGO';

export type PafDiligenciaSetorDestino =
  | 'FISCALIZACAO'
  | 'JURIDICO'
  | 'TESOURARIA'
  | 'CADASTRO'
  | 'SECRETARIA'
  | (string & {});

export type PafDiligenciaStatus = 'EM_DILIGENCIA_SETORIAL' | 'RESPONDIDA_DEVOLVIDA';

export interface PafDiligenciaRelator {
  id: string;
  pafId?: string;
  setorDestino: PafDiligenciaSetorDestino;
  setorDestinoId?: string;
  setorDestinoNome?: string;
  questionamento: string;
  solicitadoPor: string;
  solicitadoPorId?: string;
  solicitadoEm: string;
  relatorIdRetorno?: string;
  relatorNomeRetorno?: string;
  relatorCpfRetorno?: string;
  relatorInscricaoRetorno?: string;
  status: PafDiligenciaStatus;
  respostaTexto?: string;
  respondidoPor?: string;
  respondidoEm?: string;
  anexosResposta?: {
    nome: string;
    tamanho: number;
    tipo: string;
    url?: string;
  }[];
}

export interface PecaProcessualPAF {
  id: string;
  folhaNumero: number;
  codigoAnexo?: string;
  titulo: string;
  conteudoResumo: string;
  conteudoCompletoHtml?: string;
  dataHora: string;
  assinadoPor: string;
  setorResponsavel: string;
  hashDigital: string;
  anexosArquivos?: {
    nome: string;
    tamanho: number;
    tipo: string;
    url?: string;
  }[];
}

export type PafCompetenciaSetor =
  | 'FISCALIZACAO'
  | 'DIRETORIA'
  | 'JURIDICO'
  | 'CONSELHEIRO'
  | 'SECRETARIA_PLENARIO'
  | 'TESOURARIA'
  | 'CADASTRO';

export type PafEtapaId =
  | 'ETAPA_DEFESA'
  | 'ETAPA_INSTRUCAO'
  | 'ETAPA_AD_REFERENDUM'
  | 'ETAPA_PARECER_JURIDICO'
  | 'ETAPA_DIRETORIA_RELATOR'
  | 'ETAPA_DILIGENCIA_SETORIAL'
  | 'ETAPA_VOTO_RELATOR'
  | 'ETAPA_PLENARIA'
  | 'ETAPA_NOTIFICACAO_MULTA'
  | 'ETAPA_JUNTADA_AR'
  | 'ETAPA_POS_AR_CFF'
  | 'ETAPA_RESULTADO_CFF'
  | 'ETAPA_TESOURARIA'
  | 'ETAPA_DIVIDA_ATIVA';

export interface PafEtapaHistoricoStatus {
  concluida: boolean;
  concluidaPor?: string;
  concluidaEm?: string;
  setorOrigem?: string;
  encaminhadoParaSetor?: string;
  encaminhadoParaCompetencia?: PafCompetenciaSetor;
  faseDestino?: FasePAF;
  movSeq?: number;
  editadoPor?: string;
  editadoEm?: string;
  devolvidoParaAlteracao?: boolean;
  devolucaoMotivo?: string;
  devolvidoPor?: string;
  devolvidoPorSetor?: string;
  devolvidoEm?: string;
}

export type PafDevolutivaTipo =
  | 'DILIGENCIA_RELATOR'
  | 'DILIGENCIA_DIRETORIA'
  | 'RETORNO_DEVOLUCAO';

export interface PafDevolutivaCienciaItem {
  id: string;
  tipo: PafDevolutivaTipo;
  titulo: string;
  setorOrigem: string;
  setorDestino: string;
  destinoCompetencia?: PafCompetenciaSetor;
  solicitanteCompetencia?: PafCompetenciaSetor;
  etapaOrigem?: PafEtapaId;
  etapaDestino?: PafEtapaId;
  solicitacaoOriginal?: string;
  respostaTexto: string;
  respondidoPor: string;
  respondidoEm: string;
  diligenciaId?: string;
  devolucaoId?: string;
  pendenteCiencia: boolean;
  cientePor?: string;
  cienteEm?: string;
  cienteSetor?: string;
}

export interface PafDevolucaoAlteracao {
  id: string;
  etapaAlvo: PafEtapaId;
  etapaTitulo: string;
  setorOrigem: string;
  setorDestino: string;
  solicitadoPorCompetencia?: PafCompetenciaSetor;
  etapaSolicitante?: PafEtapaId;
  faseAnterior: FasePAF;
  faseRestaurada: FasePAF;
  motivo: string;
  usuario: string;
  dataHora: string;
  retornadoEm?: string;
  retornadoPor?: string;
  retornadoResumo?: string;
}

export interface MovimentacaoPAF {
  id: string;
  seq: number;
  dataHora: string;
  setorOrigem: string;
  setorDestino: string;
  faseAnterior?: FasePAF | string;
  faseNova: FasePAF | string;
  situacao: string;
  descricao: string;
  usuario: string;
  etapaId?: PafEtapaId;
  tipoMovimento?: 'AVANCO' | 'EDICAO' | 'DEVOLUCAO_ALTERACAO' | 'DILIGENCIA' | 'CIENCIA';
  etapaDevolvidaAlvo?: PafEtapaId;
  motivoDevolucao?: string;
}

export interface ProcessoAdministrativoFiscal {
  id: string;
  numeroProcessoFisc: string; // Ex: 0001/2026 FISC
  anoProcesso: number;
  sequencialNumero: number;

  // Vínculo com o Termo de Inspeção e Auto de Infração
  termoId: string;
  numeroTermo: string;
  numeroAutoInfracao: string;

  // Dados da Empresa Autuada
  empresaId: string;
  empresaInscricao: string;
  empresaRazaoSocial: string;
  empresaNomeFantasia?: string;
  empresaCnpj: string;
  empresaCidade: string;
  empresaUf: string;
  empresaZona?: string;
  empresaEndereco?: string;
  empresaBairro?: string;
  empresaCep?: string;
  empresaEmail?: string;
  isInterior: boolean;

  // Dados do RT e do Fiscal Autuante
  rtNome?: string;
  rtInscricao?: string;
  fiscalId?: string;
  fiscalNome: string;
  fiscalMatricula?: string;

  // Dados da Infração
  dataInfracao: string; // DD/MM/AAAA
  dataInstauracao: string; // DD/MM/AAAA HH:mm
  naturezaInfracao: string; // Ex: '3 - Ausência de Responsável Técnico'
  motivosInfracao: string[];

  // Controle de Prazos Iniciais (POP 002)
  dataInicioPrazoDefesa: string; // YYYY-MM-DD
  dataFimPrazoDefesa: string; // YYYY-MM-DD (5 dias contínuos iniciando/vencendo em dia útil)
  prazoInstrucaoDias: number; // 15 Capital, 30 Interior
  dataLimiteInstrucao: string; // YYYY-MM-DD

  // Defesa Administrativa (ANEXO I)
  classificacaoDefesa: ClassificacaoDefesaPAF;
  justificativaDefesa: JustificativaDefesaPAF;
  defesaProtocoloId?: string;
  defesaProtocoloNumero?: string;
  defesaDataProtocolo?: string; // YYYY-MM-DD
  defesaRepresentanteLegal?: string;
  defesaProcuracaoAnexada?: boolean;
  defesaProfissionalNome?: string;
  defesaProfissionalInscricao?: string;
  defesaMotivosFatoDireito?: string;
  defesaPedidoDiligencias?: string;
  defesaAnexos?: {
    nome: string;
    tamanho: number;
    tipo: string;
    url?: string;
  }[];
  defesaPendenteAcao?: boolean;
  defesaRecebidaEm?: string;
  defesaRespostaFormularioId?: string;

  // Instrução Digital & Setor Jurídico (ANEXOS II, IV, V)
  dataInstrucao?: string;
  instruidoPor?: string;
  parecerJuridicoTexto?: string;
  parecerJuridicoData?: string;
  parecerJuridicoResponsavel?: string;
  parecerJuridicoSugestao?: 'DEFERIMENTO' | 'INDEFERIMENTO' | 'DILIGENCIA' | string;
  diligenciasDeterminadas?: string;
  diligenciasRelator?: PafDiligenciaRelator[];
  diligenciaAtivaId?: string;

  // Diretoria / Conselheiro Relator / Plenária (ANEXOS III, V, VI, VII, VIII, IX / Modelos A-E)
  conselheiroRelatorId?: string;
  conselheiroRelatorCpf?: string;
  conselheiroRelatorInscricao?: string;
  conselheiroRelatorNome?: string;
  conselheiroRelatorDataDesignacao?: string;
  folhaVotoNumero?: string;
  votoRelatorTexto?: string;
  tipoDecisao: TipoDecisaoPAF;
  resultadoJulgamento: ResultadoJulgamentoPAF;
  dataPlenaria?: string;
  numeroReuniaoPlenaria?: string;
  pautaPlenariaId?: string;
  dataRetornoFiscalizacao?: string;
  prazoNotificacaoMultaLimite?: string; // YYYY-MM-DD (15 dias)

  // Matriz Mestre 15 Passos (PAF 2019 / Res. CFF 566/2012) + Modelos Oficiais A-G
  passoAtual?: number; // 1 a 15
  suspensaoDiretoriaArt32?: {
    suspenso: boolean;
    motivo?: string;
    dataSuspensao?: string;
    autoridade?: string;
    despachoHtml?: string;
    assinaturaDataUrl?: string;
    assinadoPor?: string;
    assinadoEm?: string;
  };
  modeloA?: PafModeloAData;
  modeloB?: PafModeloBData;
  modeloC?: PafModeloCData;
  modeloD?: PafModeloDData;
  modeloE?: PafModeloEData;
  modeloF?: PafModeloFData;
  modeloG?: PafModeloGData;

  // Reincidência (5 anos) & Auto de Multa / Notificação de Multa
  reincidenciaVerificada?: boolean;
  quantidadeMultas5Anos?: number;
  grauMulta?: number; // 1 = 1ª Multa, 2 = 2ª Multa, 3 = 3ª+ Multa
  numeroAutoMulta?: string;
  dataEmissaoAutoMulta?: string;
  valorMulta?: number;
  complementoAutoMulta?: string;
  observacaoPadraoSiscon?: string;
  notificacaoMultaEnviadaEm?: string;
  notificacaoMultaVia?: 'EMAIL_PORTAL' | 'CORREIO_AR' | 'AMBOS' | string;
  codigoRastreamentoNotificacao?: string;
  qrCodePixPayload?: string;

  // Controle de AR & Recurso ao CFF (15 dias pós-AR + 60 dias remessa)
  arNumeroRegistro?: string;
  arDataPostagem?: string; // YYYY-MM-DD
  arDataJuntada?: string; // YYYY-MM-DD
  prazoRecursoCffLimite?: string; // YYYY-MM-DD

  // Confissão de Dívida (pagamento antes dos 15 dias)
  confissaoDividaSolicitada?: boolean;
  confissaoDividaData?: string;
  confissaoDividaResponsavel?: string;

  // Recurso ao CFF (ANEXO X / Modelo F)
  recursoCffProtocolado?: boolean;
  recursoCffNumeroProtocolo?: string;
  recursoCffDataProtocolo?: string; // YYYY-MM-DD
  recursoCffTempestivo?: boolean;
  recursoCffPorteRemessaValor?: number;
  recursoCffPorteRemessaPago?: boolean;
  recursoCffDataRemessa?: string;
  recursoCffPrazoRemessaLimite?: string; // YYYY-MM-DD (60 dias conforme PAF 2019)
  recursoCffResultado?: 'PENDENTE' | 'PROCEDENTE' | 'IMPROCEDENTE' | string;

  // Tesouraria / Boleto & Dívida Ativa (120 dias)
  lancamentoFinanceiroId?: string;
  boletoDataEmissao?: string;
  boletoDataVencimento?: string; // DD/MM/AAAA
  boletoValor?: number;
  boletoPago?: boolean;
  boletoDataPagamento?: string;
  processoCobrancaId?: string;
  dataLimiteDividaAtiva?: string; // YYYY-MM-DD
  dataEncaminhamentoDividaAtiva?: string;

  // Encerramento / Arquivamento
  dataArquivamento?: string;
  motivoArquivamento?: string;

  // Notificação de Novo PAF gerado por Auto de Infração da Fiscalização Eletrônica
  novoAutoPendenteAcao?: boolean;
  novoAutoCriadoEm?: string;
  origemInstauracao?: 'FISCALIZACAO_ELETRONICA' | 'SINCRONIZACAO' | 'IMPORTACAO' | string;
  regrasAplicadas?: string[];
  alertaRegraTexto?: string;
  setorAtribuidoRegra?: string;

  // Controle de Competência, Etapas Concluídas, Bloqueios, Devoluções e Ciência em Devolutivas
  etapasStatus?: Partial<Record<PafEtapaId, PafEtapaHistoricoStatus>>;
  devolucoesAlteracao?: PafDevolucaoAlteracao[];
  devolutivasCiencia?: PafDevolutivaCienciaItem[];

  // Estado Global e Peças Paginadas
  faseAtual: FasePAF;
  statusGeral: 'EM TRÂMITE' | 'AGUARDANDO PAGAMENTO' | 'DÍVIDA ATIVA' | 'ARQUIVADO' | string;
  pecasProcessuais: PecaProcessualPAF[];
  movimentacoes: MovimentacaoPAF[];
  updatedAt?: string;
}

// ==============================================================================
// CONSELHEIROS E DIRETORIA + MODELOS OFICIAIS PAF (A–G) + PAUTA PLENÁRIA
// ==============================================================================

export type TipoMandatoConselheiroDiretoria = 'CONSELHEIRO_REGIONAL' | 'CONSELHEIRO_FEDERAL' | 'DIRETORIA';

export type CargoDiretoria = 'PRESIDENTE' | 'VICE_PRESIDENTE' | 'TESOUREIRO' | 'SECRETARIO_GERAL';

export interface MandatoConselheiroDiretoria {
  id: string;
  profissionalId: string;
  profissionalNome: string;
  profissionalCpf: string;
  profissionalInscricao: string;
  profissionalEmail?: string;
  tipoMandato: TipoMandatoConselheiroDiretoria;
  cargoDiretoria?: CargoDiretoria | string;
  naturezaMandato: 'QUADRIENIO' | 'BIENIO';
  dataInicio: string; // YYYY-MM-DD
  dataFim: string; // YYYY-MM-DD
  ativo: boolean;
  acessoPortalConselheiro: boolean;
  acessoPortalDiretoria: boolean;
  acessoProcessoIntegralPaf?: boolean;
  observacoes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PafModeloAData {
  situacaoTipo: 'SEM_DEFESA' | 'DEFESA_INTEMPESTIVA';
  valorMultaMinimo: number;
  valorMultaMultiplicador?: number; // 1x, 2x, 3x
  presidenteNome: string;
  dataAdReferendum: string;
  homologacaoPlenariaReuniao?: string;
  homologacaoPlenariaData?: string;
  cienciaPlenarioPendente?: boolean;
  cienciaPlenarioRegistradaEm?: string;
  cienciaPlenarioPor?: string;
  despachoFinalDestino?: 'NOTIFICACAO_MULTA' | 'ARQUIVADO' | 'COBRANCA';
  observacoes?: string;
  emitidoPor?: string;
  emitidoEm?: string;
  assinaturaDataUrl?: string;
  assinadoPor?: string;
  assinadoEm?: string;
}

export interface PafModeloBData {
  // Seção 1: Autuação
  autuacaoArt24SemRt?: boolean;
  autuacaoArt24SemRegistro?: boolean;
  autuacaoArt24AusenciaRt?: boolean;
  autuacaoArt24Outros?: string;
  // Seção 2: 7 Quesitos Objetivos de Instrução
  quesito1EstabelecimentoRegular?: 'SIM' | 'NAO' | 'NAO_APLICA';
  quesito2Prazo5DiasRespeitado?: 'SIM' | 'NAO';
  quesito3DefesaApresentada?: 'SIM' | 'NAO';
  quesito4DefesaTempestiva?: 'TEMPESTIVA' | 'INTEMPESTIVA' | 'SEM_DEFESA';
  quesito5RepresentatividadeComprovada?: 'SIM' | 'NAO' | 'NAO_APLICA';
  quesito6ReincidenciaApurada?: boolean;
  quesito7FatoRegularizadoPosteriormente?: 'SIM' | 'NAO' | 'PARCIAL';
  resumoInstrucao?: string;
  // Seção 3: Encaminhamento
  destinoEncaminhamento?: 'AD_REFERENDUM_DIRETORIA' | 'DIRETORIA_RELATOR' | 'PARECER_JURIDICO' | 'DILIGENCIA_INTERNA';
  observacoesEncaminhamento?: string;
  // Seção 4: Diligência solicitada por Conselheiro
  diligenciaSolicitada?: boolean;
  diligenciaDestinoSetor?: PafDiligenciaSetorDestino;
  diligenciaMotivo?: string;
  diligenciaSolicitadaPor?: string;
  diligenciaData?: string;
  emitidoPor?: string;
  emitidoEm?: string;
}

export interface PafModeloCData {
  // Bloco Fiscalização -> Diretoria
  dataEnvioFiscalizacao?: string;
  usuarioEnvioFiscalizacao?: string;
  motivoEnvio?: 'DESIGNACAO_RELATOR' | 'DILIGENCIA' | 'HOMOLOGACAO';
  resumoFiscalizacao?: string;
  // Bloco Diretoria -> Relator ou Diligência -> Retorno
  diretoriaDecisao?: 'DESIGNAR_RELATOR' | 'BAIXAR_DILIGENCIA' | 'REMESSA_PLENARIO';
  conselheiroRelatorId?: string;
  conselheiroRelatorNome?: string;
  diretorAssinanteNome?: string;
  diretorAssinanteCargo?: string;
  dataDespachoDiretoria?: string;
  despachoDiretoriaTexto?: string;
  dataRetornoFiscalizacao?: string;
  respostaDiligenciaFiscalizacao?: string;
  respondidoDiligenciaPor?: string;
  respondidoDiligenciaEm?: string;
  assinaturaDataUrl?: string;
  assinadoPor?: string;
  assinadoEm?: string;
}

export interface PafModeloDData {
  tipoFolha?: 'DEFESA_ADMINISTRATIVA' | 'REMIDO';
  numeroVoto?: string;
  // 4 checkboxes de fundamentação legal
  baseArt24Lei3820?: boolean;
  baseResCff566?: boolean;
  baseResCff700?: boolean;
  baseJurisprudenciaSumula?: boolean;
  outraFundamentacao?: string;
  // Relatório e Voto
  relatorioFatos?: string;
  votoFundamentacao?: string;
  votoConclusao: 'INDEFERIDO' | 'DEFERIDO';
  motivoDeferimento?: string; // Obrigatório quando DEFERIDO (Art. 11/12 Res 566/12)
  // Bloqueio obrigatório Art. 16 § único RI
  declaracaoNaoImpedimento: boolean;
  conselheiroRelatorId?: string;
  conselheiroRelatorNome?: string;
  conselheiroRelatorInscricao?: string;
  dataVoto?: string;
  assinaturaDataUrl?: string;
  assinadoPor?: string;
  assinadoEm?: string;
}

export interface PafModeloEData {
  numeroReuniaoPlenaria: string;
  tipoReuniao?: 'ORDINARIA' | 'EXTRAORDINARIA';
  dataReuniao: string;
  tipoApreciacao?: 'JULGAMENTO_RECURSO_DEFESA' | 'HOMOLOGACAO_AD_REFERENDUM';
  resultadoPlenario: 'DEFERIDO' | 'INDEFERIDO';
  tipoVotacao: 'UNANIMIDADE' | 'MAIORIA';
  placarVotacao?: string;
  votoVencedorResumo?: string;
  suspensoDiretoriaArt32?: boolean;
  suspensaoMotivo?: string;
  secretarioGeralNome?: string;
  presidenteNome?: string;
  emitidoPor?: string;
  emitidoEm?: string;
  assinaturaPresidenteDataUrl?: string;
  assinaturaSecretarioDataUrl?: string;
}

export interface PafModeloFData {
  situacaoTriagem: 'SITUACAO_1_TEMPESTIVO_COM_PREPARO' | 'SITUACAO_2_TEMPESTIVO_SEM_PREPARO' | 'SITUACAO_3_INTEMPESTIVO';
  dataCienciaAr?: string;
  dataProtocoloRecurso?: string;
  numeroProtocoloRecurso?: string;
  preparoPago?: boolean;
  valorPreparo?: number;
  comprovantePreparoRef?: string;
  prazoRemessaCffDias?: number; // 60 dias (PAF 2019)
  prazoRemessaCffLimite?: string;
  dataRemessaCff?: string;
  oficioRemessaNumero?: string;
  encaminhadoTesourariaEm?: string;
  certidaoTexto?: string;
  emitidoPor?: string;
  emitidoEm?: string;
}

export interface PafModeloGData {
  // Bloco 1: Fiscalização -> Tesouraria (após 15 dias sem recurso / confissão / situação 2 ou 3)
  origemCobranca?: 'SEM_RECURSO_15D' | 'CONFISSAO_DIVIDA' | 'RECURSO_SEM_PREPARO' | 'RECURSO_INTEMPESTIVO' | 'CFF_IMPROCEDENTE';
  dataDespachoFiscalizacao?: string;
  fiscalResponsavel?: string;
  valorMultaCobrar?: number;
  // Bloco 2: Tesouraria -> Boleto & Quitação
  dataRecebimentoTesouraria?: string;
  tesoureiroResponsavel?: string;
  boletoNumero?: string;
  boletoVencimento?: string;
  situacaoPagamento?: 'AGUARDANDO_VENCIMENTO' | 'PAGA' | 'NAO_PAGA';
  dataPagamento?: string;
  valorPago?: number;
  // Bloco 3: Jurídico -> Dívida Ativa
  dataEncaminhamentoJuridico?: string;
  procuradorResponsavel?: string;
  cdaNumero?: string;
  dataInscricaoDividaAtiva?: string;
  acaoExecucaoNumero?: string;
  observacoesJuridico?: string;
}

export interface PautaPlenariaPAF {
  id: string;
  numeroReuniao: string;
  tipoReuniao: 'ORDINARIA' | 'EXTRAORDINARIA';
  dataSessao: string; // YYYY-MM-DD
  horaInicio?: string;
  localSessao?: string;
  presidenteSessao?: string;
  secretarioSessao?: string;
  status: 'ABERTA' | 'EM_JULGAMENTO' | 'ENCERRADA';
  pafIds: string[];
  observacoes?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ==============================================================================
// MOTOR DE REGRAS VISUAL DO PAF (CONFIGURÁVEL EM PARÂMETROS & MULTAS)
// ==============================================================================

export type PafRegraCampoCondicao =
  | 'ORIGEM_INSTAURACAO'
  | 'NATUREZA_INFRACAO'
  | 'LOCALIDADE'
  | 'REINCIDENCIA'
  | 'GRAU_MULTA'
  | 'FASE_ATUAL'
  | 'CLASSIFICACAO_DEFESA'
  | 'DEFESA_RECEBIDA_PORTAL'
  | 'DIAS_PRAZO_RESTANTE';

export type PafRegraOperador =
  | 'IGUAL'
  | 'DIFERENTE'
  | 'CONTEM'
  | 'MENOR_IGUAL'
  | 'MENOR'
  | 'MAIOR_IGUAL';

export interface PafRegraCondicao {
  id: string;
  campo: PafRegraCampoCondicao;
  operador: PafRegraOperador;
  valor: string;
}

export type PafRegraCorDestaque = 'azul' | 'amarelo' | 'laranja' | 'vermelho' | 'roxo' | 'verde';

export type PafRegraTipoAcao =
  | 'NOTIFICAR_MENU_AZUL'
  | 'DESTACAR_LINHA_AZUL'
  | 'DESTACAR_LINHA_COR'
  | 'DEFINIR_PRAZO_DEFESA'
  | 'DEFINIR_PRAZO_INSTRUCAO'
  | 'APLICAR_VALOR_MULTA'
  | 'ENCAMINHAR_SETOR'
  | 'EXIBIR_ALERTA_NO_PAF';

export interface PafRegraAcao {
  id: string;
  tipo: PafRegraTipoAcao;
  valor: string;
}

export interface PafRegraVisual {
  id: string;
  nome: string;
  descricao?: string;
  ativo: boolean;
  ordem: number;
  operadorLogico: 'E' | 'OU';
  condicoes: PafRegraCondicao[];
  acoes: PafRegraAcao[];
}


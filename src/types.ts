export type UserRole = 
  | 'DEVELOPER'
  | 'ADMIN'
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

export interface PerfilAssistenciaSnapshot {
  id: string;
  empresaId: string;
  empresaInscricao?: string;
  empresaNome: string;
  cnpj: string;
  periodoLabel: string;
  periodoMeses?: number | null;
  dataInicio?: string;
  dataFim?: string;
  totalInspecoes: number;
  qtdPresente: number;
  qtdAusente: number;
  qtdOutros: number;
  percentualPresenca: number;
  perfilNumero: PerfilAssistenciaNumero;
  perfilTitulo: string;
  condicaoEmpresa: string;
  calculadoPor: string;
  calculadoEm: string;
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

export interface FormFieldConfig {
  id: string;
  label: string;
  tipo: 'text' | 'number' | 'email' | 'date' | 'select' | 'textarea' | 'radio' | 'checkbox' | 'cpf' | 'cnpj' | 'endereco_cep' | string;
  obrigatorio: boolean;
  opcoes?: string[];
  placeholder?: string;
  ajuda?: string;
  larguraCol?: number | string;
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





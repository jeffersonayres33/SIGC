import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Braces,
  Building2,
  Calendar,
  Check,
  CheckSquare,
  ChevronRight,
  Copy,
  Database,
  FileText,
  FileUp,
  GitBranch,
  Globe,
  GripVertical,
  Hash,
  Heading,
  Info,
  Layers,
  ListChecks,
  Lock,
  Mail,
  MapPin,
  Monitor,
  Network,
  Paperclip,
  Play,
  Plus,
  Radio,
  Save,
  Settings2,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  FormAutoFillProperty,
  FormConditionalRule,
  FormDataSourceType,
  FormFieldConfig,
  FormPafRole,
  FormRuleAction,
  FormRuleActionType,
  FormRuleOperator,
  FormSectionConfig,
  FormSessionVar,
  FormularioDinamico,
  SmartFormSchema,
} from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  createPresetAlteracaoRtCrf,
  createPresetDefesaAutoInfracaoCrf,
  FormSimulationMode,
  normalizeFormSchema,
} from '../../utils/formEngine';
import { FormRenderer } from './FormRenderer';

interface FormBuilderProps {
  formularioInicial?: FormularioDinamico | null;
  onSave: (form: FormularioDinamico) => void;
  onCancel: () => void;
}

interface PaletteItem {
  tipo: FormFieldConfig['tipo'];
  label: string;
  desc: string;
  group: 'BASICOS' | 'DOCS' | 'DADOS_CRF' | 'ESTRUTURA';
  icon: React.ComponentType<{ className?: string }>;
  defaults?: Partial<FormFieldConfig>;
}

const PALETTE_ITEMS: PaletteItem[] = [
  {
    tipo: 'text',
    label: 'Texto Curto',
    desc: 'Campo livre ou com vínculo de sessão',
    group: 'BASICOS',
    icon: Type,
    defaults: { larguraCol: '6', placeholder: 'Digite aqui...' },
  },
  {
    tipo: 'textarea',
    label: 'Texto Longo',
    desc: 'Justificativa, relato ou observações',
    group: 'BASICOS',
    icon: FileText,
    defaults: { larguraCol: '12', placeholder: 'Descreva detalhadamente...' },
  },
  {
    tipo: 'number',
    label: 'Número',
    desc: 'Valor numérico com mínimo/máximo',
    group: 'BASICOS',
    icon: Hash,
    defaults: { larguraCol: '6', placeholder: '0' },
  },
  {
    tipo: 'cpf',
    label: 'CPF (Validado)',
    desc: 'Máscara e dígitos verificadores',
    group: 'BASICOS',
    icon: UserCheck,
    defaults: { larguraCol: '6', placeholder: '000.000.000-00' },
  },
  {
    tipo: 'cnpj',
    label: 'CNPJ (Validado)',
    desc: 'Máscara e dígitos verificadores',
    group: 'BASICOS',
    icon: Building2,
    defaults: { larguraCol: '6', placeholder: '00.000.000/0000-00' },
  },
  {
    tipo: 'email',
    label: 'E-mail',
    desc: 'Endereço eletrônico validado',
    group: 'BASICOS',
    icon: Mail,
    defaults: { larguraCol: '6', placeholder: 'nome@dominio.com.br' },
  },
  {
    tipo: 'date',
    label: 'Data',
    desc: 'Seletor de calendário',
    group: 'BASICOS',
    icon: Calendar,
    defaults: { larguraCol: '6' },
  },
  {
    tipo: 'select',
    label: 'Seleção Única (Lista)',
    desc: 'Dropdown com opções configuráveis',
    group: 'BASICOS',
    icon: ChevronRight,
    defaults: { larguraCol: '6', opcoes: ['Opção 1', 'Opção 2'] },
  },
  {
    tipo: 'radio',
    label: 'Seleção Única (Rádio)',
    desc: 'Botões visíveis para escolha rápida',
    group: 'BASICOS',
    icon: Radio,
    defaults: { larguraCol: '12', opcoes: ['Sim', 'Não'] },
  },
  {
    tipo: 'multiselect',
    label: 'Múltipla Escolha',
    desc: 'Permite marcar várias opções',
    group: 'BASICOS',
    icon: ListChecks,
    defaults: { larguraCol: '12', opcoes: ['Item A', 'Item B', 'Item C'] },
  },
  {
    tipo: 'checkbox',
    label: 'Caixa de Aceite',
    desc: 'Confirmação booleana simples',
    group: 'BASICOS',
    icon: CheckSquare,
    defaults: { larguraCol: '12' },
  },
  {
    tipo: 'endereco_cep',
    label: 'Endereço via CEP',
    desc: 'Busca automática ViaCEP',
    group: 'BASICOS',
    icon: MapPin,
    defaults: { larguraCol: '12' },
  },
  {
    tipo: 'file_upload',
    label: 'Upload de Documento',
    desc: 'PDF ou Imagem por bloco específico',
    group: 'DOCS',
    icon: FileUp,
    defaults: {
      larguraCol: '12',
      validations: { allowedMimeTypes: ['.pdf', '.jpg', '.jpeg', '.png'], maxSizeMb: 10 },
    },
  },
  {
    tipo: 'signature_terms',
    label: 'Termo de Ciência',
    desc: 'Declaração legal com aceite obrigatório',
    group: 'DOCS',
    icon: ShieldCheck,
    defaults: {
      larguraCol: '12',
      obrigatorio: true,
      termsText:
        'Declaro, sob as penas da lei e do Código de Ética Farmacêutica, que as informações prestadas são verdadeiras.',
    },
  },
  {
    tipo: 'empresa_vinculada',
    label: 'Empresa do Login PJ',
    desc: 'Lista CNPJs vinculados ao login PJ',
    group: 'DADOS_CRF',
    icon: Building2,
    defaults: {
      label: 'Estabelecimento / Filial Vinculada (CNPJ)',
      larguraCol: '12',
      dataBinding: { dataSource: 'pj_empresas_login' },
    },
  },
  {
    tipo: 'profissional_vinculado',
    label: 'Farmacêutico RT (Cascata)',
    desc: 'Filtra RTs conforme CNPJ pai',
    group: 'DADOS_CRF',
    icon: Users,
    defaults: {
      label: 'Selecione o Farmacêutico Responsável Técnico',
      larguraCol: '12',
      dataBinding: { dataSource: 'pj_profissionais_por_cnpj' },
    },
  },
  {
    tipo: 'empresas_profissional_vinculado',
    label: 'Empresas do Login PF',
    desc: 'Estabelecimentos onde o PF atua',
    group: 'DADOS_CRF',
    icon: Building2,
    defaults: {
      label: 'Empresas com Vínculo do Profissional',
      larguraCol: '12',
      dataBinding: { dataSource: 'pf_empresas_vinculadas' },
    },
  },
  {
    tipo: 'lookup_db',
    label: 'Consulta Banco (Lookup)',
    desc: 'Consulta configurável em fontes CRF',
    group: 'DADOS_CRF',
    icon: Database,
    defaults: {
      label: 'Consulta Dinâmica ao Banco de Dados',
      larguraCol: '12',
      dataBinding: { dataSource: 'cadastros_basicos', cadastroCategoria: 'ZONA_EMPRESA' },
    },
  },
  {
    tipo: 'metadata_readonly',
    label: 'Metadado Automático',
    desc: 'Auto-preenche Razão, Endereço, Status',
    group: 'DADOS_CRF',
    icon: Lock,
    defaults: {
      label: 'Razão Social (Automático)',
      larguraCol: '6',
      somenteLeitura: true,
      dataBinding: { autoFillProperty: 'razaoSocial' },
    },
  },
  {
    tipo: 'alert_banner',
    label: 'Bloco de Aviso / Alerta',
    desc: 'Orientação normativa ou alerta visual',
    group: 'ESTRUTURA',
    icon: Info,
    defaults: {
      larguraCol: '12',
      alertConfig: {
        variant: 'info',
        title: 'Orientação Normativa CRF',
        body: 'Informe os dados exatamente conforme o registro no Conselho.',
      },
    },
  },
  {
    tipo: 'section_divider',
    label: 'Separador de Seção',
    desc: 'Divisor visual de bloco de campos',
    group: 'ESTRUTURA',
    icon: Heading,
    defaults: {
      larguraCol: '12',
      ajuda: 'Subtítulo opcional para orientar o preenchimento desta etapa.',
    },
  },
];

const SESSION_VAR_OPTIONS: { value: FormSessionVar; label: string }[] = [
  { value: 'none', label: 'Sem auto-preenchimento de sessão' },
  { value: '{{user.nome}}', label: '{{user.nome}} — Nome / Razão Social' },
  { value: '{{user.cpf}}', label: '{{user.cpf}} — CPF do Usuário' },
  { value: '{{user.cnpj}}', label: '{{user.cnpj}} — CNPJ do Usuário' },
  { value: '{{user.crf}}', label: '{{user.crf}} — Inscrição / CRF' },
  { value: '{{user.email}}', label: '{{user.email}} — E-mail Cadastrado' },
  { value: '{{user.telefone}}', label: '{{user.telefone}} — Telefone / Celular' },
  { value: '{{user.tipo}}', label: '{{user.tipo}} — Perfil (PF / PJ / FUNC)' },
];

const AUTOFILL_PROPERTY_OPTIONS: { value: FormAutoFillProperty; label: string }[] = [
  { value: 'none', label: 'Nenhum metadado' },
  { value: 'razaoSocial', label: 'Razão Social da Empresa' },
  { value: 'cnpj', label: 'CNPJ da Empresa' },
  { value: 'inscricao', label: 'Nº Inscrição PJ' },
  { value: 'endereco', label: 'Endereço Completo' },
  { value: 'horarioFuncionamento', label: 'Horário de Funcionamento' },
  { value: 'statusRegularidade', label: 'Status de Regularidade & CRT' },
  { value: 'certidaoValidade', label: 'Validade da Certidão CRT' },
  { value: 'nome', label: 'Nome do Profissional' },
  { value: 'cpf', label: 'CPF do Profissional' },
  { value: 'crf', label: 'Registro CRF do Profissional' },
  { value: 'email', label: 'E-mail do Profissional' },
  { value: 'cargaHoraria', label: 'Carga Horária / Assistência' },
];

const PAF_ROLE_OPTIONS: { value: FormPafRole; label: string }[] = [
  { value: 'none', label: 'Nenhum papel específico no PAF' },
  { value: 'cnpj', label: 'CNPJ do Estabelecimento Autuado (Chave PAF)' },
  { value: 'numero_ai', label: 'Número do Auto / Termo de Infração (Chave PAF)' },
  { value: 'data_ai', label: 'Data do Auto de Infração (Chave PAF)' },
  { value: 'representante', label: 'Representante Legal / Signatário (ANEXO I)' },
  { value: 'motivos_defesa', label: 'Motivos de Fato e Direito / Razões (ANEXO I)' },
  { value: 'pedido_diligencias', label: 'Pedidos / Diligências Solicitadas' },
];

const OPERATOR_LABELS: { value: FormRuleOperator; label: string }[] = [
  { value: 'equals', label: 'é igual a' },
  { value: 'not_equals', label: 'é diferente de' },
  { value: 'contains', label: 'contém texto' },
  { value: 'greater_than', label: 'é maior que (>)' },
  { value: 'less_than', label: 'é menor que (<)' },
  { value: 'is_empty', label: 'está vazio' },
  { value: 'is_not_empty', label: 'está preenchido' },
  { value: 'is_valid', label: 'é válido (CPF/CNPJ/Email)' },
  { value: 'is_invalid', label: 'é inválido' },
];

const ACTION_TYPE_LABELS: { value: FormRuleActionType; label: string }[] = [
  { value: 'SHOW', label: 'Exibir Campo' },
  { value: 'HIDE', label: 'Ocultar Campo' },
  { value: 'REQUIRE', label: 'Tornar Obrigatório' },
  { value: 'OPTIONAL', label: 'Tornar Opcional' },
  { value: 'LOCK', label: 'Bloquear Edição (Read-only)' },
  { value: 'UNLOCK', label: 'Liberar Edição' },
  { value: 'ALERT_INFO', label: 'Exibir Aviso Informativo' },
  { value: 'ALERT_WARNING', label: 'Exibir Alerta de Atenção' },
  { value: 'ALERT_ERROR_BLOCK', label: 'Exibir Erro & Bloquear Envio' },
  { value: 'ROUTE_SECTOR', label: 'Direcionar Protocolo para Setor' },
];

export const FormBuilder: React.FC<FormBuilderProps> = ({
  formularioInicial,
  onSave,
  onCancel,
}) => {
  const categoriasCadastradas = storageService
    .getCadastrosBasicos()
    .filter((c) => c.categoria === 'CATEGORIA_FORMULARIO_DINAMICO' && c.ativo);
  const setoresProtocolo = storageService
    .getCadastrosBasicos()
    .filter((c) => c.categoria === 'SETOR_PROTOCOLO' && c.ativo);
  const statusProtocoloList = storageService
    .getCadastrosBasicos()
    .filter((c) => c.categoria === 'STATUS_PROTOCOLO' && c.ativo);

  const initialNormalized = useMemo<SmartFormSchema>(() => {
    if (formularioInicial) {
      return normalizeFormSchema(formularioInicial);
    }
    return {
      schemaVersion: '2.0',
      metadata: {
        title: '',
        description: '',
        category: categoriasCadastradas[0]?.nome || 'Responsabilidade Técnica',
        targetAudience: 'AMBOS',
        defaultSector: setoresProtocolo[0]?.nome || 'Secretaria Regulatória',
        initialStatus: statusProtocoloList[0]?.nome || 'EM ANÁLISE PROTOCOLO',
        slaDays: 15,
        allowAnonymous: false,
        version: 1,
        updatedAt: new Date().toISOString(),
      },
      sections: [{ id: 'sec-1', title: '1. Dados Gerais da Solicitação', description: '' }],
      fields: [
        {
          id: 'c_nome',
          sectionId: 'sec-1',
          label: 'Nome Completo do Solicitante',
          tipo: 'text',
          obrigatorio: true,
          placeholder: 'Digite o nome completo',
          larguraCol: '6',
          dataBinding: { sessionVar: '{{user.nome}}' },
        },
        {
          id: 'c_email',
          sectionId: 'sec-1',
          label: 'E-mail para Notificações',
          tipo: 'email',
          obrigatorio: true,
          placeholder: 'contato@crf.gov.br',
          larguraCol: '6',
          dataBinding: { sessionVar: '{{user.email}}' },
        },
      ],
      rules: [],
    };
  }, [formularioInicial]);

  // Metadados gerais & canais
  const [titulo, setTitulo] = useState(
    formularioInicial?.titulo ?? initialNormalized.metadata.title
  );
  const [descricao, setDescricao] = useState(
    formularioInicial?.descricao ?? initialNormalized.metadata.description
  );
  const [categoria, setCategoria] = useState(
    formularioInicial?.categoria ?? initialNormalized.metadata.category
  );
  const [targetAudience, setTargetAudience] = useState<'PF' | 'PJ' | 'AMBOS'>(
    initialNormalized.metadata.targetAudience || 'AMBOS'
  );
  const [setorTramitacaoId, setSetorTramitacaoId] = useState(
    formularioInicial?.setorTramitacaoId || setoresProtocolo[0]?.id || ''
  );
  const [setorTramitacaoNome, setSetorTramitacaoNome] = useState(
    formularioInicial?.setorTramitacaoNome ||
      initialNormalized.metadata.defaultSector ||
      'Secretaria Regulatória'
  );
  const [statusProtocoloInicial, setStatusProtocoloInicial] = useState(
    formularioInicial?.statusProtocoloInicial ||
      initialNormalized.metadata.initialStatus ||
      'EM ANÁLISE PROTOCOLO'
  );
  const [prazoDiasConclusao, setPrazoDiasConclusao] = useState<number>(
    formularioInicial?.prazoDiasConclusao || initialNormalized.metadata.slaDays || 15
  );
  const [permiteAnonimo, setPermiteAnonimo] = useState<boolean>(
    formularioInicial ? Boolean(formularioInicial.permiteAnonimo) : false
  );
  const [integracaoPafDefesa, setIntegracaoPafDefesa] = useState<boolean>(
    Boolean(
      formularioInicial?.integracaoPafDefesa ??
        initialNormalized.metadata.integracaoPafDefesa
    )
  );

  const [publicarProfissional, setPublicarProfissional] = useState<boolean>(
    formularioInicial ? Boolean(formularioInicial.publicarProfissional) : true
  );
  const [publicarEmpresa, setPublicarEmpresa] = useState<boolean>(
    formularioInicial ? Boolean(formularioInicial.publicarEmpresa) : true
  );
  const [publicarSite, setPublicarSite] = useState<boolean>(
    formularioInicial ? Boolean(formularioInicial.publicarSite) : false
  );

  const [permiteAnexos, setPermiteAnexos] = useState<boolean>(
    formularioInicial ? Boolean(formularioInicial.permiteAnexos) : true
  );
  const [tamanhoMaximoMb, setTamanhoMaximoMb] = useState<number>(
    formularioInicial?.tamanhoMaximoMb || 10
  );
  const [instrucoesAnexo, setInstrucoesAnexo] = useState<string>(
    formularioInicial?.instrucoesAnexo ||
      'Anexe documentos comprobatórios em formato PDF, DOCX, JPG ou PNG.'
  );

  // Estrutura em blocos, seções e regras
  const [sections, setSections] = useState<FormSectionConfig[]>(
    initialNormalized.sections.length > 0
      ? initialNormalized.sections
      : [{ id: 'sec-1', title: 'Dados da Solicitação' }]
  );
  const [fields, setFields] = useState<FormFieldConfig[]>(initialNormalized.fields);
  const [rules, setRules] = useState<FormConditionalRule[]>(initialNormalized.rules);

  // Estado da interface do Builder
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(
    initialNormalized.fields[0]?.id || null
  );
  const [rightTab, setRightTab] = useState<'GERAL' | 'BLOCO' | 'LOGICA'>('BLOCO');
  const [mobilePane, setMobilePane] = useState<'PALETA' | 'CANVAS' | 'PROPRIEDADES'>('CANVAS');
  const [canvasPreviewMode, setCanvasPreviewMode] = useState<'DESKTOP' | 'MOBILE'>('DESKTOP');
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [showLiveSimulator, setShowLiveSimulator] = useState(false);
  const [simValues, setSimValues] = useState<Record<string, any>>({});
  const [simMode, setSimMode] = useState<FormSimulationMode>('MOCK_PJ_MULTI');
  const [copiedJson, setCopiedJson] = useState(false);

  // Drag & Drop state
  const [draggedFieldId, setDraggedFieldId] = useState<string | null>(null);
  const [draggedPaletteType, setDraggedPaletteType] = useState<FormFieldConfig['tipo'] | null>(null);

  const selectedField = useMemo(
    () => fields.find((f) => f.id === selectedFieldId) || null,
    [fields, selectedFieldId]
  );

  const buildCurrentSchema = (): SmartFormSchema => ({
    schemaVersion: '2.0',
    metadata: {
      title: titulo.trim() || 'Novo Formulário Dinâmico',
      description: descricao.trim(),
      category: categoria,
      targetAudience,
      defaultSector: setorTramitacaoNome || 'Secretaria Regulatória',
      initialStatus: statusProtocoloInicial || 'EM ANÁLISE PROTOCOLO',
      slaDays: prazoDiasConclusao || 15,
      allowAnonymous: permiteAnonimo,
      integracaoPafDefesa,
      version: formularioInicial ? Number(formularioInicial.versao || 1) + 1 : 1,
      updatedAt: new Date().toISOString(),
    },
    sections,
    fields,
    rules,
  });

  const buildCurrentFormulario = (): FormularioDinamico => {
    const schemaJson = buildCurrentSchema();
    const versaoAtual = formularioInicial ? Number(formularioInicial.versao || 1) : 0;
    return {
      id: formularioInicial?.id || `form-${Date.now()}`,
      titulo: titulo.trim() || 'Novo Formulário Dinâmico',
      descricao:
        descricao.trim() || 'Formulário inteligente parametrizado pelo setor regulatório',
      categoria,
      publicoAlvo: targetAudience,
      versao: formularioInicial ? versaoAtual + 1 : 1,
      ativo: true,
      campos: fields,
      respostasRecebidas: formularioInicial?.respostasRecebidas || 0,
      dataCriacao: formularioInicial?.dataCriacao || new Date().toLocaleDateString('pt-BR'),
      publicarProfissional,
      publicarEmpresa,
      publicarSite,
      setorTramitacaoId,
      setorTramitacaoNome,
      statusProtocoloInicial,
      prazoDiasConclusao,
      permiteAnonimo,
      integracaoPafDefesa,
      vincularEmpresasProfissional: fields.some(
        (c) => c.tipo === 'empresas_profissional_vinculado'
      ),
      vincularProfissionaisEmpresa: fields.some((c) => c.tipo === 'profissional_vinculado'),
      permiteAnexos,
      tiposAnexosPermitidos: ['.pdf', '.docx', '.jpg', '.jpeg', '.png'],
      tamanhoMaximoMb,
      instrucoesAnexo,
      schemaJson,
    };
  };

  const handleLoadPresetCrf = () => {
    const preset = createPresetAlteracaoRtCrf();
    const normalized = normalizeFormSchema(preset);
    setTitulo(preset.titulo);
    setDescricao(preset.descricao);
    setCategoria(preset.categoria);
    setTargetAudience('PJ');
    setSetorTramitacaoNome(preset.setorTramitacaoNome || 'Secretaria Regulatória');
    setStatusProtocoloInicial(preset.statusProtocoloInicial || 'EM ANÁLISE PROTOCOLO');
    setPrazoDiasConclusao(preset.prazoDiasConclusao || 15);
    setPermiteAnonimo(false);
    setIntegracaoPafDefesa(false);
    setPublicarProfissional(false);
    setPublicarEmpresa(true);
    setPublicarSite(false);
    setPermiteAnexos(true);
    setTamanhoMaximoMb(10);
    setInstrucoesAnexo(preset.instrucoesAnexo || '');
    setSections(normalized.sections);
    setFields(normalized.fields);
    setRules(normalized.rules);
    setSelectedFieldId(normalized.fields[0]?.id || null);
    setSimValues({});
    setSimMode('MOCK_PJ_MULTI');
    toastService.success(
      'Modelo CRF Carregado',
      'Estrutura completa de Alteração de RT com cascata multi-CNPJ e regras condicionais aplicada.'
    );
  };

  const handleLoadPresetDefesaPaf = () => {
    const preset = createPresetDefesaAutoInfracaoCrf();
    const normalized = normalizeFormSchema(preset);
    setTitulo(preset.titulo);
    setDescricao(preset.descricao);
    setCategoria(preset.categoria);
    setTargetAudience('PJ');
    setSetorTramitacaoNome(preset.setorTramitacaoNome || 'Fiscalização');
    setStatusProtocoloInicial(preset.statusProtocoloInicial || 'DEFESA PROTOCOLADA (PAF)');
    setPrazoDiasConclusao(preset.prazoDiasConclusao || 15);
    setPermiteAnonimo(false);
    setIntegracaoPafDefesa(true);
    setPublicarProfissional(false);
    setPublicarEmpresa(true);
    setPublicarSite(false);
    setPermiteAnexos(true);
    setTamanhoMaximoMb(10);
    setInstrucoesAnexo(preset.instrucoesAnexo || '');
    setSections(normalized.sections);
    setFields(normalized.fields);
    setRules(normalized.rules);
    setSelectedFieldId(normalized.fields[1]?.id || normalized.fields[0]?.id || null);
    setSimValues({});
    setSimMode('MOCK_PJ_MULTI');
    toastService.success(
      'Modelo Defesa PAF Carregado',
      'Formulário com validação cruzada (CNPJ + Nº AI/Termo + Data) e juntada automática ao PAF aplicado.'
    );
  };

  const handleAddBlockFromPalette = (
    item: PaletteItem,
    targetSectionId?: string,
    insertIndex?: number
  ) => {
    const newId = `f_${item.tipo}_${Date.now().toString(36)}_${Math.floor(Math.random() * 99)}`;
    const newField: FormFieldConfig = {
      id: newId,
      sectionId: targetSectionId || sections[0]?.id || 'sec-1',
      label: item.defaults?.label || item.label,
      tipo: item.tipo,
      obrigatorio: Boolean(item.defaults?.obrigatorio),
      somenteLeitura: item.defaults?.somenteLeitura,
      placeholder: item.defaults?.placeholder || '',
      ajuda: item.defaults?.ajuda || '',
      larguraCol: item.defaults?.larguraCol || '6',
      opcoes: item.defaults?.opcoes ? [...item.defaults.opcoes] : undefined,
      validations: item.defaults?.validations ? { ...item.defaults.validations } : undefined,
      dataBinding: item.defaults?.dataBinding ? { ...item.defaults.dataBinding } : undefined,
      alertConfig: item.defaults?.alertConfig ? { ...item.defaults.alertConfig } : undefined,
      termsText: item.defaults?.termsText,
    };

    setFields((prev) => {
      if (insertIndex !== undefined && insertIndex >= 0 && insertIndex <= prev.length) {
        const next = [...prev];
        next.splice(insertIndex, 0, newField);
        return next;
      }
      return [...prev, newField];
    });
    setSelectedFieldId(newId);
    setRightTab('BLOCO');
    setMobilePane('CANVAS');
  };

  const updateField = (id: string, patch: Partial<FormFieldConfig>) => {
    setFields((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const duplicateField = (field: FormFieldConfig) => {
    const copyId = `${field.id}_copy_${Date.now().toString(36)}`;
    const copy: FormFieldConfig = {
      ...JSON.parse(JSON.stringify(field)),
      id: copyId,
      label: `${field.label} (Cópia)`,
    };
    const idx = fields.findIndex((f) => f.id === field.id);
    const next = [...fields];
    next.splice(idx + 1, 0, copy);
    setFields(next);
    setSelectedFieldId(copyId);
  };

  const removeField = (id: string) => {
    setFields((prev) => prev.filter((f) => f.id !== id));
    if (selectedFieldId === id) {
      setSelectedFieldId(null);
    }
  };

  const moveField = (id: string, dir: -1 | 1) => {
    const idx = fields.findIndex((f) => f.id === id);
    if (idx < 0) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= fields.length) return;
    const next = [...fields];
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setFields(next);
  };

  const handleDropOnField = (targetFieldId: string) => {
    if (draggedPaletteType) {
      const item = PALETTE_ITEMS.find((p) => p.tipo === draggedPaletteType);
      const targetField = fields.find((f) => f.id === targetFieldId);
      const targetIdx = fields.findIndex((f) => f.id === targetFieldId);
      if (item) {
        handleAddBlockFromPalette(item, targetField?.sectionId, targetIdx);
      }
      setDraggedPaletteType(null);
      return;
    }

    if (draggedFieldId && draggedFieldId !== targetFieldId) {
      const fromIdx = fields.findIndex((f) => f.id === draggedFieldId);
      const toIdx = fields.findIndex((f) => f.id === targetFieldId);
      if (fromIdx >= 0 && toIdx >= 0) {
        const targetSection = fields[toIdx].sectionId;
        const next = [...fields];
        const [moved] = next.splice(fromIdx, 1);
        moved.sectionId = targetSection;
        next.splice(toIdx, 0, moved);
        setFields(next);
      }
      setDraggedFieldId(null);
    }
  };

  const handleDropOnSectionEnd = (sectionId: string) => {
    if (draggedPaletteType) {
      const item = PALETTE_ITEMS.find((p) => p.tipo === draggedPaletteType);
      if (item) handleAddBlockFromPalette(item, sectionId);
      setDraggedPaletteType(null);
      return;
    }
    if (draggedFieldId) {
      setFields((prev) => {
        const idx = prev.findIndex((f) => f.id === draggedFieldId);
        if (idx < 0) return prev;
        const next = [...prev];
        const [moved] = next.splice(idx, 1);
        moved.sectionId = sectionId;
        next.push(moved);
        return next;
      });
      setDraggedFieldId(null);
    }
  };

  // Gerenciamento de Seções
  const handleAddSection = () => {
    const newSec: FormSectionConfig = {
      id: `sec-${Date.now().toString(36)}`,
      title: `${sections.length + 1}. Nova Seção`,
      description: '',
    };
    setSections((prev) => [...prev, newSec]);
  };

  const handleRemoveSection = (secId: string) => {
    if (sections.length <= 1) {
      toastService.warning('Seção Única', 'O formulário precisa manter pelo menos uma seção.');
      return;
    }
    const fallbackId = sections.find((s) => s.id !== secId)?.id || 'sec-1';
    setFields((prev) =>
      prev.map((f) => (f.sectionId === secId ? { ...f, sectionId: fallbackId } : f))
    );
    setSections((prev) => prev.filter((s) => s.id !== secId));
  };

  // Gerenciamento de Regras Condicionais
  const handleAddRule = () => {
    const defaultSourceId = selectedField?.id || fields[0]?.id || '';
    const newRule: FormConditionalRule = {
      id: `rule-${Date.now().toString(36)}`,
      name: `Regra Condicional #${rules.length + 1}`,
      active: true,
      condition: {
        sourceType: 'field',
        sourceFieldId: defaultSourceId,
        operator: 'equals',
        value: '',
      },
      actions: [
        {
          type: 'SHOW',
          targetFieldId: fields.find((f) => f.id !== defaultSourceId)?.id || defaultSourceId,
        },
      ],
    };
    setRules((prev) => [...prev, newRule]);
    setRightTab('LOGICA');
  };

  const updateRule = (ruleId: string, patch: Partial<FormConditionalRule>) => {
    setRules((prev) => prev.map((r) => (r.id === ruleId ? { ...r, ...patch } : r)));
  };

  const handleSaveClick = () => {
    if (!titulo.trim()) {
      toastService.warning('Título Obrigatório', 'Informe o título do formulário na aba Config. Geral.');
      setRightTab('GERAL');
      setMobilePane('PROPRIEDADES');
      return;
    }
    if (!publicarProfissional && !publicarEmpresa && !publicarSite) {
      toastService.warning(
        'Canal Obrigatório',
        'Selecione pelo menos um canal de publicação (Portal PF, Portal PJ ou Site Público).'
      );
      setRightTab('GERAL');
      setMobilePane('PROPRIEDADES');
      return;
    }
    if (fields.length === 0) {
      toastService.warning('Formulário Vazio', 'Adicione pelo menos um bloco ao formulário.');
      return;
    }

    onSave(buildCurrentFormulario());
  };

  const lookupParentCandidates = fields.filter(
    (f) =>
      f.tipo === 'empresa_vinculada' ||
      f.tipo === 'empresas_profissional_vinculado' ||
      f.tipo === 'profissional_vinculado' ||
      f.tipo === 'lookup_db'
  );

  const renderPaletteGroup = (
    groupKey: PaletteItem['group'],
    title: string
  ) => {
    const items = PALETTE_ITEMS.filter((p) => p.group === groupKey);
    return (
      <div key={groupKey} className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
          {title}
        </div>
        <div className="grid grid-cols-1 gap-1.5">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.tipo}
                type="button"
                draggable
                onDragStart={() => setDraggedPaletteType(item.tipo)}
                onDragEnd={() => setDraggedPaletteType(null)}
                onClick={() => handleAddBlockFromPalette(item)}
                className="w-full text-left p-2.5 rounded-xl border border-slate-200 bg-white hover:border-teal-600 hover:bg-teal-50/40 transition-colors flex items-start gap-2.5 cursor-pointer group"
              >
                <div className="w-7 h-7 rounded-lg bg-slate-100 group-hover:bg-teal-100 text-slate-700 group-hover:text-teal-800 flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-slate-900 leading-tight truncate">
                    {item.label}
                  </div>
                  <div className="text-[10px] text-slate-500 leading-snug mt-0.5 line-clamp-1">
                    {item.desc}
                  </div>
                </div>
                <Plus className="w-3.5 h-3.5 text-slate-400 group-hover:text-teal-700 shrink-0 mt-1" />
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex flex-col">
      {/* Barra Superior Fixa */}
      <header className="shrink-0 bg-slate-900 text-white border-b border-slate-800 px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-teal-300">
                Construtor Visual No-Code v2.0
              </span>
              <span className="text-[10px] text-slate-400">
                • {fields.length} blocos • {rules.length} regras
              </span>
            </div>
            <h2 className="text-sm font-bold text-white truncate max-w-md">
              {titulo || (formularioInicial ? 'Editar Formulário Inteligente' : 'Novo Formulário Inteligente')}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadPresetCrf}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-teal-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Modelo Alteração RT</span>
            <span className="sm:hidden">Modelo RT</span>
          </button>

          <button
            type="button"
            onClick={handleLoadPresetDefesaPaf}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-amber-500/40 text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Modelo Defesa PAF</span>
            <span className="sm:hidden">Defesa PAF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowJsonModal(true)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Braces className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">JSON Schema</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLiveSimulator((v) => !v)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer border ${
              showLiveSimulator
                ? 'bg-amber-600 border-amber-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
            }`}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{showLiveSimulator ? 'Voltar ao Construtor' : 'Simular Fluxo'}</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold cursor-pointer"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSaveClick}
            className="px-4 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar & Publicar</span>
          </button>
        </div>
      </header>

      {/* Modo Simulador em Tela Cheia dentro do Builder */}
      {showLiveSimulator ? (
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {titulo || 'Pré-visualização Interativa do Formulário'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Teste o comportamento em cascata (2 CNPJs), bloqueios regulatórios e roteamento de setor em tempo real.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSimValues({})}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Limpar Respostas
              </button>
            </div>

            <FormRenderer
              formulario={buildCurrentFormulario()}
              values={simValues}
              onChange={setSimValues}
              simulationMode={simMode}
              onSimulationModeChange={setSimMode}
              allowModeSwitch={true}
              submitLabel="Validar Regras & Simular Protocolo"
              onSubmit={({ resolvedSector }) => {
                toastService.success(
                  'Simulação Validada com Sucesso',
                  `Todas as regras passaram. Setor de destino resolvido: ${resolvedSector}.`
                );
              }}
            />
          </div>
        </div>
      ) : (
        <>
          {/* Seletor Mobile de Painel */}
          <div className="lg:hidden shrink-0 bg-white border-b border-slate-200 px-3 py-2 flex items-center gap-1.5">
            {(['PALETA', 'CANVAS', 'PROPRIEDADES'] as const).map((pane) => (
              <button
                key={pane}
                type="button"
                onClick={() => setMobilePane(pane)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  mobilePane === pane
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {pane === 'PALETA' ? '1. Blocos' : pane === 'CANVAS' ? '2. Montagem' : '3. Propriedades'}
              </button>
            ))}
          </div>

          {/* Área Principal 3 Colunas */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 bg-slate-100 overflow-hidden">
            {/* COLUNA 1: PALETA DE COMPONENTES */}
            <aside
              className={`lg:col-span-3 bg-slate-50 border-r border-slate-200 flex-col min-h-0 overflow-hidden ${
                mobilePane === 'PALETA' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="shrink-0 px-4 py-3 border-b border-slate-200 bg-white">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Paleta de Blocos
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Clique ou arraste um componente para o canvas.
                </p>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
                {renderPaletteGroup('DADOS_CRF', 'Dados do CRF & Cascata')}
                {renderPaletteGroup('BASICOS', 'Campos de Entrada')}
                {renderPaletteGroup('DOCS', 'Documentos & Assinatura')}
                {renderPaletteGroup('ESTRUTURA', 'Estrutura & Alertas')}
              </div>
            </aside>

            {/* COLUNA 2: ÁREA DE MONTAGEM (CANVAS) */}
            <main
              className={`lg:col-span-5 flex-col min-h-0 overflow-hidden bg-slate-100 ${
                mobilePane === 'CANVAS' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {/* Sub-toolbar do Canvas */}
              <div className="shrink-0 px-4 py-2.5 bg-white border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCanvasPreviewMode('DESKTOP')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      canvasPreviewMode === 'DESKTOP'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>Desktop</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCanvasPreviewMode('MOBILE')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                      canvasPreviewMode === 'MOBILE'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Mobile</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddSection}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-teal-700" />
                  <span>Nova Seção</span>
                </button>
              </div>

              {/* Área rolável do Canvas */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4">
                <div
                  className={`mx-auto transition-all space-y-4 ${
                    canvasPreviewMode === 'MOBILE' ? 'max-w-[390px]' : 'max-w-2xl'
                  }`}
                >
                  {sections.map((sec) => {
                    const secFields = fields.filter(
                      (f) => (f.sectionId || sections[0]?.id) === sec.id
                    );
                    return (
                      <div
                        key={sec.id}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (e.target === e.currentTarget) {
                            handleDropOnSectionEnd(sec.id);
                          }
                        }}
                        className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3"
                      >
                        {/* Cabeçalho editável da Seção */}
                        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                          <div className="flex-1 min-w-0 space-y-1">
                            <input
                              type="text"
                              value={sec.title}
                              onChange={(e) =>
                                setSections((prev) =>
                                  prev.map((s) =>
                                    s.id === sec.id ? { ...s, title: e.target.value } : s
                                  )
                                )
                              }
                              className="w-full text-xs font-bold text-slate-900 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-slate-50 rounded px-1.5 py-0.5 outline-none"
                              placeholder="Título da Seção"
                            />
                            <input
                              type="text"
                              value={sec.description || ''}
                              onChange={(e) =>
                                setSections((prev) =>
                                  prev.map((s) =>
                                    s.id === sec.id ? { ...s, description: e.target.value } : s
                                  )
                                )
                              }
                              className="w-full text-[11px] text-slate-500 bg-transparent border border-transparent hover:border-slate-200 focus:border-teal-600 focus:bg-slate-50 rounded px-1.5 py-0.5 outline-none"
                              placeholder="Descrição opcional da seção..."
                            />
                          </div>
                          {sections.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSection(sec.id)}
                              className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              title="Remover seção"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Blocos dentro da Seção */}
                        {secFields.length === 0 ? (
                          <div
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleDropOnSectionEnd(sec.id);
                            }}
                            className="py-8 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-400"
                          >
                            Arraste ou clique em um bloco na paleta para inserir nesta seção.
                          </div>
                        ) : (
                          <div
                            className={`grid gap-2.5 ${
                              canvasPreviewMode === 'MOBILE'
                                ? 'grid-cols-1'
                                : 'grid-cols-1 sm:grid-cols-12'
                            }`}
                          >
                            {secFields.map((field) => {
                              const isSelected = field.id === selectedFieldId;
                              const isHalf =
                                canvasPreviewMode === 'DESKTOP' &&
                                (field.larguraCol === '6' || field.larguraCol === 6);
                              const globalIndex = fields.findIndex((f) => f.id === field.id);
                              const parentField = field.dataBinding?.dependsOnFieldId
                                ? fields.find((f) => f.id === field.dataBinding?.dependsOnFieldId)
                                : null;
                              const autoFillParent = field.dataBinding?.autoFillFromFieldId
                                ? fields.find(
                                    (f) => f.id === field.dataBinding?.autoFillFromFieldId
                                  )
                                : null;
                              const ruleRefs = rules.filter(
                                (r) =>
                                  r.condition.sourceFieldId === field.id ||
                                  r.actions.some((a) => a.targetFieldId === field.id)
                              ).length;

                              return (
                                <div
                                  key={field.id}
                                  draggable
                                  onDragStart={() => setDraggedFieldId(field.id)}
                                  onDragEnd={() => setDraggedFieldId(null)}
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    handleDropOnField(field.id);
                                  }}
                                  onClick={() => {
                                    setSelectedFieldId(field.id);
                                    setRightTab('BLOCO');
                                    setMobilePane('PROPRIEDADES');
                                  }}
                                  className={`${
                                    isHalf ? 'sm:col-span-6' : 'sm:col-span-12'
                                  } p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'border-teal-700 bg-teal-50/40 ring-1 ring-teal-700'
                                      : 'border-slate-200 bg-slate-50/60 hover:border-slate-300'
                                  }`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2 min-w-0">
                                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                      <div className="min-w-0">
                                        <div className="text-xs font-semibold text-slate-900 truncate">
                                          {field.label}
                                          {field.obrigatorio && (
                                            <span className="text-rose-600 ml-1">*</span>
                                          )}
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                          <span>#{globalIndex + 1}</span>
                                          <span>• {field.tipo}</span>
                                          {field.dataBinding?.sessionVar &&
                                            field.dataBinding.sessionVar !== 'none' && (
                                              <span className="text-teal-700 font-semibold">
                                                • {field.dataBinding.sessionVar}
                                              </span>
                                            )}
                                          {parentField && (
                                            <span className="text-indigo-700 font-semibold">
                                              • Cascata de: {parentField.label}
                                            </span>
                                          )}
                                          {autoFillParent && field.dataBinding?.autoFillProperty && (
                                            <span className="text-cyan-700 font-semibold">
                                              • Auto: {field.dataBinding.autoFillProperty}
                                            </span>
                                          )}
                                          {ruleRefs > 0 && (
                                            <span className="text-amber-700 font-semibold">
                                              • {ruleRefs} regra(s)
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div
                                      className="flex items-center gap-0.5 shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        disabled={globalIndex === 0}
                                        onClick={() => moveField(field.id, -1)}
                                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                        title="Mover para cima"
                                      >
                                        <ArrowUp className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={globalIndex === fields.length - 1}
                                        onClick={() => moveField(field.id, 1)}
                                        className="p-1 text-slate-400 hover:text-slate-700 disabled:opacity-30 cursor-pointer"
                                        title="Mover para baixo"
                                      >
                                        <ArrowDown className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => duplicateField(field)}
                                        className="p-1 text-slate-400 hover:text-teal-700 cursor-pointer"
                                        title="Duplicar bloco"
                                      >
                                        <Copy className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => removeField(field.id)}
                                        className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                        title="Excluir bloco"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.preventDefault();
                            handleDropOnSectionEnd(sec.id);
                          }}
                          className="h-5 rounded-lg border border-dashed border-transparent hover:border-teal-400 flex items-center justify-center text-[10px] text-slate-400"
                        >
                          Solte aqui para adicionar ao fim de &ldquo;{sec.title}&rdquo;
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </main>

            {/* COLUNA 3: PAINEL DE PROPRIEDADES E LÓGICA */}
            <aside
              className={`lg:col-span-4 bg-white border-l border-slate-200 flex-col min-h-0 overflow-hidden ${
                mobilePane === 'PROPRIEDADES' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {/* Tabs do Painel Direito */}
              <div className="shrink-0 grid grid-cols-3 border-b border-slate-200 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setRightTab('GERAL')}
                  className={`py-2.5 px-2 text-[11px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    rightTab === 'GERAL'
                      ? 'border-teal-700 text-teal-800 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Config. Geral</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('BLOCO')}
                  className={`py-2.5 px-2 text-[11px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    rightTab === 'BLOCO'
                      ? 'border-teal-700 text-teal-800 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Bloco</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('LOGICA')}
                  className={`py-2.5 px-2 text-[11px] font-bold flex items-center justify-center gap-1 border-b-2 cursor-pointer ${
                    rightTab === 'LOGICA'
                      ? 'border-teal-700 text-teal-800 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  <span>Lógica ({rules.length})</span>
                </button>
              </div>

              {/* Corpo Rolável do Painel Direito */}
              <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 text-xs">
                {/* ABA 1: CONFIGURAÇÃO GERAL & CANAIS */}
                {rightTab === 'GERAL' && (
                  <div className="space-y-4">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Título do Formulário / Serviço *
                      </label>
                      <input
                        type="text"
                        value={titulo}
                        onChange={(e) => setTitulo(e.target.value)}
                        placeholder="Ex: Solicitação de Alteração de RT"
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-slate-700 mb-1">
                        Descrição / Orientações
                      </label>
                      <textarea
                        rows={2}
                        value={descricao}
                        onChange={(e) => setDescricao(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                        placeholder="Instruções exibidas antes do preenchimento..."
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Categoria</label>
                        <select
                          value={categoria}
                          onChange={(e) => setCategoria(e.target.value)}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium"
                        >
                          {categoriasCadastradas.length > 0 ? (
                            categoriasCadastradas.map((c) => (
                              <option key={c.id} value={c.nome}>
                                {c.nome}
                              </option>
                            ))
                          ) : (
                            <>
                              <option value="Responsabilidade Técnica">Responsabilidade Técnica</option>
                              <option value="Inscrição PF">Inscrição PF</option>
                              <option value="Inscrição PJ">Inscrição PJ</option>
                              <option value="Fiscalização & Defesas">Fiscalização & Defesas</option>
                              <option value="Ouvidoria & Denúncias">Ouvidoria & Denúncias</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1">Público-Alvo</label>
                        <select
                          value={targetAudience}
                          onChange={(e) => setTargetAudience(e.target.value as 'PF' | 'PJ' | 'AMBOS')}
                          className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium"
                        >
                          <option value="AMBOS">PF e PJ (Ambos)</option>
                          <option value="PJ">Empresas (PJ)</option>
                          <option value="PF">Profissionais (PF)</option>
                        </select>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                      <span className="font-bold text-slate-800 block text-[11px] uppercase">
                        Canais de Publicação *
                      </span>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={publicarProfissional}
                          onChange={(e) => setPublicarProfissional(e.target.checked)}
                          className="rounded text-teal-700"
                        />
                        <span className="text-slate-800 font-medium">Portal Profissional (PF)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={publicarEmpresa}
                          onChange={(e) => setPublicarEmpresa(e.target.checked)}
                          className="rounded text-teal-700"
                        />
                        <span className="text-slate-800 font-medium">Portal Empresas (PJ)</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={publicarSite}
                          onChange={(e) => setPublicarSite(e.target.checked)}
                          className="rounded text-teal-700"
                        />
                        <span className="text-slate-800 font-medium">Site Oficial (Público)</span>
                      </label>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                      <span className="font-bold text-slate-800 flex items-center gap-1.5 text-[11px] uppercase">
                        <Network className="w-3.5 h-3.5 text-teal-700" />
                        <span>Tramitação Padrão do Protocolo</span>
                      </span>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Setor de Destino Padrão
                        </label>
                        <select
                          value={setorTramitacaoId}
                          onChange={(e) => {
                            const sid = e.target.value;
                            const sObj = setoresProtocolo.find((s) => s.id === sid);
                            setSetorTramitacaoId(sid);
                            setSetorTramitacaoNome(sObj ? sObj.nome : '');
                          }}
                          className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-semibold"
                        >
                          {setoresProtocolo.length > 0 ? (
                            setoresProtocolo.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.nome}
                              </option>
                            ))
                          ) : (
                            <option value="">SECRETARIA REGULATÓRIA</option>
                          )}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Status Inicial
                          </label>
                          <select
                            value={statusProtocoloInicial}
                            onChange={(e) => setStatusProtocoloInicial(e.target.value)}
                            className="w-full px-2 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-semibold"
                          >
                            {statusProtocoloList.length > 0 ? (
                              statusProtocoloList.map((st) => (
                                <option key={st.id} value={st.nome}>
                                  {st.nome}
                                </option>
                              ))
                            ) : (
                              <option value="EM ANÁLISE PROTOCOLO">EM ANÁLISE PROTOCOLO</option>
                            )}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Prazo SLA (Dias)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={180}
                            value={prazoDiasConclusao}
                            onChange={(e) =>
                              setPrazoDiasConclusao(Math.max(1, Number(e.target.value) || 15))
                            }
                            className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-mono font-bold"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 cursor-pointer pt-1">
                        <input
                          type="checkbox"
                          checked={permiteAnonimo}
                          onChange={(e) => setPermiteAnonimo(e.target.checked)}
                          className="rounded text-teal-700"
                        />
                        <span className="text-slate-700 font-medium">
                          Permitir envio anônimo (Ouvidoria/Denúncia)
                        </span>
                      </label>

                      <div className="pt-2 border-t border-slate-200">
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={integracaoPafDefesa}
                            onChange={(e) => setIntegracaoPafDefesa(e.target.checked)}
                            className="rounded text-amber-600 mt-0.5 shrink-0"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">
                              Vincular como Defesa Administrativa ao PAF
                            </span>
                            <span className="text-[10px] text-slate-500 block leading-snug">
                              Valida CNPJ + Nº do Auto/Termo de Infração + Data no banco de PAFs e notifica os funcionários no menu e na tabela do PAF.
                            </span>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={permiteAnexos}
                          onChange={(e) => setPermiteAnexos(e.target.checked)}
                          className="rounded text-teal-700"
                        />
                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                          <Paperclip className="w-3.5 h-3.5 text-amber-600" />
                          <span>Habilitar Área Geral de Anexos</span>
                        </span>
                      </label>
                      {permiteAnexos && (
                        <div className="space-y-2 pt-1">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                              Limite (MB)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={50}
                              value={tamanhoMaximoMb}
                              onChange={(e) => setTamanhoMaximoMb(Number(e.target.value) || 10)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">
                              Instruções
                            </label>
                            <input
                              type="text"
                              value={instrucoesAnexo}
                              onChange={(e) => setInstrucoesAnexo(e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* ABA 2: PROPRIEDADES DO BLOCO SELECIONADO */}
                {rightTab === 'BLOCO' && (
                  <>
                    {!selectedField ? (
                      <div className="py-12 text-center text-slate-400 space-y-2">
                        <Sliders className="w-6 h-6 mx-auto opacity-50" />
                        <p>Selecione um bloco no Canvas para editar rótulo, fonte de dados e validações.</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between">
                          <div>
                            <div className="text-[10px] font-mono text-slate-500">
                              ID: {selectedField.id}
                            </div>
                            <div className="font-bold text-slate-900">Tipo: {selectedField.tipo}</div>
                          </div>
                          <button
                            type="button"
                            onClick={handleAddRule}
                            className="px-2.5 py-1 bg-white border border-slate-300 hover:border-teal-600 rounded-lg text-[11px] font-semibold text-teal-800 flex items-center gap-1 cursor-pointer"
                          >
                            <GitBranch className="w-3 h-3" />
                            <span>+ Regra</span>
                          </button>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Rótulo do Campo *</label>
                          <input
                            type="text"
                            value={selectedField.label}
                            onChange={(e) => updateField(selectedField.id, { label: e.target.value })}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Seção</label>
                            <select
                              value={selectedField.sectionId || sections[0]?.id}
                              onChange={(e) =>
                                updateField(selectedField.id, { sectionId: e.target.value })
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                            >
                              {sections.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.title}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block font-bold text-slate-700 mb-1">Largura</label>
                            <select
                              value={String(selectedField.larguraCol || '6')}
                              onChange={(e) =>
                                updateField(selectedField.id, { larguraCol: e.target.value })
                              }
                              className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                            >
                              <option value="6">Meia Linha (50%)</option>
                              <option value="12">Linha Inteira (100%)</option>
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">Placeholder</label>
                          <input
                            type="text"
                            value={selectedField.placeholder || ''}
                            onChange={(e) =>
                              updateField(selectedField.id, { placeholder: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Texto de Ajuda / Dica
                          </label>
                          <input
                            type="text"
                            value={selectedField.ajuda || ''}
                            onChange={(e) => updateField(selectedField.id, { ajuda: e.target.value })}
                            className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                          />
                        </div>

                        <div className="flex flex-wrap gap-4 pt-1">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedField.obrigatorio)}
                              onChange={(e) =>
                                updateField(selectedField.id, { obrigatorio: e.target.checked })
                              }
                              className="rounded text-teal-700"
                            />
                            <span className="font-semibold text-slate-800">Campo Obrigatório</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(selectedField.somenteLeitura)}
                              onChange={(e) =>
                                updateField(selectedField.id, { somenteLeitura: e.target.checked })
                              }
                              className="rounded text-teal-700"
                            />
                            <span className="font-semibold text-slate-800">Somente Leitura</span>
                          </label>
                        </div>

                        {(selectedField.tipo === 'cnpj' ||
                          selectedField.tipo === 'cpf_cnpj' ||
                          selectedField.dataBinding?.pafRole === 'cnpj') && (
                          <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl space-y-1.5">
                            <label className="block text-[11px] font-bold text-slate-800">
                              Validação do CNPJ
                            </label>
                            <select
                              value={selectedField.validations?.validarCnpj === false ? 'nao' : 'sim'}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  validations: {
                                    ...selectedField.validations,
                                    validarCnpj: e.target.value === 'sim',
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                            >
                              <option value="sim">Validar CNPJ (dígitos verificadores e conferência PAF)</option>
                              <option value="nao">Não validar CNPJ (aceitar qualquer CNPJ / ignorar no PAF)</option>
                            </select>
                          </div>
                        )}

                        {/* Editor de Opções (select / radio / multiselect) */}
                        {(selectedField.tipo === 'select' ||
                          selectedField.tipo === 'radio' ||
                          selectedField.tipo === 'multiselect') && (
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-800 uppercase text-[10px]">
                                Opções de Escolha
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateField(selectedField.id, {
                                    opcoes: [
                                      ...(selectedField.opcoes || []),
                                      `Opção ${(selectedField.opcoes?.length || 0) + 1}`,
                                    ],
                                  })
                                }
                                className="text-[10px] font-bold text-teal-700 hover:underline cursor-pointer"
                              >
                                + Adicionar Opção
                              </button>
                            </div>
                            <div className="space-y-1.5">
                              {(selectedField.opcoes || []).map((opt, idx) => (
                                <div key={idx} className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const nextOpts = [...(selectedField.opcoes || [])];
                                      nextOpts[idx] = e.target.value;
                                      updateField(selectedField.id, { opcoes: nextOpts });
                                    }}
                                    className="flex-1 px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateField(selectedField.id, {
                                        opcoes: (selectedField.opcoes || []).filter(
                                          (_, i) => i !== idx
                                        ),
                                      })
                                    }
                                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Editor de Bloco de Aviso (alert_banner) */}
                        {selectedField.tipo === 'alert_banner' && (
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                            <span className="font-bold text-slate-800 uppercase text-[10px] block">
                              Configuração do Aviso
                            </span>
                            <select
                              value={selectedField.alertConfig?.variant || 'info'}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  alertConfig: {
                                    variant: e.target.value as 'info' | 'warning' | 'error',
                                    title: selectedField.alertConfig?.title || 'Aviso',
                                    body: selectedField.alertConfig?.body || '',
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            >
                              <option value="info">Informativo (Azul)</option>
                              <option value="warning">Atenção (Âmbar)</option>
                              <option value="error">Crítico (Vermelho)</option>
                            </select>
                            <input
                              type="text"
                              value={selectedField.alertConfig?.title || ''}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  alertConfig: {
                                    variant: selectedField.alertConfig?.variant || 'info',
                                    title: e.target.value,
                                    body: selectedField.alertConfig?.body || '',
                                  },
                                })
                              }
                              placeholder="Título do alerta"
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold"
                            />
                            <textarea
                              rows={3}
                              value={selectedField.alertConfig?.body || ''}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  alertConfig: {
                                    variant: selectedField.alertConfig?.variant || 'info',
                                    title: selectedField.alertConfig?.title || 'Aviso',
                                    body: e.target.value,
                                  },
                                })
                              }
                              placeholder="Texto normativo do aviso..."
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        )}

                        {/* Editor de Termo de Ciência (signature_terms) */}
                        {selectedField.tipo === 'signature_terms' && (
                          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                            <span className="font-bold text-slate-800 uppercase text-[10px] block">
                              Texto Legal do Termo de Ciência
                            </span>
                            <textarea
                              rows={3}
                              value={selectedField.termsText || ''}
                              onChange={(e) =>
                                updateField(selectedField.id, { termsText: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            />
                          </div>
                        )}

                        {/* Integração e Data Binding */}
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                          <span className="font-bold text-slate-800 uppercase text-[10px] flex items-center gap-1.5">
                            <Database className="w-3.5 h-3.5 text-teal-700" />
                            <span>Data Binding (Sessão, Cascata & Metadados)</span>
                          </span>

                          <div>
                            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                              Auto-preencher com Sessão do Usuário
                            </label>
                            <select
                              value={selectedField.dataBinding?.sessionVar || 'none'}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  dataBinding: {
                                    ...selectedField.dataBinding,
                                    sessionVar: e.target.value as FormSessionVar,
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            >
                              {SESSION_VAR_OPTIONS.map((sv) => (
                                <option key={sv.value} value={sv.value}>
                                  {sv.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          {(selectedField.tipo === 'lookup_db' ||
                            selectedField.tipo === 'profissional_vinculado' ||
                            selectedField.tipo === 'empresa_vinculada' ||
                            selectedField.tipo === 'empresas_profissional_vinculado') && (
                            <>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Fonte de Dados (Data Source)
                                </label>
                                <select
                                  value={selectedField.dataBinding?.dataSource || 'none'}
                                  onChange={(e) =>
                                    updateField(selectedField.id, {
                                      dataBinding: {
                                        ...selectedField.dataBinding,
                                        dataSource: e.target.value as FormDataSourceType,
                                      },
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                                >
                                  <option value="none">Padrão do Tipo</option>
                                  <option value="pj_empresas_login">Empresas PJ do Login (CNPJs)</option>
                                  <option value="pj_profissionais_por_cnpj">
                                    Farmacêuticos RTs por CNPJ (Cascata)
                                  </option>
                                  <option value="pf_empresas_vinculadas">
                                    Empresas Vinculadas ao Profissional (PF)
                                  </option>
                                  <option value="cadastros_basicos">
                                    Tabela de Cadastros Básicos
                                  </option>
                                </select>
                              </div>

                              {selectedField.dataBinding?.dataSource === 'cadastros_basicos' && (
                                <div>
                                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                    Categoria de Cadastro Básico
                                  </label>
                                  <input
                                    type="text"
                                    value={selectedField.dataBinding?.cadastroCategoria || ''}
                                    onChange={(e) =>
                                      updateField(selectedField.id, {
                                        dataBinding: {
                                          ...selectedField.dataBinding,
                                          cadastroCategoria: e.target.value,
                                        },
                                      })
                                    }
                                    placeholder="Ex: ZONA_FISCALIZACAO, TIPO_EMPRESA"
                                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-[11px]"
                                  />
                                </div>
                              )}

                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Cascata: Depende do Campo Pai (CNPJ)
                                </label>
                                <select
                                  value={selectedField.dataBinding?.dependsOnFieldId || ''}
                                  onChange={(e) =>
                                    updateField(selectedField.id, {
                                      dataBinding: {
                                        ...selectedField.dataBinding,
                                        dependsOnFieldId: e.target.value || undefined,
                                      },
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                                >
                                  <option value="">Sem dependência (independente)</option>
                                  {fields
                                    .filter((f) => f.id !== selectedField.id)
                                    .map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.label} ({f.tipo})
                                      </option>
                                    ))}
                                </select>
                              </div>
                            </>
                          )}

                          {/* Auto-fill de metadados */}
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Auto-preencher a partir de Consulta (Metadados)
                            </label>
                            <select
                              value={selectedField.dataBinding?.autoFillFromFieldId || ''}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  dataBinding: {
                                    ...selectedField.dataBinding,
                                    autoFillFromFieldId: e.target.value || undefined,
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            >
                              <option value="">Não vincular a outro campo</option>
                              {lookupParentCandidates
                                .filter((f) => f.id !== selectedField.id)
                                .map((f) => (
                                  <option key={f.id} value={f.id}>
                                    Ao selecionar: {f.label}
                                  </option>
                                ))}
                            </select>

                            {selectedField.dataBinding?.autoFillFromFieldId && (
                              <select
                                value={selectedField.dataBinding?.autoFillProperty || 'none'}
                                onChange={(e) =>
                                  updateField(selectedField.id, {
                                    dataBinding: {
                                      ...selectedField.dataBinding,
                                      autoFillProperty: e.target.value as FormAutoFillProperty,
                                    },
                                  })
                                }
                                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                              >
                                {AUTOFILL_PROPERTY_OPTIONS.map((p) => (
                                  <option key={p.value} value={p.value}>
                                    {p.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          {/* Papel na Validação e Juntada ao PAF */}
                          <div className="pt-2 border-t border-slate-200 space-y-1.5">
                            <label className="block text-[11px] font-semibold text-slate-700">
                              Integração PAF — Defesa Administrativa (Opcional)
                            </label>
                            <select
                              value={selectedField.dataBinding?.pafRole || 'none'}
                              onChange={(e) =>
                                updateField(selectedField.id, {
                                  dataBinding: {
                                    ...selectedField.dataBinding,
                                    pafRole: e.target.value as FormPafRole,
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                            >
                              {PAF_ROLE_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                            <p className="text-[10px] text-slate-500 leading-snug">
                              Marque CNPJ, Número do AI e Data do AI nos campos correspondentes para validar e vincular a defesa diretamente ao PAF.
                            </p>
                          </div>
                        </div>

                        {/* Validações Avançadas */}
                        {selectedField.tipo !== 'alert_banner' &&
                          selectedField.tipo !== 'section_divider' && (
                            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                              <span className="font-bold text-slate-800 uppercase text-[10px] block">
                                Validações Avançadas
                              </span>

                              {selectedField.tipo === 'number' && (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[10px] text-slate-600 font-semibold mb-0.5">
                                      Valor Mínimo
                                    </label>
                                    <input
                                      type="number"
                                      value={selectedField.validations?.min ?? ''}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            min:
                                              e.target.value === ''
                                                ? undefined
                                                : Number(e.target.value),
                                          },
                                        })
                                      }
                                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-600 font-semibold mb-0.5">
                                      Valor Máximo
                                    </label>
                                    <input
                                      type="number"
                                      value={selectedField.validations?.max ?? ''}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            max:
                                              e.target.value === ''
                                                ? undefined
                                                : Number(e.target.value),
                                          },
                                        })
                                      }
                                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg font-mono"
                                    />
                                  </div>
                                </div>
                              )}

                              {selectedField.tipo === 'file_upload' ? (
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[10px] text-slate-600 font-semibold mb-0.5">
                                      Máx. MB
                                    </label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={50}
                                      value={selectedField.validations?.maxSizeMb ?? 10}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            maxSizeMb: Number(e.target.value) || 10,
                                          },
                                        })
                                      }
                                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg font-mono"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[10px] text-slate-600 font-semibold mb-0.5">
                                      Extensões (vírgula)
                                    </label>
                                    <input
                                      type="text"
                                      value={(
                                        selectedField.validations?.allowedMimeTypes || [
                                          '.pdf',
                                          '.jpg',
                                          '.png',
                                        ]
                                      ).join(',')}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            allowedMimeTypes: e.target.value
                                              .split(',')
                                              .map((x) => x.trim())
                                              .filter(Boolean),
                                          },
                                        })
                                      }
                                      className="w-full px-2 py-1 bg-white border border-slate-300 rounded-lg font-mono text-[11px]"
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="space-y-1.5">
                                  <div>
                                    <label className="block text-[10px] text-slate-600 font-semibold mb-0.5">
                                      Expressão Regular (Regex opcional)
                                    </label>
                                    <input
                                      type="text"
                                      value={selectedField.validations?.regex || ''}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            regex: e.target.value || undefined,
                                          },
                                        })
                                      }
                                      placeholder="Ex: ^[0-9]{4,8}$"
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-[11px]"
                                    />
                                  </div>
                                  {selectedField.validations?.regex && (
                                    <input
                                      type="text"
                                      value={selectedField.validations?.regexMessage || ''}
                                      onChange={(e) =>
                                        updateField(selectedField.id, {
                                          validations: {
                                            ...selectedField.validations,
                                            regexMessage: e.target.value,
                                          },
                                        })
                                      }
                                      placeholder="Mensagem de erro personalizada..."
                                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px]"
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                      </div>
                    )}
                  </>
                )}

                {/* ABA 3: LÓGICA E CONDIÇÕES (IF / THEN ENGINE) */}
                {rightTab === 'LOGICA' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-slate-900">Motor de Regras Condicionais</h4>
                        <p className="text-[11px] text-slate-500">
                          SE [Campo / Metadado / Sessão] ENTÃO [Exibir, Bloquear, Rotear Setor]
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddRule}
                        className="px-2.5 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Nova Regra</span>
                      </button>
                    </div>

                    {rules.length === 0 ? (
                      <div className="p-6 border border-dashed border-slate-300 rounded-xl text-center text-slate-400 space-y-2">
                        <GitBranch className="w-5 h-5 mx-auto opacity-60" />
                        <p className="text-xs">Nenhuma regra condicional configurada ainda.</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {rules.map((rule) => (
                          <div
                            key={rule.id}
                            className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <input
                                type="text"
                                value={rule.name || ''}
                                onChange={(e) => updateRule(rule.id, { name: e.target.value })}
                                placeholder="Nome da regra"
                                className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded-lg font-bold text-slate-900 text-[11px]"
                              />
                              <label className="flex items-center gap-1 text-[10px] font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={rule.active}
                                  onChange={(e) => updateRule(rule.id, { active: e.target.checked })}
                                  className="rounded text-teal-700"
                                />
                                <span>Ativa</span>
                              </label>
                              <button
                                type="button"
                                onClick={() => setRules((prev) => prev.filter((r) => r.id !== rule.id))}
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {/* SE (Condição) */}
                            <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-2">
                              <span className="text-[10px] font-bold uppercase text-teal-800 block">
                                SE (Condição)
                              </span>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                <select
                                  value={rule.condition.sourceType}
                                  onChange={(e) =>
                                    updateRule(rule.id, {
                                      condition: {
                                        ...rule.condition,
                                        sourceType: e.target.value as 'field' | 'session' | 'lookup_meta',
                                      },
                                    })
                                  }
                                  className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                >
                                  <option value="field">Valor de Campo</option>
                                  <option value="lookup_meta">Metadado de Consulta (PJ/PF)</option>
                                  <option value="session">Variável de Sessão</option>
                                </select>

                                {rule.condition.sourceType === 'session' ? (
                                  <select
                                    value={rule.condition.sourceFieldId}
                                    onChange={(e) =>
                                      updateRule(rule.id, {
                                        condition: { ...rule.condition, sourceFieldId: e.target.value },
                                      })
                                    }
                                    className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                  >
                                    {SESSION_VAR_OPTIONS.filter((s) => s.value !== 'none').map((sv) => (
                                      <option key={sv.value} value={sv.value}>
                                        {sv.value}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <select
                                    value={rule.condition.sourceFieldId}
                                    onChange={(e) =>
                                      updateRule(rule.id, {
                                        condition: { ...rule.condition, sourceFieldId: e.target.value },
                                      })
                                    }
                                    className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                  >
                                    {fields.map((f) => (
                                      <option key={f.id} value={f.id}>
                                        {f.label}
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>

                              {rule.condition.sourceType === 'lookup_meta' && (
                                <select
                                  value={rule.condition.metaProperty || 'statusRegularidade'}
                                  onChange={(e) =>
                                    updateRule(rule.id, {
                                      condition: {
                                        ...rule.condition,
                                        metaProperty: e.target.value,
                                      },
                                    })
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                >
                                  {AUTOFILL_PROPERTY_OPTIONS.filter((p) => p.value !== 'none').map(
                                    (p) => (
                                      <option key={p.value} value={p.value}>
                                        Propriedade: {p.label}
                                      </option>
                                    )
                                  )}
                                </select>
                              )}

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                <select
                                  value={rule.condition.operator}
                                  onChange={(e) =>
                                    updateRule(rule.id, {
                                      condition: {
                                        ...rule.condition,
                                        operator: e.target.value as FormRuleOperator,
                                      },
                                    })
                                  }
                                  className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px]"
                                >
                                  {OPERATOR_LABELS.map((op) => (
                                    <option key={op.value} value={op.value}>
                                      {op.label}
                                    </option>
                                  ))}
                                </select>

                                {rule.condition.operator !== 'is_empty' &&
                                  rule.condition.operator !== 'is_not_empty' &&
                                  rule.condition.operator !== 'is_valid' &&
                                  rule.condition.operator !== 'is_invalid' && (
                                    <input
                                      type="text"
                                      value={rule.condition.value}
                                      onChange={(e) =>
                                        updateRule(rule.id, {
                                          condition: { ...rule.condition, value: e.target.value },
                                        })
                                      }
                                      placeholder="Valor de comparação"
                                      className="px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                    />
                                  )}
                              </div>
                            </div>

                            {/* ENTÃO (Ações) */}
                            <div className="p-2.5 bg-white border border-slate-200 rounded-lg space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-bold uppercase text-indigo-800">
                                  ENTÃO (Ações)
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateRule(rule.id, {
                                      actions: [
                                        ...rule.actions,
                                        { type: 'SHOW', targetFieldId: fields[0]?.id },
                                      ],
                                    })
                                  }
                                  className="text-[10px] font-bold text-indigo-700 hover:underline cursor-pointer"
                                >
                                  + Ação
                                </button>
                              </div>

                              {rule.actions.map((action, aIdx) => {
                                const updateAction = (patch: Partial<FormRuleAction>) => {
                                  const nextActs = rule.actions.map((a, i) =>
                                    i === aIdx ? { ...a, ...patch } : a
                                  );
                                  updateRule(rule.id, { actions: nextActs });
                                };

                                const isAlertAction =
                                  action.type === 'ALERT_INFO' ||
                                  action.type === 'ALERT_WARNING' ||
                                  action.type === 'ALERT_ERROR_BLOCK';

                                return (
                                  <div
                                    key={aIdx}
                                    className="p-2 bg-slate-50 border border-slate-200 rounded space-y-1.5"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <select
                                        value={action.type}
                                        onChange={(e) =>
                                          updateAction({ type: e.target.value as FormRuleActionType })
                                        }
                                        className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-[11px] font-semibold"
                                      >
                                        {ACTION_TYPE_LABELS.map((at) => (
                                          <option key={at.value} value={at.value}>
                                            {at.label}
                                          </option>
                                        ))}
                                      </select>
                                      {rule.actions.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateRule(rule.id, {
                                              actions: rule.actions.filter((_, i) => i !== aIdx),
                                            })
                                          }
                                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                        >
                                          <X className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>

                                    {action.type === 'ROUTE_SECTOR' ? (
                                      <input
                                        type="text"
                                        value={action.sectorName || ''}
                                        onChange={(e) => updateAction({ sectorName: e.target.value })}
                                        placeholder="Nome do Setor (ex: Fiscalização, Setor de Registro)"
                                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                      />
                                    ) : (
                                      <select
                                        value={action.targetFieldId || ''}
                                        onChange={(e) =>
                                          updateAction({ targetFieldId: e.target.value || undefined })
                                        }
                                        className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                      >
                                        {isAlertAction && (
                                          <option value="">Alerta Global (Topo do Formulário)</option>
                                        )}
                                        {fields.map((f) => (
                                          <option key={f.id} value={f.id}>
                                            Alvo: {f.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}

                                    {isAlertAction && (
                                      <div className="space-y-1">
                                        <input
                                          type="text"
                                          value={action.message || ''}
                                          onChange={(e) => updateAction({ message: e.target.value })}
                                          placeholder="Mensagem de alerta/bloqueio..."
                                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                        />
                                        {action.type === 'ALERT_ERROR_BLOCK' && (
                                          <input
                                            type="text"
                                            value={action.linkLabel || ''}
                                            onChange={(e) =>
                                              updateAction({ linkLabel: e.target.value || undefined })
                                            }
                                            placeholder="Rótulo do link de regularização (opcional)"
                                            className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-[11px]"
                                          />
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </aside>
          </div>
        </>
      )}

      {/* Modal JSON Schema Versionado */}
      {showJsonModal && (
        <div className="fixed inset-0 z-60 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Braces className="w-4 h-4 text-teal-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  JSON Schema Estruturado (v2.0) — Persistido em schema_json
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(JSON.stringify(buildCurrentSchema(), null, 2));
                    setCopiedJson(true);
                    setTimeout(() => setCopiedJson(false), 1800);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedJson ? <Check className="w-3.5 h-3.5 text-teal-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedJson ? 'Copiado!' : 'Copiar JSON'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <pre className="flex-1 min-h-0 overflow-auto p-4 bg-slate-950 text-teal-200 text-[11px] font-mono leading-relaxed">
              {JSON.stringify(buildCurrentSchema(), null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};

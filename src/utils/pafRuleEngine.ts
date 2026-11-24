import {
  PafRegraAcao,
  PafRegraCampoCondicao,
  PafRegraCondicao,
  PafRegraCorDestaque,
  PafRegraOperador,
  PafRegraTipoAcao,
  PafRegraVisual,
  ProcessoAdministrativoFiscal
} from '../types';
import { addDaysYmd, calcularDiasRestantesYmd, parseAnyDateToYmd, proximoDiaUtilYmd } from './pafUtils';

export const DEFAULT_PAF_REGRAS_VISUAIS: PafRegraVisual[] = [
  {
    id: 'paf-regra-novo-auto-fiscal',
    nome: 'Novo PAF por Auto de Infração da Fiscalização Eletrônica',
    descricao: 'Notifica o setor com bolinha azul no menu lateral e destaca a linha do processo em azul até conferência inicial.',
    ativo: true,
    ordem: 1,
    operadorLogico: 'E',
    condicoes: [
      {
        id: 'cond-origem-fisc',
        campo: 'ORIGEM_INSTAURACAO',
        operador: 'IGUAL',
        valor: 'FISCALIZACAO_ELETRONICA'
      }
    ],
    acoes: [
      {
        id: 'act-menu-azul',
        tipo: 'NOTIFICAR_MENU_AZUL',
        valor: 'true'
      },
      {
        id: 'act-linha-azul',
        tipo: 'DESTACAR_LINHA_AZUL',
        valor: 'azul'
      },
      {
        id: 'act-alerta-novo-auto',
        tipo: 'EXIBIR_ALERTA_NO_PAF',
        valor: 'Novo Auto lavrado pela Fiscalização Eletrônica — Aguardando conferência'
      }
    ]
  },
  {
    id: 'paf-regra-defesa-portal',
    nome: 'Defesa Administrativa Recebida via Portal (Amarelo)',
    descricao: 'Destaca processos cuja empresa autuada protocolou defesa administrativa online aguardando análise.',
    ativo: true,
    ordem: 2,
    operadorLogico: 'E',
    condicoes: [
      {
        id: 'cond-defesa-portal',
        campo: 'DEFESA_RECEBIDA_PORTAL',
        operador: 'IGUAL',
        valor: 'SIM'
      }
    ],
    acoes: [
      {
        id: 'act-linha-amarelo',
        tipo: 'DESTACAR_LINHA_COR',
        valor: 'amarelo'
      },
      {
        id: 'act-alerta-defesa',
        tipo: 'EXIBIR_ALERTA_NO_PAF',
        valor: 'Defesa recebida via Portal — Analisar tempestividade'
      }
    ]
  }
];

export const PAF_RULE_TEMPLATES: Omit<PafRegraVisual, 'id' | 'ordem'>[] = [
  {
    nome: 'Estabelecimento Ilegal (Prioridade Vermelha)',
    descricao: 'Destaca em vermelho e exibe alerta crítico quando a infração for de estabelecimento ilegal.',
    ativo: true,
    operadorLogico: 'E',
    condicoes: [
      { id: 'tpl-c1', campo: 'NATUREZA_INFRACAO', operador: 'CONTEM', valor: 'Ilegal' }
    ],
    acoes: [
      { id: 'tpl-a1', tipo: 'DESTACAR_LINHA_COR', valor: 'vermelho' },
      { id: 'tpl-a2', tipo: 'EXIBIR_ALERTA_NO_PAF', valor: 'Prioridade Máxima: Estabelecimento Ilegal' },
      { id: 'tpl-a3', tipo: 'ENCAMINHAR_SETOR', valor: 'DEFIS / Assessoria Jurídica' }
    ]
  },
  {
    nome: 'Empresa Reincidente (Alerta Laranja)',
    descricao: 'Sinaliza processos com reincidência nos últimos 5 anos em laranja.',
    ativo: true,
    operadorLogico: 'E',
    condicoes: [
      { id: 'tpl-c2', campo: 'REINCIDENCIA', operador: 'IGUAL', valor: 'REINCIDENTE' }
    ],
    acoes: [
      { id: 'tpl-a4', tipo: 'DESTACAR_LINHA_COR', valor: 'laranja' },
      { id: 'tpl-a5', tipo: 'EXIBIR_ALERTA_NO_PAF', valor: 'Reincidente em 5 anos — Multa agravada' }
    ]
  },
  {
    nome: 'Prazo Crítico (<= 2 dias restantes)',
    descricao: 'Destaca em vermelho qualquer PAF cujo prazo da etapa atual esteja em 2 dias ou vencido.',
    ativo: true,
    operadorLogico: 'E',
    condicoes: [
      { id: 'tpl-c3', campo: 'DIAS_PRAZO_RESTANTE', operador: 'MENOR_IGUAL', valor: '2' }
    ],
    acoes: [
      { id: 'tpl-a6', tipo: 'DESTACAR_LINHA_COR', valor: 'vermelho' },
      { id: 'tpl-a7', tipo: 'EXIBIR_ALERTA_NO_PAF', valor: 'Prazo processual crítico (<= 2 dias)' }
    ]
  }
];

export const CAMPO_CONDICAO_LABELS: Record<PafRegraCampoCondicao, string> = {
  ORIGEM_INSTAURACAO: 'Origem da Instauração do PAF',
  NATUREZA_INFRACAO: 'Natureza da Infração (POP 002)',
  LOCALIDADE: 'Localidade (Capital / Interior)',
  REINCIDENCIA: 'Status de Reincidência (5 anos)',
  GRAU_MULTA: 'Grau da Multa (1ª, 2ª, 3ª+)',
  FASE_ATUAL: 'Etapa / Fase Atual do PAF',
  CLASSIFICACAO_DEFESA: 'Classificação da Defesa',
  DEFESA_RECEBIDA_PORTAL: 'Defesa Online Aguardando Ação',
  DIAS_PRAZO_RESTANTE: 'Dias Restantes do Prazo Atual'
};

export const OPERADOR_CONDICAO_LABELS: Record<PafRegraOperador, string> = {
  IGUAL: 'É igual a (=)',
  DIFERENTE: 'É diferente de (!=)',
  CONTEM: 'Contém texto',
  MENOR_IGUAL: 'Menor ou igual a (<=)',
  MENOR: 'Menor que (<)',
  MAIOR_IGUAL: 'Maior ou igual a (>=)'
};

export const TIPO_ACAO_LABELS: Record<PafRegraTipoAcao, string> = {
  NOTIFICAR_MENU_AZUL: 'Exibir Bolinha Azul no Menu PAF',
  DESTACAR_LINHA_AZUL: 'Destacar Linha da Tabela em Azul',
  DESTACAR_LINHA_COR: 'Destacar Linha em Cor Personalizada',
  DEFINIR_PRAZO_DEFESA: 'Definir Prazo de Defesa (dias)',
  DEFINIR_PRAZO_INSTRUCAO: 'Definir Prazo de Instrução (dias)',
  APLICAR_VALOR_MULTA: 'Aplicar Valor de Multa Sugerido (R$)',
  ENCAMINHAR_SETOR: 'Etiquetar / Encaminhar para Setor',
  EXIBIR_ALERTA_NO_PAF: 'Exibir Etiqueta / Alerta no PAF'
};

export const PAF_ROW_COLOR_STYLES: Record<
  PafRegraCorDestaque,
  {
    label: string;
    rowClass: string;
    badgeClass: string;
    dotClass: string;
    titleTextClass: string;
  }
> = {
  azul: {
    label: 'Azul',
    rowClass: 'bg-blue-50 hover:bg-blue-100/80 border-l-4 border-l-blue-500',
    badgeClass: 'bg-blue-100 border-blue-400 text-blue-900',
    dotClass: 'bg-blue-600 border-blue-800',
    titleTextClass: 'text-blue-950'
  },
  amarelo: {
    label: 'Amarelo',
    rowClass: 'bg-amber-50 hover:bg-amber-100/80 border-l-4 border-l-amber-400',
    badgeClass: 'bg-amber-200/80 border-amber-400 text-amber-950',
    dotClass: 'bg-amber-400 border-amber-600',
    titleTextClass: 'text-amber-950'
  },
  laranja: {
    label: 'Laranja',
    rowClass: 'bg-orange-50 hover:bg-orange-100/80 border-l-4 border-l-orange-500',
    badgeClass: 'bg-orange-100 border-orange-400 text-orange-950',
    dotClass: 'bg-orange-500 border-orange-700',
    titleTextClass: 'text-orange-950'
  },
  vermelho: {
    label: 'Vermelho',
    rowClass: 'bg-rose-50 hover:bg-rose-100/80 border-l-4 border-l-rose-500',
    badgeClass: 'bg-rose-100 border-rose-400 text-rose-950',
    dotClass: 'bg-rose-600 border-rose-800',
    titleTextClass: 'text-rose-950'
  },
  roxo: {
    label: 'Roxo',
    rowClass: 'bg-purple-50 hover:bg-purple-100/80 border-l-4 border-l-purple-500',
    badgeClass: 'bg-purple-100 border-purple-400 text-purple-950',
    dotClass: 'bg-purple-600 border-purple-800',
    titleTextClass: 'text-purple-950'
  },
  verde: {
    label: 'Verde',
    rowClass: 'bg-emerald-50 hover:bg-emerald-100/80 border-l-4 border-l-emerald-500',
    badgeClass: 'bg-emerald-100 border-emerald-400 text-emerald-950',
    dotClass: 'bg-emerald-600 border-emerald-800',
    titleTextClass: 'text-emerald-950'
  }
};

export function getDiasRestantesParaRegra(paf: ProcessoAdministrativoFiscal): number | null {
  switch (paf.faseAtual) {
    case 'PRAZO_DEFESA':
      return calcularDiasRestantesYmd(paf.dataFimPrazoDefesa);
    case 'AGUARDANDO_INSTRUCAO':
      return calcularDiasRestantesYmd(paf.dataLimiteInstrucao);
    case 'AGUARDANDO_NOTIFICACAO_MULTA':
      return calcularDiasRestantesYmd(paf.prazoNotificacaoMultaLimite);
    case 'PRAZO_RECURSO_CFF':
      return calcularDiasRestantesYmd(paf.prazoRecursoCffLimite);
    case 'RECURSO_CFF_PROTOCOLADO':
      return calcularDiasRestantesYmd(paf.recursoCffPrazoRemessaLimite);
    case 'EM_COBRANCA_TESOURARIA':
      return calcularDiasRestantesYmd(paf.dataLimiteDividaAtiva);
    default:
      return null;
  }
}

export function evaluateSingleCondition(
  paf: ProcessoAdministrativoFiscal,
  cond: PafRegraCondicao
): boolean {
  const norm = (v?: string | number | boolean | null) =>
    String(v ?? '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();

  const expectedRaw = cond.valor;
  const expected = norm(expectedRaw);

  let actualStr = '';
  let actualNum: number | null = null;

  switch (cond.campo) {
    case 'ORIGEM_INSTAURACAO':
      actualStr = paf.origemInstauracao || (paf.novoAutoPendenteAcao ? 'FISCALIZACAO_ELETRONICA' : 'SINCRONIZACAO');
      break;
    case 'NATUREZA_INFRACAO':
      actualStr = paf.naturezaInfracao || '';
      break;
    case 'LOCALIDADE':
      actualStr = paf.isInterior ? 'INTERIOR' : 'CAPITAL';
      break;
    case 'REINCIDENCIA':
      actualStr = paf.reincidenciaVerificada ? 'REINCIDENTE' : 'PRIMARIO';
      break;
    case 'GRAU_MULTA':
      actualNum = Number(paf.grauMulta ?? 1);
      actualStr = String(actualNum);
      break;
    case 'FASE_ATUAL':
      actualStr = paf.faseAtual || '';
      break;
    case 'CLASSIFICACAO_DEFESA':
      actualStr = paf.classificacaoDefesa || '';
      break;
    case 'DEFESA_RECEBIDA_PORTAL':
      actualStr = paf.defesaPendenteAcao ? 'SIM' : 'NAO';
      break;
    case 'DIAS_PRAZO_RESTANTE': {
      actualNum = getDiasRestantesParaRegra(paf);
      if (actualNum === null) return false;
      actualStr = String(actualNum);
      break;
    }
    default:
      return false;
  }

  const actualNorm = norm(actualStr);

  if (
    cond.operador === 'MENOR_IGUAL' ||
    cond.operador === 'MENOR' ||
    cond.operador === 'MAIOR_IGUAL'
  ) {
    const numA = actualNum !== null ? actualNum : Number(actualStr);
    const numE = Number(expectedRaw);
    if (Number.isNaN(numA) || Number.isNaN(numE)) return false;
    if (cond.operador === 'MENOR_IGUAL') return numA <= numE;
    if (cond.operador === 'MENOR') return numA < numE;
    return numA >= numE;
  }

  if (cond.operador === 'IGUAL') return actualNorm === expected;
  if (cond.operador === 'DIFERENTE') return actualNorm !== expected;
  if (cond.operador === 'CONTEM') return actualNorm.includes(expected);

  return false;
}

export function doesRuleMatchPaf(
  paf: ProcessoAdministrativoFiscal,
  regra: PafRegraVisual
): boolean {
  if (!regra.ativo) return false;
  if (!regra.condicoes || regra.condicoes.length === 0) return false;
  if (regra.operadorLogico === 'OU') {
    return regra.condicoes.some(c => evaluateSingleCondition(paf, c));
  }
  return regra.condicoes.every(c => evaluateSingleCondition(paf, c));
}

export interface PafRuleEvaluationResult {
  matchedRules: PafRegraVisual[];
  notifyBlueMenu: boolean;
  highlightBlueRow: boolean;
  rowColor: PafRegraCorDestaque | null;
  alerts: string[];
  setorTag?: string;
}

export function evaluatePafVisualRules(
  paf: ProcessoAdministrativoFiscal,
  regrasInput?: PafRegraVisual[]
): PafRuleEvaluationResult {
  const regras = (regrasInput !== undefined ? regrasInput : DEFAULT_PAF_REGRAS_VISUAIS)
    .slice()
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

  const matchedRules: PafRegraVisual[] = [];
  let hasBlueMenuAction = false;
  let hasBlueRowAction = false;
  let rowColor: PafRegraCorDestaque | null = null;
  const alerts: string[] = [];
  let setorTag: string | undefined;

  regras.forEach(regra => {
    if (!doesRuleMatchPaf(paf, regra)) return;
    matchedRules.push(regra);

    regra.acoes.forEach((acao: PafRegraAcao) => {
      if (acao.tipo === 'NOTIFICAR_MENU_AZUL') {
        hasBlueMenuAction = true;
      } else if (acao.tipo === 'DESTACAR_LINHA_AZUL') {
        hasBlueRowAction = true;
        if (!rowColor && paf.novoAutoPendenteAcao) {
          rowColor = 'azul';
        }
      } else if (acao.tipo === 'DESTACAR_LINHA_COR') {
        const c = (acao.valor || 'azul') as PafRegraCorDestaque;
        if (PAF_ROW_COLOR_STYLES[c] && !rowColor) {
          rowColor = c;
        }
      } else if (acao.tipo === 'EXIBIR_ALERTA_NO_PAF' && acao.valor?.trim()) {
        if (!alerts.includes(acao.valor.trim())) {
          alerts.push(acao.valor.trim());
        }
      } else if (acao.tipo === 'ENCAMINHAR_SETOR' && acao.valor?.trim() && !setorTag) {
        setorTag = acao.valor.trim();
      }
    });
  });

  // A notificação azul de "novo PAF" permanece ativa enquanto novoAutoPendenteAcao estiver marcado como pendente
  // e houver regra ativa habilitando o alerta azul (ou origem de fiscalização eletrônica com regra padrão).
  const notifyBlueMenu = Boolean(paf.novoAutoPendenteAcao) && hasBlueMenuAction;
  const highlightBlueRow = Boolean(paf.novoAutoPendenteAcao) && (hasBlueRowAction || hasBlueMenuAction);

  return {
    matchedRules,
    notifyBlueMenu,
    highlightBlueRow,
    rowColor: highlightBlueRow && !paf.defesaPendenteAcao ? 'azul' : rowColor,
    alerts,
    setorTag
  };
}

/**
 * Aplica ações de instauração do Motor de Regras Visual no momento em que o PAF é criado.
 */
export function applyCreationRulesToPaf(
  paf: ProcessoAdministrativoFiscal,
  regrasInput?: PafRegraVisual[]
): ProcessoAdministrativoFiscal {
  const regras = (regrasInput !== undefined ? regrasInput : DEFAULT_PAF_REGRAS_VISUAIS)
    .slice()
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0));

  const appliedNames: string[] = [...(paf.regrasAplicadas || [])];
  const alertaParts: string[] = [];

  regras.forEach(regra => {
    if (!doesRuleMatchPaf(paf, regra)) return;
    if (!appliedNames.includes(regra.nome)) {
      appliedNames.push(regra.nome);
    }

    regra.acoes.forEach(acao => {
      if (acao.tipo === 'NOTIFICAR_MENU_AZUL' || acao.tipo === 'DESTACAR_LINHA_AZUL') {
        paf.novoAutoPendenteAcao = true;
        if (!paf.novoAutoCriadoEm) {
          paf.novoAutoCriadoEm = new Date().toLocaleString('pt-BR');
        }
      } else if (acao.tipo === 'DEFINIR_PRAZO_DEFESA') {
        const dias = Math.max(1, parseInt(acao.valor, 10) || 5);
        const baseYmd = parseAnyDateToYmd(paf.dataInfracao);
        const inicio = proximoDiaUtilYmd(addDaysYmd(baseYmd, 1));
        const fim = proximoDiaUtilYmd(addDaysYmd(inicio, Math.max(0, dias - 1)));
        paf.dataInicioPrazoDefesa = inicio;
        paf.dataFimPrazoDefesa = fim;
      } else if (acao.tipo === 'DEFINIR_PRAZO_INSTRUCAO') {
        const dias = Math.max(1, parseInt(acao.valor, 10) || paf.prazoInstrucaoDias || 15);
        paf.prazoInstrucaoDias = dias;
        paf.dataLimiteInstrucao = proximoDiaUtilYmd(addDaysYmd(paf.dataFimPrazoDefesa, dias));
      } else if (acao.tipo === 'APLICAR_VALOR_MULTA') {
        const val = Number(String(acao.valor).replace(',', '.'));
        if (!Number.isNaN(val) && val > 0) {
          paf.valorMulta = val;
        }
      } else if (acao.tipo === 'ENCAMINHAR_SETOR' && acao.valor?.trim()) {
        paf.setorAtribuidoRegra = acao.valor.trim();
      } else if (acao.tipo === 'EXIBIR_ALERTA_NO_PAF' && acao.valor?.trim()) {
        alertaParts.push(acao.valor.trim());
      }
    });
  });

  if (appliedNames.length > 0) {
    paf.regrasAplicadas = appliedNames;
  }
  if (alertaParts.length > 0) {
    paf.alertaRegraTexto = alertaParts.join(' • ');
  }

  return paf;
}

export function buildPafRuleReadableSummary(regra: PafRegraVisual): string {
  const condTexts = (regra.condicoes || []).map(c => {
    const campo = CAMPO_CONDICAO_LABELS[c.campo] || c.campo;
    const op = OPERADOR_CONDICAO_LABELS[c.operador] || c.operador;
    return `${campo} ${op} "${c.valor}"`;
  });
  const actTexts = (regra.acoes || []).map(a => {
    const label = TIPO_ACAO_LABELS[a.tipo] || a.tipo;
    if (a.tipo === 'NOTIFICAR_MENU_AZUL' || a.tipo === 'DESTACAR_LINHA_AZUL') return label;
    return `${label}: ${a.valor}`;
  });
  const joiner = regra.operadorLogico === 'OU' ? ' OU ' : ' E ';
  return `SE (${condTexts.join(joiner) || 'sem condições'}) → ENTÃO (${actTexts.join(' + ') || 'sem ações'})`;
}

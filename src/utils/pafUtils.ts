import {
  Empresa,
  FasePAF,
  LancamentoFinanceiro,
  MovimentacaoPAF,
  PecaProcessualPAF,
  ProcessoAdministrativoFiscal,
  TermoFiscalizacao,
  ClassificacaoDefesaPAF
} from '../types';
import { CouncilConfig } from '../services/storageService';

export const NATUREZAS_INFRACAO_POP = [
  '1 - Sem Responsável Técnico (Sem RT)',
  '2 - Sem Inscrição / Estabelecimento Ilegal',
  '3 - Ausência de Responsável Técnico (Ausente)',
  '4 - Sem Carga Horária Exigida (CHI)',
  '5 - Sem Farmacêutico Substituto',
  '6 - Atividades Privativas / Interdição Ética'
];

export interface FasePafMeta {
  label: string;
  shortLabel: string;
  setorResponsavel: string;
  badgeClass: string;
  stepOrder: number;
}

export const FASES_PAF_META: Record<FasePAF, FasePafMeta> = {
  PRAZO_DEFESA: {
    label: 'Aguardando Prazo de Defesa (5 dias)',
    shortLabel: 'Prazo Defesa (5d)',
    setorResponsavel: 'Fiscalização / Protocolo',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300',
    stepOrder: 1
  },
  AGUARDANDO_INSTRUCAO: {
    label: 'Aguardando Instrução Digital (Fiscalização)',
    shortLabel: 'Instrução PAF',
    setorResponsavel: 'Setor de Fiscalização',
    badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
    stepOrder: 2
  },
  AGUARDANDO_AD_REFERENDUM: {
    label: 'À Diretoria — Homologação "Ad Referendum"',
    shortLabel: 'Ad Referendum',
    setorResponsavel: 'Diretoria / Secretaria',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-300',
    stepOrder: 3
  },
  AGUARDANDO_PARECER_JURIDICO: {
    label: 'Ao Setor Jurídico — Emissão de Parecer',
    shortLabel: 'Parecer Jurídico',
    setorResponsavel: 'Setor Jurídico',
    badgeClass: 'bg-purple-100 text-purple-800 border-purple-300',
    stepOrder: 3
  },
  AGUARDANDO_RELATOR_DIRETORIA: {
    label: 'À Diretoria — Diligências & Conselheiro Relator',
    shortLabel: 'Designar Relator',
    setorResponsavel: 'Diretoria / Secretaria',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-300',
    stepOrder: 4
  },
  AGUARDANDO_PLENARIA: {
    label: 'Em Pauta para Julgamento / Ciência em Plenária',
    shortLabel: 'Plenária',
    setorResponsavel: 'Secretaria / Plenária',
    badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
    stepOrder: 5
  },
  AGUARDANDO_NOTIFICACAO_MULTA: {
    label: 'Indeferido — Emitir Auto/Notificação de Multa (15 dias)',
    shortLabel: 'Emitir Multa (15d)',
    setorResponsavel: 'Setor de Fiscalização',
    badgeClass: 'bg-orange-100 text-orange-800 border-orange-300',
    stepOrder: 6
  },
  AGUARDANDO_AR_NOTIFICACAO: {
    label: 'Notificação Enviada — Aguardando Juntada de AR',
    shortLabel: 'Aguardando AR',
    setorResponsavel: 'Fiscalização / Secretaria',
    badgeClass: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    stepOrder: 7
  },
  PRAZO_RECURSO_CFF: {
    label: 'AR Juntado — Prazo de 15 dias p/ Recurso ao CFF',
    shortLabel: 'Prazo CFF (15d)',
    setorResponsavel: 'Fiscalização / Autuado',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-400',
    stepOrder: 8
  },
  RECURSO_CFF_PROTOCOLADO: {
    label: 'Recurso ao CFF — Tempestividade & Remessa (30 dias)',
    shortLabel: 'Recurso CFF',
    setorResponsavel: 'Fiscalização / CFF',
    badgeClass: 'bg-cyan-100 text-cyan-800 border-cyan-300',
    stepOrder: 8
  },
  EM_COBRANCA_TESOURARIA: {
    label: 'Tesouraria — Boleto de Multa Emitido',
    shortLabel: 'Boleto / Tesouraria',
    setorResponsavel: 'Tesouraria / Financeiro',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    stepOrder: 9
  },
  DIVIDA_ATIVA_JURIDICO: {
    label: 'Setor Jurídico — Inscrição em Dívida Ativa / Execução',
    shortLabel: 'Dívida Ativa',
    setorResponsavel: 'Setor Jurídico',
    badgeClass: 'bg-red-100 text-red-900 border-red-400',
    stepOrder: 10
  },
  ARQUIVADO_DEFERIDO: {
    label: 'Arquivado — Defesa/Recurso Deferido',
    shortLabel: 'Arquivado (Deferido)',
    setorResponsavel: 'Arquivo Digital',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    stepOrder: 11
  },
  ARQUIVADO_PAGO: {
    label: 'Arquivado — Multa Quitada Integralmente',
    shortLabel: 'Arquivado (Pago)',
    setorResponsavel: 'Arquivo Digital',
    badgeClass: 'bg-teal-100 text-teal-800 border-teal-300',
    stepOrder: 11
  }
};

export function normText(val?: string): string {
  return (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

export function parseAnyDateToYmd(raw?: string): string {
  if (!raw) return toYmd(new Date());
  const trimmed = raw.trim();
  const brMatch = trimmed.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  if (brMatch) {
    return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;
  }
  const isoMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  return toYmd(new Date());
}

export function ymdToBr(ymd?: string): string {
  if (!ymd) return '';
  const m = ymd.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return ymd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

export function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ymdToDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function addDaysYmd(ymd: string, days: number): string {
  const dt = ymdToDate(ymd);
  dt.setDate(dt.getDate() + days);
  return toYmd(dt);
}

/**
 * Avança uma data para o próximo dia útil (segunda a sexta),
 * conforme regra de expediente do CRF descrita na seção 7 do POP 002.
 */
export function proximoDiaUtilYmd(ymd: string): string {
  const dt = ymdToDate(ymd);
  while (dt.getDay() === 0 || dt.getDay() === 6) {
    dt.setDate(dt.getDate() + 1);
  }
  return toYmd(dt);
}

/**
 * Calcula início e vencimento do prazo de 5 dias contínuos de defesa (Seção 7, p. 5 do POP):
 * - Exclui-se o dia do início (data da lavratura/ciência) e inicia-se no próximo dia de expediente do CRF;
 * - Conta-se dias contínuos (corridos);
 * - Caso o vencimento caia em sábado ou domingo, prorroga-se para o próximo dia útil.
 */
export function calcularPrazoDefesaPOP(dataInfracaoYmd: string, diasDefesa: number = 5): {
  dataInicioYmd: string;
  dataFimYmd: string;
} {
  const diaSeguinte = addDaysYmd(dataInfracaoYmd, 1);
  const inicioExpediente = proximoDiaUtilYmd(diaSeguinte);
  // Se dia 1 é o início da contagem (excluindo o dia da infração), somam-se (diasDefesa - 1) dias corridos
  // ou diasDefesa a partir da data do auto dependendo da contagem inclusiva/exclusiva:
  // Excluindo o dia do auto e incluindo o dia do vencimento = dataInfracao + 5 dias (ajustado a dia útil)
  const brutoFim = addDaysYmd(inicioExpediente, Math.max(1, diasDefesa) - 1);
  const dataFimYmd = proximoDiaUtilYmd(brutoFim);
  return {
    dataInicioYmd: inicioExpediente,
    dataFimYmd
  };
}

export function isEmpresaInterior(cidade?: string, councilConfig?: Partial<CouncilConfig>): boolean {
  const c = normText(cidade);
  if (!c) return false;
  const sede = normText(councilConfig?.cidadeSede || 'MANAUS');
  return c !== sede;
}

export function calcularPrazoInstrucaoPOP(
  dataFimPrazoDefesaYmd: string,
  isInterior: boolean,
  diasCapital: number = 15,
  diasInterior: number = 30
): {
  dias: number;
  dataLimiteYmd: string;
} {
  const dias = isInterior ? diasInterior : diasCapital;
  const dataLimiteYmd = proximoDiaUtilYmd(addDaysYmd(dataFimPrazoDefesaYmd, dias));
  return { dias, dataLimiteYmd };
}

export function calcularDiasRestantesYmd(targetYmd?: string): number | null {
  if (!targetYmd) return null;
  const clean = parseAnyDateToYmd(targetYmd);
  const hojeYmd = toYmd(new Date());
  const diffMs = ymdToDate(clean).getTime() - ymdToDate(hojeYmd).getTime();
  return Math.round(diffMs / 86400000);
}

export function classificarDefesaPorData(
  dataProtocoloYmd: string,
  dataFimPrazoDefesaYmd: string
): ClassificacaoDefesaPAF {
  const prot = parseAnyDateToYmd(dataProtocoloYmd);
  const fim = parseAnyDateToYmd(dataFimPrazoDefesaYmd);
  return prot <= fim ? 'TEMPESTIVA' : 'INTEMPESTIVA';
}

export function extrairNaturezaEMotivosTermo(termo: TermoFiscalizacao): {
  naturezaPrincipal: string;
  motivos: string[];
} {
  const motivos: string[] = [];
  let naturezaPrincipal = '';

  if (termo.autuacaoSemRt) {
    motivos.push('Não comprova que as atividades são exercidas por farmacêutico com RT anotada no CRF (Sem RT)');
    if (!naturezaPrincipal) naturezaPrincipal = '1 - Sem Responsável Técnico (Sem RT)';
  }
  if (termo.autuacaoIlegal) {
    motivos.push('Não comprova que as atividades são exercidas por farmacêutico com RT anotada e com empresa registrada no CRF (Ilegal / Sem Inscrição)');
    if (!naturezaPrincipal) naturezaPrincipal = '2 - Sem Inscrição / Estabelecimento Ilegal';
  }
  if (termo.autuacaoAusente) {
    motivos.push('Não comprova que as atividades são exercidas por farmacêutico com RT anotada no CRF para o horário declarado (Ausência de RT)');
    if (!naturezaPrincipal) naturezaPrincipal = '3 - Ausência de Responsável Técnico (Ausente)';
  }
  if (termo.autuacaoChi) {
    motivos.push('Não comprova que as atividades são exercidas por farmacêutico com RT anotada no CRF para todo o horário de funcionamento (CHI)');
    if (!naturezaPrincipal) naturezaPrincipal = '4 - Sem Carga Horária Exigida (CHI)';
  }
  if (termo.autuacaoSemSubstituto) {
    motivos.push('Não comprova que as atividades são exercidas por farmacêutico substituto anotado no CRF (Sem Substituto)');
    if (!naturezaPrincipal) naturezaPrincipal = '5 - Sem Farmacêutico Substituto';
  }
  if (termo.autuacaoPrivativas) {
    motivos.push('Não comprova que as atividades privativas são exercidas por farmacêutico com RT anotada no CRF');
    if (!naturezaPrincipal) naturezaPrincipal = '6 - Atividades Privativas / Interdição Ética';
  }
  if (termo.autuacaoOutrasObservacoes?.trim()) {
    motivos.push(termo.autuacaoOutrasObservacoes.trim());
  }
  if (Array.isArray(termo.infracoesIdentificadas)) {
    termo.infracoesIdentificadas.forEach(inf => {
      if (inf && !motivos.includes(inf)) motivos.push(inf);
    });
  }
  if (!naturezaPrincipal) {
    naturezaPrincipal = '3 - Ausência de Responsável Técnico (Ausente)';
  }
  if (motivos.length === 0) {
    motivos.push('Infração ao Art. 24 da Lei Federal nº 3.820/60 apurada em Termo de Inspeção');
  }

  return { naturezaPrincipal, motivos };
}

export interface AnaliseReincidenciaResultado {
  reincidenciaVerificada: boolean;
  quantidadeMultas5Anos: number;
  grauMulta: number; // 1, 2 ou 3
  valorMultaSugerido: number;
  pafsAnteriores5Anos: {
    numeroProcessoFisc: string;
    numeroAutoInfracao: string;
    dataInfracao: string;
    naturezaInfracao: string;
    valorMulta: number;
    situacao: string;
  }[];
  lancamentosMultaEmpresa: LancamentoFinanceiro[];
}

/**
 * Implementa a verificação automática de Reincidência em 5 anos conforme Res. CFF 566/2014 e Seção 7.5 / 8.1 do POP 002:
 * Verifica PAFs findados/indeferidos e lançamentos de "Auto de Multa" nos últimos 5 anos.
 */
export function analisarReincidencia5Anos(
  empresaId: string,
  empresaCnpj: string,
  dataReferenciaBr: string,
  pafAtualId: string | undefined,
  todosPafs: ProcessoAdministrativoFiscal[],
  todosLancamentos: LancamentoFinanceiro[],
  councilConfig: Partial<CouncilConfig>
): AnaliseReincidenciaResultado {
  const refYmd = parseAnyDateToYmd(dataReferenciaBr);
  const refDate = ymdToDate(refYmd);
  const cincoAnosAtras = new Date(refDate);
  cincoAnosAtras.setFullYear(cincoAnosAtras.getFullYear() - 5);
  const minYmd = toYmd(cincoAnosAtras);

  const cnpjDigits = (empresaCnpj || '').replace(/\D/g, '');

  const matchEmpresa = (id?: string, doc?: string) => {
    if (empresaId && id === empresaId) return true;
    const d = (doc || '').replace(/\D/g, '');
    return Boolean(cnpjDigits && d && cnpjDigits === d);
  };

  // 1. PAFs anteriores com decisão indeferida / multa aplicada / quitados nos últimos 5 anos
  const pafsAnteriores5Anos = todosPafs
    .filter(p => {
      if (pafAtualId && p.id === pafAtualId) return false;
      if (!matchEmpresa(p.empresaId, p.empresaCnpj)) return false;
      const pYmd = parseAnyDateToYmd(p.dataInfracao);
      if (pYmd < minYmd || pYmd > refYmd) return false;
      return (
        p.resultadoJulgamento === 'INDEFERIDO' ||
        Boolean(p.numeroAutoMulta) ||
        p.faseAtual === 'ARQUIVADO_PAGO' ||
        p.faseAtual === 'EM_COBRANCA_TESOURARIA' ||
        p.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
      );
    })
    .map(p => ({
      numeroProcessoFisc: p.numeroProcessoFisc,
      numeroAutoInfracao: p.numeroAutoInfracao,
      dataInfracao: p.dataInfracao,
      naturezaInfracao: p.naturezaInfracao,
      valorMulta: Number(p.valorMulta || 0),
      situacao: p.statusGeral
    }));

  // 2. Lançamentos financeiros de "Auto de Multa" da empresa nos últimos 5 anos que não estejam cancelados
  const lancamentosMultaEmpresa = todosLancamentos.filter(l => {
    if (!matchEmpresa(l.targetId, l.targetDoc)) return false;
    if (l.tipo !== 'Auto de Multa' && !normText(l.descricao).includes('MULTA')) return false;
    if (l.status === 'Cancelado') return false;
    const lYmd = parseAnyDateToYmd(l.dataEmissao);
    return lYmd >= minYmd && lYmd <= refYmd;
  });

  // Evita contar em duplicidade um lançamento já vinculado a um PAF listado
  const pafLancIds = new Set(
    todosPafs
      .filter(p => pafAtualId !== p.id && matchEmpresa(p.empresaId, p.empresaCnpj) && p.lancamentoFinanceiroId)
      .map(p => p.lancamentoFinanceiroId!)
  );
  const lancsAvulsos = lancamentosMultaEmpresa.filter(l => !pafLancIds.has(l.id));

  const quantidadeMultas5Anos = pafsAnteriores5Anos.length + lancsAvulsos.length;
  const reincidenciaVerificada = quantidadeMultas5Anos > 0;
  const grauMulta = quantidadeMultas5Anos === 0 ? 1 : quantidadeMultas5Anos === 1 ? 2 : 3;

  const v1 = Number(councilConfig.pafValorMulta1 ?? 880.0);
  const v2 = Number(councilConfig.pafValorMulta2 ?? 1760.0);
  const v3 = Number(councilConfig.pafValorMulta3 ?? 2640.0);
  const valorMultaSugerido = grauMulta === 1 ? v1 : grauMulta === 2 ? v2 : v3;

  return {
    reincidenciaVerificada,
    quantidadeMultas5Anos,
    grauMulta,
    valorMultaSugerido,
    pafsAnteriores5Anos,
    lancamentosMultaEmpresa
  };
}

export function gerarHashDigitalPAF(seed: string): string {
  let hash = 2166136261;
  const text = `${seed}-${Date.now()}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const hex = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
  return `PAF-${hex}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

export function adicionarPecaPaginada(
  paf: ProcessoAdministrativoFiscal,
  params: {
    codigoAnexo?: string;
    titulo: string;
    conteudoResumo: string;
    conteudoCompletoHtml?: string;
    assinadoPor: string;
    setorResponsavel: string;
    anexosArquivos?: { nome: string; tamanho: number; tipo: string; url?: string }[];
  }
): PecaProcessualPAF {
  const pecas = Array.isArray(paf.pecasProcessuais) ? paf.pecasProcessuais : [];
  const nextFolha = pecas.length > 0 ? Math.max(...pecas.map(pc => pc.folhaNumero)) + 1 : 1;
  const novaPeca: PecaProcessualPAF = {
    id: `peca-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    folhaNumero: nextFolha,
    codigoAnexo: params.codigoAnexo,
    titulo: params.titulo,
    conteudoResumo: params.conteudoResumo,
    conteudoCompletoHtml: params.conteudoCompletoHtml,
    dataHora: new Date().toLocaleString('pt-BR'),
    assinadoPor: params.assinadoPor,
    setorResponsavel: params.setorResponsavel,
    hashDigital: gerarHashDigitalPAF(`${paf.numeroProcessoFisc}-fl-${nextFolha}`),
    anexosArquivos: params.anexosArquivos
  };
  paf.pecasProcessuais = [...pecas, novaPeca];
  return novaPeca;
}

export function registrarMovimentacaoPAF(
  paf: ProcessoAdministrativoFiscal,
  params: {
    setorOrigem: string;
    setorDestino: string;
    faseNova: FasePAF;
    situacao: string;
    descricao: string;
    usuario: string;
  }
): MovimentacaoPAF {
  const movs = Array.isArray(paf.movimentacoes) ? paf.movimentacoes : [];
  const nextSeq = movs.length > 0 ? Math.max(...movs.map(m => m.seq)) + 1 : 1;
  const mov: MovimentacaoPAF = {
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    seq: nextSeq,
    dataHora: new Date().toLocaleString('pt-BR'),
    setorOrigem: params.setorOrigem,
    setorDestino: params.setorDestino,
    faseAnterior: paf.faseAtual,
    faseNova: params.faseNova,
    situacao: params.situacao,
    descricao: params.descricao,
    usuario: params.usuario
  };
  paf.movimentacoes = [mov, ...movs];
  paf.faseAtual = params.faseNova;
  paf.updatedAt = new Date().toLocaleString('pt-BR');
  return mov;
}

export function getResumoEmpresaPAF(empresa?: Empresa, paf?: ProcessoAdministrativoFiscal): string {
  if (!empresa && !paf) return 'Não identificado';
  const rts = empresa?.responsaveisTecnicos || [];
  if (rts.length > 0) {
    return rts.map(rt => `${rt.profissionalNome} (${rt.profissionalInscricao}) - ${rt.cargo}`).join('; ');
  }
  if (paf?.rtNome) {
    return `${paf.rtNome}${paf.rtInscricao ? ` (${paf.rtInscricao})` : ''}`;
  }
  return 'Sem Responsável Técnico anotado no momento da autuação';
}

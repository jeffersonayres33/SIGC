import {
  AuthUser,
  Empresa,
  FasePAF,
  Funcionario,
  LancamentoFinanceiro,
  MandatoConselheiroDiretoria,
  MovimentacaoPAF,
  PafCompetenciaSetor,
  PafDevolutivaCienciaItem,
  PafDevolutivaTipo,
  PafDiligenciaRelator,
  PafDiligenciaSetorDestino,
  PafEtapaHistoricoStatus,
  PafEtapaId,
  PecaProcessualPAF,
  ProcessoAdministrativoFiscal,
  TermoFiscalizacao,
  ClassificacaoDefesaPAF,
  UserRole
} from '../types';
import { CouncilConfig } from '../services/storageService';
import { getAcessosConselheirosDiretoresGlobal, isMasterDeveloper } from './permissionUtils';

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
    label: 'À Diretoria — Designação Direta de Conselheiro Relator (Mod. C)',
    shortLabel: 'Designar Relator',
    setorResponsavel: 'Diretoria / Secretaria',
    badgeClass: 'bg-violet-100 text-violet-800 border-violet-300',
    stepOrder: 4
  },
  EM_DILIGENCIA_SETORIAL: {
    label: 'Em Diligência Digital Setorial',
    shortLabel: 'Diligência Setorial',
    setorResponsavel: 'Setor Demandado (Diligência)',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-300',
    stepOrder: 5
  },
  AGUARDANDO_PLENARIA: {
    label: 'Em Relatoria / Pauta de Julgamento ou Ciência em Plenária',
    shortLabel: 'Plenária / Relatoria',
    setorResponsavel: 'Conselheiro / Plenário',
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
    label: 'Recurso ao CFF — Tempestividade & Remessa (60 dias)',
    shortLabel: 'Recurso CFF (60d)',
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

export interface PassoMatrizPAF {
  passo: number;
  titulo: string;
  setor: string;
  modelo?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'CAPA';
  artigo?: string;
  descricao: string;
}

export const MATRIZ_15_PASSOS_PAF: PassoMatrizPAF[] = [
  { passo: 1, titulo: 'Lavratura do Auto & Capa PAF', setor: 'Fiscalização', modelo: 'CAPA', artigo: 'Art. 2º e 4º Res. 566/12', descricao: 'Autuação eletrônica em campo e instauração imediata do PAF NNN/ANO FISC.' },
  { passo: 2, titulo: 'Prazo de Defesa (5 dias)', setor: 'Autuado / Protocolo', artigo: 'Art. 6º Res. 566/12', descricao: 'Contagem contínua de 5 dias (início e vencimento prorrogados a dia útil).' },
  { passo: 3, titulo: 'Ficha de Instrução (Modelo B)', setor: 'Fiscalização', modelo: 'B', artigo: 'Art. 7º e 8º Res. 566/12', descricao: 'Verificação dos 7 quesitos, reincidência em 5 anos e bifurcação Art. 7º.' },
  { passo: 4, titulo: 'Bifurcação: Ad Referendum (Mod. A) ou Relatoria Direta (Mod. C)', setor: 'Diretoria / Plenário', modelo: 'A', artigo: 'Art. 7º §1º Res. 566/12', descricao: 'Rito 1 (sem defesa/intempestiva) → Ad Referendum + simples ciência do Plenário; Rito 2 (tempestiva) → Diretoria Modelo C direto ao Relator.' },
  { passo: 5, titulo: 'Despacho Diretoria / Designação Relator (Mod. C)', setor: 'Diretoria', modelo: 'C', artigo: 'Art. 9º Res. 566/12', descricao: 'Designação direta do Conselheiro Relator para "Meus Relatórios" (sem parecer prévio obrigatório do Jurídico).' },
  { passo: 6, titulo: 'Solicitação de Diligência Digital & Voto do Relator (Mod. D)', setor: 'Conselheiro / Setor Acionado', modelo: 'D', artigo: 'Art. 10 e 16 RI', descricao: 'Diligência interna opcional com retorno automático ao mesmo Relator, seguida do Voto Modelo D e aceite Art. 16 RI.' },
  { passo: 7, titulo: 'Julgamento em Plenária & Certidão (Mod. E)', setor: 'Plenário / Secretaria', modelo: 'E', artigo: 'Art. 11 a 13 Res. 566/12', descricao: 'Votação (unanimidade/maioria), simples ciência de Ad Referendum ou suspensão Art. 32 XXX.' },
  { passo: 8, titulo: 'Auto / Notificação de Multa PIX (15 dias)', setor: 'Fiscalização / Diretoria', artigo: 'Art. 13 e 14 Res. 566/12', descricao: 'Emissão do Auto de Multa com QR Code PIX e rastreamento digital; abertura de prazo de 15 dias.' },
  { passo: 9, titulo: 'Juntada de AR & Ciência', setor: 'Fiscalização / Secretaria', artigo: 'Art. 14 Res. 566/12', descricao: 'Registro do AR e abertura do prazo de 15 dias para recurso ao CFF ou pagamento.' },
  { passo: 10, titulo: 'Prazo Recursal CFF / Confissão (15 dias)', setor: 'Autuado / Protocolo', artigo: 'Art. 14 e 15 Res. 566/12', descricao: 'Aguardando recurso ao CFF com porte de remessa ou Termo de Confissão de Dívida.' },
  { passo: 11, titulo: 'Triagem de Recurso (Modelo F)', setor: 'Fiscalização / Secretaria', modelo: 'F', artigo: 'Art. 14 §1º–§3º Res. 566/12', descricao: 'Classificação nas Situações 1 (com preparo), 2 (sem preparo) ou 3 (intempestivo).' },
  { passo: 12, titulo: 'Remessa ao CFF (até 60 dias)', setor: 'Fiscalização / CFF', modelo: 'F', artigo: 'PAF 2019 Passo 12', descricao: 'Envio dos autos digitalizados ao Conselho Federal de Farmácia (Situação 1).' },
  { passo: 13, titulo: 'Despacho à Tesouraria & Boleto (Mod. G)', setor: 'Fiscalização / Tesouraria', modelo: 'G', artigo: 'Art. 15 Res. 566/12', descricao: 'Emissão de guia/boleto de cobrança administrativa da multa.' },
  { passo: 14, titulo: 'Controle de Quitação ou Inadimplência', setor: 'Tesouraria', modelo: 'G', artigo: 'Art. 15 e 17 Res. 566/12', descricao: 'Baixa por pagamento integral (arquivamento) ou certificação de não pagamento.' },
  { passo: 15, titulo: 'Dívida Ativa / CDA (120d) & Arquivamento', setor: 'Jurídico / Arquivo', modelo: 'G', artigo: 'Lei 6.830/80 • LEF', descricao: 'Inscrição em Dívida Ativa (CDA), alerta de 120 dias para execução fiscal ou arquivamento definitivo.' }
];

export function resolvePassoAtualPAF(paf: ProcessoAdministrativoFiscal): number {
  if (paf.passoAtual && paf.passoAtual >= 1 && paf.passoAtual <= 15) {
    return paf.passoAtual;
  }
  switch (paf.faseAtual) {
    case 'PRAZO_DEFESA': return 2;
    case 'AGUARDANDO_INSTRUCAO': return 3;
    case 'AGUARDANDO_AD_REFERENDUM': return 4;
    case 'AGUARDANDO_PARECER_JURIDICO': return 4;
    case 'AGUARDANDO_RELATOR_DIRETORIA': return 5;
    case 'EM_DILIGENCIA_SETORIAL': return 6;
    case 'AGUARDANDO_PLENARIA': return paf.modeloD?.votoConclusao || paf.votoRelatorTexto ? 7 : 6;
    case 'AGUARDANDO_NOTIFICACAO_MULTA': return 8;
    case 'AGUARDANDO_AR_NOTIFICACAO': return 9;
    case 'PRAZO_RECURSO_CFF': return paf.modeloF ? 11 : 10;
    case 'RECURSO_CFF_PROTOCOLADO': return paf.recursoCffDataRemessa ? 12 : 11;
    case 'EM_COBRANCA_TESOURARIA': return paf.boletoDataEmissao ? 14 : 13;
    case 'DIVIDA_ATIVA_JURIDICO':
    case 'ARQUIVADO_DEFERIDO':
    case 'ARQUIVADO_PAGO':
      return 15;
    default:
      return 1;
  }
}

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
    etapaId?: PafEtapaId;
    tipoMovimento?: 'AVANCO' | 'EDICAO' | 'DEVOLUCAO_ALTERACAO' | 'DILIGENCIA' | 'CIENCIA';
    etapaDevolvidaAlvo?: PafEtapaId;
    motivoDevolucao?: string;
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
    usuario: params.usuario,
    etapaId: params.etapaId,
    tipoMovimento: params.tipoMovimento,
    etapaDevolvidaAlvo: params.etapaDevolvidaAlvo,
    motivoDevolucao: params.motivoDevolucao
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

// ==============================================================================
// CONTROLE DE COMPETÊNCIA POR SETOR, CONCLUSÃO DE ETAPAS, EDIÇÃO E DEVOLUÇÃO
// ==============================================================================

export const PAF_COMPETENCIA_LABELS: Record<PafCompetenciaSetor, string> = {
  FISCALIZACAO: 'Fiscalização (DEFIS)',
  DIRETORIA: 'Diretoria Executiva',
  JURIDICO: 'Setor Jurídico / Procuradoria',
  CONSELHEIRO: 'Conselheiro Relator',
  SECRETARIA_PLENARIO: 'Secretaria / Plenário',
  TESOURARIA: 'Tesouraria / Financeiro',
  CADASTRO: 'Cadastro / Registro'
};

export interface PafEtapaMeta {
  id: PafEtapaId;
  ordem: number;
  titulo: string;
  modelo?: string;
  competencias: PafCompetenciaSetor[];
  setorResponsavelLabel: string;
  fasePrincipal: FasePAF;
  etapasPosterioresOutroSetor: PafEtapaId[];
}

export const PAF_ETAPAS_META: PafEtapaMeta[] = [
  {
    id: 'ETAPA_DEFESA',
    ordem: 1,
    titulo: '1. Protocolo de Defesa / Decurso de Prazo (5 dias)',
    modelo: 'ANEXO I',
    competencias: ['FISCALIZACAO', 'SECRETARIA_PLENARIO'],
    setorResponsavelLabel: 'Fiscalização / Protocolo',
    fasePrincipal: 'PRAZO_DEFESA',
    etapasPosterioresOutroSetor: [
      'ETAPA_AD_REFERENDUM',
      'ETAPA_PARECER_JURIDICO',
      'ETAPA_DIRETORIA_RELATOR',
      'ETAPA_VOTO_RELATOR',
      'ETAPA_PLENARIA',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_INSTRUCAO',
    ordem: 2,
    titulo: '2. Instrução Digital do Processo (7 Quesitos & Reincidência)',
    modelo: 'MODELO B',
    competencias: ['FISCALIZACAO'],
    setorResponsavelLabel: 'Departamento de Fiscalização (DEFIS)',
    fasePrincipal: 'AGUARDANDO_INSTRUCAO',
    etapasPosterioresOutroSetor: [
      'ETAPA_AD_REFERENDUM',
      'ETAPA_PARECER_JURIDICO',
      'ETAPA_DIRETORIA_RELATOR',
      'ETAPA_VOTO_RELATOR',
      'ETAPA_PLENARIA',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_AD_REFERENDUM',
    ordem: 3,
    titulo: '3A. Homologação "Ad Referendum" (Sem Defesa / Intempestiva)',
    modelo: 'MODELO A',
    competencias: ['DIRETORIA'],
    setorResponsavelLabel: 'Diretoria Executiva',
    fasePrincipal: 'AGUARDANDO_AD_REFERENDUM',
    etapasPosterioresOutroSetor: [
      'ETAPA_PLENARIA',
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_RESULTADO_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_PARECER_JURIDICO',
    ordem: 3,
    titulo: '3B. Parecer Jurídico (Opcional / Fluxo Legado)',
    modelo: 'ANEXO IV',
    competencias: ['JURIDICO'],
    setorResponsavelLabel: 'Setor Jurídico / Procuradoria',
    fasePrincipal: 'AGUARDANDO_PARECER_JURIDICO',
    etapasPosterioresOutroSetor: [
      'ETAPA_DIRETORIA_RELATOR',
      'ETAPA_VOTO_RELATOR',
      'ETAPA_PLENARIA',
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_DIRETORIA_RELATOR',
    ordem: 4,
    titulo: '4. Despacho da Diretoria & Designação Direta de Relator',
    modelo: 'MODELO C',
    competencias: ['DIRETORIA'],
    setorResponsavelLabel: 'Diretoria Executiva',
    fasePrincipal: 'AGUARDANDO_RELATOR_DIRETORIA',
    etapasPosterioresOutroSetor: [
      'ETAPA_DILIGENCIA_SETORIAL',
      'ETAPA_VOTO_RELATOR',
      'ETAPA_PLENARIA',
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_DILIGENCIA_SETORIAL',
    ordem: 5,
    titulo: '4B. Solicitação de Diligência Digital',
    modelo: 'DILIGÊNCIA',
    competencias: ['FISCALIZACAO', 'JURIDICO', 'TESOURARIA', 'CADASTRO', 'SECRETARIA_PLENARIO'],
    setorResponsavelLabel: 'Setor Acionado em Diligência',
    fasePrincipal: 'EM_DILIGENCIA_SETORIAL',
    etapasPosterioresOutroSetor: [
      'ETAPA_PLENARIA',
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_VOTO_RELATOR',
    ordem: 5,
    titulo: '5A. Relatoria e Folha de Voto do Conselheiro Relator',
    modelo: 'MODELO D',
    competencias: ['CONSELHEIRO'],
    setorResponsavelLabel: 'Conselheiro Relator',
    fasePrincipal: 'AGUARDANDO_PLENARIA',
    etapasPosterioresOutroSetor: [
      'ETAPA_PLENARIA',
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_PLENARIA',
    ordem: 6,
    titulo: '5B. Julgamento em Sessão Plenária & Certidão de Ata',
    modelo: 'MODELO E',
    competencias: ['SECRETARIA_PLENARIO'],
    setorResponsavelLabel: 'Secretaria / Plenário',
    fasePrincipal: 'AGUARDANDO_PLENARIA',
    etapasPosterioresOutroSetor: [
      'ETAPA_NOTIFICACAO_MULTA',
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_NOTIFICACAO_MULTA',
    ordem: 7,
    titulo: '6. Emissão do Auto de Multa & Notificação Oficial (15 dias)',
    modelo: 'NOTIF. MULTA',
    competencias: ['FISCALIZACAO'],
    setorResponsavelLabel: 'Departamento de Fiscalização (DEFIS)',
    fasePrincipal: 'AGUARDANDO_NOTIFICACAO_MULTA',
    etapasPosterioresOutroSetor: [
      'ETAPA_JUNTADA_AR',
      'ETAPA_POS_AR_CFF',
      'ETAPA_RESULTADO_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_JUNTADA_AR',
    ordem: 8,
    titulo: '7. Juntada de AR / Comprovante de Ciência (Abre Prazo CFF 15d)',
    modelo: 'AR / CIÊNCIA',
    competencias: ['FISCALIZACAO', 'SECRETARIA_PLENARIO'],
    setorResponsavelLabel: 'Secretaria / Fiscalização',
    fasePrincipal: 'AGUARDANDO_AR_NOTIFICACAO',
    etapasPosterioresOutroSetor: [
      'ETAPA_POS_AR_CFF',
      'ETAPA_RESULTADO_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_POS_AR_CFF',
    ordem: 9,
    titulo: '8. Triagem Pós-AR (Recurso CFF, Confissão de Dívida ou Sem Recurso)',
    modelo: 'MODELO F / G',
    competencias: ['FISCALIZACAO', 'JURIDICO'],
    setorResponsavelLabel: 'Fiscalização / Jurídico',
    fasePrincipal: 'PRAZO_RECURSO_CFF',
    etapasPosterioresOutroSetor: [
      'ETAPA_RESULTADO_CFF',
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_RESULTADO_CFF',
    ordem: 10,
    titulo: '9. Remessa & Decisão Final do Recurso ao CFF (60 dias)',
    modelo: 'MODELO F',
    competencias: ['FISCALIZACAO', 'SECRETARIA_PLENARIO'],
    setorResponsavelLabel: 'Fiscalização / CFF',
    fasePrincipal: 'RECURSO_CFF_PROTOCOLADO',
    etapasPosterioresOutroSetor: [
      'ETAPA_TESOURARIA',
      'ETAPA_DIVIDA_ATIVA'
    ]
  },
  {
    id: 'ETAPA_TESOURARIA',
    ordem: 11,
    titulo: '10. Cobrança na Tesouraria, Boleto & Quitação / Inadimplência',
    modelo: 'MODELO G',
    competencias: ['TESOURARIA'],
    setorResponsavelLabel: 'Tesouraria / Financeiro',
    fasePrincipal: 'EM_COBRANCA_TESOURARIA',
    etapasPosterioresOutroSetor: ['ETAPA_DIVIDA_ATIVA']
  },
  {
    id: 'ETAPA_DIVIDA_ATIVA',
    ordem: 12,
    titulo: '11. Inscrição em Dívida Ativa (CDA) & Execução Fiscal',
    modelo: 'MODELO G',
    competencias: ['JURIDICO'],
    setorResponsavelLabel: 'Setor Jurídico / Procuradoria',
    fasePrincipal: 'DIVIDA_ATIVA_JURIDICO',
    etapasPosterioresOutroSetor: []
  }
];

export const PAF_ETAPAS_MAP: Record<PafEtapaId, PafEtapaMeta> = PAF_ETAPAS_META.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<PafEtapaId, PafEtapaMeta>
);

export type PafViewerContext = 'INTERNO' | 'PORTAL_DIRETORIA' | 'PORTAL_CONSELHEIRO';

export interface UserPafAccess {
  competencias: PafCompetenciaSetor[];
  isFullAdminOverride: boolean;
  setorLabel: string;
  canDeletePaf: boolean;
  mandatosVigentes: MandatoConselheiroDiretoria[];
  userSetorId?: string;
  userSetorNome?: string;
}

export function resolveUserPafCompetencias(params: {
  authUser: AuthUser | null | undefined;
  currentRole?: UserRole | string;
  viewerContext?: PafViewerContext;
  funcionarios?: Funcionario[];
  mandatosUsuario?: MandatoConselheiroDiretoria[];
}): UserPafAccess {
  const { authUser, currentRole, viewerContext = 'INTERNO', funcionarios = [], mandatosUsuario = [] } = params;
  if (!authUser) {
    return {
      competencias: [],
      isFullAdminOverride: false,
      setorLabel: 'Usuário não autenticado',
      canDeletePaf: false,
      mandatosVigentes: []
    };
  }

  const cleanDocAccess = (authUser.documentoLimpo || authUser.documento || '').replace(/\D/g, '');
  const matchedFuncionario = funcionarios.find(
    f => f.id === authUser.id || (cleanDocAccess && (f.cpf || '').replace(/\D/g, '') === cleanDocAccess)
  );
  const userSetorId = matchedFuncionario?.setorId;
  const userSetorNome = matchedFuncionario?.setorNome;

  // Contexto explícito do Portal da Diretoria: usuário atua estritamente como Diretor(a)
  if (viewerContext === 'PORTAL_DIRETORIA') {
    return {
      competencias: ['DIRETORIA'],
      isFullAdminOverride: false,
      setorLabel: 'Diretoria Executiva (Portal Diretoria)',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario
    };
  }

  // Contexto explícito do Portal do Conselheiro: usuário atua estritamente como Conselheiro Relator
  if (viewerContext === 'PORTAL_CONSELHEIRO') {
    return {
      competencias: ['CONSELHEIRO'],
      isFullAdminOverride: false,
      setorLabel: 'Conselheiro Relator (Portal Conselheiro)',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario
    };
  }

  const effectiveRole = (currentRole || authUser.role) as UserRole | string;

  // Empresa PJ não tramita etapas internas do conselho
  if (authUser.tipo === 'EMPRESA' || effectiveRole === 'PORTAL_EMPRESA') {
    return {
      competencias: [],
      isFullAdminOverride: false,
      setorLabel: 'Empresa Autuada (Somente Leitura)',
      canDeletePaf: false,
      mandatosVigentes: []
    };
  }

  // Regra global configurada pelo Administrador em Configuração > Inscrito > Conselheiros e Diretores
  const regraCD = getAcessosConselheirosDiretoresGlobal();

  // Profissional PF (Portal do Inscrito): competência global para todos com mandato vigente
  if (authUser.tipo === 'PROFISSIONAL' || effectiveRole === 'PORTAL_PROFISSIONAL') {
    const comps: PafCompetenciaSetor[] = [];
    if (
      regraCD.permiteAcessoPortalDiretoria &&
      mandatosUsuario.some(m => m.tipoMandato === 'DIRETORIA')
    ) {
      comps.push('DIRETORIA');
    }
    if (
      regraCD.permiteAcessoPortalConselheiro &&
      mandatosUsuario.some(
        m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
      )
    ) {
      comps.push('CONSELHEIRO');
    }
    const labels = comps.map(c => PAF_COMPETENCIA_LABELS[c]);
    return {
      competencias: comps,
      isFullAdminOverride: false,
      setorLabel: labels.length > 0 ? labels.join(' + ') : 'Profissional Inscrito (Somente Leitura)',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario
    };
  }

  // Desenvolvedor Master (sem simulação de papel restrito)
  if (effectiveRole === 'DEVELOPER' || (isMasterDeveloper(authUser) && (!currentRole || currentRole === 'DEVELOPER'))) {
    return {
      competencias: ['FISCALIZACAO', 'DIRETORIA', 'JURIDICO', 'CONSELHEIRO', 'SECRETARIA_PLENARIO', 'TESOURARIA', 'CADASTRO'],
      isFullAdminOverride: true,
      setorLabel: 'Desenvolvedor Master (Supervisão Plena)',
      canDeletePaf: true,
      mandatosVigentes: mandatosUsuario
    };
  }

  // Papéis específicos (ou simulados pelo role switcher)
  const extraMandatoComps: PafCompetenciaSetor[] = [];
  if (
    regraCD.permiteAcessoPortalConselheiro &&
    mandatosUsuario.some(
      m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
    )
  ) {
    extraMandatoComps.push('CONSELHEIRO');
  }
  if (
    regraCD.permiteAcessoPortalDiretoria &&
    mandatosUsuario.some(m => m.tipoMandato === 'DIRETORIA')
  ) {
    extraMandatoComps.push('DIRETORIA');
  }

  if (effectiveRole === 'FISCAL') {
    const comps = Array.from(new Set<PafCompetenciaSetor>(['FISCALIZACAO', ...extraMandatoComps]));
    return {
      competencias: comps,
      isFullAdminOverride: false,
      setorLabel: matchedFuncionario?.setorNome || 'Fiscalização (DEFIS)',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }

  if (effectiveRole === 'JURIDICO') {
    const comps = Array.from(new Set<PafCompetenciaSetor>(['JURIDICO', ...extraMandatoComps]));
    return {
      competencias: comps,
      isFullAdminOverride: false,
      setorLabel: matchedFuncionario?.setorNome || 'Setor Jurídico / Procuradoria',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }

  if (effectiveRole === 'FINANCEIRO') {
    const comps = Array.from(new Set<PafCompetenciaSetor>(['TESOURARIA', ...extraMandatoComps]));
    return {
      competencias: comps,
      isFullAdminOverride: false,
      setorLabel: matchedFuncionario?.setorNome || 'Tesouraria / Financeiro',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }

  if (effectiveRole === 'DIRETORIA') {
    const comps = Array.from(new Set<PafCompetenciaSetor>(['DIRETORIA', ...extraMandatoComps]));
    return {
      competencias: comps,
      isFullAdminOverride: false,
      setorLabel: matchedFuncionario?.setorNome || 'Diretoria Executiva',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }

  // Papel ADMIN: verifica se é colaborador lotado em setor específico (ex: Protocolo/Secretaria, DEFIS, etc.) ou Super Admin TI
  const func = matchedFuncionario;
  const setorUpper = normText(func?.setorNome || authUser.cargoOuTitulo);
  const cargoUpper = normText(func?.cargoNome || authUser.cargoOuTitulo);

  if (setorUpper.includes('FISCAL') || setorUpper.includes('DEFIS') || cargoUpper.includes('FISCAL')) {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['FISCALIZACAO', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Fiscalização (DEFIS)',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (setorUpper.includes('JURID') || cargoUpper.includes('PROCURAD') || cargoUpper.includes('ADVOGAD')) {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['JURIDICO', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Setor Jurídico',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (setorUpper.includes('FINANC') || setorUpper.includes('TESOUR')) {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['TESOURARIA', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Tesouraria / Financeiro',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (
    setorUpper.includes('CADASTR') ||
    setorUpper.includes('ATENDIM') ||
    cargoUpper.includes('CADASTR')
  ) {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['CADASTRO', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Cadastro / Registro',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (
    (setorUpper.includes('PROTOCOLO') || setorUpper.includes('SECRETARIA') || setorUpper.includes('PLENARI')) &&
    !cargoUpper.includes('DIRETOR')
  ) {
    const secComps: PafCompetenciaSetor[] = setorUpper.includes('REGISTR')
      ? ['SECRETARIA_PLENARIO', 'CADASTRO', ...extraMandatoComps]
      : ['SECRETARIA_PLENARIO', ...extraMandatoComps];
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(secComps)),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Secretaria / Plenário',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (cargoUpper.includes('DIRETOR') && !cargoUpper.includes('ADMIN')) {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['DIRETORIA', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Diretoria Executiva',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }
  if (effectiveRole === 'FUNCIONARIO') {
    return {
      competencias: Array.from(new Set<PafCompetenciaSetor>(['SECRETARIA_PLENARIO', ...extraMandatoComps])),
      isFullAdminOverride: false,
      setorLabel: func?.setorNome || 'Servidor Interno',
      canDeletePaf: false,
      mandatosVigentes: mandatosUsuario,
      userSetorId,
      userSetorNome
    };
  }

  // Super Administrador do Sistema (TI / Administração Geral)
  return {
    competencias: ['FISCALIZACAO', 'DIRETORIA', 'JURIDICO', 'CONSELHEIRO', 'SECRETARIA_PLENARIO', 'TESOURARIA', 'CADASTRO'],
    isFullAdminOverride: true,
    setorLabel: 'Administração Geral (Supervisão Plena)',
    canDeletePaf: true,
    mandatosVigentes: mandatosUsuario,
    userSetorId,
    userSetorNome
  };
}

export function isUserAssignedRelator(
  paf: ProcessoAdministrativoFiscal,
  authUser: AuthUser | null | undefined,
  mandatosVigentes: MandatoConselheiroDiretoria[] = []
): boolean {
  if (!authUser) return false;
  const myCpf = (authUser.documentoLimpo || authUser.documento || '').replace(/\D/g, '');
  const myInsc = (authUser.numeroInscricao || '').trim().toUpperCase();
  const myName = normText(authUser.nome);
  const myProfIds = mandatosVigentes.map(m => m.profissionalId).filter(Boolean);

  const matchId = Boolean(
    paf.conselheiroRelatorId &&
      (paf.conselheiroRelatorId === authUser.id || myProfIds.includes(paf.conselheiroRelatorId))
  );
  const matchCpf = Boolean(
    myCpf && paf.conselheiroRelatorCpf && paf.conselheiroRelatorCpf.replace(/\D/g, '') === myCpf
  );
  const matchInsc = Boolean(
    myInsc && paf.conselheiroRelatorInscricao && paf.conselheiroRelatorInscricao.trim().toUpperCase() === myInsc
  );
  const matchName = Boolean(
    myName && paf.conselheiroRelatorNome && normText(paf.conselheiroRelatorNome) === myName
  );
  return matchId || matchCpf || matchInsc || matchName;
}

export function getDiligenciaTargetCompetencia(setor?: PafDiligenciaSetorDestino | string): PafCompetenciaSetor {
  const n = normText(setor);
  if (!n || n === 'FISCALIZACAO' || n.includes('FISCAL') || n.includes('DEFIS')) {
    return 'FISCALIZACAO';
  }
  if (n === 'JURIDICO' || n.includes('JURID') || n.includes('PROCURAD') || n.includes('DIVIDA')) {
    return 'JURIDICO';
  }
  if (n === 'TESOURARIA' || n.includes('TESOUR') || n.includes('FINANC') || n.includes('COBRANC') || n.includes('CONTAB')) {
    return 'TESOURARIA';
  }
  if (n === 'CADASTRO' || n.includes('CADASTR') || n.includes('ATENDIM') || n.includes('INSCRIC')) {
    return 'CADASTRO';
  }
  if (
    n === 'SECRETARIA' ||
    n === 'SECRETARIA_PLENARIO' ||
    n.includes('SECRETAR') ||
    n.includes('PLENAR') ||
    n.includes('PROTOCOL') ||
    n.includes('ETICA')
  ) {
    return 'SECRETARIA_PLENARIO';
  }
  if (n.includes('DIRETOR')) {
    return 'DIRETORIA';
  }
  return 'FISCALIZACAO';
}

export function getDiligenciaSetorLabel(setor?: PafDiligenciaSetorDestino | string): string {
  const raw = (setor || '').trim();
  switch (raw.toUpperCase()) {
    case 'JURIDICO':
      return 'Setor Jurídico / Procuradoria';
    case 'TESOURARIA':
      return 'Tesouraria / Financeiro';
    case 'CADASTRO':
      return 'Cadastro / Registro';
    case 'SECRETARIA':
    case 'SECRETARIA_PLENARIO':
      return 'Secretaria / Registro';
    case 'FISCALIZACAO':
      return 'Departamento de Fiscalização (DEFIS)';
    default:
      return raw || 'Departamento de Fiscalização (DEFIS)';
  }
}

export function getActiveDiligenciaPaf(paf: ProcessoAdministrativoFiscal): PafDiligenciaRelator | undefined {
  const list = Array.isArray(paf.diligenciasRelator) ? paf.diligenciasRelator : [];
  if (paf.diligenciaAtivaId) {
    const byId = list.find(d => d.id === paf.diligenciaAtivaId);
    if (byId) return byId;
  }
  return list.find(d => d.status === 'EM_DILIGENCIA_SETORIAL');
}

export function canUserActOnEtapa(
  paf: ProcessoAdministrativoFiscal,
  etapaId: PafEtapaId,
  access: UserPafAccess,
  authUser?: AuthUser | null
): boolean {
  if (access.isFullAdminOverride) return true;
  const meta = PAF_ETAPAS_MAP[etapaId];
  if (!meta) return false;

  if (etapaId === 'ETAPA_DILIGENCIA_SETORIAL') {
    const activeDilig = getActiveDiligenciaPaf(paf);
    if (!activeDilig) return false;
    // Correspondência direta pelo setor de lotação do colaborador (Cadastros Básicos > Setores Organizacionais)
    if (activeDilig.setorDestinoId && access.userSetorId && activeDilig.setorDestinoId === access.userSetorId) {
      return true;
    }
    const targetNameNorm = normText(activeDilig.setorDestinoNome || activeDilig.setorDestino);
    if (targetNameNorm && access.userSetorNome && normText(access.userSetorNome) === targetNameNorm) {
      return true;
    }
    return access.competencias.includes(getDiligenciaTargetCompetencia(activeDilig.setorDestino));
  }

  const hasSetor = meta.competencias.some(c => access.competencias.includes(c));
  if (!hasSetor) return false;

  // Para Voto do Conselheiro Relator (Modelo D), apenas o Conselheiro Relator designado pode votar/editar
  if (etapaId === 'ETAPA_VOTO_RELATOR') {
    return isUserAssignedRelator(paf, authUser, access.mandatosVigentes);
  }
  return true;
}

export function getCompetenciasDaFaseAtual(
  faseAtual: FasePAF,
  paf?: ProcessoAdministrativoFiscal
): PafCompetenciaSetor[] {
  switch (faseAtual) {
    case 'PRAZO_DEFESA':
      return ['FISCALIZACAO', 'SECRETARIA_PLENARIO'];
    case 'AGUARDANDO_INSTRUCAO':
      return ['FISCALIZACAO'];
    case 'AGUARDANDO_AD_REFERENDUM':
      return ['DIRETORIA'];
    case 'AGUARDANDO_PARECER_JURIDICO':
      return ['JURIDICO'];
    case 'AGUARDANDO_RELATOR_DIRETORIA':
      return ['DIRETORIA'];
    case 'EM_DILIGENCIA_SETORIAL': {
      if (paf) {
        const activeDilig = getActiveDiligenciaPaf(paf);
        if (activeDilig) return [getDiligenciaTargetCompetencia(activeDilig.setorDestino)];
      }
      return ['FISCALIZACAO', 'JURIDICO', 'TESOURARIA', 'CADASTRO', 'SECRETARIA_PLENARIO'];
    }
    case 'AGUARDANDO_PLENARIA':
      return ['CONSELHEIRO', 'SECRETARIA_PLENARIO'];
    case 'AGUARDANDO_NOTIFICACAO_MULTA':
      return ['FISCALIZACAO'];
    case 'AGUARDANDO_AR_NOTIFICACAO':
      return ['FISCALIZACAO', 'SECRETARIA_PLENARIO'];
    case 'PRAZO_RECURSO_CFF':
      return ['FISCALIZACAO', 'JURIDICO'];
    case 'RECURSO_CFF_PROTOCOLADO':
      return ['FISCALIZACAO', 'SECRETARIA_PLENARIO'];
    case 'EM_COBRANCA_TESOURARIA':
      return ['TESOURARIA'];
    case 'DIVIDA_ATIVA_JURIDICO':
      return ['JURIDICO'];
    default:
      return [];
  }
}

export function canUserReturnPreviousStage(
  paf: ProcessoAdministrativoFiscal,
  access: UserPafAccess,
  authUser?: AuthUser | null
): boolean {
  if (access.isFullAdminOverride) return true;
  const holderComps = getCompetenciasDaFaseAtual(paf.faseAtual, paf);
  if (paf.faseAtual === 'AGUARDANDO_PLENARIA') {
    if (access.competencias.includes('SECRETARIA_PLENARIO')) return true;
    if (access.competencias.includes('CONSELHEIRO')) {
      return isUserAssignedRelator(paf, authUser, access.mandatosVigentes);
    }
    return false;
  }
  return holderComps.some(c => access.competencias.includes(c));
}

export function getEtapaCompletionInfo(
  paf: ProcessoAdministrativoFiscal,
  etapaId: PafEtapaId
): PafEtapaHistoricoStatus {
  const stored = paf.etapasStatus?.[etapaId];

  // Verifica devolução registrada em movimentações caso ainda não esteja no etapasStatus
  const movsAsc = [...(paf.movimentacoes || [])].sort((a, b) => a.seq - b.seq);
  const lastDevMov = [...movsAsc]
    .reverse()
    .find(m => m.tipoMovimento === 'DEVOLUCAO_ALTERACAO' && m.etapaDevolvidaAlvo === etapaId);

  const findMovForFases = (fasesAnt: FasePAF[], fasesNov?: FasePAF[]) =>
    [...movsAsc]
      .reverse()
      .find(
        m =>
          m.tipoMovimento !== 'DEVOLUCAO_ALTERACAO' &&
          m.tipoMovimento !== 'CIENCIA' &&
          m.tipoMovimento !== 'EDICAO' &&
          ((fasesAnt.includes(m.faseAnterior as FasePAF) && (!fasesNov || fasesNov.includes(m.faseNova as FasePAF))) ||
            m.etapaId === etapaId)
      );

  const stageMeta = PAF_ETAPAS_MAP[etapaId];
  const isCurrentStageNow =
    etapaId === 'ETAPA_VOTO_RELATOR'
      ? paf.faseAtual === 'AGUARDANDO_PLENARIA'
      : paf.faseAtual === stageMeta.fasePrincipal;

  // Última movimentação em que o processo entrou nesta fase vindo de outra fase (reentrada em loop)
  const lastEnterMov = [...movsAsc]
    .reverse()
    .find(
      m =>
        m.tipoMovimento !== 'CIENCIA' &&
        m.tipoMovimento !== 'EDICAO' &&
        m.faseNova === stageMeta.fasePrincipal &&
        m.faseAnterior !== stageMeta.fasePrincipal &&
        m.etapaId !== etapaId
    );

  const buildFromMov = (
    concluida: boolean,
    fallbackPor?: string,
    fallbackEm?: string,
    fallbackDestino?: string,
    movMatch?: MovimentacaoPAF,
    options?: { allowStoredConcluidaOverride?: boolean; forceActiveReopen?: boolean; reopenMotivo?: string }
  ): PafEtapaHistoricoStatus => {
    const allowStored = options?.allowStoredConcluidaOverride !== false;
    const base: PafEtapaHistoricoStatus = stored
      ? {
          ...stored,
          concluida: allowStored ? Boolean(stored.concluida || concluida) : concluida,
          movSeq: stored.movSeq ?? movMatch?.seq
        }
      : {
          concluida,
          concluidaPor: movMatch?.usuario || fallbackPor,
          concluidaEm: movMatch?.dataHora || fallbackEm,
          setorOrigem: movMatch?.setorOrigem,
          encaminhadoParaSetor: movMatch?.setorDestino || fallbackDestino,
          faseDestino: movMatch?.faseNova as FasePAF | undefined,
          movSeq: movMatch?.seq
        };

    const latestStageSeq = Math.max(base.movSeq || 0, movMatch?.seq || 0);

    // 1. Devolução explícita mais recente do que o último avanço desta etapa
    if (lastDevMov && (!latestStageSeq || lastDevMov.seq > latestStageSeq)) {
      base.devolvidoParaAlteracao = true;
      base.devolucaoMotivo = base.devolucaoMotivo || lastDevMov.motivoDevolucao || lastDevMov.descricao;
      base.devolvidoPor = base.devolvidoPor || lastDevMov.usuario;
      base.devolvidoPorSetor = base.devolvidoPorSetor || lastDevMov.setorOrigem;
      base.devolvidoEm = base.devolvidoEm || lastDevMov.dataHora;
    }

    // 2. Reentrada em loop (ex.: Diretoria baixou em diligência à Fiscalização -> Fiscalização devolveu à Diretoria)
    if (
      isCurrentStageNow &&
      base.concluida &&
      !base.devolvidoParaAlteracao &&
      lastEnterMov &&
      latestStageSeq > 0 &&
      lastEnterMov.seq > latestStageSeq &&
      !(etapaId === 'ETAPA_VOTO_RELATOR' && lastEnterMov.etapaId === 'ETAPA_DIRETORIA_RELATOR' && !(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto))
    ) {
      base.devolvidoParaAlteracao = true;
      base.devolucaoMotivo = base.devolucaoMotivo || lastEnterMov.motivoDevolucao || lastEnterMov.descricao;
      base.devolvidoPor = base.devolvidoPor || lastEnterMov.usuario;
      base.devolvidoPorSetor = base.devolvidoPorSetor || lastEnterMov.setorOrigem;
      base.devolvidoEm = base.devolvidoEm || lastEnterMov.dataHora;
    }

    // 3. Cura automática para registros legados/travados sem movimentação completa (ex.: PAF 0015/2026)
    if (options?.forceActiveReopen && base.concluida) {
      base.devolvidoParaAlteracao = true;
      if (options.reopenMotivo && !base.devolucaoMotivo) {
        base.devolucaoMotivo = options.reopenMotivo;
      }
    }

    return base;
  };

  switch (etapaId) {
    case 'ETAPA_DEFESA': {
      const done = paf.classificacaoDefesa !== 'AGUARDANDO_PRAZO' && paf.faseAtual !== 'PRAZO_DEFESA';
      const mov = findMovForFases(['PRAZO_DEFESA'], ['AGUARDANDO_INSTRUCAO']);
      return buildFromMov(
        done || Boolean(mov),
        paf.defesaRepresentanteLegal || 'Protocolo / Fiscalização',
        paf.defesaDataProtocolo ? ymdToBr(paf.defesaDataProtocolo) : undefined,
        'Setor de Fiscalização (Instrução)',
        mov
      );
    }
    case 'ETAPA_INSTRUCAO': {
      const done = Boolean(paf.modeloB || paf.dataInstrucao);
      const mov = findMovForFases(['AGUARDANDO_INSTRUCAO']);
      const dest =
        paf.modeloB?.destinoEncaminhamento === 'DIRETORIA_RELATOR'
          ? 'Diretoria Executiva (Designação Direta de Relator — Modelo C)'
          : paf.modeloB?.destinoEncaminhamento === 'PARECER_JURIDICO'
          ? 'Setor Jurídico (Parecer)'
          : 'Diretoria Executiva (Ad Referendum — Modelo A)';
      const forceReopenFromDiligenciaDir =
        paf.faseAtual === 'AGUARDANDO_INSTRUCAO' && paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA';
      return buildFromMov(done, paf.modeloB?.emitidoPor || paf.instruidoPor, paf.dataInstrucao, dest, mov, {
        forceActiveReopen: forceReopenFromDiligenciaDir,
        reopenMotivo:
          paf.diligenciasDeterminadas ||
          paf.modeloC?.despachoDiretoriaTexto ||
          'Diligência solicitada pela Diretoria Executiva'
      });
    }
    case 'ETAPA_AD_REFERENDUM': {
      const done = Boolean(paf.modeloA);
      const mov = findMovForFases(['AGUARDANDO_AD_REFERENDUM']);
      const dest =
        paf.modeloA?.despachoFinalDestino === 'ARQUIVADO'
          ? 'Arquivo Digital (Deferido)'
          : paf.modeloA?.cienciaPlenarioPendente
          ? 'Fiscalização (Notificação de Multa) + Simples Ciência do Plenário'
          : paf.modeloA?.cienciaPlenarioRegistradaEm
          ? 'Fiscalização (Notificação de Multa) • Ciência Plenária Registrada'
          : paf.faseAtual === 'AGUARDANDO_PLENARIA'
          ? 'Plenário (Homologação Ad Referendum)'
          : 'Setor de Fiscalização (Notificação de Multa)';
      return buildFromMov(
        done,
        paf.modeloA?.assinadoPor || paf.modeloA?.emitidoPor || paf.modeloA?.presidenteNome,
        paf.modeloA?.assinadoEm || paf.modeloA?.emitidoEm || ymdToBr(paf.modeloA?.dataAdReferendum),
        dest,
        mov
      );
    }
    case 'ETAPA_PARECER_JURIDICO': {
      const done = Boolean(paf.parecerJuridicoTexto || paf.parecerJuridicoData);
      const mov = findMovForFases(['AGUARDANDO_PARECER_JURIDICO']);
      return buildFromMov(
        done,
        paf.parecerJuridicoResponsavel,
        paf.parecerJuridicoData,
        'Diretoria Executiva (Designação de Relator — Modelo C)',
        mov
      );
    }
    case 'ETAPA_DIRETORIA_RELATOR': {
      const done = Boolean(paf.modeloC?.dataDespachoDiretoria || paf.conselheiroRelatorNome);
      const mov = findMovForFases(['AGUARDANDO_RELATOR_DIRETORIA']);
      const dest =
        paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA'
          ? 'Departamento de Fiscalização (Diligência)'
          : `Conselheiro Relator (${paf.conselheiroRelatorNome || 'Meus Relatórios'})`;
      const forceReopenAtDiretoria =
        paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA' &&
        (paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
          Boolean(paf.modeloC?.respostaDiligenciaFiscalizacao));
      return buildFromMov(
        done,
        paf.modeloC?.assinadoPor || paf.modeloC?.diretorAssinanteNome,
        paf.modeloC?.assinadoEm || ymdToBr(paf.modeloC?.dataDespachoDiretoria),
        dest,
        mov,
        {
          forceActiveReopen: forceReopenAtDiretoria,
          reopenMotivo:
            paf.modeloC?.respostaDiligenciaFiscalizacao ||
            'Retorno da Fiscalização após diligência — pronto para designação de Conselheiro Relator.'
        }
      );
    }
    case 'ETAPA_DILIGENCIA_SETORIAL': {
      const list = Array.isArray(paf.diligenciasRelator) ? paf.diligenciasRelator : [];
      const activeDilig = getActiveDiligenciaPaf(paf);
      const responded = [...list].reverse().find(d => d.status === 'RESPONDIDA_DEVOLVIDA');
      const hasActiveInSector = paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' && Boolean(activeDilig);
      const done = !hasActiveInSector && Boolean(responded) && paf.faseAtual !== 'EM_DILIGENCIA_SETORIAL';
      const mov = findMovForFases(['EM_DILIGENCIA_SETORIAL'], ['AGUARDANDO_PLENARIA']);
      return buildFromMov(
        done,
        responded?.respondidoPor,
        responded?.respondidoEm,
        `Conselheiro Relator (${responded?.relatorNomeRetorno || paf.conselheiroRelatorNome || 'Retorno Automático'})`,
        mov,
        { allowStoredConcluidaOverride: !hasActiveInSector }
      );
    }
    case 'ETAPA_VOTO_RELATOR': {
      const done = Boolean(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto);
      const mov = [...movsAsc]
        .reverse()
        .find(
          m =>
            m.etapaId === 'ETAPA_VOTO_RELATOR' ||
            (m.situacao || '').includes('Modelo D') ||
            (m.situacao || '').includes('Voto')
        );
      return buildFromMov(
        done,
        paf.modeloD?.assinadoPor || paf.modeloD?.conselheiroRelatorNome || paf.conselheiroRelatorNome,
        paf.modeloD?.assinadoEm || ymdToBr(paf.modeloD?.dataVoto),
        'Plenário (Sessão de Julgamento)',
        mov
      );
    }
    case 'ETAPA_PLENARIA': {
      const done = Boolean(paf.modeloE);
      const mov = findMovForFases(['AGUARDANDO_PLENARIA'], ['AGUARDANDO_NOTIFICACAO_MULTA', 'ARQUIVADO_DEFERIDO']);
      const dest =
        paf.modeloE?.resultadoPlenario === 'DEFERIDO'
          ? 'Arquivo Digital (Deferido em Plenária)'
          : 'Departamento de Fiscalização (Emitir Multa)';
      return buildFromMov(
        done,
        paf.modeloE?.emitidoPor || paf.modeloE?.presidenteNome,
        paf.modeloE?.emitidoEm || ymdToBr(paf.modeloE?.dataReuniao),
        dest,
        mov
      );
    }
    case 'ETAPA_NOTIFICACAO_MULTA': {
      const done = Boolean(paf.numeroAutoMulta || paf.dataEmissaoAutoMulta);
      const mov = findMovForFases(['AGUARDANDO_NOTIFICACAO_MULTA']);
      return buildFromMov(
        done,
        mov?.usuario,
        paf.notificacaoMultaEnviadaEm || paf.dataEmissaoAutoMulta,
        'Secretaria / Fiscalização (Aguardando AR)',
        mov
      );
    }
    case 'ETAPA_JUNTADA_AR': {
      const done = Boolean(paf.arDataJuntada || paf.arNumeroRegistro);
      const mov = findMovForFases(['AGUARDANDO_AR_NOTIFICACAO']);
      return buildFromMov(
        done,
        mov?.usuario,
        ymdToBr(paf.arDataJuntada),
        'Fiscalização / Prazo Recurso CFF (15d)',
        mov
      );
    }
    case 'ETAPA_POS_AR_CFF': {
      const done = Boolean(
        paf.modeloF ||
          paf.confissaoDividaSolicitada ||
          (paf.modeloG &&
            ['SEM_RECURSO_15D', 'CONFISSAO_DIVIDA', 'RECURSO_SEM_PREPARO', 'RECURSO_INTEMPESTIVO'].includes(
              paf.modeloG.origemCobranca || ''
            ))
      );
      const mov = findMovForFases(['PRAZO_RECURSO_CFF']);
      const dest =
        paf.faseAtual === 'RECURSO_CFF_PROTOCOLADO'
          ? 'CFF — Conselho Federal de Farmácia'
          : 'Tesouraria / Financeiro (Modelo G)';
      return buildFromMov(
        done,
        paf.modeloF?.emitidoPor || paf.confissaoDividaResponsavel || paf.modeloG?.fiscalResponsavel,
        paf.modeloF?.emitidoEm || paf.confissaoDividaData || ymdToBr(paf.modeloG?.dataDespachoFiscalizacao),
        dest,
        mov
      );
    }
    case 'ETAPA_RESULTADO_CFF': {
      const done = Boolean(paf.recursoCffResultado && paf.recursoCffResultado !== 'PENDENTE');
      const mov = findMovForFases(['RECURSO_CFF_PROTOCOLADO']);
      const dest =
        paf.recursoCffResultado === 'PROCEDENTE'
          ? 'Arquivo Digital (Recurso CFF Procedente)'
          : 'Tesouraria / Financeiro (Modelo G)';
      return buildFromMov(done, mov?.usuario, paf.recursoCffDataRemessa, dest, mov);
    }
    case 'ETAPA_TESOURARIA': {
      const done = Boolean(
        paf.boletoPago || paf.modeloG?.situacaoPagamento === 'PAGA' || paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
      );
      const mov = findMovForFases(['EM_COBRANCA_TESOURARIA']);
      const dest =
        paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
          ? 'Setor Jurídico (Dívida Ativa / CDA)'
          : 'Arquivo Digital (Multa Quitada)';
      return buildFromMov(
        done,
        paf.modeloG?.tesoureiroResponsavel || mov?.usuario,
        ymdToBr(paf.modeloG?.dataPagamento || paf.boletoDataPagamento || paf.modeloG?.dataEncaminhamentoJuridico),
        dest,
        mov
      );
    }
    case 'ETAPA_DIVIDA_ATIVA': {
      const done = Boolean(paf.modeloG?.cdaNumero || paf.modeloG?.dataInscricaoDividaAtiva);
      const mov = findMovForFases(['DIVIDA_ATIVA_JURIDICO']);
      return buildFromMov(
        done,
        paf.modeloG?.procuradorResponsavel || mov?.usuario,
        ymdToBr(paf.modeloG?.dataInscricaoDividaAtiva || paf.dataEncaminhamentoDividaAtiva),
        'Cobrança Judicial / Execução Fiscal',
        mov
      );
    }
  }
}

export interface EtapaLockState {
  concluida: boolean;
  completionInfo: PafEtapaHistoricoStatus;
  hasCompetency: boolean;
  lockedBySubsequentSector: boolean;
  lockedByOtherSectorName?: string;
  isReturnedForEdit: boolean;
  canEdit: boolean;
  canActNow: boolean;
}

export function getEtapaLockState(
  paf: ProcessoAdministrativoFiscal,
  etapaId: PafEtapaId,
  access: UserPafAccess,
  authUser?: AuthUser | null
): EtapaLockState {
  const meta = PAF_ETAPAS_MAP[etapaId];
  const completionInfo = getEtapaCompletionInfo(paf, etapaId);
  const hasCompetency = canUserActOnEtapa(paf, etapaId, access, authUser);

  const isReturnedForEdit = Boolean(
    completionInfo.devolvidoParaAlteracao &&
      (paf.faseAtual === meta.fasePrincipal ||
        (etapaId === 'ETAPA_VOTO_RELATOR' && paf.faseAtual === 'AGUARDANDO_PLENARIA'))
  );

  // Verifica se alguma etapa posterior pertencente a OUTRO setor já foi concluída após esta etapa
  let lockedBySubsequentSector = false;
  let lockedByOtherSectorName: string | undefined;

  if (completionInfo.concluida && !isReturnedForEdit) {
    // 1. Checa sequência de movimentações se houver movSeq registrado
    const mySeq = completionInfo.movSeq || 0;
    for (const postId of meta.etapasPosterioresOutroSetor) {
      const postInfo = getEtapaCompletionInfo(paf, postId);
      if (postInfo.concluida) {
        // Se ambos têm movSeq, só trava se a etapa posterior ocorreu depois (ou se é um legado sem seq)
        if (!mySeq || !postInfo.movSeq || postInfo.movSeq > mySeq) {
          lockedBySubsequentSector = true;
          lockedByOtherSectorName = PAF_ETAPAS_MAP[postId].setorResponsavelLabel;
          break;
        }
      }
    }

    // Se a Diretoria baixou em diligência e o processo AINDA está na Fiscalização (AGUARDANDO_INSTRUCAO),
    // bloqueia edição paralela na Diretoria até a Fiscalização devolver para AGUARDANDO_RELATOR_DIRETORIA.
    if (
      !lockedBySubsequentSector &&
      etapaId === 'ETAPA_DIRETORIA_RELATOR' &&
      paf.faseAtual === 'AGUARDANDO_INSTRUCAO' &&
      paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA'
    ) {
      lockedBySubsequentSector = true;
      lockedByOtherSectorName = 'Departamento de Fiscalização (DEFIS)';
    }
  }

  const isCurrentStage =
    etapaId === 'ETAPA_VOTO_RELATOR'
      ? paf.faseAtual === 'AGUARDANDO_PLENARIA'
      : paf.faseAtual === meta.fasePrincipal;

  // Pode agir pela 1ª vez (ou em reentrada de loop) se é a etapa atual, não concluída (ou reaberta) e tem competência
  const canActNow = hasCompetency && isCurrentStage && (!completionInfo.concluida || isReturnedForEdit);

  // Pode editar etapa já concluída se tem competência E (não houve andamento de outro setor OU foi devolvida para alteração)
  const canEdit =
    hasCompetency &&
    completionInfo.concluida &&
    (!lockedBySubsequentSector || isReturnedForEdit);

  return {
    concluida: completionInfo.concluida,
    completionInfo,
    hasCompetency,
    lockedBySubsequentSector,
    lockedByOtherSectorName,
    isReturnedForEdit,
    canEdit,
    canActNow
  };
}

export function getEtapaIdFromFase(fase: FasePAF): PafEtapaId | undefined {
  switch (fase) {
    case 'PRAZO_DEFESA':
      return 'ETAPA_DEFESA';
    case 'AGUARDANDO_INSTRUCAO':
      return 'ETAPA_INSTRUCAO';
    case 'AGUARDANDO_AD_REFERENDUM':
      return 'ETAPA_AD_REFERENDUM';
    case 'AGUARDANDO_PARECER_JURIDICO':
      return 'ETAPA_PARECER_JURIDICO';
    case 'AGUARDANDO_RELATOR_DIRETORIA':
      return 'ETAPA_DIRETORIA_RELATOR';
    case 'EM_DILIGENCIA_SETORIAL':
      return 'ETAPA_DILIGENCIA_SETORIAL';
    case 'AGUARDANDO_PLENARIA':
      return 'ETAPA_PLENARIA';
    case 'AGUARDANDO_NOTIFICACAO_MULTA':
      return 'ETAPA_NOTIFICACAO_MULTA';
    case 'AGUARDANDO_AR_NOTIFICACAO':
      return 'ETAPA_JUNTADA_AR';
    case 'PRAZO_RECURSO_CFF':
      return 'ETAPA_POS_AR_CFF';
    case 'RECURSO_CFF_PROTOCOLADO':
      return 'ETAPA_RESULTADO_CFF';
    case 'EM_COBRANCA_TESOURARIA':
      return 'ETAPA_TESOURARIA';
    case 'DIVIDA_ATIVA_JURIDICO':
      return 'ETAPA_DIVIDA_ATIVA';
    default:
      return undefined;
  }
}

export function getPendingDevolutivasCienciaPaf(
  paf: ProcessoAdministrativoFiscal | null | undefined
): PafDevolutivaCienciaItem[] {
  if (!paf || !Array.isArray(paf.devolutivasCiencia)) return [];
  return paf.devolutivasCiencia.filter(d => Boolean(d?.pendenteCiencia));
}

export function hasPendingDevolutivaCiencia(paf: ProcessoAdministrativoFiscal | null | undefined): boolean {
  return getPendingDevolutivasCienciaPaf(paf).length > 0;
}

export function canUserGiveCienciaDevolutiva(
  paf: ProcessoAdministrativoFiscal,
  item: PafDevolutivaCienciaItem,
  access: UserPafAccess,
  authUser?: AuthUser | null
): boolean {
  if (access.isFullAdminOverride) return true;

  if (item.destinoCompetencia === 'CONSELHEIRO') {
    if (access.competencias.includes('CONSELHEIRO') && isUserAssignedRelator(paf, authUser, access.mandatosVigentes)) {
      return true;
    }
    if (access.competencias.includes('SECRETARIA_PLENARIO') && item.tipo === 'RETORNO_DEVOLUCAO') {
      return true;
    }
    return false;
  }

  if (item.destinoCompetencia && access.competencias.includes(item.destinoCompetencia)) {
    return true;
  }
  if (item.solicitanteCompetencia && access.competencias.includes(item.solicitanteCompetencia)) {
    if (item.solicitanteCompetencia === 'CONSELHEIRO') {
      return isUserAssignedRelator(paf, authUser, access.mandatosVigentes);
    }
    return true;
  }

  const holderComps = getCompetenciasDaFaseAtual(paf.faseAtual, paf);
  return holderComps.some(c => {
    if (c === 'CONSELHEIRO') {
      return access.competencias.includes('CONSELHEIRO') && isUserAssignedRelator(paf, authUser, access.mandatosVigentes);
    }
    return access.competencias.includes(c);
  });
}

export function registrarDevolutivaPendenteCiencia(
  paf: ProcessoAdministrativoFiscal,
  params: {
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
    respondidoEm?: string;
    diligenciaId?: string;
    devolucaoId?: string;
  }
): PafDevolutivaCienciaItem {
  const existing = Array.isArray(paf.devolutivasCiencia) ? [...paf.devolutivasCiencia] : [];
  const dup = existing.find(
    d =>
      d.pendenteCiencia &&
      ((params.diligenciaId && d.diligenciaId === params.diligenciaId) ||
        (params.devolucaoId && d.devolucaoId === params.devolucaoId))
  );
  if (dup) return dup;

  const item: PafDevolutivaCienciaItem = {
    id: `devol-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    tipo: params.tipo,
    titulo: params.titulo,
    setorOrigem: params.setorOrigem,
    setorDestino: params.setorDestino,
    destinoCompetencia: params.destinoCompetencia,
    solicitanteCompetencia: params.solicitanteCompetencia,
    etapaOrigem: params.etapaOrigem,
    etapaDestino: params.etapaDestino,
    solicitacaoOriginal: params.solicitacaoOriginal,
    respostaTexto: params.respostaTexto.trim(),
    respondidoPor: params.respondidoPor,
    respondidoEm: params.respondidoEm || new Date().toLocaleString('pt-BR'),
    diligenciaId: params.diligenciaId,
    devolucaoId: params.devolucaoId,
    pendenteCiencia: true
  };
  paf.devolutivasCiencia = [item, ...existing];
  return item;
}

export function registrarCienciaDevolutivaPAF(
  paf: ProcessoAdministrativoFiscal,
  params: {
    devolutivaId?: string;
    usuario: string;
    setorLabel: string;
  }
): { ok: boolean; count: number; items: PafDevolutivaCienciaItem[] } {
  const list = Array.isArray(paf.devolutivasCiencia) ? [...paf.devolutivasCiencia] : [];
  const nowStr = new Date().toLocaleString('pt-BR');
  const acknowledged: PafDevolutivaCienciaItem[] = [];

  paf.devolutivasCiencia = list.map(item => {
    if (!item.pendenteCiencia) return item;
    if (params.devolutivaId && item.id !== params.devolutivaId) return item;
    const updated: PafDevolutivaCienciaItem = {
      ...item,
      pendenteCiencia: false,
      cientePor: params.usuario,
      cienteEm: nowStr,
      cienteSetor: params.setorLabel
    };
    acknowledged.push(updated);
    return updated;
  });

  if (acknowledged.length === 0) {
    return { ok: false, count: 0, items: [] };
  }

  const resumoItens = acknowledged
    .map(a => `${a.titulo} (${a.setorOrigem} → ${a.setorDestino})`)
    .join('; ');

  registrarMovimentacaoPAF(paf, {
    setorOrigem: params.setorLabel,
    setorDestino: PAF_ETAPAS_MAP[getEtapaIdFromFase(paf.faseAtual) || 'ETAPA_INSTRUCAO']?.setorResponsavelLabel || params.setorLabel,
    faseNova: paf.faseAtual,
    situacao: 'CIÊNCIA REGISTRADA NA DEVOLUTIVA',
    descricao: `${params.usuario} (${params.setorLabel}) confirmou ciência na(s) devolutiva(s): ${resumoItens}.`,
    usuario: params.usuario,
    etapaId: getEtapaIdFromFase(paf.faseAtual),
    tipoMovimento: 'CIENCIA'
  });

  return { ok: true, count: acknowledged.length, items: acknowledged };
}

export function markEtapaConcluida(
  paf: ProcessoAdministrativoFiscal,
  params: {
    etapaId: PafEtapaId;
    usuario: string;
    setorOrigem: string;
    encaminhadoParaSetor: string;
    encaminhadoParaCompetencia?: PafCompetenciaSetor;
    faseDestino: FasePAF;
    movSeq?: number;
    isEditOnly?: boolean;
    skipAutoDevolutiva?: boolean;
    retornoResumo?: string;
  }
) {
  const current = paf.etapasStatus || {};
  const prev = current[params.etapaId];
  const nowStr = new Date().toLocaleString('pt-BR');

  // Detecta se esta etapa estava com devolução aberta para setor anterior e registra o retorno/devolutiva
  const openDevs = Array.isArray(paf.devolucoesAlteracao)
    ? paf.devolucoesAlteracao.filter(d => d.etapaAlvo === params.etapaId && !d.retornadoEm)
    : [];

  if (openDevs.length > 0 && Array.isArray(paf.devolucoesAlteracao)) {
    const resumoRetorno =
      (params.retornoResumo || '').trim() ||
      `Etapa "${PAF_ETAPAS_MAP[params.etapaId]?.titulo || params.etapaId}" atualizada e reencaminhada por ${params.usuario} (${params.setorOrigem}).`;

    paf.devolucoesAlteracao = paf.devolucoesAlteracao.map(d =>
      d.etapaAlvo === params.etapaId && !d.retornadoEm
        ? {
            ...d,
            retornadoEm: nowStr,
            retornadoPor: params.usuario,
            retornadoResumo: resumoRetorno
          }
        : d
    );

    if (!params.skipAutoDevolutiva) {
      const latestDev = openDevs[0];
      registrarDevolutivaPendenteCiencia(paf, {
        tipo: 'RETORNO_DEVOLUCAO',
        titulo: `Retorno de PAF Devolvido — ${latestDev.etapaTitulo}`,
        setorOrigem: params.setorOrigem,
        setorDestino: latestDev.setorOrigem || params.encaminhadoParaSetor,
        destinoCompetencia:
          params.faseDestino === latestDev.faseAnterior
            ? latestDev.solicitadoPorCompetencia || params.encaminhadoParaCompetencia
            : params.encaminhadoParaCompetencia || latestDev.solicitadoPorCompetencia,
        solicitanteCompetencia: latestDev.solicitadoPorCompetencia,
        etapaOrigem: params.etapaId,
        etapaDestino: latestDev.etapaSolicitante || getEtapaIdFromFase(params.faseDestino),
        solicitacaoOriginal: latestDev.motivo,
        respostaTexto: resumoRetorno,
        respondidoPor: params.usuario,
        respondidoEm: nowStr,
        devolucaoId: latestDev.id
      });
    }
  }

  paf.etapasStatus = {
    ...current,
    [params.etapaId]: {
      ...(prev || {}),
      concluida: true,
      concluidaPor: params.isEditOnly && prev?.concluidaPor ? prev.concluidaPor : params.usuario,
      concluidaEm: params.isEditOnly && prev?.concluidaEm ? prev.concluidaEm : nowStr,
      setorOrigem: params.setorOrigem,
      encaminhadoParaSetor: params.encaminhadoParaSetor,
      encaminhadoParaCompetencia: params.encaminhadoParaCompetencia,
      faseDestino: params.faseDestino,
      movSeq: params.movSeq ?? prev?.movSeq,
      editadoPor: params.isEditOnly ? params.usuario : prev?.editadoPor,
      editadoEm: params.isEditOnly ? nowStr : prev?.editadoEm,
      devolvidoParaAlteracao: false
    }
  };
}

export function reopenEtapaStatus(
  paf: ProcessoAdministrativoFiscal,
  etapaId: PafEtapaId,
  info?: { motivo?: string; usuario?: string; setorOrigem?: string; clearConcluida?: boolean }
) {
  const current = paf.etapasStatus || {};
  const prev = current[etapaId];
  const compInfo = getEtapaCompletionInfo(paf, etapaId);
  // Só precisa reabrir se a etapa já teve conclusão anterior ou se há histórico/motivo explícito
  if (!prev && !compInfo.concluida && !info?.clearConcluida && !info?.motivo) return;
  const nowStr = new Date().toLocaleString('pt-BR');
  const basePrev = prev || (compInfo.concluida ? compInfo : { concluida: false });

  paf.etapasStatus = {
    ...current,
    [etapaId]: {
      ...basePrev,
      concluida: info?.clearConcluida ? false : Boolean(basePrev.concluida),
      devolvidoParaAlteracao: true,
      devolucaoMotivo: info?.motivo || basePrev.devolucaoMotivo,
      devolvidoPor: info?.usuario || basePrev.devolvidoPor,
      devolvidoPorSetor: info?.setorOrigem || basePrev.devolvidoPorSetor,
      devolvidoEm: info?.usuario ? nowStr : basePrev.devolvidoEm
    }
  };
}

export function normalizePafWorkflowState(paf: ProcessoAdministrativoFiscal): ProcessoAdministrativoFiscal {
  if (!paf) return paf;
  const faseMap: Partial<Record<FasePAF, PafEtapaId>> = {
    PRAZO_DEFESA: 'ETAPA_DEFESA',
    AGUARDANDO_INSTRUCAO: 'ETAPA_INSTRUCAO',
    AGUARDANDO_AD_REFERENDUM: 'ETAPA_AD_REFERENDUM',
    AGUARDANDO_PARECER_JURIDICO: 'ETAPA_PARECER_JURIDICO',
    AGUARDANDO_RELATOR_DIRETORIA: 'ETAPA_DIRETORIA_RELATOR',
    EM_DILIGENCIA_SETORIAL: 'ETAPA_DILIGENCIA_SETORIAL',
    AGUARDANDO_PLENARIA: 'ETAPA_VOTO_RELATOR',
    AGUARDANDO_NOTIFICACAO_MULTA: 'ETAPA_NOTIFICACAO_MULTA',
    AGUARDANDO_AR_NOTIFICACAO: 'ETAPA_JUNTADA_AR',
    PRAZO_RECURSO_CFF: 'ETAPA_POS_AR_CFF',
    RECURSO_CFF_PROTOCOLADO: 'ETAPA_RESULTADO_CFF',
    EM_COBRANCA_TESOURARIA: 'ETAPA_TESOURARIA',
    DIVIDA_ATIVA_JURIDICO: 'ETAPA_DIVIDA_ATIVA'
  };

  let rawEtapas = paf.etapasStatus ? { ...(paf.etapasStatus as Record<string, any>) } : undefined;
  let embeddedDevolutivas: PafDevolutivaCienciaItem[] | undefined;
  let embeddedDiligencias: PafDiligenciaRelator[] | undefined;
  let embeddedDiligenciaAtivaId: string | undefined;
  if (rawEtapas) {
    if ('_devolutivasCiencia' in rawEtapas) {
      if (Array.isArray(rawEtapas._devolutivasCiencia)) {
        embeddedDevolutivas = rawEtapas._devolutivasCiencia;
      }
      delete rawEtapas._devolutivasCiencia;
    }
    if ('_diligenciasRelator' in rawEtapas) {
      if (Array.isArray(rawEtapas._diligenciasRelator)) {
        embeddedDiligencias = rawEtapas._diligenciasRelator;
      }
      delete rawEtapas._diligenciasRelator;
    }
    if ('_diligenciaAtivaId' in rawEtapas) {
      if (typeof rawEtapas._diligenciaAtivaId === 'string' && rawEtapas._diligenciaAtivaId) {
        embeddedDiligenciaAtivaId = rawEtapas._diligenciaAtivaId;
      }
      delete rawEtapas._diligenciaAtivaId;
    }
  }

  let nextEtapas = rawEtapas as Partial<Record<PafEtapaId, PafEtapaHistoricoStatus>> | undefined;
  const resolvedDevolutivas =
    Array.isArray(paf.devolutivasCiencia) && paf.devolutivasCiencia.length > 0
      ? paf.devolutivasCiencia
      : embeddedDevolutivas;
  const resolvedDiligencias =
    Array.isArray(paf.diligenciasRelator) && paf.diligenciasRelator.length > 0
      ? paf.diligenciasRelator
      : embeddedDiligencias;
  const resolvedDiligenciaAtivaId = paf.diligenciaAtivaId || embeddedDiligenciaAtivaId;

  const pafWithResolved: ProcessoAdministrativoFiscal = {
    ...paf,
    ...(resolvedDiligencias ? { diligenciasRelator: resolvedDiligencias } : {}),
    ...(resolvedDiligenciaAtivaId ? { diligenciaAtivaId: resolvedDiligenciaAtivaId } : {})
  };

  if (pafWithResolved.faseAtual === 'EM_DILIGENCIA_SETORIAL' && getActiveDiligenciaPaf(pafWithResolved)) {
    const prevDil = nextEtapas?.ETAPA_DILIGENCIA_SETORIAL;
    if (prevDil?.concluida) {
      nextEtapas = {
        ...(nextEtapas || {}),
        ETAPA_DILIGENCIA_SETORIAL: { ...prevDil, concluida: false, devolvidoParaAlteracao: false }
      };
    }
  }

  const targetEtapa = faseMap[paf.faseAtual];
  if (targetEtapa && targetEtapa !== 'ETAPA_DILIGENCIA_SETORIAL') {
    const info = getEtapaCompletionInfo(paf, targetEtapa);
    const stored = nextEtapas?.[targetEtapa];
    if (info.devolvidoParaAlteracao && stored && (!stored.devolvidoParaAlteracao || !stored.devolucaoMotivo)) {
      nextEtapas = {
        ...(nextEtapas || {}),
        [targetEtapa]: {
          ...stored,
          devolvidoParaAlteracao: true,
          devolucaoMotivo: stored.devolucaoMotivo || info.devolucaoMotivo,
          devolvidoPor: stored.devolvidoPor || info.devolvidoPor,
          devolvidoPorSetor: stored.devolvidoPorSetor || info.devolvidoPorSetor,
          devolvidoEm: stored.devolvidoEm || info.devolvidoEm
        }
      };
    } else if (info.devolvidoParaAlteracao && !stored) {
      nextEtapas = {
        ...(nextEtapas || {}),
        [targetEtapa]: info
      };
    }
  }

  return {
    ...pafWithResolved,
    ...(nextEtapas ? { etapasStatus: nextEtapas } : {}),
    ...(resolvedDevolutivas ? { devolutivasCiencia: resolvedDevolutivas } : {})
  };
}

export function getEtapasAnterioresDevolviveis(paf: ProcessoAdministrativoFiscal): PafEtapaMeta[] {
  return PAF_ETAPAS_META.filter(meta => {
    const info = getEtapaCompletionInfo(paf, meta.id);
    if (!info.concluida) return false;
    // Não faz sentido devolver a própria fase atual (exceto Plenária devolver Voto do Relator)
    if (meta.fasePrincipal === paf.faseAtual && meta.id !== 'ETAPA_VOTO_RELATOR') {
      return false;
    }
    return true;
  });
}

export function executarDevolucaoParaAlteracao(
  paf: ProcessoAdministrativoFiscal,
  params: {
    etapaAlvo: PafEtapaId;
    motivo: string;
    usuario: string;
    setorAtualLabel: string;
  }
): { ok: boolean; error?: string } {
  const motivo = params.motivo.trim();
  if (!motivo) {
    return { ok: false, error: 'Informe a justificativa/motivo da devolução para alteração.' };
  }
  const metaAlvo = PAF_ETAPAS_MAP[params.etapaAlvo];
  if (!metaAlvo) {
    return { ok: false, error: 'Etapa de destino inválida.' };
  }

  const nowStr = new Date().toLocaleString('pt-BR');
  const faseAnterior = paf.faseAtual;
  const faseRestaurada = metaAlvo.fasePrincipal;

  // Se estava arquivado, reabre para Em Trâmite
  if (paf.statusGeral === 'ARQUIVADO' || faseAnterior === 'ARQUIVADO_DEFERIDO' || faseAnterior === 'ARQUIVADO_PAGO') {
    paf.statusGeral = 'EM TRÂMITE';
  }

  const mov = registrarMovimentacaoPAF(paf, {
    setorOrigem: params.setorAtualLabel,
    setorDestino: `${metaAlvo.setorResponsavelLabel} (Devolução p/ Alteração)`,
    faseNova: faseRestaurada,
    situacao: `DEVOLVIDO P/ ALTERAÇÃO (${metaAlvo.modelo || metaAlvo.setorResponsavelLabel})`,
    descricao: `PAF devolvido por ${params.usuario} (${params.setorAtualLabel}) à etapa "${metaAlvo.titulo}" para alteração. Motivo: ${motivo}`,
    usuario: params.usuario,
    etapaId: params.etapaAlvo,
    tipoMovimento: 'DEVOLUCAO_ALTERACAO',
    etapaDevolvidaAlvo: params.etapaAlvo,
    motivoDevolucao: motivo
  });

  const currentStatus = paf.etapasStatus || {};
  const prevTarget = currentStatus[params.etapaAlvo] || getEtapaCompletionInfo(paf, params.etapaAlvo);
  paf.etapasStatus = {
    ...currentStatus,
    [params.etapaAlvo]: {
      ...prevTarget,
      concluida: prevTarget.concluida,
      devolvidoParaAlteracao: true,
      devolucaoMotivo: motivo,
      devolvidoPor: params.usuario,
      devolvidoPorSetor: params.setorAtualLabel,
      devolvidoEm: nowStr
    }
  };

  const solicitanteComps = getCompetenciasDaFaseAtual(faseAnterior, paf);
  const etapaSolicitante = getEtapaIdFromFase(faseAnterior);

  paf.devolucoesAlteracao = [
    {
      id: `dev-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      etapaAlvo: params.etapaAlvo,
      etapaTitulo: metaAlvo.titulo,
      setorOrigem: params.setorAtualLabel,
      setorDestino: metaAlvo.setorResponsavelLabel,
      solicitadoPorCompetencia: solicitanteComps[0],
      etapaSolicitante,
      faseAnterior,
      faseRestaurada,
      motivo,
      usuario: params.usuario,
      dataHora: nowStr
    },
    ...(paf.devolucoesAlteracao || [])
  ];

  adicionarPecaPaginada(paf, {
    codigoAnexo: 'DEVOLUÇÃO',
    titulo: `Termo de Devolução para Alteração — ${metaAlvo.titulo}`,
    conteudoResumo: `Devolvido por ${params.usuario} (${params.setorAtualLabel}) para ${metaAlvo.setorResponsavelLabel}. Motivo: ${motivo} (Mov. #${mov.seq}).`,
    assinadoPor: params.usuario,
    setorResponsavel: params.setorAtualLabel
  });

  return { ok: true };
}

// ==============================================================================
// ETAPA 4: LOOP FECHADO DE DILIGÊNCIA DIGITAL & RETORNO AUTOMÁTICO AO RELATOR
// ETAPA 5: CÓDIGO DE RASTREAMENTO DIGITAL & PAYLOAD PIX EMV DA NOTIFICAÇÃO
// ==============================================================================

export function criarDiligenciaRelatorPAF(
  paf: ProcessoAdministrativoFiscal,
  params: {
    setorDestino: PafDiligenciaSetorDestino;
    setorDestinoId?: string;
    setorDestinoNome?: string;
    questionamento: string;
    solicitadoPor: string;
    solicitadoPorId?: string;
    modeloBHtml?: string;
  }
): { diligencia: PafDiligenciaRelator; mov: MovimentacaoPAF } {
  const nowStr = new Date().toLocaleString('pt-BR');
  const setorLabel = params.setorDestinoNome || getDiligenciaSetorLabel(params.setorDestino);
  const diligencia: PafDiligenciaRelator = {
    id: `dilig-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    pafId: paf.id,
    setorDestino: setorLabel,
    setorDestinoId: params.setorDestinoId,
    setorDestinoNome: setorLabel,
    questionamento: params.questionamento.trim(),
    solicitadoPor: params.solicitadoPor,
    solicitadoPorId: params.solicitadoPorId,
    solicitadoEm: nowStr,
    relatorIdRetorno: paf.conselheiroRelatorId,
    relatorNomeRetorno: paf.conselheiroRelatorNome,
    relatorCpfRetorno: paf.conselheiroRelatorCpf,
    relatorInscricaoRetorno: paf.conselheiroRelatorInscricao,
    status: 'EM_DILIGENCIA_SETORIAL'
  };

  paf.diligenciasRelator = [diligencia, ...(paf.diligenciasRelator || [])];
  paf.diligenciaAtivaId = diligencia.id;
  paf.diligenciasDeterminadas = params.questionamento.trim();
  paf.passoAtual = 6;
  paf.modeloB = {
    ...(paf.modeloB || {}),
    diligenciaSolicitada: true,
    diligenciaDestinoSetor: setorLabel,
    diligenciaMotivo: params.questionamento.trim(),
    diligenciaSolicitadaPor: params.solicitadoPor,
    diligenciaData: toYmd(new Date())
  };

  adicionarPecaPaginada(paf, {
    codigoAnexo: 'DILIGÊNCIA',
    titulo: `Solicitação de Diligência Digital — ${setorLabel}`,
    conteudoResumo: `Requisitada pelo(a) Relator(a) ${params.solicitadoPor} para ${setorLabel}: ${params.questionamento.trim()}`,
    conteudoCompletoHtml: params.modeloBHtml,
    assinadoPor: params.solicitadoPor,
    setorResponsavel: 'Conselheiro Relator'
  });

  // Garante que uma 2ª ou posterior diligência reabra a etapa de diligência setorial
  paf.etapasStatus = {
    ...(paf.etapasStatus || {}),
    ETAPA_DILIGENCIA_SETORIAL: {
      concluida: false,
      devolvidoParaAlteracao: false
    }
  };

  const mov = registrarMovimentacaoPAF(paf, {
    setorOrigem: 'Conselheiro Relator',
    setorDestino: setorLabel,
    faseNova: 'EM_DILIGENCIA_SETORIAL',
    situacao: `EM DILIGÊNCIA SETORIAL (${setorLabel})`,
    descricao: `Diligência digital solicitada por ${params.solicitadoPor} ao setor ${setorLabel}: ${params.questionamento.trim()}`,
    usuario: params.solicitadoPor,
    etapaId: 'ETAPA_DILIGENCIA_SETORIAL',
    tipoMovimento: 'DILIGENCIA'
  });

  return { diligencia, mov };
}

export function responderDiligenciaRelatorPAF(
  paf: ProcessoAdministrativoFiscal,
  params: {
    diligenciaId?: string;
    respostaTexto: string;
    respondidoPor: string;
    anexosResposta?: { nome: string; tamanho: number; tipo: string; url?: string }[];
  }
): { ok: boolean; error?: string; diligencia?: PafDiligenciaRelator; mov?: MovimentacaoPAF } {
  const resposta = params.respostaTexto.trim();
  if (!resposta) {
    return { ok: false, error: 'Informe a resposta/esclarecimento técnico para devolver ao Conselheiro Relator.' };
  }

  const list = Array.isArray(paf.diligenciasRelator) ? [...paf.diligenciasRelator] : [];
  const targetIdx = list.findIndex(d =>
    params.diligenciaId ? d.id === params.diligenciaId : d.id === paf.diligenciaAtivaId || d.status === 'EM_DILIGENCIA_SETORIAL'
  );
  if (targetIdx < 0) {
    return { ok: false, error: 'Nenhuma diligência ativa encontrada para resposta.' };
  }

  const current = list[targetIdx];
  const nowStr = new Date().toLocaleString('pt-BR');
  const updatedDilig: PafDiligenciaRelator = {
    ...current,
    status: 'RESPONDIDA_DEVOLVIDA',
    respostaTexto: resposta,
    respondidoPor: params.respondidoPor,
    respondidoEm: nowStr,
    anexosResposta: params.anexosResposta?.length ? params.anexosResposta : current.anexosResposta
  };
  list[targetIdx] = updatedDilig;

  // Preserva integralmente o mesmo Conselheiro Relator
  if (updatedDilig.relatorIdRetorno && !paf.conselheiroRelatorId) paf.conselheiroRelatorId = updatedDilig.relatorIdRetorno;
  if (updatedDilig.relatorNomeRetorno && !paf.conselheiroRelatorNome) paf.conselheiroRelatorNome = updatedDilig.relatorNomeRetorno;
  if (updatedDilig.relatorCpfRetorno && !paf.conselheiroRelatorCpf) paf.conselheiroRelatorCpf = updatedDilig.relatorCpfRetorno;
  if (updatedDilig.relatorInscricaoRetorno && !paf.conselheiroRelatorInscricao) {
    paf.conselheiroRelatorInscricao = updatedDilig.relatorInscricaoRetorno;
  }

  paf.diligenciasRelator = list;
  paf.diligenciaAtivaId = undefined;
  paf.passoAtual = 6;

  const setorLabel = getDiligenciaSetorLabel(updatedDilig.setorDestino);
  const relatorLabel = paf.conselheiroRelatorNome || updatedDilig.relatorNomeRetorno || 'Conselheiro Relator';

  adicionarPecaPaginada(paf, {
    codigoAnexo: 'RESP. DILIG.',
    titulo: `Resposta de Diligência Digital — ${setorLabel}`,
    conteudoResumo: `Questionamento: "${updatedDilig.questionamento}". Resposta (${params.respondidoPor}): ${resposta}. Devolvido automaticamente para ${relatorLabel}.`,
    assinadoPor: params.respondidoPor,
    setorResponsavel: setorLabel,
    anexosArquivos: params.anexosResposta
  });

  const mov = registrarMovimentacaoPAF(paf, {
    setorOrigem: setorLabel,
    setorDestino: `Conselheiro Relator (${relatorLabel} — Devolução Automática)`,
    faseNova: 'AGUARDANDO_PLENARIA',
    situacao: 'DILIGÊNCIA RESPONDIDA (DEVOLVIDA AO RELATOR)',
    descricao: `Diligência respondida por ${params.respondidoPor} (${setorLabel}) com status RESPONDIDA_DEVOLVIDA e retorno automático para a caixa de ${relatorLabel}.`,
    usuario: params.respondidoPor,
    etapaId: 'ETAPA_DILIGENCIA_SETORIAL',
    tipoMovimento: 'DILIGENCIA'
  });

  markEtapaConcluida(paf, {
    etapaId: 'ETAPA_DILIGENCIA_SETORIAL',
    usuario: params.respondidoPor,
    setorOrigem: setorLabel,
    encaminhadoParaSetor: `Conselheiro Relator (${relatorLabel})`,
    encaminhadoParaCompetencia: 'CONSELHEIRO',
    faseDestino: 'AGUARDANDO_PLENARIA',
    movSeq: mov.seq,
    skipAutoDevolutiva: true
  });

  registrarDevolutivaPendenteCiencia(paf, {
    tipo: 'DILIGENCIA_RELATOR',
    titulo: `Retorno de Diligência Digital (${setorLabel})`,
    setorOrigem: setorLabel,
    setorDestino: `Conselheiro Relator (${relatorLabel})`,
    destinoCompetencia: 'CONSELHEIRO',
    solicitanteCompetencia: 'CONSELHEIRO',
    etapaOrigem: 'ETAPA_DILIGENCIA_SETORIAL',
    etapaDestino: 'ETAPA_VOTO_RELATOR',
    solicitacaoOriginal: updatedDilig.questionamento,
    respostaTexto: resposta,
    respondidoPor: params.respondidoPor,
    respondidoEm: nowStr,
    diligenciaId: updatedDilig.id
  });

  return { ok: true, diligencia: updatedDilig, mov };
}

export function gerarCodigoRastreamentoNotificacaoPAF(paf: ProcessoAdministrativoFiscal): string {
  if (paf.codigoRastreamentoNotificacao) return paf.codigoRastreamentoNotificacao;
  const ano = paf.anoProcesso || new Date().getFullYear();
  const seq = String(paf.sequencialNumero || 1).padStart(4, '0');
  let hash = 2166136261;
  const seed = `${paf.id || paf.numeroProcessoFisc}-${paf.empresaCnpj}-${paf.numeroAutoInfracao}`;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).toUpperCase().slice(0, 4).padStart(4, '0');
  return `RDT-CRF-${ano}-${seq}-${suffix}`;
}

function pixTlv(id: string, val: string): string {
  const v = val.slice(0, 99);
  return `${id}${String(v.length).padStart(2, '0')}${v}`;
}

function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function gerarQrCodePixPayloadPAF(
  paf: ProcessoAdministrativoFiscal,
  council: Partial<CouncilConfig>
): string {
  if (paf.qrCodePixPayload) return paf.qrCodePixPayload;
  const chavePix = (council.cnpj || '04215984000177').replace(/\D/g, '') || '04215984000177';
  const nomeRecebedor = normText(council.sigla || 'CRFAM').slice(0, 25) || 'CRFAM';
  const cidade = normText(council.cidadeSede || 'MANAUS').slice(0, 15) || 'MANAUS';
  const valor = Number(paf.valorMulta || council.pafValorMulta1 || 880).toFixed(2);
  const txid = (`PAF${paf.anoProcesso || 2026}${String(paf.sequencialNumero || 1).padStart(4, '0')}`)
    .replace(/[^A-Z0-9]/gi, '')
    .slice(0, 25);

  const merchantAccountInfo = pixTlv('00', 'br.gov.bcb.pix') + pixTlv('01', chavePix);
  const additionalData = pixTlv('05', txid || 'PAFSIGCON');
  const body =
    pixTlv('00', '01') +
    pixTlv('26', merchantAccountInfo) +
    pixTlv('52', '0000') +
    pixTlv('53', '986') +
    pixTlv('54', valor) +
    pixTlv('58', 'BR') +
    pixTlv('59', nomeRecebedor) +
    pixTlv('60', cidade) +
    pixTlv('62', additionalData) +
    '6304';

  return body + crc16Ccitt(body);
}

// ==============================================================================
// RESOLUÇÃO HUMANIZADA DE SETOR ATUAL, RESPONSÁVEL (RELATOR/FUNCI/DIRETOR) E FLUXO SIMPLIFICADO
// ==============================================================================

export type PafSetorAtualCodigo =
  | 'FISCALIZACAO'
  | 'DIRETORIA'
  | 'CONSELHEIRO'
  | 'SECRETARIA_PLENARIO'
  | 'JURIDICO'
  | 'TESOURARIA'
  | 'CADASTRO'
  | 'ARQUIVO';

export interface PafSetorAtualInfo {
  setor: string;
  acaoCurta: string;
  codigoSetor: PafSetorAtualCodigo;
  dotClass: string;
  chipClass: string;
}

export function resolveSetorAtualPAF(paf: ProcessoAdministrativoFiscal): PafSetorAtualInfo {
  const activeDilig =
    paf.faseAtual === 'EM_DILIGENCIA_SETORIAL' ? getActiveDiligenciaPaf(paf) : undefined;

  if (paf.faseAtual === 'EM_DILIGENCIA_SETORIAL') {
    const comp = getDiligenciaTargetCompetencia(activeDilig?.setorDestino);
    const label = getDiligenciaSetorLabel(activeDilig?.setorDestino);
    const colorMap: Record<PafCompetenciaSetor, { dot: string; chip: string; codigo: PafSetorAtualCodigo }> = {
      FISCALIZACAO: { dot: 'bg-sky-500', chip: 'bg-sky-50 text-sky-900 border-sky-200', codigo: 'FISCALIZACAO' },
      JURIDICO: { dot: 'bg-purple-500', chip: 'bg-purple-50 text-purple-900 border-purple-200', codigo: 'JURIDICO' },
      TESOURARIA: { dot: 'bg-rose-500', chip: 'bg-rose-50 text-rose-900 border-rose-200', codigo: 'TESOURARIA' },
      CADASTRO: { dot: 'bg-cyan-500', chip: 'bg-cyan-50 text-cyan-900 border-cyan-200', codigo: 'CADASTRO' },
      SECRETARIA_PLENARIO: { dot: 'bg-violet-500', chip: 'bg-violet-50 text-violet-900 border-violet-200', codigo: 'SECRETARIA_PLENARIO' },
      DIRETORIA: { dot: 'bg-amber-500', chip: 'bg-amber-50 text-amber-900 border-amber-200', codigo: 'DIRETORIA' },
      CONSELHEIRO: { dot: 'bg-indigo-500', chip: 'bg-indigo-50 text-indigo-900 border-indigo-200', codigo: 'CONSELHEIRO' }
    };
    const palette = colorMap[comp];
    return {
      setor: label,
      acaoCurta: 'Respondendo diligência do Relator',
      codigoSetor: palette.codigo,
      dotClass: palette.dot,
      chipClass: palette.chip
    };
  }

  switch (paf.faseAtual) {
    case 'PRAZO_DEFESA':
      return {
        setor: 'Fiscalização / Protocolo',
        acaoCurta: 'Aguardando defesa da empresa (5 dias)',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-sky-500',
        chipClass: 'bg-sky-50 text-sky-900 border-sky-200'
      };
    case 'AGUARDANDO_INSTRUCAO': {
      const emDiligenciaDir = paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA';
      return {
        setor: 'Fiscalização (DEFIS)',
        acaoCurta: emDiligenciaDir
          ? 'Responder diligência solicitada pela Diretoria'
          : 'Conferência e instrução do processo',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-sky-500',
        chipClass: 'bg-sky-50 text-sky-900 border-sky-200'
      };
    }
    case 'AGUARDANDO_AD_REFERENDUM':
      return {
        setor: 'Diretoria Executiva',
        acaoCurta: 'Decisão Ad Referendum (sem defesa)',
        codigoSetor: 'DIRETORIA',
        dotClass: 'bg-amber-500',
        chipClass: 'bg-amber-50 text-amber-900 border-amber-200'
      };
    case 'AGUARDANDO_PARECER_JURIDICO':
      return {
        setor: 'Setor Jurídico',
        acaoCurta: 'Elaborando parecer jurídico',
        codigoSetor: 'JURIDICO',
        dotClass: 'bg-purple-500',
        chipClass: 'bg-purple-50 text-purple-900 border-purple-200'
      };
    case 'AGUARDANDO_RELATOR_DIRETORIA': {
      const aposDiligencia =
        paf.modeloC?.diretoriaDecisao === 'BAIXAR_DILIGENCIA' ||
        Boolean(paf.modeloC?.respostaDiligenciaFiscalizacao);
      return {
        setor: 'Diretoria Executiva',
        acaoCurta: aposDiligencia
          ? 'Diligência atendida — designar Conselheiro Relator'
          : 'Designar Conselheiro Relator',
        codigoSetor: 'DIRETORIA',
        dotClass: 'bg-amber-500',
        chipClass: 'bg-amber-50 text-amber-900 border-amber-200'
      };
    }
    case 'AGUARDANDO_PLENARIA': {
      const votoJaEmitido = Boolean(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto);
      if (!votoJaEmitido) {
        return {
          setor: 'Relatoria (Conselheiro)',
          acaoCurta: paf.conselheiroRelatorNome
            ? 'Elaborando relatório e voto'
            : 'Aguardando voto do relator',
          codigoSetor: 'CONSELHEIRO',
          dotClass: 'bg-indigo-500',
          chipClass: 'bg-indigo-50 text-indigo-900 border-indigo-200'
        };
      }
      return {
        setor: 'Plenário / Secretaria',
        acaoCurta: 'Pronto para julgamento em Plenária',
        codigoSetor: 'SECRETARIA_PLENARIO',
        dotClass: 'bg-violet-500',
        chipClass: 'bg-violet-50 text-violet-900 border-violet-200'
      };
    }
    case 'AGUARDANDO_NOTIFICACAO_MULTA':
      return {
        setor: 'Fiscalização (DEFIS)',
        acaoCurta: 'Emitir Auto de Multa e Notificação',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-sky-500',
        chipClass: 'bg-sky-50 text-sky-900 border-sky-200'
      };
    case 'AGUARDANDO_AR_NOTIFICACAO':
      return {
        setor: 'Secretaria / Fiscalização',
        acaoCurta: 'Aguardando comprovante de entrega (AR)',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-sky-500',
        chipClass: 'bg-sky-50 text-sky-900 border-sky-200'
      };
    case 'PRAZO_RECURSO_CFF':
      return {
        setor: 'Fiscalização / Protocolo',
        acaoCurta: 'Prazo de 15 dias para recurso ao CFF',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-sky-500',
        chipClass: 'bg-sky-50 text-sky-900 border-sky-200'
      };
    case 'RECURSO_CFF_PROTOCOLADO':
      return {
        setor: 'Fiscalização / CFF',
        acaoCurta: paf.recursoCffDataRemessa ? 'Em análise no CFF' : 'Preparar remessa ao CFF',
        codigoSetor: 'FISCALIZACAO',
        dotClass: 'bg-cyan-500',
        chipClass: 'bg-cyan-50 text-cyan-900 border-cyan-200'
      };
    case 'EM_COBRANCA_TESOURARIA':
      return {
        setor: 'Tesouraria / Financeiro',
        acaoCurta: 'Cobrança / acompanhamento de boleto',
        codigoSetor: 'TESOURARIA',
        dotClass: 'bg-rose-500',
        chipClass: 'bg-rose-50 text-rose-900 border-rose-200'
      };
    case 'DIVIDA_ATIVA_JURIDICO':
      return {
        setor: 'Setor Jurídico',
        acaoCurta: paf.modeloG?.acaoExecucaoNumero
          ? 'Execução fiscal em andamento'
          : 'Inscrição em Dívida Ativa (CDA)',
        codigoSetor: 'JURIDICO',
        dotClass: 'bg-purple-500',
        chipClass: 'bg-purple-50 text-purple-900 border-purple-200'
      };
    case 'ARQUIVADO_DEFERIDO':
      return {
        setor: 'Arquivo Digital',
        acaoCurta: 'Processo encerrado (defesa aceita)',
        codigoSetor: 'ARQUIVO',
        dotClass: 'bg-emerald-500',
        chipClass: 'bg-emerald-50 text-emerald-900 border-emerald-200'
      };
    case 'ARQUIVADO_PAGO':
      return {
        setor: 'Arquivo Digital',
        acaoCurta: 'Processo encerrado (multa quitada)',
        codigoSetor: 'ARQUIVO',
        dotClass: 'bg-emerald-500',
        chipClass: 'bg-emerald-50 text-emerald-900 border-emerald-200'
      };
  }
}

export type PafResponsavelPapel =
  | 'Relator'
  | 'Diretor'
  | 'Funcionário'
  | 'Fiscal'
  | 'Jurídico'
  | 'Financeiro'
  | 'Aguardando';

export interface PafResponsavelAtualInfo {
  nome: string;
  papel: PafResponsavelPapel;
  contexto?: string;
  badgeClass: string;
}

const ROLE_BADGE_MAP: Record<PafResponsavelPapel, string> = {
  Relator: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  Diretor: 'bg-amber-50 text-amber-800 border-amber-200',
  Funcionário: 'bg-slate-100 text-slate-800 border-slate-200',
  Fiscal: 'bg-sky-50 text-sky-800 border-sky-200',
  Jurídico: 'bg-purple-50 text-purple-800 border-purple-200',
  Financeiro: 'bg-rose-50 text-rose-800 border-rose-200',
  Aguardando: 'bg-slate-50 text-slate-600 border-slate-200'
};

function isInternalStaffUserName(raw?: string): boolean {
  const n = normText(raw);
  if (!n) return false;
  if (
    n === 'SISTEMA' ||
    n.includes('PORTAL DA EMPRESA') ||
    n.includes('EMPRESA AUTUADA') ||
    n.includes('AUTOATENDIMENTO') ||
    n.includes('USUARIO SIGCON')
  ) {
    return false;
  }
  return true;
}

export function resolveResponsavelAtualPAF(
  paf: ProcessoAdministrativoFiscal,
  diretoriaAtiva?: { presidente?: string; vicePresidente?: string; secretarioGeral?: string; tesoureiro?: string }
): PafResponsavelAtualInfo {
  const movsDesc = [...(paf.movimentacoes || [])].sort((a, b) => (b.seq || 0) - (a.seq || 0));
  const lastInternalUser = movsDesc.find(m => isInternalStaffUserName(m.usuario))?.usuario;
  const relatorNome = (paf.conselheiroRelatorNome || paf.modeloC?.conselheiroRelatorNome || paf.modeloD?.conselheiroRelatorNome || '').trim();
  const diretorNome = (
    paf.modeloC?.diretorAssinanteNome ||
    paf.modeloA?.assinadoPor ||
    paf.modeloA?.presidenteNome ||
    paf.modeloE?.presidenteNome ||
    diretoriaAtiva?.presidente ||
    ''
  ).trim();

  if (paf.faseAtual === 'EM_DILIGENCIA_SETORIAL') {
    const dil = getActiveDiligenciaPaf(paf);
    const comp = getDiligenciaTargetCompetencia(dil?.setorDestino);
    const setorLabel = getDiligenciaSetorLabel(dil?.setorDestino);
    const relatorRef = dil?.relatorNomeRetorno || relatorNome;
    const contextStr = relatorRef ? `Relator: ${relatorRef}` : 'Diligência solicitada';

    if (comp === 'FISCALIZACAO') {
      const staff = (paf.instruidoPor || paf.fiscalNome || '').trim();
      return {
        nome: staff || setorLabel,
        papel: paf.instruidoPor ? 'Funcionário' : staff ? 'Fiscal' : 'Funcionário',
        contexto: contextStr,
        badgeClass: ROLE_BADGE_MAP[paf.instruidoPor ? 'Funcionário' : staff ? 'Fiscal' : 'Funcionário']
      };
    }
    if (comp === 'JURIDICO') {
      const staff = (paf.parecerJuridicoResponsavel || paf.modeloG?.procuradorResponsavel || '').trim();
      return {
        nome: staff || setorLabel,
        papel: 'Jurídico',
        contexto: contextStr,
        badgeClass: ROLE_BADGE_MAP.Jurídico
      };
    }
    if (comp === 'TESOURARIA') {
      const staff = (paf.modeloG?.tesoureiroResponsavel || paf.confissaoDividaResponsavel || '').trim();
      return {
        nome: staff || setorLabel,
        papel: 'Financeiro',
        contexto: contextStr,
        badgeClass: ROLE_BADGE_MAP.Financeiro
      };
    }
    return {
      nome: setorLabel,
      papel: 'Funcionário',
      contexto: contextStr,
      badgeClass: ROLE_BADGE_MAP.Funcionário
    };
  }

  switch (paf.faseAtual) {
    case 'AGUARDANDO_PLENARIA': {
      const votoEmitido = Boolean(paf.modeloD?.votoFundamentacao || paf.votoRelatorTexto);
      if (!votoEmitido) {
        if (relatorNome) {
          return {
            nome: relatorNome,
            papel: 'Relator',
            contexto: paf.folhaVotoNumero ? `Voto nº ${paf.folhaVotoNumero}` : 'Elaborando voto',
            badgeClass: ROLE_BADGE_MAP.Relator
          };
        }
        return {
          nome: 'Aguardando Relator',
          papel: 'Aguardando',
          contexto: 'Sem relator designado',
          badgeClass: ROLE_BADGE_MAP.Aguardando
        };
      }
      if (relatorNome) {
        return {
          nome: relatorNome,
          papel: 'Relator',
          contexto: 'Voto pronto · Em pauta no Plenário',
          badgeClass: ROLE_BADGE_MAP.Relator
        };
      }
      return {
        nome: diretorNome || 'Secretaria do Plenário',
        papel: diretorNome ? 'Diretor' : 'Funcionário',
        contexto: 'Pauta de julgamento',
        badgeClass: ROLE_BADGE_MAP[diretorNome ? 'Diretor' : 'Funcionário']
      };
    }
    case 'AGUARDANDO_AD_REFERENDUM':
      return {
        nome: (paf.modeloA?.assinadoPor || diretorNome || 'Presidência / Diretoria').trim(),
        papel: 'Diretor',
        contexto: 'Aguardando decisão Ad Referendum',
        badgeClass: ROLE_BADGE_MAP.Diretor
      };
    case 'AGUARDANDO_RELATOR_DIRETORIA':
      return {
        nome: (diretorNome || 'Diretoria Executiva').trim(),
        papel: 'Diretor',
        contexto: 'Para designar Relator',
        badgeClass: ROLE_BADGE_MAP.Diretor
      };
    case 'AGUARDANDO_PARECER_JURIDICO':
    case 'DIVIDA_ATIVA_JURIDICO': {
      const jurNome = (
        paf.modeloG?.procuradorResponsavel ||
        paf.parecerJuridicoResponsavel ||
        movsDesc.find(m => normText(m.setorOrigem).includes('JURID') && isInternalStaffUserName(m.usuario))?.usuario ||
        ''
      ).trim();
      return {
        nome: jurNome || 'Setor Jurídico (Fila)',
        papel: 'Jurídico',
        contexto: paf.modeloG?.cdaNumero ? `CDA ${paf.modeloG.cdaNumero}` : 'Procuradoria',
        badgeClass: ROLE_BADGE_MAP.Jurídico
      };
    }
    case 'EM_COBRANCA_TESOURARIA': {
      const finNome = (
        paf.modeloG?.tesoureiroResponsavel ||
        paf.confissaoDividaResponsavel ||
        movsDesc.find(m => normText(m.setorOrigem).includes('TESOUR') && isInternalStaffUserName(m.usuario))?.usuario ||
        ''
      ).trim();
      return {
        nome: finNome || 'Tesouraria (Fila)',
        papel: 'Financeiro',
        contexto: paf.modeloG?.boletoNumero ? `Boleto ${paf.modeloG.boletoNumero}` : 'Cobrança administrativa',
        badgeClass: ROLE_BADGE_MAP.Financeiro
      };
    }
    case 'ARQUIVADO_DEFERIDO': {
      const arquivador = (
        paf.modeloE?.emitidoPor ||
        paf.modeloA?.assinadoPor ||
        relatorNome ||
        lastInternalUser ||
        paf.fiscalNome ||
        'Plenário'
      ).trim();
      const papel: PafResponsavelPapel = relatorNome ? 'Relator' : paf.modeloA?.assinadoPor ? 'Diretor' : 'Funcionário';
      return {
        nome: arquivador,
        papel,
        contexto: paf.dataArquivamento ? `Arquivado em ${paf.dataArquivamento}` : 'Deferido',
        badgeClass: ROLE_BADGE_MAP[papel]
      };
    }
    case 'ARQUIVADO_PAGO': {
      const finArquiv = (paf.modeloG?.tesoureiroResponsavel || lastInternalUser || 'Tesouraria').trim();
      return {
        nome: finArquiv,
        papel: 'Financeiro',
        contexto: paf.boletoDataPagamento ? `Pago em ${ymdToBr(paf.boletoDataPagamento)}` : 'Multa quitada',
        badgeClass: ROLE_BADGE_MAP.Financeiro
      };
    }
    case 'PRAZO_DEFESA': {
      const fisc = (paf.fiscalNome || lastInternalUser || 'Fiscalização').trim();
      return {
        nome: fisc,
        papel: 'Fiscal',
        contexto: 'Fiscal autuante',
        badgeClass: ROLE_BADGE_MAP.Fiscal
      };
    }
    default: {
      // AGUARDANDO_INSTRUCAO, AGUARDANDO_NOTIFICACAO_MULTA, AGUARDANDO_AR_NOTIFICACAO, PRAZO_RECURSO_CFF, RECURSO_CFF_PROTOCOLADO
      const funci = (
        paf.instruidoPor ||
        paf.modeloG?.fiscalResponsavel ||
        paf.modeloF?.emitidoPor ||
        lastInternalUser ||
        ''
      ).trim();
      if (funci && normText(funci) !== normText(paf.fiscalNome)) {
        return {
          nome: funci,
          papel: 'Funcionário',
          contexto: paf.fiscalNome ? `Fiscal: ${paf.fiscalNome}` : 'Fiscalização / Apoio',
          badgeClass: ROLE_BADGE_MAP.Funcionário
        };
      }
      const fisc = (funci || paf.fiscalNome || 'Equipe de Fiscalização').trim();
      return {
        nome: fisc,
        papel: 'Fiscal',
        contexto: paf.defesaPendenteAcao ? 'Defesa aguardando conferência' : 'Tramitação DEFIS',
        badgeClass: ROLE_BADGE_MAP.Fiscal
      };
    }
  }
}

export interface PafMacroEtapaInfo {
  etapaNumero: 1 | 2 | 3 | 4 | 5;
  totalEtapas: 5;
  titulo: string;
  resumoSimples: string;
  passoDetalhado: number;
  barColorClass: string;
  textColorClass: string;
}

export const PAF_MACRO_ETAPAS: {
  numero: 1 | 2 | 3 | 4 | 5;
  titulo: string;
  descricao: string;
}[] = [
  { numero: 1, titulo: '1. Autuação e Defesa', descricao: 'Empresa tem 5 dias para apresentar defesa' },
  { numero: 2, titulo: '2. Conferência Técnica', descricao: 'Fiscalização confere prazos e reincidência' },
  { numero: 3, titulo: '3. Diretoria e Julgamento', descricao: 'Designação de Relator, voto e decisão do Plenário' },
  { numero: 4, titulo: '4. Multa, Recurso e Cobrança', descricao: 'Notificação, prazo CFF, boleto ou dívida ativa' },
  { numero: 5, titulo: '5. Concluído', descricao: 'Processo encerrado por deferimento ou pagamento' }
];

export function getMacroEtapaPAF(paf: ProcessoAdministrativoFiscal): PafMacroEtapaInfo {
  const passoDetalhado = resolvePassoAtualPAF(paf);
  switch (paf.faseAtual) {
    case 'PRAZO_DEFESA':
      return {
        etapaNumero: 1,
        totalEtapas: 5,
        titulo: 'Autuação e Defesa',
        resumoSimples: 'Auto lavrado — aguardando manifestação da empresa',
        passoDetalhado,
        barColorClass: 'bg-sky-500',
        textColorClass: 'text-sky-800'
      };
    case 'AGUARDANDO_INSTRUCAO':
    case 'AGUARDANDO_PARECER_JURIDICO':
      return {
        etapaNumero: 2,
        totalEtapas: 5,
        titulo: 'Conferência Técnica',
        resumoSimples:
          paf.faseAtual === 'AGUARDANDO_PARECER_JURIDICO'
            ? 'Em análise pelo Setor Jurídico'
            : 'Fiscalização conferindo defesa e histórico',
        passoDetalhado,
        barColorClass: 'bg-indigo-500',
        textColorClass: 'text-indigo-800'
      };
    case 'AGUARDANDO_AD_REFERENDUM':
    case 'AGUARDANDO_RELATOR_DIRETORIA':
    case 'EM_DILIGENCIA_SETORIAL':
    case 'AGUARDANDO_PLENARIA':
      return {
        etapaNumero: 3,
        totalEtapas: 5,
        titulo: 'Diretoria e Julgamento',
        resumoSimples:
          paf.faseAtual === 'AGUARDANDO_RELATOR_DIRETORIA'
            ? 'Diretoria escolhendo o Conselheiro Relator'
            : paf.faseAtual === 'AGUARDANDO_AD_REFERENDUM'
            ? 'Decisão rápida da Diretoria (sem defesa)'
            : paf.faseAtual === 'EM_DILIGENCIA_SETORIAL'
            ? 'Setor respondendo dúvida do Relator'
            : 'Em análise pelo Relator / Plenário',
        passoDetalhado,
        barColorClass: 'bg-amber-500',
        textColorClass: 'text-amber-800'
      };
    case 'AGUARDANDO_NOTIFICACAO_MULTA':
    case 'AGUARDANDO_AR_NOTIFICACAO':
    case 'PRAZO_RECURSO_CFF':
    case 'RECURSO_CFF_PROTOCOLADO':
    case 'EM_COBRANCA_TESOURARIA':
    case 'DIVIDA_ATIVA_JURIDICO':
      return {
        etapaNumero: 4,
        totalEtapas: 5,
        titulo: 'Multa e Cobrança',
        resumoSimples:
          paf.faseAtual === 'EM_COBRANCA_TESOURARIA'
            ? 'Boleto emitido na Tesouraria'
            : paf.faseAtual === 'DIVIDA_ATIVA_JURIDICO'
            ? 'Cobrança judicial / Dívida Ativa'
            : 'Notificação, AR ou prazo de recurso ao CFF',
        passoDetalhado,
        barColorClass: 'bg-rose-500',
        textColorClass: 'text-rose-800'
      };
    case 'ARQUIVADO_DEFERIDO':
    case 'ARQUIVADO_PAGO':
      return {
        etapaNumero: 5,
        totalEtapas: 5,
        titulo: 'Concluído',
        resumoSimples: paf.faseAtual === 'ARQUIVADO_PAGO' ? 'Multa quitada integralmente' : 'Defesa/Recurso aceito',
        passoDetalhado,
        barColorClass: 'bg-emerald-500',
        textColorClass: 'text-emerald-800'
      };
  }
}

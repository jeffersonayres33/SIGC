import {
  Empresa,
  TermoFiscalizacao,
  PerfilAssistenciaNumero,
  PerfilAssistenciaResultado
} from '../types';

export interface CalculoPerfilOptions {
  meses?: number | null;
  dataInicio?: string;
  dataFim?: string;
  todoPeriodo?: boolean;
  referenceDate?: Date;
}

const normText = (val?: string) =>
  (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

export const parseTermoDate = (termo: TermoFiscalizacao): Date | null => {
  const raw = (termo.dataFiscalizacao || termo.dataHora || '').trim();
  if (!raw) return null;

  const brMatch = raw.match(/(\d{2})\/(\d{2})\/(\d{4})(?:[\sT]+(\d{2}):(\d{2}))?/);
  if (brMatch) {
    return new Date(
      Number(brMatch[3]),
      Number(brMatch[2]) - 1,
      Number(brMatch[1]),
      Number(brMatch[4] || 12),
      Number(brMatch[5] || 0),
      0
    );
  }

  const isoMatch = raw.match(/(\d{4})-(\d{2})-(\d{2})(?:[\sT]+(\d{2}):(\d{2}))?/);
  if (isoMatch) {
    return new Date(
      Number(isoMatch[1]),
      Number(isoMatch[2]) - 1,
      Number(isoMatch[3]),
      Number(isoMatch[4] || 12),
      Number(isoMatch[5] || 0),
      0
    );
  }

  return null;
};

export const getTermosDaEmpresa = (
  empresa: Empresa,
  allTermos: TermoFiscalizacao[]
): TermoFiscalizacao[] => {
  const empCnpjDigits = (empresa.cnpj || '').replace(/\D/g, '');
  return allTermos.filter(t => {
    if (t.empresaId === empresa.id) return true;
    if (!empCnpjDigits) return false;
    const tCnpj = (t.cnpj || '').replace(/\D/g, '');
    const tEmpCnpj = (t.empresaCnpj || '').replace(/\D/g, '');
    return tCnpj === empCnpjDigits || tEmpCnpj === empCnpjDigits;
  });
};

export const classificarPresencaTermo = (
  termo: TermoFiscalizacao
): 'PRESENTE' | 'AUSENTE' | 'OUTRO' => {
  const rtSit = normText(termo.rtSituacao);
  if (rtSit === 'PRESENTE') return 'PRESENTE';
  if (rtSit === 'AUSENTE') return 'AUSENTE';

  if (rtSit === 'FECHADO' || normText(termo.encontrava) === 'FECHADA') {
    return 'OUTRO';
  }

  if (rtSit) {
    if (
      rtSit.includes('NAO POSSUI') ||
      rtSit.includes('FORA DO HAT') ||
      termo.autuacaoAusente
    ) {
      return 'AUSENTE';
    }
  }

  if (termo.presencaRT === true || termo.rtPresente === true) {
    return 'PRESENTE';
  }
  if (termo.presencaRT === false || termo.rtPresente === false || termo.autuacaoAusente) {
    return 'AUSENTE';
  }

  return 'OUTRO';
};

export const getPerfilStyleMeta = (perfil: PerfilAssistenciaNumero) => {
  switch (perfil) {
    case 1:
      return {
        label: 'Perfil 1',
        criterio: '66% a 100% de presença',
        badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
        cardClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-950',
        barClass: 'bg-emerald-600',
        accentText: 'text-emerald-700'
      };
    case 2:
      return {
        label: 'Perfil 2',
        criterio: '41% a 65% de presença',
        badgeClass: 'bg-blue-100 text-blue-800 border-blue-300',
        cardClass: 'bg-blue-50/70 border-blue-200 text-blue-950',
        barClass: 'bg-blue-600',
        accentText: 'text-blue-700'
      };
    case 3:
      return {
        label: 'Perfil 3',
        criterio: '0% a 40% de presença',
        badgeClass: 'bg-amber-100 text-amber-900 border-amber-300',
        cardClass: 'bg-amber-50/70 border-amber-200 text-amber-950',
        barClass: 'bg-amber-500',
        accentText: 'text-amber-700'
      };
    case 4:
      return {
        label: 'Perfil 4',
        criterio: 'Nº de inspeções ≤ 3',
        badgeClass: 'bg-indigo-100 text-indigo-800 border-indigo-300',
        cardClass: 'bg-indigo-50/70 border-indigo-200 text-indigo-950',
        barClass: 'bg-indigo-600',
        accentText: 'text-indigo-700'
      };
    case 5:
    default:
      return {
        label: 'Perfil 5',
        criterio: 'Empresa Irregular ou Ilegal',
        badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
        cardClass: 'bg-rose-50/80 border-rose-300 text-rose-950',
        barClass: 'bg-rose-600',
        accentText: 'text-rose-700'
      };
  }
};

const toIsoDateOnly = (d: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export const calcularPerfilAssistencia = (
  empresa: Empresa,
  termosOuTodos: TermoFiscalizacao[],
  options: CalculoPerfilOptions = {}
): PerfilAssistenciaResultado => {
  const {
    meses = 24,
    dataInicio,
    dataFim,
    todoPeriodo = false,
    referenceDate = new Date()
  } = options;

  let startBound: Date | null = null;
  let endBound: Date | null = null;
  let periodoLabel = 'Últimos 24 meses';

  if (todoPeriodo) {
    periodoLabel = 'Todo o Histórico';
  } else if (dataInicio || dataFim) {
    if (dataInicio) {
      const [y, m, d] = dataInicio.split('-').map(Number);
      startBound = new Date(y, m - 1, d, 0, 0, 0);
    }
    if (dataFim) {
      const [y, m, d] = dataFim.split('-').map(Number);
      endBound = new Date(y, m - 1, d, 23, 59, 59, 999);
    }
    const fmt = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '...');
    periodoLabel = `${fmt(dataInicio)} a ${fmt(dataFim)}`;
  } else {
    const qtdMeses = meses && meses > 0 ? meses : 24;
    endBound = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth(),
      referenceDate.getDate(),
      23,
      59,
      59,
      999
    );
    startBound = new Date(
      referenceDate.getFullYear(),
      referenceDate.getMonth() - qtdMeses,
      referenceDate.getDate(),
      0,
      0,
      0,
      0
    );
    periodoLabel = `Últimos ${qtdMeses} meses`;
  }

  const termosDaEmpresa = getTermosDaEmpresa(empresa, termosOuTodos);
  const termosNoPeriodo = termosDaEmpresa
    .filter(t => {
      if (todoPeriodo) return true;
      const dt = parseTermoDate(t);
      if (!dt) return false;
      if (startBound && dt < startBound) return false;
      if (endBound && dt > endBound) return false;
      return true;
    })
    .sort((a, b) => {
      const da = parseTermoDate(a)?.getTime() || 0;
      const db = parseTermoDate(b)?.getTime() || 0;
      return db - da;
    });

  let presentes = 0;
  let ausentes = 0;
  let outros = 0;

  termosNoPeriodo.forEach(t => {
    const cls = classificarPresencaTermo(t);
    if (cls === 'PRESENTE') presentes += 1;
    else if (cls === 'AUSENTE') ausentes += 1;
    else outros += 1;
  });

  const totalInspecoes = termosNoPeriodo.length;
  const baseCalculo = presentes + ausentes;
  const percentualPresenca =
    baseCalculo > 0 ? Math.round((presentes / baseCalculo) * 100) : 0;

  const condNorm = normText(empresa.condicao);
  const sitNorm = normText(empresa.situacao);
  const ehIrregularOuIlegal =
    condNorm === 'IRREGULAR' ||
    condNorm === 'ILEGAL' ||
    sitNorm === 'IRREGULAR' ||
    sitNorm === 'ILEGAL';

  let perfil: PerfilAssistenciaNumero;
  let perfilTitulo: string;
  let perfilDescricao: string;

  if (ehIrregularOuIlegal) {
    perfil = 5;
    perfilTitulo = 'Perfil 5 • Irregular / Ilegal';
    perfilDescricao = `Estabelecimento em condição ${empresa.condicao || empresa.situacao}.`;
  } else if (totalInspecoes <= 3) {
    perfil = 4;
    perfilTitulo = 'Perfil 4 • Até 3 Inspeções';
    perfilDescricao = `Possui ${totalInspecoes} inspeção(ões) no período (≤ 3 inspeções).`;
  } else if (percentualPresenca >= 66) {
    perfil = 1;
    perfilTitulo = 'Perfil 1 • Alta Assistência (66% a 100%)';
    perfilDescricao = `Presença farmacêutica em ${percentualPresenca}% das inspeções válidas (${presentes}/${baseCalculo}).`;
  } else if (percentualPresenca >= 41) {
    perfil = 2;
    perfilTitulo = 'Perfil 2 • Assistência Intermediária (41% a 65%)';
    perfilDescricao = `Presença farmacêutica em ${percentualPresenca}% das inspeções válidas (${presentes}/${baseCalculo}).`;
  } else {
    perfil = 3;
    perfilTitulo = 'Perfil 3 • Baixa Assistência (0% a 40%)';
    perfilDescricao = `Presença farmacêutica em ${percentualPresenca}% das inspeções válidas (${presentes}/${baseCalculo}).`;
  }

  return {
    empresaId: empresa.id,
    perfil,
    perfilTitulo,
    perfilDescricao,
    percentualPresenca,
    totalInspecoes,
    presentes,
    ausentes,
    outros,
    ehIrregularOuIlegal,
    periodoLabel,
    dataInicioIso: startBound ? toIsoDateOnly(startBound) : null,
    dataFimIso: endBound ? toIsoDateOnly(endBound) : null,
    termosNoPeriodo
  };
};

import React, { useState, useEffect, useMemo } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  History,
  Info,
  Percent,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  UserCheck,
  UserX,
  X,
  ArrowUpDown,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import {
  Empresa,
  TermoFiscalizacao,
  PerfilAssistenciaNumero,
  PerfilAssistenciaResultado,
  PerfilAssistenciaSnapshot
} from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import { exportToCSV, exportToPDF } from '../../services/exportService';
import { openDocumentInPrintTab } from '../../utils/printDocumentInNewTab';
import {
  calcularPerfilAssistencia,
  classificarPresencaTermo,
  getPerfilStyleMeta
} from '../../utils/perfilAssistencia';

type PeriodoPreset = '24m' | '12m' | '6m' | '36m' | 'custom' | 'all';
type PercentualCondicao = 'todos' | 'eq' | 'lte' | 'gte' | 'between';
type SortColumn =
  | 'inscricao'
  | 'empresaNome'
  | 'totalInspecoes'
  | 'presentes'
  | 'ausentes'
  | 'percentualPresenca'
  | 'perfil';

interface EmpresaPerfilItem {
  empresa: Empresa;
  resultado: PerfilAssistenciaResultado;
}

const normText = (val?: string) =>
  (val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();

export const PerfilAssistenciaView: React.FC = () => {
  const [empresas, setEmpresas] = useState<Empresa[]>(() => storageService.getEmpresas());
  const [termos, setTermos] = useState<TermoFiscalizacao[]>(() => storageService.getTermosFiscalizacao());
  const [cadastrosBasicos, setCadastrosBasicos] = useState(() => storageService.getCadastrosBasicos());
  const [snapshotsSalvos, setSnapshotsSalvos] = useState<PerfilAssistenciaSnapshot[]>(() =>
    storageService.getPerfisAssistencia()
  );

  // Período de apuração
  const [periodoPreset, setPeriodoPreset] = useState<PeriodoPreset>('24m');
  const [dataInicioCustom, setDataInicioCustom] = useState<string>('');
  const [dataFimCustom, setDataFimCustom] = useState<string>('');

  // Filtros
  const [searchEmpresa, setSearchEmpresa] = useState<string>('');
  const [selectedEmpresaIdFilter, setSelectedEmpresaIdFilter] = useState<string>('todos');
  const [filtroPerfil, setFiltroPerfil] = useState<'todos' | PerfilAssistenciaNumero>('todos');
  const [percentualCondicao, setPercentualCondicao] = useState<PercentualCondicao>('todos');
  const [percentualValor, setPercentualValor] = useState<string>('');
  const [percentualValorMax, setPercentualValorMax] = useState<string>('');
  const [filtroMunicipio, setFiltroMunicipio] = useState<string>('todos');
  const [filtroZona, setFiltroZona] = useState<string>('todos');

  // Ordenação
  const [sortCol, setSortCol] = useState<SortColumn>('perfil');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Modais
  const [detalheItem, setDetalheItem] = useState<EmpresaPerfilItem | null>(null);
  const [isHistoricoModalOpen, setIsHistoricoModalOpen] = useState<boolean>(false);

  useEffect(() => {
    const unsubscribe = storageService.subscribe(() => {
      setEmpresas(storageService.getEmpresas());
      setTermos(storageService.getTermosFiscalizacao());
      setCadastrosBasicos(storageService.getCadastrosBasicos());
      setSnapshotsSalvos(storageService.getPerfisAssistencia());
    });
    return () => unsubscribe();
  }, []);

  const council = storageService.getCouncilConfig();
  const authUser = storageService.getCurrentAuthUser();

  const calculoOptions = useMemo(() => {
    if (periodoPreset === 'all') {
      return { todoPeriodo: true };
    }
    if (periodoPreset === 'custom') {
      return {
        dataInicio: dataInicioCustom || undefined,
        dataFim: dataFimCustom || undefined,
        meses: !dataInicioCustom && !dataFimCustom ? 24 : undefined
      };
    }
    const mesesMap: Record<'6m' | '12m' | '24m' | '36m', number> = {
      '6m': 6,
      '12m': 12,
      '24m': 24,
      '36m': 36
    };
    return { meses: mesesMap[periodoPreset] };
  }, [periodoPreset, dataInicioCustom, dataFimCustom]);

  // Calcular perfil de todas as empresas no período selecionado
  const todosPerfis = useMemo<EmpresaPerfilItem[]>(() => {
    return empresas.map(empresa => ({
      empresa,
      resultado: calcularPerfilAssistencia(empresa, termos, calculoOptions)
    }));
  }, [empresas, termos, calculoOptions]);

  // Listas auxiliares de Município e Zona
  const municipiosOptions = useMemo(() => {
    const set = new Set<string>();
    empresas.forEach(e => {
      if (e.cidade?.trim()) set.add(e.cidade.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [empresas]);

  const zonasOptions = useMemo(() => {
    const fromCadastros = cadastrosBasicos
      .filter(c => c.categoria === 'ZONA_EMPRESA' && c.ativo !== false)
      .map(c => c.nome);
    const fromEmpresas = empresas.map(e => e.zona).filter(Boolean) as string[];
    const unique = Array.from(new Set([...fromCadastros, ...fromEmpresas]));
    return unique.sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [cadastrosBasicos, empresas]);

  // Contadores gerais por perfil (antes dos filtros de tela, respeitando o período)
  const resumoPerfis = useMemo(() => {
    const counts: Record<PerfilAssistenciaNumero, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    todosPerfis.forEach(item => {
      counts[item.resultado.perfil] += 1;
    });
    return counts;
  }, [todosPerfis]);

  // Aplicar filtros
  const perfisFiltrados = useMemo(() => {
    const qNorm = normText(searchEmpresa);
    const qDigits = searchEmpresa.replace(/\D/g, '');
    const pValNum = percentualValor.trim() !== '' ? Number(percentualValor) : null;
    const pMaxNum = percentualValorMax.trim() !== '' ? Number(percentualValorMax) : null;

    const filtered = todosPerfis.filter(({ empresa, resultado }) => {
      if (selectedEmpresaIdFilter !== 'todos' && empresa.id !== selectedEmpresaIdFilter) {
        return false;
      }

      if (qNorm) {
        const matchNome = normText(empresa.nomeFantasia).includes(qNorm) || normText(empresa.razaoSocial).includes(qNorm);
        const matchInsc = normText(empresa.inscricao).includes(qNorm);
        const empCnpjDigits = (empresa.cnpj || '').replace(/\D/g, '');
        const matchCnpj = qDigits ? empCnpjDigits.includes(qDigits) : false;
        if (!matchNome && !matchInsc && !matchCnpj) return false;
      }

      if (filtroPerfil !== 'todos' && resultado.perfil !== filtroPerfil) {
        return false;
      }

      if (filtroMunicipio !== 'todos' && normText(empresa.cidade) !== normText(filtroMunicipio)) {
        return false;
      }

      if (filtroZona !== 'todos' && normText(empresa.zona) !== normText(filtroZona)) {
        return false;
      }

      if (percentualCondicao !== 'todos') {
        const pct = resultado.percentualPresenca;
        if (percentualCondicao === 'eq' && pValNum !== null && !Number.isNaN(pValNum)) {
          if (pct !== pValNum) return false;
        } else if (percentualCondicao === 'lte' && pValNum !== null && !Number.isNaN(pValNum)) {
          if (pct > pValNum) return false;
        } else if (percentualCondicao === 'gte' && pValNum !== null && !Number.isNaN(pValNum)) {
          if (pct < pValNum) return false;
        } else if (percentualCondicao === 'between') {
          if (pValNum !== null && !Number.isNaN(pValNum) && pct < pValNum) return false;
          if (pMaxNum !== null && !Number.isNaN(pMaxNum) && pct > pMaxNum) return false;
        }
      }

      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case 'inscricao':
          cmp = (a.empresa.inscricao || '').localeCompare(b.empresa.inscricao || '', 'pt-BR', { numeric: true });
          break;
        case 'empresaNome':
          cmp = (a.empresa.nomeFantasia || a.empresa.razaoSocial).localeCompare(
            b.empresa.nomeFantasia || b.empresa.razaoSocial,
            'pt-BR'
          );
          break;
        case 'totalInspecoes':
          cmp = a.resultado.totalInspecoes - b.resultado.totalInspecoes;
          break;
        case 'presentes':
          cmp = a.resultado.presentes - b.resultado.presentes;
          break;
        case 'ausentes':
          cmp = a.resultado.ausentes - b.resultado.ausentes;
          break;
        case 'percentualPresenca':
          cmp = a.resultado.percentualPresenca - b.resultado.percentualPresenca;
          break;
        case 'perfil':
        default:
          cmp = a.resultado.perfil - b.resultado.perfil;
          if (cmp === 0) {
            cmp = b.resultado.percentualPresenca - a.resultado.percentualPresenca;
          }
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [
    todosPerfis,
    selectedEmpresaIdFilter,
    searchEmpresa,
    filtroPerfil,
    filtroMunicipio,
    filtroZona,
    percentualCondicao,
    percentualValor,
    percentualValorMax,
    sortCol,
    sortDir
  ]);

  const periodoResumoTexto = useMemo(() => {
    if (todosPerfis.length > 0) {
      const r = todosPerfis[0].resultado;
      if (r.dataInicioIso && r.dataFimIso) {
        const fmt = (iso: string) => iso.split('-').reverse().join('/');
        return `${r.periodoLabel} (${fmt(r.dataInicioIso)} a ${fmt(r.dataFimIso)})`;
      }
      return r.periodoLabel;
    }
    return 'Últimos 24 meses';
  }, [todosPerfis]);

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'percentualPresenca' || col === 'totalInspecoes' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return <ArrowUpDown className="w-3 h-3 text-slate-400 inline ml-1" />;
    return sortDir === 'asc'
      ? <ArrowUp className="w-3 h-3 text-blue-600 inline ml-1" />
      : <ArrowDown className="w-3 h-3 text-blue-600 inline ml-1" />;
  };

  const handleResetFiltros = () => {
    setSearchEmpresa('');
    setSelectedEmpresaIdFilter('todos');
    setFiltroPerfil('todos');
    setPercentualCondicao('todos');
    setPercentualValor('');
    setPercentualValorMax('');
    setFiltroMunicipio('todos');
    setFiltroZona('todos');
  };

  const buildFilterSummaryString = () => {
    const parts: string[] = [`Período: ${periodoResumoTexto}`];
    if (filtroPerfil !== 'todos') parts.push(`Perfil ${filtroPerfil}`);
    if (percentualCondicao !== 'todos' && percentualValor.trim() !== '') {
      const opMap: Record<string, string> = {
        eq: `=${percentualValor}%`,
        lte: `≤${percentualValor}%`,
        gte: `≥${percentualValor}%`,
        between: `${percentualValor}% a ${percentualValorMax || '100'}%`
      };
      parts.push(`Presença ${opMap[percentualCondicao] || ''}`);
    }
    if (filtroMunicipio !== 'todos') parts.push(`Município: ${filtroMunicipio}`);
    if (filtroZona !== 'todos') parts.push(`Zona: ${filtroZona}`);
    parts.push(`Total exibido: ${perfisFiltrados.length} empresa(s)`);
    return parts.join(' • ');
  };

  const handleExportPDF = () => {
    if (perfisFiltrados.length === 0) {
      toastService.warning('Nenhum registro', 'Não há estabelecimentos nos filtros selecionados para exportar.');
      return;
    }

    exportToPDF({
      title: 'Relatório de Perfil de Assistência Farmacêutica',
      subtitle: buildFilterSummaryString(),
      filename: `perfil_assistencia_${new Date().toISOString().slice(0, 10)}`,
      councilName: council.nomeCompleto || 'CONSELHO REGIONAL DE FARMÁCIA',
      councilUF: council.uf || 'AM',
      orientation: 'landscape',
      headers: [
        'Inscrição',
        'Estabelecimento / Razão Social',
        'CNPJ',
        'Município / Zona',
        'Condição',
        'Inspeções',
        'Presente',
        'Ausente',
        '% Presença',
        'Classificação (Perfil)'
      ],
      rows: perfisFiltrados.map(({ empresa, resultado }) => [
        empresa.inscricao || '-',
        `${empresa.nomeFantasia || empresa.razaoSocial}`,
        empresa.cnpj,
        `${empresa.cidade}${empresa.zona ? ` (${empresa.zona})` : ''}`,
        empresa.condicao || 'Regular',
        resultado.totalInspecoes,
        resultado.presentes,
        resultado.ausentes,
        `${resultado.percentualPresenca}%`,
        `Perfil ${resultado.perfil}`
      ])
    });

    toastService.success('PDF Gerado', `Relatório exportado com ${perfisFiltrados.length} estabelecimento(s).`);
  };

  const handleExportCSV = () => {
    if (perfisFiltrados.length === 0) {
      toastService.warning('Nenhum registro', 'Não há estabelecimentos nos filtros selecionados para exportar.');
      return;
    }

    const rows = perfisFiltrados.map(({ empresa, resultado }) => ({
      Inscricao: empresa.inscricao || '',
      NomeFantasia: empresa.nomeFantasia || '',
      RazaoSocial: empresa.razaoSocial || '',
      CNPJ: empresa.cnpj || '',
      Municipio: empresa.cidade || '',
      Zona: empresa.zona || '',
      Condicao: empresa.condicao || 'Regular',
      PeriodoApuracao: resultado.periodoLabel,
      TotalInspecoes: resultado.totalInspecoes,
      Presentes: resultado.presentes,
      Ausentes: resultado.ausentes,
      OutrosFechado: resultado.outros,
      PercentualPresenca: `${resultado.percentualPresenca}%`,
      Perfil: `Perfil ${resultado.perfil}`,
      DescricaoPerfil: resultado.perfilTitulo
    }));

    exportToCSV(`perfil_assistencia_${new Date().toISOString().slice(0, 10)}`, rows);
    toastService.success('Planilha Exportada', 'Arquivo CSV compatível com Excel gerado com sucesso.');
  };

  const handlePrintReport = () => {
    if (perfisFiltrados.length === 0) {
      toastService.warning('Nenhum registro', 'Não há estabelecimentos nos filtros selecionados para imprimir.');
      return;
    }

    const rowsHtml = perfisFiltrados
      .map(({ empresa, resultado }) => {
        const meta = getPerfilStyleMeta(resultado.perfil);
        return `
          <tr>
            <td style="font-family: monospace; font-weight: 700;">${empresa.inscricao || '-'}</td>
            <td>
              <strong>${empresa.nomeFantasia || empresa.razaoSocial}</strong><br/>
              <span style="font-size: 9px; color: #64748b;">${empresa.razaoSocial} • CNPJ: ${empresa.cnpj}</span>
            </td>
            <td>${empresa.cidade || '-'}${empresa.zona ? `<br/><span style="font-size: 9px; color: #475569;">${empresa.zona}</span>` : ''}</td>
            <td style="text-align: center;">${empresa.condicao || 'Regular'}</td>
            <td style="text-align: center; font-weight: 700;">${resultado.totalInspecoes}</td>
            <td style="text-align: center; color: #047857; font-weight: 700;">${resultado.presentes}</td>
            <td style="text-align: center; color: #be123c; font-weight: 700;">${resultado.ausentes}</td>
            <td style="text-align: center; font-weight: 800;">${resultado.percentualPresenca}%</td>
            <td style="text-align: center; font-weight: 800;">${meta.label}<br/><span style="font-size: 8.5px; font-weight: 500;">${meta.criterio}</span></td>
          </tr>
        `;
      })
      .join('');

    const bodyHtml = `
      <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
        <div style="font-size: 16px; font-weight: 800; color: #0f172a; text-transform: uppercase;">
          Relatório de Perfil de Assistência Farmacêutica
        </div>
        <div style="font-size: 11px; color: #475569; margin-top: 4px;">
          ${buildFilterSummaryString()}
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 16px;">
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #ecfdf5;">
          <div style="font-size: 9px; font-weight: 700; color: #065f46;">PERFIL 1 (66-100%)</div>
          <div style="font-size: 16px; font-weight: 800; color: #064e3b;">${perfisFiltrados.filter(i => i.resultado.perfil === 1).length}</div>
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #eff6ff;">
          <div style="font-size: 9px; font-weight: 700; color: #1e40af;">PERFIL 2 (41-65%)</div>
          <div style="font-size: 16px; font-weight: 800; color: #1e3a8a;">${perfisFiltrados.filter(i => i.resultado.perfil === 2).length}</div>
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #fffbeb;">
          <div style="font-size: 9px; font-weight: 700; color: #92400e;">PERFIL 3 (0-40%)</div>
          <div style="font-size: 16px; font-weight: 800; color: #78350f;">${perfisFiltrados.filter(i => i.resultado.perfil === 3).length}</div>
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #eef2ff;">
          <div style="font-size: 9px; font-weight: 700; color: #3730a3;">PERFIL 4 (≤ 3 insp.)</div>
          <div style="font-size: 16px; font-weight: 800; color: #312e81;">${perfisFiltrados.filter(i => i.resultado.perfil === 4).length}</div>
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center; background: #fff1f2;">
          <div style="font-size: 9px; font-weight: 700; color: #9f1239;">PERFIL 5 (Irreg./Ileg.)</div>
          <div style="font-size: 16px; font-weight: 800; color: #881337;">${perfisFiltrados.filter(i => i.resultado.perfil === 5).length}</div>
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
        <thead>
          <tr style="background: #1e293b; color: white;">
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Inscrição</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Estabelecimento</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Município / Zona</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Condição</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Inspeções</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Presente</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Ausente</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">% Presença</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Perfil</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    `;

    openDocumentInPrintTab({
      title: 'Relatório de Perfil de Assistência Farmacêutica',
      subtitle: buildFilterSummaryString(),
      councilSigla: council.sigla || 'CRF',
      councilNome: council.nomeCompleto || 'Conselho Regional de Farmácia',
      bodyHtml,
      customStyles: `
        @page { size: A4 landscape; margin: 10mm; }
        td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: middle; }
      `,
      autoPrint: true
    });
  };

  const handlePrintEmpresaIndividual = (item: EmpresaPerfilItem) => {
    const { empresa, resultado } = item;
    const meta = getPerfilStyleMeta(resultado.perfil);

    const termosRowsHtml =
      resultado.termosNoPeriodo.length === 0
        ? `<tr><td colspan="4" style="text-align: center; padding: 14px; color: #64748b;">Nenhum termo de inspeção localizado para este estabelecimento no período selecionado.</td></tr>`
        : resultado.termosNoPeriodo
            .map(t => {
              const cls = classificarPresencaTermo(t);
              const badgeColor =
                cls === 'PRESENTE'
                  ? 'background: #d1fae5; color: #065f46;'
                  : cls === 'AUSENTE'
                  ? 'background: #ffe4e6; color: #9f1239;'
                  : 'background: #f1f5f9; color: #334155;';
              return `
                <tr>
                  <td style="font-family: monospace; font-weight: 700;">${t.numeroTermo || t.numeroAutoInfracao || t.id}</td>
                  <td>${t.dataFiscalizacao || t.dataHora || '-'}</td>
                  <td>${t.fiscalNome || '-'}<br/><span style="font-size: 9px; color: #64748b;">Situação RT: ${t.rtSituacao || (t.presencaRT ? 'Presente' : 'Ausente')}</span></td>
                  <td style="text-align: center;">
                    <span style="display: inline-block; padding: 2px 8px; border-radius: 6px; font-size: 9px; font-weight: 800; ${badgeColor}">${cls}</span>
                  </td>
                </tr>
              `;
            })
            .join('');

    const bodyHtml = `
      <div style="border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px;">
        <div style="font-size: 15px; font-weight: 800; color: #0f172a; text-transform: uppercase;">
          Ficha Individual • Perfil de Assistência Farmacêutica
        </div>
        <div style="font-size: 11px; color: #475569; margin-top: 4px;">
          Período analisado: <strong>${resultado.periodoLabel}</strong>
        </div>
      </div>

      <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 14px; background: #f8fafc;">
        <div style="font-size: 13px; font-weight: 800; color: #0f172a;">
          ${empresa.nomeFantasia || empresa.razaoSocial}
        </div>
        <div style="font-size: 10.5px; color: #334155; margin-top: 4px;">
          <strong>Razão Social:</strong> ${empresa.razaoSocial}<br/>
          <strong>Inscrição CRF:</strong> ${empresa.inscricao || '-'} &nbsp;|&nbsp;
          <strong>CNPJ:</strong> ${empresa.cnpj} &nbsp;|&nbsp;
          <strong>Condição:</strong> ${empresa.condicao || 'Regular'}<br/>
          <strong>Localidade:</strong> ${empresa.cidade || '-'}${empresa.zona ? ` (${empresa.zona})` : ''}
        </div>
      </div>

      <div style="border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center;">
        <div>
          <div style="font-size: 12px; font-weight: 800; color: #0f172a;">${resultado.perfilTitulo}</div>
          <div style="font-size: 10.5px; color: #475569; margin-top: 3px;">${resultado.perfilDescricao}</div>
          <div style="font-size: 10px; color: #64748b; margin-top: 2px;">Critério: ${meta.criterio}</div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase;">Presença Apurada</div>
          <div style="font-size: 24px; font-weight: 900; color: #0f172a;">${resultado.percentualPresenca}%</div>
        </div>
      </div>

      <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 16px;">
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center;">
          <div style="font-size: 9px; font-weight: 700; color: #475569;">TOTAL TERMOS</div>
          <div style="font-size: 16px; font-weight: 800; color: #0f172a;">${resultado.totalInspecoes}</div>
        </div>
        <div style="border: 1px solid #a7f3d0; border-radius: 6px; padding: 8px; text-align: center; background: #ecfdf5;">
          <div style="font-size: 9px; font-weight: 700; color: #065f46;">PRESENTE</div>
          <div style="font-size: 16px; font-weight: 800; color: #064e3b;">${resultado.presentes}</div>
        </div>
        <div style="border: 1px solid #fecdd3; border-radius: 6px; padding: 8px; text-align: center; background: #fff1f2;">
          <div style="font-size: 9px; font-weight: 700; color: #9f1239;">AUSENTE</div>
          <div style="font-size: 16px; font-weight: 800; color: #881337;">${resultado.ausentes}</div>
        </div>
        <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; text-align: center;">
          <div style="font-size: 9px; font-weight: 700; color: #475569;">FECHADA / OUTROS</div>
          <div style="font-size: 16px; font-weight: 800; color: #334155;">${resultado.outros}</div>
        </div>
      </div>

      <div style="font-size: 11px; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-bottom: 6px;">
        Termos de Inspeção Considerados no Período (${resultado.termosNoPeriodo.length})
      </div>
      <table style="width: 100%; border-collapse: collapse; font-size: 10px;">
        <thead>
          <tr style="background: #1e293b; color: white;">
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Nº do Termo</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Data / Hora</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Fiscal / Situação RT</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: center;">Classificação</th>
          </tr>
        </thead>
        <tbody>
          ${termosRowsHtml}
        </tbody>
      </table>
    `;

    openDocumentInPrintTab({
      title: `Perfil de Assistência - ${empresa.nomeFantasia || empresa.razaoSocial}`,
      subtitle: `${empresa.cnpj} • ${resultado.periodoLabel}`,
      councilSigla: council.sigla || 'CRF',
      councilNome: council.nomeCompleto || 'Conselho Regional de Farmácia',
      bodyHtml,
      customStyles: `
        @page { size: A4 portrait; margin: 12mm; }
        td { border: 1px solid #cbd5e1; padding: 6px; vertical-align: middle; }
      `,
      autoPrint: true
    });
  };

  const handleSalvarAvaliacaoNoBanco = () => {
    if (perfisFiltrados.length === 0) {
      toastService.warning('Nenhum registro', 'Não há estabelecimentos listados para gravar avaliação.');
      return;
    }

    const nowIso = new Date().toISOString();
    const calculadoPor = authUser?.nome || 'SISTEMA';
    const snapshots: PerfilAssistenciaSnapshot[] = perfisFiltrados.map(({ empresa, resultado }) => ({
      id: `paf-${empresa.id}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      empresaId: empresa.id,
      empresaInscricao: empresa.inscricao,
      empresaNome: empresa.nomeFantasia || empresa.razaoSocial,
      cnpj: empresa.cnpj,
      periodoLabel: resultado.periodoLabel,
      periodoMeses:
        periodoPreset === '24m'
          ? 24
          : periodoPreset === '12m'
          ? 12
          : periodoPreset === '6m'
          ? 6
          : periodoPreset === '36m'
          ? 36
          : null,
      dataInicio: resultado.dataInicioIso || undefined,
      dataFim: resultado.dataFimIso || undefined,
      totalInspecoes: resultado.totalInspecoes,
      qtdPresente: resultado.presentes,
      qtdAusente: resultado.ausentes,
      qtdOutros: resultado.outros,
      percentualPresenca: resultado.percentualPresenca,
      perfilNumero: resultado.perfil,
      perfilTitulo: resultado.perfilTitulo,
      condicaoEmpresa: empresa.condicao || 'Regular',
      calculadoPor,
      calculadoEm: nowIso
    }));

    storageService.savePerfilAssistenciaBatch(snapshots);
    toastService.success(
      'Avaliação Salva!',
      `${snapshots.length} registro(s) de Perfil de Assistência gravados no banco de dados.`
    );
  };

  const hasActiveFilter =
    searchEmpresa.trim() !== '' ||
    selectedEmpresaIdFilter !== 'todos' ||
    filtroPerfil !== 'todos' ||
    percentualCondicao !== 'todos' ||
    filtroMunicipio !== 'todos' ||
    filtroZona !== 'todos';

  return (
    <div className="space-y-5 animate-in fade-in duration-150">
      {/* Cabeçalho */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start space-x-3.5">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <Activity className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                Perfil de Assistência Farmacêutica
              </h1>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase">
                {periodoResumoTexto}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Classificação automática baseada nos termos de inspeção (Presente vs Ausente) gerados no período selecionado.
            </p>
          </div>
        </div>

        {/* Ações e Relatórios */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsHistoricoModalOpen(true)}
            className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-slate-600" />
            <span>Histórico Salvo ({snapshotsSalvos.length})</span>
          </button>

          <button
            onClick={handleSalvarAvaliacaoNoBanco}
            className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar Avaliação</span>
          </button>

          <button
            onClick={handleExportCSV}
            className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel / CSV</span>
          </button>

          <button
            onClick={handlePrintReport}
            className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>

          <button
            onClick={handleExportPDF}
            className="px-3.5 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Gerar Relatório PDF</span>
          </button>
        </div>
      </div>

      {/* Cards de Classificação (Perfis 1 a 5) — Clicáveis para filtrar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          onClick={() => setFiltroPerfil('todos')}
          className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
            filtroPerfil === 'todos'
              ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
              : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
          }`}
        >
          <span className={`text-[10px] font-bold uppercase block ${filtroPerfil === 'todos' ? 'text-slate-300' : 'text-slate-500'}`}>
            Total Analisado
          </span>
          <span className="text-2xl font-black mt-0.5 block">{todosPerfis.length}</span>
          <span className={`text-[10px] mt-0.5 block ${filtroPerfil === 'todos' ? 'text-slate-300' : 'text-slate-400'}`}>
            Estabelecimentos
          </span>
        </button>

        {([1, 2, 3, 4, 5] as PerfilAssistenciaNumero[]).map(p => {
          const meta = getPerfilStyleMeta(p);
          const isSelected = filtroPerfil === p;
          return (
            <button
              key={p}
              onClick={() => setFiltroPerfil(prev => (prev === p ? 'todos' : p))}
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                isSelected
                  ? `${meta.cardClass} ring-2 ring-offset-1 ring-blue-600 shadow-sm`
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded border ${meta.badgeClass}`}>
                  {meta.label}
                </span>
                {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />}
              </div>
              <span className="text-2xl font-black mt-1.5 block text-slate-900">{resumoPerfis[p]}</span>
              <span className="text-[10px] text-slate-500 font-medium block mt-0.5">{meta.criterio}</span>
            </button>
          );
        })}
      </div>

      {/* Painel de Período & Filtros Avançados */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-4">
        {/* Linha 1: Seletor de Período de Cálculo */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center space-x-2">
            <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-xs font-extrabold uppercase text-slate-800 tracking-wide">
              Período de Inspeção para Cálculo do Perfil:
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: '24m', label: 'Últimos 24 meses (Padrão)' },
                { id: '12m', label: 'Últimos 12 meses' },
                { id: '6m', label: 'Últimos 6 meses' },
                { id: '36m', label: 'Últimos 36 meses' },
                { id: 'custom', label: 'Período Personalizado' },
                { id: 'all', label: 'Todo Histórico' }
              ] as { id: PeriodoPreset; label: string }[]
            ).map(opt => (
              <button
                key={opt.id}
                onClick={() => setPeriodoPreset(opt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  periodoPreset === opt.id
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {periodoPreset === 'custom' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-blue-50/50 border border-blue-100 rounded-xl p-3">
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Data Inicial (De):</label>
              <input
                type="date"
                value={dataInicioCustom}
                onChange={e => setDataInicioCustom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-slate-700 block mb-1">Data Final (Até):</label>
              <input
                type="date"
                value={dataFimCustom}
                onChange={e => setDataFimCustom(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div className="sm:col-span-2 flex items-end">
              <div className="text-[11px] text-blue-800 bg-white border border-blue-200 rounded-xl px-3 py-2 flex items-center space-x-2 w-full">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Os percentuais e perfis são recalculados instantaneamente conforme o intervalo definido.</span>
              </div>
            </div>
          </div>
        )}

        {/* Linha 2: Filtros de Empresa, Perfil, % de Presença, Município, Zona */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          {/* Busca Livre / Consultar Empresa */}
          <div className="lg:col-span-3">
            <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
              Consultar Empresa (Nome / CNPJ / Inscr.)
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Digite nome, CNPJ ou inscrição..."
                value={searchEmpresa}
                onChange={e => setSearchEmpresa(e.target.value)}
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Seleção direta de empresa */}
          <div className="lg:col-span-3">
            <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">
              Selecionar Empresa Específica
            </label>
            <select
              value={selectedEmpresaIdFilter}
              onChange={e => setSelectedEmpresaIdFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Todas as Empresas ({empresas.length})</option>
              {[...empresas]
                .sort((a, b) => (a.nomeFantasia || a.razaoSocial).localeCompare(b.nomeFantasia || b.razaoSocial, 'pt-BR'))
                .map(e => (
                  <option key={e.id} value={e.id}>
                    {e.inscricao ? `[${e.inscricao}] ` : ''}
                    {e.nomeFantasia || e.razaoSocial}
                  </option>
                ))}
            </select>
          </div>

          {/* Filtro Perfil 1 a 5 */}
          <div className="lg:col-span-2">
            <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Perfil (1 a 5)</label>
            <select
              value={String(filtroPerfil)}
              onChange={e =>
                setFiltroPerfil(e.target.value === 'todos' ? 'todos' : (Number(e.target.value) as PerfilAssistenciaNumero))
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Todos os Perfis</option>
              <option value="1">Perfil 1 (66% a 100%)</option>
              <option value="2">Perfil 2 (41% a 65%)</option>
              <option value="3">Perfil 3 (0% a 40%)</option>
              <option value="4">Perfil 4 (≤ 3 inspeções)</option>
              <option value="5">Perfil 5 (Irregular / Ilegal)</option>
            </select>
          </div>

          {/* Município */}
          <div className="lg:col-span-2">
            <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Município</label>
            <select
              value={filtroMunicipio}
              onChange={e => setFiltroMunicipio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Todos</option>
              {municipiosOptions.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          {/* Zona */}
          <div className="lg:col-span-2">
            <label className="text-[11px] font-bold text-slate-600 uppercase block mb-1">Zona</label>
            <select
              value={filtroZona}
              onChange={e => setFiltroZona(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-medium text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Todas</option>
              {zonasOptions.map(z => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Linha 3: Filtro Específico por Percentual de Presença (xx%) + Contagem ao vivo */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-bold text-slate-700 flex items-center space-x-1.5">
              <Percent className="w-4 h-4 text-emerald-600" />
              <span>Filtro por % de Presença:</span>
            </span>

            <select
              value={percentualCondicao}
              onChange={e => setPercentualCondicao(e.target.value as PercentualCondicao)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="todos">Qualquer percentual</option>
              <option value="eq">Igual a (= %)</option>
              <option value="lte">Menor ou igual a (≤ %)</option>
              <option value="gte">Maior ou igual a (≥ %)</option>
              <option value="between">Faixa (Entre % e %)</option>
            </select>

            {percentualCondicao !== 'todos' && (
              <div className="flex items-center space-x-1.5">
                <input
                  type="number"
                  min={0}
                  max={100}
                  placeholder={percentualCondicao === 'between' ? 'Mín %' : 'Ex: 30'}
                  value={percentualValor}
                  onChange={e => setPercentualValor(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {percentualCondicao === 'between' && (
                  <>
                    <span className="text-xs text-slate-500 font-bold">até</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      placeholder="Máx %"
                      value={percentualValorMax}
                      onChange={e => setPercentualValorMax(e.target.value)}
                      className="w-24 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </>
                )}
                <span className="text-xs font-bold text-slate-500">%</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-bold flex items-center space-x-1.5">
              <Filter className="w-3.5 h-3.5 text-blue-600" />
              <span>
                <strong>{perfisFiltrados.length}</strong> empresa(s) encontrada(s) no período
              </span>
            </div>

            {hasActiveFilter && (
              <button
                onClick={handleResetFiltros}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center space-x-1 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpar Filtros</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tabela de Resultados */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-extrabold uppercase text-slate-600 tracking-wider">
                <th
                  onClick={() => handleSort('inscricao')}
                  className="px-4 py-3 cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  Inscrição {renderSortIcon('inscricao')}
                </th>
                <th
                  onClick={() => handleSort('empresaNome')}
                  className="px-4 py-3 cursor-pointer hover:bg-slate-100 select-none"
                >
                  Estabelecimento / Município {renderSortIcon('empresaNome')}
                </th>
                <th
                  onClick={() => handleSort('totalInspecoes')}
                  className="px-3 py-3 text-center cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  Inspeções {renderSortIcon('totalInspecoes')}
                </th>
                <th
                  onClick={() => handleSort('presentes')}
                  className="px-3 py-3 text-center cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  Presentes {renderSortIcon('presentes')}
                </th>
                <th
                  onClick={() => handleSort('ausentes')}
                  className="px-3 py-3 text-center cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  Ausentes {renderSortIcon('ausentes')}
                </th>
                <th
                  onClick={() => handleSort('percentualPresenca')}
                  className="px-4 py-3 cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  % Presença {renderSortIcon('percentualPresenca')}
                </th>
                <th
                  onClick={() => handleSort('perfil')}
                  className="px-4 py-3 cursor-pointer hover:bg-slate-100 select-none whitespace-nowrap"
                >
                  Classificação (Perfil) {renderSortIcon('perfil')}
                </th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-xs">
              {perfisFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                    <Building2 className="w-10 h-10 mx-auto mb-2 opacity-40" />
                    <span className="font-bold text-slate-600 block">
                      Nenhum estabelecimento encontrado para os critérios selecionados.
                    </span>
                    <span className="text-[11px] block mt-1">
                      Ajuste o período, o percentual de presença ou limpe os filtros acima.
                    </span>
                  </td>
                </tr>
              ) : (
                perfisFiltrados.map(item => {
                  const { empresa, resultado } = item;
                  const meta = getPerfilStyleMeta(resultado.perfil);
                  return (
                    <tr key={empresa.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {empresa.inscricao || '-'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">
                          {empresa.nomeFantasia || empresa.razaoSocial}
                        </div>
                        <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="font-mono">{empresa.cnpj}</span>
                          <span>•</span>
                          <span>{empresa.cidade}</span>
                          {empresa.zona && (
                            <>
                              <span>•</span>
                              <span className="text-slate-600 font-semibold">{empresa.zona}</span>
                            </>
                          )}
                          {(empresa.condicao === 'Irregular' || empresa.condicao === 'Ilegal') && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-black uppercase">
                              {empresa.condicao}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-bold text-slate-800">
                        {resultado.totalInspecoes}
                        {resultado.outros > 0 && (
                          <span className="block text-[9px] font-normal text-slate-400">
                            ({resultado.outros} outros)
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 font-bold">
                          <UserCheck className="w-3 h-3" />
                          <span>{resultado.presentes}</span>
                        </span>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-bold">
                          <UserX className="w-3 h-3" />
                          <span>{resultado.ausentes}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 min-w-[130px]">
                        <div className="flex items-center justify-between mb-1">
                          <span className={`font-black text-xs ${meta.accentText}`}>
                            {resultado.percentualPresenca}%
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {resultado.presentes}/{resultado.presentes + resultado.ausentes} válidas
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${meta.barClass}`}
                            style={{ width: `${Math.min(100, Math.max(0, resultado.percentualPresenca))}%` }}
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start">
                          <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                          <span className="text-[10px] text-slate-500 mt-0.5">{meta.criterio}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          onClick={() => setDetalheItem(item)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-xs font-bold inline-flex items-center space-x-1 transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Consultar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Consulta Detalhada de Empresa Específica */}
      {detalheItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="font-mono text-xs font-bold bg-blue-600 px-2 py-0.5 rounded">
                    Inscrição: {detalheItem.empresa.inscricao || '-'}
                  </span>
                  <span className="text-xs text-slate-300 font-mono">{detalheItem.empresa.cnpj}</span>
                </div>
                <h2 className="text-base sm:text-lg font-black mt-1">
                  {detalheItem.empresa.nomeFantasia || detalheItem.empresa.razaoSocial}
                </h2>
                <p className="text-[11px] text-slate-300">
                  {detalheItem.empresa.razaoSocial} • {detalheItem.empresa.cidade}
                  {detalheItem.empresa.zona ? ` (${detalheItem.empresa.zona})` : ''}
                </p>
              </div>
              <button
                onClick={() => setDetalheItem(null)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {(() => {
                const { resultado, empresa } = detalheItem;
                const meta = getPerfilStyleMeta(resultado.perfil);
                return (
                  <>
                    <div className={`p-4 rounded-2xl border ${meta.cardClass} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}>
                      <div>
                        <span className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-black border ${meta.badgeClass}`}>
                          {resultado.perfilTitulo}
                        </span>
                        <p className="text-xs font-medium mt-1.5">{resultado.perfilDescricao}</p>
                        <p className="text-[11px] opacity-80 mt-0.5">
                          Período analisado: <strong>{resultado.periodoLabel}</strong> • Condição cadastral:{' '}
                          <strong>{empresa.condicao || 'Regular'}</strong>
                        </p>
                      </div>
                      <div className="text-left sm:text-right shrink-0">
                        <span className="text-[10px] font-bold uppercase opacity-75 block">Presença Apurada</span>
                        <span className={`text-3xl font-black ${meta.accentText}`}>
                          {resultado.percentualPresenca}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Total Termos</span>
                        <span className="text-xl font-black text-slate-900">{resultado.totalInspecoes}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                        <span className="text-[10px] font-bold uppercase text-emerald-700 block">Presente</span>
                        <span className="text-xl font-black text-emerald-800">{resultado.presentes}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-rose-50 border border-rose-200">
                        <span className="text-[10px] font-bold uppercase text-rose-700 block">Ausente</span>
                        <span className="text-xl font-black text-rose-800">{resultado.ausentes}</span>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <span className="text-[10px] font-bold uppercase text-slate-500 block">Fechada / Outros</span>
                        <span className="text-xl font-black text-slate-700">{resultado.outros}</span>
                      </div>
                    </div>

                    <div>
                      <h3 className="text-xs font-extrabold uppercase text-slate-700 mb-2">
                        Termos de Inspeção Considerados no Período ({resultado.termosNoPeriodo.length})
                      </h3>
                      {resultado.termosNoPeriodo.length === 0 ? (
                        <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
                          Nenhum termo de inspeção localizado para esta empresa no período selecionado.
                        </div>
                      ) : (
                        <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-64 overflow-y-auto">
                          {resultado.termosNoPeriodo.map(t => {
                            const cls = classificarPresencaTermo(t);
                            return (
                              <div key={t.id} className="p-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
                                <div>
                                  <div className="font-bold text-slate-900 flex items-center gap-2">
                                    <span className="font-mono text-blue-700">
                                      {t.numeroTermo || t.numeroAutoInfracao || t.id}
                                    </span>
                                    <span className="text-slate-400">•</span>
                                    <span>{t.dataFiscalizacao || t.dataHora}</span>
                                  </div>
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    Fiscal: {t.fiscalNome || '-'} • Situação RT: {t.rtSituacao || (t.presencaRT ? 'Presente' : 'Ausente')}
                                  </div>
                                </div>
                                <span
                                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase shrink-0 ${
                                    cls === 'PRESENTE'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : cls === 'AUSENTE'
                                      ? 'bg-rose-100 text-rose-800'
                                      : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {cls}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
              <button
                onClick={() => handlePrintEmpresaIndividual(detalheItem)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center space-x-1.5 shadow-2xs transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Imprimir</span>
              </button>
              <button
                onClick={() => setDetalheItem(null)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Histórico de Avaliações Salvas no Banco */}
      {isHistoricoModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center space-x-2.5">
                <History className="w-5 h-5 text-emerald-400" />
                <div>
                  <h2 className="text-sm sm:text-base font-black uppercase">
                    Histórico de Avaliações Gravadas ({snapshotsSalvos.length})
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    Registros salvos na tabela perfis_assistencia_farmaceutica
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsHistoricoModalOpen(false)}
                className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {snapshotsSalvos.length === 0 ? (
                <div className="p-10 text-center bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-slate-500 text-xs">
                  <ShieldAlert className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                  Nenhuma avaliação foi salva ainda. Utilize o botão <strong>"Salvar Avaliação"</strong> para gravar um retrato do período atual.
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                        <th className="px-3 py-2.5">Empresa</th>
                        <th className="px-3 py-2.5">Período</th>
                        <th className="px-3 py-2.5 text-center">Pres. / Aus.</th>
                        <th className="px-3 py-2.5 text-center">%</th>
                        <th className="px-3 py-2.5">Perfil</th>
                        <th className="px-3 py-2.5">Salvo por / Data</th>
                        <th className="px-3 py-2.5 text-right">Excluir</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {snapshotsSalvos.map(s => {
                        const meta = getPerfilStyleMeta(s.perfilNumero);
                        return (
                          <tr key={s.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5">
                              <div className="font-bold text-slate-900">{s.empresaNome}</div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {s.empresaInscricao ? `Inscr. ${s.empresaInscricao} • ` : ''}
                                {s.cnpj}
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-[11px] text-slate-700">{s.periodoLabel}</td>
                            <td className="px-3 py-2.5 text-center font-mono">
                              {s.qtdPresente} / {s.qtdAusente} ({s.totalInspecoes})
                            </td>
                            <td className="px-3 py-2.5 text-center font-black">{s.percentualPresenca}%</td>
                            <td className="px-3 py-2.5">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-black border ${meta.badgeClass}`}>
                                {meta.label}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-[10px] text-slate-500">
                              <div className="font-bold text-slate-700">{s.calculadoPor}</div>
                              <div>{new Date(s.calculadoEm).toLocaleString('pt-BR')}</div>
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <button
                                onClick={() => {
                                  storageService.deletePerfilAssistenciaSnapshot(s.id);
                                  toastService.success('Removido', 'Registro excluído do histórico.');
                                }}
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Excluir registro"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                onClick={() => setIsHistoricoModalOpen(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

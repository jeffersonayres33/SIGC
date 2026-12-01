import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calendar,
  CheckCircle2,
  Edit3,
  Filter,
  Landmark,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import {
  CargoDiretoria,
  MandatoConselheiroDiretoria,
  Profissional,
  TipoMandatoConselheiroDiretoria
} from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import { ymdToBr } from '../../utils/pafUtils';

const CARGOS_DIRETORIA_LABELS: { value: CargoDiretoria; label: string }[] = [
  { value: 'PRESIDENTE', label: 'Presidente' },
  { value: 'VICE_PRESIDENTE', label: 'Vice-Presidente' },
  { value: 'TESOUREIRO', label: 'Tesoureiro(a)' },
  { value: 'SECRETARIO_GERAL', label: 'Secretário(a)-Geral' }
];

const TIPO_MANDATO_LABELS: Record<TipoMandatoConselheiroDiretoria, string> = {
  CONSELHEIRO_REGIONAL: 'Conselheiro Regional (Quadriênio)',
  CONSELHEIRO_FEDERAL: 'Conselheiro Federal (Quadriênio)',
  DIRETORIA: 'Membro da Diretoria (Biênio)'
};

function addYearsYmd(startYmd: string, years: number): string {
  if (!startYmd || !/^\d{4}-\d{2}-\d{2}$/.test(startYmd)) {
    const d = new Date();
    d.setFullYear(d.getFullYear() + years);
    return d.toISOString().slice(0, 10);
  }
  const [y, m, d] = startYmd.split('-').map(Number);
  const dt = new Date(y + years, (m || 1) - 1, d || 1);
  return dt.toISOString().slice(0, 10);
}

export const ConselheirosDiretoriaView: React.FC = () => {
  const [tick, setTick] = useState(0);
  const [activeTab, setActiveTab] = useState<'mandatos' | 'profissionais'>('mandatos');

  // Filtros de consulta de Profissionais & Mandatos
  const [searchTerm, setSearchTerm] = useState('');
  const [situacaoProfFilter, setSituacaoProfFilter] = useState('TODOS');
  const [tipoMandatoFilter, setTipoMandatoFilter] = useState<'TODOS' | TipoMandatoConselheiroDiretoria | 'SEM_MANDATO'>('TODOS');
  const [vigenciaFilter, setVigenciaFilter] = useState<'TODOS' | 'VIGENTES' | 'ENCERRADOS'>('TODOS');

  // Modal de atribuição / edição de mandato
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedProf, setSelectedProf] = useState<Profissional | null>(null);
  const [editingMandatoId, setEditingMandatoId] = useState<string | null>(null);
  const [tipoMandato, setTipoMandato] = useState<TipoMandatoConselheiroDiretoria>('CONSELHEIRO_REGIONAL');
  const [cargoDiretoria, setCargoDiretoria] = useState<CargoDiretoria>('PRESIDENTE');
  const [dataInicio, setDataInicio] = useState(() => new Date().toISOString().slice(0, 10));
  const [dataFim, setDataFim] = useState(() => addYearsYmd(new Date().toISOString().slice(0, 10), 4));
  const [ativo, setAtivo] = useState(true);
  const [observacoes, setObservacoes] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => storageService.subscribe(() => setTick(t => t + 1)), []);

  const profissionais = useMemo(() => storageService.getProfissionais(), [tick]);
  const mandatos = useMemo(() => storageService.getMandatosConselheiroDiretoria(), [tick]);
  const regraCD = useMemo(() => storageService.getAcessosConselheirosDiretores(), [tick]);

  const situacoesDisponiveis = useMemo(() => {
    const set = new Set(profissionais.map(p => p.situacao).filter(Boolean));
    return ['TODOS', ...Array.from(set)];
  }, [profissionais]);

  const mandatosVigentes = useMemo(
    () => mandatos.filter(m => storageService.isMandatoVigente(m)),
    [mandatos]
  );

  const countConselheirosVigentes = mandatosVigentes.filter(
    m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
  ).length;
  const countDiretoriaVigente = mandatosVigentes.filter(m => m.tipoMandato === 'DIRETORIA').length;

  const filteredMandatos = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qDigits = searchTerm.replace(/\D/g, '');
    return mandatos.filter(m => {
      if (tipoMandatoFilter !== 'TODOS' && tipoMandatoFilter !== 'SEM_MANDATO' && m.tipoMandato !== tipoMandatoFilter) {
        return false;
      }
      const vigente = storageService.isMandatoVigente(m);
      if (vigenciaFilter === 'VIGENTES' && !vigente) return false;
      if (vigenciaFilter === 'ENCERRADOS' && vigente) return false;
      if (q) {
        const nameMatch = (m.profissionalNome || '').toLowerCase().includes(q);
        const inscMatch = (m.profissionalInscricao || '').toLowerCase().includes(q);
        const cpfMatch = qDigits && (m.profissionalCpf || '').replace(/\D/g, '').includes(qDigits);
        if (!nameMatch && !inscMatch && !cpfMatch) return false;
      }
      return true;
    });
  }, [mandatos, searchTerm, tipoMandatoFilter, vigenciaFilter]);

  const filteredProfissionais = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const qDigits = searchTerm.replace(/\D/g, '');
    return profissionais.filter(p => {
      if (situacaoProfFilter !== 'TODOS' && p.situacao !== situacaoProfFilter) return false;
      const profMandatos = storageService.getMandatosByProfissional(p.id, p.cpf, p.inscricao);
      if (tipoMandatoFilter === 'SEM_MANDATO' && profMandatos.some(m => storageService.isMandatoVigente(m))) {
        return false;
      }
      if (
        tipoMandatoFilter !== 'TODOS' &&
        tipoMandatoFilter !== 'SEM_MANDATO' &&
        !profMandatos.some(m => m.tipoMandato === tipoMandatoFilter)
      ) {
        return false;
      }
      if (q) {
        const nameMatch = (p.nome || '').toLowerCase().includes(q);
        const inscMatch = (p.inscricao || '').toLowerCase().includes(q);
        const cpfMatch = qDigits && (p.cpf || '').replace(/\D/g, '').includes(qDigits);
        const cidMatch = (p.cidade || '').toLowerCase().includes(q);
        if (!nameMatch && !inscMatch && !cpfMatch && !cidMatch) return false;
      }
      return true;
    });
  }, [profissionais, searchTerm, situacaoProfFilter, tipoMandatoFilter, tick]);

  const openAssignModal = (prof: Profissional, existing?: MandatoConselheiroDiretoria) => {
    setSelectedProf(prof);
    if (existing) {
      setEditingMandatoId(existing.id);
      setTipoMandato(existing.tipoMandato);
      setCargoDiretoria((existing.cargoDiretoria as CargoDiretoria) || 'PRESIDENTE');
      setDataInicio(existing.dataInicio || new Date().toISOString().slice(0, 10));
      setDataFim(existing.dataFim || addYearsYmd(existing.dataInicio, existing.tipoMandato === 'DIRETORIA' ? 2 : 4));
      setAtivo(existing.ativo !== false);
      setObservacoes(existing.observacoes || '');
    } else {
      const hoje = new Date().toISOString().slice(0, 10);
      setEditingMandatoId(null);
      setTipoMandato('CONSELHEIRO_REGIONAL');
      setCargoDiretoria('PRESIDENTE');
      setDataInicio(hoje);
      setDataFim(addYearsYmd(hoje, 4));
      setAtivo(true);
      setObservacoes('');
    }
    setIsModalOpen(true);
  };

  const handleTipoMandatoChange = (nextTipo: TipoMandatoConselheiroDiretoria) => {
    setTipoMandato(nextTipo);
    const years = nextTipo === 'DIRETORIA' ? 2 : 4;
    setDataFim(addYearsYmd(dataInicio, years));
  };

  const handleDataInicioChange = (nextStart: string) => {
    setDataInicio(nextStart);
    const years = tipoMandato === 'DIRETORIA' ? 2 : 4;
    setDataFim(addYearsYmd(nextStart, years));
  };

  const handleSaveMandato = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProf) return;
    if (!dataInicio || !dataFim || dataFim < dataInicio) {
      toastService.error('Período inválido', 'Informe datas válidas de início e término do mandato.');
      return;
    }

    const isDiretoria = tipoMandato === 'DIRETORIA';
    storageService.saveMandatoConselheiroDiretoria({
      id: editingMandatoId || `cd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      profissionalId: selectedProf.id,
      profissionalNome: selectedProf.nome,
      profissionalCpf: selectedProf.cpf,
      profissionalInscricao: selectedProf.inscricao,
      profissionalEmail: selectedProf.emailPessoal || selectedProf.emailComercial,
      tipoMandato,
      cargoDiretoria: isDiretoria ? cargoDiretoria : undefined,
      naturezaMandato: isDiretoria ? 'BIENIO' : 'QUADRIENIO',
      dataInicio,
      dataFim,
      ativo,
      acessoPortalConselheiro: !isDiretoria,
      acessoPortalDiretoria: isDiretoria,
      observacoes: observacoes.trim() || undefined
    });

    toastService.success(
      'Mandato Salvo',
      `${selectedProf.nome} nomeado(a) como ${TIPO_MANDATO_LABELS[tipoMandato]}.`
    );
    setIsModalOpen(false);
    setActiveTab('mandatos');
  };

  const handleDeleteMandato = (id: string) => {
    storageService.deleteMandatoConselheiroDiretoria(id);
    setConfirmDeleteId(null);
    toastService.info('Mandato removido', 'O registro de mandato foi excluído.');
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-700">
            <Landmark className="w-4 h-4" />
            <span>Governança Institucional & PAF</span>
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 mt-0.5">
            Conselheiros e Diretoria
          </h1>
          <p className="text-xs text-slate-600 mt-1">
            Consulte profissionais cadastrados e atribua mandatos de Conselheiro (Quadriênio) ou Diretoria (Biênio). Os acessos ao Portal PF e ao Processo Integral do PAF são aplicados globalmente a todos os Conselheiros e Diretores em <strong>Painel do Administrador &gt; Configuração &gt; Inscrito &gt; Conselheiros e Diretores</strong>.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('profissionais')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nomear Profissional</span>
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Conselheiros Vigentes (Quadriênio)</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">{countConselheirosVigentes}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Diretoria Vigente (Biênio)</div>
          <div className="text-2xl font-extrabold text-indigo-700 tabular-nums mt-1">{countDiretoriaVigente}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Total de Mandatos Registrados</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">{mandatos.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-500">Profissionais Cadastrados (Base)</div>
          <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">{profissionais.length}</div>
        </div>
      </div>

      {/* Abas & Barra de Filtros */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 px-4 pt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('mandatos')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'mandatos'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Mandatos Nomeados ({mandatos.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profissionais')}
              className={`px-3.5 py-2 text-xs font-bold border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'profissionais'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Consultar Profissionais Cadastrados ({profissionais.length})
            </button>
          </div>
        </div>

        {/* Filtros */}
        <div className="p-4 bg-slate-50/70 border-b border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por nome, CPF, inscrição CRF ou município..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <select
              value={tipoMandatoFilter}
              onChange={e => setTipoMandatoFilter(e.target.value as any)}
              className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="TODOS">Todos os Cargos / Tipos</option>
              <option value="CONSELHEIRO_REGIONAL">Conselheiro Regional (Quadriênio)</option>
              <option value="CONSELHEIRO_FEDERAL">Conselheiro Federal (Quadriênio)</option>
              <option value="DIRETORIA">Membro da Diretoria (Biênio)</option>
              {activeTab === 'profissionais' && <option value="SEM_MANDATO">Sem Mandato Vigente</option>}
            </select>
          </div>

          <div>
            {activeTab === 'mandatos' ? (
              <select
                value={vigenciaFilter}
                onChange={e => setVigenciaFilter(e.target.value as any)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="TODOS">Vigência: Todos</option>
                <option value="VIGENTES">Somente Vigentes</option>
                <option value="ENCERRADOS">Encerrados / Inativos</option>
              </select>
            ) : (
              <select
                value={situacaoProfFilter}
                onChange={e => setSituacaoProfFilter(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                {situacoesDisponiveis.map(sit => (
                  <option key={sit} value={sit}>
                    {sit === 'TODOS' ? 'Situação Cadastral: Todas' : sit}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Tabela de Mandatos */}
        {activeTab === 'mandatos' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="px-4 py-3">Profissional / Inscrição</th>
                  <th className="px-4 py-3">Cargo & Natureza</th>
                  <th className="px-4 py-3">Período do Mandato</th>
                  <th className="px-4 py-3">Acessos Portal PF (PAF)</th>
                  <th className="px-4 py-3">Situação</th>
                  <th className="px-4 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredMandatos.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      Nenhum mandato encontrado. Selecione um profissional na aba "Consultar Profissionais Cadastrados" para nomear Conselheiros ou Diretoria.
                    </td>
                  </tr>
                ) : (
                  filteredMandatos.map(m => {
                    const vigente = storageService.isMandatoVigente(m);
                    const cargoTxt =
                      m.tipoMandato === 'DIRETORIA'
                        ? CARGOS_DIRETORIA_LABELS.find(c => c.value === m.cargoDiretoria)?.label || m.cargoDiretoria || 'Diretoria'
                        : m.tipoMandato === 'CONSELHEIRO_FEDERAL'
                        ? 'Conselheiro Federal'
                        : 'Conselheiro Regional';
                    return (
                      <tr key={m.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{m.profissionalNome}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {m.profissionalInscricao} • CPF {m.profissionalCpf}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{cargoTxt}</div>
                          <div className="text-[11px] text-slate-500">
                            {m.naturezaMandato === 'BIENIO' ? 'Biênio (Diretoria)' : 'Quadriênio (Conselho)'}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {ymdToBr(m.dataInicio)} até {ymdToBr(m.dataFim)}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-700">
                          {m.tipoMandato === 'DIRETORIA' ? (
                            <>
                              <div className={`font-semibold ${regraCD.permiteAcessoPortalDiretoria ? 'text-amber-700' : 'text-slate-400'}`}>
                                • Portal Diretoria (Global): {regraCD.permiteAcessoPortalDiretoria ? 'Liberado' : 'Bloqueado'}
                              </div>
                              <div className={`mt-0.5 font-semibold ${regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.processoIntegralPaf ? 'text-emerald-700' : 'text-slate-400'}`}>
                                • Processo Integral PAF: {regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.processoIntegralPaf ? 'Liberado (Global)' : 'Bloqueado (Global)'}
                              </div>
                            </>
                          ) : (
                            <>
                              <div className={`font-semibold ${regraCD.permiteAcessoPortalConselheiro ? 'text-indigo-700' : 'text-slate-400'}`}>
                                • Portal Conselheiro (Global): {regraCD.permiteAcessoPortalConselheiro ? 'Liberado' : 'Bloqueado'}
                              </div>
                              <div className={`mt-0.5 font-semibold ${regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.processoIntegralPaf ? 'text-emerald-700' : 'text-slate-400'}`}>
                                • Processo Integral PAF: {regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.processoIntegralPaf ? 'Liberado (Global)' : 'Bloqueado (Global)'}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {vigente ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Vigente
                            </span>
                          ) : (
                            <span className="text-slate-400 font-semibold">Encerrado / Inativo</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const prof = profissionais.find(p => p.id === m.profissionalId) || {
                                  id: m.profissionalId,
                                  nome: m.profissionalNome,
                                  cpf: m.profissionalCpf,
                                  inscricao: m.profissionalInscricao
                                } as Profissional;
                                openAssignModal(prof, m);
                              }}
                              className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg cursor-pointer"
                              title="Editar mandato"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            {confirmDeleteId === m.id ? (
                              <button
                                type="button"
                                onClick={() => handleDeleteMandato(m.id)}
                                className="px-2 py-1 bg-rose-600 text-white text-[11px] font-bold rounded cursor-pointer"
                              >
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(m.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                                title="Excluir mandato"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Tabela de Profissionais Cadastrados para Seleção */
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase text-slate-500">
                  <th className="px-4 py-3">Inscrição</th>
                  <th className="px-4 py-3">Profissional / CPF</th>
                  <th className="px-4 py-3">Situação Cadastral</th>
                  <th className="px-4 py-3">Cidade / UF</th>
                  <th className="px-4 py-3">Mandatos Atuais</th>
                  <th className="px-4 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredProfissionais.slice(0, 60).map(p => {
                  const profMandatos = storageService.getMandatosByProfissional(p.id, p.cpf, p.inscricao);
                  const vigentes = profMandatos.filter(m => storageService.isMandatoVigente(m));
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-bold text-slate-800 whitespace-nowrap">{p.inscricao}</td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{p.nome}</div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">CPF {p.cpf}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-slate-700">{p.situacao}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{p.cidade}/{p.uf}</td>
                      <td className="px-4 py-3">
                        {vigentes.length === 0 ? (
                          <span className="text-slate-400">Nenhum mandato vigente</span>
                        ) : (
                          <div className="space-y-0.5">
                            {vigentes.map(v => (
                              <div key={v.id} className="text-[11px] font-semibold text-indigo-700">
                                {v.tipoMandato === 'DIRETORIA'
                                  ? `Diretoria (${CARGOS_DIRETORIA_LABELS.find(c => c.value === v.cargoDiretoria)?.label || v.cargoDiretoria})`
                                  : v.tipoMandato === 'CONSELHEIRO_FEDERAL'
                                  ? 'Conselheiro Federal'
                                  : 'Conselheiro Regional'}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAssignModal(p)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer transition-colors"
                        >
                          <Award className="w-3.5 h-3.5" />
                          <span>Atribuir Cargo</span>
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

      {/* Modal de Nomeação / Edição de Mandato */}
      {isModalOpen && selectedProf && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider">
                  {editingMandatoId ? 'Editar Mandato Institucional' : 'Atribuir Cargo de Conselheiro / Diretoria'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {selectedProf.nome} • {selectedProf.inscricao}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMandato} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Tipo de Mandato *</label>
                <select
                  value={tipoMandato}
                  onChange={e => handleTipoMandatoChange(e.target.value as TipoMandatoConselheiroDiretoria)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 bg-white"
                >
                  <option value="CONSELHEIRO_REGIONAL">Conselheiro Regional — Quadriênio (4 anos)</option>
                  <option value="CONSELHEIRO_FEDERAL">Conselheiro Federal — Quadriênio (4 anos)</option>
                  <option value="DIRETORIA">Membro da Diretoria Executiva — Biênio (2 anos)</option>
                </select>
              </div>

              {tipoMandato === 'DIRETORIA' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Cargo na Diretoria (Biênio) *</label>
                  <select
                    value={cargoDiretoria}
                    onChange={e => setCargoDiretoria(e.target.value as CargoDiretoria)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold text-slate-800 bg-white"
                  >
                    {CARGOS_DIRETORIA_LABELS.map(c => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data de Início *</label>
                  <input
                    type="date"
                    value={dataInicio}
                    onChange={e => handleDataInicioChange(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Data Final ({tipoMandato === 'DIRETORIA' ? 'Biênio' : 'Quadriênio'}) *
                  </label>
                  <input
                    type="date"
                    value={dataFim}
                    onChange={e => setDataFim(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-indigo-600" />
                  <span>Regra Global de Acessos (Portal PF & Processo Integral do PAF)</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Não há liberação individual por nomeado: todos os profissionais cadastrados como{' '}
                  <strong>{tipoMandato === 'DIRETORIA' ? 'Diretor' : 'Conselheiro'}</strong> com mandato vigente seguem a política global definida em{' '}
                  <strong>Painel do Administrador &gt; Configuração &gt; Inscrito &gt; Conselheiros e Diretores</strong>.
                </p>
                <label className="flex items-center gap-2 cursor-pointer pt-1 border-t border-slate-200">
                  <input
                    type="checkbox"
                    checked={ativo}
                    onChange={e => setAtivo(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  <span className="font-bold text-emerald-800">Mandato Ativo / Vigente</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Portaria / Ata de Posse / Observações</label>
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={e => setObservacoes(e.target.value)}
                  placeholder="Ex: Termo de Posse nº 01/2026 — Quadriênio 2026–2029..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Salvar Nomeação & Acesso
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useMemo } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Edit3,
  Copy,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  GitBranch,
  Zap,
  X,
  Check
} from 'lucide-react';
import {
  PafRegraAcao,
  PafRegraCampoCondicao,
  PafRegraCondicao,
  PafRegraCorDestaque,
  PafRegraOperador,
  PafRegraTipoAcao,
  PafRegraVisual,
  ProcessoAdministrativoFiscal
} from '../../types';
import { FASES_PAF_META, NATUREZAS_INFRACAO_POP } from '../../utils/pafUtils';
import {
  CAMPO_CONDICAO_LABELS,
  DEFAULT_PAF_REGRAS_VISUAIS,
  OPERADOR_CONDICAO_LABELS,
  PAF_ROW_COLOR_STYLES,
  PAF_RULE_TEMPLATES,
  TIPO_ACAO_LABELS,
  buildPafRuleReadableSummary,
  doesRuleMatchPaf
} from '../../utils/pafRuleEngine';

interface PafMotorRegrasVisualProps {
  regras: PafRegraVisual[];
  onChange: (nextRegras: PafRegraVisual[]) => void;
  allPafs: ProcessoAdministrativoFiscal[];
}

const CAMPOS_OPTIONS = Object.keys(CAMPO_CONDICAO_LABELS) as PafRegraCampoCondicao[];
const OPERADORES_OPTIONS = Object.keys(OPERADOR_CONDICAO_LABELS) as PafRegraOperador[];
const ACOES_OPTIONS = Object.keys(TIPO_ACAO_LABELS) as PafRegraTipoAcao[];
const CORES_OPTIONS: PafRegraCorDestaque[] = ['azul', 'amarelo', 'laranja', 'vermelho', 'roxo', 'verde'];

const getDefaultValorForCampo = (campo: PafRegraCampoCondicao): string => {
  switch (campo) {
    case 'ORIGEM_INSTAURACAO':
      return 'FISCALIZACAO_ELETRONICA';
    case 'NATUREZA_INFRACAO':
      return NATUREZAS_INFRACAO_POP[0] || '1 - Ilegal';
    case 'LOCALIDADE':
      return 'CAPITAL';
    case 'REINCIDENCIA':
      return 'REINCIDENTE';
    case 'GRAU_MULTA':
      return '2';
    case 'FASE_ATUAL':
      return 'PRAZO_DEFESA';
    case 'CLASSIFICACAO_DEFESA':
      return 'TEMPESTIVA';
    case 'DEFESA_RECEBIDA_PORTAL':
      return 'SIM';
    case 'DIAS_PRAZO_RESTANTE':
      return '2';
    default:
      return '';
  }
};

const getDefaultValorForAcao = (tipo: PafRegraTipoAcao): string => {
  switch (tipo) {
    case 'NOTIFICAR_MENU_AZUL':
      return 'true';
    case 'DESTACAR_LINHA_AZUL':
      return 'azul';
    case 'DESTACAR_LINHA_COR':
      return 'laranja';
    case 'DEFINIR_PRAZO_DEFESA':
      return '5';
    case 'DEFINIR_PRAZO_INSTRUCAO':
      return '15';
    case 'APLICAR_VALOR_MULTA':
      return '1760';
    case 'ENCAMINHAR_SETOR':
      return 'Assessoria Jurídica';
    case 'EXIBIR_ALERTA_NO_PAF':
      return 'Atenção Prioritária no Processo';
    default:
      return '';
  }
};

export const PafMotorRegrasVisual: React.FC<PafMotorRegrasVisualProps> = ({
  regras,
  onChange,
  allPafs
}) => {
  const [editingRule, setEditingRule] = useState<PafRegraVisual | null>(null);
  const [editingMode, setEditingMode] = useState<'create' | 'edit'>('edit');

  const orderedRegras = useMemo(
    () => [...regras].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)),
    [regras]
  );

  const normalizeAndEmit = (list: PafRegraVisual[]) => {
    const normalized = list.map((r, idx) => ({
      ...r,
      ordem: idx + 1
    }));
    onChange(normalized);
  };

  const handleToggleAtivo = (id: string) => {
    normalizeAndEmit(
      orderedRegras.map(r => (r.id === id ? { ...r, ativo: !r.ativo } : r))
    );
  };

  const handleMove = (id: string, dir: -1 | 1) => {
    const idx = orderedRegras.findIndex(r => r.id === id);
    if (idx < 0) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= orderedRegras.length) return;
    const copy = [...orderedRegras];
    const tmp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = tmp;
    normalizeAndEmit(copy);
  };

  const handleDuplicate = (regra: PafRegraVisual) => {
    const clone: PafRegraVisual = {
      ...regra,
      id: `paf-regra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nome: `${regra.nome} (Cópia)`,
      condicoes: regra.condicoes.map(c => ({ ...c, id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` })),
      acoes: regra.acoes.map(a => ({ ...a, id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` }))
    };
    normalizeAndEmit([...orderedRegras, clone]);
  };

  const handleDelete = (id: string) => {
    normalizeAndEmit(orderedRegras.filter(r => r.id !== id));
    if (editingRule?.id === id) setEditingRule(null);
  };

  const handleResetDefaults = () => {
    normalizeAndEmit(
      DEFAULT_PAF_REGRAS_VISUAIS.map(r => ({
        ...r,
        condicoes: r.condicoes.map(c => ({ ...c })),
        acoes: r.acoes.map(a => ({ ...a }))
      }))
    );
    setEditingRule(null);
  };

  const handleCreateNew = () => {
    const nova: PafRegraVisual = {
      id: `paf-regra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      nome: 'Nova Regra PAF',
      descricao: '',
      ativo: true,
      ordem: orderedRegras.length + 1,
      operadorLogico: 'E',
      condicoes: [
        {
          id: `c-${Date.now()}`,
          campo: 'ORIGEM_INSTAURACAO',
          operador: 'IGUAL',
          valor: 'FISCALIZACAO_ELETRONICA'
        }
      ],
      acoes: [
        {
          id: `a-${Date.now()}`,
          tipo: 'NOTIFICAR_MENU_AZUL',
          valor: 'true'
        },
        {
          id: `a-${Date.now() + 1}`,
          tipo: 'DESTACAR_LINHA_AZUL',
          valor: 'azul'
        }
      ]
    };
    setEditingMode('create');
    setEditingRule(nova);
  };

  const handleApplyTemplate = (tpl: (typeof PAF_RULE_TEMPLATES)[number]) => {
    const nova: PafRegraVisual = {
      ...tpl,
      id: `paf-regra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      ordem: orderedRegras.length + 1,
      condicoes: tpl.condicoes.map((c, i) => ({ ...c, id: `c-${Date.now()}-${i}` })),
      acoes: tpl.acoes.map((a, i) => ({ ...a, id: `a-${Date.now()}-${i}` }))
    };
    normalizeAndEmit([...orderedRegras, nova]);
  };

  const handleSaveEditedRule = () => {
    if (!editingRule) return;
    const cleanRule: PafRegraVisual = {
      ...editingRule,
      nome: editingRule.nome.trim() || `Regra PAF #${orderedRegras.length + 1}`
    };
    if (editingMode === 'create') {
      normalizeAndEmit([...orderedRegras, cleanRule]);
    } else {
      normalizeAndEmit(orderedRegras.map(r => (r.id === cleanRule.id ? cleanRule : r)));
    }
    setEditingRule(null);
  };

  const renderConditionValueInput = (cond: PafRegraCondicao, idx: number) => {
    const updateCond = (patch: Partial<PafRegraCondicao>) => {
      if (!editingRule) return;
      const next = editingRule.condicoes.map((c, i) => (i === idx ? { ...c, ...patch } : c));
      setEditingRule({ ...editingRule, condicoes: next });
    };

    if (cond.campo === 'ORIGEM_INSTAURACAO') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="FISCALIZACAO_ELETRONICA">Auto de Infração da Fiscalização Eletrônica</option>
          <option value="SINCRONIZACAO">Sincronização Manual de Autos</option>
        </select>
      );
    }

    if (cond.campo === 'NATUREZA_INFRACAO' && cond.operador !== 'CONTEM') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          {NATUREZAS_INFRACAO_POP.map(n => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      );
    }

    if (cond.campo === 'LOCALIDADE') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="CAPITAL">Capital</option>
          <option value="INTERIOR">Interior</option>
        </select>
      );
    }

    if (cond.campo === 'REINCIDENCIA') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="REINCIDENTE">Reincidente (nos últimos 5 anos)</option>
          <option value="PRIMARIO">Primário (sem reincidência)</option>
        </select>
      );
    }

    if (cond.campo === 'GRAU_MULTA') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="1">1ª Multa (Grau 1)</option>
          <option value="2">2ª Multa (Grau 2)</option>
          <option value="3">3ª+ Multa (Grau 3)</option>
        </select>
      );
    }

    if (cond.campo === 'FASE_ATUAL') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          {Object.keys(FASES_PAF_META).map(fk => (
            <option key={fk} value={fk}>{(FASES_PAF_META as any)[fk].shortLabel}</option>
          ))}
        </select>
      );
    }

    if (cond.campo === 'CLASSIFICACAO_DEFESA') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="AGUARDANDO_PRAZO">Aguardando Prazo</option>
          <option value="TEMPESTIVA">Tempestiva</option>
          <option value="INTEMPESTIVA">Intempestiva</option>
          <option value="SEM_DEFESA">Sem Defesa</option>
        </select>
      );
    }

    if (cond.campo === 'DEFESA_RECEBIDA_PORTAL') {
      return (
        <select
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
        >
          <option value="SIM">Sim (Defesa aguardando ação)</option>
          <option value="NAO">Não</option>
        </select>
      );
    }

    if (cond.campo === 'DIAS_PRAZO_RESTANTE') {
      return (
        <input
          type="number"
          value={cond.valor}
          onChange={e => updateCond({ valor: e.target.value })}
          placeholder="Dias (ex: 2 ou 0)"
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold w-28"
        />
      );
    }

    return (
      <input
        type="text"
        value={cond.valor}
        onChange={e => updateCond({ valor: e.target.value })}
        placeholder="Valor..."
        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
      />
    );
  };

  const renderActionValueInput = (acao: PafRegraAcao, idx: number) => {
    const updateAcao = (patch: Partial<PafRegraAcao>) => {
      if (!editingRule) return;
      const next = editingRule.acoes.map((a, i) => (i === idx ? { ...a, ...patch } : a));
      setEditingRule({ ...editingRule, acoes: next });
    };

    if (acao.tipo === 'NOTIFICAR_MENU_AZUL') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px] font-bold">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600 border border-blue-800" />
          Bolinha Azul na frente do menu PAF
        </span>
      );
    }

    if (acao.tipo === 'DESTACAR_LINHA_AZUL') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-100 border border-blue-300 text-blue-950 text-[11px] font-bold">
          Linha da Tabela em Azul
        </span>
      );
    }

    if (acao.tipo === 'DESTACAR_LINHA_COR') {
      return (
        <div className="flex items-center gap-1.5">
          <select
            value={acao.valor || 'azul'}
            onChange={e => updateAcao({ valor: e.target.value })}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
          >
            {CORES_OPTIONS.map(c => (
              <option key={c} value={c}>{PAF_ROW_COLOR_STYLES[c].label}</option>
            ))}
          </select>
          <span
            className={`w-4 h-4 rounded-full border ${
              PAF_ROW_COLOR_STYLES[(acao.valor as PafRegraCorDestaque) || 'azul']?.dotClass || 'bg-blue-600'
            }`}
          />
        </div>
      );
    }

    if (
      acao.tipo === 'DEFINIR_PRAZO_DEFESA' ||
      acao.tipo === 'DEFINIR_PRAZO_INSTRUCAO' ||
      acao.tipo === 'APLICAR_VALOR_MULTA'
    ) {
      return (
        <input
          type="number"
          step={acao.tipo === 'APLICAR_VALOR_MULTA' ? '0.01' : '1'}
          value={acao.valor}
          onChange={e => updateAcao({ valor: e.target.value })}
          placeholder={acao.tipo === 'APLICAR_VALOR_MULTA' ? 'Valor R$' : 'Dias'}
          className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold w-32"
        />
      );
    }

    return (
      <input
        type="text"
        value={acao.valor}
        onChange={e => updateAcao({ valor: e.target.value })}
        placeholder={acao.tipo === 'ENCAMINHAR_SETOR' ? 'Ex: DEFIS / Jurídico' : 'Texto do alerta...'}
        className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold flex-1 min-w-[180px]"
      />
    );
  };

  return (
    <div className="space-y-4">
      {/* Intro & Actions */}
      <div className="bg-gradient-to-r from-indigo-50 via-blue-50 to-slate-50 border border-indigo-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-600 text-white shrink-0">
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs font-extrabold text-slate-900">
              Motor de Regras Visual do PAF (Fluxo SE → ENTÃO)
            </h4>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Configure notificações automáticas (bolinha azul no menu), destaques visuais de linha, prazos e alertas por condição sem código.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-[11px] font-bold cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Padrão
          </button>
          <button
            type="button"
            onClick={handleCreateNew}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Regra Visual
          </button>
        </div>
      </div>

      {/* Quick Templates */}
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <span className="font-bold text-slate-500 flex items-center gap-1 mr-1">
          <Sparkles className="w-3 h-3 text-indigo-500" />
          Modelos Rápidos:
        </span>
        {PAF_RULE_TEMPLATES.map((tpl, i) => (
          <button
            key={i}
            type="button"
            onClick={() => handleApplyTemplate(tpl)}
            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 hover:text-indigo-800 border border-slate-200 hover:border-indigo-300 font-semibold text-slate-700 transition-colors cursor-pointer"
          >
            + {tpl.nome}
          </button>
        ))}
      </div>

      {/* Visual Editor Panel (focused sub-modal when creating or editing) */}
      {editingRule && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xl max-w-3xl w-full max-h-[88vh] overflow-y-auto space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-extrabold text-indigo-950 uppercase">
                {editingMode === 'create' ? 'Criar Nova Regra Visual' : 'Editar Regra Visual'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setEditingRule(null)}
              className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Nome da Regra *</label>
              <input
                type="text"
                value={editingRule.nome}
                onChange={e => setEditingRule({ ...editingRule, nome: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold"
                placeholder="Ex: Novo Auto da Fiscalização Eletrônica"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Operador Lógico das Condições</label>
              <select
                value={editingRule.operadorLogico}
                onChange={e => setEditingRule({ ...editingRule, operadorLogico: e.target.value as 'E' | 'OU' })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
              >
                <option value="E">TODAS as condições (E / AND)</option>
                <option value="OU">QUALQUER condição (OU / OR)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Descrição (opcional)</label>
            <input
              type="text"
              value={editingRule.descricao || ''}
              onChange={e => setEditingRule({ ...editingRule, descricao: e.target.value })}
              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
              placeholder="Descreva quando esta regra deve atuar..."
            />
          </div>

          {/* SE (Condições) */}
          <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-sky-900 uppercase">
                <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white text-[10px]">SE</span>
                Condições de Gatilho
              </span>
              <button
                type="button"
                onClick={() =>
                  setEditingRule({
                    ...editingRule,
                    condicoes: [
                      ...editingRule.condicoes,
                      {
                        id: `c-${Date.now()}`,
                        campo: 'NATUREZA_INFRACAO',
                        operador: 'CONTEM',
                        valor: 'Sem RT'
                      }
                    ]
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-sky-600 hover:bg-sky-700 text-white text-[10px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Condição
              </button>
            </div>

            {editingRule.condicoes.map((cond, idx) => (
              <div key={cond.id} className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-sky-200">
                <select
                  value={cond.campo}
                  onChange={e => {
                    const nextCampo = e.target.value as PafRegraCampoCondicao;
                    const next = editingRule.condicoes.map((c, i) =>
                      i === idx
                        ? { ...c, campo: nextCampo, valor: getDefaultValorForCampo(nextCampo) }
                        : c
                    );
                    setEditingRule({ ...editingRule, condicoes: next });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  {CAMPOS_OPTIONS.map(cm => (
                    <option key={cm} value={cm}>{CAMPO_CONDICAO_LABELS[cm]}</option>
                  ))}
                </select>

                <select
                  value={cond.operador}
                  onChange={e => {
                    const next = editingRule.condicoes.map((c, i) =>
                      i === idx ? { ...c, operador: e.target.value as PafRegraOperador } : c
                    );
                    setEditingRule({ ...editingRule, condicoes: next });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  {OPERADORES_OPTIONS.map(op => (
                    <option key={op} value={op}>{OPERADOR_CONDICAO_LABELS[op]}</option>
                  ))}
                </select>

                {renderConditionValueInput(cond, idx)}

                {editingRule.condicoes.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingRule({
                        ...editingRule,
                        condicoes: editingRule.condicoes.filter((_, i) => i !== idx)
                      })
                    }
                    className="p-1.5 rounded hover:bg-rose-50 text-rose-600 cursor-pointer ml-auto"
                    title="Remover condição"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* ENTÃO (Ações) */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-900 uppercase">
                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px]">ENTÃO</span>
                Ações Automáticas do Módulo PAF
              </span>
              <button
                type="button"
                onClick={() =>
                  setEditingRule({
                    ...editingRule,
                    acoes: [
                      ...editingRule.acoes,
                      {
                        id: `a-${Date.now()}`,
                        tipo: 'EXIBIR_ALERTA_NO_PAF',
                        valor: 'Verificar processo com prioridade'
                      }
                    ]
                  })
                }
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Ação
              </button>
            </div>

            {editingRule.acoes.map((acao, idx) => (
              <div key={acao.id} className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-emerald-200">
                <select
                  value={acao.tipo}
                  onChange={e => {
                    const nextTipo = e.target.value as PafRegraTipoAcao;
                    const next = editingRule.acoes.map((a, i) =>
                      i === idx ? { ...a, tipo: nextTipo, valor: getDefaultValorForAcao(nextTipo) } : a
                    );
                    setEditingRule({ ...editingRule, acoes: next });
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                >
                  {ACOES_OPTIONS.map(ac => (
                    <option key={ac} value={ac}>{TIPO_ACAO_LABELS[ac]}</option>
                  ))}
                </select>

                {renderActionValueInput(acao, idx)}

                {editingRule.acoes.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setEditingRule({
                        ...editingRule,
                        acoes: editingRule.acoes.filter((_, i) => i !== idx)
                      })
                    }
                    className="p-1.5 rounded hover:bg-rose-50 text-rose-600 cursor-pointer ml-auto"
                    title="Remover ação"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="bg-indigo-50/70 border border-indigo-200 text-slate-800 rounded-xl p-3 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="font-mono leading-relaxed">{buildPafRuleReadableSummary(editingRule)}</span>
            <span className="px-2.5 py-0.5 rounded-md bg-white border border-indigo-200 text-indigo-700 font-semibold shrink-0 tabular-nums">
              {allPafs.filter(p => doesRuleMatchPaf(p, { ...editingRule, ativo: true })).length} PAF(s) atuais
            </span>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingRule(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSaveEditedRule}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              Salvar Regra
            </button>
          </div>
          </div>
        </div>
      )}

      {/* List of Visual Rules */}
      {orderedRegras.length === 0 ? (
        <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-2">
          <p className="text-xs font-bold text-slate-600">Nenhuma regra configurada no Motor Visual do PAF.</p>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold cursor-pointer"
          >
            Restaurar Regras Padrão
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {orderedRegras.map((regra, idx) => {
            const matchesCount = allPafs.filter(p => doesRuleMatchPaf(p, regra)).length;
            const hasBlueAction = regra.acoes.some(
              a => a.tipo === 'NOTIFICAR_MENU_AZUL' || a.tipo === 'DESTACAR_LINHA_AZUL'
            );
            const customColorAction = regra.acoes.find(a => a.tipo === 'DESTACAR_LINHA_COR');
            const badgeStyle = hasBlueAction
              ? PAF_ROW_COLOR_STYLES.azul
              : customColorAction
              ? PAF_ROW_COLOR_STYLES[(customColorAction.valor as PafRegraCorDestaque) || 'azul']
              : null;

            return (
              <div
                key={regra.id}
                className={`rounded-xl border p-3 transition-all ${
                  regra.ativo
                    ? 'bg-white border-slate-200 shadow-2xs'
                    : 'bg-slate-50 border-slate-200 opacity-65'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[10px] font-mono font-extrabold text-slate-700 shrink-0 mt-0.5">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {badgeStyle && (
                          <span className={`w-2.5 h-2.5 rounded-full border shrink-0 ${badgeStyle.dotClass}`} />
                        )}
                        <span className="text-xs font-extrabold text-slate-900">{regra.nome}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                          regra.ativo
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-500 border-slate-200'
                        }`}>
                          {regra.ativo ? 'Ativa' : 'Inativa'}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 tabular-nums">
                          {matchesCount} PAF(s)
                        </span>
                      </div>
                      {regra.descricao && (
                        <p className="text-[11px] text-slate-500 mt-0.5">{regra.descricao}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleAtivo(regra.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                        regra.ativo
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                      title={regra.ativo ? 'Desativar regra' : 'Ativar regra'}
                    >
                      {regra.ativo ? 'Ativa' : 'Ativar'}
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMove(regra.id, -1)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Subir prioridade"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedRegras.length - 1}
                      onClick={() => handleMove(regra.id, 1)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                      title="Descer prioridade"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMode('edit');
                        setEditingRule({
                          ...regra,
                          condicoes: regra.condicoes.map(c => ({ ...c })),
                          acoes: regra.acoes.map(a => ({ ...a }))
                        });
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-indigo-50 text-indigo-700 cursor-pointer"
                      title="Editar regra visual"
                    >
                      <Edit3 className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(regra)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer"
                      title="Duplicar regra"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(regra.id)}
                      className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer"
                      title="Excluir regra"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Visual SE -> ENTAO Flow */}
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-1.5 py-0.5 rounded bg-sky-600 text-white font-extrabold text-[10px]">SE</span>
                  {regra.condicoes.map((c, ci) => (
                    <React.Fragment key={c.id}>
                      {ci > 0 && (
                        <span className="px-1 font-extrabold text-sky-700 text-[10px]">{regra.operadorLogico}</span>
                      )}
                      <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-sky-900 font-semibold">
                        {CAMPO_CONDICAO_LABELS[c.campo]} <strong>{c.operador.replace('_', ' ')}</strong> {c.valor}
                      </span>
                    </React.Fragment>
                  ))}
                  <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-extrabold text-[10px] ml-1">ENTÃO</span>
                  {regra.acoes.map(a => (
                    <span
                      key={a.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                        a.tipo === 'NOTIFICAR_MENU_AZUL' || a.tipo === 'DESTACAR_LINHA_AZUL'
                          ? 'bg-blue-50 border-blue-300 text-blue-900'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      }`}
                    >
                      {(a.tipo === 'NOTIFICAR_MENU_AZUL' || a.tipo === 'DESTACAR_LINHA_AZUL') && (
                        <span className="w-2 h-2 rounded-full bg-blue-600" />
                      )}
                      {TIPO_ACAO_LABELS[a.tipo]}
                      {a.tipo !== 'NOTIFICAR_MENU_AZUL' && a.tipo !== 'DESTACAR_LINHA_AZUL' && a.valor
                        ? `: ${a.valor}`
                        : ''}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
        <span>
          Todas as regras adicionadas, editadas, ativadas ou reordenadas aqui são <strong>salvas automaticamente</strong> no banco de dados e aplicadas em tempo real na tabela e no menu lateral do PAF.
        </span>
      </div>
    </div>
  );
};

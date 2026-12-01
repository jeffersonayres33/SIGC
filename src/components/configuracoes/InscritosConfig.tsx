import React, { useState, useEffect } from 'react';
import { 
  User, 
  Building2, 
  ShieldCheck, 
  Save, 
  RotateCcw, 
  Check, 
  Lock, 
  Unlock, 
  FileCheck2, 
  FileText, 
  Coins, 
  BadgeCheck, 
  IdCard, 
  Building,
  Edit3,
  Eye,
  QrCode,
  Receipt,
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  Send,
  SlidersHorizontal,
  Landmark,
  Gavel,
  FileStack,
  Scale,
  RotateCw
} from 'lucide-react';
import {
  storageService,
  DEFAULT_ACESSOS_INSCRITO_PF,
  DEFAULT_ACESSOS_INSCRITO_PJ,
  DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES
} from '../../services/storageService';
import {
  RegraAcessoInscrito,
  RegraAcessoConselheirosDiretores,
  RecursoConfigPortal
} from '../../types';
import { toastService } from '../../services/toastService';

export type InscritoSubTab = 'PF' | 'PJ' | 'CONSELHEIROS_DIRETORES';

interface InscritosConfigProps {
  initialSubTab?: InscritoSubTab;
}

export const InscritosConfig: React.FC<InscritosConfigProps> = ({ initialSubTab = 'PF' }) => {
  const [subTab, setSubTab] = useState<InscritoSubTab>(initialSubTab);
  const [regraPF, setRegraPF] = useState<RegraAcessoInscrito>(() => storageService.getAcessosInscritoPF());
  const [regraPJ, setRegraPJ] = useState<RegraAcessoInscrito>(() => storageService.getAcessosInscritoPJ());
  const [regraCD, setRegraCD] = useState<RegraAcessoConselheirosDiretores>(() =>
    storageService.getAcessosConselheirosDiretores()
  );
  const [mandatosCount, setMandatosCount] = useState(() => {
    const all = storageService.getMandatosConselheiroDiretoria().filter(m => storageService.isMandatoVigente(m));
    return {
      conselheiros: all.filter(
        m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
      ).length,
      diretores: all.filter(m => m.tipoMandato === 'DIRETORIA').length
    };
  });
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    const unsub = storageService.subscribe(() => {
      setRegraPF(storageService.getAcessosInscritoPF());
      setRegraPJ(storageService.getAcessosInscritoPJ());
      setRegraCD(storageService.getAcessosConselheirosDiretores());
      const all = storageService.getMandatosConselheiroDiretoria().filter(m => storageService.isMandatoVigente(m));
      setMandatosCount({
        conselheiros: all.filter(
          m => m.tipoMandato === 'CONSELHEIRO_REGIONAL' || m.tipoMandato === 'CONSELHEIRO_FEDERAL'
        ).length,
        diretores: all.filter(m => m.tipoMandato === 'DIRETORIA').length
      });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const activeRegra = subTab === 'PF' ? regraPF : regraPJ;
  const setActiveRegra = (updater: (prev: RegraAcessoInscrito) => RegraAcessoInscrito) => {
    if (subTab === 'PF') {
      setRegraPF(updater);
    } else {
      setRegraPJ(updater);
    }
    setHasChanges(true);
  };

  const updateRegraCD = (
    updater: (prev: RegraAcessoConselheirosDiretores) => RegraAcessoConselheirosDiretores
  ) => {
    setRegraCD(updater);
    setHasChanges(true);
  };

  // Garante que o objeto recursosPortal exista e tenha defaults
  const getRecursoState = (key: string): RecursoConfigPortal => {
    const r = activeRegra.recursosPortal?.[key];
    if (r !== undefined) return r;
    return { liberado: true, permiteEditar: true, permiteEmitir: true };
  };

  const setRecursoField = (key: string, field: 'liberado' | 'permiteEditar' | 'permiteEmitir', value: boolean) => {
    setActiveRegra(prev => {
      const current = prev.recursosPortal?.[key] || { liberado: true, permiteEditar: true, permiteEmitir: true };
      const updatedRecurso: RecursoConfigPortal = {
        ...current,
        [field]: value
      };

      // Se desativou liberado, desativa também os sub-privilégios
      if (field === 'liberado' && !value) {
        updatedRecurso.permiteEditar = false;
        updatedRecurso.permiteEmitir = false;
      }
      // Se ativou editar ou emitir, obrigatoriamente ativa liberado
      if ((field === 'permiteEditar' || field === 'permiteEmitir') && value) {
        updatedRecurso.liberado = true;
      }

      const nextRecursos = {
        ...(prev.recursosPortal || {}),
        [key]: updatedRecurso
      };

      // Sincroniza com modulosPermitidos e recursosPermitidos para retrocompatibilidade
      const nextModulos = ['portal_inscrito'];
      if (nextRecursos.dadosCadastrais?.liberado || nextRecursos.dadosEstabelecimento?.liberado) {
        nextModulos.push('dados_cadastrais');
      }
      if (nextRecursos.anuidadeFinanceiro?.liberado) {
        nextModulos.push('anuidade');
      }
      if (nextRecursos.protocolosProcessos?.liberado) {
        nextModulos.push('protocolo');
      }
      if (nextRecursos.requerimentoEletronico?.liberado) {
        nextModulos.push('requerimento');
      }

      return {
        ...prev,
        recursosPortal: nextRecursos,
        modulosPermitidos: nextModulos,
        permissoesAcoes: {
          ...prev.permissoesAcoes,
          dados_cadastrais: {
            visualizar: Boolean(nextRecursos.dadosCadastrais?.liberado ?? nextRecursos.dadosEstabelecimento?.liberado),
            editar: Boolean(nextRecursos.dadosCadastrais?.permiteEditar),
            deletar: false
          },
          anuidade: {
            visualizar: Boolean(nextRecursos.anuidadeFinanceiro?.liberado),
            editar: Boolean(nextRecursos.anuidadeFinanceiro?.permiteEmitir),
            deletar: false
          },
          protocolo: {
            visualizar: Boolean(nextRecursos.protocolosProcessos?.liberado),
            editar: true,
            deletar: false
          },
          requerimento: {
            visualizar: Boolean(nextRecursos.requerimentoEletronico?.liberado),
            editar: Boolean(nextRecursos.requerimentoEletronico?.permiteEditar),
            deletar: false
          }
        },
        recursosPermitidos: {
          ...prev.recursosPermitidos,
          emissaoCertidaoQuitacao: Boolean(nextRecursos.certidaoQuitacao?.liberado),
          emissaoCrt: Boolean(nextRecursos.certidaoCrtDigital?.liberado),
          emissaoBoletosAnuidade: Boolean(nextRecursos.anuidadeFinanceiro?.permiteEmitir),
          geracaoPixInstantaneo: Boolean(nextRecursos.anuidadeFinanceiro?.permiteEmitir),
          atualizacaoCadastralEndereco: Boolean(nextRecursos.dadosCadastrais?.permiteEditar),
          envioProtocolosRequerimentos: Boolean(nextRecursos.requerimentoEletronico?.liberado)
        }
      };
    });
  };

  const handlePreset = (mode: 'todos_liberados' | 'apenas_consulta' | 'bloquear_todos') => {
    setActiveRegra(prev => {
      const isPF = subTab === 'PF';
      const newRecursos: Record<string, RecursoConfigPortal> = {};

      if (isPF) {
        newRecursos.dadosCadastrais = {
          liberado: mode !== 'bloquear_todos',
          permiteEditar: mode === 'todos_liberados'
        };
        newRecursos.vinculosProfissionais = {
          liberado: mode !== 'bloquear_todos'
        };
        newRecursos.certidaoQuitacao = {
          liberado: mode !== 'bloquear_todos',
          permiteEmitir: mode === 'todos_liberados'
        };
        newRecursos.anuidadeFinanceiro = {
          liberado: mode !== 'bloquear_todos',
          permiteEmitir: mode === 'todos_liberados'
        };
        newRecursos.protocolosProcessos = {
          liberado: mode !== 'bloquear_todos'
        };
        newRecursos.requerimentoEletronico = {
          liberado: mode !== 'bloquear_todos',
          permiteEditar: mode === 'todos_liberados'
        };
      } else {
        newRecursos.dadosEstabelecimento = {
          liberado: mode !== 'bloquear_todos',
          permiteEditar: false
        };
        newRecursos.certidaoCrtDigital = {
          liberado: mode !== 'bloquear_todos',
          permiteEmitir: mode === 'todos_liberados'
        };
        newRecursos.anuidadeFinanceiro = {
          liberado: mode !== 'bloquear_todos',
          permiteEmitir: mode === 'todos_liberados'
        };
        newRecursos.protocolosProcessos = {
          liberado: mode !== 'bloquear_todos'
        };
        newRecursos.requerimentoEletronico = {
          liberado: mode !== 'bloquear_todos',
          permiteEditar: mode === 'todos_liberados'
        };
      }

      return {
        ...prev,
        recursosPortal: newRecursos,
        modulosPermitidos: mode === 'bloquear_todos' ? [] : ['portal_inscrito', 'dados_cadastrais', 'anuidade', 'protocolo', 'requerimento']
      };
    });
  };

  const handlePresetCD = (mode: 'todos_liberados' | 'apenas_consulta' | 'bloquear_todos') => {
    if (mode === 'todos_liberados') {
      updateRegraCD(() => ({
        permiteAcessoPortalConselheiro: true,
        permiteAcessoPortalDiretoria: true,
        recursosConselheiro: {
          processoIntegralPaf: true,
          emitirVotoModeloD: true,
          solicitarDiligencias: true,
          devolverParaAlteracao: true
        },
        recursosDiretoria: {
          processoIntegralPaf: true,
          despacharAdReferendumModeloA: true,
          designarRelatorModeloC: true,
          suspenderDecisaoArt32: true,
          devolverParaAlteracao: true
        }
      }));
    } else if (mode === 'apenas_consulta') {
      updateRegraCD(() => ({
        permiteAcessoPortalConselheiro: true,
        permiteAcessoPortalDiretoria: true,
        recursosConselheiro: {
          processoIntegralPaf: true,
          emitirVotoModeloD: false,
          solicitarDiligencias: false,
          devolverParaAlteracao: false
        },
        recursosDiretoria: {
          processoIntegralPaf: true,
          despacharAdReferendumModeloA: false,
          designarRelatorModeloC: false,
          suspenderDecisaoArt32: false,
          devolverParaAlteracao: false
        }
      }));
    } else {
      updateRegraCD(() => ({
        permiteAcessoPortalConselheiro: false,
        permiteAcessoPortalDiretoria: false,
        recursosConselheiro: {
          processoIntegralPaf: false,
          emitirVotoModeloD: false,
          solicitarDiligencias: false,
          devolverParaAlteracao: false
        },
        recursosDiretoria: {
          processoIntegralPaf: false,
          despacharAdReferendumModeloA: false,
          designarRelatorModeloC: false,
          suspenderDecisaoArt32: false,
          devolverParaAlteracao: false
        }
      }));
    }
  };

  const handleSave = () => {
    if (subTab === 'PF') {
      storageService.updateAcessosInscritoPF(regraPF);
      toastService.success(
        'Acessos PF Salvos com Sucesso',
        'As permissões dos recursos do Portal do Profissional (PF) foram sincronizadas com o banco de dados.'
      );
    } else if (subTab === 'PJ') {
      storageService.updateAcessosInscritoPJ(regraPJ);
      toastService.success(
        'Acessos PJ Salvos com Sucesso',
        'As permissões dos recursos do Portal da Empresa (PJ) foram sincronizadas com o banco de dados.'
      );
    } else {
      storageService.updateAcessosConselheirosDiretores(regraCD);
      toastService.success(
        'Acessos de Conselheiros e Diretores Salvos',
        'As permissões globais foram aplicadas a todos os Conselheiros e Diretores com mandato vigente.'
      );
    }
    setHasChanges(false);
  };

  const handleResetToDefault = () => {
    const label =
      subTab === 'PF'
        ? 'Profissionais (Pessoa Física)'
        : subTab === 'PJ'
        ? 'Empresas (Pessoa Jurídica)'
        : 'Conselheiros e Diretores';
    if (window.confirm(`Deseja restaurar as permissões padrão para ${label}?`)) {
      if (subTab === 'PF') {
        storageService.updateAcessosInscritoPF(DEFAULT_ACESSOS_INSCRITO_PF);
        setRegraPF(DEFAULT_ACESSOS_INSCRITO_PF);
      } else if (subTab === 'PJ') {
        storageService.updateAcessosInscritoPJ(DEFAULT_ACESSOS_INSCRITO_PJ);
        setRegraPJ(DEFAULT_ACESSOS_INSCRITO_PJ);
      } else {
        storageService.updateAcessosConselheirosDiretores(DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES);
        setRegraCD(DEFAULT_ACESSOS_CONSELHEIROS_DIRETORES);
      }
      setHasChanges(false);
      toastService.info('Padrão Restaurado', 'As regras retornaram à configuração regulatória padrão.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Exclusivo da Categoria Selecionada via Menu */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 flex-wrap gap-1">
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold uppercase bg-blue-100 text-blue-800">
              Painel do Administrador
            </span>
            <span className="text-slate-400">/</span>
            <span className="text-xs font-bold text-slate-600 uppercase">Configuração</span>
            <span className="text-slate-400">/</span>
            <span className="text-xs font-black text-indigo-700 uppercase">Inscrito</span>
            <span className="text-slate-400">/</span>
            <span className={`text-xs font-black uppercase px-2 py-0.5 rounded-md ${
              subTab === 'PF'
                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                : subTab === 'PJ'
                ? 'bg-teal-100 text-teal-800 border border-teal-300'
                : 'bg-indigo-100 text-indigo-800 border border-indigo-300'
            }`}>
              {subTab === 'PF'
                ? 'Pessoa Física (PF)'
                : subTab === 'PJ'
                ? 'Pessoa Jurídica (PJ)'
                : 'Conselheiros e Diretores'}
            </span>
          </div>

          <h2 className="text-xl font-black text-slate-900 mt-1.5 tracking-tight flex items-center gap-2">
            {subTab === 'PF' ? (
              <User className="w-6 h-6 text-emerald-600" />
            ) : subTab === 'PJ' ? (
              <Building2 className="w-6 h-6 text-teal-600" />
            ) : (
              <Landmark className="w-6 h-6 text-indigo-600" />
            )}
            <span>
              {subTab === 'PF'
                ? 'Controle de Acessos — Portal do Inscrito (Profissional PF)'
                : subTab === 'PJ'
                ? 'Controle de Acessos — Portal do Inscrito (Empresa PJ)'
                : 'Controle Global de Acessos — Conselheiros e Diretores (PAF / Portal PF)'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {subTab === 'PF' ? (
              <>
                Defina quais recursos e serviços do autoatendimento estarão liberados para os Farmacêuticos e Técnicos inscritos.{' '}
                <strong>Inscritos não acessam áreas internas administrativas do conselho.</strong>
              </>
            ) : subTab === 'PJ' ? (
              <>
                Defina quais recursos e serviços do autoatendimento estarão liberados para as Farmácias, Drogarias e Estabelecimentos.{' '}
                <strong>Inscritos não acessam áreas internas administrativas do conselho.</strong>
              </>
            ) : (
              <>
                Configure as permissões de forma <strong>global</strong> para todos os profissionais cadastrados como{' '}
                <strong>Conselheiro</strong> ou <strong>Diretor</strong> com mandato vigente em <em>Conselheiros e Diretoria</em> (sem liberação individual).
              </>
            )}
          </p>
        </div>

        {/* Botões Salvar e Reset */}
        <div className="flex items-center space-x-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetToDefault}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors uppercase cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Padrão Regulatório</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!hasChanges}
            className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl font-bold text-xs shadow-xs transition-all uppercase whitespace-nowrap ${
              hasChanges 
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-500/20 cursor-pointer' 
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>
              {subTab === 'CONSELHEIROS_DIRETORES'
                ? 'Salvar Acessos Conselheiros e Diretores'
                : `Salvar Acessos ${subTab}`}
            </span>
          </button>
        </div>
      </div>

      {/* VISÃO ESPECÍFICA: CONSELHEIROS E DIRETORES (REGRA GLOBAL PARA TODOS OS MANDATOS VIGENTES) */}
      {subTab === 'CONSELHEIROS_DIRETORES' ? (
        <div className="space-y-6">
          {/* Resumo de aplicação global */}
          <div className="bg-indigo-50/70 border border-indigo-200 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase text-indigo-950">
                  Aplicação Automática e Global a Todos os Profissionais Nomeados
                </div>
                <p className="text-xs text-indigo-900/90 mt-0.5">
                  Diferente de colaboradores internos, os acessos aqui definidos valem simultaneamente para{' '}
                  <strong>todos os Conselheiros</strong> ({mandatosCount.conselheiros} vigente{mandatosCount.conselheiros === 1 ? '' : 's'}) e{' '}
                  <strong>todos os Diretores</strong> ({mandatosCount.diretores} vigente{mandatosCount.diretores === 1 ? '' : 's'}) registrados na seção <em>Conselheiros e Diretoria</em>.
                </p>
              </div>
            </div>
            <div className="flex items-center flex-wrap gap-1.5 text-xs font-bold shrink-0">
              <button
                type="button"
                onClick={() => handlePresetCD('todos_liberados')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] cursor-pointer whitespace-nowrap"
              >
                Liberar Todos
              </button>
              <button
                type="button"
                onClick={() => handlePresetCD('apenas_consulta')}
                className="px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-[11px] cursor-pointer whitespace-nowrap"
              >
                Apenas Consulta Integral
              </button>
              <button
                type="button"
                onClick={() => handlePresetCD('bloquear_todos')}
                className="px-2.5 py-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-[11px] cursor-pointer whitespace-nowrap"
              >
                Bloquear Portais
              </button>
            </div>
          </div>

          {/* BLOCO 1: CONSELHEIROS (REGIONAIS E FEDERAIS) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              regraCD.permiteAcessoPortalConselheiro
                ? 'bg-indigo-50/70 border-indigo-300'
                : 'bg-rose-50/70 border-rose-200'
            }`}>
              <div className="flex items-center space-x-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shrink-0 ${
                  regraCD.permiteAcessoPortalConselheiro ? 'bg-indigo-600' : 'bg-rose-600'
                }`}>
                  {regraCD.permiteAcessoPortalConselheiro ? <Gavel className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <div>
                  <div className="font-extrabold text-sm text-slate-900 uppercase flex items-center flex-wrap gap-2">
                    <span>1. Todos os Conselheiros (Regionais e Federais — Mandato Vigente)</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                      regraCD.permiteAcessoPortalConselheiro ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {regraCD.permiteAcessoPortalConselheiro ? 'PORTAL CONSELHEIRO HABILITADO' : 'PORTAL CONSELHEIRO BLOQUEADO'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Habilita automaticamente a seção <strong>Conselheiro</strong> no Portal PF para todos os Conselheiros Regionais e Federais com mandato vigente.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={regraCD.permiteAcessoPortalConselheiro}
                  onChange={e =>
                    updateRegraCD(prev => ({ ...prev, permiteAcessoPortalConselheiro: e.target.checked }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-indigo-600"></div>
              </label>
            </div>

            <div className="space-y-2.5">
              {/* Recurso C1: Processo Integral PAF */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.processoIntegralPaf
                  ? 'bg-slate-50 border-emerald-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosConselheiro.processoIntegralPaf ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <FileStack className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        1.1. Processo Integral do PAF (Dossiê Completo)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosConselheiro.processoIntegralPaf ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosConselheiro.processoIntegralPaf ? 'Liberado p/ Todos Conselheiros' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite que todos os Conselheiros consultem o teor do Auto de Infração, Ficha Completa do Estabelecimento (PJ), Defesa Administrativa com anexos e Diligências para embasar o voto.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalConselheiro}
                    checked={regraCD.recursosConselheiro.processoIntegralPaf}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosConselheiro: { ...prev.recursosConselheiro, processoIntegralPaf: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Recurso C2: Emitir Voto Modelo D */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.emitirVotoModeloD
                  ? 'bg-slate-50 border-indigo-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosConselheiro.emitirVotoModeloD ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <Gavel className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        1.2. Relatoria & Folha de Voto (Modelo D — Art. 16 RI)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosConselheiro.emitirVotoModeloD ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosConselheiro.emitirVotoModeloD ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Autoriza o Conselheiro Relator designado a redigir, assinar digitalmente e remeter a Folha de Voto (Modelo D) ao Plenário.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalConselheiro}
                    checked={regraCD.recursosConselheiro.emitirVotoModeloD}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosConselheiro: { ...prev.recursosConselheiro, emitirVotoModeloD: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* Recurso C3: Solicitar Diligências */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.solicitarDiligencias
                  ? 'bg-slate-50 border-amber-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosConselheiro.solicitarDiligencias ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <RotateCw className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        1.3. Solicitar Diligências Digitais em Loop Fechado (Modelo B)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosConselheiro.solicitarDiligencias ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosConselheiro.solicitarDiligencias ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite ao Conselheiro Relator requisitar esclarecimentos à Fiscalização, Jurídico, Tesouraria ou Cadastro com retorno automático à sua relatoria.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalConselheiro}
                    checked={regraCD.recursosConselheiro.solicitarDiligencias}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosConselheiro: { ...prev.recursosConselheiro, solicitarDiligencias: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>

              {/* Recurso C4: Devolver para Setor Anterior */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalConselheiro && regraCD.recursosConselheiro.devolverParaAlteracao
                  ? 'bg-slate-50 border-slate-300'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosConselheiro.devolverParaAlteracao ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        1.4. Devolução de PAF ao Setor Anterior
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosConselheiro.devolverParaAlteracao ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosConselheiro.devolverParaAlteracao ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite devolver o processo para retificação ou complemento de instrução em etapa anterior.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalConselheiro}
                    checked={regraCD.recursosConselheiro.devolverParaAlteracao}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosConselheiro: { ...prev.recursosConselheiro, devolverParaAlteracao: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>
          </div>

          {/* BLOCO 2: DIRETORIA EXECUTIVA (BIÊNIO) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            <div className={`p-4 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              regraCD.permiteAcessoPortalDiretoria
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-rose-50/70 border-rose-200'
            }`}>
              <div className="flex items-center space-x-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shrink-0 ${
                  regraCD.permiteAcessoPortalDiretoria ? 'bg-amber-600' : 'bg-rose-600'
                }`}>
                  {regraCD.permiteAcessoPortalDiretoria ? <Landmark className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <div>
                  <div className="font-extrabold text-sm text-slate-900 uppercase flex items-center flex-wrap gap-2">
                    <span>2. Todos os Diretores (Diretoria Executiva — Mandato Vigente)</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                      regraCD.permiteAcessoPortalDiretoria ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {regraCD.permiteAcessoPortalDiretoria ? 'PORTAL DIRETORIA HABILITADO' : 'PORTAL DIRETORIA BLOQUEADO'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Habilita automaticamente a seção <strong>Diretoria</strong> no Portal PF para todos os membros da Diretoria Executiva com mandato vigente.
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={regraCD.permiteAcessoPortalDiretoria}
                  onChange={e =>
                    updateRegraCD(prev => ({ ...prev, permiteAcessoPortalDiretoria: e.target.checked }))
                  }
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-600"></div>
              </label>
            </div>

            <div className="space-y-2.5">
              {/* Recurso D1: Processo Integral PAF */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.processoIntegralPaf
                  ? 'bg-slate-50 border-emerald-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosDiretoria.processoIntegralPaf ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <FileStack className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        2.1. Processo Integral do PAF (Dossiê Completo)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosDiretoria.processoIntegralPaf ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosDiretoria.processoIntegralPaf ? 'Liberado p/ Todos Diretores' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite que todos os Diretores consultem o teor do Auto de Infração, Ficha Completa do Estabelecimento (PJ), Defesa com anexos e Diligências antes de despachar ou designar relator.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalDiretoria}
                    checked={regraCD.recursosDiretoria.processoIntegralPaf}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosDiretoria: { ...prev.recursosDiretoria, processoIntegralPaf: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Recurso D2: Homologação Ad Referendum (Modelo A) */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.despacharAdReferendumModeloA
                  ? 'bg-slate-50 border-amber-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosDiretoria.despacharAdReferendumModeloA ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        2.2. Homologação "Ad Referendum" (Modelo A)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosDiretoria.despacharAdReferendumModeloA ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosDiretoria.despacharAdReferendumModeloA ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Despacho de processos sem defesa ou com defesa intempestiva (Art. 7º §1º Res. CFF 566/2012) com aplicação de multa.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalDiretoria}
                    checked={regraCD.recursosDiretoria.despacharAdReferendumModeloA}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosDiretoria: {
                          ...prev.recursosDiretoria,
                          despacharAdReferendumModeloA: e.target.checked
                        }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {/* Recurso D3: Designação de Relator (Modelo C) */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.designarRelatorModeloC
                  ? 'bg-slate-50 border-indigo-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosDiretoria.designarRelatorModeloC ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <Scale className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        2.3. Despacho Diretoria & Designação de Relator (Modelo C)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosDiretoria.designarRelatorModeloC ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosDiretoria.designarRelatorModeloC ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Designação de Conselheiro Relator, baixa em diligência ou remessa ao Plenário nos processos com defesa tempestiva.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalDiretoria}
                    checked={regraCD.recursosDiretoria.designarRelatorModeloC}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosDiretoria: { ...prev.recursosDiretoria, designarRelatorModeloC: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {/* Recurso D4: Suspensão Regimental Art. 32, XXX RI */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.suspenderDecisaoArt32
                  ? 'bg-slate-50 border-rose-200'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosDiretoria.suspenderDecisaoArt32 ? 'bg-rose-100 text-rose-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <AlertCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        2.4. Reexame / Suspensão Regimental (Art. 32, XXX RI)
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosDiretoria.suspenderDecisaoArt32 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosDiretoria.suspenderDecisaoArt32 ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite à Diretoria suspender decisões plenárias pelo deferimento para submissão a novo exame.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalDiretoria}
                    checked={regraCD.recursosDiretoria.suspenderDecisaoArt32}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosDiretoria: { ...prev.recursosDiretoria, suspenderDecisaoArt32: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>

              {/* Recurso D5: Devolver ao Setor Anterior */}
              <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                regraCD.permiteAcessoPortalDiretoria && regraCD.recursosDiretoria.devolverParaAlteracao
                  ? 'bg-slate-50 border-slate-300'
                  : 'bg-white border-slate-200 opacity-75'
              }`}>
                <div className="flex items-start space-x-3 flex-1">
                  <div className={`p-2 rounded-lg shrink-0 ${
                    regraCD.recursosDiretoria.devolverParaAlteracao ? 'bg-slate-200 text-slate-800' : 'bg-slate-100 text-slate-400'
                  }`}>
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-xs uppercase text-slate-900">
                        2.5. Devolução de PAF ao Setor Anterior
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                        regraCD.recursosDiretoria.devolverParaAlteracao ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                      }`}>
                        {regraCD.recursosDiretoria.devolverParaAlteracao ? 'Liberado' : 'Bloqueado'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Permite devolver o processo para ajuste na Ficha de Instrução (Modelo B) ou etapa anterior.
                    </p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    disabled={!regraCD.permiteAcessoPortalDiretoria}
                    checked={regraCD.recursosDiretoria.devolverParaAlteracao}
                    onChange={e =>
                      updateRegraCD(prev => ({
                        ...prev,
                        recursosDiretoria: { ...prev.recursosDiretoria, devolverParaAlteracao: e.target.checked }
                      }))
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600"></div>
                </label>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Chave Mestre de Acesso ao Portal PF/PJ */}
          <div className={`p-4 rounded-2xl border transition-all ${
            activeRegra.permiteAcessoAoPortal
              ? 'bg-linear-to-r from-emerald-50 via-teal-50 to-white border-emerald-300'
              : 'bg-rose-50/70 border-rose-200'
          }`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-white shadow-xs ${
                  activeRegra.permiteAcessoAoPortal ? 'bg-emerald-600' : 'bg-rose-600'
                }`}>
                  {activeRegra.permiteAcessoAoPortal ? <Unlock className="w-5 h-5" /> : <Lock className="w-5 h-5" />}
                </div>
                <div>
                  <div className="font-extrabold text-sm text-slate-900 uppercase flex items-center gap-2">
                    <span>Acesso ao Portal Liberado para {subTab === 'PF' ? 'Profissionais (Pessoa Física)' : 'Empresas (Pessoa Jurídica)'}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${
                      activeRegra.permiteAcessoAoPortal ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {activeRegra.permiteAcessoAoPortal ? 'PORTAL HABILITADO' : 'PORTAL BLOQUEADO'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {activeRegra.permiteAcessoAoPortal
                      ? `Inscritos ${subTab} podem realizar login, consultar seus cadastros e utilizar os serviços do portal.`
                      : `O acesso via login para ${subTab} está temporariamente desativado por decisão administrativa.`}
                  </p>
                </div>
              </div>

              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={activeRegra.permiteAcessoAoPortal}
                  onChange={(e) => setActiveRegra(prev => ({ ...prev, permiteAcessoAoPortal: e.target.checked }))}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          </div>

      {/* Seção Única e Coesa: Recursos Existentes no Portal do Inscrito */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
              <h3 className="font-extrabold text-sm text-slate-900 uppercase tracking-wider">
                Recursos & Serviços Disponíveis no Portal {subTab === 'PF' ? 'do Profissional' : 'da Empresa'}
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cada item abaixo corresponde diretamente a uma tela ou ferramenta presente no Portal do Inscrito.
            </p>
          </div>

          {/* Atalhos Rápidos */}
          <div className="flex items-center flex-wrap gap-1.5 text-xs font-bold">
            <span className="text-slate-400 text-[11px] uppercase mr-1">Ações Rápidas:</span>
            <button
              type="button"
              onClick={() => handlePreset('todos_liberados')}
              className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] cursor-pointer"
            >
              ✅ Liberar Todos
            </button>
            <button
              type="button"
              onClick={() => handlePreset('apenas_consulta')}
              className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 text-[11px] cursor-pointer"
            >
              👁️ Apenas Consulta
            </button>
            <button
              type="button"
              onClick={() => handlePreset('bloquear_todos')}
              className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200 text-[11px] cursor-pointer"
            >
              🚫 Bloquear Todos
            </button>
          </div>
        </div>

        {/* Lista de Recursos PF */}
        {subTab === 'PF' && (
          <div className="space-y-3">
            {/* 1. Dados Cadastrais & Perfil */}
            {(() => {
              const rec = getRecursoState('dadosCadastrais');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-100 text-slate-400'}`}>
                      <User className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          1. Dados Cadastrais & Perfil do Profissional
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Exibe nome, CPF, RG, número de inscrição CRF e situação do farmacêutico/técnico com dados oficiais do banco.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    {/* Permite Editar Endereço/Contatos */}
                    <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rec.permiteEditar)}
                        disabled={!rec.liberado}
                        onChange={(e) => setRecursoField('dadosCadastrais', 'permiteEditar', e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <span>Permitir Alterar Endereço / Contatos</span>
                    </label>

                    {/* Toggle Ativar/Desativar */}
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('dadosCadastrais', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 2. Meus Vínculos com Estabelecimentos */}
            {(() => {
              const rec = getRecursoState('vinculosProfissionais');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Building className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          2. Vínculos com Estabelecimentos Farmacêuticos
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite ao profissional consultar farmácias e drogarias onde é RT ou assistente, horários de assistência, CRT e situação sanitária.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('vinculosProfissionais', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 3. Certidão de Quitação e Regularidade */}
            {(() => {
              const rec = getRecursoState('certidaoQuitacao');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'}`}>
                      <FileCheck2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          3. Certidão de Quitação
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Emissão Permitida' : 'Bloqueada'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Emissão instantânea da certidão negativa de débitos com validade jurídica e código de verificação digital.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('certidaoQuitacao', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 4. Anuidade & Posição Financeira */}
            {(() => {
              const rec = getRecursoState('anuidadeFinanceiro');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          4. Anuidade & Posição Financeira
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite consultar débitos em aberto, anuidades do exercício e histórico de pagamentos do profissional.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rec.permiteEmitir)}
                        disabled={!rec.liberado}
                        onChange={(e) => setRecursoField('anuidadeFinanceiro', 'permiteEmitir', e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <span>Permitir Emissão de Boletos e Pix</span>
                    </label>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('anuidadeFinanceiro', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 5. Protocolos & Processos em Andamento */}
            {(() => {
              const rec = getRecursoState('protocolosProcessos');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-400'}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          5. Protocolos & Processos em Andamento
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite ao profissional acompanhar processos, pareceres da diretoria e status de requerimentos protocolados.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('protocolosProcessos', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 6. Requerimento Eletrônico (Peticionamento) */}
            {(() => {
              const rec = getRecursoState('requerimentoEletronico');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Send className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          6. Requerimento Eletrônico (Peticionamento Online)
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite abrir solicitações digitais com os assuntos regulamentares de PF (Cadastros Básicos) e justificativa.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rec.permiteEditar)}
                        disabled={!rec.liberado}
                        onChange={(e) => setRecursoField('requerimentoEletronico', 'permiteEditar', e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <span>Permitir Envio de Novos Requerimentos</span>
                    </label>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('requerimentoEletronico', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* Lista de Recursos PJ */}
        {subTab === 'PJ' && (
          <div className="space-y-3">
            {/* 1. Dados do Estabelecimento & Condição Sanitária */}
            {(() => {
              const rec = getRecursoState('dadosEstabelecimento');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-teal-100 text-teal-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          1. Dados do Estabelecimento & Condição Sanitária
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Exibe razão social, CNPJ, inscrição, tipo de estabelecimento, validade de CRT e condição cadastral da empresa.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('dadosEstabelecimento', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 2. Certidão de Regularidade Técnica (CRT Digital) */}
            {(() => {
              const rec = getRecursoState('certidaoCrtDigital');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-400'}`}>
                      <FileCheck2 className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          2. Certidão de Regularidade Técnica (CRT Digital)
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Emissão Permitida' : 'Bloqueada'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Emissão e download da CRT com QR Code de autenticação, relação de Responsáveis Técnicos e horários de assistência.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('certidaoCrtDigital', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 3. Anuidade & Financeiro PJ */}
            {(() => {
              const rec = getRecursoState('anuidadeFinanceiro');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Coins className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          3. Anuidade & Débitos da Empresa
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite à empresa consultar anuidades, taxas e débitos com emissão de boletos bancários e Pix Copia-e-Cola.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rec.permiteEmitir)}
                        disabled={!rec.liberado}
                        onChange={(e) => setRecursoField('anuidadeFinanceiro', 'permiteEmitir', e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <span>Permitir Boletos e Pix PJ</span>
                    </label>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('anuidadeFinanceiro', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 4. Protocolos & Processos da Empresa */}
            {(() => {
              const rec = getRecursoState('protocolosProcessos');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-400'}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          4. Protocolos & Processos da Empresa
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Acompanhamento de processos, juntada de documentos e andamento de petições da empresa.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('protocolosProcessos', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}

            {/* 5. Requerimento Eletrônico PJ */}
            {(() => {
              const rec = getRecursoState('requerimentoEletronico');
              return (
                <div className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-3 ${
                  rec.liberado ? 'bg-slate-50 border-emerald-200' : 'bg-white border-slate-200 opacity-60'
                }`}>
                  <div className="flex items-start space-x-3 flex-1">
                    <div className={`p-2 rounded-lg ${rec.liberado ? 'bg-purple-100 text-purple-800' : 'bg-slate-100 text-slate-400'}`}>
                      <Send className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center space-x-2">
                        <span className="font-bold text-xs uppercase text-slate-900">
                          5. Requerimento Eletrônico PJ (Peticionamento)
                        </span>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase ${
                          rec.liberado ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                        }`}>
                          {rec.liberado ? 'Disponível no Portal' : 'Oculto'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Permite ao representante legal abrir requerimentos corporativos vinculados a Cadastros Básicos PJ.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3 shrink-0 pl-11 md:pl-0">
                    <label className="flex items-center space-x-2 text-xs font-semibold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(rec.permiteEditar)}
                        disabled={!rec.liberado}
                        onChange={(e) => setRecursoField('requerimentoEletronico', 'permiteEditar', e.target.checked)}
                        className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300"
                      />
                      <span>Permitir Envio de Novos Requerimentos</span>
                    </label>

                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={rec.liberado}
                        onChange={(e) => setRecursoField('requerimentoEletronico', 'liberado', e.target.checked)}
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-200 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                    </label>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};

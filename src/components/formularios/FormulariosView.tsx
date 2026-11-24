import React, { useState, useEffect } from 'react';
import {
  FileText,
  FormInput,
  Plus,
  Trash2,
  Edit3,
  Settings2,
  X,
  Eye,
  BarChart3,
  Globe,
  User,
  Building2,
  Paperclip,
  Upload,
  Download,
  Filter,
  AlertTriangle,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { FormularioDinamico, RespostaFormulario } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import { FormBuilder } from './FormBuilder';
import { FormRenderer } from './FormRenderer';
import {
  createPresetAlteracaoRtCrf,
  createPresetDefesaAutoInfracaoCrf,
  FormSimulationMode,
} from '../../utils/formEngine';
import {
  uploadOriginalFile,
  downloadOriginalAttachment,
  formatAttachmentSize,
  StoredAttachment
} from '../../services/fileStorageService';

export const FormulariosView: React.FC = () => {
  const [formularios, setFormularios] = useState<FormularioDinamico[]>(storageService.getFormularios());
  const [selectedForm, setSelectedForm] = useState<FormularioDinamico | null>(formularios[0] || null);
  const [activeMainTab, setActiveMainTab] = useState<'GESTAO' | 'ESTATISTICAS'>('GESTAO');

  // Modal State para Criar ou Editar Formulário no Construtor Visual
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [editingFormObj, setEditingFormObj] = useState<FormularioDinamico | null>(null);

  // Preview & Simulação de Envio
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, any>>({});
  const [previewAnexos, setPreviewAnexos] = useState<StoredAttachment[]>([]);
  const [simMode, setSimMode] = useState<FormSimulationMode>('MOCK_PJ_MULTI');

  // Filtros de Estatísticas
  const [filtroPeriodo, setFiltroPeriodo] = useState<'DIA' | 'MES' | 'ANO' | 'TODOS'>('MES');
  const [filtroFormularioId, setFiltroFormularioId] = useState<string>('TODOS');
  const [selectedRespostaModal, setSelectedRespostaModal] = useState<RespostaFormulario | null>(null);

  useEffect(() => {
    const unsub = storageService.subscribe(() => {
      const list = storageService.getFormularios();
      setFormularios(list);
      if (selectedForm) {
        const found = list.find(f => f.id === selectedForm.id);
        if (found) setSelectedForm(found);
      }
    });
    return () => unsub();
  }, [selectedForm]);

  const handleOpenCreateModal = () => {
    setEditingFormObj(null);
    setIsBuilderOpen(true);
  };

  const handleOpenEditModal = (form: FormularioDinamico) => {
    setEditingFormObj(form);
    setIsBuilderOpen(true);
  };

  const handleOpenPresetRt = () => {
    const preset = createPresetAlteracaoRtCrf();
    setEditingFormObj(preset);
    setIsBuilderOpen(true);
  };

  const handleOpenPresetDefesaPaf = () => {
    const preset = createPresetDefesaAutoInfracaoCrf();
    setEditingFormObj(preset);
    setIsBuilderOpen(true);
  };

  const handleSaveFromBuilder = (formSalvo: FormularioDinamico) => {
    storageService.saveFormulario(formSalvo);
    const updated = storageService.getFormularios();
    setFormularios(updated);
    setSelectedForm(formSalvo);
    setPreviewAnswers({});
    setPreviewAnexos([]);
    setIsBuilderOpen(false);

    toastService.success(
      editingFormObj && formularios.some(f => f.id === editingFormObj.id)
        ? 'Formulário Atualizado'
        : 'Formulário Publicado',
      `O modelo "${formSalvo.titulo}" (v${formSalvo.versao}) foi salvo e sincronizado.`
    );
  };

  const [formToDelete, setFormToDelete] = useState<FormularioDinamico | null>(null);

  const handleConfirmDeleteForm = () => {
    if (!formToDelete) return;
    storageService.deleteFormulario(formToDelete.id);
    const updated = storageService.getFormularios();
    setFormularios(updated);
    if (selectedForm?.id === formToDelete.id) {
      setSelectedForm(updated[0] || null);
    }
    toastService.delete('Formulário Excluído', `O modelo "${formToDelete.titulo}" foi removido com sucesso.`);
    setFormToDelete(null);
  };

  const handleSimularUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileList = Array.from(files);
    e.target.value = '';
    const uploaded: StoredAttachment[] = [];
    for (const f of fileList) {
      try {
        const stored = await uploadOriginalFile(f, 'formularios');
        uploaded.push(stored);
      } catch {
        toastService.error('Erro no Anexo', `Não foi possível ler "${f.name}".`);
      }
    }

    if (uploaded.length > 0) {
      setPreviewAnexos(prev => [...prev, ...uploaded]);
      toastService.info('Documento Anexado', `${uploaded.length} arquivo(s) original(is) carregado(s) sem alterações.`);
    }
  };

  const handleSimularEnvio = async (payload: {
    values: Record<string, any>;
    resolvedSector: string;
    attachmentsFromBlocks: StoredAttachment[];
  }) => {
    if (!selectedForm) return;
    const { values, resolvedSector, attachmentsFromBlocks } = payload;
    const canalOrigem = selectedForm.publicarSite
      ? 'SITE_PUBLICO'
      : selectedForm.publicarEmpresa
      ? 'PORTAL_EMPRESA'
      : 'PORTAL_PROFISSIONAL';

    let autorNome = 'SOLICITANTE ANÔNIMO / CIDADÃO';
    let autorDoc = '000.000.000-00';
    let autorEmail = '';

    Object.entries(values).forEach(([key, val]) => {
      const campo = selectedForm.campos.find(c => c.id === key);
      const label = (campo?.label || '').toLowerCase();
      if (typeof val === 'string' && val.trim()) {
        if (label.includes('nome') || label.includes('razão')) autorNome = val.trim().toUpperCase();
        if (label.includes('cpf') || label.includes('cnpj') || label.includes('documento') || label.includes('estabelecimento')) {
          autorDoc = val.trim().slice(0, 100);
        }
        if (label.includes('email') || label.includes('e-mail')) autorEmail = val.trim().slice(0, 150);
      }
    });

    const mergedAnexos = [...previewAnexos, ...attachmentsFromBlocks];

    const novaResposta: RespostaFormulario = {
      id: `resp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      formularioId: selectedForm.id,
      formularioTitulo: selectedForm.titulo,
      protocoloGerado: '',
      setorDestinoResolvido: resolvedSector,
      autorNome,
      autorDocumento: autorDoc,
      autorEmail,
      canalOrigem,
      dataEnvio: new Date().toLocaleDateString('pt-BR') + ' às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
      status: selectedForm.statusProtocoloInicial || 'Pendente',
      respostas: values,
      dadosCampos: values,
      anexos: mergedAnexos
    };

    const result = await storageService.submitFormResponseAsync(novaResposta);
    setPreviewAnswers({});
    setPreviewAnexos([]);

    if (result.pafVinculado) {
      toastService.success(
        'Defesa Vinculada ao PAF!',
        `Protocolo ${result.protocolo} juntado automaticamente ao PAF ${result.pafVinculado.numeroProcessoFisc} (AI ${result.pafVinculado.numeroAutoInfracao}).`
      );
    } else if (result.synced) {
      toastService.success(
        'Solicitação Submetida',
        `Protocolo nº ${result.protocolo} direcionado ao setor "${resolvedSector}" e sincronizado.`
      );
    } else {
      toastService.warning(
        'Solicitação Registrada Localmente',
        `Protocolo nº ${result.protocolo} criado (Setor: ${resolvedSector}), mas não foi possível sincronizar na nuvem (${result.error || 'verifique a conexão'}).`
      );
    }
  };

  // Estatísticas calculadas
  const statsGerais = storageService.getEstatisticasFormularios();
  const allRespostas = storageService.getRespostasFormularios();

  // Filtro de Respostas por Período (aceita formato pt-BR DD/MM/AAAA e ISO)
  const agora = new Date();
  const parseBrOrIsoDate = (str?: string): Date | null => {
    if (!str) return null;
    const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if (brMatch) {
      return new Date(Number(brMatch[3]), Number(brMatch[2]) - 1, Number(brMatch[1]));
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
  };

  const respostasFiltradas = allRespostas.filter(r => {
    if (filtroFormularioId !== 'TODOS' && r.formularioId !== filtroFormularioId) {
      return false;
    }
    if (filtroPeriodo === 'TODOS') return true;
    const d = parseBrOrIsoDate(r.dataEnvio);
    if (!d) return true;

    if (filtroPeriodo === 'DIA') {
      return d.getDate() === agora.getDate() && d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    }
    if (filtroPeriodo === 'MES') {
      return d.getMonth() === agora.getMonth() && d.getFullYear() === agora.getFullYear();
    }
    if (filtroPeriodo === 'ANO') {
      return d.getFullYear() === agora.getFullYear();
    }
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-slate-200 p-4 sm:p-5 rounded-2xl shadow-xs">
        <div className="flex items-center space-x-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center shadow-md">
            <FormInput className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
              <span>Formulários & Requerimentos Dinâmicos</span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Crie modelos digitais com campos customizáveis (CPF, CNPJ, Endereço com CEP, Rádio, Checkbox), upload e publicação multicanal.
            </p>
          </div>
        </div>

        {/* Abas e Botão Criar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center bg-slate-100 p-1 rounded-xl gap-1">
            <button
              onClick={() => setActiveMainTab('GESTAO')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeMainTab === 'GESTAO' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Modelos & Simulador</span>
            </button>
            <button
              onClick={() => setActiveMainTab('ESTATISTICAS')}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeMainTab === 'ESTATISTICAS' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Estatísticas & Envios ({allRespostas.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleOpenPresetRt}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold transition-all cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Exemplo Alteração RT</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPresetDefesaPaf}
            className="flex items-center space-x-1.5 px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold transition-all cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Modelo Defesa PAF</span>
          </button>

          <button
            onClick={handleOpenCreateModal}
            className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-500/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Formulário</span>
          </button>
        </div>
      </div>

      {/* ABA 1: GESTÃO E MODELOS */}
      {activeMainTab === 'GESTAO' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Left Col: List of Templates */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Modelos de Formulários ({formularios.length})
              </h2>
              <span className="text-[10px] text-slate-400 font-mono">
                {formularios.filter(f => f.ativo).length} ativos
              </span>
            </div>

            <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
              {formularios.map((form) => {
                const isSelected = selectedForm?.id === form.id;
                return (
                  <div
                    key={form.id}
                    onClick={() => setSelectedForm(form)}
                    className={`p-3.5 rounded-xl border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'bg-blue-50/80 border-blue-400 shadow-xs ring-1 ring-blue-300'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
                        {form.categoria}
                      </span>
                      <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => handleOpenEditModal(form)}
                          className="p-1 text-slate-400 hover:text-blue-600 hover:bg-white rounded transition-colors"
                          title="Editar Formulário"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setFormToDelete(form)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-white rounded transition-colors cursor-pointer"
                          title="Excluir Formulário"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="font-bold text-slate-900 text-xs mt-1.5">{form.titulo}</div>
                    <div className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{form.descricao}</div>

                    {/* Canais de Publicação */}
                    <div className="flex items-center gap-1 mt-2 flex-wrap">
                      {form.publicarProfissional && (
                        <span className="px-1.5 py-0.5 rounded bg-cyan-100 text-cyan-800 font-bold text-[9px] flex items-center gap-0.5">
                          <User className="w-2.5 h-2.5" />
                          <span>Profissional</span>
                        </span>
                      )}
                      {form.publicarEmpresa && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 font-bold text-[9px] flex items-center gap-0.5">
                          <Building2 className="w-2.5 h-2.5" />
                          <span>Empresa</span>
                        </span>
                      )}
                      {form.publicarSite && (
                        <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold text-[9px] flex items-center gap-0.5">
                          <Globe className="w-2.5 h-2.5" />
                          <span>Site Público</span>
                        </span>
                      )}
                      {form.permiteAnexos && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[9px] flex items-center gap-0.5">
                          <Paperclip className="w-2.5 h-2.5" />
                          <span>Anexos</span>
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] text-slate-400 mt-2 font-mono flex items-center justify-between border-t border-slate-200/50 pt-1.5">
                      <span>{form.campos.length} campos</span>
                      <span className="font-semibold text-blue-700">{form.respostasRecebidas || 0} envios</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Col: Active Form Preview / Simulation */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
            {selectedForm ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
                        {selectedForm.categoria}
                      </span>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full font-mono">
                        v{selectedForm.versao || 1}
                      </span>
                    </div>
                    <h2 className="text-base font-bold text-slate-900 mt-0.5">{selectedForm.titulo}</h2>
                    <p className="text-xs text-slate-500">{selectedForm.descricao}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(selectedForm)}
                      className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar no Construtor Visual</span>
                    </button>
                  </div>
                </div>

                {/* Canais ativos deste formulário */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-600">Canais de Publicação Habilitados:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${selectedForm.publicarProfissional ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-200 text-slate-400'}`}>
                      Portal PF
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${selectedForm.publicarEmpresa ? 'bg-teal-100 text-teal-800' : 'bg-slate-200 text-slate-400'}`}>
                      Portal PJ
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${selectedForm.publicarSite ? 'bg-purple-100 text-purple-800' : 'bg-slate-200 text-slate-400'}`}>
                      Site Público
                    </span>
                  </div>
                </div>

                {/* Seção de Anexo Geral se Habilitada */}
                {selectedForm.permiteAnexos && (
                  <div className="p-4 bg-amber-50/60 border border-amber-200 rounded-xl space-y-2.5">
                    <div className="flex items-center space-x-2">
                      <Paperclip className="w-4 h-4 text-amber-600" />
                      <span className="font-bold text-xs text-amber-900 uppercase">
                        Área Geral de Anexos ({selectedForm.tamanhoMaximoMb || 10}MB máx.)
                      </span>
                    </div>
                    <p className="text-[11px] text-amber-800">
                      {selectedForm.instrucoesAnexo || 'Anexe documentos comprobatórios em formato PDF, DOCX ou JPG.'}
                    </p>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center space-x-2 px-3 py-1.5 bg-white border border-amber-300 hover:bg-amber-100/50 rounded-xl font-bold text-xs text-amber-900 cursor-pointer shadow-xs transition-all">
                        <Upload className="w-3.5 h-3.5 text-amber-700" />
                        <span>Selecionar Arquivo</span>
                        <input
                          type="file"
                          multiple
                          onChange={handleSimularUpload}
                          className="hidden"
                          accept=".pdf,.docx,.doc,.jpg,.jpeg,.png"
                        />
                      </label>
                    </div>

                    {previewAnexos.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {previewAnexos.map((arq, idx) => (
                          <div key={idx} className="flex items-center justify-between p-2 bg-white rounded-lg border border-slate-200 text-xs">
                            <div className="flex items-center space-x-2">
                              <FileText className="w-3.5 h-3.5 text-blue-600" />
                              <span className="font-medium text-slate-800">{arq.nome}</span>
                              <span className="text-[10px] text-slate-400 font-mono">({formatAttachmentSize(arq)})</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setPreviewAnexos(previewAnexos.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:text-rose-700 font-bold cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Motor de Renderização Inteligente (Cascata, Metadados e Regras) */}
                <FormRenderer
                  formulario={selectedForm}
                  values={previewAnswers}
                  onChange={setPreviewAnswers}
                  simulationMode={simMode}
                  onSimulationModeChange={setSimMode}
                  allowModeSwitch={true}
                  submitLabel="Simular Submissão & Gerar Protocolo"
                  onSubmit={handleSimularEnvio}
                />
              </div>
            ) : (
              <div className="py-12 text-center text-slate-400 text-xs">
                Selecione um formulário na lista à esquerda para visualizar.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: ESTATÍSTICAS E RELATÓRIO DE ENVIOS */}
      {activeMainTab === 'ESTATISTICAS' && (
        <div className="space-y-5">
          {/* Cards de Métricas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">Total de Envios</span>
              <div className="text-2xl font-black text-slate-900 mt-1">{statsGerais.totalGeral}</div>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Submissões registradas</span>
            </div>

            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-bold text-cyan-600 block tracking-wider">Portal Profissional</span>
              <div className="text-2xl font-black text-cyan-700 mt-1">{statsGerais.porCanal.profissional}</div>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Requerimentos por PF</span>
            </div>

            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-bold text-teal-600 block tracking-wider">Portal Empresa</span>
              <div className="text-2xl font-black text-teal-700 mt-1">{statsGerais.porCanal.empresa}</div>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Requerimentos por PJ</span>
            </div>

            <div className="bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
              <span className="text-[10px] uppercase font-bold text-purple-600 block tracking-wider">Site Oficial Público</span>
              <div className="text-2xl font-black text-purple-700 mt-1">{statsGerais.porCanal.site}</div>
              <span className="text-[11px] text-slate-500 mt-0.5 block">Acessos da comunidade</span>
            </div>
          </div>

          {/* Filtros de Período e Formulário */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-slate-500" />
              <span className="font-bold text-slate-800">Filtrar Envios:</span>
              <div className="flex items-center bg-slate-100 p-1 rounded-xl">
                <button
                  onClick={() => setFiltroPeriodo('DIA')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                    filtroPeriodo === 'DIA' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Hoje (Dia)
                </button>
                <button
                  onClick={() => setFiltroPeriodo('MES')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                    filtroPeriodo === 'MES' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Este Mês
                </button>
                <button
                  onClick={() => setFiltroPeriodo('ANO')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                    filtroPeriodo === 'ANO' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Este Ano
                </button>
                <button
                  onClick={() => setFiltroPeriodo('TODOS')}
                  className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                    filtroPeriodo === 'TODOS' ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Geral (Todos)
                </button>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-slate-500">Modelo:</span>
              <select
                value={filtroFormularioId}
                onChange={(e) => setFiltroFormularioId(e.target.value)}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-medium"
              >
                <option value="TODOS">Todos os Modelos</option>
                {formularios.map(f => (
                  <option key={f.id} value={f.id}>{f.titulo}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Tabela de Envios / Respostas Recebidas */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Respostas & Protocolos Registrados ({respostasFiltradas.length})
              </h2>
            </div>

            {respostasFiltradas.length === 0 ? (
              <div className="p-8 text-center text-slate-400 text-xs">
                Nenhuma resposta encontrada para o período selecionado.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="p-3.5">Protocolo</th>
                      <th className="p-3.5">Formulário / Assunto</th>
                      <th className="p-3.5">Interessado / Autor</th>
                      <th className="p-3.5">Canal de Origem</th>
                      <th className="p-3.5">Data / Hora</th>
                      <th className="p-3.5">Anexos</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {respostasFiltradas.map((resp) => (
                      <tr key={resp.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3.5 font-bold font-mono text-blue-700">{resp.protocoloGerado}</td>
                        <td className="p-3.5 font-semibold text-slate-900">{resp.formularioTitulo}</td>
                        <td className="p-3.5">
                          <div className="font-medium text-slate-900">{resp.autorNome}</div>
                          {resp.autorEmail && (
                            <div className="text-[10px] text-slate-400">{resp.autorEmail}</div>
                          )}
                        </td>
                        <td className="p-3.5">
                          {(() => {
                            const canal = (resp.canalOrigem || '').toUpperCase();
                            const isSite = canal === 'SITE' || canal === 'SITE_PUBLICO';
                            const isEmpresa = canal === 'EMPRESA' || canal === 'PORTAL_EMPRESA';
                            return (
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                isSite
                                  ? 'bg-purple-100 text-purple-800'
                                  : (isEmpresa ? 'bg-teal-100 text-teal-800' : 'bg-cyan-100 text-cyan-800')
                              }`}>
                                {isSite ? 'Site Público' : (isEmpresa ? 'Portal Empresa' : 'Portal Profissional')}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="p-3.5 text-slate-500 font-mono text-[11px]">{resp.dataEnvio}</td>
                        <td className="p-3.5">
                          {resp.anexos && resp.anexos.length > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px] flex items-center gap-1 w-max">
                              <Paperclip className="w-2.5 h-2.5" />
                              <span>{resp.anexos.length} arq</span>
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">Sem anexos</span>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-blue-100 text-blue-800">
                            {resp.status}
                          </span>
                        </td>
                        <td className="p-3.5 text-right">
                          <button
                            onClick={() => setSelectedRespostaModal(resp)}
                            className="p-1.5 hover:bg-slate-200 text-slate-600 rounded-lg cursor-pointer"
                            title="Ver detalhes da resposta"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* CONSTRUTOR VISUAL DE FORMULÁRIOS NO-CODE v2.0 */}
      {isBuilderOpen && (
        <FormBuilder
          formularioInicial={editingFormObj}
          onSave={handleSaveFromBuilder}
          onCancel={() => setIsBuilderOpen(false)}
        />
      )}

      {/* MODAL DETALHES DE RESPOSTA */}
      {selectedRespostaModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[88vh] overflow-y-auto shadow-2xl p-4 sm:p-6 text-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold text-blue-600 font-mono">
                  {selectedRespostaModal.protocoloGerado}
                </span>
                <h2 className="text-base font-bold text-slate-900">{selectedRespostaModal.formularioTitulo}</h2>
              </div>
              <button
                onClick={() => setSelectedRespostaModal(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div><strong>Interessado:</strong> {selectedRespostaModal.autorNome}</div>
                <div><strong>Documento:</strong> {selectedRespostaModal.autorDocumento || 'Não informado'}</div>
                <div><strong>E-mail:</strong> {selectedRespostaModal.autorEmail || 'Não informado'}</div>
                <div><strong>Canal de Envio:</strong> {selectedRespostaModal.canalOrigem}</div>
                <div><strong>Data do Envio:</strong> {selectedRespostaModal.dataEnvio}</div>
                <div><strong>Status Atual:</strong> {selectedRespostaModal.status}</div>
              </div>

              <div>
                <span className="font-bold text-slate-900 block mb-2">Dados Preenchidos pelo Solicitante:</span>
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                  {Object.entries(selectedRespostaModal.dadosCampos || {}).map(([key, val]) => (
                    <div key={key} className="border-b border-slate-200/50 pb-1.5 last:border-0 last:pb-0">
                      <span className="text-slate-500 font-mono text-[10px] block">{key}</span>
                      <span className="text-slate-900 font-semibold">
                        {typeof val === 'object' && val !== null ? JSON.stringify(val) : String(val)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {selectedRespostaModal.anexos && selectedRespostaModal.anexos.length > 0 && (
                <div>
                  <span className="font-bold text-slate-900 block mb-2">Arquivos Anexados ({selectedRespostaModal.anexos.length}):</span>
                  <div className="space-y-1.5">
                    {selectedRespostaModal.anexos.map((arq, idx) => (
                      <div key={idx} className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl flex items-center justify-between gap-2">
                        <div className="flex items-center space-x-2 truncate">
                          <FileText className="w-4 h-4 text-amber-700 shrink-0" />
                          <span className="font-bold text-slate-800 truncate">{arq.nome}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">({formatAttachmentSize(arq as any)})</span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await downloadOriginalAttachment(arq);
                            if (res.ok) {
                              toastService.success('Download Concluído', `Arquivo original "${arq.nome}" baixado sem alterações.`);
                            } else {
                              toastService.warning('Arquivo Indisponível', res.reason || 'Sem conteúdo binário armazenado.');
                            }
                          }}
                          className="flex items-center space-x-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[10px] transition-colors cursor-pointer shrink-0"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar Original</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-3 border-t border-slate-100">
              <button
                onClick={() => setSelectedRespostaModal(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl cursor-pointer"
              >
                Fechar Detalhes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação de Exclusão de Modelo de Formulário */}
      {formToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">Excluir Modelo de Formulário</h3>
            <p className="text-xs text-slate-600 mt-2">
              Tem certeza que deseja excluir permanentemente o modelo <strong className="text-slate-900">{formToDelete.titulo}</strong>? Esta ação não poderá ser desfeita.
            </p>
            <div className="flex items-center justify-end space-x-3 mt-6">
              <button
                type="button"
                onClick={() => setFormToDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteForm}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition-colors shadow-md shadow-rose-600/20 cursor-pointer"
              >
                Excluir Definitivamente
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

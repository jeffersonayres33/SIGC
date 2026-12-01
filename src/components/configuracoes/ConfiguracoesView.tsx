import React, { useState, useEffect } from 'react';
import { 
  Settings, 
  Building2, 
  MapPin, 
  Phone, 
  Mail, 
  Globe, 
  ShieldCheck, 
  Save, 
  RotateCcw, 
  CheckCircle2, 
  Coins, 
  Users, 
  FileText,
  Key,
  QrCode,
  Sliders,
  Hash,
  AlertTriangle,
  Sparkles,
  ArrowRight,
  Search,
  Loader2,
  Check,
  XCircle,
  ToggleLeft,
  ToggleRight,
  Database,
  ExternalLink,
  Scale,
  ShieldAlert,
  Upload,
  PenTool,
  Calendar,
  Layers,
  Trash2
} from 'lucide-react';
import { storageService, CouncilConfig, DEFAULT_COUNCIL_CONFIG } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import { AssistenciaFarmaceuticaConfig } from './AssistenciaFarmaceuticaConfig';
import { ImpedimentosArtConfig } from './ImpedimentosArtConfig';
import { BackupRestoreConfig } from './BackupRestoreConfig';
import { FiscalizacaoEletronicaConfig } from './FiscalizacaoEletronicaConfig';
import { InscritosConfig } from './InscritosConfig';
import { ProtocoloCoresConfig } from './ProtocoloCoresConfig';
import { CapturaAssinaturaModal } from './CapturaAssinaturaModal';
import { 
  maskCNPJ, 
  validateCNPJ, 
  maskPhone, 
  maskCEP, 
  validateCEP,
  fetchAddressByCEP,
  formatInscricaoCompleta 
} from '../../utils/documentUtils';

export type ConfigTab = 'geral' | 'fiscalizacao' | 'protocolo' | 'assistencia' | 'impedimentos_art' | 'backup_restore' | 'inscrito' | 'inscrito_pf' | 'inscrito_pj' | 'inscrito_conselheiros_diretores';

interface ConfiguracoesViewProps {
  initialTab?: ConfigTab;
}

export const ConfiguracoesView: React.FC<ConfiguracoesViewProps> = ({ initialTab = 'geral' }) => {
  const [activeTab, setActiveTab] = useState<ConfigTab>(initialTab);
  const [config, setConfig] = useState<CouncilConfig>(storageService.getCouncilConfig());
  const [hasChanges, setHasChanges] = useState(false);
  const [isSearchingCep, setIsSearchingCep] = useState(false);

  // Modal para captura de assinatura touchscreen / mouse
  const [captureModalState, setCaptureModalState] = useState<{
    isOpen: boolean;
    field: keyof CouncilConfig;
    cargo: string;
    nome: string;
    existingSignatureUrl?: string;
  }>({
    isOpen: false,
    field: 'assinaturaPresidenteUrl',
    cargo: '',
    nome: ''
  });

  const handleOpenCaptureModal = (field: keyof CouncilConfig, cargo: string, nome: string, existingSignatureUrl?: string) => {
    setCaptureModalState({
      isOpen: true,
      field,
      cargo,
      nome: nome || '',
      existingSignatureUrl
    });
  };

  useEffect(() => {
    const unsub = storageService.subscribe(() => {
      setConfig(storageService.getCouncilConfig());
    });
    return () => {
      unsub();
    };
  }, []);

  const handleSignatureFileChange = (field: keyof CouncilConfig, file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toastService.warning('Arquivo Muito Grande', 'Selecione uma imagem de assinatura de até 2MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = e.target?.result as string;
      handleChange(field, result);
      toastService.success('Assinatura Anexada', 'Imagem da assinatura digital gravada.');
    };
    reader.readAsDataURL(file);
  };

  const handleChange = (field: keyof CouncilConfig, value: any) => {
    let finalVal = value;
    if (
      typeof value === 'string' &&
      field !== 'email' &&
      field !== 'site' &&
      field !== 'chavePix' &&
      field !== 'sufixoInscricaoProfissional' &&
      field !== 'sufixoInscricaoEmpresa' &&
      !field.startsWith('assinatura') &&
      !field.startsWith('protocoloPrefixo') &&
      !field.startsWith('protocoloSufixo')
    ) {
      finalVal = value.toUpperCase();
    }
    setConfig(prev => ({ ...prev, [field]: finalVal }));
    setHasChanges(true);
  };

  const handleCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = maskCNPJ(e.target.value);
    handleChange('cnpj', masked);
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = maskPhone(e.target.value);
    handleChange('telefone', masked);
  };

  const handleCepChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = maskCEP(e.target.value);
    handleChange('cep', masked);

    // Auto search CEP if enabled and 8 digits typed
    if (config.autoPreencherEnderecoCEP && masked.replace(/\D/g, '').length === 8) {
      await searchCep(masked);
    }
  };

  const searchCep = async (cepToSearch?: string) => {
    const targetCep = cepToSearch || config.cep;
    if (!targetCep || targetCep.replace(/\D/g, '').length !== 8) {
      toastService.warning('CEP Incompleto', 'Digite os 8 dígitos do CEP para realizar a consulta automática.');
      return;
    }

    setIsSearchingCep(true);
    try {
      const res = await fetchAddressByCEP(targetCep);
      if (res && !res.erro) {
        setConfig(prev => ({
          ...prev,
          endereco: res.logradouro ? `${res.logradouro}${res.complemento ? ` - ${res.complemento}` : ''}` : prev.endereco,
          bairro: res.bairro || prev.bairro,
          cidadeSede: res.localidade || prev.cidadeSede,
          uf: res.uf || prev.uf
        }));
        setHasChanges(true);
        toastService.info('Endereço Preenchido', `${res.logradouro}, ${res.bairro} - ${res.localidade}/${res.uf}`);
      } else {
        toastService.warning('CEP Não Localizado', 'O CEP informado não foi encontrado na base dos Correios/ViaCEP.');
      }
    } catch (err) {
      toastService.warning('Falha na Consulta', 'Não foi possível consultar o CEP no momento.');
    } finally {
      setIsSearchingCep(false);
    }
  };

  const isCnpjValid = validateCNPJ(config.cnpj);

  const previewInscricaoPF = formatInscricaoCompleta(
    config.prefixoInscricaoProfissional || config.sigla || 'CRF-AM',
    config.proximoNumeroInscricaoProfissional || 4150,
    config.sufixoInscricaoProfissional,
    config.digitosMinimosInscricaoProfissional ?? 4
  );

  const previewInscricaoPJ = formatInscricaoCompleta(
    config.prefixoInscricaoEmpresa || config.sigla || 'CRF-AM',
    config.proximoNumeroInscricaoEmpresa || 1250,
    config.sufixoInscricaoEmpresa,
    config.digitosMinimosInscricaoEmpresa ?? 4
  );

  const previewInscricaoProvisoriaPF = formatInscricaoCompleta(
    config.prefixoInscricaoProvisoriaProfissional || 'CRF-AM/PROV',
    config.proximoNumeroInscricaoProvisoriaProfissional || 100,
    config.sufixoInscricaoProvisoriaProfissional,
    config.digitosMinimosInscricaoProvisoriaProfissional ?? 4
  );

  const previewInscricaoProvisoriaPJ = formatInscricaoCompleta(
    config.prefixoInscricaoProvisoriaEmpresa || 'CRF-AM/PROV',
    config.proximoNumeroInscricaoProvisoriaEmpresa || 100,
    config.sufixoInscricaoProvisoriaEmpresa ?? '-PJ',
    config.digitosMinimosInscricaoProvisoriaEmpresa ?? 4
  );

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (config.validarCNPJ && config.cnpj && !isCnpjValid) {
      toastService.warning('CNPJ Inválido', 'Por favor, insira um CNPJ válido com dígitos verificadores corretos para a autarquia ou desative a validação de CNPJ.');
      return;
    }

    storageService.updateCouncilConfig(config);
    setHasChanges(false);
    toastService.success(
      'Configurações Atualizadas',
      `Os parâmetros do conselho (${config.sigla} - ${config.nomeCompleto}) foram atualizados e sincronizados em todo o sistema SIGCON.`
    );
  };

  const handleReset = () => {
    if (window.confirm('Deseja restaurar as configurações padrão do conselho?')) {
      storageService.updateCouncilConfig(DEFAULT_COUNCIL_CONFIG);
      setConfig(DEFAULT_COUNCIL_CONFIG);
      setHasChanges(false);
      toastService.info(
        'Configurações Restauradas',
        'Os parâmetros retornaram aos valores padrão do sistema.'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 p-5 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-center space-x-3.5">
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center space-x-2">
              <span>CONFIGURAÇÕES GERAIS & MÓDULOS REGULATÓRIOS</span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold font-mono uppercase">
                {config.sigla}
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Personalize parâmetros da autarquia, numeração cronológica, validações de documentos e regras municipais de Assistência Farmacêutica.
            </p>
          </div>
        </div>

        {activeTab === 'geral' && (
          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              onClick={handleReset}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs border border-slate-200 transition-colors uppercase"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>RESTAURAR PADRÃO</span>
            </button>
            <button
              onClick={handleSave}
              disabled={!hasChanges}
              className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl font-semibold text-xs shadow-xs transition-all uppercase ${
                hasChanges 
                  ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20 cursor-pointer' 
                  : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
              }`}
            >
              <Save className="w-3.5 h-3.5" />
              <span>SALVAR ALTERAÇÕES</span>
            </button>
          </div>
        )}
      </div>

      {/* Indicador do Módulo Selecionado via Menu de Navegação */}
      <div className="flex items-center justify-between bg-slate-100/80 px-4 py-2.5 rounded-xl border border-slate-200 text-xs">
        <div className="flex items-center space-x-2">
          <span className="font-semibold text-slate-500">Painel do Administrador</span>
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-slate-500">Configurações</span>
          <span className="text-slate-300">/</span>
          <span className="font-bold text-blue-700 uppercase">
            {activeTab === 'geral' && 'Configuração > Geral (Dados do Conselho, Numeração & Validações)'}
            {activeTab === 'fiscalizacao' && 'Configuração > Fiscalização Eletrônica (Módulo Tablet & Campo)'}
            {activeTab === 'protocolo' && 'Configuração > Protocolo (Cores Dinâmicas de Vencimento, Prazos & Status)'}
            {(activeTab === 'inscrito' || activeTab === 'inscrito_pf' || activeTab === 'inscrito_pj') && 'Configuração > Inscrito (Acessos e Permissões PF / PJ)'}
            {activeTab === 'inscrito_conselheiros_diretores' && 'Configuração > Inscrito > Conselheiros e Diretores (Permissões Globais PAF & Portal)'}
            {activeTab === 'assistencia' && 'Assistência Farmacêutica por Município'}
            {activeTab === 'impedimentos_art' && 'Impedimentos de ART / RT'}
            {activeTab === 'backup_restore' && 'Backup & Restore de Dados'}
          </span>
        </div>
        <span className="text-[11px] text-slate-400 hidden sm:inline">
          Acesso gerenciado pelo Menu Lateral
        </span>
      </div>

      {(activeTab === 'inscrito' || activeTab === 'inscrito_pf' || activeTab === 'inscrito_pj' || activeTab === 'inscrito_conselheiros_diretores') ? (
        <InscritosConfig
          initialSubTab={
            activeTab === 'inscrito_pj'
              ? 'PJ'
              : activeTab === 'inscrito_conselheiros_diretores'
              ? 'CONSELHEIROS_DIRETORES'
              : 'PF'
          }
        />
      ) : activeTab === 'fiscalizacao' ? (
        <FiscalizacaoEletronicaConfig />
      ) : activeTab === 'protocolo' ? (
        <ProtocoloCoresConfig />
      ) : activeTab === 'assistencia' ? (
        <AssistenciaFarmaceuticaConfig />
      ) : activeTab === 'impedimentos_art' ? (
        <ImpedimentosArtConfig />
      ) : activeTab === 'backup_restore' ? (
        <BackupRestoreConfig />
      ) : (
      <form onSubmit={handleSave} className="space-y-6">
        {/* Bloco 1: Numeração Cronológica Automática de Inscrições */}
        <div className="bg-white border-2 border-purple-200 bg-gradient-to-br from-white via-purple-50/20 to-purple-100/30 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-purple-100 pb-3">
            <div className="flex items-center space-x-2.5">
              <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
                <Hash className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                  <span>1. Numeração Cronológica, Zeros à Esquerda e Sufixos Opcionais</span>
                  <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-bold">GERAÇÃO AUTOMÁTICA</span>
                </h2>
                <p className="text-[11px] text-slate-500">
                  Configure prefixo, próximo sequencial, quantidade de dígitos (zeros à esquerda) e sufixos opcionais para PF e PJ. Se o sufixo ficar vazio, nada será exibido.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
            {/* Bloco PF */}
            <div className="bg-white border border-purple-200/80 rounded-xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 text-xs flex items-center space-x-1.5 uppercase">
                  <Users className="w-4 h-4 text-purple-600" />
                  <span>Inscrição de Profissionais (Pessoa Física - PF)</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200 rounded-md">
                  PF SEQUENCIAL
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Prefixo:
                  </label>
                  <input
                    type="text"
                    value={config.prefixoInscricaoProfissional}
                    onChange={(e) => handleChange('prefixoInscricaoProfissional', e.target.value)}
                    placeholder="CRF-AM"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono font-bold uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Próximo Número *:
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={config.proximoNumeroInscricaoProfissional}
                    onChange={(e) => handleChange('proximoNumeroInscricaoProfissional', parseInt(e.target.value, 10) || 1)}
                    className="w-full px-2.5 py-2 bg-purple-50/60 border border-purple-300 rounded-xl text-purple-900 font-mono font-bold text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Zeros à Esquerda:
                  </label>
                  <select
                    value={config.digitosMinimosInscricaoProfissional ?? 4}
                    onChange={(e) => handleChange('digitosMinimosInscricaoProfissional', parseInt(e.target.value, 10))}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold text-[11px] uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-500"
                  >
                    <option value={0}>SEM ZEROS (4150)</option>
                    <option value={4}>4 DÍGITOS (0150)</option>
                    <option value={5}>5 DÍGITOS (04150)</option>
                    <option value={6}>6 DÍGITOS (004150)</option>
                    <option value={7}>7 DÍGITOS (0004150)</option>
                    <option value={8}>8 DÍGITOS (00004150)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Sufixo (Opcional):
                  </label>
                  <input
                    type="text"
                    value={config.sufixoInscricaoProfissional || ''}
                    onChange={(e) => handleChange('sufixoInscricaoProfissional', e.target.value.toUpperCase())}
                    placeholder="Vazio (nenhum)"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-purple-500 text-xs"
                  />
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="p-3 bg-purple-50/80 border border-purple-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wide block">Prévia da Próxima Inscrição PF:</span>
                  <span className="text-sm font-mono font-extrabold text-purple-900">{previewInscricaoPF}</span>
                </div>
                <div className="text-[10px] text-purple-600 bg-white px-2 py-1 rounded-lg border border-purple-200 font-semibold uppercase">
                  Incremento Automático (+1)
                </div>
              </div>
            </div>

            {/* Bloco PJ */}
            <div className="bg-white border border-blue-200/80 rounded-xl p-4 space-y-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-900 text-xs flex items-center space-x-1.5 uppercase">
                  <Building2 className="w-4 h-4 text-blue-600" />
                  <span>Inscrição de Empresas / Firmas (Pessoa Jurídica - PJ)</span>
                </div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-md">
                  PJ SEQUENCIAL
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Prefixo:
                  </label>
                  <input
                    type="text"
                    value={config.prefixoInscricaoEmpresa}
                    onChange={(e) => handleChange('prefixoInscricaoEmpresa', e.target.value)}
                    placeholder="CRF-AM"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono font-bold uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Próximo Número *:
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={config.proximoNumeroInscricaoEmpresa}
                    onChange={(e) => handleChange('proximoNumeroInscricaoEmpresa', parseInt(e.target.value, 10) || 1)}
                    className="w-full px-2.5 py-2 bg-blue-50/60 border border-blue-300 rounded-xl text-blue-900 font-mono font-bold text-sm focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Zeros à Esquerda:
                  </label>
                  <select
                    value={config.digitosMinimosInscricaoEmpresa ?? 4}
                    onChange={(e) => handleChange('digitosMinimosInscricaoEmpresa', parseInt(e.target.value, 10))}
                    className="w-full px-2 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-semibold text-[11px] uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                  >
                    <option value={0}>SEM ZEROS (1250)</option>
                    <option value={4}>4 DÍGITOS (0250)</option>
                    <option value={5}>5 DÍGITOS (01250)</option>
                    <option value={6}>6 DÍGITOS (001250)</option>
                    <option value={7}>7 DÍGITOS (0001250)</option>
                    <option value={8}>8 DÍGITOS (00001250)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                    Sufixo (Opcional):
                  </label>
                  <input
                    type="text"
                    value={config.sufixoInscricaoEmpresa || ''}
                    onChange={(e) => handleChange('sufixoInscricaoEmpresa', e.target.value.toUpperCase())}
                    placeholder="Ex: -PJ ou vazio"
                    className="w-full px-2.5 py-2 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono uppercase focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500 text-xs"
                  />
                </div>
              </div>

              {/* Live Preview Box */}
              <div className="p-3 bg-blue-50/80 border border-blue-200 rounded-xl flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wide block">Prévia da Próxima Inscrição PJ:</span>
                  <span className="text-sm font-mono font-extrabold text-blue-900">{previewInscricaoPJ}</span>
                </div>
                <div className="text-[10px] text-blue-600 bg-white px-2 py-1 rounded-lg border border-blue-200 font-semibold uppercase">
                  Incremento Automático (+1)
                </div>
              </div>
            </div>
          </div>

          {/* Sub-seção: Inscrições Provisórias (PF & PJ) com Prefixo Próprio e Continuidade Cronológica */}
          <div className="border-t border-purple-200/60 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                  <span>Inscrições Provisórias - Prefixos, Numeração Própria e Prazos</span>
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">DIFERENCIAÇÃO DE REGISTRO</span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Diferencia os inscritos provisórios com prefixo específico. Ao concluir o período provisório, o registro é efetivado como definitivo dando continuidade à numeração cronológica oficial.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-1">
              {/* Bloco Provisório PF */}
              <div className="bg-amber-50/40 border border-amber-300/80 rounded-xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-amber-950 text-xs flex items-center space-x-1.5 uppercase">
                    <Users className="w-4 h-4 text-amber-600" />
                    <span>Inscrição Provisória Profissional (PF)</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-md">
                    PROVISÓRIA PF
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Prefixo *:
                    </label>
                    <input
                      type="text"
                      value={config.prefixoInscricaoProvisoriaProfissional}
                      onChange={(e) => handleChange('prefixoInscricaoProvisoriaProfissional', e.target.value)}
                      placeholder="CRF-AM/PROV"
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono font-bold uppercase focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Próximo Nº *:
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={config.proximoNumeroInscricaoProvisoriaProfissional}
                      onChange={(e) => handleChange('proximoNumeroInscricaoProvisoriaProfissional', parseInt(e.target.value, 10) || 1)}
                      className="w-full px-2.5 py-2 bg-amber-100/60 border border-amber-300 rounded-xl text-amber-950 font-mono font-bold text-sm focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Zeros Esquerda:
                    </label>
                    <select
                      value={config.digitosMinimosInscricaoProvisoriaProfissional ?? 4}
                      onChange={(e) => handleChange('digitosMinimosInscricaoProvisoriaProfissional', parseInt(e.target.value, 10))}
                      className="w-full px-2 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-semibold text-[11px] uppercase focus:ring-2 focus:ring-amber-500"
                    >
                      <option value={0}>SEM ZEROS (100)</option>
                      <option value={4}>4 DÍGITOS (0100)</option>
                      <option value={5}>5 DÍGITOS (00100)</option>
                      <option value={6}>6 DÍGITOS (000100)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Sufixo:
                    </label>
                    <input
                      type="text"
                      value={config.sufixoInscricaoProvisoriaProfissional || ''}
                      onChange={(e) => handleChange('sufixoInscricaoProvisoriaProfissional', e.target.value.toUpperCase())}
                      placeholder="Vazio"
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono uppercase focus:ring-2 focus:ring-amber-500 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Validade (Meses):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={config.validadeProvisoriaMesesProfissional ?? 12}
                      onChange={(e) => handleChange('validadeProvisoriaMesesProfissional', parseInt(e.target.value, 10) || 12)}
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono font-bold text-xs focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="p-3 bg-amber-100/70 border border-amber-300 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wide block">Prévia da Próxima Inscrição Provisória PF:</span>
                    <span className="text-sm font-mono font-extrabold text-amber-950">{previewInscricaoProvisoriaPF}</span>
                  </div>
                  <div className="text-[10px] text-amber-700 bg-white px-2 py-1 rounded-lg border border-amber-300 font-semibold uppercase">
                    Provisório ({config.validadeProvisoriaMesesProfissional ?? 12} meses)
                  </div>
                </div>
              </div>

              {/* Bloco Provisório PJ */}
              <div className="bg-amber-50/40 border border-amber-300/80 rounded-xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-amber-950 text-xs flex items-center space-x-1.5 uppercase">
                    <Building2 className="w-4 h-4 text-amber-600" />
                    <span>Inscrição Provisória de Empresas (PJ)</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 bg-amber-100 text-amber-800 border border-amber-300 rounded-md">
                    PROVISÓRIA PJ
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Prefixo *:
                    </label>
                    <input
                      type="text"
                      value={config.prefixoInscricaoProvisoriaEmpresa}
                      onChange={(e) => handleChange('prefixoInscricaoProvisoriaEmpresa', e.target.value)}
                      placeholder="CRF-AM/PROV"
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono font-bold uppercase focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Próximo Nº *:
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={config.proximoNumeroInscricaoProvisoriaEmpresa}
                      onChange={(e) => handleChange('proximoNumeroInscricaoProvisoriaEmpresa', parseInt(e.target.value, 10) || 1)}
                      className="w-full px-2.5 py-2 bg-amber-100/60 border border-amber-300 rounded-xl text-amber-950 font-mono font-bold text-sm focus:ring-2 focus:ring-amber-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Zeros Esquerda:
                    </label>
                    <select
                      value={config.digitosMinimosInscricaoProvisoriaEmpresa ?? 4}
                      onChange={(e) => handleChange('digitosMinimosInscricaoProvisoriaEmpresa', parseInt(e.target.value, 10))}
                      className="w-full px-2 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-semibold text-[11px] uppercase focus:ring-2 focus:ring-amber-500"
                    >
                      <option value={0}>SEM ZEROS (100)</option>
                      <option value={4}>4 DÍGITOS (0100)</option>
                      <option value={5}>5 DÍGITOS (00100)</option>
                      <option value={6}>6 DÍGITOS (000100)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Sufixo:
                    </label>
                    <input
                      type="text"
                      value={config.sufixoInscricaoProvisoriaEmpresa || ''}
                      onChange={(e) => handleChange('sufixoInscricaoProvisoriaEmpresa', e.target.value.toUpperCase())}
                      placeholder="-PJ"
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono uppercase focus:ring-2 focus:ring-amber-500 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1 uppercase text-[10px]">
                      Validade (Meses):
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={config.validadeProvisoriaMesesEmpresa ?? 12}
                      onChange={(e) => handleChange('validadeProvisoriaMesesEmpresa', parseInt(e.target.value, 10) || 12)}
                      className="w-full px-2.5 py-2 bg-white border border-amber-300 rounded-xl text-slate-900 font-mono font-bold text-xs focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                {/* Live Preview Box */}
                <div className="p-3 bg-amber-100/70 border border-amber-300 rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-amber-800 font-bold uppercase tracking-wide block">Prévia da Próxima Inscrição Provisória PJ:</span>
                    <span className="text-sm font-mono font-extrabold text-amber-950">{previewInscricaoProvisoriaPJ}</span>
                  </div>
                  <div className="text-[10px] text-amber-700 bg-white px-2 py-1 rounded-lg border border-amber-300 font-semibold uppercase">
                    Provisório ({config.validadeProvisoriaMesesEmpresa ?? 12} meses)
                  </div>
                </div>
              </div>
            </div>

            {/* Banner Informativo de Continuidade Cronológica */}
            <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-xl flex items-start gap-3 text-xs text-blue-900">
              <Sparkles className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <strong className="block text-blue-950 uppercase font-bold text-[11px]">
                  Regra de Transição & Continuidade da Numeração Cronológica dos Inscritos Definitivos
                </strong>
                <p className="text-slate-600 text-[11px] leading-relaxed">
                  Quando o profissional ou empresa com Inscrição Provisória conclui o período provisório ou tem seu diploma/documentação homologada, utilize a ação <strong>"Efetivar Inscrição Definitiva"</strong> diretamente na tela de <strong>Cadastro de Profissionais</strong> ou <strong>Cadastro de Empresas</strong>. O sistema automaticamente tornará o cadastro <strong>Definitivo</strong>, emitindo a <strong>próxima numeração cronológica sequencial definitiva</strong> (ex: {previewInscricaoPF} para PF e {previewInscricaoPJ} para PJ), garantindo continuidade histórica oficial sem lacunas.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 2: Controle de Validações & Preenchimento de CEP */}
        <div className="bg-white border-2 border-emerald-200 bg-gradient-to-br from-white via-emerald-50/20 to-emerald-100/30 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center space-x-2.5 border-b border-emerald-100 pb-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center space-x-2">
                <span>2. Parâmetros de Validação Cadastral & Automação Via CEP</span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-bold">CONTROLE DE REGRAS</span>
              </h2>
              <p className="text-[11px] text-slate-500">
                Ative ou desative as validações matemáticas oficiais de documentos (CPF, CNPJ e CEP) e o preenchimento automático de endereços nos cadastros.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-1 text-xs">
            {/* Toggle Validação CPF */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 uppercase text-[11px]">VALIDAÇÃO DE CPF</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${config.validarCPF ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                    {config.validarCPF ? 'ATIVADA' : 'DESATIVADA'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Aplica cálculo oficial de dígitos verificadores (Módulo 11) para CPF no cadastro de profissionais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleChange('validarCPF', !config.validarCPF)}
                className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center space-x-1.5 transition-all uppercase ${
                  config.validarCPF
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
              >
                {config.validarCPF ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5 text-slate-400" />}
                <span>{config.validarCPF ? 'VALIDAR CPF (ATIVO)' : 'IGNORAR VALIDAÇÃO'}</span>
              </button>
            </div>

            {/* Toggle Validação CNPJ */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 uppercase text-[11px]">VALIDAÇÃO DE CNPJ</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${config.validarCNPJ ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                    {config.validarCNPJ ? 'ATIVADA' : 'DESATIVADA'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Verifica os dígitos verificadores do CNPJ no cadastro de empresas e estabelecimentos farmacêuticos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleChange('validarCNPJ', !config.validarCNPJ)}
                className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center space-x-1.5 transition-all uppercase ${
                  config.validarCNPJ
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
              >
                {config.validarCNPJ ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5 text-slate-400" />}
                <span>{config.validarCNPJ ? 'VALIDAR CNPJ (ATIVO)' : 'IGNORAR VALIDAÇÃO'}</span>
              </button>
            </div>

            {/* Toggle Validação CEP */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 uppercase text-[11px]">VALIDAÇÃO DE CEP</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${config.validarCEP ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                    {config.validarCEP ? 'ATIVADA' : 'DESATIVADA'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Exige formato válido de 8 dígitos de Código de Endereçamento Postal nos formulários de endereço.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleChange('validarCEP', !config.validarCEP)}
                className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center space-x-1.5 transition-all uppercase ${
                  config.validarCEP
                    ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
              >
                {config.validarCEP ? <Check className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5 text-slate-400" />}
                <span>{config.validarCEP ? 'VALIDAR CEP (ATIVO)' : 'IGNORAR VALIDAÇÃO'}</span>
              </button>
            </div>

            {/* Toggle Preenchimento Automático ViaCEP */}
            <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-2 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-slate-900 uppercase text-[11px]">BUSCA AUTOMÁTICA CEP</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${config.autoPreencherEnderecoCEP ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                    {config.autoPreencherEnderecoCEP ? 'INTEGRADO' : 'MANUAL'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Ao digitar o CEP nos cadastros, preenche logradouro, bairro, cidade e UF automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleChange('autoPreencherEnderecoCEP', !config.autoPreencherEnderecoCEP)}
                className={`w-full py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center space-x-1.5 transition-all uppercase ${
                  config.autoPreencherEnderecoCEP
                    ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                }`}
              >
                {config.autoPreencherEnderecoCEP ? <Sparkles className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5 text-slate-400" />}
                <span>{config.autoPreencherEnderecoCEP ? 'VIACEP AUTO (ATIVO)' : 'PREENCHIMENTO MANUAL'}</span>
              </button>
            </div>

            {/* Limite de Tamanho de Anexos (MB) */}
            <div className="bg-white border border-amber-300 rounded-xl p-3.5 space-y-2 shadow-xs flex flex-col justify-between bg-amber-50/30">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-amber-950 uppercase text-[11px]">LIMITE DE ANEXOS (MB)</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 font-mono">
                    {config.tamanhoMaximoAnexoMb || 10} MB
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 leading-tight">
                  Define o tamanho máximo permitido por arquivo anexado nos processos administrativos e formulários.
                </p>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Tamanho Máximo (MB):</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={config.tamanhoMaximoAnexoMb || 10}
                  onChange={(e) => handleChange('tamanhoMaximoAnexoMb', Math.max(1, parseInt(e.target.value, 10) || 10))}
                  className="w-full px-3 py-1.5 bg-white border border-amber-300 rounded-lg text-amber-950 font-bold font-mono text-sm focus:outline-hidden focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 3: Identificação Institucional */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center space-x-2.5 border-b border-slate-100 pb-3">
            <Building2 className="w-5 h-5 text-blue-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              3. IDENTIFICAÇÃO INSTITUCIONAL DA AUTARQUIA
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
            <div className="md:col-span-8">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Razão Social / Nome Completo do Conselho de Classe *
              </label>
              <input
                type="text"
                required
                value={config.nomeCompleto}
                onChange={(e) => handleChange('nomeCompleto', e.target.value)}
                placeholder="CONSELHO REGIONAL DE FARMÁCIA DO ESTADO DO AMAZONAS"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium uppercase"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Sigla Oficial *
              </label>
              <input
                type="text"
                required
                value={config.sigla}
                onChange={(e) => handleChange('sigla', e.target.value)}
                placeholder="CRF-AM"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono font-bold uppercase"
              />
            </div>

            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-semibold uppercase">
                  CNPJ da Autarquia *
                </label>
                {config.cnpj && (
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                    !config.validarCNPJ 
                      ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                      : isCnpjValid 
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                      : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}>
                    {!config.validarCNPJ ? 'VALIDAÇÃO DESATIVADA' : isCnpjValid ? '✓ CNPJ VÁLIDO' : '✕ CNPJ INVÁLIDO'}
                  </span>
                )}
              </div>
              <input
                type="text"
                required
                value={config.cnpj || ''}
                onChange={handleCnpjChange}
                placeholder="00.000.000/0000-00"
                maxLength={18}
                className={`w-full px-3.5 py-2.5 bg-slate-50 border rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 transition-all font-mono font-bold ${
                  config.validarCNPJ && config.cnpj && !isCnpjValid ? 'border-rose-300 focus:ring-rose-500/20 focus:border-rose-500' : 'border-slate-300 focus:ring-blue-500/20 focus:border-blue-600'
                }`}
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Jurisdição Territorial
              </label>
              <input
                type="text"
                value={config.jurisdicao}
                onChange={(e) => handleChange('jurisdicao', e.target.value)}
                placeholder="AMAZONAS E RORAIMA"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                UF Sede
              </label>
              <input
                type="text"
                maxLength={2}
                value={config.uf}
                onChange={(e) => handleChange('uf', e.target.value.toUpperCase())}
                placeholder="AM"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono font-bold uppercase"
              />
            </div>
          </div>
        </div>

        {/* Bloco: Numeração Cronológica de Protocolos */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-5">
          <div className="flex items-center space-x-2.5 border-b border-slate-100 pb-3">
            <Hash className="w-5 h-5 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              2. CONFIGURAÇÃO DA NUMERAÇÃO CRONOLÓGICA DE PROTOCOLOS
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Próximo Número do Protocolo (Sequencial)
              </label>
              <input
                type="number"
                min={1}
                value={config.protocoloProximoNumero ?? 1}
                onChange={(e) => handleChange('protocoloProximoNumero', Math.max(1, parseInt(e.target.value) || 1))}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600 transition-all font-mono font-bold"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                Próximo número base da sequência: <strong className="text-indigo-700 font-mono">{(config.protocoloProximoNumero ?? 1)}</strong>
              </span>
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Ano Vigente da Numeração
              </label>
              <div className="px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-slate-800 font-mono font-bold">
                {config.protocoloUltimoAno || new Date().getFullYear()}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Ano do último registro gerado no sistema
              </span>
            </div>

            <div className="flex items-center pt-2 md:pt-4">
              <label className="flex items-center space-x-2.5 cursor-pointer bg-indigo-50/60 hover:bg-indigo-50 p-3 rounded-xl border border-indigo-200/80 transition-all w-full">
                <input
                  type="checkbox"
                  checked={config.protocoloReiniciaAno ?? true}
                  onChange={(e) => handleChange('protocoloReiniciaAno', e.target.checked)}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <div>
                  <span className="font-bold text-slate-900 block text-xs">Zerar numeração ao iniciar novo ano</span>
                  <span className="text-[10px] text-slate-500 block">No início do novo ano a sequência reinicia em 1/ANO</span>
                </div>
              </label>
            </div>
          </div>

          {/* Formatação, Prefixos e Sufixos por Canal / Origem de Protocolo */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-xs font-bold text-slate-900 uppercase">
                Prefixos e Sufixos por Tipo / Canal de Protocolo
              </span>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Formato Gerado: [PREFIXO]NÚMERO/ANO[SUFIXO]
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {/* 1. Protocolo Interno */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 uppercase text-[11px]">1. Protocolo Interno (Autuação)</span>
                  <span className="text-[9px] bg-slate-200 text-slate-700 font-mono px-1.5 py-0.5 rounded font-bold">ADMIN</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold uppercase mb-0.5">Prefixo</label>
                    <input
                      type="text"
                      value={config.protocoloPrefixoInterno || ''}
                      onChange={(e) => handleChange('protocoloPrefixoInterno', e.target.value.toUpperCase())}
                      placeholder="Ex: PROT-"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 font-bold uppercase mb-0.5">Sufixo</label>
                    <input
                      type="text"
                      value={config.protocoloSufixoInterno || ''}
                      onChange={(e) => handleChange('protocoloSufixoInterno', e.target.value.toUpperCase())}
                      placeholder="Vazio"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-600 bg-white p-2 rounded-lg border border-slate-200 font-mono">
                  Exemplo: <strong className="text-indigo-700">{(config.protocoloPrefixoInterno || '')}{(config.protocoloProximoNumero || 1)}/{new Date().getFullYear()}{(config.protocoloSufixoInterno || '')}</strong>
                </div>
              </div>

              {/* 2. Portal do Inscrito */}
              <div className="p-3.5 bg-blue-50/50 border border-blue-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-blue-900 uppercase text-[11px]">2. Portal do Inscrito (PF / PJ)</span>
                  <span className="text-[9px] bg-blue-100 text-blue-800 font-mono px-1.5 py-0.5 rounded font-bold">LOGADO</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-blue-700 font-bold uppercase mb-0.5">Prefixo</label>
                    <input
                      type="text"
                      value={config.protocoloPrefixoInscrito || ''}
                      onChange={(e) => handleChange('protocoloPrefixoInscrito', e.target.value.toUpperCase())}
                      placeholder="Vazio"
                      className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-blue-700 font-bold uppercase mb-0.5">Sufixo</label>
                    <input
                      type="text"
                      value={config.protocoloSufixoInscrito !== undefined ? config.protocoloSufixoInscrito : '-INS'}
                      onChange={(e) => handleChange('protocoloSufixoInscrito', e.target.value.toUpperCase())}
                      placeholder="Ex: -INS"
                      className="w-full px-2.5 py-1.5 bg-white border border-blue-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-600 bg-white p-2 rounded-lg border border-blue-200 font-mono">
                  Exemplo: <strong className="text-blue-700">{(config.protocoloPrefixoInscrito || '')}{(config.protocoloProximoNumero || 1)}/{new Date().getFullYear()}{(config.protocoloSufixoInscrito !== undefined ? config.protocoloSufixoInscrito : '-INS')}</strong>
                </div>
              </div>

              {/* 3. Site Público */}
              <div className="p-3.5 bg-emerald-50/50 border border-emerald-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-900 uppercase text-[11px]">3. Site Público (Externo)</span>
                  <span className="text-[9px] bg-emerald-100 text-emerald-800 font-mono px-1.5 py-0.5 rounded font-bold">SEM LOGIN</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-emerald-700 font-bold uppercase mb-0.5">Prefixo</label>
                    <input
                      type="text"
                      value={config.protocoloPrefixoSite || ''}
                      onChange={(e) => handleChange('protocoloPrefixoSite', e.target.value.toUpperCase())}
                      placeholder="Vazio"
                      className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-emerald-700 font-bold uppercase mb-0.5">Sufixo</label>
                    <input
                      type="text"
                      value={config.protocoloSufixoSite !== undefined ? config.protocoloSufixoSite : '-SITE'}
                      onChange={(e) => handleChange('protocoloSufixoSite', e.target.value.toUpperCase())}
                      placeholder="Ex: -SITE"
                      className="w-full px-2.5 py-1.5 bg-white border border-emerald-300 rounded-lg text-slate-900 font-mono text-xs uppercase"
                    />
                  </div>
                </div>
                <div className="text-[10px] text-slate-600 bg-white p-2 rounded-lg border border-emerald-200 font-mono">
                  Exemplo: <strong className="text-emerald-700">{(config.protocoloPrefixoSite || '')}{(config.protocoloProximoNumero || 1)}/{new Date().getFullYear()}{(config.protocoloSufixoSite !== undefined ? config.protocoloSufixoSite : '-SITE')}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 4: Endereço & Sede com Busca ViaCEP */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center space-x-2.5">
              <MapPin className="w-5 h-5 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                4. ENDEREÇO DA SEDE & LOCALIZAÇÃO
              </h2>
            </div>
            {config.autoPreencherEnderecoCEP && (
              <span className="text-[10px] text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-md font-bold uppercase">
                Preenchimento Automático por CEP Habilitado
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 text-xs">
            {/* CEP com Busca */}
            <div className="md:col-span-4">
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-700 font-semibold uppercase">
                  CEP da Sede *
                </label>
                {config.cep && (
                  <span className="text-[9px] font-mono text-slate-400">
                    {validateCEP(config.cep) ? '8 DÍGITOS' : 'INCOMPLETO'}
                  </span>
                )}
              </div>
              <div className="flex space-x-2">
                <input
                  type="text"
                  maxLength={9}
                  value={config.cep || ''}
                  onChange={handleCepChange}
                  placeholder="00000-000"
                  className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono font-bold uppercase"
                />
                <button
                  type="button"
                  onClick={() => searchCep()}
                  disabled={isSearchingCep}
                  className="px-3 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl font-bold flex items-center space-x-1 transition-colors uppercase disabled:opacity-50"
                  title="BUSCAR ENDEREÇO VIA CEP"
                >
                  {isSearchingCep ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                  <span className="hidden sm:inline text-[10px]">BUSCAR</span>
                </button>
              </div>
            </div>

            <div className="md:col-span-8">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Logradouro e Número *
              </label>
              <input
                type="text"
                value={config.endereco || ''}
                onChange={(e) => handleChange('endereco', e.target.value)}
                placeholder="RUA RIO JUTAÍ, Nº 670, CONJUNTO VIEIRALVES"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Bairro
              </label>
              <input
                type="text"
                value={config.bairro || ''}
                onChange={(e) => handleChange('bairro', e.target.value)}
                placeholder="NOSSA SENHORA DAS GRAÇAS"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Cidade Sede
              </label>
              <input
                type="text"
                value={config.cidadeSede}
                onChange={(e) => handleChange('cidadeSede', e.target.value)}
                placeholder="MANAUS"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Telefone / WhatsApp
              </label>
              <input
                type="text"
                maxLength={15}
                value={config.telefone || ''}
                onChange={handlePhoneChange}
                placeholder="(92) 3622-1088"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono uppercase"
              />
            </div>
          </div>
        </div>

        {/* Bloco 5: Contatos e Diretoria */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Contatos */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
            <div className="flex items-center space-x-2.5 border-b border-slate-100 pb-3">
              <Mail className="w-5 h-5 text-teal-600" />
              <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                5. CANAIS DE ATENDIMENTO
              </h2>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1 uppercase">E-mail Institucional</label>
                <input
                  type="email"
                  value={config.email || ''}
                  onChange={(e) => handleChange('email', e.target.value.toUpperCase())}
                  placeholder="CONTATO@CRF-AM.ORG.BR"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1 uppercase">Portal Oficial / Website</label>
                <input
                  type="text"
                  value={config.site || ''}
                  onChange={(e) => handleChange('site', e.target.value.toUpperCase())}
                  placeholder="HTTPS://CRF-AM.ORG.BR"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase font-mono"
                />
              </div>
            </div>
          </div>

          {/* Diretoria Executiva */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center space-x-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
                  6. DIRETORIA & ASSINATURAS OFICIAIS
                </h2>
              </div>
              <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                Arquivamento de Assinaturas Digitais
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
              {/* Presidente */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <label className="block text-slate-800 font-bold uppercase">Nome do(a) Presidente do Conselho</label>
                <input
                  type="text"
                  value={config.presidente || ''}
                  onChange={(e) => handleChange('presidente', e.target.value)}
                  placeholder="DRA. LUANA SANTANA DA SILVA"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium uppercase"
                />
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Assinatura Digital (PNG/JPG ou Desenho):</label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {config.assinaturaPresidenteUrl ? (
                      <div 
                        onClick={() => handleOpenCaptureModal('assinaturaPresidenteUrl', 'PRESIDENTE', config.presidente || 'PRESIDENTE DO CONSELHO', config.assinaturaPresidenteUrl)}
                        title="Clique para redesenhar ou editar"
                        className="h-12 w-28 bg-white border border-slate-300 rounded-lg p-1 flex items-center justify-center cursor-pointer hover:border-blue-500 hover:ring-2 hover:ring-blue-200 transition-all shadow-2xs"
                      >
                        <img src={config.assinaturaPresidenteUrl} alt="Assinatura Presidente" className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-12 w-28 bg-slate-100 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                        Sem Assinatura
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCaptureModal('assinaturaPresidenteUrl', 'PRESIDENTE', config.presidente || 'PRESIDENTE DO CONSELHO', config.assinaturaPresidenteUrl)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200 rounded-xl text-[11px] inline-flex items-center space-x-1.5 shadow-2xs transition-colors"
                    >
                      <PenTool className="w-3.5 h-3.5 text-blue-600" />
                      <span>Desenhar / Capturar</span>
                    </button>
                    <label className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-xl text-[11px] cursor-pointer inline-flex items-center space-x-1.5 shadow-2xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>Anexar Arquivo</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSignatureFileChange('assinaturaPresidenteUrl', e.target.files?.[0] || null)} />
                    </label>
                    {config.assinaturaPresidenteUrl && (
                      <button
                        type="button"
                        onClick={() => handleChange('assinaturaPresidenteUrl', '')}
                        title="Remover assinatura"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Vice-Presidente */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <label className="block text-slate-800 font-bold uppercase">Nome do(a) Vice-Presidente do Conselho</label>
                <input
                  type="text"
                  value={config.vicePresidente || ''}
                  onChange={(e) => handleChange('vicePresidente', e.target.value)}
                  placeholder="DRA. VANESSA COSTA LIMA"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium uppercase"
                />
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Assinatura Digital (PNG/JPG ou Desenho):</label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {config.assinaturaVicePresidenteUrl ? (
                      <div 
                        onClick={() => handleOpenCaptureModal('assinaturaVicePresidenteUrl', 'VICE-PRESIDENTE', config.vicePresidente || 'VICE-PRESIDENTE DO CONSELHO', config.assinaturaVicePresidenteUrl)}
                        title="Clique para redesenhar ou editar"
                        className="h-12 w-28 bg-white border border-slate-300 rounded-lg p-1 flex items-center justify-center cursor-pointer hover:border-blue-500 hover:ring-2 hover:ring-blue-200 transition-all shadow-2xs"
                      >
                        <img src={config.assinaturaVicePresidenteUrl} alt="Assinatura Vice-Presidente" className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-12 w-28 bg-slate-100 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                        Sem Assinatura
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCaptureModal('assinaturaVicePresidenteUrl', 'VICE-PRESIDENTE', config.vicePresidente || 'VICE-PRESIDENTE DO CONSELHO', config.assinaturaVicePresidenteUrl)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200 rounded-xl text-[11px] inline-flex items-center space-x-1.5 shadow-2xs transition-colors"
                    >
                      <PenTool className="w-3.5 h-3.5 text-blue-600" />
                      <span>Desenhar / Capturar</span>
                    </button>
                    <label className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-xl text-[11px] cursor-pointer inline-flex items-center space-x-1.5 shadow-2xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>Anexar Arquivo</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSignatureFileChange('assinaturaVicePresidenteUrl', e.target.files?.[0] || null)} />
                    </label>
                    {config.assinaturaVicePresidenteUrl && (
                      <button
                        type="button"
                        onClick={() => handleChange('assinaturaVicePresidenteUrl', '')}
                        title="Remover assinatura"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Tesoureiro */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <label className="block text-slate-800 font-bold uppercase">Nome do(a) Diretor(a) Tesoureiro(a)</label>
                <input
                  type="text"
                  value={config.tesoureiro || ''}
                  onChange={(e) => handleChange('tesoureiro', e.target.value)}
                  placeholder="DR. VALTER SILVEIRA GOMES"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium uppercase"
                />
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Assinatura Digital (PNG/JPG ou Desenho):</label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {config.assinaturaTesoureiroUrl ? (
                      <div 
                        onClick={() => handleOpenCaptureModal('assinaturaTesoureiroUrl', 'DIRETOR(A) TESOUREIRO(A)', config.tesoureiro || 'DIRETOR(A) TESOUREIRO(A)', config.assinaturaTesoureiroUrl)}
                        title="Clique para redesenhar ou editar"
                        className="h-12 w-28 bg-white border border-slate-300 rounded-lg p-1 flex items-center justify-center cursor-pointer hover:border-blue-500 hover:ring-2 hover:ring-blue-200 transition-all shadow-2xs"
                      >
                        <img src={config.assinaturaTesoureiroUrl} alt="Assinatura Tesoureiro" className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-12 w-28 bg-slate-100 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                        Sem Assinatura
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCaptureModal('assinaturaTesoureiroUrl', 'DIRETOR(A) TESOUREIRO(A)', config.tesoureiro || 'DIRETOR(A) TESOUREIRO(A)', config.assinaturaTesoureiroUrl)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200 rounded-xl text-[11px] inline-flex items-center space-x-1.5 shadow-2xs transition-colors"
                    >
                      <PenTool className="w-3.5 h-3.5 text-blue-600" />
                      <span>Desenhar / Capturar</span>
                    </button>
                    <label className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-xl text-[11px] cursor-pointer inline-flex items-center space-x-1.5 shadow-2xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>Anexar Arquivo</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSignatureFileChange('assinaturaTesoureiroUrl', e.target.files?.[0] || null)} />
                    </label>
                    {config.assinaturaTesoureiroUrl && (
                      <button
                        type="button"
                        onClick={() => handleChange('assinaturaTesoureiroUrl', '')}
                        title="Remover assinatura"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Secretário-Geral */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                <label className="block text-slate-800 font-bold uppercase">Nome do(a) Secretário(a)-Geral</label>
                <input
                  type="text"
                  value={config.secretarioGeral || ''}
                  onChange={(e) => handleChange('secretarioGeral', e.target.value)}
                  placeholder="DR. JORGE CAVALCANTE RAMOS"
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-medium uppercase"
                />
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Assinatura Digital (PNG/JPG ou Desenho):</label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {config.assinaturaSecretarioGeralUrl ? (
                      <div 
                        onClick={() => handleOpenCaptureModal('assinaturaSecretarioGeralUrl', 'SECRETÁRIO(A)-GERAL', config.secretarioGeral || 'SECRETÁRIO(A)-GERAL', config.assinaturaSecretarioGeralUrl)}
                        title="Clique para redesenhar ou editar"
                        className="h-12 w-28 bg-white border border-slate-300 rounded-lg p-1 flex items-center justify-center cursor-pointer hover:border-blue-500 hover:ring-2 hover:ring-blue-200 transition-all shadow-2xs"
                      >
                        <img src={config.assinaturaSecretarioGeralUrl} alt="Assinatura Secretário-Geral" className="max-h-full max-w-full object-contain" />
                      </div>
                    ) : (
                      <div className="h-12 w-28 bg-slate-100 border border-dashed border-slate-300 rounded-lg flex items-center justify-center text-[10px] text-slate-400 font-semibold">
                        Sem Assinatura
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleOpenCaptureModal('assinaturaSecretarioGeralUrl', 'SECRETÁRIO(A)-GERAL', config.secretarioGeral || 'SECRETÁRIO(A)-GERAL', config.assinaturaSecretarioGeralUrl)}
                      className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold border border-blue-200 rounded-xl text-[11px] inline-flex items-center space-x-1.5 shadow-2xs transition-colors"
                    >
                      <PenTool className="w-3.5 h-3.5 text-blue-600" />
                      <span>Desenhar / Capturar</span>
                    </button>
                    <label className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold border border-slate-300 rounded-xl text-[11px] cursor-pointer inline-flex items-center space-x-1.5 shadow-2xs transition-colors">
                      <Upload className="w-3.5 h-3.5 text-slate-600" />
                      <span>Anexar Arquivo</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleSignatureFileChange('assinaturaSecretarioGeralUrl', e.target.files?.[0] || null)} />
                    </label>
                    {config.assinaturaSecretarioGeralUrl && (
                      <button
                        type="button"
                        onClick={() => handleChange('assinaturaSecretarioGeralUrl', '')}
                        title="Remover assinatura"
                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg border border-transparent hover:border-rose-200 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Seleção da Assinatura Oficial para Certidão de Regularidade */}
            <div className="pt-4 border-t border-slate-200">
              <label className="block text-slate-900 font-bold mb-2 uppercase text-xs">
                Assinatura Oficial Escolhida para Sair na Certidão de Regularidade / CRT:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                {[
                  { key: 'PRESIDENTE', label: 'Presidente', nome: config.presidente || 'DRA. LUANA SANTANA DA SILVA' },
                  { key: 'VICE_PRESIDENTE', label: 'Vice-Presidente', nome: config.vicePresidente || 'DRA. VANESSA COSTA LIMA' },
                  { key: 'SECRETARIO_GERAL', label: 'Secretário-Geral', nome: config.secretarioGeral || 'DR. JORGE CAVALCANTE RAMOS' },
                  { key: 'TESOUREIRO', label: 'Tesoureiro', nome: config.tesoureiro || 'DR. VALTER SILVEIRA GOMES' }
                ].map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-start space-x-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      (config.assinaturaCertidaoPapel || 'PRESIDENTE') === item.key
                        ? 'bg-blue-50 border-blue-300 text-blue-900 font-bold ring-2 ring-blue-500/20'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="radio"
                      name="assinaturaCertidaoPapel"
                      value={item.key}
                      checked={(config.assinaturaCertidaoPapel || 'PRESIDENTE') === item.key}
                      onChange={() => handleChange('assinaturaCertidaoPapel', item.key)}
                      className="mt-0.5 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <div>
                      <span className="block font-bold uppercase">{item.label}</span>
                      <span className="text-[10px] text-slate-500 block truncate">{item.nome}</span>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bloco 7: Parâmetros Financeiros & Anuidade */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 md:p-6 shadow-xs space-y-4">
          <div className="flex items-center space-x-2.5 border-b border-slate-100 pb-3">
            <Coins className="w-5 h-5 text-amber-600" />
            <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
              7. PARÂMETROS DE COBRANÇA & RESOLUÇÃO DE ANUIDADES
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
            <div className="md:col-span-2">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Resolução Federal Vigente de Anuidades
              </label>
              <input
                type="text"
                value={config.resolucaoAnuidade || ''}
                onChange={(e) => handleChange('resolucaoAnuidade', e.target.value)}
                placeholder="RESOLUÇÃO CFF Nº 750/2025"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all uppercase font-medium"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Anuidade Integral PF (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={config.valorAnuidadePF || 620}
                onChange={(e) => handleChange('valorAnuidadePF', parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Anuidade Integral PJ (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={config.valorAnuidadePJ || 1240}
                onChange={(e) => handleChange('valorAnuidadePJ', parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono font-bold"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-slate-700 font-semibold mb-1 uppercase">
                Chave Pix Oficial para Arrecadação de Anuidades
              </label>
              <input
                type="text"
                value={config.chavePix || ''}
                onChange={(e) => handleChange('chavePix', e.target.value.toUpperCase())}
                placeholder="FINANCEIRO@CRF-AM.ORG.BR"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-all font-mono uppercase font-bold"
              />
            </div>
          </div>
        </div>

        {/* Action Button Footer */}
        <div className="flex justify-end space-x-3 pt-2">
          <button
            type="button"
            onClick={handleReset}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs border border-slate-200 transition-colors uppercase"
          >
            DESCARTAR
          </button>
          <button
            type="submit"
            className="flex items-center space-x-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition-all uppercase"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>SALVAR TODAS AS CONFIGURAÇÕES</span>
          </button>
        </div>
      </form>
      )}

      {/* Modal de Captura / Desenho de Assinatura */}
      {captureModalState.isOpen && (
        <CapturaAssinaturaModal
          isOpen={captureModalState.isOpen}
          cargo={captureModalState.cargo}
          nome={captureModalState.nome}
          existingSignatureUrl={captureModalState.existingSignatureUrl}
          onSave={(dataUrl) => {
            handleChange(captureModalState.field, dataUrl);
            setCaptureModalState(prev => ({ ...prev, isOpen: false }));
            toastService.success('Assinatura Gravada', 'A assinatura foi capturada e salva com sucesso.');
          }}
          onClose={() => setCaptureModalState(prev => ({ ...prev, isOpen: false }))}
        />
      )}
    </div>
  );
};


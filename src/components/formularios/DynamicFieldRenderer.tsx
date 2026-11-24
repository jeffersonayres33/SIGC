import React, { useState } from 'react';
import { FormFieldConfig } from '../../types';
import { maskCPF, maskCNPJ, maskCEP, validateCPF, validateCNPJ, fetchAddressByCEP } from '../../utils/documentUtils';
import {
  Check,
  AlertCircle,
  Loader2,
  MapPin,
  Building2,
  UserCheck,
  Briefcase,
  Database,
  Info,
  AlertTriangle,
  ShieldAlert,
  FileSignature,
  Upload,
  FileText,
  X,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { toastService } from '../../services/toastService';
import { storageService } from '../../services/storageService';
import {
  EvaluatedRuleAlert,
  ResolvedFormContext,
  resolveEmpresasForPFLogin,
  resolveEmpresasForPJLogin,
  resolveFormContext,
  resolveProfissionaisForPJ,
} from '../../utils/formEngine';
import { formatAttachmentSize, StoredAttachment, uploadOriginalFile } from '../../services/fileStorageService';

interface DynamicFieldRendererProps {
  campo: FormFieldConfig;
  value: any;
  onChange: (value: any) => void;
  disabled?: boolean;
  requiredOverride?: boolean;
  allValues?: Record<string, any>;
  context?: ResolvedFormContext;
  validationErrors?: string[];
  fieldAlerts?: EvaluatedRuleAlert[];
  onAttachmentAdded?: (att: StoredAttachment) => void;
  onActionLinkClick?: (url: string) => void;
}

export const DynamicFieldRenderer: React.FC<DynamicFieldRendererProps> = ({
  campo,
  value,
  onChange,
  disabled = false,
  requiredOverride,
  allValues = {},
  context,
  validationErrors = [],
  fieldAlerts = [],
  onAttachmentAdded,
  onActionLinkClick,
}) => {
  const [isSearchingCep, setIsSearchingCep] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);

  const effectiveRequired = requiredOverride !== undefined ? requiredOverride : Boolean(campo.obrigatorio);
  const effectiveDisabled = disabled || Boolean(campo.somenteLeitura);
  const ctx = context || resolveFormContext('REAL');

  const renderFieldFeedback = () => (
    <>
      {campo.ajuda && <p className="text-[11px] text-slate-500 mt-1">{campo.ajuda}</p>}
      {validationErrors.map((err, i) => (
        <p key={i} className="text-[11px] font-semibold text-rose-700 flex items-center gap-1 mt-1">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{err}</span>
        </p>
      ))}
      {fieldAlerts.map((al) => (
        <div
          key={al.id}
          className={`mt-1.5 p-2.5 rounded-lg border text-[11px] flex items-start gap-2 ${
            al.severity === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : al.severity === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          {al.severity === 'error' ? (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          ) : al.severity === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 flex-1 min-w-0">
            <p className="font-semibold leading-snug">{al.message}</p>
            {al.linkLabel && (
              <button
                type="button"
                onClick={() => onActionLinkClick?.(al.linkUrl || '#regularizacao')}
                className="inline-flex items-center gap-1 text-[11px] font-bold underline hover:opacity-80 cursor-pointer"
              >
                <span>{al.linkLabel}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      ))}
    </>
  );

  // Separador de Seção
  if (campo.tipo === 'section_divider') {
    return (
      <div className="pt-2 pb-1 border-b border-slate-200">
        <h4 className="text-xs font-bold text-slate-900 tracking-tight">{campo.label || 'Seção'}</h4>
        {campo.ajuda && <p className="text-[11px] text-slate-500 mt-0.5">{campo.ajuda}</p>}
      </div>
    );
  }

  // Bloco de Aviso / Alerta
  if (campo.tipo === 'alert_banner') {
    const variant = campo.alertConfig?.variant || 'info';
    const boxStyle =
      variant === 'error'
        ? 'bg-rose-50 border-rose-200 text-rose-900'
        : variant === 'warning'
        ? 'bg-amber-50 border-amber-200 text-amber-900'
        : 'bg-sky-50 border-sky-200 text-slate-800';
    return (
      <div className={`p-3.5 rounded-xl border ${boxStyle} space-y-1`}>
        <div className="flex items-center gap-2 font-bold text-xs">
          {variant === 'error' ? (
            <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
          ) : variant === 'warning' ? (
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-sky-700 shrink-0" />
          )}
          <span>{campo.alertConfig?.title || campo.label}</span>
        </div>
        <p className="text-xs leading-relaxed opacity-90">
          {campo.alertConfig?.body || campo.ajuda || 'Informação regulatória institucional.'}
        </p>
      </div>
    );
  }

  // Assinatura / Termo de Ciência
  if (campo.tipo === 'signature_terms') {
    const checked = Boolean(value);
    return (
      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
          <FileSignature className="w-4 h-4 text-teal-700 shrink-0" />
          <span>
            {campo.label || 'Termo de Ciência e Responsabilidade'}{' '}
            {effectiveRequired && <span className="text-rose-600">*</span>}
          </span>
        </div>
        <p className="text-[11px] text-slate-600 leading-relaxed bg-white p-3 rounded-lg border border-slate-200">
          {campo.termsText ||
            'Declaro serem verdadeiras as informações prestadas neste documento eletrônico, sob as penas da lei.'}
        </p>
        <label className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            disabled={effectiveDisabled}
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            required={effectiveRequired}
            className="w-4 h-4 rounded text-teal-700 focus:ring-teal-600 mt-0.5 shrink-0"
          />
          <span>Li, compreendi e concordo integralmente com o termo acima.</span>
        </label>
        {renderFieldFeedback()}
      </div>
    );
  }

  // Metadados Automáticos Somente Leitura
  if (campo.tipo === 'metadata_readonly') {
    const strVal = value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '';
    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-slate-400 shrink-0" />
          <span>{campo.label}</span>
        </label>
        <div className="w-full px-3 py-2 bg-slate-100/80 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 min-h-[36px] flex items-center">
          {strVal ? (
            <span className="break-words">{strVal}</span>
          ) : (
            <span className="text-slate-400 font-normal italic">
              Preenchido automaticamente após consulta/seleção...
            </span>
          )}
        </div>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 1. 'empresa_vinculada' (Empresas vinculadas ao CNPJ da PJ autenticada)
  if (campo.tipo === 'empresa_vinculada') {
    const linkedEmpresas = resolveEmpresasForPJLogin(ctx);
    const hasMatches = linkedEmpresas.length > 0;

    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs flex items-center gap-1.5">
          <Building2 className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span>{campo.label || 'Empresas vinculadas ao peticionamento'}</span>{' '}
          {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <select
          disabled={effectiveDisabled}
          value={hasMatches ? value || '' : ''}
          onChange={(e) => onChange(e.target.value)}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs font-semibold uppercase focus:bg-white focus:ring-2 focus:ring-teal-500/20 focus:border-teal-700 ${
            hasMatches
              ? 'bg-slate-50 border-slate-300 text-slate-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          {hasMatches ? (
            <>
              <option value="">Selecione a empresa vinculada...</option>
              {linkedEmpresas.map((emp) => (
                <option key={emp.id} value={emp.value}>
                  {emp.label}
                </option>
              ))}
            </>
          ) : (
            <option value="">CNPJ NÃO CADASTRADO OU USUÁRIO SEM LOGIN</option>
          )}
        </select>
        {!hasMatches ? (
          <p className="text-[11px] font-bold text-amber-700 uppercase mt-1">
            CNPJ NÃO CADASTRADO OU USUÁRIO SEM LOGIN
          </p>
        ) : (
          <p className="text-[11px] text-slate-500 mt-1">
            {linkedEmpresas.length} estabelecimento(s) localizado(s) para o login PJ atual.
          </p>
        )}
        {renderFieldFeedback()}
      </div>
    );
  }

  // 2. 'profissional_vinculado' (Cascata opcional por Campo Pai + Profissionais vinculados ao estabelecimento PJ)
  if (campo.tipo === 'profissional_vinculado') {
    const dependsOnId = campo.dataBinding?.dependsOnFieldId;
    const parentVal = dependsOnId ? allValues[dependsOnId] : undefined;
    const isPJLoggedIn = Boolean(
      ctx.authUser && (ctx.authUser.tipo === 'EMPRESA' || ctx.authUser.role === 'PORTAL_EMPRESA')
    );
    const waitingParent = Boolean(isPJLoggedIn && dependsOnId && !parentVal);
    const linkedProfs = resolveProfissionaisForPJ(ctx, dependsOnId ? parentVal : undefined);
    const hasMatches = linkedProfs.length > 0;

    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-slate-800 shrink-0" />
          <span>{campo.label || 'Profissionais vinculados ao peticionamento'}</span>{' '}
          {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <select
          disabled={effectiveDisabled || waitingParent}
          value={hasMatches ? value || '' : ''}
          onChange={(e) => onChange(e.target.value)}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs font-semibold uppercase focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-700 ${
            hasMatches
              ? 'bg-slate-50 border-slate-300 text-slate-900'
              : waitingParent
              ? 'bg-slate-100 border-slate-300 text-slate-500'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          {waitingParent ? (
            <option value="">SELECIONE PRIMEIRO A EMPRESA / CNPJ VINCULADO...</option>
          ) : hasMatches ? (
            <>
              <option value="">Selecione o profissional vinculado...</option>
              {linkedProfs.map((prof) => (
                <option key={prof.id} value={prof.value}>
                  {prof.label}
                </option>
              ))}
            </>
          ) : (
            <option value="">SEM PROFISSIONAIS VINCULADO OU USUÁRIO SEM LOGIN</option>
          )}
        </select>
        {!hasMatches && !waitingParent ? (
          <p className="text-[11px] font-bold text-amber-700 uppercase mt-1">
            SEM PROFISSIONAIS VINCULADO OU USUÁRIO SEM LOGIN
          </p>
        ) : waitingParent ? (
          <p className="text-[11px] text-slate-500 mt-1">
            Campo em cascata: selecione o CNPJ acima para carregar apenas os farmacêuticos vinculados à filial.
          </p>
        ) : (
          <p className="text-[11px] text-slate-500 mt-1">
            {linkedProfs.length} profissional(is) vinculado(s) ao estabelecimento selecionado.
          </p>
        )}
        {renderFieldFeedback()}
      </div>
    );
  }

  // 3. 'empresas_profissional_vinculado' (Empresas vinculadas ao Profissional autenticado - Nome e CNPJ)
  if (campo.tipo === 'empresas_profissional_vinculado') {
    const linkedEmpresasPF = resolveEmpresasForPFLogin(ctx);
    const hasMatches = linkedEmpresasPF.length > 0;

    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs flex items-center gap-1.5">
          <Briefcase className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
          <span>{campo.label || 'Empresas vinculadas ao Profissional'}</span>{' '}
          {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <select
          disabled={effectiveDisabled}
          value={hasMatches ? value || '' : ''}
          onChange={(e) => onChange(e.target.value)}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs font-semibold uppercase focus:bg-white focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-700 ${
            hasMatches
              ? 'bg-slate-50 border-slate-300 text-slate-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          {hasMatches ? (
            <>
              <option value="">Selecione a empresa vinculada...</option>
              {linkedEmpresasPF.map((emp) => (
                <option key={emp.id} value={`${emp.razaoSocial} — CNPJ: ${emp.cnpj}`}>
                  {emp.razaoSocial} — CNPJ: {emp.cnpj}
                </option>
              ))}
            </>
          ) : (
            <option value="">PROFISSIONAL SEM VÍNCULO OU USUÁRIO SEM LOGIN</option>
          )}
        </select>
        {!hasMatches ? (
          <p className="text-[11px] font-bold text-amber-700 uppercase mt-1">
            PROFISSIONAL SEM VÍNCULO OU USUÁRIO SEM LOGIN
          </p>
        ) : (
          <p className="text-[11px] text-slate-500 mt-1">
            Empresas às quais o profissional autenticado possui vínculo ativo.
          </p>
        )}
        {renderFieldFeedback()}
      </div>
    );
  }

  // 4. 'lookup_db' (Bloco configurável de Consulta ao Banco)
  if (campo.tipo === 'lookup_db') {
    const source = campo.dataBinding?.dataSource || 'cadastros_basicos';
    let options: { value: string; label: string }[] = [];
    let emptyMsg = 'NENHUM REGISTRO ENCONTRADO NA CONSULTA';

    if (source === 'pj_empresas_login') {
      options = resolveEmpresasForPJLogin(ctx).map((e) => ({ value: e.value, label: e.label }));
      emptyMsg = 'CNPJ NÃO CADASTRADO OU USUÁRIO SEM LOGIN';
    } else if (source === 'pj_profissionais_por_cnpj') {
      const parentVal = campo.dataBinding?.dependsOnFieldId
        ? allValues[campo.dataBinding.dependsOnFieldId]
        : undefined;
      options = resolveProfissionaisForPJ(ctx, parentVal).map((p) => ({ value: p.value, label: p.label }));
      emptyMsg = 'SEM PROFISSIONAIS VINCULADO OU USUÁRIO SEM LOGIN';
    } else if (source === 'pf_empresas_vinculadas') {
      options = resolveEmpresasForPFLogin(ctx).map((e) => ({
        value: `${e.razaoSocial} — CNPJ: ${e.cnpj}`,
        label: e.label,
      }));
      emptyMsg = 'PROFISSIONAL SEM VÍNCULO OU USUÁRIO SEM LOGIN';
    } else {
      const cat = campo.dataBinding?.cadastroCategoria || 'ASSUNTO_REQUERIMENTO_PF';
      options = storageService
        .getCadastrosBasicos()
        .filter((c) => c.categoria === cat && c.ativo)
        .map((c) => ({ value: c.nome, label: c.nome }));
    }

    const hasMatches = options.length > 0;
    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs flex items-center gap-1.5">
          <Database className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          <span>{campo.label}</span> {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <select
          disabled={effectiveDisabled}
          value={hasMatches ? value || '' : ''}
          onChange={(e) => onChange(e.target.value)}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs font-semibold ${
            hasMatches
              ? 'bg-slate-50 border-slate-300 text-slate-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          {hasMatches ? (
            <>
              <option value="">Selecione...</option>
              {options.map((opt, idx) => (
                <option key={idx} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </>
          ) : (
            <option value="">{emptyMsg}</option>
          )}
        </select>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 5. 'file_upload' (Upload de Documentos PDF/Imagem por bloco)
  if (campo.tipo === 'file_upload') {
    const files: StoredAttachment[] = Array.isArray(value) ? value : [];
    const maxMb = campo.validations?.maxSizeMb || 10;
    const acceptStr = (campo.validations?.allowedMimeTypes || ['.pdf', '.jpg', '.jpeg', '.png']).join(',');

    return (
      <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/80 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span>{campo.label}</span> {effectiveRequired && <span className="text-rose-600">*</span>}
          </label>
          <span className="text-[11px] font-mono text-slate-500">
            {acceptStr} · Máx {maxMb}MB
          </span>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer transition-colors">
          {isUploadingFile ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
          <span>{isUploadingFile ? 'Carregando...' : 'Selecionar Documento(s)'}</span>
          <input
            type="file"
            multiple
            disabled={effectiveDisabled || isUploadingFile}
            accept={acceptStr}
            className="hidden"
            onChange={async (e) => {
              const list = e.target.files ? Array.from(e.target.files) : [];
              e.target.value = '';
              if (list.length === 0) return;
              setIsUploadingFile(true);
              try {
                const next = [...files];
                for (const file of list) {
                  if (file.size / (1024 * 1024) > maxMb) {
                    toastService.warning('Arquivo Muito Grande', `"${file.name}" excede ${maxMb}MB.`);
                    continue;
                  }
                  const stored = await uploadOriginalFile(file, 'formularios');
                  next.push(stored);
                  onAttachmentAdded?.(stored);
                }
                onChange(next);
              } finally {
                setIsUploadingFile(false);
              }
            }}
          />
        </label>

        {files.length > 0 && (
          <div className="space-y-1.5">
            {files.map((arq, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-blue-700 shrink-0" />
                  <span className="font-medium text-slate-800 truncate">{arq.nome}</span>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">
                    ({formatAttachmentSize(arq)})
                  </span>
                </div>
                {!effectiveDisabled && (
                  <button
                    type="button"
                    onClick={() => onChange(files.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        {renderFieldFeedback()}
      </div>
    );
  }

  // 6. 'multiselect' (Seleção Múltipla)
  if (campo.tipo === 'multiselect') {
    const selectedArr: string[] = Array.isArray(value) ? value : [];
    const opcoes = campo.opcoes && campo.opcoes.length > 0 ? campo.opcoes : ['Opção 1', 'Opção 2'];

    return (
      <div className="space-y-1.5">
        <label className="block text-slate-700 font-bold text-xs">
          {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {opcoes.map((opt, idx) => {
            const isChecked = selectedArr.includes(opt);
            return (
              <label
                key={idx}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  isChecked
                    ? 'bg-teal-50 border-teal-400 text-slate-900'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={effectiveDisabled}
                  checked={isChecked}
                  onChange={(e) => {
                    if (e.target.checked) onChange([...selectedArr, opt]);
                    else onChange(selectedArr.filter((v) => v !== opt));
                  }}
                  className="rounded text-teal-700 focus:ring-teal-600 shrink-0"
                />
                <span className="truncate">{opt}</span>
              </label>
            );
          })}
        </div>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 7. 'cpf'
  if (campo.tipo === 'cpf') {
    const rawVal = typeof value === 'string' ? value : '';
    const formatted = maskCPF(rawVal);
    const cleanDigits = rawVal.replace(/\D/g, '');
    const isValid = cleanDigits.length === 11 ? validateCPF(cleanDigits) : null;

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-slate-700 font-bold text-xs">
            {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
          </label>
          {isValid !== null && (
            <span
              className={`text-[11px] font-semibold flex items-center gap-1 ${
                isValid ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {isValid ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
              <span>{isValid ? 'CPF Válido' : 'CPF Inválido'}</span>
            </span>
          )}
        </div>
        <input
          type="text"
          disabled={effectiveDisabled}
          maxLength={14}
          value={formatted}
          onChange={(e) => onChange(maskCPF(e.target.value))}
          placeholder={campo.placeholder || '000.000.000-00'}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl font-mono tabular-nums text-xs ${
            isValid === false
              ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold'
              : effectiveDisabled
              ? 'bg-slate-100 border-slate-200 text-slate-700'
              : 'bg-slate-50 border-slate-300 text-slate-900 font-semibold'
          }`}
        />
        {renderFieldFeedback()}
      </div>
    );
  }

  // 8. 'cnpj'
  if (campo.tipo === 'cnpj') {
    const rawVal = typeof value === 'string' ? value : '';
    const formatted = maskCNPJ(rawVal);
    const cleanDigits = rawVal.replace(/\D/g, '');
    const shouldValidateCnpj = campo.validations?.validarCnpj !== false;
    const isValid = shouldValidateCnpj && cleanDigits.length === 14 ? validateCNPJ(cleanDigits) : null;

    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <label className="block text-slate-700 font-bold text-xs">
            {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
          </label>
          {isValid !== null && (
            <span
              className={`text-[11px] font-semibold flex items-center gap-1 ${
                isValid ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {isValid ? <Check className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
              <span>{isValid ? 'CNPJ Válido' : 'CNPJ Inválido'}</span>
            </span>
          )}
        </div>
        <input
          type="text"
          disabled={effectiveDisabled}
          maxLength={18}
          value={formatted}
          onChange={(e) => onChange(maskCNPJ(e.target.value))}
          placeholder={campo.placeholder || '00.000.000/0000-00'}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl font-mono tabular-nums text-xs ${
            isValid === false
              ? 'bg-rose-50 border-rose-300 text-rose-900 font-bold'
              : effectiveDisabled
              ? 'bg-slate-100 border-slate-200 text-slate-700'
              : 'bg-slate-50 border-slate-300 text-slate-900 font-semibold'
          }`}
        />
        {renderFieldFeedback()}
      </div>
    );
  }

  // 9. 'endereco_cep'
  if (campo.tipo === 'endereco_cep') {
    const addr =
      typeof value === 'object' && value !== null
        ? value
        : { cep: '', logradouro: '', numero: '', complemento: '', bairro: '', cidade: '', uf: '' };

    const handleCepChange = async (cepValue: string) => {
      const maskedCep = maskCEP(cepValue);
      const updated = { ...addr, cep: maskedCep };
      onChange(updated);

      const cleanCep = maskedCep.replace(/\D/g, '');
      if (cleanCep.length === 8) {
        setIsSearchingCep(true);
        try {
          const res = await fetchAddressByCEP(cleanCep);
          if (res) {
            onChange({
              ...updated,
              logradouro: (res.logradouro || '').toUpperCase(),
              bairro: (res.bairro || '').toUpperCase(),
              cidade: (res.localidade || (res as any).cidade || '').toUpperCase(),
              uf: (res.uf || '').toUpperCase(),
            });
            toastService.success('CEP Encontrado', `${res.logradouro}, ${res.localidade} - ${res.uf}`);
          }
        } catch {
          toastService.warning('CEP Não Localizado', 'Preencha os campos do endereço manualmente.');
        } finally {
          setIsSearchingCep(false);
        }
      }
    };

    return (
      <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            <span>{campo.label || 'Endereço Completo com CEP'}</span>{' '}
            {effectiveRequired && <span className="text-rose-600">*</span>}
          </span>
          {isSearchingCep && (
            <span className="text-[11px] text-blue-700 flex items-center gap-1 font-semibold">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Buscando ViaCEP...</span>
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">CEP</label>
            <input
              type="text"
              disabled={effectiveDisabled}
              maxLength={9}
              value={addr.cep || ''}
              onChange={(e) => handleCepChange(e.target.value)}
              placeholder="00000-000"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-slate-900"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Logradouro</label>
            <input
              type="text"
              disabled={effectiveDisabled}
              value={addr.logradouro || ''}
              onChange={(e) => onChange({ ...addr, logradouro: e.target.value.toUpperCase() })}
              placeholder="Av. Djalma Batista"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 uppercase"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Número</label>
            <input
              type="text"
              disabled={effectiveDisabled}
              value={addr.numero || ''}
              onChange={(e) => onChange({ ...addr, numero: e.target.value })}
              placeholder="1230"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Complemento</label>
            <input
              type="text"
              disabled={effectiveDisabled}
              value={addr.complemento || ''}
              onChange={(e) => onChange({ ...addr, complemento: e.target.value.toUpperCase() })}
              placeholder="Sala 402"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 uppercase"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Bairro</label>
            <input
              type="text"
              disabled={effectiveDisabled}
              value={addr.bairro || ''}
              onChange={(e) => onChange({ ...addr, bairro: e.target.value.toUpperCase() })}
              placeholder="Chapada"
              className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 uppercase"
            />
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Cidade</label>
              <input
                type="text"
                disabled={effectiveDisabled}
                value={addr.cidade || ''}
                onChange={(e) => onChange({ ...addr, cidade: e.target.value.toUpperCase() })}
                placeholder="Manaus"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 uppercase"
              />
            </div>
            <div className="w-16">
              <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">UF</label>
              <input
                type="text"
                disabled={effectiveDisabled}
                maxLength={2}
                value={addr.uf || ''}
                onChange={(e) => onChange({ ...addr, uf: e.target.value.toUpperCase() })}
                placeholder="AM"
                className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-slate-900 font-mono text-center uppercase"
              />
            </div>
          </div>
        </div>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 10. 'radio'
  if (campo.tipo === 'radio') {
    const opcoes = campo.opcoes && campo.opcoes.length > 0 ? campo.opcoes : ['Opção 1', 'Opção 2'];
    return (
      <div className="space-y-1.5">
        <label className="block text-slate-700 font-bold text-xs">
          {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <div className="flex flex-wrap gap-2 pt-0.5">
          {opcoes.map((opt, idx) => (
            <label
              key={idx}
              className={`flex items-center space-x-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                String(value) === opt
                  ? 'bg-blue-50 border-blue-500 text-blue-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <input
                type="radio"
                name={campo.id}
                disabled={effectiveDisabled}
                checked={String(value) === opt}
                onChange={() => onChange(opt)}
                required={effectiveRequired}
                className="text-blue-700 focus:ring-blue-600"
              />
              <span>{opt}</span>
            </label>
          ))}
        </div>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 11. 'checkbox'
  if (campo.tipo === 'checkbox') {
    return (
      <div className="pt-1 space-y-1">
        <label className="flex items-center space-x-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 cursor-pointer transition-colors text-xs font-semibold text-slate-800">
          <input
            type="checkbox"
            disabled={effectiveDisabled}
            checked={Boolean(value)}
            onChange={(e) => onChange(e.target.checked)}
            required={effectiveRequired}
            className="w-4 h-4 rounded text-blue-700 focus:ring-blue-600 shrink-0"
          />
          <span>
            {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
          </span>
        </label>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 12. 'select'
  if (campo.tipo === 'select') {
    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs">
          {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <select
          disabled={effectiveDisabled}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs font-medium ${
            effectiveDisabled
              ? 'bg-slate-100 border-slate-200 text-slate-600'
              : 'bg-slate-50 border-slate-300 text-slate-900'
          }`}
        >
          <option value="">Selecione uma opção...</option>
          {campo.opcoes?.map((opt, idx) => (
            <option key={idx} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        {renderFieldFeedback()}
      </div>
    );
  }

  // 13. 'textarea'
  if (campo.tipo === 'textarea') {
    return (
      <div className="space-y-1">
        <label className="block text-slate-700 font-bold text-xs">
          {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        <textarea
          rows={3}
          disabled={effectiveDisabled}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={campo.placeholder}
          required={effectiveRequired}
          className={`w-full px-3 py-2 border rounded-xl text-xs ${
            effectiveDisabled
              ? 'bg-slate-100 border-slate-200 text-slate-600'
              : 'bg-slate-50 border-slate-300 text-slate-900'
          }`}
        />
        {renderFieldFeedback()}
      </div>
    );
  }

  // 14. Padrão: text, number, email, date
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-slate-700 font-bold text-xs">
          {campo.label} {effectiveRequired && <span className="text-rose-600">*</span>}
        </label>
        {campo.dataBinding?.sessionVar && campo.dataBinding.sessionVar !== 'none' && (
          <span className="text-[10px] font-mono text-teal-700">
            Sessão: {campo.dataBinding.sessionVar}
          </span>
        )}
      </div>
      <input
        type={
          campo.tipo === 'email'
            ? 'email'
            : campo.tipo === 'number'
            ? 'number'
            : campo.tipo === 'date'
            ? 'date'
            : 'text'
        }
        disabled={effectiveDisabled}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={campo.placeholder}
        required={effectiveRequired}
        min={campo.tipo === 'number' ? campo.validations?.min : undefined}
        max={campo.tipo === 'number' ? campo.validations?.max : undefined}
        className={`w-full px-3 py-2 border rounded-xl text-xs ${
          validationErrors.length > 0
            ? 'bg-rose-50 border-rose-300 text-rose-900 font-medium'
            : effectiveDisabled
            ? 'bg-slate-100 border-slate-200 text-slate-700 font-medium'
            : 'bg-slate-50 border-slate-300 text-slate-900'
        }`}
      />
      {renderFieldFeedback()}
    </div>
  );
};

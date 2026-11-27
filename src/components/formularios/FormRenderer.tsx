import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Globe,
  Info,
  Send,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { FormFieldConfig, FormularioDinamico } from '../../types';
import { DynamicFieldRenderer } from './DynamicFieldRenderer';
import {
  detectPafDefenseMapping,
  evaluateFormState,
  FormSimulationMode,
  getSelectedLookupMetadata,
  normalizeFormSchema,
  PafValidationResult,
  resolveFormContext,
  resolveProfissionaisForPJ,
  resolveSessionVariableValue,
} from '../../utils/formEngine';
import { StoredAttachment } from '../../services/fileStorageService';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';

interface FormRendererProps {
  formulario: FormularioDinamico;
  values: Record<string, any>;
  onChange: (nextValues: Record<string, any>) => void;
  simulationMode?: FormSimulationMode;
  allowModeSwitch?: boolean;
  onSimulationModeChange?: (mode: FormSimulationMode) => void;
  onSubmit?: (payload: {
    values: Record<string, any>;
    resolvedSector: string;
    attachmentsFromBlocks: StoredAttachment[];
    pafValidation?: PafValidationResult;
  }) => Promise<void> | void;
  submitLabel?: string;
  isSubmitting?: boolean;
  hideSubmitButton?: boolean;
  compactMobilePreview?: boolean;
}

const FULL_WIDTH_TYPES = new Set([
  'textarea',
  'endereco_cep',
  'empresa_vinculada',
  'profissional_vinculado',
  'empresas_profissional_vinculado',
  'file_upload',
  'alert_banner',
  'section_divider',
  'signature_terms',
]);

export const FormRenderer: React.FC<FormRendererProps> = ({
  formulario,
  values,
  onChange,
  simulationMode = 'REAL',
  allowModeSwitch = false,
  onSimulationModeChange,
  onSubmit,
  submitLabel = 'Protocolar Solicitação',
  isSubmitting = false,
  hideSubmitButton = false,
  compactMobilePreview = false,
}) => {
  const [localMode, setLocalMode] = useState<FormSimulationMode>(simulationMode);
  const activeMode = onSimulationModeChange ? simulationMode : localMode;

  const setMode = (m: FormSimulationMode) => {
    if (onSimulationModeChange) onSimulationModeChange(m);
    else setLocalMode(m);
  };

  const [storageTick, setStorageTick] = useState(0);

  useEffect(() => {
    const unsub = storageService.subscribe(() => {
      setStorageTick((t) => t + 1);
    });
    return () => unsub();
  }, []);

  const schema = useMemo(() => normalizeFormSchema(formulario), [formulario]);

  useEffect(() => {
    const mapping = detectPafDefenseMapping(schema);
    if (mapping.enabled) {
      void storageService.refreshPafsAndTermosFromSupabase();
    }
  }, [formulario.id, schema]);

  const context = useMemo(() => resolveFormContext(activeMode), [activeMode, storageTick]);

  // Preenche variáveis de sessão iniciais ({{user.nome}}, {{user.email}}, etc.) apenas quando o formulário ou modo muda
  const lastSeedKeyRef = useRef<string>('');
  useEffect(() => {
    const seedKey = `${formulario.id}::${activeMode}::${schema.fields.length}`;
    if (lastSeedKeyRef.current === seedKey) return;
    lastSeedKeyRef.current = seedKey;

    const next = { ...values };
    let changed = false;

    schema.fields.forEach((f) => {
      const sv = f.dataBinding?.sessionVar;
      if (sv && sv !== 'none') {
        const resolved = resolveSessionVariableValue(sv, context);
        if (resolved && next[f.id] !== resolved) {
          next[f.id] = resolved;
          changed = true;
        }
      }
    });

    if (changed) {
      onChange(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formulario.id, activeMode, schema.fields.length]);

  const evaluated = useMemo(
    () => evaluateFormState(schema, values, context),
    [schema, values, context]
  );

  // Atualiza campos dependentes (cascata + auto-preenchimento de metadados) de forma síncrona ao editar
  const handleFieldChange = (field: FormFieldConfig, newVal: any) => {
    const next: Record<string, any> = { ...values, [field.id]: newVal };

    // 1. Limpar campos filhos em cascata (dependsOnFieldId === field.id) se o valor selecionado não pertencer mais ao novo pai
    schema.fields.forEach((child) => {
      if (child.dataBinding?.dependsOnFieldId === field.id) {
        const validChildren = resolveProfissionaisForPJ(context, newVal);
        const currentChildVal = next[child.id];
        if (currentChildVal && !validChildren.some((o) => o.value === currentChildVal)) {
          next[child.id] = '';
        }
      }
    });

    // 2. Auto-preencher metadados vinculados a este campo (ou após cascata)
    const applyAutoFills = (sourceField: FormFieldConfig, sourceVal: any) => {
      const meta = getSelectedLookupMetadata(sourceField, sourceVal, next, context);
      schema.fields.forEach((target) => {
        if (
          target.dataBinding?.autoFillFromFieldId === sourceField.id &&
          target.dataBinding?.autoFillProperty &&
          target.dataBinding.autoFillProperty !== 'none'
        ) {
          const propKey = target.dataBinding.autoFillProperty;
          next[target.id] = sourceVal ? meta[propKey] ?? '' : '';
        }
      });
    };

    applyAutoFills(field, newVal);

    // Também limpa metadados de campos filhos que foram resetados pela cascata
    schema.fields.forEach((child) => {
      if (child.dataBinding?.dependsOnFieldId === field.id && !next[child.id]) {
        applyAutoFills(child, '');
      }
    });

    onChange(next);
  };

  const hasValidationErrors = Object.keys(evaluated.validationErrors).length > 0;
  const pafBlocked = Boolean(
    evaluated.pafValidation?.active && evaluated.pafValidation.status === 'ERROR'
  );
  const blockSubmit = evaluated.isBlockedByRule || hasValidationErrors || pafBlocked;

  const collectBlockAttachments = (): StoredAttachment[] => {
    const collected: StoredAttachment[] = [];
    schema.fields.forEach((f) => {
      if (f.tipo === 'file_upload' && Array.isArray(values[f.id])) {
        values[f.id].forEach((a: StoredAttachment) => collected.push(a));
      }
    });
    return collected;
  };

  const handleInternalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evaluated.isBlockedByRule) {
      toastService.error(
        'Solicitação Bloqueada por Regra Regulatória',
        evaluated.blockingReasons[0] || 'Verifique os alertas críticos exibidos no formulário.'
      );
      return;
    }
    if (evaluated.pafValidation?.active && evaluated.pafValidation.status !== 'VALID') {
      toastService.error(
        'Validação do Auto de Infração Obrigatória',
        evaluated.pafValidation.message ||
          'Informe corretamente o CNPJ, o Número do Auto/Termo de Infração e a Data da Infração para vincular ao PAF.'
      );
      return;
    }
    if (hasValidationErrors) {
      toastService.warning('Campos com Erros', 'Corrija as inconsistências destacadas antes de enviar.');
      return;
    }

    // Validar campos obrigatórios visíveis
    for (const f of schema.fields) {
      if (!evaluated.visibleMap[f.id]) continue;
      if (
        f.tipo === 'section_divider' ||
        f.tipo === 'alert_banner' ||
        f.tipo === 'metadata_readonly'
      ) {
        continue;
      }
      if (evaluated.requiredMap[f.id]) {
        const v = values[f.id];
        const empty =
          v === undefined ||
          v === null ||
          v === '' ||
          v === false ||
          (Array.isArray(v) && v.length === 0);
        if (empty) {
          toastService.warning('Campo Obrigatório', `Preencha o campo "${f.label}".`);
          return;
        }
      }
    }

    await onSubmit?.({
      values,
      resolvedSector: evaluated.resolvedDestinationSector,
      attachmentsFromBlocks: collectBlockAttachments(),
      pafValidation: evaluated.pafValidation,
    });
  };

  // Agrupamento limpo por seções preservando a ordem dos blocos
  const groupedSections = useMemo(() => {
    const sectionsMap = new Map<string, { id: string; title: string; description?: string }>();
    (schema.sections || []).forEach((s) => sectionsMap.set(s.id, s));

    const buckets: {
      section: { id: string; title: string; description?: string };
      fields: FormFieldConfig[];
    }[] = [];

    const bySecId = new Map<string, FormFieldConfig[]>();
    schema.fields.forEach((f) => {
      const sid = f.sectionId && sectionsMap.has(f.sectionId) ? f.sectionId : schema.sections[0]?.id || 'default';
      if (!bySecId.has(sid)) bySecId.set(sid, []);
      bySecId.get(sid)!.push(f);
    });

    bySecId.forEach((fields, sid) => {
      const visibleFields = fields.filter((f) => evaluated.visibleMap[f.id]);
      if (visibleFields.length === 0) return;
      const secObj = sectionsMap.get(sid) || {
        id: sid,
        title: 'Dados da Solicitação',
      };
      buckets.push({ section: secObj, fields: visibleFields });
    });

    return buckets;
  }, [schema.sections, schema.fields, evaluated.visibleMap]);

  return (
    <div className="space-y-4">
      {/* Barra de Teste / Simulação Multi-CNPJ (apenas no Simulador/Builder) */}
      {allowModeSwitch && (
        <div className="p-3 bg-slate-900 text-white rounded-xl border border-slate-800 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-semibold text-slate-200">
              Ambiente de Teste do Renderizador (Contexto do Usuário)
            </div>
            <span className="text-[11px] font-mono text-teal-300">
              {activeMode === 'MOCK_PJ_MULTI'
                ? 'Simulação: Login PJ com 2 CNPJs (Matriz Regular + Filial Irregular)'
                : activeMode === 'MOCK_PF'
                ? 'Simulação: Login PF (Farmacêutico Dr. Carlos)'
                : activeMode === 'MOCK_PUBLICO'
                ? 'Simulação: Visitante Site Público (Sem Login)'
                : `Sessão Atual (${context.authUser ? context.authUser.tipo : 'Sem Login'})`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMode('MOCK_PJ_MULTI')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeMode === 'MOCK_PJ_MULTI'
                  ? 'bg-teal-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Mock PJ (2 CNPJs + Cascata RT)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('MOCK_PF')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeMode === 'MOCK_PF'
                  ? 'bg-cyan-700 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Mock PF (Profissional)</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('MOCK_PUBLICO')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeMode === 'MOCK_PUBLICO'
                  ? 'bg-amber-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Site Sem Login</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('REAL')}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                activeMode === 'REAL'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              Banco Real (Sessão Ativa)
            </button>
          </div>
        </div>
      )}

      {/* Alertas Globais do Motor de Regras */}
      {evaluated.globalAlerts.length > 0 && (
        <div className="space-y-2">
          {evaluated.globalAlerts.map((al) => (
            <div
              key={al.id}
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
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
              <div className="space-y-1 flex-1">
                <p className="font-semibold">{al.message}</p>
                {al.linkLabel && (
                  <button
                    type="button"
                    onClick={() =>
                      toastService.info('Portal Financeiro / CRT', 'Redirecionamento disponível no Portal do Inscrito.')
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-bold underline cursor-pointer"
                  >
                    <span>{al.linkLabel}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleInternalSubmit} className="space-y-5">
        {groupedSections.map(({ section, fields }) => (
          <div key={section.id} className="space-y-3">
            {(groupedSections.length > 1 || schema.sections.length > 1) && (
              <div className="border-b border-slate-200 pb-2">
                <h3 className="text-xs font-bold text-slate-900">{section.title}</h3>
                {section.description && (
                  <p className="text-[11px] text-slate-500 mt-0.5">{section.description}</p>
                )}
              </div>
            )}

            <div className={`grid gap-3.5 ${compactMobilePreview ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {fields.map((campo) => {
                const isFull =
                  compactMobilePreview ||
                  FULL_WIDTH_TYPES.has(campo.tipo) ||
                  campo.larguraCol === '12' ||
                  campo.larguraCol === 12;
                return (
                  <div key={campo.id} className={isFull ? 'sm:col-span-2' : 'sm:col-span-1'}>
                    <DynamicFieldRenderer
                      campo={campo}
                      value={values[campo.id]}
                      onChange={(val) => handleFieldChange(campo, val)}
                      disabled={evaluated.disabledMap[campo.id]}
                      requiredOverride={evaluated.requiredMap[campo.id]}
                      allValues={values}
                      context={context}
                      validationErrors={evaluated.validationErrors[campo.id] || []}
                      fieldAlerts={evaluated.fieldAlerts[campo.id] || []}
                      onActionLinkClick={() =>
                        toastService.info(
                          'Regularização Cadastral / Financeira',
                          'Acesse a aba "Anuidade & Financeiro" ou "Certidão CRT" no Portal para regularizar.'
                        )
                      }
                    />
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {/* Validação Cruzada de Defesa Administrativa / PAF */}
        {evaluated.pafValidation?.active && (
          <div
            className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
              evaluated.pafValidation.status === 'VALID'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : evaluated.pafValidation.status === 'ERROR'
                ? 'bg-rose-50 border-rose-300 text-rose-950'
                : 'bg-sky-50 border-sky-200 text-sky-950'
            }`}
          >
            {evaluated.pafValidation.status === 'VALID' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : evaluated.pafValidation.status === 'ERROR' ? (
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 flex-1 min-w-0">
              <div className="font-bold">
                {evaluated.pafValidation.status === 'VALID'
                  ? 'Auto de Infração Conferido e Vinculado ao PAF'
                  : evaluated.pafValidation.status === 'ERROR'
                  ? 'Divergência na Conferência do Auto de Infração'
                  : schema.fields.some(
                      (f) =>
                        (f.tipo === 'cnpj' || f.dataBinding?.pafRole === 'cnpj') &&
                        f.validations?.validarCnpj === false
                    )
                  ? 'Conferência Automática PAF Ativa (Nº Auto/Termo + Data)'
                  : 'Conferência Automática PAF Ativa (CNPJ + Nº Auto/Termo + Data)'}
              </div>
              <p className="text-[11px] leading-relaxed">{evaluated.pafValidation.message}</p>
              {evaluated.pafValidation.status === 'VALID' && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px] font-semibold">
                  {evaluated.pafValidation.numeroProcessoFisc && (
                    <span>PAF: {evaluated.pafValidation.numeroProcessoFisc}</span>
                  )}
                  {evaluated.pafValidation.numeroTermo && (
                    <span>Termo: {evaluated.pafValidation.numeroTermo}</span>
                  )}
                  {evaluated.pafValidation.classificacaoPrevista && (
                    <span
                      className={
                        evaluated.pafValidation.classificacaoPrevista === 'TEMPESTIVA'
                          ? 'text-emerald-800'
                          : 'text-amber-800'
                      }
                    >
                      Enquadramento: Defesa {evaluated.pafValidation.classificacaoPrevista}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Indicador de Roteamento Dinâmico + Resumo de Bloqueio */}
        {(evaluated.matchedSectorRules.length > 0 || evaluated.isBlockedByRule) && (
          <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-slate-700 font-medium">
                <GitBranch className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                <span>Setor de Destino do Protocolo:</span>
              </span>
              <span className="font-bold text-slate-900">{evaluated.resolvedDestinationSector}</span>
            </div>
            {evaluated.isBlockedByRule && (
              <p className="text-[11px] font-semibold text-rose-700">
                Envio bloqueado pelas regras regulatórias ativas. Resolva os alertas acima para habilitar o protocolo.
              </p>
            )}
          </div>
        )}

        {!hideSubmitButton && (
          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={isSubmitting || blockSubmit}
              className={`flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                blockSubmit
                  ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  : 'bg-teal-700 hover:bg-teal-800 text-white shadow-sm'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Protocolando...' : submitLabel}</span>
            </button>
          </div>
        )}
      </form>
    </div>
  );
};

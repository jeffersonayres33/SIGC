import React, { useMemo, useState } from 'react';
import { PenTool, CheckCircle2, RotateCcw, Trash2, Sparkles } from 'lucide-react';
import { CapturaAssinaturaModal } from '../configuracoes/CapturaAssinaturaModal';

interface PafAssinaturaBoxProps {
  label: string;
  signerName: string;
  signerRole: string;
  signerDocument?: string;
  signatureDataUrl?: string;
  signedBy?: string;
  signedAt?: string;
  fallbackSignatureUrl?: string;
  required?: boolean;
  disabled?: boolean;
  onChange: (dataUrl: string | undefined) => void;
}

const getStorageKey = (signerDocument?: string, signerName?: string) => {
  const cleanDoc = (signerDocument || '').replace(/\D/g, '');
  const cleanName = (signerName || '').trim().toLowerCase().replace(/\s+/g, '_').slice(0, 40);
  const id = cleanDoc || cleanName || 'default';
  return `sigcon_paf_last_sig_${id}`;
};

export const PafAssinaturaBox: React.FC<PafAssinaturaBoxProps> = ({
  label,
  signerName,
  signerRole,
  signerDocument,
  signatureDataUrl,
  signedBy,
  signedAt,
  fallbackSignatureUrl,
  required = false,
  disabled = false,
  onChange
}) => {
  const [modalOpen, setModalOpen] = useState(false);

  const storageKey = useMemo(() => getStorageKey(signerDocument, signerName), [signerDocument, signerName]);

  const savedLastSignature = useMemo(() => {
    try {
      return localStorage.getItem(storageKey) || '';
    } catch {
      return '';
    }
  }, [storageKey, signatureDataUrl]);

  const handleSaveSignature = (dataUrl: string) => {
    try {
      localStorage.setItem(storageKey, dataUrl);
    } catch {
      // Ignore quota issues silently; signature is stored in PAF JSON
    }
    onChange(dataUrl);
  };

  const handleUseReusable = () => {
    const src = savedLastSignature || fallbackSignatureUrl;
    if (src) onChange(src);
  };

  const reusableSrc = savedLastSignature || fallbackSignatureUrl || '';

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <PenTool className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
          <span className="text-[11px] font-extrabold text-slate-800 uppercase">
            {label} {required && <span className="text-rose-600">*</span>}
          </span>
        </div>
        {signatureDataUrl ? (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
            <CheckCircle2 className="w-3 h-3" />
            Assinatura Capturada
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
            {required ? 'Captura Obrigatória' : 'Aguardando Assinatura'}
          </span>
        )}
      </div>

      {signatureDataUrl ? (
        <div className="bg-white border border-emerald-200 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 flex items-center justify-center shrink-0">
              <img
                src={signatureDataUrl}
                alt={`Assinatura de ${signerName}`}
                className="max-h-14 max-w-[180px] object-contain"
              />
            </div>
            <div className="text-[11px] text-slate-600 min-w-0">
              <div className="font-bold text-slate-900 truncate">{signedBy || signerName || 'Autoridade Assinante'}</div>
              <div className="text-[10px] text-slate-500">{signerRole}</div>
              {signedAt && <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Assinado em {signedAt}</div>}
            </div>
          </div>

          {!disabled && (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-[11px] font-bold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Refazer
              </button>
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold cursor-pointer"
                title="Remover assinatura"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
          >
            <PenTool className="w-3.5 h-3.5" />
            Capturar Assinatura Digital
          </button>

          {reusableSrc && !disabled && (
            <button
              type="button"
              onClick={handleUseReusable}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              Reutilizar Assinatura Salva
            </button>
          )}
        </div>
      )}

      <CapturaAssinaturaModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveSignature}
        cargo={signerRole}
        nome={signerName || 'Autoridade Assinante'}
        existingSignatureUrl={signatureDataUrl}
      />
    </div>
  );
};

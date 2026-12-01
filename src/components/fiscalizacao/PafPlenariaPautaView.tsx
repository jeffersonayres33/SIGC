import React, { useMemo, useState } from 'react';
import {
  Gavel,
  Plus,
  Calendar,
  Printer,
  CheckCircle2,
  Trash2,
  Eye,
  FileCheck2,
  Users,
  ShieldAlert,
  ArrowRight,
  ScrollText,
  X
} from 'lucide-react';
import { PautaPlenariaPAF, ProcessoAdministrativoFiscal, UserRole } from '../../types';
import { storageService } from '../../services/storageService';
import { toastService } from '../../services/toastService';
import {
  FASES_PAF_META,
  addDaysYmd,
  adicionarPecaPaginada,
  markEtapaConcluida,
  proximoDiaUtilYmd,
  registrarMovimentacaoPAF,
  resolveResponsavelAtualPAF,
  resolveSetorAtualPAF,
  resolveUserPafCompetencias,
  toYmd,
  ymdToBr
} from '../../utils/pafUtils';
import {
  buildHtmlModeloA,
  buildHtmlModeloE,
  printLoteModeloEPauta,
  printModeloAPaf,
  printModeloDPaf,
  printModeloEPaf
} from '../../utils/printPafDocumento';

interface PafPlenariaPautaViewProps {
  allPafs: ProcessoAdministrativoFiscal[];
  onOpenPaf: (paf: ProcessoAdministrativoFiscal) => void;
  currentRole?: UserRole;
}

export const PafPlenariaPautaView: React.FC<PafPlenariaPautaViewProps> = ({ allPafs, onOpenPaf, currentRole }) => {
  const council = storageService.getCouncilConfig();
  const diretoriaDocs = storageService.getDiretoriaAtivaForDocs();
  const currentUser = storageService.getCurrentAuthUser();
  const funcionarios = storageService.getFuncionarios();
  const usuarioNome = currentUser?.nome || 'Secretaria Plenária';
  const userAccess = useMemo(
    () =>
      resolveUserPafCompetencias({
        authUser: currentUser,
        currentRole,
        viewerContext: 'INTERNO',
        funcionarios
      }),
    [currentUser, currentRole, funcionarios]
  );
  const canManagePlenaria =
    userAccess.isFullAdminOverride || userAccess.competencias.includes('SECRETARIA_PLENARIO');

  const pautas = storageService.getPautasPlenariaPaf();
  const [selectedPautaId, setSelectedPautaId] = useState<string>(() => pautas[0]?.id || '');
  const [showNovaModal, setShowNovaModal] = useState(false);

  // Nova Pauta form
  const [numeroReuniao, setNumeroReuniao] = useState('');
  const [tipoReuniao, setTipoReuniao] = useState<'ORDINARIA' | 'EXTRAORDINARIA'>('ORDINARIA');
  const [dataSessao, setDataSessao] = useState(toYmd(new Date()));
  const [horaInicio, setHoraInicio] = useState('14:00');
  const [localSessao, setLocalSessao] = useState(`Plenário da Sede — ${council.sigla}`);
  const [presidenteSessao, setPresidenteSessao] = useState(diretoriaDocs.presidente || council.presidente || '');
  const [secretarioSessao, setSecretarioSessao] = useState(diretoriaDocs.secretarioGeral || council.secretarioGeral || '');
  const [observacoes, setObservacoes] = useState('');

  // Batch deliberation state
  const [selectedBatchPafIds, setSelectedBatchPafIds] = useState<string[]>([]);
  const [batchResultado, setBatchResultado] = useState<'INDEFERIDO' | 'DEFERIDO'>('INDEFERIDO');
  const [batchTipoVotacao, setBatchTipoVotacao] = useState<'UNANIMIDADE' | 'MAIORIA'>('UNANIMIDADE');
  const [batchPlacar, setBatchPlacar] = useState('');
  const [batchSuspensoArt32, setBatchSuspensoArt32] = useState(false);
  const [cienciaReuniaoMap, setCienciaReuniaoMap] = useState<Record<string, string>>({});

  const selectedPauta = useMemo(
    () => pautas.find(p => p.id === selectedPautaId) || pautas[0] || null,
    [pautas, selectedPautaId]
  );

  const pafsNaPauta = useMemo(() => {
    if (!selectedPauta) return [];
    const setIds = new Set(selectedPauta.pafIds || []);
    return allPafs.filter(p => setIds.has(p.id) || p.pautaPlenariaId === selectedPauta.id);
  }, [selectedPauta, allPafs]);

  const pafsAptosDisponiveis = useMemo(() => {
    const naPautaIds = new Set(pafsNaPauta.map(p => p.id));
    return allPafs.filter(
      p =>
        !naPautaIds.has(p.id) &&
        (p.faseAtual === 'AGUARDANDO_PLENARIA' || p.faseAtual === 'AGUARDANDO_AD_REFERENDUM')
    );
  }, [allPafs, pafsNaPauta]);

  const pafsAdReferendumCienciaPendente = useMemo(
    () => allPafs.filter(p => Boolean(p.modeloA?.cienciaPlenarioPendente)),
    [allPafs]
  );

  const handleRegistrarCienciaAdReferendum = (orig: ProcessoAdministrativoFiscal) => {
    const todayYmd = toYmd(new Date());
    const dataSessaoBr = ymdToBr(todayYmd);
    const reuniaoInformada = (
      cienciaReuniaoMap[orig.id] ??
      selectedPauta?.numeroReuniao ??
      orig.modeloA?.homologacaoPlenariaReuniao ??
      ''
    ).trim();
    const reuniaoFinal = reuniaoInformada || 'Plenária Ordinária';

    const clone: ProcessoAdministrativoFiscal = {
      ...orig,
      motivosInfracao: [...(orig.motivosInfracao || [])],
      defesaAnexos: [...(orig.defesaAnexos || [])],
      pecasProcessuais: [...(orig.pecasProcessuais || [])],
      movimentacoes: [...(orig.movimentacoes || [])]
    };

    clone.modeloA = {
      ...(clone.modeloA || {
        situacaoTipo: clone.classificacaoDefesa === 'INTEMPESTIVA' ? 'DEFESA_INTEMPESTIVA' : 'SEM_DEFESA',
        valorMultaMinimo: Number(council.pafValorMulta1 ?? 880),
        valorMultaMultiplicador: clone.modeloA?.valorMultaMultiplicador ?? 1,
        presidenteNome: diretoriaDocs.presidente || council.presidente || 'Presidência',
        dataAdReferendum: todayYmd
      }),
      homologacaoPlenariaReuniao: reuniaoFinal,
      homologacaoPlenariaData: todayYmd,
      cienciaPlenarioPendente: false,
      cienciaPlenarioRegistradaEm: new Date().toLocaleString('pt-BR'),
      cienciaPlenarioPor: usuarioNome
    };
    if (!clone.numeroReuniaoPlenaria) {
      clone.numeroReuniaoPlenaria = reuniaoFinal;
    }

    adicionarPecaPaginada(clone, {
      codigoAnexo: 'MODELO A — CIÊNCIA',
      titulo: `Registro de Simples Ciência em Ata — Ad Referendum (${reuniaoFinal})`,
      conteudoResumo: `Plenário tomou ciência em ata na sessão ${reuniaoFinal} (${dataSessaoBr}) da decisão Ad Referendum proferida no Modelo A, sem interrupção do prazo já em curso.`,
      conteudoCompletoHtml: buildHtmlModeloA(clone, council, diretoriaDocs),
      assinadoPor: usuarioNome,
      setorResponsavel: 'Plenária / Secretaria'
    });

    const setorAtual = FASES_PAF_META[clone.faseAtual]?.setorResponsavel || 'Fila Setorial Vigente';
    registrarMovimentacaoPAF(clone, {
      setorOrigem: 'Plenária / Secretaria',
      setorDestino: setorAtual,
      faseNova: clone.faseAtual,
      situacao: 'SIMPLES CIÊNCIA DO PLENÁRIO REGISTRADA EM ATA',
      descricao: `Simples Ciência registrada em Ata na ${reuniaoFinal} (${dataSessaoBr}). O PAF permanece na fase ${FASES_PAF_META[clone.faseAtual]?.shortLabel || clone.faseAtual} sem bloqueio.`,
      usuario: usuarioNome,
      etapaId: 'ETAPA_PLENARIA',
      tipoMovimento: 'CIENCIA'
    });

    storageService.savePaf(clone);
    toastService.success(
      'Simples Ciência Registrada!',
      `PAF ${clone.numeroProcessoFisc} anotado em ata (${reuniaoFinal}) sem bloquear a tramitação da Fiscalização.`
    );
  };

  const handleCriarPauta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!numeroReuniao.trim() || !dataSessao) {
      toastService.warning('Campos Obrigatórios', 'Informe o número da reunião e a data da sessão.');
      return;
    }
    const created = storageService.savePautaPlenariaPaf({
      id: `pauta-${Date.now()}`,
      numeroReuniao: numeroReuniao.trim(),
      tipoReuniao,
      dataSessao,
      horaInicio: horaInicio.trim() || undefined,
      localSessao: localSessao.trim() || undefined,
      presidenteSessao: presidenteSessao.trim() || undefined,
      secretarioSessao: secretarioSessao.trim() || undefined,
      status: 'ABERTA',
      pafIds: [],
      observacoes: observacoes.trim() || undefined
    });
    setSelectedPautaId(created.id);
    setShowNovaModal(false);
    setNumeroReuniao('');
    setObservacoes('');
    toastService.success('Pauta Plenária Criada!', `Sessão ${created.numeroReuniao} pronta para inclusão de PAFs.`);
  };

  const handleAdicionarPafNaPauta = (paf: ProcessoAdministrativoFiscal) => {
    if (!selectedPauta) return;
    const nextIds = Array.from(new Set([...(selectedPauta.pafIds || []), paf.id]));
    storageService.savePautaPlenariaPaf({ ...selectedPauta, pafIds: nextIds });
    storageService.savePaf({ ...paf, pautaPlenariaId: selectedPauta.id });
    toastService.success('PAF Incluído na Pauta', `PAF ${paf.numeroProcessoFisc} adicionado à ${selectedPauta.numeroReuniao}.`);
  };

  const handleRemoverPafDaPauta = (paf: ProcessoAdministrativoFiscal) => {
    if (!selectedPauta) return;
    const nextIds = (selectedPauta.pafIds || []).filter(id => id !== paf.id);
    storageService.savePautaPlenariaPaf({ ...selectedPauta, pafIds: nextIds });
    storageService.savePaf({ ...paf, pautaPlenariaId: undefined });
    setSelectedBatchPafIds(prev => prev.filter(id => id !== paf.id));
    toastService.info('Removido da Pauta', `PAF ${paf.numeroProcessoFisc} retirado desta sessão.`);
  };

  const handleAlterarStatusPauta = (status: PautaPlenariaPAF['status']) => {
    if (!selectedPauta) return;
    storageService.savePautaPlenariaPaf({ ...selectedPauta, status });
    toastService.success('Status da Sessão Atualizado', `Pauta marcada como ${status}.`);
  };

  const handleExcluirPauta = (pauta: PautaPlenariaPAF) => {
    storageService.deletePautaPlenariaPaf(pauta.id);
    if (selectedPautaId === pauta.id) setSelectedPautaId('');
    toastService.info('Pauta Excluída', `Sessão ${pauta.numeroReuniao} removida.`);
  };

  const toggleBatchPaf = (id: string) => {
    setSelectedBatchPafIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const julgarPafs = (targetPafs: ProcessoAdministrativoFiscal[]) => {
    if (!selectedPauta || targetPafs.length === 0) {
      toastService.warning('Selecione ao menos 1 PAF', 'Marque os processos desta pauta que deseja julgar.');
      return;
    }

    const todayYmd = toYmd(new Date());
    const dataSessaoBr = ymdToBr(selectedPauta.dataSessao);
    let julgados = 0;

    targetPafs.forEach(orig => {
      const clone: ProcessoAdministrativoFiscal = {
        ...orig,
        motivosInfracao: [...(orig.motivosInfracao || [])],
        defesaAnexos: [...(orig.defesaAnexos || [])],
        pecasProcessuais: [...(orig.pecasProcessuais || [])],
        movimentacoes: [...(orig.movimentacoes || [])]
      };

      const isAdRef = clone.faseAtual === 'AGUARDANDO_AD_REFERENDUM';
      clone.pautaPlenariaId = selectedPauta.id;
      clone.tipoDecisao = isAdRef ? 'AD_REFERENDUM' : 'DECISAO_PLENARIA';
      clone.resultadoJulgamento = batchResultado;
      clone.dataPlenaria = dataSessaoBr;
      clone.numeroReuniaoPlenaria = selectedPauta.numeroReuniao;
      clone.defesaPendenteAcao = false;
      clone.novoAutoPendenteAcao = false;

      if (batchSuspensoArt32) {
        clone.suspensaoDiretoriaArt32 = {
          suspenso: true,
          motivo: `Suspensão Art. 32, inc. XXX do RI registrada na Sessão ${selectedPauta.numeroReuniao}`,
          dataSuspensao: todayYmd,
          autoridade: usuarioNome
        };
      }

      clone.modeloE = {
        numeroReuniaoPlenaria: selectedPauta.numeroReuniao,
        tipoReuniao: selectedPauta.tipoReuniao,
        dataReuniao: selectedPauta.dataSessao,
        tipoApreciacao: isAdRef ? 'HOMOLOGACAO_AD_REFERENDUM' : 'JULGAMENTO_RECURSO_DEFESA',
        resultadoPlenario: batchResultado,
        tipoVotacao: batchTipoVotacao,
        placarVotacao: batchPlacar.trim() || undefined,
        votoVencedorResumo: clone.votoRelatorTexto || clone.modeloD?.votoFundamentacao || `Deliberação em Plenária (${batchResultado}).`,
        suspensoDiretoriaArt32: batchSuspensoArt32,
        suspensaoMotivo: batchSuspensoArt32 ? 'Art. 32, inciso XXX do RI' : undefined,
        secretarioGeralNome: selectedPauta.secretarioSessao || diretoriaDocs.secretarioGeral || council.secretarioGeral,
        presidenteNome: selectedPauta.presidenteSessao || diretoriaDocs.presidente || council.presidente,
        emitidoPor: usuarioNome,
        emitidoEm: todayYmd
      };

      if (batchResultado === 'DEFERIDO') {
        clone.justificativaDefesa = 'ACATADA';
        clone.dataArquivamento = new Date().toLocaleDateString('pt-BR');
        clone.motivoArquivamento = `Defesa ACATADA (Deferida) na ${selectedPauta.numeroReuniao} em ${dataSessaoBr}.`;
        clone.statusGeral = 'ARQUIVADO';
        clone.passoAtual = 15;
      } else {
        clone.justificativaDefesa =
          clone.classificacaoDefesa === 'INTEMPESTIVA'
            ? 'INTEMPESTIVA'
            : clone.classificacaoDefesa === 'SEM_DEFESA'
            ? 'SEM JUSTIFICATIVA'
            : 'NÃO ACATADA';
        clone.dataRetornoFiscalizacao = new Date().toLocaleDateString('pt-BR');
        clone.prazoNotificacaoMultaLimite = proximoDiaUtilYmd(
          addDaysYmd(todayYmd, Number(council.pafPrazoNotificacaoMultaDias ?? 15))
        );
        clone.passoAtual = 8;
      }

      adicionarPecaPaginada(clone, {
        codigoAnexo: 'MODELO E',
        titulo: `MODELO E — Certidão de Ata de Plenária (${selectedPauta.numeroReuniao} — ${batchResultado})`,
        conteudoResumo: `Sessão ${selectedPauta.tipoReuniao} ${selectedPauta.numeroReuniao} (${dataSessaoBr}). Resultado por ${batchTipoVotacao}: ${batchResultado}.`,
        conteudoCompletoHtml: buildHtmlModeloE(clone, council, diretoriaDocs),
        assinadoPor: `${selectedPauta.secretarioSessao || usuarioNome} / ${selectedPauta.presidenteSessao || ''}`,
        setorResponsavel: 'Plenária / Secretaria'
      });

      const destFase = batchResultado === 'DEFERIDO' ? 'ARQUIVADO_DEFERIDO' : 'AGUARDANDO_NOTIFICACAO_MULTA';
      const destSetor =
        batchResultado === 'DEFERIDO'
          ? 'Arquivo Digital (PAF)'
          : 'Setor de Fiscalização (Emitir Multa 15d)';

      const mov = registrarMovimentacaoPAF(clone, {
        setorOrigem: 'Plenária / Secretaria',
        setorDestino: destSetor,
        faseNova: destFase,
        situacao: batchResultado === 'DEFERIDO' ? 'ARQUIVADO — DEFERIDO EM PLENÁRIA' : 'INDEFERIDO EM PLENÁRIA — EMITIR MULTA',
        descricao: `Julgado na Pauta Plenária ${selectedPauta.numeroReuniao} (${dataSessaoBr}) por ${batchTipoVotacao}: ${batchResultado}.`,
        usuario: usuarioNome,
        etapaId: 'ETAPA_PLENARIA',
        tipoMovimento: 'AVANCO'
      });

      markEtapaConcluida(clone, {
        etapaId: 'ETAPA_PLENARIA',
        usuario: usuarioNome,
        setorOrigem: 'Plenária / Secretaria',
        encaminhadoParaSetor: destSetor,
        encaminhadoParaCompetencia: batchResultado === 'DEFERIDO' ? undefined : 'FISCALIZACAO',
        faseDestino: destFase,
        movSeq: mov.seq
      });

      storageService.savePaf(clone);
      julgados += 1;
    });

    setSelectedBatchPafIds([]);
    toastService.success('Julgamento em Plenário Concluído!', `${julgados} processo(s) julgado(s) com emissão de Certidão Modelo E.`);
  };

  return (
    <div className="space-y-4">
      {pafsAdReferendumCienciaPendente.length > 0 && (
        <div className="bg-purple-50/40 border border-purple-200/90 rounded-2xl p-4 space-y-3 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                  <ScrollText className="w-4 h-4" />
                </span>
                Homologações Ad Referendum (Modelo A) — Simples Ciência do Plenário ({pafsAdReferendumCienciaPendente.length})
              </h2>
              <p className="text-[11px] text-slate-600 mt-1">
                Estes processos já avançaram para Notificação/Multa (15 dias) pela Fiscalização após assinatura do Presidente. Registre aqui apenas a Simples Ciência em Ata do Plenário.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
            {pafsAdReferendumCienciaPendente.map(paf => {
              const meta = FASES_PAF_META[paf.faseAtual];
              const setorAtual = resolveSetorAtualPAF(paf);
              const respAtual = resolveResponsavelAtualPAF(paf, diretoriaDocs);
              const reuniaoVal =
                cienciaReuniaoMap[paf.id] ??
                selectedPauta?.numeroReuniao ??
                paf.modeloA?.homologacaoPlenariaReuniao ??
                '';
              return (
                <div
                  key={paf.id}
                  className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-xs text-slate-900 tabular-nums">
                        {paf.numeroProcessoFisc}
                      </span>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${setorAtual.chipClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${setorAtual.dotClass}`} />
                        {setorAtual.setor}
                      </span>
                      <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                        {meta.shortLabel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-800 text-[10px] font-semibold">
                        Modelo A: {paf.modeloA?.situacaoTipo || 'AD REFERENDUM'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {paf.empresaRazaoSocial}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      AI {paf.numeroAutoInfracao} · {respAtual.papel}: <strong className="text-slate-700">{respAtual.nome}</strong> · Assinado em{' '}
                      <span className="tabular-nums">{paf.modeloA?.dataAdReferendum ? ymdToBr(paf.modeloA.dataAdReferendum) : '---'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManagePlenaria && (
                      <input
                        type="text"
                        value={reuniaoVal}
                        onChange={e =>
                          setCienciaReuniaoMap(prev => ({ ...prev, [paf.id]: e.target.value }))
                        }
                        placeholder="Nº Reunião (ex: 523ª RP)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white w-44 focus:outline-hidden focus:ring-2 focus:ring-purple-500/20"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => printModeloAPaf(paf, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> Mod. A
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenPaf(paf)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" /> Abrir
                    </button>
                    {canManagePlenaria && (
                      <button
                        type="button"
                        onClick={() => handleRegistrarCienciaAdReferendum(paf)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 bg-purple-700 hover:bg-purple-800 text-white rounded-lg text-[11px] font-semibold cursor-pointer shadow-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Registrar Ciência em Ata
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Coluna Esquerda: Lista de Sessões / Pautas */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                <Gavel className="w-4 h-4 text-indigo-600" />
                Sessões & Pautas Plenárias
              </h2>
              <p className="text-[11px] text-slate-500">Organize pautas de julgamento e homologação</p>
            </div>
            {canManagePlenaria && (
              <button
                type="button"
                onClick={() => setShowNovaModal(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova Pauta
              </button>
            )}
          </div>

          {pautas.length === 0 ? (
            <div className="p-6 text-center bg-slate-50 border border-dashed border-slate-200 rounded-xl space-y-2">
              <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-xs font-bold text-slate-700">Nenhuma pauta cadastrada</div>
              <p className="text-[11px] text-slate-500">Crie uma sessão ordinária ou extraordinária para agrupar os PAFs prontos para julgamento.</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-1">
              {pautas.map(pt => {
                const isSelected = selectedPauta?.id === pt.id;
                const qtd = allPafs.filter(p => (pt.pafIds || []).includes(p.id) || p.pautaPlenariaId === pt.id).length;
                return (
                  <div
                    key={pt.id}
                    onClick={() => {
                      setSelectedPautaId(pt.id);
                      setSelectedBatchPafIds([]);
                    }}
                    className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-indigo-50/70 border-indigo-400 shadow-xs'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-xs text-slate-900">
                        {pt.numeroReuniao} ({pt.tipoReuniao === 'EXTRAORDINARIA' ? 'Extraord.' : 'Ordinária'})
                      </span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        pt.status === 'ENCERRADA'
                          ? 'bg-emerald-100 text-emerald-800'
                          : pt.status === 'EM_JULGAMENTO'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-sky-100 text-sky-800'
                      }`}>
                        {pt.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-1 flex items-center justify-between">
                      <span className="tabular-nums">{ymdToBr(pt.dataSessao)} {pt.horaInicio ? `às ${pt.horaInicio}` : ''}</span>
                      <span className="font-bold text-indigo-700 tabular-nums">{qtd} PAF(s)</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Coluna Direita: Detalhes da Sessão Selecionada */}
        <div className="lg:col-span-8 space-y-4">
          {!selectedPauta ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <Users className="w-10 h-10 text-slate-300 mx-auto" />
              <div className="text-sm font-bold text-slate-700">Selecione ou crie uma Pauta Plenária</div>
              <p className="text-xs text-slate-500">Você poderá incluir PAFs em pauta, registrar julgamentos em lote e imprimir o Lote de Certidões Modelo E.</p>
            </div>
          ) : (
            <>
              {/* Cabeçalho da Sessão */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">
                        Reunião Plenária nº {selectedPauta.numeroReuniao}
                      </h3>
                      <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-800 text-[10px] font-bold">
                        {selectedPauta.tipoReuniao}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Data: <strong className="tabular-nums">{ymdToBr(selectedPauta.dataSessao)}</strong>
                      {selectedPauta.horaInicio ? ` às ${selectedPauta.horaInicio}` : ''} • Local: {selectedPauta.localSessao || 'Sede do Conselho'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Presidência: <strong>{selectedPauta.presidenteSessao || '---'}</strong> • Secretaria: <strong>{selectedPauta.secretarioSessao || '---'}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canManagePlenaria && (
                      <select
                        value={selectedPauta.status}
                        onChange={e => handleAlterarStatusPauta(e.target.value as any)}
                        className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="ABERTA">ABERTA</option>
                        <option value="EM_JULGAMENTO">EM JULGAMENTO</option>
                        <option value="ENCERRADA">ENCERRADA</option>
                      </select>
                    )}
                    <button
                      type="button"
                      disabled={pafsNaPauta.length === 0}
                      onClick={() => printLoteModeloEPauta(selectedPauta.numeroReuniao, selectedPauta.dataSessao, pafsNaPauta, council, diretoriaDocs)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir Lote Modelo E ({pafsNaPauta.length})
                    </button>
                    {canManagePlenaria && (
                      <button
                        type="button"
                        onClick={() => handleExcluirPauta(selectedPauta)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg border border-slate-200 cursor-pointer"
                        title="Excluir Pauta"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {!canManagePlenaria && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-[11px] font-semibold text-slate-600">
                    Modo visualização ({userAccess.setorLabel}): o gerenciamento de pautas e o registro de julgamentos em lote pertencem à Secretaria / Plenário.
                  </div>
                )}

                {/* Barra de Deliberação em Lote */}
                {canManagePlenaria && pafsNaPauta.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                    <div className="text-[11px] font-extrabold uppercase text-slate-700 flex items-center justify-between">
                      <span>Deliberação Coletiva do Plenário ({selectedBatchPafIds.length} selecionado(s))</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedBatchPafIds(
                            selectedBatchPafIds.length === pafsNaPauta.length ? [] : pafsNaPauta.map(p => p.id)
                          )
                        }
                        className="text-indigo-700 hover:underline font-bold cursor-pointer"
                      >
                        {selectedBatchPafIds.length === pafsNaPauta.length ? 'Desmarcar Todos' : 'Selecionar Todos'}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                      <select
                        value={batchResultado}
                        onChange={e => setBatchResultado(e.target.value as any)}
                        className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="INDEFERIDO">INDEFERIDO (Aplicar Multa)</option>
                        <option value="DEFERIDO">DEFERIDO (Arquivar PAF)</option>
                      </select>
                      <select
                        value={batchTipoVotacao}
                        onChange={e => setBatchTipoVotacao(e.target.value as any)}
                        className="px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white"
                      >
                        <option value="UNANIMIDADE">Por Unanimidade</option>
                        <option value="MAIORIA">Por Maioria</option>
                      </select>
                      <input
                        type="text"
                        value={batchPlacar}
                        onChange={e => setBatchPlacar(e.target.value)}
                        placeholder="Placar (ex: 8x1)"
                        className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => julgarPafs(pafsNaPauta.filter(p => selectedBatchPafIds.includes(p.id)))}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Julgar Selecionados
                      </button>
                    </div>
                    <label className="inline-flex items-center gap-2 text-[11px] font-semibold text-amber-900 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={batchSuspensoArt32}
                        onChange={e => setBatchSuspensoArt32(e.target.checked)}
                        className="rounded border-slate-300 text-amber-600"
                      />
                      Registrar suspensão de efeitos pela Diretoria (Art. 32, inc. XXX do RI)
                    </label>
                  </div>
                )}
              </div>

              {/* Lista de PAFs na Pauta */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 uppercase">
                    Processos Pautados ({pafsNaPauta.length})
                  </span>
                </div>
                {pafsNaPauta.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    Nenhum PAF incluído nesta sessão ainda. Adicione processos aptos abaixo.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {pafsNaPauta.map(paf => {
                      const meta = FASES_PAF_META[paf.faseAtual];
                      const setorAtual = resolveSetorAtualPAF(paf);
                      const respAtual = resolveResponsavelAtualPAF(paf, diretoriaDocs);
                      const checked = selectedBatchPafIds.includes(paf.id);
                      return (
                        <div key={paf.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70">
                          <div className="flex items-start gap-2.5 min-w-0">
                            {canManagePlenaria && (
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleBatchPaf(paf.id)}
                                className="mt-1 rounded border-slate-300 text-indigo-600 cursor-pointer"
                              />
                            )}
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold text-xs text-slate-900">{paf.numeroProcessoFisc}</span>
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${setorAtual.chipClass}`}>
                                  <span className={`w-1.5 h-1.5 rounded-full ${setorAtual.dotClass}`} />
                                  {setorAtual.setor}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                                  {meta.shortLabel}
                                </span>
                                {paf.modeloD?.votoConclusao && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    paf.modeloD.votoConclusao === 'DEFERIDO' ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                  }`}>
                                    Voto: {paf.modeloD.votoConclusao}
                                  </span>
                                )}
                              </div>
                              <div className="text-xs font-semibold text-slate-900 truncate">{paf.empresaRazaoSocial}</div>
                              <div className="text-[11px] text-slate-500">
                                AI {paf.numeroAutoInfracao} · <span className="font-medium text-slate-700">{respAtual.papel}:</span> <strong>{respAtual.nome}</strong>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onOpenPaf(paf)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-[11px] font-bold cursor-pointer"
                            >
                              <Eye className="w-3 h-3" /> Abrir
                            </button>
                            <button
                              type="button"
                              onClick={() => printModeloDPaf(paf, council)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 rounded-lg text-[11px] font-bold cursor-pointer"
                              title="Imprimir Folha de Voto (Modelo D)"
                            >
                              <Printer className="w-3 h-3" /> Mod. D
                            </button>
                            <button
                              type="button"
                              onClick={() => printModeloEPaf(paf, council, diretoriaDocs)}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 rounded-lg text-[11px] font-bold cursor-pointer"
                              title="Imprimir Certidão de Ata de Plenária (Modelo E)"
                            >
                              <Printer className="w-3 h-3" /> Mod. E
                            </button>
                            {canManagePlenaria && (
                              <button
                                type="button"
                                onClick={() => handleRemoverPafDaPauta(paf)}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded border border-slate-200 cursor-pointer"
                                title="Retirar da Pauta"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* PAFs Aptos para Inclusão na Pauta */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-800 uppercase">
                    PAFs Aptos para Inclusão na Pauta ({pafsAptosDisponiveis.length})
                  </span>
                  <span className="text-[11px] text-slate-500">Em Plenária ou Ad Referendum</span>
                </div>
                {pafsAptosDisponiveis.length === 0 ? (
                  <div className="p-5 text-center text-xs text-slate-500">
                    Todos os processos prontos para Plenária/Ad Referendum já estão vinculados.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                    {pafsAptosDisponiveis.map(paf => {
                      const meta = FASES_PAF_META[paf.faseAtual];
                      const setorAtual = resolveSetorAtualPAF(paf);
                      const respAtual = resolveResponsavelAtualPAF(paf, diretoriaDocs);
                      return (
                        <div key={paf.id} className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-slate-50/70">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-bold text-xs text-slate-900 tabular-nums">{paf.numeroProcessoFisc}</span>
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${setorAtual.chipClass}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${setorAtual.dotClass}`} />
                                {setorAtual.setor}
                              </span>
                              <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${meta.badgeClass}`}>
                                {meta.shortLabel}
                              </span>
                            </div>
                            <div className="text-xs text-slate-700 truncate">
                              {paf.empresaRazaoSocial} · <span className="text-slate-500">{respAtual.papel}:</span> <strong className="text-slate-800">{respAtual.nome}</strong>
                            </div>
                          </div>
                          {canManagePlenaria && (
                            <button
                              type="button"
                              onClick={() => handleAdicionarPafNaPauta(paf)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                            >
                              <ArrowRight className="w-3 h-3" /> Incluir
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal Nova Pauta Plenária */}
      {showNovaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full overflow-hidden border border-slate-200">
            <div className="bg-white border-b border-slate-200 px-5 py-4 text-slate-900 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0">
                  <Gavel className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Nova Pauta de Julgamento do Plenário</h3>
                  <p className="text-[11px] text-slate-500">Crie uma sessão para agrupar e julgar PAFs pautados</p>
                </div>
              </div>
              <button type="button" onClick={() => setShowNovaModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCriarPauta} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nº da Reunião Plenária *</label>
                  <input
                    type="text"
                    required
                    value={numeroReuniao}
                    onChange={e => setNumeroReuniao(e.target.value)}
                    placeholder="Ex: 522ª Reunião Plenária"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo de Reunião</label>
                  <select
                    value={tipoReuniao}
                    onChange={e => setTipoReuniao(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="ORDINARIA">Ordinária</option>
                    <option value="EXTRAORDINARIA">Extraordinária</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Data da Sessão *</label>
                  <input
                    type="date"
                    required
                    value={dataSessao}
                    onChange={e => setDataSessao(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Horário de Início</label>
                  <input
                    type="text"
                    value={horaInicio}
                    onChange={e => setHoraInicio(e.target.value)}
                    placeholder="14:00"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Local da Sessão</label>
                <input
                  type="text"
                  value={localSessao}
                  onChange={e => setLocalSessao(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Presidente da Sessão</label>
                  <input
                    type="text"
                    value={presidenteSessao}
                    onChange={e => setPresidenteSessao(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Secretário-Geral</label>
                  <input
                    type="text"
                    value={secretarioSessao}
                    onChange={e => setSecretarioSessao(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Observações</label>
                <textarea
                  rows={2}
                  value={observacoes}
                  onChange={e => setObservacoes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowNovaModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg cursor-pointer"
                >
                  Criar Pauta Plenária
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

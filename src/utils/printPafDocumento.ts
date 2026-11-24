import { PecaProcessualPAF, ProcessoAdministrativoFiscal } from '../types';
import { CouncilConfig } from '../services/storageService';
import { openDocumentInPrintTab } from './printDocumentInNewTab';
import { AnaliseReincidenciaResultado, ymdToBr } from './pafUtils';

function escapeHtml(text?: string | number | null): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br />');
}

function buildCabecalhoConselho(council: CouncilConfig, subtituloSetor: string): string {
  return `
    <div style="border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; text-align: center;">
      <div style="font-size: 9pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.8px; color: #334155;">
        SERVIÇO PÚBLICO FEDERAL
      </div>
      <div style="font-size: 12pt; font-weight: 800; text-transform: uppercase; color: #0f172a; margin-top: 2px;">
        ${escapeHtml(council.nomeCompleto || `CONSELHO REGIONAL DE FARMÁCIA (${council.sigla})`)}
      </div>
      <div style="font-size: 8.5pt; color: #475569; margin-top: 2px;">
        CNPJ: ${escapeHtml(council.cnpj)} • ${escapeHtml(council.endereco)}, ${escapeHtml(council.bairro)} • ${escapeHtml(council.cidadeSede)}/${escapeHtml(council.uf)}
      </div>
      <div style="font-size: 9.5pt; font-weight: 800; color: #1e3a8a; text-transform: uppercase; margin-top: 6px; letter-spacing: 0.5px;">
        ${escapeHtml(subtituloSetor)}
      </div>
    </div>
  `;
}

function buildCarimboPaginacaoHtml(folhaNumero: number, paf: ProcessoAdministrativoFiscal, assinadoPor: string, hash: string, dataHora: string): string {
  return `
    <div style="display: flex; justify-content: space-between; align-items: center; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 10px; margin-bottom: 12px; font-size: 8.5pt;">
      <div>
        <strong style="color: #0f172a;">PAF Nº ${escapeHtml(paf.numeroProcessoFisc)}</strong>
        <span style="color: #64748b; margin-left: 8px;">AI: ${escapeHtml(paf.numeroAutoInfracao)}</span>
      </div>
      <div style="text-align: right;">
        <span style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 800; padding: 2px 8px; border-radius: 4px; font-family: 'JetBrains Mono', monospace;">
          FL. ${String(folhaNumero).padStart(2, '0')}
        </span>
      </div>
    </div>
  `;
}

function buildRodapeAutenticidadeHtml(assinadoPor: string, dataHora: string, hash: string): string {
  return `
    <div style="margin-top: 18px; padding-top: 10px; border-top: 1px dashed #cbd5e1; display: flex; justify-content: space-between; align-items: center; font-size: 8pt; color: #475569;">
      <div>
        <strong>Assinado Eletronicamente por:</strong> ${escapeHtml(assinadoPor)} em ${escapeHtml(dataHora)}
      </div>
      <div style="font-family: 'JetBrains Mono', monospace; color: #1e3a8a; font-weight: 700;">
        Hash: ${escapeHtml(hash)}
      </div>
    </div>
  `;
}

export function buildHtmlCapaPAF(paf: ProcessoAdministrativoFiscal, council: CouncilConfig): string {
  return `
    ${buildCabecalhoConselho(council, 'PROCESSO ADMINISTRATIVO FISCAL — CAPA DIGITAL (POP 002)')}
    <div style="border: 2px solid #0f172a; border-radius: 8px; padding: 22px; margin-top: 10px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 18px;">
        <div style="font-size: 10pt; font-weight: 700; color: #475569; text-transform: uppercase;">
          PROCESSO ADMINISTRATIVO FISCAL (PAF)
        </div>
        <div style="font-size: 20pt; font-weight: 900; color: #0f172a; font-family: 'JetBrains Mono', monospace; margin-top: 4px;">
          ${escapeHtml(paf.numeroProcessoFisc)}
        </div>
        <div style="font-size: 9.5pt; font-weight: 700; color: #b91c1c; margin-top: 4px;">
          AUTO DE INFRAÇÃO Nº ${escapeHtml(paf.numeroAutoInfracao)} • TERMO DE INSPEÇÃO Nº ${escapeHtml(paf.numeroTermo)}
        </div>
      </div>

      <table style="width: 100%; border-collapse: collapse; font-size: 9.5pt; margin-top: 12px;">
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 32%;">AUTUADO (RAZÃO SOCIAL)</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1; font-weight: 700;">${escapeHtml(paf.empresaRazaoSocial)}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">CNPJ / INSCRIÇÃO ${escapeHtml(council.sigla)}</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaCnpj)} • Inscrição: ${escapeHtml(paf.empresaInscricao)}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">ENDEREÇO / MUNICÍPIO</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaEndereco || '---')} - ${escapeHtml(paf.empresaCidade)}/${escapeHtml(paf.empresaUf)} (${paf.isInterior ? 'INTERIOR - Prazo Instrução 30d' : 'CAPITAL - Prazo Instrução 15d'})</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">DATA DA AUTUAÇÃO / INSTAURAÇÃO</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">Infração em ${escapeHtml(paf.dataInfracao)} • PAF instaurado em ${escapeHtml(paf.dataInstauracao)}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">NATUREZA DA INFRAÇÃO</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${escapeHtml(paf.naturezaInfracao)}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">FISCAL AUTUANTE</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">${escapeHtml(paf.fiscalNome)} ${paf.fiscalMatricula ? `(Mat. ${escapeHtml(paf.fiscalMatricula)})` : ''}</td>
        </tr>
        <tr>
          <td style="padding: 8px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">PRAZO PARA DEFESA (5 DIAS)</td>
          <td style="padding: 8px; border: 1px solid #cbd5e1;">De ${escapeHtml(ymdToBr(paf.dataInicioPrazoDefesa))} até ${escapeHtml(ymdToBr(paf.dataFimPrazoDefesa))}</td>
        </tr>
      </table>

      <div style="margin-top: 16px; padding: 10px; background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 6px; font-size: 8.5pt; color: #1e3a8a;">
        <strong>Processo 100% Eletrônico — SIGCON Digital:</strong> Todas as peças, despachos, pareceres, certidões e notificações são numerados, paginados e autenticados digitalmente em ordem cronológica (Res. CFF nº 566/2014, 600/2014 e 700/2021).
      </div>
    </div>
  `;
}

export function buildHtmlAnexoIIInstrucao(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  reincidencia: AnaliseReincidenciaResultado,
  destinoLabel: string
): string {
  return `
    ${buildCabecalhoConselho(council, 'ANEXO II — FOLHA DE INSTRUÇÃO DO PROCESSO ADMINISTRATIVO FISCAL')}
    <p style="font-size: 9.5pt;"><strong>Processo Administrativo Fiscal nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)} | <strong>Auto de Infração nº:</strong> ${escapeHtml(paf.numeroAutoInfracao)}</p>
    <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin: 10px 0;">
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 30%;">Estabelecimento Autuado</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaRazaoSocial)} (CNPJ: ${escapeHtml(paf.empresaCnpj)} • Insc: ${escapeHtml(paf.empresaInscricao)})</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Localidade</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaCidade)}/${escapeHtml(paf.empresaUf)} (${paf.isInterior ? 'Interior — Prazo estendido 30 dias' : 'Capital — Prazo 15 dias'})</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Prazo de Defesa (5 dias)</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(ymdToBr(paf.dataInicioPrazoDefesa))} a ${escapeHtml(ymdToBr(paf.dataFimPrazoDefesa))}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Situação da Defesa</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1; font-weight: 700;">${escapeHtml(paf.classificacaoDefesa)} ${paf.defesaProtocoloNumero ? `(Protocolo ${escapeHtml(paf.defesaProtocoloNumero)} em ${escapeHtml(ymdToBr(paf.defesaDataProtocolo))})` : ''}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Reincidência (Últimos 5 anos)</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">
          ${reincidencia.reincidenciaVerificada
            ? `<strong style="color: #b91c1c;">REINCIDENTE (${reincidencia.quantidadeMultas5Anos} multa(s) anterior(es) nos últimos 5 anos — ${reincidencia.grauMulta}ª Multa)</strong>`
            : `<strong style="color: #047857;">PRIMÁRIO (Sem condenações transitadas em julgado nos últimos 5 anos — 1ª Multa)</strong>`}
        </td>
      </tr>
    </table>
    <div style="margin-top: 12px; padding: 10px; border: 1px solid #0f172a; border-radius: 6px; background: #f8fafc;">
      <div style="font-weight: 800; font-size: 9.5pt; margin-bottom: 6px;">ENCAMINHAMENTO PROCESSUAL (POP 002):</div>
      <div style="font-size: 9.5pt;">[X] ${escapeHtml(destinoLabel)}</div>
    </div>
  `;
}

export function buildHtmlNotificacaoMulta(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig
): string {
  const valorFmt = Number(paf.valorMulta || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const viceSig = council.assinaturaVicePresidenteUrl || council.assinaturaPresidenteUrl;
  const viceNome = council.vicePresidente || council.presidente || 'Diretoria do Conselho';

  return `
    ${buildCabecalhoConselho(council, 'DEPARTAMENTO DE FISCALIZAÇÃO — NOTIFICAÇÃO DE MULTA')}
    <div style="text-align: center; margin: 10px 0 14px;">
      <div style="font-size: 13pt; font-weight: 900; color: #0f172a;">
        NOTIFICAÇÃO DE MULTA Nº ${escapeHtml(paf.numeroAutoMulta || '---')}
      </div>
      <div style="font-size: 9pt; color: #475569; margin-top: 2px;">
        Processo Administrativo Fiscal nº ${escapeHtml(paf.numeroProcessoFisc)}
      </div>
    </div>

    <div style="text-align: right; font-size: 9.5pt; margin-bottom: 12px;">
      ${escapeHtml(council.cidadeSede)} - ${escapeHtml(council.uf)}, ${escapeHtml(paf.dataEmissaoAutoMulta || new Date().toLocaleDateString('pt-BR'))}.
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; font-size: 9.5pt; margin-bottom: 14px;">
      <div><strong>Auto de Infração nº:</strong> ${escapeHtml(paf.numeroAutoInfracao)} &nbsp;|&nbsp; <strong>Expedido em:</strong> ${escapeHtml(paf.dataInfracao)}</div>
      <div style="margin-top: 4px;"><strong>Estabelecimento:</strong> ${escapeHtml(paf.empresaRazaoSocial)} &nbsp;|&nbsp; <strong>CNPJ:</strong> ${escapeHtml(paf.empresaCnpj)}</div>
      <div style="margin-top: 4px;"><strong>Inscrição ${escapeHtml(council.sigla)}:</strong> ${escapeHtml(paf.empresaInscricao)}</div>
      <div style="margin-top: 4px;"><strong>Situado à:</strong> ${escapeHtml(paf.empresaEndereco || '---')} — ${escapeHtml(paf.empresaBairro || '')} — CEP: ${escapeHtml(paf.empresaCep || '---')}</div>
      <div style="margin-top: 4px;"><strong>Município:</strong> ${escapeHtml(paf.empresaCidade)}/${escapeHtml(paf.empresaUf)}</div>
    </div>

    <p style="text-align: justify; font-size: 10pt; line-height: 1.6;">
      Pelo presente Termo de Notificação de Multa, fica a empresa acima citada notificada a recolher a favor do
      <strong>${escapeHtml(council.nomeCompleto)} (${escapeHtml(council.sigla)})</strong>, a importância de
      <strong>R$ ${valorFmt}</strong> (${paf.grauMulta ? `${paf.grauMulta}ª Multa` : 'Penalidade Pecuniária'}),
      conforme dispõe o parágrafo único do Art. 24 da Lei Federal nº 3.820/60, correspondente às infrações capituladas nos termos da legislação vigente e deliberação
      (${paf.tipoDecisao === 'AD_REFERENDUM' ? 'Homologação Ad Referendum / Plenária' : 'Decisão Plenária'} em ${escapeHtml(paf.dataPlenaria || 'sessão regular')}).
    </p>

    <p style="text-align: justify; font-size: 10pt; line-height: 1.6; margin-top: 8px;">
      Fica facultado à autuada o prazo de <strong>15 (quinze) dias corridos</strong>, a contar do recebimento desta notificação (juntada do AR / ciência eletrônica),
      para interpor <strong>Recurso Administrativo ao Conselho Federal de Farmácia (CFF)</strong>, mediante recolhimento do porte de remessa regulamentar,
      ou efetuar o recolhimento antecipado mediante Termo de Confissão de Dívida. Findo o prazo sem recurso, será emitida a guia de recolhimento (boleto bancário),
      sujeitando-se à inscrição em Dívida Ativa e cobrança judicial em caso de inadimplemento.
    </p>

    ${paf.complementoAutoMulta ? `
      <p style="text-align: justify; font-size: 9.5pt; line-height: 1.5; margin-top: 10px; padding: 8px; background: #fffbeb; border-left: 3px solid #d97706;">
        ${escapeHtml(paf.complementoAutoMulta)}
      </p>
    ` : ''}

    <div style="margin-top: 28px; text-align: center;">
      ${viceSig ? `<img src="${viceSig}" alt="Assinatura Diretoria" style="max-height: 55px; margin: 0 auto 4px; display: block;" />` : `<div style="width: 260px; border-top: 1px solid #0f172a; margin: 28px auto 4px;"></div>`}
      <div style="font-weight: 800; font-size: 9.5pt; color: #0f172a;">${escapeHtml(viceNome)}</div>
      <div style="font-size: 8.5pt; color: #475569;">Vice-Presidência / Diretoria — ${escapeHtml(council.sigla)}</div>
    </div>
  `;
}

export function printPecaIndividualPaf(
  peca: PecaProcessualPAF,
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig
) {
  const customBody = peca.conteudoCompletoHtml
    ? peca.conteudoCompletoHtml
    : `
      ${buildCabecalhoConselho(council, peca.titulo)}
      <div style="padding: 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 10pt; line-height: 1.6;">
        ${escapeHtml(peca.conteudoResumo)}
      </div>
    `;

  const bodyHtml = `
    ${buildCarimboPaginacaoHtml(peca.folhaNumero, paf, peca.assinadoPor, peca.hashDigital, peca.dataHora)}
    ${customBody}
    ${buildRodapeAutenticidadeHtml(peca.assinadoPor, peca.dataHora, peca.hashDigital)}
  `;

  openDocumentInPrintTab({
    title: `PAF ${paf.numeroProcessoFisc} — FL. ${String(peca.folhaNumero).padStart(2, '0')} (${peca.titulo})`,
    subtitle: `${paf.empresaRazaoSocial} • AI ${paf.numeroAutoInfracao}`,
    councilSigla: council.sigla,
    councilNome: council.nomeCompleto,
    bodyHtml,
    autoPrint: false
  });
}

export function printDossieCompletoPaf(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig
) {
  const pecasOrdenadas = [...(paf.pecasProcessuais || [])].sort((a, b) => a.folhaNumero - b.folhaNumero);

  const folhasHtml = pecasOrdenadas.map((peca, idx) => {
    const inner = peca.conteudoCompletoHtml
      ? peca.conteudoCompletoHtml
      : `
        ${buildCabecalhoConselho(council, peca.titulo)}
        <div style="padding: 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 10pt; line-height: 1.6;">
          ${escapeHtml(peca.conteudoResumo)}
        </div>
      `;
    return `
      <div style="${idx > 0 ? 'page-break-before: always; margin-top: 24px;' : ''}">
        ${buildCarimboPaginacaoHtml(peca.folhaNumero, paf, peca.assinadoPor, peca.hashDigital, peca.dataHora)}
        ${inner}
        ${buildRodapeAutenticidadeHtml(peca.assinadoPor, peca.dataHora, peca.hashDigital)}
      </div>
    `;
  }).join('');

  const tramitacoesHtml = `
    <div style="page-break-before: always; margin-top: 24px;">
      ${buildCabecalhoConselho(council, 'CERTIDÃO DE TRAMITAÇÃO E HISTÓRICO DE MOVIMENTAÇÕES')}
      <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)} | <strong>Situação Atual:</strong> ${escapeHtml(paf.statusGeral)}</p>
      <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-top: 10px;">
        <thead>
          <tr style="background: #f1f5f9;">
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Seq</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Data/Hora</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Origem → Destino</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Descrição</th>
            <th style="padding: 6px; border: 1px solid #cbd5e1; text-align: left;">Responsável</th>
          </tr>
        </thead>
        <tbody>
          ${[...(paf.movimentacoes || [])].sort((a, b) => a.seq - b.seq).map(m => `
            <tr>
              <td style="padding: 6px; border: 1px solid #cbd5e1;">${m.seq}</td>
              <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(m.dataHora)}</td>
              <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(m.setorOrigem)} → ${escapeHtml(m.setorDestino)}</td>
              <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(m.descricao)}</td>
              <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(m.usuario)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
  `;

  openDocumentInPrintTab({
    title: `Dossiê Integral PAF ${paf.numeroProcessoFisc}`,
    subtitle: `${pecasOrdenadas.length} folha(s) digital(is) paginada(s) • ${paf.empresaRazaoSocial}`,
    councilSigla: council.sigla,
    councilNome: council.nomeCompleto,
    bodyHtml: folhasHtml + tramitacoesHtml,
    autoPrint: false
  });
}

export { buildCabecalhoConselho, escapeHtml };

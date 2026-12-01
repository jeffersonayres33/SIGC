import QRCode from 'qrcode';
import {
  Empresa,
  PecaProcessualPAF,
  ProcessoAdministrativoFiscal,
  Profissional,
  ProtocoloProcesso,
  RespostaFormulario,
  TermoFiscalizacao
} from '../types';
import { CouncilConfig } from '../services/storageService';
import { openDocumentInPrintTab } from './printDocumentInNewTab';
import { maskCNPJ, maskCPF } from './documentUtils';
import {
  AnaliseReincidenciaResultado,
  gerarCodigoRastreamentoNotificacaoPAF,
  gerarQrCodePixPayloadPAF,
  getDiligenciaSetorLabel,
  ymdToBr
} from './pafUtils';

export function buildQrSvgHtml(payload: string, size = 112): string {
  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 2;
    const total = count + quiet * 2;
    const rects: string[] = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.modules.get(r, c)) {
          rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" fill="#0f172a"/>`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join('')}</svg>`;
  } catch {
    return '';
  }
}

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
  const codigoRastreamento = gerarCodigoRastreamentoNotificacaoPAF(paf);
  const pixPayload = gerarQrCodePixPayloadPAF(paf, council);
  const qrSvg = buildQrSvgHtml(pixPayload, 114);

  return `
    ${buildCabecalhoConselho(council, 'DEPARTAMENTO DE FISCALIZAÇÃO — NOTIFICAÇÃO DE MULTA')}
    <div style="text-align: center; margin: 10px 0 14px;">
      <div style="font-size: 13pt; font-weight: 900; color: #0f172a;">
        NOTIFICAÇÃO DE MULTA Nº ${escapeHtml(paf.numeroAutoMulta || '---')}
      </div>
      <div style="font-size: 9pt; color: #475569; margin-top: 2px;">
        Processo Administrativo Fiscal nº ${escapeHtml(paf.numeroProcessoFisc)} • Rastreamento Digital: <strong style="font-family: 'JetBrains Mono', monospace; color: #1e3a8a;">${escapeHtml(codigoRastreamento)}</strong>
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
      (${paf.tipoDecisao === 'AD_REFERENDUM' ? 'Decisão Ad Referendum / Ciência Plenária' : 'Decisão Plenária'} em ${escapeHtml(paf.dataPlenaria || 'sessão regular')}).
    </p>

    <p style="text-align: justify; font-size: 10pt; line-height: 1.6; margin-top: 8px;">
      Fica facultado à autuada o prazo de <strong>15 (quinze) dias corridos</strong>, a contar do recebimento desta notificação (juntada do AR / ciência eletrônica),
      para interpor <strong>Recurso Administrativo ao Conselho Federal de Farmácia (CFF)</strong>, mediante recolhimento do porte de remessa regulamentar,
      ou efetuar o recolhimento antecipado via <strong>PIX / Guia Bancária</strong> mediante Termo de Confissão de Dívida. Findo o prazo sem recurso, seguirá à cobrança e inscrição em Dívida Ativa (prazo de 120 dias para Execução Fiscal).
    </p>

    <div style="margin-top: 12px; border: 1.5px solid #1e3a8a; border-radius: 8px; padding: 10px 12px; background: #eff6ff; display: flex; align-items: center; gap: 14px;">
      <div style="background: #ffffff; padding: 4px; border: 1px solid #cbd5e1; border-radius: 6px; flex-shrink: 0;">
        ${qrSvg}
      </div>
      <div style="font-size: 8.5pt; line-height: 1.45; color: #0f172a; flex: 1;">
        <div style="font-weight: 800; color: #1e3a8a; text-transform: uppercase; margin-bottom: 3px;">
          PAGAMENTO DIGITAL VIA PIX &amp; RASTREAMENTO (TIMER DE 15 DIAS)
        </div>
        <div><strong>Código de Rastreamento Digital:</strong> <span style="font-family: 'JetBrains Mono', monospace; font-weight: 700;">${escapeHtml(codigoRastreamento)}</span></div>
        <div><strong>Valor da Penalidade:</strong> R$ ${valorFmt} &nbsp;|&nbsp; <strong>Chave CNPJ:</strong> ${escapeHtml(council.cnpj)}</div>
        <div style="margin-top: 4px; font-family: 'JetBrains Mono', monospace; font-size: 7.2pt; word-break: break-all; color: #334155; background: #ffffff; padding: 4px 6px; border: 1px solid #bfdbfe; border-radius: 4px;">
          ${escapeHtml(pixPayload)}
        </div>
      </div>
    </div>

    ${paf.complementoAutoMulta ? `
      <p style="text-align: justify; font-size: 9.5pt; line-height: 1.5; margin-top: 10px; padding: 8px; background: #fffbeb; border-left: 3px solid #d97706;">
        ${escapeHtml(paf.complementoAutoMulta)}
      </p>
    ` : ''}

    <div style="margin-top: 24px; text-align: center;">
      ${viceSig ? `<img src="${viceSig}" alt="Assinatura Diretoria" style="max-height: 55px; margin: 0 auto 4px; display: block;" />` : `<div style="width: 260px; border-top: 1px solid #0f172a; margin: 24px auto 4px;"></div>`}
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

// ==============================================================================
// MODELOS OFICIAIS CRF/AM (A a G) — RESOLUÇÃO CFF Nº 566/2012 (PAF 2019)
// ==============================================================================

export interface DiretoriaNomesDocs {
  presidente?: string;
  vicePresidente?: string;
  tesoureiro?: string;
  secretarioGeral?: string;
}

const chk = (checked?: boolean) => (checked ? '[X]' : '[ &nbsp; ]');

export function buildHtmlModeloA(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  diretoria?: DiretoriaNomesDocs
): string {
  const m = paf.modeloA;
  const isIntempestiva = m?.situacaoTipo === 'DEFESA_INTEMPESTIVA' || paf.classificacaoDefesa === 'INTEMPESTIVA';
  const presidente = m?.presidenteNome || diretoria?.presidente || council.presidente || 'Presidência do Conselho';
  const valorMin = Number(m?.valorMultaMinimo ?? paf.valorMulta ?? council.pafValorMulta1 ?? 880).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  const multLabel = m?.valorMultaMultiplicador && m.valorMultaMultiplicador > 1 ? ` (${m.valorMultaMultiplicador}x / Reincidência)` : '';

  return `
    ${buildCabecalhoConselho(council, 'MODELO A — DESPACHO AD REFERENDUM COM CERTIDÃO (AUTOS SEM DEFESA / INTEMPESTIVA)')}
    <div style="border: 1.5px solid #0f172a; border-radius: 6px; padding: 12px; margin-bottom: 12px; font-size: 9.5pt;">
      <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
        <span><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)}</span>
        <span><strong>Auto de Infração Nº:</strong> ${escapeHtml(paf.numeroAutoInfracao)}</span>
      </div>
      <div><strong>Estabelecimento Autuado:</strong> ${escapeHtml(paf.empresaRazaoSocial)} (CNPJ ${escapeHtml(paf.empresaCnpj)} • Insc. ${escapeHtml(paf.empresaInscricao)})</div>
      <div style="margin-top: 4px;"><strong>Infração Capitulada:</strong> Art. 24 da Lei Federal nº 3.820/60 — ${escapeHtml(paf.naturezaInfracao)}</div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 12px; background: #f8fafc; font-size: 9.5pt;">
      <div style="font-weight: 800; color: #0f172a; margin-bottom: 6px; text-transform: uppercase;">1. ENQUADRAMENTO NORMATIVO (ART. 7º, §1º DA RESOLUÇÃO CFF Nº 566/2012)</div>
      <div>${chk(!isIntempestiva)} <strong>SEM DEFESA</strong> — Decorrido o prazo legal de 5 (cinco) dias (${escapeHtml(ymdToBr(paf.dataInicioPrazoDefesa))} a ${escapeHtml(ymdToBr(paf.dataFimPrazoDefesa))}) sem apresentação de impugnação.</div>
      <div style="margin-top: 4px;">${chk(isIntempestiva)} <strong>COM DEFESA INTEMPESTIVA</strong> — Protocolo nº ${escapeHtml(paf.defesaProtocoloNumero || '---')} em ${escapeHtml(ymdToBr(paf.defesaDataProtocolo) || '---')}, fora do prazo legal.</div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 12px; font-size: 9.5pt; line-height: 1.6; text-align: justify;">
      <div style="font-weight: 800; color: #0f172a; margin-bottom: 6px; text-transform: uppercase;">2. DECISÃO DA PRESIDÊNCIA "AD REFERENDUM" DO PLENÁRIO</div>
      <p>
        Nos termos do Art. 7º, §1º e Art. 13 da Resolução CFF nº 566/2012, em face da ausência de defesa tempestiva que elida o Auto de Infração nº ${escapeHtml(paf.numeroAutoInfracao)},
        <strong>APLICO A PENALIDADE DE MULTA</strong> no valor de <strong>R$ ${valorMin}</strong>${escapeHtml(multLabel)}, <em>ad referendum</em> da Reunião Plenária do ${escapeHtml(council.sigla)},
        determinando a submissão do feito à homologação plenária na sessão subsequente e posterior expedição da Notificação de Multa.
      </p>
      ${m?.observacoes ? `<p style="margin-top: 6px;"><strong>Observações:</strong> ${escapeHtml(m.observacoes)}</p>` : ''}
      <div style="margin-top: 14px; text-align: right;">${escapeHtml(council.cidadeSede)}/${escapeHtml(council.uf)}, ${escapeHtml(ymdToBr(m?.dataAdReferendum) || new Date().toLocaleDateString('pt-BR'))}.</div>
      <div style="margin-top: 22px; text-align: center;">
        ${(m?.assinaturaDataUrl || council.assinaturaPresidenteUrl)
          ? `<img src="${m?.assinaturaDataUrl || council.assinaturaPresidenteUrl}" alt="Assinatura Presidência" style="max-height: 58px; margin: 0 auto 4px; display: block;" />`
          : ''}
        <div style="width: 280px; border-top: 1px solid #0f172a; margin: 0 auto 4px;"></div>
        <div style="font-weight: 800;">${escapeHtml(presidente)}</div>
        <div style="font-size: 8.5pt; color: #475569;">Presidente do ${escapeHtml(council.sigla)}</div>
      </div>
    </div>

    <div style="border: 1px dashed #475569; border-radius: 6px; padding: 12px; background: #fffbeb; font-size: 9pt; line-height: 1.5;">
      <div style="font-weight: 800; color: #92400e; margin-bottom: 4px; text-transform: uppercase;">3. SIMPLES CIÊNCIA DO PLENÁRIO &amp; DESPACHO SUBSEQUENTE</div>
      <div>
        ${m?.cienciaPlenarioRegistradaEm
          ? `Simples ciência registrada em Ata da Reunião Plenária nº <strong>${escapeHtml(m?.homologacaoPlenariaReuniao || paf.numeroReuniaoPlenaria || '---')}</strong> realizada em <strong>${escapeHtml(ymdToBr(m?.homologacaoPlenariaData || paf.dataPlenaria) || '---')}</strong> (por ${escapeHtml(m?.cienciaPlenarioPor || 'Secretaria')}).`
          : `Ato <em>Ad Referendum</em> homologado pela Diretoria e pautado para <strong>simples ciência do Plenário</strong> na Reunião nº <strong>${escapeHtml(m?.homologacaoPlenariaReuniao || paf.numeroReuniaoPlenaria || '________')}</strong> em <strong>${escapeHtml(ymdToBr(m?.homologacaoPlenariaData || paf.dataPlenaria) || '___/___/______')}</strong>.`}
      </div>
      <div style="margin-top: 6px;">
        <strong>Destino Imediato:</strong>
        ${chk(m?.despachoFinalDestino === 'NOTIFICACAO_MULTA')} Notificação de Multa (Fiscalização) &nbsp;&nbsp;
        ${chk(m?.despachoFinalDestino === 'COBRANCA')} Cobrança (Tesouraria) &nbsp;&nbsp;
        ${chk(m?.despachoFinalDestino === 'ARQUIVADO')} Arquivamento
      </div>
    </div>
  `;
}

export function buildHtmlModeloB(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  reincidencia: AnaliseReincidenciaResultado
): string {
  const b = paf.modeloB;
  const destino = b?.destinoEncaminhamento || (paf.classificacaoDefesa === 'TEMPESTIVA' ? 'DIRETORIA_RELATOR' : 'AD_REFERENDUM_DIRETORIA');
  const diligencias = Array.isArray(paf.diligenciasRelator) ? paf.diligenciasRelator : [];
  return `
    ${buildCabecalhoConselho(council, 'MODELO B — FICHA DE INSTRUÇÃO DO PROCESSO ADMINISTRATIVO FISCAL')}
    <div style="display: flex; justify-content: space-between; font-size: 9.5pt; margin-bottom: 8px;">
      <span><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)}</span>
      <span><strong>Auto de Infração Nº:</strong> ${escapeHtml(paf.numeroAutoInfracao)}</span>
      <span><strong>Termo Nº:</strong> ${escapeHtml(paf.numeroTermo)}</span>
    </div>

    <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 10px;">
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 28%;">1. ESTABELECIMENTO</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaRazaoSocial)} • CNPJ ${escapeHtml(paf.empresaCnpj)} • Insc. ${escapeHtml(paf.empresaInscricao)}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">LOCALIDADE / PRAZO</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.empresaCidade)}/${escapeHtml(paf.empresaUf)} (${paf.isInterior ? 'Interior — 30 dias' : 'Capital — 15 dias'}) • Defesa: ${escapeHtml(ymdToBr(paf.dataInicioPrazoDefesa))} a ${escapeHtml(ymdToBr(paf.dataFimPrazoDefesa))}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">ENQUADRAMENTO ART. 24</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">
          ${chk(b?.autuacaoArt24SemRt)} Sem RT &nbsp;&nbsp;
          ${chk(b?.autuacaoArt24SemRegistro)} Sem Registro &nbsp;&nbsp;
          ${chk(b?.autuacaoArt24AusenciaRt)} Ausência de RT &nbsp;&nbsp;
          ${b?.autuacaoArt24Outros ? `<br/>Outros: ${escapeHtml(b.autuacaoArt24Outros)}` : ''}
        </td>
      </tr>
    </table>

    <div style="border: 1px solid #0f172a; border-radius: 6px; padding: 10px; margin-bottom: 10px; font-size: 9pt;">
      <div style="font-weight: 800; margin-bottom: 6px; text-transform: uppercase;">2. QUESITOS OBJETIVOS DE INSTRUÇÃO (PAF 2019 — RES. CFF 566/2012)</div>
      <div><strong>Q1. Estabelecimento regularizado no CRF?</strong> ${escapeHtml(b?.quesito1EstabelecimentoRegular || '---')}</div>
      <div style="margin-top: 3px;"><strong>Q2. Prazo de defesa de 5 dias respeitado na autuação?</strong> ${escapeHtml(b?.quesito2Prazo5DiasRespeitado || 'SIM')}</div>
      <div style="margin-top: 3px;"><strong>Q3. Defesa apresentada nos autos?</strong> ${escapeHtml(b?.quesito3DefesaApresentada || (paf.defesaProtocoloNumero ? 'SIM' : 'NAO'))}</div>
      <div style="margin-top: 3px;"><strong>Q4. Classificação da defesa:</strong> ${escapeHtml(b?.quesito4DefesaTempestiva || paf.classificacaoDefesa)}</div>
      <div style="margin-top: 3px;"><strong>Q5. Representatividade/procuração comprovada?</strong> ${escapeHtml(b?.quesito5RepresentatividadeComprovada || (paf.defesaProcuracaoAnexada ? 'SIM' : 'NAO_APLICA'))}</div>
      <div style="margin-top: 3px;">
        <strong>Q6. Reincidência em 5 anos (60 meses):</strong>
        ${reincidencia.reincidenciaVerificada
          ? `<span style="color: #b91c1c; font-weight: 700;">REINCIDENTE (${reincidencia.quantidadeMultas5Anos} multa(s) — Grau ${reincidencia.grauMulta})</span>`
          : `<span style="color: #047857; font-weight: 700;">PRIMÁRIO (1ª Multa)</span>`}
      </div>
      <div style="margin-top: 3px;"><strong>Q7. Fato regularizado posteriormente?</strong> ${escapeHtml(b?.quesito7FatoRegularizadoPosteriormente || '---')}</div>
      ${b?.resumoInstrucao ? `<div style="margin-top: 6px; padding-top: 6px; border-top: 1px dashed #cbd5e1;"><strong>Observações da Instrução:</strong> ${escapeHtml(b.resumoInstrucao)}</div>` : ''}
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; margin-bottom: 10px; background: #f8fafc; font-size: 9pt;">
      <div style="font-weight: 800; margin-bottom: 6px; text-transform: uppercase;">3. BIFURCAÇÃO DE RITO (ESQUEMA OPERACIONAL PAF DIGITAL)</div>
      <div>${chk(destino === 'AD_REFERENDUM_DIRETORIA')} <strong>Rito 1:</strong> À Diretoria — Homologação "Ad Referendum" (Modelo A — Sem defesa ou intempestiva) + Simples Ciência do Plenário</div>
      <div style="margin-top: 3px;">${chk(destino === 'DIRETORIA_RELATOR')} <strong>Rito 2:</strong> À Diretoria — Designação Direta de Conselheiro Relator (Modelo C — Defesa Tempestiva, sem parecer prévio obrigatório do Jurídico)</div>
      <div style="margin-top: 3px;">${chk(destino === 'PARECER_JURIDICO')} Ao Setor Jurídico — Parecer Jurídico (Opcional / Fluxo Legado)</div>
      <div style="margin-top: 3px;">${chk(destino === 'DILIGENCIA_INTERNA')} Diligência Interna Complementar</div>
      ${b?.observacoesEncaminhamento ? `<div style="margin-top: 4px;"><strong>Nota:</strong> ${escapeHtml(b.observacoesEncaminhamento)}</div>` : ''}
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; font-size: 9pt;">
      <div style="font-weight: 800; margin-bottom: 4px; text-transform: uppercase;">4. DILIGÊNCIAS DIGITAIS SOLICITADAS PELO CONSELHEIRO RELATOR</div>
      ${diligencias.length > 0 ? diligencias.map(d => `
        <div style="margin-top: 6px; padding: 6px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 4px;">
          <div><strong>Destino:</strong> ${escapeHtml(getDiligenciaSetorLabel(d.setorDestino))} &nbsp;|&nbsp; <strong>Status:</strong> ${escapeHtml(d.status)}</div>
          <div><strong>Questionamento (${escapeHtml(d.solicitadoPor)} em ${escapeHtml(d.solicitadoEm)}):</strong> ${escapeHtml(d.questionamento)}</div>
          ${d.respostaTexto ? `<div style="margin-top: 3px; color: #065f46;"><strong>Resposta (${escapeHtml(d.respondidoPor || 'Setor')} em ${escapeHtml(d.respondidoEm || '---')}):</strong> ${escapeHtml(d.respostaTexto)}</div>` : ''}
        </div>
      `).join('') : `
        <div>${chk(b?.diligenciaSolicitada)} Diligência requisitada para: <strong>${escapeHtml(b?.diligenciaDestinoSetor || '---')}</strong></div>
        <div style="margin-top: 4px;"><strong>Objeto / Determinação:</strong> ${escapeHtml(b?.diligenciaMotivo || 'Nenhuma diligência requisitada.')}</div>
        ${b?.diligenciaSolicitadaPor ? `<div style="margin-top: 4px; font-size: 8.5pt; color: #475569;">Solicitado por ${escapeHtml(b.diligenciaSolicitadaPor)} em ${escapeHtml(ymdToBr(b.diligenciaData))}</div>` : ''}
      `}
    </div>
  `;
}

export function buildHtmlModeloC(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  diretoria?: DiretoriaNomesDocs
): string {
  const c = paf.modeloC;
  const diretor = c?.diretorAssinanteNome || diretoria?.presidente || council.presidente || 'Diretoria do Conselho';
  return `
    ${buildCabecalhoConselho(council, 'MODELO C — FOLHA DE DESPACHO (FISCALIZAÇÃO ↔ DIRETORIA / PLENÁRIA)')}
    <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Auto de Infração:</strong> ${escapeHtml(paf.numeroAutoInfracao)} &nbsp;|&nbsp; <strong>Autuado:</strong> ${escapeHtml(paf.empresaRazaoSocial)}</p>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin: 10px 0; font-size: 9.5pt;">
      <div style="font-weight: 800; text-transform: uppercase; color: #1e3a8a; margin-bottom: 6px;">1. REMESSA DA FISCALIZAÇÃO À DIRETORIA</div>
      <div><strong>Data de Envio:</strong> ${escapeHtml(ymdToBr(c?.dataEnvioFiscalizacao) || '---')} &nbsp;|&nbsp; <strong>Responsável:</strong> ${escapeHtml(c?.usuarioEnvioFiscalizacao || paf.instruidoPor || 'Fiscalização')}</div>
      <div style="margin-top: 4px;"><strong>Finalidade:</strong> ${chk(c?.motivoEnvio === 'DESIGNACAO_RELATOR')} Designação de Conselheiro Relator &nbsp;&nbsp; ${chk(c?.motivoEnvio === 'DILIGENCIA')} Baixa em Diligência &nbsp;&nbsp; ${chk(c?.motivoEnvio === 'HOMOLOGACAO')} Homologação</div>
      ${c?.resumoFiscalizacao ? `<p style="margin-top: 6px;">${escapeHtml(c.resumoFiscalizacao)}</p>` : ''}
    </div>

    <div style="border: 1.5px solid #0f172a; border-radius: 6px; padding: 12px; margin: 10px 0; background: #f8fafc; font-size: 9.5pt;">
      <div style="font-weight: 800; text-transform: uppercase; color: #0f172a; margin-bottom: 6px;">2. DESPACHO DA DIRETORIA EXECUTIVA (ART. 9º RES. CFF 566/2012)</div>
      <div>
        ${chk(c?.diretoriaDecisao === 'DESIGNAR_RELATOR')} Designo o(a) Conselheiro(a) Relator(a): <strong>${escapeHtml(c?.conselheiroRelatorNome || paf.conselheiroRelatorNome || '---')}</strong><br/>
        ${chk(c?.diretoriaDecisao === 'BAIXAR_DILIGENCIA')} Baixo o processo em diligência para saneamento prévio.<br/>
        ${chk(c?.diretoriaDecisao === 'REMESSA_PLENARIO')} Encaminho diretamente à Secretaria para inclusão em pauta do Plenário.
      </div>
      ${c?.despachoDiretoriaTexto ? `<p style="margin-top: 8px;"><strong>Determinações:</strong> ${escapeHtml(c.despachoDiretoriaTexto)}</p>` : ''}
      <div style="margin-top: 16px; text-align: center;">
        ${c?.assinaturaDataUrl
          ? `<img src="${c.assinaturaDataUrl}" alt="Assinatura Diretoria" style="max-height: 58px; margin: 0 auto 4px; display: block;" />`
          : ''}
        <div style="width: 260px; border-top: 1px solid #0f172a; margin: 0 auto 4px;"></div>
        <div style="font-weight: 800;">${escapeHtml(diretor)}</div>
        <div style="font-size: 8.5pt; color: #475569;">${escapeHtml(c?.diretorAssinanteCargo || 'Diretoria Executiva')} — ${escapeHtml(council.sigla)}</div>
        <div style="font-size: 8pt; color: #64748b;">Data: ${escapeHtml(ymdToBr(c?.dataDespachoDiretoria) || '---')}</div>
      </div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; font-size: 9pt;">
      <div style="font-weight: 800; text-transform: uppercase; margin-bottom: 4px;">3. RECEBIMENTO / RETORNO À FISCALIZAÇÃO</div>
      <div><strong>Data de Retorno à Fiscalização:</strong> ${escapeHtml(ymdToBr(c?.dataRetornoFiscalizacao || paf.dataRetornoFiscalizacao) || 'Aguardando retorno pós-Plenária')}</div>
    </div>
  `;
}

export function buildHtmlModeloD(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig
): string {
  const d = paf.modeloD;
  const conclusao = d?.votoConclusao || (paf.resultadoJulgamento === 'DEFERIDO' ? 'DEFERIDO' : 'INDEFERIDO');
  return `
    ${buildCabecalhoConselho(council, `MODELO D — FOLHA DE VOTO (${d?.tipoFolha === 'REMIDO' ? 'PROCESSO REMIDO' : 'DEFESA ADMINISTRATIVA'})`)}
    <div style="display: flex; justify-content: space-between; font-size: 9.5pt; margin-bottom: 10px;">
      <span><strong>Voto Nº:</strong> ${escapeHtml(d?.numeroVoto || paf.folhaVotoNumero || '---')}</span>
      <span><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)}</span>
      <span><strong>Auto de Infração:</strong> ${escapeHtml(paf.numeroAutoInfracao)}</span>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #f8fafc; font-size: 9pt; margin-bottom: 10px;">
      <div><strong>Interessado/Autuado:</strong> ${escapeHtml(paf.empresaRazaoSocial)} (CNPJ ${escapeHtml(paf.empresaCnpj)} • Insc. ${escapeHtml(paf.empresaInscricao)})</div>
      <div style="margin-top: 4px;"><strong>Relator(a):</strong> ${escapeHtml(d?.conselheiroRelatorNome || paf.conselheiroRelatorNome || '---')} ${d?.conselheiroRelatorInscricao || paf.conselheiroRelatorInscricao ? `(${escapeHtml(d?.conselheiroRelatorInscricao || paf.conselheiroRelatorInscricao)})` : ''}</div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; margin-bottom: 10px; font-size: 9pt;">
      <div style="font-weight: 800; text-transform: uppercase; margin-bottom: 6px;">1. FUNDAMENTAÇÃO LEGAL VERIFICADA</div>
      <div>${chk(d?.baseArt24Lei3820)} Art. 24 da Lei Federal nº 3.820/1960 (Obrigatoriedade de Assistência Farmacêutica / RT)</div>
      <div style="margin-top: 3px;">${chk(d?.baseResCff566)} Resolução CFF nº 566/2012 (Regulamento do Processo Administrativo Fiscal)</div>
      <div style="margin-top: 3px;">${chk(d?.baseResCff700)} Resolução CFF nº 700/2021 / Normas de Fiscalização</div>
      <div style="margin-top: 3px;">${chk(d?.baseJurisprudenciaSumula)} Jurisprudência / Súmulas e Precedentes Administrativos do CFF</div>
      ${d?.outraFundamentacao ? `<div style="margin-top: 4px;"><strong>Outras disposições:</strong> ${escapeHtml(d.outraFundamentacao)}</div>` : ''}
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 10px; font-size: 9.5pt; line-height: 1.55; text-align: justify;">
      <div style="font-weight: 800; text-transform: uppercase; margin-bottom: 6px;">2. RELATÓRIO E VOTO DO(A) CONSELHEIRO(A) RELATOR(A)</div>
      ${d?.relatorioFatos ? `<p><strong>Relatório:</strong> ${escapeHtml(d.relatorioFatos)}</p>` : ''}
      <p style="margin-top: 6px;"><strong>Fundamentação e Voto:</strong> ${escapeHtml(d?.votoFundamentacao || paf.votoRelatorTexto || '---')}</p>
      <div style="margin-top: 10px; padding: 8px; border: 1.5px solid #0f172a; border-radius: 4px; background: #f8fafc; font-weight: 800;">
        CONCLUSÃO DO VOTO: ${chk(conclusao === 'DEFERIDO')} DEFERIMENTO (Arquivamento) &nbsp;&nbsp;&nbsp; ${chk(conclusao === 'INDEFERIDO')} INDEFERIMENTO (Manutenção do Auto e Aplicação de Multa)
      </div>
      ${conclusao === 'DEFERIDO' && d?.motivoDeferimento ? `<div style="margin-top: 6px;"><strong>Justificativa do Deferimento:</strong> ${escapeHtml(d.motivoDeferimento)}</div>` : ''}
    </div>

    <div style="border: 1px solid #0f172a; border-radius: 6px; padding: 10px; background: #eff6ff; font-size: 9pt;">
      <div style="font-weight: 800; color: #1e3a8a; margin-bottom: 4px;">3. DECLARAÇÃO OBRIGATÓRIA DE NÃO IMPEDIMENTO (ART. 16, § ÚNICO DO REGIMENTO INTERNO)</div>
      <div>
        ${chk(d?.declaracaoNaoImpedimento)} Declaro, sob as penas regimentais e legais, não incorrer em nenhuma das hipóteses de impedimento ou suspeição para relatar e votar no presente Processo Administrativo Fiscal.
      </div>
      <div style="margin-top: 16px; text-align: center;">
        ${d?.assinaturaDataUrl
          ? `<img src="${d.assinaturaDataUrl}" alt="Assinatura Conselheiro Relator" style="max-height: 58px; margin: 0 auto 4px; display: block;" />`
          : ''}
        <div style="width: 280px; border-top: 1px solid #0f172a; margin: 0 auto 4px;"></div>
        <div style="font-weight: 800;">${escapeHtml(d?.conselheiroRelatorNome || paf.conselheiroRelatorNome || 'Conselheiro(a) Relator(a)')}</div>
        <div style="font-size: 8.5pt; color: #475569;">Conselheiro(a) Relator(a) • Data: ${escapeHtml(ymdToBr(d?.dataVoto) || new Date().toLocaleDateString('pt-BR'))}</div>
      </div>
    </div>
  `;
}

export function buildHtmlModeloE(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  diretoria?: DiretoriaNomesDocs
): string {
  const e = paf.modeloE;
  const secretario = e?.secretarioGeralNome || diretoria?.secretarioGeral || council.secretarioGeral || 'Secretaria Geral';
  const presidente = e?.presidenteNome || diretoria?.presidente || council.presidente || 'Presidência';
  const resultado = e?.resultadoPlenario || (paf.resultadoJulgamento === 'DEFERIDO' ? 'DEFERIDO' : 'INDEFERIDO');
  const votacao = e?.tipoVotacao || 'UNANIMIDADE';

  return `
    ${buildCabecalhoConselho(council, 'MODELO E — CERTIDÃO DE ATA DE PLENÁRIA E DESPACHO')}
    <div style="border: 1.5px solid #0f172a; border-radius: 6px; padding: 14px; font-size: 10pt; line-height: 1.65; text-align: justify;">
      <div style="text-align: center; font-weight: 900; font-size: 11pt; margin-bottom: 10px; text-transform: uppercase;">
        CERTIDÃO DE JULGAMENTO EM SESSÃO PLENÁRIA
      </div>
      <p>
        Certifico para os devidos fins legais que, na <strong>${escapeHtml(e?.numeroReuniaoPlenaria || paf.numeroReuniaoPlenaria || '---')}ª Reunião Plenária ${e?.tipoReuniao === 'EXTRAORDINARIA' ? 'Extraordinária' : 'Ordinária'}</strong>
        do <strong>${escapeHtml(council.nomeCompleto)} (${escapeHtml(council.sigla)})</strong>, realizada em <strong>${escapeHtml(ymdToBr(e?.dataReuniao || paf.dataPlenaria) || '---')}</strong>,
        foi apreciado o <strong>PAF nº ${escapeHtml(paf.numeroProcessoFisc)}</strong> (Auto de Infração nº ${escapeHtml(paf.numeroAutoInfracao)}),
        figurando como autuado o estabelecimento <strong>${escapeHtml(paf.empresaRazaoSocial)}</strong> (CNPJ ${escapeHtml(paf.empresaCnpj)} • Insc. ${escapeHtml(paf.empresaInscricao)}).
      </p>
      <p style="margin-top: 8px;">
        Após leitura do relatório e voto do(a) Conselheiro(a) Relator(a) <strong>${escapeHtml(paf.conselheiroRelatorNome || '---')}</strong>,
        o Plenário deliberou por <strong>${votacao === 'UNANIMIDADE' ? 'UNANIMIDADE' : `MAIORIA${e?.placarVotacao ? ` (${escapeHtml(e.placarVotacao)})` : ''}`}</strong>
        pelo <strong>${resultado === 'DEFERIDO' ? 'DEFERIMENTO DA DEFESA (ARQUIVAMENTO)' : 'INDEFERIMENTO DA DEFESA (APLICAÇÃO/MANUTENÇÃO DA PENALIDADE DE MULTA)'}</strong>.
      </p>
      ${e?.votoVencedorResumo ? `<p style="margin-top: 6px;"><strong>Síntese da Deliberação:</strong> ${escapeHtml(e.votoVencedorResumo)}</p>` : ''}
      ${e?.suspensoDiretoriaArt32 || paf.suspensaoDiretoriaArt32?.suspenso ? `
        <div style="margin-top: 10px; padding: 8px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; color: #991b1b; font-size: 9pt;">
          <strong>SUSPENSÃO REGIMENTAL (ART. 32, XXX DO REGIMENTO INTERNO):</strong> Decisão suspensa pela Diretoria para reexame/homologação superior.
          Motivo: ${escapeHtml(e?.suspensaoMotivo || paf.suspensaoDiretoriaArt32?.motivo || '---')}
        </div>
      ` : ''}
      <div style="margin-top: 18px; display: flex; justify-content: space-around; align-items: flex-end; text-align: center; font-size: 9pt;">
        <div style="width: 44%;">
          ${(e?.assinaturaSecretarioDataUrl || council.assinaturaSecretarioGeralUrl)
            ? `<img src="${e?.assinaturaSecretarioDataUrl || council.assinaturaSecretarioGeralUrl}" alt="Assinatura Secretário-Geral" style="max-height: 52px; margin: 0 auto 4px; display: block;" />`
            : ''}
          <div style="border-top: 1px solid #0f172a; padding-top: 4px; font-weight: 800;">${escapeHtml(secretario)}</div>
          <div style="font-size: 8pt; color: #475569;">Secretário(a)-Geral — ${escapeHtml(council.sigla)}</div>
        </div>
        <div style="width: 44%;">
          ${(e?.assinaturaPresidenteDataUrl || council.assinaturaPresidenteUrl)
            ? `<img src="${e?.assinaturaPresidenteDataUrl || council.assinaturaPresidenteUrl}" alt="Assinatura Presidente" style="max-height: 52px; margin: 0 auto 4px; display: block;" />`
            : ''}
          <div style="border-top: 1px solid #0f172a; padding-top: 4px; font-weight: 800;">${escapeHtml(presidente)}</div>
          <div style="font-size: 8pt; color: #475569;">Presidente — ${escapeHtml(council.sigla)}</div>
        </div>
      </div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; margin-top: 12px; background: #f8fafc; font-size: 9pt;">
      <div style="font-weight: 800; margin-bottom: 4px; text-transform: uppercase;">DESPACHO SUBSEQUENTE À FISCALIZAÇÃO</div>
      <div>
        ${resultado === 'DEFERIDO'
          ? '[X] Arquive-se o presente PAF após cientificação do interessado.'
          : '[X] Retorne à Fiscalização para lavratura/expedição da Notificação de Multa com AR (prazo recursal ao CFF de 15 dias).'}
      </div>
    </div>
  `;
}

export function buildHtmlModeloF(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig
): string {
  const f = paf.modeloF;
  const sit = f?.situacaoTriagem || 'SITUACAO_1_TEMPESTIVO_COM_PREPARO';
  const prazoRemessa = f?.prazoRemessaCffDias ?? council.pafPrazoRemessaCffDias ?? 60;
  return `
    ${buildCabecalhoConselho(council, 'MODELO F — CERTIDÃO DE TRIAGEM DE RECURSO ADMINISTRATIVO AO CFF')}
    <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Auto de Infração:</strong> ${escapeHtml(paf.numeroAutoInfracao)} &nbsp;|&nbsp; <strong>Autuado:</strong> ${escapeHtml(paf.empresaRazaoSocial)}</p>

    <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin: 10px 0;">
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 34%;">Juntada do AR / Ciência</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">AR nº ${escapeHtml(paf.arNumeroRegistro || '---')} • Juntada em ${escapeHtml(ymdToBr(f?.dataCienciaAr || paf.arDataJuntada) || '---')}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Protocolo do Recurso ao CFF</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">Protocolo ${escapeHtml(f?.numeroProtocoloRecurso || paf.recursoCffNumeroProtocolo || '---')} em ${escapeHtml(ymdToBr(f?.dataProtocoloRecurso || paf.recursoCffDataProtocolo) || '---')}</td>
      </tr>
      <tr>
        <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Porte de Remessa e Retorno</td>
        <td style="padding: 6px; border: 1px solid #cbd5e1;">${f?.preparoPago || paf.recursoCffPorteRemessaPago ? 'COMPROVADO / PAGO' : 'NÃO RECOLHIDO / PENDENTE'} (Valor: R$ ${Number(f?.valorPreparo ?? paf.recursoCffPorteRemessaValor ?? council.pafValorPorteRemessaCff ?? 93.8).toLocaleString('pt-BR', { minimumFractionDigits: 2 })})</td>
      </tr>
    </table>

    <div style="border: 1.5px solid #0f172a; border-radius: 6px; padding: 12px; font-size: 9.5pt; line-height: 1.6;">
      <div style="font-weight: 800; text-transform: uppercase; margin-bottom: 8px;">ENQUADRAMENTO PROCEDIMENTAL (ART. 14 DA RESOLUÇÃO CFF Nº 566/2012):</div>
      <div style="margin-bottom: 6px;">
        ${chk(sit === 'SITUACAO_1_TEMPESTIVO_COM_PREPARO')} <strong>SITUAÇÃO 1 — Recurso Tempestivo com Preparo Recolhido:</strong>
        Recebo o recurso administrativo e determino a remessa dos autos ao Conselho Federal de Farmácia (CFF) no prazo máximo de <strong>${prazoRemessa} dias</strong> (limite: ${escapeHtml(ymdToBr(f?.prazoRemessaCffLimite || paf.recursoCffPrazoRemessaLimite) || '---')}).
      </div>
      <div style="margin-bottom: 6px;">
        ${chk(sit === 'SITUACAO_2_TEMPESTIVO_SEM_PREPARO')} <strong>SITUAÇÃO 2 — Recurso Tempestivo sem Preparo (Deserto):</strong>
        Recurso não conhecido por ausência de recolhimento do porte de remessa. Encaminhe-se à <strong>Tesouraria (Modelo G)</strong> para cobrança da multa.
      </div>
      <div>
        ${chk(sit === 'SITUACAO_3_INTEMPESTIVO')} <strong>SITUAÇÃO 3 — Recurso Intempestivo:</strong>
        Protocolado após o prazo legal de 15 dias da ciência/AR. Negado seguimento; encaminhe-se à <strong>Tesouraria (Modelo G)</strong> para cobrança da multa.
      </div>
      ${f?.certidaoTexto ? `<p style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1;">${escapeHtml(f.certidaoTexto)}</p>` : ''}
    </div>
  `;
}

export function buildHtmlModeloG(
  paf: ProcessoAdministrativoFiscal,
  council: CouncilConfig,
  diretoria?: DiretoriaNomesDocs
): string {
  const g = paf.modeloG;
  const valorMulta = Number(g?.valorMultaCobrar ?? paf.valorMulta ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
  return `
    ${buildCabecalhoConselho(council, 'MODELO G — DESPACHO DE COBRANÇA E DÍVIDA ATIVA (FISCALIZAÇÃO → TESOURARIA → JURÍDICO)')}
    <p style="font-size: 9.5pt;"><strong>PAF Nº:</strong> ${escapeHtml(paf.numeroProcessoFisc)} &nbsp;|&nbsp; <strong>Auto de Multa Nº:</strong> ${escapeHtml(paf.numeroAutoMulta || '---')} &nbsp;|&nbsp; <strong>Autuado:</strong> ${escapeHtml(paf.empresaRazaoSocial)} (CNPJ ${escapeHtml(paf.empresaCnpj)})</p>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; margin: 10px 0; font-size: 9pt;">
      <div style="font-weight: 800; color: #1e3a8a; text-transform: uppercase; margin-bottom: 4px;">BLOCO 1 — DESPACHO DA FISCALIZAÇÃO À TESOURARIA</div>
      <div><strong>Origem:</strong> ${escapeHtml(g?.origemCobranca || 'Trânsito em Julgado Administrativo')} &nbsp;|&nbsp; <strong>Data:</strong> ${escapeHtml(ymdToBr(g?.dataDespachoFiscalizacao) || '---')}</div>
      <div style="margin-top: 4px;"><strong>Valor da Penalidade a Cobrar:</strong> R$ ${valorMulta} &nbsp;|&nbsp; <strong>Responsável:</strong> ${escapeHtml(g?.fiscalResponsavel || paf.fiscalNome)}</div>
    </div>

    <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; margin: 10px 0; background: #f8fafc; font-size: 9pt;">
      <div style="font-weight: 800; color: #0f172a; text-transform: uppercase; margin-bottom: 4px;">BLOCO 2 — CONTROLE DE COBRANÇA DA TESOURARIA</div>
      <div><strong>Recebido pela Tesouraria em:</strong> ${escapeHtml(ymdToBr(g?.dataRecebimentoTesouraria) || '---')} &nbsp;|&nbsp; <strong>Responsável:</strong> ${escapeHtml(g?.tesoureiroResponsavel || diretoria?.tesoureiro || council.tesoureiro || 'Tesouraria')}</div>
      <div style="margin-top: 4px;"><strong>Boleto/Guia Nº:</strong> ${escapeHtml(g?.boletoNumero || paf.lancamentoFinanceiroId || '---')} &nbsp;|&nbsp; <strong>Vencimento:</strong> ${escapeHtml(ymdToBr(g?.boletoVencimento || paf.boletoDataVencimento) || '---')}</div>
      <div style="margin-top: 6px;">
        <strong>Situação do Débito:</strong>
        ${chk(g?.situacaoPagamento === 'PAGA' || paf.boletoPago)} <strong>PAGA</strong> (Data: ${escapeHtml(ymdToBr(g?.dataPagamento || paf.boletoDataPagamento) || '---')}) &nbsp;&nbsp;&nbsp;
        ${chk(g?.situacaoPagamento === 'NAO_PAGA')} <strong>NÃO PAGA</strong> — Remessa ao Jurídico para Dívida Ativa
      </div>
    </div>

    <div style="border: 1.5px solid #991b1b; border-radius: 6px; padding: 10px; font-size: 9pt;">
      <div style="font-weight: 800; color: #991b1b; text-transform: uppercase; margin-bottom: 4px;">BLOCO 3 — INSCRIÇÃO EM DÍVIDA ATIVA / EXECUÇÃO FISCAL (SETOR JURÍDICO • PRAZO 120 DIAS)</div>
      <div><strong>Encaminhamento ao Jurídico em:</strong> ${escapeHtml(ymdToBr(g?.dataEncaminhamentoJuridico || paf.dataEncaminhamentoDividaAtiva) || '---')} &nbsp;|&nbsp; <strong>Procurador(a):</strong> ${escapeHtml(g?.procuradorResponsavel || 'Procuradoria Jurídica')}</div>
      <div style="margin-top: 4px;"><strong>CDA Nº:</strong> ${escapeHtml(g?.cdaNumero || '---')} &nbsp;|&nbsp; <strong>Data Inscrição Dívida Ativa:</strong> ${escapeHtml(ymdToBr(g?.dataInscricaoDividaAtiva) || '---')}</div>
      <div style="margin-top: 4px;"><strong>Prazo Limite Ajuizamento (120d):</strong> ${escapeHtml(ymdToBr(paf.dataLimiteDividaAtiva) || '---')}</div>
      ${g?.acaoExecucaoNumero ? `<div style="margin-top: 4px;"><strong>Ação de Execução Fiscal Nº:</strong> ${escapeHtml(g.acaoExecucaoNumero)}</div>` : `<div style="margin-top: 4px; color: #b91c1c; font-weight: 700;">Ação de Execução Fiscal ainda não informada (observar limite de 120 dias da CDA).</div>`}
      ${g?.observacoesJuridico ? `<div style="margin-top: 4px;"><strong>Observações:</strong> ${escapeHtml(g.observacoesJuridico)}</div>` : ''}
    </div>
  `;
}

function printCustomHtmlPaf(title: string, subtitle: string, bodyHtml: string, council: CouncilConfig) {
  openDocumentInPrintTab({
    title,
    subtitle,
    councilSigla: council.sigla,
    councilNome: council.nomeCompleto,
    bodyHtml,
    autoPrint: false
  });
}

export function printModeloAPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig, diretoria?: DiretoriaNomesDocs) {
  printCustomHtmlPaf(`Modelo A (Ad Referendum) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloA(paf, council, diretoria), council);
}

export function printModeloBPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig, reincidencia: AnaliseReincidenciaResultado) {
  printCustomHtmlPaf(`Modelo B (Ficha de Instrução) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloB(paf, council, reincidencia), council);
}

export function printModeloCPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig, diretoria?: DiretoriaNomesDocs) {
  printCustomHtmlPaf(`Modelo C (Folha de Despacho) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloC(paf, council, diretoria), council);
}

export function printModeloDPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig) {
  printCustomHtmlPaf(`Modelo D (Folha de Voto) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloD(paf, council), council);
}

export function printModeloEPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig, diretoria?: DiretoriaNomesDocs) {
  printCustomHtmlPaf(`Modelo E (Certidão de Plenária) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloE(paf, council, diretoria), council);
}

export function printModeloFPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig) {
  printCustomHtmlPaf(`Modelo F (Certidão de Recurso) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloF(paf, council), council);
}

export function printModeloGPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig, diretoria?: DiretoriaNomesDocs) {
  printCustomHtmlPaf(`Modelo G (Despacho Cobrança/DA) — PAF ${paf.numeroProcessoFisc}`, paf.empresaRazaoSocial, buildHtmlModeloG(paf, council, diretoria), council);
}

export function printNotificacaoMultaPaf(paf: ProcessoAdministrativoFiscal, council: CouncilConfig) {
  printCustomHtmlPaf(
    `Notificação de Multa — PAF ${paf.numeroProcessoFisc}`,
    paf.empresaRazaoSocial,
    buildHtmlNotificacaoMulta(paf, council),
    council
  );
}

export function printLoteModeloEPauta(
  numeroReuniao: string,
  dataSessao: string,
  pafs: ProcessoAdministrativoFiscal[],
  council: CouncilConfig,
  diretoria?: DiretoriaNomesDocs
) {
  const pages = pafs
    .map(
      (paf, idx) =>
        `<div style="${idx > 0 ? 'page-break-before: always; margin-top: 24px;' : ''}">${buildHtmlModeloE(paf, council, diretoria)}</div>`
    )
    .join('');

  printCustomHtmlPaf(
    `Lote Modelo E — Reunião Plenária nº ${numeroReuniao}`,
    `${pafs.length} certidão(ões) • Sessão de ${ymdToBr(dataSessao)}`,
    pages,
    council
  );
}

export interface ProcessoIntegralPrintParams {
  paf: ProcessoAdministrativoFiscal;
  termo?: TermoFiscalizacao;
  empresa?: Empresa;
  profissionais?: Profissional[];
  council: CouncilConfig;
  reincidencia?: AnaliseReincidenciaResultado | null;
  protocoloDefesa?: ProtocoloProcesso;
  respostaDefesa?: RespostaFormulario;
  diretoriaDocs?: DiretoriaNomesDocs;
}

export function printProcessoIntegralPaf({
  paf,
  termo,
  empresa,
  profissionais = [],
  council,
  reincidencia,
  protocoloDefesa,
  respostaDefesa,
  diretoriaDocs
}: ProcessoIntegralPrintParams) {
  const capaHtml = buildHtmlCapaPAF(paf, council);

  const diasFuncionamentoDefault = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo', 'Feriados'];
  const fichaEmpresaHtml = empresa
    ? `
      <div style="page-break-before: always; margin-top: 24px;">
        ${buildCabecalhoConselho(council, 'FICHA COMPLETA DO ESTABELECIMENTO (CADASTRO PJ)')}
        <div style="margin-bottom: 10px; padding: 10px; border: 1px solid ${empresa.condicao === 'Regular' ? '#86efac' : '#fda4af'}; background: ${empresa.condicao === 'Regular' ? '#f0fdf4' : '#fff1f2'}; border-radius: 6px; font-size: 9pt;">
          <strong>${escapeHtml(empresa.razaoSocial)}</strong> • Inscrição: <strong>${escapeHtml(empresa.inscricao)}</strong> • CNPJ: <strong>${escapeHtml(maskCNPJ(empresa.cnpj))}</strong> • Condição: <strong>${escapeHtml(empresa.condicao)}</strong>${empresa.situacao ? ` • Situação: ${escapeHtml(empresa.situacao)}` : ''}<br/>
          Funcionamento: <strong>${empresa.cargaHorariaFuncionamentoSemanal || 0}h/sem</strong> • Assistência RTs: <strong>${empresa.cargaHorariaAssistenciaSemanal || 0}h/sem</strong><br/>
          <span>${escapeHtml(empresa.justificativaCondicao || (empresa.condicao === 'Regular' ? `O estabelecimento cumpre integralmente as exigências de assistência farmacêutica para ${empresa.cidade}.` : 'Carga horária de assistência farmacêutica insuficiente ou sem farmacêutico RT habilitado.'))}</span>
        </div>

        ${empresa.bloqueado ? `
          <div style="margin-bottom: 10px; padding: 10px; border: 1px solid #f87171; background: #fef2f2; border-radius: 6px; font-size: 9pt; color: #7f1d1d;">
            <strong>ESTABELECIMENTO COM BLOQUEIO CADASTRAL ATIVO</strong><br/>
            Motivo: <strong>${escapeHtml(empresa.motivoBloqueio || 'NÃO INFORMADO')}</strong> • Data: ${escapeHtml(empresa.dataBloqueio || '-')} • Previsão Desbloqueio: ${escapeHtml(empresa.dataDesbloqueioPrevista || 'NÃO INFORMADA')} • Responsável: ${escapeHtml(empresa.usuarioBloqueio || '-')}
            ${empresa.observacoesBloqueio ? `<br/>Justificativa: ${escapeHtml(empresa.observacoesBloqueio)}` : ''}
          </div>
        ` : ''}

        <table style="width: 100%; border-collapse: collapse; font-size: 8.5pt; margin-bottom: 10px;">
          <tr>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 22%;">Nome Fantasia</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; width: 28%;">${escapeHtml(empresa.nomeFantasia || '-')}</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 22%;">Número / Validade CRT</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; width: 28%;">${escapeHtml(empresa.numeroCRT || '-')} (Val: ${escapeHtml(empresa.validadeCRT || '-')})</td>
          </tr>
          <tr>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Ramo / Tipo Estab.</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">${escapeHtml(empresa.tipoEstabelecimento || '-')} / ${escapeHtml(empresa.tipoEmpresa || '-')}</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Processo / Assistência</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">${escapeHtml(empresa.numeroProcesso || '-')} • ${empresa.assistenciaPlena ? 'SIM (COBERTURA INTEGRAL)' : 'PARCIAL'}</td>
          </tr>
          <tr>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Categoria / Natureza</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">${escapeHtml(empresa.categoriaEmpresa || empresa.categoria || '-')} • ${escapeHtml(empresa.naturezaAtividade || 'NÃO INFORMADA')}</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Contato</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">Tel: ${escapeHtml(empresa.telefone || '-')} • E-mail: ${escapeHtml(empresa.email || '-')}</td>
          </tr>
          <tr>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Capital Social</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">R$ ${Number(empresa.capitalSocial || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Parâmetros Fiscais</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">Isento Anuidade: ${empresa.isentoAnuidade ? 'SIM' : 'NÃO'} • Reduzida: ${empresa.anuidadeReduzida ? 'SIM' : 'NÃO'} • Isento Certif.: ${empresa.isentoTaxaCertificado ? 'SIM' : 'NÃO'} • Recadastro: ${empresa.recadastrado ? `SIM (${escapeHtml(empresa.dataRecadastramento || '-')})` : 'NÃO'}</td>
          </tr>
          <tr>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Endereço Completo</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">${escapeHtml(empresa.endereco)}, ${escapeHtml(empresa.bairro)} - ${escapeHtml(empresa.cidade)}/${escapeHtml(empresa.uf)} (CEP: ${escapeHtml(empresa.cep)})${empresa.zona ? ` • Zona: ${escapeHtml(empresa.zona)}` : ''}${empresa.complemento ? ` • Compl: ${escapeHtml(empresa.complemento)}` : ''}</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Plantão / Tolerância</td>
            <td style="padding: 5px; border: 1px solid #cbd5e1;">${escapeHtml(empresa.horarioPlantao || 'NÃO CONFIGURADO')} • Tolerância: ${empresa.horasTolerancia || 0}h</td>
          </tr>
        </table>

        <div style="margin-bottom: 10px;">
          <div style="font-weight: 800; font-size: 8.5pt; text-transform: uppercase; color: #334155; margin-bottom: 4px;">Horário de Funcionamento (${empresa.cargaHorariaFuncionamentoSemanal || 0}h/semana)</div>
          <table style="width: 100%; border-collapse: collapse; font-size: 8pt; text-align: center;">
            <tr style="background: #f1f5f9;">
              ${diasFuncionamentoDefault.map(d => `<th style="padding: 4px; border: 1px solid #cbd5e1;">${escapeHtml(d)}</th>`).join('')}
            </tr>
            <tr>
              ${diasFuncionamentoDefault.map(d => {
                const hf = (empresa.horariosFuncionamento || []).find(h => h.dia.toLowerCase().slice(0, 3) === d.toLowerCase().slice(0, 3));
                const ativo = hf && hf.ativo !== false && (hf.inicio1 || hf.inicio2);
                const label = ativo
                  ? [hf?.inicio1 && hf?.fim1 ? `${hf.inicio1}-${hf.fim1}` : '', hf?.inicio2 && hf?.fim2 ? `${hf.inicio2}-${hf.fim2}` : ''].filter(Boolean).join('<br/>')
                  : 'FECHADO';
                return `<td style="padding: 4px; border: 1px solid #cbd5e1;">${label}</td>`;
              }).join('')}
            </tr>
          </table>
        </div>

        <div style="margin-bottom: 10px;">
          <div style="font-weight: 800; font-size: 8.5pt; text-transform: uppercase; color: #334155; margin-bottom: 4px;">Quadro de Farmacêuticos &amp; Assistência Técnica (${empresa.responsaveisTecnicos?.length || 0})</div>
          ${(!empresa.responsaveisTecnicos || empresa.responsaveisTecnicos.length === 0)
            ? '<div style="font-size: 8.5pt; color: #b91c1c; font-weight: 700;">ESTABELECIMENTO SEM RESPONSÁVEL TÉCNICO VINCULADO.</div>'
            : `<table style="width: 100%; border-collapse: collapse; font-size: 8pt;">
                <thead>
                  <tr style="background: #f1f5f9;">
                    <th style="padding: 4px; border: 1px solid #cbd5e1; text-align: left;">Profissional / Inscrição</th>
                    <th style="padding: 4px; border: 1px solid #cbd5e1; text-align: left;">Função / Vínculo</th>
                    <th style="padding: 4px; border: 1px solid #cbd5e1; text-align: left;">CH Semanal</th>
                    <th style="padding: 4px; border: 1px solid #cbd5e1; text-align: left;">Horários de Assistência</th>
                  </tr>
                </thead>
                <tbody>
                  ${empresa.responsaveisTecnicos.map(rt => {
                    const prof = profissionais.find(p => p.id === rt.profissionalId || p.inscricao === rt.profissionalInscricao);
                    const bloqueadoOuImpedido = Boolean(prof && (prof.bloqueado || (prof.situacao && prof.situacao !== 'Ativo' && prof.situacao !== 'Regular')));
                    const diasRt = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(dia => {
                      const h = rt.horarios?.find(item => item.dia.toLowerCase().startsWith(dia.toLowerCase()));
                      return h && h.ativo !== false && h.inicio1 ? `${dia}: ${h.inicio1}-${h.fim1}` : null;
                    }).filter(Boolean).join(' • ');
                    return `
                      <tr>
                        <td style="padding: 4px; border: 1px solid #cbd5e1;"><strong>${escapeHtml(rt.profissionalNome)}</strong><br/>Insc: ${escapeHtml(rt.profissionalInscricao)}${bloqueadoOuImpedido ? ' <strong style="color:#b91c1c;">[BLOQUEADO/IMPEDIDO]</strong>' : ''}</td>
                        <td style="padding: 4px; border: 1px solid #cbd5e1;">${escapeHtml(rt.cargo)} • ${escapeHtml(rt.situacaoVinculo || 'CTPS')}</td>
                        <td style="padding: 4px; border: 1px solid #cbd5e1;">${bloqueadoOuImpedido ? '0h (Não computada)' : `${rt.cargaHorariaSemanal}h/sem`}</td>
                        <td style="padding: 4px; border: 1px solid #cbd5e1;">${escapeHtml(diasRt || 'Conforme cadastro')}</td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>`}
        </div>

        <div style="margin-bottom: 10px;">
          <div style="font-weight: 800; font-size: 8.5pt; text-transform: uppercase; color: #334155; margin-bottom: 4px;">Quadro de Sócios e Administradores (${empresa.socios?.length || 0})</div>
          ${(!empresa.socios || empresa.socios.length === 0)
            ? '<div style="font-size: 8.5pt; color: #64748b;">Nenhum sócio informado.</div>'
            : `<ul style="margin: 0; padding-left: 18px; font-size: 8.5pt;">${empresa.socios.map(s => `<li><strong>${escapeHtml(s.nome)}</strong> • CPF: ${escapeHtml(maskCPF(s.cpf))} • Tipo: ${escapeHtml(s.tipo)} • Participação: ${s.participacaoPct}%</li>`).join('')}</ul>`}
        </div>
      </div>
    `
    : '';

  // Teor integral do Auto de Infração / Termo de Inspeção
  const autuacaoFlags: string[] = [];
  if (termo?.autuacaoSemRt) autuacaoFlags.push('Estabelecimento sem Responsável Técnico');
  if (termo?.autuacaoAusente) autuacaoFlags.push('Ausência de RT no momento da inspeção');
  if (termo?.autuacaoChi) autuacaoFlags.push('Carga horária / Assistência insuficiente');
  if (termo?.autuacaoSemSubstituto) autuacaoFlags.push('Sem farmacêutico substituto');
  if (termo?.autuacaoIlegal) autuacaoFlags.push('Exercício irregular / ilegal');
  if (termo?.autuacaoPrivativas) autuacaoFlags.push('Atividades privativas sem assistência');

  const infracoes = [
    ...(termo?.infracoesIdentificadas || []),
    ...(termo?.irregularidadesConstatadas || []),
    ...(paf.motivosInfracao || [])
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);

  const artigos = (termo?.artigosIncorridos || []).filter(Boolean);

  const fotosAuto = [
    ...(termo?.fotosComprovantes || []),
    ...(termo?.fotoEvidencias || [])
  ].filter(Boolean);

  const docsVerificados = termo?.documentosVerificados
    ? Object.entries(termo.documentosVerificados)
        .filter(([, val]) => val !== undefined)
        .map(([k, val]) => `${escapeHtml(k)}: <strong>${val ? 'Sim' : 'Não'}</strong>`)
        .join(' • ')
    : '';

  const teorAutoHtml = `
    <div style="page-break-before: always; margin-top: 24px;">
      ${buildCabecalhoConselho(council, '1. TEOR INTEGRAL DO AUTO DE INFRAÇÃO E TERMO DE INSPEÇÃO')}
      <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 10px;">
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 28%;">Auto de Infração / Termo</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">AI nº <strong>${escapeHtml(termo?.numeroAutoInfracao || paf.numeroAutoInfracao || '---')}</strong> • Termo nº <strong>${escapeHtml(termo?.numeroTermo || paf.numeroTermo || '---')}</strong></td>
        </tr>
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Data / Hora / Fiscal</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(termo?.dataFiscalizacao || paf.dataInfracao)} ${termo?.horaFiscalizacao ? `às ${escapeHtml(termo.horaFiscalizacao)}` : ''} • Fiscal: ${escapeHtml(termo?.fiscalNome || paf.fiscalNome)} (Mat. ${escapeHtml(termo?.fiscalMatricula || paf.fiscalMatricula || '---')})</td>
        </tr>
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Situação / Presença de RT</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">
            Estabelecimento: <strong>${escapeHtml(termo?.encontrava || 'Aberta')}</strong> ${termo?.motivoFechada ? `(${escapeHtml(termo.motivoFechada)})` : ''} •
            RT: <strong>${escapeHtml(termo?.rtSituacao || (termo?.presencaRT ? 'Presente' : 'Ausente / Conforme Auto'))}</strong>
            ${termo?.rtNomePresente || termo?.rtPresenteNome || paf.rtNome ? ` (${escapeHtml(termo?.rtNomePresente || termo?.rtPresenteNome || paf.rtNome)})` : ''}
            ${termo?.motivoAusenciaRT ? `<br/>Motivo da ausência: ${escapeHtml(termo.motivoAusenciaRT)}` : ''}
          </td>
        </tr>
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Natureza / Enquadramento</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">
            <strong>${escapeHtml(paf.naturezaInfracao)}</strong>
            ${autuacaoFlags.length > 0 ? `<br/>Ocorrências: ${autuacaoFlags.map(escapeHtml).join('; ')}` : ''}
            ${infracoes.length > 0 ? `<br/>Infrações: ${infracoes.map(escapeHtml).join('; ')}` : ''}
            ${artigos.length > 0 ? `<br/>Base Legal: ${artigos.map(escapeHtml).join(', ')}` : ''}
          </td>
        </tr>
        ${docsVerificados ? `
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Documentos Verificados</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">${docsVerificados}</td>
        </tr>` : ''}
      </table>

      <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; background: #ffffff; font-size: 9.5pt; line-height: 1.55; margin-bottom: 10px;">
        <div style="font-weight: 800; text-transform: uppercase; font-size: 8.5pt; color: #334155; margin-bottom: 4px;">Relato Integral da Fiscalização (Teor do Auto)</div>
        <p>${escapeHtml(termo?.relatoFiscal || termo?.observacao || termo?.outrasObservacoesGerais || 'Auto lavrado conforme capitulação registrada nos autos.')}</p>
        ${termo?.autuacaoOutrasObservacoes ? `<p style="margin-top: 6px;"><strong>Observações da Autuação:</strong> ${escapeHtml(termo.autuacaoOutrasObservacoes)}</p>` : ''}
        ${termo?.orientacoesFiscais ? `<p style="margin-top: 6px;"><strong>Orientações Fiscais:</strong> ${escapeHtml(termo.orientacoesFiscais)}</p>` : ''}
        ${termo?.notificacaoTexto ? `<p style="margin-top: 6px;"><strong>Notificação:</strong> ${escapeHtml(termo.notificacaoTexto)}</p>` : ''}
        ${termo?.recusaAssinatura ? `<p style="margin-top: 6px; color: #b91c1c;"><strong>Recusa de Assinatura pelo Notificado:</strong> ${escapeHtml(termo.motivoRecusa || termo.observacaoRecusa || 'Recusou assinar o termo.')}</p>` : ''}
      </div>

      ${fotosAuto.length > 0 ? `
      <div style="margin-top: 10px;">
        <div style="font-weight: 800; font-size: 8.5pt; color: #334155; text-transform: uppercase; margin-bottom: 6px;">Evidências Fotográficas do Auto (${fotosAuto.length})</div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px;">
          ${fotosAuto.slice(0, 8).map((src, i) => `<img src="${src}" alt="Evidência ${i + 1}" style="max-height: 150px; border: 1px solid #cbd5e1; border-radius: 4px;" />`).join('')}
        </div>
      </div>` : ''}
    </div>
  `;

  // Defesa Administrativa + Respostas + Relação de Anexos
  const anexosMap = new Map<string, { nome: string; tipo?: string; tamanho?: number }>();
  for (const ax of paf.defesaAnexos || []) {
    anexosMap.set(`${ax.nome}::${ax.url || ''}`, ax);
  }
  for (const peca of paf.pecasProcessuais || []) {
    if (peca.codigoAnexo === 'ANEXO I' && Array.isArray(peca.anexosArquivos)) {
      for (const ax of peca.anexosArquivos) {
        anexosMap.set(`${ax.nome}::${ax.url || ''}`, ax);
      }
    }
  }
  for (const ax of protocoloDefesa?.anexosDetalhados || []) {
    anexosMap.set(`${ax.nome}::${ax.url || ''}`, ax);
  }
  for (const ax of respostaDefesa?.anexos || []) {
    anexosMap.set(`${ax.nome}::${ax.url || ''}`, ax);
  }
  const todosAnexos = Array.from(anexosMap.values());

  const camposForm = respostaDefesa?.respostas || respostaDefesa?.dadosCampos || protocoloDefesa?.conteudoCompletoFormulario || {};
  const camposExtrasHtml = Object.entries(camposForm)
    .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '' && typeof v !== 'object')
    .map(([k, v]) => `<div><strong>${escapeHtml(k)}:</strong> ${escapeHtml(String(v))}</div>`)
    .join('');

  const defesaHtml = `
    <div style="page-break-before: always; margin-top: 24px;">
      ${buildCabecalhoConselho(council, '2. DEFESA ADMINISTRATIVA (ANEXO I) E ANEXOS COMPROBATÓRIOS')}
      <table style="width: 100%; border-collapse: collapse; font-size: 9pt; margin-bottom: 10px;">
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700; width: 28%;">Classificação / Prazo</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;"><strong>${escapeHtml(paf.classificacaoDefesa)}</strong> • Prazo de defesa: ${escapeHtml(ymdToBr(paf.dataInicioPrazoDefesa))} a ${escapeHtml(ymdToBr(paf.dataFimPrazoDefesa))}</td>
        </tr>
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Protocolo da Defesa</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.defesaProtocoloNumero || protocoloDefesa?.numeroProtocolo || 'Não protocolada')} ${paf.defesaDataProtocolo ? `em ${escapeHtml(ymdToBr(paf.defesaDataProtocolo))}` : ''}</td>
        </tr>
        <tr>
          <td style="padding: 6px; border: 1px solid #cbd5e1; background: #f8fafc; font-weight: 700;">Representante / Procuração</td>
          <td style="padding: 6px; border: 1px solid #cbd5e1;">${escapeHtml(paf.defesaRepresentanteLegal || '---')} • Procuração anexada: <strong>${paf.defesaProcuracaoAnexada ? 'Sim' : 'Não'}</strong></td>
        </tr>
      </table>

      <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; font-size: 9.5pt; line-height: 1.55; margin-bottom: 10px;">
        <div style="font-weight: 800; text-transform: uppercase; font-size: 8.5pt; color: #334155; margin-bottom: 4px;">Razões de Fato e de Direito</div>
        <p>${escapeHtml(paf.defesaMotivosFatoDireito || 'Nenhuma defesa administrativa registrada até o momento.')}</p>
        ${paf.defesaPedidoDiligencias ? `<p style="margin-top: 8px;"><strong>Pedidos / Diligências Requeridas:</strong> ${escapeHtml(paf.defesaPedidoDiligencias)}</p>` : ''}
        ${camposExtrasHtml ? `<div style="margin-top: 8px; padding-top: 8px; border-top: 1px dashed #cbd5e1; font-size: 8.5pt;">${camposExtrasHtml}</div>` : ''}
      </div>

      <div style="border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; font-size: 9pt;">
        <div style="font-weight: 800; text-transform: uppercase; font-size: 8.5pt; color: #334155; margin-bottom: 4px;">Anexos da Defesa (${todosAnexos.length})</div>
        ${todosAnexos.length === 0
          ? '<div style="color: #64748b;">Nenhum arquivo anexo juntado à defesa.</div>'
          : `<ul style="margin: 0; padding-left: 18px;">${todosAnexos.map(ax => `<li><strong>${escapeHtml(ax.nome)}</strong> (${escapeHtml(ax.tipo || 'Arquivo')})</li>`).join('')}</ul>`}
      </div>
    </div>
  `;

  const instrucaoHtml = reincidencia
    ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloB(paf, council, reincidencia)}</div>`
    : '';

  const modelosHtml = [
    paf.modeloA ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloA(paf, council, diretoriaDocs)}</div>` : '',
    paf.modeloC ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloC(paf, council, diretoriaDocs)}</div>` : '',
    paf.modeloD ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloD(paf, council)}</div>` : '',
    paf.modeloE ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloE(paf, council, diretoriaDocs)}</div>` : '',
    paf.modeloF ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloF(paf, council)}</div>` : '',
    paf.modeloG ? `<div style="page-break-before: always; margin-top: 24px;">${buildHtmlModeloG(paf, council, diretoriaDocs)}</div>` : ''
  ].filter(Boolean).join('');

  const tramitacoesHtml = `
    <div style="page-break-before: always; margin-top: 24px;">
      ${buildCabecalhoConselho(council, 'HISTÓRICO COMPLETO DE MOVIMENTAÇÕES')}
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
    title: `Processo Integral PAF ${paf.numeroProcessoFisc}`,
    subtitle: `AI ${paf.numeroAutoInfracao} • ${paf.empresaRazaoSocial}`,
    councilSigla: council.sigla,
    councilNome: council.nomeCompleto,
    bodyHtml: capaHtml + fichaEmpresaHtml + teorAutoHtml + defesaHtml + instrucaoHtml + modelosHtml + tramitacoesHtml,
    autoPrint: false
  });
}

export { buildCabecalhoConselho, escapeHtml };

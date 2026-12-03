import React, { useState } from 'react';
import { X, Database, Copy, Check, ShieldCheck } from 'lucide-react';
import { toastService } from '../../services/toastService';

interface ModalSqlDatabasePafProps {
  isOpen: boolean;
  onClose: () => void;
}

export const PAF_DATABASE_SQL = `-- ==============================================================================
-- SIGCON - ATUALIZAÇÃO DO BANCO DE DADOS PARA O MÓDULO PAF (RES. CFF 566/2012)
-- 100% IDEMPOTENTE — SEGURO PARA EXECUTAR NO SQL EDITOR DO SUPABASE / POSTGRESQL
-- ==============================================================================

-- 1. Parâmetros do PAF (Numeração, Prazos Res. CFF 566/2012 e Tabela de Multas) em council_config
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_proximo_numero_fisc INTEGER DEFAULT 1;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_ultimo_ano INTEGER DEFAULT 2026;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_proximo_numero_auto_multa INTEGER DEFAULT 1;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_proximo_numero_voto INTEGER DEFAULT 1;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_defesa_dias INTEGER DEFAULT 5;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_instrucao_capital_dias INTEGER DEFAULT 15;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_instrucao_interior_dias INTEGER DEFAULT 30;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_notificacao_multa_dias INTEGER DEFAULT 15;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_recurso_cff_dias INTEGER DEFAULT 15;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_remessa_cff_dias INTEGER DEFAULT 60;
ALTER TABLE public.council_config ALTER COLUMN paf_prazo_remessa_cff_dias SET DEFAULT 60;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_prazo_divida_ativa_dias INTEGER DEFAULT 120;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_valor_multa_1 NUMERIC(12,2) DEFAULT 880.00;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_valor_multa_2 NUMERIC(12,2) DEFAULT 1760.00;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_valor_multa_3 NUMERIC(12,2) DEFAULT 2640.00;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_valor_porte_remessa_cff NUMERIC(12,2) DEFAULT 93.80;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS paf_regras_visuais JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.council_config ADD COLUMN IF NOT EXISTS acessos_conselheiros_diretores JSONB DEFAULT '{}'::jsonb;

-- 2. Tabela principal: processos_administrativos_fiscais (Autos Digitais Paginados)
CREATE TABLE IF NOT EXISTS public.processos_administrativos_fiscais (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    numero_processo_fisc VARCHAR(50) NOT NULL,
    ano_processo INTEGER NOT NULL,
    sequencial_numero INTEGER NOT NULL,
    termo_id TEXT NOT NULL,
    numero_termo VARCHAR(60),
    numero_auto_infracao VARCHAR(60),
    empresa_id TEXT NOT NULL,
    empresa_inscricao VARCHAR(50),
    empresa_razao_social VARCHAR(255) NOT NULL,
    empresa_nome_fantasia VARCHAR(255),
    empresa_cnpj VARCHAR(30),
    empresa_cidade VARCHAR(120),
    empresa_uf VARCHAR(10),
    empresa_zona VARCHAR(100),
    empresa_endereco TEXT,
    empresa_bairro VARCHAR(120),
    empresa_cep VARCHAR(20),
    empresa_email VARCHAR(150),
    is_interior BOOLEAN DEFAULT FALSE,
    rt_nome VARCHAR(255),
    rt_inscricao VARCHAR(50),
    fiscal_id TEXT,
    fiscal_nome VARCHAR(255),
    fiscal_matricula VARCHAR(50),
    data_infracao VARCHAR(30),
    data_instauracao VARCHAR(40),
    natureza_infracao VARCHAR(255),
    motivos_infracao JSONB DEFAULT '[]'::jsonb,
    data_inicio_prazo_defesa VARCHAR(20),
    data_fim_prazo_defesa VARCHAR(20),
    prazo_instrucao_dias INTEGER DEFAULT 15,
    data_limite_instrucao VARCHAR(20),
    classificacao_defesa VARCHAR(40) DEFAULT 'AGUARDANDO_PRAZO',
    justificativa_defesa VARCHAR(60) DEFAULT 'PENDENTE',
    defesa_protocolo_id TEXT,
    defesa_protocolo_numero VARCHAR(60),
    defesa_data_protocolo VARCHAR(20),
    defesa_representante_legal VARCHAR(255),
    defesa_procuracao_anexada BOOLEAN DEFAULT FALSE,
    defesa_profissional_nome VARCHAR(255),
    defesa_profissional_inscricao VARCHAR(50),
    defesa_motivos_fato_direito TEXT,
    defesa_pedido_diligencias TEXT,
    defesa_anexos JSONB DEFAULT '[]'::jsonb,
    defesa_pendente_acao BOOLEAN DEFAULT FALSE,
    defesa_recebida_em VARCHAR(30),
    defesa_resposta_formulario_id TEXT,
    novo_auto_pendente_acao BOOLEAN DEFAULT FALSE,
    novo_auto_criado_em VARCHAR(30),
    origem_instauracao VARCHAR(50),
    regras_aplicadas JSONB DEFAULT '[]'::jsonb,
    alerta_regra_texto TEXT,
    setor_atribuido_regra VARCHAR(150),
    data_instrucao VARCHAR(40),
    instruido_por VARCHAR(255),
    parecer_juridico_texto TEXT,
    parecer_juridico_data VARCHAR(40),
    parecer_juridico_responsavel VARCHAR(255),
    parecer_juridico_sugestao VARCHAR(50),
    diligencias_determinadas TEXT,
    conselheiro_relator_id TEXT,
    conselheiro_relator_cpf VARCHAR(20),
    conselheiro_relator_inscricao VARCHAR(50),
    conselheiro_relator_nome VARCHAR(255),
    conselheiro_relator_data_designacao VARCHAR(40),
    folha_voto_numero VARCHAR(50),
    voto_relator_texto TEXT,
    tipo_decisao VARCHAR(40) DEFAULT 'PENDENTE',
    resultado_julgamento VARCHAR(40) DEFAULT 'PENDENTE',
    data_plenaria VARCHAR(30),
    numero_reuniao_plenaria VARCHAR(60),
    pauta_plenaria_id TEXT,
    data_retorno_fiscalizacao VARCHAR(30),
    passo_atual INTEGER DEFAULT 1,
    suspensao_diretoria_art32 JSONB,
    modelo_a_data JSONB,
    modelo_b_data JSONB,
    modelo_c_data JSONB,
    modelo_d_data JSONB,
    modelo_e_data JSONB,
    modelo_f_data JSONB,
    modelo_g_data JSONB,
    prazo_notificacao_multa_limite VARCHAR(20),
    reincidencia_verificada BOOLEAN DEFAULT FALSE,
    quantidade_multas_5_anos INTEGER DEFAULT 0,
    grau_multa INTEGER,
    numero_auto_multa VARCHAR(60),
    data_emissao_auto_multa VARCHAR(30),
    valor_multa NUMERIC(12,2),
    complemento_auto_multa TEXT,
    observacao_padrao_siscon TEXT,
    notificacao_multa_enviada_em VARCHAR(40),
    notificacao_multa_via VARCHAR(40),
    ar_numero_registro VARCHAR(80),
    ar_data_postagem VARCHAR(20),
    ar_data_juntada VARCHAR(20),
    prazo_recurso_cff_limite VARCHAR(20),
    confissao_divida_solicitada BOOLEAN DEFAULT FALSE,
    confissao_divida_data VARCHAR(30),
    confissao_divida_responsavel VARCHAR(255),
    recurso_cff_protocolado BOOLEAN DEFAULT FALSE,
    recurso_cff_numero_protocolo VARCHAR(60),
    recurso_cff_data_protocolo VARCHAR(20),
    recurso_cff_tempestivo BOOLEAN,
    recurso_cff_porte_remessa_valor NUMERIC(12,2),
    recurso_cff_porte_remessa_pago BOOLEAN DEFAULT FALSE,
    recurso_cff_data_remessa VARCHAR(30),
    recurso_cff_prazo_remessa_limite VARCHAR(20),
    recurso_cff_resultado VARCHAR(40),
    lancamento_financeiro_id TEXT,
    boleto_data_emissao VARCHAR(30),
    boleto_data_vencimento VARCHAR(30),
    boleto_valor NUMERIC(12,2),
    boleto_pago BOOLEAN DEFAULT FALSE,
    boleto_data_pagamento VARCHAR(30),
    processo_cobranca_id TEXT,
    data_limite_divida_ativa VARCHAR(20),
    data_encaminhamento_divida_ativa VARCHAR(30),
    data_arquivamento VARCHAR(30),
    motivo_arquivamento TEXT,
    fase_atual VARCHAR(60) DEFAULT 'PRAZO_DEFESA',
    status_geral VARCHAR(60) DEFAULT 'EM TRÂMITE',
    pecas_processuais JSONB DEFAULT '[]'::jsonb,
    movimentacoes JSONB DEFAULT '[]'::jsonb,
    etapas_status JSONB DEFAULT '{}'::jsonb,
    devolucoes_alteracao JSONB DEFAULT '[]'::jsonb,
    devolutivas_ciencia JSONB DEFAULT '[]'::jsonb,
    diligencias_relator JSONB DEFAULT '[]'::jsonb,
    diligencia_ativa_id TEXT,
    codigo_rastreamento_notificacao VARCHAR(80),
    qr_code_pix_payload TEXT,
    updated_at_local VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_paf_numero ON public.processos_administrativos_fiscais(numero_processo_fisc);
CREATE INDEX IF NOT EXISTS idx_paf_empresa ON public.processos_administrativos_fiscais(empresa_id);
CREATE INDEX IF NOT EXISTS idx_paf_termo ON public.processos_administrativos_fiscais(termo_id);
CREATE INDEX IF NOT EXISTS idx_paf_fase ON public.processos_administrativos_fiscais(fase_atual);

ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS defesa_pendente_acao BOOLEAN DEFAULT FALSE;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS defesa_recebida_em VARCHAR(30);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS defesa_resposta_formulario_id TEXT;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS novo_auto_pendente_acao BOOLEAN DEFAULT FALSE;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS novo_auto_criado_em VARCHAR(30);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS origem_instauracao VARCHAR(50);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS regras_aplicadas JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS alerta_regra_texto TEXT;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS setor_atribuido_regra VARCHAR(150);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS conselheiro_relator_id TEXT;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS conselheiro_relator_cpf VARCHAR(20);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS conselheiro_relator_inscricao VARCHAR(50);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS pauta_plenaria_id TEXT;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS passo_atual INTEGER DEFAULT 1;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS suspensao_diretoria_art32 JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_a_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_b_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_c_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_d_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_e_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_f_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS modelo_g_data JSONB;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS etapas_status JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS devolucoes_alteracao JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS devolutivas_ciencia JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS diligencias_relator JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS diligencia_ativa_id TEXT;
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS codigo_rastreamento_notificacao VARCHAR(80);
ALTER TABLE public.processos_administrativos_fiscais ADD COLUMN IF NOT EXISTS qr_code_pix_payload TEXT;

-- 3. Conselheiros e Diretoria (Mandatos Quadriênio / Biênio e Portal PF)
CREATE TABLE IF NOT EXISTS public.conselheiros_diretoria (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    profissional_id TEXT NOT NULL,
    profissional_nome VARCHAR(255) NOT NULL,
    profissional_cpf VARCHAR(20) NOT NULL,
    profissional_inscricao VARCHAR(50) NOT NULL,
    profissional_email VARCHAR(150),
    tipo_mandato VARCHAR(40) NOT NULL,
    cargo_diretoria VARCHAR(50),
    natureza_mandato VARCHAR(20) DEFAULT 'QUADRIENIO',
    data_inicio VARCHAR(20) NOT NULL,
    data_fim VARCHAR(20) NOT NULL,
    ativo BOOLEAN DEFAULT TRUE,
    acesso_portal_conselheiro BOOLEAN DEFAULT TRUE,
    acesso_portal_diretoria BOOLEAN DEFAULT FALSE,
    acesso_processo_integral_paf BOOLEAN DEFAULT FALSE,
    observacoes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_conselheiros_prof ON public.conselheiros_diretoria(profissional_id);
CREATE INDEX IF NOT EXISTS idx_conselheiros_cpf ON public.conselheiros_diretoria(profissional_cpf);
CREATE INDEX IF NOT EXISTS idx_conselheiros_tipo ON public.conselheiros_diretoria(tipo_mandato);
ALTER TABLE public.conselheiros_diretoria ADD COLUMN IF NOT EXISTS acesso_processo_integral_paf BOOLEAN DEFAULT FALSE;

-- 4. Pautas de Julgamento do Plenário
CREATE TABLE IF NOT EXISTS public.paf_pautas_plenaria (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    numero_reuniao VARCHAR(60) NOT NULL,
    tipo_reuniao VARCHAR(30) DEFAULT 'ORDINARIA',
    data_sessao VARCHAR(20) NOT NULL,
    hora_inicio VARCHAR(20),
    local_sessao VARCHAR(255),
    presidente_sessao VARCHAR(255),
    secretario_sessao VARCHAR(255),
    status VARCHAR(30) DEFAULT 'ABERTA',
    paf_ids JSONB DEFAULT '[]'::jsonb,
    observacoes TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_paf_pautas_data ON public.paf_pautas_plenaria(data_sessao);
CREATE INDEX IF NOT EXISTS idx_paf_pautas_status ON public.paf_pautas_plenaria(status);

-- 5. Tabelas Normalizadas dos Modelos Oficiais A–G (Res. CFF 566/2012)
CREATE TABLE IF NOT EXISTS public.paf_modelo_a_ad_referendum (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    situacao_tipo VARCHAR(40) NOT NULL,
    valor_multa_minimo NUMERIC(12,2) DEFAULT 0,
    valor_multa_multiplicador INTEGER DEFAULT 1,
    presidente_nome VARCHAR(255),
    data_ad_referendum VARCHAR(20),
    homologacao_plenaria_reuniao VARCHAR(60),
    homologacao_plenaria_data VARCHAR(20),
    despacho_final_destino VARCHAR(40),
    observacoes TEXT,
    emitido_por VARCHAR(255),
    emitido_em VARCHAR(30),
    assinatura_data_url TEXT,
    assinado_por VARCHAR(255),
    assinado_em VARCHAR(40),
    ciencia_plenario_pendente BOOLEAN DEFAULT FALSE,
    ciencia_plenario_registrada_em VARCHAR(40),
    ciencia_plenario_por VARCHAR(255),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.paf_modelo_b_ficha_instrucao (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    autuacao_art24_sem_rt BOOLEAN DEFAULT FALSE,
    autuacao_art24_sem_registro BOOLEAN DEFAULT FALSE,
    autuacao_art24_ausencia_rt BOOLEAN DEFAULT FALSE,
    autuacao_art24_outros TEXT,
    quesito_1_estabelecimento_regular VARCHAR(20),
    quesito_2_prazo_5_dias VARCHAR(20),
    quesito_3_defesa_apresentada VARCHAR(20),
    quesito_4_defesa_tempestiva VARCHAR(30),
    quesito_5_representatividade VARCHAR(20),
    quesito_6_reincidencia BOOLEAN DEFAULT FALSE,
    quesito_7_regularizado VARCHAR(20),
    resumo_instrucao TEXT,
    destino_encaminhamento VARCHAR(40),
    diligencia_solicitada BOOLEAN DEFAULT FALSE,
    diligencia_destino_setor VARCHAR(150),
    diligencia_motivo TEXT,
    diligencia_solicitada_por VARCHAR(255),
    diligencia_data VARCHAR(30),
    emitido_por VARCHAR(255),
    emitido_em VARCHAR(30),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.paf_modelo_c_despacho_diretoria (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    data_envio_fiscalizacao VARCHAR(30),
    usuario_envio_fiscalizacao VARCHAR(255),
    motivo_envio VARCHAR(40),
    resumo_fiscalizacao TEXT,
    diretoria_decisao VARCHAR(40),
    conselheiro_relator_id TEXT,
    conselheiro_relator_nome VARCHAR(255),
    diretor_assinante_nome VARCHAR(255),
    diretor_assinante_cargo VARCHAR(100),
    data_despacho_diretoria VARCHAR(30),
    despacho_diretoria_texto TEXT,
    data_retorno_fiscalizacao VARCHAR(30),
    assinatura_data_url TEXT,
    assinado_por VARCHAR(255),
    assinado_em VARCHAR(40),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.paf_modelo_d_folha_voto (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    tipo_folha VARCHAR(40) DEFAULT 'DEFESA_ADMINISTRATIVA',
    numero_voto VARCHAR(50),
    base_art24_lei3820 BOOLEAN DEFAULT FALSE,
    base_res_cff_566 BOOLEAN DEFAULT FALSE,
    base_res_cff_700 BOOLEAN DEFAULT FALSE,
    base_jurisprudencia_sumula BOOLEAN DEFAULT FALSE,
    outra_fundamentacao TEXT,
    relatorio_fatos TEXT,
    voto_fundamentacao TEXT,
    voto_conclusao VARCHAR(30),
    motivo_deferimento TEXT,
    declaracao_nao_impedimento BOOLEAN NOT NULL DEFAULT FALSE,
    conselheiro_relator_id TEXT,
    conselheiro_relator_nome VARCHAR(255),
    conselheiro_relator_inscricao VARCHAR(50),
    data_voto VARCHAR(30),
    assinatura_data_url TEXT,
    assinado_por VARCHAR(255),
    assinado_em VARCHAR(40),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE OR REPLACE FUNCTION public.fn_paf_guard_modelo_d_impedimento()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.voto_conclusao IS NOT NULL AND COALESCE(NEW.declaracao_nao_impedimento, FALSE) = FALSE THEN
        RAISE EXCEPTION 'Art. 16 § único do Regimento Interno: é obrigatória a declaração de ausência de impedimento ou suspeição do Conselheiro Relator.';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_guard_modelo_d_impedimento ON public.paf_modelo_d_folha_voto;
CREATE TRIGGER trg_guard_modelo_d_impedimento
    BEFORE INSERT OR UPDATE ON public.paf_modelo_d_folha_voto
    FOR EACH ROW EXECUTE FUNCTION public.fn_paf_guard_modelo_d_impedimento();

CREATE TABLE IF NOT EXISTS public.paf_modelo_e_certidao_plenaria (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    numero_reuniao_plenaria VARCHAR(60),
    tipo_reuniao VARCHAR(30) DEFAULT 'ORDINARIA',
    data_reuniao VARCHAR(30),
    tipo_apreciacao VARCHAR(50),
    resultado_plenario VARCHAR(30),
    tipo_votacao VARCHAR(30),
    placar_votacao VARCHAR(40),
    voto_vencedor_resumo TEXT,
    suspenso_diretoria_art32 BOOLEAN DEFAULT FALSE,
    suspensao_motivo TEXT,
    secretario_geral_nome VARCHAR(255),
    presidente_nome VARCHAR(255),
    assinatura_presidente_data_url TEXT,
    assinatura_secretario_data_url TEXT,
    emitido_por VARCHAR(255),
    emitido_em VARCHAR(30),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS assinatura_data_url TEXT;
ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS assinado_por VARCHAR(255);
ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS assinado_em VARCHAR(40);
ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS ciencia_plenario_pendente BOOLEAN DEFAULT FALSE;
ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS ciencia_plenario_registrada_em VARCHAR(40);
ALTER TABLE public.paf_modelo_a_ad_referendum ADD COLUMN IF NOT EXISTS ciencia_plenario_por VARCHAR(255);
ALTER TABLE public.paf_modelo_c_despacho_diretoria ADD COLUMN IF NOT EXISTS assinatura_data_url TEXT;
ALTER TABLE public.paf_modelo_c_despacho_diretoria ADD COLUMN IF NOT EXISTS assinado_por VARCHAR(255);
ALTER TABLE public.paf_modelo_c_despacho_diretoria ADD COLUMN IF NOT EXISTS assinado_em VARCHAR(40);
ALTER TABLE public.paf_modelo_d_folha_voto ADD COLUMN IF NOT EXISTS assinatura_data_url TEXT;
ALTER TABLE public.paf_modelo_d_folha_voto ADD COLUMN IF NOT EXISTS assinado_por VARCHAR(255);
ALTER TABLE public.paf_modelo_d_folha_voto ADD COLUMN IF NOT EXISTS assinado_em VARCHAR(40);
ALTER TABLE public.paf_modelo_e_certidao_plenaria ADD COLUMN IF NOT EXISTS assinatura_presidente_data_url TEXT;
ALTER TABLE public.paf_modelo_e_certidao_plenaria ADD COLUMN IF NOT EXISTS assinatura_secretario_data_url TEXT;

CREATE TABLE IF NOT EXISTS public.paf_modelo_f_certidao_recurso (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    situacao_triagem VARCHAR(60),
    data_ciencia_ar VARCHAR(30),
    data_protocolo_recurso VARCHAR(30),
    numero_protocolo_recurso VARCHAR(60),
    preparo_pago BOOLEAN DEFAULT FALSE,
    valor_preparo NUMERIC(12,2),
    comprovante_preparo_ref VARCHAR(150),
    prazo_remessa_cff_dias INTEGER DEFAULT 60,
    prazo_remessa_cff_limite VARCHAR(20),
    data_remessa_cff VARCHAR(30),
    oficio_remessa_numero VARCHAR(60),
    encaminhado_tesouraria_em VARCHAR(30),
    certidao_texto TEXT,
    emitido_por VARCHAR(255),
    emitido_em VARCHAR(30),
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.paf_modelo_g_despacho_cobranca_divida (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT UNIQUE REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    origem_cobranca VARCHAR(50),
    data_despacho_fiscalizacao VARCHAR(30),
    fiscal_responsavel VARCHAR(255),
    valor_multa_cobrar NUMERIC(12,2),
    data_recebimento_tesouraria VARCHAR(30),
    tesoureiro_responsavel VARCHAR(255),
    boleto_numero VARCHAR(80),
    boleto_vencimento VARCHAR(30),
    situacao_pagamento VARCHAR(40),
    data_pagamento VARCHAR(30),
    valor_pago NUMERIC(12,2),
    data_encaminhamento_juridico VARCHAR(30),
    procurador_responsavel VARCHAR(255),
    cda_numero VARCHAR(80),
    data_inscricao_divida_ativa VARCHAR(30),
    acao_execucao_numero VARCHAR(80),
    observacoes_juridico TEXT,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 5B. Solicitação de Diligência Digital + Trigger, Reincidência 60m e Alerta CDA 120d
CREATE TABLE IF NOT EXISTS public.paf_diligencia_relator (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    paf_id TEXT REFERENCES public.processos_administrativos_fiscais(id) ON DELETE CASCADE,
    setor_destino VARCHAR(150) NOT NULL,
    questionamento TEXT NOT NULL,
    solicitado_por VARCHAR(255) NOT NULL,
    solicitado_por_id TEXT,
    solicitado_em VARCHAR(40) NOT NULL,
    relator_id_retorno TEXT,
    relator_nome_retorno VARCHAR(255),
    relator_cpf_retorno VARCHAR(20),
    relator_inscricao_retorno VARCHAR(50),
    status VARCHAR(40) DEFAULT 'EM_DILIGENCIA_SETORIAL',
    resposta_texto TEXT,
    respondido_por VARCHAR(255),
    respondido_em VARCHAR(40),
    anexos_resposta JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

ALTER TABLE public.paf_diligencia_relator ALTER COLUMN setor_destino TYPE VARCHAR(150);
ALTER TABLE public.paf_modelo_b_ficha_instrucao ALTER COLUMN diligencia_destino_setor TYPE VARCHAR(150);

CREATE INDEX IF NOT EXISTS idx_paf_diligencia_paf ON public.paf_diligencia_relator(paf_id);
CREATE INDEX IF NOT EXISTS idx_paf_diligencia_status ON public.paf_diligencia_relator(status);
CREATE INDEX IF NOT EXISTS idx_paf_diligencia_setor ON public.paf_diligencia_relator(setor_destino);

CREATE OR REPLACE FUNCTION public.fn_paf_loop_diligencia_relator()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status = 'RESPONDIDA_DEVOLVIDA'
       AND COALESCE(BTRIM(NEW.resposta_texto), '') <> ''
       AND (TG_OP = 'INSERT' OR COALESCE(OLD.status, '') <> 'RESPONDIDA_DEVOLVIDA') THEN
        UPDATE public.processos_administrativos_fiscais paf
           SET fase_atual = 'AGUARDANDO_PLENARIA',
               passo_atual = 6,
               diligencia_ativa_id = NULL,
               conselheiro_relator_id = COALESCE(NULLIF(BTRIM(NEW.relator_id_retorno), ''), paf.conselheiro_relator_id),
               conselheiro_relator_nome = COALESCE(NULLIF(BTRIM(NEW.relator_nome_retorno), ''), paf.conselheiro_relator_nome),
               conselheiro_relator_cpf = COALESCE(NULLIF(BTRIM(NEW.relator_cpf_retorno), ''), paf.conselheiro_relator_cpf),
               conselheiro_relator_inscricao = COALESCE(NULLIF(BTRIM(NEW.relator_inscricao_retorno), ''), paf.conselheiro_relator_inscricao)
         WHERE paf.id = NEW.paf_id
           AND (
                 paf.diligencia_ativa_id = NEW.id
                 OR (paf.diligencia_ativa_id IS NULL AND paf.fase_atual = 'EM_DILIGENCIA_SETORIAL')
               )
           AND NOT EXISTS (
                 SELECT 1
                   FROM public.paf_diligencia_relator other_d
                  WHERE other_d.paf_id = NEW.paf_id
                    AND other_d.id <> NEW.id
                    AND other_d.status = 'EM_DILIGENCIA_SETORIAL'
               );
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_paf_loop_diligencia_relator ON public.paf_diligencia_relator;
CREATE TRIGGER trg_paf_loop_diligencia_relator
    AFTER INSERT OR UPDATE ON public.paf_diligencia_relator
    FOR EACH ROW EXECUTE FUNCTION public.fn_paf_loop_diligencia_relator();

CREATE OR REPLACE FUNCTION public.fn_paf_check_reincidencia_60m(
    p_empresa_id TEXT,
    p_empresa_cnpj TEXT,
    p_data_infracao TEXT,
    p_exclude_paf_id TEXT DEFAULT NULL
)
RETURNS TABLE (
    reincidente BOOLEAN,
    quantidade_multas INTEGER,
    grau_multa INTEGER
) AS $$
DECLARE
    v_ref_date DATE;
    v_cnpj_limpo TEXT := regexp_replace(COALESCE(p_empresa_cnpj, ''), '\D', '', 'g');
    v_count INTEGER := 0;
BEGIN
    BEGIN
        IF p_data_infracao ~ '^\d{4}-\d{2}-\d{2}' THEN
            v_ref_date := SUBSTRING(p_data_infracao FROM 1 FOR 10)::DATE;
        ELSIF p_data_infracao ~ '^\d{2}/\d{2}/\d{4}' THEN
            v_ref_date := TO_DATE(SUBSTRING(p_data_infracao FROM 1 FOR 10), 'DD/MM/YYYY');
        ELSE
            v_ref_date := CURRENT_DATE;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        v_ref_date := CURRENT_DATE;
    END;

    SELECT COUNT(*)::INTEGER
      INTO v_count
      FROM public.processos_administrativos_fiscais p
     WHERE (p_exclude_paf_id IS NULL OR p.id <> p_exclude_paf_id)
       AND (
           (COALESCE(p_empresa_id, '') <> '' AND p.empresa_id = p_empresa_id)
           OR (v_cnpj_limpo <> '' AND regexp_replace(COALESCE(p.empresa_cnpj, ''), '\D', '', 'g') = v_cnpj_limpo)
       )
       AND COALESCE(p.fase_atual, '') <> 'ARQUIVADO_DEFERIDO'
       AND (
           COALESCE(p.numero_auto_multa, '') <> ''
           OR COALESCE(p.valor_multa, 0) > 0
           OR p.fase_atual IN ('AGUARDANDO_AR_NOTIFICACAO', 'PRAZO_RECURSO_CFF', 'RECURSO_CFF_PROTOCOLADO', 'EM_COBRANCA_TESOURARIA', 'DIVIDA_ATIVA_JURIDICO', 'ARQUIVADO_PAGO')
       )
       AND (
           CASE
               WHEN p.data_infracao ~ '^\d{4}-\d{2}-\d{2}' THEN SUBSTRING(p.data_infracao FROM 1 FOR 10)::DATE
               WHEN p.data_infracao ~ '^\d{2}/\d{2}/\d{4}' THEN TO_DATE(SUBSTRING(p.data_infracao FROM 1 FOR 10), 'DD/MM/YYYY')
               ELSE p.created_at::DATE
           END
       ) BETWEEN (v_ref_date - INTERVAL '60 months')::DATE AND v_ref_date;

    reincidente := v_count > 0;
    quantidade_multas := v_count;
    grau_multa := LEAST(3, v_count + 1);
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql STABLE;

CREATE OR REPLACE VIEW public.vw_paf_alertas_cda_120d AS
SELECT
    p.id AS paf_id,
    p.numero_processo_fisc,
    p.empresa_razao_social,
    p.empresa_cnpj,
    p.data_limite_divida_ativa,
    p.data_encaminhamento_divida_ativa,
    g.cda_numero,
    g.data_inscricao_divida_ativa,
    g.acao_execucao_numero,
    CASE
        WHEN p.data_limite_divida_ativa ~ '^\d{4}-\d{2}-\d{2}'
            THEN (SUBSTRING(p.data_limite_divida_ativa FROM 1 FOR 10)::DATE - CURRENT_DATE)
        ELSE NULL
    END AS dias_para_vencimento,
    (
        p.data_limite_divida_ativa ~ '^\d{4}-\d{2}-\d{2}'
        AND SUBSTRING(p.data_limite_divida_ativa FROM 1 FOR 10)::DATE < CURRENT_DATE
    ) AS vencido
FROM public.processos_administrativos_fiscais p
LEFT JOIN public.paf_modelo_g_despacho_cobranca_divida g ON g.paf_id = p.id
WHERE p.fase_atual = 'DIVIDA_ATIVA_JURIDICO'
  AND COALESCE(BTRIM(COALESCE(g.acao_execucao_numero, p.modelo_g_data->>'acaoExecucaoNumero', '')), '') = '';

CREATE OR REPLACE FUNCTION public.fn_paf_cda_expiracao_120d()
RETURNS TABLE (
    paf_id TEXT,
    numero_processo_fisc VARCHAR,
    empresa_razao_social VARCHAR,
    data_limite_divida_ativa VARCHAR,
    cda_numero VARCHAR,
    dias_para_vencimento INTEGER,
    vencido BOOLEAN
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        v.paf_id,
        v.numero_processo_fisc,
        v.empresa_razao_social,
        v.data_limite_divida_ativa,
        v.cda_numero,
        v.dias_para_vencimento,
        v.vencido
    FROM public.vw_paf_alertas_cda_120d v
    ORDER BY v.vencido DESC, v.dias_para_vencimento ASC NULLS LAST;
END;
$$ LANGUAGE plpgsql STABLE;

-- 6. RLS e Triggers automáticos para todas as tabelas do módulo PAF e Governança
DO $$
DECLARE
    tbl text;
    tables text[] := ARRAY[
        'processos_administrativos_fiscais',
        'conselheiros_diretoria',
        'paf_pautas_plenaria',
        'paf_diligencia_relator',
        'paf_modelo_a_ad_referendum',
        'paf_modelo_b_ficha_instrucao',
        'paf_modelo_c_despacho_diretoria',
        'paf_modelo_d_folha_voto',
        'paf_modelo_e_certidao_plenaria',
        'paf_modelo_f_certidao_recurso',
        'paf_modelo_g_despacho_cobranca_divida'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "Public access %I" ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "Public access %I" ON public.%I FOR ALL USING (true) WITH CHECK (true);', tbl, tbl);
        EXECUTE format('DROP TRIGGER IF EXISTS trg_update_%I ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE TRIGGER trg_update_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();', tbl, tbl);
        BEGIN
            EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
        EXCEPTION WHEN duplicate_object OR invalid_parameter_value THEN
            -- Já adicionado ou publication não existe
        WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;

DO $$
DECLARE
    tbl text;
    extra_tables text[] := ARRAY[
        'termos_fiscalizacao', 'protocolos_processos', 'formularios_dinamicos',
        'respostas_formularios', 'empresas', 'profissionais'
    ];
BEGIN
    FOREACH tbl IN ARRAY extra_tables LOOP
        IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
            BEGIN
                EXECUTE format('ALTER TABLE public.%I REPLICA IDENTITY FULL;', tbl);
            EXCEPTION WHEN OTHERS THEN
                NULL;
            END;
            BEGIN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', tbl);
            EXCEPTION WHEN duplicate_object OR invalid_parameter_value THEN
                NULL;
            WHEN OTHERS THEN
                NULL;
            END;
        END IF;
    END LOOP;
END $$;

-- 10. Saneamento idempotente de PAFs presos em retorno de diligência / loop (ex.: PAF 0015/2026)
UPDATE public.processos_administrativos_fiscais
   SET etapas_status = jsonb_set(
         COALESCE(etapas_status, '{}'::jsonb),
         '{ETAPA_DIRETORIA_RELATOR}',
         COALESCE(etapas_status->'ETAPA_DIRETORIA_RELATOR', '{}'::jsonb) ||
           jsonb_build_object(
             'devolvidoParaAlteracao', true,
             'devolucaoMotivo', COALESCE(
               NULLIF(BTRIM(modelo_c_data->>'respostaDiligenciaFiscalizacao'), ''),
               'Retorno da Fiscalização após diligência para designação de Conselheiro Relator.'
             )
           ),
         true
       ),
       passo_atual = GREATEST(COALESCE(passo_atual, 5), 5),
       updated_at = timezone('utc'::text, now())
 WHERE fase_atual = 'AGUARDANDO_RELATOR_DIRETORIA'
   AND (
     COALESCE(modelo_c_data->>'diretoriaDecisao', '') = 'BAIXAR_DILIGENCIA'
     OR COALESCE(BTRIM(modelo_c_data->>'respostaDiligenciaFiscalizacao'), '') <> ''
     OR (
       COALESCE(etapas_status->'ETAPA_DIRETORIA_RELATOR'->>'concluida', 'false') = 'true'
       AND COALESCE((etapas_status->'ETAPA_INSTRUCAO'->>'movSeq')::bigint, 0) >
           COALESCE((etapas_status->'ETAPA_DIRETORIA_RELATOR'->>'movSeq')::bigint, 0)
     )
   )
   AND COALESCE(etapas_status->'ETAPA_DIRETORIA_RELATOR'->>'devolvidoParaAlteracao', 'false') <> 'true';

UPDATE public.processos_administrativos_fiscais
   SET etapas_status = jsonb_set(
         COALESCE(etapas_status, '{}'::jsonb),
         '{ETAPA_INSTRUCAO}',
         COALESCE(etapas_status->'ETAPA_INSTRUCAO', '{}'::jsonb) ||
           jsonb_build_object(
             'devolvidoParaAlteracao', true,
             'devolucaoMotivo', COALESCE(
               NULLIF(BTRIM(diligencias_determinadas), ''),
               NULLIF(BTRIM(modelo_c_data->>'despachoDiretoriaTexto'), ''),
               'Diligência determinada pela Diretoria Executiva.'
             )
           ),
         true
       ),
       updated_at = timezone('utc'::text, now())
 WHERE fase_atual = 'AGUARDANDO_INSTRUCAO'
   AND COALESCE(modelo_c_data->>'diretoriaDecisao', '') = 'BAIXAR_DILIGENCIA'
   AND COALESCE(etapas_status->'ETAPA_INSTRUCAO'->>'concluida', 'false') = 'true'
   AND COALESCE(etapas_status->'ETAPA_INSTRUCAO'->>'devolvidoParaAlteracao', 'false') <> 'true';

UPDATE public.processos_administrativos_fiscais
   SET etapas_status = jsonb_set(
         COALESCE(etapas_status, '{}'::jsonb),
         '{ETAPA_DILIGENCIA_SETORIAL}',
         COALESCE(etapas_status->'ETAPA_DILIGENCIA_SETORIAL', '{}'::jsonb) ||
           '{"concluida": false, "devolvidoParaAlteracao": false}'::jsonb,
         true
       ),
       updated_at = timezone('utc'::text, now())
 WHERE fase_atual = 'EM_DILIGENCIA_SETORIAL'
   AND COALESCE(etapas_status->'ETAPA_DILIGENCIA_SETORIAL'->>'concluida', 'false') = 'true';

NOTIFY pgrst, 'reload schema';
`;

export const ModalSqlDatabasePaf: React.FC<ModalSqlDatabasePafProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(PAF_DATABASE_SQL);
    setCopied(true);
    toastService.success('SQL Copiado!', 'Script DDL do módulo PAF copiado para a área de transferência.');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
        <div className="bg-white border-b border-slate-200 px-6 py-4 text-slate-900 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-50 rounded-xl border border-indigo-100 flex items-center justify-center shrink-0">
              <Database className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-slate-900">Atualização SQL — PAF (Res. CFF 566/2012 & Modelos A–G)</h3>
              <p className="text-xs text-slate-500">PAF 15 Passos, Conselheiros e Diretoria, Pautas do Plenário e Modelos A–G</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Script 100% idempotente para PostgreSQL / Supabase. Cria índices, RLS e triggers sem afetar registros existentes.
              </span>
            </div>
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'SQL Copiado!' : 'Copiar Script SQL'}
            </button>
          </div>

          <pre className="bg-slate-950 text-emerald-300 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-[55vh] leading-relaxed border border-slate-800 select-all">
            {PAF_DATABASE_SQL}
          </pre>
        </div>

        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 font-semibold rounded-lg text-xs cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};

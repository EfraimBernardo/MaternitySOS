-- ============================================================================
-- MATERNITY SOS — Sistema Web de Gestão Hospitalar para o Atendimento de Urgências Obstétricas
-- Estudo de Caso: Clínica Sagrada Esperança (Zango 2, Município de Viana, Luanda, Angola)
-- Contexto Académico: IPAS N.º 3051 Zango Zero | Grupo 03 | Ano Curricular 2026/2027
-- Arquivo: database/schema.sql
-- ============================================================================
-- Estrutura normalizada PostgreSQL que suporta:
-- 1. Call Center Integrado (registo prévio, orientação e aviso imediato à clínica).
-- 2. Triagem Obstétrica por 5 Cores (Vermelho, Laranja, Amarelo, Verde, Azul).
-- 3. Gestão da paciente desde a admissão até à alta (Sinais Vitais, Exames,
--    Medicamentos, Leitos, Banco de Sangue e Alertas Automáticos Multi-Equipa).
-- 4. Zonas de acessibilidade de Viana/Zango, Frota de Resgate e Auditoria.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Limpeza preventiva na ordem inversa das dependências
DROP TABLE IF EXISTS audit_logs CASCADE;
DROP TABLE IF EXISTS escalas_operadores CASCADE;
DROP TABLE IF EXISTS mensagens_sms_ussd CASCADE;
DROP TABLE IF EXISTS medicamentos_prescricoes CASCADE;
DROP TABLE IF EXISTS medicamentos_estoque CASCADE;
DROP TABLE IF EXISTS exames_clinicos CASCADE;
DROP TABLE IF EXISTS sinais_vitais CASCADE;
DROP TABLE IF EXISTS ocorrencia_historico_estados CASCADE;
DROP TABLE IF EXISTS leitos CASCADE;
DROP TABLE IF EXISTS ocorrencias CASCADE;
DROP TABLE IF EXISTS ambulancias CASCADE;
DROP TABLE IF EXISTS zonas_vulneraveis CASCADE;
DROP TABLE IF EXISTS gravidas CASCADE;
DROP TABLE IF EXISTS maternidades CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ----------------------------------------------------------------------------
-- 1. UTILIZADORES E CONTROLO DE ACESSO (RBAC - DELIMITAÇÃO POPULACIONAL)
-- ----------------------------------------------------------------------------
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(150) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    telefone VARCHAR(30) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    -- 7 perfis operacionais mapeados à população do estudo (Clínica Sagrada Esperança)
    perfil VARCHAR(50) NOT NULL CHECK (
        perfil IN (
            'gravida',
            'cidadao',
            'operador',
            'supervisor',
            'equipa_emergencia',
            'maternidade',
            'administrador'
        )
    ),
    cargo_clinico VARCHAR(120) DEFAULT 'Profissional de Saúde',
    municipio_base VARCHAR(100) DEFAULT 'Viana',
    bairro_base VARCHAR(100) DEFAULT 'Zango 2',
    ativo BOOLEAN NOT NULL DEFAULT true,
    ultimo_acesso TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_perfil ON users(perfil);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_telefone ON users(telefone);

-- ----------------------------------------------------------------------------
-- 2. UNIDADE HOSPITALAR / MATERNIDADE (ESTUDO DE CASO: CLÍNICA SAGRADA ESPERANÇA)
-- ----------------------------------------------------------------------------
CREATE TABLE maternidades (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    nome VARCHAR(150) NOT NULL,
    sigla VARCHAR(30) NOT NULL UNIQUE,
    is_unidade_principal BOOLEAN NOT NULL DEFAULT false,
    municipio VARCHAR(100) NOT NULL,
    bairro VARCHAR(100) NOT NULL,
    endereco TEXT NOT NULL,
    telefone_emergencia VARCHAR(30) NOT NULL,
    telefone_recepcao VARCHAR(30) NOT NULL,
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    estado_funcionamento VARCHAR(50) NOT NULL DEFAULT 'Normal' CHECK (
        estado_funcionamento IN ('Normal', 'Sobrecarga', 'Restrito', 'Inoperante')
    ),
    camas_totais INT NOT NULL DEFAULT 40 CHECK (camas_totais >= 0),
    camas_obstetricas_livres INT NOT NULL DEFAULT 10 CHECK (camas_obstetricas_livres >= 0),
    salas_parto_ativas INT NOT NULL DEFAULT 4 CHECK (salas_parto_ativas >= 0),
    bloco_operatorio_disponivel BOOLEAN NOT NULL DEFAULT true,
    neonatologia_ativa BOOLEAN NOT NULL DEFAULT true,
    laboratorio_ativo BOOLEAN NOT NULL DEFAULT true,
    farmacia_ativa BOOLEAN NOT NULL DEFAULT true,
    banco_sangue_disponivel BOOLEAN NOT NULL DEFAULT true,
    equipa_obstetrica_plantao VARCHAR(150) NOT NULL DEFAULT 'Equipa Obstétrica de Plantão',
    servicos_disponiveis TEXT[] NOT NULL DEFAULT '{"Triagem Obstétrica 5 Cores", "Urgência Obstétrica", "Bloco Operatório", "Laboratório", "Farmácia", "Neonatologia"}'::TEXT[],
    observacoes_capacidade TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_maternidades_municipio ON maternidades(municipio);
CREATE INDEX idx_maternidades_estado ON maternidades(estado_funcionamento);

-- ----------------------------------------------------------------------------
-- 3. GESTANTES CADASTRADAS (HISTÓRICO CLÍNICO, PRÉ-NATAL E ALERGIAS)
-- ----------------------------------------------------------------------------
CREATE TABLE gravidas (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    numero_processo VARCHAR(50) NOT NULL UNIQUE,
    nome_completo VARCHAR(150) NOT NULL,
    data_nascimento DATE,
    idade INT CHECK (idade >= 10 AND idade <= 65),
    semanas_gestacao INT NOT NULL CHECK (semanas_gestacao >= 1 AND semanas_gestacao <= 45),
    telefone_contato VARCHAR(30) NOT NULL,
    telefone_alternativo VARCHAR(30),
    municipio_residencia VARCHAR(100) NOT NULL DEFAULT 'Viana',
    bairro_residencia VARCHAR(100) NOT NULL,
    endereco_detalhado TEXT,
    ponto_referencia TEXT NOT NULL,
    latitude_residencia NUMERIC(10, 7),
    longitude_residencia NUMERIC(10, 7),
    maternidade_acompanhamento_id INT REFERENCES maternidades(id) ON DELETE SET NULL,
    condicoes_clinicas TEXT[] DEFAULT '{}'::TEXT[],
    alergias TEXT DEFAULT 'Sem alergias medicamentosas conhecidas',
    grupo_sanguineo VARCHAR(10) CHECK (grupo_sanguineo IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Desconhecido')),
    observacoes_prenatal TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_gravidas_processo ON gravidas(numero_processo);
CREATE INDEX idx_gravidas_telefone ON gravidas(telefone_contato);
CREATE INDEX idx_gravidas_bairro ON gravidas(bairro_residencia);

-- ----------------------------------------------------------------------------
-- 4. ZONAS DE ACESSIBILIDADE VIÁRIA (VIANA / ZANGO / LUANDA)
-- ----------------------------------------------------------------------------
CREATE TABLE zonas_vulneraveis (
    id SERIAL PRIMARY KEY,
    nome_zona VARCHAR(150) NOT NULL,
    municipio VARCHAR(100) NOT NULL,
    classificacao_acesso VARCHAR(60) NOT NULL CHECK (
        classificacao_acesso IN (
            'Acesso normal',
            'Acesso condicionado',
            'Acesso impossível para ambulância convencional'
        )
    ),
    latitude NUMERIC(10, 7) NOT NULL,
    longitude NUMERIC(10, 7) NOT NULL,
    descricao_condicoes TEXT NOT NULL,
    ponto_encontro_alternativo TEXT,
    latitude_ponto_encontro NUMERIC(10, 7),
    longitude_ponto_encontro NUMERIC(10, 7),
    bloqueio_ativo BOOLEAN NOT NULL DEFAULT false,
    motivo_bloqueio TEXT,
    bloqueio_verificado BOOLEAN NOT NULL DEFAULT true,
    reportado_por VARCHAR(150) DEFAULT 'Fiscalização Municipal de Viana',
    data_atualizacao TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_zonas_municipio ON zonas_vulneraveis(municipio);
CREATE INDEX idx_zonas_classificacao ON zonas_vulneraveis(classificacao_acesso);
CREATE INDEX idx_zonas_bloqueio ON zonas_vulneraveis(bloqueio_ativo);

-- ----------------------------------------------------------------------------
-- 5. VIATURAS DE EMERGÊNCIA / APOIO AO RESGATE OBSTÉTRICO
-- ----------------------------------------------------------------------------
CREATE TABLE ambulancias (
    id SERIAL PRIMARY KEY,
    codigo_identificacao VARCHAR(50) NOT NULL UNIQUE,
    instituicao VARCHAR(100) NOT NULL,
    tipo_veiculo VARCHAR(60) NOT NULL DEFAULT 'Ambulância de Suporte Básico' CHECK (
        tipo_veiculo IN (
            'Ambulância de Suporte Básico',
            'Ambulância de Suporte Avançado Obstétrico',
            'Veículo Ligeiro Todo-o-Terreno de Resgate'
        )
    ),
    matricula VARCHAR(30) NOT NULL,
    base_operacional VARCHAR(100) NOT NULL,
    zona_operacao_principal VARCHAR(100) NOT NULL,
    estado_operacional VARCHAR(50) NOT NULL DEFAULT 'Livre' CHECK (
        estado_operacional IN (
            'Livre',
            'A caminho da ocorrência',
            'No local',
            'Em transporte',
            'Indisponível'
        )
    ),
    latitude_atual NUMERIC(10, 7) NOT NULL,
    longitude_atual NUMERIC(10, 7) NOT NULL,
    equipa_responsavel VARCHAR(150) NOT NULL,
    contato_radio_telefone VARCHAR(50) NOT NULL,
    ultima_comunicacao TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    alerta_falha_comunicacao BOOLEAN NOT NULL DEFAULT false,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_amb_estado ON ambulancias(estado_operacional);
CREATE INDEX idx_amb_instituicao ON ambulancias(instituicao);

-- ----------------------------------------------------------------------------
-- 6. ATENDIMENTOS E OCORRÊNCIAS OBSTÉTRICAS (ADMISSÃO ATÉ À ALTA + CALL CENTER)
-- ----------------------------------------------------------------------------
CREATE TABLE ocorrencias (
    id SERIAL PRIMARY KEY,
    protocolo_codigo VARCHAR(50) NOT NULL UNIQUE,
    canal_entrada VARCHAR(50) NOT NULL CHECK (
        canal_entrada IN (
            'Portal Web Gestante',
            'App Grávida',
            'Cidadão Auxílio',
            'Grávida Não Cadastrada',
            'Admissão Direta Urgência',
            'USSD *114#',
            'Chamada Telefónica 114',
            'SMS'
        )
    ),
    gravida_id INT REFERENCES gravidas(id) ON DELETE SET NULL,
    solicitante_nome VARCHAR(150) NOT NULL,
    solicitante_telefone VARCHAR(50) NOT NULL,
    tipo_solicitante VARCHAR(50) NOT NULL CHECK (
        tipo_solicitante IN ('propria_gravida', 'cidadao_conhecido', 'cidadao_desconhecido', 'operador_114', 'recepcao_clinica')
    ),
    relacao_gravida VARCHAR(100) DEFAULT 'Própria',
    gravida_cadastrada BOOLEAN NOT NULL DEFAULT true,
    descricao_sintomas TEXT NOT NULL,
    sinais_alerta TEXT[] DEFAULT '{}'::TEXT[],
    -- Principais tipos de urgência obstétrica (TCC Secção 1.2.3)
    tipo_urgencia_obstetrica VARCHAR(80) DEFAULT 'Em Avaliação Obstétrica',

    -- Triagem Obstétrica por 5 Cores (TCC Secção 1.3.2)
    prioridade VARCHAR(40) NOT NULL DEFAULT 'Pendente' CHECK (
        prioridade IN (
            'Pendente',
            'Nível 1 - Vermelho',
            'Nível 2 - Laranja',
            'Nível 3 - Amarelo',
            'Nível 4 - Verde',
            'Nível 5 - Azul'
        )
    ),
    justificativa_prioridade TEXT,
    triagem_validada_por INT REFERENCES users(id) ON DELETE SET NULL,
    triagem_data TIMESTAMPTZ,

    -- Localização e Acessibilidade Viária (Viana / Zango / Luanda)
    municipio VARCHAR(100) NOT NULL DEFAULT 'Viana',
    bairro VARCHAR(100) NOT NULL,
    rua VARCHAR(150),
    ponto_referencia TEXT NOT NULL,
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    origem_coordenadas VARCHAR(50) NOT NULL DEFAULT 'Entrada Manual' CHECK (
        origem_coordenadas IN ('GPS Automático', 'Entrada Manual', 'Ponto de Bairro Estimado', 'USSD Texto', 'Balcão Urgência')
    ),
    zona_vulneravel_id INT REFERENCES zonas_vulneraveis(id) ON DELETE SET NULL,
    classificacao_acesso_local VARCHAR(60) NOT NULL DEFAULT 'Acesso normal' CHECK (
        classificacao_acesso_local IN (
            'Acesso normal',
            'Acesso condicionado',
            'Acesso impossível para ambulância convencional'
        )
    ),
    ponto_encontro_coordenadas TEXT,

    -- Ciclo Completo (1..6) desde Solicitação/Call Center, Admissão até Alta Clínica
    etapa_atual INT NOT NULL DEFAULT 1 CHECK (etapa_atual BETWEEN 1 AND 6),
    estado_ocorrencia VARCHAR(60) NOT NULL DEFAULT 'Nova' CHECK (
        estado_ocorrencia IN (
            'Nova',
            'Em Triagem',
            'Aguardando Despacho',
            'Ambulância a Caminho',
            'Equipa no Local',
            'Em Transporte para Maternidade',
            'Chegada à Maternidade',
            'Recepção Confirmada',
            'Em Atendimento / Internada',
            'Alta Clínica',
            'Concluída',
            'Cancelada',
            'Sob Revisão de Suspeita'
        )
    ),

    -- Equipas Clínicas & Alertas Automáticos
    operador_atribuido_id INT REFERENCES users(id) ON DELETE SET NULL,
    ambulancia_id INT REFERENCES ambulancias(id) ON DELETE SET NULL,
    maternidade_destino_id INT REFERENCES maternidades(id) ON DELETE SET NULL,
    maternidade_comunicada BOOLEAN NOT NULL DEFAULT false,
    maternidade_comunicada_em TIMESTAMPTZ,
    maternidade_confirmou_recepcao BOOLEAN NOT NULL DEFAULT false,
    maternidade_confirmacao_em TIMESTAMPTZ,
    maternidade_responsavel_recepcao VARCHAR(150),
    equipas_alertadas TEXT[] DEFAULT '{}'::TEXT[],
    orientacao_call_center TEXT,

    -- Leito alocado e Alta Clínica
    leito_alocado_id INT,
    desfecho_clinico VARCHAR(120),
    resumo_alta TEXT,
    tempo_alta TIMESTAMPTZ,

    -- Marcadores Temporais (KPIs)
    tempo_inicio TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tempo_primeira_resposta TIMESTAMPTZ,
    tempo_atribuicao_equipa TIMESTAMPTZ,
    tempo_chegada_local TIMESTAMPTZ,
    tempo_conclusao TIMESTAMPTZ,

    -- Contingência e Supervisão Clínica
    is_suspeita_trote BOOLEAN NOT NULL DEFAULT false,
    motivo_suspeita TEXT,
    revisao_supervisor_feita BOOLEAN NOT NULL DEFAULT false,
    parecer_supervisor TEXT,
    alerta_supervisor_ativo BOOLEAN NOT NULL DEFAULT false,
    motivo_alerta_supervisor TEXT,
    observacoes_gerais TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ocorrencias_prioridade ON ocorrencias(prioridade);
CREATE INDEX idx_ocorrencias_estado ON ocorrencias(estado_ocorrencia);
CREATE INDEX idx_ocorrencias_etapa ON ocorrencias(etapa_atual);
CREATE INDEX idx_ocorrencias_ambulancia ON ocorrencias(ambulancia_id);
CREATE INDEX idx_ocorrencias_maternidade ON ocorrencias(maternidade_destino_id);
CREATE INDEX idx_ocorrencias_operador ON ocorrencias(operador_atribuido_id);
CREATE INDEX idx_ocorrencias_tempo_inicio ON ocorrencias(tempo_inicio);

-- ----------------------------------------------------------------------------
-- 7. LEITOS HOSPITALARES (CONTROLO EM TEMPO REAL POR ALA / SETOR)
-- ----------------------------------------------------------------------------
CREATE TABLE leitos (
    id SERIAL PRIMARY KEY,
    maternidade_id INT NOT NULL REFERENCES maternidades(id) ON DELETE CASCADE,
    codigo_leito VARCHAR(30) NOT NULL UNIQUE,
    ala_setor VARCHAR(60) NOT NULL CHECK (
        ala_setor IN (
            'Triagem Obstétrica',
            'Urgência Obstétrica',
            'Sala de Partos',
            'Internamento / Pós-Parto',
            'Bloco Operatório',
            'Neonatologia'
        )
    ),
    estado VARCHAR(30) NOT NULL DEFAULT 'Livre' CHECK (
        estado IN ('Livre', 'Ocupado', 'Higienização', 'Manutenção')
    ),
    ocorrencia_atual_id INT REFERENCES ocorrencias(id) ON DELETE SET NULL,
    observacoes TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE ocorrencias
    ADD CONSTRAINT fk_ocorrencias_leito
    FOREIGN KEY (leito_alocado_id) REFERENCES leitos(id) ON DELETE SET NULL;

CREATE INDEX idx_leitos_maternidade ON leitos(maternidade_id);
CREATE INDEX idx_leitos_estado ON leitos(estado);

-- ----------------------------------------------------------------------------
-- 8. SINAIS VITAIS OBSTÉTRICOS (ACOMPANHAMENTO CONTÍNUO + ALERTA CRÍTICO)
-- ----------------------------------------------------------------------------
CREATE TABLE sinais_vitais (
    id SERIAL PRIMARY KEY,
    ocorrencia_id INT NOT NULL REFERENCES ocorrencias(id) ON DELETE CASCADE,
    gravida_id INT REFERENCES gravidas(id) ON DELETE SET NULL,
    pressao_sistolica INT CHECK (pressao_sistolica BETWEEN 40 AND 280),
    pressao_diastolica INT CHECK (pressao_diastolica BETWEEN 20 AND 180),
    frequencia_cardiaca INT CHECK (frequencia_cardiaca BETWEEN 30 AND 240),
    temperatura NUMERIC(4, 1) CHECK (temperatura BETWEEN 32.0 AND 43.0),
    frequencia_respiratoria INT CHECK (frequencia_respiratoria BETWEEN 6 AND 60),
    saturacao_spo2 INT CHECK (saturacao_spo2 BETWEEN 40 AND 100),
    batimentos_fetais_bcf INT CHECK (batimentos_fetais_bcf BETWEEN 40 AND 240),
    glicemia INT CHECK (glicemia BETWEEN 20 AND 700),
    nivel_dor INT CHECK (nivel_dor BETWEEN 0 AND 10),
    alerta_critico BOOLEAN NOT NULL DEFAULT false,
    motivo_alerta TEXT,
    observacoes TEXT,
    registado_por_id INT REFERENCES users(id) ON DELETE SET NULL,
    registado_por_nome VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_sinais_ocorrencia ON sinais_vitais(ocorrencia_id);

-- ----------------------------------------------------------------------------
-- 9. EXAMES CLÍNICOS E LABORATORIAIS (LABORATÓRIO / ECOGRAFIA)
-- ----------------------------------------------------------------------------
CREATE TABLE exames_clinicos (
    id SERIAL PRIMARY KEY,
    ocorrencia_id INT NOT NULL REFERENCES ocorrencias(id) ON DELETE CASCADE,
    tipo_exame VARCHAR(120) NOT NULL,
    setor_responsavel VARCHAR(80) NOT NULL DEFAULT 'Laboratório',
    prioridade_exame VARCHAR(30) NOT NULL DEFAULT 'Urgente' CHECK (
        prioridade_exame IN ('Emergente', 'Urgente', 'Rotina')
    ),
    estado VARCHAR(30) NOT NULL DEFAULT 'Solicitado' CHECK (
        estado IN ('Solicitado', 'Em Análise', 'Concluído', 'Cancelado')
    ),
    resultado TEXT,
    observacoes TEXT,
    solicitado_por_id INT REFERENCES users(id) ON DELETE SET NULL,
    solicitado_por_nome VARCHAR(150),
    concluido_por_id INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    concluido_em TIMESTAMPTZ
);

CREATE INDEX idx_exames_ocorrencia ON exames_clinicos(ocorrencia_id);
CREATE INDEX idx_exames_estado ON exames_clinicos(estado);

-- ----------------------------------------------------------------------------
-- 10. MEDICAMENTOS PRESCRITOS E ADMINISTRAÇÃO (FARMÁCIA & ENFERMAGEM)
-- ----------------------------------------------------------------------------
CREATE TABLE medicamentos_prescricoes (
    id SERIAL PRIMARY KEY,
    ocorrencia_id INT NOT NULL REFERENCES ocorrencias(id) ON DELETE CASCADE,
    nome_medicamento VARCHAR(150) NOT NULL,
    dosagem VARCHAR(80) NOT NULL,
    via_administracao VARCHAR(60) NOT NULL DEFAULT 'Endovenosa (EV)',
    frequencia VARCHAR(80) NOT NULL DEFAULT 'Dose única / Imediata',
    estado VARCHAR(40) NOT NULL DEFAULT 'Prescrito' CHECK (
        estado IN ('Prescrito', 'Dispensado (Farmácia)', 'Administrado', 'Suspenso')
    ),
    observacoes TEXT,
    prescrito_por_id INT REFERENCES users(id) ON DELETE SET NULL,
    prescrito_por_nome VARCHAR(150),
    administrado_por_id INT REFERENCES users(id) ON DELETE SET NULL,
    administrado_por_nome VARCHAR(150),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    administrado_em TIMESTAMPTZ
);

CREATE INDEX idx_meds_ocorrencia ON medicamentos_prescricoes(ocorrencia_id);

-- ----------------------------------------------------------------------------
-- 11. STOCK DE MEDICAMENTOS ESSENCIAIS E BANCO DE SANGUE (CLÍNICA SAGRADA ESPERANÇA)
-- ----------------------------------------------------------------------------
CREATE TABLE medicamentos_estoque (
    id SERIAL PRIMARY KEY,
    maternidade_id INT NOT NULL REFERENCES maternidades(id) ON DELETE CASCADE,
    nome_item VARCHAR(150) NOT NULL,
    categoria VARCHAR(60) NOT NULL CHECK (
        categoria IN ('Medicamento Essencial', 'Hemoterapia / Sangue', 'Material Obstétrico')
    ),
    unidade VARCHAR(40) NOT NULL,
    quantidade_atual INT NOT NULL DEFAULT 0 CHECK (quantidade_atual >= 0),
    estoque_minimo INT NOT NULL DEFAULT 5 CHECK (estoque_minimo >= 0),
    estado_estoque VARCHAR(30) NOT NULL DEFAULT 'Normal' CHECK (
        estado_estoque IN ('Normal', 'Baixo', 'Crítico')
    ),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 12. HISTÓRICO DE ESTADOS DA OCORRÊNCIA (AUDITORIA CLÍNICA E LOGÍSTICA)
-- ----------------------------------------------------------------------------
CREATE TABLE ocorrencia_historico_estados (
    id SERIAL PRIMARY KEY,
    ocorrencia_id INT NOT NULL REFERENCES ocorrencias(id) ON DELETE CASCADE,
    etapa INT NOT NULL,
    estado_anterior VARCHAR(60),
    estado_novo VARCHAR(60) NOT NULL,
    atualizado_por_usuario_id INT REFERENCES users(id) ON DELETE SET NULL,
    descricao_evento TEXT NOT NULL,
    detalhes_json JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_historico_ocorrencia ON ocorrencia_historico_estados(ocorrencia_id);

-- ----------------------------------------------------------------------------
-- 13. COMUNICAÇÃO MULTICANAL (CALL CENTER / SMS / USSD)
-- ----------------------------------------------------------------------------
CREATE TABLE mensagens_sms_ussd (
    id SERIAL PRIMARY KEY,
    ocorrencia_id INT REFERENCES ocorrencias(id) ON DELETE SET NULL,
    telefone_destino VARCHAR(50) NOT NULL,
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('SMS_ENVIADO', 'SMS_RECEBIDO', 'USSD_SESSION')),
    conteudo TEXT NOT NULL,
    status_entrega VARCHAR(50) NOT NULL DEFAULT 'Entregue',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_sms_ocorrencia ON mensagens_sms_ussd(ocorrencia_id);

-- ----------------------------------------------------------------------------
-- 14. ESCALAS DO CALL CENTER E EQUIPA DE TURNO
-- ----------------------------------------------------------------------------
CREATE TABLE escalas_operadores (
    id SERIAL PRIMARY KEY,
    usuario_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    turno VARCHAR(50) NOT NULL CHECK (
        turno IN ('Manhã (07h-15h)', 'Tarde (15h-23h)', 'Noite (23h-07h)')
    ),
    supervisor_responsavel_id INT REFERENCES users(id) ON DELETE SET NULL,
    status_operador VARCHAR(50) NOT NULL DEFAULT 'Disponível' CHECK (
        status_operador IN ('Disponível', 'Em atendimento', 'Pausa Técnica', 'Desconectado')
    ),
    total_atendimentos_turno INT NOT NULL DEFAULT 0,
    data_escala DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 15. AUDITORIA DO SISTEMA (AUDIT LOGS)
-- ----------------------------------------------------------------------------
CREATE TABLE audit_logs (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES users(id) ON DELETE SET NULL,
    usuario_nome VARCHAR(150),
    perfil VARCHAR(50),
    acao VARCHAR(100) NOT NULL,
    entidade VARCHAR(50) NOT NULL,
    entidade_id VARCHAR(50),
    ip_origem VARCHAR(50),
    dados_anteriores JSONB,
    dados_novos JSONB,
    detalhes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_usuario ON audit_logs(usuario_id);
CREATE INDEX idx_audit_acao ON audit_logs(acao);
CREATE INDEX idx_audit_entidade ON audit_logs(entidade);
CREATE INDEX idx_audit_created ON audit_logs(created_at);

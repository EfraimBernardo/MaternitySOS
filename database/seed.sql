-- ============================================================================
-- MATERNITY SOS — Sistema Web de Gestão Hospitalar para o Atendimento de Urgências Obstétricas
-- Estudo de Caso: Clínica Sagrada Esperança (Zango 2, Município de Viana, Luanda, Angola)
-- Arquivo: database/seed.sql
-- ============================================================================
-- Palavra-passe padrão para TODOS os utilizadores demonstrativos: 'mamasalva123'
-- Hash bcrypt correspondente: $2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. UTILIZADORES E EQUIPA MULTIDISCIPLINAR (DELIMITAÇÃO POPULACIONAL DO TCC)
-- ----------------------------------------------------------------------------
INSERT INTO users (id, nome, email, telefone, password_hash, perfil, cargo_clinico, municipio_base, bairro_base)
VALUES
    (1, 'Esperança Manuel', 'gravida@maternitysos.ao', '+244923456789', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'gravida', 'Gestante Acompanhada (36 sem.)', 'Viana', 'Zango 2'),
    (2, 'Domingos Sebastião', 'cidadao@maternitysos.ao', '+244924555666', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'cidadao', 'Familiar / Acompanhante', 'Viana', 'Zango 3'),
    (3, 'Teresa Neto', 'operador@maternitysos.ao', '+244925111222', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'operador', 'Operadora Call Center & Técnico de Triagem', 'Viana', 'Zango 2'),
    (4, 'Dr. Rui Kapapelo', 'supervisor@maternitysos.ao', '+244926333444', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'supervisor', 'Médico Obstetra Chefe / Regulação Clínica', 'Viana', 'Zango 2'),
    (5, 'Enf. Mateus Kipupa', 'equipa@maternitysos.ao', '+244927888999', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'equipa_emergencia', 'Enfermeiro / Equipa de Resgate da Clínica', 'Viana', 'Zango 2'),
    (6, 'Dra. Luísa Faria (Clínica Sagrada Esperança)', 'maternidade@maternitysos.ao', '+244928444555', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'maternidade', 'Médica Obstetra / Coordenação Urgência & Partos', 'Viana', 'Zango 2'),
    (7, 'Eng. Amílcar Cabral', 'admin@maternitysos.ao', '+244929000111', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'administrador', 'Administrador Hospitalar & TI', 'Viana', 'Zango 2'),
    (8, 'Beatriz Paulo', 'beatriz.paulo@maternitysos.ao', '+244912334455', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'gravida', 'Gestante Acompanhada (32 sem.)', 'Viana', 'Zango 1'),
    (9, 'Teresa Cangombe', 'teresa.cangombe@maternitysos.ao', '+244931778899', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'gravida', 'Gestante Acompanhada (38 sem.)', 'Viana', 'Zango 4'),
    (10, 'Parteira Rosa Kiala', 'parteira.rosa@maternitysos.ao', '+244932445566', '$2b$10$llKTpAcApI2W1VSiW/Xx4uhV6pRnSdIqF3e0wdiW6Ghs9YxZEEWei', 'maternidade', 'Parteira Especialista — Sala de Partos', 'Viana', 'Zango 2');

SELECT setval('users_id_seq', (SELECT MAX(id) FROM users));

-- ----------------------------------------------------------------------------
-- 2. UNIDADE DE ESTUDO DE CASO E REDE DE RETAGUARDA
-- ----------------------------------------------------------------------------
INSERT INTO maternidades (id, user_id, nome, sigla, is_unidade_principal, municipio, bairro, endereco, telefone_emergencia, telefone_recepcao, latitude, longitude, estado_funcionamento, camas_totais, camas_obstetricas_livres, salas_parto_ativas, bloco_operatorio_disponivel, neonatologia_ativa, laboratorio_ativo, farmacia_ativa, banco_sangue_disponivel, equipa_obstetrica_plantao, servicos_disponiveis, observacoes_capacidade)
VALUES
    (1, 6, 'Clínica Sagrada Esperança (Zango 2)', 'CSE', true, 'Viana', 'Zango 2', 'Estrada Principal do Zango 2, Quarteirão C, Município de Viana, Luanda', '+244222770114', '+244222770100', -8.9650000, 13.3850000, 'Normal', 48, 9, 4, true, true, true, true, true, 'Dr. Rui Kapapelo (Obstetra), Dra. Luísa Faria (Obstetra), Parteira Rosa Kiala, Enf. Triagem Teresa Neto', '{"Call Center Obstétrico Integrado", "Triagem por 5 Cores", "Urgência Obstétrica 24h", "Bloco Operatório", "Laboratório Clínico 24h", "Farmácia Hospitalar", "Neonatologia / Pediatria", "Hemoterapia / Banco de Sangue", "Ecografia Obstétrica"}'::TEXT[], 'Unidade de referência do estudo de caso no Zango 2 (Viana). Equipa multidisciplinar completa ativa.'),
    (2, NULL, 'Hospital Municipal de Viana (Retaguarda)', 'HMV', false, 'Viana', 'Kapalanga', 'Estrada de Catete, Km 18, Kapalanga, Viana', '+244222881234', '+244222881235', -8.9050000, 13.3720000, 'Normal', 55, 6, 3, true, true, true, true, true, 'Equipa Eco (Apoio de Retaguarda Viana)', '{"Parto Normal", "Cesariana", "Estabilização Materna", "Fototerapia"}'::TEXT[], 'Unidade pública de apoio próximo para retaguarda em caso de superlotação.'),
    (3, NULL, 'Maternidade Lucrécia Paim (Referência Terciária)', 'MLP', false, 'Luanda', 'Maianga', 'Rua Amílcar Cabral, Largo da Maternidade, Maianga', '+244222339101', '+244222339102', -8.8268000, 13.2385000, 'Normal', 120, 14, 6, true, true, true, true, true, 'Equipa Obstétrica Terciária (Referência Nacional)', '{"Cesariana de Alta Complexidade", "UTI Neonatal", "Hemoterapia Avançada"}'::TEXT[], 'Referência terciária para transferências de altíssima complexidade.');

SELECT setval('maternidades_id_seq', (SELECT MAX(id) FROM maternidades));

-- ----------------------------------------------------------------------------
-- 3. GESTANTES CADASTRADAS (HISTÓRICO PRÉ-NATAL, ALERGIAS E GRUPO SANGUÍNEO)
-- ----------------------------------------------------------------------------
INSERT INTO gravidas (id, user_id, numero_processo, nome_completo, data_nascimento, idade, semanas_gestacao, telefone_contato, telefone_alternativo, municipio_residencia, bairro_residencia, endereco_detalhado, ponto_referencia, latitude_residencia, longitude_residencia, maternidade_acompanhamento_id, condicoes_clinicas, alergias, grupo_sanguineo, observacoes_prenatal)
VALUES
    (1, 1, 'CSE-2026-0814', 'Esperança Manuel', '1998-04-12', 28, 36, '+244923456789', '+244912998877', 'Viana', 'Zango 2', 'Rua 14, Quadra G, Casa 45, Zango 2', 'Próximo ao Mercado do Zango 2', -8.9675000, 13.3880000, 1, '{"Hipertensão gestacional", "Anemia leve"}'::TEXT[], 'Alergia à Penicilina', 'O+', 'Acompanhada na Clínica Sagrada Esperança. Risco de pré-eclâmpsia monitorado; medicada com Metildopa 250mg.'),
    (2, 8, 'CSE-2026-0925', 'Beatriz Paulo', '2004-09-18', 22, 32, '+244912334455', '+244933221100', 'Viana', 'Zango 1', 'Rua B, Casa 12, Zango 1', 'Perto da Escola Primária do Zango 1', -8.9520000, 13.3760000, 1, '{}'::TEXT[], 'Sem alergias conhecidas', 'A+', 'Primeira gestação, pré-natal regular sem intercorrências até às 31 semanas.'),
    (3, 9, 'CSE-2026-1102', 'Teresa Cangombe', '1992-02-05', 34, 38, '+244931778899', '+244922114433', 'Viana', 'Zango 4', 'Sector C, Travessa 4, Zango 4', 'Atrás da Paragem Central do Zango 4', -8.9830000, 13.4020000, 1, '{"Cesariana prévia", "Diabetes gestacional"}'::TEXT[], 'Alergia a Dipirona', 'B+', 'Encaminhada para cesariana eletiva na Clínica Sagrada Esperança às 39 semanas.'),
    (4, NULL, 'CSE-2026-1140', 'Joana Mateus', '1996-07-22', 30, 39, '+244924887766', NULL, 'Viana', 'Zango 0', 'Rua da Administração, Casa 8, Zango 0', 'Junto ao IPAS N.º 3051 Zango Zero', -8.9430000, 13.3680000, 1, '{"Placenta prévia marginal"}'::TEXT[], 'Sem alergias conhecidas', 'AB+', 'Orientada para contacto imediato ao Call Center caso surja sangramento.');

SELECT setval('gravidas_id_seq', (SELECT MAX(id) FROM gravidas));

-- ----------------------------------------------------------------------------
-- 4. ZONAS DE ACESSIBILIDADE VIÁRIA (MUNICÍPIO DE VIANA / ZANGO / CALUMBO)
-- ----------------------------------------------------------------------------
INSERT INTO zonas_vulneraveis (id, nome_zona, municipio, classificacao_acesso, latitude, longitude, descricao_condicoes, ponto_encontro_alternativo, latitude_ponto_encontro, longitude_ponto_encontro, bloqueio_ativo, motivo_bloqueio, bloqueio_verificado, reportado_por)
VALUES
    (1, 'Viana — Zango 3 (Sector Interior / Terra Batida)', 'Viana', 'Acesso impossível para ambulância convencional', -8.9760000, 13.3940000, 'Vias estreitas de terra batida com ravinas e valas de drenagem abertas após chuvas; viatura convencional não passa.', 'Rotunda Principal do Zango 3 (Estrada Asfaltada)', -8.9715000, 13.3900000, true, 'Erosão severa e alagamento no interior do sector', true, 'Comissão de Moradores do Zango 3'),
    (2, 'Viana — Zango 4 (Quarteirões Periféricos)', 'Viana', 'Acesso impossível para ambulância convencional', -8.9840000, 13.4040000, 'Areia solta e becos sem pavimentação; risco elevado de atolamento para ambulâncias padrão.', 'Paragem Central do Zango 4 (Junto ao Posto Policial)', -8.9790000, 13.3980000, true, 'Piso arenoso irregular e obras de vala', true, 'Equipa de Resgate Clínica Sagrada Esperança'),
    (3, 'Viana — Zango 2 (Arredores do Mercado)', 'Viana', 'Acesso condicionado', -8.9675000, 13.3880000, 'Tráfego intenso de táxis e vendedores junto ao mercado reduz a velocidade de aproximação à clínica.', 'Entrada Principal da Clínica Sagrada Esperança (Zango 2)', -8.9650000, 13.3850000, false, NULL, true, 'Fiscalização Municipal de Viana'),
    (4, 'Viana — Estalagem / Vila de Viana', 'Viana', 'Acesso condicionado', -8.9060000, 13.3560000, 'Congestionamento prolongado na Estrada de Catete em horários de ponta.', 'Paragem da Estalagem — Via Expressa / Estrada Direita', -8.9090000, 13.3590000, false, NULL, true, 'Direcção de Trânsito Viana'),
    (5, 'Viana — Zango 0 (Zango Zero / IPAS 3051)', 'Viana', 'Acesso normal', -8.9430000, 13.3680000, 'Via asfaltada de ligação rápida à Estrada Principal do Zango 2.', 'Cruzamento do Zango 0', -8.9450000, 13.3700000, false, NULL, true, 'Administração Comunal do Zango'),
    (6, 'Viana — Zango 1 & Kapalanga', 'Viana', 'Acesso normal', -8.9520000, 13.3760000, 'Avenida principal desimpedida com acesso direto em menos de 8 minutos à Clínica Sagrada Esperança.', 'Paragem Central do Zango 1', -8.9530000, 13.3770000, false, NULL, true, 'Administração Municipal de Viana'),
    (7, 'Viana — Calumbo / Zango 5', 'Viana', 'Acesso condicionado', -8.9960000, 13.4120000, 'Distância alargada e troços degradados entre o Calumbo e o Zango 5.', 'Cruzamento Principal do Zango 5 / Calumbo', -8.9900000, 13.4080000, false, NULL, true, 'Posto Comunal do Calumbo');

SELECT setval('zonas_vulneraveis_id_seq', (SELECT MAX(id) FROM zonas_vulneraveis));

-- ----------------------------------------------------------------------------
-- 5. VIATURAS DE RESGATE DA CLÍNICA E APOIO LOCAL
-- ----------------------------------------------------------------------------
INSERT INTO ambulancias (id, codigo_identificacao, instituicao, tipo_veiculo, matricula, base_operacional, zona_operacao_principal, estado_operacional, latitude_atual, longitude_atual, equipa_responsavel, contato_radio_telefone, user_id)
VALUES
    (1, 'AMB-CSE-01', 'Clínica Sagrada Esperança', 'Ambulância de Suporte Avançado Obstétrico', 'LD-72-88-SE', 'Urgência Clínica Sagrada Esperança (Zango 2)', 'Zango 0, 1, 2 e 3', 'A caminho da ocorrência', -8.9690000, 13.3890000, 'Enf. Mateus Kipupa, Cond. Manuel Zola', '+244927888999 (Rádio CSE-01)', 5),
    (2, 'AMB-CSE-02', 'Clínica Sagrada Esperança', 'Ambulância de Suporte Básico', 'LD-44-12-SE', 'Urgência Clínica Sagrada Esperança (Zango 2)', 'Zango 4, 5 e Calumbo', 'Livre', -8.9655000, 13.3845000, 'Enf. Joana Santos, Cond. Pedro Afonso', '+244927111002 (Rádio CSE-02)', NULL),
    (3, 'VEIC-CSE-4X4', 'Clínica Sagrada Esperança', 'Veículo Ligeiro Todo-o-Terreno de Resgate', 'LD-19-40-XR', 'Base Zango 2 (Resgate Zonas Difíceis)', 'Becos de Terra Batida (Zango 3 e 4)', 'Livre', -8.9648000, 13.3852000, 'Socorrista Simão Bento, Parteira Aux. Carla', '+244927111005 (Rádio Resgate 4x4)', NULL),
    (4, 'AMB-VIANA-112', 'INEMA / Bombeiros Viana (Apoio)', 'Ambulância de Suporte Básico', 'LD-88-33-IN', 'Posto Viana / Estalagem', 'Estalagem / Vila de Viana / Kapalanga', 'Livre', -8.9080000, 13.3620000, 'Sub-chefe Kiala Alberto, Enf. Paulo Dinis', '+244927111003 (Linha 112/115)', NULL);

SELECT setval('ambulancias_id_seq', (SELECT MAX(id) FROM ambulancias));

-- ----------------------------------------------------------------------------
-- 6. LEITOS OBSTÉTRICOS DA CLÍNICA SAGRADA ESPERANÇA (GESTÃO EM TEMPO REAL)
-- ----------------------------------------------------------------------------
INSERT INTO leitos (id, maternidade_id, codigo_leito, ala_setor, estado, ocorrencia_atual_id, observacoes)
VALUES
    (1, 1, 'TRI-01', 'Triagem Obstétrica', 'Livre', NULL, 'Box de triagem rápida com monitor multiparamétrico e cardiotocógrafo.'),
    (2, 1, 'TRI-02', 'Triagem Obstétrica', 'Livre', NULL, 'Box de triagem obstétrica 2.'),
    (3, 1, 'URG-01', 'Urgência Obstétrica', 'Ocupado', NULL, 'Cama de estabilização obstétrica imediata (Vermelho/Laranja).'),
    (4, 1, 'URG-02', 'Urgência Obstétrica', 'Livre', NULL, 'Cama de observação aguda com bomba infusora.'),
    (5, 1, 'URG-03', 'Urgência Obstétrica', 'Livre', NULL, 'Cama de observação obstétrica.'),
    (6, 1, 'PARTO-01', 'Sala de Partos', 'Livre', NULL, 'Sala de parto humanizado 1 equipada.'),
    (7, 1, 'PARTO-02', 'Sala de Partos', 'Livre', NULL, 'Sala de parto humanizado 2 equipada.'),
    (8, 1, 'BLOCO-01', 'Bloco Operatório', 'Livre', NULL, 'Sala cirúrgica obstétrica (cesariana de emergência) pronta.'),
    (9, 1, 'INT-01', 'Internamento / Pós-Parto', 'Ocupado', NULL, 'Enfermaria obstétrica — Leito 01.'),
    (10, 1, 'INT-02', 'Internamento / Pós-Parto', 'Livre', NULL, 'Enfermaria obstétrica — Leito 02.'),
    (11, 1, 'INT-03', 'Internamento / Pós-Parto', 'Livre', NULL, 'Enfermaria obstétrica — Leito 03.'),
    (12, 1, 'NEO-01', 'Neonatologia', 'Livre', NULL, 'Incubadora e berço aquecido de reanimação neonatal.');

SELECT setval('leitos_id_seq', (SELECT MAX(id) FROM leitos));

-- ----------------------------------------------------------------------------
-- 7. OCORRÊNCIAS / ATENDIMENTOS OBSTÉTRICOS (5 CORES + ADMISSÃO ATÉ À ALTA)
-- ----------------------------------------------------------------------------
-- Ocorrência 1: Nível 1 - Vermelho (Emergente) — Já admitida e em atendimento na Clínica Sagrada Esperança!
INSERT INTO ocorrencias (
    id, protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone, tipo_solicitante, relacao_gravida,
    gravida_cadastrada, descricao_sintomas, sinais_alerta, tipo_urgencia_obstetrica, prioridade, justificativa_prioridade,
    triagem_validada_por, triagem_data, municipio, bairro, rua, ponto_referencia, latitude, longitude, origem_coordenadas,
    zona_vulneravel_id, classificacao_acesso_local, etapa_atual, estado_ocorrencia, operador_atribuido_id, ambulancia_id,
    maternidade_destino_id, maternidade_comunicada, maternidade_comunicada_em, maternidade_confirmou_recepcao,
    maternidade_confirmacao_em, maternidade_responsavel_recepcao, equipas_alertadas, orientacao_call_center,
    leito_alocado_id, tempo_inicio, tempo_primeira_resposta, tempo_atribuicao_equipa, tempo_chegada_local
) VALUES (
    1, 'CSE-2026-0091', 'Chamada Telefónica 114', 1, 'Esperança Manuel', '+244923456789', 'propria_gravida', 'Própria',
    true, 'Cefaleia intensa, escotomas visuais, pressão arterial elevada e dor epigástrica em barra às 36 semanas.',
    '{"Cefaleia intensa / Escotomas", "Dor epigástrica severa", "Pressão arterial muito alta"}'::TEXT[],
    'Pré-eclâmpsia e eclâmpsia', 'Nível 1 - Vermelho',
    'Triagem Manchester Obstétrica — VERMELHO (Emergente): Atendimento imediato por risco de eclâmpsia iminente.',
    3, CURRENT_TIMESTAMP - INTERVAL '40 minutes', 'Viana', 'Zango 2', 'Rua 14, Quadra G', 'Próximo ao Mercado do Zango 2',
    -8.9675000, 13.3880000, 'Entrada Manual', 3, 'Acesso condicionado',
    6, 'Em Atendimento / Internada', 3, NULL, 1,
    true, CURRENT_TIMESTAMP - INTERVAL '38 minutes', true,
    CURRENT_TIMESTAMP - INTERVAL '25 minutes', 'Dra. Luísa Faria (Médica Obstetra)',
    '{"Obstetrícia", "Anestesia / Bloco Operatório", "Pediatria / Neonatologia", "Laboratório", "Farmácia"}'::TEXT[],
    'Paciente orientada a permanecer em decúbito lateral esquerdo e aguardar equipa em repouso absoluto.',
    3, CURRENT_TIMESTAMP - INTERVAL '45 minutes', CURRENT_TIMESTAMP - INTERVAL '40 minutes', CURRENT_TIMESTAMP - INTERVAL '37 minutes', CURRENT_TIMESTAMP - INTERVAL '25 minutes'
);

UPDATE leitos SET ocorrencia_atual_id = 1 WHERE id = 3;

-- Ocorrência 2: Nível 2 - Laranja (Muito Urgente — até 10 min) — Ambulância a caminho + Aviso Prévio à Clínica!
INSERT INTO ocorrencias (
    id, protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone, tipo_solicitante, relacao_gravida,
    gravida_cadastrada, descricao_sintomas, sinais_alerta, tipo_urgencia_obstetrica, prioridade, justificativa_prioridade,
    triagem_validada_por, triagem_data, municipio, bairro, rua, ponto_referencia, latitude, longitude, origem_coordenadas,
    zona_vulneravel_id, classificacao_acesso_local, ponto_encontro_coordenadas, etapa_atual, estado_ocorrencia,
    operador_atribuido_id, ambulancia_id, maternidade_destino_id, maternidade_comunicada, maternidade_comunicada_em,
    equipas_alertadas, orientacao_call_center, tempo_inicio, tempo_primeira_resposta, tempo_atribuicao_equipa
) VALUES (
    2, 'CSE-2026-0092', 'Portal Web Gestante', 2, 'Beatriz Paulo', '+244912334455', 'propria_gravida', 'Própria',
    true, 'Perda contínua de líquido amniótico há 2 horas e contrações regulares às 32 semanas de gestação.',
    '{"Bolsa rota / Perda de líquido", "Contrações uterinas regulares"}'::TEXT[],
    'Trabalho de parto prematuro', 'Nível 2 - Laranja',
    'Triagem Manchester Obstétrica — LARANJA (Muito Urgente, até 10 min): Rotura prematura pré-termo às 32 semanas.',
    3, CURRENT_TIMESTAMP - INTERVAL '14 minutes', 'Viana', 'Zango 1', 'Rua B, Casa 12', 'Perto da Escola Primária do Zango 1',
    -8.9520000, 13.3760000, 'GPS Automático', 6, 'Acesso normal', NULL,
    4, 'Ambulância a Caminho', 3, 1, 1, true, CURRENT_TIMESTAMP - INTERVAL '10 minutes',
    '{"Obstetrícia", "Pediatria / Neonatologia"}'::TEXT[],
    'Orientada a não introduzir objetos na vagina, preparar boletim pré-natal e aguardar a viatura AMB-CSE-01.',
    CURRENT_TIMESTAMP - INTERVAL '18 minutes', CURRENT_TIMESTAMP - INTERVAL '14 minutes', CURRENT_TIMESTAMP - INTERVAL '11 minutes'
);

-- Ocorrência 3: Nível 1 - Vermelho (Emergente) em zona de difícil acesso (Zango 3) — Aguardando triagem/despacho
INSERT INTO ocorrencias (
    id, protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone, tipo_solicitante, relacao_gravida,
    gravida_cadastrada, descricao_sintomas, sinais_alerta, tipo_urgencia_obstetrica, prioridade, justificativa_prioridade,
    municipio, bairro, rua, ponto_referencia, latitude, longitude, origem_coordenadas, zona_vulneravel_id,
    classificacao_acesso_local, ponto_encontro_coordenadas, etapa_atual, estado_ocorrencia, operador_atribuido_id,
    maternidade_destino_id, equipas_alertadas, orientacao_call_center, alerta_supervisor_ativo, motivo_alerta_supervisor, tempo_inicio
) VALUES (
    3, 'CSE-2026-0093', 'Grávida Não Cadastrada', NULL, 'Domingos Sebastião (Vizinho)', '+244924555666', 'cidadao_conhecido', 'Vizinho',
    false, 'Gestante sem processo na clínica com hemorragia vaginal ativa e tonturas intensas no Sector Interior do Zango 3.',
    '{"Hemorragia obstétrica ativa", "Tonturas / Risco de choque"}'::TEXT[],
    'Hemorragia obstétrica', 'Nível 1 - Vermelho',
    'Sugestão automática VERMELHO (Emergente): Hemorragia obstétrica ativa exige atendimento imediato e reserva de sangue.',
    'Viana', 'Zango 3', 'Rua da Vala, Sector Interior', 'Atrás da antiga carpintaria do Zango 3',
    -8.9760000, 13.3940000, 'Ponto de Bairro Estimado', 1, 'Acesso impossível para ambulância convencional',
    'Rotunda Principal do Zango 3 (-8.971500, 13.390000)', 2, 'Em Triagem', 3, 1,
    '{"Obstetrícia", "Anestesia / Bloco Operatório", "Farmácia"}'::TEXT[],
    'Manter gestante deitada com pernas ligeiramente elevadas; encaminhar para a Rotunda do Zango 3 ou enviar Veículo 4x4.',
    true, 'Via intransitável no Zango 3 para ambulância convencional. Recomenda-se despacho do Veículo Todo-o-Terreno VEIC-CSE-4X4.',
    CURRENT_TIMESTAMP - INTERVAL '6 minutes'
);

-- Ocorrência 4: Nível 3 - Amarelo (Urgente — até 60 min) — Em internamento pós-parto
INSERT INTO ocorrencias (
    id, protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone, tipo_solicitante, relacao_gravida,
    gravida_cadastrada, descricao_sintomas, sinais_alerta, tipo_urgencia_obstetrica, prioridade, justificativa_prioridade,
    triagem_validada_por, triagem_data, municipio, bairro, rua, ponto_referencia, latitude, longitude, origem_coordenadas,
    zona_vulneravel_id, classificacao_acesso_local, etapa_atual, estado_ocorrencia, operador_atribuido_id,
    maternidade_destino_id, maternidade_comunicada, maternidade_confirmou_recepcao, maternidade_confirmacao_em,
    maternidade_responsavel_recepcao, leito_alocado_id, tempo_inicio, tempo_primeira_resposta, tempo_chegada_local
) VALUES (
    4, 'CSE-2026-0088', 'Admissão Direta Urgência', 4, 'Joana Mateus', '+244924887766', 'recepcao_clinica', 'Própria',
    true, 'Febre persistente (38.3°C) e dor pélvica moderada às 39 semanas — suspeita de infecção urinária/corioamnionite.',
    '{"Febre alta", "Dor pélvica moderada"}'::TEXT[],
    'Infecção grave na gravidez', 'Nível 3 - Amarelo',
    'Triagem Manchester Obstétrica — AMARELO (Urgente, até 60 min): Quadro febril requer hemograma, antibioterapia e monitorização fetal.',
    3, CURRENT_TIMESTAMP - INTERVAL '3 hours', 'Viana', 'Zango 0', 'Rua da Administração', 'Junto ao IPAS N.º 3051 Zango Zero',
    -8.9430000, 13.3680000, 'Balcão Urgência', 5, 'Acesso normal', 6, 'Em Atendimento / Internada', 3, 1,
    true, true, CURRENT_TIMESTAMP - INTERVAL '2 hours 50 minutes', 'Parteira Rosa Kiala',
    9, CURRENT_TIMESTAMP - INTERVAL '3 hours 10 minutes', CURRENT_TIMESTAMP - INTERVAL '3 hours', CURRENT_TIMESTAMP - INTERVAL '2 hours 50 minutes'
);

UPDATE leitos SET ocorrencia_atual_id = 4 WHERE id = 9;

-- Ocorrência 5: Nível 4 - Verde (Pouco Urgente — até 120 min) & Ocorrência 6: Nível 5 - Azul (Não Urgente) — Concluídas / Alta Clínica
INSERT INTO ocorrencias (
    id, protocolo_codigo, canal_entrada, gravida_id, solicitante_nome, solicitante_telefone, tipo_solicitante, relacao_gravida,
    gravida_cadastrada, descricao_sintomas, sinais_alerta, tipo_urgencia_obstetrica, prioridade, justificativa_prioridade,
    triagem_validada_por, triagem_data, municipio, bairro, rua, ponto_referencia, latitude, longitude, origem_coordenadas,
    classificacao_acesso_local, etapa_atual, estado_ocorrencia, operador_atribuido_id, ambulancia_id, maternidade_destino_id,
    maternidade_comunicada, maternidade_confirmou_recepcao, maternidade_responsavel_recepcao,
    desfecho_clinico, resumo_alta, tempo_alta, tempo_inicio, tempo_primeira_resposta, tempo_atribuicao_equipa, tempo_chegada_local, tempo_conclusao
) VALUES (
    5, 'CSE-2026-0080', 'Chamada Telefónica 114', 3, 'Teresa Cangombe', '+244931778899', 'propria_gravida', 'Própria',
    true, 'Contrações ligeiras e desconforto lombar às 38 semanas; após avaliação observou-se fase latente inicial.',
    '{"Contrações irregulares"}'::TEXT[],
    'Trabalho de parto activo / Avaliação', 'Nível 4 - Verde',
    'Triagem Manchester Obstétrica — VERDE (Pouco Urgente, até 120 min): Fase latente sem sinais de sofrimento fetal.',
    3, CURRENT_TIMESTAMP - INTERVAL '6 hours', 'Viana', 'Zango 4', 'Sector C, Travessa 4', 'Paragem Central do Zango 4',
    -8.9830000, 13.4020000, 'Entrada Manual', 'Acesso condicionado',
    6, 'Alta Clínica', 3, 2, 1,
    true, true, 'Dra. Luísa Faria (Médica Obstetra)',
    'Alta Melhorada com Seguimento Ambulatorial', 'Gestante estabilizada, cardiotocografia normal. Alta com retorno agendado para cesariana eletiva às 39 semanas.',
    CURRENT_TIMESTAMP - INTERVAL '3 hours 30 minutes',
    CURRENT_TIMESTAMP - INTERVAL '6 hours 10 minutes', CURRENT_TIMESTAMP - INTERVAL '6 hours', CURRENT_TIMESTAMP - INTERVAL '5 hours 50 minutes',
    CURRENT_TIMESTAMP - INTERVAL '5 hours 20 minutes', CURRENT_TIMESTAMP - INTERVAL '3 hours 30 minutes'
),
(
    6, 'CSE-2026-0079', 'USSD *114#', NULL, 'Ana Bela Jacinto', '+244921998877', 'propria_gravida', 'Própria',
    false, 'Solicitação de orientação pré-natal e verificação de edema ligeiro nos membros inferiores sem hipertensão.',
    '{"Edema ligeiro"}'::TEXT[],
    'Trabalho de parto activo / Avaliação', 'Nível 5 - Azul',
    'Triagem Manchester Obstétrica — AZUL (Não Urgente): Atendimento programado / consulta de rotina obstétrica.',
    3, CURRENT_TIMESTAMP - INTERVAL '8 hours', 'Viana', 'Estalagem', 'Sector B, Rua 3', 'Paragem da Estalagem',
    -8.9060000, 13.3560000, 'USSD Texto', 'Acesso condicionado',
    6, 'Concluída', 3, NULL, 1,
    true, true, 'Parteira Rosa Kiala',
    'Alta Clínica — Consulta Programada', 'Sinais vitais normais (PA 110/70 mmHg), proteinúria negativa. Alta imediata com orientações dietéticas.',
    CURRENT_TIMESTAMP - INTERVAL '6 hours 40 minutes',
    CURRENT_TIMESTAMP - INTERVAL '8 hours 15 minutes', CURRENT_TIMESTAMP - INTERVAL '8 hours', NULL,
    CURRENT_TIMESTAMP - INTERVAL '7 hours 15 minutes', CURRENT_TIMESTAMP - INTERVAL '6 hours 40 minutes'
);

SELECT setval('ocorrencias_id_seq', (SELECT MAX(id) FROM ocorrencias));

-- ----------------------------------------------------------------------------
-- 8. SINAIS VITAIS REGISTADOS (OCORRÊNCIAS INTERNADAS E CONCLUÍDAS)
-- ----------------------------------------------------------------------------
INSERT INTO sinais_vitais (ocorrencia_id, gravida_id, pressao_sistolica, pressao_diastolica, frequencia_cardiaca, temperatura, frequencia_respiratoria, saturacao_spo2, batimentos_fetais_bcf, glicemia, nivel_dor, alerta_critico, motivo_alerta, observacoes, registado_por_id, registado_por_nome, created_at)
VALUES
    (1, 1, 168, 112, 108, 37.1, 22, 96, 148, 102, 7, true, 'Hipertensão severa (PA 168/112 mmHg >= 160/110) — Risco de eclâmpsia.', 'Paciente admitida na Urgência Obstétrica (Leito URG-01). Iniciado sulfato de magnésio.', 6, 'Dra. Luísa Faria', CURRENT_TIMESTAMP - INTERVAL '22 minutes'),
    (1, 1, 152, 98, 96, 36.9, 20, 98, 144, 98, 4, true, 'Pressão arterial ainda elevada (152/98 mmHg) após anti-hipertensivo.', 'Reavaliação após 15 min: resposta favorável, redução progressiva da cefaleia.', 10, 'Parteira Rosa Kiala', CURRENT_TIMESTAMP - INTERVAL '7 minutes'),
    (4, 4, 118, 76, 104, 38.3, 21, 97, 156, 94, 5, true, 'Febre materna (38.3°C >= 38.0°C) com taquicardia leve.', 'Iniciada hidratação EV e colheita de hemograma + urina II.', 10, 'Parteira Rosa Kiala', CURRENT_TIMESTAMP - INTERVAL '2 hours 30 minutes'),
    (5, 3, 122, 78, 82, 36.6, 18, 99, 138, 105, 3, false, NULL, 'Parâmetros maternos e fetais estáveis no momento da alta.', 6, 'Dra. Luísa Faria', CURRENT_TIMESTAMP - INTERVAL '3 hours 45 minutes');

-- ----------------------------------------------------------------------------
-- 9. EXAMES CLÍNICOS & LABORATORIAIS
-- ----------------------------------------------------------------------------
INSERT INTO exames_clinicos (ocorrencia_id, tipo_exame, setor_responsavel, prioridade_exame, estado, resultado, observacoes, solicitado_por_id, solicitado_por_nome, concluido_por_id, created_at, concluido_em)
VALUES
    (1, 'Proteinúria em Fita / Urina II', 'Laboratório', 'Emergente', 'Concluído', 'Proteinúria +++ (3+)', 'Confirma quadro de pré-eclâmpsia grave.', 6, 'Dra. Luísa Faria', 6, CURRENT_TIMESTAMP - INTERVAL '20 minutes', CURRENT_TIMESTAMP - INTERVAL '10 minutes'),
    (1, 'Hemograma Completo + Plaquetas + TGO/TGP', 'Laboratório', 'Emergente', 'Em Análise', NULL, 'Pesquisa de síndrome HELLP em curso.', 6, 'Dra. Luísa Faria', NULL, CURRENT_TIMESTAMP - INTERVAL '18 minutes', NULL),
    (1, 'Cardiotocografia (CTG) Contínua', 'Sala de Triagem', 'Emergente', 'Concluído', 'BCF basal 144 bpm, boa variabilidade, sem desacelerações tardias.', 'Bem-estar fetal preservado no momento.', 10, 'Parteira Rosa Kiala', 6, CURRENT_TIMESTAMP - INTERVAL '15 minutes', CURRENT_TIMESTAMP - INTERVAL '5 minutes'),
    (4, 'Hemograma Completo + Proteína C Reativa', 'Laboratório', 'Urgente', 'Concluído', 'Leucocitose 14.800/mm³, PCR 48 mg/L', 'Sugere foco infeccioso agudo.', 6, 'Dra. Luísa Faria', 6, CURRENT_TIMESTAMP - INTERVAL '2 hours 20 minutes', CURRENT_TIMESTAMP - INTERVAL '1 hour 30 minutes'),
    (4, 'Ecografia Obstétrica com Perfil Biofísico', 'Imagiologia / Ecografia', 'Urgente', 'Solicitado', NULL, 'Avaliação de líquido amniótico e vitalidade fetal.', 6, 'Dra. Luísa Faria', NULL, CURRENT_TIMESTAMP - INTERVAL '40 minutes', NULL);

-- ----------------------------------------------------------------------------
-- 10. PRESCRIÇÕES E ADMINISTRAÇÃO DE MEDICAMENTOS
-- ----------------------------------------------------------------------------
INSERT INTO medicamentos_prescricoes (ocorrencia_id, nome_medicamento, dosagem, via_administracao, frequencia, estado, observacoes, prescrito_por_id, prescrito_por_nome, administrado_por_id, administrado_por_nome, created_at, administrado_em)
VALUES
    (1, 'Sulfato de Magnésio 50% (Esquema Zuspan)', '4g ataque em 100ml SF + 1g/h manutenção', 'Endovenosa (EV)', 'Contínua (Bomba Infusora)', 'Administrado', 'Prevenção de eclâmpsia. Vigiar diurese e reflexo patelar.', 6, 'Dra. Luísa Faria', 10, 'Parteira Rosa Kiala', CURRENT_TIMESTAMP - INTERVAL '20 minutes', CURRENT_TIMESTAMP - INTERVAL '18 minutes'),
    (1, 'Hidralazina 20mg/ml', '5 mg em bólus lento', 'Endovenosa (EV)', 'S/N se PA >= 160/110', 'Administrado', 'Redução gradual da pressão arterial.', 6, 'Dra. Luísa Faria', 10, 'Parteira Rosa Kiala', CURRENT_TIMESTAMP - INTERVAL '19 minutes', CURRENT_TIMESTAMP - INTERVAL '16 minutes'),
    (4, 'Cefazolina 1g', '1g diluído em 100ml SF', 'Endovenosa (EV)', 'De 8/8 horas', 'Dispensado (Farmácia)', 'Antibioterapia empírica pós-colheita de culturas.', 6, 'Dra. Luísa Faria', NULL, NULL, CURRENT_TIMESTAMP - INTERVAL '1 hour 20 minutes', NULL),
    (4, 'Paracetamol 1g (Perfusão)', '1000 mg', 'Endovenosa (EV)', 'De 8/8 horas se Temp >= 38°C', 'Administrado', 'Controlo térmico.', 6, 'Dra. Luísa Faria', 10, 'Parteira Rosa Kiala', CURRENT_TIMESTAMP - INTERVAL '2 hours 15 minutes', CURRENT_TIMESTAMP - INTERVAL '2 hours 10 minutes');

-- ----------------------------------------------------------------------------
-- 11. STOCK DE FARMÁCIA E BANCO DE SANGUE (CLÍNICA SAGRADA ESPERANÇA)
-- ----------------------------------------------------------------------------
INSERT INTO medicamentos_estoque (maternidade_id, nome_item, categoria, unidade, quantidade_atual, estoque_minimo, estado_estoque)
VALUES
    (1, 'Ocitocina 10 UI/ml (Ampolas)', 'Medicamento Essencial', 'Ampolas', 140, 40, 'Normal'),
    (1, 'Sulfato de Magnésio 50% (Ampolas 10ml)', 'Medicamento Essencial', 'Ampolas', 64, 25, 'Normal'),
    (1, 'Hidralazina 20mg/ml', 'Medicamento Essencial', 'Ampolas', 18, 15, 'Normal'),
    (1, 'Misoprostol 200 mcg', 'Medicamento Essencial', 'Comprimidos', 90, 30, 'Normal'),
    (1, 'Concentrado de Hemácias — Grupo O Negativo (O-)', 'Hemoterapia / Sangue', 'Unidades (Bolsas)', 3, 4, 'Baixo'),
    (1, 'Concentrado de Hemácias — Grupo O Positivo (O+)', 'Hemoterapia / Sangue', 'Unidades (Bolsas)', 11, 5, 'Normal'),
    (1, 'Concentrado de Hemácias — Grupo A Positivo (A+)', 'Hemoterapia / Sangue', 'Unidades (Bolsas)', 7, 4, 'Normal'),
    (1, 'Kit Sutura Obstétrica e Parto de Emergência', 'Material Obstétrico', 'Kits Estéreis', 22, 10, 'Normal');

-- ----------------------------------------------------------------------------
-- 12. HISTÓRICO DE ESTADOS DAS OCORRÊNCIAS
-- ----------------------------------------------------------------------------
INSERT INTO ocorrencia_historico_estados (ocorrencia_id, etapa, estado_anterior, estado_novo, atualizado_por_usuario_id, descricao_evento, detalhes_json)
VALUES
    (1, 1, NULL, 'Nova', 3, 'Chamada recebida no Call Center Integrado (114) da Clínica Sagrada Esperança.', '{"canal": "Chamada Telefónica 114"}'::JSONB),
    (1, 3, 'Nova', 'Aguardando Despacho', 3, 'Triagem validada como Nível 1 - Vermelho (Emergente). Alerta automático emitido para Obstetrícia, Anestesia e Pediatria.', '{"prioridade": "Nível 1 - Vermelho", "equipas": ["Obstetrícia", "Anestesia", "Pediatria"]}'::JSONB),
    (1, 6, 'Chegada à Maternidade', 'Em Atendimento / Internada', 6, 'Admissão confirmada na Urgência Obstétrica (Leito URG-01) pela Dra. Luísa Faria.', '{"leito": "URG-01"}'::JSONB),
    (2, 1, NULL, 'Nova', 8, 'Pedido aberto via Portal Web da Gestante com coordenadas GPS do Zango 1.', '{"canal": "Portal Web Gestante"}'::JSONB),
    (2, 4, 'Aguardando Despacho', 'Ambulância a Caminho', 3, 'Despachada viatura AMB-CSE-01 e enviado aviso prévio à Sala de Partos e Neonatologia.', '{"ambulancia": "AMB-CSE-01"}'::JSONB),
    (3, 1, NULL, 'Nova', 3, 'Registo emergencial por vizinho para gestante sem processo no Zango 3 (Acesso impossível).', '{"alerta_supervisor": true}'::JSONB);

-- ----------------------------------------------------------------------------
-- 13. MENSAGENS SMS / USSD
-- ----------------------------------------------------------------------------
INSERT INTO mensagens_sms_ussd (ocorrencia_id, telefone_destino, tipo, conteudo, status_entrega)
VALUES
    (1, '+244923456789', 'SMS_ENVIADO', 'CLÍNICA SAGRADA ESPERANÇA (MATERNITY SOS): Protocolo CSE-2026-0091 registado como Nível 1 Vermelho. Equipa obstétrica já alertada para a sua chegada no Zango 2.', 'Entregue'),
    (2, '+244912334455', 'SMS_ENVIADO', 'CLÍNICA SAGRADA ESPERANÇA: A viatura AMB-CSE-01 está a caminho do Zango 1. A nossa equipa de Neonatologia e Sala de Partos já recebeu o aviso prévio.', 'Entregue'),
    (6, '+244921998877', 'USSD_SESSION', 'Sessão *114# finalizada. Protocolo CSE-2026-0079 registado para atendimento programado (Nível 5 Azul) na Clínica Sagrada Esperança.', 'Entregue');

-- ----------------------------------------------------------------------------
-- 14. ESCALA DO CALL CENTER E EQUIPA CLÍNICA
-- ----------------------------------------------------------------------------
INSERT INTO escalas_operadores (usuario_id, turno, supervisor_responsavel_id, status_operador, total_atendimentos_turno, data_escala)
VALUES
    (3, 'Manhã (07h-15h)', 4, 'Disponível', 8, CURRENT_DATE),
    (6, 'Manhã (07h-15h)', 4, 'Em atendimento', 5, CURRENT_DATE);

-- ----------------------------------------------------------------------------
-- 15. AUDIT LOGS INICIAIS
-- ----------------------------------------------------------------------------
INSERT INTO audit_logs (usuario_id, usuario_nome, perfil, acao, entidade, entidade_id, ip_origem, detalhes)
VALUES
    (3, 'Teresa Neto', 'operador', 'TRIAGEM_5_CORES_VALIDADA', 'ocorrencias', '1', '192.168.1.15', 'Triagem Nível 1 - Vermelho (Emergente) atribuída ao protocolo CSE-2026-0091 com alerta automático multi-equipa.'),
    (6, 'Dra. Luísa Faria (Clínica Sagrada Esperança)', 'maternidade', 'ALOCACAO_LEITO_SINAIS_VITAIS', 'leitos', '3', '192.168.1.22', 'Leito URG-01 alocado a CSE-2026-0091 e registados sinais vitais iniciais com alerta hipertensivo.'),
    (4, 'Dr. Rui Kapapelo', 'supervisor', 'ALERTA_ACESSO_ZANGO3', 'zonas_vulneraveis', '1', '192.168.1.10', 'Validação de ponto de encontro alternativo na Rotunda do Zango 3 para viaturas convencionais.');

-- 0055_tarefas_ceo.sql
-- Tarefas CEO: quadro kanban da Diretoria para as tarefas que o CEO delega.
--   • etapas (colunas) configuráveis; a marcada como "final" conclui o card;
--   • cards com responsáveis, prazo, prioridade, checklist, comentários
--     (públicos e internos), anexos e histórico;
--   • o responsável acompanha os seus cards em Área Interna › Minhas Tarefas.
--
-- Idempotente: o banco de desenvolvimento é o de produção.

CREATE TABLE IF NOT EXISTS tarefas_ceo_etapas (
  id SERIAL PRIMARY KEY,
  nome TEXT NOT NULL,
  cor TEXT NOT NULL DEFAULT '#8a6c35',
  posicao INTEGER NOT NULL DEFAULT 0,
  final BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Etapas iniciais, só se o quadro ainda não tem nenhuma.
INSERT INTO tarefas_ceo_etapas (nome, cor, posicao, final)
SELECT e.nome, e.cor, e.posicao, e.final
  FROM (VALUES
    ('Entrada', '#6c757d', 0, FALSE),
    ('Em Andamento', '#2b579a', 1, FALSE),
    ('Aguardando Responsável', '#c98a1b', 2, FALSE),
    ('Concluído', '#1e7145', 3, TRUE)
  ) AS e(nome, cor, posicao, final)
 WHERE NOT EXISTS (SELECT 1 FROM tarefas_ceo_etapas);

CREATE TABLE IF NOT EXISTS tarefas_ceo_cards (
  id SERIAL PRIMARY KEY,
  -- Sem CASCADE: excluir uma etapa exige mover os cards antes.
  etapa_id INTEGER NOT NULL REFERENCES tarefas_ceo_etapas(id),
  titulo TEXT NOT NULL,
  descricao TEXT,
  prioridade TEXT NOT NULL DEFAULT 'media'
    CHECK (prioridade IN ('baixa', 'media', 'alta', 'urgente')),
  prazo DATE,
  posicao DOUBLE PRECISION NOT NULL DEFAULT 0,
  criado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  concluido_em TIMESTAMPTZ,
  arquivado_em TIMESTAMPTZ,
  arquivado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  -- Quando o aviso de prazo vencido foi dado (um por prazo; zera se mudar).
  aviso_atraso_em TIMESTAMPTZ,
  -- O responsável sinalizou que terminou (o CEO confere e conclui).
  sinalizado_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_cards_etapa
  ON tarefas_ceo_cards (etapa_id, posicao);

CREATE TABLE IF NOT EXISTS tarefas_ceo_responsaveis (
  card_id INTEGER NOT NULL REFERENCES tarefas_ceo_cards(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  atribuido_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (card_id, user_id)
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_responsaveis_user
  ON tarefas_ceo_responsaveis (user_id);

CREATE TABLE IF NOT EXISTS tarefas_ceo_checklist (
  id SERIAL PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES tarefas_ceo_cards(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  feito BOOLEAN NOT NULL DEFAULT FALSE,
  posicao INTEGER NOT NULL DEFAULT 0,
  feito_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  feito_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_checklist_card
  ON tarefas_ceo_checklist (card_id, posicao);

-- interno = só quem tem acesso ao quadro (o CEO) vê; o responsável não.
CREATE TABLE IF NOT EXISTS tarefas_ceo_comentarios (
  id SERIAL PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES tarefas_ceo_cards(id) ON DELETE CASCADE,
  autor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  autor_nome TEXT,
  texto TEXT NOT NULL,
  interno BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_comentarios_card
  ON tarefas_ceo_comentarios (card_id, created_at);

-- Mesmas colunas de files/archives (storage/documentos.js grava e baixa).
CREATE TABLE IF NOT EXISTS tarefas_ceo_anexos (
  id SERIAL PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES tarefas_ceo_cards(id) ON DELETE CASCADE,
  originalname TEXT NOT NULL,
  filename TEXT,
  public_id TEXT,
  storage TEXT NOT NULL DEFAULT 'cloudinary',
  blob_name TEXT,
  tamanho INTEGER,
  enviado_por INTEGER REFERENCES users(id) ON DELETE SET NULL,
  enviado_por_nome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_anexos_card
  ON tarefas_ceo_anexos (card_id);

-- Histórico do card (criado, movido, responsável, prazo, arquivado…).
CREATE TABLE IF NOT EXISTS tarefas_ceo_eventos (
  id SERIAL PRIMARY KEY,
  card_id INTEGER NOT NULL REFERENCES tarefas_ceo_cards(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  user_nome TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_tarefas_ceo_eventos_card
  ON tarefas_ceo_eventos (card_id, created_at);

-- Permissões da tela para o grupo Administrador (o grupo do CEO recebe
-- pela tela de Grupos & Permissões). Em banco novo o seed concede tudo.
INSERT INTO group_permissions (group_id, permission_key)
SELECT g.id, k.chave
  FROM user_groups g
 CROSS JOIN (VALUES ('tarefas_ceo.view'), ('tarefas_ceo.manage')) AS k(chave)
 WHERE g.slug = 'administrador'
ON CONFLICT DO NOTHING;

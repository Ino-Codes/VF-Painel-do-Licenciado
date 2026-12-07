// ═══════════════════════════════════════════════════════════════════════════
// Tarefas CEO — quadro kanban da Diretoria (/api/tarefas-ceo)
// ═══════════════════════════════════════════════════════════════════════════
// Quem tem tarefas_ceo.view vê o quadro inteiro; tarefas_ceo.manage cria,
// edita, move e arquiva. O responsável de um card (qualquer colaborador
// interno) não vê o quadro: vê só os próprios cards (GET /minhas), comenta,
// marca o checklist, anexa arquivos e sinaliza que terminou.
//
// Comentários internos (interno = true) só aparecem para quem vê o quadro.
//
// Avisos (sino + e-mail + WhatsApp):
//   • responsável: atribuído ao card, prazo alterado, card concluído
//     (entrou na etapa final) e card arquivado — não a cada movimentação;
//   • quem criou o card: comentário do responsável, conclusão sinalizada e
//     prazo vencido (checagem de hora em hora);
//   • menção (@) num comentário avisa a pessoa mencionada.
//
// WhatsApp (Zenvia): vai para quem tem telefone no cadastro. Mensagem que
// parte da empresa só é entregue fora da janela de 24h se for TEMPLATE
// aprovado pela Meta; por isso, com ZENVIA_TEMPLATE_TAREFA_AVISO configurado,
// o aviso sai pelo template (campos nome, aviso e link); sem ele, tenta texto
// livre, que só chega a quem falou com o número da empresa nas últimas 24h.
// ═══════════════════════════════════════════════════════════════════════════

const express = require("express");
const { isLoggedIn, checkPermission } = require("../middleware/auth.js");
const { montarEmail, escaparHtml, FRONTEND_URL } = require("../emailLayout.js");
const whatsapp = require("../whatsappSender.js");

const VER = "tarefas_ceo.view";
const GERIR = "tarefas_ceo.manage";

const PRIORIDADES = ["baixa", "media", "alta", "urgente"];
const TEXTO_MAX = 5000;
const TITULO_MAX = 200;
const COR_RE = /^#[0-9a-fA-F]{6}$/;

const linkDoQuadro = (id) => `/diretoria/tarefas-ceo?tarefa=${id}`;
const linkMinhas = (id) => `/internal/minhas-tarefas?tarefa=${id}`;

const dataBR = (iso) => {
  if (!iso) return "";
  const [a, m, d] = String(iso).slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

// Colunas do card devolvidas ao frontend. O prazo sai como texto
// (AAAA-MM-DD): como DATE o driver o converteria para meia-noite local.
const COLUNAS_CARD = `
  c.id, c.etapa_id, c.titulo, c.descricao, c.prioridade,
  to_char(c.prazo, 'YYYY-MM-DD') AS prazo,
  c.posicao, c.criado_por, c.concluido_em, c.arquivado_em, c.sinalizado_em,
  c.created_at, c.updated_at,
  e.nome AS etapa_nome, e.cor AS etapa_cor, e.final AS etapa_final,
  (c.prazo IS NOT NULL AND c.concluido_em IS NULL
    AND c.prazo < (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS atrasado,
  (c.prazo - (now() AT TIME ZONE 'America/Sao_Paulo')::date) AS dias_para_prazo,
  COALESCE((
    SELECT json_agg(json_build_object(
             'id', u.id, 'nome', u.nome, 'nickname', u.nickname,
             'avatar_url', u.avatar_url, 'setor', u.setor, 'cargo', u.cargo
           ) ORDER BY u.nome)
      FROM tarefas_ceo_responsaveis r JOIN users u ON u.id = r.user_id
     WHERE r.card_id = c.id
  ), '[]'::json) AS responsaveis,
  (SELECT COUNT(*)::int FROM tarefas_ceo_checklist k WHERE k.card_id = c.id) AS checklist_total,
  (SELECT COUNT(*)::int FROM tarefas_ceo_checklist k WHERE k.card_id = c.id AND k.feito) AS checklist_feitos,
  (SELECT COUNT(*)::int FROM tarefas_ceo_anexos a WHERE a.card_id = c.id) AS anexos_total,
  (SELECT COALESCE(NULLIF(u.nickname, ''), u.nome) FROM users u WHERE u.id = c.criado_por) AS criador_nome
`;

module.exports = function (pool, cloudinary, upload, resend, logActivity) {
  const router = express.Router();
  const documentos = require("../storage/documentos.js")(cloudinary);

  const temPerm = (req, chave) =>
    Array.isArray(req.user?.permissions) && req.user.permissions.includes(chave);

  const nomeDe = (req) => req.user?.nickname || req.user?.nome || req.user?.email || "Alguém";

  const texto = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  // ─── Avisos: sino + e-mail + WhatsApp ─────────────────────────────────────

  /** Aviso no WhatsApp: template aprovado, se houver; senão, texto livre. */
  async function avisarNoWhatsapp(pessoa, mensagem, caminho) {
    if (!whatsapp.isConfigured()) return;
    const para = whatsapp.toZenviaNumber(pessoa.telefone);
    if (!para) return;
    const nome = String(pessoa.nickname || pessoa.nome || "").trim().split(/\s+/)[0] || "colaborador";
    const link = `${FRONTEND_URL}${caminho}`;
    const templateId = process.env.ZENVIA_TEMPLATE_TAREFA_AVISO;
    if (templateId) {
      // Os campos precisam ter exatamente os nomes das variáveis do template.
      await whatsapp.sendTemplate(para, templateId, { nome, aviso: mensagem, link });
      return;
    }
    await whatsapp.sendText(para, `Olá, ${nome}!\n\n📋 ${mensagem}\n\nAbrir no Painel: ${link}`);
  }

  /**
   * Avisa pessoas no sino, por e-mail e no WhatsApp. Nunca avisa quem fez a
   * ação. Falha no aviso não desfaz a ação (só registra no console).
   */
  async function avisar(req, ids, { mensagem, link, assunto, titulo, corpoHtml, botao }) {
    const alvo = [...new Set((ids || []).filter((id) => id && id !== req.user.id))];
    if (alvo.length === 0) return;
    try {
      const pessoas = await pool.query(
        "SELECT id, email, nome, nickname, telefone FROM users WHERE id = ANY($1::int[])",
        [alvo],
      );
      for (const p of pessoas.rows) {
        const caminho = typeof link === "function" ? link(p.id) : link;
        pool
          .query("INSERT INTO notifications (user_id, message, link_to) VALUES ($1, $2, $3)", [
            p.id,
            mensagem,
            caminho,
          ])
          .catch((e) => console.warn("[tarefas-ceo] falha no aviso do sino:", e.message));
        if (p.email && process.env.EMAIL_FROM) {
          resend.emails
            .send({
              from: `Painel V-CORP <${process.env.EMAIL_FROM}>`,
              to: p.email,
              subject: `${assunto} - Painel V-CORP`,
              html: montarEmail({
                titulo,
                nome: p.nickname || p.nome,
                corpoHtml,
                botao: botao ? { texto: botao, caminho } : undefined,
              }),
            })
            .catch((e) => console.warn("[tarefas-ceo] falha no e-mail:", e.message));
        }
        avisarNoWhatsapp(p, mensagem, caminho).catch((e) =>
          console.warn("[tarefas-ceo] falha no WhatsApp:", e.message),
        );
      }
    } catch (e) {
      console.warn("[tarefas-ceo] falha ao avisar:", e.message);
    }
  }

  /** Resumo do card para o corpo dos e-mails. */
  const resumoHtml = (card, extra = "") => `
    <p style="background:#f8f9fa;border-left:4px solid #8a6c35;padding:12px 16px;border-radius:4px;">
      <strong>${escaparHtml(card.titulo)}</strong>
      ${card.prazo ? `<br/>Prazo: ${dataBR(card.prazo)}` : ""}
      ${extra}
    </p>`;

  // ─── Histórico ────────────────────────────────────────────────────────────

  const registrar = (cardId, tipo, descricao, req, cliente = pool) =>
    cliente
      .query(
        `INSERT INTO tarefas_ceo_eventos (card_id, tipo, descricao, user_id, user_nome)
         VALUES ($1, $2, $3, $4, $5)`,
        [cardId, tipo, descricao, req.user.id, nomeDe(req)],
      )
      .catch((e) => console.warn("[tarefas-ceo] falha no histórico:", e.message));

  // ─── Acesso a um card ─────────────────────────────────────────────────────

  async function carregarCard(id) {
    const r = await pool.query(
      `SELECT ${COLUNAS_CARD}
         FROM tarefas_ceo_cards c JOIN tarefas_ceo_etapas e ON e.id = c.etapa_id
        WHERE c.id = $1`,
      [id],
    );
    return r.rows[0] || null;
  }

  /**
   * Carrega o card e diz o que a pessoa pode fazer com ele:
   *   gestor      vê o quadro (e os comentários internos)
   *   editor      edita, move, arquiva
   *   responsavel é um dos responsáveis do card
   */
  async function acesso(req, cardId) {
    const id = Number(cardId);
    if (!Number.isInteger(id)) return { card: null };
    const card = await carregarCard(id);
    if (!card) return { card: null };
    const responsavel = card.responsaveis.some((r) => r.id === req.user.id);
    return {
      card,
      gestor: temPerm(req, VER),
      editor: temPerm(req, GERIR),
      responsavel,
    };
  }

  /**
   * Middleware: carrega o card de :id em req.tarefa e confere o acesso.
   *   "ver"        quem vê o quadro ou é responsável
   *   "participar" quem edita o quadro ou é responsável
   *   "editar"     quem edita o quadro
   */
  const comCard =
    (nivel, param = "id") =>
    async (req, res, next) => {
      try {
        const a = await acesso(req, req.params[param]);
        if (!a.card) return res.status(404).json({ error: "Tarefa não encontrada." });
        const ok =
          nivel === "ver"
            ? a.gestor || a.responsavel
            : nivel === "participar"
              ? a.editor || a.responsavel
              : a.editor;
        if (!ok) return res.status(403).json({ error: "Acesso negado." });
        req.tarefa = a;
        next();
      } catch (err) {
        console.error("[tarefas-ceo] erro ao carregar tarefa:", err);
        res.status(500).json({ error: "Erro ao carregar a tarefa." });
      }
    };

  /** Só colaboradores internos podem ser responsáveis. */
  async function responsaveisValidos(ids) {
    const lista = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger))];
    if (lista.length === 0) return [];
    const r = await pool.query(
      `SELECT u.id FROM users u
        WHERE u.id = ANY($1::int[])
          AND EXISTS (SELECT 1 FROM group_permissions gp
                       WHERE gp.group_id = u.group_id AND gp.permission_key = 'internal_access')`,
      [lista],
    );
    return r.rows.map((x) => x.id);
  }

  // ═══ ETAPAS ═══════════════════════════════════════════════════════════════

  router.get("/etapas", isLoggedIn, checkPermission(VER), async (req, res) => {
    try {
      const r = await pool.query(
        `SELECT e.*, (SELECT COUNT(*)::int FROM tarefas_ceo_cards c WHERE c.etapa_id = e.id) AS total_cards
           FROM tarefas_ceo_etapas e ORDER BY e.posicao, e.id`,
      );
      res.json(r.rows);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao listar etapas:", err);
      res.status(500).json({ error: "Erro ao listar as etapas." });
    }
  });

  router.post("/etapas", isLoggedIn, checkPermission(GERIR), async (req, res) => {
    const nome = texto(req.body?.nome, 60);
    const cor = COR_RE.test(req.body?.cor || "") ? req.body.cor : "#8a6c35";
    const final = req.body?.final === true;
    if (!nome) return res.status(400).json({ error: "Dê um nome à etapa." });
    try {
      if (final) await pool.query("UPDATE tarefas_ceo_etapas SET final = FALSE");
      const r = await pool.query(
        `INSERT INTO tarefas_ceo_etapas (nome, cor, final, posicao)
         VALUES ($1, $2, $3, COALESCE((SELECT MAX(posicao) + 1 FROM tarefas_ceo_etapas), 0))
         RETURNING *`,
        [nome, cor, final],
      );
      res.status(201).json({ ...r.rows[0], total_cards: 0 });
    } catch (err) {
      console.error("[tarefas-ceo] erro ao criar etapa:", err);
      res.status(500).json({ error: "Erro ao criar a etapa." });
    }
  });

  router.put("/etapas/:id", isLoggedIn, checkPermission(GERIR), async (req, res) => {
    const nome = texto(req.body?.nome, 60);
    const cor = COR_RE.test(req.body?.cor || "") ? req.body.cor : null;
    const final = req.body?.final === true;
    if (!nome) return res.status(400).json({ error: "Dê um nome à etapa." });
    try {
      // Uma etapa final só: é ela que marca o card como concluído.
      if (final) await pool.query("UPDATE tarefas_ceo_etapas SET final = FALSE WHERE id <> $1", [req.params.id]);
      const r = await pool.query(
        `UPDATE tarefas_ceo_etapas SET nome = $1, cor = COALESCE($2, cor), final = $3
          WHERE id = $4 RETURNING *`,
        [nome, cor, final, req.params.id],
      );
      if (r.rowCount === 0) return res.status(404).json({ error: "Etapa não encontrada." });
      res.json(r.rows[0]);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao editar etapa:", err);
      res.status(500).json({ error: "Erro ao editar a etapa." });
    }
  });

  router.put("/etapas-ordem", isLoggedIn, checkPermission(GERIR), async (req, res) => {
    const ordem = Array.isArray(req.body?.ordem) ? req.body.ordem.map(Number).filter(Number.isInteger) : [];
    if (ordem.length === 0) return res.status(400).json({ error: "Ordem inválida." });
    try {
      await pool.query(
        `UPDATE tarefas_ceo_etapas e SET posicao = o.pos - 1
           FROM unnest($1::int[]) WITH ORDINALITY AS o(id, pos)
          WHERE e.id = o.id`,
        [ordem],
      );
      res.json({ success: true });
    } catch (err) {
      console.error("[tarefas-ceo] erro ao reordenar etapas:", err);
      res.status(500).json({ error: "Erro ao reordenar as etapas." });
    }
  });

  // Excluir etapa com cards exige ?destino=<etapa> para onde eles vão.
  router.delete("/etapas/:id", isLoggedIn, checkPermission(GERIR), async (req, res) => {
    const id = Number(req.params.id);
    const destino = req.query.destino ? Number(req.query.destino) : null;
    const cliente = await pool.connect();
    try {
      await cliente.query("BEGIN");
      const total = await cliente.query("SELECT COUNT(*)::int AS n FROM tarefas_ceo_etapas");
      if (total.rows[0].n <= 1) {
        await cliente.query("ROLLBACK");
        return res.status(400).json({ error: "O quadro precisa de pelo menos uma etapa." });
      }
      const cards = await cliente.query("SELECT COUNT(*)::int AS n FROM tarefas_ceo_cards WHERE etapa_id = $1", [id]);
      if (cards.rows[0].n > 0) {
        if (!destino || destino === id) {
          await cliente.query("ROLLBACK");
          return res.status(409).json({
            error: "Escolha para qual etapa os cards desta etapa vão.",
            total_cards: cards.rows[0].n,
          });
        }
        const existe = await cliente.query("SELECT final FROM tarefas_ceo_etapas WHERE id = $1", [destino]);
        if (existe.rowCount === 0) {
          await cliente.query("ROLLBACK");
          return res.status(400).json({ error: "Etapa de destino não encontrada." });
        }
        await cliente.query(
          `UPDATE tarefas_ceo_cards
              SET etapa_id = $1, updated_at = NOW(),
                  posicao = posicao + COALESCE((SELECT MAX(posicao) + 1 FROM tarefas_ceo_cards WHERE etapa_id = $1), 0),
                  concluido_em = CASE WHEN $3 THEN COALESCE(concluido_em, NOW()) ELSE NULL END
            WHERE etapa_id = $2`,
          [destino, id, existe.rows[0].final],
        );
      }
      const r = await cliente.query("DELETE FROM tarefas_ceo_etapas WHERE id = $1", [id]);
      if (r.rowCount === 0) {
        await cliente.query("ROLLBACK");
        return res.status(404).json({ error: "Etapa não encontrada." });
      }
      await cliente.query("COMMIT");
      res.json({ success: true });
    } catch (err) {
      await cliente.query("ROLLBACK").catch(() => {});
      console.error("[tarefas-ceo] erro ao excluir etapa:", err);
      res.status(500).json({ error: "Erro ao excluir a etapa." });
    } finally {
      cliente.release();
    }
  });

  // ═══ CARDS ════════════════════════════════════════════════════════════════

  // Quadro (ativos) ou arquivados (?arquivados=1, com ?busca=).
  router.get("/cards", isLoggedIn, checkPermission(VER), async (req, res) => {
    const arquivados = req.query.arquivados === "1";
    const busca = texto(req.query.busca, 100);
    const params = [];
    let filtro = arquivados ? "c.arquivado_em IS NOT NULL" : "c.arquivado_em IS NULL";
    if (busca) {
      params.push(`%${busca}%`);
      filtro += ` AND (c.titulo ILIKE $${params.length} OR c.descricao ILIKE $${params.length})`;
    }
    try {
      const r = await pool.query(
        `SELECT ${COLUNAS_CARD}
           FROM tarefas_ceo_cards c JOIN tarefas_ceo_etapas e ON e.id = c.etapa_id
          WHERE ${filtro}
          ORDER BY ${arquivados ? "c.arquivado_em DESC" : "e.posicao, c.posicao, c.id"}
          ${arquivados ? "LIMIT 200" : ""}`,
        params,
      );
      res.json(r.rows);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao listar cards:", err);
      res.status(500).json({ error: "Erro ao listar as tarefas." });
    }
  });

  // Cards em que a pessoa é responsável (Área Interna › Minhas Tarefas).
  router.get("/minhas", isLoggedIn, async (req, res) => {
    try {
      const r = await pool.query(
        `SELECT ${COLUNAS_CARD}
           FROM tarefas_ceo_cards c JOIN tarefas_ceo_etapas e ON e.id = c.etapa_id
          WHERE c.arquivado_em IS NULL
            AND EXISTS (SELECT 1 FROM tarefas_ceo_responsaveis r WHERE r.card_id = c.id AND r.user_id = $1)
          ORDER BY (c.concluido_em IS NOT NULL), c.prazo NULLS LAST, c.created_at DESC`,
        [req.user.id],
      );
      res.json(r.rows);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao listar minhas tarefas:", err);
      res.status(500).json({ error: "Erro ao listar as suas tarefas." });
    }
  });

  // Detalhe: checklist, comentários (internos só para quem vê o quadro),
  // anexos e histórico.
  router.get("/cards/:id", isLoggedIn, comCard("ver"), async (req, res) => {
    const { card, gestor, editor, responsavel } = req.tarefa;
    try {
      const [checklist, comentarios, anexos, eventos, criador] = await Promise.all([
        pool.query(
          "SELECT id, texto, feito, posicao, feito_em FROM tarefas_ceo_checklist WHERE card_id = $1 ORDER BY posicao, id",
          [card.id],
        ),
        pool.query(
          `SELECT m.id, m.autor_id, m.autor_nome, m.texto, m.interno, m.created_at, u.avatar_url AS autor_avatar
             FROM tarefas_ceo_comentarios m LEFT JOIN users u ON u.id = m.autor_id
            WHERE m.card_id = $1 AND (NOT m.interno OR $2)
            ORDER BY m.created_at`,
          [card.id, gestor],
        ),
        pool.query(
          `SELECT id, originalname, tamanho, enviado_por, enviado_por_nome, created_at
             FROM tarefas_ceo_anexos WHERE card_id = $1 ORDER BY created_at`,
          [card.id],
        ),
        pool.query(
          "SELECT id, tipo, descricao, user_nome, created_at FROM tarefas_ceo_eventos WHERE card_id = $1 ORDER BY created_at",
          [card.id],
        ),
        pool.query("SELECT id, nome, nickname, avatar_url FROM users WHERE id = $1", [card.criado_por]),
      ]);
      res.json({
        ...card,
        criador: criador.rows[0] || null,
        checklist: checklist.rows,
        comentarios: comentarios.rows,
        anexos: anexos.rows,
        eventos: eventos.rows,
        permissoes: { gestor, editor, responsavel },
      });
    } catch (err) {
      console.error("[tarefas-ceo] erro ao abrir tarefa:", err);
      res.status(500).json({ error: "Erro ao abrir a tarefa." });
    }
  });

  router.post("/cards", isLoggedIn, checkPermission(GERIR), async (req, res) => {
    const titulo = texto(req.body?.titulo, TITULO_MAX);
    const descricao = texto(req.body?.descricao, TEXTO_MAX) || null;
    const prioridade = PRIORIDADES.includes(req.body?.prioridade) ? req.body.prioridade : "media";
    const prazo = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.prazo || "") ? req.body.prazo : null;
    if (!titulo) return res.status(400).json({ error: "Dê um título à tarefa." });
    try {
      const etapa = req.body?.etapa_id
        ? await pool.query("SELECT id, final FROM tarefas_ceo_etapas WHERE id = $1", [req.body.etapa_id])
        : await pool.query("SELECT id, final FROM tarefas_ceo_etapas ORDER BY posicao, id LIMIT 1");
      if (etapa.rowCount === 0) return res.status(400).json({ error: "Etapa não encontrada." });
      const responsaveis = await responsaveisValidos(req.body?.responsaveis);

      // Card novo entra no topo da etapa.
      const r = await pool.query(
        `INSERT INTO tarefas_ceo_cards (etapa_id, titulo, descricao, prioridade, prazo, criado_por, posicao, concluido_em)
         VALUES ($1, $2, $3, $4, $5, $6,
                 COALESCE((SELECT MIN(posicao) - 1 FROM tarefas_ceo_cards WHERE etapa_id = $1), 0),
                 CASE WHEN $7 THEN NOW() ELSE NULL END)
         RETURNING id`,
        [etapa.rows[0].id, titulo, descricao, prioridade, prazo, req.user.id, etapa.rows[0].final],
      );
      const id = r.rows[0].id;
      if (responsaveis.length) {
        await pool.query(
          "INSERT INTO tarefas_ceo_responsaveis (card_id, user_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING",
          [id, responsaveis],
        );
      }
      await registrar(id, "criado", "criou a tarefa", req);
      const card = await carregarCard(id);

      avisar(req, responsaveis, {
        mensagem: `${nomeDe(req)} atribuiu a você a tarefa "${card.titulo}".`,
        link: linkMinhas(id),
        assunto: "Nova tarefa atribuída a você",
        titulo: "Nova tarefa para você",
        corpoHtml: `<p>${escaparHtml(nomeDe(req))} atribuiu uma tarefa a você:</p>${resumoHtml(card)}`,
        botao: "Ver a tarefa",
      });

      logActivity(req.user.id, req.user.email, "Tarefa CEO Criada", `Tarefa #${id}: ${titulo}`, req.ipAddress);
      res.status(201).json(card);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao criar tarefa:", err);
      res.status(500).json({ error: "Erro ao criar a tarefa." });
    }
  });

  router.put("/cards/:id", isLoggedIn, comCard("editar"), async (req, res) => {
    const antes = req.tarefa.card;
    const titulo = texto(req.body?.titulo, TITULO_MAX);
    const descricao = texto(req.body?.descricao, TEXTO_MAX) || null;
    const prioridade = PRIORIDADES.includes(req.body?.prioridade) ? req.body.prioridade : antes.prioridade;
    const prazo = /^\d{4}-\d{2}-\d{2}$/.test(req.body?.prazo || "") ? req.body.prazo : null;
    if (!titulo) return res.status(400).json({ error: "Dê um título à tarefa." });
    try {
      const responsaveis = await responsaveisValidos(req.body?.responsaveis);
      const prazoMudou = (antes.prazo || null) !== prazo;

      await pool.query(
        `UPDATE tarefas_ceo_cards
            SET titulo = $1, descricao = $2, prioridade = $3, prazo = $4, updated_at = NOW(),
                aviso_atraso_em = CASE WHEN $5 THEN NULL ELSE aviso_atraso_em END
          WHERE id = $6`,
        [titulo, descricao, prioridade, prazo, prazoMudou, antes.id],
      );

      const idsAntes = antes.responsaveis.map((r) => r.id);
      const novos = responsaveis.filter((id) => !idsAntes.includes(id));
      const saiu = idsAntes.filter((id) => !responsaveis.includes(id));
      if (saiu.length) {
        await pool.query("DELETE FROM tarefas_ceo_responsaveis WHERE card_id = $1 AND user_id = ANY($2::int[])", [
          antes.id,
          saiu,
        ]);
      }
      if (novos.length) {
        await pool.query(
          "INSERT INTO tarefas_ceo_responsaveis (card_id, user_id) SELECT $1, unnest($2::int[]) ON CONFLICT DO NOTHING",
          [antes.id, novos],
        );
      }

      // Histórico do que mudou.
      if (titulo !== antes.titulo) await registrar(antes.id, "titulo", `renomeou para "${titulo}"`, req);
      if (prioridade !== antes.prioridade) await registrar(antes.id, "prioridade", `mudou a prioridade para ${prioridade}`, req);
      if (prazoMudou)
        await registrar(antes.id, "prazo", prazo ? `mudou o prazo para ${dataBR(prazo)}` : "tirou o prazo", req);
      if ((descricao || "") !== (antes.descricao || "")) await registrar(antes.id, "descricao", "editou a descrição", req);
      if (novos.length || saiu.length) {
        const nomes = await pool.query("SELECT id, COALESCE(nickname, nome) AS nome FROM users WHERE id = ANY($1::int[])", [
          [...novos, ...saiu],
        ]);
        const nome = (id) => nomes.rows.find((n) => n.id === id)?.nome || "alguém";
        if (novos.length) await registrar(antes.id, "responsavel", `atribuiu a ${novos.map(nome).join(", ")}`, req);
        if (saiu.length) await registrar(antes.id, "responsavel", `tirou ${saiu.map(nome).join(", ")}`, req);
      }

      const card = await carregarCard(antes.id);

      // Avisos: quem entrou recebe "atribuída"; quem já estava, "prazo".
      avisar(req, novos, {
        mensagem: `${nomeDe(req)} atribuiu a você a tarefa "${card.titulo}".`,
        link: linkMinhas(card.id),
        assunto: "Nova tarefa atribuída a você",
        titulo: "Nova tarefa para você",
        corpoHtml: `<p>${escaparHtml(nomeDe(req))} atribuiu uma tarefa a você:</p>${resumoHtml(card)}`,
        botao: "Ver a tarefa",
      });
      if (prazoMudou) {
        const continuaram = responsaveis.filter((id) => !novos.includes(id));
        avisar(req, continuaram, {
          mensagem: prazo
            ? `O prazo da tarefa "${card.titulo}" mudou para ${dataBR(prazo)}.`
            : `A tarefa "${card.titulo}" ficou sem prazo.`,
          link: linkMinhas(card.id),
          assunto: "Prazo de tarefa alterado",
          titulo: "O prazo da sua tarefa mudou",
          corpoHtml: `<p>${escaparHtml(nomeDe(req))} ${
            prazo ? `mudou o prazo para <strong>${dataBR(prazo)}</strong>` : "tirou o prazo"
          }${antes.prazo ? ` (antes: ${dataBR(antes.prazo)})` : ""}:</p>${resumoHtml(card)}`,
          botao: "Ver a tarefa",
        });
      }

      res.json(card);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao editar tarefa:", err);
      res.status(500).json({ error: "Erro ao editar a tarefa." });
    }
  });

  // Mover: etapa de destino e a ordem completa dos cards nela.
  router.put("/cards/:id/mover", isLoggedIn, comCard("editar"), async (req, res) => {
    const antes = req.tarefa.card;
    const etapaId = Number(req.body?.etapa_id);
    const ordem = Array.isArray(req.body?.ordem) ? req.body.ordem.map(Number).filter(Number.isInteger) : [];
    try {
      const etapa = await pool.query("SELECT id, nome, final FROM tarefas_ceo_etapas WHERE id = $1", [etapaId]);
      if (etapa.rowCount === 0) return res.status(400).json({ error: "Etapa não encontrada." });
      const destino = etapa.rows[0];
      const mudouDeEtapa = destino.id !== antes.etapa_id;

      await pool.query(
        `UPDATE tarefas_ceo_cards
            SET etapa_id = $1, updated_at = NOW(),
                concluido_em = CASE WHEN $2 THEN COALESCE(concluido_em, NOW()) ELSE NULL END
          WHERE id = $3`,
        [destino.id, destino.final, antes.id],
      );
      if (ordem.length > 1) {
        // Arrastou: a ordem completa da etapa de destino vem da tela.
        if (!ordem.includes(antes.id)) ordem.unshift(antes.id);
        await pool.query(
          `UPDATE tarefas_ceo_cards c SET posicao = o.pos
             FROM unnest($1::int[]) WITH ORDINALITY AS o(id, pos)
            WHERE c.id = o.id AND c.etapa_id = $2`,
          [ordem, destino.id],
        );
      } else if (mudouDeEtapa) {
        // "Mover para" (sem arrastar): entra no topo da etapa.
        await pool.query(
          `UPDATE tarefas_ceo_cards
              SET posicao = COALESCE((SELECT MIN(posicao) - 1 FROM tarefas_ceo_cards
                                       WHERE etapa_id = $1 AND id <> $2), 0)
            WHERE id = $2`,
          [destino.id, antes.id],
        );
      }

      if (mudouDeEtapa) {
        await registrar(antes.id, "etapa", `moveu de "${antes.etapa_nome}" para "${destino.nome}"`, req);
        // Só a conclusão avisa o responsável (não cada movimentação).
        if (destino.final && !antes.etapa_final) {
          avisar(req, antes.responsaveis.map((r) => r.id), {
            mensagem: `A tarefa "${antes.titulo}" foi concluída.`,
            link: linkMinhas(antes.id),
            assunto: "Tarefa concluída",
            titulo: "Tarefa concluída",
            corpoHtml: `<p>${escaparHtml(nomeDe(req))} marcou como concluída a tarefa:</p>${resumoHtml(antes)}`,
            botao: "Ver a tarefa",
          });
        }
      }
      res.json(await carregarCard(antes.id));
    } catch (err) {
      console.error("[tarefas-ceo] erro ao mover tarefa:", err);
      res.status(500).json({ error: "Erro ao mover a tarefa." });
    }
  });

  router.post("/cards/:id/arquivar", isLoggedIn, comCard("editar"), async (req, res) => {
    const card = req.tarefa.card;
    if (card.arquivado_em) return res.json(card);
    try {
      await pool.query(
        "UPDATE tarefas_ceo_cards SET arquivado_em = NOW(), arquivado_por = $1, updated_at = NOW() WHERE id = $2",
        [req.user.id, card.id],
      );
      await registrar(card.id, "arquivado", "arquivou a tarefa", req);
      avisar(req, card.responsaveis.map((r) => r.id), {
        mensagem: `A tarefa "${card.titulo}" foi arquivada.`,
        link: linkMinhas(card.id),
        assunto: "Tarefa arquivada",
        titulo: "Tarefa arquivada",
        corpoHtml: `<p>${escaparHtml(nomeDe(req))} arquivou a tarefa abaixo. Ela não aparece mais nas suas tarefas.</p>${resumoHtml(card)}`,
      });
      res.json(await carregarCard(card.id));
    } catch (err) {
      console.error("[tarefas-ceo] erro ao arquivar tarefa:", err);
      res.status(500).json({ error: "Erro ao arquivar a tarefa." });
    }
  });

  router.post("/cards/:id/restaurar", isLoggedIn, comCard("editar"), async (req, res) => {
    const card = req.tarefa.card;
    try {
      // Volta para o topo da mesma etapa.
      await pool.query(
        `UPDATE tarefas_ceo_cards
            SET arquivado_em = NULL, arquivado_por = NULL, updated_at = NOW(),
                posicao = COALESCE((SELECT MIN(posicao) - 1 FROM tarefas_ceo_cards
                                     WHERE etapa_id = $2 AND arquivado_em IS NULL), 0)
          WHERE id = $1`,
        [card.id, card.etapa_id],
      );
      await registrar(card.id, "restaurado", "restaurou a tarefa do arquivo", req);
      res.json(await carregarCard(card.id));
    } catch (err) {
      console.error("[tarefas-ceo] erro ao restaurar tarefa:", err);
      res.status(500).json({ error: "Erro ao restaurar a tarefa." });
    }
  });

  // O responsável avisa que terminou; quem criou o card confere e conclui.
  router.post("/cards/:id/sinalizar", isLoggedIn, comCard("participar"), async (req, res) => {
    const card = req.tarefa.card;
    if (!req.tarefa.responsavel) return res.status(403).json({ error: "Só o responsável sinaliza a conclusão." });
    try {
      await pool.query("UPDATE tarefas_ceo_cards SET sinalizado_em = NOW(), updated_at = NOW() WHERE id = $1", [card.id]);
      await registrar(card.id, "sinalizado", "sinalizou que terminou a tarefa", req);
      avisar(req, [card.criado_por], {
        mensagem: `${nomeDe(req)} sinalizou que terminou a tarefa "${card.titulo}".`,
        link: linkDoQuadro(card.id),
        assunto: "Tarefa sinalizada como concluída",
        titulo: "Um responsável terminou a tarefa",
        corpoHtml: `<p>${escaparHtml(nomeDe(req))} sinalizou que terminou a tarefa abaixo. Confira e conclua no quadro.</p>${resumoHtml(card)}`,
        botao: "Abrir no quadro",
      });
      res.json(await carregarCard(card.id));
    } catch (err) {
      console.error("[tarefas-ceo] erro ao sinalizar tarefa:", err);
      res.status(500).json({ error: "Erro ao sinalizar a tarefa." });
    }
  });

  // ═══ CHECKLIST ════════════════════════════════════════════════════════════
  // Quem edita o quadro monta a lista; o responsável também marca os itens.

  router.post("/cards/:id/checklist", isLoggedIn, comCard("editar"), async (req, res) => {
    const t = texto(req.body?.texto, 300);
    if (!t) return res.status(400).json({ error: "Escreva o item." });
    try {
      const r = await pool.query(
        `INSERT INTO tarefas_ceo_checklist (card_id, texto, posicao)
         VALUES ($1, $2, COALESCE((SELECT MAX(posicao) + 1 FROM tarefas_ceo_checklist WHERE card_id = $1), 0))
         RETURNING id, texto, feito, posicao, feito_em`,
        [req.tarefa.card.id, t],
      );
      res.status(201).json(r.rows[0]);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao criar item do checklist:", err);
      res.status(500).json({ error: "Erro ao criar o item." });
    }
  });

  // Carrega o item e confere o acesso pelo card dele.
  const comItem = (nivel) => async (req, res, next) => {
    try {
      const item = await pool.query("SELECT * FROM tarefas_ceo_checklist WHERE id = $1", [req.params.itemId]);
      if (item.rowCount === 0) return res.status(404).json({ error: "Item não encontrado." });
      req.params.id = String(item.rows[0].card_id);
      req.item = item.rows[0];
      return comCard(nivel)(req, res, next);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao carregar item:", err);
      res.status(500).json({ error: "Erro ao carregar o item." });
    }
  };

  router.put("/checklist/:itemId", isLoggedIn, comItem("participar"), async (req, res) => {
    const { editor } = req.tarefa;
    const feito = typeof req.body?.feito === "boolean" ? req.body.feito : req.item.feito;
    // Só quem edita o quadro muda o texto do item.
    const novoTexto = editor && req.body?.texto !== undefined ? texto(req.body.texto, 300) : req.item.texto;
    if (!novoTexto) return res.status(400).json({ error: "Escreva o item." });
    try {
      const r = await pool.query(
        `UPDATE tarefas_ceo_checklist
            SET texto = $1, feito = $2,
                feito_em = CASE WHEN $2 AND NOT feito THEN NOW() WHEN NOT $2 THEN NULL ELSE feito_em END,
                feito_por = CASE WHEN $2 AND NOT feito THEN $3 WHEN NOT $2 THEN NULL ELSE feito_por END
          WHERE id = $4
          RETURNING id, texto, feito, posicao, feito_em`,
        [novoTexto, feito, req.user.id, req.item.id],
      );
      if (feito !== req.item.feito) {
        await registrar(req.item.card_id, "checklist", `${feito ? "marcou" : "desmarcou"} "${req.item.texto}"`, req);
      }
      res.json(r.rows[0]);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao editar item do checklist:", err);
      res.status(500).json({ error: "Erro ao editar o item." });
    }
  });

  router.delete("/checklist/:itemId", isLoggedIn, comItem("editar"), async (req, res) => {
    try {
      await pool.query("DELETE FROM tarefas_ceo_checklist WHERE id = $1", [req.item.id]);
      res.json({ success: true });
    } catch (err) {
      console.error("[tarefas-ceo] erro ao excluir item do checklist:", err);
      res.status(500).json({ error: "Erro ao excluir o item." });
    }
  });

  // ═══ COMENTÁRIOS ══════════════════════════════════════════════════════════
  // Públicos: o CEO e os responsáveis veem os de todos. Internos: só quem vê
  // o quadro. Menções (@) avisam a pessoa, se ela participa do card.

  router.post("/cards/:id/comentarios", isLoggedIn, comCard("participar"), async (req, res) => {
    const { card, gestor, responsavel } = req.tarefa;
    const t = texto(req.body?.texto, TEXTO_MAX);
    const interno = req.body?.interno === true;
    if (!t) return res.status(400).json({ error: "Escreva o comentário." });
    if (interno && !gestor) return res.status(403).json({ error: "Comentário interno é só para a Diretoria." });
    try {
      const r = await pool.query(
        `INSERT INTO tarefas_ceo_comentarios (card_id, autor_id, autor_nome, texto, interno)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, autor_id, autor_nome, texto, interno, created_at`,
        [card.id, req.user.id, nomeDe(req), t, interno],
      );
      const comentario = { ...r.rows[0], autor_avatar: req.user.avatar_url || null };

      const participantes = [card.criado_por, ...card.responsaveis.map((p) => p.id)].filter(Boolean);
      const mencionados = (Array.isArray(req.body?.mencoes) ? req.body.mencoes : [])
        .map(Number)
        .filter((id) => participantes.includes(id))
        // Interno: só avisa quem pode ler (não os responsáveis).
        .filter((id) => !interno || id === card.criado_por);

      const linkPara = (id) => (id === card.criado_por ? linkDoQuadro(card.id) : linkMinhas(card.id));
      const corpo = `<p>${escaparHtml(nomeDe(req))} comentou na tarefa:</p>${resumoHtml(card)}
        <p style="white-space:pre-line;">${escaparHtml(t.length > 600 ? `${t.slice(0, 600)}…` : t)}</p>`;

      if (mencionados.length) {
        avisar(req, mencionados, {
          mensagem: `${nomeDe(req)} mencionou você na tarefa "${card.titulo}".`,
          link: linkPara,
          assunto: "Você foi mencionado numa tarefa",
          titulo: "Você foi mencionado",
          corpoHtml: corpo,
          botao: "Ver o comentário",
        });
      }
      // Comentário do responsável avisa quem criou o card.
      if (responsavel && !interno && !mencionados.includes(card.criado_por)) {
        avisar(req, [card.criado_por], {
          mensagem: `${nomeDe(req)} comentou na tarefa "${card.titulo}".`,
          link: linkDoQuadro(card.id),
          assunto: "Novo comentário numa tarefa",
          titulo: "Novo comentário",
          corpoHtml: corpo,
          botao: "Abrir no quadro",
        });
      }
      res.status(201).json(comentario);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao comentar:", err);
      res.status(500).json({ error: "Erro ao enviar o comentário." });
    }
  });

  // ═══ ANEXOS ═══════════════════════════════════════════════════════════════

  router.post(
    "/cards/:id/anexos",
    isLoggedIn,
    comCard("participar"),
    upload.single("arquivo"),
    async (req, res) => {
      if (!req.file) return res.status(400).json({ error: "Nenhum arquivo enviado." });
      const card = req.tarefa.card;
      try {
        const salvo = await documentos.salvar({
          file: req.file,
          nomeExibicao: req.file.originalname,
          pasta: "tarefas-ceo",
          category: "tarefas-ceo",
        });
        const r = await pool.query(
          `INSERT INTO tarefas_ceo_anexos
             (card_id, originalname, filename, public_id, storage, blob_name, tamanho, enviado_por, enviado_por_nome)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id, originalname, tamanho, enviado_por, enviado_por_nome, created_at`,
          [
            card.id,
            req.file.originalname,
            salvo.url,
            salvo.publicId,
            salvo.storage,
            salvo.blobName,
            req.file.size,
            req.user.id,
            nomeDe(req),
          ],
        );
        await registrar(card.id, "anexo", `anexou "${req.file.originalname}"`, req);
        res.status(201).json(r.rows[0]);
      } catch (err) {
        if (err.httpStatus) return res.status(err.httpStatus).json({ error: err.message });
        console.error("[tarefas-ceo] erro ao anexar:", err);
        res.status(500).json({ error: "Erro ao enviar o anexo." });
      }
    },
  );

  const comAnexo = (nivel) => async (req, res, next) => {
    try {
      const a = await pool.query("SELECT * FROM tarefas_ceo_anexos WHERE id = $1", [req.params.anexoId]);
      if (a.rowCount === 0) return res.status(404).json({ error: "Anexo não encontrado." });
      req.anexo = a.rows[0];
      req.params.id = String(a.rows[0].card_id);
      return comCard(nivel)(req, res, next);
    } catch (err) {
      console.error("[tarefas-ceo] erro ao carregar anexo:", err);
      res.status(500).json({ error: "Erro ao carregar o anexo." });
    }
  };

  // Link temporário (5 min) para baixar.
  router.get("/anexos/:anexoId/download", isLoggedIn, comAnexo("ver"), async (req, res) => {
    try {
      const url = await documentos.linkDeDownload(req.anexo);
      res.json({ url });
    } catch (err) {
      if (err.httpStatus) return res.status(err.httpStatus).json({ error: err.message });
      console.error("[tarefas-ceo] erro no download:", err);
      res.status(500).json({ error: "Erro ao baixar o anexo." });
    }
  });

  // Exclui quem edita o quadro ou quem enviou o arquivo.
  router.delete("/anexos/:anexoId", isLoggedIn, comAnexo("participar"), async (req, res) => {
    if (!req.tarefa.editor && req.anexo.enviado_por !== req.user.id) {
      return res.status(403).json({ error: "Só quem enviou o arquivo pode excluí-lo." });
    }
    try {
      await documentos.excluir(req.anexo).catch((e) => console.warn("[tarefas-ceo] arquivo não apagado:", e.message));
      await pool.query("DELETE FROM tarefas_ceo_anexos WHERE id = $1", [req.anexo.id]);
      await registrar(req.anexo.card_id, "anexo", `excluiu o anexo "${req.anexo.originalname}"`, req);
      res.json({ success: true });
    } catch (err) {
      console.error("[tarefas-ceo] erro ao excluir anexo:", err);
      res.status(500).json({ error: "Erro ao excluir o anexo." });
    }
  });

  // ═══ PRAZO VENCIDO ════════════════════════════════════════════════════════
  // De hora em hora: avisa quem criou o card, uma vez por prazo. O UPDATE
  // ... RETURNING garante que duas instâncias (ex.: uma local apontando para
  // o mesmo banco) não avisem em dobro.

  async function verificarAtrasos() {
    try {
      const r = await pool.query(
        `UPDATE tarefas_ceo_cards c
            SET aviso_atraso_em = NOW()
          WHERE c.prazo IS NOT NULL
            AND c.prazo < (now() AT TIME ZONE 'America/Sao_Paulo')::date
            AND c.concluido_em IS NULL
            AND c.arquivado_em IS NULL
            AND c.aviso_atraso_em IS NULL
            AND c.criado_por IS NOT NULL
        RETURNING c.id, c.titulo, to_char(c.prazo, 'YYYY-MM-DD') AS prazo, c.criado_por`,
      );
      for (const card of r.rows) {
        const nomes = await pool.query(
          `SELECT COALESCE(u.nickname, u.nome) AS nome
             FROM tarefas_ceo_responsaveis t JOIN users u ON u.id = t.user_id
            WHERE t.card_id = $1 ORDER BY u.nome`,
          [card.id],
        );
        const quem = nomes.rows.map((n) => n.nome).join(", ");
        // "Sistema" como autor: avisar() ignora só o próprio autor da ação.
        await avisar({ user: { id: 0 } }, [card.criado_por], {
          mensagem: `O prazo da tarefa "${card.titulo}" venceu em ${dataBR(card.prazo)}.`,
          link: linkDoQuadro(card.id),
          assunto: "Prazo de tarefa vencido",
          titulo: "Uma tarefa passou do prazo",
          corpoHtml: `<p>A tarefa abaixo passou do prazo e ainda não foi concluída.</p>${resumoHtml(
            card,
            quem ? `<br/>Responsável: ${escaparHtml(quem)}` : "",
          )}`,
          botao: "Abrir no quadro",
        });
      }
    } catch (e) {
      console.warn("[tarefas-ceo] falha ao verificar prazos:", e.message);
    }
  }

  if (process.env.NODE_ENV !== "test") {
    setTimeout(verificarAtrasos, 60 * 1000).unref?.();
    setInterval(verificarAtrasos, 60 * 60 * 1000).unref?.();
  }

  return router;
};

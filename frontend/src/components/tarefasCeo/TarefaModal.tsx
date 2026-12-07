import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiActivity,
  FiArchive,
  FiBell,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiEdit2,
  FiEye,
  FiLock,
  FiMessageSquare,
  FiPaperclip,
  FiPlus,
  FiRotateCcw,
  FiTrash2,
  FiUpload,
  FiUser,
  FiX,
} from "react-icons/fi";
import { IoCloseSharp } from "react-icons/io5";
import api from "../../api.ts";
import { useAuth } from "../../context/AuthContext.tsx";
import Modal from "../ui/Modal.tsx";
import ConfirmationModal from "../ui/ConfirmationModal.tsx";
import LoadingSpinner from "../ui/LoadingSpinner.tsx";
import { saidaAnimada } from "../../utils/animacao.ts";
import FormTarefa, { DadosTarefa } from "./FormTarefa.tsx";
import { AvatarPessoa } from "./Pessoas.tsx";
import {
  CardTarefa,
  Comentario,
  DetalheTarefa,
  Etapa,
  Pessoa,
  dataBR,
  nomeCurto,
  quando,
  rotuloPrioridade,
  situacaoPrazo,
  tamanhoLegivel,
} from "./tarefas.ts";

interface Props {
  id: number;
  onClose: () => void;
  /** Avisa a tela de fora que a tarefa mudou (recarregar o quadro/lista). */
  onMudou?: (card?: CardTarefa) => void;
  /** Só no quadro: para "Mover para" e editar. */
  etapas?: Etapa[];
  pessoas?: Pessoa[];
}

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;
const comLinks = (texto: string) =>
  texto.split(URL_RE).map((parte, i) =>
    i % 2 === 1 ? (
      <a key={i} href={parte} target="_blank" rel="noopener noreferrer">
        {parte}
      </a>
    ) : (
      <React.Fragment key={i}>{parte}</React.Fragment>
    ),
  );

const escaparRegex = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Separa as menções (@Nome de quem participa da tarefa) do resto do texto e
 * as destaca. `links` liga os links clicáveis (comentários já enviados); no
 * campo de digitação fica desligado, porque ali é só o desenho por trás.
 */
const comMencoes = (texto: string, nomes: string[], links = true): React.ReactNode[] => {
  const validos = Array.from(new Set(nomes.filter(Boolean))).sort((a, b) => b.length - a.length);
  const resto = (t: string, k: string) => (links ? <React.Fragment key={k}>{comLinks(t)}</React.Fragment> : t);
  if (validos.length === 0) return [resto(texto, "t")];
  const re = new RegExp(`(@(?:${validos.map(escaparRegex).join("|")}))(?![\\p{L}])`, "gu");
  return texto.split(re).map((parte, i) =>
    i % 2 === 1 ? (
      <mark key={i} className="tarefa-mencao">
        {parte}
      </mark>
    ) : (
      resto(parte, String(i))
    ),
  );
};

// Detalhe de uma tarefa. Serve ao CEO (quadro) e ao responsável (Minhas
// Tarefas): o que aparece depende das permissões que a API devolve.
const TarefaModal: React.FC<Props> = ({ id, onClose, onMudou, etapas, pessoas = [] }) => {
  const { user } = useAuth() as any;
  const [t, setT] = useState<DetalheTarefa | null>(null);
  const [erro, setErro] = useState(false);
  const [editando, setEditando] = useState(false);
  const [aba, setAba] = useState<"conversa" | "interno">("conversa");
  const [novoItem, setNovoItem] = useState("");
  const [enviandoAnexo, setEnviandoAnexo] = useState(false);
  const [confirmar, setConfirmar] = useState<null | "arquivar" | { anexo: number; nome: string } | { item: number }>(
    null,
  );

  const carregar = useCallback(async () => {
    try {
      const r = await api.get(`/api/tarefas-ceo/cards/${id}`);
      setT(r.data);
      setErro(false);
    } catch {
      setErro(true);
    }
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const p = t?.permissoes;
  const podeParticipar = !!p && (p.editor || p.responsavel);

  // Aplica a resposta da API e avisa a tela de fora.
  const atualizar = (card?: CardTarefa) => {
    carregar();
    onMudou?.(card);
  };

  const erroDaApi = (err: any, padrao: string) => toast.error(err?.response?.data?.error || padrao);

  // ─── Ações do card ──────────────────────────────────────────────────────────

  const salvarEdicao = async (dados: DadosTarefa) => {
    try {
      const r = await api.put(`/api/tarefas-ceo/cards/${id}`, {
        titulo: dados.titulo,
        descricao: dados.descricao,
        prioridade: dados.prioridade,
        prazo: dados.prazo || null,
        responsaveis: dados.responsaveis,
      });
      toast.success("Tarefa atualizada.");
      setEditando(false);
      atualizar(r.data);
    } catch (err) {
      erroDaApi(err, "Não foi possível salvar.");
    }
  };

  const mover = async (etapaId: number) => {
    try {
      const r = await api.put(`/api/tarefas-ceo/cards/${id}/mover`, { etapa_id: etapaId, ordem: [id] });
      if (r.data?.etapa_final && !t?.etapa_final) toast.success("Tarefa concluída. Os responsáveis foram avisados.");
      atualizar(r.data);
    } catch (err) {
      erroDaApi(err, "Não foi possível mover.");
    }
  };

  const arquivar = async () => {
    setConfirmar(null);
    try {
      const r = await api.post(`/api/tarefas-ceo/cards/${id}/arquivar`);
      toast.success("Tarefa arquivada.");
      onMudou?.(r.data);
      onClose();
    } catch (err) {
      erroDaApi(err, "Não foi possível arquivar.");
    }
  };

  const restaurar = async () => {
    try {
      const r = await api.post(`/api/tarefas-ceo/cards/${id}/restaurar`);
      toast.success("Tarefa restaurada no quadro.");
      atualizar(r.data);
    } catch (err) {
      erroDaApi(err, "Não foi possível restaurar.");
    }
  };

  const sinalizar = async () => {
    try {
      const r = await api.post(`/api/tarefas-ceo/cards/${id}/sinalizar`);
      toast.success("Pronto! Quem delegou a tarefa foi avisado.");
      atualizar(r.data);
    } catch (err) {
      erroDaApi(err, "Não foi possível sinalizar.");
    }
  };

  // ─── Checklist ──────────────────────────────────────────────────────────────

  const marcar = async (itemId: number, feito: boolean) => {
    // Otimista: marca na hora e desfaz se der erro.
    setT((x) => x && { ...x, checklist: x.checklist.map((i) => (i.id === itemId ? { ...i, feito } : i)) });
    try {
      await api.put(`/api/tarefas-ceo/checklist/${itemId}`, { feito });
      onMudou?.();
    } catch (err) {
      erroDaApi(err, "Não foi possível marcar o item.");
      carregar();
    }
  };

  const adicionarItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const texto = novoItem.trim();
    if (!texto) return;
    try {
      const r = await api.post(`/api/tarefas-ceo/cards/${id}/checklist`, { texto });
      setT((x) => x && { ...x, checklist: [...x.checklist, r.data] });
      setNovoItem("");
      onMudou?.();
    } catch (err) {
      erroDaApi(err, "Não foi possível adicionar o item.");
    }
  };

  const excluirItem = async (itemId: number) => {
    setConfirmar(null);
    try {
      await api.delete(`/api/tarefas-ceo/checklist/${itemId}`);
      setT((x) => x && { ...x, checklist: x.checklist.filter((i) => i.id !== itemId) });
      onMudou?.();
    } catch (err) {
      erroDaApi(err, "Não foi possível excluir o item.");
    }
  };

  // ─── Anexos ─────────────────────────────────────────────────────────────────

  const enviarAnexo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = "";
    if (!arquivo) return;
    setEnviandoAnexo(true);
    try {
      const form = new FormData();
      form.append("arquivo", arquivo);
      await api.post(`/api/tarefas-ceo/cards/${id}/anexos`, form);
      toast.success("Arquivo anexado.");
      atualizar();
    } catch (err) {
      erroDaApi(err, "Não foi possível anexar o arquivo.");
    } finally {
      setEnviandoAnexo(false);
    }
  };

  const baixar = async (anexoId: number) => {
    try {
      const r = await api.get(`/api/tarefas-ceo/anexos/${anexoId}/download`);
      window.open(r.data.url, "_blank", "noopener");
    } catch (err) {
      erroDaApi(err, "Não foi possível baixar o arquivo.");
    }
  };

  const excluirAnexo = async (anexoId: number) => {
    setConfirmar(null);
    try {
      await api.delete(`/api/tarefas-ceo/anexos/${anexoId}`);
      atualizar();
    } catch (err) {
      erroDaApi(err, "Não foi possível excluir o anexo.");
    }
  };

  // ─── Fechar ─────────────────────────────────────────────────────────────────

  // Esc fecha, a não ser que haja uma confirmação por cima, o formulário de
  // edição aberto ou texto digitado no campo em foco (para não perder o
  // rascunho de um comentário).
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || confirmar || editando) return;
      const alvo = e.target as HTMLInputElement | null;
      if (alvo && (alvo.tagName === "TEXTAREA" || alvo.tagName === "INPUT") && alvo.value) return;
      onClose();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [confirmar, editando, onClose]);

  // Clique no fundo fecha, mas só se o clique começou no fundo: arrastar para
  // selecionar um texto e soltar fora da janela não a fecha.
  const comecouNoFundo = useRef(false);

  const casca = (topo: React.ReactNode, corpo: React.ReactNode) => (
    <div
      ref={saidaAnimada}
      className="modal-overlay"
      onMouseDown={(e) => (comecouNoFundo.current = e.target === e.currentTarget)}
      onClick={(e) => {
        if (comecouNoFundo.current && e.target === e.currentTarget) onClose();
      }}
    >
      <div className="detail-ticket-modal tarefa-detalhe" role="dialog" aria-modal="true" aria-labelledby="tarefa-detalhe-titulo">
        <div className="ticket-modal-topbar">
          <div className="ticket-modal-topbar-left tarefa-detalhe-selos">{topo}</div>
          <button type="button" className="modal-close-button" onClick={onClose} aria-label="Fechar">
            <IoCloseSharp aria-hidden="true" />
          </button>
        </div>
        {corpo}
      </div>
    </div>
  );

  // ─── Render ─────────────────────────────────────────────────────────────────

  if (erro) {
    return casca(
      <span className="ticket-modal-id">Tarefa #{id}</span>,
      <div className="tarefa-detalhe-aviso">
        <h2 id="tarefa-detalhe-titulo" className="kanban-modal-title">
          Não foi possível abrir esta tarefa
        </h2>
        <p>Ela pode ter sido arquivada ou você não tem mais acesso.</p>
      </div>,
    );
  }

  if (!t) {
    return casca(
      <span className="ticket-modal-id" id="tarefa-detalhe-titulo">
        Tarefa #{id}
      </span>,
      <div className="tarefa-detalhe-aviso">
        <LoadingSpinner variant="inline" label="Abrindo a tarefa" />
      </div>,
    );
  }

  if (editando) {
    return (
      <Modal onClose={() => setEditando(false)} title="Editar tarefa" className="tarefa-modal tarefa-modal--form">
        <FormTarefa
          pessoas={pessoas}
          textoSalvar="Salvar alterações"
          inicial={{
            titulo: t.titulo,
            descricao: t.descricao || "",
            prioridade: t.prioridade,
            prazo: t.prazo || "",
            responsaveis: t.responsaveis.map((r) => r.id),
          }}
          onSalvar={salvarEdicao}
          onCancelar={() => setEditando(false)}
        />
      </Modal>
    );
  }

  const prazo = situacaoPrazo(t);
  const feitos = t.checklist.filter((i) => i.feito).length;
  const comentarios = t.comentarios.filter((c) => (aba === "interno" ? c.interno : !c.interno));
  const arquivada = !!t.arquivado_em;
  const concluida = !!t.concluido_em;
  const etapaFinal = etapas?.find((e) => e.final);
  const participantes = [t.criador, ...t.responsaveis].filter(
    (x, i, a): x is Pessoa => !!x && x.id !== user?.id && a.findIndex((y) => y?.id === x.id) === i,
  );

  return (
    <>
      {casca(
        <>
          <span className="tarefa-selo-etapa" style={{ "--etapa-cor": t.etapa_cor } as React.CSSProperties}>
            {t.etapa_nome}
          </span>
          <span className={`tarefa-prioridade tarefa-prioridade--${t.prioridade}`}>{rotuloPrioridade(t.prioridade)}</span>
          {arquivada && <span className="tarefa-selo-arquivada">Arquivada</span>}
          <span className="ticket-modal-id">#{t.id}</span>
        </>,
        <div className="ticket-modal-body tarefa-detalhe-corpo">
          {/* ── Esquerda: o que é a tarefa e a conversa ── */}
          <div className="kanban-modal-left tarefa-detalhe-esquerda">
            <div className="tarefa-detalhe-cabeca">
              <h2 className="kanban-modal-title" id="tarefa-detalhe-titulo">
                {t.titulo}
              </h2>
              {t.sinalizado_em && !concluida && (
                <p className="tarefa-aviso-sinal">
                  <FiCheckCircle aria-hidden="true" />
                  {p?.responsavel && !p.gestor
                    ? `Você sinalizou que terminou em ${quando(t.sinalizado_em)}. Aguardando a conferência.`
                    : `O responsável sinalizou que terminou em ${quando(t.sinalizado_em)}. Confira e conclua a tarefa.`}
                </p>
              )}
            </div>

            <div className="tarefa-detalhe-conteudo">
              <div className="ticket-modal-field">
                <span className="ticket-modal-field-label">Descrição</span>
                {t.descricao ? (
                  <p className="kanban-modal-desc tarefa-descricao">{comLinks(t.descricao)}</p>
                ) : (
                  <p className="tarefa-vazio">Sem descrição.</p>
                )}
              </div>

              <section className="ticket-modal-field">
                <div className="tarefa-secao-topo">
                  <span className="ticket-modal-field-label">Checklist</span>
                  {t.checklist.length > 0 && (
                    <span className="tarefa-contagem">
                      {feitos} de {t.checklist.length}
                    </span>
                  )}
                </div>
                {t.checklist.length > 0 && (
                  <div className="tarefa-progresso" aria-hidden="true">
                    <span
                      className="tarefa-progresso-barra"
                      style={{ "--progresso": `${(feitos / t.checklist.length) * 100}%` } as React.CSSProperties}
                    />
                  </div>
                )}
                {t.checklist.length === 0 && !(p?.editor && !arquivada) && <p className="tarefa-vazio">Sem itens.</p>}
                {t.checklist.length > 0 && (
                  <ul className="tarefa-checklist">
                    {t.checklist.map((item) => (
                      <li key={item.id} className={item.feito ? "tarefa-check--feito" : undefined}>
                        <label>
                          <input
                            type="checkbox"
                            checked={item.feito}
                            disabled={!podeParticipar || arquivada}
                            onChange={(e) => marcar(item.id, e.target.checked)}
                          />
                          <span>{item.texto}</span>
                        </label>
                        {p?.editor && !arquivada && (
                          <button
                            type="button"
                            className="tarefa-icone-acao tarefa-icone-acao--perigo"
                            onClick={() => setConfirmar({ item: item.id })}
                            aria-label={`Excluir o item ${item.texto}`}
                            title="Excluir item"
                          >
                            <FiX aria-hidden="true" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {p?.editor && !arquivada && (
                  <form className="tarefa-check-novo" onSubmit={adicionarItem}>
                    <FiPlus aria-hidden="true" className="tarefa-check-novo-icone" />
                    <input
                      type="text"
                      className="tarefa-check-novo-campo"
                      placeholder="Adicionar item e teclar Enter"
                      aria-label="Novo item do checklist"
                      maxLength={300}
                      value={novoItem}
                      onChange={(e) => setNovoItem(e.target.value)}
                    />
                    {novoItem.trim() && (
                      <button type="submit" className="form-button form-button--add tarefa-check-novo-botao">
                        Adicionar
                      </button>
                    )}
                  </form>
                )}
              </section>

              <section className="ticket-modal-field tarefa-conversa">
                <div className="tarefa-secao-topo">
                  <span className="ticket-modal-field-label">Comentários</span>
                  {p?.gestor && (
                    <div className="tarefa-abas" role="tablist" aria-label="Tipo de comentário">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={aba === "conversa"}
                        className={`tarefa-aba${aba === "conversa" ? " tarefa-aba--ativa" : ""}`}
                        onClick={() => setAba("conversa")}
                      >
                        <FiMessageSquare aria-hidden="true" /> Conversa
                        <span>{t.comentarios.filter((c) => !c.interno).length}</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={aba === "interno"}
                        className={`tarefa-aba tarefa-aba--interno${aba === "interno" ? " tarefa-aba--ativa" : ""}`}
                        onClick={() => setAba("interno")}
                      >
                        <FiLock aria-hidden="true" /> Notas internas
                        <span>{t.comentarios.filter((c) => c.interno).length}</span>
                      </button>
                    </div>
                  )}
                </div>
                <p className={`tarefa-aviso-visibilidade${aba === "interno" ? " tarefa-aviso-visibilidade--interno" : ""}`}>
                  {aba === "interno" ? (
                    <>
                      <FiLock aria-hidden="true" /> Só a Diretoria vê estas notas. Os responsáveis não têm acesso.
                    </>
                  ) : (
                    <>
                      <FiEye aria-hidden="true" /> Quem delegou e os responsáveis veem todos os comentários desta conversa.
                    </>
                  )}
                </p>
                <ListaDeComentarios
                  comentarios={comentarios}
                  meuId={user?.id}
                  interno={aba === "interno"}
                  nomes={[t.criador, ...t.responsaveis].filter((x): x is Pessoa => !!x).map(nomeCurto)}
                />
                {podeParticipar && !arquivada && (
                  <NovoComentario
                    // Rascunho separado por aba: o que foi escrito para a
                    // conversa não vira nota interna (nem o contrário).
                    key={aba}
                    cardId={t.id}
                    interno={aba === "interno"}
                    participantes={aba === "interno" ? participantes.filter((x) => x.id === t.criado_por) : participantes}
                    onEnviado={(c) => setT((x) => x && { ...x, comentarios: [...x.comentarios, c] })}
                  />
                )}
              </section>

              <details className="tarefa-historico">
                <summary>
                  <FiActivity aria-hidden="true" /> Histórico <span className="tarefa-contagem">({t.eventos.length})</span>
                </summary>
                <ol>
                  {t.eventos.map((ev) => (
                    <li key={ev.id}>
                      <strong>{ev.user_nome || "Alguém"}</strong> {ev.descricao}
                      <time dateTime={ev.created_at}>{quando(ev.created_at)}</time>
                    </li>
                  ))}
                </ol>
              </details>
            </div>
          </div>

          {/* ── Direita: situação, pessoas, dados e ações ── */}
          <div className="kanban-modal-right tarefa-detalhe-direita">
            {p?.editor && etapas && !arquivada && (
              <div className="kanban-classificacao">
                <label className="kanban-modal-resolution-label" htmlFor="tarefa-mover">
                  Etapa
                </label>
                <select
                  id="tarefa-mover"
                  className="form-select"
                  value={t.etapa_id}
                  onChange={(e) => mover(Number(e.target.value))}
                >
                  {etapas.map((et) => (
                    <option key={et.id} value={et.id}>
                      {et.nome}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {p?.editor && !arquivada && !concluida && etapaFinal && (
              <button type="button" className="ticket-modal-action-btn btn-icon-text" onClick={() => mover(etapaFinal.id)}>
                <FiCheckCircle aria-hidden="true" />
                {t.sinalizado_em ? "Conferir e concluir" : "Concluir tarefa"}
              </button>
            )}

            {p?.responsavel && !p.editor && !concluida && !arquivada && !t.sinalizado_em && (
              <button type="button" className="ticket-modal-action-btn btn-icon-text" onClick={sinalizar}>
                <FiCheck aria-hidden="true" /> Sinalizar que terminei
              </button>
            )}

            {concluida && (
              <div className="kanban-modal-concluded">
                <FiCheckCircle aria-hidden="true" /> Tarefa concluída
              </div>
            )}

            <div className="tarefa-campo">
              <span className="kanban-modal-resolution-label">Responsáveis</span>
              {t.responsaveis.length === 0 ? (
                <span className="tarefa-vazio">Ninguém ainda</span>
              ) : (
                <ul className="tarefa-pessoas">
                  {t.responsaveis.map((r) => (
                    <li key={r.id} className="ticket-modal-attendant">
                      <AvatarPessoa pessoa={r} tamanho="m" />
                      <span className="ticket-modal-attendant-info">
                        <span className="ticket-modal-attendant-name">{r.nome}</span>
                        {(r.cargo || r.setor) && (
                          <span className="ticket-modal-attendant-label">{[r.cargo, r.setor].filter(Boolean).join(" · ")}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="ticket-modal-meta tarefa-meta">
              <div className="ticket-modal-meta-row">
                <FiCalendar className="ticket-modal-meta-icon" aria-hidden="true" />
                <span className="ticket-modal-meta-label">Prazo</span>
                <span className={`ticket-modal-meta-value${prazo === "vencido" ? " tarefa-dado--vencido" : ""}`}>
                  {t.prazo ? dataBR(t.prazo) : "Sem prazo"}
                  {prazo === "vencido" && " (vencido)"}
                </span>
              </div>
              <div className="ticket-modal-meta-row">
                <FiUser className="ticket-modal-meta-icon" aria-hidden="true" />
                <span className="ticket-modal-meta-label">Delegada por</span>
                <span className="ticket-modal-meta-value">{t.criador ? nomeCurto(t.criador) : "—"}</span>
              </div>
              <div className="ticket-modal-meta-row">
                <FiClock className="ticket-modal-meta-icon" aria-hidden="true" />
                <span className="ticket-modal-meta-label">Criada em</span>
                <span className="ticket-modal-meta-value">{quando(t.created_at)}</span>
              </div>
              {t.concluido_em && (
                <div className="ticket-modal-meta-row">
                  <FiCheckCircle className="ticket-modal-meta-icon" aria-hidden="true" />
                  <span className="ticket-modal-meta-label">Concluída em</span>
                  <span className="ticket-modal-meta-value">{quando(t.concluido_em)}</span>
                </div>
              )}
            </div>

            <div className="tarefa-campo">
              <span className="kanban-modal-resolution-label">
                Anexos {t.anexos.length > 0 && <span className="tarefa-contagem">({t.anexos.length})</span>}
              </span>
              {t.anexos.length === 0 && !(podeParticipar && !arquivada) && (
                <span className="tarefa-vazio">Nenhum arquivo</span>
              )}
              {t.anexos.length > 0 && (
                <ul className="tarefa-anexos">
                  {t.anexos.map((a) => (
                    <li key={a.id}>
                      <button type="button" className="tarefa-anexo" onClick={() => baixar(a.id)} title="Baixar">
                        <FiPaperclip aria-hidden="true" />
                        <span>
                          {a.originalname}
                          <small>{[tamanhoLegivel(a.tamanho), a.enviado_por_nome].filter(Boolean).join(" · ")}</small>
                        </span>
                        <FiDownload aria-hidden="true" className="tarefa-anexo-baixar" />
                      </button>
                      {(p?.editor || a.enviado_por === user?.id) && !arquivada && (
                        <button
                          type="button"
                          className="tarefa-icone-acao tarefa-icone-acao--perigo"
                          onClick={() => setConfirmar({ anexo: a.id, nome: a.originalname })}
                          aria-label={`Excluir ${a.originalname}`}
                          title="Excluir anexo"
                        >
                          <FiTrash2 aria-hidden="true" />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {podeParticipar && !arquivada && (
                <label className={`tarefa-enviar-anexo${enviandoAnexo ? " tarefa-enviar-anexo--ocupado" : ""}`}>
                  <FiUpload aria-hidden="true" /> {enviandoAnexo ? "Enviando..." : "Anexar arquivo"}
                  <input type="file" className="file-upload-input" onChange={enviarAnexo} disabled={enviandoAnexo} />
                </label>
              )}
            </div>

            {p?.editor && (
              <div className="tarefa-detalhe-acoes">
                {arquivada ? (
                  <button
                    type="button"
                    className="ticket-modal-action-btn ticket-modal-action-btn--secondary btn-icon-text"
                    onClick={restaurar}
                  >
                    <FiRotateCcw aria-hidden="true" /> Restaurar no quadro
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="ticket-modal-action-btn ticket-modal-action-btn--secondary btn-icon-text"
                      onClick={() => setEditando(true)}
                    >
                      <FiEdit2 aria-hidden="true" /> Editar
                    </button>
                    <button
                      type="button"
                      className="ticket-modal-action-btn ticket-modal-action-btn--secondary btn-icon-text"
                      onClick={() => setConfirmar("arquivar")}
                    >
                      <FiArchive aria-hidden="true" /> Arquivar
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>,
      )}

      <ConfirmationModal
        isOpen={confirmar !== null}
        onClose={() => setConfirmar(null)}
        onConfirm={() => {
          if (confirmar === "arquivar") arquivar();
          else if (confirmar && "anexo" in confirmar) excluirAnexo(confirmar.anexo);
          else if (confirmar && "item" in confirmar) excluirItem(confirmar.item);
        }}
        title={confirmar === "arquivar" ? "Arquivar tarefa" : confirmar && "anexo" in confirmar ? "Excluir anexo" : "Excluir item"}
        message={
          confirmar === "arquivar"
            ? `Arquivar "${t.titulo}"? Ela sai do quadro e das tarefas dos responsáveis, que serão avisados. Dá para restaurar depois em Arquivadas.`
            : confirmar && "anexo" in confirmar
              ? `Excluir o arquivo "${confirmar.nome}"? Essa ação não pode ser desfeita.`
              : "Excluir este item do checklist?"
        }
        confirmLabel={confirmar === "arquivar" ? "Arquivar" : "Excluir"}
      />
    </>
  );
};

// ─── Comentários ──────────────────────────────────────────────────────────────

const ListaDeComentarios: React.FC<{
  comentarios: Comentario[];
  meuId?: number;
  interno?: boolean;
  /** Nomes que viram destaque quando aparecem como @Nome. */
  nomes: string[];
}> = ({ comentarios, meuId, interno, nomes }) => {
  // Rola só a lista (não a janela) até o comentário mais recente.
  const lista = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (lista.current) lista.current.scrollTop = lista.current.scrollHeight;
  }, [comentarios.length]);

  if (comentarios.length === 0)
    return (
      <p className="tarefa-vazio tarefa-comentarios-vazio">
        {interno ? "Nenhuma nota interna ainda." : "Nenhum comentário ainda. Comece a conversa abaixo."}
      </p>
    );
  return (
    <ul ref={lista} className="tarefa-comentarios">
      {comentarios.map((c) => (
        <li
          key={c.id}
          className={`tarefa-comentario${c.autor_id === meuId ? " tarefa-comentario--meu" : ""}`}
        >
          <AvatarPessoa pessoa={{ id: c.autor_id || 0, nome: c.autor_nome || "?", avatar_url: c.autor_avatar }} />
          <div>
            <div className="tarefa-comentario-autor">
              <strong>{c.autor_nome || "Alguém"}</strong>
              <time dateTime={c.created_at}>{quando(c.created_at)}</time>
            </div>
            <p>{comMencoes(c.texto, nomes)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
};

interface NovoComentarioProps {
  cardId: number;
  interno: boolean;
  participantes: Pessoa[];
  onEnviado: (c: Comentario) => void;
}

// Caixa de comentário com menção: "@" abre a lista de quem participa da
// tarefa; a pessoa mencionada recebe aviso.
const NovoComentario: React.FC<NovoComentarioProps> = ({ cardId, interno, participantes, onEnviado }) => {
  const [texto, setTexto] = useState("");
  const [mencoes, setMencoes] = useState<Pessoa[]>([]);
  const [busca, setBusca] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const espelho = useRef<HTMLDivElement>(null);

  // Menções que continuam no texto (escolhidas na lista e não apagadas).
  const ativas = mencoes.filter((p) => texto.includes(`@${nomeCurto(p)}`));

  const sugestoes = useMemo(() => {
    if (busca === null) return [];
    const alvo = busca.toLowerCase();
    return participantes.filter((p) => nomeCurto(p).toLowerCase().includes(alvo)).slice(0, 5);
  }, [busca, participantes]);

  const aoDigitar = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const valor = e.target.value;
    setTexto(valor);
    const antes = valor.slice(0, e.target.selectionStart);
    const m = antes.match(/(?:^|\s)@([\p{L}]*)$/u);
    setBusca(m ? m[1] : null);
  };

  const mencionar = (p: Pessoa) => {
    const el = campo.current;
    const pos = el?.selectionStart ?? texto.length;
    const antes = texto.slice(0, pos).replace(/@([\p{L}]*)$/u, `@${nomeCurto(p)} `);
    setTexto(antes + texto.slice(pos));
    setMencoes((m) => (m.some((x) => x.id === p.id) ? m : [...m, p]));
    setBusca(null);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(antes.length, antes.length);
    });
  };

  const enviar = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    try {
      const r = await api.post(`/api/tarefas-ceo/cards/${cardId}/comentarios`, {
        texto: limpo,
        interno,
        mencoes: ativas.filter((p) => limpo.includes(`@${nomeCurto(p)}`)).map((p) => p.id),
      });
      onEnviado(r.data);
      setTexto("");
      setMencoes([]);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível comentar.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className={`tarefa-novo-comentario${interno ? " tarefa-novo-comentario--interno" : ""}`} onSubmit={enviar}>
      <div className="tarefa-novo-comentario-campo">
        {/* O textarea não pinta trechos do texto. Por trás dele, uma cópia
            com as mesmas medidas desenha o fundo dourado das menções; as
            letras da cópia são transparentes, então só o fundo aparece. */}
        <div ref={espelho} className="tarefa-mencao-espelho" aria-hidden="true">
          {comMencoes(texto, ativas.map(nomeCurto), false)}{" "}
        </div>
        <textarea
          ref={campo}
          className="tarefa-mencao-campo"
          rows={3}
          maxLength={5000}
          placeholder={
            interno ? "Nota interna (só a Diretoria vê)" : "Escreva um comentário. Use @ para mencionar alguém."
          }
          aria-label={interno ? "Nova nota interna" : "Novo comentário"}
          value={texto}
          onChange={aoDigitar}
          onScroll={(e) => {
            if (espelho.current) espelho.current.scrollTop = e.currentTarget.scrollTop;
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) enviar();
            if (e.key === "Escape" && busca !== null) {
              // Fecha só a lista de menções, não a janela.
              e.preventDefault();
              setBusca(null);
            }
          }}
        />
        {sugestoes.length > 0 && (
          <ul className="tarefa-mencoes" role="listbox" aria-label="Mencionar">
            {sugestoes.map((p) => (
              <li
                key={p.id}
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  e.preventDefault();
                  mencionar(p);
                }}
              >
                <AvatarPessoa pessoa={p} /> {p.nome}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="tarefa-novo-comentario-rodape">
        {ativas.length > 0 ? (
          <small className="tarefa-mencao-aviso">
            <FiBell aria-hidden="true" />
            {ativas.map(nomeCurto).join(", ")} {ativas.length === 1 ? "será avisado(a)" : "serão avisados"}
          </small>
        ) : (
          <small>Ctrl+Enter envia</small>
        )}
        <button type="submit" className="form-button" disabled={!texto.trim() || enviando}>
          {enviando ? "Enviando..." : interno ? "Salvar nota" : "Comentar"}
        </button>
      </div>
    </form>
  );
};

export default TarefaModal;

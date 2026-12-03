import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  FiAlertTriangle,
  FiArchive,
  FiCheck,
  FiCheckCircle,
  FiClock,
  FiDownload,
  FiEdit2,
  FiLock,
  FiMessageSquare,
  FiPaperclip,
  FiRotateCcw,
  FiTrash2,
  FiUpload,
  FiX,
} from "react-icons/fi";
import api from "../../api.ts";
import { useAuth } from "../../context/AuthContext.tsx";
import Modal from "../ui/Modal.tsx";
import ConfirmationModal from "../ui/ConfirmationModal.tsx";
import LoadingSpinner from "../ui/LoadingSpinner.tsx";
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
  textoPrazo,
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

  // ─── Render ─────────────────────────────────────────────────────────────────

  if (erro) {
    return (
      <Modal onClose={onClose} title="Tarefa" className="tarefa-modal">
        <p>Não foi possível abrir esta tarefa. Ela pode ter sido arquivada ou você não tem mais acesso.</p>
      </Modal>
    );
  }

  if (!t) {
    return (
      <Modal onClose={onClose} className="tarefa-modal">
        <LoadingSpinner variant="inline" label="Abrindo a tarefa" />
      </Modal>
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
  const participantes = [t.criador, ...t.responsaveis].filter(
    (x, i, a): x is Pessoa => !!x && x.id !== user?.id && a.findIndex((y) => y?.id === x.id) === i,
  );

  return (
    <>
      <Modal onClose={onClose} className="tarefa-modal">
        {/* ── Topo ── */}
        <header className="tarefa-topo">
          <div className="tarefa-selos">
            <span className="tarefa-selo-etapa" style={{ "--etapa-cor": t.etapa_cor } as React.CSSProperties}>
              {t.etapa_nome}
            </span>
            <span className={`tarefa-prioridade tarefa-prioridade--${t.prioridade}`}>{rotuloPrioridade(t.prioridade)}</span>
            {t.prazo && (
              <span className={`tarefa-prazo tarefa-prazo--${prazo}`}>
                <FiClock aria-hidden="true" /> {textoPrazo(t)}
              </span>
            )}
            {arquivada && <span className="tarefa-selo-arquivada">Arquivada</span>}
          </div>
          <h2 className="tarefa-titulo">{t.titulo}</h2>
          {t.sinalizado_em && !t.concluido_em && (
            <p className="tarefa-aviso-sinal">
              <FiCheckCircle aria-hidden="true" />
              {p?.responsavel && !p.gestor
                ? `Você sinalizou que terminou em ${quando(t.sinalizado_em)}. Aguardando a confirmação.`
                : `O responsável sinalizou que terminou em ${quando(t.sinalizado_em)}. Confira e mova para a etapa final.`}
            </p>
          )}
        </header>

        <div className="tarefa-corpo">
          {/* ── Principal ── */}
          <div className="tarefa-principal">
            <section className="tarefa-secao">
              <h3>Descrição</h3>
              {t.descricao ? (
                <p className="tarefa-descricao">{comLinks(t.descricao)}</p>
              ) : (
                <p className="tarefa-vazio">Sem descrição.</p>
              )}
            </section>

            <section className="tarefa-secao">
              <div className="tarefa-secao-topo">
                <h3>Checklist</h3>
                {t.checklist.length > 0 && (
                  <span className="tarefa-contagem">
                    {feitos} de {t.checklist.length}
                  </span>
                )}
              </div>
              {t.checklist.length > 0 && (
                <div className="tarefa-progresso" aria-hidden="true">
                  <span className="tarefa-progresso-barra" style={{ "--progresso": `${(feitos / t.checklist.length) * 100}%` } as React.CSSProperties} />
                </div>
              )}
              {t.checklist.length === 0 && !p?.editor && <p className="tarefa-vazio">Sem itens.</p>}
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
                        className="tarefa-icone-acao"
                        onClick={() => setConfirmar({ item: item.id })}
                        aria-label={`Excluir o item ${item.texto}`}
                      >
                        <FiX aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {p?.editor && !arquivada && (
                <form className="tarefa-check-novo" onSubmit={adicionarItem}>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Adicionar item"
                    aria-label="Novo item do checklist"
                    maxLength={300}
                    value={novoItem}
                    onChange={(e) => setNovoItem(e.target.value)}
                  />
                  <button type="submit" className="form-button" disabled={!novoItem.trim()}>
                    Adicionar
                  </button>
                </form>
              )}
            </section>

            <section className="tarefa-secao">
              <div className="tarefa-secao-topo">
                <h3>Comentários</h3>
              </div>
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
                    className={`tarefa-aba${aba === "interno" ? " tarefa-aba--ativa" : ""}`}
                    onClick={() => setAba("interno")}
                  >
                    <FiLock aria-hidden="true" /> Notas internas
                    <span>{t.comentarios.filter((c) => c.interno).length}</span>
                  </button>
                </div>
              )}
              <p className={`tarefa-aviso-visibilidade${aba === "interno" ? " tarefa-aviso-visibilidade--interno" : ""}`}>
                {aba === "interno" ? (
                  <>
                    <FiLock aria-hidden="true" /> Só a Diretoria vê estas notas. Os responsáveis não têm acesso.
                  </>
                ) : (
                  <>
                    <FiMessageSquare aria-hidden="true" /> Quem delegou e os responsáveis veem todos os comentários desta
                    conversa.
                  </>
                )}
              </p>
              <ListaDeComentarios comentarios={comentarios} meuId={user?.id} />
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

            <details className="tarefa-secao tarefa-historico">
              <summary>Histórico ({t.eventos.length})</summary>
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

          {/* ── Lateral ── */}
          <aside className="tarefa-lateral">
            {p?.editor && etapas && !arquivada && (
              <div className="tarefa-campo">
                <label htmlFor="tarefa-mover">Mover para</label>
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

            <div className="tarefa-campo">
              <span className="tarefa-campo-rotulo">Responsáveis</span>
              {t.responsaveis.length === 0 ? (
                <span className="tarefa-vazio">Ninguém ainda</span>
              ) : (
                <ul className="tarefa-pessoas">
                  {t.responsaveis.map((r) => (
                    <li key={r.id}>
                      <AvatarPessoa pessoa={r} tamanho="m" />
                      <span>
                        {r.nome}
                        {r.setor && <small>{r.setor}</small>}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <dl className="tarefa-dados">
              <div>
                <dt>Prazo</dt>
                <dd className={prazo === "vencido" ? "tarefa-dado--vencido" : undefined}>
                  {t.prazo ? dataBR(t.prazo) : "Sem prazo"}
                  {prazo === "vencido" && <FiAlertTriangle aria-label="vencido" />}
                </dd>
              </div>
              <div>
                <dt>Delegada por</dt>
                <dd>{t.criador ? nomeCurto(t.criador) : "—"}</dd>
              </div>
              <div>
                <dt>Criada em</dt>
                <dd>{quando(t.created_at)}</dd>
              </div>
              {t.concluido_em && (
                <div>
                  <dt>Concluída em</dt>
                  <dd>{quando(t.concluido_em)}</dd>
                </div>
              )}
            </dl>

            <div className="tarefa-campo">
              <span className="tarefa-campo-rotulo">
                <FiPaperclip aria-hidden="true" /> Anexos
              </span>
              {t.anexos.length === 0 && <span className="tarefa-vazio">Nenhum arquivo</span>}
              <ul className="tarefa-anexos">
                {t.anexos.map((a) => (
                  <li key={a.id}>
                    <button type="button" className="tarefa-anexo" onClick={() => baixar(a.id)} title="Baixar">
                      <FiDownload aria-hidden="true" />
                      <span>
                        {a.originalname}
                        <small>
                          {[tamanhoLegivel(a.tamanho), a.enviado_por_nome].filter(Boolean).join(" · ")}
                        </small>
                      </span>
                    </button>
                    {(p?.editor || a.enviado_por === user?.id) && !arquivada && (
                      <button
                        type="button"
                        className="tarefa-icone-acao tarefa-icone-acao--perigo"
                        onClick={() => setConfirmar({ anexo: a.id, nome: a.originalname })}
                        aria-label={`Excluir ${a.originalname}`}
                      >
                        <FiTrash2 aria-hidden="true" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {podeParticipar && !arquivada && (
                <label className={`tarefa-enviar-anexo${enviandoAnexo ? " tarefa-enviar-anexo--ocupado" : ""}`}>
                  <FiUpload aria-hidden="true" /> {enviandoAnexo ? "Enviando..." : "Anexar arquivo"}
                  <input type="file" className="file-upload-input" onChange={enviarAnexo} disabled={enviandoAnexo} />
                </label>
              )}
            </div>

            <div className="tarefa-acoes">
              {p?.responsavel && !t.concluido_em && !t.sinalizado_em && !arquivada && (
                <button type="button" className="form-button btn-icon-text" onClick={sinalizar}>
                  <FiCheck aria-hidden="true" /> Sinalizar que terminei
                </button>
              )}
              {p?.editor && !arquivada && (
                <>
                  <button type="button" className="tarefa-botao" onClick={() => setEditando(true)}>
                    <FiEdit2 aria-hidden="true" /> Editar
                  </button>
                  <button type="button" className="tarefa-botao" onClick={() => setConfirmar("arquivar")}>
                    <FiArchive aria-hidden="true" /> Arquivar
                  </button>
                </>
              )}
              {p?.editor && arquivada && (
                <button type="button" className="tarefa-botao" onClick={restaurar}>
                  <FiRotateCcw aria-hidden="true" /> Restaurar no quadro
                </button>
              )}
            </div>
          </aside>
        </div>
      </Modal>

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
            ? `Arquivar "${t.titulo}"? Ela sai do quadro e das tarefas dos responsáveis, que serão avisados. Dá para restaurar depois em Arquivados.`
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

const ListaDeComentarios: React.FC<{ comentarios: Comentario[]; meuId?: number }> = ({ comentarios, meuId }) => {
  const fim = useRef<HTMLLIElement>(null);
  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: "nearest" });
  }, [comentarios.length]);

  if (comentarios.length === 0) return <p className="tarefa-vazio">Nenhum comentário ainda.</p>;
  return (
    <ul className="tarefa-comentarios">
      {comentarios.map((c, i) => (
        <li
          key={c.id}
          ref={i === comentarios.length - 1 ? fim : undefined}
          className={`tarefa-comentario${c.autor_id === meuId ? " tarefa-comentario--meu" : ""}`}
        >
          <AvatarPessoa pessoa={{ id: c.autor_id || 0, nome: c.autor_nome || "?", avatar_url: c.autor_avatar }} />
          <div>
            <div className="tarefa-comentario-autor">
              <strong>{c.autor_nome || "Alguém"}</strong>
              <time dateTime={c.created_at}>{quando(c.created_at)}</time>
            </div>
            <p>{comLinks(c.texto)}</p>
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
        mencoes: mencoes.filter((p) => limpo.includes(`@${nomeCurto(p)}`)).map((p) => p.id),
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
        <textarea
          ref={campo}
          className="form-input"
          rows={3}
          maxLength={5000}
          placeholder={
            interno ? "Nota interna (só a Diretoria vê)" : "Escreva um comentário. Use @ para mencionar alguém."
          }
          aria-label={interno ? "Nova nota interna" : "Novo comentário"}
          value={texto}
          onChange={aoDigitar}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) enviar();
            if (e.key === "Escape") setBusca(null);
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
        <small>Ctrl+Enter envia</small>
        <button type="submit" className="form-button" disabled={!texto.trim() || enviando}>
          {enviando ? "Enviando..." : interno ? "Salvar nota" : "Comentar"}
        </button>
      </div>
    </form>
  );
};

export default TarefaModal;

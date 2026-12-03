import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  DndContext,
  DragEndEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  FiAlertTriangle,
  FiArchive,
  FiArrowLeft,
  FiCheckCircle,
  FiCheckSquare,
  FiClock,
  FiColumns,
  FiFlag,
  FiPaperclip,
  FiPlus,
  FiSearch,
  FiX,
} from "react-icons/fi";
import { MdRefresh } from "react-icons/md";
import api from "../../api.ts";
import { useAuth } from "../../context/AuthContext.tsx";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";
import Modal from "../../components/ui/Modal.tsx";
import FiltrosDaPagina from "../../components/ui/FiltrosDaPagina.tsx";
import TarefaModal from "../../components/tarefasCeo/TarefaModal.tsx";
import EtapasModal from "../../components/tarefasCeo/EtapasModal.tsx";
import FormTarefa, { DadosTarefa } from "../../components/tarefasCeo/FormTarefa.tsx";
import { PilhaDeAvatares } from "../../components/tarefasCeo/Pessoas.tsx";
import {
  CardTarefa,
  Etapa,
  Pessoa,
  PRIORIDADES,
  Prioridade,
  quando,
  rotuloPrioridade,
  situacaoPrazo,
  textoPrazo,
} from "../../components/tarefasCeo/tarefas.ts";

const chaveColuna = (etapaId: number) => `etapa-${etapaId}`;
const chaveCard = (id: number) => `card-${id}`;
const idDoCard = (chave: string) => Number(String(chave).replace("card-", ""));

const semAcento = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const resumoDescricao = (texto: string | null) => {
  const limpo = (texto || "").replace(/\s+/g, " ").trim();
  return limpo.length > 90 ? `${limpo.slice(0, 90)}...` : limpo;
};

type FiltroPrazo = "" | "atrasadas" | "proximas" | "sem_prazo";

// ─── Card ─────────────────────────────────────────────────────────────────────
// Mesmo desenho do card da Central de Chamados: faixa no topo (aqui, a cor da
// prioridade), selo + número, título, trecho da descrição e rodapé com quem
// faz e o prazo.

const ConteudoCartao: React.FC<{ card: CardTarefa }> = ({ card }) => {
  const prazo = situacaoPrazo(card);
  const descricao = resumoDescricao(card.descricao);
  return (
    <>
      <span className="ticket-card-accent tcard-faixa" aria-hidden="true" />
      <span className="ticket-card-header">
        <span className="tcard-prioridade">
          <FiFlag aria-hidden="true" className="tcard-prioridade-icone" />
          {rotuloPrioridade(card.prioridade)}
        </span>
        <span className="ticket-card-id">#{card.id}</span>
      </span>
      <span className="ticket-card-title">{card.titulo}</span>
      {descricao && <span className="ticket-card-desc">{descricao}</span>}
      {card.sinalizado_em && !card.concluido_em && (
        <span className="tcard-sinal-linha">
          <span className="tcard-sinal">
            <FiCheckCircle aria-hidden="true" /> Responsável sinalizou que terminou
          </span>
        </span>
      )}
      <span className="ticket-card-footer">
        {card.responsaveis.length > 0 ? (
          <PilhaDeAvatares pessoas={card.responsaveis} />
        ) : (
          <span className="tcard-sem-responsavel">Sem responsável</span>
        )}
        <span className="tcard-metas">
          {card.checklist_total > 0 && (
            <span
              className={`tcard-meta${card.checklist_feitos === card.checklist_total ? " tcard-meta--completo" : ""}`}
              title={`Checklist: ${card.checklist_feitos} de ${card.checklist_total}`}
            >
              <FiCheckSquare aria-hidden="true" /> {card.checklist_feitos}/{card.checklist_total}
            </span>
          )}
          {card.anexos_total > 0 && (
            <span className="tcard-meta" title={`${card.anexos_total} anexo(s)`}>
              <FiPaperclip aria-hidden="true" /> {card.anexos_total}
            </span>
          )}
          {card.prazo && (
            <span className={`tarefa-prazo tarefa-prazo--${prazo}`} title="Prazo">
              {prazo === "vencido" ? <FiAlertTriangle aria-hidden="true" /> : <FiClock aria-hidden="true" />}
              {textoPrazo(card)}
            </span>
          )}
        </span>
      </span>
    </>
  );
};

const Cartao: React.FC<{ card: CardTarefa; arrastavel: boolean; onAbrir: (id: number) => void }> = ({
  card,
  arrastavel,
  onAbrir,
}) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: chaveCard(card.id),
    disabled: !arrastavel,
  });
  const estilo = { transform: CSS.Transform.toString(transform), transition } as React.CSSProperties;
  return (
    <li ref={setNodeRef} style={estilo} className={`tcard-item${isDragging ? " tcard-item--fantasma" : ""}`}>
      <button
        type="button"
        className={`ticket-card tcard tcard--${card.prioridade}${card.atrasado ? " tcard--atrasado" : ""}`}
        onClick={() => onAbrir(card.id)}
        {...attributes}
        {...listeners}
        aria-roledescription={arrastavel ? "card arrastável" : undefined}
      >
        <ConteudoCartao card={card} />
      </button>
    </li>
  );
};

// ─── Coluna ───────────────────────────────────────────────────────────────────

const Coluna: React.FC<{
  etapa: Etapa;
  cards: CardTarefa[];
  arrastavel: boolean;
  onAbrir: (id: number) => void;
}> = ({ etapa, cards, arrastavel, onAbrir }) => {
  const { setNodeRef, isOver } = useDroppable({ id: chaveColuna(etapa.id) });
  return (
    <section
      className={`hd-kanban-column tcoluna${isOver ? " tcoluna--alvo" : ""}`}
      style={{ "--etapa-cor": etapa.cor } as React.CSSProperties}
      aria-label={`${etapa.nome}: ${cards.length} tarefa(s)`}
    >
      <header className="hd-kanban-column-header">
        <span className="hd-kanban-column-header-left">
          <span className="tcoluna-ponto" aria-hidden="true" />
          <span className="hd-kanban-column-title">{etapa.nome}</span>
        </span>
        <span className="hd-kanban-column-count">{cards.length}</span>
      </header>
      <SortableContext items={cards.map((c) => chaveCard(c.id))} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="hd-kanban-cards tcoluna-cards">
          {cards.map((c) => (
            <Cartao key={c.id} card={c} arrastavel={arrastavel} onAbrir={onAbrir} />
          ))}
          {cards.length === 0 && (
            <li className="hd-kanban-empty">{arrastavel ? "Arraste uma tarefa para cá" : "Nenhuma tarefa aqui"}</li>
          )}
        </ul>
      </SortableContext>
    </section>
  );
};

// ─── Página ───────────────────────────────────────────────────────────────────

const TarefasCeo: React.FC = () => {
  const { hasPermission } = useAuth();
  const podeGerir = hasPermission("tarefas_ceo.manage");
  const [searchParams, setSearchParams] = useSearchParams();

  const [etapas, setEtapas] = useState<Etapa[] | null>(null);
  const [cards, setCards] = useState<CardTarefa[]>([]);
  const [pessoas, setPessoas] = useState<Pessoa[]>([]);
  const [vendoArquivados, setVendoArquivados] = useState(false);
  const [atualizando, setAtualizando] = useState(false);

  // Filtros
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [prioridade, setPrioridade] = useState("");
  const [filtroPrazo, setFiltroPrazo] = useState<FiltroPrazo>("");

  // Arraste: ordem local dos ids por coluna enquanto arrasta.
  const [colunas, setColunas] = useState<Record<string, number[]>>({});
  const [arrastando, setArrastando] = useState<number | null>(null);

  const [criando, setCriando] = useState(false);
  const [gerindoEtapas, setGerindoEtapas] = useState(false);

  const tarefaAberta = Number(searchParams.get("tarefa")) || null;
  const abrir = (id: number) => setSearchParams({ tarefa: String(id) });
  const fechar = () => setSearchParams({}, { replace: true });

  // ─── Dados ──────────────────────────────────────────────────────────────────

  const carregar = useCallback(async () => {
    try {
      const [e, c] = await Promise.all([api.get("/api/tarefas-ceo/etapas"), api.get("/api/tarefas-ceo/cards")]);
      setEtapas(e.data);
      setCards(c.data);
    } catch {
      toast.error("Não foi possível carregar o quadro.");
      setEtapas((x) => x ?? []);
    }
  }, []);

  useEffect(() => {
    carregar();
    api
      .get("/api/users/internal")
      .then((r) => setPessoas(r.data))
      .catch(() => setPessoas([]));
  }, [carregar]);

  useEffect(() => {
    const t = setTimeout(() => setBusca(buscaInput.trim()), 250);
    return () => clearTimeout(t);
  }, [buscaInput]);

  const atualizar = async () => {
    setAtualizando(true);
    await carregar();
    setAtualizando(false);
  };

  const filtrando = !!(busca || responsavel || prioridade || filtroPrazo);

  const visiveis = useMemo(() => {
    const codigo = busca.match(/^#?(\d+)$/);
    const alvo = semAcento(busca);
    return cards.filter(
      (c) =>
        (!busca ||
          (codigo && String(c.id) === codigo[1]) ||
          semAcento(`${c.titulo} ${c.descricao || ""}`).includes(alvo)) &&
        (!responsavel || c.responsaveis.some((r) => String(r.id) === responsavel)) &&
        (!prioridade || c.prioridade === prioridade) &&
        (filtroPrazo === "" ||
          (filtroPrazo === "atrasadas" && c.atrasado) ||
          (filtroPrazo === "proximas" && situacaoPrazo(c) === "proximo") ||
          (filtroPrazo === "sem_prazo" && !c.prazo)),
    );
  }, [cards, busca, responsavel, prioridade, filtroPrazo]);

  // Ordem das colunas a partir dos cards (o servidor já manda ordenado).
  useEffect(() => {
    if (!etapas || arrastando !== null) return;
    const mapa: Record<string, number[]> = {};
    etapas.forEach((e) => (mapa[chaveColuna(e.id)] = []));
    visiveis.forEach((c) => mapa[chaveColuna(c.etapa_id)]?.push(c.id));
    setColunas(mapa);
  }, [etapas, visiveis, arrastando]);

  const porId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);

  const pessoasNosCards = useMemo(() => {
    const m = new Map<number, Pessoa>();
    cards.forEach((c) => c.responsaveis.forEach((r) => m.set(r.id, r)));
    return Array.from(m.values()).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [cards]);

  const atrasadas = useMemo(() => cards.filter((c) => c.atrasado).length, [cards]);

  // ─── Arrastar ───────────────────────────────────────────────────────────────

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    // Teclado: Espaço pega e solta o card; Enter continua abrindo o card.
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      keyboardCodes: { start: ["Space"], cancel: ["Escape"], end: ["Space"] },
    }),
  );

  const colunaDe = (chave: string) => {
    if (chave in colunas) return chave;
    const id = idDoCard(chave);
    return Object.keys(colunas).find((k) => colunas[k].includes(id));
  };

  const aoComecar = (e: DragStartEvent) => setArrastando(idDoCard(String(e.active.id)));

  // Passou para outra coluna: move o id para lá, na posição do card de baixo.
  const aoPassar = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    const de = colunaDe(String(active.id));
    const para = colunaDe(String(over.id));
    if (!de || !para || de === para) return;
    const id = idDoCard(String(active.id));
    setColunas((atual) => {
      const origem = atual[de].filter((x) => x !== id);
      const destino = [...atual[para]];
      const indice = String(over.id) in atual ? destino.length : destino.indexOf(idDoCard(String(over.id)));
      destino.splice(indice < 0 ? destino.length : indice, 0, id);
      return { ...atual, [de]: origem, [para]: destino };
    });
  };

  const aoSoltar = async ({ active, over }: DragEndEvent) => {
    const id = idDoCard(String(active.id));
    const card = porId.get(id);
    setArrastando(null);
    if (!over || !card) return;
    const coluna = colunaDe(String(active.id));
    if (!coluna) return;
    let ordem = colunas[coluna];
    const sobre = String(over.id);
    if (!(sobre in colunas)) {
      const de = ordem.indexOf(id);
      const para = ordem.indexOf(idDoCard(sobre));
      if (de !== -1 && para !== -1 && de !== para) ordem = arrayMove(ordem, de, para);
    }
    const etapaId = Number(coluna.replace("etapa-", ""));
    const mesmaOrdem =
      etapaId === card.etapa_id &&
      ordem.join() === cards.filter((c) => c.etapa_id === etapaId).map((c) => c.id).join();
    if (mesmaOrdem) return;

    // Otimista: aplica na tela já; desfaz recarregando se der erro.
    const indiceEtapa = new Map((etapas || []).map((e, i) => [e.id, i]));
    setCards((lista) => {
      const pos = new Map(ordem.map((x, i) => [x, i]));
      return lista
        .map((c) => (c.id === id ? { ...c, etapa_id: etapaId } : c))
        .map((c) => (pos.has(c.id) ? { ...c, posicao: pos.get(c.id)! } : c))
        .sort(
          (a, b) =>
            (indiceEtapa.get(a.etapa_id) ?? 0) - (indiceEtapa.get(b.etapa_id) ?? 0) || a.posicao - b.posicao,
        );
    });
    try {
      const r = await api.put(`/api/tarefas-ceo/cards/${id}/mover`, { etapa_id: etapaId, ordem });
      // Recarrega para ficar com as posições e a conclusão do servidor.
      carregar();
      if (r.data.etapa_final && !card.etapa_final) toast.success("Tarefa concluída. Os responsáveis foram avisados.");
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível mover a tarefa.");
      carregar();
    }
  };

  // ─── Ações ──────────────────────────────────────────────────────────────────

  const criar = async (dados: DadosTarefa) => {
    try {
      const r = await api.post("/api/tarefas-ceo/cards", {
        ...dados,
        prazo: dados.prazo || null,
      });
      toast.success(
        dados.responsaveis.length ? "Tarefa criada. Os responsáveis foram avisados." : "Tarefa criada.",
      );
      setCriando(false);
      setCards((lista) => [r.data, ...lista]);
      carregar();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível criar a tarefa.");
    }
  };

  const limparFiltros = () => {
    setResponsavel("");
    setPrioridade("");
    setFiltroPrazo("");
  };

  const cardArrastado = arrastando ? porId.get(arrastando) : null;

  return (
    <div className="p-2">
      <Menu />
      <div className="content-area tarefas-ceo">
        <div className="page-container">
          {/* Cabeçalho */}
          <div className="page-header">
            <h1 className="page-title">
              {vendoArquivados ? (
                <>
                  Tarefas CEO <span className="tarefas-ceo-trilha">/ Arquivadas</span>
                </>
              ) : (
                "Tarefas CEO"
              )}
            </h1>
            <div className="page-actions">
              {vendoArquivados ? (
                <button type="button" className="form-icon-edit" onClick={() => setVendoArquivados(false)}>
                  <FiArrowLeft aria-hidden="true" /> Voltar ao quadro
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="form-icon-edit tarefas-ceo-atualizar"
                    onClick={atualizar}
                    disabled={atualizando}
                  >
                    <MdRefresh aria-hidden="true" />
                    {atualizando ? "Atualizando..." : "Atualizar"}
                  </button>
                  <button type="button" className="form-icon-edit" onClick={() => setVendoArquivados(true)}>
                    <FiArchive aria-hidden="true" /> Arquivadas
                  </button>
                  {podeGerir && (
                    <>
                      <button type="button" className="form-icon-edit" onClick={() => setGerindoEtapas(true)}>
                        <FiColumns aria-hidden="true" /> Etapas
                      </button>
                      <button
                        type="button"
                        className="form-button btn-icon-text"
                        onClick={() => setCriando(true)}
                        disabled={!etapas || etapas.length === 0}
                      >
                        <FiPlus aria-hidden="true" /> Nova tarefa
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {vendoArquivados ? (
            <Arquivados onAbrir={abrir} />
          ) : (
            <>
              {/* Filtros. No celular, só a busca fica à vista; os outros abrem
                  pelo botão "Filtros". */}
              <FiltrosDaPagina
                ativos={[responsavel, prioridade, filtroPrazo].filter(Boolean).length}
                onLimpar={limparFiltros}
              >
                <div className="filter-group filter-group--recolhe">
                  <label className="filter-label" htmlFor="tc-responsavel">
                    Responsável
                  </label>
                  <select
                    id="tc-responsavel"
                    className="form-select"
                    value={responsavel}
                    onChange={(e) => setResponsavel(e.target.value)}
                  >
                    <option value="">Todos os responsáveis</option>
                    {pessoasNosCards.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="filter-group filter-group--recolhe">
                  <label className="filter-label" htmlFor="tc-prioridade">
                    Prioridade
                  </label>
                  <select
                    id="tc-prioridade"
                    className="form-select"
                    value={prioridade}
                    onChange={(e) => setPrioridade(e.target.value as Prioridade | "")}
                  >
                    <option value="">Todas as prioridades</option>
                    {PRIORIDADES.map((p) => (
                      <option key={p.valor} value={p.valor}>
                        {p.rotulo}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="filter-group filter-group--recolhe">
                  <label className="filter-label" htmlFor="tc-prazo">
                    Prazo
                  </label>
                  <select
                    id="tc-prazo"
                    className="form-select"
                    value={filtroPrazo}
                    onChange={(e) => setFiltroPrazo(e.target.value as FiltroPrazo)}
                  >
                    <option value="">Todos os prazos</option>
                    <option value="atrasadas">Atrasadas ({atrasadas})</option>
                    <option value="proximas">Vencem em até 2 dias</option>
                    <option value="sem_prazo">Sem prazo</option>
                  </select>
                </div>
                <div className="filter-group">
                  <label className="filter-label" htmlFor="tc-busca">
                    Título ou Código
                  </label>
                  <input
                    id="tc-busca"
                    type="search"
                    className="form-input"
                    placeholder="#12 ou palavras do título"
                    value={buscaInput}
                    onChange={(e) => setBuscaInput(e.target.value)}
                  />
                </div>
              </FiltrosDaPagina>

              {filtrando && podeGerir && (
                <p className="tarefas-dica">
                  Com filtro ativo os cards não podem ser arrastados. Limpe os filtros para reorganizar o quadro.
                </p>
              )}

              {/* Quadro */}
              <div className="hd-kanban-container">
                {etapas === null ? (
                  <LoadingSpinner variant="inline" label="Carregando o quadro" />
                ) : etapas.length === 0 ? (
                  <p className="tarefas-dica">
                    Nenhuma etapa cadastrada. {podeGerir ? "Crie a primeira em Etapas." : ""}
                  </p>
                ) : (
                  <DndContext
                    sensors={sensores}
                    collisionDetection={closestCorners}
                    onDragStart={aoComecar}
                    onDragOver={aoPassar}
                    onDragEnd={aoSoltar}
                    onDragCancel={() => setArrastando(null)}
                  >
                    <div className="hd-kanban-board">
                      {etapas.map((et) => (
                        <Coluna
                          key={et.id}
                          etapa={et}
                          cards={(colunas[chaveColuna(et.id)] || []).map((id) => porId.get(id)!).filter(Boolean)}
                          arrastavel={podeGerir && !filtrando}
                          onAbrir={abrir}
                        />
                      ))}
                    </div>
                    <DragOverlay>
                      {cardArrastado && (
                        <div
                          className={`ticket-card tcard tcard--${cardArrastado.prioridade} tcard--erguido${
                            cardArrastado.atrasado ? " tcard--atrasado" : ""
                          }`}
                        >
                          <ConteudoCartao card={cardArrastado} />
                        </div>
                      )}
                    </DragOverlay>
                  </DndContext>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {tarefaAberta && etapas && (
        <TarefaModal
          key={tarefaAberta}
          id={tarefaAberta}
          etapas={etapas}
          pessoas={pessoas}
          onClose={fechar}
          onMudou={() => carregar()}
        />
      )}

      {criando && etapas && (
        <Modal onClose={() => setCriando(false)} title="Nova tarefa" className="tarefa-modal tarefa-modal--form">
          <FormTarefa
            etapas={etapas}
            pessoas={pessoas}
            inicial={{ etapa_id: etapas[0]?.id }}
            textoSalvar="Criar tarefa"
            onSalvar={criar}
            onCancelar={() => setCriando(false)}
          />
        </Modal>
      )}

      {gerindoEtapas && etapas && (
        <EtapasModal etapas={etapas} onClose={() => setGerindoEtapas(false)} onMudou={() => carregar()} />
      )}
      <Footer />
    </div>
  );
};

// ─── Arquivadas ───────────────────────────────────────────────────────────────

const Arquivados: React.FC<{ onAbrir: (id: number) => void }> = ({ onAbrir }) => {
  const [lista, setLista] = useState<CardTarefa[] | null>(null);
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setBusca(buscaInput.trim()), 300);
    return () => clearTimeout(t);
  }, [buscaInput]);

  useEffect(() => {
    let ativo = true;
    api
      .get("/api/tarefas-ceo/cards", { params: { arquivados: 1, busca: busca || undefined } })
      .then((r) => ativo && setLista(r.data))
      .catch(() => ativo && setLista([]));
    return () => {
      ativo = false;
    };
  }, [busca]);

  return (
    <section className="tarefas-arquivados">
      <div className="busca-destaque">
        <FiSearch aria-hidden="true" className="busca-destaque-icone" />
        <input
          type="search"
          className="busca-destaque-campo"
          placeholder="Buscar nas tarefas arquivadas"
          aria-label="Buscar nas tarefas arquivadas"
          value={buscaInput}
          onChange={(e) => setBuscaInput(e.target.value)}
        />
        {buscaInput && (
          <button type="button" className="busca-destaque-limpar" onClick={() => setBuscaInput("")} aria-label="Limpar busca">
            <FiX aria-hidden="true" />
          </button>
        )}
      </div>
      {lista === null ? (
        <LoadingSpinner variant="inline" label="Carregando arquivadas" />
      ) : lista.length === 0 ? (
        <div className="hd-kanban-empty">{busca ? "Nada encontrado nas arquivadas." : "Nenhuma tarefa arquivada."}</div>
      ) : (
        <ul className="tarefas-lista">
          {lista.map((c) => (
            <li key={c.id}>
              <button type="button" className="tarefas-lista-item" onClick={() => onAbrir(c.id)}>
                <span className="tarefas-lista-texto">
                  <strong>
                    <span className="ticket-card-id">#{c.id}</span> {c.titulo}
                  </strong>
                  <small>
                    {c.etapa_nome} · arquivada em {c.arquivado_em ? quando(c.arquivado_em) : ""}
                  </small>
                </span>
                <PilhaDeAvatares pessoas={c.responsaveis} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

export default TarefasCeo;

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
import { FiAlertTriangle, FiCheckCircle, FiCheckSquare, FiClock, FiColumns, FiPaperclip, FiPlus, FiSearch, FiX } from "react-icons/fi";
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

// ─── Cartão ───────────────────────────────────────────────────────────────────

const ConteudoCartao: React.FC<{ card: CardTarefa }> = ({ card }) => {
  const prazo = situacaoPrazo(card);
  return (
    <>
      <div className="tcard-topo">
        <span className={`tarefa-prioridade tarefa-prioridade--${card.prioridade}`}>{rotuloPrioridade(card.prioridade)}</span>
        {card.sinalizado_em && !card.concluido_em && (
          <span className="tcard-sinal" title="O responsável sinalizou que terminou">
            <FiCheckCircle aria-hidden="true" /> Sinalizada
          </span>
        )}
      </div>
      <p className="tcard-titulo">{card.titulo}</p>
      <div className="tcard-rodape">
        <PilhaDeAvatares pessoas={card.responsaveis} />
        <span className="tcard-metas">
          {card.checklist_total > 0 && (
            <span
              className={`tcard-meta${card.checklist_feitos === card.checklist_total ? " tcard-meta--completo" : ""}`}
              title="Checklist"
            >
              <FiCheckSquare aria-hidden="true" /> {card.checklist_feitos}/{card.checklist_total}
            </span>
          )}
          {card.anexos_total > 0 && (
            <span className="tcard-meta" title="Anexos">
              <FiPaperclip aria-hidden="true" /> {card.anexos_total}
            </span>
          )}
          {card.prazo && (
            <span className={`tarefa-prazo tarefa-prazo--${prazo}`}>
              {prazo === "vencido" ? <FiAlertTriangle aria-hidden="true" /> : <FiClock aria-hidden="true" />}
              {textoPrazo(card)}
            </span>
          )}
        </span>
      </div>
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
    <li
      ref={setNodeRef}
      style={estilo}
      className={`tcard tcard--${card.prioridade}${isDragging ? " tcard--fantasma" : ""}${card.atrasado ? " tcard--atrasado" : ""}`}
    >
      <button
        type="button"
        className="tcard-botao"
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
  podeCriar: boolean;
  onAbrir: (id: number) => void;
  onNovo: (etapaId: number) => void;
}> = ({ etapa, cards, arrastavel, podeCriar, onAbrir, onNovo }) => {
  const { setNodeRef, isOver } = useDroppable({ id: chaveColuna(etapa.id) });
  return (
    <section
      className={`tcoluna${isOver ? " tcoluna--alvo" : ""}`}
      style={{ "--etapa-cor": etapa.cor } as React.CSSProperties}
      aria-label={etapa.nome}
    >
      <header className="tcoluna-topo">
        <span className="tcoluna-nome">
          <span className="tcoluna-ponto" aria-hidden="true" />
          {etapa.nome}
        </span>
        <span className="tcoluna-qtd">{cards.length}</span>
        {podeCriar && (
          <button
            type="button"
            className="tcoluna-novo"
            onClick={() => onNovo(etapa.id)}
            aria-label={`Nova tarefa em ${etapa.nome}`}
            title="Nova tarefa nesta etapa"
          >
            <FiPlus aria-hidden="true" />
          </button>
        )}
      </header>
      <SortableContext items={cards.map((c) => chaveCard(c.id))} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="tcoluna-cards">
          {cards.map((c) => (
            <Cartao key={c.id} card={c} arrastavel={arrastavel} onAbrir={onAbrir} />
          ))}
          {cards.length === 0 && <li className="tcoluna-vazia">Nenhuma tarefa</li>}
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
  const [aba, setAba] = useState<"quadro" | "arquivados">("quadro");

  // Filtros
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [prioridade, setPrioridade] = useState("");
  const [soAtrasados, setSoAtrasados] = useState(false);

  // Arraste: ordem local dos ids por coluna enquanto arrasta.
  const [colunas, setColunas] = useState<Record<string, number[]>>({});
  const [arrastando, setArrastando] = useState<number | null>(null);

  const [novaEm, setNovaEm] = useState<number | null>(null);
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

  const filtrando = !!(busca || responsavel || prioridade || soAtrasados);

  const visiveis = useMemo(() => {
    const alvo = semAcento(busca);
    return cards.filter(
      (c) =>
        (!alvo || semAcento(`${c.titulo} ${c.descricao || ""}`).includes(alvo)) &&
        (!responsavel || c.responsaveis.some((r) => String(r.id) === responsavel)) &&
        (!prioridade || c.prioridade === prioridade) &&
        (!soAtrasados || c.atrasado),
    );
  }, [cards, busca, responsavel, prioridade, soAtrasados]);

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

  const resumo = useMemo(() => {
    const agora = new Date();
    const mes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
    return {
      abertas: cards.filter((c) => !c.concluido_em).length,
      atrasadas: cards.filter((c) => c.atrasado).length,
      concluidasNoMes: cards.filter((c) => c.concluido_em && c.concluido_em.slice(0, 7) === mes).length,
      sinalizadas: cards.filter((c) => c.sinalizado_em && !c.concluido_em).length,
    };
  }, [cards]);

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
      setNovaEm(null);
      setCards((lista) => [r.data, ...lista]);
      carregar();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível criar a tarefa.");
    }
  };

  const limparFiltros = () => {
    setResponsavel("");
    setPrioridade("");
    setSoAtrasados(false);
  };

  if (etapas === null) {
    return (
      <div className="p-2">
        <Menu />
        <LoadingSpinner />
      </div>
    );
  }

  const cardArrastado = arrastando ? porId.get(arrastando) : null;

  return (
    <div className="p-2">
      <Menu />
      <div className="content-area tarefas-ceo">
        <div className="document-header conteudo-cabecalho">
          <div>
            <h2 className="content-title">Tarefas CEO</h2>
            <p className="conteudo-subtitulo">
              Tarefas delegadas pela Diretoria. Arraste os cards entre as etapas ou abra um card para ver tudo.
            </p>
          </div>
          {podeGerir && (
            <div className="tarefas-ceo-acoes">
              <button type="button" className="tarefa-botao" onClick={() => setGerindoEtapas(true)}>
                <FiColumns aria-hidden="true" /> Etapas
              </button>
              <button
                type="button"
                className="form-button form-button--add btn-icon-text"
                onClick={() => setNovaEm(etapas[0]?.id ?? null)}
                disabled={etapas.length === 0}
              >
                <FiPlus aria-hidden="true" /> Nova tarefa
              </button>
            </div>
          )}
        </div>

        <ul className="tarefas-resumo" aria-label="Resumo">
          <li>
            <strong>{resumo.abertas}</strong> em aberto
          </li>
          <li className={resumo.atrasadas ? "tarefas-resumo--alerta" : undefined}>
            <button type="button" onClick={() => setSoAtrasados((v) => !v)} aria-pressed={soAtrasados}>
              <strong>{resumo.atrasadas}</strong> atrasadas
            </button>
          </li>
          {resumo.sinalizadas > 0 && (
            <li className="tarefas-resumo--sinal">
              <strong>{resumo.sinalizadas}</strong> aguardando sua conferência
            </li>
          )}
          <li>
            <strong>{resumo.concluidasNoMes}</strong> concluídas no mês
          </li>
        </ul>

        <div className="tabs" role="tablist" aria-label="Visão">
          <button
            type="button"
            role="tab"
            aria-selected={aba === "quadro"}
            className={`tab-item ${aba === "quadro" ? "active" : ""}`}
            onClick={() => setAba("quadro")}
          >
            Quadro
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aba === "arquivados"}
            className={`tab-item ${aba === "arquivados" ? "active" : ""}`}
            onClick={() => setAba("arquivados")}
          >
            Arquivados
          </button>
        </div>

        {aba === "quadro" ? (
          <>
            <FiltrosDaPagina
              ativos={[responsavel, prioridade, soAtrasados].filter(Boolean).length}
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
                  <option value="">Todos</option>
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
                  <option value="">Todas</option>
                  {PRIORIDADES.map((p) => (
                    <option key={p.valor} value={p.valor}>
                      {p.rotulo}
                    </option>
                  ))}
                </select>
              </div>
              <label className="inv-check filter-group--recolhe">
                <input type="checkbox" checked={soAtrasados} onChange={(e) => setSoAtrasados(e.target.checked)} />
                Só atrasadas
              </label>
              <div className="filter-group">
                <label className="filter-label" htmlFor="tc-busca">
                  Busca
                </label>
                <input
                  id="tc-busca"
                  type="search"
                  className="form-input"
                  placeholder="Título ou descrição"
                  value={buscaInput}
                  onChange={(e) => setBuscaInput(e.target.value)}
                />
              </div>
            </FiltrosDaPagina>

            {filtrando && podeGerir && (
              <p className="tarefas-dica">Com filtro ativo os cards não arrastam. Limpe os filtros para reorganizar.</p>
            )}

            <DndContext
              sensors={sensores}
              collisionDetection={closestCorners}
              onDragStart={aoComecar}
              onDragOver={aoPassar}
              onDragEnd={aoSoltar}
              onDragCancel={() => setArrastando(null)}
            >
              <div className="tquadro">
                {etapas.map((et) => (
                  <Coluna
                    key={et.id}
                    etapa={et}
                    cards={(colunas[chaveColuna(et.id)] || []).map((id) => porId.get(id)!).filter(Boolean)}
                    arrastavel={podeGerir && !filtrando}
                    podeCriar={podeGerir}
                    onAbrir={abrir}
                    onNovo={(id) => setNovaEm(id)}
                  />
                ))}
              </div>
              <DragOverlay>
                {cardArrastado && (
                  <div className={`tcard tcard--${cardArrastado.prioridade} tcard--erguido`}>
                    <div className="tcard-botao">
                      <ConteudoCartao card={cardArrastado} />
                    </div>
                  </div>
                )}
              </DragOverlay>
            </DndContext>
          </>
        ) : (
          <Arquivados onAbrir={abrir} />
        )}
      </div>

      {tarefaAberta && (
        <TarefaModal
          key={tarefaAberta}
          id={tarefaAberta}
          etapas={etapas}
          pessoas={pessoas}
          onClose={fechar}
          onMudou={() => carregar()}
        />
      )}

      {novaEm !== null && (
        <Modal onClose={() => setNovaEm(null)} title="Nova tarefa" className="tarefa-modal tarefa-modal--form">
          <FormTarefa
            etapas={etapas}
            pessoas={pessoas}
            inicial={{ etapa_id: novaEm }}
            textoSalvar="Criar tarefa"
            onSalvar={criar}
            onCancelar={() => setNovaEm(null)}
          />
        </Modal>
      )}

      {gerindoEtapas && (
        <EtapasModal
          etapas={etapas}
          onClose={() => setGerindoEtapas(false)}
          onMudou={() => carregar()}
        />
      )}
      <Footer />
    </div>
  );
};

// ─── Arquivados ───────────────────────────────────────────────────────────────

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
          placeholder="Buscar nos arquivados"
          aria-label="Buscar nos arquivados"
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
        <LoadingSpinner variant="inline" label="Carregando arquivados" />
      ) : lista.length === 0 ? (
        <p className="tarefa-vazio">{busca ? "Nada encontrado nos arquivados." : "Nenhuma tarefa arquivada."}</p>
      ) : (
        <ul className="tarefas-lista">
          {lista.map((c) => (
            <li key={c.id}>
              <button type="button" className="tarefas-lista-item" onClick={() => onAbrir(c.id)}>
                <span className="tarefas-lista-texto">
                  <strong>{c.titulo}</strong>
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

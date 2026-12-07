import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiClock,
  FiFlag,
  FiInbox,
  FiPaperclip,
  FiUser,
} from "react-icons/fi";
import api from "../../api.ts";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";
import TarefaModal from "../../components/tarefasCeo/TarefaModal.tsx";
import {
  CardTarefa,
  PRIORIDADES,
  dataBR,
  quando,
  rotuloPrioridade,
  situacaoPrazo,
  textoPrazo,
} from "../../components/tarefasCeo/tarefas.ts";

type Visao = "abertas" | "atrasadas" | "concluidas";

const pesoPrioridade = (p: CardTarefa["prioridade"]) => PRIORIDADES.length - PRIORIDADES.findIndex((x) => x.valor === p);

// Em aberto: atrasadas primeiro, depois o prazo mais perto (sem prazo por
// último) e, no empate, a prioridade mais alta.
const ordemAbertas = (a: CardTarefa, b: CardTarefa) =>
  Number(b.atrasado) - Number(a.atrasado) ||
  (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") ||
  pesoPrioridade(b.prioridade) - pesoPrioridade(a.prioridade) ||
  a.id - b.id;

const ordemConcluidas = (a: CardTarefa, b: CardTarefa) =>
  (b.concluido_em ?? "").localeCompare(a.concluido_em ?? "");

// ─── Card ─────────────────────────────────────────────────────────────────────

const CartaoMinhaTarefa: React.FC<{ t: CardTarefa; onAbrir: () => void }> = ({ t, onAbrir }) => {
  const prazo = situacaoPrazo(t);
  const progresso = t.checklist_total ? Math.round((t.checklist_feitos / t.checklist_total) * 100) : 0;
  return (
    <li className="minha-item">
      <button
        type="button"
        className={`ticket-card tcard tcard--${t.prioridade} minha-cartao${t.atrasado ? " tcard--atrasado" : ""}`}
        onClick={onAbrir}
      >
        <span className="ticket-card-accent tcard-faixa" aria-hidden="true" />
        <span className="ticket-card-header">
          <span className="tcard-prioridade">
            <FiFlag aria-hidden="true" className="tcard-prioridade-icone" />
            {rotuloPrioridade(t.prioridade)}
          </span>
          <span className="ticket-card-id">#{t.id}</span>
        </span>

        <span className="ticket-card-title">{t.titulo}</span>

        <span className="minha-cartao-etapa">
          <span className="tarefa-selo-etapa" style={{ "--etapa-cor": t.etapa_cor } as React.CSSProperties}>
            {t.etapa_nome}
          </span>
          {t.sinalizado_em && !t.concluido_em && (
            <span className="tcard-sinal">
              <FiCheckCircle aria-hidden="true" /> Aguardando conferência
            </span>
          )}
        </span>

        {t.checklist_total > 0 && (
          <span className="minha-cartao-checklist">
            <span className="tarefa-progresso" aria-hidden="true">
              <span
                className="tarefa-progresso-barra"
                style={{ "--progresso": `${progresso}%` } as React.CSSProperties}
              />
            </span>
            <span className="minha-cartao-checklist-texto">
              Checklist {t.checklist_feitos} de {t.checklist_total}
            </span>
          </span>
        )}

        <span className="ticket-card-footer">
          <span className="minha-cartao-quem" title="Quem delegou">
            <FiUser aria-hidden="true" />
            {t.criador_nome || "Diretoria"}
          </span>
          <span className="tcard-metas">
            {t.anexos_total > 0 && (
              <span className="tcard-meta" title={`${t.anexos_total} anexo(s)`}>
                <FiPaperclip aria-hidden="true" /> {t.anexos_total}
              </span>
            )}
            {t.concluido_em ? (
              <span className="tarefa-prazo tarefa-prazo--concluida" title={`Concluída em ${quando(t.concluido_em)}`}>
                <FiCheckCircle aria-hidden="true" /> {quando(t.concluido_em).slice(0, 5)}
              </span>
            ) : t.prazo ? (
              <span className={`tarefa-prazo tarefa-prazo--${prazo}`} title={`Prazo: ${dataBR(t.prazo)}`}>
                {prazo === "vencido" ? <FiAlertTriangle aria-hidden="true" /> : <FiClock aria-hidden="true" />}
                {textoPrazo(t)}
              </span>
            ) : (
              <span className="tcard-meta">Sem prazo</span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
};

// ─── Página ───────────────────────────────────────────────────────────────────

// Área Interna › Minhas Tarefas: as tarefas da Diretoria em que a pessoa é
// responsável. Ela vê só as dela (não o quadro), comenta, marca o checklist,
// anexa arquivos e sinaliza quando terminou.
const MinhasTarefas: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tarefas, setTarefas] = useState<CardTarefa[] | null>(null);
  const [visao, setVisao] = useState<Visao>("abertas");

  const aberta = Number(searchParams.get("tarefa")) || null;

  const carregar = useCallback(async () => {
    try {
      const r = await api.get("/api/tarefas-ceo/minhas");
      setTarefas(r.data);
    } catch {
      setTarefas([]);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const grupos = useMemo(() => {
    const lista = tarefas ?? [];
    const abertas = lista.filter((t) => !t.concluido_em).sort(ordemAbertas);
    return {
      abertas,
      atrasadas: abertas.filter((t) => t.atrasado),
      concluidas: lista.filter((t) => t.concluido_em).sort(ordemConcluidas),
    };
  }, [tarefas]);

  const visoes: { chave: Visao; rotulo: string; Icone: React.ElementType; dica: string }[] = [
    { chave: "abertas", rotulo: "Em aberto", Icone: FiInbox, dica: "para fazer" },
    { chave: "atrasadas", rotulo: "Atrasadas", Icone: FiAlertTriangle, dica: "passaram do prazo" },
    { chave: "concluidas", rotulo: "Concluídas", Icone: FiCheckCircle, dica: "já entregues" },
  ];

  const vazio: Record<Visao, string> = {
    abertas: "Nenhuma tarefa em aberto. Tudo em dia!",
    atrasadas: "Nenhuma tarefa atrasada.",
    concluidas: "Nenhuma tarefa concluída ainda.",
  };

  const lista = grupos[visao];

  return (
    <div className="p-2">
      <Menu />
      <div className="content-area minhas-tarefas">
        <div className="page-container">
          <div className="page-header">
            <h1 className="page-title">Minhas Tarefas</h1>
            <p className="page-description">
              Tarefas que a Diretoria delegou a você. Abra uma para comentar, marcar o checklist, anexar arquivos e
              avisar quando terminar.
            </p>
          </div>

          <div className="minhas-tarefas-conteudo">
            {tarefas === null ? (
              <LoadingSpinner variant="inline" label="Carregando suas tarefas" />
            ) : (
              <>
                <div className="minhas-resumo" role="tablist" aria-label="Filtrar tarefas">
                  {visoes.map(({ chave, rotulo, Icone, dica }) => {
                    const total = grupos[chave].length;
                    return (
                      <button
                        key={chave}
                        type="button"
                        role="tab"
                        aria-selected={visao === chave}
                        className={`minhas-resumo-item minhas-resumo-item--${chave}${
                          visao === chave ? " minhas-resumo-item--ativo" : ""
                        }${chave === "atrasadas" && total > 0 ? " minhas-resumo-item--alerta" : ""}`}
                        onClick={() => setVisao(chave)}
                      >
                        <span className="minhas-resumo-icone" aria-hidden="true">
                          <Icone />
                        </span>
                        <span className="minhas-resumo-texto">
                          <strong>{total}</strong>
                          <span>
                            {rotulo}
                            <small>{dica}</small>
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                {lista.length === 0 ? (
                  <div className="minhas-vazio">
                    <FiCheckCircle aria-hidden="true" />
                    <p>{vazio[visao]}</p>
                  </div>
                ) : (
                  <ul className="minhas-grade">
                    {lista.map((t) => (
                      <CartaoMinhaTarefa
                        key={t.id}
                        t={t}
                        onAbrir={() => setSearchParams({ tarefa: String(t.id) })}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {aberta && (
        <TarefaModal
          key={aberta}
          id={aberta}
          onClose={() => setSearchParams({}, { replace: true })}
          onMudou={() => carregar()}
        />
      )}
      <Footer />
    </div>
  );
};

export default MinhasTarefas;

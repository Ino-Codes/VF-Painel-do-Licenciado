import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FiAlertTriangle, FiCheckCircle, FiCheckSquare, FiClock, FiPaperclip } from "react-icons/fi";
import api from "../../api.ts";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";
import TarefaModal from "../../components/tarefasCeo/TarefaModal.tsx";
import {
  CardTarefa,
  dataBR,
  rotuloPrioridade,
  situacaoPrazo,
  textoPrazo,
} from "../../components/tarefasCeo/tarefas.ts";

// Área Interna › Minhas Tarefas: as tarefas da Diretoria em que a pessoa é
// responsável. Ela vê só as dela (não o quadro), comenta, marca o checklist,
// anexa arquivos e sinaliza quando terminou.
const MinhasTarefas: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tarefas, setTarefas] = useState<CardTarefa[] | null>(null);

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

  const { abertas, concluidas } = useMemo(
    () => ({
      abertas: (tarefas ?? []).filter((t) => !t.concluido_em),
      concluidas: (tarefas ?? []).filter((t) => t.concluido_em),
    }),
    [tarefas],
  );

  const linha = (t: CardTarefa) => {
    const prazo = situacaoPrazo(t);
    return (
      <li key={t.id}>
        <button
          type="button"
          className={`minha-tarefa${t.atrasado ? " minha-tarefa--atrasada" : ""}`}
          onClick={() => setSearchParams({ tarefa: String(t.id) })}
        >
          <span className="minha-tarefa-texto">
            <span className="minha-tarefa-selos">
              <span className="tarefa-selo-etapa" style={{ "--etapa-cor": t.etapa_cor } as React.CSSProperties}>
                {t.etapa_nome}
              </span>
              <span className={`tarefa-prioridade tarefa-prioridade--${t.prioridade}`}>
                {rotuloPrioridade(t.prioridade)}
              </span>
              {t.sinalizado_em && !t.concluido_em && (
                <span className="tcard-sinal">
                  <FiCheckCircle aria-hidden="true" /> Você sinalizou
                </span>
              )}
            </span>
            <strong>
              <span className="ticket-card-id">#{t.id}</span> {t.titulo}
            </strong>
          </span>
          <span className="minha-tarefa-metas">
            {t.checklist_total > 0 && (
              <span className="tcard-meta">
                <FiCheckSquare aria-hidden="true" /> {t.checklist_feitos}/{t.checklist_total}
              </span>
            )}
            {t.anexos_total > 0 && (
              <span className="tcard-meta">
                <FiPaperclip aria-hidden="true" /> {t.anexos_total}
              </span>
            )}
            {t.prazo && (
              <span className={`tarefa-prazo tarefa-prazo--${prazo}`} title={`Prazo: ${dataBR(t.prazo)}`}>
                {prazo === "vencido" ? <FiAlertTriangle aria-hidden="true" /> : <FiClock aria-hidden="true" />}
                {textoPrazo(t)}
              </span>
            )}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="p-2">
      <Menu />
      <div className="content-area minhas-tarefas">
        <div className="page-container">
          <div className="page-header">
            <h1 className="page-title">Minhas Tarefas</h1>
          </div>
          <p className="minhas-tarefas-intro">
            Tarefas que a Diretoria delegou a você. Abra uma para comentar, marcar o checklist e avisar quando terminar.
          </p>

          <div className="minhas-tarefas-conteudo">
            {tarefas === null ? (
              <LoadingSpinner variant="inline" label="Carregando suas tarefas" />
            ) : tarefas.length === 0 ? (
              <div className="hd-kanban-empty">Nenhuma tarefa atribuída a você no momento.</div>
            ) : (
              <>
                <section className="minhas-tarefas-grupo">
                  <h2>
                    Em aberto <span>{abertas.length}</span>
                  </h2>
                  {abertas.length ? (
                    <ul className="minhas-tarefas-lista">{abertas.map(linha)}</ul>
                  ) : (
                    <p className="tarefa-vazio">Tudo em dia.</p>
                  )}
                </section>
                {concluidas.length > 0 && (
                  <section className="minhas-tarefas-grupo">
                    <h2>
                      Concluídas <span>{concluidas.length}</span>
                    </h2>
                    <ul className="minhas-tarefas-lista">{concluidas.map(linha)}</ul>
                  </section>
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

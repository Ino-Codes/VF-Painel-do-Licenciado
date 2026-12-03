import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiArrowDown, FiArrowUp, FiPlus, FiTrash2 } from "react-icons/fi";
import api from "../../api.ts";
import Modal from "../ui/Modal.tsx";
import { Etapa } from "./tarefas.ts";

interface Props {
  etapas: Etapa[];
  onClose: () => void;
  onMudou: () => void;
}

const CORES = ["#6c757d", "#2b579a", "#c98a1b", "#1e7145", "#8a6c35", "#8e44ad", "#c0392b", "#0e7490"];

// Etapas (colunas) do quadro: nome, cor, ordem, qual é a final e exclusão
// (com destino para os cards que estiverem nela).
const EtapasModal: React.FC<Props> = ({ etapas: inicial, onClose, onMudou }) => {
  const [etapas, setEtapas] = useState<Etapa[]>(inicial);
  const [alteradas, setAlteradas] = useState<Set<number>>(new Set());
  const [nova, setNova] = useState("");
  const [excluindo, setExcluindo] = useState<Etapa | null>(null);
  const [destino, setDestino] = useState<number | "">("");

  const muda = (id: number, campo: Partial<Etapa>) => {
    setEtapas((lista) =>
      lista.map((e) => {
        if (e.id === id) return { ...e, ...campo };
        // Final é uma só: marcar uma desmarca as outras (na tela).
        if (campo.final) return { ...e, final: false };
        return e;
      }),
    );
    setAlteradas((s) => new Set(s).add(id));
  };

  const salvar = async (e: Etapa) => {
    if (!e.nome.trim()) {
      toast.error("Dê um nome à etapa.");
      return;
    }
    try {
      await api.put(`/api/tarefas-ceo/etapas/${e.id}`, { nome: e.nome.trim(), cor: e.cor, final: e.final });
      setAlteradas((s) => {
        const n = new Set(s);
        n.delete(e.id);
        return n;
      });
      toast.success("Etapa salva.");
      onMudou();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível salvar a etapa.");
    }
  };

  const mover = async (indice: number, delta: number) => {
    const alvo = indice + delta;
    if (alvo < 0 || alvo >= etapas.length) return;
    const lista = [...etapas];
    [lista[indice], lista[alvo]] = [lista[alvo], lista[indice]];
    setEtapas(lista);
    try {
      await api.put("/api/tarefas-ceo/etapas-ordem", { ordem: lista.map((e) => e.id) });
      onMudou();
    } catch {
      toast.error("Não foi possível reordenar.");
      setEtapas(etapas);
    }
  };

  const criar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const nome = nova.trim();
    if (!nome) return;
    try {
      const r = await api.post("/api/tarefas-ceo/etapas", { nome, cor: CORES[etapas.length % CORES.length] });
      setEtapas((l) => [...l, r.data]);
      setNova("");
      onMudou();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível criar a etapa.");
    }
  };

  const excluir = async () => {
    if (!excluindo) return;
    const temCards = (excluindo.total_cards || 0) > 0;
    if (temCards && !destino) {
      toast.error("Escolha para onde vão os cards.");
      return;
    }
    try {
      await api.delete(`/api/tarefas-ceo/etapas/${excluindo.id}`, {
        params: temCards ? { destino } : undefined,
      });
      setEtapas((l) => l.filter((e) => e.id !== excluindo.id));
      setExcluindo(null);
      setDestino("");
      toast.success("Etapa excluída.");
      onMudou();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível excluir a etapa.");
    }
  };

  if (excluindo) {
    const temCards = (excluindo.total_cards || 0) > 0;
    return (
      <Modal onClose={() => setExcluindo(null)} title={`Excluir a etapa "${excluindo.nome}"`} className="etapas-modal">
        {temCards ? (
          <>
            <p>
              Esta etapa tem {excluindo.total_cards} {excluindo.total_cards === 1 ? "card" : "cards"} (contando os
              arquivados). Para onde eles vão?
            </p>
            <select
              className="form-select etapas-destino"
              aria-label="Etapa de destino"
              value={destino}
              onChange={(e) => setDestino(Number(e.target.value) || "")}
            >
              <option value="">Escolha a etapa</option>
              {etapas
                .filter((e) => e.id !== excluindo.id)
                .map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nome}
                  </option>
                ))}
            </select>
          </>
        ) : (
          <p>A etapa está vazia. Excluir?</p>
        )}
        <div className="modal-actions">
          <button type="button" className="form-button-cancel" onClick={() => setExcluindo(null)}>
            Voltar
          </button>
          <button type="button" className="form-button-delete" onClick={excluir} disabled={temCards && !destino}>
            Excluir etapa
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose} title="Etapas do quadro" className="etapas-modal">
      <p className="etapas-ajuda">
        A etapa <strong>final</strong> conclui a tarefa: quem entra nela é marcado como concluído e os responsáveis são
        avisados.
      </p>
      <ul className="etapas-lista">
        {etapas.map((e, i) => (
          <li key={e.id} className="etapas-item">
            <div className="etapas-ordem">
              <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir ${e.nome}`}>
                <FiArrowUp aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => mover(i, 1)}
                disabled={i === etapas.length - 1}
                aria-label={`Descer ${e.nome}`}
              >
                <FiArrowDown aria-hidden="true" />
              </button>
            </div>
            <input
              type="color"
              className="etapas-cor"
              value={e.cor}
              onChange={(ev) => muda(e.id, { cor: ev.target.value })}
              aria-label={`Cor de ${e.nome}`}
            />
            <input
              type="text"
              className="form-input etapas-nome"
              value={e.nome}
              maxLength={60}
              onChange={(ev) => muda(e.id, { nome: ev.target.value })}
              aria-label="Nome da etapa"
            />
            <label className="etapas-final">
              <input type="radio" name="etapa-final" checked={e.final} onChange={() => muda(e.id, { final: true })} />
              Final
            </label>
            {alteradas.has(e.id) ? (
              <button type="button" className="form-button etapas-salvar" onClick={() => salvar(e)}>
                Salvar
              </button>
            ) : (
              <button
                type="button"
                className="tarefa-icone-acao tarefa-icone-acao--perigo"
                onClick={() => setExcluindo(e)}
                disabled={etapas.length <= 1}
                aria-label={`Excluir ${e.nome}`}
              >
                <FiTrash2 aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      <form className="etapas-nova" onSubmit={criar}>
        <input
          type="text"
          className="form-input"
          placeholder="Nova etapa"
          aria-label="Nome da nova etapa"
          maxLength={60}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
        />
        <button type="submit" className="form-button btn-icon-text" disabled={!nova.trim()}>
          <FiPlus aria-hidden="true" /> Adicionar
        </button>
      </form>
    </Modal>
  );
};

export default EtapasModal;

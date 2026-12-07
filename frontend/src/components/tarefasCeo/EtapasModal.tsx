import React, { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import {
  DndContext,
  DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FiCheck, FiFlag, FiMoreVertical, FiPlus, FiTrash2 } from "react-icons/fi";
import api from "../../api.ts";
import Modal from "../ui/Modal.tsx";
import { Etapa } from "./tarefas.ts";

interface Props {
  etapas: Etapa[];
  onClose: () => void;
  onMudou: () => void;
}

const CORES = ["#6c757d", "#2b579a", "#0e7490", "#1e7145", "#c98a1b", "#8a6c35", "#c0392b", "#8e44ad"];

const erroDaApi = (err: any, padrao: string) => toast.error(err?.response?.data?.error || padrao);

// ─── Escolha de cor ───────────────────────────────────────────────────────────

const SeletorCor: React.FC<{ cor: string; nome: string; onEscolher: (cor: string) => void }> = ({
  cor,
  nome,
  onEscolher,
}) => {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef<HTMLDivElement>(null);

  // Fecha ao clicar fora ou com Esc.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setAberto(false);
      }
    };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fora);
      document.removeEventListener("keydown", tecla);
    };
  }, [aberto]);

  const escolher = (c: string) => {
    setAberto(false);
    if (c.toLowerCase() !== cor.toLowerCase()) onEscolher(c);
  };

  return (
    <div className="etapa-cor" ref={caixa}>
      <button
        type="button"
        className="etapa-cor-botao"
        style={{ "--etapa-cor": cor } as React.CSSProperties}
        onClick={() => setAberto((a) => !a)}
        aria-label={`Cor de ${nome}`}
        aria-expanded={aberto}
        title="Trocar a cor"
      />
      {aberto && (
        <div className="etapa-cor-paleta" role="dialog" aria-label={`Cor de ${nome}`}>
          <div className="etapa-cor-opcoes">
            {CORES.map((c) => (
              <button
                key={c}
                type="button"
                className="etapa-cor-opcao"
                style={{ "--etapa-cor": c } as React.CSSProperties}
                onClick={() => escolher(c)}
                aria-label={c}
                aria-pressed={c.toLowerCase() === cor.toLowerCase()}
              >
                {c.toLowerCase() === cor.toLowerCase() && <FiCheck aria-hidden="true" />}
              </button>
            ))}
          </div>
          <label className="etapa-cor-livre">
            <input type="color" value={cor} onChange={(e) => escolher(e.target.value)} />
            Outra cor
          </label>
        </div>
      )}
    </div>
  );
};

// ─── Linha de uma etapa ───────────────────────────────────────────────────────

interface LinhaProps {
  etapa: Etapa;
  outras: Etapa[];
  podeExcluir: boolean;
  onSalvar: (campos: Partial<Etapa>) => Promise<boolean>;
  onExcluir: (destino: number | null) => Promise<void>;
}

const LinhaEtapa: React.FC<LinhaProps> = ({ etapa, outras, podeExcluir, onSalvar, onExcluir }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: etapa.id,
  });
  const [nome, setNome] = useState(etapa.nome);
  const [confirmando, setConfirmando] = useState(false);
  const [destino, setDestino] = useState<number | "">("");
  const total = etapa.total_cards || 0;

  useEffect(() => setNome(etapa.nome), [etapa.nome]);

  const salvarNome = async () => {
    const limpo = nome.trim();
    if (limpo === etapa.nome) return;
    if (!limpo) {
      toast.error("Dê um nome à etapa.");
      setNome(etapa.nome);
      return;
    }
    if (!(await onSalvar({ nome: limpo }))) setNome(etapa.nome);
  };

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition } as React.CSSProperties}
      className={`etapa-linha${isDragging ? " etapa-linha--arrastando" : ""}${confirmando ? " etapa-linha--excluindo" : ""}`}
    >
      <div className="etapa-linha-principal">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className="etapa-alca"
          aria-label={`Mover ${etapa.nome}`}
          title="Arraste para reordenar"
          {...attributes}
          {...listeners}
        >
          <FiMoreVertical aria-hidden="true" />
          <FiMoreVertical aria-hidden="true" />
        </button>

        <SeletorCor cor={etapa.cor} nome={etapa.nome} onEscolher={(cor) => onSalvar({ cor })} />

        <input
          type="text"
          className="etapa-nome"
          value={nome}
          maxLength={60}
          onChange={(e) => setNome(e.target.value)}
          onBlur={salvarNome}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
            if (e.key === "Escape" && nome !== etapa.nome) {
              e.preventDefault();
              setNome(etapa.nome);
            }
          }}
          aria-label="Nome da etapa"
        />

        <span className="etapa-total" title="Tarefas nesta etapa (com as arquivadas)">
          {total} {total === 1 ? "tarefa" : "tarefas"}
        </span>

        <button
          type="button"
          className={`etapa-final${etapa.final ? " etapa-final--ativa" : ""}`}
          aria-pressed={etapa.final}
          onClick={() => !etapa.final && onSalvar({ final: true })}
          title={etapa.final ? "Tarefas que entram aqui são concluídas" : "Tornar esta a etapa final"}
          aria-label={etapa.final ? `${etapa.nome} é a etapa final` : `Tornar ${etapa.nome} a etapa final`}
        >
          <FiFlag aria-hidden="true" />
          <span className="etapa-final-texto">{etapa.final ? "Etapa final" : "Final"}</span>
        </button>

        <button
          type="button"
          className="tarefa-icone-acao tarefa-icone-acao--perigo"
          onClick={() => setConfirmando(true)}
          disabled={!podeExcluir || confirmando}
          aria-label={`Excluir ${etapa.nome}`}
          title={podeExcluir ? "Excluir etapa" : "O quadro precisa de ao menos uma etapa"}
        >
          <FiTrash2 aria-hidden="true" />
        </button>
      </div>

      {confirmando && (
        <div className="etapa-excluir" role="group" aria-label={`Excluir ${etapa.nome}`}>
          {total > 0 ? (
            <>
              <span>
                {total === 1 ? "A tarefa desta etapa vai" : `As ${total} tarefas desta etapa vão`} para:
              </span>
              <select
                className="form-select"
                aria-label="Etapa de destino"
                value={destino}
                onChange={(e) => setDestino(Number(e.target.value) || "")}
              >
                <option value="">Escolha a etapa</option>
                {outras.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nome}
                  </option>
                ))}
              </select>
            </>
          ) : (
            <span>Excluir esta etapa? Ela está vazia.</span>
          )}
          <div className="etapa-excluir-acoes">
            <button
              type="button"
              className="form-button-cancel"
              onClick={() => {
                setConfirmando(false);
                setDestino("");
              }}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="form-button-delete"
              disabled={total > 0 && !destino}
              onClick={() => onExcluir(total > 0 ? Number(destino) : null)}
            >
              Excluir
            </button>
          </div>
        </div>
      )}
    </li>
  );
};

// ─── Modal ────────────────────────────────────────────────────────────────────

// Etapas (colunas) do quadro: nome, cor, ordem, qual é a final e exclusão
// (com destino para os cards que estiverem nela). Cada mudança já é salva.
const EtapasModal: React.FC<Props> = ({ etapas: inicial, onClose, onMudou }) => {
  const [etapas, setEtapas] = useState<Etapa[]>(inicial);
  const [nova, setNova] = useState("");

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const salvar = async (etapa: Etapa, campos: Partial<Etapa>) => {
    const nova = { ...etapa, ...campos };
    try {
      await api.put(`/api/tarefas-ceo/etapas/${etapa.id}`, { nome: nova.nome, cor: nova.cor, final: nova.final });
      setEtapas((lista) =>
        lista.map((e) => (e.id === etapa.id ? nova : campos.final ? { ...e, final: false } : e)),
      );
      if (campos.final) toast.success(`"${nova.nome}" agora é a etapa final.`);
      onMudou();
      return true;
    } catch (err) {
      erroDaApi(err, "Não foi possível salvar a etapa.");
      return false;
    }
  };

  const aoSoltar = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const antes = etapas;
    const lista = arrayMove(
      etapas,
      etapas.findIndex((e) => e.id === active.id),
      etapas.findIndex((e) => e.id === over.id),
    );
    setEtapas(lista);
    try {
      await api.put("/api/tarefas-ceo/etapas-ordem", { ordem: lista.map((e) => e.id) });
      onMudou();
    } catch {
      toast.error("Não foi possível reordenar.");
      setEtapas(antes);
    }
  };

  const criar = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const nome = nova.trim();
    if (!nome) return;
    try {
      const r = await api.post("/api/tarefas-ceo/etapas", { nome, cor: CORES[etapas.length % CORES.length] });
      setEtapas((l) => [...l, { total_cards: 0, ...r.data }]);
      setNova("");
      onMudou();
    } catch (err) {
      erroDaApi(err, "Não foi possível criar a etapa.");
    }
  };

  const excluir = async (etapa: Etapa, destino: number | null) => {
    try {
      await api.delete(`/api/tarefas-ceo/etapas/${etapa.id}`, { params: destino ? { destino } : undefined });
      setEtapas((l) =>
        l
          .filter((e) => e.id !== etapa.id)
          .map((e) => (e.id === destino ? { ...e, total_cards: (e.total_cards || 0) + (etapa.total_cards || 0) } : e)),
      );
      toast.success(`Etapa "${etapa.nome}" excluída.`);
      onMudou();
    } catch (err) {
      erroDaApi(err, "Não foi possível excluir a etapa.");
    }
  };

  return (
    <Modal onClose={onClose} title="Etapas do quadro" className="etapas-modal">
      <p className="etapas-ajuda">
        Arraste pela alça para mudar a ordem das colunas. As mudanças são salvas na hora. Tarefas que entram na{" "}
        <strong>etapa final</strong> são concluídas, e os responsáveis são avisados.
      </p>

      <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={aoSoltar}>
        <SortableContext items={etapas.map((e) => e.id)} strategy={verticalListSortingStrategy}>
          <ul className="etapas-lista">
            {etapas.map((e) => (
              <LinhaEtapa
                key={e.id}
                etapa={e}
                outras={etapas.filter((o) => o.id !== e.id)}
                podeExcluir={etapas.length > 1}
                onSalvar={(campos) => salvar(e, campos)}
                onExcluir={(destino) => excluir(e, destino)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>

      <form className="etapa-nova" onSubmit={criar}>
        <FiPlus aria-hidden="true" className="etapa-nova-icone" />
        <input
          type="text"
          className="etapa-nova-campo"
          placeholder="Nova etapa"
          aria-label="Nome da nova etapa"
          maxLength={60}
          value={nova}
          onChange={(e) => setNova(e.target.value)}
        />
        {nova.trim() && (
          <button type="submit" className="form-button form-button--add etapa-nova-botao">
            Adicionar
          </button>
        )}
      </form>

      <div className="modal-actions">
        <button type="button" className="form-button" onClick={onClose}>
          Concluir
        </button>
      </div>
    </Modal>
  );
};

export default EtapasModal;

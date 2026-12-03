import React, { useState } from "react";
import { Etapa, Pessoa, Prioridade, PRIORIDADES } from "./tarefas.ts";
import { SeletorResponsaveis } from "./Pessoas.tsx";

export interface DadosTarefa {
  titulo: string;
  descricao: string;
  prioridade: Prioridade;
  prazo: string;
  responsaveis: number[];
  etapa_id?: number;
}

interface Props {
  inicial?: Partial<DadosTarefa>;
  /** Na criação, escolhe a etapa; na edição a etapa muda pelo "Mover para". */
  etapas?: Etapa[];
  pessoas: Pessoa[];
  textoSalvar: string;
  onSalvar: (dados: DadosTarefa) => Promise<void>;
  onCancelar: () => void;
}

// Formulário de tarefa (criar e editar).
const FormTarefa: React.FC<Props> = ({ inicial, etapas, pessoas, textoSalvar, onSalvar, onCancelar }) => {
  const [dados, setDados] = useState<DadosTarefa>({
    titulo: inicial?.titulo || "",
    descricao: inicial?.descricao || "",
    prioridade: inicial?.prioridade || "media",
    prazo: inicial?.prazo || "",
    responsaveis: inicial?.responsaveis || [],
    etapa_id: inicial?.etapa_id ?? etapas?.[0]?.id,
  });
  const [salvando, setSalvando] = useState(false);

  const muda = <K extends keyof DadosTarefa>(campo: K, valor: DadosTarefa[K]) =>
    setDados((d) => ({ ...d, [campo]: valor }));

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dados.titulo.trim() || salvando) return;
    setSalvando(true);
    try {
      await onSalvar({ ...dados, titulo: dados.titulo.trim(), descricao: dados.descricao.trim() });
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="tarefa-form" onSubmit={enviar}>
      <div className="tarefa-form-campo">
        <label htmlFor="tarefa-titulo">Título</label>
        <input
          id="tarefa-titulo"
          type="text"
          className="form-input"
          placeholder="O que precisa ser feito"
          maxLength={200}
          value={dados.titulo}
          onChange={(e) => muda("titulo", e.target.value)}
          autoFocus
          required
        />
      </div>

      <div className="tarefa-form-campo">
        <label htmlFor="tarefa-descricao">Descrição</label>
        <textarea
          id="tarefa-descricao"
          className="form-input"
          placeholder="Contexto, o que se espera, links… (opcional)"
          rows={5}
          maxLength={5000}
          value={dados.descricao}
          onChange={(e) => muda("descricao", e.target.value)}
        />
      </div>

      <div className="tarefa-form-linha">
        <div className="tarefa-form-campo">
          <label htmlFor="tarefa-prioridade">Prioridade</label>
          <select
            id="tarefa-prioridade"
            className="form-select"
            value={dados.prioridade}
            onChange={(e) => muda("prioridade", e.target.value as Prioridade)}
          >
            {PRIORIDADES.map((p) => (
              <option key={p.valor} value={p.valor}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </div>
        <div className="tarefa-form-campo">
          <label htmlFor="tarefa-prazo">Prazo</label>
          <input
            id="tarefa-prazo"
            type="date"
            className="form-input"
            value={dados.prazo}
            onChange={(e) => muda("prazo", e.target.value)}
          />
        </div>
        {etapas && (
          <div className="tarefa-form-campo">
            <label htmlFor="tarefa-etapa">Etapa</label>
            <select
              id="tarefa-etapa"
              className="form-select"
              value={dados.etapa_id}
              onChange={(e) => muda("etapa_id", Number(e.target.value))}
            >
              {etapas.map((et) => (
                <option key={et.id} value={et.id}>
                  {et.nome}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="tarefa-form-campo">
        <label htmlFor="tarefa-responsaveis">Responsáveis</label>
        <SeletorResponsaveis
          id="tarefa-responsaveis"
          pessoas={pessoas}
          selecionados={dados.responsaveis}
          onChange={(ids) => muda("responsaveis", ids)}
        />
        <small className="tarefa-form-ajuda">
          Quem entrar recebe um aviso no sino e por e-mail, e vê a tarefa em Área Interna › Minhas Tarefas.
        </small>
      </div>

      <div className="modal-actions">
        <button type="button" className="form-button-cancel" onClick={onCancelar} disabled={salvando}>
          Cancelar
        </button>
        <button type="submit" className="form-button" disabled={salvando || !dados.titulo.trim()}>
          {salvando ? "Salvando..." : textoSalvar}
        </button>
      </div>
    </form>
  );
};

export default FormTarefa;

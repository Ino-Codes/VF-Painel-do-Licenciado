import React, { useMemo, useRef, useState } from "react";
import { FiX } from "react-icons/fi";
import { Pessoa, iniciais, nomeCurto } from "./tarefas.ts";

/** Foto da pessoa ou, sem foto, as iniciais. */
export const AvatarPessoa: React.FC<{ pessoa: Pessoa; tamanho?: "p" | "m" }> = ({ pessoa, tamanho = "p" }) =>
  pessoa.avatar_url ? (
    <img src={pessoa.avatar_url} alt="" className={`tarefa-avatar tarefa-avatar--${tamanho}`} title={pessoa.nome} />
  ) : (
    <span className={`tarefa-avatar tarefa-avatar--${tamanho} tarefa-avatar--iniciais`} title={pessoa.nome} aria-hidden="true">
      {iniciais(pessoa.nome)}
    </span>
  );

/** Fileira de fotos sobrepostas (até 3 + "+N"). */
export const PilhaDeAvatares: React.FC<{ pessoas: Pessoa[] }> = ({ pessoas }) => {
  if (pessoas.length === 0) return null;
  const extras = pessoas.length - 3;
  return (
    <span className="tarefa-pilha" aria-label={`Responsáveis: ${pessoas.map((p) => p.nome).join(", ")}`}>
      {pessoas.slice(0, 3).map((p) => (
        <AvatarPessoa key={p.id} pessoa={p} />
      ))}
      {extras > 0 && <span className="tarefa-avatar tarefa-avatar--p tarefa-avatar--extra">+{extras}</span>}
    </span>
  );
};

const semAcento = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

interface SeletorProps {
  id: string;
  pessoas: Pessoa[];
  selecionados: number[];
  onChange: (ids: number[]) => void;
}

/**
 * Escolha dos responsáveis: busca por nome ou setor entre os colaboradores
 * internos; os escolhidos aparecem como fichas com foto.
 */
export const SeletorResponsaveis: React.FC<SeletorProps> = ({ id, pessoas, selecionados, onChange }) => {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [destaque, setDestaque] = useState(0);
  const campo = useRef<HTMLInputElement>(null);

  const escolhidos = selecionados
    .map((sid) => pessoas.find((p) => p.id === sid))
    .filter(Boolean) as Pessoa[];

  const opcoes = useMemo(() => {
    const alvo = semAcento(busca.trim());
    return pessoas
      .filter((p) => !selecionados.includes(p.id))
      .filter((p) => !alvo || semAcento(`${p.nome} ${p.nickname || ""} ${p.setor || ""}`).includes(alvo))
      .slice(0, 8);
  }, [pessoas, selecionados, busca]);

  const adicionar = (p: Pessoa) => {
    onChange([...selecionados, p.id]);
    setBusca("");
    setDestaque(0);
    campo.current?.focus();
  };

  const teclas = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAberto(true);
      setDestaque((d) => Math.min(d + 1, opcoes.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setDestaque((d) => Math.max(d - 1, 0));
    } else if (e.key === "Enter" && aberto && opcoes[destaque]) {
      e.preventDefault();
      adicionar(opcoes[destaque]);
    } else if (e.key === "Escape") {
      setAberto(false);
    } else if (e.key === "Backspace" && !busca && selecionados.length) {
      onChange(selecionados.slice(0, -1));
    }
  };

  return (
    <div className="seletor-pessoas">
      {escolhidos.length > 0 && (
        <ul className="seletor-pessoas-escolhidos">
          {escolhidos.map((p) => (
            <li key={p.id} className="seletor-pessoas-ficha">
              <AvatarPessoa pessoa={p} />
              <span>{nomeCurto(p)}</span>
              <button
                type="button"
                onClick={() => onChange(selecionados.filter((s) => s !== p.id))}
                aria-label={`Tirar ${p.nome}`}
              >
                <FiX aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="seletor-pessoas-busca">
        <input
          id={id}
          ref={campo}
          type="text"
          className="form-input"
          placeholder="Buscar por nome ou setor"
          autoComplete="off"
          role="combobox"
          aria-expanded={aberto && opcoes.length > 0}
          aria-controls={`${id}-lista`}
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setAberto(true);
            setDestaque(0);
          }}
          onFocus={() => setAberto(true)}
          onBlur={() => setTimeout(() => setAberto(false), 150)}
          onKeyDown={teclas}
        />
        {aberto && opcoes.length > 0 && (
          <ul id={`${id}-lista`} className="seletor-pessoas-lista" role="listbox">
            {opcoes.map((p, i) => (
              <li
                key={p.id}
                role="option"
                aria-selected={i === destaque}
                className={`seletor-pessoas-opcao${i === destaque ? " seletor-pessoas-opcao--ativa" : ""}`}
                onMouseDown={(e) => {
                  e.preventDefault();
                  adicionar(p);
                }}
                onMouseEnter={() => setDestaque(i)}
              >
                <AvatarPessoa pessoa={p} />
                <span className="seletor-pessoas-opcao-texto">
                  <span>{p.nome}</span>
                  {(p.setor || p.cargo) && <small>{[p.setor, p.cargo].filter(Boolean).join(" · ")}</small>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

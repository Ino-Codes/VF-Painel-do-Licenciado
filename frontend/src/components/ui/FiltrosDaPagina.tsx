import React, { useState } from "react";
import { FiChevronDown, FiSliders } from "react-icons/fi";

// Barra de filtros das telas de gestão (.page-filters).
//
// No computador, todos os filtros ficam numa linha, como sempre. No celular,
// só a busca (ou o filtro mais usado) fica à vista; os demais — os grupos com
// a classe "filter-group--recolhe" — vão para trás do botão "Filtros", que
// mostra quantos estão em uso. Assim a lista começa logo abaixo da busca.

interface Props {
  /** Quantos dos filtros recolhíveis estão diferentes do padrão. */
  ativos: number;
  /** Volta os filtros ao padrão. Sem ela, não aparece "Limpar filtros". */
  onLimpar?: () => void;
  /** Classe extra da barra (ex.: "inv-filters"). */
  className?: string;
  children: React.ReactNode;
}

const FiltrosDaPagina: React.FC<Props> = ({ ativos, onLimpar, className, children }) => {
  const [aberto, setAberto] = useState(false);

  return (
    <div
      className={`page-filters page-filters--recolhivel${aberto ? " page-filters--aberto" : ""}${
        className ? ` ${className}` : ""
      }`}
    >
      {/* Só aparece no celular (CSS). */}
      <button
        type="button"
        className="filtros-alternar"
        aria-expanded={aberto}
        onClick={() => setAberto((a) => !a)}
      >
        <FiSliders aria-hidden="true" />
        <span>Filtros</span>
        {ativos > 0 && (
          <span className="filtros-contagem" aria-label={`${ativos} em uso`}>
            {ativos}
          </span>
        )}
        <FiChevronDown aria-hidden="true" className="filtros-seta" />
      </button>

      {children}

      {onLimpar && ativos > 0 && (
        <button type="button" className="filtros-limpar filter-group--recolhe" onClick={onLimpar}>
          Limpar filtros
        </button>
      )}
    </div>
  );
};

export default FiltrosDaPagina;

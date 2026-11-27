import React from "react";
import { useAuth } from "../../context/AuthContext.tsx";

// Opções de empresa. "all" = todas. Também alimenta o formulário de avisos,
// por isso as empresas desabilitadas continuam aqui (um aviso antigo de uma
// delas precisa abrir com a empresa certa).
export const COMPANY_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "Todas as empresas" },
  { value: "v-tax", label: "V-TAX" },
  { value: "v-banking", label: "V-BANKING" },
  { value: "v-business", label: "V-BUSINESS" },
  { value: "v-corp", label: "V-CORP" },
  { value: "v-tech", label: "V-TECH" },
  { value: "v-partner", label: "V-PARTNER" },
];

// No filtro aparecem só as empresas ativas. V-BANKING, V-BUSINESS, V-CORP e
// V-TECH estão desabilitadas.
const EMPRESAS_ATIVAS = ["all", "v-tax", "v-partner"];
const OPCOES_DO_FILTRO = COMPANY_OPTIONS.filter((o) => EMPRESAS_ATIVAS.includes(o.value));

interface CompanyFilterProps {
  value: string;
  onChange: (value: string) => void;
}

const CompanyFilter: React.FC<CompanyFilterProps> = ({ value, onChange }) => {
  const { hasPermission } = useAuth();
  const isInternal = hasPermission("internal_access");

  // Licenciado acessa apenas a V-PARTNER → sem filtro (empresa única).
  if (!isInternal) return null;

  return (
    <div
      className="company-filter"
      role="group"
      aria-label="Filtrar por empresa"
    >
      {OPCOES_DO_FILTRO.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`company-filter-btn${
            value === opt.value ? " company-filter-btn--active" : ""
          }`}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};

export default CompanyFilter;

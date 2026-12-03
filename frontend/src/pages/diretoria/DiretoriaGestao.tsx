import React from "react";
import { useNavigate } from "react-router-dom";
import { FiTrello } from "react-icons/fi";
import { useAuth } from "../../context/AuthContext.tsx";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";
import { onKeyActivate } from "../../utils/a11y.ts";

// Diretoria: telas de uso da Diretoria. Cada cartão só aparece para quem tem
// a permissão da tela (hoje, Tarefas CEO).
const DiretoriaGestao: React.FC = () => {
  const { loading, hasPermission } = useAuth();
  const navigate = useNavigate();

  if (loading) return <LoadingSpinner />;

  const modulos = [
    {
      titulo: "Tarefas CEO",
      descricao: "Quadro das tarefas delegadas: etapas, responsáveis, prazos e acompanhamento",
      icone: <FiTrello />,
      caminho: "/diretoria/tarefas-ceo",
      permissao: "tarefas_ceo.view",
    },
  ].filter((m) => hasPermission(m.permissao));

  return (
    <div className="p-2">
      <Menu />
      <div className="content-area">
        <div className="page-header">
          <h2>Diretoria</h2>
        </div>
        <div className="gestao-modules-grid">
          {modulos.map((m) => (
            <div
              key={m.caminho}
              className="gestao-module-card"
              onClick={() => navigate(m.caminho)}
              onKeyDown={onKeyActivate(() => navigate(m.caminho))}
              role="button"
              tabIndex={0}
            >
              <div className="gestao-module-icon">{m.icone}</div>
              <h3>{m.titulo}</h3>
              <p>{m.descricao}</p>
            </div>
          ))}
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default DiretoriaGestao;

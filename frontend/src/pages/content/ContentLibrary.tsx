import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAuth } from "../../context/AuthContext.tsx";
import api from "../../api.ts";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import ContentFileModal, {
  ContentFileData,
} from "../../components/forms/ContentFileModal.tsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import ConfirmationModal from "../../components/ui/ConfirmationModal.tsx";
import EmptyState from "../../components/ui/EmptyState.tsx";
import CompanyFilter from "../../components/ui/CompanyFilter.tsx";
import { IconKey } from "../../utils/assets.ts";
import { IconType } from "react-icons";
import {
  FiEdit2,
  FiTrash2,
  FiDownload,
  FiSearch,
  FiX,
  FiFolder,
  FiChevronRight,
  FiPlus,
} from "react-icons/fi";
import {
  FaFileAlt,
  FaFileArchive,
  FaFileExcel,
  FaFileImage,
  FaFilePdf,
  FaFilePowerpoint,
  FaFileVideo,
  FaFileWord,
} from "react-icons/fa";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";

interface FileData {
  id: number;
  originalname: string;
  filename: string;
  blob_name?: string | null;
  category: string;
  folder?: string;
  uploaded_at: string;
}

type GroupedFiles = {
  [folderName: string]: FileData[];
};

interface ContentLibraryProps {
  // Recurso de conteúdo: define os endpoints (/api/files ou /api/archives).
  resource: "files" | "archives";
  title: string;
  manageKey: string;
  emptyImageKey: IconKey;
  emptyTitle: string;
  emptyMessage: string;
}

// ─── Tipo do arquivo ──────────────────────────────────────────────────────────

interface TipoArquivo {
  rotulo: string;
  Icone: IconType;
  /** Sufixo da classe de cor (biblioteca-arquivo-icone--pdf…). */
  cor: string;
}

const TIPOS: Record<string, TipoArquivo> = {
  pdf: { rotulo: "PDF", Icone: FaFilePdf, cor: "pdf" },
  doc: { rotulo: "Word", Icone: FaFileWord, cor: "word" },
  docx: { rotulo: "Word", Icone: FaFileWord, cor: "word" },
  odt: { rotulo: "Texto", Icone: FaFileWord, cor: "word" },
  xls: { rotulo: "Excel", Icone: FaFileExcel, cor: "excel" },
  xlsx: { rotulo: "Excel", Icone: FaFileExcel, cor: "excel" },
  csv: { rotulo: "CSV", Icone: FaFileExcel, cor: "excel" },
  ppt: { rotulo: "PowerPoint", Icone: FaFilePowerpoint, cor: "ppt" },
  pptx: { rotulo: "PowerPoint", Icone: FaFilePowerpoint, cor: "ppt" },
  png: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  jpg: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  jpeg: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  webp: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  gif: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  svg: { rotulo: "Imagem", Icone: FaFileImage, cor: "imagem" },
  zip: { rotulo: "ZIP", Icone: FaFileArchive, cor: "zip" },
  rar: { rotulo: "RAR", Icone: FaFileArchive, cor: "zip" },
  "7z": { rotulo: "7Z", Icone: FaFileArchive, cor: "zip" },
  mp4: { rotulo: "Vídeo", Icone: FaFileVideo, cor: "video" },
  mov: { rotulo: "Vídeo", Icone: FaFileVideo, cor: "video" },
};

const OUTRO: TipoArquivo = { rotulo: "Arquivo", Icone: FaFileAlt, cor: "outro" };

/** O nome exibido pode não ter extensão; o nome no armazenamento costuma ter. */
const tipoDoArquivo = (f: FileData): TipoArquivo => {
  for (const nome of [f.originalname, f.blob_name, f.filename]) {
    const ext = (nome || "").split("?")[0].match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase();
    if (ext && TIPOS[ext]) return TIPOS[ext];
  }
  return OUTRO;
};

const dataBR = (iso: string) =>
  iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// "Geral" primeiro; as demais pastas em ordem alfabética.
const ordenarPastas = (nomes: string[]) =>
  [...nomes].sort((a, b) => {
    if (a === "Geral") return -1;
    if (b === "Geral") return 1;
    return a.localeCompare(b, "pt-BR");
  });

// ─── Página ───────────────────────────────────────────────────────────────────

// Biblioteca de arquivos (Central de Documentos e Arquivos). Funciona como um
// explorador: categoria (abas) → pastas (cartões com a quantidade) → arquivos.
// A busca filtra enquanto se digita e procura em todas as categorias.
// Categoria e pasta ficam na URL: o "voltar" do navegador sai da pasta e dá
// para mandar o link de uma pasta para alguém.
const ContentLibrary: React.FC<ContentLibraryProps> = ({
  resource,
  title,
  manageKey,
  emptyImageKey,
  emptyTitle,
  emptyMessage,
}) => {
  const { user, loading, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [company, setCompany] = useState<string>("all");

  const [categories, setCategories] = useState<string[] | null>(null);
  const [groupedFiles, setGroupedFiles] = useState<GroupedFiles>({});
  const [carregando, setCarregando] = useState(true);

  // Busca: o digitado e o aplicado (com atraso, para não buscar a cada tecla).
  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingFile, setEditingFile] = useState<ContentFileData | null>(null);

  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [fileToDelete, setFileToDelete] = useState<FileData | null>(null);

  const canManage = hasPermission(manageKey);

  // Categoria e pasta vêm da URL; categoria inexistente cai na primeira.
  const categoriaPedida = searchParams.get("categoria") || "";
  const pastaPedida = searchParams.get("pasta");
  const category =
    categories && categories.includes(categoriaPedida) ? categoriaPedida : categories?.[0] || "";

  useEffect(() => {
    if (!loading && !user) {
      navigate("/");
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    const t = setTimeout(() => setBusca(buscaInput.trim()), 300);
    return () => clearTimeout(t);
  }, [buscaInput]);

  const fetchCategories = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.get(`/api/${resource}/categories`, {
        params: { company },
      });
      setCategories(res.data);
    } catch (err) {
      setCategories([]);
      toast.error("Erro ao buscar categorias.");
    }
  }, [user, company, resource]);

  // Só a resposta da última busca vale (troca rápida de aba ou digitação).
  const pedidoAtual = useRef(0);

  const fetchFiles = useCallback(async () => {
    const pedido = ++pedidoAtual.current;
    if (!user || (!category && !busca)) {
      setGroupedFiles({});
      setCarregando(false);
      return;
    }
    setCarregando(true);
    try {
      // Com busca, procura em todas as categorias da empresa.
      const params: Record<string, string | number> = busca
        ? { company, search: busca, _t: Date.now() }
        : { company, category, _t: Date.now() };
      const res = await api.get(`/api/${resource}`, {
        params,
        headers: {
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      });
      if (pedido === pedidoAtual.current) setGroupedFiles(res.data);
    } catch (err) {
      if (pedido === pedidoAtual.current) toast.error("Erro ao buscar arquivos.");
    } finally {
      if (pedido === pedidoAtual.current) setCarregando(false);
    }
  }, [user, category, busca, company, resource]);

  useEffect(() => {
    if (user) fetchCategories();
  }, [user, fetchCategories]);

  useEffect(() => {
    if (categories !== null) fetchFiles();
  }, [categories, fetchFiles]);

  // ─── Navegação ──────────────────────────────────────────────────────────────

  const abrirCategoria = (cat: string) => {
    setBuscaInput("");
    setBusca("");
    setSearchParams({ categoria: cat }, { replace: true });
  };

  const abrirPasta = (pasta: string) => setSearchParams({ categoria: category, pasta });

  const sairDaPasta = () => setSearchParams({ categoria: category });

  const trocarEmpresa = (valor: string) => {
    setCompany(valor);
    setSearchParams({}, { replace: true });
  };

  const limparBusca = () => {
    setBuscaInput("");
    setBusca("");
  };

  // ─── Ações ──────────────────────────────────────────────────────────────────

  const handleDownload = async (fileId: number, originalname: string) => {
    const aviso = toast.loading("Preparando o download...");
    try {
      const response = await api.get(`/api/${resource}/download/${fileId}`);
      const { downloadUrl } = response.data;

      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

      if (isMobile) {
        const link = document.createElement("a");
        link.href = downloadUrl;
        link.setAttribute("download", originalname);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        toast.success("Download iniciado!", { id: aviso });
      } else {
        toast.dismiss(aviso);
        window.open(downloadUrl, "_blank");
      }
    } catch (err) {
      toast.error("Erro ao baixar o arquivo. Verifique suas permissões.", { id: aviso });
      console.error(err);
    }
  };

  const handleDeleteClick = (file: FileData) => {
    setFileToDelete(file);
    setIsConfirmModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (fileToDelete === null) return;
    try {
      await api.delete(`/api/${resource}/${fileToDelete.id}`);
      toast.success("Arquivo excluído com sucesso!");
      await fetchCategories();
      await fetchFiles();
    } catch (err) {
      toast.error("Erro ao excluir o arquivo.");
    } finally {
      setIsConfirmModalOpen(false);
      setFileToDelete(null);
    }
  };

  const openModalForEdit = (file: FileData) => {
    setEditingFile(file);
    setIsModalOpen(true);
  };

  const openModalForCreate = () => {
    setEditingFile(null);
    setIsModalOpen(true);
  };

  const handleSuccess = async () => {
    setIsModalOpen(false);
    await fetchCategories();
    await fetchFiles();
  };

  // ─── Dados da tela ──────────────────────────────────────────────────────────

  const folderNames = useMemo(() => ordenarPastas(Object.keys(groupedFiles)), [groupedFiles]);

  const resultadosDaBusca = useMemo(
    () => (busca ? folderNames.flatMap((p) => groupedFiles[p].map((f) => ({ ...f, folder: p }))) : []),
    [busca, folderNames, groupedFiles],
  );

  // Com uma pasta só, os arquivos aparecem direto, sem o passo dos cartões.
  const pastaAberta =
    pastaPedida && groupedFiles[pastaPedida]
      ? pastaPedida
      : folderNames.length === 1
        ? folderNames[0]
        : null;

  if (loading) {
    return <LoadingSpinner />;
  }

  if (!user) {
    return null;
  }

  const semConteudo = categories !== null && categories.length === 0;

  // ─── Pedaços ────────────────────────────────────────────────────────────────

  const linhaDeArquivo = (file: FileData, mostrarCaminho: boolean) => {
    const tipo = tipoDoArquivo(file);
    const { Icone } = tipo;
    return (
      <li key={file.id} className="biblioteca-arquivo">
        <button
          type="button"
          className="biblioteca-arquivo-principal"
          onClick={() => handleDownload(file.id, file.originalname)}
          title={`Baixar ${file.originalname}`}
        >
          <span className={`biblioteca-arquivo-icone biblioteca-arquivo-icone--${tipo.cor}`} aria-hidden="true">
            <Icone />
          </span>
          <span className="biblioteca-arquivo-texto">
            <span className="biblioteca-arquivo-nome">{file.originalname}</span>
            <span className="biblioteca-arquivo-meta">
              {tipo.rotulo}
              {file.uploaded_at && <> · {dataBR(file.uploaded_at)}</>}
              {mostrarCaminho && (
                <>
                  {" · "}
                  {file.category} › {file.folder || "Geral"}
                </>
              )}
            </span>
          </span>
        </button>
        <div className="biblioteca-arquivo-acoes">
          <button
            type="button"
            className="biblioteca-baixar"
            onClick={() => handleDownload(file.id, file.originalname)}
            aria-label={`Baixar ${file.originalname}`}
          >
            <FiDownload aria-hidden="true" />
            <span className="biblioteca-baixar-rotulo">Baixar</span>
          </button>
          {canManage && (
            <>
              <button
                type="button"
                className="biblioteca-icone-acao"
                onClick={() => openModalForEdit(file)}
                aria-label={`Editar ${file.originalname}`}
                title="Editar"
              >
                <FiEdit2 aria-hidden="true" />
              </button>
              <button
                type="button"
                className="biblioteca-icone-acao biblioteca-icone-acao--perigo"
                onClick={() => handleDeleteClick(file)}
                aria-label={`Excluir ${file.originalname}`}
                title="Excluir"
              >
                <FiTrash2 aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </li>
    );
  };

  let conteudo: React.ReactNode;
  if (semConteudo) {
    conteudo = <EmptyState imageKey={emptyImageKey} title={emptyTitle} message={emptyMessage} />;
  } else if (categories === null || carregando) {
    conteudo = <LoadingSpinner variant="inline" label="Carregando arquivos" />;
  } else if (busca) {
    conteudo = (
      <section aria-live="polite">
        <div className="biblioteca-resultado-topo">
          <p>
            {resultadosDaBusca.length === 0
              ? "Nenhum arquivo encontrado para "
              : `${plural(resultadosDaBusca.length, "arquivo encontrado", "arquivos encontrados")} para `}
            <strong>“{busca}”</strong>
          </p>
          <button type="button" className="link-acao" onClick={limparBusca}>
            Limpar busca
          </button>
        </div>
        {resultadosDaBusca.length > 0 ? (
          <ul className="biblioteca-arquivos">{resultadosDaBusca.map((f) => linhaDeArquivo(f, true))}</ul>
        ) : (
          <p className="biblioteca-vazio">
            Tente outra palavra do nome do arquivo ou da pasta. A busca procura em todas as categorias.
          </p>
        )}
      </section>
    );
  } else if (folderNames.length === 0) {
    conteudo = <p className="biblioteca-vazio">Nenhum arquivo nesta categoria ainda.</p>;
  } else if (pastaAberta) {
    const arquivos = groupedFiles[pastaAberta];
    conteudo = (
      <section>
        {folderNames.length > 1 && (
          <nav className="biblioteca-trilha" aria-label="Você está em">
            <button type="button" className="link-acao" onClick={sairDaPasta}>
              {category}
            </button>
            <FiChevronRight aria-hidden="true" />
            <span aria-current="page">{pastaAberta}</span>
          </nav>
        )}
        <div className="biblioteca-pasta-topo">
          <FiFolder aria-hidden="true" />
          <h3>{pastaAberta}</h3>
          <span>{plural(arquivos.length, "arquivo", "arquivos")}</span>
        </div>
        <ul className="biblioteca-arquivos">{arquivos.map((f) => linhaDeArquivo(f, false))}</ul>
      </section>
    );
  } else {
    conteudo = (
      <section>
        <p className="biblioteca-instrucao">
          {plural(folderNames.length, "pasta", "pastas")} em <strong>{category}</strong>. Abra uma para ver os
          arquivos.
        </p>
        <ul className="biblioteca-pastas">
          {folderNames.map((nome) => (
            <li key={nome}>
              <button type="button" className="biblioteca-pasta" onClick={() => abrirPasta(nome)}>
                <span className="biblioteca-pasta-icone" aria-hidden="true">
                  <FiFolder />
                </span>
                <span className="biblioteca-pasta-texto">
                  <span className="biblioteca-pasta-nome">{nome}</span>
                  <span className="biblioteca-pasta-qtd">
                    {plural(groupedFiles[nome].length, "arquivo", "arquivos")}
                  </span>
                </span>
                <FiChevronRight aria-hidden="true" className="biblioteca-pasta-seta" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <div className="p-2">
      <Menu />
      <div className={`content-area document-center biblioteca company-${company}`}>
        <div className="document-header conteudo-cabecalho">
          <div>
            <h2 className="content-title">{title}</h2>
            <p className="conteudo-subtitulo">
              Escolha a categoria e a pasta, ou busque pelo nome do arquivo.
            </p>
          </div>
          {canManage && (
            <button className="form-button form-button--add btn-icon-text" onClick={openModalForCreate}>
              <FiPlus aria-hidden="true" /> Adicionar arquivo
            </button>
          )}
        </div>

        <div className="busca-destaque">
          <FiSearch aria-hidden="true" className="busca-destaque-icone" />
          <input
            type="search"
            className="busca-destaque-campo"
            placeholder="Buscar arquivo ou pasta"
            aria-label="Buscar arquivos"
            value={buscaInput}
            onChange={(e) => setBuscaInput(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && limparBusca()}
          />
          {buscaInput && (
            <button type="button" className="busca-destaque-limpar" onClick={limparBusca} aria-label="Limpar busca">
              <FiX aria-hidden="true" />
            </button>
          )}
        </div>

        <CompanyFilter value={company} onChange={trocarEmpresa} />

        {categories && categories.length > 0 && (
          <div className="tabs biblioteca-categorias" role="tablist" aria-label="Categorias">
            {categories.map((cat) => {
              const ativa = !busca && category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={ativa}
                  className={`tab-item ${ativa ? "active" : ""}`}
                  onClick={() => abrirCategoria(cat)}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        <div className="biblioteca-conteudo">{conteudo}</div>
      </div>

      {isModalOpen && (
        <ContentFileModal
          resource={resource}
          itemToEdit={editingFile}
          onClose={() => setIsModalOpen(false)}
          onSuccess={handleSuccess}
          categories={categories || []}
          folders={folderNames}
          padrao={{
            empresa: company === "all" ? undefined : company,
            categoria: busca ? undefined : category,
            pasta: busca ? undefined : pastaAberta || undefined,
          }}
        />
      )}
      <Footer />
      <ConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Excluir arquivo"
        message={
          fileToDelete
            ? `Excluir "${fileToDelete.originalname}"? Essa ação não pode ser desfeita.`
            : "Tem certeza que deseja excluir este arquivo?"
        }
      />
    </div>
  );
};

export default ContentLibrary;

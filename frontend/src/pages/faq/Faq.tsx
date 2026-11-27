import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useAuth } from "../../context/AuthContext.tsx";
import api from "../../api.ts";
import Menu from "../../components/layout/Menu.tsx";
import Footer from "../../components/layout/Footer.tsx";
import FaqModal, { FaqParaEditar } from "../../components/forms/FaqModal.tsx";
import toast from "react-hot-toast";
import ConfirmationModal from "../../components/ui/ConfirmationModal.tsx";
import { useNavigate, useSearchParams } from "react-router-dom";
import EmptyState from "../../components/ui/EmptyState.tsx";
import CompanyFilter from "../../components/ui/CompanyFilter.tsx";
import LoadingSpinner from "../../components/ui/LoadingSpinner.tsx";
import { AnimatePresence, motion } from "motion/react";
import {
  FiChevronDown,
  FiEdit2,
  FiLink,
  FiPaperclip,
  FiPlus,
  FiSearch,
  FiTrash2,
  FiX,
} from "react-icons/fi";
import { ENTRADA } from "../../utils/animacao.ts";

interface FaqData extends FaqParaEditar {
  document_url?: string | null;
}

// O FAQ tem poucas dezenas de perguntas: vem tudo de uma vez e a busca e as
// categorias filtram na hora, sem paginação.
const LIMITE = 500;

// ─── Texto: busca sem acento, destaque e links ───────────────────────────────

const semAcento = (t: string) =>
  t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Posições do termo no texto, ignorando acento e maiúsculas. */
const ocorrencias = (texto: string, termo: string): Array<[number, number]> => {
  const alvo = semAcento(termo);
  if (!alvo) return [];
  // Normaliza caractere a caractere e guarda, para cada posição do texto
  // normalizado, de onde ela veio no original (acentos e emojis mudam o
  // tamanho das strings).
  let base = "";
  const origem: number[] = [];
  let pos = 0;
  for (const c of Array.from(texto)) {
    const n = semAcento(c);
    for (let k = 0; k < n.length; k++) {
      base += n[k];
      origem.push(pos);
    }
    pos += c.length;
  }
  origem.push(texto.length);
  const achados: Array<[number, number]> = [];
  let i = base.indexOf(alvo);
  while (i !== -1) {
    achados.push([origem[i], origem[i + alvo.length]]);
    i = base.indexOf(alvo, i + alvo.length);
  }
  return achados;
};

const destacar = (texto: string, termo: string): React.ReactNode => {
  const achados = ocorrencias(texto, termo);
  if (achados.length === 0) return texto;
  const partes: React.ReactNode[] = [];
  let ultimo = 0;
  achados.forEach(([a, b], i) => {
    if (a > ultimo) partes.push(texto.slice(ultimo, a));
    partes.push(
      <mark key={i} className="faq-marca">
        {texto.slice(a, b)}
      </mark>,
    );
    ultimo = b;
  });
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
};

const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g;

/** Resposta com links clicáveis e o termo da busca destacado. */
const respostaFormatada = (texto: string, termo: string): React.ReactNode =>
  texto.split(URL_RE).map((parte, i) =>
    i % 2 === 1 ? (
      <a key={i} href={parte} target="_blank" rel="noopener noreferrer">
        {parte}
      </a>
    ) : (
      <React.Fragment key={i}>{destacar(parte, termo)}</React.Fragment>
    ),
  );

/** Trecho da resposta em volta do termo (quando ele não está na pergunta). */
const trecho = (texto: string, termo: string): string | null => {
  const [primeiro] = ocorrencias(texto, termo);
  if (!primeiro) return null;
  const inicio = Math.max(0, primeiro[0] - 50);
  const fim = Math.min(texto.length, primeiro[1] + 70);
  return `${inicio > 0 ? "…" : ""}${texto.slice(inicio, fim).replace(/\s+/g, " ").trim()}${
    fim < texto.length ? "…" : ""
  }`;
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ─── Página ───────────────────────────────────────────────────────────────────

const Faq: React.FC = () => {
  const { user, loading, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const podeGerenciar = hasPermission("faq.manage");

  const [company, setCompany] = useState<string>("all");
  const [faqs, setFaqs] = useState<FaqData[] | null>(null);
  const [categoria, setCategoria] = useState<string | null>(null);
  // Várias perguntas podem ficar abertas ao mesmo tempo.
  const [abertas, setAbertas] = useState<Set<number>>(() => new Set());

  const [buscaInput, setBuscaInput] = useState("");
  const [busca, setBusca] = useState("");

  const [modal, setModal] = useState<{ item: FaqData | null } | null>(null);
  const [paraExcluir, setParaExcluir] = useState<FaqData | null>(null);

  // Link direto para uma pergunta: /content/faq?pergunta=12
  const perguntaDoLink = Number(searchParams.get("pergunta")) || null;
  const jaRolouParaOLink = useRef(false);

  useEffect(() => {
    if (!loading && !user) navigate("/");
  }, [user, loading, navigate]);

  useEffect(() => {
    const t = setTimeout(() => setBusca(buscaInput.trim()), 200);
    return () => clearTimeout(t);
  }, [buscaInput]);

  const carregar = useCallback(async () => {
    try {
      const res = await api.get("/api/faq", {
        params: { company, limit: LIMITE, page: 1, _t: Date.now() },
      });
      setFaqs(res.data.faqs ?? []);
    } catch (err: any) {
      // 404 = empresa não encontrada no banco: lista vazia, sem erro na tela.
      if (err?.response?.status !== 404) toast.error("Erro ao buscar as perguntas.");
      setFaqs([]);
    }
  }, [company]);

  useEffect(() => {
    if (user) carregar();
  }, [user, carregar]);

  // Abre e mostra a pergunta do link, uma vez, quando a lista chega.
  useEffect(() => {
    if (!faqs || !perguntaDoLink || jaRolouParaOLink.current) return;
    if (!faqs.some((f) => f.id === perguntaDoLink)) return;
    jaRolouParaOLink.current = true;
    setAbertas((a) => new Set(a).add(perguntaDoLink));
    setTimeout(() => {
      document.getElementById(`faq-${perguntaDoLink}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }, [faqs, perguntaDoLink]);

  // ─── Dados da tela ──────────────────────────────────────────────────────────

  const categorias = useMemo(
    () =>
      Array.from(new Set((faqs ?? []).map((f) => f.category))).sort((a, b) => a.localeCompare(b, "pt-BR")),
    [faqs],
  );

  const visiveis = useMemo(() => {
    let lista = faqs ?? [];
    if (categoria) lista = lista.filter((f) => f.category === categoria);
    if (busca) {
      const alvo = semAcento(busca);
      lista = lista.filter((f) => semAcento(`${f.question} ${f.answer}`).includes(alvo));
    }
    return lista;
  }, [faqs, categoria, busca]);

  // Com "Todas" e mais de uma categoria, a lista vem separada por categoria.
  const grupos = useMemo(() => {
    if (categoria || categorias.length <= 1) return [{ nome: null as string | null, itens: visiveis }];
    return categorias
      .map((nome) => ({ nome, itens: visiveis.filter((f) => f.category === nome) }))
      .filter((g) => g.itens.length > 0);
  }, [visiveis, categoria, categorias]);

  // ─── Ações ──────────────────────────────────────────────────────────────────

  const alternar = (id: number) =>
    setAbertas((atual) => {
      const nova = new Set(atual);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });

  const trocarEmpresa = (valor: string) => {
    setCompany(valor);
    setCategoria(null);
    setAbertas(new Set());
  };

  const limparBusca = () => {
    setBuscaInput("");
    setBusca("");
  };

  const copiarLink = async (faq: FaqData) => {
    const url = `${window.location.origin}${window.location.pathname}?pergunta=${faq.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link da pergunta copiado.");
    } catch {
      toast.error("Não foi possível copiar. Copie o endereço da barra do navegador.");
      setSearchParams({ pergunta: String(faq.id) }, { replace: true });
    }
  };

  const excluir = async () => {
    if (!paraExcluir) return;
    try {
      await api.delete(`/api/faq/admin/${paraExcluir.id}`);
      toast.success("Pergunta excluída.");
      carregar();
    } catch (err) {
      toast.error("Erro ao excluir a pergunta.");
    } finally {
      setParaExcluir(null);
    }
  };

  if (loading) return <LoadingSpinner />;
  if (!user) return null;

  const baseURL = api.defaults.baseURL;

  // ─── Pedaços ────────────────────────────────────────────────────────────────

  const pergunta = (faq: FaqData) => {
    const aberta = abertas.has(faq.id);
    const idResposta = `faq-resposta-${faq.id}`;
    // Achou só na resposta? Mostra o trecho para explicar o resultado.
    const dica =
      busca && !aberta && ocorrencias(faq.question, busca).length === 0 ? trecho(faq.answer, busca) : null;
    return (
      <li key={faq.id} id={`faq-${faq.id}`} className={`faq-item${aberta ? " faq-item--aberta" : ""}`}>
        <button
          type="button"
          className="faq-question"
          aria-expanded={aberta}
          aria-controls={idResposta}
          onClick={() => alternar(faq.id)}
        >
          <span className="faq-question-texto">
            <span>{destacar(faq.question, busca)}</span>
            {dica && <span className="faq-dica">{destacar(dica, busca)}</span>}
          </span>
          <FiChevronDown aria-hidden="true" className="faq-seta" />
        </button>
        <AnimatePresence initial={false}>
          {aberta && (
            <motion.div
              id={idResposta}
              className="faq-answer"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: ENTRADA }}
            >
              <div className="faq-answer-corpo">
                <p className="faq-answer-texto">{respostaFormatada(faq.answer, busca)}</p>
                {faq.document_url && (
                  <a
                    href={`${baseURL}/api/faq/download/${faq.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="faq-anexo"
                  >
                    <FiPaperclip aria-hidden="true" />
                    {faq.document_originalname || "Abrir anexo"}
                  </a>
                )}
                <div className="faq-rodape">
                  <button type="button" className="faq-acao" onClick={() => copiarLink(faq)}>
                    <FiLink aria-hidden="true" /> Copiar link
                  </button>
                  {podeGerenciar && (
                    <>
                      <button type="button" className="faq-acao" onClick={() => setModal({ item: faq })}>
                        <FiEdit2 aria-hidden="true" /> Editar
                      </button>
                      <button
                        type="button"
                        className="faq-acao faq-acao--perigo"
                        onClick={() => setParaExcluir(faq)}
                      >
                        <FiTrash2 aria-hidden="true" /> Excluir
                      </button>
                    </>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </li>
    );
  };

  let conteudo: React.ReactNode;
  if (faqs === null) {
    conteudo = <LoadingSpinner variant="inline" label="Carregando perguntas" />;
  } else if (faqs.length === 0) {
    conteudo = (
      <EmptyState
        imageKey="faq"
        title="Nenhuma pergunta por aqui ainda"
        message="As perguntas frequentes desta empresa ainda estão sendo preparadas. Volte em breve."
      />
    );
  } else if (visiveis.length === 0) {
    conteudo = (
      <div className="faq-vazio">
        <p>
          Nenhuma pergunta encontrada para <strong>“{busca}”</strong>
          {categoria ? ` em ${categoria}` : ""}.
        </p>
        <button type="button" className="link-acao" onClick={limparBusca}>
          Limpar busca
        </button>
      </div>
    );
  } else {
    conteudo = (
      <>
        <div className="faq-resumo" aria-live="polite">
          <span>
            {busca
              ? `${plural(visiveis.length, "pergunta encontrada", "perguntas encontradas")}`
              : plural(visiveis.length, "pergunta", "perguntas")}
          </span>
          {abertas.size > 0 ? (
            <button type="button" className="link-acao" onClick={() => setAbertas(new Set())}>
              Fechar todas
            </button>
          ) : (
            visiveis.length <= 40 && (
              <button
                type="button"
                className="link-acao"
                onClick={() => setAbertas(new Set(visiveis.map((f) => f.id)))}
              >
                Abrir todas
              </button>
            )
          )}
        </div>
        {grupos.map((g) => (
          <section key={g.nome ?? "todas"} className="faq-grupo">
            {g.nome && (
              <h3 className="faq-grupo-titulo">
                {g.nome} <span>{g.itens.length}</span>
              </h3>
            )}
            <ul className="faq-list">{g.itens.map(pergunta)}</ul>
          </section>
        ))}
      </>
    );
  }

  return (
    <div className="p-2">
      <Menu />
      <div className={`content-area document-center faq-pagina company-${company}`}>
        <div className="document-header conteudo-cabecalho">
          <div>
            <h2 className="content-title">Perguntas frequentes</h2>
            <p className="conteudo-subtitulo">Busque por uma palavra ou toque na pergunta para ver a resposta.</p>
          </div>
          {podeGerenciar && (
            <button className="form-button form-button--add btn-icon-text" onClick={() => setModal({ item: null })}>
              <FiPlus aria-hidden="true" /> Adicionar pergunta
            </button>
          )}
        </div>

        <div className="busca-destaque">
          <FiSearch aria-hidden="true" className="busca-destaque-icone" />
          <input
            type="search"
            className="busca-destaque-campo"
            placeholder="Qual é a sua dúvida?"
            aria-label="Buscar nas perguntas frequentes"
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

        {categorias.length > 1 && (
          <div className="tabs" role="tablist" aria-label="Categorias">
            <button
              type="button"
              role="tab"
              aria-selected={!categoria}
              className={`tab-item ${!categoria ? "active" : ""}`}
              onClick={() => setCategoria(null)}
            >
              Todas
            </button>
            {categorias.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={categoria === cat}
                className={`tab-item ${categoria === cat ? "active" : ""}`}
                onClick={() => setCategoria(cat)}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        <div className="faq-conteudo">{conteudo}</div>
      </div>

      {modal && (
        <FaqModal
          itemToEdit={modal.item}
          categorias={categorias}
          empresaPadrao={company === "all" ? undefined : company}
          onClose={() => setModal(null)}
          onSuccess={() => {
            setModal(null);
            carregar();
          }}
        />
      )}
      <ConfirmationModal
        isOpen={!!paraExcluir}
        onClose={() => setParaExcluir(null)}
        onConfirm={excluir}
        title="Excluir pergunta"
        message={paraExcluir ? `Excluir "${paraExcluir.question}"? Essa ação não pode ser desfeita.` : ""}
      />
      <Footer />
    </div>
  );
};

export default Faq;

import React, { useState } from "react";
import api from "../../api.ts";
import toast from "react-hot-toast";
import Modal from "../ui/Modal.tsx";

// Pergunta do FAQ: incluir ou editar. A empresa define quem vê — V-PARTNER
// aparece para os licenciados, V-TAX para os internos. O anexo é opcional e
// só entra na inclusão (a edição mantém o anexo que já existe).

export interface FaqParaEditar {
  id: number;
  category: string;
  question: string;
  answer: string;
  company_slug?: string | null;
  document_originalname?: string | null;
}

interface FaqModalProps {
  onClose: () => void;
  onSuccess: () => void;
  itemToEdit?: FaqParaEditar | null;
  /** Categorias que já existem, sugeridas no campo. */
  categorias?: string[];
  /** Empresa do filtro da tela (pergunta nova começa nela). */
  empresaPadrao?: string;
}

// Só as empresas ativas.
const EMPRESAS = [
  { slug: "v-tax", nome: "V-TAX" },
  { slug: "v-partner", nome: "V-PARTNER" },
];

const MAX_ANEXO = 10 * 1024 * 1024;

const FaqModal: React.FC<FaqModalProps> = ({
  onClose,
  onSuccess,
  itemToEdit = null,
  categorias = [],
  empresaPadrao,
}) => {
  const empresaInicial =
    itemToEdit?.company_slug ||
    (EMPRESAS.some((e) => e.slug === empresaPadrao) ? empresaPadrao! : "v-tax");

  const [company, setCompany] = useState(empresaInicial);
  const [category, setCategory] = useState(itemToEdit?.category || "");
  const [question, setQuestion] = useState(itemToEdit?.question || "");
  const [answer, setAnswer] = useState(itemToEdit?.answer || "");
  const [anexo, setAnexo] = useState<File | null>(null);
  const [salvando, setSalvando] = useState(false);

  const escolherAnexo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0] || null;
    if (arquivo && arquivo.size > MAX_ANEXO) {
      toast.error("O anexo deve ter no máximo 10 MB.");
      e.target.value = "";
      setAnexo(null);
      return;
    }
    setAnexo(arquivo);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!category.trim() || !question.trim() || !answer.trim()) {
      toast.error("Categoria, pergunta e resposta são obrigatórias.");
      return;
    }
    setSalvando(true);
    try {
      if (itemToEdit) {
        await api.put(`/api/faq/admin/${itemToEdit.id}`, {
          category: category.trim(),
          question: question.trim(),
          answer: answer.trim(),
          company,
        });
        toast.success("Pergunta atualizada!");
      } else {
        const formData = new FormData();
        formData.append("company", company);
        formData.append("category", category.trim());
        formData.append("question", question.trim());
        formData.append("answer", answer.trim());
        if (anexo) formData.append("document", anexo);
        await api.post("/api/faq/admin", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        toast.success("Pergunta adicionada!");
      }
      onSuccess();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Não foi possível salvar a pergunta.");
      setSalvando(false);
    }
  };

  return (
    <Modal onClose={onClose} title={itemToEdit ? "Editar pergunta" : "Nova pergunta"} className="faq-modal">
      <form onSubmit={handleSubmit} className="faq-form">
        <div className="faq-form-linha">
          <div className="faq-form-campo">
            <label htmlFor="faq-empresa">Quem vê</label>
            <select
              id="faq-empresa"
              className="form-select"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            >
              {EMPRESAS.map((emp) => (
                <option key={emp.slug} value={emp.slug}>
                  {emp.nome}
                </option>
              ))}
            </select>
          </div>
          <div className="faq-form-campo">
            <label htmlFor="faq-categoria">Categoria</label>
            <input
              id="faq-categoria"
              type="text"
              list="faq-categorias"
              className="form-input"
              placeholder="Ex.: Comissões"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            />
            <datalist id="faq-categorias">
              {categorias.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="faq-form-campo">
          <label htmlFor="faq-pergunta">Pergunta</label>
          <input
            id="faq-pergunta"
            type="text"
            className="form-input"
            placeholder="Como a pessoa perguntaria"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            required
          />
        </div>

        <div className="faq-form-campo">
          <label htmlFor="faq-resposta">Resposta</label>
          <textarea
            id="faq-resposta"
            className="form-input"
            placeholder="Resposta completa. Quebras de linha e links aparecem como você escrever."
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            rows={7}
            required
          />
        </div>

        {itemToEdit ? (
          itemToEdit.document_originalname && (
            <p className="faq-form-nota">Anexo: {itemToEdit.document_originalname} (continua o mesmo).</p>
          )
        ) : (
          <div className="faq-form-campo">
            <label htmlFor="faq-anexo">Anexo (opcional)</label>
            <input id="faq-anexo" type="file" className="form-input" onChange={escolherAnexo} />
          </div>
        )}

        <div className="modal-actions">
          <button type="button" onClick={onClose} className="form-button-cancel" disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className="form-button" disabled={salvando}>
            {salvando ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
};

export default FaqModal;

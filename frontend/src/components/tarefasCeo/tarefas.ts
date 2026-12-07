// Tipos e textos do quadro Tarefas CEO (API em /api/tarefas-ceo).

export type Prioridade = "baixa" | "media" | "alta" | "urgente";

export interface Pessoa {
  id: number;
  nome: string;
  nickname?: string | null;
  avatar_url?: string | null;
  setor?: string | null;
  cargo?: string | null;
}

export interface Etapa {
  id: number;
  nome: string;
  cor: string;
  posicao: number;
  final: boolean;
  total_cards?: number;
}

export interface CardTarefa {
  id: number;
  etapa_id: number;
  etapa_nome: string;
  etapa_cor: string;
  etapa_final: boolean;
  titulo: string;
  descricao: string | null;
  prioridade: Prioridade;
  /** AAAA-MM-DD */
  prazo: string | null;
  posicao: number;
  criado_por: number | null;
  concluido_em: string | null;
  arquivado_em: string | null;
  sinalizado_em: string | null;
  created_at: string;
  atrasado: boolean;
  dias_para_prazo: number | null;
  responsaveis: Pessoa[];
  checklist_total: number;
  checklist_feitos: number;
  anexos_total: number;
  /** Apelido ou nome de quem delegou. */
  criador_nome?: string | null;
}

export interface ItemChecklist {
  id: number;
  texto: string;
  feito: boolean;
  posicao: number;
  feito_em: string | null;
}

export interface Comentario {
  id: number;
  autor_id: number | null;
  autor_nome: string | null;
  autor_avatar?: string | null;
  texto: string;
  interno: boolean;
  created_at: string;
}

export interface Anexo {
  id: number;
  originalname: string;
  tamanho: number | null;
  enviado_por: number | null;
  enviado_por_nome: string | null;
  created_at: string;
}

export interface Evento {
  id: number;
  tipo: string;
  descricao: string;
  user_nome: string | null;
  created_at: string;
}

export interface DetalheTarefa extends CardTarefa {
  criador: Pessoa | null;
  checklist: ItemChecklist[];
  comentarios: Comentario[];
  anexos: Anexo[];
  eventos: Evento[];
  permissoes: { gestor: boolean; editor: boolean; responsavel: boolean };
}

export const PRIORIDADES: { valor: Prioridade; rotulo: string }[] = [
  { valor: "baixa", rotulo: "Baixa" },
  { valor: "media", rotulo: "Média" },
  { valor: "alta", rotulo: "Alta" },
  { valor: "urgente", rotulo: "Urgente" },
];

export const rotuloPrioridade = (p: Prioridade) => PRIORIDADES.find((x) => x.valor === p)?.rotulo || p;

export const nomeCurto = (p: Pick<Pessoa, "nome" | "nickname">) =>
  p.nickname || (p.nome || "").split(/\s+/).slice(0, 2).join(" ");

export const iniciais = (nome: string) =>
  (nome || "?")
    .split(/\s+/)
    .filter(Boolean)
    .filter((_, i, a) => i === 0 || i === a.length - 1)
    .map((x) => x[0]!.toUpperCase())
    .join("");

/** "2026-12-20" → "20/12/2026" (sem passar por fuso). */
export const dataBR = (iso: string | null | undefined) => {
  if (!iso) return "";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
};

/** "20/12" curto para os cards. */
export const dataCurta = (iso: string | null | undefined) => (iso ? dataBR(iso).slice(0, 5) : "");

export const quando = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** Situação do prazo para a cor do selo. */
export const situacaoPrazo = (c: Pick<CardTarefa, "prazo" | "atrasado" | "dias_para_prazo" | "concluido_em">) => {
  if (!c.prazo) return null;
  if (c.concluido_em) return "ok";
  if (c.atrasado) return "vencido";
  if (c.dias_para_prazo !== null && c.dias_para_prazo <= 2) return "proximo";
  return "ok";
};

export const textoPrazo = (c: Pick<CardTarefa, "prazo" | "atrasado" | "dias_para_prazo" | "concluido_em">) => {
  if (!c.prazo) return "";
  if (!c.concluido_em && c.dias_para_prazo === 0) return "Vence hoje";
  if (!c.concluido_em && c.dias_para_prazo === 1) return "Vence amanhã";
  if (c.atrasado) return `Venceu ${dataCurta(c.prazo)}`;
  return dataCurta(c.prazo);
};

export const tamanhoLegivel = (bytes: number | null) => {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
};

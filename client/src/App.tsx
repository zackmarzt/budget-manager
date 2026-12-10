import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowDownCircle,
ArrowUpCircle,
Calculator,
ChevronLeft,
ChevronRight,
Pencil,
PiggyBank,
Plus,
Sparkles,
Target,
Trash2,
Wallet,
X,
} from "lucide-react";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

setFailureNoticeText((_error, message) => `Não deu certo: ${message}`);

const FIELDS = actionFields<typeof Actions>();

type Month = ApiResponse<typeof api, "getMonth">;
type Tx = Month["transactions"][number];
type Kind = "income" | "expense";

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const fmt = (cents: number) => brl.format(cents / 100);

function currentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function shiftMonth(ym: string, delta: number): string {
  const [y = 1970, m = 1] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(ym: string): string {
  const [y = 1970, m = 1] = ym.split("-").map(Number);
  const label = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(new Date(y, m - 1, 1));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function dayLabel(date: string): string {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "short",
  }).format(new Date(y, m - 1, d));
}

function todayInMonth(ym: string): string {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return today.startsWith(ym) ? today : `${ym}-01`;
}

/** "250,90" / "250.90" / "250" -> cents, or null when not a valid amount. */
function parseReaisToCents(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, "").replace(/\./g, "").replace(",", ".");
  if (!cleaned) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100);
}

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

const inputCls =
  "w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";
const labelCls = "block text-sm font-medium text-[var(--dim)] mb-1";

type Tab = "resumo" | "impostos" | "investimentos" | "planejamento";

export function App() {
  const queryClient = useQueryClient();
  const [ym, setYm] = useState(currentYearMonth);
  const [tab, setTab] = useState<Tab>("resumo");
  const month = useQuery({
    queryKey: ["month", ym],
    queryFn: () => api.getMonth({ yearMonth: ym }),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["month", ym] });
  const data = month.data;

  const tabs: { id: Tab; label: string; icon: typeof Wallet }[] = [
    { id: "resumo", label: "Resumo", icon: Wallet },
    { id: "impostos", label: "Impostos", icon: Calculator },
    { id: "investimentos", label: "Investir", icon: PiggyBank },
    { id: "planejamento", label: "Planejar", icon: Target },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-2xl px-4 pb-10 text-[var(--text)]">
        {/* Month navigation */}
        <div className="flex items-center justify-between pt-5 pb-2">
          <button
            type="button"
            aria-label="Mês anterior"
            onClick={() => setYm((v) => shiftMonth(v, -1))}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="text-xl font-semibold">{monthLabel(ym)}</h1>
          <button
            type="button"
            aria-label="Próximo mês"
            onClick={() => setYm((v) => shiftMonth(v, 1))}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]"
          >
            <ChevronRight size={20} />
          </button>
        </div>

        {/* Area tabs */}
        <div
          className="grid grid-cols-4 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
          role="tablist"
          aria-label="Áreas do app"
        >
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`flex flex-col items-center gap-0.5 rounded-full py-2 text-xs font-semibold ${active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--dim)]"}`}
              >
                <Icon size={17} />
                {t.label}
              </button>
            );
          })}
        </div>

        {tab === "resumo" && (
          <>
            {month.isPending && (
              <p className="py-10 text-center text-[var(--dim)]">Carregando…</p>
            )}
            {month.error && (
              <p className="py-10 text-center text-[var(--expense)]">
                Não foi possível carregar este mês. Tente de novo.
              </p>
            )}
            {data && (
              <>
                <Hero data={data} />
                <MikuPanel ym={ym} data={data} onDone={invalidate} />
                <CategorySection data={data} />
                <TransactionForm
                  key={ym}
                  ym={ym}
                  categories={suggestedCategories(data)}
                  onDone={invalidate}
                />
                <TransactionList
                  transactions={data.transactions}
                  categories={suggestedCategories(data)}
                  onDone={invalidate}
                />
                <BudgetEditor key={ym} ym={ym} data={data} onDone={invalidate} />
              </>
            )}
          </>
        )}

        {tab === "impostos" && <TaxSection />}

        {tab === "investimentos" && <InvestmentsSection />}

        {tab === "planejamento" &&
          (month.isPending ? (
            <p className="py-10 text-center text-[var(--dim)]">Carregando…</p>
          ) : month.error || !data ? (
            <p className="py-10 text-center text-[var(--expense)]">
              Não foi possível carregar o mês base. Tente de novo.
            </p>
          ) : (
            <PlanningSection key={ym} ym={ym} data={data} />
          ))}
      </main>
    </div>
  );
}

function suggestedCategories(data: Month): string[] {
  const names = new Set<string>([
    "Alimentação",
    "Transporte",
    "Farmácia",
    "Outros",
  ]);
  for (const c of data.byCategory) names.add(c.category);
  for (const c of data.budget?.categories ?? []) names.add(c.category);
  return [...names];
}

function Hero({ data }: { data: Month }) {
  const { totals, budget } = data;
  const remaining = budget ? budget.totalCents - totals.expenseCents : null;
  const pct =
    budget && budget.totalCents > 0
      ? Math.min(100, Math.round((totals.expenseCents / budget.totalCents) * 100))
      : null;
  return (
    <section aria-label="Resumo do mês" className="py-4">
      <p className="text-sm text-[var(--dim)]">
        {budget ? "Sobra do orçamento" : "Saldo do mês"}
      </p>
      <p
        className={`font-mono text-5xl font-semibold tracking-tight ${
          remaining !== null && remaining < 0 ? "text-[var(--expense)]" : ""
        }`}
      >
        {fmt(remaining ?? totals.balanceCents)}
      </p>
      {budget && pct !== null ? (
        <>
          <div
            className="mt-4 h-3 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Porcentagem do orçamento já gasta"
          >
            <div
              className={`h-full rounded-full ${pct >= 100 ? "bg-[var(--expense)]" : "bg-[var(--accent)]"}`}
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-2 text-sm text-[var(--dim)]">
            {fmt(totals.expenseCents)} gastos de um orçamento de{" "}
            {fmt(budget.totalCents)} · {pct}%
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-[var(--dim)]">
          Nenhum orçamento definido para este mês — defina um no fim da página
          pra acompanhar quanto ainda pode gastar.
        </p>
      )}
      <div className="mt-5 grid grid-cols-3 gap-3">
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
          <p className="flex items-center gap-1 text-xs text-[var(--dim)]">
            <ArrowUpCircle size={14} className="text-[var(--income)]" /> Entradas
          </p>
          <p className="mt-1 font-mono text-lg font-medium text-[var(--income)]">
            {fmt(totals.incomeCents)}
          </p>
        </div>
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
          <p className="flex items-center gap-1 text-xs text-[var(--dim)]">
            <ArrowDownCircle size={14} className="text-[var(--expense)]" /> Saídas
          </p>
          <p className="mt-1 font-mono text-lg font-medium text-[var(--expense)]">
            {fmt(totals.expenseCents)}
          </p>
        </div>
        <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
          <p className="text-xs text-[var(--dim)]">Saldo</p>
          <p
            className={`mt-1 font-mono text-lg font-medium ${totals.balanceCents < 0 ? "text-[var(--expense)]" : ""}`}
          >
            {fmt(totals.balanceCents)}
          </p>
        </div>
      </div>
    </section>
  );
}

function MikuPanel({
  ym,
  data,
  onDone,
}: {
  ym: string;
  data: Month;
  onDone: () => void;
}) {
  const [error, setError] = useState("");
  const ask = useMutation({
    mutationFn: () => api.askMiku({ yearMonth: ym }),
    onSuccess: () => setError(""),
    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : "A Miku não conseguiu analisar agora. Tente de novo.",
      ),
    onSettled: onDone,
  });
  const insight = data.insight;
  return (
    <section
      aria-label="Análise da Miku"
      className="mt-2 rounded-[var(--radius)] bg-[var(--surface)] p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Sparkles size={18} className="text-[var(--accent)]" />
          Análise da Miku
        </h2>
        <button
          type="button"
          onClick={() => ask.mutate()}
          disabled={ask.isPending}
          className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {ask.isPending
            ? "Analisando…"
            : insight
              ? "Analisar de novo"
              : "Pedir análise"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
          {error}
        </p>
      )}
      {insight ? (
        <div className="mt-3">
          <p className="font-medium">{insight.headline}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--dim)]">
            {insight.observations.map((o, i) => (
              <li key={i}>{o}</li>
            ))}
          </ul>
          <p className="mt-3 text-sm">
            <span className="font-semibold text-[var(--accent)]">Dica: </span>
            {insight.tip}
          </p>
        </div>
      ) : (
        !error && (
          <p className="mt-3 text-sm text-[var(--dim)]">
            Toque em “Pedir análise” e eu olho os números deste mês e te conto
            como ele está indo — o que merece atenção e o que está sob
            controle.
          </p>
        )
      )}
    </section>
  );
}

function CategorySection({ data }: { data: Month }) {
  if (data.byCategory.length === 0) return null;
  return (
    <section aria-label="Gastos por categoria" className="mt-6">
      <h2 className="text-base font-semibold">Por categoria</h2>
      <ul className="mt-3 space-y-3">
        {data.byCategory.map((c) => {
          const over = c.limitCents !== null && c.spentCents > c.limitCents;
          const pct =
            c.limitCents && c.limitCents > 0
              ? Math.min(100, (c.spentCents / c.limitCents) * 100)
              : null;
          return (
            <li
              key={c.category}
              className="rounded-[var(--radius)] bg-[var(--surface)] p-3"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{c.category}</span>
                <span
                  className={`font-mono text-sm ${over ? "font-semibold text-[var(--expense)]" : ""}`}
                >
                  {fmt(c.spentCents)}
                  {c.limitCents !== null && (
                    <span className="text-[var(--dim)]">
                      {" "}
                      / {fmt(c.limitCents)}
                    </span>
                  )}
                </span>
              </div>
              {pct !== null && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <div
                    className={`h-full rounded-full ${over ? "bg-[var(--expense)]" : "bg-[var(--accent)]"}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
              {over && (
                <p className="mt-1 text-xs text-[var(--expense)]">
                  Passou {fmt(c.spentCents - (c.limitCents ?? 0))} do limite
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function TransactionForm({
  ym,
  categories,
  onDone,
}: {
  ym: string;
  categories: string[];
  onDone: () => void;
}) {
  const [kind, setKind] = useState<Kind>("expense");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState(() => todayInMonth(ym));
  const [error, setError] = useState("");

  // Keep the default date inside the month being viewed: after navigating
  // months, a stale date from another month would file the entry wrong.
  useEffect(() => {
    setDate((prev) => (prev.startsWith(ym) ? prev : todayInMonth(ym)));
  }, [ym]);

  const add = useMutation({
    mutationFn: (input: {
      kind: Kind;
      amountCents: number;
      description: string;
      category: string;
      date: string;
    }) => api.addTransaction(input),
    onSuccess: () => {
      setDescription("");
      setAmount("");
      setError("");
    },
    onError: () => setError("Não foi possível salvar. Tente de novo."),
    onSettled: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cents = parseReaisToCents(amount);
    if (!description.trim()) {
      setError("Descreva o lançamento (ex.: mercado, salário).");
      return;
    }
    if (cents === null) {
      setError("Informe um valor válido, maior que zero.");
      return;
    }
    if (!category.trim()) {
      setError("Escolha ou escreva uma categoria.");
      return;
    }
    if (!date) {
      setError("Escolha a data do lançamento.");
      return;
    }
    add.mutate({
      kind,
      amountCents: cents,
      description: description.trim(),
      category: category.trim(),
      date,
    });
  };

  return (
    <section aria-label="Novo lançamento" className="mt-6">
      <h2 className="text-base font-semibold">Novo lançamento</h2>
      <form
        onSubmit={submit}
        className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4"
      >
        <div
          className="grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
          role="group"
          aria-label="Tipo do lançamento"
        >
          <button
            type="button"
            aria-pressed={kind === "expense"}
            onClick={() => setKind("expense")}
            className={`rounded-full py-2 text-sm font-semibold ${kind === "expense" ? "bg-[var(--expense)] text-white" : "text-[var(--dim)]"}`}
          >
            Saída
          </button>
          <button
            type="button"
            aria-pressed={kind === "income"}
            onClick={() => setKind("income")}
            className={`rounded-full py-2 text-sm font-semibold ${kind === "income" ? "bg-[var(--income)] text-white" : "text-[var(--dim)]"}`}
          >
            Entrada
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor="tx-desc" className={labelCls}>
              Descrição
            </label>
            <input
              {...FIELDS.addTransaction.description}
              id="tx-desc"
              className={inputCls}
              placeholder="Ex.: mercado da semana"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="tx-amount" className={labelCls}>
              Valor (R$)
            </label>
            <input
              id="tx-amount"
              className={`${inputCls} font-mono`}
              inputMode="decimal"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="tx-date" className={labelCls}>
              Data
            </label>
            <input
              id="tx-date"
              type="date"
              className={inputCls}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="tx-category" className={labelCls}>
              Categoria
            </label>
            <input
              {...FIELDS.addTransaction.category}
              id="tx-category"
              className={inputCls}
              list="category-suggestions"
              placeholder="Ex.: Alimentação"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
            <datalist id="category-suggestions">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={add.isPending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          <Plus size={18} />
          {add.isPending ? "Salvando…" : "Adicionar lançamento"}
        </button>
      </form>
    </section>
  );
}

function TransactionList({
  transactions,
  categories,
  onDone,
}: {
  transactions: Tx[];
  categories: string[];
  onDone: () => void;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const del = useMutation({
    mutationFn: (id: number) => api.deleteTransaction({ id }),
    onError: () => setDeleteError("Não foi possível excluir. Tente de novo."),
    onSettled: onDone,
  });

  return (
    <section aria-label="Lançamentos do mês" className="mt-6">
      <h2 className="text-base font-semibold">Lançamentos</h2>
      {deleteError && (
        <p role="alert" className="mt-2 text-sm text-[var(--expense)]">
          {deleteError}
        </p>
      )}
      {transactions.length === 0 ? (
        <p className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
          Nenhum lançamento neste mês ainda. Adicione a primeira entrada ou
          saída no formulário acima.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {transactions.map((tx) =>
            editingId === tx.id ? (
              <li key={tx.id}>
                <EditTransactionForm
                  tx={tx}
                  categories={categories}
                  onClose={() => setEditingId(null)}
                  onDone={onDone}
                />
              </li>
            ) : (
              <li
                key={tx.id}
                className="flex items-center gap-3 rounded-[var(--radius)] bg-[var(--surface)] p-3"
              >
                {tx.kind === "income" ? (
                  <ArrowUpCircle
                    size={22}
                    className="shrink-0 text-[var(--income)]"
                    aria-label="Entrada"
                  />
                ) : (
                  <ArrowDownCircle
                    size={22}
                    className="shrink-0 text-[var(--expense)]"
                    aria-label="Saída"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{tx.description}</p>
                  <p className="text-xs text-[var(--dim)]">
                    {tx.category} · {dayLabel(tx.date)}
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-medium ${tx.kind === "income" ? "text-[var(--income)]" : "text-[var(--expense)]"}`}
                >
                  {tx.kind === "income" ? "+" : "−"} {fmt(tx.amountCents)}
                </span>
                <button
                  type="button"
                  aria-label={`Editar ${tx.description}`}
                  onClick={() => setEditingId(tx.id)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
                >
                  <Pencil size={17} />
                </button>
                <button
                  type="button"
                  aria-label={`Excluir ${tx.description}`}
                  onClick={() => del.mutate(tx.id)}
                  disabled={del.isPending}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-50"
                >
                  <Trash2 size={17} />
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function EditTransactionForm({
  tx,
  categories,
  onClose,
  onDone,
}: {
  tx: Tx;
  categories: string[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [kind, setKind] = useState<Kind>(tx.kind);
  const [description, setDescription] = useState(tx.description);
  const [amount, setAmount] = useState(centsToInput(tx.amountCents));
  const [category, setCategory] = useState(tx.category);
  const [date, setDate] = useState(tx.date);
  const [error, setError] = useState("");

  const update = useMutation({
    mutationFn: (input: {
      id: number;
      kind: Kind;
      amountCents: number;
      description: string;
      category: string;
      date: string;
    }) => api.updateTransaction(input),
    onSuccess: onClose,
    onError: () => setError("Não foi possível salvar. Tente de novo."),
    onSettled: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cents = parseReaisToCents(amount);
    if (!description.trim()) {
      setError("Descreva o lançamento.");
      return;
    }
    if (cents === null) {
      setError("Informe um valor válido, maior que zero.");
      return;
    }
    if (!category.trim()) {
      setError("Escolha ou escreva uma categoria.");
      return;
    }
    if (!date) {
      setError("Escolha a data do lançamento.");
      return;
    }
    update.mutate({
      id: tx.id,
      kind,
      amountCents: cents,
      description: description.trim(),
      category: category.trim(),
      date,
    });
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-[var(--radius)] bg-[var(--surface)] p-4"
      aria-label={`Editar ${tx.description}`}
    >
      <div
        className="grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-alt)] p-1"
        role="group"
        aria-label="Tipo do lançamento"
      >
        <button
          type="button"
          aria-pressed={kind === "expense"}
          onClick={() => setKind("expense")}
          className={`rounded-full py-2 text-sm font-semibold ${kind === "expense" ? "bg-[var(--expense)] text-white" : "text-[var(--dim)]"}`}
        >
          Saída
        </button>
        <button
          type="button"
          aria-pressed={kind === "income"}
          onClick={() => setKind("income")}
          className={`rounded-full py-2 text-sm font-semibold ${kind === "income" ? "bg-[var(--income)] text-white" : "text-[var(--dim)]"}`}
        >
          Entrada
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor={`edit-desc-${tx.id}`} className={labelCls}>
            Descrição
          </label>
          <input
            {...FIELDS.updateTransaction.description}
            id={`edit-desc-${tx.id}`}
            className={inputCls}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`edit-amount-${tx.id}`} className={labelCls}>
            Valor (R$)
          </label>
          <input
            id={`edit-amount-${tx.id}`}
            className={`${inputCls} font-mono`}
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`edit-date-${tx.id}`} className={labelCls}>
            Data
          </label>
          <input
            id={`edit-date-${tx.id}`}
            type="date"
            className={inputCls}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
        <div className="col-span-2">
          <label htmlFor={`edit-cat-${tx.id}`} className={labelCls}>
            Categoria
          </label>
          <input
            {...FIELDS.updateTransaction.category}
            id={`edit-cat-${tx.id}`}
            className={inputCls}
            list="category-suggestions"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={update.isPending}
          className="flex-1 rounded-full bg-[var(--accent)] py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {update.isPending ? "Salvando…" : "Salvar alterações"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 rounded-full border border-[var(--border)] px-4 py-2.5 font-medium"
        >
          <X size={16} /> Cancelar
        </button>
      </div>
    </form>
  );
}

type BudgetRow = { category: string; limit: string };

function BudgetEditor({
  ym,
  data,
  onDone,
}: {
  ym: string;
  data: Month;
  onDone: () => void;
}) {
  const [total, setTotal] = useState(() =>
    data.budget ? centsToInput(data.budget.totalCents) : "",
  );
  const [rows, setRows] = useState<BudgetRow[]>(() =>
    (data.budget?.categories ?? []).map((c) => ({
      category: c.category,
      limit: centsToInput(c.limitCents),
    })),
  );
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const save = useMutation({
    mutationFn: (input: {
      totalCents: number;
      categories: { category: string; limitCents: number }[];
    }) =>
      api.setBudget({
        yearMonth: ym,
        totalCents: input.totalCents,
        categories: input.categories,
      }),
    onSuccess: () => {
      setError("");
      setSaved(true);
    },
    onError: () => setError("Não foi possível salvar o orçamento."),
    onSettled: onDone,
  });

  const categoriesTotal = useMemo(
    () =>
      rows.reduce((sum, r) => sum + (parseReaisToCents(r.limit) ?? 0), 0),
    [rows],
  );

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    const totalCents = total.trim() === "" ? 0 : parseReaisToCents(total);
    if (totalCents === null) {
      setError("Informe um valor válido para o orçamento total.");
      return;
    }
    const categories: { category: string; limitCents: number }[] = [];
    for (const row of rows) {
      if (!row.category.trim() && !row.limit.trim()) continue;
      if (!row.category.trim()) {
        setError("Dê um nome a cada categoria com limite.");
        return;
      }
      const limitCents = parseReaisToCents(row.limit);
      if (limitCents === null) {
        setError(`Limite inválido para “${row.category.trim()}”.`);
        return;
      }
      categories.push({ category: row.category.trim(), limitCents });
    }
    save.mutate({ totalCents, categories });
  };

  return (
    <section aria-label="Orçamento do mês" className="mt-8">
      <h2 className="text-base font-semibold">Orçamento de {monthLabel(ym)}</h2>
      <form
        onSubmit={submit}
        className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4"
      >
        <label htmlFor="budget-total" className={labelCls}>
          Limite total de gastos do mês (R$)
        </label>
        <input
          id="budget-total"
          className={`${inputCls} font-mono`}
          inputMode="decimal"
          placeholder="0,00"
          value={total}
          onChange={(e) => setTotal(e.target.value)}
        />
        <p className="mt-4 text-sm font-medium text-[var(--dim)]">
          Limites por categoria
        </p>
        <ul className="mt-2 space-y-2">
          {rows.map((row, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                aria-label={`Nome da categoria ${i + 1}`}
                className={inputCls}
                placeholder="Categoria"
                value={row.category}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, j) =>
                      j === i ? { ...r, category: e.target.value } : r,
                    ),
                  )
                }
              />
              <input
                aria-label={`Limite da categoria ${row.category || i + 1}`}
                className={`${inputCls} font-mono`}
                inputMode="decimal"
                placeholder="0,00"
                value={row.limit}
                onChange={(e) =>
                  setRows((prev) =>
                    prev.map((r, j) =>
                      j === i ? { ...r, limit: e.target.value } : r,
                    ),
                  )
                }
              />
              <button
                type="button"
                aria-label={`Remover categoria ${row.category || i + 1}`}
                onClick={() =>
                  setRows((prev) => prev.filter((_, j) => j !== i))
                }
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
              >
                <Trash2 size={17} />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, { category: "", limit: "" }])}
          className="mt-3 flex items-center gap-1 text-sm font-medium text-[var(--accent)]"
        >
          <Plus size={16} /> Adicionar categoria
        </button>
        {rows.length > 0 && (
          <p className="mt-2 text-xs text-[var(--dim)]">
            Soma dos limites por categoria: {fmt(categoriesTotal)}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
            {error}
          </p>
        )}
        {saved && !error && (
          <p role="status" className="mt-3 text-sm text-[var(--income)]">
            Orçamento salvo.
          </p>
        )}
        <button
          type="submit"
          disabled={save.isPending}
          className="mt-4 w-full rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {save.isPending ? "Salvando…" : "Salvar orçamento"}
        </button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Impostos — educational estimators using the official Brazilian tables
// (INSS 2025 progressive brackets; IRPF monthly table in force since
// May/2025, plus the monthly simplified discount). Pure client-side math
// over the user's own inputs; nothing is stored.
// ---------------------------------------------------------------------------

const INSS_BRACKETS: { limitCents: number; rate: number }[] = [
  { limitCents: 151_800, rate: 0.075 },
  { limitCents: 279_388, rate: 0.09 },
  { limitCents: 419_083, rate: 0.12 },
  { limitCents: 815_741, rate: 0.14 },
];

function calcInss(grossCents: number): {
  totalCents: number;
  rows: { label: string; rate: number; baseCents: number; valueCents: number }[];
} {
  const rows: {
    label: string;
    rate: number;
    baseCents: number;
    valueCents: number;
  }[] = [];
  let prevLimit = 0;
  let totalCents = 0;
  INSS_BRACKETS.forEach((b, i) => {
    const baseCents = Math.max(
      0,
      Math.min(grossCents, b.limitCents) - prevLimit,
    );
    if (baseCents > 0) {
      const valueCents = Math.round(baseCents * b.rate);
      totalCents += valueCents;
      rows.push({
        label: `Faixa ${i + 1}`,
        rate: b.rate,
        baseCents,
        valueCents,
      });
    }
    prevLimit = b.limitCents;
  });
  return { totalCents, rows };
}

const IRRF_BRACKETS: { limitCents: number; rate: number; deductionCents: number }[] = [
  { limitCents: 242_880, rate: 0, deductionCents: 0 },
  { limitCents: 282_665, rate: 0.075, deductionCents: 18_216 },
  { limitCents: 375_105, rate: 0.15, deductionCents: 39_416 },
  { limitCents: 466_468, rate: 0.225, deductionCents: 67_549 },
  { limitCents: Number.POSITIVE_INFINITY, rate: 0.275, deductionCents: 90_873 },
];
const DEPENDENT_DEDUCTION_CENTS = 18_959; // R$ 189,59 por dependente
const SIMPLIFIED_DISCOUNT_CENTS = 60_720; // desconto simplificado mensal

function calcIrrf(baseCents: number): { taxCents: number; rate: number } {
  if (baseCents <= 0) return { taxCents: 0, rate: 0 };
  const bracket =
    IRRF_BRACKETS.find((b) => baseCents <= b.limitCents) ??
    IRRF_BRACKETS[IRRF_BRACKETS.length - 1];
  if (!bracket) return { taxCents: 0, rate: 0 };
  return {
    taxCents: Math.max(
      0,
      Math.round(baseCents * bracket.rate) - bracket.deductionCents,
    ),
    rate: bracket.rate,
  };
}

const pctLabel = (rate: number) =>
  `${(rate * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

function TaxSection() {
  const [gross, setGross] = useState("");
  const [dependents, setDependents] = useState("0");
  const [otherDiscounts, setOtherDiscounts] = useState("");
  const [gain, setGain] = useState("");
  const [days, setDays] = useState("365");

  const grossCents = parseReaisToCents(gross) ?? 0;
  const depCount = Math.max(
    0,
    Math.min(20, Math.floor(Number(dependents) || 0)),
  );
  const otherCents = parseReaisToCents(otherDiscounts) ?? 0;
  const inss = calcInss(grossCents);
  const legalBase =
    grossCents - inss.totalCents - depCount * DEPENDENT_DEDUCTION_CENTS;
  const legal = calcIrrf(legalBase);
  const simplifiedBase = grossCents - SIMPLIFIED_DISCOUNT_CENTS;
  const simplified = calcIrrf(simplifiedBase);
  const useSimplified = simplified.taxCents < legal.taxCents;
  const irrf = useSimplified ? simplified : legal;
  const irrfBase = useSimplified ? simplifiedBase : legalBase;
  const netCents = grossCents - inss.totalCents - irrf.taxCents - otherCents;
  const effectiveRate =
    grossCents > 0
      ? (inss.totalCents + irrf.taxCents) / grossCents
      : 0;

  const gainCents = parseReaisToCents(gain) ?? 0;
  const dayCount = Math.max(0, Math.floor(Number(days) || 0));
  const gainRate =
    dayCount <= 180 ? 0.225 : dayCount <= 360 ? 0.2 : dayCount <= 720 ? 0.175 : 0.15;
  const gainTaxCents = Math.round(gainCents * gainRate);

  return (
    <div className="pb-2">
      <section aria-label="Imposto sobre salário" className="mt-6">
        <h2 className="text-base font-semibold">Salário (CLT): INSS e IRPF</h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          Estimativa educacional com as tabelas oficiais: INSS 2025 (alíquotas
          progressivas por faixa) e IRPF mensal vigente desde maio/2025. O
          resultado é uma aproximação — o contracheque real pode variar com
          outros descontos e benefícios.
        </p>
        <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label htmlFor="tax-gross" className={labelCls}>
                Salário bruto mensal (R$)
              </label>
              <input
                id="tax-gross"
                className={`${inputCls} font-mono`}
                inputMode="decimal"
                placeholder="0,00"
                value={gross}
                onChange={(e) => setGross(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="tax-dep" className={labelCls}>
                Dependentes
              </label>
              <input
                id="tax-dep"
                type="number"
                min={0}
                max={20}
                className={inputCls}
                value={dependents}
                onChange={(e) => setDependents(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="tax-other" className={labelCls}>
                Outros descontos (R$)
              </label>
              <input
                id="tax-other"
                className={`${inputCls} font-mono`}
                inputMode="decimal"
                placeholder="0,00"
                value={otherDiscounts}
                onChange={(e) => setOtherDiscounts(e.target.value)}
              />
            </div>
          </div>

          {grossCents > 0 ? (
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--dim)]">Salário bruto</span>
                <span className="font-mono">{fmt(grossCents)}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--dim)]">
                  INSS (progressivo, teto {fmt(815_741)})
                </span>
                <span className="font-mono text-[var(--expense)]">
                  − {fmt(inss.totalCents)}
                </span>
              </div>
              <ul className="space-y-0.5 pl-3 text-xs text-[var(--dim)]">
                {inss.rows.map((r) => (
                  <li key={r.label} className="flex justify-between gap-2">
                    <span>
                      {r.label}: {pctLabel(r.rate)} sobre {fmt(r.baseCents)}
                    </span>
                    <span className="font-mono">{fmt(r.valueCents)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--dim)]">
                  IRPF (base {fmt(Math.max(0, irrfBase))}
                  {useSimplified
                    ? ", pelo desconto simplificado"
                    : ", pelas deduções legais"}
                  )
                </span>
                <span className="font-mono text-[var(--expense)]">
                  − {fmt(irrf.taxCents)}
                </span>
              </div>
              {otherCents > 0 && (
                <div className="flex items-baseline justify-between">
                  <span className="text-[var(--dim)]">Outros descontos</span>
                  <span className="font-mono text-[var(--expense)]">
                    − {fmt(otherCents)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-2">
                <span className="font-semibold">Salário líquido estimado</span>
                <span className="font-mono text-lg font-semibold text-[var(--income)]">
                  {fmt(netCents)}
                </span>
              </div>
              <p className="text-xs text-[var(--dim)]">
                INSS + IRPF somam {fmt(inss.totalCents + irrf.taxCents)} —{" "}
                {pctLabel(effectiveRate)} do bruto.
              </p>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[var(--dim)]">
              Informe o salário bruto pra ver a estimativa de INSS, IRPF e
              líquido.
            </p>
          )}
          <p className="mt-4 text-xs leading-relaxed text-[var(--dim)]">
            Como funciona, em resumo: o INSS é cobrado por faixas — cada pedaço
            do salário paga a alíquota da sua faixa, até o teto. O IRPF incide
            sobre o que sobra depois do INSS e de R$ 189,59 por dependente; a
            Receita compara esse cálculo com o desconto simplificado mensal
            (R$ 607,20) e vale o que der menos imposto — a calculadora já faz
            essa comparação. A partir de 2026, a Lei nº 15.270/2025 amplia a
            isenção para rendas mensais de até R$ 5.000, com redução gradual
            até R$ 7.350 — confira a tabela atualizada da Receita Federal pro
            seu caso concreto.
          </p>
        </div>
      </section>

      <section aria-label="Imposto sobre rendimento de investimento" className="mt-8">
        <h2 className="text-base font-semibold">
          IR sobre rendimento de renda fixa
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          CDB, Tesouro Direto e fundos de renda fixa usam a tabela regressiva:
          quanto mais tempo o dinheiro fica aplicado, menor a alíquota sobre o
          rendimento (não sobre o valor total).
        </p>
        <div className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="tax-gain" className={labelCls}>
                Rendimento (R$)
              </label>
              <input
                id="tax-gain"
                className={`${inputCls} font-mono`}
                inputMode="decimal"
                placeholder="0,00"
                value={gain}
                onChange={(e) => setGain(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="tax-days" className={labelCls}>
                Tempo aplicado (dias)
              </label>
              <input
                id="tax-days"
                type="number"
                min={0}
                max={36500}
                className={inputCls}
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
            </div>
          </div>
          {gainCents > 0 ? (
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--dim)]">
                  Alíquota ({dayCount} dias)
                </span>
                <span className="font-mono">{pctLabel(gainRate)}</span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-[var(--dim)]">IR estimado</span>
                <span className="font-mono text-[var(--expense)]">
                  − {fmt(gainTaxCents)}
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-[var(--border)] pt-2">
                <span className="font-semibold">Rendimento líquido</span>
                <span className="font-mono text-lg font-semibold text-[var(--income)]">
                  {fmt(gainCents - gainTaxCents)}
                </span>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-[var(--dim)]">
              Informe o rendimento e o tempo aplicado pra estimar o IR.
            </p>
          )}
          <ul className="mt-4 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[var(--dim)]">
            <li>Até 180 dias: 22,5% · 181 a 360 dias: 20% · 361 a 720 dias: 17,5% · acima de 720 dias: 15%.</li>
            <li>Em fundos, parte do IR é antecipada pelo “come-cotas” (maio e novembro); no Tesouro e no CDB, ele é cobrado no resgate ou no vencimento.</li>
            <li>Poupança e LCI/LCA são isentos de IR pra pessoa física — por isso nem entram nesta calculadora.</li>
          </ul>
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Investimentos — manual registry of what the user holds and what it is
// worth now, with an earnings summary. Organization only: no broker sync,
// no specific investment recommendation.
// ---------------------------------------------------------------------------

type InvList = ApiResponse<typeof api, "listInvestments">;
type Inv = InvList["investments"][number];

const INVESTMENT_TYPES = [
  "Tesouro Direto",
  "CDB",
  "Poupança",
  "LCI/LCA",
  "Fundo de investimento",
  "Ações",
  "FII",
  "Previdência privada",
  "Criptomoeda",
  "Outro",
];

function earningsLabel(investedCents: number, currentCents: number): string {
  const diff = currentCents - investedCents;
  const pct =
    investedCents > 0 ? (diff / investedCents) * 100 : 0;
  return `${diff >= 0 ? "+" : "−"} ${fmt(Math.abs(diff))} (${pct.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%)`;
}

function InvestmentsSection() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["investments"],
    queryFn: () => api.listInvestments({}),
  });
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["investments"] });
  const data = list.data;

  return (
    <div className="pb-2">
      <section aria-label="Resumo dos investimentos" className="py-4">
        <p className="text-sm text-[var(--dim)]">Total aplicado</p>
        <p className="font-mono text-4xl font-semibold tracking-tight">
          {data ? fmt(data.totals.investedCents) : "—"}
        </p>
        {data && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
              <p className="text-xs text-[var(--dim)]">Valor atual</p>
              <p className="mt-1 font-mono text-lg font-medium">
                {fmt(data.totals.currentCents)}
              </p>
            </div>
            <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
              <p className="text-xs text-[var(--dim)]">Rendimento total</p>
              <p
                className={`mt-1 font-mono text-lg font-medium ${data.totals.earningsCents < 0 ? "text-[var(--expense)]" : "text-[var(--income)]"}`}
              >
                {data.totals.investedCents > 0
                  ? earningsLabel(
                      data.totals.investedCents,
                      data.totals.currentCents,
                    )
                  : fmt(data.totals.earningsCents)}
              </p>
            </div>
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-[var(--dim)]">
          Registro manual, só pra você acompanhar o que tem e quanto rendeu:
          atualize o valor atual de cada investimento quando quiser. Isto é
          organização — não é recomendação de investimento.
        </p>
      </section>

      {list.isPending && (
        <p className="py-6 text-center text-[var(--dim)]">Carregando…</p>
      )}
      {list.error && (
        <p className="py-6 text-center text-[var(--expense)]">
          Não foi possível carregar os investimentos. Tente de novo.
        </p>
      )}
      {data && (
        <>
          <InvestmentForm onDone={invalidate} />
          <InvestmentList investments={data.investments} onDone={invalidate} />
        </>
      )}
    </div>
  );
}

function InvestmentForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [type, setType] = useState(INVESTMENT_TYPES[0] ?? "Outro");
  const [invested, setInvested] = useState("");
  const [current, setCurrent] = useState("");
  const [startDate, setStartDate] = useState("");
  const [error, setError] = useState("");

  const add = useMutation({
    mutationFn: (input: {
      name: string;
      type: string;
      investedCents: number;
      currentCents: number;
      startDate: string | null;
    }) => api.addInvestment(input),
    onSuccess: () => {
      setName("");
      setInvested("");
      setCurrent("");
      setStartDate("");
      setError("");
    },
    onError: () => setError("Não foi possível salvar. Tente de novo."),
    onSettled: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const investedCents = parseReaisToCents(invested);
    if (!name.trim()) {
      setError("Dê um nome ao investimento (ex.: Tesouro Selic 2029).");
      return;
    }
    if (investedCents === null) {
      setError("Informe o valor aplicado, maior que zero.");
      return;
    }
    const currentCents =
      current.trim() === "" ? investedCents : parseReaisToCents(current);
    if (currentCents === null) {
      setError("Informe um valor atual válido (ou deixe vazio).");
      return;
    }
    add.mutate({
      name: name.trim(),
      type,
      investedCents,
      currentCents,
      startDate: startDate || null,
    });
  };

  return (
    <section aria-label="Novo investimento" className="mt-2">
      <h2 className="text-base font-semibold">Novo investimento</h2>
      <form
        onSubmit={submit}
        className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label htmlFor="inv-name" className={labelCls}>
              Nome
            </label>
            <input
              {...FIELDS.addInvestment.name}
              id="inv-name"
              className={inputCls}
              placeholder="Ex.: Tesouro Selic 2029"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="inv-type" className={labelCls}>
              Tipo
            </label>
            <select
              id="inv-type"
              className={inputCls}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              {INVESTMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="inv-invested" className={labelCls}>
              Valor aplicado (R$)
            </label>
            <input
              id="inv-invested"
              className={`${inputCls} font-mono`}
              inputMode="decimal"
              placeholder="0,00"
              value={invested}
              onChange={(e) => setInvested(e.target.value)}
            />
          </div>
          <div>
            <label htmlFor="inv-current" className={labelCls}>
              Valor atual (R$)
            </label>
            <input
              id="inv-current"
              className={`${inputCls} font-mono`}
              inputMode="decimal"
              placeholder="Igual ao aplicado"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
            />
          </div>
          <div className="col-span-2">
            <label htmlFor="inv-start" className={labelCls}>
              Data da aplicação (opcional)
            </label>
            <input
              id="inv-start"
              type="date"
              className={inputCls}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={add.isPending}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          <Plus size={18} />
          {add.isPending ? "Salvando…" : "Adicionar investimento"}
        </button>
      </form>
    </section>
  );
}

function InvestmentList({
  investments,
  onDone,
}: {
  investments: Inv[];
  onDone: () => void;
}) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState("");
  const del = useMutation({
    mutationFn: (id: number) => api.deleteInvestment({ id }),
    onError: () =>
      setDeleteError("Não foi possível excluir. Tente de novo."),
    onSettled: onDone,
  });

  return (
    <section aria-label="Meus investimentos" className="mt-6">
      <h2 className="text-base font-semibold">Meus investimentos</h2>
      {deleteError && (
        <p role="alert" className="mt-2 text-sm text-[var(--expense)]">
          {deleteError}
        </p>
      )}
      {investments.length === 0 ? (
        <p className="mt-3 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
          Nenhum investimento registrado ainda. Adicione o primeiro no
          formulário acima — pode ser a caixinha do banco, um CDB, o Tesouro…
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {investments.map((inv) =>
            editingId === inv.id ? (
              <li key={inv.id}>
                <EditInvestmentForm
                  inv={inv}
                  onClose={() => setEditingId(null)}
                  onDone={onDone}
                />
              </li>
            ) : (
              <li
                key={inv.id}
                className="rounded-[var(--radius)] bg-[var(--surface)] p-3"
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{inv.name}</p>
                    <p className="text-xs text-[var(--dim)]">
                      {inv.type}
                      {inv.startDate ? ` · desde ${dayLabel(inv.startDate)}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Editar ${inv.name}`}
                    onClick={() => setEditingId(inv.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
                  >
                    <Pencil size={17} />
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir ${inv.name}`}
                    onClick={() => del.mutate(inv.id)}
                    disabled={del.isPending}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--dim)] disabled:opacity-50"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                  <span className="text-[var(--dim)]">
                    Aplicado{" "}
                    <span className="font-mono text-[var(--text)]">
                      {fmt(inv.investedCents)}
                    </span>
                  </span>
                  <span className="text-[var(--dim)]">
                    Hoje{" "}
                    <span className="font-mono text-[var(--text)]">
                      {fmt(inv.currentCents)}
                    </span>
                  </span>
                  <span
                    className={`font-mono font-medium ${inv.currentCents < inv.investedCents ? "text-[var(--expense)]" : "text-[var(--income)]"}`}
                  >
                    {earningsLabel(inv.investedCents, inv.currentCents)}
                  </span>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  );
}

function EditInvestmentForm({
  inv,
  onClose,
  onDone,
}: {
  inv: Inv;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(inv.name);
  const [type, setType] = useState(inv.type);
  const [invested, setInvested] = useState(centsToInput(inv.investedCents));
  const [current, setCurrent] = useState(centsToInput(inv.currentCents));
  const [startDate, setStartDate] = useState(inv.startDate ?? "");
  const [error, setError] = useState("");

  const update = useMutation({
    mutationFn: (input: {
      id: number;
      name: string;
      type: string;
      investedCents: number;
      currentCents: number;
      startDate: string | null;
    }) => api.updateInvestment(input),
    onSuccess: onClose,
    onError: () => setError("Não foi possível salvar. Tente de novo."),
    onSettled: onDone,
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const investedCents = parseReaisToCents(invested);
    const currentCents = parseReaisToCents(current);
    if (!name.trim()) {
      setError("Dê um nome ao investimento.");
      return;
    }
    if (investedCents === null) {
      setError("Informe o valor aplicado, maior que zero.");
      return;
    }
    if (currentCents === null) {
      setError("Informe o valor atual.");
      return;
    }
    update.mutate({
      id: inv.id,
      name: name.trim(),
      type,
      investedCents,
      currentCents,
      startDate: startDate || null,
    });
  };

  return (
    <form
      onSubmit={submit}
      className="rounded-[var(--radius)] bg-[var(--surface)] p-4"
      aria-label={`Editar ${inv.name}`}
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor={`inv-edit-name-${inv.id}`} className={labelCls}>
            Nome
          </label>
          <input
            {...FIELDS.updateInvestment.name}
            id={`inv-edit-name-${inv.id}`}
            className={inputCls}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="col-span-2">
          <label htmlFor={`inv-edit-type-${inv.id}`} className={labelCls}>
            Tipo
          </label>
          <select
            id={`inv-edit-type-${inv.id}`}
            className={inputCls}
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {INVESTMENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
            {!INVESTMENT_TYPES.includes(type) && (
              <option value={type}>{type}</option>
            )}
          </select>
        </div>
        <div>
          <label htmlFor={`inv-edit-invested-${inv.id}`} className={labelCls}>
            Valor aplicado (R$)
          </label>
          <input
            id={`inv-edit-invested-${inv.id}`}
            className={`${inputCls} font-mono`}
            inputMode="decimal"
            value={invested}
            onChange={(e) => setInvested(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor={`inv-edit-current-${inv.id}`} className={labelCls}>
            Valor atual (R$)
          </label>
          <input
            id={`inv-edit-current-${inv.id}`}
            className={`${inputCls} font-mono`}
            inputMode="decimal"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div className="col-span-2">
          <label htmlFor={`inv-edit-start-${inv.id}`} className={labelCls}>
            Data da aplicação (opcional)
          </label>
          <input
            id={`inv-edit-start-${inv.id}`}
            type="date"
            className={inputCls}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-2">
        <button
          type="submit"
          disabled={update.isPending}
          className="flex-1 rounded-full bg-[var(--accent)] py-2.5 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {update.isPending ? "Salvando…" : "Salvar alterações"}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 rounded-full border border-[var(--border)] px-4 py-2.5 font-medium"
        >
          <X size={16} /> Cancelar
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Planejamento — Miku builds an assisted plan for the next month from the
// viewed month's real numbers; the plan is saved and can be applied as the
// target month's budget in one tap.
// ---------------------------------------------------------------------------

type Plan = NonNullable<ApiResponse<typeof api, "getPlan">["plan"]>;

function PlanningSection({ ym, data }: { ym: string; data: Month }) {
  const queryClient = useQueryClient();
  const target = shiftMonth(ym, 1);
  const planQuery = useQuery({
    queryKey: ["plan", target],
    queryFn: () => api.getPlan({ targetYearMonth: target }),
  });
  const [error, setError] = useState("");
  const [applied, setApplied] = useState(false);

  const invalidatePlan = () =>
    queryClient.invalidateQueries({ queryKey: ["plan", target] });

  const generate = useMutation({
    mutationFn: () =>
      api.generatePlan({ baseYearMonth: ym, targetYearMonth: target }),
    onSuccess: () => {
      setError("");
      setApplied(false);
    },
    onError: (e) =>
      setError(
        e instanceof Error
          ? e.message
          : "A Miku não conseguiu montar o plano agora. Tente de novo.",
      ),
    onSettled: invalidatePlan,
  });

  const apply = useMutation({
    mutationFn: (plan: Plan) =>
      api.setBudget({
        yearMonth: target,
        totalCents: plan.suggestedTotalCents,
        categories: plan.categories.map((c) => ({
          category: c.category,
          limitCents: c.limitCents,
        })),
      }),
    onSuccess: () => setApplied(true),
    onError: () => setError("Não foi possível aplicar o plano como orçamento."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["month"] }),
  });

  const plan = planQuery.data?.plan ?? null;
  const spentByCategory = new Map(
    data.byCategory.map((c) => [c.category, c.spentCents] as const),
  );
  const maxSuggested = plan
    ? Math.max(1, ...plan.categories.map((c) => c.limitCents))
    : 1;

  return (
    <div className="pb-2">
      <section aria-label="Planejamento assistido" className="mt-6">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Sparkles size={18} className="text-[var(--accent)]" />
          Plano para {monthLabel(target)}
        </h2>
        <p className="mt-1 text-sm text-[var(--dim)]">
          A Miku monta o plano a partir dos números reais de{" "}
          {monthLabel(ym)}: quanto entrou, quanto saiu, onde foi gasto e o
          orçamento atual. O plano fica salvo e você pode aplicá-lo como
          orçamento do mês alvo com um toque.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-3">
          <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
            <p className="text-xs text-[var(--dim)]">Entradas (base)</p>
            <p className="mt-1 font-mono text-sm font-medium whitespace-nowrap text-[var(--income)]">
              {fmt(data.totals.incomeCents)}
            </p>
          </div>
          <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
            <p className="text-xs text-[var(--dim)]">Saídas (base)</p>
            <p className="mt-1 font-mono text-sm font-medium whitespace-nowrap text-[var(--expense)]">
              {fmt(data.totals.expenseCents)}
            </p>
          </div>
          <div className="rounded-[var(--radius)] bg-[var(--surface)] p-3">
            <p className="text-xs text-[var(--dim)]">Saldo (base)</p>
            <p
              className={`mt-1 font-mono text-sm font-medium whitespace-nowrap ${data.totals.balanceCents < 0 ? "text-[var(--expense)]" : ""}`}
            >
              {fmt(data.totals.balanceCents)}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => generate.mutate()}
          disabled={generate.isPending}
          className="mt-4 w-full rounded-full bg-[var(--accent)] py-3 font-semibold text-[var(--on-accent)] disabled:opacity-50"
        >
          {generate.isPending
            ? "A Miku está montando o plano…"
            : plan
              ? "Pedir um plano novo"
              : "Pedir plano à Miku"}
        </button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-[var(--expense)]">
            {error}
          </p>
        )}
        {applied && !error && (
          <p role="status" className="mt-3 text-sm text-[var(--income)]">
            Plano aplicado como orçamento de {monthLabel(target)}. Veja na aba
            Resumo ao navegar até lá.
          </p>
        )}

        {planQuery.isPending && (
          <p className="py-6 text-center text-[var(--dim)]">Carregando…</p>
        )}
        {planQuery.error && (
          <p className="py-6 text-center text-[var(--expense)]">
            Não foi possível carregar o plano salvo. Tente de novo.
          </p>
        )}

        {plan ? (
          <div className="mt-5 rounded-[var(--radius)] bg-[var(--surface)] p-4">
            <p className="font-medium">{plan.headline}</p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-[var(--radius)] bg-[var(--surface-alt)] p-3">
                <p className="text-xs text-[var(--dim)]">Teto de gastos sugerido</p>
                <p className="mt-1 font-mono text-lg font-semibold">
                  {fmt(plan.suggestedTotalCents)}
                </p>
              </div>
              <div className="rounded-[var(--radius)] bg-[var(--surface-alt)] p-3">
                <p className="text-xs text-[var(--dim)]">Meta de economia</p>
                <p className="mt-1 font-mono text-lg font-semibold text-[var(--income)]">
                  {fmt(plan.savingsGoalCents)}
                </p>
              </div>
            </div>

            <h3 className="mt-5 text-sm font-semibold">
              Distribuição por categoria
            </h3>
            <ul className="mt-2 space-y-3">
              {plan.categories.map((c) => {
                const spent = spentByCategory.get(c.category);
                return (
                  <li key={c.category}>
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium">{c.category}</span>
                      <span className="font-mono">{fmt(c.limitCents)}</span>
                    </div>
                    <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{
                          width: `${Math.max(4, Math.round((c.limitCents / maxSuggested) * 100))}%`,
                        }}
                      />
                    </div>
                    <p className="mt-1 text-xs text-[var(--dim)]">
                      {c.note}
                      {spent !== undefined && (
                        <>
                          {" "}
                          · no mês base você gastou {fmt(spent)} aqui.
                        </>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>

            <h3 className="mt-5 text-sm font-semibold">Ajustes sugeridos</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-[var(--dim)]">
              {plan.adjustments.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => apply.mutate(plan)}
              disabled={apply.isPending}
              className="mt-5 w-full rounded-full border border-[var(--accent)] py-3 font-semibold text-[var(--accent)] disabled:opacity-50"
            >
              {apply.isPending
                ? "Aplicando…"
                : `Aplicar como orçamento de ${monthLabel(target)}`}
            </button>
          </div>
        ) : (
          !planQuery.isPending &&
          !planQuery.error &&
          !error && (
            <p className="mt-4 rounded-[var(--radius)] bg-[var(--surface)] p-4 text-sm text-[var(--dim)]">
              Nenhum plano salvo para {monthLabel(target)} ainda. Toque no
              botão acima e a Miku sugere teto, distribuição por categoria e
              ajustes a partir do seu mês atual.
            </p>
          )
        )}
      </section>
    </div>
  );
}

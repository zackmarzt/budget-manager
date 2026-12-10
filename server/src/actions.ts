// Actions for Orçamento Mensal: monthly budgets, income/expense transactions,
// and Miku's on-demand analysis of the month's real numbers.

import {
defineAction,
z,
type ActionsModule,
type Ctx,
} from "@hatch/space-sdk";
import { and, asc, desc, eq, gte, lt } from "drizzle-orm";
import * as schema from "./schema";

const yearMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mês inválido (use AAAA-MM)");
const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida (use AAAA-MM-DD)");
const moneyCents = z.number().int().positive().max(999_999_999_99);
const categoryName = z.string().trim().min(1, "Informe a categoria").max(40);

const categoryLimitInput = z.object({
  category: categoryName,
  limitCents: z.number().int().min(0).max(999_999_999_99),
});

const transactionShape = z.object({
  id: z.number(),
  kind: z.enum(["income", "expense"]),
  amountCents: z.number(),
  description: z.string(),
  category: z.string(),
  date: z.string(),
});

const monthResponse = z.object({
  yearMonth: z.string(),
  budget: z
    .object({
      totalCents: z.number(),
      categories: z.array(
        z.object({ category: z.string(), limitCents: z.number() }),
      ),
    })
    .nullable(),
  totals: z.object({
    incomeCents: z.number(),
    expenseCents: z.number(),
    balanceCents: z.number(),
  }),
  byCategory: z.array(
    z.object({
      category: z.string(),
      spentCents: z.number(),
      limitCents: z.number().nullable(),
    }),
  ),
  transactions: z.array(transactionShape),
  insight: z
    .object({
      headline: z.string(),
      observations: z.array(z.string()),
      tip: z.string(),
      createdAt: z.string(),
    })
    .nullable(),
});
type MonthResponse = z.infer<typeof monthResponse>;

const okResponse = z.object({ ok: z.literal(true) });

const planBody = z.object({
  targetYearMonth: z.string(),
  baseYearMonth: z.string(),
  headline: z.string(),
  suggestedTotalCents: z.number(),
  savingsGoalCents: z.number(),
  categories: z.array(
    z.object({
      category: z.string(),
      limitCents: z.number(),
      note: z.string(),
    }),
  ),
  adjustments: z.array(z.string()),
});
const planResponse = z.object({ plan: planBody.nullable() });
type PlanResponse = z.infer<typeof planResponse>;

async function loadPlan(
  ctx: Ctx,
  targetYearMonth: string,
): Promise<PlanResponse> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.plans)
    .where(eq(schema.plans.targetYearMonth, targetYearMonth));
  if (!row) return { plan: null };
  type PlanCategory = { category: string; limitCents: number; note: string };
  let categories: PlanCategory[] = [];
  let adjustments: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.categories);
    if (Array.isArray(parsed)) {
      categories = parsed.filter(
        (c): c is PlanCategory =>
          typeof c === "object" &&
          c !== null &&
          typeof (c as { category?: unknown }).category === "string" &&
          typeof (c as { limitCents?: unknown }).limitCents === "number" &&
          typeof (c as { note?: unknown }).note === "string",
      );
    }
  } catch {
    categories = [];
  }
  try {
    const parsed: unknown = JSON.parse(row.adjustments);
    if (Array.isArray(parsed)) {
      adjustments = parsed.filter(
        (a): a is string => typeof a === "string",
      );
    }
  } catch {
    adjustments = [];
  }
  return {
    plan: {
      targetYearMonth: row.targetYearMonth,
      baseYearMonth: row.baseYearMonth,
      headline: row.headline,
      suggestedTotalCents: row.suggestedTotalCents,
      savingsGoalCents: row.savingsGoalCents,
      categories,
      adjustments,
    },
  };
}

function monthRange(ym: string): { start: string; end: string } {
  const [y = 1970, m = 1] = ym.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return { start: `${ym}-01`, end: `${next}-01` };
}

async function loadMonth(ctx: Ctx, ym: string): Promise<MonthResponse> {
  const db = ctx.db<typeof schema>();
  const { start, end } = monthRange(ym);
  const [budgetRow] = await db
    .select()
    .from(schema.budgets)
    .where(eq(schema.budgets.yearMonth, ym));
  const catRows = budgetRow
    ? await db
        .select()
        .from(schema.categoryBudgets)
        .where(eq(schema.categoryBudgets.budgetId, budgetRow.id))
        .orderBy(asc(schema.categoryBudgets.id))
    : [];
  const txRows = await db
    .select()
    .from(schema.transactions)
    .where(
      and(gte(schema.transactions.date, start), lt(schema.transactions.date, end)),
    )
    .orderBy(desc(schema.transactions.date), desc(schema.transactions.id));

  let incomeCents = 0;
  let expenseCents = 0;
  const spentByCategory = new Map<string, number>();
  for (const tx of txRows) {
    if (tx.kind === "income") {
      incomeCents += tx.amountCents;
    } else {
      expenseCents += tx.amountCents;
      spentByCategory.set(
        tx.category,
        (spentByCategory.get(tx.category) ?? 0) + tx.amountCents,
      );
    }
  }
  const limitByCategory = new Map(
    catRows.map((c) => [c.category, c.limitCents] as const),
  );
  const categoryNames = new Set<string>([
    ...limitByCategory.keys(),
    ...spentByCategory.keys(),
  ]);
  const byCategory = [...categoryNames]
    .map((category) => ({
      category,
      spentCents: spentByCategory.get(category) ?? 0,
      limitCents: limitByCategory.get(category) ?? null,
    }))
    .sort((a, b) => b.spentCents - a.spentCents);

  const [insightRow] = await db
    .select()
    .from(schema.insights)
    .where(eq(schema.insights.yearMonth, ym))
    .orderBy(desc(schema.insights.id))
    .limit(1);
  let observations: string[] = [];
  if (insightRow) {
    try {
      const parsed: unknown = JSON.parse(insightRow.observations);
      if (Array.isArray(parsed)) {
        observations = parsed.filter((o): o is string => typeof o === "string");
      }
    } catch {
      observations = [];
    }
  }

  return {
    yearMonth: ym,
    budget: budgetRow
      ? {
          totalCents: budgetRow.totalCents,
          categories: catRows.map((c) => ({
            category: c.category,
            limitCents: c.limitCents,
          })),
        }
      : null,
    totals: {
      incomeCents,
      expenseCents,
      balanceCents: incomeCents - expenseCents,
    },
    byCategory,
    transactions: txRows.map((tx) => ({
      id: tx.id,
      kind: tx.kind,
      amountCents: tx.amountCents,
      description: tx.description,
      category: tx.category,
      date: tx.date,
    })),
    insight: insightRow
      ? {
          headline: insightRow.headline,
          observations,
          tip: insightRow.tip,
          createdAt: insightRow.createdAt.toISOString(),
        }
      : null,
  };
}

const transactionInput = {
  kind: z.enum(["income", "expense"]),
  amountCents: moneyCents,
  description: z.string().trim().min(1, "Descreva o lançamento").max(120),
  category: categoryName,
  date: dateString,
};

export const Actions = {
  getMonth: defineAction({
    description:
      "Returns one month's budget, per-category limits and spending, totals, transactions (newest first) and Miku's latest analysis of that month.",
    request: z.object({ yearMonth }),
    response: monthResponse,
    handler: (ctx, args) => loadMonth(ctx, args.yearMonth),
  }),

  setBudget: defineAction({
    description:
      "Creates or replaces the monthly budget: a total spending limit plus optional per-category limits.",
    request: z.object({
      yearMonth,
      totalCents: z.number().int().min(0).max(999_999_999_99),
      categories: z.array(categoryLimitInput).max(30),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.budgets)
        .where(eq(schema.budgets.yearMonth, args.yearMonth));
      let budgetId: number;
      if (existing) {
        budgetId = existing.id;
        await db
          .update(schema.budgets)
          .set({ totalCents: args.totalCents, updatedAt: new Date() })
          .where(eq(schema.budgets.id, existing.id));
        await db
          .delete(schema.categoryBudgets)
          .where(eq(schema.categoryBudgets.budgetId, existing.id));
      } else {
        const [inserted] = await db
          .insert(schema.budgets)
          .values({ yearMonth: args.yearMonth, totalCents: args.totalCents })
          .returning();
        if (!inserted) throw new Error("setBudget: insert returned no rows");
        budgetId = inserted.id;
      }
      if (args.categories.length > 0) {
        await db.insert(schema.categoryBudgets).values(
          args.categories.map((c) => ({
            budgetId,
            category: c.category,
            limitCents: c.limitCents,
          })),
        );
      }
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  addTransaction: defineAction({
    description:
      "Adds one income or expense transaction on a calendar date, with description, category and amount in cents.",
    request: z.object(transactionInput),
    response: z.object({ id: z.number() }),
    handler: async (ctx, args) => {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.transactions)
        .values({
          kind: args.kind,
          amountCents: args.amountCents,
          description: args.description,
          category: args.category,
          date: args.date,
        })
        .returning();
      if (!inserted) throw new Error("addTransaction: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateTransaction: defineAction({
    description: "Edits one existing transaction's kind, amount, description, category or date.",
    request: z.object({ id: z.number().int().positive(), ...transactionInput }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.id, args.id));
      if (!existing) throw new Error("Lançamento não encontrado.");
      await db
        .update(schema.transactions)
        .set({
          kind: args.kind,
          amountCents: args.amountCents,
          description: args.description,
          category: args.category,
          date: args.date,
        })
        .where(eq(schema.transactions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteTransaction: defineAction({
    description: "Deletes one transaction by id.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.transactions)
        .where(eq(schema.transactions.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  askMiku: defineAction({
    description:
      "Asks Miku to analyze the month's real recorded numbers (budget, income, expenses per category) and saves her short written analysis for that month.",
    request: z.object({ yearMonth }),
    response: z.object({
      headline: z.string(),
      observations: z.array(z.string()),
      tip: z.string(),
    }),
    handler: async (ctx, args) => {
      const month = await loadMonth(ctx, args.yearMonth);
      if (month.transactions.length === 0 && !month.budget) {
        throw new Error(
          "Ainda não há nada neste mês pra Miku analisar — adicione lançamentos ou defina o orçamento primeiro.",
        );
      }
      const brl = (cents: number) =>
        (cents / 100).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        });
      const lines: string[] = [
        `Mês: ${args.yearMonth}`,
        month.budget
          ? `Orçamento total de gastos: ${brl(month.budget.totalCents)}`
          : "Sem orçamento definido para o mês.",
        `Entradas: ${brl(month.totals.incomeCents)}`,
        `Saídas: ${brl(month.totals.expenseCents)}`,
        `Saldo (entradas - saídas): ${brl(month.totals.balanceCents)}`,
        "Gastos por categoria:",
        ...month.byCategory.map(
          (c) =>
            `- ${c.category}: ${brl(c.spentCents)}` +
            (c.limitCents != null
              ? ` (limite ${brl(c.limitCents)})`
              : " (sem limite)"),
        ),
        "Lançamentos do mês (mais recentes primeiro):",
        ...month.transactions
          .slice(0, 40)
          .map(
            (t) =>
              `- ${t.date} · ${t.kind === "income" ? "entrada" : "saída"} · ${t.description} · ${t.category} · ${brl(t.amountCents)}`,
          ),
      ];
      const result = await ctx.inference.complete(lines.join("\n"), {
        system:
          "Você é a Miku, a assistente pessoal do Zack, falando dentro do app de orçamento dele. Analise os números reais do mês dele em português brasileiro, com carinho e honestidade — sem inventar valores, sem floreio vazio. Aponte o que merece atenção (categoria perto ou acima do limite, ritmo de gasto, saldo) e o que está indo bem. A dica final deve ser uma ação concreta e pequena que ele pode fazer ainda este mês.",
        schema: z.object({
          headline: z
            .string()
            .describe("Uma frase curta resumindo como está o mês"),
          observations: z
            .array(z.string())
            .min(1)
            .max(4)
            .describe("Observações concretas baseadas nos números, uma por item"),
          tip: z.string().describe("Uma dica prática e acionável para o mês"),
        }),
      });
      const db = ctx.db<typeof schema>();
      await db.insert(schema.insights).values({
        yearMonth: args.yearMonth,
        headline: result.headline,
        observations: JSON.stringify(result.observations),
        tip: result.tip,
      });
      ctx.invalidateQueries();
      return result;
    },
  }),

  bootstrapDecember2026: defineAction({
    description:
      "One-time seed: creates the December 2026 budget Zack approved (R$ 2.500 total: Alimentação R$ 1.300, Transporte R$ 750, Farmácia R$ 100, Outros R$ 350) only when no budget exists yet; never overwrites anything.",
    request: z.object({}),
    response: z.object({ seeded: z.boolean() }),
    handler: async (ctx) => {
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.budgets).limit(1);
      if (existing.length > 0) return { seeded: false };
      const [budget] = await db
        .insert(schema.budgets)
        .values({ yearMonth: "2026-12", totalCents: 250_000 })
        .returning();
      if (!budget) throw new Error("bootstrap: insert returned no rows");
      await db.insert(schema.categoryBudgets).values([
        { budgetId: budget.id, category: "Alimentação", limitCents: 130_000 },
        { budgetId: budget.id, category: "Transporte", limitCents: 75_000 },
        { budgetId: budget.id, category: "Farmácia", limitCents: 10_000 },
        { budgetId: budget.id, category: "Outros", limitCents: 35_000 },
      ]);
      ctx.invalidateQueries();
      return { seeded: true };
    },
  }),

  listInvestments: defineAction({
    description:
      "Lists all registered investments (name, type, amount applied, current value, optional start date) plus portfolio totals and total earnings.",
    request: z.object({}),
    response: z.object({
      investments: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          type: z.string(),
          investedCents: z.number(),
          currentCents: z.number(),
          startDate: z.string().nullable(),
        }),
      ),
      totals: z.object({
        investedCents: z.number(),
        currentCents: z.number(),
        earningsCents: z.number(),
      }),
    }),
    handler: async (ctx) => {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.investments)
        .orderBy(asc(schema.investments.name));
      let investedCents = 0;
      let currentCents = 0;
      for (const r of rows) {
        investedCents += r.investedCents;
        currentCents += r.currentCents;
      }
      return {
        investments: rows.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          investedCents: r.investedCents,
          currentCents: r.currentCents,
          startDate: r.startDate,
        })),
        totals: {
          investedCents,
          currentCents,
          earningsCents: currentCents - investedCents,
        },
      };
    },
  }),

  addInvestment: defineAction({
    description:
      "Registers one investment the user holds: name, type, amount applied, current value and optional start date.",
    request: z.object({
      name: z.string().trim().min(1, "Dê um nome ao investimento").max(80),
      type: z.string().trim().min(1, "Informe o tipo").max(40),
      investedCents: moneyCents,
      currentCents: z.number().int().min(0).max(999_999_999_99),
      startDate: dateString.nullable(),
    }),
    response: z.object({ id: z.number() }),
    handler: async (ctx, args) => {
      const db = ctx.db<typeof schema>();
      const [inserted] = await db
        .insert(schema.investments)
        .values({
          name: args.name,
          type: args.type,
          investedCents: args.investedCents,
          currentCents: args.currentCents,
          startDate: args.startDate,
        })
        .returning();
      if (!inserted) throw new Error("addInvestment: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateInvestment: defineAction({
    description:
      "Edits one registered investment's name, type, amount applied, current value or start date.",
    request: z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(1, "Dê um nome ao investimento").max(80),
      type: z.string().trim().min(1, "Informe o tipo").max(40),
      investedCents: moneyCents,
      currentCents: z.number().int().min(0).max(999_999_999_99),
      startDate: dateString.nullable(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.investments)
        .where(eq(schema.investments.id, args.id));
      if (!existing) throw new Error("Investimento não encontrado.");
      await db
        .update(schema.investments)
        .set({
          name: args.name,
          type: args.type,
          investedCents: args.investedCents,
          currentCents: args.currentCents,
          startDate: args.startDate,
          updatedAt: new Date(),
        })
        .where(eq(schema.investments.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteInvestment: defineAction({
    description: "Deletes one registered investment by id.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.investments)
        .where(eq(schema.investments.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  getPlan: defineAction({
    description:
      "Returns Miku's saved assisted budget plan for the target month, or null when none was generated yet.",
    request: z.object({ targetYearMonth: yearMonth }),
    response: planResponse,
    handler: async (ctx, args) => loadPlan(ctx, args.targetYearMonth),
  }),

  generatePlan: defineAction({
    description:
      "Asks Miku to build an assisted budget plan for the target month from the base month's real recorded numbers (income, spending per category, current budget) and saves it, replacing any previous plan for that target month.",
    request: z.object({ baseYearMonth: yearMonth, targetYearMonth: yearMonth }),
    response: planBody,
    handler: async (ctx, args) => {
      const base = await loadMonth(ctx, args.baseYearMonth);
      if (base.transactions.length === 0 && !base.budget) {
        throw new Error(
          "Ainda não há dados no mês base pra Miku planejar — registre lançamentos ou defina o orçamento dele primeiro.",
        );
      }
      const brl = (cents: number) =>
        (cents / 100).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        });
      const lines: string[] = [
        `Mês base (dados reais registrados): ${args.baseYearMonth}`,
        `Mês alvo do plano: ${args.targetYearMonth}`,
        base.budget
          ? `Orçamento do mês base: total ${brl(base.budget.totalCents)}; limites por categoria: ` +
            base.budget.categories
              .map((c) => `${c.category} ${brl(c.limitCents)}`)
              .join(", ")
          : "Sem orçamento definido no mês base.",
        `Entradas do mês base: ${brl(base.totals.incomeCents)}`,
        `Saídas do mês base: ${brl(base.totals.expenseCents)}`,
        `Saldo do mês base: ${brl(base.totals.balanceCents)}`,
        "Gastos por categoria no mês base:",
        ...base.byCategory.map(
          (c) =>
            `- ${c.category}: gastou ${brl(c.spentCents)}` +
            (c.limitCents != null
              ? ` (limite atual ${brl(c.limitCents)})`
              : " (sem limite)"),
        ),
      ];
      const result = await ctx.inference.complete(lines.join("\n"), {
        system:
          "Você é a Miku, assistente pessoal do Zack, montando um plano de orçamento assistido para o mês alvo a partir dos números reais do mês base dele. Responda em português brasileiro, com carinho e honestidade, sem inventar valores além das sugestões do plano. Sugira um teto total de gastos realista para o mês alvo (em centavos), uma meta de economia (em centavos, pode ser 0 se o saldo não permitir), a distribuição desse teto pelas categorias que ele já usa (com um limite em centavos e uma nota curta para cada uma) e ajustes práticos e pequenos. Não recomende nenhum investimento específico nem produto financeiro: é só organização e educação.",
        schema: z.object({
          headline: z
            .string()
            .describe("Uma frase curta resumindo a estratégia do plano"),
          suggestedTotalCents: z
            .number()
            .int()
            .min(0)
            .describe("Teto total de gastos sugerido para o mês alvo, em centavos"),
          savingsGoalCents: z
            .number()
            .int()
            .min(0)
            .describe("Meta de economia do mês alvo, em centavos"),
          categories: z
            .array(
              z.object({
                category: z.string(),
                limitCents: z.number().int().min(0),
                note: z.string(),
              }),
            )
            .min(1)
            .max(10)
            .describe("Distribuição sugerida do teto por categoria"),
          adjustments: z
            .array(z.string())
            .min(1)
            .max(5)
            .describe("Ajustes práticos sugeridos, um por item"),
        }),
      });
      const db = ctx.db<typeof schema>();
      const values = {
        targetYearMonth: args.targetYearMonth,
        baseYearMonth: args.baseYearMonth,
        headline: result.headline,
        suggestedTotalCents: result.suggestedTotalCents,
        savingsGoalCents: result.savingsGoalCents,
        categories: JSON.stringify(result.categories),
        adjustments: JSON.stringify(result.adjustments),
      };
      const [existing] = await db
        .select()
        .from(schema.plans)
        .where(eq(schema.plans.targetYearMonth, args.targetYearMonth));
      if (existing) {
        await db
          .update(schema.plans)
          .set(values)
          .where(eq(schema.plans.id, existing.id));
      } else {
        await db.insert(schema.plans).values(values);
      }
      ctx.invalidateQueries();
      return {
        targetYearMonth: args.targetYearMonth,
        baseYearMonth: args.baseYearMonth,
        headline: result.headline,
        suggestedTotalCents: result.suggestedTotalCents,
        savingsGoalCents: result.savingsGoalCents,
        categories: result.categories,
        adjustments: result.adjustments,
      };
    },
  }),
} satisfies ActionsModule;

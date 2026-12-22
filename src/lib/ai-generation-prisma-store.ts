import type { Prisma, PrismaClient } from "../generated/prisma/client.ts";
import {
  aiBudgetExhausted,
  defaultAiSettings,
  type AiGenerationStore,
  type AiSettings,
} from "./ai-generation-core.ts";

const settingsSelect = { enabled: true, monthlyBudgetCents: true, dailyLimitPerMember: true, model: true } as const;

async function readSettings(client: Prisma.TransactionClient | PrismaClient, organizationId: string): Promise<AiSettings> {
  return (await client.organizationAiSettings.findUnique({ where: { organizationId }, select: settingsSelect }))
    ?? defaultAiSettings;
}

/** v1.6.0: a failed attempt does not count for the school's limit, but stays in the platform administrator's total. */
async function limitCost(client: Prisma.TransactionClient | PrismaClient, organizationId: string, monthStart: Date) {
  const counted = await client.aiGeneration.aggregate({
    where: { organizationId, createdAt: { gte: monthStart }, status: { not: "FAILED" } },
    _sum: { costMicroUsd: true },
  });
  return counted._sum.costMicroUsd ?? 0;
}

async function monthCost(client: Prisma.TransactionClient | PrismaClient, organizationId: string, monthStart: Date) {
  const [total, limitCostMicroUsd] = await Promise.all([
    client.aiGeneration.aggregate({
      where: { organizationId, createdAt: { gte: monthStart } },
      _sum: { costMicroUsd: true },
      _count: { _all: true },
    }),
    limitCost(client, organizationId, monthStart),
  ]);
  return { monthCostMicroUsd: total._sum.costMicroUsd ?? 0, monthGenerations: total._count._all, limitCostMicroUsd };
}

export function createPrismaAiGenerationStore(db: PrismaClient): AiGenerationStore {
  return {
    getSettings(organizationId) {
      return readSettings(db, organizationId);
    },

    saveSettings(organizationId, settings) {
      return db.organizationAiSettings.upsert({
        where: { organizationId },
        create: { organizationId, ...settings },
        update: settings,
        select: settingsSelect,
      });
    },

    usage(organizationId, monthStart) {
      return monthCost(db, organizationId, monthStart);
    },

    reserve(organizationId, reservation) {
      return db.$transaction(async (transaction) => {
        // Serialise reservations per school so parallel requests cannot pass the budget together.
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`ai-generation:${organizationId}`}, 0))`;
        const settings = await readSettings(transaction, organizationId);
        if (!settings.enabled) return { kind: "disabled" as const };
        if (aiBudgetExhausted(settings, await limitCost(transaction, organizationId, reservation.monthStart))) {
          return { kind: "budget_exhausted" as const };
        }
        const today = await transaction.aiGeneration.count({
          where: { organizationId, userId: reservation.userId, createdAt: { gte: reservation.dayStart }, status: { not: "FAILED" } },
        });
        if (today >= settings.dailyLimitPerMember) return { kind: "daily_limit" as const };
        const row = await transaction.aiGeneration.create({
          data: {
            organizationId,
            userId: reservation.userId,
            kind: reservation.kind,
            model: reservation.model,
            sourceLessonIds: reservation.sourceLessonIds,
            request: reservation.request as Prisma.InputJsonValue,
          },
          select: { id: true },
        });
        return { kind: "reserved" as const, id: row.id };
      });
    },

    async complete(organizationId, id, completion) {
      await db.aiGeneration.updateMany({
        where: { id, organizationId, status: "PENDING" },
        data: completion.status === "DRAFT"
          ? {
            status: "DRAFT",
            output: completion.output as Prisma.InputJsonValue,
            inputTokens: completion.inputTokens,
            outputTokens: completion.outputTokens,
            costMicroUsd: completion.costMicroUsd,
          }
          : {
            status: "FAILED",
            error: completion.error,
            inputTokens: completion.inputTokens,
            outputTokens: completion.outputTokens,
            costMicroUsd: completion.costMicroUsd,
          },
      });
    },
  };
}

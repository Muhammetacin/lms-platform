import { Prisma, type PrismaClient } from "../generated/prisma/client.ts";

/** Wist een gearchiveerde school met al haar gegevens. Alleen de platformbeheerder; kan niet ongedaan gemaakt worden. */
export async function wipeOrganization(db: PrismaClient, userId: string, id: string, confirmation: string) {
  return db.$transaction(async (transaction) => {
    const account = await transaction.user.findUnique({ where: { id: userId }, select: { platformAdmin: true } });
    const organization = await transaction.organization.findUnique({ where: { id }, select: { name: true, archivedAt: true } });
    if (!account?.platformAdmin || !organization?.archivedAt) return "forbidden";
    if (organization.name !== confirmation) return "invalid_confirmation";

    // The delete of a whole school may take longer than the limit in database-url.ts.
    await transaction.$executeRaw`SET LOCAL statement_timeout = '60s'`;
    const members = await transaction.organizationMembership.findMany({ where: { organizationId: id }, select: { userId: true } });
    await transaction.organization.delete({ where: { id } });
    // Wie ook in een andere school zit, houdt het account; dat van de platformbeheerder blijft altijd.
    const accounts = await transaction.user.deleteMany({
      where: { id: { in: members.map((member) => member.userId) }, platformAdmin: false, memberships: { none: {} } },
    });
    // Het auditlog van de school is mee gewist; dit is het enige spoor, zonder namen.
    console.info(`Organization wiped: ${id} (${members.length} memberships, ${accounts.count} accounts).`);
    return "wiped";
    // Een hele school wissen duurt langer dan de gewone 5 seconden.
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 });
}

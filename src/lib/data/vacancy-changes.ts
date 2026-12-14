import type { db } from "@/lib/db";
import type { VacancyChange } from "@/lib/finance/vacancy";

export type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

/** Write a planned set of vacancy changes (see planStatusChange) inside a transaction. */
export async function applyVacancyChanges(tx: Tx, unitId: string, changes: VacancyChange[]) {
  for (const change of changes) {
    if (change.kind === "create") {
      await tx.vacancyPeriod.create({
        data: { unitId, startDate: change.startDate, endDate: null },
      });
    } else if (change.kind === "close") {
      await tx.vacancyPeriod.update({
        where: { id: change.id },
        data: { endDate: change.endDate },
      });
    } else if (change.kind === "move") {
      await tx.vacancyPeriod.update({
        where: { id: change.id },
        data: { startDate: change.startDate },
      });
    } else {
      await tx.vacancyPeriod.delete({ where: { id: change.id } });
    }
  }
}

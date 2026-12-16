import type { Metadata } from "next";
import { listCategories } from "@/lib/services/contracts";
import { listGoals } from "@/lib/services/goals";
import { NewContractForm } from "./form-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Nuevo contrato" };

export default async function NewContractPage() {
  await connection();
  const [categories, goals] = await Promise.all([listCategories(), listGoals()]);

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nuevo contrato</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          La recompensa la fija el servidor según la dificultad. Tú pones el
          compromiso: qué, cuándo y con qué hitos.
        </p>
      </div>
      <NewContractForm
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        goals={goals
          .filter((g) => g.status === "active" || g.status === "paused")
          .map((g) => ({ id: g.id, title: g.title }))}
      />
    </div>
  );
}

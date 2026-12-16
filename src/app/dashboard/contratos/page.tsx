import type { Metadata } from "next";
import Link from "next/link";
import { FileSignature, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listContracts, sweepExpired } from "@/lib/services/contracts";
import { ContractsList } from "./list-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Contratos" };

export default async function ContractsPage() {
  await connection();
  await sweepExpired();
  const [contracts, archived] = await Promise.all([
    listContracts(),
    listContracts(undefined, true),
  ]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Contratos</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Acuerdos contigo mismo. Cúmplelos y cobra.
          </p>
        </div>
        <Button asChild>
          <Link href="/dashboard/contratos/nuevo">
            <Plus className="mr-1 size-4" aria-hidden />
            Nuevo contrato
          </Link>
        </Button>
      </div>

      {contracts.length === 0 && archived.length === 0 ? (
        <div className="grid gap-3 rounded-xl border border-dashed p-10 text-center">
          <FileSignature className="mx-auto size-10 text-muted-foreground" aria-hidden />
          <p className="font-medium">Aún no tienes contratos</p>
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            Un contrato tiene dificultad, fecha límite y una recompensa fija por
            el servidor. Crea el primero y haz que cuente.
          </p>
          <Button asChild className="mx-auto mt-2">
            <Link href="/dashboard/contratos/nuevo">Firmar el primero</Link>
          </Button>
        </div>
      ) : (
        <ContractsList contracts={contracts} archived={archived} />
      )}
    </div>
  );
}

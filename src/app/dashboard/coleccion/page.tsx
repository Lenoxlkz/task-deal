import type { Metadata } from "next";
import { connection } from "next/server";
import { chestStatus, listCollection } from "@/lib/services/collection";
import { listCompletions } from "@/lib/services/goals";
import { listPetSpecies, petState } from "@/lib/services/pets";
import type { Difficulty, PetSpecies, PetState } from "@/lib/database.types";
import { CollectionView, type TreeInfo } from "./collection-client";

export const metadata: Metadata = { title: "Colección" };

const TREE_BY_DIFFICULTY: Record<Difficulty, string> = {
  easy: "🌱",
  normal: "🌿",
  hard: "🎋",
  advanced: "🌲",
  epic: "🌳",
};

/**
 * Colección: cofres ganados por contratos cumplidos + jardín de árboles +
 * mascota virtual (crece con la racha semanal).
 */
export default async function CollectionPage() {
  await connection();

  const [status, { catalog, owned }, completions, pet, species] = await Promise.all([
    chestStatus(),
    listCollection(),
    listCompletions(200),
    petState(),
    listPetSpecies(),
  ]);

  // El jardín se deriva del historial de contratos completados: especie por
  // dificultad, ejemplar dorado si terminó antes de tiempo.
  const trees: TreeInfo[] = completions.map((c) => ({
    id: c.id,
    emoji: TREE_BY_DIFFICULTY[c.difficulty_snapshot] ?? "🌱",
    early: c.was_early,
    completedAt: c.completed_at,
  }));

  return (
    <CollectionView
      status={status}
      catalog={catalog}
      owned={owned}
      trees={trees}
      pet={pet}
      species={species}
    />
  );
}

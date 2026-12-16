import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppError } from "@/lib/errors";
import { getContract } from "@/lib/services/contracts";
import { ContractDetail } from "./detail-client";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Contrato" };

export default async function ContractDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  let contract;
  try {
    contract = await getContract(id);
  } catch (err) {
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  }

  return <ContractDetail contract={contract} />;
}

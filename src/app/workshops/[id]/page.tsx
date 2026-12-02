import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import LearnDetail from "@/components/events/LearnDetail";
import { publicApi, safe } from "@/lib/api";

export const revalidate = 60;

const findWorkshop = cache(async (id: string) => {
  const items = await safe(publicApi.workshops({ limit: 50 }), []);
  return items.find((w) => w._id === id) || null;
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const workshop = await findWorkshop(id);
  if (!workshop) return { title: "Workshop" };
  return { title: workshop.title, description: workshop.description?.slice(0, 160) };
}

export default async function WorkshopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const workshop = await findWorkshop(id);
  if (!workshop) notFound();
  return <LearnDetail item={workshop} kind="workshop" />;
}

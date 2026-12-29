import { Role } from "@prisma/client";
import { ContentPage } from "@/components/ContentPage";
import { requireRole } from "@/lib/auth";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; grade?: string; subject?: string }>;
}) {
  const user = await requireRole([Role.ADMIN]);
  return <ContentPage viewer={user} basePath="/admin/content" selected={await searchParams} />;
}

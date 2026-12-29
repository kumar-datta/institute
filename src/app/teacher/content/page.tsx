import { Role } from "@prisma/client";
import { ContentPage } from "@/components/ContentPage";
import { requireRole } from "@/lib/auth";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ board?: string; grade?: string; subject?: string }>;
}) {
  const user = await requireRole([Role.TEACHER]);
  return <ContentPage viewer={user} basePath="/teacher/content" selected={await searchParams} />;
}

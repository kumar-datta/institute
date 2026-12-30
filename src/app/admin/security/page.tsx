import { Role } from "@prisma/client";
import { PasskeysClient } from "@/components/PasskeysClient";
import { PageHeader } from "@/components/ui/PageHeader";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/time";

export default async function SecurityPage() {
  const user = await requireRole([Role.ADMIN]);
  const devices = await prisma.passkey.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "asc" },
  });
  return (
    <div className="space-y-6">
      <PageHeader
        title="Identity check"
        description="Every change to a fee amount must be confirmed with your face, fingerprint or PIN, so the admin password alone is not enough. The check happens on your device. The site never receives a photo, fingerprint or PIN."
      />
      <PasskeysClient
        devices={devices.map((d) => ({
          id: d.id,
          name: d.name,
          addedAt: formatDate(d.createdAt),
          lastUsedAt: d.lastUsedAt && formatDate(d.lastUsedAt),
        }))}
      />
    </div>
  );
}

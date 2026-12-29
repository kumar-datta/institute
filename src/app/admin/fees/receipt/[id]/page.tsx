import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { findReceipt, Receipt } from "@/components/Receipt";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrintButton } from "@/components/ui/PrintButton";
import { requireRole } from "@/lib/auth";

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole([Role.ADMIN]);
  const payment = await findReceipt((await params).id);
  if (!payment) notFound();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="print:hidden">
        <PageHeader title="Receipt" back={{ href: "/admin/fees", label: "Back to fees" }}>
          <PrintButton />
        </PageHeader>
      </div>
      <Receipt payment={payment} />
    </div>
  );
}

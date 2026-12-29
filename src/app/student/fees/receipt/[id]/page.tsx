import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { findReceipt, Receipt } from "@/components/Receipt";
import { PageHeader } from "@/components/ui/PageHeader";
import { PrintButton } from "@/components/ui/PrintButton";
import { requireRole } from "@/lib/auth";

export default async function MyReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole([Role.STUDENT]);
  const payment = await findReceipt((await params).id, user.id);
  if (!payment) notFound();
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div className="print:hidden">
        <PageHeader title="Receipt" back={{ href: "/student/fees", label: "Back to my fees" }}>
          <PrintButton />
        </PageHeader>
      </div>
      <Receipt payment={payment} />
    </div>
  );
}

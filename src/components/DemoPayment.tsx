"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FormError, sendJson } from "./ui/Modal";
import { primaryButton, secondaryButton } from "./ui/styles";

/** Stands in for a real payment page. The buttons choose how the payment ends. */
export function DemoPayment({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(outcome: "SUCCEEDED" | "FAILED") {
    setBusy(true);
    setError(null);
    const result = await sendJson<{ paid: boolean; paymentId?: string }>(
      `/api/student/payments/${orderId}`,
      "POST",
      { outcome }
    );
    if (result.error === null && result.data.paid) {
      return router.replace(`/student/fees/receipt/${result.data.paymentId}`);
    }
    setBusy(false);
    setError(result.error);
    if (result.error === null) router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        A real payment page will open here later. Choose how this demo payment ends.
      </p>
      <FormError message={error} />
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => finish("SUCCEEDED")}
          className={primaryButton}
        >
          Succeed
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => finish("FAILED")}
          className={secondaryButton}
        >
          Fail
        </button>
      </div>
    </div>
  );
}

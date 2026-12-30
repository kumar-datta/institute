"use client";

import { Printer } from "lucide-react";
import { primaryButton } from "./styles";

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={primaryButton}>
      <Printer className="h-4 w-4" />
      Print
    </button>
  );
}

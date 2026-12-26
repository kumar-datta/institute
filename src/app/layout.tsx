import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bala Edu Center — Institute & Learning Portal",
  description:
    "Public portal and role-based academic platform for Bala Edu Center.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}

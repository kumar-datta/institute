import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export default async function RoleLoginPage({
  params,
}: {
  params: Promise<{ role: string }>;
}) {
  const { role } = await params;
  const normalizedRole = role.toLowerCase();

  if (
    normalizedRole !== "admin" &&
    normalizedRole !== "teacher" &&
    normalizedRole !== "student"
  ) {
    redirect("/login/student");
  }

  const currentUser = await getCurrentUser();
  if (currentUser) {
    if (currentUser.mustChangePassword) {
      redirect("/change-password");
    }
    redirect(getDashboardPathForRole(currentUser.role));
  }

  const heroRow = await prisma.siteContent.findUnique({
    where: { section: "hero" },
  });
  let instituteName = "Bala Edu Center";
  if (heroRow) {
    try {
      const parsed = JSON.parse(heroRow.data);
      if (parsed.instituteName) instituteName = parsed.instituteName;
    } catch {
      // keep default
    }
  }

  return <LoginForm role={normalizedRole} instituteName={instituteName} />;
}

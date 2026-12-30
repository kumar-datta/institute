import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";
import { PublicPage } from "@/components/site/PublicPage";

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

  return (
    <PublicPage>
      <LoginForm key={normalizedRole} role={normalizedRole} />
    </PublicPage>
  );
}

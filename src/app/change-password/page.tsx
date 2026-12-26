import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login/student");
  }

  return (
    <ChangePasswordForm
      mustChangePassword={user.mustChangePassword}
      dashboardPath={getDashboardPathForRole(user.role)}
      userName={user.name}
      loginId={user.loginId}
    />
  );
}

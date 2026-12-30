import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { PublicPage } from "@/components/site/PublicPage";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login/student");
  }

  const dashboard = getDashboardPathForRole(user.role);
  return (
    <PublicPage
      signedIn={{ name: user.name, href: user.mustChangePassword ? "/change-password" : dashboard }}
    >
    <ChangePasswordForm
      mustChangePassword={user.mustChangePassword}
      dashboardPath={dashboard}
      userName={user.name}
      loginId={user.loginId}
    />
    </PublicPage>
  );
}

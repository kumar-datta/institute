import { redirect } from "next/navigation";
import { getCurrentUser, getDashboardPathForRole } from "@/lib/auth";
import { ChangePasswordForm } from "@/components/ChangePasswordForm";
import { Portal } from "@/components/Portal";
import { PublicPage } from "@/components/site/PublicPage";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login/student");
  }

  const form = (
    <ChangePasswordForm
      mustChangePassword={user.mustChangePassword}
      dashboardPath={getDashboardPathForRole(user.role)}
      userName={user.name}
      loginId={user.loginId}
    />
  );
  // The portal opens only after a temporary password is replaced.
  return user.mustChangePassword ? (
    <PublicPage signedIn={{ name: user.name, href: "/change-password" }}>{form}</PublicPage>
  ) : (
    <Portal user={user}>
      <div className="mx-auto max-w-md">{form}</div>
    </Portal>
  );
}

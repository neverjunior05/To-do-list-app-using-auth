import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { AuthForm } from "@/components/auth-form";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  // Valid session JWT already? Skip straight to the dashboard.
  if (await getSession()) redirect("/dashboard");
  return <AuthForm mode="signup" />;
}

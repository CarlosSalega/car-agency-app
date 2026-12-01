import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SignupForm } from "@/components/auth/signup-form";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Crear cuenta",
};

/**
 * The public sign-up screen (S4).
 *
 * It lives in the `(auth)` group, next to recovery and verification, because it
 * is reachable with no session: `/admin`'s layout redirects every session-less
 * request to the login page, so hosting it there would mean punching a hole in
 * that guard. Already signed in means the account exists, so it bounces to the
 * admin the same way the login page does.
 */
export default async function SignupPage() {
  const session = await getSession();

  if (session) {
    redirect("/admin");
  }

  return <SignupForm />;
}

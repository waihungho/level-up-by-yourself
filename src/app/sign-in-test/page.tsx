import type { Metadata } from "next";
import { SignInTry } from "@/components/sign-in/SignInTry";

/** Reached only by five quick taps on the version text of the start page; nothing links here. */
export const metadata: Metadata = { title: "Sign-in test", robots: { index: false, follow: false } };

export default function SignInTestPage() {
  return <SignInTry />;
}

"use client";
import { useIsCherryHost } from "@/hooks/useIsCherryHost";
import { CHERRY_PRIVACY_URL, CHERRY_TERMS_URL } from "@/lib/cherry/config";

/** Inside Cherry: links to the Terms and Privacy Policy Cherry hosts for this listing (required by the listing). */
export function CherryLegalLinks() {
  const cherry = useIsCherryHost();
  if (!cherry) return null;
  return (
    <p className="mt-8 text-center text-xs font-mono text-gray-500 space-x-4">
      <a href={CHERRY_TERMS_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
        Terms of Service
      </a>
      <a href={CHERRY_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className="underline hover:text-gray-300">
        Privacy Policy
      </a>
    </p>
  );
}

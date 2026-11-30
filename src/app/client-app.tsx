"use client";

import dynamic from "next/dynamic";
import { CrashBoundary } from "@/components/crash-screen";

// The prototype runs entirely on mock data with relative timestamps, so render it on the client only.
const MailApp = dynamic(() => import("@/components/mail-app").then((m) => m.MailApp), {
  ssr: false,
  // On the phone the app's canvas is plain (mobile-shell.tsx), so this is too: no colour fields that vanish once it's in.
  loading: () => <div className="canvas app-height app-loading" />,
});

export function ClientApp() {
  return (
    <CrashBoundary>
      <MailApp />
    </CrashBoundary>
  );
}

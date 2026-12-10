import { Suspense } from "react";
import { ZeroForgetApp } from "@/components/ZeroForgetApp";

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-zinc-950" />}>
      <ZeroForgetApp />
    </Suspense>
  );
}

import Link from "next/link";
import { ArrowRight } from "lucide-react";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-obsidian flex items-center justify-center px-4">
      <div className="text-center max-w-lg">
        <div className="text-signal font-black text-8xl mb-4">404</div>
        <h1 className="text-3xl font-black text-clean mb-3">
          This room doesn&apos;t exist.
        </h1>
        <p className="text-edge mb-8">
          But the one you&apos;re preparing for does. Let&apos;s get you ready.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link
            href="/"
            className="inline-flex items-center gap-2 bg-signal hover:bg-depth text-white font-semibold px-6 py-3 rounded-full transition-all"
          >
            Back to Presenz <ArrowRight size={16} />
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 border border-edge/30 text-clean font-medium px-6 py-3 rounded-full transition-all hover:border-signal/50"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}

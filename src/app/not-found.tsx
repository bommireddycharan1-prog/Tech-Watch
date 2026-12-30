import Link from "next/link";
import { Radar, ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen tw-canvas flex items-center justify-center p-6">
      <div className="tw-surface rounded-2xl p-10 max-w-md w-full text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center mx-auto">
          <Radar className="w-6 h-6" />
        </div>
        <p className="text-xs font-mono uppercase tracking-widest text-blue-400">Error 404</p>
        <h1 className="text-2xl font-semibold tw-text-primary">Signal Not Found</h1>
        <p className="text-sm tw-text-secondary">
          The intelligence module or record you requested could not be located.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Dashboard
        </Link>
      </div>
    </div>
  );
}

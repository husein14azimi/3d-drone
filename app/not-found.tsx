import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen w-screen flex items-center justify-center bg-[#0e1726] text-slate-100 p-6">
      <div className="max-w-sm text-center space-y-4">
        <h1 className="font-display text-3xl font-bold text-white">Page Not Found</h1>
        <p className="text-sm text-slate-300">
          Return to the airfield to continue flying AeroTrainer.
        </p>
        <Link
          href="/"
          className="inline-flex min-h-[44px] items-center justify-center px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors"
        >
          Back to Airfield
        </Link>
      </div>
    </main>
  );
}

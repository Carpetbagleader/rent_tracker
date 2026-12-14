import Link from "next/link";

export default function Forbidden() {
  return (
    <div className="mx-auto mt-12 max-w-md">
      <div className="card space-y-3">
        <h1 className="text-xl font-semibold">Not allowed</h1>
        <p className="text-sm text-slate-600">
          Your role doesn&apos;t allow this. Viewers can look but not change anything; only owners
          can manage members and edit prime rates by hand. Ask the owner if you need more access.
        </p>
        <Link href="/" className="underline">
          Back to the dashboard
        </Link>
      </div>
    </div>
  );
}

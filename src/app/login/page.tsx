import { Suspense } from "react";
import { signInWithGoogle } from "@/app/auth/actions";
import { supabaseConfig } from "@/lib/supabase/config";

const ERRORS: Record<string, string> = {
  google: "Couldn't start Google sign-in. Please try again.",
  callback: "Sign-in didn't complete. Please try again.",
  not_configured: "Sign-in isn't set up yet.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <div className="mx-auto mt-12 max-w-sm">
      <div className="card space-y-4 text-center">
        <h1 className="text-xl font-semibold">Sign in to Rental Tracker</h1>
        <Suspense fallback={null}>
          <LoginError searchParams={searchParams} />
        </Suspense>
        <form action={signInWithGoogle}>
          <button type="submit" className="btn w-full">
            Sign in with Google
          </button>
        </form>
        <p className="text-xs text-slate-500">
          Only people invited by the owner can see anything after signing in.
        </p>
      </div>
    </div>
  );
}

async function LoginError({ searchParams }: { searchParams: SearchParams }) {
  const { error } = await searchParams;
  const configured = supabaseConfig() !== null;
  const key = typeof error === "string" ? error : configured ? null : "not_configured";
  if (!key) return null;
  return <p className="text-sm text-red-700">{ERRORS[key] ?? ERRORS.callback}</p>;
}

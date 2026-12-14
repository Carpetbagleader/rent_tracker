import { signOut } from "@/app/auth/actions";

export default function NoAccessPage() {
  return (
    <div className="mx-auto mt-12 max-w-md">
      <div className="card space-y-3">
        <h1 className="text-xl font-semibold">No access yet</h1>
        <p className="text-sm text-slate-600">
          You&apos;re signed in, but this Google account hasn&apos;t been invited. Ask the owner to
          invite your Gmail address from the Members page, then sign in again.
        </p>
        <form action={signOut}>
          <button type="submit" className="btn-secondary">
            Sign out / use another account
          </button>
        </form>
      </div>
    </div>
  );
}

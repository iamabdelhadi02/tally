import { redirect } from "next/navigation";
import { currentAccount } from "@/lib/service";

export const dynamic = "force-dynamic";

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ refused?: string }>;
}) {
  if (await currentAccount()) redirect("/forms");

  const { refused } = await searchParams;

  return (
    <main className="page sign-in-page">
      <div className="sign-in">
        <p className="wordmark">Tally</p>
        <h1>Sign in</h1>
        <p className="lede">Use the account you were sent.</p>
        <form className="surface" method="post" action="/sign-in">
          {refused === "password" ? <p className="alert" role="alert">Wrong password.</p> : null}
          <label>
            Email
            <input name="email" type="email" autoComplete="username" required />
          </label>
          <label>
            Password
            <input name="password" type="password" autoComplete="current-password" required />
          </label>
          <button className="btn" type="submit">
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}

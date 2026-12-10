import { redirect } from "next/navigation";
import { Wordmark } from "@/components/wordmark";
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
      <section className="brand-side">
        <div className="brand-copy">
          <Wordmark onInk />
          <p className="brand-title">One page for every question.</p>
          <p className="brand-lede">
            Sign in with the account you were sent. A Form is one scrolling page, and its public
            link works as soon as it is saved.
          </p>
        </div>
        <div className="brand-preview" aria-hidden="true">
          <div className="preview-sheet">
            <p className="preview-kicker">Contact us</p>
            <div className="preview-label">Your name</div>
            <div className="preview-field" />
            <div className="preview-label">Your message</div>
            <div className="preview-field preview-field-long" />
            <div className="preview-choice">A friend</div>
            <div className="preview-choice preview-choice-on">Web search</div>
          </div>
        </div>
      </section>
      <section className="sign-in-side">
        <div className="sign-in">
          <div className="sign-in-wordmark">
            <Wordmark />
          </div>
          <h1>Sign in</h1>
          <p className="lede">Use the account you were sent.</p>
          <form className="surface" method="post" action="/sign-in">
            {refused === "password" ? (
              <p className="alert" role="alert">
                Wrong password.
              </p>
            ) : null}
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
      </section>
    </main>
  );
}

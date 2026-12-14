import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/wordmark";
import { currentAccount } from "@/lib/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ refused?: string }>;
}) {
  if (await currentAccount()) redirect("/forms");

  const { refused } = await searchParams;
  const showError = refused === "password";

  return (
    <main className="signin-page">
      <section className="signin-brand" aria-label="About Tally">
        <div className="signin-brand-top">
          <Wordmark onInk />
        </div>

        <div className="signin-brand-body">
          <p className="signin-brand-title">
            One page for <em>every question.</em>
          </p>
          <p className="signin-brand-copy">
            Write the questions. Share one link. Read every reply in one calm place.
          </p>
        </div>

        <div className="signin-preview" aria-hidden="true">
          <div className="preview-stack">
          <div className="preview-card">
            <div className="preview-top">
              <span className="preview-label">Form preview</span>
              <span className="preview-live">
                <span className="status-dot status-dot--light" />
                Live
              </span>
            </div>
            <p className="preview-title">Contact us</p>
            <p className="preview-copy">A few quick questions so we can point you to the right person.</p>
            <div className="preview-field">
              <span>Your name</span>
              <span className="preview-input">Samira Benali</span>
            </div>
            <div className="preview-field">
              <span>How you heard about us</span>
              <span className="preview-choice is-selected">Web search</span>
              <span className="preview-choice">A friend</span>
            </div>
            <div className="preview-button">
              Send response
              <Icon name="arrow-right" />
            </div>
          </div>
          <div className="preview-receipt">
            <span className="preview-receipt-icon">
              <Icon name="check" />
            </span>
            <span>
              <strong>Response received</strong>
              <small>Samira’s answer is in your inbox.</small>
            </span>
          </div>
          </div>
        </div>
      </section>

      <section className="signin-panel" aria-labelledby="signin-title">
        <div className="signin-inner">
          <div className="signin-mobile-head">
            <Wordmark />
            <span className="signin-mobile-tagline">One page for every question.</span>
          </div>

          <p className="signin-eyebrow">Welcome back</p>
          <h1 id="signin-title" className="signin-title">
            Sign in
          </h1>
          <p className="signin-lede">Use the account you were sent to open your workspace.</p>

          <form className="signin-form" method="post" action="/sign-in">
            {showError ? (
              <p className="form-alert" role="alert">
                <Icon name="alert" />
                Wrong password.
              </p>
            ) : null}
            <label className="field-group">
              <span className="field-label">Email</span>
              <input
                className="input"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="you@example.com"
                required
                autoFocus
              />
            </label>
            <label className="field-group">
              <span className="field-label">Password</span>
              <input
                className="input"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="Your password"
                required
              />
            </label>
            <button className="btn btn-primary signin-submit" type="submit">
              Sign in
              <Icon name="arrow-right" />
            </button>
          </form>

          <p className="signin-note">
            <Icon name="lock" />
            Private workspace. No sign-up — use the account you were sent.
          </p>
        </div>
      </section>
    </main>
  );
}

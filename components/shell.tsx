import Link from "next/link";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/wordmark";
import { currentAccount } from "@/lib/service";

export async function Shell({
  children,
  width = "document",
  current,
}: {
  children: React.ReactNode;
  width?: "document" | "wide" | "book";
  current?: "page" | "section";
}) {
  const account = await currentAccount();
  const initial = (account?.email ?? "R").slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <a className="skip-link" href="#content">
        Skip to content
      </a>

      <aside className="app-rail" aria-label="Workspace account and navigation">
        <Link className="rail-brand" href="/forms" aria-label="Tally home">
          <Wordmark onInk />
        </Link>

        <div className="rail-nav-block">
          <p className="rail-label">Workspace</p>
          <nav className="rail-nav" aria-label="Workspace">
            <Link
              className="rail-link is-current"
              href="/forms"
              aria-current={current === "page" ? "page" : current === "section" ? "true" : undefined}
            >
              <Icon name="doc" />
              <span>Forms</span>
            </Link>
          </nav>
        </div>

        <p className="rail-note" aria-hidden="true">
          A calmer place to ask.
        </p>

        <div className="rail-foot">
          {account ? (
            <div className="rail-account">
              <span className="rail-avatar" aria-hidden="true">
                {initial}
              </span>
              <span className="rail-account-copy">
                <span className="rail-account-label">Signed in as</span>
                <span className="rail-account-email">{account.email}</span>
              </span>
            </div>
          ) : null}
          <form method="post" action="/sign-out">
            <button className="rail-signout" type="submit">
              <Icon name="logout" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="app-area">
        <header className="mobile-bar">
          <Link className="mobile-brand" href="/forms" aria-label="Tally home">
            <Wordmark />
          </Link>
          <div className="mobile-actions">
            <Link
              className="mobile-link"
              href="/forms"
              aria-current={current === "page" ? "page" : undefined}
            >
              <Icon name="doc" />
              Forms
            </Link>
            <form method="post" action="/sign-out">
              <button className="mobile-link mobile-signout" type="submit">
                Sign out
              </button>
            </form>
          </div>
        </header>
        <main id="content" className={`app-page app-page--${width}`}>
          {children}
        </main>
      </div>
    </div>
  );
}

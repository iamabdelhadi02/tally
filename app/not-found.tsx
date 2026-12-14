import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icon";
import { Wordmark } from "@/components/wordmark";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main className="notfound-page">
      <div className="notfound-shell">
        <header className="public-top">
          <Link className="public-brand" href="/" aria-label="Tally home">
            <Wordmark />
          </Link>
        </header>
        <section className="notfound-card">
          <span className="notfound-code" aria-hidden="true">
            404
          </span>
          <span className="notfound-icon" aria-hidden="true">
            <Icon name="doc" />
          </span>
          <h1>This page is not here.</h1>
          <p>
            The link may be mistyped, or the form it pointed to has been removed. Either way, there
            is nothing at this address now.
          </p>
          <Link className="btn btn-primary" href="/">
            Back to Tally
            <Icon name="arrow-right" />
          </Link>
        </section>
      </div>
    </main>
  );
}

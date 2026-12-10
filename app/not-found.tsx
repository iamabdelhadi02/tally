import { Wordmark } from "@/components/wordmark";

export default function NotFound() {
  return (
    <main className="page missing-page">
      <section className="sign-in-side">
        <div className="sign-in">
          <Wordmark />
          <h1>This page is not here.</h1>
        </div>
      </section>
    </main>
  );
}

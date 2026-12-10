import { Wordmark } from "@/components/wordmark";

export function Shell({
  children,
  width = "document",
}: {
  children: React.ReactNode;
  width?: "document" | "wide" | "book";
}) {
  const sheet =
    width === "wide" ? "sheet sheet-wide" : width === "book" ? "sheet sheet-book" : "sheet";
  return (
    <div className="page">
      <header className="topbar">
        <Wordmark />
        <form method="post" action="/sign-out">
          <button className="text-button" type="submit">
            Sign out
          </button>
        </form>
      </header>
      <main className={sheet}>{children}</main>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="page">
      <header className="topbar">
        <p className="wordmark">Tally</p>
        <form method="post" action="/sign-out">
          <button className="text-button" type="submit">
            Sign out
          </button>
        </form>
      </header>
      <main className="sheet">{children}</main>
    </div>
  );
}

export function Wordmark({
  onInk = false,
  className,
}: {
  onInk?: boolean;
  className?: string;
}) {
  const classes = ["wordmark", onInk ? "wordmark--on-ink" : "", className ?? ""]
    .filter(Boolean)
    .join(" ");

  return (
    <span className={classes}>
      <svg className="wordmark-mark" viewBox="0 0 30 26" aria-hidden="true" focusable="false">
        <path className="wordmark-strokes" d="M5 5.5v15M10.5 5.5v15M16 5.5v15M21.5 5.5v15" />
        <path className="wordmark-slash" d="M2.5 22L27.5 4" />
      </svg>
      <span className="wordmark-text">Tally</span>
    </span>
  );
}

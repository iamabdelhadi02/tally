import type { ReactNode } from "react";

export type IconName =
  | "mark"
  | "doc"
  | "short"
  | "long"
  | "choice"
  | "email"
  | "plus"
  | "up"
  | "down"
  | "trash"
  | "link"
  | "back";

const paths: Record<IconName, ReactNode> = {
  mark: (
    <>
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>
  ),
  doc: (
    <>
      <path d="M8 3.5h5.5L19 9v11.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 7 20.5v-15A2 2 0 0 1 9 3.5z" />
      <path d="M13.5 3.5V9H19M9.5 13h5M9.5 16.5h3.5" />
    </>
  ),
  short: <path d="M5 12h14" />,
  long: <path d="M5 8h14M5 12h14M5 16h9" />,
  choice: (
    <>
      <circle cx="12" cy="12" r="7.25" />
      <circle cx="12" cy="12" r="2.25" />
    </>
  ),
  email: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="M4 7l8 6 8-6" />
    </>
  ),
  plus: <path d="M12 6v12M6 12h12" />,
  up: <path d="M6 14l6-6 6 6" />,
  down: <path d="M6 10l6 6 6-6" />,
  trash: (
    <>
      <path d="M5 7h14" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M7 7l.8 12.2a1.5 1.5 0 0 0 1.5 1.3h5.4a1.5 1.5 0 0 0 1.5-1.3L17 7" />
    </>
  ),
  back: <path d="M14 6l-6 6 6 6" />,
  link: (
    <>
      <path d="M10 13a4 4 0 0 0 5.7.4l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.7" />
      <path d="M14 11a4 4 0 0 0-5.7-.4L6 12.9a4 4 0 0 0 5.7 5.7L13 17.3" />
    </>
  ),
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {paths[name]}
    </svg>
  );
}

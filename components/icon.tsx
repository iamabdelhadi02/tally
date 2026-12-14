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
  | "back"
  | "arrow-right"
  | "arrow-up-right"
  | "check"
  | "copy"
  | "logout"
  | "lock"
  | "alert"
  | "pencil"
  | "inbox";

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
  "arrow-right": <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  "arrow-up-right": <path d="M7 17L17 7M8.5 7H17v8.5" />,
  check: <path d="M5 12.5l4.25 4.25L19 7" />,
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="2" />
      <path d="M15.5 8.5V6a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2.5" />
    </>
  ),
  logout: (
    <>
      <path d="M9.5 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3.5" />
      <path d="M16 16.5l4.5-4.5L16 7.5M20.5 12H9.5" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14.5v2" />
    </>
  ),
  alert: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 8v4.5M12 16h.01" />
    </>
  ),
  pencil: (
    <>
      <path d="M4 20l4.2-.9L19 8.3a2.1 2.1 0 0 0 0-3l-.3-.3a2.1 2.1 0 0 0-3 0L4.9 15.8 4 20z" />
      <path d="M14.5 6.2l3.3 3.3" />
    </>
  ),
  inbox: (
    <>
      <path d="M4 13.5L6.4 5.7A2 2 0 0 1 8.3 4.3h7.4a2 2 0 0 1 1.9 1.4L20 13.5v4.2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4.2z" />
      <path d="M4 13.5h4.5l1.2 2.2h4.6l1.2-2.2H20" />
    </>
  ),
};

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : "icon"}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {paths[name]}
    </svg>
  );
}

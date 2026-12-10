import { Icon } from "@/components/icon";

export function Wordmark({ onInk = false }: { onInk?: boolean }) {
  return (
    <p className={onInk ? "wordmark wordmark-on-ink" : "wordmark"}>
      <Icon name="mark" />
      Tally
    </p>
  );
}

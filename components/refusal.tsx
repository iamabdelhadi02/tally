import { Icon } from "@/components/icon";

export function RefusalAlert({ message }: { message: string }) {
  return (
    <p className="form-alert" role="alert">
      <Icon name="alert" />
      <span>{message}</span>
    </p>
  );
}

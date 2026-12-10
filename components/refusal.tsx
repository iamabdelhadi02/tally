export function RefusalAlert({ message }: { message: string }) {
  return (
    <p className="alert editor-alert" role="alert">
      {message}
    </p>
  );
}

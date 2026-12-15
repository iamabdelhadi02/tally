import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { RefusalAlert } from "@/components/refusal";
import { Shell } from "@/components/shell";
import { editRefusals, isEditRefusal } from "@/lib/editing";
import { currentAccount } from "@/lib/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Create a Form" };

export default async function NewFormPage({
  searchParams,
}: {
  searchParams: Promise<{ refused?: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { refused } = await searchParams;
  const showError = isEditRefusal(refused) && refused === editRefusals.title;

  return (
    <Shell width="document" current="section">
      <header className="page-head page-head--stack">
        <div className="page-head-main">
          <h1 className="page-title">Create a Form</h1>
          <p className="page-lede">Start with a title. You’ll add the questions next.</p>
        </div>
      </header>

      <form className="paper-card create-form" method="post" action="/forms/create" noValidate>
        {showError ? <RefusalAlert message="A Form needs a title." /> : null}
        <label className="field-group">
          <span className="field-label">Form title</span>
          <input
            className="input input--title"
            name="title"
            type="text"
            autoComplete="off"
            placeholder="e.g. Contact us"
            autoFocus
            aria-invalid={showError || undefined}
            aria-describedby={showError ? "create-title-error" : undefined}
          />
        </label>
        {showError ? (
          <span id="create-title-error" className="sr-only">
            A Form needs a title.
          </span>
        ) : null}
        <div className="form-actions">
          <button className="btn btn-primary" type="submit">
            Save Form
            <Icon name="arrow-right" />
          </button>
          <Link className="btn btn-quiet" href="/forms">
            Cancel
          </Link>
        </div>
      </form>

      <p className="form-hint">
        <Icon name="pencil" />
        You can rename it, add questions and share its public link as soon as it is saved.
      </p>
    </Shell>
  );
}

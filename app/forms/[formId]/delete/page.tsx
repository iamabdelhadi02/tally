import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { Shell } from "@/components/shell";
import { currentAccount, readFormHeader } from "@/lib/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Delete form" };

export default async function DeleteFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { formId } = await params;
  const form = readFormHeader(formId);
  if (!form) notFound();

  return (
    <Shell width="document" current="section">
      <header className="page-head page-head--stack">
        <div className="page-head-main">
          <h1 className="page-title">Delete this Form?</h1>
          <p className="page-lede">This is the one action here that can’t be undone.</p>
        </div>
      </header>

      <section className="confirm-surface paper-card" aria-label="Confirm deletion">
        <span className="danger-icon" aria-hidden="true">
          <Icon name="trash" />
        </span>
        <p className="confirm-copy">
          Delete &ldquo;{form.title}&rdquo;? Its Questions, Submissions and its public link will be
          gone. This cannot be undone.
        </p>
        <div className="confirm-actions">
          <form method="post" action={`/forms/${form.id}/delete/confirm`}>
            <button className="btn btn-danger" type="submit">
              <Icon name="trash" />
              Delete Form
            </button>
          </form>
          <Link className="btn btn-secondary confirm-cancel" href="/forms">
            Cancel
          </Link>
        </div>
      </section>
    </Shell>
  );
}

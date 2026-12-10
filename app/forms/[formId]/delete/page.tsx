import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentAccount, readForm } from "@/lib/service";

export const dynamic = "force-dynamic";

export default async function DeleteFormPage({
  params,
}: {
  params: Promise<{ formId: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { formId } = await params;
  const form = readForm(formId);
  if (!form) notFound();

  return (
    <Shell>
      <h1>Delete this Form?</h1>
      <div className="surface confirm-surface">
        <p>
          Delete &ldquo;{form.title}&rdquo;? Its Questions, Submissions and its public link will be
          gone. This cannot be undone.
        </p>
        <div className="confirm-actions">
          <form method="post" action={`/forms/${form.id}/delete/confirm`}>
            <button className="btn btn-danger" type="submit">
              Delete Form
            </button>
          </form>
          <Link className="btn-secondary confirm-cancel" href="/forms">
            Cancel
          </Link>
        </div>
      </div>
    </Shell>
  );
}

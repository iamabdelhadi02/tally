import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentAccount, listForms } from "@/lib/service";

export const dynamic = "force-dynamic";

export default async function FormsPage() {
  if (!(await currentAccount())) redirect("/");

  const forms = listForms();

  return (
    <Shell>
      <div className="list-heading">
        <h1>Forms</h1>
        <Link className="btn btn-link" href="/forms/new">
          Create a Form
        </Link>
      </div>
      <ul className="form-list" aria-label="Form list">
        {forms.map((form) => (
          <li className="form-row" key={form.id}>
            <Link
              className="form-row-link"
              id={`form-title-${form.id}`}
              href={`/forms/${form.id}`}
            >
              {form.title}
            </Link>
            <Link
              className="delete-form-link"
              href={`/forms/${form.id}/delete`}
              aria-describedby={`form-title-${form.id}`}
            >
              Delete
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { Shell } from "@/components/shell";
import { currentAccount, listForms } from "@/lib/service";

export const dynamic = "force-dynamic";

export default async function FormsPage() {
  if (!(await currentAccount())) redirect("/");

  const forms = listForms();

  return (
    <Shell width="wide">
      <div className="list-heading">
        <div>
          <h1 className="display-title">Forms</h1>
          <p className="lede list-lede">Open a Form to edit the document, or start a new one.</p>
        </div>
        <Link className="btn btn-link" href="/forms/new">
          <Icon name="plus" />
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
              <span className="form-mark">
                <Icon name="doc" />
              </span>
              <span className="form-row-title">{form.title}</span>
            </Link>
            <Link
              className="delete-form-link"
              href={`/forms/${form.id}/delete`}
              aria-describedby={`form-title-${form.id}`}
            >
              <Icon name="trash" />
              Delete
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

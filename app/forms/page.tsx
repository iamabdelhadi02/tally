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
      <h1>Forms</h1>
      <ul className="form-list" aria-label="Form list">
        {forms.map((form) => (
          <li key={form.id}>
            <Link className="form-row" href={`/forms/${form.id}`}>
              {form.title}
            </Link>
          </li>
        ))}
      </ul>
    </Shell>
  );
}

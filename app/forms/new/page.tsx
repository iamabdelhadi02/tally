import Link from "next/link";
import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentAccount } from "@/lib/service";

export const dynamic = "force-dynamic";

export default async function NewFormPage({
  searchParams,
}: {
  searchParams: Promise<{ refused?: string }>;
}) {
  if (!(await currentAccount())) redirect("/");

  const { refused } = await searchParams;

  return (
    <Shell>
      <Link className="back-link" href="/forms">
        Forms
      </Link>
      <h1>Create a Form</h1>
      <form className="surface editor-form" method="post" action="/forms/create" noValidate>
        {refused === "title" ? (
          <p className="alert" role="alert">
            A Form needs a title.
          </p>
        ) : null}
        <label>
          Form title
          <input className="field" name="title" type="text" autoComplete="off" />
        </label>
        <button className="btn" type="submit">
          Save Form
        </button>
      </form>
    </Shell>
  );
}

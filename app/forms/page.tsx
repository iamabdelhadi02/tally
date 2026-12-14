import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Icon } from "@/components/icon";
import { Shell } from "@/components/shell";
import { currentAccount, listForms } from "@/lib/service";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Forms" };

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function formatDay(iso: string) {
  const date = new Date(iso);
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`;
}

export default async function FormsPage() {
  if (!(await currentAccount())) redirect("/");

  const forms = listForms();
  const submissionCount = forms.reduce((total, form) => total + form.submissionCount, 0);

  return (
    <Shell width="wide" current="page">
      <header className="page-head">
        <div className="page-head-main">
          <h1 className="page-title">Forms</h1>
          <p className="page-lede">
            Write a form, share its link, and read the replies in one calm place.
          </p>
        </div>
        <Link className="btn btn-primary" href="/forms/new">
          <Icon name="plus" />
          Create a Form
        </Link>
      </header>

      {forms.length > 0 ? (
        <p className="list-meta" aria-label="Workspace totals">
          <span>
            <strong>{forms.length}</strong> {forms.length === 1 ? "form" : "forms"}
          </span>
          <span className="meta-dot" aria-hidden="true" />
          <span>
            <strong>{submissionCount}</strong>{" "}
            {submissionCount === 1 ? "submission" : "submissions"}
          </span>
        </p>
      ) : null}

      <ul className="form-list" aria-label="Form list">
        {forms.map((form) => (
          <li className="form-card" key={form.id}>
            <Link
              className="form-card-main"
              href={`/forms/${form.id}`}
              aria-label={form.title}
            >
              <span className="form-mark" aria-hidden="true">
                <Icon name="doc" />
              </span>
              <span className="form-copy">
                <span className="form-name" id={`form-title-${form.id}`}>
                  {form.title}
                </span>
                <span className="form-path">
                  <span className="status-dot" aria-hidden="true" />
                  <span>Live</span>
                  <span className="path-sep" aria-hidden="true">
                    ·
                  </span>
                  <span className="form-path-url">/f/{form.id}</span>
                </span>
              </span>
              <span className="form-counts">
                <span className="form-count">
                  <strong>{form.submissionCount}</strong>{" "}
                  {form.submissionCount === 1 ? "submission" : "submissions"}
                </span>
                <span className="form-last">
                  {form.lastSubmissionAt
                    ? `Last reply ${formatDay(form.lastSubmissionAt)}`
                    : "No replies yet"}
                </span>
              </span>
              <span className="form-go" aria-hidden="true">
                <Icon name="arrow-right" />
              </span>
            </Link>
            <Link
              className="form-delete"
              href={`/forms/${form.id}/delete`}
              aria-label="Delete"
              aria-describedby={`form-title-${form.id}`}
            >
              <Icon name="trash" />
              <span>Delete</span>
            </Link>
          </li>
        ))}
      </ul>

      {forms.length === 0 ? (
        <div className="empty-panel empty-panel--center">
          <span className="empty-icon" aria-hidden="true">
            <Icon name="doc" />
          </span>
          <h2>No forms yet.</h2>
          <p>Use Create a Form to make your first page. It takes one title to begin.</p>
        </div>
      ) : (
        <section className="forms-guide" aria-label="How Tally works">
          <div className="guide-step">
            <span className="guide-number" aria-hidden="true">
              01
            </span>
            <div>
              <p className="guide-title">Write</p>
              <p className="guide-copy">Order the questions on one page, exactly as they should read.</p>
            </div>
          </div>
          <div className="guide-step">
            <span className="guide-number" aria-hidden="true">
              02
            </span>
            <div>
              <p className="guide-title">Share</p>
              <p className="guide-copy">Every saved form has a public link that is live at once.</p>
            </div>
          </div>
          <div className="guide-step">
            <span className="guide-number" aria-hidden="true">
              03
            </span>
            <div>
              <p className="guide-title">Read</p>
              <p className="guide-copy">Submissions arrive newest first, with every answer intact.</p>
            </div>
          </div>
        </section>
      )}
    </Shell>
  );
}

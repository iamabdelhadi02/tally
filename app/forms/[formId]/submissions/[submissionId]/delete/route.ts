import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; submissionId: string }> },
) {
  const { formId, submissionId } = await params;
  return handleEdit(request, { kind: "deleteSubmission", formId, submissionId });
}

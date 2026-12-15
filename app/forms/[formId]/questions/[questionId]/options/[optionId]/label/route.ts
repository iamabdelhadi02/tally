import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; questionId: string; optionId: string }> },
) {
  const { formId, questionId, optionId } = await params;
  return handleEdit(request, { kind: "updateOptionLabel", formId, questionId, optionId });
}

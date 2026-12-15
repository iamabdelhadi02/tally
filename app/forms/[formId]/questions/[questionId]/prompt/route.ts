import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; questionId: string }> },
) {
  const { formId, questionId } = await params;
  return handleEdit(request, { kind: "updateQuestionPrompt", formId, questionId });
}

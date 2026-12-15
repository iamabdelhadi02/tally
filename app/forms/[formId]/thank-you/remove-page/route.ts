import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string }> },
) {
  const { formId } = await params;
  return handleEdit(request, { kind: "removeThankYouPage", formId });
}

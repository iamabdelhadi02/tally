import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ formId: string; blockId: string }> },
) {
  const { formId, blockId } = await params;
  return handleEdit(request, { kind: "removeThankYouBlock", formId, blockId });
}

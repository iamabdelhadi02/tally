import { handleEdit } from "@/lib/editing";

export const runtime = "nodejs";

export async function POST(request: Request) {
  return handleEdit(request, { kind: "createForm" });
}

import { revalidateTag } from "next/cache";

export async function POST(request: Request) {
  const events = (await request.json()) as Array<{ objectId?: number }>;
  for (const evt of events) {
    revalidateTag(`contact:${evt.objectId ?? "all"}`);
  }
  return Response.json({ ok: true });
}

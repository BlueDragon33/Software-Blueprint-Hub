import { timingSafeEqual } from "node:crypto";
import { operatingPublicationSourceDigest } from "@blueprint-os/application";
import { getBlueprintServerRuntime, hasD1WorkerRuntime } from "../../../../src/server/runtime";

const headers = { "Cache-Control": "private, no-store" };

function authorized(request: Request) {
  const expected = process.env.CONSTITUTION_SOURCE_ADMISSION_READ_TOKEN;
  const supplied = request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{32,128})$/)?.[1];
  if (!expected || !supplied || expected.length !== supplied.length ||
      !/^[A-Za-z0-9_-]{32,128}$/.test(expected)) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(supplied));
}

export async function GET(request: Request): Promise<Response> {
  if (!hasD1WorkerRuntime() || !authorized(request)) return new Response(null, { status: 404, headers });
  const revision = new URL(request.url).searchParams.get("revision") ?? "";
  if (!/^[a-f0-9]{40}$/.test(revision)) return new Response(null, { status: 400, headers });
  try {
    const source = await getBlueprintServerRuntime().constitutionPublication.operatingSource?.read(revision);
    if (!source) return new Response(null, { status: 404, headers });
    return Response.json({ source, digest: operatingPublicationSourceDigest(source) }, { headers });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}

import type { CourseworkProofReader } from "./coursework-workpackage-store.mjs";
/** Server-owned Cloudflare service binding; an HTTP URL is not accepted. */
export interface CourseworkPrivateBinding {
  fetch(request: Request): Promise<Response>;
}
export function createCourseworkPrivateProofReader(binding?: CourseworkPrivateBinding | null): CourseworkProofReader | null;

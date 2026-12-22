export type NavRoundMode = "ONE_ROUND" | "TWO_ROUNDS" | "FINISH_PRODUCT";
export function executionDirectionInstruction(mode: NavRoundMode | "ONE_STEP" | "ONE_PACKAGE" | "UNTIL_REQUIRED_GATE"): string;

export function restoreNavHandoffDraft(raw: string | null, revisionBinding: string, maxDraftLength?: number): {
  draft: {
    mode: NavRoundMode;
    purpose: "CREATE" | "IMPROVE" | "FIX";
    requirements: string;
    workPackageId: string;
    generated: boolean;
    text: string;
    reviewed: boolean;
    stale: boolean;
  };
  changed: boolean;
} | null;

export function resolveNavRequirements(raw: string, suggestion: string): string;

export function retainNavDraftAfterScopeEdit<T extends NonNullable<ReturnType<typeof restoreNavHandoffDraft>>["draft"]>(current: T, patch: Partial<Pick<T, "mode"|"purpose"|"requirements"|"workPackageId">>): T;

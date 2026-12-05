export type NavRoundMode = "ONE_ROUND" | "TWO_ROUNDS" | "FINISH_PRODUCT";
export function executionDirectionInstruction(mode: NavRoundMode | "ONE_STEP" | "ONE_PACKAGE" | "UNTIL_REQUIRED_GATE"): string;

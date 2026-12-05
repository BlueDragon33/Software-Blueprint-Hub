export interface AmIntakeBinding {
  readonly repository: "BlueDragon33/Application-Management";
  readonly projectId: "project:application-management";
  readonly profileId: "profile:application-management";
  readonly blueprintLevel: "B4";
}
export function amIntakeBinding(repositories: readonly { readonly repository: string; readonly projectId: string; readonly blueprintLevel: string; readonly branch: string }[]): AmIntakeBinding;
export function amIntakeRegistrySnapshot(rows: readonly { readonly projectId: string; readonly profileId: string; readonly name: string; readonly recordVersion: number; readonly updatedAt: string }[], binding: AmIntakeBinding): string;
export function assertAmIntakeReconciliation(reference: unknown, confirmed: unknown): void;
export function assertAmIntakeEmpty(profile: unknown, work: readonly unknown[], gates: readonly unknown[]): void;
export function assertAmIntakeConfirmation(expected: unknown, actual: string, reviewedIdentity: unknown): void;

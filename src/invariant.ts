export const name = 'arch-tutor-invariant'

export function install(): void {
  // No runtime invariants: arch-tutor is a read-only visualization tool.
  // It does not mutate dsh state, sessions, or configuration.
}

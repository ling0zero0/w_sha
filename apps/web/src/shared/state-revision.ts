export function isRevisionCurrent(current: number | null | undefined, incoming: number): boolean {
  return current === null || current === undefined || incoming >= current;
}

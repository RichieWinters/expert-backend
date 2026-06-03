export type PandaMatchStatus =
  | 'not_started'
  | 'running'
  | 'finished'
  | 'canceled'
  | 'postponed';

export const BETTABLE_PANDA_STATUSES: PandaMatchStatus[] = [
  'not_started',
  'running',
];

export function isBettablePandaStatus(status: string): boolean {
  return (BETTABLE_PANDA_STATUSES as readonly string[]).includes(status);
}

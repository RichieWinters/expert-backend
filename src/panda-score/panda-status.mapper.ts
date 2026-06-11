export type PandaMatchStatus =
  | 'not_started'
  | 'running'
  | 'finished'
  | 'canceled'
  | 'postponed';

export const ALL_PANDA_STATUSES: readonly PandaMatchStatus[] = [
  'not_started',
  'running',
  'finished',
  'canceled',
  'postponed',
];

export const BETTABLE_PANDA_STATUSES: PandaMatchStatus[] = [
  'not_started',
  'running',
];

export function isPandaMatchStatus(value: string): value is PandaMatchStatus {
  return (ALL_PANDA_STATUSES as readonly string[]).includes(value);
}

export function isBettablePandaStatus(status: string): boolean {
  return (BETTABLE_PANDA_STATUSES as readonly string[]).includes(status);
}

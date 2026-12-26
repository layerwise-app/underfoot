import type { Role } from './types';

export type Capability = 'animals' | 'requests' | 'shifts' | 'people' | 'any';

const CAN: Record<Role, ReadonlySet<Capability>> = {
  owner: new Set(['any', 'animals', 'requests', 'shifts', 'people']),
  staff: new Set(['any', 'animals', 'requests']),
  lead: new Set(['any', 'shifts'])
};

export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Owner',
  staff: 'Staff',
  lead: 'Shift lead'
};

export function can(role: Role, capability: Capability): boolean {
  return CAN[role].has(capability);
}

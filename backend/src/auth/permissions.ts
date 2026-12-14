/**
 * Role-based access control.
 * Each role is granted a set of permissions; routes declare the permission they need.
 */
export const ROLES = [
  'SUPER_ADMIN',
  'SALES_EXEC',
  'SALES_MGR',
  'INVENTORY_MGR',
  'WAREHOUSE_MGR',
  'PURCHASE_MGR',
  'FINANCE',
  'APPROVER',
  'PRODUCTION_MGR',
  'SERVICE_MGR',
  'HR_MGR',
] as const;
export type Role = (typeof ROLES)[number];

export const PERMISSIONS = [
  'masters:read',
  'masters:write',
  'sales:read',
  'sales:write',
  'sales:approve',
  'inventory:read',
  'inventory:write',
  'procurement:read',
  'procurement:write',
  'fulfilment:read',
  'fulfilment:write',
  'finance:read',
  'finance:write',
  'approvals:action',
  'reports:read',
  'accounts:read',
  'production:read',
  'production:write',
  'service:read',
  'service:write',
  'hr:read',
  'hr:write',
  'settings:write',
  'users:manage',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

const READ_ALL: Permission[] = [
  'masters:read',
  'sales:read',
  'inventory:read',
  'procurement:read',
  'fulfilment:read',
  'finance:read',
  'reports:read',
  'production:read',
  'service:read',
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  SUPER_ADMIN: [...PERMISSIONS],
  SALES_EXEC: [...READ_ALL, 'sales:write', 'service:write'],
  SALES_MGR: [...READ_ALL, 'sales:write', 'sales:approve', 'masters:write', 'approvals:action', 'service:write'],
  INVENTORY_MGR: [...READ_ALL, 'inventory:write', 'masters:write', 'production:write'],
  WAREHOUSE_MGR: [...READ_ALL, 'inventory:write', 'fulfilment:write', 'procurement:write'],
  PURCHASE_MGR: [...READ_ALL, 'procurement:write', 'masters:write'],
  FINANCE: [...READ_ALL, 'finance:write', 'accounts:read', 'hr:read'],
  APPROVER: [...READ_ALL, 'approvals:action', 'sales:approve', 'accounts:read'],
  PRODUCTION_MGR: [...READ_ALL, 'production:write', 'inventory:write', 'procurement:write'],
  SERVICE_MGR: [...READ_ALL, 'service:write', 'masters:write'],
  HR_MGR: [...READ_ALL, 'hr:read', 'hr:write'],
};

export function permissionsFor(role: string): Permission[] {
  return ROLE_PERMISSIONS[role as Role] ?? [];
}

export function can(role: string, permission: Permission): boolean {
  return permissionsFor(role).includes(permission);
}

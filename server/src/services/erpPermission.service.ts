import { Response, NextFunction } from 'express';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';

export type ErpAction =
  | 'VIEW'
  | 'CREATE'
  | 'EDIT'
  | 'SUBMIT'
  | 'APPROVE'
  | 'REJECT'
  | 'POST'
  | 'REVERSE'
  | 'EXPORT'
  | 'CONFIGURE'
  | 'ARCHIVE';

export interface ErpModuleDefinition {
  moduleKey: string;
  moduleName: string;
  category:
    | 'OVERVIEW'
    | 'COOPERATIVE'
    | 'FINANCE'
    | 'HR'
    | 'SUPPLY_CHAIN'
    | 'SALES'
    | 'MANUFACTURING'
    | 'OPERATIONS'
    | 'INTELLIGENCE'
    | 'ADMIN';
  status: 'ACTIVE' | 'PLANNED';
  route: string;
  wave: string;
  coreRequired?: boolean;
}

export const ERP_MODULE_REGISTRY: ErpModuleDefinition[] = [
  { moduleKey: 'EXECUTIVE_OVERVIEW', moduleName: 'Executive ERP Overview', category: 'OVERVIEW', status: 'ACTIVE', route: '/erp/dashboard', wave: 'Wave 1', coreRequired: true },
  { moduleKey: 'APPROVALS', moduleName: 'Workflow & Approval Center', category: 'OVERVIEW', status: 'ACTIVE', route: '/erp/approvals', wave: 'Wave 1', coreRequired: true },
  { moduleKey: 'PROJECTS_TASKS', moduleName: 'Project & Task Management', category: 'OPERATIONS', status: 'ACTIVE', route: '/erp/tasks', wave: 'Wave 1' },
  { moduleKey: 'COOPERATIVE_GOVERNANCE', moduleName: 'Cooperative Administration & Governance', category: 'COOPERATIVE', status: 'ACTIVE', route: '/erp/members', wave: 'Wave 1', coreRequired: true },
  { moduleKey: 'FINANCE', moduleName: 'Finance & Accounting (GL/AP/AR)', category: 'FINANCE', status: 'ACTIVE', route: '/erp/finance-gl', wave: 'Wave 2' },
  { moduleKey: 'HR', moduleName: 'Human Resource Management', category: 'HR', status: 'PLANNED', route: '/erp/hr-payroll', wave: 'Wave 4' },
  { moduleKey: 'PAYROLL', moduleName: 'Payroll Management', category: 'HR', status: 'PLANNED', route: '/erp/hr-payroll', wave: 'Wave 4' },
  { moduleKey: 'SUPPLY_CHAIN', moduleName: 'Supply Chain Control Tower', category: 'SUPPLY_CHAIN', status: 'ACTIVE', route: '/erp/supply-chain', wave: 'Wave 3' },
  { moduleKey: 'PROCUREMENT', moduleName: 'Procurement & Supplier Management', category: 'SUPPLY_CHAIN', status: 'ACTIVE', route: '/erp/procurement', wave: 'Wave 3' },
  { moduleKey: 'INVENTORY', moduleName: 'Inventory Management', category: 'SUPPLY_CHAIN', status: 'ACTIVE', route: '/erp/inventory', wave: 'Wave 2' },
  { moduleKey: 'WAREHOUSE', moduleName: 'Warehouse Management System', category: 'SUPPLY_CHAIN', status: 'ACTIVE', route: '/erp/inventory', wave: 'Wave 3' },
  { moduleKey: 'LOGISTICS', moduleName: 'Logistics & Transportation', category: 'SUPPLY_CHAIN', status: 'ACTIVE', route: '/erp/logistics', wave: 'Wave 3' },
  { moduleKey: 'SALES', moduleName: 'Sales & Distribution', category: 'SALES', status: 'ACTIVE', route: '/erp/sales-crm', wave: 'Wave 3' },
  { moduleKey: 'CRM', moduleName: 'Customer Relationship Management', category: 'SALES', status: 'ACTIVE', route: '/erp/sales-crm', wave: 'Wave 3' },
  { moduleKey: 'MANUFACTURING', moduleName: 'Manufacturing & Production Planning', category: 'MANUFACTURING', status: 'PLANNED', route: '/erp/manufacturing', wave: 'Wave 4' },
  { moduleKey: 'MRP', moduleName: 'Material Requirements Planning', category: 'MANUFACTURING', status: 'PLANNED', route: '/erp/manufacturing', wave: 'Wave 4' },
  { moduleKey: 'QUALITY', moduleName: 'Quality Management System', category: 'MANUFACTURING', status: 'PLANNED', route: '/erp/manufacturing', wave: 'Wave 4' },
  { moduleKey: 'ASSETS', moduleName: 'Asset & Maintenance Management', category: 'OPERATIONS', status: 'PLANNED', route: '/erp/assets-projects', wave: 'Wave 5' },
  { moduleKey: 'DOCUMENTS', moduleName: 'Document Management System', category: 'OPERATIONS', status: 'ACTIVE', route: '/erp/documents', wave: 'Wave 1' },
  { moduleKey: 'BI_ANALYTICS', moduleName: 'Business Intelligence & Analytics', category: 'INTELLIGENCE', status: 'PLANNED', route: '/erp/bi-reports', wave: 'Wave 5' },
  { moduleKey: 'REPORTS', moduleName: 'Reports & Compliance', category: 'INTELLIGENCE', status: 'ACTIVE', route: '/erp/financials', wave: 'Wave 1' },
  { moduleKey: 'AI_INTELLIGENCE', moduleName: 'AI-Powered Enterprise Intelligence', category: 'INTELLIGENCE', status: 'ACTIVE', route: '/erp/dashboard', wave: 'Wave 1' },
  { moduleKey: 'NOTIFICATIONS', moduleName: 'Notifications & Communication', category: 'ADMIN', status: 'ACTIVE', route: '/erp/dashboard', wave: 'Wave 1', coreRequired: true },
  { moduleKey: 'ADMIN_CONFIG', moduleName: 'ERP Administration & Configuration', category: 'ADMIN', status: 'ACTIVE', route: '/erp/governance-admin', wave: 'Wave 1', coreRequired: true },
];

export const ERP_ROLE_CATALOG: { role: string; label: string; defaultPermissions: string[] }[] = [
  { role: 'COOPERATIVE_ADMIN', label: 'Cooperative Administrator', defaultPermissions: ['*:*'] },
  { role: 'EXECUTIVE_MANAGER', label: 'Executive Manager', defaultPermissions: ['*:VIEW', '*:APPROVE', '*:EXPORT'] },
  { role: 'FINANCE_OFFICER', label: 'Finance Officer', defaultPermissions: ['FINANCE:*', 'REPORTS:*', 'APPROVALS:VIEW', 'APPROVALS:APPROVE'] },
  { role: 'SUPPLY_CHAIN_MANAGER', label: 'Supply Chain Manager', defaultPermissions: ['SUPPLY_CHAIN:*', 'PROCUREMENT:*', 'INVENTORY:*', 'WAREHOUSE:*', 'LOGISTICS:*'] },
  { role: 'HR_MANAGER', label: 'HR Manager', defaultPermissions: ['HR:*', 'PAYROLL:VIEW', 'APPROVALS:VIEW', 'APPROVALS:APPROVE'] },
  { role: 'AUDITOR', label: 'Auditor', defaultPermissions: ['*:VIEW', '*:EXPORT', 'ADMIN_CONFIG:VIEW'] },
  { role: 'COOPERATIVE_MEMBER', label: 'Cooperative Member', defaultPermissions: ['EXECUTIVE_OVERVIEW:VIEW', 'PROJECTS_TASKS:VIEW', 'APPROVALS:VIEW', 'APPROVALS:SUBMIT', 'DOCUMENTS:VIEW'] },
  { role: 'READ_ONLY_VIEWER', label: 'Read-Only Viewer', defaultPermissions: ['*:VIEW'] },
];

export class OrganizationAccessError extends Error {
  status: number;
  constructor(message: string, status = 403) {
    super(message);
    this.status = status;
  }
}

export const getUserRoleNames = (user: any): string[] => {
  if (!user) return [];
  const roleSet = new Set<string>();
  if (user.intendedRole) roleSet.add(user.intendedRole);
  if (Array.isArray(user.userRoles)) {
    user.userRoles.forEach((ur: any) => {
      if (ur?.role?.name) roleSet.add(ur.role.name);
    });
  }
  return Array.from(roleSet);
};

/**
 * Resolves the authorized Cooperative ID for a user with strict multi-organization isolation.
 * Non-SUPER_ADMIN users can ONLY access cooperatives where they hold an ACTIVE Member record.
 */
export const resolveAuthorizedCooperativeId = async (
  user: any,
  requestedCoopId?: string
): Promise<string> => {
  const roles = getUserRoleNames(user);
  const isSuperAdmin = roles.includes('SUPER_ADMIN');

  if (isSuperAdmin) {
    if (requestedCoopId) {
      const target = await prisma.cooperative.findUnique({ where: { id: requestedCoopId } });
      if (!target) throw new OrganizationAccessError('Requested cooperative organization not found.', 404);
      return target.id;
    }
    const firstCoop = await prisma.cooperative.findFirst();
    if (!firstCoop) throw new OrganizationAccessError('No cooperative organization registered.', 404);
    return firstCoop.id;
  }

  const memberships = await prisma.member.findMany({
    where: { userId: user.id, status: 'ACTIVE' },
    select: { cooperativeId: true },
  });

  if (memberships.length === 0) {
    throw new OrganizationAccessError(
      'Organization access denied: Your account is not an active member of any cooperative.',
      403
    );
  }

  if (requestedCoopId) {
    const match = memberships.find((m) => m.cooperativeId === requestedCoopId);
    if (!match) {
      throw new OrganizationAccessError(
        'Forbidden: Cross-organization data access is not permitted.',
        403
      );
    }
    return match.cooperativeId;
  }

  return memberships[0].cooperativeId;
};

/**
 * Pure permission evaluation helper (unit-testable without DB).
 */
export const evaluatePermissionList = (
  permissions: string[],
  moduleKey: string,
  action: ErpAction
): boolean => {
  if (permissions.includes('*:*') || permissions.includes(`*:${action}`)) return true;
  if (permissions.includes(`${moduleKey}:*`) || permissions.includes(`${moduleKey}:${action}`)) {
    return true;
  }
  return false;
};

export const checkUserErpPermission = async (
  user: any,
  cooperativeId: string,
  moduleKey: string,
  action: ErpAction
): Promise<boolean> => {
  const roles = getUserRoleNames(user);
  if (roles.includes('SUPER_ADMIN') || roles.includes('COOPERATIVE_ADMIN')) {
    return true;
  }

  try {
    const assignments = await prisma.erpRoleAssignment.findMany({
      where: {
        userId: user.id,
        cooperativeId,
        isActive: true,
      },
    });

    for (const a of assignments) {
      const perms: string[] = JSON.parse(a.permissionsJson || '[]');
      if (evaluatePermissionList(perms, moduleKey, action)) {
        return true;
      }
    }
  } catch {
    // If ErpRoleAssignment table is pending migration, fall back to base role matrix
  }

  if (roles.includes('COOPERATIVE_MEMBER')) {
    const memberDefaults =
      ERP_ROLE_CATALOG.find((r) => r.role === 'COOPERATIVE_MEMBER')?.defaultPermissions || [];
    return evaluatePermissionList(memberDefaults, moduleKey, action);
  }

  return false;
};

export const isModuleEnabledForCoop = async (
  cooperativeId: string,
  moduleKey: string
): Promise<boolean> => {
  const def = ERP_MODULE_REGISTRY.find((m) => m.moduleKey === moduleKey);
  if (def?.coreRequired) return true;

  try {
    const config = await prisma.organizationModuleConfig.findUnique({
      where: {
        cooperativeId_moduleKey: { cooperativeId, moduleKey },
      },
      select: { isEnabled: true },
    });
    return config ? config.isEnabled : true;
  } catch {
    // Allow fallback when Wave 1 OrganizationModuleConfig table is not yet migrated
    return true;
  }
};

export const requireErpPermission = (moduleKey: string, action: ErpAction) => {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }

      const requestedCoopId = req.headers['x-cooperative-id']
        ? String(req.headers['x-cooperative-id'])
        : undefined;
      const coopId = await resolveAuthorizedCooperativeId(req.user, requestedCoopId);

      // Enforce organization-level module enablement (except when configuring modules themselves)
      if (moduleKey !== 'ADMIN_CONFIG') {
        const enabled = await isModuleEnabledForCoop(coopId, moduleKey);
        if (!enabled) {
          res.status(403).json({
            error: `Module "${moduleKey}" is disabled for this organization.`,
            moduleKey,
            moduleDisabled: true,
          });
          return;
        }
      }

      const allowed = await checkUserErpPermission(req.user, coopId, moduleKey, action);

      if (!allowed) {
        res.status(403).json({
          error: `Forbidden: Missing ${moduleKey}:${action} permission in this organization.`,
          moduleKey,
          action,
        });
        return;
      }

      (req as any).cooperativeId = coopId;
      next();
    } catch (err: any) {
      res.status(err.status || 403).json({ error: err.message || 'Organization authorization failed.' });
    }
  };
};

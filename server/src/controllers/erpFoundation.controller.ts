import { Response } from 'express';
import prisma from '../prisma/client';
import { AuthenticatedRequest } from '../middleware/auth';
import {
  ERP_MODULE_REGISTRY,
  ERP_ROLE_CATALOG,
  getUserRoleNames,
  resolveAuthorizedCooperativeId,
} from '../services/erpPermission.service';
import { recordAuditLog } from '../services/audit.service';
import { createUserNotification } from '../utils/notifications';

const getCoopIdFromReq = async (req: AuthenticatedRequest): Promise<string> => {
  if ((req as any).cooperativeId) return (req as any).cooperativeId;
  const requested = req.headers['x-cooperative-id']
    ? String(req.headers['x-cooperative-id'])
    : undefined;
  return resolveAuthorizedCooperativeId(req.user, requested);
};

const isMissingTableError = (err: any): boolean => {
  return err?.code === 'P2021' || String(err?.message || '').includes('does not exist');
};

// 1. Organization Overview + Branches + Departments + Module Configs
export const getOrganizationFoundation = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);

    const [cooperative, departments] = await Promise.all([
      prisma.cooperative.findUnique({ where: { id: coopId } }),
      prisma.department.findMany({
        where: { cooperativeId: coopId },
        include: { _count: { select: { members: true } } },
        orderBy: { name: 'asc' },
      }),
    ]);

    let branches: any[] = [];
    let dbModuleConfigs: any[] = [];
    let migrationPending = false;

    try {
      [branches, dbModuleConfigs] = await Promise.all([
        prisma.branch.findMany({
          where: { cooperativeId: coopId },
          orderBy: [{ isHeadOffice: 'desc' }, { name: 'asc' }],
        }),
        prisma.organizationModuleConfig.findMany({
          where: { cooperativeId: coopId },
        }),
      ]);
    } catch (err) {
      if (isMissingTableError(err)) {
        migrationPending = true;
      } else {
        throw err;
      }
    }

    const configMap = new Map(dbModuleConfigs.map((m) => [m.moduleKey, m]));
    const modules = ERP_MODULE_REGISTRY.map((def) => {
      const saved = configMap.get(def.moduleKey);
      return {
        ...def,
        isEnabled: saved ? saved.isEnabled : true,
        updatedAt: saved?.updatedAt || null,
      };
    });

    res.json({
      cooperative,
      branches,
      departments,
      modules,
      migrationPending,
    });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to load organization foundation.' });
  }
};

// 2. Update Cooperative Organization Profile
export const updateOrganizationProfile = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const { name, type, address, city, state, contactEmail, contactPhone, description } = req.body;

    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'Organization name is required.' });
      return;
    }

    const previous = await prisma.cooperative.findUnique({ where: { id: coopId } });
    const updated = await prisma.cooperative.update({
      where: { id: coopId },
      data: {
        name: String(name).trim(),
        type: type ? String(type) : undefined,
        address: address !== undefined ? String(address) : undefined,
        city: city !== undefined ? String(city) : undefined,
        state: state !== undefined ? String(state) : undefined,
        contactEmail: contactEmail !== undefined ? String(contactEmail) : undefined,
        contactPhone: contactPhone !== undefined ? String(contactPhone) : undefined,
        description: description !== undefined ? String(description) : undefined,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'ADMIN_CONFIG',
      action: 'UPDATE',
      entity: 'Cooperative',
      recordId: coopId,
      details: `Updated organization profile for ${updated.name}`,
      previousData: previous,
      newData: updated,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to update organization profile.' });
  }
};

// 3. Branch Management
export const getBranches = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    try {
      const branches = await prisma.branch.findMany({
        where: { cooperativeId: coopId },
        include: { _count: { select: { departments: true } } },
        orderBy: [{ isHeadOffice: 'desc' }, { name: 'asc' }],
      });
      res.json(branches);
    } catch (err) {
      if (isMissingTableError(err)) {
        res.json([]);
        return;
      }
      throw err;
    }
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to fetch branches.' });
  }
};

export const createBranch = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const { code, name, type, address, city, state, phone, email, isHeadOffice } = req.body;

    if (!code?.trim() || !name?.trim()) {
      res.status(400).json({ error: 'Branch code and name are required.' });
      return;
    }

    const branch = await prisma.branch.create({
      data: {
        cooperativeId: coopId,
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        type: type || 'REGIONAL',
        address: address || null,
        city: city || null,
        state: state || null,
        phone: phone || null,
        email: email || null,
        isHeadOffice: Boolean(isHeadOffice),
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'ADMIN_CONFIG',
      action: 'CREATE',
      entity: 'Branch',
      recordId: branch.id,
      details: `Created branch ${branch.code} (${branch.name})`,
      newData: branch,
      ipAddress: req.ip,
    });

    res.status(201).json(branch);
  } catch (err: any) {
    if (err?.code === 'P2002') {
      res.status(400).json({ error: 'A branch with this code already exists in your cooperative.' });
      return;
    }
    res.status(err.status || 500).json({ error: err.message || 'Failed to create branch.' });
  }
};

export const updateBranch = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const id = String(req.params.id);
    const existing = await prisma.branch.findUnique({ where: { id } });

    if (!existing || existing.cooperativeId !== coopId) {
      res.status(404).json({ error: 'Branch not found in your organization.' });
      return;
    }

    const { name, type, city, state, address, phone, email, isActive } = req.body;
    const updated = await prisma.branch.update({
      where: { id },
      data: {
        name: name !== undefined ? String(name).trim() : undefined,
        type: type !== undefined ? String(type) : undefined,
        city: city !== undefined ? String(city) : undefined,
        state: state !== undefined ? String(state) : undefined,
        address: address !== undefined ? String(address) : undefined,
        phone: phone !== undefined ? String(phone) : undefined,
        email: email !== undefined ? String(email) : undefined,
        isActive: isActive !== undefined ? Boolean(isActive) : undefined,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'ADMIN_CONFIG',
      action: 'UPDATE',
      entity: 'Branch',
      recordId: id,
      details: `Updated branch ${updated.code}`,
      previousData: existing,
      newData: updated,
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to update branch.' });
  }
};

// 4. Department Management
export const createDepartment = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const { code, name, description, branchId } = req.body;

    if (!name?.trim()) {
      res.status(400).json({ error: 'Department name is required.' });
      return;
    }

    const dept = await prisma.department.create({
      data: {
        cooperativeId: coopId,
        code: code ? String(code).trim().toUpperCase() : null,
        name: String(name).trim(),
        description: description ? String(description).trim() : null,
        branchId: branchId || null,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'COOPERATIVE_GOVERNANCE',
      action: 'CREATE',
      entity: 'Department',
      recordId: dept.id,
      details: `Created department ${dept.name}`,
      newData: dept,
      ipAddress: req.ip,
    });

    res.status(201).json(dept);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to create department.' });
  }
};

// 5. Configurable 24 ERP Modules
export const getModulesConfig = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    let savedList: any[] = [];
    try {
      savedList = await prisma.organizationModuleConfig.findMany({
        where: { cooperativeId: coopId },
      });
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }

    const savedMap = new Map(savedList.map((s) => [s.moduleKey, s]));
    const modules = ERP_MODULE_REGISTRY.map((def) => {
      const saved = savedMap.get(def.moduleKey);
      return {
        ...def,
        isEnabled: saved ? saved.isEnabled : true,
        updatedAt: saved?.updatedAt || null,
      };
    });

    res.json({ modules });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to fetch module configuration.' });
  }
};

export const toggleModuleConfig = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const moduleKey = String(req.params.moduleKey).toUpperCase();
    const { isEnabled } = req.body as { isEnabled?: boolean };

    const def = ERP_MODULE_REGISTRY.find((m) => m.moduleKey === moduleKey);
    if (!def) {
      res.status(404).json({ error: 'Unknown ERP module key.' });
      return;
    }

    if (def.coreRequired && isEnabled === false) {
      res.status(400).json({
        error: `Core module "${def.moduleName}" is required for ERP governance and cannot be disabled.`,
      });
      return;
    }

    const updated = await prisma.organizationModuleConfig.upsert({
      where: {
        cooperativeId_moduleKey: { cooperativeId: coopId, moduleKey },
      },
      create: {
        cooperativeId: coopId,
        moduleKey: def.moduleKey,
        moduleName: def.moduleName,
        category: def.category,
        status: def.status,
        isEnabled: Boolean(isEnabled),
        updatedById: req.user.id,
      },
      update: {
        isEnabled: Boolean(isEnabled),
        updatedById: req.user.id,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'ADMIN_CONFIG',
      action: 'CONFIGURE',
      entity: 'OrganizationModuleConfig',
      recordId: updated.id,
      details: `${updated.isEnabled ? 'Enabled' : 'Disabled'} module ${def.moduleKey}`,
      newData: { moduleKey, isEnabled: updated.isEnabled },
      ipAddress: req.ip,
    });

    res.json(updated);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to update module configuration.' });
  }
};

// 6. Granular ERP Role & Permission Assignments
export const getRoleAssignments = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    let assignments: any[] = [];
    try {
      assignments = await prisma.erpRoleAssignment.findMany({
        where: { cooperativeId: coopId },
        orderBy: { assignedAt: 'desc' },
      });
    } catch (err) {
      if (!isMissingTableError(err)) throw err;
    }

    const members = await prisma.member.findMany({
      where: { cooperativeId: coopId },
      include: { user: { select: { id: true, fullName: true, email: true } } },
    });
    const userMap = new Map(members.map((m) => [m.userId, m.user]));

    const enriched = assignments.map((a) => ({
      ...a,
      permissions: JSON.parse(a.permissionsJson || '[]'),
      user: userMap.get(a.userId) || null,
    }));

    res.json({
      assignments: enriched,
      roleCatalog: ERP_ROLE_CATALOG,
      members: members.map((m) => ({
        memberId: m.id,
        membershipId: m.membershipId,
        userId: m.userId,
        fullName: m.user.fullName,
        email: m.user.email,
      })),
    });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to fetch role assignments.' });
  }
};

export const assignErpRole = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const { userId, erpRole, permissions, branchId } = req.body;

    if (!userId || !erpRole) {
      res.status(400).json({ error: 'userId and erpRole are required.' });
      return;
    }

    const callerRoles = getUserRoleNames(req.user);
    if (String(userId) === req.user.id && !callerRoles.includes('SUPER_ADMIN')) {
      res.status(403).json({
        error: 'Security policy violation: Users cannot modify or escalate their own ERP role permissions.',
      });
      return;
    }

    const memberExists = await prisma.member.findFirst({
      where: { cooperativeId: coopId, userId: String(userId) },
    });
    if (!memberExists) {
      res.status(404).json({ error: 'Target user is not a member of this cooperative.' });
      return;
    }

    const catalogRole = ERP_ROLE_CATALOG.find((r) => r.role === erpRole);
    const permList: string[] = Array.isArray(permissions)
      ? permissions
      : catalogRole?.defaultPermissions || ['*:VIEW'];

    const assignment = await prisma.erpRoleAssignment.upsert({
      where: {
        cooperativeId_userId_erpRole: {
          cooperativeId: coopId,
          userId: String(userId),
          erpRole: String(erpRole),
        },
      },
      create: {
        cooperativeId: coopId,
        userId: String(userId),
        erpRole: String(erpRole),
        permissionsJson: JSON.stringify(permList),
        branchId: branchId || null,
        isActive: true,
      },
      update: {
        permissionsJson: JSON.stringify(permList),
        branchId: branchId || null,
        isActive: true,
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'ADMIN_CONFIG',
      action: 'ASSIGN_ROLE',
      entity: 'ErpRoleAssignment',
      recordId: assignment.id,
      details: `Assigned ERP role ${erpRole} to user ${userId}`,
      newData: { userId, erpRole, permissions: permList },
      ipAddress: req.ip,
    });

    res.status(201).json(assignment);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to assign ERP role.' });
  }
};

// 7. Centralized Approval Framework
export const getApprovalRequests = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const status = req.query.status ? String(req.query.status) : undefined;
    const moduleKey = req.query.moduleKey ? String(req.query.moduleKey) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 15, 1), 50);

    const where: any = { cooperativeId: coopId };
    if (status && status !== 'ALL') where.status = status;
    if (moduleKey && moduleKey !== 'ALL') where.moduleKey = moduleKey;
    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { entityType: { contains: search, mode: 'insensitive' } },
      ];
    }

    try {
      const [items, total, pendingCount] = await Promise.all([
        prisma.approvalRequest.findMany({
          where,
          include: {
            actions: { orderBy: { actedAt: 'desc' } },
          },
          orderBy: { createdAt: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        prisma.approvalRequest.count({ where }),
        prisma.approvalRequest.count({ where: { cooperativeId: coopId, status: 'PENDING' } }),
      ]);

      res.json({
        items,
        total,
        pendingCount,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (err) {
      if (isMissingTableError(err)) {
        res.status(503).json({
          error: 'Approval Center database tables are not initialized yet. Please apply the Wave 1 database migration.',
          moduleUnavailable: true,
        });
        return;
      }
      throw err;
    }
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to fetch approval requests.' });
  }
};

export const createApprovalRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const { moduleKey, entityType, entityId, title, description, amount } = req.body;

    if (!moduleKey || !title?.trim()) {
      res.status(400).json({ error: 'moduleKey and title are required.' });
      return;
    }

    const request = await prisma.approvalRequest.create({
      data: {
        cooperativeId: coopId,
        moduleKey: String(moduleKey).toUpperCase(),
        entityType: String(entityType || moduleKey).toUpperCase(),
        entityId: String(entityId || `REQ-${Date.now()}`),
        title: String(title).trim(),
        description: description ? String(description).trim() : null,
        amount: amount !== undefined && amount !== null && amount !== '' ? Number(amount) : null,
        requestedById: req.user.id,
        status: 'PENDING',
      },
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'APPROVALS',
      action: 'SUBMIT',
      entity: 'ApprovalRequest',
      recordId: request.id,
      details: `Submitted approval request: ${request.title}`,
      newData: request,
      ipAddress: req.ip,
    });

    res.status(201).json(request);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to create approval request.' });
  }
};

export const actOnApprovalRequest = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const id = String(req.params.id);
    const { action, comments } = req.body as {
      action?: 'APPROVED' | 'REJECTED' | 'RETURNED';
      comments?: string;
    };

    if (!action || !['APPROVED', 'REJECTED', 'RETURNED'].includes(action)) {
      res.status(400).json({ error: 'Action must be APPROVED, REJECTED, or RETURNED.' });
      return;
    }

    const existing = await prisma.approvalRequest.findUnique({ where: { id } });
    if (!existing || existing.cooperativeId !== coopId) {
      res.status(404).json({ error: 'Approval request not found in your organization.' });
      return;
    }

    if (existing.status !== 'PENDING') {
      res.status(400).json({ error: `Request is already ${existing.status}.` });
      return;
    }

    const roles = getUserRoleNames(req.user);
    const isSuperAdmin = roles.includes('SUPER_ADMIN');
    if (action === 'APPROVED' && existing.requestedById === req.user.id && !isSuperAdmin) {
      res.status(403).json({
        error: 'Separation of duties: You cannot approve your own submitted request.',
      });
      return;
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.approvalAction.create({
        data: {
          requestId: existing.id,
          actorUserId: req.user.id,
          action,
          comments: comments?.trim() || null,
          stepNumber: existing.currentStep,
        },
      });

      return tx.approvalRequest.update({
        where: { id: existing.id },
        data: { status: action },
        include: { actions: { orderBy: { actedAt: 'desc' } } },
      });
    });

    await recordAuditLog({
      userId: req.user.id,
      cooperativeId: coopId,
      module: 'APPROVALS',
      action,
      entity: 'ApprovalRequest',
      recordId: updated.id,
      details: `${action} approval request "${updated.title}"`,
      reason: comments,
      ipAddress: req.ip,
    });

    await createUserNotification(prisma, {
      userId: existing.requestedById,
      title: `Approval Request ${action}`,
      message: `Your request "${existing.title}" has been ${action.toLowerCase()}.`,
      type: action === 'APPROVED' ? 'SUCCESS' : 'WARNING',
      link: '/erp/approvals',
    });

    res.json(updated);
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to process approval action.' });
  }
};

// 8. Audit Log Viewer
export const getAuditLogs = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const moduleFilter = req.query.module ? String(req.query.module) : undefined;
    const actionFilter = req.query.action ? String(req.query.action) : undefined;
    const search = req.query.search ? String(req.query.search).trim() : undefined;
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);

    const where: any = {
      OR: [{ cooperativeId: coopId }, { cooperativeId: null }],
    };
    if (moduleFilter && moduleFilter !== 'ALL') where.module = moduleFilter;
    if (actionFilter && actionFilter !== 'ALL') where.action = actionFilter;
    if (search) {
      where.AND = [
        {
          OR: [
            { entity: { contains: search, mode: 'insensitive' } },
            { details: { contains: search, mode: 'insensitive' } },
            { action: { contains: search, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Failed to retrieve audit logs.' });
  }
};

// 9. Global Authorized ERP Search
export const globalErpSearch = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const coopId = await getCoopIdFromReq(req);
    const q = String(req.query.q || '').trim();

    if (q.length < 2) {
      res.json({ query: q, results: [] });
      return;
    }

    const [members, tasks, meetings, documents, departments] = await Promise.all([
      prisma.member.findMany({
        where: {
          cooperativeId: coopId,
          OR: [
            { membershipId: { contains: q, mode: 'insensitive' } },
            { designation: { contains: q, mode: 'insensitive' } },
            { user: { fullName: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: { user: { select: { fullName: true, email: true } } },
        take: 5,
      }),
      prisma.task.findMany({
        where: {
          cooperativeId: coopId,
          OR: [
            { title: { contains: q, mode: 'insensitive' } },
            { description: { contains: q, mode: 'insensitive' } },
          ],
        },
        take: 5,
      }),
      prisma.meeting.findMany({
        where: {
          cooperativeId: coopId,
          title: { contains: q, mode: 'insensitive' },
        },
        take: 5,
      }),
      prisma.document.findMany({
        where: {
          cooperativeId: coopId,
          title: { contains: q, mode: 'insensitive' },
        },
        take: 5,
      }),
      prisma.department.findMany({
        where: {
          cooperativeId: coopId,
          name: { contains: q, mode: 'insensitive' },
        },
        take: 5,
      }),
    ]);

    const results = [
      ...members.map((m) => ({
        id: m.id,
        category: 'MEMBER',
        title: `${m.user.fullName} (${m.membershipId})`,
        subtitle: m.designation,
        route: '/erp/members',
      })),
      ...departments.map((d) => ({
        id: d.id,
        category: 'DEPARTMENT',
        title: d.name,
        subtitle: d.description || 'Department',
        route: '/erp/departments',
      })),
      ...tasks.map((t) => ({
        id: t.id,
        category: 'TASK',
        title: t.title,
        subtitle: `${t.priority} • ${t.status}`,
        route: '/erp/tasks',
      })),
      ...meetings.map((mt) => ({
        id: mt.id,
        category: 'MEETING',
        title: mt.title,
        subtitle: mt.locationOrLink || mt.status,
        route: '/erp/meetings',
      })),
      ...documents.map((doc) => ({
        id: doc.id,
        category: 'DOCUMENT',
        title: doc.title,
        subtitle: doc.category,
        route: '/erp/documents',
      })),
    ];

    res.json({ query: q, results });
  } catch (err: any) {
    res.status(err.status || 500).json({ error: err.message || 'Global ERP search failed.' });
  }
};

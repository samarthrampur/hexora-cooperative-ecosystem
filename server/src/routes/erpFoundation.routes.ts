import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { requireWorkspace } from '../middleware/rbac';
import { requireErpPermission } from '../services/erpPermission.service';
import {
  getOrganizationFoundation,
  updateOrganizationProfile,
  getBranches,
  createBranch,
  updateBranch,
  createDepartment,
  getModulesConfig,
  toggleModuleConfig,
  getRoleAssignments,
  assignErpRole,
  getApprovalRequests,
  createApprovalRequest,
  actOnApprovalRequest,
  getAuditLogs,
  globalErpSearch,
} from '../controllers/erpFoundation.controller';

const router = Router();

router.use(authenticate, requireWorkspace('ERP'));

// Organization & Branches
router.get('/organization', requireErpPermission('EXECUTIVE_OVERVIEW', 'VIEW'), getOrganizationFoundation);
router.put('/organization', requireErpPermission('ADMIN_CONFIG', 'CONFIGURE'), updateOrganizationProfile);
router.get('/branches', requireErpPermission('EXECUTIVE_OVERVIEW', 'VIEW'), getBranches);
router.post('/branches', requireErpPermission('ADMIN_CONFIG', 'CREATE'), createBranch);
router.patch('/branches/:id', requireErpPermission('ADMIN_CONFIG', 'EDIT'), updateBranch);

// Departments
router.post('/departments', requireErpPermission('COOPERATIVE_GOVERNANCE', 'CREATE'), createDepartment);

// Configurable ERP Modules
router.get('/modules', requireErpPermission('EXECUTIVE_OVERVIEW', 'VIEW'), getModulesConfig);
router.patch('/modules/:moduleKey', requireErpPermission('ADMIN_CONFIG', 'CONFIGURE'), toggleModuleConfig);

// Granular ERP Roles & Permissions
router.get('/roles', requireErpPermission('ADMIN_CONFIG', 'VIEW'), getRoleAssignments);
router.post('/roles', requireErpPermission('ADMIN_CONFIG', 'CONFIGURE'), assignErpRole);

// Centralized Approval Framework
router.get('/approvals', requireErpPermission('APPROVALS', 'VIEW'), getApprovalRequests);
router.post('/approvals', requireErpPermission('APPROVALS', 'SUBMIT'), createApprovalRequest);
router.post('/approvals/:id/act', requireErpPermission('APPROVALS', 'APPROVE'), actOnApprovalRequest);

// Audit Log Viewer
router.get('/audit-logs', requireErpPermission('ADMIN_CONFIG', 'VIEW'), getAuditLogs);

// Global Authorized Search
router.get('/search', requireErpPermission('EXECUTIVE_OVERVIEW', 'VIEW'), globalErpSearch);

export default router;

import { User, WorkspaceType, UserRoleType } from '../types';

const userHasRole = (user: User | null | undefined, role: UserRoleType): boolean => {
  if (!user) return false;
  return (
    user.intendedRole === role ||
    (user.userRoles?.some((ur) => ur.role.name === role) ?? false)
  );
};

/**
 * Returns the intended landing route for a user within a given workspace
 * across all 6 HEXORA roles:
 * - LEARNER -> /lms/dashboard
 * - TRAINER -> /lms/trainer
 * - COOPERATIVE_MEMBER -> /erp/dashboard
 * - COOPERATIVE_ADMIN -> /erp/dashboard
 * - JOB_SEEKER -> /employment/dashboard
 * - EMPLOYER -> /employment/employer
 */
export const getDefaultRouteForWorkspace = (
  workspace: WorkspaceType,
  user?: User | null
): string => {
  if (workspace === 'LMS') {
    if (user && user.intendedRole === 'TRAINER') {
      return '/lms/trainer';
    }
    if (user && userHasRole(user, 'TRAINER') && !userHasRole(user, 'SUPER_ADMIN') && !userHasRole(user, 'LEARNER')) {
      return '/lms/trainer';
    }
    return '/lms/dashboard';
  }

  if (workspace === 'ERP') {
    return '/erp/dashboard';
  }

  // EMPLOYMENT workspace
  if (user && user.intendedRole === 'EMPLOYER') {
    return '/employment/employer';
  }
  if (user && userHasRole(user, 'EMPLOYER') && !userHasRole(user, 'SUPER_ADMIN') && !userHasRole(user, 'JOB_SEEKER')) {
    return '/employment/employer';
  }
  return '/employment/dashboard';
};

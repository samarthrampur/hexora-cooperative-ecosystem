import React, { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { PurposeSelectionScreen } from './pages/purpose/PurposeSelectionScreen';
import { AccessDenied } from './pages/shared/AccessDenied';
import { NotFound } from './pages/shared/NotFound';
import { ProfilePage } from './pages/shared/ProfilePage';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { WorkspaceLayout } from './components/common/WorkspaceLayout';
import { getDefaultRouteForWorkspace } from './utils/roleRouting';
import { WorkspaceType } from './types';

// LMS Pages
import { LearnerDashboard } from './pages/lms/LearnerDashboard';
import { CourseCatalog } from './pages/lms/CourseCatalog';
import { CoursePlayer } from './pages/lms/CoursePlayer';
import { MyCoursesPage } from './pages/lms/MyCoursesPage';
import { AssessmentsPage } from './pages/lms/AssessmentsPage';
import { CertificatesPage } from './pages/lms/CertificatesPage';
import { CertificateView } from './pages/lms/CertificateView';
import { AILearningAssistant } from './pages/lms/AILearningAssistant';
import { TrainerDashboard } from './pages/lms/TrainerDashboard';

// ERP Pages
import { ERPDashboard } from './pages/erp/ERPDashboard';
import { MemberDirectory } from './pages/erp/MemberDirectory';
import { OrgHierarchy } from './pages/erp/OrgHierarchy';
import { TaskManagement } from './pages/erp/TaskManagement';
import { AttendanceTracker } from './pages/erp/AttendanceTracker';
import { MeetingsPage } from './pages/erp/MeetingsPage';
import { FinancialLedgers } from './pages/erp/FinancialLedgers';
import { DocumentArchive } from './pages/erp/DocumentArchive';
import { HardwareDevices } from './pages/erp/HardwareDevices';
import { AssignTrainingDirective } from './pages/erp/AssignTrainingDirective';

// Lazy-loaded ERP Enterprise Foundation & Planned Modules (Wave 1)
const ApprovalCenter = React.lazy(() =>
  import('./pages/erp/ApprovalCenter').then((m) => ({ default: m.ApprovalCenter }))
);
const ModuleConfigPage = React.lazy(() =>
  import('./pages/erp/ModuleConfigPage').then((m) => ({ default: m.ModuleConfigPage }))
);
const GovernanceAdminPage = React.lazy(() =>
  import('./pages/erp/GovernanceAdminPage').then((m) => ({ default: m.GovernanceAdminPage }))
);
const GlobalSearchPage = React.lazy(() =>
  import('./pages/erp/GlobalSearchPage').then((m) => ({ default: m.GlobalSearchPage }))
);
const PlannedModulePage = React.lazy(() =>
  import('./pages/erp/PlannedModulePage').then((m) => ({ default: m.PlannedModulePage }))
);
const FinanceWorkspacePage = React.lazy(() => import('./pages/erp/FinanceWorkspacePage'));
const InventoryWorkspacePage = React.lazy(() => import('./pages/erp/InventoryWorkspacePage'));
const ProcurementWorkspacePage = React.lazy(() => import('./pages/erp/ProcurementWorkspacePage'));
const SalesCrmWorkspacePage = React.lazy(() => import('./pages/erp/SalesCrmWorkspacePage'));
const SupplyChainWorkspacePage = React.lazy(() => import('./pages/erp/SupplyChainWorkspacePage'));
const LogisticsWorkspacePage = React.lazy(() => import('./pages/erp/LogisticsWorkspacePage'));

// Employment Pages
import { EmploymentDashboard } from './pages/employment/EmploymentDashboard';
import { JobDiscovery } from './pages/employment/JobDiscovery';
import { JobDetailsPage } from './pages/employment/JobDetailsPage';
import { CandidateProfilePage } from './pages/employment/CandidateProfilePage';
import { MyApplicationsPage } from './pages/employment/MyApplicationsPage';
import { SkillGapAnalysisPage } from './pages/employment/SkillGapAnalysisPage';
import { EmployerPortal } from './pages/employment/EmployerPortal';
import { AICareerAdvisor } from './pages/employment/AICareerAdvisor';

const WorkspaceIndexRedirect: React.FC<{ workspace: WorkspaceType }> = ({ workspace }) => {
  const { user } = useAuth();
  return <Navigate to={getDefaultRouteForWorkspace(workspace, user)} replace />;
};

export const App: React.FC = () => {
  const { user, token, activeWorkspace } = useAuth();

  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/access-denied" element={<AccessDenied />} />

      {/* Purpose Selection Page */}
      <Route
        path="/workspace-select"
        element={
          <ProtectedRoute>
            <PurposeSelectionScreen />
          </ProtectedRoute>
        }
      />

      {/* Certificate Public Verification */}
      <Route path="/certificate/:certNumber" element={<CertificateView />} />

      {/* LMS Workspace Routes */}
      <Route
        path="/lms"
        element={
          <ProtectedRoute requiredWorkspace="LMS">
            <WorkspaceLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<LearnerDashboard />} />
        <Route path="courses" element={<CourseCatalog />} />
        <Route path="course/:idOrSlug" element={<CoursePlayer />} />
        <Route path="my-courses" element={<MyCoursesPage />} />
        <Route path="assessments" element={<AssessmentsPage />} />
        <Route path="assessment/:assessmentId" element={<AssessmentsPage />} />
        <Route path="certificates" element={<CertificatesPage />} />
        <Route path="certificate/:certNumber" element={<CertificateView />} />
        <Route path="ai-assistant" element={<AILearningAssistant />} />
        <Route path="trainer" element={<TrainerDashboard />} />
        <Route index element={<WorkspaceIndexRedirect workspace="LMS" />} />
      </Route>

      {/* Cooperative ERP Workspace Routes */}
      <Route
        path="/erp"
        element={
          <ProtectedRoute requiredWorkspace="ERP">
            <WorkspaceLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<ERPDashboard />} />
        <Route path="members" element={<MemberDirectory />} />
        <Route path="departments" element={<OrgHierarchy />} />
        <Route path="tasks" element={<TaskManagement />} />
        <Route path="attendance" element={<AttendanceTracker />} />
        <Route path="meetings" element={<MeetingsPage />} />
        <Route path="financials" element={<FinancialLedgers />} />
        <Route path="documents" element={<DocumentArchive />} />
        <Route path="hardware" element={<HardwareDevices />} />
        <Route path="assign-training" element={<AssignTrainingDirective />} />
        <Route path="approvals" element={<Suspense fallback={null}><ApprovalCenter /></Suspense>} />
        <Route path="modules" element={<Suspense fallback={null}><ModuleConfigPage /></Suspense>} />
        <Route path="governance-admin" element={<Suspense fallback={null}><GovernanceAdminPage /></Suspense>} />
        <Route path="search" element={<Suspense fallback={null}><GlobalSearchPage /></Suspense>} />
        <Route path="supply-chain" element={<Suspense fallback={null}><SupplyChainWorkspacePage /></Suspense>} />
        <Route path="procurement" element={<Suspense fallback={null}><ProcurementWorkspacePage /></Suspense>} />
        <Route path="inventory" element={<Suspense fallback={null}><InventoryWorkspacePage /></Suspense>} />
        <Route path="logistics" element={<Suspense fallback={null}><LogisticsWorkspacePage /></Suspense>} />
        <Route path="finance-gl" element={<Suspense fallback={null}><FinanceWorkspacePage /></Suspense>} />
        <Route path="hr-payroll" element={<Suspense fallback={null}><PlannedModulePage moduleKey="hr-payroll" /></Suspense>} />
        <Route path="sales-crm" element={<Suspense fallback={null}><SalesCrmWorkspacePage /></Suspense>} />
        <Route path="manufacturing" element={<Suspense fallback={null}><PlannedModulePage moduleKey="manufacturing" /></Suspense>} />
        <Route path="assets-projects" element={<Suspense fallback={null}><PlannedModulePage moduleKey="assets-projects" /></Suspense>} />
        <Route path="bi-reports" element={<Suspense fallback={null}><PlannedModulePage moduleKey="bi-reports" /></Suspense>} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>

      {/* Employment Ecosystem Workspace Routes */}
      <Route
        path="/employment"
        element={
          <ProtectedRoute requiredWorkspace="EMPLOYMENT">
            <WorkspaceLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<EmploymentDashboard />} />
        <Route path="jobs" element={<JobDiscovery />} />
        <Route path="job/:jobId" element={<JobDetailsPage />} />
        <Route path="profile" element={<CandidateProfilePage />} />
        <Route path="my-applications" element={<MyApplicationsPage />} />
        <Route path="skill-gap" element={<SkillGapAnalysisPage />} />
        <Route path="employer" element={<EmployerPortal />} />
        <Route path="ai-advisor" element={<AICareerAdvisor />} />
        <Route index element={<WorkspaceIndexRedirect workspace="EMPLOYMENT" />} />
      </Route>

      {/* Profile & Shared */}
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <WorkspaceLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<ProfilePage />} />
      </Route>

      {/* Root Redirection */}
      <Route
        path="/"
        element={
          token && user ? (
            user.hasSelectedPurpose ? (
              <Navigate
                to={getDefaultRouteForWorkspace(activeWorkspace, user)}
                replace
              />
            ) : (
              <Navigate to="/workspace-select" replace />
            )
          ) : (
            <Navigate to="/login" replace />
          )
        }
      />

      {/* 404 Route */}
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

import { Router } from 'express';
import {
  getCategories,
  getCourses,
  getCourseDetails,
  enrollCourse,
  updateLessonProgress,
  submitAssessment,
  getLearnerDashboard,
  getCertificate,
  createCourse,
  getAssessments,
  getLearnerOverview,
  getTrainerOverview,
} from '../controllers/lms.controller';
import { authenticate } from '../middleware/auth';
import { requireWorkspace, requireRole } from '../middleware/rbac';

const router = Router();

// Public / Read Routes (LMS accessible)
router.get('/categories', getCategories);
router.get('/courses', authenticate, requireWorkspace('LMS'), getCourses);
router.get('/course/:idOrSlug', authenticate, requireWorkspace('LMS'), getCourseDetails);
router.get('/certificate/:certNumber', getCertificate);

// Protected Learner Actions
router.get('/dashboard', authenticate, requireWorkspace('LMS'), getLearnerDashboard);
router.get('/learner/overview', authenticate, requireWorkspace('LMS'), getLearnerOverview);
router.get('/assessments', authenticate, requireWorkspace('LMS'), getAssessments);
router.post('/enroll', authenticate, requireWorkspace('LMS'), enrollCourse);
router.post('/lesson/:lessonId/progress', authenticate, requireWorkspace('LMS'), updateLessonProgress);
router.post('/assessment/:assessmentId/submit', authenticate, requireWorkspace('LMS'), submitAssessment);

// Trainer / Admin Course Authoring & Overview
router.get(
  '/trainer/overview',
  authenticate,
  requireWorkspace('LMS'),
  requireRole(['TRAINER', 'COOPERATIVE_ADMIN', 'SUPER_ADMIN']),
  getTrainerOverview
);
router.post('/course', authenticate, requireRole(['TRAINER', 'COOPERATIVE_ADMIN', 'SUPER_ADMIN']), createCourse);

export default router;

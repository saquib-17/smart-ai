import { Router } from 'express';
import { studentEnrollmentRoutes } from './student-enrollments/student-enrollment.routes';
import { subjectOfferingRoutes } from './subject-offerings/subject-offering.routes';
import { teacherAssignmentRoutes } from './teacher-assignments/teacher-assignment.routes';

const router = Router();

router.use('/student-enrollments', studentEnrollmentRoutes);
router.use('/subject-offerings', subjectOfferingRoutes);
router.use('/teacher-assignments', teacherAssignmentRoutes);

export const academicRelationshipsRoutes = router;

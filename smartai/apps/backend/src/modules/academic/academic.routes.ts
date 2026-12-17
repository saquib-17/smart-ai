import { Router } from 'express';
import { departmentRoutes } from './departments/department.routes';
import { programRoutes } from './programs/program.routes';
import { academicYearRoutes } from './academic-years/academic-year.routes';
import { semesterRoutes } from './semesters/semester.routes';
import { classSectionRoutes } from './class-sections/class-section.routes';
import { subjectRoutes } from './subjects/subject.routes';
import { classroomRoutes } from './classrooms/classroom.routes';

const router = Router();

router.use('/departments', departmentRoutes);
router.use('/programs', programRoutes);
router.use('/academic-years', academicYearRoutes);
router.use('/semesters', semesterRoutes);
router.use('/class-sections', classSectionRoutes);
router.use('/subjects', subjectRoutes);
router.use('/classrooms', classroomRoutes);

export const academicRoutes = router;

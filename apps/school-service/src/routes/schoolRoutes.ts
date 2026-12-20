import { Router } from 'express';
import { createSchool } from '../controllers/createSchool';
import { getSchoolById } from '../controllers/getSchoolById';
import { getSchoolDetailed } from '../controllers/getSchoolDetailed';
import { approveSchool } from '../controllers/approveSchool';
import { updateSchoolPlan } from '../controllers/updateSchoolPlan';
import { createClasses } from '../controllers/createClasses';
import { createSections } from '../controllers/createSections';
import { getClassesAndSections } from '../controllers/getClassesAndSections';
import { createGlobalSubjects } from '../controllers/createGlobalSubjects';
import { createClassSubjects } from '../controllers/createClassSubjects';
import { getSubjects } from '../controllers/getSubjects';
import { getGlobalSubjects } from '../controllers/getGlobalSubjects';
import { updateGlobalSubject } from '../controllers/updateGlobalSubject';
import { deleteGlobalSubject } from '../controllers/deleteGlobalSubject';
import { getSectionDetails } from '../controllers/getSectionDetails';
import { getSectionStudents } from '../controllers/getSectionStudents';
import { assignClassTeacher } from '../controllers/assignClassTeacher';
import {
  listFeeStructures,
  createFeeStructure,
  updateFeeStructure,
  deleteFeeStructure,
  listSchoolsForFees,
} from '../controllers/feeStructures';
import {
  listTimetables,
  getMyTimetables,
  getSectionTimetable,
  saveSectionTimetable,
  deleteSectionTimetable,
} from '../controllers/timetables';

const router: Router = Router();

// School management
router.post('/create', createSchool);
router.get('/get-by-id/:schoolId', getSchoolById);
router.get('/get-detailed/:schoolId', getSchoolDetailed);
router.get('/approve/:schoolId', approveSchool);
router.patch('/:schoolId/plan', updateSchoolPlan);

// Class and section management
router.post('/classes', createClasses);
router.post('/sections', createSections);
router.put('/sections/assign-class-teacher', assignClassTeacher);
router.get('/classes-sections/:schoolId', getClassesAndSections);

// Subject management
router.get('/subjects', getSubjects);
router.get('/subjects/global', getGlobalSubjects);
router.post('/subjects/global', createGlobalSubjects);
router.put('/subjects/global/:subjectId', updateGlobalSubject);
router.delete('/subjects/global/:subjectId', deleteGlobalSubject);
router.post('/subjects', createClassSubjects);

// Fee structures
router.get('/fee-structures/schools', listSchoolsForFees);
router.get('/fee-structures', listFeeStructures);
router.post('/fee-structures', createFeeStructure);
router.put('/fee-structures/:feeStructureId', updateFeeStructure);
router.delete('/fee-structures/:feeStructureId', deleteFeeStructure);

// Timetables
router.get('/timetables', listTimetables);
router.get('/timetables/mine', getMyTimetables);
router.get('/timetables/sections/:sectionId', getSectionTimetable);
router.put('/timetables/sections/:sectionId', saveSectionTimetable);
router.delete('/timetables/sections/:sectionId', deleteSectionTimetable);

// Section detail routes
router.get('/:schoolId/classes/:classId/sections/:sectionId/details', getSectionDetails);
router.get('/:schoolId/classes/:classId/sections/:sectionId/students', getSectionStudents);

export default router;

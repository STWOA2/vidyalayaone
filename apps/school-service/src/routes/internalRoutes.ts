import { Router } from 'express';
import { getClassesAndSectionsInternal } from '../controllers/getClassesAndSectionsInternal';
import { getClassByIdInternal } from '../controllers/getClassByIdInternal';
import { getSubjectsBulk } from '../controllers/getSubjectsBulk';

const router: Router = Router();

router.get('/classes-sections/:schoolId', getClassesAndSectionsInternal);
router.get('/class/:classId', getClassByIdInternal);
router.post('/subjects/bulk', getSubjectsBulk);

export default router;

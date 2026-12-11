import { Router } from 'express';
import { getAnalytics } from '../controllers/analyticsController.js';
import { authenticateJwt } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticateJwt, getAnalytics);

export default router;

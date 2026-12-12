import { Router } from 'express';
import { getMe, updateProfile } from '../controllers/profile.controller.js';
import { protect } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { UpdateProfileSchema } from '../schemas/auth.schemas.js';

// Connexion, inscription et mots de passe : voir Digomis Auth.
const router = Router();

router.get('/me',        protect,                                getMe);
router.patch('/profile', protect, validate(UpdateProfileSchema), updateProfile);

export default router;

import { Router } from 'express';
import {
  register,
  login,
  googleAuth,
  getMe,
  updatePassword,
  updateProfile,
  registerValidation,
  loginValidation,
} from '../controllers/auth.controller';
import { protect } from '../middleware/auth.middleware';
import { userAvatar } from '../middleware/upload.middleware';

const router = Router();

// POST /api/auth/register
router.post('/register', registerValidation, register);

// POST /api/auth/google  (Google OAuth)
router.post('/google', googleAuth);

// POST /api/auth/login
router.post('/login', loginValidation, login);

// GET /api/auth/me
router.get('/me', protect, getMe);

// PUT /api/auth/update-password
router.put('/update-password', protect, updatePassword);

// PUT /api/auth/update-profile
router.put('/update-profile', protect, userAvatar, updateProfile);

export default router;

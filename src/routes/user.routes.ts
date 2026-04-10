import { Router } from 'express';
import {
  getAllUsers,
  getUser,
  updateUserRole,
  deactivateUser,
  getSavedProperties,
} from '../controllers/user.controller';
import { protect, restrictTo } from '../middleware/auth.middleware';

const router = Router();

// GET /api/users - admin only
router.get('/', protect, restrictTo('admin'), getAllUsers);

// GET /api/users/saved-properties - authenticated user
router.get('/saved-properties', protect, getSavedProperties);

// GET /api/users/:id - admin only
router.get('/:id', protect, restrictTo('admin'), getUser);

// PUT /api/users/:id/role - admin only
router.put('/:id/role', protect, restrictTo('admin'), updateUserRole);

// PUT /api/users/:id/deactivate - admin only
router.put('/:id/deactivate', protect, restrictTo('admin'), deactivateUser);

export default router;

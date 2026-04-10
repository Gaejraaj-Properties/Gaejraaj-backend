import { Router } from 'express';
import {
  createProperty,
  getAllProperties,
  getProperty,
  updateProperty,
  deleteProperty,
  approveProperty,
  rejectProperty,
  getUserProperties,
  saveProperty,
  getFeaturedProperties,
  getSimilarProperties,
  getPendingProperties,
  getStats,
} from '../controllers/property.controller';
import { protect, restrictTo, optionalAuth } from '../middleware/auth.middleware';
import { propertyImages } from '../middleware/upload.middleware';

const router = Router();

// Public routes
router.get('/', optionalAuth, getAllProperties);
router.get('/featured', getFeaturedProperties);

// Admin-only routes (must be before /:slug or /:id to avoid conflicts)
router.get('/pending', protect, restrictTo('admin'), getPendingProperties);
router.get('/stats', protect, restrictTo('admin'), getStats);

// Protected seller/agent/admin routes
router.get('/my-listings', protect, restrictTo('seller', 'agent', 'admin'), getUserProperties);

// Public single property route
router.get('/:slug', optionalAuth, getProperty);

// Create property - sellers, agents, admins only
router.post('/', protect, restrictTo('seller', 'agent', 'admin'), propertyImages, createProperty);

// Update & Delete - owner or admin (ownership checked in controller)
router.put('/:id', protect, propertyImages, updateProperty);
router.delete('/:id', protect, deleteProperty);

// Admin approval/rejection
router.put('/:id/approve', protect, restrictTo('admin'), approveProperty);
router.put('/:id/reject', protect, restrictTo('admin'), rejectProperty);

// Save/unsave property - any authenticated user
router.post('/:id/save', protect, saveProperty);

// Get similar properties - public
router.get('/:id/similar', getSimilarProperties);

export default router;

import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth.middleware';
import {
  getStats,
  getRecentProperties,
  getAllProperties,
  approveProperty,
  rejectProperty,
  featureProperty,
  deleteProperty,
  bulkActionProperties,
  getPropertyImages,
  deletePropertyImage,
  setPrimaryImage,
  getAllUsers,
  changeUserRole,
  toggleUserStatus,
  getAllInquiries,
  updateInquiryStatus,
  getLandRecords,
  createLandRecord,
  updateLandRecord,
  deleteLandRecord,
} from '../controllers/admin.controller';

const router = Router();

// All admin routes require authentication + admin role
router.use(protect, restrictTo('admin'));

// Dashboard
router.get('/stats', getStats);
router.get('/properties/recent', getRecentProperties);

// Properties
router.get('/properties', getAllProperties);
router.post('/properties/bulk', bulkActionProperties);
router.patch('/properties/:id/approve', approveProperty);
router.patch('/properties/:id/reject', rejectProperty);
router.patch('/properties/:id/feature', featureProperty);
router.delete('/properties/:id', deleteProperty);
router.get('/properties/:id/images', getPropertyImages);
router.delete('/properties/:id/images', deletePropertyImage);
router.patch('/properties/:id/images/primary', setPrimaryImage);

// Users
router.get('/users', getAllUsers);
router.patch('/users/:id/role', changeUserRole);
router.patch('/users/:id/status', toggleUserStatus);

// Inquiries
router.get('/inquiries', getAllInquiries);
router.patch('/inquiries/:id/status', updateInquiryStatus);

// Land Records
router.get('/land-records', getLandRecords);
router.post('/land-records', createLandRecord);
router.put('/land-records/:id', updateLandRecord);
router.delete('/land-records/:id', deleteLandRecord);

export default router;

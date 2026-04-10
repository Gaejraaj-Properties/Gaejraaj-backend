import { Router } from 'express';
import {
  createInquiry,
  getPropertyInquiries,
  getAllInquiries,
  updateInquiryStatus,
} from '../controllers/inquiry.controller';
import { protect, restrictTo, optionalAuth } from '../middleware/auth.middleware';

const router = Router();

// POST /api/inquiries - anyone can inquire (optional auth)
router.post('/', optionalAuth, createInquiry);

// GET /api/inquiries - admin only
router.get('/', protect, restrictTo('admin'), getAllInquiries);

// GET /api/inquiries/property/:propertyId - property owner or admin
router.get('/property/:propertyId', protect, getPropertyInquiries);

// PUT /api/inquiries/:id/status - property owner or admin
router.put('/:id/status', protect, updateInquiryStatus);

export default router;

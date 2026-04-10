import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';

export class AppError extends Error {
  statusCode: number;
  status: string;
  isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.status = statusCode >= 400 && statusCode < 500 ? 'fail' : 'error';
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

interface ErrorResponse {
  status: string;
  message: string;
  errors?: Record<string, string>;
  stack?: string;
}

const handleCastError = (err: mongoose.Error.CastError): AppError => {
  const message = `Invalid ${err.path}: ${err.value}. Please provide a valid ${err.path}.`;
  return new AppError(message, 400);
};

const handleDuplicateKeyError = (err: Error & { code?: number; keyValue?: Record<string, unknown> }): AppError => {
  const keyValue = err.keyValue || {};
  const field = Object.keys(keyValue)[0] || 'field';
  const value = keyValue[field];
  const message = `Duplicate value for field '${field}': '${value}'. Please use a different value.`;
  return new AppError(message, 409);
};

const handleValidationError = (err: mongoose.Error.ValidationError): AppError => {
  const errors = Object.values(err.errors).map((el) => el.message);
  const message = `Validation failed: ${errors.join('. ')}`;
  return new AppError(message, 400);
};

const handleJWTError = (): AppError =>
  new AppError('Invalid token. Please log in again.', 401);

const handleJWTExpiredError = (): AppError =>
  new AppError('Your session has expired. Please log in again.', 401);

const handleMulterError = (err: Error & { code?: string }): AppError => {
  if (err.code === 'LIMIT_FILE_SIZE') {
    return new AppError('File too large. Maximum file size is 5MB.', 400);
  }
  if (err.code === 'LIMIT_FILE_COUNT') {
    return new AppError('Too many files. Maximum 10 images allowed.', 400);
  }
  if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    return new AppError('Unexpected file field. Please check your upload field names.', 400);
  }
  return new AppError(err.message || 'File upload error.', 400);
};

const sendErrorDev = (err: AppError, res: Response): void => {
  const response: ErrorResponse = {
    status: err.status,
    message: err.message,
    stack: err.stack,
  };
  res.status(err.statusCode).json(response);
};

const sendErrorProd = (err: AppError, res: Response): void => {
  if (err.isOperational) {
    res.status(err.statusCode).json({
      status: err.status,
      message: err.message,
    });
  } else {
    console.error('UNEXPECTED ERROR:', err);
    res.status(500).json({
      status: 'error',
      message: 'Something went wrong. Please try again later.',
    });
  }
};

export const globalErrorHandler = (
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void => {
  let error = err as AppError & {
    code?: number;
    keyValue?: Record<string, unknown>;
  };

  // Set defaults
  if (!error.statusCode) {
    error = Object.assign(new AppError(err.message || 'Internal server error', 500), err);
  }

  const isDev = process.env.NODE_ENV === 'development';

  // Handle specific error types
  if (err instanceof mongoose.Error.CastError) {
    error = handleCastError(err);
  } else if ((err as { code?: number }).code === 11000) {
    error = handleDuplicateKeyError(err as Error & { code?: number; keyValue?: Record<string, unknown> });
  } else if (err instanceof mongoose.Error.ValidationError) {
    error = handleValidationError(err);
  } else if (err.name === 'JsonWebTokenError') {
    error = handleJWTError();
  } else if (err.name === 'TokenExpiredError') {
    error = handleJWTExpiredError();
  } else if (err.name === 'MulterError') {
    error = handleMulterError(err as Error & { code?: string });
  }

  if (isDev) {
    sendErrorDev(error, res);
  } else {
    sendErrorProd(error, res);
  }
};

export const notFoundHandler = (req: Request, res: Response, next: NextFunction): void => {
  next(new AppError(`Cannot find ${req.method} ${req.originalUrl} on this server.`, 404));
};

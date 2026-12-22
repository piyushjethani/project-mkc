import { z } from 'zod';

const strongPassword = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

const channelEnum = z.enum(['WHATSAPP', 'EMAIL']).optional().default('WHATSAPP');

export const sendOtpSchema = {
  body: z.object({
    channel: channelEnum,
    purpose: z.enum(['LOGIN', 'REGISTER', 'LINK_PHONE']).optional().default('LOGIN'),
    phone: z.string().optional(),
    email: z.string().email('Please enter a valid email address.').optional(),
    fullName: z.string().trim().min(2).max(120).optional(),
  }),
};

export const verifyOtpSchema = {
  body: z.object({
    channel: channelEnum,
    purpose: z.enum(['LOGIN', 'REGISTER', 'LINK_PHONE']).optional().default('LOGIN'),
    phone: z.string().optional(),
    email: z.string().email('Please enter a valid email address.').optional(),
    otp: z
      .string({ required_error: 'OTP is required.' })
      .trim()
      .regex(/^\d{6}$/, 'OTP must be a 6-digit number.'),
    fullName: z.string().trim().min(2).max(120).optional(),
    password: strongPassword.optional(),
  }),
};

export const whatsappRegisterSchema = {
  body: z.object({
    channel: channelEnum,
    fullName: z
      .string({ required_error: 'Full name is required.' })
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(120, 'Full name is too long.'),
    phone: z.string().optional(),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.')
      .optional()
      .or(z.literal('')),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'OTP must be a 6-digit number.')
      .optional(),
    password: strongPassword.optional(),
    emailMarketingConsent: z.boolean().optional().default(false),
    whatsappMarketingConsent: z.boolean().optional().default(false),
  }),
};

export const forgotPasswordSendOtpSchema = {
  body: z.object({
    channel: channelEnum,
    phone: z.string().optional(),
    email: z.string().email('Please enter a valid email address.').optional(),
  }),
};

export const forgotPasswordVerifyOtpSchema = {
  body: z.object({
    channel: channelEnum,
    phone: z.string().optional(),
    email: z.string().email('Please enter a valid email address.').optional(),
    otp: z
      .string({ required_error: 'OTP is required.' })
      .trim()
      .regex(/^\d{6}$/, 'OTP must be a 6-digit number.'),
  }),
};

export const otpResetPasswordSchema = {
  body: z
    .object({
      resetToken: z.string({ required_error: 'Reset authorization token is required.' }).min(20),
      password: strongPassword,
      confirmPassword: z.string({ required_error: 'Please confirm your new password.' }),
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: 'Passwords do not match.',
    }),
};

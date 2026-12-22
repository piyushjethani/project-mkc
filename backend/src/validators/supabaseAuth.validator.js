import { z } from 'zod';

const strongPassword = z
  .string({ required_error: 'Password is required.' })
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(/[A-Za-z]/, 'Password must include at least one letter.')
  .regex(/[0-9]/, 'Password must include at least one number.');

export const supabaseRegisterSchema = {
  body: z
    .object({
      fullName: z
        .string({ required_error: 'Full name is required.' })
        .trim()
        .min(2, 'Full name must be at least 2 characters.')
        .max(120, 'Full name is too long.'),
      email: z
        .string({ required_error: 'Email address is required.' })
        .trim()
        .toLowerCase()
        .email('Please enter a valid email address.'),
      phone: z
        .string({ required_error: 'Mobile number is required.' })
        .transform((val) => String(val || '').replace(/\D/g, '').slice(-10))
        .refine((val) => /^[6-9]\d{9}$/.test(val), {
          message: 'Please enter a valid 10-digit Indian mobile number.',
        }),
      password: strongPassword,
      confirmPassword: z.string({ required_error: 'Please confirm your password.' }),
      emailMarketingConsent: z.boolean().optional().default(false),
      whatsappMarketingConsent: z.boolean().optional().default(false),
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: 'Passwords do not match.',
    }),
};

export const supabaseLoginSchema = {
  body: z.object({
    email: z
      .string({ required_error: 'Email address is required.' })
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.'),
    password: z
      .string({ required_error: 'Password is required.' })
      .min(1, 'Password is required.'),
  }),
};

export const forgotPasswordSchema = {
  body: z.object({
    email: z
      .string({ required_error: 'Email address is required.' })
      .trim()
      .toLowerCase()
      .email('Please enter a valid email address.'),
  }),
};

export const resetPasswordSchema = {
  body: z
    .object({
      password: strongPassword,
      confirmPassword: z.string({ required_error: 'Please confirm your new password.' }),
      accessToken: z.string().optional(),
    })
    .refine((data) => data.password === data.confirmPassword, {
      path: ['confirmPassword'],
      message: 'Passwords do not match.',
    }),
};

export const syncSessionSchema = {
  body: z.object({
    accessToken: z.string({ required_error: 'Session token is required.' }).min(10),
    refreshToken: z.string().optional(),
  }),
};

export const updateUserRoleSchema = {
  body: z.object({
    role: z.enum(['user', 'admin'], {
      errorMap: () => ({ message: "Role must be either 'user' or 'admin'." }),
    }),
  }),
};

import { env } from 'cloudflare:workers';
import { APIError, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { admin } from 'better-auth/plugins';
import { emailOTP } from 'better-auth/plugins/email-otp';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { db } from '~/db';
import * as schema from '~/db/schema';
import { sendAuthEmail } from '~/lib/auth-email';
import { verifyImportedPassword } from '~/lib/imported-password';
import { takeEmail } from '~/server/core';
import { maySignUp } from '~/server/members';

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL || undefined,
  secret: env.BETTER_AUTH_SECRET || undefined,
  advanced: {
    defaultCookieAttributes: {
      sameSite: 'none',
      secure: true,
      partitioned: true
    }
  },
  database: drizzleAdapter(db, { provider: 'sqlite', schema }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    minPasswordLength: 10,
    // Nobody gets to the staff side with an address they haven't confirmed.
    requireEmailVerification: true,
    revokeSessionsOnPasswordReset: true,
    password: { verify: verifyImportedPassword }
  },
  emailVerification: { autoSignInAfterVerification: true },
  databaseHooks: {
    user: {
      create: {
        // Accounts are for the first owner and for invited people.
        before: async (user) => {
          if (!(await maySignUp({ db, now: new Date() }, user.email)))
            throw new APIError('FORBIDDEN', {
              message: 'Staff accounts are by invitation. Ask an owner for a link.'
            });
        }
      }
    }
  },
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 300,
      allowedAttempts: 3,
      disableSignUp: true,
      async sendVerificationOTP({ email, otp, type }) {
        if (!(await takeEmail({ db, now: new Date() })))
          throw new APIError('TOO_MANY_REQUESTS', {
            message: 'Today’s emails are used up. Please try again tomorrow.'
          });
        await sendAuthEmail({
          email,
          otp,
          type: type === 'change-email' ? 'email-verification' : type
        });
      }
    }),
    admin(),
    // Must be the last plugin so it can attach Set-Cookie to responses.
    tanstackStartCookies()
  ]
});

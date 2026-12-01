import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { twoFactor } from "better-auth/plugins";
import { after } from "next/server";

import { prisma } from "@/lib/db";
import { sendEmail } from "@/lib/email/send";
import { resetPasswordEmail, verifyEmailTemplate } from "@/lib/email/templates";

/**
 * The single better-auth instance.
 *
 * Deliberate choices worth naming:
 *
 * 1. `session.expiresIn` is one hour, matching the hand-rolled session it
 *    replaces. The 56 call sites read `session.expires` and assume that window.
 * 2. Inactive accounts are blocked in a `databaseHooks.session.create.before`
 *    hook instead of at the login endpoint. better-auth has no notion of
 *    `isActive`, so without this an admin-disabled user could still obtain a
 *    session; aborting session creation keeps the old guarantee that a
 *    deactivated account cannot stay signed in.
 * 3. `backgroundTasks.handler` routes better-auth's deferred work through
 *    Next's `after()`. By default better-auth *awaits* the reset email inside
 *    the request, which would make a known address answer measurably slower
 *    than an unknown one -- the timing oracle `request-password-reset` works
 *    hard to avoid elsewhere.
 * 4. `revokeSessionsOnPasswordReset` is on because a password change has to
 *    invalidate whatever session an attacker may already hold.
 * 5. Sign-up is public (S4): a visitor creates their own account and becomes
 *    the OWNER of a dealership that does not exist yet. The onboarding wizard
 *    (T5) creates the dealership and fills `User.tenantId`, so auth never
 *    learns what a dealership is.
 */
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  emailAndPassword: {
    enabled: true,
    // Sign-in is NOT gated on a verified address, even now that sign-up is
    // public: `requireEmailVerification` here is checked at **sign-in** for
    // every account (better-auth's `api/routes/sign-in.mjs`) and has no
    // per-sign-up variant, so turning it on would lock out every account that
    // exists today -- starting with the seeded admin, `emailVerified: false`.
    // The verification mail is sent on sign-up instead (see
    // `emailVerification.sendOnSignUp`), so a mistyped address is still caught
    // before a password reset has to reach it.
    //
    // `admin1234` is 9 characters, so a minimum of 10 would make the seeded
    // admin uncreatable. 8 is better-auth's default and still stricter than
    // the 6 the project enforced before.
    minPasswordLength: 8,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        ...resetPasswordEmail({ name: user.name, url }),
      });
    },
  },
  session: {
    expiresIn: 60 * 60,
    updateAge: 60 * 5,
  },
  emailVerification: {
    // A sign-up is the one moment a new address is introduced, so this is
    // where the verification mail belongs. It gates nothing by itself
    // (`emailAndPassword.requireEmailVerification` above stays off), which is
    // exactly why it can be on: the message is a courtesy, not a lock on the
    // account.
    sendOnSignUp: true,
    // Kept explicit at `false` as the recorded decision, with one caveat worth
    // knowing: for email + password, better-auth reads this key only for OAuth
    // providers. The switch that actually gates a password sign-in is
    // `emailAndPassword.requireEmailVerification` (see above), also off.
    requireEmailVerification: false,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        ...verifyEmailTemplate({ name: user.name, url }),
      });
    },
  },
  user: {
    additionalFields: {
      // Server-owned: `input: false` keeps a client from setting its own role
      // or reactivating itself through the sign-up payload.
      role: {
        type: "string",
        required: false,
        defaultValue: "COLLABORATOR",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
      // Declared only so the field is **never** client-settable: better-auth
      // drops any field it does not know about, so without this entry the
      // create hook below could not pin `tenantId` either (the adapter would
      // strip it). A sign-up has no dealership; the onboarding wizard (T5)
      // fills it later through Prisma.
      tenantId: {
        type: "string",
        required: false,
        defaultValue: null,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          // A sign-up always means the same thing: a new dealership OWNER.
          //
          // Two mechanisms hold that line. The `input: false` fields above
          // throw away a client-supplied `role`/`isActive` (better-auth would
          // otherwise reject them as not allowed), and this hook replaces the
          // COLLABORATOR default they fall back to. The admin-provisioned flow
          // (`POST /api/users`) writes through Prisma directly and never
          // reaches this hook, so it keeps choosing its own roles.
          //
          // `tenantId: null` is deliberate and valid: the dealership is created
          // by the onboarding wizard (T5), which then links it. Auth must not
          // know how to create a dealership.
          return { data: { role: "OWNER", isActive: true, tenantId: null } };
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          const user = await prisma.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });

          if (!user?.isActive) return false;

          return { data: session };
        },
      },
    },
  },
  plugins: [
    // TOTP only. The plugin also supports email/SMS OTP, which would need a
    // `sendOTP` handler and a channel; TOTP needs neither.
    twoFactor({
      issuer: "Car Agency",
    }),
  ],
  advanced: {
    backgroundTasks: {
      handler: (promise) => {
        // Attach the rejection handler now: `after()` only defers the await,
        // it does not stop an unhandled rejection from surfacing.
        const settled = promise.catch((error) => {
          console.error("[AUTH] Background task failed:", error);
        });

        try {
          after(() => settled);
        } catch {
          // No request scope (a script or a test): run it detached instead.
          void settled;
        }
      },
    },
    database: {
      // The schema declares `@default(uuid())`; let better-auth produce the
      // same shape instead of its shorter default identifier.
      generateId: () => crypto.randomUUID(),
    },
  },
});

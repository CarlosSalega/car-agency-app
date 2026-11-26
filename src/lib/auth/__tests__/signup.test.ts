// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The self-serve sign-up path, pinned at the seam that decides what a new
 * account is.
 *
 * Three things have to stay true and none of them are visible from the HTTP
 * layer alone:
 *
 * 1. A sign-up creates an **OWNER** with no tenant yet. The role cannot come
 *    from the request (`input: false` throws a client-supplied role away) and
 *    the additional field's default is COLLABORATOR, so the database hook is
 *    what actually makes a sign-up an owner. `tenantId` stays null on purpose:
 *    the dealership is created by the onboarding wizard (T5), not by auth.
 * 2. `sendOnSignUp` is on, so the address a password reset depends on gets
 *    verified, and the mail leaves through `sendEmail`, the single outbound
 *    path that never throws.
 * 3. Sign-in is still **not** gated on verification. The switch better-auth
 *    actually consults -- `emailAndPassword.requireEmailVerification` -- is
 *    checked at sign-in for *every* account (better-auth's
 *    `dist/api/routes/sign-in.mjs`), including the seeded admin whose
 *    `emailVerified` is false, so turning it on would lock out every account
 *    that exists today. There is no per-sign-up variant of that switch.
 *
 * The suite drives the real `auth` instance: the Prisma client is replaced by
 * an in-memory store with the shape the Prisma adapter calls, so the endpoint,
 * the input parser, the hooks and the stored row are all the production ones.
 */

type Row = Record<string, unknown>;

const state = vi.hoisted(() => {
  process.env.BETTER_AUTH_SECRET = "test-secret-for-the-signup-suite";
  process.env.BETTER_AUTH_URL = "http://localhost:3000";

  const rows: Record<"user" | "account" | "session" | "verification", Row[]> = {
    user: [],
    account: [],
    session: [],
    verification: [],
  };

  /**
   * Just enough of Prisma's where syntax for the queries these endpoints make:
   * equality, `AND`/`OR` clauses and nested `{ equals }` / `{ not }`.
   */
  function matches(row: Row, where?: Record<string, unknown>): boolean {
    if (!where) return true;

    return Object.entries(where).every(([key, expected]) => {
      if (key === "AND") {
        return (expected as Record<string, unknown>[]).every((clause) =>
          matches(row, clause),
        );
      }

      if (key === "OR") {
        return (expected as Record<string, unknown>[]).some((clause) =>
          matches(row, clause),
        );
      }

      const value = row[key];

      if (
        expected &&
        typeof expected === "object" &&
        !(expected instanceof Date)
      ) {
        const filter = expected as Record<string, unknown>;
        if ("equals" in filter) return value === filter.equals;
        if ("not" in filter) return value !== filter.not;
        if ("in" in filter)
          return (filter.in as unknown[]).includes(value as unknown);
        return true;
      }

      return value === expected;
    });
  }

  function model(rowsForModel: Row[]) {
    return {
      create: async ({ data }: { data: Row }) => {
        const row: Row = { id: crypto.randomUUID(), ...data };
        rowsForModel.push(row);
        return row;
      },
      findFirst: async ({ where }: { where?: Record<string, unknown> } = {}) =>
        rowsForModel.find((row) => matches(row, where)) ?? null,
      findUnique: async ({ where }: { where?: Record<string, unknown> } = {}) =>
        rowsForModel.find((row) => matches(row, where)) ?? null,
      findMany: async ({ where }: { where?: Record<string, unknown> } = {}) =>
        rowsForModel.filter((row) => matches(row, where)),
      update: async ({
        where,
        data,
      }: {
        where?: Record<string, unknown>;
        data: Row;
      }) => {
        const row = rowsForModel.find((candidate) => matches(candidate, where));
        if (!row) return null;
        Object.assign(row, data);
        return row;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where?: Record<string, unknown>;
        data: Row;
      }) => {
        const hits = rowsForModel.filter((row) => matches(row, where));
        for (const row of hits) Object.assign(row, data);
        return { count: hits.length };
      },
      delete: async () => ({}),
      deleteMany: async ({
        where,
      }: { where?: Record<string, unknown> } = {}) => {
        const keep = rowsForModel.filter((row) => !matches(row, where));
        const count = rowsForModel.length - keep.length;
        rowsForModel.length = 0;
        rowsForModel.push(...keep);
        return { count };
      },
      count: async ({ where }: { where?: Record<string, unknown> } = {}) =>
        rowsForModel.filter((row) => matches(row, where)).length,
    };
  }

  type EmailInput = {
    to: string;
    subject: string;
    html: string;
    text: string;
  };

  return {
    rows,
    sendEmail: vi.fn<(input: EmailInput) => Promise<{ ok: true; id: string }>>(
      async () => ({ ok: true, id: "email-1" }),
    ),
    prisma: {
      user: model(rows.user),
      account: model(rows.account),
      session: model(rows.session),
      verification: model(rows.verification),
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: state.prisma }));

vi.mock("@/lib/email/send", () => ({
  sendEmail: state.sendEmail,
  isEmailConfigured: () => true,
}));

// `after()` only exists inside a request scope. Running the task immediately
// keeps the deferred verification mail observable in this suite.
vi.mock("next/server", () => ({
  after: (task: () => unknown) => {
    void task();
  },
}));

import { auth } from "@/lib/auth/server";

function signUpBody(overrides: Record<string, unknown> = {}) {
  return {
    name: "Concesionaria Nueva",
    email: "duenio@ejemplo.com",
    password: "secreto1234",
    ...overrides,
  };
}

/**
 * better-auth's endpoint input is generated from its own schema, which knows
 * only the fields it declares. The point of these cases is precisely the
 * fields it does not (`role`, `isActive`, `tenantId`), so the body is handed
 * over as-is and the endpoint -- not the test -- decides what survives.
 */
function signUp(overrides: Record<string, unknown> = {}) {
  return auth.api.signUpEmail({ body: signUpBody(overrides) as never });
}

beforeEach(() => {
  for (const rows of Object.values(state.rows)) rows.length = 0;
  state.sendEmail.mockClear();
});

describe("self-serve sign-up", () => {
  it("creates an OWNER with no dealership yet", async () => {
    await signUp();

    expect(state.rows.user).toHaveLength(1);

    const [user] = state.rows.user;

    expect(user).toMatchObject({
      name: "Concesionaria Nueva",
      email: "duenio@ejemplo.com",
      role: "OWNER",
      isActive: true,
      // An owner awaiting onboarding: the wizard creates the dealership and
      // fills `tenantId` (T5).
      tenantId: null,
      // Nothing about a sign-up itself verifies an address.
      emailVerified: false,
    });

    const [account] = state.rows.account;
    expect(account).toMatchObject({
      userId: user.id,
      providerId: "credential",
    });
    expect(String(account.password)).not.toBe("secreto1234");
  });

  it("neutralizes a client-supplied role, isActive and tenantId", async () => {
    await signUp({
      role: "ADMIN",
      isActive: false,
      tenantId: "tenant-de-otro",
    });

    const [user] = state.rows.user;

    expect(user.role).toBe("OWNER");
    expect(user.isActive).toBe(true);
    expect(user.tenantId).toBeNull();
  });

  it("mails the verification link of the address it just created", async () => {
    await signUp();

    expect(state.sendEmail).toHaveBeenCalledTimes(1);

    const [message] = state.sendEmail.mock.calls[0];

    expect(message).toMatchObject({ to: "duenio@ejemplo.com" });
    expect(message.subject).toBe("Confirmá tu dirección de email");
    expect(message.html).toContain("/verify-email?token=");
  });
});

describe("sign-up configuration", () => {
  it("serves email + password sign-up", () => {
    expect(auth.options.emailAndPassword?.enabled).toBe(true);
  });

  it("sends the verification email on sign-up", () => {
    expect(auth.options.emailVerification?.sendOnSignUp).toBe(true);
  });

  it("does not gate sign-in on a verified address", () => {
    // Enforced at sign-in for every account, and the seeded admin plus every
    // account that predates this feature are unverified. The key is not part
    // of the inferred literal type because it is absent from the config, which
    // is the default (`false`); the cast reads it as better-auth does.
    const emailAndPassword = auth.options.emailAndPassword as {
      requireEmailVerification?: boolean;
    };

    expect(emailAndPassword.requireEmailVerification).not.toBe(true);
  });
});

describe("behaviour this change must not disturb", () => {
  it("still refuses to open a session for an inactive account", async () => {
    const hook = auth.options.databaseHooks?.session?.create?.before;
    expect(hook).toBeTypeOf("function");

    state.rows.user.push({ id: "user-off", isActive: false });
    state.rows.user.push({ id: "user-on", isActive: true });

    await expect(
      hook!({ userId: "user-off", token: "tok" } as never),
    ).resolves.toBe(false);
    await expect(
      hook!({ userId: "user-on", token: "tok" } as never),
    ).resolves.toMatchObject({ data: { userId: "user-on" } });
  });

  it("keeps the two-factor plugin installed", () => {
    const ids = (auth.options.plugins ?? []).map((plugin) => plugin.id);

    expect(ids).toContain("two-factor");
  });
});

import type { Logger } from "@/modules/image-uploads";
import { createBetterAuthActorResolver } from "@/modules/image-uploads/adapters/better-auth";
import { createUploadHandler } from "@/modules/image-uploads/next";

import { getSession } from "@/lib/auth";
import { imageProvider } from "@/lib/images/provider";

/**
 * `/api/onboarding/logo` — stores the dealership's logo before the dealership
 * exists.
 *
 * The wizard runs before there is a tenant, so `/api/upload` cannot serve it:
 * that route stamps an `ImageUpload` row with the caller's tenant, and the
 * caller has none yet. Here the file is uploaded and the key is returned
 * **unrecorded**; `POST /api/onboarding` writes the row against the tenant it
 * creates, inside its transaction (see `createDealership`). An upload the person
 * abandons therefore has no row, which is precisely the orphan the sweep already
 * knows how to remove.
 *
 * Everything else is the module's pipeline, reused rather than re-implemented:
 * authenticate (401 for no session or a deactivated account) → validate the size
 * and the type → provider. Only POST is exported; there is nothing here to
 * delete, because a key with no row is not yet anybody's.
 */
const logger: Logger = {
  warn: (message, context) => console.warn(message, context),
  error: (message, context) => console.error(message, context),
};

const { POST } = createUploadHandler({
  provider: imageProvider,

  logger,

  getActor: createBetterAuthActorResolver({ getSession: () => getSession() }),

  // The same limits as `/api/upload`: a logo is an image like any other, and a
  // second set of numbers would be a second policy to keep in sync.
  validate: { maxBytes: 15 * 1024 * 1024, mimePrefixes: ["image/"] },
});

export { POST };

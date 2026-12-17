import { HTTPClient, Polar } from "@polar-sh/sdk";

// Requests without a Polar-Version header get "Current", which Polar switches
// to 2027-01 in January 2027 — and that version's checkouts.create rejects a
// single product_id (requires a `products` array), so checkout would break on
// a date, not on a deploy. Pin the version explicitly.
// TODO: on @polar-sh/sdk 1.x drop the hook and import from "@polar-sh/sdk/2026-10".
export const POLAR_API_VERSION = "2026-10";

export function createPolarClient(accessToken: string, server: "production" | "sandbox"): Polar {
  const httpClient = new HTTPClient().addHook("beforeRequest", (req) => {
    req.headers.set("Polar-Version", POLAR_API_VERSION);
  });
  return new Polar({ accessToken, server, httpClient });
}

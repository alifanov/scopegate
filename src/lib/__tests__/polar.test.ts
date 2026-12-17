import { afterEach, expect, it, vi } from "vitest";
import { createPolarClient, POLAR_API_VERSION } from "../polar";

afterEach(() => {
  vi.unstubAllGlobals();
});

it("sends the pinned Polar-Version header", async () => {
  const fetchMock = vi.fn(async () => new Response("{}", { status: 404 }));
  vi.stubGlobal("fetch", fetchMock);

  await createPolarClient("polar_test", "sandbox")
    .products.list({})
    .catch(() => {});

  expect(fetchMock).toHaveBeenCalled();
  const req = (fetchMock.mock.calls[0] as unknown[])[0] as Request;
  expect(POLAR_API_VERSION).toBe("2026-10");
  expect(req.headers.get("Polar-Version")).toBe("2026-10");
});

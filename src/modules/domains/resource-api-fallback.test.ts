import { beforeEach, describe, expect, it, vi } from "vitest";

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), patch: vi.fn(), delete: vi.fn() }));

vi.mock("@/lib/apiClient", () => ({ apiClient: http, getRaw: vi.fn() }));

const failure = (status: number, message: string) =>
  Object.assign(new Error(message), { response: { status, data: { statusCode: status, type: "notFound", message } } });

const missingRoute = (path: string) => failure(404, `GET ${path} can not be found`);

const resource = { id: "room-1", name: "Room 1", domain: "open-paas.org", administrators: [] };

// The API version is learnt once per page session: every test starts a fresh one
const loadApiClient = () => import("./api-client");

describe("resource API version", () => {
  beforeEach(() => {
    vi.resetModules();
    Object.values(http).forEach((fn) => fn.mockReset());
  });

  it("keeps the domain-scoped API after the 404 of an unknown resource", async () => {
    const { getResource, getResources } = await loadApiClient();
    http.get.mockRejectedValueOnce(failure(404, "Resource does not exist"));

    await expect(getResource("open-paas.org", "000000000000000000000000")).rejects.toThrow("Resource does not exist");
    expect(http.get).toHaveBeenCalledTimes(1);

    http.get.mockResolvedValueOnce([resource]);
    await expect(getResources("open-paas.org")).resolves.toEqual([resource]);
    expect(http.get).toHaveBeenLastCalledWith("/domains/open-paas.org/resources");
  });

  it("keeps the domain-scoped API after a refused creation", async () => {
    const { createResource, getResources } = await loadApiClient();
    http.post.mockRejectedValueOnce(failure(400, "Invalid administrator"));

    await expect(createResource({ name: "Room", description: "", icon: "home", domain: "open-paas.org", creator: "a@open-paas.org", administrators: [] }))
      .rejects.toThrow("Invalid administrator");
    expect(http.post).toHaveBeenCalledTimes(1);

    http.get.mockResolvedValueOnce([resource]);
    await getResources("open-paas.org");
    expect(http.get).toHaveBeenLastCalledWith("/domains/open-paas.org/resources");
  });

  it("falls back to the legacy API when the domain-scoped route is missing, and keeps it", async () => {
    const { getResource, getResources } = await loadApiClient();
    http.get
      .mockRejectedValueOnce(missingRoute("/domains/open-paas.org/resources"))
      .mockResolvedValueOnce([resource])
      .mockResolvedValueOnce(resource);

    await expect(getResources("open-paas.org")).resolves.toEqual([resource]);
    expect(http.get).toHaveBeenLastCalledWith("/resources?domain=open-paas.org");

    await expect(getResource("open-paas.org", "room-1")).resolves.toEqual(resource);
    expect(http.get).toHaveBeenLastCalledWith("/resources/room-1");
    expect(http.get).toHaveBeenCalledTimes(3);
  });

  it("keeps the domain-scoped API once it answered", async () => {
    const { getResource, getResources } = await loadApiClient();
    http.get.mockResolvedValueOnce([resource]).mockRejectedValueOnce(failure(404, "Resource does not exist"));

    await getResources("open-paas.org");
    await expect(getResource("open-paas.org", "unknown")).rejects.toThrow("Resource does not exist");
    expect(http.get).toHaveBeenLastCalledWith("/domains/open-paas.org/resources/unknown");
    expect(http.get).toHaveBeenCalledTimes(2);
  });
});

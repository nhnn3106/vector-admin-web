import { configureStore } from "@reduxjs/toolkit";
import { afterEach, expect, it, vi } from "vitest";
import { baseApi } from "./baseApi";

const network = vi.hoisted(() => vi.fn(async () => ({ data: { ok: true } })));
vi.mock("@reduxjs/toolkit/query/react", async () => ({
  ...(await vi.importActual("@reduxjs/toolkit/query/react")),
  fetchBaseQuery: () => network,
}));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  network.mockClear();
});

const api = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    mockGuardProbe: builder.mutation<unknown, string>({
      query: (method) => ({ url: "/ui-test-probe", method }),
    }),
  }),
});
const store = () =>
  configureStore({
    reducer: { [api.reducerPath]: api.reducer },
    middleware: (getDefault) => getDefault().concat(api.middleware),
  });

it("rejects business writes before HTTP in mock mode but allows reads", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubGlobal("window", {
    location: {
      href: "http://localhost:3000/admin/dispatch?agentUiMock=advisory",
    },
  });
  const testStore = store();
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const result = await testStore.dispatch(
      api.endpoints.mockGuardProbe.initiate(method),
    );
    expect(result.error).toMatchObject({
      status: "CUSTOM_ERROR",
      error: "UI_MOCK_READ_ONLY",
    });
  }
  expect(network).not.toHaveBeenCalled();
  await testStore.dispatch(api.endpoints.mockGuardProbe.initiate("GET"));
  expect(network).toHaveBeenCalledOnce();
});

it.each(["production", "development"])(
  "preserves HTTP with mock off in %s",
  async (environment) => {
    vi.stubEnv("NODE_ENV", environment);
    vi.stubGlobal("window", {
      location: {
        href:
          environment === "production"
            ? "http://localhost:3000/admin/dispatch?agentUiMock=advisory"
            : "http://localhost:3000/admin/dispatch",
      },
    });
    await store().dispatch(api.endpoints.mockGuardProbe.initiate("POST"));
    expect(network).toHaveBeenCalledOnce();
  },
);

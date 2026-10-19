import { afterEach, describe, expect, it, vi } from "vitest";
import config from "../../next.config";
afterEach(() => vi.unstubAllEnvs());
describe("isolated approval UI development realm", () => {
  it("cannot override production routing even with all local opt-in variables set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AGENT_E2E_GATEWAY_URL", "http://127.0.0.1:18080");
    vi.stubEnv("NEXT_PUBLIC_AGENT_E2E_REALM", "agent-e2e");
    vi.stubEnv("API_GATEWAY_URL", "http://default-gateway.test");
    const rules = JSON.stringify(await config.rewrites?.());
    expect(rules).toContain("http://default-gateway.test");
    expect(rules).not.toContain("18080");
  });
  it("selects the exact approved local Gateway only when development explicitly opts in", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("AGENT_E2E_GATEWAY_URL", "http://127.0.0.1:18080");
    expect(JSON.stringify(await config.rewrites?.())).toContain("http://127.0.0.1:18080");
    vi.stubEnv("AGENT_E2E_GATEWAY_URL", "http://another-realm.test");
    expect(JSON.stringify(await config.rewrites?.())).not.toContain("another-realm");
    expect(JSON.stringify(await config.rewrites?.())).not.toContain("18080");
  });
});

---
name: "Tech Conventions"
description: "Technology, architecture, and code convention guidelines for the Vector Admin Web project"
---

# Tech Conventions & Best Practices

## Manual dispatch pending offers (2026-10-21)

`ManualAssignResponse` discriminates `manifest` (OFFERED) and `addon-offer`
(PENDING). The board validates the returned destination/state before showing
success, explains that the driver must accept, and refreshes authoritative data.
An immediate ref guard blocks duplicate manual submissions while RTK Query
tracks loading. Errors explain insufficient available balance, stale snapshots,
partial routing and dependency failures in Vietnamese. Money, route and status
snapshots remain server-owned; never send wallet values in manual requests.
Empty/omitted units mean remaining CREATED units (legacy: item quantities).
Result/error unit tests cover client interpretation; no browser/driver E2E claim.

## Dispatcher Agent operator presentation (2026-10-21)

The board shows a compact business summary; review opens a native modal dialog
with focus containment and Escape dismissal. Resolve driver names, plates, order
codes and addresses from already-loaded board data via `agentPresentation.ts`;
never invent labels or fetch one endpoint per proposal. Only business labels,
estimated duration/distance and operator actions are visible by default. Even
expanded operator details must use business names/codes and Vietnamese labels;
never render UUIDs, fingerprints, raw enums, evidence references or receipts.
Internal references remain unchanged in API data for validation and traceability.
Unknown reason codes use a neutral Vietnamese fallback, never the raw code.
Processing history resolves the trip code from existing board metadata and
timestamps use Asia/Ho_Chi_Minh explicitly. Verified checks describe the snapshot
at analysis time, not a claim about the current eligibility of an expired offer.
The shared route is shown once; each proposal retains its exact stop sequence in
route details. Disabled LLM configuration is not displayed in the operator view.
Approval RBAC, TTL, immutable references, persisted idempotency and authoritative
readback remain unchanged. The action label is "Gửi lời mời"; approval alone is not
driver acceptance, and the current offer state is described in Vietnamese.

This skill establishes the standards for technology, coding practices, and libraries used in the **Vector Admin Web** project to ensure consistency.

## 1. Primary Tech Stack
- **Framework**: Next.js (Using App Router `src/app`).
- **Language**: TypeScript (`.ts`, `.tsx`). Always use TypeScript instead of JavaScript. Minimize the use of `any`. Define Interfaces/Types clearly.
- **State Management & Data Fetching**: Redux Toolkit, React-Redux & RTK Query. 
  - (Custom hooks `useAppDispatch`, `useAppSelector` are located in `src/store/hooks.ts`).
  - Use **RTK Query** as the default method for API calls and server state management.
- **Styling**: Tailwind CSS. Use Tailwind utility classes. Theme color palette is configured in `tailwind.config.ts`. CSS Variables can be used in `globals.css` if dynamic theming is needed.

## 2. Code Conventions
- **Components**: Use Functional Components (Arrow Functions).
- **Hooks**: Follow the Rules of React Hooks (do not call hooks inside loops or conditions).
- **Import/Export**: 
  - Encourage the use of the `@/` alias instead of long relative paths (e.g., `@/components/ui/Button`).
  - Prefer Named Exports over Default Exports (Except for default Next.js Page/Layout files which require Default Exports).
- **Asynchronous Processing (Async/Await)**:
  - Always use `async/await` instead of `.then().catch()`.
  - Wrap API calls in `try...catch` blocks.
- **Naming**:
  - Components, Interfaces, Types: `PascalCase`.
  - Variables, Functions, Hooks: `camelCase`.
  - Constants, Environment Variables: `UPPER_SNAKE_CASE`.

## 3. UI/UX Standards
- The interface must lean towards a modern, Premium UI Design.
- Apply techniques such as Glassmorphism (blurred backgrounds), Gradients, and subtle shadows.
- Support both **Light Mode** and **Dark Mode** via CSS variables in `:root` and `@media (prefers-color-scheme: dark)`.

## 4. API & Data Handling
- MANDATORY use of **RTK Query** (`createApi`) for all server data fetching tasks (GET, POST, PUT, DELETE).
- Define API slice files in `src/store/api/` or `src/services/`.
- Avoid using `createAsyncThunk` unless there is extremely complex logic that doesn't fit with RTK Query.
- Utilize RTK Query's auto-generated hooks (e.g., `useGetUsersQuery`, `useUpdateUserMutation`).

## Dispatcher Agent operator reads (2026-10-13)

Dispatch Board renders features/agent/components/DispatcherAgentPanel using store/api/agentApi.ts and hooks/useDispatcherAgent.ts. The existing authenticated RTK baseApi supplies tokens/refresh. GET /v1/agent/cases?limit=5 polls every 15 seconds, with a bounded fetch timeout and no mutation endpoint. types/agent.ts and lib/agentAdvisory.ts define and validate only an operator projection; backend C1 decision/storage contracts are unchanged. Authority-bearing payloads, proposals and invalid snapshots are unavailable, never converted into advisory. The panel has a fixed-height scroll region, loading skeleton, empty/pending/disabled/unavailable/forbidden states, stored timestamp and source manifest identity. It never falls back to DEMO or feeds drag/assignment payloads. Existing demo/card tests remain available. vitest.config.ts supplies the established @ path alias for feature tests. See D:/KLTN/project/acceptance-evidence/agent-runtime-integration-20261013.md; first real UI flow remains pending isolated activation.
## Human Approval UI (2026-10-18)

AgentVrpProposals renders AgentProposalApproval only for real persisted Decision IDs;
UI MOCK never mounts mutation controls. Existing authenticated RTK Query supplies
POST/GET on /v1/dispatch/agent-proposals/:proposalId/approval. The UI uses the approved
reference-only DTO, confirmation that APPROVE creates OFFERED (not ASSIGNED), an
optional rejection reason, TTL/current-state gates, loading/errors, actor-scoped
receipt readback and current offer status. Server RBAC/revalidation remains the
security boundary. sessionStorage retains each action's UUID and original payload
across remount/reload/timeouts; readback precedes retries and follows POST. Corrupt
storage or invalid response references fail closed. No frontend-inferred success.

Development-only AGENT_E2E_GATEWAY_URL=http://127.0.0.1:18080 selects isolated Gateway
rewrites. NEXT_PUBLIC_AGENT_E2E_REALM=agent-e2e labels the UI and selects matching
socket origin. Both are ignored in production, default routing is unchanged, and
local values live in ignored .env.local. Gateway test bootstrap rejects non-E2E
business routes; only auth-session endpoints share local IAM. A visible link above
the Dispatch search scrolls to #dispatcher-agent. This is real backend testing,
not agentUiMock. Browser interaction evidence is reported separately from tests.

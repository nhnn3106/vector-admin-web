import { describe, expect, it } from 'vitest';
import { parseCascadingDiagnosis, parseRejectionWarnings } from './rejectionWarning';

const W = '11111111-1111-4111-8111-111111111111';
const id = (n: number) => `${n}${n}${n}${n}${n}${n}${n}${n}-${n}${n}${n}${n}-4${n}${n}${n}-8${n}${n}${n}-${String(n).repeat(12)}`;
const warning = (overrides: Record<string, unknown> = {}) => ({
  warningId: W,
  sourceManifestId: id(2),
  parentOrderId: id(3),
  shipmentUnitIds: [id(4)],
  createdAt: '2026-10-25T00:00:00.000Z',
  threshold: { rejectionCount: 2, distinctDriverCount: 2, windowSeconds: 900, offerAttempt: 2, maxRedispatchAttempts: 3, streakStartedAt: '2026-10-25T00:00:00.000Z', outcomeIds: [id(5), id(6)] },
  current: { rejectionCount: 2, distinctDriverCount: 2, timeoutCount: 0, reportedReasons: { UNSPECIFIED: 1, OTHER: 1, PICKUP_TOO_FAR: 0 } },
  timeline: [
    { outcomeId: id(5), outcome: 'DRIVER_REJECTED', reasonCode: 'UNSPECIFIED', reasonNote: null, driverId: id(7), manifestId: id(2), at: '2026-10-25T00:00:00.000Z' },
    { outcomeId: id(6), outcome: 'DRIVER_REJECTED', reasonCode: 'OTHER', reasonNote: '<script>alert(1)</script>', driverId: id(8), manifestId: id(9), at: '2026-10-25T00:01:00.000Z' },
  ],
  lifecycle: 'ACTIVE',
  lifecycleVerified: true,
  observedAt: '2026-10-25T00:02:00.000Z',
  agentCaseId: null,
  diagnosticStatus: 'UNKNOWN',
  ...overrides,
});

describe('parseRejectionWarnings', () => {
  it('keeps counts, drops zero reason counts and keeps a driver note verbatim', () => {
    const [parsed] = parseRejectionWarnings({ data: [warning()] });
    expect(parsed.current.reportedReasons).toEqual({ UNSPECIFIED: 1, OTHER: 1 });
    expect(parsed.timeline[1].reasonNote).toBe('<script>alert(1)</script>');
    expect(parsed.lifecycle).toBe('ACTIVE');
  });
  it.each([
    ['unknown lifecycle', { lifecycle: 'DONE' }],
    ['unknown reason code', { current: { rejectionCount: 2, distinctDriverCount: 2, timeoutCount: 0, reportedReasons: { NOPE: 1 } } }],
    ['bad id', { warningId: 'x' }],
    ['missing timeline', { timeline: null }],
  ])('rejects a response with %s', (_, overrides) => {
    expect(() => parseRejectionWarnings({ data: [warning(overrides)] })).toThrow('REJECTION_WARNINGS_RESPONSE_INVALID');
  });
  it('rejects a non-envelope response', () => {
    expect(() => parseRejectionWarnings([warning()])).toThrow();
  });
});

const caseResponse = (snapshot: unknown) => ({
  data: {
    caseId: id(1),
    caseKind: 'CASCADING_REJECTION',
    sourceWarningId: W,
    sourceManifestId: id(2),
    state: 'OPEN',
    run: { runId: id(3), status: 'SUCCEEDED', outcome: 'ADVISORY' },
    decision: snapshot ? { decisionId: id(4), snapshot } : null,
  },
});
const advisorySnapshot = (lifecycle: string | null = 'ACTIVE') => ({
  kind: 'ADVISORY',
  reason: 'CASCADING_REJECTION_REVIEW',
  executionAuthority: false,
  preparedAt: '2026-10-25T00:03:00.000Z',
  cascadingRejection: {
    warningId: W,
    diagnoses: [{ code: 'REPEATED_REPORTED_REASON', basis: 'DRIVER_REPORTED', reasonCode: 'INSUFFICIENT_ESCROW', evidenceRefs: [] }],
    suggestions: [
      { code: 'REVIEW_ESCROW_REQUIREMENT', basis: 'DRIVER_REPORTED', evidenceRefs: [] },
      { code: 'MANUAL_DISPATCH_REVIEW', basis: 'SYSTEM_VERIFIED', evidenceRefs: [] },
    ],
    verifiedFacts: [{ field: 'DECLARED_VALUE_TOTAL', value: '5000000', basis: 'SYSTEM_VERIFIED', evidenceRef: `order:${id(3)}` }],
    unknownFields: ['WALLET_BALANCE'],
    lifecycleAtCompletion: { lifecycle, verified: lifecycle !== null, observedAt: '2026-10-25T00:03:00.000Z' },
  },
});

describe('parseCascadingDiagnosis', () => {
  it('reads a completed deterministic advisory', () => {
    const parsed = parseCascadingDiagnosis(caseResponse(advisorySnapshot('RESOLVED')), W);
    expect(parsed.advisory?.diagnosis).toEqual({ code: 'REPEATED_REPORTED_REASON', basis: 'DRIVER_REPORTED', reasonCode: 'INSUFFICIENT_ESCROW' });
    expect(parsed.advisory?.suggestions.map((s) => s.code)).toContain('MANUAL_DISPATCH_REVIEW');
    expect(parsed.advisory?.lifecycleAtCompletion).toBe('RESOLVED');
  });
  it('treats a case without a decision as not yet diagnosed', () => {
    expect(parseCascadingDiagnosis(caseResponse(null), W).advisory).toBeNull();
  });
  it('refuses a case of another warning or kind', () => {
    expect(() => parseCascadingDiagnosis(caseResponse(advisorySnapshot()), id(9))).toThrow();
    const exhausted = caseResponse(advisorySnapshot());
    exhausted.data.caseKind = 'REDISPATCH_EXHAUSTED';
    expect(() => parseCascadingDiagnosis(exhausted, W)).toThrow();
  });
  it('ignores a snapshot that carries execution authority', () => {
    expect(parseCascadingDiagnosis(caseResponse({ ...advisorySnapshot(), executionAuthority: true }), W).advisory).toBeNull();
  });
});

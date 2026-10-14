import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DispatcherAdvisoryCard } from './DispatcherAdvisoryCard';
import { DEMO_DISPATCHER_ADVISORY } from '../../lib/dispatcher-advisory-demo';

describe('DispatcherAdvisoryCard', () => {
  it('shows the synthetic exhausted case and investigation gap without execution controls', () => {
    const html = renderToStaticMarkup(<DispatcherAdvisoryCard advisory={DEMO_DISPATCHER_ADVISORY} mode="DEMO" />);
    for (const text of ['DEMO', 'case_DEMO001', 'REJECTED', 'RETRY_EXHAUSTED', 'SIMULATION_MISSING', 'Evidence summary', 'không phải kết quả từ Agent live']) {
      expect(html).toContain(text);
    }
    for (const summary of DEMO_DISPATCHER_ADVISORY.evidenceSummary) expect(html).toContain(summary);
    expect(html).not.toMatch(/<(button|a|input|form)\b/);
    expect(DEMO_DISPATCHER_ADVISORY.decision).toMatchObject({
      kind: 'ADVISORY', actionable: false, executionAuthority: false,
      persistent: false, liveInferenceGate: 'BLOCKED_LIVE_INFERENCE',
    });
  });

  it('renders a replacement projection without coupling the card to the fixture', () => {
    const advisory = {
      ...DEMO_DISPATCHER_ADVISORY,
      decision: { ...DEMO_DISPATCHER_ADVISORY.decision, caseRef: 'case_next', reason: 'EVIDENCE_STALE', evidenceRefs: [] },
      reasonSummary: 'Evidence needs refreshing.',
      evidenceSummary: ['Snapshot is stale.'],
    };
    const html = renderToStaticMarkup(<DispatcherAdvisoryCard advisory={advisory} mode="LIVE" />);
    expect(html).toContain('case_next');
    expect(html).toContain('EVIDENCE_STALE');
    expect(html).toContain('Snapshot is stale.');
    expect(html).not.toContain('DEMO');
  });
});

/**
 * Jira issue panel "Decision check" (jira:issueContext, Phase 3).
 *
 * Shows past decisions that may conflict with this issue (its summary and
 * description), then related ones. Each shows what was decided, who, when,
 * why, and a link to the source. "Not relevant" hides a decision on this
 * issue for everyone.
 *
 * UI Kit only: every component comes from @forge/react (no HTML elements).
 * Data comes from the resolver in src/panel/resolver.js via invoke().
 */

import React, { useEffect, useState, useCallback } from 'react';
import ForgeReconciler, {
  Box,
  Button,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  EmptyState,
} from '@forge/react';
import { invoke, rovo } from '@forge/bridge';

// Must match the rovo:agent module in manifest.yml.
const AGENT = { type: 'forge', agentName: 'Decision Keeper', agentKey: 'decision-keeper' };

/** "2026-11-03T12:00:00Z" -> "3 Nov 2026" (falls back to the raw value). */
function formatDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso || 'unknown date';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Longest issue text we put in the Rovo prompt (keeps the chat message readable).
const PROMPT_TEXT_MAX = 600;

/**
 * The question sent to Decision Keeper. It includes the issue's own text,
 * because the agent has no action that reads Jira issues: given only
 * "CLSD-6" it would have to guess what the issue says.
 */
function rovoPrompt(data) {
  const text = String(data?.issueText || '').replace(/\s+/g, ' ').trim();
  const shortText = text.length > PROMPT_TEXT_MAX ? `${text.slice(0, PROMPT_TEXT_MAX)}…` : text;
  if (!shortText) return `Does issue ${data.issueKey} conflict with any past decision? Explain why, with sources.`;
  return `Does issue ${data.issueKey} conflict with any past decision? Explain why, with sources. The issue says: "${shortText}"`;
}

/** One decision: what, who, when, why, source, and the "Not relevant" button. */
function DecisionCard({ item, onHide, hiding }) {
  const isConflict = item.verdict === 'possible conflict';
  return (
    <Box padding="space.100" backgroundColor={isConflict ? 'color.background.warning' : 'color.background.neutral'}>
      <Stack space="space.075">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Lozenge appearance={isConflict ? 'moved' : 'default'}>{isConflict ? 'Possible conflict' : 'Related'}</Lozenge>
          <Text weight="semibold">{item.title}</Text>
        </Inline>
        <Text size="small">
          Decided by {item.decidedBy || 'unknown'} on {formatDate(item.decidedAt)}
        </Text>
        <Text>Why: {item.rationale}</Text>
        <Text size="small" color="color.text.subtlest">
          {item.reason}
        </Text>
        {item.replacedDecision && (
          <Text size="small">Replaces the earlier decision "{item.replacedDecision.title}".</Text>
        )}
        <Inline space="space.100" alignBlock="center" shouldWrap>
          {item.sourceUrl ? (
            <Link href={item.sourceUrl} openNewTab>
              Open source
            </Link>
          ) : (
            <Text size="small">No source link recorded</Text>
          )}
          <Button appearance="subtle" spacing="compact" isDisabled={hiding} onClick={() => onHide(item.id)}>
            Not relevant
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
}

function App() {
  // status: 'loading' | 'ready' | 'error'
  const [status, setStatus] = useState('loading');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [hidingId, setHidingId] = useState(null);
  const [actionError, setActionError] = useState(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      setData(await invoke('getConflicts'));
      setStatus('ready');
    } catch (err) {
      setError(err?.message || 'Something went wrong.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Hide a decision on this issue, then remove it from the list right away.
  const hide = async (decisionId) => {
    setHidingId(decisionId);
    setActionError(null);
    try {
      await invoke('markNotRelevant', { decisionId });
      setData((prev) => ({
        ...prev,
        conflicts: (prev.conflicts || []).filter((d) => d.id !== decisionId),
        related: (prev.related || []).filter((d) => d.id !== decisionId),
        hiddenNotRelevant: (prev.hiddenNotRelevant || 0) + 1,
      }));
    } catch (err) {
      setActionError(err?.message || 'Could not hide that decision.');
    } finally {
      setHidingId(null);
    }
  };

  const showHidden = async () => {
    setActionError(null);
    try {
      await invoke('showHidden');
      await load();
    } catch (err) {
      setActionError(err?.message || 'Could not show hidden decisions.');
    }
  };

  // Opens Decision Keeper in the Rovo sidebar with a ready-made question.
  const askRovo = async () => {
    try {
      await rovo.open({
        ...AGENT,
        prompt: rovoPrompt(data),
      });
    } catch (err) {
      setActionError('Rovo is not available on this site.');
    }
  };

  if (status === 'loading') {
    return (
      <Inline space="space.100" alignBlock="center">
        <Spinner size="small" label="Checking past decisions" />
        <Text>Checking past decisions…</Text>
      </Inline>
    );
  }

  if (status === 'error') {
    return (
      <SectionMessage appearance="error" title="Could not check decisions">
        <Text>{error}</Text>
        <Button onClick={load}>Try again</Button>
      </SectionMessage>
    );
  }

  const conflicts = data?.conflicts || [];
  const related = data?.related || [];
  const hiddenCount = data?.hiddenNotRelevant || 0;
  const noAccess = (data?.hiddenNoAccess || 0) + (data?.unverified || 0);

  return (
    <Stack space="space.200">
      {actionError && (
        <SectionMessage appearance="error">
          <Text>{actionError}</Text>
        </SectionMessage>
      )}

      {conflicts.length === 0 && related.length === 0 && (
        <EmptyState header="No related decisions" description="Nothing in the Decision Ledger relates to this issue." />
      )}

      {conflicts.length > 0 && (
        <Stack space="space.100">
          <Heading size="xsmall">Possible conflict ({conflicts.length})</Heading>
          {conflicts.map((item) => (
            <DecisionCard key={item.id} item={item} onHide={hide} hiding={hidingId === item.id} />
          ))}
        </Stack>
      )}

      {related.length > 0 && (
        <Stack space="space.100">
          <Heading size="xsmall">Related decisions ({related.length})</Heading>
          {related.map((item) => (
            <DecisionCard key={item.id} item={item} onHide={hide} hiding={hidingId === item.id} />
          ))}
        </Stack>
      )}

      {noAccess > 0 && (
        <Text size="small" color="color.text.subtlest">
          {noAccess} decision(s) not shown because you can't view their source.
        </Text>
      )}

      <Inline space="space.100" shouldWrap>
        {conflicts.length > 0 && (
          <Button appearance="discovery" spacing="compact" onClick={askRovo}>
            Ask Decision Keeper why
          </Button>
        )}
        <Button appearance="subtle" spacing="compact" onClick={load}>
          Check again
        </Button>
        {hiddenCount > 0 && (
          <Button appearance="subtle" spacing="compact" onClick={showHidden}>
            {`Show ${hiddenCount} hidden`}
          </Button>
        )}
      </Inline>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

/**
 * Entry point for all Forge functions in this app.
 *
 * manifest.yml points each `function` module at an export of this file
 * (e.g. `handler: index.logDecision`). Keep this file as a thin list of
 * exports; the real logic lives in src/actions/, src/capture/, src/model/
 * and src/store/.
 */

// Rovo actions (Phase 1)
export { logDecision } from './actions/logDecision.js';
export { searchDecisions } from './actions/searchDecisions.js';
export { updateDecision } from './actions/updateDecision.js';

// Auto-capture (Phase 2): product triggers, the queue consumer, and review.
export { onConfluencePageEvent, onJiraCommentEvent, captureConsumer } from './capture/handlers.js';
export { listProposed } from './actions/listProposed.js';

// Conflict warnings (Phase 3)
export { checkConflict } from './actions/checkConflict.js';
export { handler as conflictPanelResolver } from './panel/resolver.js';

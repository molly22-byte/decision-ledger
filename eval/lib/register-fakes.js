/**
 * Loaded with `node --import ./eval/lib/register-fakes.js` (see `npm run eval`).
 *
 * Redirects the three Forge packages the app imports to in-memory fakes, so
 * the evaluation runs the app's real code without a Forge environment:
 *   @forge/kvs    -> eval/lib/fakes/kvs.js
 *   @forge/api    -> eval/lib/fakes/api.js
 *   @forge/events -> eval/lib/fakes/events.js
 * Nothing in src/ is changed.
 */
import { registerHooks } from 'node:module';

const FAKES = {
  '@forge/kvs': new URL('./fakes/kvs.js', import.meta.url).href,
  '@forge/api': new URL('./fakes/api.js', import.meta.url).href,
  '@forge/events': new URL('./fakes/events.js', import.meta.url).href,
};

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (FAKES[specifier]) return { url: FAKES[specifier], shortCircuit: true, format: 'module' };
    return nextResolve(specifier, context);
  },
});

/**
 * In-memory stand-in for @forge/api (product REST calls).
 *
 * The app's REAL fetch code (src/capture/sources.js) calls
 *   api.asApp().requestConfluence(route`/wiki/api/v2/pages/${id}?body-format=atlas_doc_format`)
 *   api.asApp().requestJira(route`/rest/api/3/issue/${key}/comment/${id}`)
 *   api.asApp().requestConfluence(route`/wiki/rest/api/user?accountId=${id}`)
 * The harness installs a responder that answers from the synthetic data.
 */

let responder = () => ({ status: 404, body: {} });

/** route`...` tagged template: joins the parts, encoding the values. */
export function route(strings, ...values) {
  return strings.reduce((out, s, i) => out + s + (i < values.length ? encodeURIComponent(String(values[i])) : ''), '');
}

/** Builds a minimal fetch-like Response. */
function response({ status = 200, body = {} }) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => structuredClone(body),
    text: async () => JSON.stringify(body),
  };
}

const requester = {
  requestConfluence: async (path) => response(await responder('confluence', path)),
  requestJira: async (path) => response(await responder('jira', path)),
};

const api = {
  asApp: () => requester,
  asUser: () => requester,
};

export default api;

/** Harness helper: fn(product, path) -> { status, body }. */
export function __setResponder(fn) {
  responder = fn;
}

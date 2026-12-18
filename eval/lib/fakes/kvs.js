/**
 * In-memory stand-in for @forge/kvs (Forge Key-Value + Custom Entity Store).
 *
 * The evaluation runs the app's REAL storage code (src/store/decisionStore.js);
 * only this package is swapped, by eval/lib/register-fakes.js. It implements
 * just the calls the app makes:
 *
 *   kvs.get(key) / kvs.set(key, value)                plain key-value
 *   kvs.entity(name).set/get/delete(key)              custom entities
 *   kvs.entity(name).query().index(name, {partition})
 *        .sort(Sort.DESC).limit(n).cursor(c).getMany() -> { results, nextCursor }
 *   kvs.transact().set(key, value, {entityName}).execute()
 *
 * Index definitions mirror manifest.yml (app.storage.entities.decision.indexes).
 * Extra helpers for the harness start with "__".
 */

export const Sort = Object.freeze({ ASC: 'ASC', DESC: 'DESC' });

// Mirrors manifest.yml: index name -> partition attribute (or null) and range attribute.
const INDEXES = {
  'by-created': { partition: null, range: 'createdAt' },
  'by-project-created': { partition: 'projectKey', range: 'createdAt' },
  'by-space-created': { partition: 'spaceKey', range: 'createdAt' },
};

let plain = new Map(); // key -> value
let entities = new Map(); // entity name -> Map(key -> value)

const clone = (v) => (v === undefined ? undefined : structuredClone(v));
const table = (name) => {
  if (!entities.has(name)) entities.set(name, new Map());
  return entities.get(name);
};

/** A chainable query over one entity, like the real SDK's query builder. */
function query(entityName) {
  const state = { index: 'by-created', partition: null, sort: Sort.ASC, limit: 10, cursor: null };
  const builder = {
    index(name, options = {}) {
      if (!INDEXES[name]) throw new Error(`fake kvs: unknown index ${name}`);
      state.index = name;
      state.partition = options.partition ? options.partition[0] : null;
      return builder;
    },
    sort(direction) {
      state.sort = direction;
      return builder;
    },
    limit(n) {
      state.limit = n;
      return builder;
    },
    cursor(c) {
      state.cursor = c;
      return builder;
    },
    async getMany() {
      const def = INDEXES[state.index];
      let rows = [...table(entityName).entries()].map(([key, value]) => ({ key, value: clone(value) }));
      if (def.partition) rows = rows.filter((r) => r.value[def.partition] === state.partition);
      // Rows without the range attribute are not in the index (like the real store).
      rows = rows.filter((r) => r.value[def.range] !== undefined);
      rows.sort((a, b) => String(a.value[def.range]).localeCompare(String(b.value[def.range])) || a.key.localeCompare(b.key));
      if (state.sort === Sort.DESC) rows.reverse();
      const start = state.cursor ? Number(state.cursor) : 0;
      const page = rows.slice(start, start + state.limit);
      const next = start + state.limit;
      return { results: page, nextCursor: next < rows.length ? String(next) : undefined };
    },
  };
  return builder;
}

export const kvs = {
  async get(key) {
    return clone(plain.get(key));
  },
  async set(key, value) {
    plain.set(key, clone(value));
  },
  async delete(key) {
    plain.delete(key);
  },
  entity(name) {
    return {
      async get(key) {
        return clone(table(name).get(key));
      },
      async set(key, value) {
        table(name).set(key, clone(value));
      },
      async delete(key) {
        table(name).delete(key);
      },
      query: () => query(name),
    };
  },
  transact() {
    const ops = [];
    const tx = {
      set(key, value, options = {}) {
        ops.push({ key, value: clone(value), entityName: options.entityName });
        return tx;
      },
      async execute() {
        // All-or-nothing is trivially true in memory: apply every write.
        for (const op of ops) {
          if (op.entityName) table(op.entityName).set(op.key, op.value);
          else plain.set(op.key, op.value);
        }
      },
    };
    return tx;
  },
};

export default kvs;

// --- Harness helpers -----------------------------------------------------------

/** Empties the whole store. */
export function __reset() {
  plain = new Map();
  entities = new Map();
}

/** Deep copy of the whole store, for before/after comparisons and restore. */
export function __snapshot() {
  return { plain: structuredClone(plain), entities: structuredClone(entities) };
}

/** Restores a snapshot taken with __snapshot(). */
export function __restore(snap) {
  plain = structuredClone(snap.plain);
  entities = structuredClone(snap.entities);
}

/** All rows of one entity as [key, value] pairs. */
export function __entityRows(name) {
  return [...table(name).entries()].map(([k, v]) => [k, clone(v)]);
}

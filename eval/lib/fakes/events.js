/**
 * In-memory stand-in for @forge/events (async event queues).
 * The harness calls the consumer directly, so pushes are only recorded.
 */
export const __pushed = [];

export class Queue {
  constructor({ key }) {
    this.key = key;
  }

  async push(event) {
    __pushed.push({ queue: this.key, event: structuredClone(event) });
  }
}

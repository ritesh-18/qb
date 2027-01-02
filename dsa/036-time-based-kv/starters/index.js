// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.
export class TimeMap {
    constructor() {
        throw new Error('TODO: implement TimeMap');
    }
    /** L1. L3: timestamps may arrive out of order; the same key and timestamp overwrites. */
    set(key, value, timestamp) {
        throw new Error('TODO');
    }
    /** L1 (L2: O(log n)). Value with the largest timestamp <= t, or ''. */
    get(key, timestamp) {
        throw new Error('TODO');
    }
    /** L3. Versions with from <= timestamp <= to, ascending. RangeError if from > to. */
    history(key, from, to) {
        throw new Error('TODO');
    }
}

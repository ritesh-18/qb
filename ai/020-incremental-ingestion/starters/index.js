// Write your solution here. Keep exported names and signatures.
// Tip: `import { createHash } from 'node:crypto';` gives you sha256.
// L1
export function sha256(text) {
    throw new Error('TODO');
}
export function chunkText(text, size) {
    throw new Error('TODO');
}
export class Ingestor {
    constructor(opts) {
        throw new Error('TODO: implement Ingestor');
    }
    get activeModel() {
        throw new Error('TODO');
    }
    // L1
    diff(docs) {
        throw new Error('TODO');
    }
    chunks() {
        throw new Error('TODO');
    }
    // L1, made incremental in L2, dual-writing in L3
    async sync(docs) {
        throw new Error('TODO');
    }
    // L3
    startMigration(embedder) {
        throw new Error('TODO');
    }
    migrationStatus() {
        throw new Error('TODO');
    }
    async migrateStep(maxChunks) {
        throw new Error('TODO');
    }
    cutover() {
        throw new Error('TODO');
    }
}

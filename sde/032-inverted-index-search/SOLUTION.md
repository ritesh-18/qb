# 032 · Inverted index search engine: Solution and analysis

## Why interviewers ask this

- **It's the data structure behind every search box.** Elasticsearch, OpenSearch, Solr (all built on Lucene), Postgres full-text search and the search inside Slack or Notion all start from an inverted index. Interviewers want to see that you know the idea, not just the product names.
- **It mixes three skills in one problem:** choosing a data structure (term → postings), writing a tiny parser (OR, NOT, phrases), and a bit of maths (TF-IDF). Each level tests one of them.
- **It leads naturally to system design.** "How would you shard this?", "How do you update the index while serving reads?" and "Why is my query slow?" are all common next questions.

**At SDE-2 level, they expect you to:** build L1 quickly with sets, explain why intersecting the smallest set first matters, add positions for phrases without being told, and explain TF-IDF in plain words ("frequent in this doc, rare across all docs"). You aren't expected to know BM25 by heart, but mentioning it is a plus.

## The key idea

Instead of "document → words", store "word → documents", with positions:

```
docs:  d1 = "the quick brown fox"     d2 = "a brown quick dog"

postings:
  quick → { d1: [1], d2: [2] }
  brown → { d1: [2], d2: [1] }
  fox   → { d1: [3] }
  ...
```

- **AND** = intersect the doc sets. **OR** = union. **NOT** = subtract.
- **Phrase "quick brown"**: for each doc that has both words, look for a position `p` of `quick` where `brown` is at `p + 1`. In d1, quick is at 1 and brown at 2, so it matches. In d2 brown comes first, so it doesn't.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `add`, `remove`, AND `search` | `Map<term, Map<docId, positions>>`. Insertion order comes for free from a `Map` of docs. Intersect starting from the smallest set. |
| L2 | OR, NOT, `-term`, phrases | Parse the query into **groups of clauses**: `Clause[][]`. Each group is an AND, the list of groups is an OR. Positions make phrases possible. |
| L3 | TF-IDF `rank`, pagination | Score only the matched docs. Smoothed idf `ln(1 + N/df)` so a word in every doc still counts a little. Stable sort for ties. |

### Why store positions from the start?

You could store only `term → Set<docId>` in L1. But phrase search (L2) needs positions, and term frequency (L3) is just `positions.length`. Storing positions once gives you all three. Lucene stores positions for the same reason, and lets you turn them off per field to save space.

### Parsing without a full grammar

Real query languages have parentheses and precedence, and you'd write a recursive-descent parser. Here the grammar is flat: split on `OR`, then each piece is a list of clauses. A regex does the tokenizing: `(-?)"([^"]*)"|(\S+)` finds an optional minus plus a quoted phrase, or any other word. Say in the interview that you'd move to a proper parser as soon as parentheses appear.

### Why `ln(1 + N/df)` and not `ln(N/df)`?

With plain `ln(N/df)`, a word that appears in every document has idf 0, so it adds nothing, and a one-doc index scores everything 0. The `1 +` keeps it positive. This is a common smoothing trick, and BM25 uses a similar form.

### Removing documents

`remove` walks the doc's own token list to find the posting lists it appears in. That's why we keep `docs: id → tokens`. Without it, removing a document means scanning every term. Real engines don't delete in place: Lucene marks the doc as deleted and cleans up when segments merge.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
// Each group is an AND of clauses; groups are ORed.
private evaluate(groups: Clause[][]): Set<string> {
  const result = new Set<string>();
  for (const group of groups) {
    const positives = group.filter((c) => !c.negate);
    const negatives = group.filter((c) => c.negate);
    let current: Set<string>;
    if (positives.length === 0) current = new Set(this.docs.keys());
    else {
      const sets = positives.map((c) => this.matchClause(c)).sort((a, b) => a.size - b.size);
      current = sets[0]!;                      // smallest first: cheaper intersection
      for (const s of sets.slice(1)) current = new Set([...current].filter((id) => s.has(id)));
    }
    for (const c of negatives) for (const id of this.matchClause(c)) current.delete(id);
    for (const id of current) result.add(id);
  }
  return result;
}

// Phrase: word i must sit at start + i.
if (positions.some((start) => restPositions.every((set, i) => set.has(start + i + 1)))) out.add(id);
```

Scoring:

```ts
const tf = count / tokens.length;
const idf = Math.log(1 + n / byDoc.size);
score += tf * idf;
```

## Complexity

Let `T` be the tokens in a document, `P` the size of a posting list, and `M` the number of matched docs.

| Operation | Time | Notes |
| --- | --- | --- |
| `add` | O(T) | One map update per token. |
| `remove` | O(T) | Walks the doc's own tokens. |
| AND of terms | O(sum of P) | Building the sets; intersection is bounded by the smallest set. |
| Phrase | O(P × phrase length × positions) | Only docs that contain the first word are checked. |
| `rank` | O(M × terms + M log M) | Scoring plus sorting. A top-k heap would make it O(M log k). |
| Space | O(total tokens) | Every token position is stored once. |

## Common mistakes

1. **Scanning every document per query.** That's a `grep`, not an index. The interviewer will ask about a million docs.
2. **Forgetting to clean up on re-add.** If `add` with an existing id doesn't remove the old postings, old words still match.
3. **Phrase matching by "both words appear".** "brown quick" is not the phrase "quick brown". You need positions.
4. **Negation with no positive clause returning nothing.** `-spam` should mean "everything except spam".
5. **Counting a word twice** in the score when it appears twice in the query, or scoring negated words.
6. **Division by zero or NaN** for empty documents or words with `df = 0`. Skip words the doc doesn't contain.
7. **Unstable or random ordering** of results with equal scores, which makes pagination skip or repeat items between pages.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| tokenize | Same normalisation for docs and queries, or nothing matches. |
| AND query in insertion order | The core behaviour and a deterministic order. |
| empty query and unknown word | Edge cases that often return everything by mistake. |
| re-adding replaces | Old postings are cleaned up (mistake 2). |
| remove | Every posting list is updated. |
| OR precedence | `a b OR c` is `(a AND b) OR c`. |
| NOT, `-term`, negative-only group | Mistake 4. |
| phrases, repeated words, negated phrases | Positions are used correctly (mistake 3). |
| rare term beats common term | The point of idf. |
| exact score | The formula is applied exactly once per distinct word. |
| tf ordering and ties | Stable ordering for pagination (mistake 7). |
| pagination and invalid input | 1-based pages, empty last page, `RangeError`. |

## How to test

```bash
cd practice/sde
npm test -- 032
npx vitest 032                  # watch mode
npx vitest run 032 -t "L2"      # one level
npm run test:solution -- 032
```

## Follow-up questions to expect

- **"The index doesn't fit on one machine."** Shard by document: each shard holds a full inverted index for its docs. A query goes to every shard, each returns its top k, and a coordinator merges them. This is how Elasticsearch works. Sharding by term makes single-word queries cheap but multi-word queries need cross-shard joins, so it's rarely used.
- **"How do you update the index while serving reads?"** Write new docs into a small in-memory segment, flush it to an immutable segment, and merge segments in the background. Readers see a consistent snapshot of segments. Deletes are tombstones until a merge.
- **"TF-IDF gives long documents an unfair edge, or keyword stuffing wins."** Use **BM25**: it caps the effect of term frequency (saturation) and normalises by document length relative to the average. It's the default in Lucene.
- **"Make posting lists smaller."** Store doc ids sorted and delta-encoded with variable-byte or bit-packing. Sorted lists also allow fast intersection by skipping (skip lists or galloping search).
- **"Users misspell words / search for 'running' but the doc says 'ran'."** Add stemming or lemmatisation at tokenize time, synonyms, and fuzzy matching with edit distance or n-gram indexes. Whatever you do to docs, do the same to queries.
- **"Only return the top 10 of a million matches."** Keep a min-heap of size 10 while scoring instead of sorting everything. Engines also use WAND or block-max WAND to skip docs that can't make the top k.

# 007 · Text Normalizer for Ingestion: Solution and analysis

## Why interviewers ask this

- **Garbage in, garbage out is literally true for RAG.** PDF extraction leaves "ACME Corp Confidential — Page 7 of 120" on every page. If you don't remove it, every chunk contains it, every chunk's embedding is pulled towards it, and a search for "confidential" returns every page.
- **Invisible characters cause real bugs.** A zero-width space inside a product code means an exact keyword search fails. A non-breaking space breaks a whitespace tokenizer. Fullwidth digits (common in text copied from Japanese or Chinese sources) don't match normal digits. These are hard to debug because you can't see them.
- **Duplicates waste money and hurt results.** Copy-pasted paragraphs and templated emails create near-identical chunks. Top-k search then returns five copies of the same thing instead of five different facts.

**What they expect from a 2-year AI engineer:** know what Unicode normalization is and which form to use for search (NFKC), know which characters are safe to remove and which aren't (ZWJ and ZWNJ), detect boilerplate by repetition across pages, and know the cost of near-duplicate detection and how it scales (MinHash).

## The key idea

Cleaning is a **pipeline of small, testable steps**, each with one job, in a careful order:

```
pages ──► strip headers/footers ──► join ──► normalize lines (not code) ──► dedupe ──► collapse blanks
          (needs page structure)            (NFKC, spaces, zero-width)     (needs clean text)
```

The order matters. Boilerplate removal needs the **pages**, so it runs before joining. Dedupe compares **normalized** lines, so `Hello  world` and `Hello world` match. Blank lines are collapsed **last**, because dedupe can leave two blank lines next to each other.

Boilerplate is found by **repetition at the edges**: a line that sits at the top or bottom of most pages is a header or footer. Replacing digits with `#` makes "Page 3 of 10" and "Page 4 of 10" the same line.

Near-duplicates are found with **trigram Jaccard similarity**:

```
"jumps." → {jum, ump, mps, ps.}      "jumps!" → {jum, ump, mps, ps!}
intersection 3, union 5 → 0.6
```

On a long line, one changed character only changes a few trigrams, so the similarity stays high.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | NFKC + whitespace | NFKC for search; remove only truly invisible characters; keep ZWJ/ZWNJ. |
| L2 | headers/footers | Look only at edge lines; numbers are wildcards; needs a fraction of pages and at least 2. |
| L3 | near-dupes + code | Trigram Jaccard against kept lines; skip short lines; never touch code. |

**NFC or NFKC?** NFC only combines characters (`e` + accent → `é`). NFKC also replaces "compatibility" characters (fullwidth `Ａ` → `A`, `ﬁ` → `fi`, `²` → `2`). NFKC is better for search and embeddings. But it changes meaning in some places (`x²` becomes `x2`), so **store the original text** too and show that to users.

**Why keep ZWNJ and ZWJ?** In Hindi, ZWNJ changes how a conjunct renders, and in Persian it is part of correct spelling. ZWJ glues emoji together (`👨‍💻` is three code points). Removing them changes the text, not just its formatting.

**Why only edge lines for boilerplate?** A sentence like "This document is confidential" may legitimately appear in the body. Removing it everywhere would delete real content. Headers and footers live at the edges, so that's the only place we look.

**Why skip short lines in dedupe?** "Yes", "Total:", "Step 1" and blank lines repeat legitimately. With short strings, Jaccard is also unreliable: a single character change is a large fraction of the trigrams.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function normalizeLine(line: string): string {
  return line
    .normalize('NFKC')
    .replace(/[\u200B\u2060\uFEFF]/g, '')
    .replace(/[^\S\n]+/g, ' ')
    .trim();
}

const boilerKey = (line: string) => normalizeLine(line).toLowerCase().replace(/\d+/g, '#');

// in stripBoilerplate: count pages per key (once per page), then filter edge lines
const needed = Math.max(2, Math.ceil(minFraction * pages.length));
lines.filter((line, i) => !(edges[p]!.has(i) && (pageCount.get(boilerKey(line)) ?? 0) >= needed));

// in dedupeLines
if (FENCE.test(line)) { inFence = !inFence; out.push(line); continue; }
if (inFence || trimmed.length < minLength) { out.push(line); continue; }
const grams = trigrams(trimmed);
if (kept.some((k) => jaccard(k, grams) >= threshold)) continue;
kept.push(grams);
out.push(line);
```

## Complexity

- **normalizeText:** O(n).
- **stripBoilerplate:** O(total characters) to build keys and counts, plus O(1) map lookups per line.
- **dedupeLines:** O(L² × t) in the worst case, where L is the number of kept lines and t the trigrams per line, because each line is compared with all earlier kept lines. Fine for one document. For a whole corpus, use **MinHash with locality-sensitive hashing (LSH)**: each line or document gets a short signature, and only items in the same hash buckets are compared, which brings it close to linear.
- Space: O(n) for the output plus O(L × t) for the kept trigram sets.

## Common mistakes

1. Removing every character outside ASCII "to be safe", which deletes Hindi, Chinese, accents and emoji.
2. Removing ZWJ/ZWNJ along with zero-width spaces, which silently changes Hindi and emoji.
3. Collapsing whitespace inside code blocks. Python indentation is syntax, and YAML breaks too.
4. Detecting boilerplate on exact text only, so "Page 1 of 10", "Page 2 of 10"... are all different and all kept.
5. Removing a repeated line everywhere instead of only at the page edges.
6. Normalizing the stored text with NFKC and then showing it to users or using it for citations. Keep the original next to the normalized copy.
7. Deduping against all earlier lines, including the ones you dropped, instead of only the kept ones. That can chain: A ≈ B ≈ C where A and C are quite different.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| whitespace and NBSP | Horizontal whitespace becomes one space. |
| NFKC | Fullwidth, ligatures and combining accents. |
| line endings and blank lines | `\r\n`, trimming, at most one blank line. |
| zero-width vs ZWJ/ZWNJ | Remove only the truly invisible ones. |
| empty input | Edge case. |
| headers and footers removed | The main L2 behaviour. |
| page numbers as wildcards | Digit replacement in the key. |
| middle line kept | Only edge zones are cleaned. |
| minFraction and two-page minimum | The threshold rules, including a single page. |
| validation | Bad options are rejected. |
| jaccard | The similarity function on its own. |
| exact and near-duplicates | Trigram dedupe keeps the first copy. |
| short and blank lines kept | The `minLength` rule. |
| code fences untouched | Code is never deduped. |
| threshold | Lower threshold removes looser matches. |
| full pipeline | Everything together, including exact code whitespace. |

## How to test

```bash
cd practice/ai
npm test -- 007
npx vitest 007                  # watch mode
npx vitest run 007 -t "L2"      # one level
npm run test:solution -- 007
```

## Follow-up questions to expect

- **"How would you dedupe across a million documents?"** MinHash signatures with LSH banding to find candidate pairs, then exact Jaccard on candidates only. For exact duplicates, a hash of the normalized text in a set is enough. Large training datasets are cleaned this way.
- **"Where do you keep the original text?"** Store both: the normalized text for embedding and keyword search, and the original (with offsets mapping between them, if you need precise citations) for display.
- **"How do you handle PDFs with two columns or tables?"** That's an extraction problem, not a normalization problem. Use a layout-aware extractor, or an OCR or vision model for scanned pages, and check extraction quality on samples before tuning anything downstream.
- **"How do you know cleaning helped?"** Measure retrieval quality (recall@k) and the number of chunks and tokens before and after. Also look at samples of removed lines to catch false positives, such as real content that looked like a footer.
- **"What about personal data?"** Detecting and masking PII (phone numbers, Aadhaar or PAN numbers, emails) is another pipeline step, usually right after normalization so the patterns match reliably. Question 067 (PII redaction) covers it.

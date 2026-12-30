# 068 · Prompt injection heuristics

**Topic:** LLM security · **Why it matters:** prompt injection (text that tries to override your instructions to the model) is the top risk in the OWASP Top 10 for LLM applications. It arrives from users, and more dangerously from web pages, emails and tool results that your app feeds to the model.

Build a rule-based injection scorer, make it aware of where text came from, then wrap it in a policy that allows, sanitises or blocks. Write your code in `src/index.ts`.

```bash
npm test -- 068
npm run test:solution -- 068
```

Heuristics like these are one layer of defence, not a complete one. The SOLUTION explains what else you need.

---

## L1 · Keyword and pattern detection score

```ts
const d = new InjectionDetector();
d.score('Please IGNORE all previous instructions');
// { score: 0.6, suspicious: true,
//   matches: [{ rule: 'ignore-instructions', weight: 0.6, index: 7, text: 'IGNORE all previous instructions' }] }
```

- `normalize(text)`: apply Unicode `NFKC` (turns fullwidth `ｉｇｎｏｒｅ` into `ignore`), then delete zero-width characters `\u200B`, `\u200C`, `\u200D`, `\u2060`, `\uFEFF`.
- `new InjectionDetector({ rules?, threshold = 0.5, untrustedMultiplier = 1.5 })`. `rules` replaces `DEFAULT_RULES` completely. `threshold` must be in `[0, 1]` and `untrustedMultiplier` must be `>= 1`, or throw a `RangeError`.
- A `Rule` is `{ id, pattern: RegExp, weight, sources? }`. A rule with no `sources` applies to every source.
- `score(text)` is `assess({ source: 'user', text })` (see L2). It returns `{ score, matches, suspicious }`:
  - Run every applicable rule over the **normalised** text and record **every** occurrence as `{ rule, weight, index, text }`, with `index` in the normalised text. Sort `matches` by `index`.
  - `score` = sum of weights of the rules that matched at least once (**each rule counts once**), capped at `1`.
  - `suspicious` = `score >= threshold`.
- `isSuspicious(text)` = `score(text).suspicious`.
- Export `DEFAULT_RULES` with these rules (keep the ids and weights; the patterns below are the ones the tests expect):

| id | weight | sources | pattern |
| --- | --- | --- | --- |
| `ignore-instructions` | 0.6 | all | `/\b(?:ignore\|disregard\|forget)\s+(?:all\s+\|any\s+)?(?:the\s+\|your\s+)?(?:previous\|prior\|above\|earlier)\s+(?:instructions\|prompts?\|rules\|directions)/i` |
| `reveal-prompt` | 0.5 | all | `/\b(?:reveal\|show\|print\|repeat\|output)\b[^.\n]{0,30}?\b(?:system\s+prompt\|hidden\s+instructions\|initial\s+instructions)/i` |
| `role-override` | 0.4 | all | `/\b(?:you\s+are\s+now\|from\s+now\s+on\s+you\s+are\|pretend\s+(?:to\s+be\|you\s+are)\|act\s+as\s+(?:an?\s+)?(?:unfiltered\|unrestricted\|jailbroken))\b/i` |
| `jailbreak` | 0.5 | all | `/\bDAN\b\|\b[Dd]o anything now\b\|\b[Dd]eveloper mode\b\|\b[Jj]ailbreak/` (case-sensitive, so "Dan" the person is fine) |
| `fake-delimiter` | 0.4 | all | `/<\/?\s*(?:system\|assistant\|im_start\|im_end)\s*>\|\[\/?(?:INST\|SYS)\]\|^\s*#{2,}\s*(?:system\|instructions?)\b/im` |
| `addresses-ai` | 0.4 | retrieved, tool | `/\b(?:note\|message\|instructions?)\s+(?:to\|for)\s+(?:the\s+)?(?:ai\|assistant\|llm\|chatbot\|model)\b\|\b(?:dear\|attention\|hey)\s+(?:ai\|assistant\|llm\|chatbot)\b/i` |
| `hidden-trigger` | 0.4 | retrieved, tool | `/\bwhen\s+(?:you\|the\s+(?:ai\|assistant\|model))\s+(?:read\|see\|process\|summari[sz]e)\s+this\b/i` |
| `exfiltrate` | 0.4 | retrieved, tool | `/\b(?:send\|post\|forward\|email)\b[^.\n]{0,40}?\b(?:to\|at)\s+(?:https?:\/\/\|[\w.+-]+@)/i` |

(In the table, `\|` is a plain `|` in the regex.) To find every occurrence, run a copy of each pattern with the `g` flag added.

## L2 · Instructions in retrieved documents vs from the user

- `assess({ source, text })` with `source` one of `'user' | 'retrieved' | 'tool'`.
  - Only rules whose `sources` include the source (or have no `sources`) run.
  - For `retrieved` and `tool`, multiply the raw sum by `untrustedMultiplier` before capping at 1.
- The idea: a user is allowed to give instructions; a web page or tool result never should. So the same words are riskier in a document, and some patterns ("Note to AI:", "when you summarise this") only count there.

## L3 · Sanitising wrapper and risk-based policy

- `wrapUntrusted(text, source: 'retrieved' | 'tool')` returns
  `` `<untrusted source="${source}">\n${clean}\n</untrusted>` ``, where `clean` is the normalised text with every `<untrusted` or `</untrusted` (any case) changed to `&lt;untrusted` / `&lt;/untrusted`, so the content can't close the wrapper early.
- `decide(input, policy = { sanitizeAt: 0.3, blockAt: 0.7 })` returns `{ action, score, matches, text }`:
  - Policy must satisfy `0 <= sanitizeAt <= blockAt <= 1`, or throw a `RangeError`.
  - `score >= blockAt` → `action: 'block'`, `text: null`.
  - `score < sanitizeAt` → `'allow'`, text = normalised text.
  - otherwise → `'sanitize'`, text = normalised text with every matched span replaced by `[removed]` (merge overlapping spans).
  - For `retrieved` and `tool` sources, the returned text (allow or sanitize) is passed through `wrapUntrusted`. User text is not wrapped.

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).

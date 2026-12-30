# DSA: coding round practice

150 data structures and algorithms problems, grouped by pattern, in TypeScript. Each one has three levels and tests that check your code.

| Level | What it asks |
| --- | --- |
| L1 | The core problem, correct for every input |
| L2 | The optimal complexity, checked by a performance test a brute-force solution fails, or a harder constraint (in place, O(1) space, no recursion on very deep input) |
| L3 | The follow-up interviewers ask next: return all answers, handle a stream, a k-variant, reconstruct the path |

## Set up once

```bash
cd practice/dsa
npm install
```

## How each problem works

```
001-two-sum/
  README.md            the problem in plain words, with examples and the exact function signatures
  src/index.ts         YOUR code goes here (starts as stubs that throw "TODO"; helpers like TreeNode are given)
  tests/index.test.ts  tests for L1, L2 and L3, including random inputs checked against a brute force
  solution/index.ts    a reference solution
  SOLUTION.md          how to recognise the pattern, brute force to optimal, complexity, mistakes, follow-ups
```

## Commands

| What | Command |
| --- | --- |
| Test one problem (your code) | `npm test -- 001` |
| Watch mode | `npx vitest 001` |
| One level only | `npx vitest run 001 -t "L2"` |
| Test the reference solution | `npm run test:solution -- 001` |
| Every problem | `npm test` |
| Type-check | `npm run typecheck` |

## How to practise

- **Interview mode:** 25 minutes for L1 plus L2 on a medium problem, 40 on a hard one. Say your approach out loud before you type.
- **Learn the pattern, not the problem.** Each `SOLUTION.md` starts with "How to recognise this pattern". Read it even when you solve the problem.
- Do them in order within a pattern. The early ones teach the idea, and the later ones stretch it.
- Revisit anything you couldn't do within a week. Spaced repetition matters more than the total count.

## Problems

### Arrays and hashing

| # | Problem | Pattern |
| --- | --- | --- |
| 001 | [Two Sum](./001-two-sum/README.md) | arrays & hashing |
| 002 | [Contains Duplicate](./002-contains-duplicate/README.md) | arrays & hashing |
| 003 | [Valid Anagram](./003-valid-anagram/README.md) | arrays & hashing |
| 004 | [Group Anagrams](./004-group-anagrams/README.md) | arrays & hashing |
| 005 | [Top K Frequent Elements](./005-top-k-frequent/README.md) | arrays & hashing |
| 006 | [Product of Array Except Self](./006-product-except-self/README.md) | arrays & hashing |
| 007 | [Longest Consecutive Sequence](./007-longest-consecutive/README.md) | arrays & hashing |
| 008 | [Encode and Decode Strings](./008-encode-decode-strings/README.md) | arrays & hashing |
| 009 | [Subarray Sum Equals K](./009-subarray-sum-k/README.md) | arrays & hashing (prefix sums) |
| 010 | [Majority Element](./010-majority-element/README.md) | arrays & hashing (Boyer-Moore) |

### Two pointers and sliding window

| # | Problem | Pattern |
| --- | --- | --- |
| 011 | [Valid Palindrome](./011-valid-palindrome/README.md) | two pointers |
| 012 | [3Sum](./012-three-sum/README.md) | two pointers |
| 013 | [Container With Most Water](./013-container-most-water/README.md) | two pointers |
| 014 | [Trapping Rain Water](./014-trapping-rain-water/README.md) | two pointers |
| 015 | [Longest Substring Without Repeating Characters](./015-longest-substring-no-repeat/README.md) | sliding window |
| 016 | [Longest Repeating Character Replacement](./016-char-replacement/README.md) | sliding window |
| 017 | [Permutation in String](./017-permutation-in-string/README.md) | sliding window |
| 018 | [Minimum Window Substring](./018-minimum-window-substring/README.md) | sliding window |
| 019 | [Sliding Window Maximum](./019-sliding-window-maximum/README.md) | sliding window (monotonic deque) |
| 020 | [Max Consecutive Ones III](./020-max-consecutive-ones-iii/README.md) | sliding window |

### Stacks and queues

| # | Problem | Pattern |
| --- | --- | --- |
| 021 | [Valid Parentheses](./021-valid-parentheses/README.md) | stack |
| 022 | [Min Stack](./022-min-stack/README.md) | stack |
| 023 | [Evaluate Reverse Polish Notation](./023-eval-rpn/README.md) | stack |
| 024 | [Daily Temperatures](./024-daily-temperatures/README.md) | monotonic stack |
| 025 | [Car Fleet](./025-car-fleet/README.md) | stack |
| 026 | [Largest Rectangle in Histogram](./026-largest-rectangle-histogram/README.md) | monotonic stack |
| 027 | [Next Greater Element (circular)](./027-next-greater-circular/README.md) | monotonic stack |
| 028 | [Decode String](./028-decode-string/README.md) | stack |
| 029 | [Asteroid Collision](./029-asteroid-collision/README.md) | stack |
| 030 | [Queue Using Stacks](./030-queue-with-stacks/README.md) | stack & queue design |

### Binary search

| # | Problem | Pattern |
| --- | --- | --- |
| 031 | [Binary Search](./031-binary-search/README.md) | binary search |
| 032 | [Search a 2D Matrix](./032-search-2d-matrix/README.md) | binary search |
| 033 | [Koko Eating Bananas](./033-koko-bananas/README.md) | binary search on answer |
| 034 | [Find Minimum in Rotated Sorted Array](./034-min-rotated-array/README.md) | binary search |
| 035 | [Search in Rotated Sorted Array](./035-search-rotated-array/README.md) | binary search |
| 036 | [Time-Based Key-Value Store](./036-time-based-kv/README.md) | binary search |
| 037 | [Median of Two Sorted Arrays](./037-median-two-sorted/README.md) | binary search |
| 038 | [First and Last Position of Element](./038-first-last-position/README.md) | binary search |
| 039 | [Capacity to Ship Packages Within D Days](./039-ship-packages/README.md) | binary search on answer |
| 040 | [Split Array Largest Sum](./040-split-array-largest-sum/README.md) | binary search on answer |

### Linked lists

| # | Problem | Pattern |
| --- | --- | --- |
| 041 | [Reverse Linked List](./041-reverse-linked-list/README.md) | linked list |
| 042 | [Merge Two Sorted Lists](./042-merge-two-sorted-lists/README.md) | linked list |
| 043 | [Reorder List](./043-reorder-list/README.md) | linked list |
| 044 | [Remove Nth Node From End](./044-remove-nth-from-end/README.md) | linked list |
| 045 | [Copy List With Random Pointer](./045-copy-random-list/README.md) | linked list |
| 046 | [Add Two Numbers](./046-add-two-numbers/README.md) | linked list |
| 047 | [Linked List Cycle (and cycle start)](./047-linked-list-cycle/README.md) | fast & slow pointers |
| 048 | [Find the Duplicate Number](./048-find-duplicate-number/README.md) | fast & slow pointers |
| 049 | [Merge K Sorted Lists](./049-merge-k-sorted-lists/README.md) | linked list + heap |
| 050 | [Reverse Nodes in K-Group](./050-reverse-k-group/README.md) | linked list |

### Trees

| # | Problem | Pattern |
| --- | --- | --- |
| 051 | [Invert Binary Tree](./051-invert-tree/README.md) | trees |
| 052 | [Maximum Depth of Binary Tree](./052-max-depth/README.md) | trees |
| 053 | [Diameter of Binary Tree](./053-tree-diameter/README.md) | trees |
| 054 | [Balanced Binary Tree](./054-balanced-tree/README.md) | trees |
| 055 | [Same Tree](./055-same-tree/README.md) | trees |
| 056 | [Subtree of Another Tree](./056-subtree-of-another/README.md) | trees |
| 057 | [Lowest Common Ancestor of a BST](./057-lca-bst/README.md) | trees |
| 058 | [Binary Tree Level Order Traversal](./058-level-order/README.md) | trees (BFS) |
| 059 | [Binary Tree Right Side View](./059-right-side-view/README.md) | trees (BFS) |
| 060 | [Count Good Nodes in Binary Tree](./060-count-good-nodes/README.md) | trees (DFS) |
| 061 | [Validate Binary Search Tree](./061-validate-bst/README.md) | trees |
| 062 | [Kth Smallest Element in a BST](./062-kth-smallest-bst/README.md) | trees |
| 063 | [Construct Tree from Preorder and Inorder](./063-build-tree-pre-in/README.md) | trees |
| 064 | [Binary Tree Maximum Path Sum](./064-max-path-sum/README.md) | trees |
| 065 | [Serialize and Deserialize Binary Tree](./065-serialize-tree/README.md) | trees |
| 066 | [Lowest Common Ancestor of a Binary Tree](./066-lca-binary-tree/README.md) | trees |
| 067 | [Zigzag Level Order Traversal](./067-zigzag-level-order/README.md) | trees (BFS) |
| 068 | [Path Sum II](./068-path-sum-ii/README.md) | trees (backtracking) |
| 069 | [Flatten Binary Tree to Linked List](./069-flatten-tree/README.md) | trees |
| 070 | [Vertical Order Traversal](./070-vertical-order/README.md) | trees |

### Heaps and intervals

| # | Problem | Pattern |
| --- | --- | --- |
| 071 | [Kth Largest Element in a Stream](./071-kth-largest-stream/README.md) | heap |
| 072 | [Last Stone Weight](./072-last-stone-weight/README.md) | heap |
| 073 | [K Closest Points to Origin](./073-k-closest-points/README.md) | heap |
| 074 | [Kth Largest Element in an Array](./074-kth-largest-array/README.md) | heap / quickselect |
| 075 | [Task Scheduler](./075-task-scheduler/README.md) | heap / greedy |
| 076 | [Find Median from Data Stream](./076-median-data-stream/README.md) | two heaps |
| 077 | [Merge Intervals](./077-merge-intervals/README.md) | intervals |
| 078 | [Insert Interval](./078-insert-interval/README.md) | intervals |
| 079 | [Non-overlapping Intervals](./079-non-overlapping-intervals/README.md) | intervals (greedy) |
| 080 | [Meeting Rooms II](./080-meeting-rooms-ii/README.md) | intervals (sweep / heap) |

### Backtracking

| # | Problem | Pattern |
| --- | --- | --- |
| 081 | [Subsets](./081-subsets/README.md) | backtracking |
| 082 | [Combination Sum](./082-combination-sum/README.md) | backtracking |
| 083 | [Permutations](./083-permutations/README.md) | backtracking |
| 084 | [Subsets II (with duplicates)](./084-subsets-ii/README.md) | backtracking |
| 085 | [Combination Sum II](./085-combination-sum-ii/README.md) | backtracking |
| 086 | [Word Search](./086-word-search/README.md) | backtracking |
| 087 | [Palindrome Partitioning](./087-palindrome-partitioning/README.md) | backtracking |
| 088 | [Letter Combinations of a Phone Number](./088-letter-combinations/README.md) | backtracking |
| 089 | [N-Queens](./089-n-queens/README.md) | backtracking |
| 090 | [Sudoku Solver](./090-sudoku-solver/README.md) | backtracking |

### Graphs

| # | Problem | Pattern |
| --- | --- | --- |
| 091 | [Number of Islands](./091-number-of-islands/README.md) | graphs (grid DFS/BFS) |
| 092 | [Clone Graph](./092-clone-graph/README.md) | graphs |
| 093 | [Max Area of Island](./093-max-area-island/README.md) | graphs (grid) |
| 094 | [Pacific Atlantic Water Flow](./094-pacific-atlantic/README.md) | graphs (multi-source) |
| 095 | [Surrounded Regions](./095-surrounded-regions/README.md) | graphs (grid) |
| 096 | [Rotting Oranges](./096-rotting-oranges/README.md) | graphs (multi-source BFS) |
| 097 | [Walls and Gates](./097-walls-and-gates/README.md) | graphs (multi-source BFS) |
| 098 | [Course Schedule](./098-course-schedule/README.md) | graphs (cycle detection) |
| 099 | [Course Schedule II](./099-course-schedule-ii/README.md) | graphs (topological sort) |
| 100 | [Graph Valid Tree](./100-graph-valid-tree/README.md) | graphs (union-find) |
| 101 | [Number of Connected Components](./101-connected-components/README.md) | union-find |
| 102 | [Redundant Connection](./102-redundant-connection/README.md) | union-find |
| 103 | [Word Ladder](./103-word-ladder/README.md) | graphs (BFS) |
| 104 | [Network Delay Time](./104-network-delay-time/README.md) | Dijkstra |
| 105 | [Cheapest Flights Within K Stops](./105-cheapest-flights-k-stops/README.md) | Bellman-Ford / BFS |
| 106 | [Min Cost to Connect All Points](./106-min-cost-connect-points/README.md) | minimum spanning tree |
| 107 | [Swim in Rising Water](./107-swim-rising-water/README.md) | Dijkstra / binary search |
| 108 | [Alien Dictionary](./108-alien-dictionary/README.md) | topological sort |
| 109 | [Reconstruct Itinerary](./109-reconstruct-itinerary/README.md) | Eulerian path |
| 110 | [Accounts Merge](./110-accounts-merge/README.md) | union-find |

### 1-D dynamic programming

| # | Problem | Pattern |
| --- | --- | --- |
| 111 | [Climbing Stairs](./111-climbing-stairs/README.md) | 1-D DP |
| 112 | [House Robber](./112-house-robber/README.md) | 1-D DP |
| 113 | [House Robber II](./113-house-robber-ii/README.md) | 1-D DP |
| 114 | [Longest Palindromic Substring](./114-longest-palindromic-substring/README.md) | DP / expand around centre |
| 115 | [Palindromic Substrings](./115-palindromic-substrings/README.md) | DP |
| 116 | [Decode Ways](./116-decode-ways/README.md) | 1-D DP |
| 117 | [Coin Change](./117-coin-change/README.md) | 1-D DP |
| 118 | [Maximum Product Subarray](./118-max-product-subarray/README.md) | 1-D DP |
| 119 | [Word Break](./119-word-break/README.md) | 1-D DP |
| 120 | [Longest Increasing Subsequence](./120-longest-increasing-subsequence/README.md) | DP + binary search |

### 2-D dynamic programming

| # | Problem | Pattern |
| --- | --- | --- |
| 121 | [Unique Paths](./121-unique-paths/README.md) | 2-D DP |
| 122 | [Longest Common Subsequence](./122-longest-common-subsequence/README.md) | 2-D DP |
| 123 | [Best Time to Buy and Sell Stock with Cooldown](./123-stock-cooldown/README.md) | state-machine DP |
| 124 | [Coin Change II](./124-coin-change-ii/README.md) | 2-D DP |
| 125 | [Target Sum](./125-target-sum/README.md) | DP |
| 126 | [Interleaving String](./126-interleaving-string/README.md) | 2-D DP |
| 127 | [Longest Increasing Path in a Matrix](./127-longest-increasing-path/README.md) | DP + DFS memo |
| 128 | [Distinct Subsequences](./128-distinct-subsequences/README.md) | 2-D DP |
| 129 | [Edit Distance](./129-edit-distance/README.md) | 2-D DP |
| 130 | [Burst Balloons](./130-burst-balloons/README.md) | interval DP |

### Greedy, bits and math

| # | Problem | Pattern |
| --- | --- | --- |
| 131 | [Maximum Subarray (Kadane)](./131-max-subarray/README.md) | greedy / DP |
| 132 | [Jump Game](./132-jump-game/README.md) | greedy |
| 133 | [Jump Game II](./133-jump-game-ii/README.md) | greedy |
| 134 | [Gas Station](./134-gas-station/README.md) | greedy |
| 135 | [Hand of Straights](./135-hand-of-straights/README.md) | greedy |
| 136 | [Partition Labels](./136-partition-labels/README.md) | greedy |
| 137 | [Valid Parenthesis String](./137-valid-parenthesis-string/README.md) | greedy |
| 138 | [Single Number](./138-single-number/README.md) | bit manipulation |
| 139 | [Counting Bits](./139-counting-bits/README.md) | bit manipulation |
| 140 | [Reverse Integer (32-bit overflow)](./140-reverse-integer/README.md) | math |

### Tries, strings, segment trees and matrices

| # | Problem | Pattern |
| --- | --- | --- |
| 141 | [Implement Trie](./141-implement-trie/README.md) | trie |
| 142 | [Word Search II](./142-word-search-ii/README.md) | trie + backtracking |
| 143 | [Design Twitter (feed)](./143-design-twitter/README.md) | heap + design |
| 144 | [Find All Pattern Occurrences (KMP)](./144-kmp-pattern-search/README.md) | string algorithms |
| 145 | [Repeated DNA Sequences (Rabin-Karp)](./145-repeated-dna/README.md) | rolling hash |
| 146 | [Range Sum Query with Updates](./146-range-sum-segment-tree/README.md) | segment tree |
| 147 | [Count of Smaller Numbers After Self](./147-count-smaller-after-self/README.md) | Fenwick tree |
| 148 | [Rotate Image](./148-rotate-image/README.md) | matrix |
| 149 | [Spiral Matrix](./149-spiral-matrix/README.md) | matrix |
| 150 | [Set Matrix Zeroes](./150-set-matrix-zeroes/README.md) | matrix |

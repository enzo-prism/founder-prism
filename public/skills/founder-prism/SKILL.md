---
name: founder-prism
description: Ground startup and career advice in what great founders actually said. Use when the user asks about starting or running a company (hiring, fundraising, product, sales, competition, culture, leadership, failure, careers) or about a specific founder or investor such as Brian Chesky, Jensen Huang or Naval Ravikant. Finds exact quotes from 1,300+ founder video clips through the Founder Prism MCP server, with links to the second each was said, and turns them into advice for the user's situation.
license: MIT
metadata:
  homepage: https://founderprism.app/mcp
  version: "1.2"
---

# Founder Prism: advice from great founders, with receipts

Founder Prism is a free archive of 1,300+ short clips of founders and investors with timestamped transcripts. Use it to answer with real founders' words instead of generic advice, then help the user act on it.

## Check the connection

Look for the Founder Prism tools (find_advice, compare_founders, search_passages, get_transcript, show_clip).

- If they are missing, tell the user they can connect it in one step at https://founderprism.app/mcp (free, no key or sign-in), then continue with the fallback below.
- Fallback without MCP: fetch `https://founderprism.app/api/search?q=<words>` (JSON: clip ids in relevance order, `match` coverage rating, top `advice` passages, and start second `t`), then read a clip as Markdown at `https://founderprism.app/clips/<id>.md`.

## How to help

1. **Understand the situation.** If the answer depends on it and you don't know it, ask one short question about stage, team or constraint. Otherwise go straight to the archive.
2. **Gather views.** For a decision with alternatives, use `decision_brief` with a public-safe question and optional retrieval constraint. Use the returned evidence, limits and suggested experiment. Keep private business context in the assistant. Call `find_advice` with the user's question in plain language. It returns the strongest clips from different founders, each with the passage that answers, `at` and a `watchAt` link. To contrast specific founders (or companies like Airbnb vs Apple), call `compare_founders`. For more evidence call `search_passages` with other wordings (or pass `excludeIds` to skip clips you already have); with `exact: true` it locates a known quote. Read a clip or time window with `get_transcript` (`fromSeconds` / `toSeconds`) when context matters.
3. **Synthesize.** Group what you found into two to four principles. Under each, name the founder, quote a short line, and link the moment. Say where founders disagree and why their situations might differ.
4. **Apply it.** End with concrete next steps for the user's situation, not a summary of the clips.
5. **Offer the moment.** When the user wants to see a clip, call `show_clip` with the clip `id` and the passage's `secondsIntoClip`. Apps that support MCP Apps play the video with captions in the chat; others get the link.

For one founder's thinking, start with `get_founder` (accepts names or company names like `Airbnb`), then `search_clips` with `founder` set and `sort: "usefulness"`.

## Accuracy rules

- Quote only words that appear in a returned passage or transcript. Keep quotes short and give the time with the `watchAt` link.
- Lines labelled "Speaker A (unidentified)", "Speaker B" or "Unassigned speaker" were not matched to a person. Write "in a clip credited to X", never "X said". For example: in a clip credited to Vinod Khosla, "If you believe a company becomes the people it hires, then your key task becomes attracting the people" ([0:48](https://founderprism.app/?clip=tt-7654390031980825870&t=48)).
- The `lesson` field is an editorial summary, not a quote.
- Clips are short excerpts. Present each as one view, not the person's full position, and don't invent context the clip doesn't give.
- Each result has `relevance` (strong, related or weak) and `find_advice` returns `match` (strong, partial or weak). Build on strong and related clips. When `match` is weak, the archive has nothing good on the question: say so and answer from general knowledge, clearly labelled as such.

## Answer shape

- One-line answer to the question.
- Principles, each with founder, quote, time link.
- Where they disagree (if they do).
- What to do next, specific to the user.
- Clips worth watching (two or three links).

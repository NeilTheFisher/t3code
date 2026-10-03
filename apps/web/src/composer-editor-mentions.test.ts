import { pastedSecretReference } from "@t3tools/client-runtime/secret-request";
import type { AssistantCitation } from "@t3tools/contracts/assistantCitations";
import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { serializeAssistantCitation } from "@t3tools/shared/assistantCitations";
import { composerMathRanges } from "@t3tools/shared/composerInlineTokens";
import { formatComposerContextReference } from "@t3tools/shared/composerContextReferences";
import { describe, expect, it } from "vite-plus/test";

import {
  collectComposerPromptInlineTokens,
  selectionTouchesMentionBoundary,
  splitPromptIntoComposerSegments,
} from "@t3tools/client-runtime/composer-editor/mentions";
import { formatTerminalContextReference } from "./lib/terminalContext";
import { markdownMathRanges } from "./markdown/wordsHast";
import { INLINE_TERMINAL_CONTEXT_PLACEHOLDER } from "./lib/terminalContext";

const citation: AssistantCitation = {
  version: 1,
  environmentId: EnvironmentId.make("remote/環境"),
  threadId: ThreadId.make("thread-1"),
  messageId: MessageId.make("message-1"),
  text: 'Use @AGENTS.md, $review and "雪 ❄️" (carefully).',
  start: 4,
  end: 50,
  prefix: "前: ",
  suffix: " 後",
};

describe("splitPromptIntoComposerSegments", () => {
  it("splits mention tokens followed by whitespace into mention segments", () => {
    expect(splitPromptIntoComposerSegments("Inspect @AGENTS.md please")).toEqual([
      { type: "text", text: "Inspect " },
      { type: "mention", path: "AGENTS.md", source: "@AGENTS.md" },
      { type: "text", text: " please" },
    ]);
  });

  it("splits quoted mention tokens containing whitespace", () => {
    expect(splitPromptIntoComposerSegments('Inspect @"My File.md" please')).toEqual([
      { type: "text", text: "Inspect " },
      { type: "mention", path: "My File.md", source: '@"My File.md"' },
      { type: "text", text: " please" },
    ]);
  });

  it("splits generated markdown file links into mention segments", () => {
    expect(
      splitPromptIntoComposerSegments(
        "Inspect [package.json](path/to/package.json) before continuing",
      ),
    ).toEqual([
      { type: "text", text: "Inspect " },
      {
        type: "mention",
        path: "path/to/package.json",
        source: "[package.json](path/to/package.json)",
      },
      { type: "text", text: " before continuing" },
    ]);
  });

  it("collapses the entire saved key reference without turning the file into a link", () => {
    const file = "/home/me/.t3/userdata/secrets/files/0439a05833b753350439a05833b75335";
    const prompt = `Use ${pastedSecretReference("OPENROUTER_API_KEY", file)} and ${pastedSecretReference("EXAMPLE", "/etc/hosts")}`;
    const segments = splitPromptIntoComposerSegments(prompt);
    expect(segments.filter((segment) => segment.type !== "text")).toEqual([
      {
        type: "secret",
        name: "OPENROUTER_API_KEY",
        source: pastedSecretReference("OPENROUTER_API_KEY", file),
      },
    ]);
    expect(
      segments.map((segment) => (segment.type === "text" ? segment.text : segment.source)).join(""),
    ).toBe(prompt);
  });

  it("does not turn normal web links into file mention segments", () => {
    expect(
      splitPromptIntoComposerSegments("Read [the docs](https://example.com/docs) first"),
    ).toEqual([{ type: "text", text: "Read [the docs](https://example.com/docs) first" }]);
  });

  it("keeps multiple assistant citations atomic next to punctuation and Unicode", () => {
    const source = serializeAssistantCitation(citation);
    const otherCitation = {
      ...citation,
      messageId: MessageId.make("message-2"),
      text: "A second quote",
    };
    const otherSource = serializeAssistantCitation(otherCitation);

    expect(splitPromptIntoComposerSegments(`前(${source}),${otherSource}後`)).toEqual([
      { type: "text", text: "前(" },
      { type: "citation", citation, source },
      { type: "text", text: ")," },
      { type: "citation", citation: otherCitation, source: otherSource },
      { type: "text", text: "後" },
    ]);
  });

  it("preserves exact citation source encoding for adjacent chips at the end of a prompt", () => {
    const source = serializeAssistantCitation(citation).replaceAll("+", "%20");

    expect(splitPromptIntoComposerSegments(`${source}${source}`)).toEqual([
      { type: "citation", citation, source },
      { type: "citation", citation, source },
    ]);
  });

  it.each(["@", "@AGENTS.md"])(
    "keeps a citation after the unfinished mention %s intact",
    (prefix) => {
      const source = serializeAssistantCitation(citation);

      expect(splitPromptIntoComposerSegments(`${prefix}${source}`)).toEqual([
        { type: "text", text: prefix },
        { type: "citation", citation, source },
      ]);
    },
  );

  it("parses citations alongside file mentions, skills, and terminal contexts", () => {
    const source = serializeAssistantCitation(citation);

    expect(
      splitPromptIntoComposerSegments(
        `@AGENTS.md ${source}\n$review ${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}${source}`,
      ),
    ).toEqual([
      { type: "mention", path: "AGENTS.md", source: "@AGENTS.md" },
      { type: "text", text: " " },
      { type: "citation", citation, source },
      { type: "text", text: "\n" },
      { type: "skill", name: "review", source: "$review" },
      { type: "text", text: " " },
      { type: "terminal-context", context: null },
      { type: "citation", citation, source },
    ]);
  });

  it("splits skill tokens followed by whitespace into skill segments", () => {
    expect(splitPromptIntoComposerSegments("Use $review-follow-up please")).toEqual([
      { type: "text", text: "Use " },
      { type: "skill", name: "review-follow-up", source: "$review-follow-up" },
      { type: "text", text: " please" },
    ]);
  });

  it.each([
    ["Paid $20 for [a.md](a.md) ($$x$$) ok", ["$$x$$"], ["mention"]],
    ["Use $review on [a.md](a.md) and **$$x$$** now", ["$$x$$"], ["skill", "mention"]],
    ["Use $review on [a.md](a.md) and ($x$) now", ["$x$"], ["skill", "mention"]],
    ["$2 + ($$是$$x$$ and [a.md](a.md) ok", ["$2 + ($", "$是$", "$x$"], ["mention"]],
  ])("keeps wrapped math after an amount or skill: %s", (text, formulas, chips) => {
    expect(composerMathRanges(text, markdownMathRanges).map(({ source }) => source)).toEqual(
      formulas,
    );
    expect(
      splitPromptIntoComposerSegments(text)
        .map((segment) => segment.type)
        .filter((type) => type !== "text"),
    ).toEqual(chips);
  it("does not convert an incomplete trailing skill token", () => {
    expect(splitPromptIntoComposerSegments("Use $review-follow-up")).toEqual([
      { type: "text", text: "Use $review-follow-up" },
    ]);
  });

  it("keeps inline terminal context placeholders at their prompt positions", () => {
    expect(
      splitPromptIntoComposerSegments(
        `Inspect ${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}@AGENTS.md please`,
      ),
    ).toEqual([
      { type: "text", text: "Inspect " },
      { type: "terminal-context", context: null },
      { type: "mention", path: "AGENTS.md", source: "@AGENTS.md" },
      { type: "text", text: " please" },
    ]);
  });

  it("preserves consecutive terminal context placeholders without dropping positions", () => {
    expect(
      splitPromptIntoComposerSegments(
        `${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}tail`,
      ),
    ).toEqual([
      { type: "terminal-context", context: null },
      { type: "terminal-context", context: null },
      { type: "text", text: "tail" },
    ]);
  });

  it("splits inline context references into context-reference segments", () => {
    const source = formatComposerContextReference({
      kind: "file",
      contextId: "file_abc" as never,
      label: "src/app.ts",
    });

    expect(splitPromptIntoComposerSegments(`Inspect ${source} please`)).toEqual([
      { type: "text", text: "Inspect " },
      {
        type: "context-reference",
        kind: "file",
        contextId: "file_abc",
        label: "src/app.ts",
        source,
      },
      { type: "text", text: " please" },
    ]);
  });

  it("collects context references alongside citations and inline tokens", () => {
    const source = formatComposerContextReference({
      kind: "terminal",
      contextId: "terminal_1" as never,
      label: "build 4-9",
    });
    const tokens = collectComposerPromptInlineTokens(`${source} @AGENTS.md `);
    expect(tokens.some((token) => token.type === "context-reference")).toBe(true);
    expect(tokens.some((token) => token.type === "mention")).toBe(true);
  });

  it("keeps context references alongside terminal placeholders", () => {
    const source = formatComposerContextReference({
      kind: "review-comment",
      contextId: "review-comment_1" as never,
      label: "nit",
    });

    expect(
      splitPromptIntoComposerSegments(`${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}${source}tail`),
    ).toEqual([
      { type: "terminal-context", context: null },
      {
        type: "context-reference",
        kind: "review-comment",
        contextId: "review-comment_1",
        label: "nit",
        source,
      },
      { type: "text", text: "tail" },
    ]);
  });

  it("keeps skill parsing alongside mentions and terminal placeholders", () => {
    expect(
      splitPromptIntoComposerSegments(
        `Inspect ${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}$review-follow-up after @AGENTS.md `,
      ),
    ).toEqual([
      { type: "text", text: "Inspect " },
      { type: "terminal-context", context: null },
      { type: "skill", name: "review-follow-up", source: "$review-follow-up" },
      { type: "text", text: " after " },
      { type: "mention", path: "AGENTS.md", source: "@AGENTS.md" },
      { type: "text", text: " " },
    ]);
  });
});

describe("selectionTouchesMentionBoundary", () => {
  it("returns true when selection includes the whitespace after a mention", () => {
    expect(
      selectionTouchesMentionBoundary(
        "hi @package.json there",
        "hi @package.json".length,
        "hi @package.json there".length,
      ),
    ).toBe(true);
  });

  it("returns false when selection starts after the mention boundary whitespace", () => {
    expect(
      selectionTouchesMentionBoundary(
        "hi @package.json there",
        "hi @package.json ".length,
        "hi @package.json there".length,
      ),
    ).toBe(false);
  });

  // regression: #2625 mentions with spaces are quoted; selection checks must span the quotes
  it("returns true when selection includes whitespace after a mention following a terminal placeholder", () => {
    const prompt = `${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}@AGENTS.md there`;
    expect(
      selectionTouchesMentionBoundary(
        prompt,
        `${INLINE_TERMINAL_CONTEXT_PLACEHOLDER}@AGENTS.md`.length,
        prompt.length,
      ),
    ).toBe(true);
  });

  it("returns true when selection includes whitespace after a quoted mention", () => {
    expect(
      selectionTouchesMentionBoundary(
        'hi @"My File.md" there',
        'hi @"My File.md"'.length,
        'hi @"My File.md" there'.length,
      ),
    ).toBe(true);
  });
});

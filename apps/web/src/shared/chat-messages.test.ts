import { describe, expect, it } from "vitest";
import type { ChatMessage } from "@werewolf/shared";
import { latestChatSequence, mergeChatMessages } from "./chat-messages";

function message(id: string, sequence: number): ChatMessage {
  return {
    id,
    sequence,
    channel: "day-public",
    day: 1,
    phase: "day-speech",
    sender: { kind: "player", id: "player-1", number: 1, nickname: "小禾" },
    content: { kind: "text", text: id },
    createdAt: new Date(sequence).toISOString()
  };
}

describe("chat message timeline", () => {
  it("appends newer messages without changing existing entries", () => {
    const current = [message("one", 1)];

    expect(mergeChatMessages(current, [message("two", 2)])).toEqual([message("one", 1), message("two", 2)]);
    expect(current).toHaveLength(1);
  });

  it("merges replay pages by sequence and ignores already known ids", () => {
    const current = [message("one", 1), message("three", 3)];

    expect(mergeChatMessages(current, [message("two", 2), message("three", 3), message("four", 4)])).toEqual([
      message("one", 1),
      message("two", 2),
      message("three", 3),
      message("four", 4)
    ]);
  });

  it("deduplicates and sorts the initial page", () => {
    expect(mergeChatMessages([], [message("two", 2), message("one", 1), message("one", 1)])).toEqual([message("one", 1), message("two", 2)]);
  });

  it("returns the current array when a replay adds no messages", () => {
    const current = [message("one", 1)];

    expect(mergeChatMessages(current, [message("one", 1)])).toBe(current);
    expect(mergeChatMessages(current, [])).toBe(current);
  });

  it("normalizes an unordered current timeline", () => {
    expect(mergeChatMessages([message("two", 2), message("one", 1)], [])).toEqual([message("one", 1), message("two", 2)]);
  });

  it("removes repeated ids from the current timeline", () => {
    expect(mergeChatMessages([message("same", 1), message("same", 2)], [])).toEqual([message("same", 1)]);
  });

  it("reads the latest sequence from the ordered timeline", () => {
    expect(latestChatSequence([message("one", 1), message("two", 2)])).toBe(2);
    expect(latestChatSequence([])).toBe(0);
  });
});

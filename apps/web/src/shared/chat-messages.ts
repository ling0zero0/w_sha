import type { ChatMessage } from "@werewolf/shared";

export function latestChatSequence(messages: ChatMessage[]): number {
  return messages.reduce((latest, message) => Math.max(latest, message.sequence), 0);
}

export function mergeChatMessages(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  if (incoming.length === 0) return isNormalized(current) ? current : sortUniqueMessages(current);

  const orderedCurrent = isNormalized(current) ? current : sortUniqueMessages(current);
  if (orderedCurrent.length === 0) return sortUniqueMessages(incoming);

  const knownIds = new Set(orderedCurrent.map((message) => message.id));
  const additions = incoming.filter((message) => {
    if (knownIds.has(message.id)) return false;
    knownIds.add(message.id);
    return true;
  });
  if (additions.length === 0) return orderedCurrent;
  additions.sort((left, right) => left.sequence - right.sequence);

  const merged: ChatMessage[] = [];
  let currentIndex = 0;
  let additionIndex = 0;
  while (currentIndex < orderedCurrent.length && additionIndex < additions.length) {
    if (orderedCurrent[currentIndex]!.sequence <= additions[additionIndex]!.sequence) {
      merged.push(orderedCurrent[currentIndex++]!);
    } else {
      merged.push(additions[additionIndex++]!);
    }
  }
  merged.push(...orderedCurrent.slice(currentIndex), ...additions.slice(additionIndex));
  return merged;
}

function isNormalized(messages: ChatMessage[]): boolean {
  const ids = new Set<string>();
  for (let index = 1; index < messages.length; index += 1) {
    if (messages[index - 1]!.sequence > messages[index]!.sequence || ids.has(messages[index]!.id)) return false;
    ids.add(messages[index - 1]!.id);
  }
  return messages.length < 2 || !ids.has(messages[messages.length - 1]!.id);
}

function sortUniqueMessages(messages: ChatMessage[]): ChatMessage[] {
  const unique = new Map<string, ChatMessage>();
  for (const message of messages) {
    if (!unique.has(message.id)) unique.set(message.id, message);
  }
  return [...unique.values()].sort((left, right) => left.sequence - right.sequence);
}

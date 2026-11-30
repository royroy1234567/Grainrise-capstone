/**
 * Shared case-insensitive in-conversation message search & highlight helpers.
 * Pure functions: never mutate or delete original message arrays.
 */

export function normalizeSearchQuery(query) {
  return String(query ?? "").trim().toLowerCase();
}

export function extractMessageText(message) {
  if (!message || typeof message !== "object") return "";
  return String(
    message.text ??
      message.content ??
      message.message ??
      message.body ??
      ""
  );
}

/**
 * Filter messages belonging to the active conversation by case-insensitive keyword match.
 * Returns the original messages array untouched when query is empty/whitespace.
 */
export function filterConversationMessages(
  messages = [],
  query = "",
  getText = extractMessageText
) {
  if (!Array.isArray(messages)) return [];
  const norm = normalizeSearchQuery(query);
  if (!norm) return messages;
  return messages.filter((msg) =>
    String(getText(msg) || "").toLowerCase().includes(norm)
  );
}

/**
 * Split a string into non-matching and matching segments for safe JSX highlighting.
 */
export function splitHighlightedText(text, query) {
  const source = String(text ?? "");
  const norm = normalizeSearchQuery(query);
  if (!norm || !source) {
    return [{ text: source, match: false }];
  }

  const lower = source.toLowerCase();
  const segments = [];
  let cursor = 0;

  while (cursor < source.length) {
    const idx = lower.indexOf(norm, cursor);
    if (idx === -1) {
      segments.push({ text: source.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: source.slice(cursor, idx), match: false });
    }
    segments.push({
      text: source.slice(idx, idx + norm.length),
      match: true,
    });
    cursor = idx + norm.length;
  }

  return segments;
}

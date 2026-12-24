export const chatChannel = "krikbuzz:chat";

export type ChatEvent = {
  matchId: string;
  message: {
    id: string;
    userId: string;
    name: string;
    text: string;
    createdAt: string;
  };
};

export function parseChatEvent(payload: string): ChatEvent | undefined {
  let event: ChatEvent;
  try {
    event = JSON.parse(payload);
  } catch {
    return;
  }
  if (typeof event?.matchId !== "string" || !event.message) return;
  const { id, userId, name, text, createdAt } = event.message;
  if (typeof id !== "string" || typeof userId !== "string" || typeof name !== "string" ||
      typeof text !== "string" || typeof createdAt !== "string") return;
  return { matchId: event.matchId, message: { id, userId, name, text, createdAt } };
}

import type { NeedLine } from "../../../domaine/data/need";
import type { Campaign, Message } from "../../../../../packages/socle/domaine/data/types";

// Speedway 01 · « à l’instant »: the lines of the need written during the latest exchange are
// highlighted in the sheet (written and voice) and in the compact bar of small screens.
//
// The store stamps every line it writes (`freshAt`) but keeps no time on messages. The start of
// the latest exchange is therefore observed here, per campaign, the first time a screen renders
// a new reply of the assistant; it survives a switch between the written and the voice
// conversation (same session). A campaign seen for the first time highlights nothing: what it
// already holds was not written « à l’instant ».

export type Reply = Extract<Message, { kind: "reply" }>;

/** The latest reply of the assistant (the exchange in progress, or the one that just ended). */
export function latestReply(messages: Message[]): Reply | undefined {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.role === "assistant" && m.kind === "reply") return m;
  }
  return undefined;
}

/**
 * Lines written up to this long before the new reply was first rendered still belong to its
 * exchange (React may render the reply after the first events of the stream were applied).
 */
const TOLERANCE_MS = 1500;
/** A reply already being written when the campaign is first seen (sent by the previous screen). */
const IN_PROGRESS_MS = 10_000;

const starts = new Map<string, { replyId: string | undefined; at: number }>();

/** When the latest exchange of this campaign started, as seen in this session (Infinity = unknown). */
export function exchangeStart(campaign: Campaign): number {
  const reply = latestReply(campaign.messages);
  const replyId = reply?.id;
  const known = starts.get(campaign.id);
  if (!known) {
    const running = reply?.status === "reading" || reply?.status === "streaming";
    const at = running ? Date.now() - IN_PROGRESS_MS : Number.POSITIVE_INFINITY;
    starts.set(campaign.id, { replyId, at });
    return at;
  }
  if (known.replyId !== replyId) {
    const at = Date.now() - TOLERANCE_MS;
    starts.set(campaign.id, { replyId, at });
    return at;
  }
  return known.at;
}

export function isFresh(line: NeedLine, since: number): boolean {
  return line.freshAt !== undefined && line.freshAt >= since;
}

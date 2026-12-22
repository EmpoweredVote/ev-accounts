/**
 * How many rungs a topic's ladder has. Five, by ruling (ladder.l10-five-rungs), except the topics Chris Andrews
 * ruled a written exception for. The list is explicit so a five-rung ladder that lost a rung is still refused.
 * inform.admin_propose_topic_revision holds the same list.
 */
export const FOUR_RUNG_TOPICS: ReadonlySet<string> = new Set(['2020-election']);

export const ladderSize = (topicKey: string): 4 | 5 => (FOUR_RUNG_TOPICS.has(topicKey) ? 4 : 5);

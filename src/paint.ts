// Draws a stamp on a line that is already there and is blank, so no message changes its height or loses text.
import { visibleWidth } from "@earendil-works/pi-tui";
import type { Kind } from "./times.ts";

const SEQUENCES = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
/** Marks Pi puts before a message (OSC 133 zones); they must stay at the start of the line. */
const LEADING_MARKS = /^(?:\x1b\][^\x07\x1b]*(?:\x07|\x1b\\))*/;
const BACKGROUND = /\x1b\[(?:48;[25];[\d;]+|4[0-7]|10[0-7])m/;

const blank = (line: string | undefined) => line !== undefined && line.replace(SEQUENCES, "").trim() === "";

/** The line to stamp: the blank first line of the box, below the gap that separates some boxes, or else that gap. -1: none. */
function target(lines: readonly string[]): number {
	if (!blank(lines[0])) return -1;
	return !BACKGROUND.test(lines[0]) && blank(lines[1]) && BACKGROUND.test(lines[1]) ? 1 : 0;
}

/** The first of `texts` that fits is drawn; `lines` itself is returned when nothing can be drawn (Pi shares it, so it is never changed). */
export function paint(lines: readonly string[], width: number, texts: readonly string[], color: (text: string) => string): readonly string[] {
	const index = target(lines);
	const text = texts.find((candidate) => candidate && visibleWidth(candidate) + 2 <= width);
	if (index < 0 || !text) return lines;
	const line = lines[index];
	const background = line.match(BACKGROUND)?.[0] ?? "";
	const out = [...lines];
	out[index] = `${line.match(LEADING_MARKS)![0]}${background}${" ".repeat(width - visibleWidth(text) - 1)}${color(text)} ${background && "\x1b[49m"}`;
	return out;
}

const CUSTOM_ORIGINS: Record<string, string> = {
	"gentle-agents.message": "subagent",
	"gentle-agents.result": "subagent",
	"gentle-agents.orchestrator-message": "session",
};
const ORIGINS: Record<Exclude<Kind, "custom">, string> = { user: "user", assistant: "agent", tool: "tool", bash: "bash", skill: "skill", compaction: "summary", branch: "summary" };

export const originOf = (component: any, kind: Kind): string => (kind === "custom" ? (CUSTOM_ORIGINS[component.message?.customType] ?? "extension") : ORIGINS[kind]);

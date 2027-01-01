// Turns a message time into the text of its stamp. Pure: no Pi imports, and the clock is an argument.

export const CLOCKS = ["24h", "12h"] as const;
export type Clock = (typeof CLOCKS)[number];
/** What a message from another day adds before its time. */
export const OLDER = ["weekday", "date", "none"] as const;
export type Older = (typeof OLDER)[number];

export interface TimeFormat {
	clock: Clock;
	seconds: boolean;
	older: Older;
	/** A strftime-style format that replaces the three settings above; empty means "not used". */
	custom: string;
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const two = (n: number) => String(n).padStart(2, "0");
const hour12 = (d: Date) => d.getHours() % 12 || 12;

const TOKENS: Record<string, (d: Date) => string> = {
	H: (d) => two(d.getHours()),
	I: (d) => two(hour12(d)),
	l: (d) => String(hour12(d)),
	M: (d) => two(d.getMinutes()),
	S: (d) => two(d.getSeconds()),
	p: (d) => (d.getHours() < 12 ? "AM" : "PM"),
	a: (d) => DAYS[d.getDay()].slice(0, 3),
	A: (d) => DAYS[d.getDay()],
	b: (d) => MONTHS[d.getMonth()].slice(0, 3),
	B: (d) => MONTHS[d.getMonth()],
	d: (d) => two(d.getDate()),
	m: (d) => two(d.getMonth() + 1),
	y: (d) => two(d.getFullYear() % 100),
	Y: (d) => String(d.getFullYear()),
	"%": () => "%",
};

/** Removes control characters, so a format cannot run an escape sequence or break the line; the rest of a sequence stays as plain text. */
export const printable = (text: string) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, "");

/** An unknown `%x` stays as written, so a typo is visible. */
export const strftime = (date: Date, format: string) => format.replace(/%(.)/g, (whole, token: string) => TOKENS[token]?.(date) ?? whole);

export function formatTime(ms: number, format: TimeFormat, now: number = Date.now()): string {
	const date = new Date(ms);
	const custom = printable(format.custom).trim();
	if (custom) return strftime(date, custom);
	const time = strftime(date, `${format.clock === "12h" ? "%l" : "%H"}:%M${format.seconds ? ":%S" : ""}${format.clock === "12h" ? " %p" : ""}`);
	const today = new Date(now);
	if (format.older === "none" || date.toDateString() === today.toDateString()) return time;
	const days = (now - ms) / 86_400_000;
	// A weekday alone is ambiguous from the seventh day on.
	const prefix = format.older === "weekday" && days >= 0 && days < 6 ? "%a" : date.getFullYear() === today.getFullYear() ? "%b %d" : "%Y-%m-%d";
	return `${strftime(date, prefix)} ${time}`;
}

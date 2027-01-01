// The settings, stored in <agent home>/pi-stamp.json. Anything missing or invalid in the file falls back to its default.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { CLOCKS, OLDER, printable, type TimeFormat } from "./format.ts";

export interface StampSettings extends TimeFormat {
	enabled: boolean;
	/** Shows who the message is from (user, agent, tool…) before its time. */
	origin: boolean;
}

export const DEFAULTS: Readonly<StampSettings> = { enabled: true, clock: "24h", seconds: false, older: "weekday", custom: "", origin: false };

const VALID: { [K in keyof StampSettings]: (value: unknown) => boolean } = {
	enabled: (v) => typeof v === "boolean",
	clock: (v) => (CLOCKS as readonly unknown[]).includes(v),
	seconds: (v) => typeof v === "boolean",
	older: (v) => (OLDER as readonly unknown[]).includes(v),
	custom: (v) => typeof v === "string",
	origin: (v) => typeof v === "boolean",
};
const KEYS = Object.keys(DEFAULTS) as (keyof StampSettings)[];

function readFile(file: string): { data: Record<string, unknown>; broken: boolean } {
	let text: string;
	try {
		text = readFileSync(file, "utf8");
	} catch (error) {
		return { data: {}, broken: (error as NodeJS.ErrnoException).code !== "ENOENT" };
	}
	try {
		const data: unknown = JSON.parse(text);
		if (data && typeof data === "object" && !Array.isArray(data)) return { data: data as Record<string, unknown>, broken: false };
	} catch { /* reported as broken */ }
	return { data: {}, broken: true };
}

export class Settings {
	readonly file: string;
	#values: StampSettings = { ...DEFAULTS };

	constructor(file: string) {
		this.file = file;
		this.reload();
	}

	get values(): Readonly<StampSettings> {
		return this.#values;
	}

	reload(): void {
		const { data } = readFile(this.file);
		const values: Record<string, unknown> = { ...DEFAULTS };
		for (const key of KEYS) if (VALID[key](data[key])) values[key] = data[key];
		values.custom = printable(values.custom as string).trim();
		this.#values = values as unknown as StampSettings;
	}

	/** Applies a value now and saves it. False: it applies until Pi reloads or changes session, because the file could not be written (one that cannot be read or is not a JSON object is never overwritten). */
	set<K extends keyof StampSettings>(key: K, value: StampSettings[K]): boolean {
		const clean = key === "custom" ? printable(value as string).trim() : value;
		this.#values = { ...this.#values, [key]: clean };
		const { data, broken } = readFile(this.file);
		if (broken) return false;
		try {
			mkdirSync(dirname(this.file), { recursive: true });
			const temporary = `${this.file}.${process.pid}.tmp`;
			writeFileSync(temporary, `${JSON.stringify({ ...data, [key]: clean }, null, 2)}\n`);
			renameSync(temporary, this.file);
			return true;
		} catch {
			return false;
		}
	}
}

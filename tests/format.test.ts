import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTime, type TimeFormat } from "../src/format.ts";

const base: TimeFormat = { clock: "24h", seconds: false, older: "weekday", custom: "" };
const now = new Date(2026, 8, 18, 16, 0, 0).getTime(); // Friday
const at = (...a: [number, number, number, number, number, number]) => new Date(...a).getTime();
const today = at(2026, 8, 18, 14, 5, 7);

test("today shows only the time, on either clock, with or without seconds", () => {
	assert.equal(formatTime(today, base, now), "14:05");
	assert.equal(formatTime(today, { ...base, seconds: true }, now), "14:05:07");
	assert.equal(formatTime(today, { ...base, clock: "12h" }, now), "2:05 PM");
	assert.equal(formatTime(today, { ...base, clock: "12h", seconds: true }, now), "2:05:07 PM");
	assert.equal(formatTime(at(2026, 8, 18, 0, 5, 0), { ...base, clock: "12h" }, now), "12:05 AM");
	assert.equal(formatTime(at(2026, 8, 18, 12, 5, 0), { ...base, clock: "12h" }, now), "12:05 PM");
});

test("another day adds the weekday, the date, or nothing", () => {
	const yesterday = at(2026, 8, 17, 14, 5, 0);
	assert.equal(formatTime(yesterday, base, now), "Thu 14:05");
	assert.equal(formatTime(yesterday, { ...base, older: "date" }, now), "Sep 17 14:05");
	assert.equal(formatTime(yesterday, { ...base, older: "none" }, now), "14:05");
	assert.equal(formatTime(at(2026, 8, 11, 14, 5, 0), base, now), "Sep 11 14:05");
	assert.equal(formatTime(at(2025, 8, 11, 14, 5, 0), base, now), "2025-09-11 14:05");
});

test("a custom format replaces the rest, keeps unknown tokens and drops control characters", () => {
	assert.equal(formatTime(today, { ...base, clock: "12h", custom: "%Y-%m-%d %H.%M.%S %q %%" }, now), "2026-09-18 14.05.07 %q %");
	assert.equal(formatTime(today, { ...base, custom: "\u001b]52;c;x\u0007%H\n" }, now), "]52;c;x14");
});

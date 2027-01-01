import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { DEFAULTS, Settings } from "../src/settings.ts";

const file = () => join(mkdtempSync(join(tmpdir(), "pi-stamp-")), "home", "pi-stamp.json");

test("without a file the defaults apply and nothing is written", () => {
	const settings = new Settings(file());
	assert.deepEqual(settings.values, DEFAULTS);
	assert.throws(() => readFileSync(settings.file));
});

test("a change is saved, survives a reload and keeps unknown keys", () => {
	const settings = new Settings(file());
	assert.equal(settings.set("clock", "12h"), true);
	writeFileSync(settings.file, JSON.stringify({ clock: "12h", later: 1 }));
	assert.equal(settings.set("origin", true), true);
	assert.deepEqual(JSON.parse(readFileSync(settings.file, "utf8")), { clock: "12h", later: 1, origin: true });
	assert.deepEqual(new Settings(settings.file).values, { ...DEFAULTS, clock: "12h", origin: true });
});

test("invalid values fall back one by one, and a broken file is never overwritten", () => {
	const settings = new Settings(file());
	settings.set("seconds", true);
	writeFileSync(settings.file, JSON.stringify({ clock: "25h", seconds: true, custom: 3 }));
	settings.reload();
	assert.deepEqual(settings.values, { ...DEFAULTS, seconds: true });
	writeFileSync(settings.file, "{ nope");
	assert.equal(settings.set("clock", "12h"), false);
	assert.equal(settings.values.clock, "12h");
	assert.equal(readFileSync(settings.file, "utf8"), "{ nope");
});

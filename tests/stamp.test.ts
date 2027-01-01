import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, beforeEach, test } from "node:test";
import * as Pi from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { formatTime } from "../src/format.ts";
import { Settings } from "../src/settings.ts";
import { registerStamp } from "../src/stamp.ts";

// Pi's real components, drawn by Pi's own code.
Pi.initTheme("dark");
const tui: any = { requestRender() {}, terminal: { columns: 60, rows: 30 } };
const plain = (line: string) => line.replace(/\x1b\[[0-9;]*m|\x1b\][^\x07]*\x07/g, "");
const T = Date.now() - 3 * 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const make = {
	user: (timestamp?: string) => new Pi.UserMessageComponent("hola", undefined, undefined, undefined, undefined, timestamp),
	assistant: (timestamp = T) => new Pi.AssistantMessageComponent({ role: "assistant", content: [{ type: "text", text: "hola" }], timestamp } as any),
	tool: (id = "t1") => new Pi.ToolExecutionComponent("zzz", id, { a: 1 }, {}, undefined, tui, "/"),
	bash: (command = "ls") => {
		const c = new Pi.BashExecutionComponent(command, tui);
		c.setComplete(0, false);
		return c;
	},
	custom: (customType: string) => new Pi.CustomMessageComponent({ role: "custom", customType, content: "hey", display: true, timestamp: T } as any),
	skill: (timestamp?: string) => new Pi.SkillInvocationMessageComponent({ name: "n", location: "l", content: "c", userMessage: undefined }, undefined, undefined, undefined, undefined, timestamp),
	branch: () => new Pi.BranchSummaryMessageComponent({ role: "branchSummary", summary: "s", fromId: "x", timestamp: T } as any),
	compaction: () => new Pi.CompactionSummaryMessageComponent({ role: "compactionSummary", summary: "s", tokensBefore: 5, timestamp: T } as any),
};

let settings: Settings;
let handlers: Record<string, (event: any, ctx: any) => any>;
let entries: any[];
const ctx = () => ({ mode: "tui", ui: { theme: { fg: (_c: string, t: string) => `\x1b[90m${t}\x1b[39m` } }, sessionManager: { getEntries: () => entries, buildContextEntries: () => entries } });
function start() {
	handlers = {};
	registerStamp({ on: (n: string, h: any) => { handlers[n] = h; }, registerCommand() {} } as any, {
		user: Pi.UserMessageComponent, assistant: Pi.AssistantMessageComponent, tool: Pi.ToolExecutionComponent, bash: Pi.BashExecutionComponent,
		custom: Pi.CustomMessageComponent, compaction: Pi.CompactionSummaryMessageComponent, skill: Pi.SkillInvocationMessageComponent, branch: Pi.BranchSummaryMessageComponent,
	}, settings);
	handlers.session_start({}, ctx());
}
beforeEach(() => {
	entries = [];
	settings = new Settings(join(mkdtempSync(join(tmpdir(), "pi-stamp-")), "pi-stamp.json"));
	settings.set("custom", "%Y-%m-%d %H:%M:%S");
	start();
});
after(() => handlers.session_shutdown({}, ctx()));

const time = (ms: number) => formatTime(ms, settings.values);
/** The stamp of a component: the first text of its two first lines. */
const stampOf = (c: { render(w: number): readonly string[] }) => c.render(60).slice(0, 2).map((l) => plain(l).trim()).find(Boolean);

test("the stamp ends one column before the right edge and changes nothing else", () => {
	for (const component of [make.user(iso(T)), make.assistant(), make.custom("x"), make.compaction(), make.skill(iso(T)), make.branch()]) {
		settings.set("enabled", false);
		const before = component.render(60);
		settings.set("enabled", true);
		const after = component.render(60);
		assert.equal(after.length, before.length);
		const changed = after.flatMap((line, i) => (line === before[i] ? [] : [i]));
		assert.equal(changed.length, 1);
		const line = after[changed[0]];
		assert.equal(visibleWidth(line), 60);
		assert.ok(plain(line).endsWith(` ${time(T)} `), plain(line));
		assert.equal(line.match(/\x1b\[48;[\d;]+m/)?.[0], before[changed[0]].match(/\x1b\[48;[\d;]+m/)?.[0]);
		assert.equal(line.startsWith("\x1b]133;A\x07"), before[changed[0]].startsWith("\x1b]133;A\x07"));
	}
});

test("an unchanged component returns the same lines; a new format redraws them", () => {
	const component = make.user(iso(T));
	const first = component.render(60);
	assert.equal(component.render(60), first);
	settings.set("custom", "%H");
	assert.notEqual(component.render(60), first);
});

test("the origin is shown when asked for, and gives way to the time in a narrow box", () => {
	settings.set("origin", true);
	const origins = [make.user(iso(T)), make.assistant(), make.tool(), make.bash(), make.custom("gentle-agents.result"), make.custom("gentle-agents.orchestrator-message"), make.custom("other"), make.compaction(), make.skill(iso(T)), make.branch()].map((c) => stampOf(c)?.split(" · ")[0]);
	assert.deepEqual(origins, ["user", "agent", "tool", "bash", "subagent", "session", "extension", "summary", "skill", "summary"]);
	settings.set("custom", "%H:%M");
	assert.equal(plain(make.user(iso(T)).render(10)[0]).trim(), time(T));
	assert.equal(plain(make.user(iso(T)).render(5)[0]).trim(), "");
});

test("a live message keeps the time it was first drawn at", (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: T });
	const component = make.user();
	stampOf(component);
	t.mock.timers.tick(60_000);
	assert.equal(stampOf(component), time(T));
});

test("a tool call takes the time of the agent message that asked for it", (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: T + 60_000 });
	const message = (id: string) => ({ role: "assistant", content: [{ type: "toolCall", id }] });
	entries = [{ type: "message", id: "e", timestamp: iso(T), message: message("t1") }];
	start();
	assert.equal(stampOf(make.tool("t1")), time(T));
	const live = make.tool("t2");
	stampOf(live);
	t.mock.timers.tick(5_000);
	handlers.message_end({ message: message("t2") }, ctx());
	t.mock.timers.tick(5_000);
	assert.equal(stampOf(live), time(T + 65_000));
});

test("repeated bash commands each get their own time, live or restored", () => {
	entries = [T, T + 60_000].map((timestamp, i) => ({ type: "message", id: `b${i}`, message: { role: "bashExecution", command: "ls", timestamp } }));
	start();
	assert.deepEqual([stampOf(make.bash()), stampOf(make.bash())], [time(T), time(T + 60_000)]);
	const ran = Date.now();
	handlers.user_bash({ command: "ls" }, ctx());
	const live = stampOf(make.bash());
	assert.ok(live === time(ran) || live === time(Date.now()), live);
	// Pi saves the run once it ends, and may then draw the chat again without an event.
	entries.push({ type: "message", id: "live", message: { role: "bashExecution", command: "ls", timestamp: ran } });
	for (const _ of [1, 2]) assert.deepEqual([make.bash(), make.bash(), make.bash()].map(stampOf), [time(T), time(T + 60_000), time(ran)]);
});

test("a bash command shows when it started, then when it ended, and keeps that after a redraw", (t) => {
	t.mock.timers.enable({ apis: ["Date"], now: T });
	handlers.user_bash({ command: "sleep 90" }, ctx());
	const live = new Pi.BashExecutionComponent("sleep 90", tui);
	const started = stampOf(live);
	t.mock.timers.tick(90_000);
	const running = stampOf(live);
	live.setComplete(0, false);
	assert.deepEqual([started, running, stampOf(live)], [time(T), time(T), time(T + 90_000)]);
	// Pi saves a run with the time it ended.
	entries.push({ type: "message", id: "slow", message: { role: "bashExecution", command: "sleep 90", timestamp: T + 90_000 } });
	t.mock.timers.tick(60_000);
	assert.deepEqual([stampOf(live), stampOf(make.bash("sleep 90"))], [time(T + 90_000), time(T + 90_000)]);
});

test("a reload never stamps twice, and closing the session leaves Pi's own drawing", () => {
	start();
	const component = make.user(iso(T));
	assert.equal(stampOf(component), time(T));
	handlers.session_shutdown({}, ctx());
	assert.equal(plain(component.render(60)[0]).trim(), "");
});

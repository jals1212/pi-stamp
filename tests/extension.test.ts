import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import * as Pi from "@earendil-works/pi-coding-agent";
import extension from "../extensions/stamp.ts";

test("the extension stamps every kind of box Pi exports", () => {
	process.env.PI_CODING_AGENT_DIR = mkdtempSync(join(tmpdir(), "pi-stamp-"));
	Pi.initTheme("dark");
	const handlers: Record<string, (event: any, ctx: any) => any> = {};
	extension({ on: (n: string, h: any) => { handlers[n] = h; }, registerCommand() {} } as any);
	handlers.session_start({}, { mode: "tui", ui: { theme: { fg: (_c: string, t: string) => t } }, sessionManager: { buildContextEntries: () => [] } });
	const tui: any = { requestRender() {} };
	const timestamp = Date.now();
	const bash = new Pi.BashExecutionComponent("ls", tui);
	bash.setComplete(0, false);
	const boxes = {
		user: new Pi.UserMessageComponent("hola"),
		assistant: new Pi.AssistantMessageComponent({ role: "assistant", content: [{ type: "text", text: "hola" }], timestamp } as any),
		tool: new Pi.ToolExecutionComponent("zzz", "t1", {}, {}, undefined, tui, "/"),
		bash,
		custom: new Pi.CustomMessageComponent({ role: "custom", customType: "x", content: "hey", display: true, timestamp } as any),
		skill: new Pi.SkillInvocationMessageComponent({ name: "n", location: "l", content: "c", userMessage: undefined }),
		compaction: new Pi.CompactionSummaryMessageComponent({ role: "compactionSummary", summary: "s", tokensBefore: 5, timestamp } as any),
		branch: new Pi.BranchSummaryMessageComponent({ role: "branchSummary", summary: "s", fromId: "x", timestamp } as any),
	};
	for (const [kind, box] of Object.entries(boxes)) assert.match(box.render(60).slice(0, 2).join("\n"), /\d\d:\d\d/, kind);
	handlers.session_shutdown({}, {});
});

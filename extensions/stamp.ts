import { join } from "node:path";
import * as Pi from "@earendil-works/pi-coding-agent";
import { Settings } from "../src/settings.ts";
import { registerStamp } from "../src/stamp.ts";

export default function (pi: Pi.ExtensionAPI) {
	registerStamp(pi, {
		user: Pi.UserMessageComponent,
		assistant: Pi.AssistantMessageComponent,
		tool: Pi.ToolExecutionComponent,
		bash: Pi.BashExecutionComponent,
		custom: Pi.CustomMessageComponent,
		skill: Pi.SkillInvocationMessageComponent,
		compaction: Pi.CompactionSummaryMessageComponent,
		branch: Pi.BranchSummaryMessageComponent,
	}, new Settings(join(Pi.getAgentDir(), "pi-stamp.json")));
}

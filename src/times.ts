// When was the message of a chat component sent? Pi gives a component its time only when it is rebuilt from the saved
// session; for the rest this asks the message, the session entries, or the moment the component was first drawn.

export type Kind = "user" | "assistant" | "tool" | "bash" | "custom" | "skill" | "compaction" | "branch";

const parse = (value: unknown): number | undefined => {
	const ms = typeof value === "number" ? value : typeof value === "string" ? Date.parse(value) : Number.NaN;
	return Number.isFinite(ms) ? ms : undefined;
};

export class Times {
	#known = new WeakMap<object, number>();
	#firstDrawn = new WeakMap<object, number>();
	/** Tool call id → when the agent finished asking for it. */
	#toolCalls = new Map<string, number>();
	/** `!command` runs of this session that have not been drawn yet. */
	#liveBash: { command: string; time: number }[] = [];
	/** Bash command → how many of its runs are drawn, so that a repeated command gets each of its times. */
	#drawnBash = new Map<string, number>();
	#entries: () => readonly any[] = () => [];

	/** A session was opened, or its chat rebuilt (compaction, tree navigation). `entries` are the ones Pi draws, in its order. */
	session(entries: () => readonly any[]): void {
		this.#entries = entries;
		this.#drawnBash.clear();
		this.#toolCalls.clear();
		for (const entry of entries()) {
			if (entry.type === "message") this.assistantDone(entry.message, parse(entry.timestamp));
		}
	}

	assistantDone(message: any, time: number | undefined): void {
		if (message?.role !== "assistant" || time === undefined || !Array.isArray(message.content)) return;
		for (const part of message.content) if (part.type === "toolCall") this.#toolCalls.set(part.id, time);
	}

	bashStarted(command: string, time: number): void {
		this.#liveBash.push({ command, time });
	}

	of(component: any, kind: Kind, now: number): number {
		const known = this.#known.get(component);
		if (known !== undefined) return known;
		const time = this.#resolve(component, kind);
		if (time !== undefined) {
			this.#known.set(component, time);
			return time;
		}
		// Not saved yet: it is being drawn for the first time as it happens.
		const first = this.#firstDrawn.get(component) ?? now;
		this.#firstDrawn.set(component, first);
		return first;
	}

	#resolve(component: any, kind: Kind): number | undefined {
		if (kind === "assistant") return parse(component.lastMessage?.timestamp) ?? parse(component.timestamp);
		if (kind === "tool") return this.#toolCalls.get(component.toolCallId);
		if (kind === "bash") return this.#bash(component.command);
		return parse(component.timestamp) ?? parse(component.message?.timestamp);
	}

	#bash(command: string): number | undefined {
		const drawn = this.#drawnBash.get(command) ?? 0;
		const live = this.#liveBash.findIndex((run) => run.command === command);
		if (live >= 0) {
			this.#drawnBash.set(command, drawn + 1);
			return this.#liveBash.splice(live, 1)[0].time;
		}
		const saved = this.#entries().filter((e) => e.type === "message" && e.message?.role === "bashExecution" && e.message.command === command);
		// Every run is drawn already, so Pi is drawing the chat again from the top (some settings do that without an event).
		const index = drawn < saved.length ? drawn : 0;
		this.#drawnBash.set(command, index + 1);
		return parse(saved[index]?.message.timestamp) ?? parse(saved[index]?.timestamp);
	}
}

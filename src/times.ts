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
	/** Saved bash entries already given to a component, so that a repeated command gets each of its times. */
	#claimed = new Set<unknown>();
	#entries: () => readonly any[] = () => [];

	/** A session was opened, or its chat rebuilt (compaction, tree navigation). */
	session(entries: () => readonly any[]): void {
		this.#entries = entries;
		this.#claimed.clear();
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
		const live = this.#liveBash.findIndex((run) => run.command === command);
		if (live >= 0) return this.#liveBash.splice(live, 1)[0].time;
		const saved = this.#entries().filter((e) => e.type === "message" && e.message?.role === "bashExecution" && e.message.command === command);
		let entry = saved.find((e) => !this.#claimed.has(e.id));
		if (!entry && saved.length) {
			// Every run was given out, so Pi is drawing the chat again (some settings do that without an event).
			for (const e of saved) this.#claimed.delete(e.id);
			entry = saved[0];
		}
		if (!entry) return undefined;
		this.#claimed.add(entry.id);
		return parse(entry.message.timestamp) ?? parse(entry.timestamp);
	}
}

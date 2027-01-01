// Pi has no hook to decorate its own message boxes, so this wraps the `render()` of their exported components.
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { formatTime } from "./format.ts";
import { openMenu } from "./menu.ts";
import { originOf, paint } from "./paint.ts";
import type { Settings } from "./settings.ts";
import { Times, type Kind } from "./times.ts";

type Stamper = (component: object, kind: Kind, lines: readonly string[], width: number) => readonly string[];
type Component = { prototype: { render(width: number): readonly string[] } };
export type Components = Partial<Record<Kind, Component>>;

/** Shared by every load of this module: a /reload replaces `stamp` and never wraps a component twice. */
interface Shared { stamp?: Stamper; wrapped: WeakSet<object> }
const shared: Shared = ((globalThis as any)[Symbol.for("pi-stamp")] ??= { wrapped: new WeakSet() });

function wrap(components: Components): void {
	for (const [kind, component] of Object.entries(components) as [Kind, Component | undefined][]) {
		const prototype = component?.prototype;
		if (typeof prototype?.render !== "function" || shared.wrapped.has(prototype)) continue;
		const render = prototype.render;
		prototype.render = function (this: object, width: number) {
			const lines = render.call(this, width);
			try {
				return shared.stamp?.(this, kind, lines, width) ?? lines;
			} catch {
				return lines; // A stamp never breaks the chat.
			}
		};
		shared.wrapped.add(prototype);
	}
}

export function registerStamp(pi: ExtensionAPI, components: Components, settings: Settings): void {
	const times = new Times();
	let context: ExtensionContext | undefined;
	const color = (text: string): string => {
		try {
			return context!.ui.theme.fg("dim", text);
		} catch {
			return `\x1b[2m${text}\x1b[22m`;
		}
	};
	// Pi reuses what a component drew while its lines are the same array, so an unchanged stamp returns the same array too.
	const drawn = new WeakMap<object, { lines: readonly string[]; width: number; text: string; out: readonly string[] }>();
	const stamp: Stamper = (component, kind, lines, width) => {
		if (lines.length === 0) return lines;
		const now = Date.now();
		// Asked for even while stamps are off: the first drawing is the only time some messages have.
		const ms = times.of(component, kind, now);
		const values = settings.values;
		if (!values.enabled) return lines;
		const time = formatTime(ms, values, now);
		const full = values.origin ? `${originOf(component, kind)} · ${time}` : time;
		const text = color(full);
		const last = drawn.get(component);
		if (last && last.lines === lines && last.width === width && last.text === text) return last.out;
		const out = paint(lines, width, [full, time], color);
		drawn.set(component, { lines, width, text, out });
		return out;
	};

	const read = (ctx: ExtensionContext) => {
		context = ctx;
		times.session(() => ctx.sessionManager.buildContextEntries());
	};
	pi.on("session_start", (_event, ctx) => {
		if (ctx.mode !== "tui") return;
		settings.reload();
		read(ctx);
		wrap(components);
		shared.stamp = stamp;
	});
	pi.on("session_compact", (_event, ctx) => read(ctx));
	pi.on("session_tree", (_event, ctx) => read(ctx));
	pi.on("message_end", (event) => times.assistantDone(event.message, Date.now()));
	pi.on("user_bash", (event) => { times.bashStarted(event.command, Date.now()); });
	pi.on("session_shutdown", () => {
		context = undefined;
		if (shared.stamp === stamp) shared.stamp = undefined;
	});
	pi.registerCommand("stamp", {
		description: "Message times: settings (time format, origin)",
		handler: (_args, ctx) => openMenu(ctx as any, settings),
	});
}

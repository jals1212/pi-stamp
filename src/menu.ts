// `/stamp`: a settings menu in Pi's own /settings style (pi-tui `SettingsList`: Enter and Space change a value and save it
// at once, typing searches, Esc closes). The pi-tui pieces are loaded lazily and injected, so this is testable without a terminal.
import { CLOCKS, formatTime, OLDER } from "./format.ts";
import type { Settings, StampSettings } from "./settings.ts";

export interface MenuItem {
	id: string;
	label: string;
	description?: string;
	currentValue: string;
	values?: string[];
	submenu?: () => { render(width: number): string[]; invalidate(): void; handleInput(data: string): void };
}

export interface TuiLib {
	SettingsList: new (items: MenuItem[], maxVisible: number, theme: any, onChange: (id: string, value: string) => void, onCancel: () => void, options?: { enableSearch?: boolean }) => {
		capturesViewportInput?: boolean;
		render(width: number): readonly string[];
		invalidate(): void;
		handleInput?(data: string): void;
		handleMouse?(event: any): unknown;
		selectItem?(id: string): void;
	};
	getSettingsListTheme(): unknown;
}

export async function loadTuiLib(): Promise<TuiLib> {
	const [tui, pi] = await Promise.all([import("@earendil-works/pi-tui"), import("@earendil-works/pi-coding-agent")]);
	return { SettingsList: tui.SettingsList as any, getSettingsListTheme: pi.getSettingsListTheme as any };
}

export interface MenuCtx {
	ui: {
		custom?(factory: (tui: any, theme: any, keybindings: any, done: (result: undefined) => void) => any): Promise<unknown>;
		input?(title: string, placeholder?: string): Promise<string | undefined>;
		notify?(message: string, type?: "info" | "warning" | "error"): void;
	};
	hasUI?: boolean;
	mode?: string;
}

const onOff = (on: boolean) => (on ? "on" : "off");
const CUSTOM_HELP = "%H %I %l hour · %M min · %S sec · %p AM/PM · %a %d %b %m %Y date";

export function menuItems(values: Readonly<StampSettings>, now: number, editCustom: () => void): MenuItem[] {
	const example = (change: Partial<StampSettings>, ms = now) => formatTime(ms, { ...values, custom: "", ...change }, now);
	const yesterday = now - 86_400_000;
	const ignored = values.custom ? " Not used while a custom format is set." : "";
	return [
		{ id: "enabled", label: "Message time", description: "Show the time in the top-right corner of each message.", currentValue: onOff(values.enabled), values: ["on", "off"] },
		{ id: "origin", label: "Message origin", description: "Show who each message is from before its time: user, agent, tool, bash, extension…", currentValue: onOff(values.origin), values: ["on", "off"] },
		{ id: "clock", label: "Clock", description: `24-hour "${example({ clock: "24h" })}" or 12-hour "${example({ clock: "12h" })}".${ignored}`, currentValue: values.clock, values: [...CLOCKS] },
		{ id: "seconds", label: "Seconds", description: `Show seconds: "${example({ seconds: true })}".${ignored}`, currentValue: onOff(values.seconds), values: ["on", "off"] },
		{ id: "older", label: "Other days", description: `What a message from another day adds: weekday "${example({ older: "weekday" }, yesterday)}" (the date after six days), date "${example({ older: "date" }, yesterday)}", or none.${ignored}`, currentValue: values.older, values: [...OLDER] },
		{ id: "custom", label: "Custom format", description: `Your own format, used instead of the three settings above (${CUSTOM_HELP}). Enter to edit.`, currentValue: values.custom || "none", submenu: () => (editCustom(), { render: () => [], invalidate() {}, handleInput() {} }) },
	];
}

/** Applies a value chosen in the menu; undefined for an unknown id or value, otherwise whether it was saved. */
export function applyChange(settings: Settings, id: string, value: string): boolean | undefined {
	if (id === "clock" && (CLOCKS as readonly string[]).includes(value)) return settings.set("clock", value as StampSettings["clock"]);
	if (id === "older" && (OLDER as readonly string[]).includes(value)) return settings.set("older", value as StampSettings["older"]);
	if ((id === "enabled" || id === "origin" || id === "seconds") && (value === "on" || value === "off")) return settings.set(id, value === "on");
	return undefined;
}

export function settingsText(settings: Settings): string {
	const v = settings.values;
	return [`time ${onOff(v.enabled)}`, `origin ${onOff(v.origin)}`, `clock ${v.clock}`, `seconds ${onOff(v.seconds)}`, `other days ${v.older}`, `custom format ${v.custom || "none"}`].join(" · ") + `\n${settings.file}`;
}

export async function openMenu(ctx: MenuCtx, settings: Settings, loadLib: () => Promise<TuiLib> = loadTuiLib): Promise<void> {
	const { ui } = ctx;
	const report = (saved: boolean | undefined) => {
		if (saved === false) ui.notify?.(`Could not save to ${settings.file}; the change applies until Pi reloads or changes session.`, "warning");
	};
	if (typeof ui.custom !== "function" || ctx.hasUI === false || (ctx.mode !== undefined && ctx.mode !== "tui")) {
		ui.notify?.(settingsText(settings), "info");
		return;
	}
	let lib: TuiLib;
	try {
		lib = await loadLib();
	} catch (error) {
		ui.notify?.(`Settings menu unavailable (${error instanceof Error ? error.message : String(error)}).\n${settingsText(settings)}`, "warning");
		return;
	}
	let select: string | undefined;
	for (;;) {
		let edit = false;
		await ui.custom((tui, theme, _keybindings, done) => {
			const items = menuItems(settings.values, Date.now(), () => {
				edit = true;
				done(undefined);
			});
			const list = new lib.SettingsList(items, Math.min(items.length + 2, 15), lib.getSettingsListTheme(), (id, value) => {
				report(applyChange(settings, id, value));
				// The descriptions carry examples of the current settings.
				const fresh = menuItems(settings.values, Date.now(), () => {});
				items.forEach((item, i) => { item.description = fresh[i].description; });
				tui?.requestRender?.();
			}, () => done(undefined), { enableSearch: true });
			if (select) list.selectItem?.(select);
			const title = "Stamp settings";
			return {
				get capturesViewportInput() { return list.capturesViewportInput; },
				render: (width: number) => [theme?.fg ? theme.fg("accent", theme.bold ? theme.bold(title) : title) : title, "", ...list.render(width)],
				invalidate: () => list.invalidate(),
				handleInput: (data: string) => { list.handleInput?.(data); tui?.requestRender?.(); },
				handleMouse: (event: unknown) => list.handleMouse?.(event),
			};
		});
		if (!edit) return;
		// A dialog cannot open inside the menu component: the menu closes, the dialog opens, and the menu comes back.
		const text = await ui.input?.(`Custom time format (${CUSTOM_HELP}; empty: none)`, settings.values.custom || "%H:%M");
		if (text !== undefined) report(settings.set("custom", text));
		select = "custom";
	}
}

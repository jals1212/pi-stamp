import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openMenu, type MenuItem } from "../src/menu.ts";
import { Settings } from "../src/settings.ts";

const fresh = () => new Settings(join(mkdtempSync(join(tmpdir(), "pi-stamp-")), "pi-stamp.json"));

/** Opens the menu; each script step acts on the list that is showing, and the last one leaves it closed. */
async function run(settings: Settings, steps: ((list: any, done: () => void) => void)[], input?: string) {
	const notices: string[] = [];
	let options: unknown;
	class SettingsList {
		items: MenuItem[]; change: any;
		constructor(items: MenuItem[], _max: number, _theme: unknown, change: any, _cancel: any, opts: unknown) { this.items = items; this.change = change; options = opts; }
		render() { return this.items.map((i) => `${i.label}: ${i.currentValue}`); }
		invalidate() {}
	}
	const screens: string[][] = [];
	await openMenu({
		mode: "tui", hasUI: true,
		ui: {
			custom: (factory) => new Promise((resolve) => {
				let list: any;
				const view = factory({ requestRender() {} }, undefined, undefined, () => resolve(undefined));
				screens.push(view.render(80));
				list = lastList;
				steps.shift()!(list, () => resolve(undefined));
			}),
			input: async () => input,
			notify: (m) => { notices.push(m); },
		},
	}, settings, async () => ({ SettingsList: class extends SettingsList { constructor(...a: any[]) { super(...(a as [any, any, any, any, any, any])); lastList = this; } } as any, getSettingsListTheme: () => ({}) }));
	return { notices, options, screens };
}
let lastList: any;

test("the menu lists every setting, searches by typing, and saves each change at once", async () => {
	const settings = fresh();
	const { screens, options } = await run(settings, [(list, done) => {
		list.change("clock", "12h");
		list.change("origin", "on");
		list.change("clock", "bogus");
		done();
	}]);
	assert.deepEqual(options, { enableSearch: true });
	assert.deepEqual(screens[0], ["Stamp settings", "", "Message time: on", "Message origin: off", "Clock: 24h", "Seconds: off", "Other days: weekday", "Custom format: none"]);
	const saved = new Settings(settings.file).values;
	assert.equal(saved.clock, "12h");
	assert.equal(saved.origin, true);
});

test("the custom format opens a dialog and comes back to the menu; cancel keeps it", async () => {
	const settings = fresh();
	const edit = (list: any) => list.items.at(-1).submenu();
	const { screens } = await run(settings, [edit, (_l, done) => done()], " %H.%M ");
	assert.equal(screens[1].at(-1), "Custom format: %H.%M");
	await run(settings, [edit, (_l, done) => done()], undefined);
	assert.equal(new Settings(settings.file).values.custom, "%H.%M");
	await run(settings, [edit, (_l, done) => done()], "");
	assert.equal(new Settings(settings.file).values.custom, "");
});

test("a change that cannot be saved is reported as temporary", async () => {
	const settings = fresh();
	writeFileSync(settings.file, "{ nope");
	const { notices } = await run(settings, [(list, done) => { list.change("clock", "12h"); done(); }]);
	assert.deepEqual(notices, [`Could not save to ${settings.file}; the change applies until Pi reloads or changes session.`]);
	assert.equal(settings.values.clock, "12h");
});

test("outside the TUI the settings are shown as text", async () => {
	const settings = fresh();
	const notices: string[] = [];
	await openMenu({ mode: "rpc", ui: { custom: async () => assert.fail(), notify: (m) => { notices.push(m); } } }, settings);
	assert.deepEqual(notices, [`time on · origin off · clock 24h · seconds off · other days weekday · custom format none\n${settings.file}`]);
});

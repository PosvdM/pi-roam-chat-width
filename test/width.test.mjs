import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test, { after, before } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
} from "@earendil-works/pi-roam/v1/testing";
import pkg from "../package.json" with { type: "json" };

// 在独立目录加载发布包内的文件，避免把 node_modules 里的 Pi Roam 内置插件当成嵌套插件。
let plugin;
before(async () => {
	plugin = await mkdtemp(join(tmpdir(), "pi-roam-chat-width-"));
	for (const file of ["package.json", "README.md", "LICENSE", ...pkg.files]) {
		await copyFile(resolve(import.meta.dirname, "..", file), join(plugin, file));
	}
});
after(async () => {
	if (plugin) await rm(plugin, { recursive: true, force: true, maxRetries: 3 });
});

const wide = { width: 3440, height: 1440, phone: false };
const slider = "[data-chat-width] input[type=range]";
const field = "[data-chat-width] input[type=number]";
const preset = (value) => `[data-width-preset="${value}"]`;
const plus = "[data-add-preset]";
const editor = "[data-chat-width] form input";
const edit = "[data-edit-presets]";
const done = "[data-presets-done]";
const remove = (value) => `[data-remove-preset="${value}"]`;

async function expectEditing(b, values) {
	const buttons = await b.evaluate(
		`Array.from(document.querySelectorAll('[data-remove-preset]'), el => Number(el.dataset.removePreset))`,
	);
	assert.deepEqual(buttons, values);
	assert.ok(
		await b.evaluate(`document.querySelector('${field}').disabled && document.querySelector('${slider}').disabled`),
	);
	assert.ok(
		await b.evaluate(
			`!!document.querySelector('${done}') && !document.querySelector('[data-width-preset], ${plus}, ${edit}')`,
		),
	);
}

async function expectPresets(b, values) {
	const buttons = await b.evaluate(
		`Array.from(document.querySelectorAll('[data-width-preset]'), el => el.dataset.widthPreset)`,
	);
	assert.deepEqual(buttons, ["original", ...values.map(String)]);
	assert.ok(
		await b.evaluate(
			`!!document.querySelector('${plus} + ${edit}') && !document.querySelector('[data-remove-preset]')`,
		),
	);
	assert.ok(
		await b.evaluate(`!document.querySelector('${field}').disabled && !document.querySelector('${slider}').disabled`),
	);
}

async function sessionPage() {
	const page = await openPage(
		{
			plugins: [plugin, TEST_MODEL_PROVIDER],
			leaveOut: process.platform === "win32" ? ["ssh"] : [],
			as: owner,
			viewport: wide,
		},
		context,
	);
	return page;
}

async function chat(page) {
	const { server, as } = page;
	const { pi } = await thingsStore(server.host, context);
	const provider = await testModelProvider(
		server,
		{ workspace: pi, by: as, script: ["```ts\nconst wide = true;\n```"] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" };
	const { workspace } = await server.host.root(
		async (ctx) =>
			makeWorkspace(
				await ctx.get(Things, {}),
				SessionWorkspace,
				{ name: "Width", workspace: pi, input: { model }, by: { kind: "person", person: as.person } },
				ctx,
			),
		context,
	);
	await page.open(`/w/${pi}/${workspace}`);
	await page.browser.type("[data-message]", "Width");
	await page.browser.enter();
	await page.browser.wait('document.querySelector("[data-transcript-scroller] pre")');
}

async function checkWidth(b, pct) {
	await b.wait(
		`document.querySelector('[data-transcript-scroller] > [data-selectable]')?.clientWidth && document.querySelector('[data-main-foot] [data-composer]')`,
	);
	const sizes = await b.evaluate(`(() => {
		const s = document.querySelector('[data-transcript-scroller]');
		const row = s.querySelector(':scope > [data-selectable]');
		const dock = document.querySelector('[data-main-foot]');
		const pad = parseFloat(getComputedStyle(row).paddingInlineStart) * 2;
		return { pane: s.parentElement.clientWidth, max: s.clientWidth - pad, pad, body: row.clientWidth - pad,
			foot: dock.clientWidth, overflow: s.scrollWidth - s.clientWidth };
	})()`);
	const target = Math.max(768, (sizes.pane * pct) / 100);
	assert.ok(Math.abs(sizes.body - Math.min(target, sizes.max)) <= 1, JSON.stringify(sizes));
	assert.ok(Math.abs(sizes.foot - Math.min(target, sizes.pane - sizes.pad)) <= 1, JSON.stringify(sizes));
	assert.equal(sizes.overflow, 0);
	return sizes.pane;
}

test("聊天区域宽度：实时调整、保存、恢复原始、分屏和窄屏保护", async () => {
	const page = await sessionPage();
	const b = page.browser;
	try {
		await chat(page);
		const full = await checkWidth(b, 55);
		await b.click("[data-account]");
		await b.click('[data-me-section="preferences"]');
		await b.settled(slider);
		const { x, y, width, height } = await b.box(slider);
		await b.drag(slider, x + width * 0.8, y + height / 2, async () => {
			const value = await b.evaluate(`document.querySelector('${field}').valueAsNumber`);
			assert.ok(value > 80 && value < 90);
			await checkWidth(b, value);
		});
		await b.type(field, "67");
		await b.enter();
		await checkWidth(b, 67);
		await b.reload();
		await b.settled(slider);
		await checkWidth(b, 67);
		for (const value of [55, 100, "original"]) {
			await b.click(preset(value));
			await checkWidth(b, value === "original" ? 0 : value);
		}
		await b.reload();
		await b.settled(slider);
		await checkWidth(b, 0);
		await b.click(preset(75));
		await b.click("[data-me-close]");
		await b.click("[data-coding-add]");
		await b.click('[data-coding-add-item="pi.files.pane"]');
		await b.wait('document.querySelector("[data-pane-divider]")');
		assert.ok((await checkWidth(b, 75)) < full);
		await b.click('[data-pane-close="side:pi.files.pane"]');
		await b.size({ ...wide, width: 1280 });
		await checkWidth(b, 75);
		await b.size(PHONE);
		await b.wait('document.querySelector("[data-transcript-scroller]")?.clientWidth <= 390');
		await checkWidth(b, 75);
		await b.leave();
		assert.deepEqual(b.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(context);
	}
});

test("宽度预设：默认值、校验、排序、删除与空列表持久化", async () => {
	const page = await sessionPage();
	const b = page.browser;
	try {
		await chat(page);
		await b.click("[data-account]");
		await b.click('[data-me-section="preferences"]');
		await b.settled(plus);
		await expectPresets(b, [55, 75, 100]);
		const { width, height } = await b.box(plus);
		assert.equal(width, height);
		assert.ok(await b.evaluate(`document.querySelector('${preset(55)}').ariaPressed === 'true'`));
		const target = await b.box(preset(55));
		await b.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: target.x + target.width - 2, y: target.y + 2 });
		await b.evaluate(`document.querySelector('${preset(55)}').focus()`);
		await expectPresets(b, [55, 75, 100]);
		await b.click(edit);
		await expectEditing(b, [55, 75, 100]);
		await b.escape();
		await expectPresets(b, [55, 75, 100]);
		await b.click(edit);
		await b.click("[data-me-close]");
		await b.click("[data-account]");
		await b.click('[data-me-section="preferences"]');
		await b.settled(plus);
		await expectPresets(b, [55, 75, 100]);

		await b.click(plus);
		assert.equal(await b.evaluate(`document.querySelector('${editor}').value`), "55");
		await b.enter();
		assert.ok(await b.evaluate(`!!document.querySelector('[data-chat-width] [role=alert]')`));
		for (const text of ["29", "101", "68.5"]) {
			await b.call("Input.insertText", { text });
			await b.enter();
			assert.ok(await b.evaluate(`document.querySelector('${editor}').ariaInvalid === 'true'`));
		}
		await b.escape();
		await expectPresets(b, [55, 75, 100]);

		await b.type(field, "68");
		await b.enter();
		await b.click(plus);
		await b.click('[data-chat-width] form button[type="submit"]');
		await expectPresets(b, [55, 68, 75, 100]);
		await b.click(plus);
		await b.call("Input.insertText", { text: "50" });
		await b.enter();
		await expectPresets(b, [50, 55, 68, 75, 100]);
		await b.click(preset(55));
		await b.click(edit);
		await b.click(remove(55));
		await expectEditing(b, [50, 68, 75, 100]);
		await b.click(done);
		await expectPresets(b, [50, 68, 75, 100]);
		await checkWidth(b, 55);
		await b.reload();
		await b.settled(plus);
		await expectPresets(b, [50, 68, 75, 100]);
		await checkWidth(b, 55);
		await b.click(edit);
		for (const value of [50, 68, 75, 100]) await b.click(remove(value));
		await expectEditing(b, []);
		await b.escape();
		await expectPresets(b, []);
		await b.reload();
		await b.settled(plus);
		await expectPresets(b, []);
		await b.click(plus);
		await b.enter();
		await expectPresets(b, [55]);
		await b.leave();
		assert.deepEqual(b.errors, []);
		assert.deepEqual(page.server.errors, []);
	} finally {
		await page.close(context);
	}
});

import { Button, IconButton } from "@earendil-works/elanor-react";
import { defineFacet, nullable, num, Translations } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CheckIcon,
	CloseIcon,
	EditIcon,
	pageHold,
	slotOf,
	useHost,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { type PreferenceControlProps, preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { chatWidthPlugin as chat } from "./plugin.ts";
import styles from "./web.module.css";

const messages = chat.messages({
	en: {
		appearance: "Appearance",
		width: "Chat width",
		hint: "Based on the chat pane, never narrower than the original. Saved in this browser only.",
		original: "Original",
		percent: "Chat width (%)",
		add: "Add preset",
		edit: "Edit presets",
		done: "Done",
		remove: (width: number) => `Remove ${width}% preset`,
		preset: "Preset width (%)",
		save: "Save preset",
		cancel: "Cancel",
		range: "Enter a whole number from 30 to 100.",
		duplicate: "This preset already exists.",
	},
	"zh-Hans": {
		appearance: "外观",
		width: "聊天区域宽度",
		hint: "按聊天面板的宽度计算，最小宽度与原版相同。设置仅保存在此浏览器。",
		original: "原始宽度",
		percent: "聊天区域宽度（百分比）",
		add: "添加预设",
		edit: "编辑预设",
		done: "完成",
		remove: (width: number) => `删除 ${width}% 预设`,
		preset: "预设宽度（百分比）",
		save: "保存预设",
		cancel: "取消",
		range: "请输入 30 到 100 之间的整数。",
		duplicate: "已有这个宽度的预设。",
	},
});

const MIN = 30;
const MAX = 100;
const DEFAULT = 55;
const preference = chat.preference<number | null>("width", { version: 1, schema: nullable(num()), default: DEFAULT });

function valid(value: unknown): value is number {
	return typeof value === "number" && Number.isInteger(value) && value >= MIN && value <= MAX;
}

// 偏好设置提供入口。宽度跟侧边栏一样保存在浏览器，null 表示沿用 Pi Roam 的布局。
const Width = chat.pageSlot<number | null>("width", {
	initial: DEFAULT,
	stored: { version: 1, parse: (value) => (value === null || valid(value) ? value : undefined) },
});

function WidthHold() {
	const [width] = usePageSlot(Width);
	const enabled = width !== null;
	useLayoutEffect(() => {
		if (!enabled) return;
		const root = document.documentElement;
		root.classList.add(styles.enabled);
		return () => {
			root.classList.remove(styles.enabled);
			root.style.removeProperty("--posvdm-chat-width");
		};
	}, [enabled]);
	useLayoutEffect(() => {
		if (width !== null) document.documentElement.style.setProperty("--posvdm-chat-width", `${width}cqi`);
	}, [width]);
	return null;
}

// 预设与当前宽度分别保存。空数组表示用户删掉了所有百分比预设。
const Presets = chat.pageSlot<readonly number[]>("presets", {
	initial: [DEFAULT, 75, MAX],
	stored: {
		version: 1,
		parse: (list) =>
			Array.isArray(list) && list.every((n, i) => valid(n) && (i === 0 || n > list[i - 1])) ? list : undefined,
	},
});

type Mode = "select" | "add" | "edit";

function WidthPresets({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
	const { t } = useMessages(messages);
	const [width, setWidth] = usePageSlot(Width);
	const [presets, setPresets] = usePageSlot(Presets);
	const [error, setError] = useState<"range" | "duplicate">();
	const errorId = useId();
	const input = useRef<HTMLInputElement>(null);
	const add = useRef<HTMLButtonElement>(null);
	const edit = useRef<HTMLButtonElement>(null);
	const previous = useRef(mode);
	useLayoutEffect(() => {
		const from = previous.current;
		previous.current = mode;
		if (mode === "add") {
			input.current?.focus();
			input.current?.select();
		} else if (mode === "edit" || from === "edit") {
			edit.current?.focus();
		} else if (from === "add") {
			add.current?.focus();
		}
	}, [mode]);

	// 用户在设置页内移开焦点后，第一次 Esc 仍只退出预设编辑，不关闭设置页。
	useLayoutEffect(() => {
		if (mode !== "edit") return;
		const settings = edit.current?.closest("[data-me]");
		function onEscape(event: KeyboardEvent) {
			if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
			if (event.target !== document.body && !(event.target instanceof Node && settings?.contains(event.target)))
				return;
			event.stopPropagation();
			event.preventDefault();
			setMode("select");
		}
		document.addEventListener("keydown", onEscape, true);
		return () => document.removeEventListener("keydown", onEscape, true);
	}, [mode, setMode]);

	function close() {
		setMode("select");
		setError(undefined);
	}

	function save() {
		const value = input.current?.valueAsNumber;
		if (!valid(value) || presets.includes(value)) {
			setError(valid(value) ? "duplicate" : "range");
			input.current?.focus();
			input.current?.select();
			return;
		}
		setPresets([...presets, value].sort((a, b) => a - b));
		close();
	}

	if (mode === "edit") {
		return (
			<div className={styles.presets}>
				<span className={styles.fixed}>{t("original")}</span>
				{presets.map((preset) => (
					<span className={styles.removable} key={preset}>
						{preset}%
						<IconButton
							type="button"
							className={styles.remove}
							data-remove-preset={preset}
							aria-label={t("remove", preset)}
							title={t("remove", preset)}
							onClick={() => {
								setPresets(presets.filter((n) => n !== preset));
								edit.current?.focus({ preventScroll: true });
							}}
						>
							<CloseIcon />
						</IconButton>
					</span>
				))}
				<Button ref={edit} type="button" density="compact" hierarchy="primary" data-presets-done="" onClick={close}>
					{t("done")}
				</Button>
			</div>
		);
	}

	return (
		<>
			<div className={styles.presets}>
				{[null, ...presets].map((preset) => (
					<Button
						key={preset ?? "original"}
						type="button"
						data-width-preset={preset ?? "original"}
						density="compact"
						hierarchy={width === preset ? "primary" : "secondary"}
						aria-pressed={width === preset}
						onClick={() => setWidth(preset)}
					>
						{preset === null ? t("original") : `${preset}%`}
					</Button>
				))}
				{mode === "add" ? (
					<form
						className={styles.number}
						noValidate
						onSubmit={(e) => {
							e.preventDefault();
							save();
						}}
						onKeyDown={(e) => {
							if (e.nativeEvent.isComposing) return;
							const enter = e.key === "Enter" && e.target === input.current;
							if (!enter && e.key !== "Escape") return;
							e.stopPropagation();
							e.preventDefault();
							if (enter) save();
							else close();
						}}
					>
						<input
							ref={input}
							aria-label={t("preset")}
							aria-invalid={!!error}
							aria-describedby={error ? errorId : undefined}
							type="number"
							inputMode="numeric"
							min={MIN}
							max={MAX}
							step={1}
							defaultValue={width ?? ""}
							onChange={() => setError(undefined)}
						/>
						%
						<IconButton type="submit" hierarchy="primary" aria-label={t("save")} title={t("save")}>
							<CheckIcon />
						</IconButton>
						<IconButton type="button" aria-label={t("cancel")} title={t("cancel")} onClick={close}>
							<CloseIcon />
						</IconButton>
					</form>
				) : (
					<>
						<IconButton
							type="button"
							className={styles.add}
							data-add-preset=""
							ref={add}
							aria-label={t("add")}
							title={t("add")}
							onClick={() => setMode("add")}
						>
							<AddIcon />
						</IconButton>
						<IconButton
							type="button"
							data-edit-presets=""
							ref={edit}
							aria-label={t("edit")}
							title={t("edit")}
							disabled={presets.length === 0}
							onClick={() => setMode("edit")}
						>
							<EditIcon />
						</IconButton>
					</>
				)}
			</div>
			{error && (
				<span className={styles.error} id={errorId} role="alert">
					{t(error)}
				</span>
			)}
		</>
	);
}

function WidthRow({ label, description }: PreferenceControlProps) {
	const { t } = useMessages(messages);
	const [width, setWidth] = usePageSlot(Width);
	const [draft, setDraft] = useState<string>();
	const [mode, setMode] = useState<Mode>("select");
	// 刷新设置页时，等 Pi 确认当前用户再显示预设，避免用初始列表覆盖已保存的选择。
	const slot = slotOf(useHost(), Presets);
	const ready = useSyncExternalStore(slot.subscribe, slot.ready);
	if (!ready) return null;
	return (
		<li className={styles.row} data-chat-width={width ?? "original"}>
			<label className={styles.heading}>
				{label}
				<span className={styles.number}>
					<input
						aria-label={t("percent")}
						disabled={mode === "edit"}
						type="number"
						inputMode="numeric"
						min={MIN}
						max={MAX}
						step={1}
						placeholder="—"
						value={draft ?? width ?? ""}
						onFocus={(e) => e.currentTarget.select()}
						onChange={({ currentTarget: field }) => {
							setDraft(field.value);
							if (valid(field.valueAsNumber)) setWidth(field.valueAsNumber);
						}}
						onBlur={() => setDraft(undefined)}
						onKeyDown={(e) => {
							if (e.key === "Enter") e.currentTarget.blur();
						}}
					/>
					%
				</span>
			</label>
			<div className={styles.track}>
				{MIN}%
				<input
					type="range"
					disabled={mode === "edit"}
					aria-label={label}
					aria-valuetext={width === null ? t("original") : `${width}%`}
					min={MIN}
					max={MAX}
					step={1}
					value={width ?? MIN}
					onChange={(e) => setWidth(e.currentTarget.valueAsNumber)}
					onClick={(e) => {
						if (width === null) setWidth(e.currentTarget.valueAsNumber);
					}}
				/>
				{MAX}%
			</div>
			<WidthPresets mode={mode} setMode={setMode} />
			<span className={styles.hint}>{description}</span>
		</li>
	);
}

export default defineFacet((_, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, WidthHold);
	preferenceView(self, {
		preference,
		group: messages.message("appearance"),
		title: messages.message("width"),
		description: messages.message("hint"),
		component: WidthRow,
	});
});

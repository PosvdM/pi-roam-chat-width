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
	// 等 Pi 确认当前用户再应用宽度，避免刷新时短暂套用默认值。
	const slot = slotOf(useHost(), Width);
	const ready = useSyncExternalStore(slot.subscribe, slot.ready);
	const [width] = usePageSlot(Width);
	const enabled = ready && width !== null;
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
		if (enabled) document.documentElement.style.setProperty("--posvdm-chat-width", `${width}cqi`);
	}, [enabled, width]);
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
	const [draft, setDraft] = useState<string>();
	const [error, setError] = useState<"range" | "duplicate">();
	const errorId = useId();
	const input = useRef<HTMLInputElement>(null);
	const add = useRef<HTMLButtonElement>(null);
	const edit = useRef<HTMLButtonElement>(null);
	const previous = useRef(mode);
	const trackedWidth = useRef(width);
	useLayoutEffect(() => {
		const from = previous.current;
		previous.current = mode;
		if (mode === "add") {
			input.current?.focus();
			input.current?.select();
		} else if (mode === "edit") {
			edit.current?.focus();
		} else if (from === "edit") {
			(edit.current?.disabled ? add.current : edit.current)?.focus();
		} else if (from === "add") {
			add.current?.focus();
		}
	}, [mode]);

	// 未手改候选值前跟随当前宽度，并清掉已过期的校验提示。
	useLayoutEffect(() => {
		if (trackedWidth.current === width) return;
		trackedWidth.current = width;
		if (mode === "add" && draft === undefined) setError(undefined);
	}, [mode, width, draft]);

	// 添加或编辑预设时，焦点在设置页内移开后，第一次 Esc 仍只退出当前模式，不关闭设置页。
	useLayoutEffect(() => {
		if (mode === "select") return;
		const settings = (mode === "add" ? input.current : edit.current)?.closest("[data-me]");
		function hasPopup() {
			if (!settings) return false;
			if (settings.matches("[data-nested-dialog-open], [data-nested-drawer-open]")) return true;
			if (settings.querySelector('[aria-haspopup][aria-expanded="true"]')) return true;
			return Array.from(document.querySelectorAll('[data-command-scope="overlay"][data-open]')).some(
				(el) => el !== settings && (settings.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
			);
		}
		function onEscape(event: KeyboardEvent) {
			if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
			if (event.target !== document.body && !(event.target instanceof Node && settings?.contains(event.target)))
				return;
			if (hasPopup()) return;
			event.stopPropagation();
			event.preventDefault();
			setMode("select");
			setDraft(undefined);
			setError(undefined);
		}
		document.addEventListener("keydown", onEscape, true);
		return () => document.removeEventListener("keydown", onEscape, true);
	}, [mode, setMode]);

	function close() {
		setMode("select");
		setDraft(undefined);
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
							value={draft ?? width ?? ""}
							onChange={(e) => {
								setDraft(e.currentTarget.value);
								setError(undefined);
							}}
							onInput={(e) => {
								if (e.currentTarget.validity.badInput) {
									setDraft("");
									setError(undefined);
								}
							}}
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
	function clearDraft(field: HTMLInputElement) {
		setDraft(undefined);
		if (field.validity.badInput) field.value = width === null ? "" : String(width);
	}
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
						onBlur={(e) => clearDraft(e.currentTarget)}
						onKeyDown={(e) => {
							if (e.nativeEvent.isComposing) return;
							if (e.key === "Enter") {
								e.currentTarget.blur();
								return;
							}
							if (e.key !== "Escape") return;
							const field = e.currentTarget;
							if (!field.validity.badInput && (draft === undefined || valid(field.valueAsNumber))) return;
							e.stopPropagation();
							e.preventDefault();
							clearDraft(field);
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

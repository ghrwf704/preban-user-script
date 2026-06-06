import { gmDeleteValue, gmGetValue, gmSetValue } from "./gm-compat";

type LogLevel = "info" | "success" | "error" | "warn";

export type ControlPanelInitOptions = {
	prebanTask?: string;
	scriptVersion?: string;
	onProfileFetch?: () => void | Promise<void>;
	onLotteryStart?: () => void | Promise<void>;
};

interface LogEntry {
	message: string;
	level: LogLevel;
	timestamp: Date;
}

const MAX_LOGS = 50;
const PANEL_WRAPPER_ID = "preban-control-panel";
const POSITION_KEY = "userscript-logger-position";
const ENABLED_KEY = "userscript-logger-enabled";
const LOGS_KEY = "userscript-logger-logs";
const LAST_LOG_KEY = "userscript-logger-last-log";

type SerializedLogEntry = Omit<LogEntry, "timestamp"> & { timestamp: string };

function _isPrebanSite(): boolean {
	const host = window.location.hostname;
	return host.includes("p-bandai.jp") || host.includes("sps-system.com");
}

class ControlPanel {
	private container: HTMLDivElement | null = null;
	private logs: LogEntry[] = [];
	enabled = true;
	private terminalEid: string | null = null;
	private eidRow: HTMLDivElement | null = null;
	private toggleButton: HTMLButtonElement | null = null;
	private initPromise: Promise<boolean> | null = null;

	setTerminalEid(eid: string): void {
		this.terminalEid = eid;
	}

	async setEnabled(enabled: boolean): Promise<void> {
		this.enabled = enabled;
		await gmSetValue(ENABLED_KEY, enabled);
		this.updateToggleButton();
		this.warn(
			enabled
				? "自動処理をONにしました"
				: "自動処理をOFFにしました。確認後にONへ戻してください",
		);
	}

	private updateToggleButton(): void {
		if (!this.toggleButton) {
			return;
		}
		this.toggleButton.textContent = this.enabled ? "ON" : "OFF";
		this.toggleButton.style.background = this.enabled
			? "linear-gradient(135deg, #059669 0%, #10b981 100%)"
			: "linear-gradient(135deg, #dc2626 0%, #ef4444 100%)";
		this.toggleButton.style.boxShadow = this.enabled
			? "0 1px 3px rgba(16, 185, 129, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1)"
			: "0 1px 3px rgba(239, 68, 68, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.1)";
	}

	updateTerminalEid(eid: string, scriptVersion?: string): void {
		this.terminalEid = eid;
		if (this.eidRow) {
			const versionLabel = scriptVersion ? `v${scriptVersion}` : "v?";
			this.eidRow.textContent = `プレバン ${versionLabel} | eid: ${eid}`;
		}
	}

	private removeDuplicatePanels(): void {
		const panels = document.querySelectorAll(`#${PANEL_WRAPPER_ID}`);
		for (let i = 1; i < panels.length; i++) {
			panels[i]?.remove();
		}
	}

	private bindExistingPanel(wrapper: HTMLElement): void {
		this.container =
			wrapper.querySelector<HTMLDivElement>("#userscript-logger") ?? null;
		this.toggleButton =
			wrapper.querySelector<HTMLButtonElement>("[data-preban-toggle]") ?? null;
		this.eidRow =
			wrapper.querySelector<HTMLDivElement>("[data-preban-eid-row]") ?? null;
	}

	private deserializeLogs(stored: SerializedLogEntry[]): LogEntry[] {
		return stored.map((log) => ({
			...log,
			timestamp: new Date(log.timestamp),
		}));
	}

	private serializeLogs(): SerializedLogEntry[] {
		return this.logs.map((log) => ({
			...log,
			timestamp: log.timestamp.toISOString(),
		}));
	}

	private async loadStoredLogs(): Promise<void> {
		const stored = await gmGetValue<SerializedLogEntry[]>(LOGS_KEY, []);
		if (stored.length > 0) {
			this.logs = this.deserializeLogs(stored);
			return;
		}
		const lastLog = await gmGetValue<SerializedLogEntry | undefined>(
			LAST_LOG_KEY,
			undefined,
		);
		if (lastLog) {
			this.logs = this.deserializeLogs([lastLog]);
			await gmDeleteValue(LAST_LOG_KEY);
		}
	}

	private persistLogs(): void {
		void gmSetValue(LOGS_KEY, this.serializeLogs());
	}

	async init(options?: ControlPanelInitOptions): Promise<boolean> {
		if (this.initPromise) {
			return this.initPromise;
		}
		this.initPromise = this.initPanel(options);
		return this.initPromise;
	}

	private async initPanel(options?: ControlPanelInitOptions): Promise<boolean> {
		this.removeDuplicatePanels();

		const existing = document.getElementById(PANEL_WRAPPER_ID);
		if (existing) {
			this.bindExistingPanel(existing);
			await this.loadStoredLogs();
			this.enabled = await gmGetValue(ENABLED_KEY, true);
			this.updateToggleButton();
			this.render();
			return false;
		}
		if (this.container) {
			return false;
		}

		// 一部のモバイル向けマネージャでは GM ストレージ API が解決しないことがあり、
		// その場合でもパネル描画をブロックしないようタイムアウトで既定値にフォールバックする
		type StoredState = [
			boolean,
			{ x: number; y: number } | undefined,
			SerializedLogEntry | undefined,
		];
		const storedDefaults: StoredState = [true, undefined, undefined];
		const [enabled, saved, lastLog] = await Promise.race<StoredState>([
			Promise.all([
				gmGetValue(ENABLED_KEY, true),
				gmGetValue<{ x: number; y: number } | undefined>(
					POSITION_KEY,
					undefined,
				),
				gmGetValue<SerializedLogEntry | undefined>(LAST_LOG_KEY, undefined),
			]),
			new Promise<StoredState>((resolve) => {
				setTimeout(() => resolve(storedDefaults), 1500);
			}),
		]);
		this.enabled = enabled;
		await this.loadStoredLogs();
		if (this.logs.length === 0 && lastLog) {
			this.logs = this.deserializeLogs([lastLog]);
			await gmDeleteValue(LAST_LOG_KEY);
		}

		const wrapper = document.createElement("div");
		wrapper.id = PANEL_WRAPPER_ID;
		const savedPosition = saved
			? {
					x: Math.max(0, Math.min(saved.x, window.innerWidth - 280)),
					y: Math.max(0, Math.min(saved.y, window.innerHeight - 80)),
				}
			: undefined;
		const position = savedPosition
			? `left: ${savedPosition.x}px; top: ${savedPosition.y}px;`
			: "bottom: 10px; right: 10px;";
		wrapper.style.cssText = `
			position: fixed;
			${position}
			width: 280px;
			max-width: calc(100vw - 20px);
			z-index: 999999;
			font-family: monospace;
			font-size: 12px;
		`;

		const header = document.createElement("div");
		header.style.cssText = `
			display: flex;
			flex-direction: column;
			background: linear-gradient(135deg, #0f0f1a 0%, #1a1028 50%, #0d1117 100%);
			border-radius: 10px 10px 0 0;
			cursor: grab;
			touch-action: none;
			user-select: none;
			border-bottom: 1px solid rgba(139, 92, 246, 0.15);
			box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.04);
		`;

		const handleBar = document.createElement("div");
		handleBar.style.cssText = `
			display: flex;
			justify-content: center;
			align-items: center;
			padding: 6px 0 6px;
		`;
		const handleGrip = document.createElement("div");
		handleGrip.style.cssText = `
			width: 40px;
			height: 4px;
			border-radius: 2px;
			background: #4b5563;
			box-shadow: 0 0 2px rgba(107, 114, 128, 0.3);
		`;
		handleBar.appendChild(handleGrip);

		const controls = document.createElement("div");
		controls.style.cssText = `
			display: flex;
			justify-content: flex-end;
			align-items: center;
			gap: 6px;
			padding: 0 10px 7px;
		`;
		controls.addEventListener("pointerdown", (e) => {
			e.stopPropagation();
		});

		const toggleButton = document.createElement("button");
		toggleButton.dataset.prebanToggle = "1";
		this.toggleButton = toggleButton;
		toggleButton.style.cssText = `
			color: #fff;
			border: none;
			border-radius: 5px;
			padding: 0 10px;
			height: 24px;
			font-family: monospace;
			font-size: 10px;
			font-weight: 700;
			letter-spacing: 0.5px;
			cursor: pointer;
			flex-shrink: 0;
			min-width: 38px;
			text-align: center;
			transition: all 0.2s ease;
			text-shadow: 0 1px 1px rgba(0, 0, 0, 0.3);
		`;
		this.updateToggleButton();
		toggleButton.addEventListener("click", (e) => {
			e.stopPropagation();
			this.setEnabled(!this.enabled);
		});
		toggleButton.addEventListener("mouseenter", () => {
			toggleButton.style.filter = "brightness(1.15)";
		});
		toggleButton.addEventListener("mouseleave", () => {
			toggleButton.style.filter = "brightness(1)";
		});

		if (options?.prebanTask) {
			const taskLabel = document.createElement("span");
			taskLabel.style.cssText = `
				color: #c4b5fd;
				font-size: 10px;
				font-weight: 600;
				padding: 0 6px;
				height: 24px;
				line-height: 24px;
				flex-shrink: 0;
			`;
			taskLabel.textContent = `task: ${options.prebanTask}`;
			controls.appendChild(taskLabel);
		}
		controls.appendChild(toggleButton);
		header.appendChild(handleBar);
		header.appendChild(controls);

		const metaRow = document.createElement("div");
		metaRow.dataset.prebanEidRow = "1";
		metaRow.style.cssText =
			"padding: 0 10px 6px; font-size: 9px; color: #9ca3af; letter-spacing: 0.3px;";
		const versionLabel = options?.scriptVersion
			? `v${options.scriptVersion}`
			: "v?";
		const eidLabel = this.terminalEid
			? `eid: ${this.terminalEid}`
			: "eid: 未設定";
		metaRow.textContent = `プレバン ${versionLabel} | ${eidLabel}`;
		header.appendChild(metaRow);
		this.eidRow = metaRow;

		let dragging = false;
		let offsetX = 0;
		let offsetY = 0;

		const onPointerDown = (e: PointerEvent) => {
			dragging = true;
			header.style.cursor = "grabbing";
			const rect = wrapper.getBoundingClientRect();
			offsetX = e.clientX - rect.left;
			offsetY = e.clientY - rect.top;
			wrapper.style.left = `${rect.left}px`;
			wrapper.style.top = `${rect.top}px`;
			wrapper.style.right = "auto";
			wrapper.style.bottom = "auto";
			header.setPointerCapture(e.pointerId);
		};

		const onPointerMove = (e: PointerEvent) => {
			if (!dragging) {
				return;
			}
			const x = Math.max(
				0,
				Math.min(e.clientX - offsetX, window.innerWidth - wrapper.offsetWidth),
			);
			const y = Math.max(
				0,
				Math.min(
					e.clientY - offsetY,
					window.innerHeight - wrapper.offsetHeight,
				),
			);
			wrapper.style.left = `${x}px`;
			wrapper.style.top = `${y}px`;
		};

		const onPointerUp = () => {
			dragging = false;
			header.style.cursor = "grab";
			const rect = wrapper.getBoundingClientRect();
			gmSetValue(POSITION_KEY, { x: rect.left, y: rect.top });
		};

		header.addEventListener("pointerdown", onPointerDown);
		header.addEventListener("pointermove", onPointerMove);
		header.addEventListener("pointerup", onPointerUp);

		this.container = document.createElement("div");
		this.container.id = "userscript-logger";
		this.container.style.cssText = `
			max-height: 250px;
			overflow-y: auto;
			background: rgba(0, 0, 0, 0.85);
			padding: 10px;
			box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
		`;

		wrapper.appendChild(header);
		wrapper.appendChild(this.container);

		const buttonBar = document.createElement("div");
		buttonBar.style.cssText = `
			display: flex;
			flex-wrap: wrap;
			gap: 6px;
			background: #1a1a2e;
			border-radius: 0 0 8px 8px;
			overflow: hidden;
			padding: 6px;
		`;

		const baseStyle = `
			flex: 1;
			padding: 8px 4px;
			font-family: monospace;
			font-size: 11px;
			font-weight: 600;
			border-radius: 6px;
			text-transform: uppercase;
			overflow: hidden;
			letter-spacing: 0.5px;
			text-align: center;
		`;

		const defaultBg = "linear-gradient(180deg, #2d2d44 0%, #1e1e32 100%)";
		const defaultShadow =
			"0 1px 2px rgba(0, 0, 0, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.05)";

		const createNavButton = (
			label: string,
			accent: string,
			enabled: boolean,
			onClick: () => void,
		): HTMLButtonElement => {
			const btn = document.createElement("button");
			btn.textContent = label;
			btn.disabled = !enabled;

			btn.style.cssText = enabled
				? `${baseStyle}
					color: #e2e8f0;
					background: ${defaultBg};
					border: 1px solid rgba(255, 255, 255, 0.08);
					cursor: pointer;
					transition: all 0.15s ease;
					box-shadow: ${defaultShadow};
				`
				: `${baseStyle}
					color: #3a3a52;
					background: #15152a;
					border: 1px solid rgba(255, 255, 255, 0.03);
					cursor: not-allowed;
				`;

			if (enabled) {
				btn.addEventListener("pointerdown", (e) => {
					e.stopPropagation();
				});
				btn.addEventListener("mouseenter", () => {
					btn.style.background =
						"linear-gradient(180deg, #383850 0%, #262640 100%)";
					btn.style.boxShadow = `${defaultShadow}, 0 0 12px ${accent}33`;
					btn.style.color = "#fff";
				});
				btn.addEventListener("mouseleave", () => {
					btn.style.background = defaultBg;
					btn.style.boxShadow = defaultShadow;
					btn.style.color = "#e2e8f0";
				});
				btn.addEventListener("click", (e) => {
					e.preventDefault();
					e.stopPropagation();
					onClick();
				});
			}

			return btn;
		};

		if (options?.onProfileFetch) {
			buttonBar.appendChild(
				createNavButton("登録情報取得", "#a78bfa", true, () => {
					void options.onProfileFetch?.();
				}),
			);
		}
		if (options?.onLotteryStart) {
			buttonBar.appendChild(
				createNavButton("抽選応募", "#fbbf24", true, () => {
					void options.onLotteryStart?.();
				}),
			);
		}
		if (buttonBar.childElementCount > 0) {
			wrapper.appendChild(buttonBar);
		}

		const mountTarget = document.body ?? document.documentElement;
		mountTarget.appendChild(wrapper);
		this.removeDuplicatePanels();
		this.render();
		return !!lastLog;
	}

	private getLevelColor(level: LogLevel): string {
		switch (level) {
			case "info":
				return "#60a5fa";
			case "success":
				return "#4ade80";
			case "error":
				return "#f87171";
			case "warn":
				return "#fbbf24";
			default:
				return "#9ca3af";
		}
	}

	private createLogElement(log: LogEntry): HTMLDivElement {
		const entry = document.createElement("div");
		entry.style.cssText = `
			margin-bottom: 6px;
			padding: 6px 8px;
			background: rgba(255, 255, 255, 0.05);
			border-radius: 4px;
			border-left: 3px solid ${this.getLevelColor(log.level)};
		`;

		const time = document.createElement("div");
		time.style.cssText = "color: #9ca3af; font-size: 10px; margin-bottom: 2px;";
		time.textContent = log.timestamp.toLocaleTimeString();

		const message = document.createElement("div");
		message.style.cssText = "color: #e5e7eb; word-break: break-word;";
		message.textContent = log.message;

		entry.appendChild(time);
		entry.appendChild(message);
		return entry;
	}

	private render(): void {
		if (!this.container) {
			return;
		}

		this.container.replaceChildren(
			...this.logs.map((log) => this.createLogElement(log)),
		);

		this.container.scrollTop = this.container.scrollHeight;
	}

	async saveLastLog(): Promise<void> {
		this.persistLogs();
	}

	log(message: string, level: LogLevel = "info"): void {
		this.logs.push({
			message,
			level,
			timestamp: new Date(),
		});

		if (this.logs.length > MAX_LOGS) {
			this.logs.shift();
		}

		this.render();
		this.persistLogs();
	}

	info(message: string): void {
		this.log(message, "info");
	}

	success(message: string): void {
		this.log(message, "success");
	}

	error(message: string): void {
		this.log(message, "error");
	}

	warn(message: string): void {
		this.log(message, "warn");
	}
}

export const controlPanel = new ControlPanel();

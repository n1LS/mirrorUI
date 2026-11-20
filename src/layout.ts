/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

type HDock = "left" | "right" | null;
type VDock = "top" | "bottom" | null;

interface Rect { x: number; y: number; w: number; h: number; }

const STORAGE_KEY = "mirrorUI.panel";
const SNAP_THRESHOLD = 32;
const MIN_SCALE = 0.5;
const MAX_SCALE = 4;

/**
 * Manages the draggable / resizable key preview panel. The panel snaps to the
 * edges of the usable area (the window minus the bottom legend bar) and the
 * canvas container is resized to the largest free rectangle next to it.
 */
export class PanelLayout
{
    // Unscaled panel size in CSS pixels (matches #panelInner in index.html).
    private readonly baseW = 192;
    private readonly baseH = 148;

    private x = 0;
    private y = 0;
    private scale = 1;
    private hDock: HDock = "right";
    private vDock: VDock = "top";

    public constructor(
        private readonly panel: HTMLElement,
        private readonly inner: HTMLElement,
        private readonly handle: HTMLElement,
        private readonly canvasContainer: HTMLElement,
        private readonly legend: HTMLElement,
        private readonly onFreeRectChanged: () => void) {
        this.load();
        this.attachDrag();
        this.attachResize();
        window.addEventListener("resize", () => this.apply());
    }

    /** Call when the panel becomes visible, so sizes can be (re)computed. */
    public refresh() {
        this.apply();
    }

    private get area(): Rect {
        return {
            x: 0,
            y: 0,
            w: window.innerWidth,
            h: Math.max(0, window.innerHeight - this.legend.offsetHeight)
        };
    }

    private get w() { return this.baseW * this.scale; }
    private get h() { return this.baseH * this.scale; }

    private apply() {
        const area = this.area;
        const w = this.w;
        const h = this.h;

        if (this.hDock === "left") this.x = 0;
        else if (this.hDock === "right") this.x = area.w - w;
        if (this.vDock === "top") this.y = 0;
        else if (this.vDock === "bottom") this.y = area.h - h;

        this.x = Math.max(0, Math.min(this.x, area.w - w));
        this.y = Math.max(0, Math.min(this.y, area.h - h));

        this.panel.style.left = `${this.x}px`;
        this.panel.style.top = `${this.y}px`;
        this.panel.style.width = `${w}px`;
        this.panel.style.height = `${h}px`;
        this.inner.style.transform = `scale(${this.scale})`;

        this.updateCanvasRect();
    }

    // The canvas goes into whichever of the four rects around the panel
    // allows the largest fitted canvas.
    private updateCanvasRect() {
        const area = this.area;
        const candidates: Rect[] = [
            { x: 0, y: 0, w: this.x, h: area.h },
            { x: this.x + this.w, y: 0, w: area.w - (this.x + this.w), h: area.h },
            { x: 0, y: 0, w: area.w, h: this.y },
            { x: 0, y: this.y + this.h, w: area.w, h: area.h - (this.y + this.h) }
        ];

        let best = candidates[0];
        let bestScore = -1;
        for (const r of candidates) {
            const score = Math.max(0, Math.min(r.w / 320, r.h / 240));
            if (score > bestScore) { bestScore = score; best = r; }
        }

        const s = this.canvasContainer.style;
        s.left = `${best.x}px`;
        s.top = `${best.y}px`;
        s.width = `${Math.max(0, best.w)}px`;
        s.height = `${Math.max(0, best.h)}px`;

        this.onFreeRectChanged();
    }

    private snap() {
        const area = this.area;
        const dl = this.x;
        const dr = area.w - (this.x + this.w);
        const dt = this.y;
        const db = area.h - (this.y + this.h);

        const hDist = Math.min(dl, dr);
        const vDist = Math.min(dt, db);
        const hEdge: HDock = dl <= dr ? "left" : "right";
        const vEdge: VDock = dt <= db ? "top" : "bottom";

        // Always dock to the nearest edge; also dock the other axis if it is close.
        this.hDock = hDist <= vDist || hDist < SNAP_THRESHOLD ? hEdge : null;
        this.vDock = vDist <= hDist || vDist < SNAP_THRESHOLD ? vEdge : null;

        this.panel.classList.add("settling");
        this.apply();
        this.save();
    }

    private attachDrag() {
        this.panel.addEventListener("pointerdown", (e) => {
            // Buttons keep their normal behaviour, the handle resizes.
            if ((e.target as HTMLElement).closest("button, #resizeHandle")) return;

            e.preventDefault();
            this.panel.setPointerCapture(e.pointerId);
            this.panel.classList.remove("settling");
            this.panel.classList.add("dragging");

            const offX = e.clientX - this.x;
            const offY = e.clientY - this.y;

            const move = (ev: PointerEvent) => {
                const area = this.area;
                this.hDock = null;
                this.vDock = null;
                this.x = Math.max(0, Math.min(ev.clientX - offX, area.w - this.w));
                this.y = Math.max(0, Math.min(ev.clientY - offY, area.h - this.h));
                this.apply();
            };
            const up = () => {
                this.panel.removeEventListener("pointermove", move);
                this.panel.removeEventListener("pointerup", up);
                this.panel.removeEventListener("pointercancel", up);
                this.panel.classList.remove("dragging");
                this.snap();
            };

            this.panel.addEventListener("pointermove", move);
            this.panel.addEventListener("pointerup", up);
            this.panel.addEventListener("pointercancel", up);
        });
    }

    private attachResize() {
        this.handle.addEventListener("pointerdown", (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.handle.setPointerCapture(e.pointerId);
            this.panel.classList.remove("settling");
            this.panel.classList.add("dragging");

            const startX = e.clientX;
            const startY = e.clientY;
            const startScale = this.scale;

            const move = (ev: PointerEvent) => {
                const delta = ((ev.clientX - startX) / this.baseW + (ev.clientY - startY) / this.baseH) / 2;
                const area = this.area;
                const maxScale = Math.min(MAX_SCALE, area.w / this.baseW, area.h / this.baseH);
                this.scale = Math.max(MIN_SCALE, Math.min(startScale + delta, maxScale));
                this.apply();
            };
            const up = () => {
                this.handle.removeEventListener("pointermove", move);
                this.handle.removeEventListener("pointerup", up);
                this.handle.removeEventListener("pointercancel", up);
                this.panel.classList.remove("dragging");
                this.snap();
            };

            this.handle.addEventListener("pointermove", move);
            this.handle.addEventListener("pointerup", up);
            this.handle.addEventListener("pointercancel", up);
        });
    }

    private save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                x: this.x, y: this.y, scale: this.scale, h: this.hDock, v: this.vDock
            }));
        } catch { /* storage unavailable */ }
    }

    private load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const s = JSON.parse(raw);
            if (typeof s.scale === "number") this.scale = Math.max(MIN_SCALE, Math.min(s.scale, MAX_SCALE));
            if (typeof s.x === "number") this.x = s.x;
            if (typeof s.y === "number") this.y = s.y;
            this.hDock = s.h === "left" || s.h === "right" ? s.h : null;
            this.vDock = s.v === "top" || s.v === "bottom" ? s.v : null;
        } catch { /* ignore corrupt state */ }
    }
}

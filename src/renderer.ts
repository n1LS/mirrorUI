/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

import { MirrorScreen } from "./screen";
import { Palette } from "./palette";

type ScaleMode = "x1" | "x2" | "x4" | "fit" | "fill";
const scaleModes: ScaleMode[] = ["x1", "x2", "x4", "fit", "fill"];

export class Renderer
{
    private readonly ctx: CanvasRenderingContext2D;
    private glyphs: HTMLCanvasElement[] = [];

    private baseWidth = 320;
    private baseHeight = 240;

    private scaleMode: ScaleMode = "x1";
    private currentAtlasIndex = 0;

    public constructor(
        private readonly canvas: HTMLCanvasElement,
        private readonly screen: MirrorScreen,
        private readonly palette: Palette,
        private readonly atlases: HTMLImageElement[]) {
        this.canvas.width = this.baseWidth;
        this.canvas.height = this.baseHeight;

        this.ctx = canvas.getContext("2d")!;
        this.ctx.imageSmoothingEnabled = false;

        this.createTintedAtlases();
        this.applyScale();
    }

    public setScaleMode(mode: ScaleMode) {
        this.scaleMode = mode;
        this.applyScale();
    }

    private applyScale() {
        const parent = this.canvas.parentElement;

        let scale = 1;

        if (this.scaleMode === "x1") scale = 1;
        else if (this.scaleMode === "x2") scale = 2;
        else if (this.scaleMode === "x4") scale = 4;
        else if (this.scaleMode === "fit" || this.scaleMode === "fill") {
            const targetWidth = parent?.clientWidth ?? window.innerWidth;
            const targetHeight = parent?.clientHeight ?? window.innerHeight;

            const scaleX = targetWidth / this.baseWidth;
            const scaleY = targetHeight / this.baseHeight;

            scale = this.scaleMode === "fit"
                ? Math.min(scaleX, scaleY)
                : Math.max(scaleX, scaleY);
        }

        this.canvas.style.width = `${this.baseWidth * scale}px`;
        this.canvas.style.height = `${this.baseHeight * scale}px`;
    }

    public createTintedAtlases() {
        this.glyphs = [];

        const atlas = this.atlases[this.currentAtlasIndex];
        if (!atlas) return;

        for (let colorIndex = 0; colorIndex < this.palette.colors.length; colorIndex++) {
            const atlasCanvas = document.createElement("canvas");
            atlasCanvas.width = atlas.width;
            atlasCanvas.height = atlas.height;

            const ctx = atlasCanvas.getContext("2d")!;

            ctx.drawImage(atlas, 0, 0);
            ctx.globalCompositeOperation = "source-in";
            ctx.fillStyle = this.colorToCss(this.palette.colors[colorIndex]);
            ctx.fillRect(0, 0, atlasCanvas.width, atlasCanvas.height);
            ctx.globalCompositeOperation = "source-over";

            this.glyphs.push(atlasCanvas);
        }
    }

    public setAtlas(fontIndex: number) {
        if (fontIndex >= 0 && fontIndex < this.atlases.length) {
            this.currentAtlasIndex = fontIndex;
            this.createTintedAtlases();
        }
    }

    public render() {
        for (let y = 0; y < 24; ++y) {
            for (let x = 0; x < 32; ++x) {
                const index = y * 32 + x;

                if (!this.screen.dirty[index]) continue;

                const cell = this.screen.cells[index];

                const fg = cell.color >> 4;
                const bg = cell.color & 0x0f;

                this.drawCell(x, y, cell.character, fg, bg);
                this.screen.dirty[index] = false;
            }
        }

        this.drawPendingRects();
    }

    private drawPendingRects() {
        if (this.screen.pendingRects.length === 0) return;

        for (const rect of this.screen.pendingRects) {
            this.ctx.fillStyle = this.colorToCss(this.palette.colors[rect.color]);
            this.ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        }

        this.screen.pendingRects.length = 0;
    }

    private drawCell(x: number, y: number, character: number, fg: number, bg: number) {
        const px = x * 10;
        const py = y * 10;

        this.ctx.fillStyle = this.colorToCss(this.palette.colors[bg]);
        this.ctx.fillRect(px, py, 10, 10);
        this.ctx.drawImage(this.glyphs[fg], (character & 15) * 10, (character >> 4) * 10, 10, 10, px, py, 10, 10);
    }

    private colorToCss(color: number): string {
        const r = color & 255;
        const g = (color >> 8) & 255;
        const b = (color >> 16) & 255;

        return `rgb(${r},${g},${b})`;
    }

    public stepScale(delta: number) {
        const index = scaleModes.indexOf(this.scaleMode);
        const next = (index + delta + scaleModes.length) % scaleModes.length;
        this.setScaleMode(scaleModes[next]);
    }
}
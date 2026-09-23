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

    // glyphs[fontIndex][colorIndex] - one tinted atlas per palette color,
    // for every font. Initialized once at launch for all fonts in parallel.
    private glyphs: HTMLCanvasElement[][] = [];

    private baseWidth = 320;
    private baseHeight = 240;

    private scaleMode: ScaleMode = "x1";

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

        // The font atlas PNGs are fully opaque and encode foreground vs.
        // background by colour rather than by alpha:
        //   - white  (and anti-aliased near-white)  = background
        //   - fuchsia/magenta (and near-fuchsia)     = background
        //   - black / greys                          = glyph foreground
        // So per palette colour we rebuild the atlas, making background
        // pixels transparent and tinting the foreground pixels.
        for (const atlas of this.atlases) {
            if (!atlas) continue;

            const atlasCanvas = document.createElement("canvas");
            atlasCanvas.width = atlas.width;
            atlasCanvas.height = atlas.height;
            const srcCtx = atlasCanvas.getContext("2d")!;
            srcCtx.drawImage(atlas, 0, 0);
            const src = srcCtx.getImageData(0, 0, atlas.width, atlas.height).data;

            const colorSet: HTMLCanvasElement[] = [];

            for (let colorIndex = 0; colorIndex < this.palette.colors.length; colorIndex++) {
                const color = this.palette.colors[colorIndex];
                const tr = color & 255;
                const tg = (color >> 8) & 255;
                const tb = (color >> 16) & 255;

                const tinted = new ImageData(new Uint8ClampedArray(src), atlas.width, atlas.height);
                const d = tinted.data;

                for (let i = 0; i < d.length; i += 4) {
                    if (this.isBackgroundPixel(d[i], d[i + 1], d[i + 2])) {
                        d[i + 3] = 0;
                    } else {
                        d[i] = tr;
                        d[i + 1] = tg;
                        d[i + 2] = tb;
                        d[i + 3] = 255;
                    }
                }

                const tintedCanvas = document.createElement("canvas");
                tintedCanvas.width = atlas.width;
                tintedCanvas.height = atlas.height;
                tintedCanvas.getContext("2d")!.putImageData(tinted, 0, 0);

                colorSet.push(tintedCanvas);
            }

            this.glyphs.push(colorSet);
        }
    }

    // Foreground/background are keyed by colour: white and fuchsia (plus their
    // close anti-aliased neighbours) are background, everything else (black,
    // dark greys and anti-aliased glyph edges that blend toward white) is
    // foreground. The threshold sits in the clear gap between the lightest
    // foreground edge and the darkest background edge.
    private isBackgroundPixel(r: number, g: number, b: number): boolean {
        const toWhite = Math.max(255 - r, 255 - g, 255 - b);
        const toFuchsia = Math.max(255 - r, g, 255 - b);
        return toWhite < 50 || toFuchsia < 50;
    }

    public render() {
        for (let y = 0; y < 24; ++y) {
            for (let x = 0; x < 32; ++x) {
                const index = y * 32 + x;

                if (!this.screen.dirty[index]) continue;

                const cell = this.screen.cells[index];

                const fg = cell.color >> 4;
                const bg = cell.color & 0x0f;

                this.drawCell(x, y, cell.character, cell.font, fg, bg);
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

    private drawCell(x: number, y: number, character: number, font: number, fg: number, bg: number) {
        const px = x * 10;
        const py = y * 10;

        // Select the glyph set for the cell's font, falling back to the first
        // font if the index is out of range.
        let glyphRow = this.glyphs[font];
        if (!glyphRow || !glyphRow[fg]) glyphRow = this.glyphs[0];

        this.ctx.fillStyle = this.colorToCss(this.palette.colors[bg]);
        this.ctx.fillRect(px, py, 10, 10);
        this.ctx.drawImage(glyphRow[fg], (character & 15) * 10, (character >> 4) * 10, 10, 10, px, py, 10, 10);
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
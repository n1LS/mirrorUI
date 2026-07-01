/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

export class Palette {
    readonly colors = new Uint32Array(16);

    public constructor() {
        this.setRgb(0, 0, 0, 0);
        this.setRgb(1, 170, 0, 0);
        this.setRgb(2, 0, 170, 0);
        this.setRgb(3, 170, 85, 0);
        this.setRgb(4, 0, 0, 170);
        this.setRgb(5, 170, 0, 170);
        this.setRgb(6, 0, 170, 170);
        this.setRgb(7, 170, 170, 170);
        this.setRgb(8, 85, 85, 85);
        this.setRgb(9, 255, 85, 85);
        this.setRgb(10, 85, 255, 85);
        this.setRgb(11, 255, 255, 85);
        this.setRgb(12, 85, 85, 255);
        this.setRgb(13, 255, 85, 255);
        this.setRgb(14, 85, 255, 255);
        this.setRgb(15, 255, 255, 255);
    }

    public setRgb(index: number, r: number, g: number, b: number) {
        this.colors[index] = (255 << 24) | (b << 16) | (g << 8) | r;
    }

    public setRgb565(index: number, rgb565: number) {
        const r = ((rgb565 >> 11) & 0x1f) << 3;
        const g = ((rgb565 >> 5) & 0x3f) << 2;
        const b = (rgb565 & 0x1f) << 3;

        this.colors[index] = (255 << 24) | (b << 16) | (g << 8) | r;
    }
}

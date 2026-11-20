/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

import { Key, KeyState, type Cell } from "./types";

export interface PixelRect {
    x: number;
    y: number;
    w: number;
    h: number;
    color: number;
}

export class MirrorScreen
{
    readonly width = 32;
    readonly height = 24;

    readonly cells: Cell[];
    readonly dirty: boolean[];

    // Pending pixel-space rectangles to be drawn directly onto the canvas,
    // independent of the character grid. Consumed and cleared by the renderer.
    readonly pendingRects: PixelRect[] = [];

    // Last reported state of each hardware key, as sent by the device.
    readonly keyStates = new Map<Key, KeyState>();

    // Invoked whenever a key state changes so the UI can reflect it.
    public onKeyStateChange?: (key: Key, state: KeyState) => void;

    public constructor() {
        this.cells = new Array(this.width * this.height);

        for (let i = 0; i < this.cells.length; ++i) {
            this.cells[i] ={
                character: 0,
                font: 0,
                color: 0
            };
        }

        this.dirty = new Array(this.cells.length).fill(true);
    }

    public setCell(x: number, y: number, character: number, font: number, color: number) {
        const index = y * this.width + x;
        const cell = this.cells[index];

        if (cell.character !== character || cell.font !== font || cell.color !== color) {
            cell.character = character;
            cell.font = font;
            cell.color = color;
            this.dirty[index] = true;
        }
    }

    public fillRect(x: number, y: number, w: number, h: number, color: number) {
        this.pendingRects.push({ x, y, w, h, color });
    }

    public markAllDirty() {
        this.dirty.fill(true);
    }

    public setKeyState(key: Key, state: KeyState) {
        if (this.keyStates.get(key) === state) return;

        this.keyStates.set(key, state);
        this.onKeyStateChange?.(key, state);
    }
}

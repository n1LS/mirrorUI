/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

import type { Cell } from "./types";

export class MirrorScreen
{
    readonly width = 32;
    readonly height = 24;

    readonly cells: Cell[];
    readonly dirty: boolean[];

    public constructor() {
        this.cells = new Array(this.width * this.height);

        for (let i = 0; i < this.cells.length; ++i) {
            this.cells[i] ={
                character: 0,
                color: 0
            };
        }

        this.dirty = new Array(this.cells.length).fill(true);
    }

    public setCell(x: number, y: number, character: number, color: number) {
        const index = y * this.width + x;
        const cell = this.cells[index];

        if (cell.character !== character || cell.color !== color) {
            cell.character = character;
            cell.color = color;
            this.dirty[index] = true;
        }
    }
}
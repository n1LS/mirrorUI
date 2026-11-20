/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

import { CommandType, Key, KeyState } from "./types";
import { MirrorScreen } from "./screen";
import { Palette } from "./palette";
import { Renderer } from "./renderer";
import { Serial } from "./serial";

export class Protocol
{
    private buffer: number[] = [];

    public constructor(
        private readonly screen: MirrorScreen,
        private readonly palette: Palette,
        private readonly renderer: Renderer) {
    }

    public push(data: Uint8Array) {
        this.buffer.push(...data);
        
        while (this.tryParse()) {}
    }

    public sendKey(key: Key, state: KeyState, serial: Serial): Promise<void> {
        const packet = new Uint8Array([CommandType.Key, key, state]);
        return serial.send(packet);
    }

    public sendKeyDown(key: Key, serial: Serial): Promise<void> {
        return this.sendKey(key, KeyState.Down, serial);
    }

    public sendKeyUp(key: Key, serial: Serial): Promise<void> {
        return this.sendKey(key, KeyState.Up, serial);
    }

    private tryParse(): boolean{
        if (this.buffer.length < 2) {
            return false;
        }

        const type = this.buffer[0];
        
        // Check if this might be a delimiter/padding byte
        if (type === 0x7f || type === 0xff) {
            this.buffer.shift();
            return true;
        }
        
        switch (type) {
            case CommandType.Data:    return this.parseData();
            case CommandType.Palette: return this.parsePalette();
            case CommandType.Rect:    return this.parseRect();
            case CommandType.Key:     return this.parseKey();
        }
        
        console.warn("Unknown packet", type);
        this.buffer.shift();

        return true;
    }
    
    private parsePalette(): boolean {
        // header + 16 * 2 byte for colors
        const packetSize = 1 + 16 * 2; // colors rgb565 x 16

        if (this.buffer.length < packetSize) {
            return false;
        }

        let offset = 1;

        for (let i = 0; i < 16; ++i) {
            const low = this.buffer[offset++];
            const high = this.buffer[offset++];
            const rgb565 = low | (high << 8);
            this.palette.setRgb565(i, rgb565);
        }

        this.renderer.createTintedAtlases();
        this.screen.markAllDirty();
        this.buffer.splice(0, packetSize);

        return true;
    }

    private parseData(): boolean{
        if (this.buffer.length < 4) {
            return false;
        }

        const length = this.buffer[1];
        const x = this.buffer[2];
        const y = this.buffer[3];

        if (length > 32) {
            this.buffer.shift();
            return false;
        }
        
        // header + length + x + y + (length * 3) char/font/color blobs
        const packetSize = 1 + 3 + length * 3;

        if (this.buffer.length < packetSize) {
            return false;
        }

        let offset = 4;

        for (let i = 0; i < length; ++i) {
            const color = this.buffer[offset++];
            const font = this.buffer[offset++];
            const character = this.buffer[offset++];
            this.screen.setCell(x + i, y, character, font, color);
        }

        this.buffer.splice(0, packetSize);

        return true;
    }

    private parseRect(): boolean{
        // type, 4x word, color
        const packetSize = 1 + 8 + 1;

        if (this.buffer.length < packetSize) {
            return false;
        }

        var color = this.buffer[9];
        const x = this.buffer[1] | (this.buffer[2] << 8);
        const y = this.buffer[3] | (this.buffer[4] << 8);
        const w = this.buffer[5] | (this.buffer[6] << 8);
        const h = this.buffer[7] | (this.buffer[8] << 8);
        
        this.screen.fillRect(x, y, w, h, color);

        this.buffer.splice(0, packetSize);

        return true;
    }


    private parseKey(): boolean{
        // type, key, state
        const packetSize = 1 + 1 + 1;

        if (this.buffer.length < packetSize) {
            return false;
        }

        const key = this.buffer[1];
        const state = this.buffer[2];

        this.screen.setKeyState(key, state);

        this.buffer.splice(0, packetSize);

        return true;
    }
}

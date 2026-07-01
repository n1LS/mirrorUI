/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

export class Serial
{
    private port: SerialPort | null = null;
    private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;

    public async connect(onData: (data: Uint8Array) => void): Promise<void> {
        this.port = await navigator.serial.requestPort();
        await this.port.open({ baudRate: 115200 });
        
        const reader = this.port.readable!.getReader();
        this.writer = this.port.writable!.getWriter();

        // Read loop
        (async () => {
            while (true) {
                const result = await reader.read();
                if (result.done) break;
                if (result.value) onData(result.value);
            }
        })();
    }

    public async send(data: Uint8Array): Promise<void> {
        if (!this.writer) {
            throw new Error("Serial port not connected");
        }
        await this.writer.write(data);
    }

    public async close(): Promise<void> {
        this.writer?.releaseLock();
        if (this.port) {
            await this.port.close();
            this.port = null;
        }
    }
}

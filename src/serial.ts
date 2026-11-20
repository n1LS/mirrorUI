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

    public async connect(
        onData: (data: Uint8Array) => void,
        onDisconnect?: () => void): Promise<void> {
        const port = await navigator.serial.requestPort();
        await port.open({ baudRate: 115200 });

        this.port = port;
        const reader = port.readable!.getReader();
        this.writer = port.writable!.getWriter();

        let disconnected = false;
        const handleDisconnect = () => {
            if (disconnected) return;
            disconnected = true;
            navigator.serial.removeEventListener("disconnect", onPortDisconnect);
            try { reader.releaseLock(); } catch { /* still reading */ }
            try { this.writer?.releaseLock(); } catch { /* pending write */ }
            this.writer = null;
            port.close().catch(() => { /* already gone */ });
            if (this.port === port) this.port = null;
            onDisconnect?.();
        };

        const onPortDisconnect = (e: Event) => {
            if ((e as Event & { target: unknown }).target === port) handleDisconnect();
        };
        navigator.serial.addEventListener("disconnect", onPortDisconnect);

        // Read loop - ends when the device goes away
        (async () => {
            try {
                while (true) {
                    const result = await reader.read();
                    if (result.done) break;
                    if (result.value) onData(result.value);
                }
            } catch { /* device unplugged / read error */ }
            handleDisconnect();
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
        this.writer = null;
        if (this.port) {
            await this.port.close();
            this.port = null;
        }
    }
}

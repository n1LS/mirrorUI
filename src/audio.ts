/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

const STORAGE_DEVICE = "mirrorUI.audio.device";
const STORAGE_VOLUME = "mirrorUI.audio.volume";
const STORAGE_MUTED = "mirrorUI.audio.muted";

/**
 * Matches the copingTracker's audio input by its device label.
 * The browser only exposes kind ("audioinput") and label, so name is the only filter.
 */
export const DEVICE_NAME_PATTERN = /coping\s*tracker/i;

function load(key: string): string | null {
    try { return localStorage.getItem(key); } catch { return null; }
}

function save(key: string, value: string) {
    try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}

/**
 * Monitors the copingTracker's audio input by routing it straight to the speakers
 * through the Web Audio API. All browser audio processing is disabled so the
 * signal stays untouched.
 */
export class AudioMonitor {
    private ctx: AudioContext | null = null;
    private stream: MediaStream | null = null;
    private source: MediaStreamAudioSourceNode | null = null;
    private gain: GainNode | null = null;
    private analyser: AnalyserNode | null = null;
    private levelBuf: Float32Array<ArrayBuffer> | null = null;

    private deviceId: string = load(STORAGE_DEVICE) ?? "";
    private _volume = Number(load(STORAGE_VOLUME) ?? "1");
    private _muted = load(STORAGE_MUTED) === "1";

    /** Called with the matching inputs whenever the device list changes. Empty = not present. */
    onDevicesChanged: ((devices: MediaDeviceInfo[], selectedId: string) => void) | null = null;
    /** Called when monitoring starts or stops. */
    onStateChanged: ((running: boolean, error?: string) => void) | null = null;

    constructor() {
        if (!Number.isFinite(this._volume)) this._volume = 1;
        navigator.mediaDevices?.addEventListener("devicechange", () => {
            void this.refreshDevices();
        });
    }

    get running(): boolean { return this.stream !== null; }
    get volume(): number { return this._volume; }
    get muted(): boolean { return this._muted; }

    /**
     * Starts monitoring if the copingTracker's input is present. Silently does nothing
     * when it is absent. May prompt for microphone permission, so call from a user gesture.
     */
    async start(): Promise<void> {
        if (this.running) return;
        if (!navigator.mediaDevices?.getUserMedia) {
            this.onStateChanged?.(false, "Web Audio input is not supported here");
            return;
        }

        try {
            // Device labels (and so name matching) are hidden until permission is granted.
            // Grant it with a throwaway stream on the default input, then look again.
            if (!(await this.hasLabels())) {
                const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
                probe.getTracks().forEach(t => t.stop());
            }
            await this.refreshDevices();
            if (!this.deviceId) return;

            this.ctx ??= new AudioContext({ latencyHint: "interactive" });
            if (this.ctx.state === "suspended") await this.ctx.resume();

            // Ask for the raw signal: no echo cancellation, noise suppression or AGC.
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    deviceId: { exact: this.deviceId },
                    echoCancellation: false,
                    noiseSuppression: false,
                    autoGainControl: false,
                    channelCount: { ideal: 2 },
                },
            });

            this.source = this.ctx.createMediaStreamSource(this.stream);
            this.gain = this.ctx.createGain();
            this.analyser = this.ctx.createAnalyser();
            this.analyser.fftSize = 1024;
            this.levelBuf = new Float32Array(this.analyser.fftSize);

            this.source.connect(this.gain);
            this.gain.connect(this.analyser);
            this.gain.connect(this.ctx.destination);
            this.applyGain();

            // Stream ends if the device is unplugged.
            this.stream.getAudioTracks()[0]?.addEventListener("ended", () => this.stop());

            this.onStateChanged?.(true);
        } catch (e) {
            this.teardown();
            const err = e as DOMException;
            this.onStateChanged?.(false, err.name === "NotAllowedError"
                ? "Audio permission denied"
                : err.message || "Audio failed to start");
        }
    }

    stop() {
        if (!this.running) return;
        this.teardown();
        this.onStateChanged?.(false);
    }

    private teardown() {
        this.stream?.getTracks().forEach(t => t.stop());
        this.source?.disconnect();
        this.gain?.disconnect();
        this.analyser?.disconnect();
        this.stream = this.source = this.gain = this.analyser = null;
        this.levelBuf = null;
    }

    async selectDevice(deviceId: string) {
        this.deviceId = deviceId;
        save(STORAGE_DEVICE, deviceId);
        if (this.running) {
            this.stop();
            await this.start();
        }
    }

    setVolume(v: number) {
        this._volume = Math.min(1, Math.max(0, v));
        save(STORAGE_VOLUME, String(this._volume));
        this.applyGain();
    }

    setMuted(m: boolean) {
        this._muted = m;
        save(STORAGE_MUTED, m ? "1" : "0");
        this.applyGain();
    }

    private applyGain() {
        if (!this.gain || !this.ctx) return;
        // Short ramp avoids clicks when changing volume.
        this.gain.gain.setTargetAtTime(this._muted ? 0 : this._volume, this.ctx.currentTime, 0.01);
    }

    /** Peak level of the input in 0..1 (linear), for a meter. */
    getLevel(): number {
        if (!this.analyser || !this.levelBuf) return 0;
        this.analyser.getFloatTimeDomainData(this.levelBuf);
        let peak = 0;
        for (let i = 0; i < this.levelBuf.length; i++) {
            const a = Math.abs(this.levelBuf[i]);
            if (a > peak) peak = a;
        }
        return Math.min(1, peak);
    }

    /** Re-reads the input list and keeps only the copingTracker's inputs. */
    async refreshDevices() {
        if (!navigator.mediaDevices?.enumerateDevices) return;
        const all = await navigator.mediaDevices.enumerateDevices();
        const matches = all.filter(d => d.kind === "audioinput" && DEVICE_NAME_PATTERN.test(d.label));

        if (!matches.some(d => d.deviceId === this.deviceId)) {
            this.deviceId = matches[0]?.deviceId ?? "";
        }
        this.onDevicesChanged?.(matches, this.deviceId);

        // Present but not monitoring anymore: nothing to do until the user starts it.
        if (!this.deviceId) this.stop();
    }

    private async hasLabels(): Promise<boolean> {
        const all = await navigator.mediaDevices.enumerateDevices();
        return all.some(d => d.kind === "audioinput" && d.label !== "");
    }
}

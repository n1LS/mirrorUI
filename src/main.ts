/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

import { MirrorScreen } from "./screen";
import { Palette } from "./palette";
import { Protocol } from "./protocol";
import { Renderer } from "./renderer";
import { Serial } from "./serial";
import { AudioMonitor } from "./audio";
import { Key, KeyState } from "./types";
import { PanelLayout } from "./layout";
import pkg from "../package.json";
import atlasSrc0 from "./assets/font_light.png";
import atlasSrc1 from "./assets/font_bold.png";
import atlasSrc2 from "./assets/font_graphics.png";

const screen = new MirrorScreen();
const palette = new Palette();

export function attachRendererHotkeys(renderer: Renderer) {
    window.addEventListener("keydown", (e) => {
        if (e.key === "+" || e.key === "=") renderer.stepScale(+1);
        if (e.key === "-" || e.key === "_") renderer.stepScale(-1);
    });
}

const atlases: HTMLImageElement[] = [];

for (const src of [atlasSrc0, atlasSrc1, atlasSrc2]) {
    const atlas = new Image();
    atlas.src = src;
    await atlas.decode();
    atlases.push(atlas);
}

const renderer = new Renderer(document.querySelector("canvas")!, screen, palette, atlases);

const protocol =
    new Protocol(
        screen,
        palette,
        renderer);

const serial = new Serial();

const connectButton = document.getElementById("connectButton") as HTMLButtonElement;
const connectView = document.getElementById("connectView")!;
const canvasContainer = document.getElementById("canvas-container")!;
const panel = document.getElementById("panel")!;

document.getElementById("version")!.textContent = `v${pkg.version}`;

const layout = new PanelLayout(
    panel,
    document.getElementById("panelInner")!,
    document.getElementById("resizeHandle")!,
    canvasContainer,
    document.getElementById("helpLegend")!,
    () => renderer.applyScale());

// Audio monitoring of the device's hardware audio input
const audio = new AudioMonitor();
const audioControls = document.getElementById("audioControls")!;
const audioMute = document.getElementById("audioMute") as HTMLButtonElement;
const audioVolume = document.getElementById("audioVolume") as HTMLInputElement;
const audioDevice = document.getElementById("audioDevice") as HTMLSelectElement;
const audioMeterBar = document.getElementById("audioMeterBar")!;
const audioStatus = document.getElementById("audioStatus")!;

audioVolume.value = String(audio.volume);

function updateMuteButton() {
    audioMute.textContent = audio.muted ? "🔇" : "🔊";
}

function toggleMute() {
    audio.setMuted(!audio.muted);
    updateMuteButton();
}

updateMuteButton();

// The audio controls only make sense while connected and the copingTracker's input is present.
let serialConnected = false;
let audioPresent = false;

function updateAudioVisibility() {
    audioControls.hidden = !(serialConnected && audioPresent);
}

audio.onDevicesChanged = (devices, selectedId) => {
    audioDevice.replaceChildren(...devices.map(d => {
        const opt = document.createElement("option");
        opt.value = d.deviceId;
        opt.textContent = d.label;
        return opt;
    }));
    if (devices.some(d => d.deviceId === selectedId)) audioDevice.value = selectedId;
    audioPresent = devices.length > 0;
    updateAudioVisibility();
};

audio.onStateChanged = (_running, error) => {
    audioStatus.textContent = error ?? "";
    audioStatus.title = error ?? "";
};

audioMute.addEventListener("click", toggleMute);
audioVolume.addEventListener("input", () => audio.setVolume(audioVolume.valueAsNumber));
audioDevice.addEventListener("change", () => {
    void audio.selectDevice(audioDevice.value);
    audioDevice.blur(); // keep keyboard shortcuts working
});

window.addEventListener("keydown", (e) => {
    if (e.key.toLowerCase() === "m" && !e.repeat && !audioControls.hidden) toggleMute();
});

// Connected: hide the connect screen, show canvas + key preview.
// Disconnected: back to the centered connect screen.
function showConnected(connected: boolean) {
    connectView.hidden = connected;
    canvasContainer.hidden = !connected;
    panel.hidden = !connected;
    connectButton.disabled = false;
    serialConnected = connected;
    updateAudioVisibility();
    if (connected) layout.refresh();
    else audio.stop();
}

connectButton.addEventListener("click", async () => {
    connectButton.disabled = true;
    try {
        await serial.connect(data => protocol.push(data), () => showConnected(false));
        showConnected(true);
        // Still inside the click's user activation, so audio is allowed to start.
        // Audio problems must never prevent the screen mirror from working.
        void audio.start();
    } catch (e) {
        // e.g. the port picker was cancelled
        console.warn("connect failed", e);
        connectButton.disabled = false;
    }
});

// Key mapping for keyboard shortcuts
const keyMap: { [key: string]: Key } = {
    "w": Key.Up,
    "a": Key.Left,
    "s": Key.Down,
    "d": Key.Right,
    "c": Key.Alt,
    "v": Key.Nav,
    "r": Key.Play,
    "t": Key.Edit,
    "g": Key.Enter,
    "arrowup": Key.Up,
    "arrowleft": Key.Left,
    "arrowdown": Key.Down,
    "arrowright": Key.Right,
    " ": Key.Play
};

// Track active keys for keyup handling
const activeKeys = new Set<string>();

// Keyboard event handler for sending keys
window.addEventListener("keydown", async (e) => {
    const key = keyMap[e.key.toLowerCase()];
    if (key !== undefined && !activeKeys.has(e.key.toLowerCase())) {
        e.preventDefault();
        activeKeys.add(e.key.toLowerCase());
        await protocol.sendKeyDown(key, serial);
    }
});

window.addEventListener("keyup", async (e) => {
    const key = keyMap[e.key.toLowerCase()];
    if (key !== undefined) {
        e.preventDefault();
        activeKeys.delete(e.key.toLowerCase());
        await protocol.sendKeyUp(key, serial);
    }
});

// Keypad button handlers - send key down on press, key up on release
const setupKeyButton = (id: string, key: Key) => {
    const btn = document.getElementById(id);
    if (btn) {
        btn.addEventListener("mousedown", async (e) => {
            e.preventDefault();
            await protocol.sendKeyDown(key, serial);
        });
        btn.addEventListener("mouseup", async (e) => {
            e.preventDefault();
            await protocol.sendKeyUp(key, serial);
        });
        btn.addEventListener("mouseleave", async () => {
            // Send key up if mouse leaves while button is pressed
            await protocol.sendKeyUp(key, serial);
        });
    }
};

const keyButtonIds: { [key in Key]: string } = {
    [Key.Up]: "keyUp",
    [Key.Left]: "keyLeft",
    [Key.Down]: "keyDown",
    [Key.Right]: "keyRight",
    [Key.Alt]: "keyAlt",
    [Key.Nav]: "keyNav",
    [Key.Play]: "keyPlay",
    [Key.Edit]: "keyEdit",
    [Key.Enter]: "keyEnter"
};

// Raw key code reported by the device -> keypad button that should light up.
// The device's key codes don't line up with the Key enum, so remap them here.
const highlightMap: { [code: number]: Key } = {
    0: Key.Left,
    1: Key.Down,
    2: Key.Right,
    3: Key.Up,
    4: Key.Alt,
    5: Key.Edit,
    6: Key.Enter,
    7: Key.Nav,
    8: Key.Play
};

// Highlight keypad buttons according to the key states reported by the device
screen.onKeyStateChange = (key, state) => {
    const target = highlightMap[key];
    if (target === undefined) return;
    const btn = document.getElementById(keyButtonIds[target]);
    btn?.classList.toggle("pressed", state === KeyState.Down);
};

setupKeyButton("keyUp", Key.Up);
setupKeyButton("keyLeft", Key.Left);
setupKeyButton("keyDown", Key.Down);
setupKeyButton("keyRight", Key.Right);
setupKeyButton("keyAlt", Key.Alt);
setupKeyButton("keyNav", Key.Nav);
setupKeyButton("keyPlay", Key.Play);
setupKeyButton("keyEdit", Key.Edit);
setupKeyButton("keyEnter", Key.Enter);

renderer.setScaleMode("fit");
attachRendererHotkeys(renderer);

function frame() {
    renderer.render();
    audioMeterBar.style.width = `${Math.round(audio.getLevel() * 100)}%`;
    requestAnimationFrame(frame);
}

frame();

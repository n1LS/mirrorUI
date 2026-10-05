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
import { Key, KeyState } from "./types";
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

connectButton.addEventListener("click", async () =>{
    await serial.connect(data => protocol.push(data));
    connectButton.textContent = "Connected";
    connectButton.disabled = true;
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
    "g": Key.Enter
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

// Highlight keypad buttons according to the key states reported by the device
screen.onKeyStateChange = (key, state) => {
    const btn = document.getElementById(keyButtonIds[key]);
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

attachRendererHotkeys(renderer);

function frame() {
    renderer.render();
    requestAnimationFrame(frame);
}

frame();

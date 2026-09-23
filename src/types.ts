/*
 * SPDX-License-Identifier: BSD-3-Clause
 *
 * Copyright (c) 2026 nILS Podewski
 *
 * This file is part of copingTracker/mirrorUI
 */

export interface Cell
{
    character: number;
    font: number;
    color: number;
}

export enum CommandType
{
    Palette = 0,
    Data = 1,
    Key = 2,
    Rect = 3,
}

export enum Key
{
    Up = 0x01,
    Left = 0x02,
    Down = 0x03,
    Right = 0x04,
    Alt = 0x05,
    Nav = 0x06,
    Play = 0x07,
    Edit = 0x08,
    Enter = 0x09
}

export enum KeyState
{
    Down = 0x00,
    Up = 0x01
}

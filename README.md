# SngxNES · 红白机

Scripting 内的 NES 红白机模拟器（WebView 全屏，零 Pro 功能）：
虚拟手柄（方向键 + A/B + START/SELECT）、声音，
内置《Light From Within Demo》（作者 Atarath 免费放出的试玩版），
并可载入自己的 .nes / .zip 游戏文件游玩。

## 一键导入

[导入到 Scripting](https://scripting.fun/import_scripts?urls=[https://github.com/sngxpro3/sngxnes/releases/latest/download/SngxNES.scripting])

也可以下载 Release 里的 `SngxNES.scripting` 手动导入。

## 模拟器核心

[JSNES](https://github.com/bfirsh/jsnes)（Apache-2.0），`build.py` 将核心与
ROM 内联为单文件 HTML（`game-html.ts`）。

## Mapper 支持

在 JSNES 原生 22 种基础上，少年歌行补写了 Mapper 30（UNROM 512）与
`mappers-extra.js`（VRC2/3/4/6/7、Namco 163、Tengen RAMBO-1、FME-7、
GTROM、Irem/Jaleco/Sunsoft/Taito、外星科技克隆芯片 252/253 等），
共支持 80 种卡带类型。
扩展音频通道（VRC6/VRC7/N163/FME-7）暂不发声，游戏本体可正常运行。

## 说明

- 本仓库不包含任何商业游戏 ROM；内置游戏为作者免费放出的试玩版。
- 载入的游戏文件仅在本机运行，不上传。

作者：少年歌行

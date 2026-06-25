#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 ComfyUI 自定义节点包 (V3)

提供 Ideogram4 画布功能的核心节点：
- Ideogram4Canvas: 画布提示词构建（与 JS 前端画布联动）

JS 前端画布通过 WEB_DIRECTORY 自动加载。
"""

from comfy_api.latest import ComfyExtension
from .nodes.ideogram4_caption_builder import Ideogram4CanvasNode


class Ideogram4Extension(ComfyExtension):
    """Ideogram4 扩展入口（V3）"""

    async def get_node_list(self) -> list:
        return [Ideogram4CanvasNode]


async def comfy_entrypoint() -> Ideogram4Extension:
    """ComfyUI V3 扩展入口点"""
    return Ideogram4Extension()


# 告诉 ComfyUI 加载 web 目录下的 JS 文件（V1/V3 兼容）
WEB_DIRECTORY = "./web"

__all__ = [
    "comfy_entrypoint",
    "WEB_DIRECTORY",
]

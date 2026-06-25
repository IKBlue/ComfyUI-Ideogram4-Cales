#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 ComfyUI 自定义节点包 - 笨笨伊德版

提供 Ideogram4 画布功能的核心节点：
- Ideogram4Canvas: 画布提示词构建（与 JS 前端画布联动）
- Ideogram4Element: 画布元素节点（支持链式串联）

JS 前端画布通过 WEB_DIRECTORY 自动加载。
"""

import os

# 告诉 ComfyUI 加载 web 目录下的 JS 文件
WEB_DIRECTORY = "./web"

# 导入节点类
from .nodes.ideogram4_caption_builder import Ideogram4CanvasNode
from .nodes.ideogram4_element import Ideogram4Element

# 节点类映射（ComfyUI 通过此字典注册节点）
NODE_CLASS_MAPPINGS = {
    "Ideogram4Canvas": Ideogram4CanvasNode,
    "Ideogram4Element": Ideogram4Element,
}

# 节点显示名称映射（在 ComfyUI 菜单中显示的名称）
NODE_DISPLAY_NAME_MAPPINGS = {
    "Ideogram4Canvas": "Ideogram4 画布",
    "Ideogram4Element": "Ideogram4 元素",
}

# 节点描述（可选，在节点帮助信息中显示）
NODE_DESCRIPTIONS = {
    "Ideogram4Canvas": "接收 JS 前端画布数据，构建 Ideogram4 JSON 结构化提示词。输出 caption_json 可直接连接到 CLIPTextEncode。",
    "Ideogram4Element": "创建单个画布元素（obj/text），支持通过 elements_in 串联多个元素。",
}

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]

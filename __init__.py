#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 ComfyUI 自定义节点包 - 笨笨伊德版

提供 Ideogram4 画布功能的完整 ComfyUI 节点套件：
- Ideogram4Canvas: 画布提示词构建（与 JS 前端画布联动）
- Ideogram4Element: 画布元素节点（支持链式串联）
- Ideogram4PromptExpander: LLM 提示词扩展
- Ideogram4Generate: 图像生成（注入 Ideogram4 工作流）

JS 前端画布通过 WEB_DIRECTORY 自动加载。
"""

import os

# 告诉 ComfyUI 加载 web 目录下的 JS 文件
WEB_DIRECTORY = "./web"

# 导入节点类
from .nodes.ideogram4_caption_builder import Ideogram4CanvasNode
from .nodes.ideogram4_element import Ideogram4Element
from .nodes.ideogram4_prompt_expander import Ideogram4PromptExpander
from .nodes.ideogram4_generate import Ideogram4Generate

# 节点类映射（ComfyUI 通过此字典注册节点）
NODE_CLASS_MAPPINGS = {
    "Ideogram4Canvas": Ideogram4CanvasNode,
    "Ideogram4Element": Ideogram4Element,
    "Ideogram4PromptExpander": Ideogram4PromptExpander,
    "Ideogram4Generate": Ideogram4Generate,
}

# 节点显示名称映射（在 ComfyUI 菜单中显示的名称）
NODE_DISPLAY_NAME_MAPPINGS = {
    "Ideogram4Canvas": "Ideogram4 \u753b\u5e03",
    "Ideogram4Element": "Ideogram4 \u5143\u7d20",
    "Ideogram4PromptExpander": "Ideogram4 LLM \u6269\u5c55",
    "Ideogram4Generate": "Ideogram4 \u751f\u6210",
}

# 节点描述（可选，在节点帮助信息中显示）
NODE_DESCRIPTIONS = {
    "Ideogram4Canvas": "\u63a5\u6536 JS \u524d\u7aef\u753b\u5e03\u6570\u636e\uff0c\u6784\u5efa Ideogram4 JSON \u7ed3\u6784\u5316\u63d0\u793a\u8bcd\u3002\u8f93\u51fa caption_json \u53ef\u76f4\u63a5\u8fde\u63a5\u5230 CLIPTextEncode\u3002",
    "Ideogram4Element": "\u521b\u5efa\u5355\u4e2a\u753b\u5e03\u5143\u7d20\uff08obj/text\uff09\uff0c\u652f\u6301\u901a\u8fc7 elements_in \u4e32\u8054\u591a\u4e2a\u5143\u7d20\u3002",
    "Ideogram4PromptExpander": "\u8c03\u7528 LLM \u5c06\u7528\u6237\u7b80\u77ed\u63cf\u8ff0\u6269\u5c55\u4e3a\u5b8c\u6574\u7684 Ideogram4 JSON \u63d0\u793a\u8bcd\u3002\u81ea\u52a8\u8bfb\u53d6\u9879\u76ee api_config.json \u914d\u7f6e\u3002",
    "Ideogram4Generate": "\u5c06 JSON \u63d0\u793a\u8bcd\u6ce8\u5165 Ideogram4 \u5de5\u4f5c\u6d41\u5e76\u6267\u884c\u751f\u6210\u3002\u8f93\u51fa\u6807\u51c6 IMAGE \u7c7b\u578b\u3002",
}

__all__ = [
    "NODE_CLASS_MAPPINGS",
    "NODE_DISPLAY_NAME_MAPPINGS",
    "WEB_DIRECTORY",
]

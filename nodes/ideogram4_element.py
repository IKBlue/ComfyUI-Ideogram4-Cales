#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 画布元素节点

创建单个画布元素（obj 或 text），支持链式串联多个元素。
每个元素包含 type、bbox、desc、text、color_palette 等字段。
"""

import json


def _parse_hex_palette(s):
    """解析 hex 字符串为合法 #RRGGBB 列表。"""
    result = []
    if not s:
        return result
    if isinstance(s, list):
        s = ','.join(str(v) for v in s)
    for tok in str(s).replace('\uff0c', ',').replace(' ', ',').replace('\n', ',').split(','):
        t = tok.strip()
        if not t:
            continue
        if not t.startswith('#'):
            t = '#' + t
        if len(t) == 7:
            try:
                int(t[1:], 16)
                result.append(t.upper())
            except ValueError:
                pass
    return result[:5]


class Ideogram4Element:
    """
    Ideogram4 画布元素节点

    创建一个画布元素（obj 或 text），输出 JSON 字符串。
    支持通过 elements_in 输入串联多个元素。
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "element_type": (["obj", "text"],),
                "description": ("STRING", {
                    "default": "",
                    "multiline": True,
                    "dynamicPrompts": False,
                }),
                "bbox_ymin": ("INT", {"default": 0, "min": 0, "max": 1000, "step": 1}),
                "bbox_xmin": ("INT", {"default": 0, "min": 0, "max": 1000, "step": 1}),
                "bbox_ymax": ("INT", {"default": 500, "min": 0, "max": 1000, "step": 1}),
                "bbox_xmax": ("INT", {"default": 500, "min": 0, "max": 1000, "step": 1}),
            },
            "optional": {
                "text_content": ("STRING", {
                    "default": "",
                    "multiline": False,
                    "dynamicPrompts": False,
                }),
                "color_palette": ("STRING", {
                    "default": "",
                    "multiline": False,
                    "dynamicPrompts": False,
                    "placeholder": "#FF0000, #00FF00, #0000FF",
                }),
                "elements_in": ("STRING", {
                    "default": "[]",
                    "multiline": False,
                    "dynamicPrompts": False,
                    "forceInput": True,
                }),
            },
        }

    RETURN_TYPES = ("STRING",)
    RETURN_NAMES = ("elements_json",)
    FUNCTION = "build_element"
    CATEGORY = "Ideogram4"
    OUTPUT_NODE = False

    def build_element(self, element_type, description, bbox_ymin, bbox_xmin, bbox_ymax, bbox_xmax,
                      text_content="", color_palette="", elements_in="[]"):
        """构建单个元素并追加到元素列表"""
        # 解析已有元素列表
        try:
            elements = json.loads(elements_in) if isinstance(elements_in, str) else elements_in
            if not isinstance(elements, list):
                elements = []
        except (json.JSONDecodeError, TypeError):
            elements = []

        # 构建当前元素
        elem = {
            "type": element_type,
            "bbox": [int(bbox_ymin), int(bbox_xmin), int(bbox_ymax), int(bbox_xmax)],
            "desc": str(description).strip(),
        }

        # 文本类型添加 text 字段
        if element_type == "text":
            elem["text"] = str(text_content).strip()

        # 色板
        palette = _parse_hex_palette(color_palette)
        if palette:
            elem["color_palette"] = palette

        # 追加到列表
        elements.append(elem)

        return (json.dumps(elements, ensure_ascii=False),)

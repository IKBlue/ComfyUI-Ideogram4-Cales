#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 画布提示词构建节点

接收 JS 前端画布传入的 JSON 数据，构建 Ideogram4 JSON 结构化提示词。
遵循 KJNodes Ideogram4PromptBuilder 的 schema。
"""

import json
import re


# ============================================================
# 工具函数（从项目 multi_element.py 提取）
# ============================================================

def _round64(n):
    """四舍五入到 64 的倍数（Ideogram4 内部实际像素步长）。"""
    try:
        n = int(n)
    except (TypeError, ValueError):
        return 64
    return max(64, round(n / 64) * 64)


def _dimensions_for_ratio(rw, rh, tier='1K'):
    """根据比例和档位计算像素宽高（对齐 64 倍数）。"""
    SIZE_TIERS = {'1K': 1024, '2K': 2048}
    long_edge = SIZE_TIERS.get(tier, 1024)
    rw, rh = max(1, int(rw)), max(1, int(rh))
    if rw >= rh:
        return _round64(long_edge), _round64(long_edge * rh / rw)
    return _round64(long_edge * rw / rh), _round64(long_edge)


def _norm_bbox(box):
    """
    将归一化坐标 {x, y, w, h}（0-1）转换为 0-1000 网格的 [ymin, xmin, ymax, xmax]。
    如果输入已经是 0-1000 范围则直接使用。
    """
    def c(v):
        return max(0, min(1000, round(v * 1000)))

    # 支持两种格式：
    # 1. {x, y, w, h} 归一化 0-1
    # 2. {ymin, xmin, ymax, xmax} 0-1000
    if 'x' in box and 'y' in box and 'w' in box and 'h' in box:
        x, y = box.get('x', 0), box.get('y', 0)
        bw, bh = box.get('w', 0), box.get('h', 0)
        ymin, xmin, ymax, xmax = c(y), c(x), c(y + bh), c(x + bw)
    elif 'ymin' in box or 'xmin' in box:
        ymin = int(box.get('ymin', 0))
        xmin = int(box.get('xmin', 0))
        ymax = int(box.get('ymax', 0))
        xmax = int(box.get('xmax', 0))
        # 如果值大于 1，说明已经是 0-1000 范围
        if max(ymin, xmin, ymax, xmax) <= 1:
            ymin, xmin, ymax, xmax = c(ymin), c(xmin), c(ymax), c(xmax)
    else:
        return [0, 0, 0, 0]

    if ymin > ymax:
        ymin, ymax = ymax, ymin
    if xmin > xmax:
        xmin, xmax = xmax, xmin
    return [ymin, xmin, ymax, xmax]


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


def build_caption(data):
    """
    根据画布数据构建 Ideogram4 JSON caption。

    Args:
        data (dict): 画布数据，包含以下字段：
            - aspect_ratio: 宽高比字符串，如 "1:1", "16:9"
            - size_tier: 尺寸档位 "1K" / "2K"
            - high_level_description: 整体描述
            - style: 风格类型 "none" / "photo" / "art_style"
            - aesthetics: 美学标签
            - lighting: 光照标签
            - medium: 媒介标签
            - photo: 照片参数
            - art_style: 艺术风格参数
            - color_palette: 色板
            - background: 背景描述
            - elements: 元素列表

    Returns:
        tuple: (caption_json_str, width, height)
    """
    # 解析宽高
    ratio = data.get('aspect_ratio', '1:1')
    size_tier = data.get('size_tier', '1K')

    # 解析比例
    m = re.match(r'^(\d+)\s*[:xX]\s*(\d+)$', str(ratio).replace('\uff1a', ':'))
    if m:
        rw, rh = int(m.group(1)), int(m.group(2))
    else:
        rw, rh = 1, 1

    width, height = _dimensions_for_ratio(rw, rh, size_tier)

    # 构建 caption
    cap = {'aspect_ratio': f"{width}:{height}"}

    # 整体描述
    hld = str(data.get('high_level_description') or '').strip()
    if hld:
        cap['high_level_description'] = hld

    # 风格描述
    style = data.get('style', 'none')
    aesthetics = str(data.get('aesthetics') or '').strip()
    lighting = str(data.get('lighting') or '').strip()
    medium = str(data.get('medium') or '').strip()
    photo = str(data.get('photo') or '').strip()
    art_style = str(data.get('art_style') or '').strip()
    palette = _parse_hex_palette(data.get('color_palette', ''))

    sd = {'aesthetics': aesthetics, 'lighting': lighting}
    if style == 'photo':
        sd['photo'] = photo
        sd['medium'] = medium
    elif style == 'art_style':
        sd['medium'] = medium
        sd['art_style'] = art_style
    else:
        sd['medium'] = medium

    if palette:
        sd['color_palette'] = palette

    # 只有当至少一个字段非空时才输出 style_description
    has_style = any([aesthetics, lighting, medium, photo, art_style, palette])
    if has_style:
        cap['style_description'] = sd

    # 构建元素列表
    elements = []
    raw_elements = data.get('elements', [])
    if isinstance(raw_elements, str):
        try:
            raw_elements = json.loads(raw_elements)
        except (json.JSONDecodeError, TypeError):
            raw_elements = []

    for box in raw_elements:
        etype = 'text' if box.get('type') == 'text' else 'obj'
        elem = {'type': etype, 'bbox': _norm_bbox(box)}
        if etype == 'text':
            elem['text'] = str(box.get('text', ''))
        elem['desc'] = str(box.get('desc', ''))
        elem_palette = _parse_hex_palette(box.get('palette', ''))
        if elem_palette:
            elem['color_palette'] = elem_palette
        elements.append(elem)

    background = str(data.get('background') or '').strip()
    cap['compositional_deconstruction'] = {
        'background': background,
        'elements': elements,
    }

    return json.dumps(cap, ensure_ascii=False, indent=2), width, height


# ============================================================
# ComfyUI 节点类
# ============================================================

class Ideogram4CanvasNode:
    """
    Ideogram4 画布提示词构建节点

    接收 JS 前端画布传入的 JSON 数据，构建 Ideogram4 JSON 结构化提示词。
    输出 caption_json 可直接连接到 CLIPTextEncode 节点。
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "canvas_data": ("STRING", {
                    "default": "{}",
                    "multiline": True,
                    "dynamicPrompts": False,
                }),
            },
            "optional": {
                "aspect_ratio": ("STRING", {"default": "1:1"}),
                "size_tier": (["1K", "2K"],),
                "quality": (["Quality", "Default", "Turbo"],),
            },
            "hidden": {
                "unique_id": "UNIQUE_ID",
            },
        }

    RETURN_TYPES = ("STRING", "INT", "INT")
    RETURN_NAMES = ("caption_json", "width", "height")
    FUNCTION = "build"
    CATEGORY = "Ideogram4"
    OUTPUT_NODE = False

    def build(self, canvas_data, aspect_ratio="1:1", size_tier="1K", quality="Default", unique_id=None):
        """构建 Ideogram4 JSON caption"""
        try:
            data = json.loads(canvas_data) if isinstance(canvas_data, str) else canvas_data
        except (json.JSONDecodeError, TypeError):
            data = {}

        # 如果 canvas_data 中有 aspect_ratio/size_tier，优先使用
        if 'aspect_ratio' not in data or not data['aspect_ratio']:
            data['aspect_ratio'] = aspect_ratio
        if 'size_tier' not in data or not data['size_tier']:
            data['size_tier'] = size_tier

        caption_json, width, height = build_caption(data)

        return (caption_json, width, height)

#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 画布提示词构建节点 (V3)

接收 JS 前端画布传入的 JSON 数据，构建 Ideogram4 JSON 结构化提示词。
遵循 KJNodes Ideogram4PromptBuilder 的 schema。
"""

import json
import re

from comfy_api.latest import io, ui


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
    # 支持数组格式 [ymin, xmin, ymax, xmax]
    if isinstance(box, (list, tuple)) and len(box) == 4:
        ymin, xmin, ymax, xmax = int(box[0]), int(box[1]), int(box[2]), int(box[3])
        # 如果值 <= 1，说明是归一化坐标需要转换
        if max(ymin, xmin, ymax, xmax) <= 1:
            ymin, xmin, ymax, xmax = c(ymin), c(xmin), c(ymax), c(xmax)
    elif 'x' in box and 'y' in box and 'w' in box and 'h' in box:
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

    # ---- 支持两种输入结构 ----
    # 1. 扁平结构（兼容旧版）: data['aesthetics'], data['elements'], data['background']
    # 2. 嵌套结构（JS buildCaption 输出）: data['style_description']['aesthetics'],
    #    data['compositional_deconstruction']['elements'],
    #    data['compositional_deconstruction']['background']

    # 风格描述 - 优先从 style_description 嵌套读取，退化到扁平 key
    sd_input = data.get('style_description') or {}
    style = data.get('style', 'none')
    aesthetics = str(sd_input.get('aesthetics') or data.get('aesthetics') or '').strip()
    lighting = str(sd_input.get('lighting') or data.get('lighting') or '').strip()
    medium = str(sd_input.get('medium') or data.get('medium') or '').strip()
    photo = str(sd_input.get('photo') or data.get('photo') or '').strip()
    art_style = str(sd_input.get('art_style') or data.get('art_style') or '').strip()
    palette_input = data.get('color_palette') or sd_input.get('color_palette') or ''
    palette = _parse_hex_palette(palette_input)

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

    # ---- 从 compositional_deconstruction 或扁平 key 读取 background/elements ----
    cd_input = data.get('compositional_deconstruction') or {}
    background = str(cd_input.get('background') or data.get('background') or '').strip()

    # 构建元素列表
    elements = []
    raw_elements = cd_input.get('elements') or data.get('elements', [])
    if isinstance(raw_elements, str):
        try:
            raw_elements = json.loads(raw_elements)
        except (json.JSONDecodeError, TypeError):
            raw_elements = []

    for box in raw_elements:
        etype = 'text' if box.get('type') == 'text' else 'obj'
        # box 可能是 {'type': 'obj', 'bbox': [ymin, xmin, ymax, xmax], 'desc': '...'}
        # 需要提取 bbox 数组传给 _norm_bbox
        bbox_raw = box.get('bbox', [0, 0, 0, 0])
        elem = {'type': etype, 'bbox': _norm_bbox(bbox_raw)}
        if etype == 'text':
            elem['text'] = str(box.get('text', ''))
        elem['desc'] = str(box.get('desc', ''))
        elem_palette = _parse_hex_palette(box.get('palette', ''))
        if elem_palette:
            elem['color_palette'] = elem_palette
        elements.append(elem)

    cap['compositional_deconstruction'] = {
        'background': background,
        'elements': elements,
    }

    return json.dumps(cap, ensure_ascii=False, indent=2), width, height


# ============================================================
# ComfyUI 节点类
# ============================================================

class Ideogram4CanvasNode(io.ComfyNode):
    """
    Ideogram4 画布提示词构建节点 (V3)

    接收 JS 前端画布传入的 JSON 数据，构建 Ideogram4 JSON 结构化提示词。
    输出 caption_json 可直接连接到 CLIPTextEncode 节点。
    """

    @classmethod
    def define_schema(cls) -> io.Schema:
        return io.Schema(
            node_id="Ideogram4Canvas",
            display_name="Ideogram4 画布",
            category="Ideogram4",
            description="接收 JS 前端画布数据，构建 Ideogram4 JSON 结构化提示词。输出 caption_json 可直接连接到 CLIPTextEncode。",
            inputs=[
                io.String.Input("canvas_data", multiline=True, default="{}", dynamic_prompts=False),
                io.String.Input("aspect_ratio", optional=True, default="1:1"),
                io.Combo.Input("size_tier", options=["1K", "2K"], optional=True, default="1K"),
                io.Combo.Input("quality", options=["Quality", "Default", "Turbo"], optional=True, default="Quality"),
            ],
            outputs=[
                io.String.Output("caption_json", display_name="caption_json"),
                io.Int.Output("width", display_name="width"),
                io.Int.Output("height", display_name="height"),
            ],
            hidden=[io.Hidden.unique_id],
        )

    @classmethod
    def execute(cls, canvas_data, aspect_ratio="1:1", size_tier="1K", quality="Default", unique_id=None) -> io.NodeOutput:
        """构建 Ideogram4 JSON caption"""
        try:
            data = json.loads(canvas_data) if isinstance(canvas_data, str) else canvas_data
            print(f"[Ideogram4Canvas] JSON 解析成功，data 类型: {type(data).__name__}")
            if isinstance(data, dict):
                print(f"[Ideogram4Canvas] data 包含的键: {list(data.keys())}")
        except (json.JSONDecodeError, TypeError) as e:
            print(f"[Ideogram4Canvas] JSON 解析失败! 错误: {e}")
            print(f"[Ideogram4Canvas] canvas_data 原始值: {canvas_data!r}")
            data = {}

        # 如果 canvas_data 中有 aspect_ratio/size_tier，优先使用
        if 'aspect_ratio' not in data or not data['aspect_ratio']:
            data['aspect_ratio'] = aspect_ratio
            print(f"[Ideogram4Canvas] 使用 fallback aspect_ratio: {aspect_ratio}")
        if 'size_tier' not in data or not data['size_tier']:
            data['size_tier'] = size_tier
            print(f"[Ideogram4Canvas] 使用 fallback size_tier: {size_tier}")

        caption_json, width, height = build_caption(data)


        return io.NodeOutput(caption_json, width, height)

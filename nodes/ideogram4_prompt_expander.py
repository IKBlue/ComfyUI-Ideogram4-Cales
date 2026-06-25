#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 LLM 提示词扩展节点

调用 LLM 将用户简短描述扩展为完整的 Ideogram4 JSON 结构化提示词。
支持读取项目的 api_config.json 配置，也支持直接在节点中配置 API。
"""

import json
import re
import os
import asyncio


# ============================================================
# LLM 调用工具（自包含，不依赖项目核心模块）
# ============================================================

def _find_project_config():
    """
    尝试查找项目的 api_config.json 配置文件。
    从当前节点文件位置向上查找，定位到项目根目录。
    """
    # 当前文件路径: comfyui/ComfyUI/custom_nodes/ComfyUI-Ideogram4-BenBen/nodes/...
    current = os.path.dirname(os.path.abspath(__file__))
    # 向上查找项目根目录（包含 config/api_config.json 的目录）
    for _ in range(10):
        config_path = os.path.join(current, 'config', 'api_config.json')
        if os.path.exists(config_path):
            return config_path
        parent = os.path.dirname(current)
        if parent == current:
            break
        current = parent
    return None


def _load_api_config():
    """加载 API 配置"""
    config_path = _find_project_config()
    if config_path:
        try:
            with open(config_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            if 'configs' in data:
                for cfg in data['configs']:
                    if cfg.get('is_active'):
                        return cfg
        except Exception:
            pass
    return {}


def _call_llm_sync(prompt, system_prompt=None, api_key=None, base_url=None, model=None, temperature=1.0, max_tokens=4096):
    """
    同步调用 LLM（内部使用 asyncio）。
    """
    import requests as req

    # 如果没有提供配置，尝试从项目配置加载
    if not api_key or not base_url or not model:
        cfg = _load_api_config()
        api_key = api_key or cfg.get('api_key', '')
        base_url = base_url or cfg.get('base_url', '')
        model = model or cfg.get('model', '')
        provider = cfg.get('provider', 'OpenAI')
    else:
        provider = 'OpenAI'

    if not base_url:
        base_url = 'https://api.openai.com/v1'
    if not model:
        model = 'gpt-4o-mini'

    # Ollama 特殊处理
    is_ollama = provider in ('Ollama', 'Ollama (本地)')

    headers = {'Content-Type': 'application/json'}
    if not is_ollama and api_key:
        headers['Authorization'] = f'Bearer {api_key}'

    if is_ollama:
        messages = []
        if system_prompt:
            messages.append({'role': 'system', 'content': system_prompt})
        messages.append({'role': 'user', 'content': prompt})
        payload = {
            'model': model,
            'messages': messages,
            'options': {'temperature': temperature, 'num_predict': max_tokens},
            'stream': False,
        }
        url = f"{base_url.rstrip('/')}/api/chat"
    else:
        messages = []
        if system_prompt:
            messages.append({'role': 'system', 'content': system_prompt})
        messages.append({'role': 'user', 'content': prompt})
        payload = {
            'model': model,
            'messages': messages,
            'temperature': temperature,
            'max_tokens': max_tokens,
        }
        url = f"{base_url.rstrip('/')}/chat/completions"

    try:
        response = req.post(url, headers=headers, json=payload, timeout=120)
        if response.status_code != 200:
            return f"[LLM Error] HTTP {response.status_code}: {response.text[:200]}"

        data = response.json()
        if is_ollama:
            return data.get('message', {}).get('content', '')
        else:
            return data['choices'][0]['message']['content']
    except Exception as e:
        return f"[LLM Error] {str(e)}"


def _clean_llm_json(text):
    """清理 LLM 返回的 JSON 文本"""
    cleaned = (text or '').strip()
    if not cleaned:
        return ''
    cleaned = re.sub(r'^```(?:json)?\s*\n?', '', cleaned)
    cleaned = re.sub(r'\n?\s*```\s*$', '', cleaned)
    first_brace = cleaned.find('{')
    last_brace = cleaned.rfind('}')
    if first_brace != -1 and last_brace != -1 and last_brace > first_brace:
        cleaned = cleaned[first_brace:last_brace + 1]
    cleaned = re.sub(r',\s*([}\]])', r'\1', cleaned)
    return cleaned.strip()


# 默认系统提示词模板
DEFAULT_SYSTEM_PROMPT = """You are an expert Ideogram 4 prompt engineer. Your job is to generate a structured JSON caption for image generation based on the user's idea.

The JSON caption must follow this schema:
{
  "aspect_ratio": "WIDTH:HEIGHT",
  "high_level_description": "Overall scene description",
  "style_description": {
    "aesthetics": "visual mood/style",
    "lighting": "lighting description",
    "medium": "art medium (e.g. photograph, illustration, oil painting)",
    "photo": "camera/lens details (only for photo style)",
    "art_style": "specific art style (only for art_style mode)",
    "color_palette": ["#HEX1", "#HEX2", ...]
  },
  "compositional_deconstruction": {
    "background": "background description",
    "elements": [
      {
        "type": "obj or text",
        "bbox": [ymin, xmin, ymax, xmax],
        "desc": "element description",
        "text": "text content (only for text type)",
        "color_palette": ["#HEX1", ...]
      }
    ]
  }
}

Rules:
- bbox values are in 0-1000 grid coordinates
- Use rich, descriptive language for all fields
- Keep aesthetics, lighting, medium concise (short phrases)
- Generate reasonable bbox positions that create a balanced composition
- Output ONLY the JSON, no explanations"""


class Ideogram4PromptExpander:
    """
    Ideogram4 LLM 提示词扩展节点

    调用 LLM 将用户简短描述扩展为完整的 Ideogram4 JSON 结构化提示词。
    自动读取项目的 api_config.json 配置。
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "user_prompt": ("STRING", {
                    "default": "",
                    "multiline": True,
                    "dynamicPrompts": False,
                }),
            },
            "optional": {
                "aspect_ratio": ("STRING", {"default": "1:1"}),
                "width": ("INT", {"default": 1024, "min": 64, "max": 4096, "step": 64}),
                "height": ("INT", {"default": 1024, "min": 64, "max": 4096, "step": 64}),
                "style": (["none", "photo", "art_style"],),
                "temperature": ("FLOAT", {"default": 1.0, "min": 0.0, "max": 2.0, "step": 0.1}),
                "custom_system_prompt": ("STRING", {
                    "default": "",
                    "multiline": True,
                    "dynamicPrompts": False,
                    "placeholder": "留空使用默认系统提示词",
                }),
                "api_key_override": ("STRING", {
                    "default": "",
                    "multiline": False,
                    "dynamicPrompts": False,
                    "placeholder": "留空使用项目配置",
                }),
                "base_url_override": ("STRING", {
                    "default": "",
                    "multiline": False,
                    "dynamicPrompts": False,
                    "placeholder": "留空使用项目配置",
                }),
                "model_override": ("STRING", {
                    "default": "",
                    "multiline": False,
                    "dynamicPrompts": False,
                    "placeholder": "留空使用项目配置",
                }),
            },
        }

    RETURN_TYPES = ("STRING", "STRING")
    RETURN_NAMES = ("caption_json", "raw_text")
    FUNCTION = "expand"
    CATEGORY = "Ideogram4"
    OUTPUT_NODE = False

    def expand(self, user_prompt, aspect_ratio="1:1", width=1024, height=1024,
               style="none", temperature=1.0, custom_system_prompt="",
               api_key_override="", base_url_override="", model_override=""):
        """调用 LLM 扩展提示词"""
        if not user_prompt or not user_prompt.strip():
            return ("{}", "")

        # 构建用户消息
        user_message = (
            f"Please generate the JSON caption for the user idea below.\n\n"
            f"TARGET IMAGE ASPECT RATIO: {width}:{height} (width:height).\n"
            f"STYLE MODE: {style}\n"
            f"User idea: {user_prompt.strip()}"
        )

        # 系统提示词
        system_prompt = custom_system_prompt.strip() if custom_system_prompt and custom_system_prompt.strip() else DEFAULT_SYSTEM_PROMPT

        # API 配置覆盖
        api_key = api_key_override.strip() if api_key_override and api_key_override.strip() else None
        base_url = base_url_override.strip() if base_url_override and base_url_override.strip() else None
        model = model_override.strip() if model_override and model_override.strip() else None

        # 调用 LLM
        raw_text = _call_llm_sync(
            prompt=user_message,
            system_prompt=system_prompt,
            api_key=api_key,
            base_url=base_url,
            model=model,
            temperature=temperature,
        )

        # 清理 JSON
        caption_json = _clean_llm_json(raw_text)

        # 验证 JSON 有效性
        try:
            json.loads(caption_json)
        except (json.JSONDecodeError, TypeError):
            # 如果 JSON 无效，返回原始文本并附带警告
            caption_json = json.dumps({"error": "LLM 返回的内容不是有效的 JSON", "raw": raw_text[:500]}, ensure_ascii=False)

        return (caption_json, raw_text)

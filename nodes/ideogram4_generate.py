#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ideogram4 图像生成节点

将 JSON 提示词注入 Ideogram4 工作流并执行生成。
输出标准 ComfyUI IMAGE 类型，可直接连接到预览/保存节点。
"""

import json
import os
import random
import time
import numpy as np
from PIL import Image


class Ideogram4Generate:
    """
    Ideogram4 图像生成节点

    将 JSON caption 注入 Ideogram4 工作流，执行 ComfyUI 生成流程。
    输出标准 IMAGE 类型供预览或保存。
    """

    @classmethod
    def INPUT_TYPES(cls):
        return {
            "required": {
                "caption_json": ("STRING", {
                    "default": "",
                    "multiline": True,
                    "dynamicPrompts": False,
                    "forceInput": True,
                }),
                "width": ("INT", {"default": 1024, "min": 64, "max": 4096, "step": 64}),
                "height": ("INT", {"default": 1024, "min": 64, "max": 4096, "step": 64}),
                "quality": (["Quality", "Default", "Turbo"],),
                "seed": ("INT", {"default": 0, "min": 0, "max": 0xFFFFFFFF, "step": 1}),
            },
            "optional": {
                "workflow_path": ("STRING", {
                    "default": "config/api/ideogram4/ideogram4-基础版.json",
                    "multiline": False,
                    "dynamicPrompts": False,
                }),
                "comfyui_url": ("STRING", {
                    "default": "http://127.0.0.1:8188",
                    "multiline": False,
                    "dynamicPrompts": False,
                }),
                "timeout": ("INT", {"default": 300, "min": 30, "max": 3600, "step": 10}),
            },
        }

    RETURN_TYPES = ("IMAGE", "STRING", "STRING")
    RETURN_NAMES = ("image", "filename", "prompt_id")
    FUNCTION = "generate"
    CATEGORY = "Ideogram4"
    OUTPUT_NODE = True

    def generate(self, caption_json, width, height, quality, seed,
                 workflow_path="config/api/ideogram4/ideogram4-基础版.json",
                 comfyui_url="http://127.0.0.1:8188",
                 timeout=300):
        """执行 Ideogram4 工作流生成图像"""
        import requests as req

        # 如果没有提供 caption，使用空 JSON
        if not caption_json or not caption_json.strip():
            caption_json = "{}"

        # 验证 caption JSON
        try:
            caption_data = json.loads(caption_json)
        except (json.JSONDecodeError, TypeError):
            caption_data = {}

        # 重新序列化为格式化 JSON（确保工作流节点能正确解析）
        formatted_caption = json.dumps(caption_data, ensure_ascii=False, indent=2)

        # 随机种子
        if seed == 0:
            seed = random.randint(0, 0xFFFFFFFF)

        # 查找工作流文件
        # 尝试多种路径
        workflow_paths_to_try = [
            workflow_path,
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                         workflow_path),
            os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
                         'config', 'api', 'ideogram4', 'ideogram4-基础版.json'),
        ]

        workflow = None
        for wp in workflow_paths_to_try:
            if os.path.exists(wp):
                try:
                    with open(wp, 'r', encoding='utf-8') as f:
                        workflow = json.load(f)
                    break
                except Exception:
                    continue

        if workflow is None:
            # 如果找不到工作流文件，创建一个空的 IMAGE 输出
            # 这在节点首次添加时避免报错
            empty_img = np.zeros((height, width, 3), dtype=np.float32)
            return (empty_img, "", "")

        # 清理工作流（移除 _meta 字段）
        for node_id, node_data in workflow.items():
            if '_meta' in node_data:
                del node_data['_meta']

        # 注入参数到工作流
        # 节点 190: CLIPTextEncode - 提示词
        if '190' in workflow:
            workflow['190']['inputs']['text'] = formatted_caption

        # 节点 192: PrimitiveInt - 宽度
        if '192' in workflow:
            workflow['192']['inputs']['value'] = int(width)

        # 节点 193: PrimitiveInt - 高度
        if '193' in workflow:
            workflow['193']['inputs']['value'] = int(height)

        # 节点 206: CustomCombo - 质量控制
        if '206' in workflow:
            workflow['206']['inputs']['choice'] = quality

        # 节点 208: RandomNoise - 随机种子
        if '208' in workflow:
            workflow['208']['inputs']['noise_seed'] = seed

        # 发送工作流到 ComfyUI
        try:
            url = f"{comfyui_url.rstrip('/')}/api/prompt"
            payload = {"prompt": workflow}
            response = req.post(url, json=payload, timeout=30)

            if response.status_code != 200:
                # 返回空图像 + 错误信息
                empty_img = np.zeros((height, width, 3), dtype=np.float32)
                return (empty_img, "", f"Error: HTTP {response.status_code}")

            result = response.json()
            prompt_id = result.get('prompt_id', '')

            # 等待图片生成
            output_dir = self._find_output_dir(workflow_path)
            image_path = self._wait_for_image(output_dir, timeout, prompt_id, comfyui_url)

            if image_path and os.path.exists(image_path):
                # 加载图片为 ComfyUI IMAGE 格式
                img = Image.open(image_path).convert('RGB')
                img_array = np.array(img).astype(np.float32) / 255.0
                filename = os.path.basename(image_path)
                return (img_array, filename, prompt_id)
            else:
                empty_img = np.zeros((height, width, 3), dtype=np.float32)
                return (empty_img, "", f"Timeout: 生成超时 ({timeout}s)")

        except Exception as e:
            empty_img = np.zeros((height, width, 3), dtype=np.float32)
            return (empty_img, "", f"Error: {str(e)[:200]}")

    def _find_output_dir(self, workflow_path):
        """查找 ComfyUI 输出目录"""
        # 从项目根目录查找
        base = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
        candidates = [
            os.path.join(base, 'comfyui', 'ComfyUI', 'output'),
            os.path.join(base, 'output'),
            'comfyui/ComfyUI/output',
            'output',
        ]
        for c in candidates:
            if os.path.isdir(c):
                return c
        return 'output'

    def _wait_for_image(self, output_dir, timeout, prompt_id, comfyui_url):
        """等待新图片生成"""
        import requests as req

        start_time = time.time()
        previous_files = set()

        # 获取当前输出目录中的文件列表
        if os.path.isdir(output_dir):
            previous_files = set(os.listdir(output_dir))

        while time.time() - start_time < timeout:
            # 通过 API 检查历史
            try:
                resp = req.get(f"{comfyui_url.rstrip('/')}/history/{prompt_id}", timeout=5)
                if resp.status_code == 200:
                    history = resp.json()
                    if prompt_id in history:
                        outputs = history[prompt_id].get('outputs', {})
                        for node_id, node_output in outputs.items():
                            images = node_output.get('images', [])
                            if images:
                                img_info = images[0]
                                filename = img_info.get('filename', '')
                                subfolder = img_info.get('subfolder', '')
                                if subfolder:
                                    img_path = os.path.join(output_dir, subfolder, filename)
                                else:
                                    img_path = os.path.join(output_dir, filename)
                                if os.path.exists(img_path):
                                    return img_path
            except Exception:
                pass

            # 也检查文件系统
            if os.path.isdir(output_dir):
                current_files = set(os.listdir(output_dir))
                new_files = current_files - previous_files
                image_files = [f for f in new_files if f.lower().endswith(('.png', '.jpg', '.jpeg'))]
                if image_files:
                    # 验证图片完整性
                    img_path = os.path.join(output_dir, image_files[0])
                    try:
                        with Image.open(img_path) as im:
                            im.load()
                        return img_path
                    except Exception:
                        pass

            time.sleep(1)

        return None

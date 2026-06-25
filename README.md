# Ideogram4 Canvas — ComfyUI 自定义节点

## 项目概述

Ideogram4 Canvas 是一个 ComfyUI 自定义节点包，提供**可视化画布编辑器**和 **Ideogram4 JSON 结构化提示词构建**功能。

用户可以通过拖拽在画布上创建元素区域、设置画面参数，自动生成符合 Ideogram4 API 格式的 JSON 提示词，并传递给下游节点进行图像生成。

---

## 文件结构

```
ComfyUI/custom_nodes/ComfyUI-Ideogram4-Cales/
├── README.md                             本说明文档
├── IMPLEMENTATION_SUMMARY.md             实现总结
├── __init__.py                           V3 扩展入口 + WEB_DIRECTORY
├── nodes/
│   ├── __init__.py                       节点子包
│   └── ideogram4_caption_builder.py      画布提示词构建 Python 节点
└── web/
    ├── ideogram4_canvas.js               JS 前端画布扩展（1728 行）
    └── ideogram4_canvas.css              画布样式（713 行）
```

---

## 核心功能

### 1. 可视化画布编辑器

| 功能 | 说明 |
|------|------|
| 拖拽创建区域框 | 在画布上拖拽绘制矩形，支持 `obj`（物体）和 `text`（文字）两种类型 |
| 选中/移动 | 点击选中已有框，拖拽移动位置 |
| 8 角缩放 | 选中框后拖拽 8 个控制手柄进行缩放 |
| 双击编辑 | 双击框弹出内联编辑器，修改描述/文本/色板 |
| Delete 删除 | 选中后按 Delete/Backspace 删除 |
| 清空全部 | 工具栏"清空"按钮移除所有元素 |
| 元素列表 | 右侧显示所有元素列表，支持点击选中和删除 |

### 2. 画面参数设置

| 参数 | 控件类型 | 说明 |
|------|----------|------|
| 比例 | 预设按钮组 | 9 种常用比例：1:1, 3:2, 2:3, 16:9, 9:16, 4:3, 3:4, 21:9, 9:21 |
| 宽 (px) | 数字输入框 | 自定义宽度，自动 64 取整，自动同步比例 |
| 高 (px) | 数字输入框 | 自定义高度，自动 64 取整，自动同步比例 |
| 尺寸档位 | 下拉选择 | 1K (1024px) / 2K (2048px) |
| 质量 | 下拉选择 | Quality / Default / Turbo |
| 风格 | 下拉选择 | 无 / 照片 / 艺术风格 |
| 整体描述 | 文本框 | 画面整体场景和主题描述 |
| 背景 | 文本框 | 背景环境描述 |

### 3. 高级选项

| 参数 | 控件 | 说明 |
|------|------|------|
| 美学 | 输入框 + 16 个预设标签 | moody, warm, vibrant, minimal 等 |
| 光照 | 输入框 + 15 个预设标签 | golden hour, studio lighting, moonlight 等 |
| 媒介 | 输入框 + 12 个预设标签 | photograph, illustration, 3d_render 等 |
| 照片参数 | 输入框 + 10 个预设标签 | 35mm f/1.4, macro, wide angle 等（仅照片风格） |
| 艺术风格 | 输入框 + 10 个预设标签 | Van Gogh, Ghibli, cyberpunk 等（仅艺术风格） |
| 色板 | 颜色选择器 + 输入框 | 添加 #RRGGBB 颜色到色板，最多 5 色 |

### 4. 数据联动

- 实时生成 JSON 提示词预览（自动更新）
- 一键复制 JSON 到剪贴板
- 自动同步到 Ideogram4Canvas Python 节点

### 5. 多入口打开画布

| 入口 | 位置 | 触发方式 |
|------|------|----------|
| 🎨 浮动按钮 | 页面左下角（固定） | 点击 |
| "Ideogram4 画布" 按钮 | ComfyUI 侧边菜单 | 点击 |
| "打开画布" 按钮 | Ideogram4Canvas 节点上 | 点击 |

---

## 函数参考

### 工具函数（全局）

| 函数 | 说明 |
|------|------|
| `debounce(fn, delay)` | 防抖函数，用于延迟触发自动更新（300ms） |
| `round64(n)` | 将数字四舍五入到 64 的倍数（Ideogram4 像素对齐要求），最小 64 |
| `dimensionsForRatio(rw, rh, tier)` | 根据宽高比和尺寸档位计算实际像素宽高 |
| `parseRatio(ratioStr)` | 解析比例字符串 "16:9" → `[16, 9]` |
| `gcd(a, b)` | 最大公约数（欧几里得算法） |
| `computeRatioString(w, h)` | 从像素宽高计算简化比例字符串，如 `1920×1080 → "16:9"` |
| `parseHexPalette(s)` | 解析色板字符串/数组为 `#RRGGBB` 格式数组，最多 5 色 |

### canvasState 状态对象

```js
{
  boxes: [],              // 元素数组 [{x, y, w, h, type, text, desc, palette}]
  selectedIdx: -1,        // 当前选中元素索引
  drawMode: null,         // 绘制模式：null / 'obj' / 'text'
  drawing: false,         // 正在绘制
  dragging: false,        // 正在拖拽
  resizing: false,        // 正在缩放
  resizeHandle: -1,       // 缩放手柄索引 (0-7)
  startX/Y: 0,            // 操作起始坐标
  startBox: null,         // 操作起始框状态
  // 画面参数
  ratio: '1:1',           // 比例字符串
  customWidth: 1024,      // 自定义宽度 (px)
  customHeight: 1024,     // 自定义高度 (px)
  sizeTier: '1K',         // 尺寸档位
  quality: 'Default',     // 质量
  style: 'none',          // 风格
  highLevelDesc: '',      // 整体描述
  aesthetics: '',         // 美学
  lighting: '',           // 光照
  medium: '',             // 媒介
  photo: '',              // 照片参数
  artStyle: '',           // 艺术风格
  colorPalette: '',       // 色板字符串
  background: '',         // 背景描述
}
```

### Ideogram4CanvasPanel 类方法

| 方法 | 说明 |
|------|------|
| `constructor()` | 初始化面板，调用 `buildPanel()` + `setupCanvasEvents()` |
| `autoUpdate()` | 自动更新：构建 caption + 防抖发送到节点（300ms） |
| `buildPanel()` | 构建面板 DOM，获取 canvas/wrapper/output 引用，初始化画布尺寸和事件绑定 |
| `getPanelHTML()` | 返回面板 HTML 模板字符串（左侧参数区 + 右侧画布区） |
| `resizeCanvas()` | 按 `customWidth:customHeight` 比例缩放 canvas，居中显示在 wrapper 内 |
| `redraw()` | 重绘画布（网格背景 + 所有元素框 + 控制手柄 + 绘制预览） |
| `drawResizeHandles(ctx, x, y, bw, bh)` | 绘制 8 个缩放控制手柄 |
| `getHandlePositions(x, y, bw, bh)` | 返回 8 个手柄的像素坐标 |
| `hitTestHandle(mx, my)` | 检测是否点击到缩放手柄，返回手柄索引或 -1 |
| `hitTestBox(mx, my)` | 检测点击的框索引（从后往前），返回索引或 -1 |
| `setupCanvasEvents()` | 绑定鼠标事件（mousedown/move/up/dblclick）+ 键盘事件（Delete/Escape） |
| `getCanvasCoords(e)` | 将鼠标事件坐标转为 canvas 归一化坐标 (0-1) |
| `onMouseDown(e)` | 鼠标按下：检查手柄/绘制模式/框选中/取消选中 |
| `onMouseMove(e)` | 鼠标移动：绘制新框/拖拽移动/缩放手柄 |
| `onMouseUp(e)` | 鼠标释放：完成创建/拖拽/缩放，触发 `autoUpdate()` |
| `onDoubleClick(e)` | 双击框：打开内联编辑器 |
| `showInlineEditor()` | 在框上方显示内联编辑浮层（描述/文本/色板） |
| `hideInlineEditor()` | 隐藏内联编辑浮层 |
| `bindInlineEditor()` | 绑定内联编辑器事件（关闭/描述/文本/色板/颜色选择器） |
| `updateDrawModeButtons()` | 更新绘制模式按钮的高亮和提示文本 |
| `updateCanvasRatioStyle()` | 根据 `customWidth/customHeight` 更新 wrapper 的 `aspect-ratio` |
| `syncDimensionsFromRatio()` | **从比例 + 尺寸档位计算宽高**，并更新输入框和画布 |
| `bindControlEvents()` | 绑定所有控件事件（面板拖拽/关闭/最小化/工具栏/参数/标签/元素编辑/复制/比例按钮/内联编辑器） |
| `initDrag()` | 实现面板头部拖拽移动 |
| `addElement(type)` | 在画布中心添加默认大小的元素框 |
| `deleteSelected()` | 删除选中元素 |
| `clearAll()` | 清空所有元素 |
| `updateSelectedElement(key, value)` | 更新选中元素的属性 |
| `updateElementEditor()` | 更新左侧元素编辑面板内容 |
| `updateElementList()` | 更新右侧元素列表 |
| `buildCaption()` | **构建 JSON caption**：从 `ratio + sizeTier` 计算输出尺寸，组装完整 JSON |
| `normBbox(box)` | 将归一化坐标 `{x,y,w,h}` 转为 0-1000 网格 `[ymin,xmin,ymax,xmax]` |
| `sendToNodes()` | 查找所有 Ideogram4Canvas 节点，通过 widget 传递 JSON 数据 |
| `show()` | 显示面板（`style.display = 'flex'` + 重绘） |
| `hide()` | 隐藏面板（`style.display = 'none'`） |
| `toggle()` | 切换面板显示/隐藏状态 |

### 扩展注册函数

| 函数 | 说明 |
|------|------|
| `window.__Ideogram4OpenCanvas()` | 全局打开画布函数（可被任意按钮/控制台调用） |
| `app.registerExtension().setup()` | ComfyUI 扩展初始化：创建面板 + 添加菜单按钮 + 添加浮动按钮 |
| `app.registerExtension().beforeRegisterNodeDef()` | 节点注册前：为 Ideogram4Canvas 节点添加"打开画布"按钮 |

---

## 数据流

```
用户操作画布
    │
    ▼
canvasState 更新
    │
    ▼
autoUpdate()
    ├── buildCaption() → JSON 字符串
    │       └── 使用 ratio + sizeTier 计算输出尺寸
    │       └── 组装 compositional_deconstruction
    │
    └── debouncedSend() (300ms)
            │
            ▼
        sendToNodes()
            ├── 查找所有 Ideogram4Canvas 节点
            ├── 更新 widget.value
            ├── 更新 widgets_values[]
            ├── 更新 DOM 元素
            └── 触发 graph.change()
```

### JSON 输出格式

```json
{
  "aspect_ratio": "1024:1024",
  "high_level_description": "一只猫在花园里",
  "style_description": {
    "aesthetics": "moody, cinematic",
    "lighting": "golden hour",
    "medium": "photograph",
    "color_palette": ["#C4A87A", "#6366F1"]
  },
  "compositional_deconstruction": {
    "background": "花园背景",
    "elements": [
      {
        "type": "obj",
        "bbox": [200, 100, 800, 600],
        "desc": "一只橘猫",
        "color_palette": ["#FF6600"]
      },
      {
        "type": "text",
        "bbox": [300, 700, 700, 800],
        "desc": "标题文字",
        "text": "Hello World"
      }
    ]
  }
}
```

---

## Python 节点

### Ideogram4CanvasNode

| 项目 | 说明 |
|------|------|
| 节点 ID | `Ideogram4Canvas` |
| 显示名 | `Ideogram4 画布` |
| 分类 | `Ideogram4` |
| 输入 | `canvas_data` (STRING, multiline), `aspect_ratio` (STRING, optional), `size_tier` (COMBO, optional), `quality` (COMBO, optional) |
| 输出 | `caption_json` (STRING), `width` (INT), `height` (INT) |

**核心函数** `build_caption(data)`:
- 从 `aspect_ratio` 解析比例 → 调用 `_dimensions_for_ratio()` 计算 64 对齐像素尺寸
- 支持两种输入结构：嵌套式（JS 输出）和扁平式（手动输入）
- 调用 `_norm_bbox()` 归一化坐标
- 调用 `_parse_hex_palette()` 解析色板
- 返回 `(caption_json_str, width, height)`

---

## 使用教程

### 首次使用

1. 将 `ComfyUI-Ideogram4-Cales` 文件夹放入 `ComfyUI/custom_nodes/`
2. 启动/重启 ComfyUI
3. 在 ComfyUI 界面中，您会看到：
   - 🎨 左下角浮动按钮（始终可见）
   - 侧边菜单中的 "Ideogram4 画布" 按钮
   - 节点列表 `Ideogram4` 分类下的 `Ideogram4 画布` 节点

### 基本流程

```
1. 点击 🎨 浮动按钮 → 打开画布面板
2. 拖拽创建元素框（或使用"添加物体/文字"按钮进入绘制模式）
3. 选中框后编辑描述/文本/色板
4. 设置画面参数（比例/宽高/质量/风格等）
5. 点击预设标签快速添加高级参数
6. JSON 预览区域会实时更新
7. 点击"同步到节点" → 数据发送到 Python 节点
8. Python 节点输出 caption_json / width / height
```

### 宽高输入说明

- 在"宽 (px)"和"高 (px)"输入框中可输入任意整数值
- 系统自动 **64 取整**（Ideogram4 API 要求像素为 64 的倍数）
- 输入宽高后**自动计算比例**，同时更新比例按钮激活状态
- 点击比例预设按钮时，**自动计算宽高**并填入输入框
- 切换尺寸档位（1K/2K）时，**重新计算宽高**

---

## 常见问题

### Q: 画布面板打不开？
A: 检查浏览器控制台是否有错误。面板有 3 种打开方式：
- 🎨 左下角浮动按钮（最可靠）
- 侧边菜单 "Ideogram4 画布" 按钮
- 节点上的 "打开画布" 按钮

### Q: 画布面板显示但内容不可见？
A: 检查 CSS 是否正确加载。在浏览器控制台输入以下命令验证：
```js
document.querySelector('.ideogram4-panel')
// 应返回 panel 元素
```
CSS 路径自动从 `import.meta.url` 推导，应与 `custom_nodes` 文件夹名一致。

### Q: JSON 没有同步到节点？
A: 确保已添加 "Ideogram4 画布" 节点到工作流。点击"同步到节点"按钮或等待自动同步（用户停止操作后 300ms）。

### Q: 输出尺寸不对？
A: 尺寸由 `ratio + sizeTier` 共同决定。1K=1024px 长边，2K=2048px 长边。宽高输入框用于计算比例和画布预览，实际输出尺寸由 Python 节点根据比例+尺寸档位重新计算。

---

## 技术细节

### CSS 加载机制
```js
const moduleURL = new URL(import.meta.url);
const basePath = moduleURL.pathname.substring(0, moduleURL.pathname.lastIndexOf('/') + 1);
link.href = basePath + 'ideogram4_canvas.css';
```
自动从当前 ES Module 的 URL 推导 CSS 路径，兼容不同文件夹名。

### 显示/隐藏机制
使用 `element.style.display` 而非 CSS class，避免 ComfyUI 全局 `.hidden` 样式冲突：
- `show()`: `this.panel.style.display = 'flex'`
- `hide()`: `this.panel.style.display = 'none'`

### 比例与尺寸同步
```
用户输入 1920x1080
    → round64: 1920x1088
    → computeRatioString: "30:17"
    → 更新 canvasState.ratio
    → updateCanvasRatioStyle: wrapper aspect-ratio = 1920/1088
    → buildCaption: dimensionsForRatio(30, 17, '1K') = [1024, 576]
    → 输出 JSON 中 aspect_ratio: "1024:576"
```

### 64 对齐
Ideogram4 API 要求图像尺寸为 64 的倍数。所有像素计算都经过 `round64()` 处理：
```js
function round64(n) {
    n = parseInt(n) || 64;
    return Math.max(64, Math.round(n / 64) * 64);
}
```

### 按钮兼容性
菜单按钮使用 MutationObserver 监听 DOM，支持 ComfyUI V1/V3 不同版本：
- 查找 5 种可能的菜单容器选择器
- 未找到时等待 DOM 变化自动添加
- 🎨 浮动按钮使用 `position: fixed; z-index: 9999` 始终可点击

---

## 版本历史

| 版本 | 日期 | 变更 |
|------|------|------|
| v1.0 | - | 初始版本：画布面板 + 参数设置 + 预设标签 + JSON 输出 |
| v1.1 | - | 修复 CSS 加载路径（自动推导）；修复按钮点击（浮动按钮 + 全局函数 + MutationObserver）；修复面板显示（style.display 替代 class）；添加宽高输入框和比例同步 |

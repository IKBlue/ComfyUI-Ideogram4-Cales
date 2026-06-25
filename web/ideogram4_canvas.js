/**
 * Ideogram4 Canvas - ComfyUI JS 前端画布扩展
 *
 * 在 ComfyUI Web 界面中提供可视化画布面板，支持：
 * - 拖拽创建/移动/缩放区域框（obj/text）
 * - 参数设置（比例、质量、风格等）
 * - 预设标签系统
 * - 与 Python 节点数据联动
 */

// ============================================================
// 预设标签数据
// ============================================================
const AESTHETICS_TAGS = [
    ['moody, cinematic', '阴郁、电影感'],
    ['warm, playful', '温暖、活泼'],
    ['vibrant, saturated', '鲜艳、高饱和'],
    ['desaturated, muted', '低饱和、淡雅'],
    ['minimal, clean', '极简、干净'],
    ['dramatic, bold', '戏剧、浓烈'],
    ['dreamy, soft', '梦幻、柔和'],
    ['vintage, retro', '复古、怀旧'],
    ['elegant, refined', '优雅、精致'],
    ['ethereal, atmospheric', '飘逸、氛围'],
    ['playful, whimsical', '俏皮、童话'],
    ['gritty, raw', '粗粝、写实'],
    ['pastel, candy', '粉彩、糖果'],
    ['monochrome', '单色'],
    ['high contrast', '高对比'],
    ['natural, organic', '自然、有机'],
];

const LIGHTING_TAGS = [
    ['golden hour', '黄金时刻'],
    ['blue hour', '蓝调时刻'],
    ['soft window light', '柔和窗光'],
    ['rim light', '轮廓光'],
    ['dramatic shadows', '戏剧阴影'],
    ['studio lighting', '影棚光'],
    ['natural daylight', '自然日光'],
    ['low-key lighting', '低调光'],
    ['high-key lighting', '高调光'],
    ['backlight', '逆光'],
    ['neon glow', '霓虹辉光'],
    ['candlelight', '烛光'],
    ['moonlight', '月光'],
    ['overcast, diffused', '阴天、漫射光'],
    ['volumetric light', '体积光'],
];

const MEDIUM_TAGS = [
    ['photograph', '照片(写真)'],
    ['illustration', '插画'],
    ['3d_render', '3D 渲染'],
    ['painting', '绘画'],
    ['graphic_design', '平面设计'],
    ['watercolor', '水彩'],
    ['oil painting', '油画'],
    ['ink wash painting', '水墨画'],
    ['pencil sketch', '铅笔素描'],
    ['digital art', '数字艺术'],
    ['pixel art', '像素画'],
    ['vector art', '矢量插画'],
];

const PHOTO_TAGS = [
    ['35mm, f/1.4, bokeh', '35mm 大光圈虚化'],
    ['85mm, shallow depth of field', '85mm 中长焦'],
    ['macro, sharp detail', '微距清晰'],
    ['24mm wide angle', '24mm 广角'],
    ['telephoto, compressed', '长焦压缩'],
    ['cinematic, anamorphic', '电影感变形宽屏'],
    ['studio strobe', '影棚闪光'],
    ['eye-level', '平视'],
    ['low angle', '仰拍'],
    ['dutch angle', '荷兰角倾斜'],
];

const ART_STYLE_TAGS = [
    ['cel-shaded, anime-style', '赛璐璐动画风'],
    ['in the style of Van Gogh, oil on canvas', '梵高油画'],
    ['in the style of Monet, impressionist', '莫奈印象派'],
    ['Studio Ghibli style, hand-painted anime', '吉卜力手绘动画'],
    ['Makoto Shinkai style, hyper-detailed sky', '新海诚天空'],
    ['ukiyo-e, japanese woodblock print', '浮世绘'],
    ['cyberpunk, neon-lit, rain-slick streets', '赛博朋克霓虹'],
    ['surrealism, dreamlike, salvador dali', '超现实主义'],
    ['chinese ink wash, sumi-e', '中国水墨'],
    ['gongbi, fine line chinese painting', '工笔重彩'],
];

const RATIO_PRESETS = ['1:1', '3:2', '2:3', '16:9', '9:16', '4:3', '3:4', '21:9', '9:21'];
const SIZE_TIERS = { '1K': 1024, '2K': 2048 };

// ============================================================
// 工具函数
// ============================================================
function round64(n) {
    n = parseInt(n) || 64;
    return Math.max(64, Math.round(n / 64) * 64);
}

function dimensionsForRatio(rw, rh, tier) {
    const longEdge = SIZE_TIERS[tier] || 1024;
    rw = Math.max(1, parseInt(rw) || 1);
    rh = Math.max(1, parseInt(rh) || 1);
    let w, h;
    if (rw >= rh) {
        w = longEdge;
        h = Math.round(longEdge * rh / rw);
    } else {
        h = longEdge;
        w = Math.round(longEdge * rw / rh);
    }
    return [round64(w), round64(h)];
}

function parseRatio(ratioStr) {
    const m = ratioStr.match(/^(\d+)\s*[:xX]\s*(\d+)$/);
    if (m) return [parseInt(m[1]), parseInt(m[2])];
    return [1, 1];
}

function parseHexPalette(s) {
    if (!s) return [];
    if (Array.isArray(s)) return s.slice(0, 5);
    const result = [];
    const tokens = String(s).split(/[,\s\n]+/);
    for (let tok of tokens) {
        tok = tok.trim();
        if (!tok) continue;
        if (!tok.startsWith('#')) tok = '#' + tok;
        if (/^#[0-9A-Fa-f]{6}$/.test(tok)) {
            result.push(tok.toUpperCase());
        }
        if (result.length >= 5) break;
    }
    return result;
}

// ============================================================
// 画布状态
// ============================================================
const canvasState = {
    boxes: [],        // {x, y, w, h, type, text, desc, palette} (0-1 normalized)
    selectedIdx: -1,
    drawing: false,
    dragging: false,
    resizing: false,
    resizeHandle: -1,
    startX: 0,
    startY: 0,
    startBox: null,
    // 参数
    ratio: '1:1',
    sizeTier: '1K',
    quality: 'Default',
    highLevelDesc: '',
    style: 'none',
    aesthetics: '',
    lighting: '',
    medium: '',
    photo: '',
    artStyle: '',
    colorPalette: '',
    background: '',
};

// ============================================================
// ComfyUI Extension
// ============================================================
import { app } from "/scripts/app.js";

// 加载 CSS
const cssLink = document.createElement('link');
cssLink.rel = 'stylesheet';
cssLink.href = 'extensions/ComfyUI-Ideogram4-BenBen/ideogram4_canvas.css';  // ComfyUI serves web/ files under extensions/<name>/
document.head.appendChild(cssLink);

// ============================================================
// 画布面板类
// ============================================================
class Ideogram4CanvasPanel {
    constructor() {
        this.panel = null;
        this.canvas = null;
        this.ctx = null;
        this.canvasWrapper = null;
        this.outputTextarea = null;
        this.linkedNodeIds = new Set();
        this.buildPanel();
        this.setupCanvasEvents();
    }

    buildPanel() {
        this.panel = document.createElement('div');
        this.panel.className = 'ideogram4-panel hidden';
        this.panel.innerHTML = this.getPanelHTML();
        document.body.appendChild(this.panel);

        // 获取 canvas 元素
        this.canvas = this.panel.querySelector('#ideo4-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.canvasWrapper = this.panel.querySelector('.ideogram4-canvas-wrapper');
        this.outputTextarea = this.panel.querySelector('#ideo4-output');

        // 设置 canvas 尺寸
        this.resizeCanvas();
        this.redraw();

        // 绑定事件
        this.bindControlEvents();
    }

    getPanelHTML() {
        return `
        <!-- 头部 -->
        <div class="ideogram4-header">
            <div class="ideogram4-header-title">
                <span>🎨</span> Ideogram4 画布
            </div>
            <div class="ideogram4-header-actions">
                <button class="ideogram4-header-btn" id="ideo4-btn-minimize" title="最小化">−</button>
                <button class="ideogram4-header-btn" id="ideo4-btn-close" title="关闭">×</button>
            </div>
        </div>

        <!-- 内容区：左右布局 -->
        <div class="ideogram4-body">
            <!-- ====== 左侧：控制面板 ====== -->
            <div class="ideogram4-body-left">
                <!-- 画面参数 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-section-title">画面参数</div>
                    <div class="ideogram4-form-row">
                        <label>比例</label>
                        <div class="ideogram4-ratio-group" id="ideo4-ratio-group">
                            ${RATIO_PRESETS.map(r => `<button class="ideogram4-ratio-btn ${r === '1:1' ? 'active' : ''}" data-ratio="${r}">${r}</button>`).join('')}
                        </div>
                    </div>
                    <div class="ideogram4-form-row">
                        <label>尺寸</label>
                        <select id="ideo4-size-tier">
                            <option value="1K">1K (1024px)</option>
                            <option value="2K">2K (2048px)</option>
                        </select>
                        <label>质量</label>
                        <select id="ideo4-quality">
                            <option value="Quality">Quality</option>
                            <option value="Default" selected>Default</option>
                            <option value="Turbo">Turbo</option>
                        </select>
                    </div>
                    <div class="ideogram4-form-row">
                        <label>风格</label>
                        <select id="ideo4-style">
                            <option value="none">无</option>
                            <option value="photo">照片</option>
                            <option value="art_style">艺术风格</option>
                        </select>
                    </div>
                    <div class="ideogram4-form-row">
                        <label>整体描述</label>
                        <textarea id="ideo4-hld" rows="2" placeholder="描述画面的整体场景和主题..."></textarea>
                    </div>
                    <div class="ideogram4-form-row">
                        <label>背景</label>
                        <textarea id="ideo4-bg" rows="2" placeholder="描述背景环境..."></textarea>
                    </div>
                </div>

                <!-- 高级选项 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-section-title">高级选项</div>
                    <div class="ideogram4-form-row">
                        <label>美学</label>
                        <input type="text" id="ideo4-aesthetics" placeholder="如: moody, cinematic">
                    </div>
                    <div class="ideogram4-tag-group" id="ideo4-aesthetics-tags">
                        ${AESTHETICS_TAGS.map(([v, h]) => `<span class="ideogram4-tag" data-field="aesthetics" data-value="${v}" title="${h}">${h}</span>`).join('')}
                    </div>
                    <div class="ideogram4-form-row" style="margin-top:6px">
                        <label>光照</label>
                        <input type="text" id="ideo4-lighting" placeholder="如: golden hour">
                    </div>
                    <div class="ideogram4-tag-group" id="ideo4-lighting-tags">
                        ${LIGHTING_TAGS.map(([v, h]) => `<span class="ideogram4-tag" data-field="lighting" data-value="${v}" title="${h}">${h}</span>`).join('')}
                    </div>
                    <div class="ideogram4-form-row" style="margin-top:6px">
                        <label>媒介</label>
                        <input type="text" id="ideo4-medium" placeholder="如: photograph">
                    </div>
                    <div class="ideogram4-tag-group" id="ideo4-medium-tags">
                        ${MEDIUM_TAGS.map(([v, h]) => `<span class="ideogram4-tag" data-field="medium" data-value="${v}" title="${h}">${h}</span>`).join('')}
                    </div>
                    <div id="ideo4-photo-section" style="display:none">
                        <div class="ideogram4-form-row" style="margin-top:6px">
                            <label>照片参数</label>
                            <input type="text" id="ideo4-photo" placeholder="如: 35mm, f/1.4, bokeh">
                        </div>
                        <div class="ideogram4-tag-group">
                            ${PHOTO_TAGS.map(([v, h]) => `<span class="ideogram4-tag" data-field="photo" data-value="${v}" title="${h}">${h}</span>`).join('')}
                        </div>
                    </div>
                    <div id="ideo4-artstyle-section" style="display:none">
                        <div class="ideogram4-form-row" style="margin-top:6px">
                            <label>艺术风格</label>
                            <input type="text" id="ideo4-artstyle" placeholder="如: cyberpunk, neon-lit">
                        </div>
                        <div class="ideogram4-tag-group">
                            ${ART_STYLE_TAGS.map(([v, h]) => `<span class="ideogram4-tag" data-field="art_style" data-value="${v}" title="${h}">${h}</span>`).join('')}
                        </div>
                    </div>
                    <div class="ideogram4-form-row" style="margin-top:6px">
                        <label>色板</label>
                        <input type="text" id="ideo4-palette" placeholder="#FF0000, #00FF00, #0000FF">
                    </div>
                </div>

                <!-- 选中元素编辑 -->
                <div class="ideogram4-section" id="ideo4-element-editor" style="display:none">
                    <div class="ideogram4-section-title">元素编辑</div>
                    <div class="ideogram4-form-row">
                        <label>类型</label>
                        <select id="ideo4-elem-type">
                            <option value="obj">物体 (obj)</option>
                            <option value="text">文字 (text)</option>
                        </select>
                    </div>
                    <div class="ideogram4-form-row">
                        <label>描述</label>
                        <textarea id="ideo4-elem-desc" rows="2" placeholder="描述这个元素..."></textarea>
                    </div>
                    <div class="ideogram4-form-row" id="ideo4-elem-text-row" style="display:none">
                        <label>文本</label>
                        <input type="text" id="ideo4-elem-text" placeholder="文字内容...">
                    </div>
                    <div class="ideogram4-form-row">
                        <label>色板</label>
                        <input type="text" id="ideo4-elem-palette" placeholder="#FF0000, #00FF00">
                    </div>
                </div>

                <!-- JSON 输出 -->
                <div class="ideogram4-output">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                        <span style="font-size:11px;color:#a5b4fc;font-weight:600">JSON 输出</span>
                        <button class="ideogram4-tool-btn" id="ideo4-btn-copy" style="font-size:10px">📋 复制</button>
                    </div>
                    <textarea id="ideo4-output" readonly placeholder="构建的 JSON 提示词将显示在这里..."></textarea>
                </div>

                <!-- 操作按钮 -->
                <div class="ideogram4-actions">
                    <button class="ideogram4-action-btn primary" id="ideo4-btn-build">🔨 构建提示词</button>
                    <button class="ideogram4-action-btn secondary" id="ideo4-btn-send">📤 发送到节点</button>
                </div>
            </div>

            <!-- ====== 右侧：画布 + 元素列表 ====== -->
            <div class="ideogram4-body-right">
                <!-- 工具栏 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-toolbar">
                        <button class="ideogram4-tool-btn" data-action="add-obj">📦 添加物体</button>
                        <button class="ideogram4-tool-btn" data-action="add-text">📝 添加文字</button>
                        <button class="ideogram4-tool-btn" data-action="delete">🗑️ 删除</button>
                        <button class="ideogram4-tool-btn" data-action="clear">🧹 清空</button>
                    </div>
                </div>

                <!-- 画布区域 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-section-title">画布 (拖拽创建 / 选中移动 / 角点缩放)</div>
                    <div class="ideogram4-canvas-wrapper">
                        <canvas id="ideo4-canvas" width="400" height="400"></canvas>
                    </div>
                </div>

                <!-- 元素列表 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-section-title">元素列表</div>
                    <div class="ideogram4-element-list" id="ideo4-element-list">
                        <div style="color:#666;font-size:11px;padding:8px;text-align:center">暂无元素，在画布上拖拽创建或点击上方按钮添加</div>
                    </div>
                </div>
            </div>
        </div>
        `;
    }

    resizeCanvas() {
        if (!this.canvasWrapper || !this.canvas) return;
        const rect = this.canvasWrapper.getBoundingClientRect();
        const size = Math.floor(Math.min(rect.width, rect.height));
        this.canvas.width = size;
        this.canvas.height = size;
    }

    // ============================================================
    // 画布绘制
    // ============================================================
    redraw() {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const w = this.canvas.width;
        const h = this.canvas.height;

        // 清空
        ctx.fillStyle = '#1a1a2e';
        ctx.fillRect(0, 0, w, h);

        // 绘制网格
        ctx.strokeStyle = '#2a2a4a';
        ctx.lineWidth = 0.5;
        const gridSize = w / 10;
        for (let i = 0; i <= 10; i++) {
            ctx.beginPath();
            ctx.moveTo(i * gridSize, 0);
            ctx.lineTo(i * gridSize, h);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i * gridSize);
            ctx.lineTo(w, i * gridSize);
            ctx.stroke();
        }

        // 绘制所有框
        canvasState.boxes.forEach((box, idx) => {
            const x = box.x * w;
            const y = box.y * h;
            const bw = box.w * w;
            const bh = box.h * h;

            // 填充
            if (box.type === 'text') {
                ctx.fillStyle = 'rgba(234, 179, 8, 0.15)';
            } else {
                ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
            }
            ctx.fillRect(x, y, bw, bh);

            // 边框
            const isSelected = idx === canvasState.selectedIdx;
            if (isSelected) {
                ctx.strokeStyle = box.type === 'text' ? '#fbbf24' : '#34d399';
                ctx.lineWidth = 2.5;
                ctx.setLineDash([]);
            } else {
                ctx.strokeStyle = box.type === 'text' ? '#eab308' : '#10b981';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([4, 2]);
            }
            ctx.strokeRect(x, y, bw, bh);
            ctx.setLineDash([]);

            // 标签
            const label = box.type === 'text' ? `T: ${(box.text || '').substring(0, 10)}` : 'OBJ';
            ctx.fillStyle = box.type === 'text' ? '#fbbf24' : '#34d399';
            ctx.font = '10px sans-serif';
            ctx.fillText(label, x + 3, y + 12);

            // 描述
            if (box.desc) {
                ctx.fillStyle = 'rgba(255,255,255,0.6)';
                ctx.font = '9px sans-serif';
                const maxW = bw - 6;
                const descText = box.desc.length > 20 ? box.desc.substring(0, 20) + '...' : box.desc;
                ctx.fillText(descText, x + 3, y + 24, maxW);
            }

            // 选中时绘制调整手柄
            if (isSelected) {
                this.drawResizeHandles(ctx, x, y, bw, bh);
            }
        });

        // 绘制正在创建的框
        if (canvasState.drawing && canvasState.startBox) {
            const sb = canvasState.startBox;
            ctx.fillStyle = 'rgba(99, 102, 241, 0.2)';
            ctx.fillRect(sb.x * w, sb.y * h, sb.w * w, sb.h * h);
            ctx.strokeStyle = '#6366f1';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 3]);
            ctx.strokeRect(sb.x * w, sb.y * h, sb.w * w, sb.h * h);
            ctx.setLineDash([]);
        }
    }

    drawResizeHandles(ctx, x, y, bw, bh) {
        const handleSize = 6;
        const handles = this.getHandlePositions(x, y, bw, bh);
        ctx.fillStyle = '#6366f1';
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        handles.forEach(([hx, hy]) => {
            ctx.fillRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
            ctx.strokeRect(hx - handleSize / 2, hy - handleSize / 2, handleSize, handleSize);
        });
    }

    getHandlePositions(x, y, bw, bh) {
        return [
            [x, y], [x + bw / 2, y], [x + bw, y],
            [x, y + bh / 2], [x + bw, y + bh / 2],
            [x, y + bh], [x + bw / 2, y + bh], [x + bw, y + bh],
        ];
    }

    hitTestHandle(mx, my) {
        const box = canvasState.boxes[canvasState.selectedIdx];
        if (!box) return -1;
        const w = this.canvas.width;
        const h = this.canvas.height;
        const x = box.x * w, y = box.y * h, bw = box.w * w, bh = box.h * h;
        const handles = this.getHandlePositions(x, y, bw, bh);
        const threshold = 8;
        for (let i = 0; i < handles.length; i++) {
            const [hx, hy] = handles[i];
            if (Math.abs(mx - hx) < threshold && Math.abs(my - hy) < threshold) {
                return i;
            }
        }
        return -1;
    }

    hitTestBox(mx, my) {
        const w = this.canvas.width;
        const h = this.canvas.height;
        // 从后往前检测（后创建的在上面）
        for (let i = canvasState.boxes.length - 1; i >= 0; i--) {
            const box = canvasState.boxes[i];
            const x = box.x * w, y = box.y * h, bw = box.w * w, bh = box.h * h;
            if (mx >= x && mx <= x + bw && my >= y && my <= y + bh) {
                return i;
            }
        }
        return -1;
    }

    // ============================================================
    // 画布事件
    // ============================================================
    setupCanvasEvents() {
        if (!this.canvas) return;

        this.canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        this.canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        this.canvas.addEventListener('mouseup', (e) => this.onMouseUp(e));
        this.canvas.addEventListener('dblclick', (e) => this.onDoubleClick(e));

        // 键盘事件
        document.addEventListener('keydown', (e) => {
            if (this.panel.classList.contains('hidden')) return;
            if (e.key === 'Delete' || e.key === 'Backspace') {
                // 确保不是在输入框中
                if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
                this.deleteSelected();
            }
        });

        // 窗口大小变化
        window.addEventListener('resize', () => {
            this.resizeCanvas();
            this.redraw();
        });
    }

    getCanvasCoords(e) {
        const rect = this.canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))];
    }

    onMouseDown(e) {
        const [mx, my] = this.getCanvasCoords(e);
        const pixelX = mx * this.canvas.width;
        const pixelY = my * this.canvas.height;

        // 检查是否点击了调整手柄
        if (canvasState.selectedIdx >= 0) {
            const handleIdx = this.hitTestHandle(pixelX, pixelY);
            if (handleIdx >= 0) {
                canvasState.resizing = true;
                canvasState.resizeHandle = handleIdx;
                canvasState.startX = mx;
                canvasState.startY = my;
                canvasState.startBox = { ...canvasState.boxes[canvasState.selectedIdx] };
                return;
            }
        }

        // 检查是否点击了已有框
        const hitIdx = this.hitTestBox(pixelX, pixelY);
        if (hitIdx >= 0) {
            canvasState.selectedIdx = hitIdx;
            canvasState.dragging = true;
            canvasState.startX = mx;
            canvasState.startY = my;
            canvasState.startBox = { ...canvasState.boxes[hitIdx] };
            this.updateElementEditor();
            this.updateElementList();
            this.redraw();
            return;
        }

        // 开始创建新框
        canvasState.drawing = true;
        canvasState.startX = mx;
        canvasState.startY = my;
        canvasState.startBox = { x: mx, y: my, w: 0, h: 0 };
        canvasState.selectedIdx = -1;
        this.updateElementEditor();
    }

    onMouseMove(e) {
        const [mx, my] = this.getCanvasCoords(e);

        if (canvasState.drawing) {
            const sb = canvasState.startBox;
            sb.w = mx - sb.x;
            sb.h = my - sb.y;
            // 允许负方向拖拽
            if (sb.w < 0) { sb.x = mx; sb.w = -sb.w; }
            else { sb.x = canvasState.startX; }
            if (sb.h < 0) { sb.y = my; sb.h = -sb.h; }
            else { sb.y = canvasState.startY; }
            this.redraw();
            return;
        }

        if (canvasState.dragging && canvasState.selectedIdx >= 0) {
            const dx = mx - canvasState.startX;
            const dy = my - canvasState.startY;
            const box = canvasState.boxes[canvasState.selectedIdx];
            box.x = Math.max(0, Math.min(1 - box.w, canvasState.startBox.x + dx));
            box.y = Math.max(0, Math.min(1 - box.h, canvasState.startBox.y + dy));
            this.redraw();
            this.updateElementEditor();
            return;
        }

        if (canvasState.resizing && canvasState.selectedIdx >= 0) {
            const box = canvasState.boxes[canvasState.selectedIdx];
            const sb = canvasState.startBox;
            const handle = canvasState.resizeHandle;

            // 根据手柄位置调整框
            const newX = sb.x, newY = sb.y, newR = sb.x + sb.w, newB = sb.y + sb.h;
            let left = newX, top = newY, right = newR, bottom = newB;

            // 0=左上, 1=上中, 2=右上, 3=左中, 4=右中, 5=左下, 6=下中, 7=右下
            if (handle === 0 || handle === 3 || handle === 5) left = mx;
            if (handle === 2 || handle === 4 || handle === 7) right = mx;
            if (handle === 0 || handle === 1 || handle === 2) top = my;
            if (handle === 5 || handle === 6 || handle === 7) bottom = my;

            box.x = Math.max(0, Math.min(left, right));
            box.y = Math.max(0, Math.min(top, bottom));
            box.w = Math.max(0.01, Math.abs(right - left));
            box.h = Math.max(0.01, Math.abs(bottom - top));
            this.redraw();
            this.updateElementEditor();
            return;
        }
    }

    onMouseUp(e) {
        if (canvasState.drawing) {
            const sb = canvasState.startBox;
            // 只有框足够大才创建
            if (sb.w > 0.02 && sb.h > 0.02) {
                canvasState.boxes.push({
                    x: sb.x, y: sb.y, w: sb.w, h: sb.h,
                    type: 'obj', text: '', desc: '', palette: [],
                });
                canvasState.selectedIdx = canvasState.boxes.length - 1;
                this.updateElementEditor();
                this.updateElementList();
            }
            canvasState.drawing = false;
            canvasState.startBox = null;
        }

        canvasState.dragging = false;
        canvasState.resizing = false;
        canvasState.resizeHandle = -1;
        this.redraw();
    }

    onDoubleClick(e) {
        const [mx, my] = this.getCanvasCoords(e);
        const hitIdx = this.hitTestBox(mx * this.canvas.width, my * this.canvas.height);
        if (hitIdx >= 0) {
            canvasState.selectedIdx = hitIdx;
            const box = canvasState.boxes[hitIdx];
            // 切换类型
            box.type = box.type === 'obj' ? 'text' : 'obj';
            this.updateElementEditor();
            this.updateElementList();
            this.redraw();
        }
    }

    // ============================================================
    // 控件绑定
    // ============================================================
    bindControlEvents() {
        // 面板拖拽移动
        this.initDrag();

        // 关闭/最小化
        this.panel.querySelector('#ideo4-btn-close').addEventListener('click', () => {
            this.panel.classList.add('hidden');
        });
        this.panel.querySelector('#ideo4-btn-minimize').addEventListener('click', () => {
            const body = this.panel.querySelector('.ideogram4-body');
            body.style.display = body.style.display === 'none' ? '' : 'none';
        });

        // 工具栏
        this.panel.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action;
                if (action === 'add-obj') this.addElement('obj');
                else if (action === 'add-text') this.addElement('text');
                else if (action === 'delete') this.deleteSelected();
                else if (action === 'clear') this.clearAll();
            });
        });

        // 比例按钮
        this.panel.querySelectorAll('[data-ratio]').forEach(btn => {
            btn.addEventListener('click', () => {
                canvasState.ratio = btn.dataset.ratio;
                this.panel.querySelectorAll('.ideogram4-ratio-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
            });
        });

        // 参数控件
        const bindInput = (id, key) => {
            const el = this.panel.querySelector(`#${id}`);
            if (el) {
                el.addEventListener('input', () => { canvasState[key] = el.value; });
                el.addEventListener('change', () => { canvasState[key] = el.value; });
            }
        };
        bindInput('ideo4-size-tier', 'sizeTier');
        bindInput('ideo4-quality', 'quality');
        bindInput('ideo4-style', 'style');
        bindInput('ideo4-hld', 'highLevelDesc');
        bindInput('ideo4-bg', 'background');
        bindInput('ideo4-aesthetics', 'aesthetics');
        bindInput('ideo4-lighting', 'lighting');
        bindInput('ideo4-medium', 'medium');
        bindInput('ideo4-photo', 'photo');
        bindInput('ideo4-artstyle', 'artStyle');
        bindInput('ideo4-palette', 'colorPalette');

        // 风格切换时显示/隐藏对应区域
        this.panel.querySelector('#ideo4-style').addEventListener('change', (e) => {
            canvasState.style = e.target.value;
            this.panel.querySelector('#ideo4-photo-section').style.display = e.target.value === 'photo' ? '' : 'none';
            this.panel.querySelector('#ideo4-artstyle-section').style.display = e.target.value === 'art_style' ? '' : 'none';
        });

        // 预设标签点击
        this.panel.querySelectorAll('.ideogram4-tag').forEach(tag => {
            tag.addEventListener('click', () => {
                const field = tag.dataset.field;
                const value = tag.dataset.value;
                const input = this.panel.querySelector(`#ideo4-${field === 'art_style' ? 'artstyle' : field}`);
                if (input) {
                    input.value = input.value ? input.value + ', ' + value : value;
                    canvasState[field] = input.value;
                }
            });
        });

        // 元素编辑控件
        const bindElemInput = (id, key) => {
            const el = this.panel.querySelector(`#${id}`);
            if (el) {
                el.addEventListener('input', () => this.updateSelectedElement(key, el.value));
                el.addEventListener('change', () => this.updateSelectedElement(key, el.value));
            }
        };
        bindElemInput('ideo4-elem-type', 'type');
        bindElemInput('ideo4-elem-desc', 'desc');
        bindElemInput('ideo4-elem-text', 'text');
        bindElemInput('ideo4-elem-palette', 'palette');

        // 元素类型切换
        this.panel.querySelector('#ideo4-elem-type').addEventListener('change', (e) => {
            this.panel.querySelector('#ideo4-elem-text-row').style.display = e.target.value === 'text' ? '' : 'none';
        });

        // 构建提示词按钮
        this.panel.querySelector('#ideo4-btn-build').addEventListener('click', () => this.buildCaption());

        // 发送到节点按钮
        this.panel.querySelector('#ideo4-btn-send').addEventListener('click', () => this.sendToNodes());

        // 复制按钮
        this.panel.querySelector('#ideo4-btn-copy').addEventListener('click', () => {
            if (this.outputTextarea && this.outputTextarea.value) {
                navigator.clipboard.writeText(this.outputTextarea.value).then(() => {
                    alert('已复制到剪贴板');
                });
            }
        });
    }

    // ============================================================
    // 面板拖拽移动
    // ============================================================
    initDrag() {
        const header = this.panel.querySelector('.ideogram4-header');
        if (!header) return;

        let isDragging = false;
        let startX, startY, startLeft, startTop;

        const onMouseDown = (e) => {
            // 忽略按钮点击
            if (e.target.closest('.ideogram4-header-btn, .ideogram4-header-actions')) return;
            isDragging = true;
            const rect = this.panel.getBoundingClientRect();
            startX = e.clientX;
            startY = e.clientY;
            startLeft = rect.left;
            startTop = rect.top;
            this.panel.style.left = startLeft + 'px';
            this.panel.style.top = startTop + 'px';
            this.panel.style.right = 'auto';
            e.preventDefault();
        };

        const onMouseMove = (e) => {
            if (!isDragging) return;
            const dx = e.clientX - startX;
            const dy = e.clientY - startY;
            this.panel.style.left = (startLeft + dx) + 'px';
            this.panel.style.top = (startTop + dy) + 'px';
            e.preventDefault();
        };

        const onMouseUp = () => {
            isDragging = false;
        };

        header.addEventListener('mousedown', onMouseDown);
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    }

    // ============================================================
    // 元素操作
    // ============================================================
    addElement(type) {
        // 在画布中心添加一个默认大小的框
        const w = 0.3, h = 0.3;
        canvasState.boxes.push({
            x: 0.5 - w / 2, y: 0.5 - h / 2, w, h,
            type: type, text: '', desc: '', palette: [],
        });
        canvasState.selectedIdx = canvasState.boxes.length - 1;
        this.updateElementEditor();
        this.updateElementList();
        this.redraw();
    }

    deleteSelected() {
        if (canvasState.selectedIdx >= 0) {
            canvasState.boxes.splice(canvasState.selectedIdx, 1);
            canvasState.selectedIdx = -1;
            this.updateElementEditor();
            this.updateElementList();
            this.redraw();
        }
    }

    clearAll() {
        canvasState.boxes = [];
        canvasState.selectedIdx = -1;
        this.updateElementEditor();
        this.updateElementList();
        this.redraw();
    }

    updateSelectedElement(key, value) {
        if (canvasState.selectedIdx < 0) return;
        const box = canvasState.boxes[canvasState.selectedIdx];
        if (key === 'palette') {
            box.palette = parseHexPalette(value);
        } else {
            box[key] = value;
        }
        this.updateElementList();
        this.redraw();
    }

    updateElementEditor() {
        const editor = this.panel.querySelector('#ideo4-element-editor');
        if (canvasState.selectedIdx < 0) {
            editor.style.display = 'none';
            return;
        }
        editor.style.display = '';
        const box = canvasState.boxes[canvasState.selectedIdx];
        this.panel.querySelector('#ideo4-elem-type').value = box.type;
        this.panel.querySelector('#ideo4-elem-desc').value = box.desc || '';
        this.panel.querySelector('#ideo4-elem-text').value = box.text || '';
        this.panel.querySelector('#ideo4-elem-palette').value = (box.palette || []).join(', ');
        this.panel.querySelector('#ideo4-elem-text-row').style.display = box.type === 'text' ? '' : 'none';
    }

    updateElementList() {
        const list = this.panel.querySelector('#ideo4-element-list');
        if (canvasState.boxes.length === 0) {
            list.innerHTML = '<div style="color:#666;font-size:11px;padding:8px;text-align:center">暂无元素，在画布上拖拽创建或点击上方按钮添加</div>';
            return;
        }
        list.innerHTML = canvasState.boxes.map((box, idx) => {
            const selected = idx === canvasState.selectedIdx ? 'selected' : '';
            const typeClass = box.type;
            const desc = box.type === 'text' ? (box.text || box.desc || '文字') : (box.desc || '物体');
            return `<div class="ideogram4-element-item ${selected}" data-idx="${idx}">
                <span class="ideogram4-element-type ${typeClass}">${box.type}</span>
                <span class="ideogram4-element-desc">${desc}</span>
                <span class="ideogram4-element-delete" data-del-idx="${idx}">×</span>
            </div>`;
        }).join('');

        // 绑定点击事件
        list.querySelectorAll('.ideogram4-element-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (e.target.classList.contains('ideogram4-element-delete')) return;
                canvasState.selectedIdx = parseInt(item.dataset.idx);
                this.updateElementEditor();
                this.updateElementList();
                this.redraw();
            });
        });
        list.querySelectorAll('.ideogram4-element-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(btn.dataset.delIdx);
                canvasState.boxes.splice(idx, 1);
                if (canvasState.selectedIdx === idx) canvasState.selectedIdx = -1;
                else if (canvasState.selectedIdx > idx) canvasState.selectedIdx--;
                this.updateElementEditor();
                this.updateElementList();
                this.redraw();
            });
        });
    }

    // ============================================================
    // 构建 JSON Caption
    // ============================================================
    buildCaption() {
        const [rw, rh] = parseRatio(canvasState.ratio);
        const [width, height] = dimensionsForRatio(rw, rh, canvasState.sizeTier);

        const cap = {
            aspect_ratio: `${width}:${height}`,
        };

        if (canvasState.highLevelDesc.trim()) {
            cap.high_level_description = canvasState.highLevelDesc.trim();
        }

        // 风格描述
        const sd = {
            aesthetics: canvasState.aesthetics.trim(),
            lighting: canvasState.lighting.trim(),
        };
        if (canvasState.style === 'photo') {
            sd.photo = canvasState.photo.trim();
            sd.medium = canvasState.medium.trim();
        } else if (canvasState.style === 'art_style') {
            sd.medium = canvasState.medium.trim();
            sd.art_style = canvasState.artStyle.trim();
        } else {
            sd.medium = canvasState.medium.trim();
        }
        const palette = parseHexPalette(canvasState.colorPalette);
        if (palette.length > 0) sd.color_palette = palette;

        const hasStyle = Object.values(sd).some(v => v && (typeof v === 'string' ? v.trim() : v.length > 0));
        if (hasStyle) cap.style_description = sd;

        // 元素
        const elements = canvasState.boxes.map(box => {
            const elem = {
                type: box.type,
                bbox: this.normBbox(box),
                desc: box.desc || '',
            };
            if (box.type === 'text') elem.text = box.text || '';
            const bp = parseHexPalette(box.palette);
            if (bp.length > 0) elem.color_palette = bp;
            return elem;
        });

        cap.compositional_deconstruction = {
            background: canvasState.background.trim(),
            elements: elements,
        };

        const jsonStr = JSON.stringify(cap, null, 2);
        if (this.outputTextarea) {
            this.outputTextarea.value = jsonStr;
        }

        return { json: jsonStr, width, height };
    }

    normBbox(box) {
        const c = (v) => Math.max(0, Math.min(1000, Math.round(v * 1000)));
        const ymin = c(box.y);
        const xmin = c(box.x);
        const ymax = c(box.y + box.h);
        const xmax = c(box.x + box.w);
        return [ymin, xmin, ymax, xmax];
    }

    // ============================================================
    // 发送到节点
    // ============================================================
    sendToNodes() {
        const result = this.buildCaption();
        if (!result) return;

        // 查找所有 Ideogram4Canvas 节点并更新其 widget 值
        const graph = app.graph;
        if (!graph) return;

        let updated = 0;
        for (const node of graph._nodes) {
            if (node.type === 'Ideogram4Canvas') {
                // 找到 canvas_data widget 并更新
                const widget = node.widgets?.find(w => w.name === 'canvas_data');
                if (widget) {
                    // 1. 更新 widget 值
                    widget.value = result.json;

                    // 2. 同步更新 widgets_values 数组（ComfyUI 执行时使用）
                    const wi = node.widgets.findIndex(w => w === widget);
                    if (wi >= 0 && node.widgets_values) {
                        node.widgets_values[wi] = result.json;
                    }

                    // 3. 触发 widget 回调（如果有）
                    if (typeof widget.callback === 'function') {
                        widget.callback(widget.value, widget);
                    }

                    // 4. 标记节点重绘
                    node.setDirtyCanvas(true, true);

                    // 5. 标记图为已变更（让 Queue Prompt 按钮亮起）
                    if (graph) {
                        graph.change();
                    }

                    updated++;
                }
            }
        }

        if (updated > 0) {
            // 关闭面板并自动执行队列，让节点输出值刷新
            app.ui.dialog.close();
            console.log(`[Ideogram4] 已更新 ${updated} 个节点，自动执行队列...`);
            // 自动排队执行，使 Python 端重新计算节点输出
            if (!app.runningPrompt && typeof app.queuePrompt === 'function') {
                // 延迟一小段时间确保 UI 已更新再执行
                setTimeout(() => {
                    app.queuePrompt(0).catch(err => {
                        console.warn('[Ideogram4] 自动执行队列失败:', err);
                    });
                }, 100);
            }
        } else {
            // 如果没有找到节点，提示用户
            console.warn('[Ideogram4] 未找到 Ideogram4 画布节点，请先添加一个');
        }
    }

    // ============================================================
    // 显示/隐藏
    // ============================================================
    show() {
        this.panel.classList.remove('hidden');
        this.resizeCanvas();
        this.redraw();
    }

    hide() {
        this.panel.classList.add('hidden');
    }

    toggle() {
        if (this.panel.classList.contains('hidden')) {
            this.show();
        } else {
            this.hide();
        }
    }
}

// ============================================================
// 注册 ComfyUI 扩展
// ============================================================
let canvasPanel = null;

app.registerExtension({
    name: "Ideogram4.BenBen.Canvas",

    async setup() {
        // 初始化画布面板
        canvasPanel = new Ideogram4CanvasPanel();

        // 在 ComfyUI 菜单中添加打开画布的按钮
        const menu = document.querySelector('.comfy-menu-handle');
        if (menu) {
            const btn = document.createElement('button');
            btn.textContent = '🎨 Ideogram4 画布';
            btn.className = 'ideogram4-menu-btn';
            btn.style.cssText = 'width:100%;padding:6px 12px;background:linear-gradient(135deg,#4338ca,#6366f1);color:white;border:none;border-radius:4px;cursor:pointer;font-size:12px;font-weight:600;margin:4px 0;';
            btn.addEventListener('click', () => canvasPanel.toggle());
            menu.appendChild(btn);
        }
    },

    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        // 为 Ideogram4Canvas 节点添加自定义 widget
        if (nodeData.name === 'Ideogram4Canvas') {
            // 节点已注册，可以在这里添加额外的 UI 逻辑
            const origOnCreated = nodeType.prototype.onNodeCreated;
            nodeType.prototype.onNodeCreated = function() {
                if (origOnCreated) origOnCreated.apply(this, arguments);
                // 添加一个按钮 widget 打开画布面板
                if (!this.addWidget) return;
                this.addWidget('button', '打开画布', 'open_canvas', () => {
                    if (canvasPanel) canvasPanel.show();
                });
            };
        }
    },
});

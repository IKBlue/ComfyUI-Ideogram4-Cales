import { app } from "/scripts/app.js";

console.log('[Ideogram4] 文件已加载!');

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
function debounce(fn, delay) {
    let timer = null;
    return function(...args) {
        clearTimeout(timer);
        timer = setTimeout(() => fn.apply(this, args), delay);
    };
}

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

function gcd(a, b) {
    a = Math.abs(a);
    b = Math.abs(b);
    while (b) { const t = b; b = a % b; a = t; }
    return a;
}

function computeRatioString(w, h) {
    w = parseInt(w) || 1;
    h = parseInt(h) || 1;
    const g = gcd(w, h);
    return `${w/g}:${h/g}`;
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
    drawMode: null,   // null=选择/移动, 'obj'=画物体, 'text'=画文字
    drawing: false,
    dragging: false,
    resizing: false,
    resizeHandle: -1,
    startX: 0,
    startY: 0,
    startBox: null,
    // 参数
    ratio: '1:1',
    customWidth: 1024,
    customHeight: 1024,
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
// 加载 CSS（自动推导路径，兼容不同文件夹名）
// ============================================================
(function loadCSS() {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    // 使用 import.meta.url 获取当前模块路径（兼容 ES Module）
    const moduleURL = new URL(import.meta.url);
    const basePath = moduleURL.pathname.substring(0, moduleURL.pathname.lastIndexOf('/') + 1);
    link.href = basePath + 'ideogram4_canvas.css';
    document.head.appendChild(link);
    console.log('[Ideogram4] CSS 已加载:', link.href);
})();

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
        // 防抖自动发送到节点（用户停止操作 300ms 后触发）
        this.debouncedSend = debounce(() => this.sendToNodes(), 300);
        this.buildPanel();
        this.setupCanvasEvents();
    }

    // 自动更新：立即刷新预览 + 防抖推送到节点
    autoUpdate() {
        this.buildCaption();
        this.debouncedSend();
    }

    buildPanel() {
        this.panel = document.createElement('div');
        this.panel.className = 'ideogram4-panel';
        this.panel.style.display = 'none';  // 初始隐藏（使用 style 而非 class，避免 ComfyUI 全局 CSS 干扰）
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
                Ideogram4 画布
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
                        <label>宽 (px)</label>
                        <input type="number" id="ideo4-width" value="1024" min="64" step="64" placeholder="宽度">
                    </div>
                    <div class="ideogram4-form-row">
                        <label>高 (px)</label>
                        <input type="number" id="ideo4-height" value="1024" min="64" step="64" placeholder="高度">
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
                        <div style="display:flex;gap:4px;flex:1">
                            <input type="color" id="ideo4-global-color" value="#c4a87a" style="width:32px;padding:2px;flex:none;cursor:pointer">
                            <input type="text" id="ideo4-palette" placeholder="#FF0000, #00FF00" style="flex:1">
                        </div>
                    </div>
                    <div class="ideogram4-form-row">
                        <label></label>
                        <button class="ideogram4-tool-btn" id="ideo4-global-add-color" style="font-size:10px">添加色到色板</button>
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
                        <div style="display:flex;gap:4px;flex:1">
                            <input type="color" id="ideo4-elem-color" value="#6366f1" style="width:32px;padding:2px;flex:none;cursor:pointer">
                            <input type="text" id="ideo4-elem-palette" placeholder="#FF0000, #00FF00" style="flex:1">
                        </div>
                    </div>
                    <div class="ideogram4-form-row">
                        <label></label>
                        <button class="ideogram4-tool-btn" id="ideo4-elem-add-color" style="font-size:10px">添加当前色到色板</button>
                    </div>
                </div>

                <!-- JSON 输出（实时预览 + 复制） -->
                <div class="ideogram4-output">
                    <div class="ideogram4-output-header">
                        <span>JSON 预览（实时自动更新）</span>
                        <button class="ideogram4-tool-btn" id="ideo4-btn-copy" style="font-size:10px">复制</button>
                    </div>
                    <textarea id="ideo4-output" readonly placeholder="编辑画布参数后自动生成 JSON..."></textarea>
                </div>

                <!-- 操作按钮 -->
                <div class="ideogram4-actions">
                    <button class="ideogram4-action-btn secondary" id="ideo4-btn-send">同步到节点</button>
                </div>
            </div>

            <!-- ====== 右侧：画布 + 元素列表 ====== -->
            <div class="ideogram4-body-right">
                <!-- 工具栏 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-toolbar">
                        <button class="ideogram4-tool-btn" data-action="add-obj">添加物体</button>
                        <button class="ideogram4-tool-btn" data-action="add-text">添加文字</button>
                        <button class="ideogram4-tool-btn" data-action="delete">删除</button>
                        <button class="ideogram4-tool-btn" data-action="clear">清空</button>
                    </div>
                </div>

                <!-- 画布区域 -->
                <div class="ideogram4-section">
                    <div class="ideogram4-section-title" id="ideo4-canvas-title">画布 (拖拽创建 / 双击编辑 / 角点缩放)</div>
                    <div class="ideogram4-canvas-wrapper" id="ideo4-canvas-wrapper">
                        <canvas id="ideo4-canvas" width="400" height="400"></canvas>
                        <!-- 画布内联编辑浮层 -->
                        <div class="ideogram4-inline-editor" id="ideo4-inline-editor" style="display:none">
                            <div class="ideogram4-inline-header">
                                <span id="ideo4-inline-title">编辑元素</span>
                                <button class="ideogram4-inline-close" id="ideo4-inline-close">×</button>
                            </div>
                            <div class="ideogram4-inline-body">
                                <div class="ideogram4-inline-row">
                                    <label>描述</label>
                                    <textarea id="ideo4-inline-desc" rows="2" placeholder="元素描述..."></textarea>
                                </div>
                                <div class="ideogram4-inline-row" id="ideo4-inline-text-row" style="display:none">
                                    <label>文本</label>
                                    <input type="text" id="ideo4-inline-text" placeholder="文字内容...">
                                </div>
                                <div class="ideogram4-inline-row">
                                    <label>色板</label>
                                    <div style="display:flex;gap:4px;flex:1">
                                        <input type="color" id="ideo4-inline-color" value="#6366f1" style="width:30px;padding:1px;flex:none;cursor:pointer">
                                        <input type="text" id="ideo4-inline-palette" placeholder="#FF0000, #00FF00" style="flex:1">
                                    </div>
                                </div>
                            </div>
                        </div>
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
        const aspectW = canvasState.customWidth || 1024;
        const aspectH = canvasState.customHeight || 1024;
        // 在 wrapper 内按比例缩放，取能完整显示的最大尺寸
        const scale = Math.min(rect.width / aspectW, rect.height / aspectH);
        const drawW = Math.floor(aspectW * scale);
        const drawH = Math.floor(aspectH * scale);
        this.canvas.width = Math.max(64, drawW);
        this.canvas.height = Math.max(64, drawH);
        // 更新 canvas 的内联 CSS 尺寸，使其居中显示
        this.canvas.style.width = this.canvas.width + 'px';
        this.canvas.style.height = this.canvas.height + 'px';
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
            if (this.panel.style.display === 'none') return;
            if (e.key === 'Delete' || e.key === 'Backspace') {
                // 确保不是在输入框中
                if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
                this.deleteSelected();
            }
            if (e.key === 'Escape' && canvasState.drawMode) {
                canvasState.drawMode = null;
                this.updateDrawModeButtons();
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

        // 绘制模式下：点击画布任意位置都开始绘制
        if (canvasState.drawMode) {
            canvasState.drawing = true;
            canvasState.startX = mx;
            canvasState.startY = my;
            canvasState.startBox = { x: mx, y: my, w: 0, h: 0 };
            canvasState.selectedIdx = -1;
            this.updateElementEditor();
            return;
        }

        // 选择模式下：检查是否点击了已有框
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

        // 选择模式下点击空白 → 取消选择
        canvasState.selectedIdx = -1;
        this.updateElementEditor();
        this.updateElementList();
        this.redraw();
    }

    onMouseMove(e) {
        const [mx, my] = this.getCanvasCoords(e);

        if (canvasState.drawing) {
            const sb = canvasState.startBox;
            // 保留原始起点，计算归一化矩形
            const x1 = canvasState.startX, y1 = canvasState.startY;
            const x2 = mx, y2 = my;
            sb.x = Math.min(x1, x2);
            sb.y = Math.min(y1, y2);
            sb.w = Math.abs(x2 - x1);
            sb.h = Math.abs(y2 - y1);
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
        let changed = false;
        if (canvasState.drawing) {
            const sb = canvasState.startBox;
            // 只有框足够大才创建
            if (sb.w > 0.02 && sb.h > 0.02) {
                const newType = canvasState.drawMode || 'obj';
                canvasState.boxes.push({
                    x: sb.x, y: sb.y, w: sb.w, h: sb.h,
                    type: newType, text: '', desc: '', palette: [],
                });
                canvasState.selectedIdx = canvasState.boxes.length - 1;
                this.updateElementEditor();
                this.updateElementList();
                changed = true;
            }
            canvasState.drawing = false;
            canvasState.startBox = null;
            // 绘制后保持绘制模式（可连续创建），再次点击按钮或按 Esc 退出
        }

        // 拖拽/缩放完成后也触发预览
        if (canvasState.dragging || canvasState.resizing) {
            changed = true;
        }

        canvasState.dragging = false;
        canvasState.resizing = false;
        canvasState.resizeHandle = -1;
        this.redraw();
        if (changed) this.autoUpdate();
    }

    onDoubleClick(e) {
        const [mx, my] = this.getCanvasCoords(e);
        const hitIdx = this.hitTestBox(mx * this.canvas.width, my * this.canvas.height);
        if (hitIdx >= 0) {
            canvasState.selectedIdx = hitIdx;
            this.updateElementEditor();
            this.updateElementList();
            this.redraw();
            this.showInlineEditor();
        }
    }

    // ============================================================
    // 画布内联编辑
    // ============================================================
    showInlineEditor() {
        const inlineEditor = this.panel.querySelector('#ideo4-inline-editor');
        const wrapper = this.panel.querySelector('#ideo4-canvas-wrapper');
        if (!inlineEditor || !wrapper || canvasState.selectedIdx < 0) return;

        const box = canvasState.boxes[canvasState.selectedIdx];
        const w = this.canvas.width;
        const h = this.canvas.height;

        // 计算元素在画布上的像素位置
        const x = box.x * w;
        const y = box.y * h;
        const bw = box.w * w;
        const bh = box.h * h;

        // 获取 wrapper 的实际显示尺寸
        const wrapperRect = wrapper.getBoundingClientRect();
        const scaleX = wrapperRect.width / w;
        const scaleY = wrapperRect.height / h;

        // 将元素位置映射到 wrapper 的百分比
        const pLeft = (x / w) * 100;
        const pTop = (y / h) * 100;
        const pWidth = (bw / w) * 100;

        // 设置浮层位置（在元素上方）
        const floatTop = Math.max(0, pTop - 15);
        inlineEditor.style.left = Math.max(0, Math.min(100 - pWidth, pLeft)) + '%';
        inlineEditor.style.top = floatTop + '%';
        inlineEditor.style.width = Math.min(100, pWidth + 10) + '%';
        inlineEditor.style.display = '';

        // 填充数据
        this.panel.querySelector('#ideo4-inline-title').textContent =
            '编辑元素 #' + (canvasState.selectedIdx + 1) + ' (' + (box.type === 'text' ? '文字' : '物体') + ')';
        this.panel.querySelector('#ideo4-inline-desc').value = box.desc || '';
        this.panel.querySelector('#ideo4-inline-text').value = box.text || '';
        this.panel.querySelector('#ideo4-inline-text-row').style.display = box.type === 'text' ? '' : 'none';
        const palStr = (box.palette || []).join(', ');
        this.panel.querySelector('#ideo4-inline-palette').value = palStr;
        const pal = parseHexPalette(palStr);
        this.panel.querySelector('#ideo4-inline-color').value = pal.length > 0 ? pal[0] : '#6366f1';

        // 聚焦描述
        setTimeout(() => this.panel.querySelector('#ideo4-inline-desc')?.focus(), 100);
    }

    hideInlineEditor() {
        const el = this.panel.querySelector('#ideo4-inline-editor');
        if (el) el.style.display = 'none';
    }

    // 绑定内联编辑器事件
    bindInlineEditor() {
        // 关闭按钮
        this.panel.querySelector('#ideo4-inline-close')?.addEventListener('click', () => this.hideInlineEditor());

        // 描述变更
        this.panel.querySelector('#ideo4-inline-desc')?.addEventListener('input', () => {
            if (canvasState.selectedIdx < 0) return;
            canvasState.boxes[canvasState.selectedIdx].desc = this.panel.querySelector('#ideo4-inline-desc').value;
            this.updateElementList();
            this.redraw();
            this.autoUpdate();
        });

        // 文本内容变更
        this.panel.querySelector('#ideo4-inline-text')?.addEventListener('input', () => {
            if (canvasState.selectedIdx < 0) return;
            canvasState.boxes[canvasState.selectedIdx].text = this.panel.querySelector('#ideo4-inline-text').value;
            this.updateElementList();
            this.redraw();
            this.autoUpdate();
        });

        // 颜色选择器变更 → 添加到色板
        this.panel.querySelector('#ideo4-inline-color')?.addEventListener('change', () => {
            if (canvasState.selectedIdx < 0) return;
            const colorInput = this.panel.querySelector('#ideo4-inline-color');
            const paletteInput = this.panel.querySelector('#ideo4-inline-palette');
            const newColor = colorInput.value.toUpperCase();
            const existing = parseHexPalette(paletteInput.value);
            if (!existing.includes(newColor)) {
                existing.push(newColor);
                paletteInput.value = existing.join(', ');
                canvasState.boxes[canvasState.selectedIdx].palette = existing;
                this.updateElementList();
                this.redraw();
                this.autoUpdate();
            }
        });

        // 色板文本变更
        this.panel.querySelector('#ideo4-inline-palette')?.addEventListener('input', () => {
            if (canvasState.selectedIdx < 0) return;
            const val = this.panel.querySelector('#ideo4-inline-palette').value;
            canvasState.boxes[canvasState.selectedIdx].palette = parseHexPalette(val);
            this.redraw();
            this.autoUpdate();
        });

        // 点击画布外空白区域关闭内联编辑器
        this.canvas?.addEventListener('mousedown', (e) => {
            const inlineEditor = this.panel.querySelector('#ideo4-inline-editor');
            if (!inlineEditor || inlineEditor.style.display === 'none') return;
            // 如果点击的不是内联编辑器本身
            if (e.target !== inlineEditor && !inlineEditor.contains(e.target)) {
                // 点击的是画布上的框 → 不关闭（让 onMouseDown 处理选中）
                // 点击的是空白区域 → 关闭
                const [mx, my] = this.getCanvasCoords(e);
                const hitIdx = this.hitTestBox(mx * this.canvas.width, my * this.canvas.height);
                if (hitIdx < 0) {
                    this.hideInlineEditor();
                }
            }
        });
    }

    // 更新绘制模式按钮的高亮状态 + 提示
    updateDrawModeButtons() {
        const objBtn = this.panel.querySelector('[data-action="add-obj"]');
        const textBtn = this.panel.querySelector('[data-action="add-text"]');

        if (canvasState.drawMode === 'obj') {
            objBtn.classList.add('active');
            objBtn.classList.add('active');
            objBtn.textContent = '绘制中... (点击取消)';
            textBtn.classList.remove('active');
            textBtn.textContent = '添加文字';
        } else if (canvasState.drawMode === 'text') {
            textBtn.classList.add('active');
            textBtn.textContent = '绘制中... (点击取消)';
            objBtn.classList.remove('active');
            objBtn.textContent = '添加物体';
        } else {
            objBtn.classList.remove('active');
            objBtn.textContent = '添加物体';
            textBtn.classList.remove('active');
            textBtn.textContent = '添加文字';
        }

        // 更新画布光标和提示
        if (this.canvas) {
            if (canvasState.drawMode === 'obj') {
                this.canvas.style.cursor = 'crosshair';
            } else if (canvasState.drawMode === 'text') {
                this.canvas.style.cursor = 'text';
            } else {
                this.canvas.style.cursor = 'default';
            }
        }

        // 更新画布标题提示
        const title = this.panel.querySelector('#ideo4-canvas-title');
        if (title) {
            if (canvasState.drawMode === 'obj') {
                title.textContent = '绘制物体模式 - 在画布上拖拽创建';
            } else if (canvasState.drawMode === 'text') {
                title.textContent = '绘制文字模式 - 在画布上拖拽创建';
            } else {
                title.textContent = '画布 (拖拽创建 / 双击编辑 / 角点缩放)';
            }
        }
    }

    // 比例变更时同步画布尺寸（使用实际宽高）
    updateCanvasRatioStyle() {
        if (!this.canvasWrapper) return;
        const w = canvasState.customWidth || 1024;
        const h = canvasState.customHeight || 1024;
        this.canvasWrapper.style.aspectRatio = w + '/' + h;
        setTimeout(() => {
            this.resizeCanvas();
            this.redraw();
        }, 50);
    }

    // 根据当前比例和尺寸等级同步宽高输入
    syncDimensionsFromRatio() {
        const [rw, rh] = parseRatio(canvasState.ratio);
        const [w, h] = dimensionsForRatio(rw, rh, canvasState.sizeTier);
        canvasState.customWidth = w;
        canvasState.customHeight = h;
        const wEl = this.panel.querySelector('#ideo4-width');
        const hEl = this.panel.querySelector('#ideo4-height');
        if (wEl) wEl.value = w;
        if (hEl) hEl.value = h;
        this.updateCanvasRatioStyle();
    }

    // ============================================================
    // 控件绑定
    // ============================================================
    bindControlEvents() {
        // 面板拖拽移动
        this.initDrag();

        // 关闭/最小化
        this.panel.querySelector('#ideo4-btn-close').addEventListener('click', () => {
            this.hide();
        });
        this.panel.querySelector('#ideo4-btn-minimize').addEventListener('click', () => {
            const body = this.panel.querySelector('.ideogram4-body');
            body.style.display = body.style.display === 'none' ? '' : 'none';
        });

        // 工具栏：模式切换 + 操作
        this.panel.querySelectorAll('[data-action]').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.action;
                if (action === 'add-obj') {
                    // 切换物体绘制模式
                    if (canvasState.drawMode === 'obj') {
                        canvasState.drawMode = null;
                    } else {
                        canvasState.drawMode = 'obj';
                    }
                    this.updateDrawModeButtons();
                }
                else if (action === 'add-text') {
                    // 切换文字绘制模式
                    if (canvasState.drawMode === 'text') {
                        canvasState.drawMode = null;
                    } else {
                        canvasState.drawMode = 'text';
                    }
                    this.updateDrawModeButtons();
                }
                else if (action === 'delete') { this.deleteSelected(); this.autoUpdate(); }
                else if (action === 'clear') { this.clearAll(); this.autoUpdate(); }
            });
        });

        // 参数控件（更新 canvasState + 触发自动预览）
        const bindInput = (id, key) => {
            const el = this.panel.querySelector(`#${id}`);
            if (el) {
                el.addEventListener('input', () => { canvasState[key] = el.value; this.autoUpdate(); });
                el.addEventListener('change', () => { canvasState[key] = el.value; this.autoUpdate(); });
            }
        };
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

        // ---- 尺寸输入（64取整 + 比例同步） ----
        const syncFromDimensions = () => {
            const wEl = this.panel.querySelector('#ideo4-width');
            const hEl = this.panel.querySelector('#ideo4-height');
            if (!wEl || !hEl) return;
            let w = round64(parseInt(wEl.value) || 1024);
            let h = round64(parseInt(hEl.value) || 1024);
            if (w < 64) w = 64;
            if (h < 64) h = 64;
            wEl.value = w;
            hEl.value = h;
            canvasState.customWidth = w;
            canvasState.customHeight = h;
            // 计算比例并更新按钮激活状态
            const ratioStr = computeRatioString(w, h);
            canvasState.ratio = ratioStr;
            this.panel.querySelectorAll('.ideogram4-ratio-btn').forEach(b => {
                b.classList.toggle('active', b.dataset.ratio === ratioStr);
            });
            this.updateCanvasRatioStyle();
            this.autoUpdate();
        };

        this.panel.querySelector('#ideo4-width')?.addEventListener('input', syncFromDimensions);
        this.panel.querySelector('#ideo4-width')?.addEventListener('change', syncFromDimensions);
        this.panel.querySelector('#ideo4-height')?.addEventListener('input', syncFromDimensions);
        this.panel.querySelector('#ideo4-height')?.addEventListener('change', syncFromDimensions);

        // 尺寸等级切换时同步宽高 + 触发预览
        const onSizeTierChange = () => {
            const el = this.panel.querySelector('#ideo4-size-tier');
            if (el) canvasState.sizeTier = el.value;
            this.syncDimensionsFromRatio();
            this.autoUpdate();
        };
        this.panel.querySelector('#ideo4-size-tier')?.addEventListener('change', onSizeTierChange);
        this.panel.querySelector('#ideo4-size-tier')?.addEventListener('input', onSizeTierChange);

        // 全局色板：颜色选择器添加色
        this.panel.querySelector('#ideo4-global-add-color')?.addEventListener('click', () => {
            const colorInput = this.panel.querySelector('#ideo4-global-color');
            const paletteInput = this.panel.querySelector('#ideo4-palette');
            if (!colorInput || !paletteInput) return;
            const newColor = colorInput.value.toUpperCase();
            const existing = parseHexPalette(paletteInput.value);
            if (!existing.includes(newColor)) {
                existing.push(newColor);
                paletteInput.value = existing.join(', ');
                canvasState.colorPalette = paletteInput.value;
                this.autoUpdate();
            }
        });
        // 颜色选择器变更时自动添加
        this.panel.querySelector('#ideo4-global-color')?.addEventListener('change', () => {
            this.panel.querySelector('#ideo4-global-add-color')?.click();
        });

        // 风格切换时显示/隐藏对应区域
        this.panel.querySelector('#ideo4-style').addEventListener('change', (e) => {
            canvasState.style = e.target.value;
            this.panel.querySelector('#ideo4-photo-section').style.display = e.target.value === 'photo' ? '' : 'none';
            this.panel.querySelector('#ideo4-artstyle-section').style.display = e.target.value === 'art_style' ? '' : 'none';
            this.autoUpdate();
        });

        // 预设标签点击（更新输入框 + 触发预览）
        this.panel.querySelectorAll('.ideogram4-tag').forEach(tag => {
            tag.addEventListener('click', () => {
                const field = tag.dataset.field;
                const value = tag.dataset.value;
                const input = this.panel.querySelector(`#ideo4-${field === 'art_style' ? 'artstyle' : field}`);
                if (input) {
                    input.value = input.value ? input.value + ', ' + value : value;
                    canvasState[field] = input.value;
                    this.autoUpdate();
                }
            });
        });

        // 元素编辑控件（含自动预览）
        const bindElemInput = (id, key) => {
            const el = this.panel.querySelector(`#${id}`);
            if (el) {
                el.addEventListener('input', () => { this.updateSelectedElement(key, el.value); this.autoUpdate(); });
                el.addEventListener('change', () => { this.updateSelectedElement(key, el.value); this.autoUpdate(); });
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

        // 颜色选择器：点击添加当前颜色到色板
        this.panel.querySelector('#ideo4-elem-add-color')?.addEventListener('click', () => {
            const colorInput = this.panel.querySelector('#ideo4-elem-color');
            const paletteInput = this.panel.querySelector('#ideo4-elem-palette');
            if (!colorInput || !paletteInput) return;
            const newColor = colorInput.value.toUpperCase();
            const existing = parseHexPalette(paletteInput.value);
            if (!existing.includes(newColor)) {
                existing.push(newColor);
                paletteInput.value = existing.join(', ');
                this.updateSelectedElement('palette', paletteInput.value);
                this.autoUpdate();
            }
        });

        // 颜色选择器：直接选色时添加到色板
        this.panel.querySelector('#ideo4-elem-color')?.addEventListener('change', () => {
            // 自动添加颜色到色板
            this.panel.querySelector('#ideo4-elem-add-color')?.click();
        });

        // ---- 一键发送到节点（构建 + 发送） ----
        this.panel.querySelector('#ideo4-btn-send').addEventListener('click', () => this.sendToNodes());

        // ---- 复制按钮 ----
        this.panel.querySelector('#ideo4-btn-copy').addEventListener('click', () => {
            if (this.outputTextarea && this.outputTextarea.value) {
                navigator.clipboard.writeText(this.outputTextarea.value).then(() => {
                    alert('已复制到剪贴板');
                });
            }
        });

        // ---- 比例按钮（触发预览 + 更新画布尺寸 + 同步宽高输入） ----
        this.panel.querySelectorAll('[data-ratio]').forEach(btn => {
            btn.addEventListener('click', () => {
                canvasState.ratio = btn.dataset.ratio;
                this.panel.querySelectorAll('.ideogram4-ratio-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.syncDimensionsFromRatio();
                this.autoUpdate();
            });
        });

        // ---- 绑定内联编辑器事件 ----
        this.bindInlineEditor();

        // ---- 初始自动预览（同步尺寸 + 比例） ----
        setTimeout(() => {
            this.syncDimensionsFromRatio();
            this.autoUpdate();
        }, 100);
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
        const paletteStr = (box.palette || []).join(', ');
        this.panel.querySelector('#ideo4-elem-palette').value = paletteStr;
        // 同步颜色选择器：如果有色板，取第一个颜色；否则用默认色
        const colorInput = this.panel.querySelector('#ideo4-elem-color');
        if (colorInput) {
            const pal = parseHexPalette(paletteStr);
            colorInput.value = pal.length > 0 ? pal[0] : '#c4a87a';
        }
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
        // 从自定义宽高计算简化比例（如 1920×1080 → 16:9）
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
                    const wi = node.widgets.findIndex(w => w === widget);

                    // ---- 调试：打印 widget 结构 ----
                    console.log('[Ideogram4] 更新 canvas_data widget:', {
                        widgetName: widget.name,
                        widgetType: widget.type,
                        hasElement: !!widget.element,
                        hasCanvas: !!widget.canvas,
                        computedValue: typeof widget.computeValue === 'function',
                        widgetKeys: Object.keys(widget).filter(k => k !== 'parent' && k !== 'graph'),
                    });

                    // ---- 方法1: 直接设置 widget.value ----
                    widget.value = result.json;

                    // ---- 方法2: 更新 widgets_values ----
                    if (wi >= 0) {
                        if (!node.widgets_values) {
                            node.widgets_values = [];
                        }
                        node.widgets_values[wi] = result.json;
                    }

                    // ---- 方法3: 尝试所有可能的 DOM 元素引用 ----
                    const domCandidates = [
                        widget.element,
                        widget.canvas,
                        node.widgets_area?.querySelector('textarea'),
                        node.widgets_area?.querySelector('input'),
                    ];
                    for (const el of domCandidates) {
                        if (el && typeof el.value !== 'undefined') {
                            const oldVal = el.value;
                            el.value = result.json;
                            el.dispatchEvent(new Event('input', { bubbles: true }));
                            console.log('[Ideogram4] 更新 DOM 元素:', {
                                tag: el.tagName,
                                oldLen: oldVal?.length,
                                newLen: result.json.length,
                            });
                        }
                    }

                    // ---- 方法4: 尝试通过 widget.computeValue 更新（部分 ComfyUI 版本）----
                    if (typeof widget.computeValue === 'function') {
                        const orig = widget.computeValue;
                        widget.computeValue = () => {
                            try { return orig.call(widget); } catch(e) {}
                            return result.json;
                        };
                        console.log('[Ideogram4] 已覆盖 computeValue');
                    }

                    // ---- 方法5: 跳过 widget.setValue（ComfyUI 内部有参数格式限制，会报错）----
                    // 值已通过 widget.value、widgets_values、DOM 元素三种方式更新

                    // ---- 方法6: 尝试通过 node.setProperty 存储（序列化时会包含）----
                    try {
                        node.setProperty?.('canvas_data', result.json);
                    } catch(e) {}

                    // ---- 触发 widget 回调 ----
                    if (typeof widget.callback === 'function') {
                        try { widget.callback(result.json, widget); } catch (e) {}
                    }

                    // ---- 标记变更 ----
                    node.setDirtyCanvas(true, true);
                    graph.change();

                    updated++;
                }
            }
        }

        if (updated > 0) {
            app.ui.dialog.close();
            console.log(`[Ideogram4] 已更新 ${updated} 个节点的画布数据（用户手动 Queue 后生效）`);
        } else {
            // 如果没有找到节点，提示用户
            console.warn('[Ideogram4] 未找到 Ideogram4 画布节点，请先添加一个');
        }
    }

    // ============================================================
    // 显示/隐藏
    // ============================================================
    show() {
        // 使用 style 直接控制 display，确保不被 ComfyUI 全局 CSS 覆盖
        this.panel.style.display = 'flex';
        this.resizeCanvas();
        this.redraw();
    }

    hide() {
        this.panel.style.display = 'none';
    }

    toggle() {
        if (this.panel.style.display === 'none' || this.panel.classList.contains('hidden')) {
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

/** 打开画布面板的全局函数（可被任意按钮/调试调用） */
window.__Ideogram4OpenCanvas = () => {
    console.log('[Ideogram4] 尝试打开画布面板...');
    if (canvasPanel) {
        try {
            canvasPanel.show();
            console.log('[Ideogram4] 画布面板已打开');
        } catch(e) {
            console.error('[Ideogram4] 打开面板失败:', e);
        }
    } else {
        console.warn('[Ideogram4] canvasPanel 尚未初始化');
    }
};

app.registerExtension({
    name: "Ideogram4.BenBen.Canvas",

    async setup() {
        // 初始化画布面板
        console.log('[Ideogram4] 开始初始化面板...');
        canvasPanel = new Ideogram4CanvasPanel();
        console.log('[Ideogram4] 面板初始化完成');

        // ---- 通用函数：往菜单容器加按钮 ----
        const addMenuBtn = () => {
            const selectors = [
                '.comfy-menu',           // ComfyUI V1
                '.comfyui-menu',         // ComfyUI V3
                '.comfy-menu-handle',    // 旧版 handle
                '.comfyui-sidebar',      // V3 sidebar
                '.comfyui-toolbar',      // V3 toolbar
            ];
            for (const sel of selectors) {
                const menu = document.querySelector(sel);
                if (menu) {
                    // 避免重复添加
                    if (menu.querySelector('.ideogram4-menu-btn')) return true;
                    const btn = document.createElement('button');
                    btn.textContent = 'Ideogram4 画布';
                    btn.className = 'ideogram4-menu-btn';
                    btn.onclick = (e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        window.__Ideogram4OpenCanvas();
                    };
                    menu.appendChild(btn);
                    console.log('[Ideogram4] 菜单按钮已添加到:', sel);
                    return true;
                }
            }
            return false;
        };

        if (!addMenuBtn()) {
            console.log('[Ideogram4] 等待菜单容器出现...');
            const observer = new MutationObserver(() => {
                if (addMenuBtn()) {
                    observer.disconnect();
                }
            });
            observer.observe(document.body, { childList: true, subtree: true });
        }

        // ---- 浮动按钮（永远保证可点击） ----
        if (!document.querySelector('.ideogram4-float-btn')) {
            const floatBtn = document.createElement('button');
            floatBtn.className = 'ideogram4-float-btn';
            floatBtn.textContent = '🎨';
            floatBtn.title = '打开 Ideogram4 画布';
            floatBtn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                window.__Ideogram4OpenCanvas();
            };
            document.body.appendChild(floatBtn);
            console.log('[Ideogram4] 浮动按钮已添加');
        }
    },

    async beforeRegisterNodeDef(nodeType, nodeData, app) {
        console.log('[Ideogram4] beforeRegisterNodeDef 触发:', nodeData.name);
        
        if (nodeData.name === 'Ideogram4Canvas') {
            console.log('[Ideogram4] 找到 Ideogram4Canvas，正在添加按钮...');
            
            const origOnCreated = nodeType.prototype.onNodeCreated;
            
            nodeType.prototype.onNodeCreated = function() {
                if (origOnCreated) origOnCreated.apply(this, arguments);
                
                // 方法1: 标准 ComfyUI V1 addWidget
                if (typeof this.addWidget === 'function') {
                    try {
                        this.addWidget('button', '打开画布', 'open_canvas', () => {
                            window.__Ideogram4OpenCanvas();
                        });
                        console.log('[Ideogram4] addWidget 按钮成功');
                        return;
                    } catch(e) {
                        console.warn('[Ideogram4] addWidget 异常:', e);
                    }
                }
                
                // 方法2: 延迟等待 DOM 就绪后追加按钮
                const tryAddDomBtn = () => {
                    if (!this.widgets_area || !this.widgets_area.appendChild) return false;
                    // 避免重复添加
                    if (this.querySelector && this.querySelector('.ideo4-open-canvas-btn')) return true;
                    try {
                        const btn = document.createElement('button');
                        btn.textContent = '打开画布';
                        btn.className = 'ideo4-open-canvas-btn';
                        btn.onclick = (e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            window.__Ideogram4OpenCanvas();
                        };
                        this.widgets_area.appendChild(btn);
                        console.log('[Ideogram4] DOM 按钮添加成功');
                        return true;
                    } catch(e2) {
                        console.warn('[Ideogram4] DOM 添加按钮失败:', e2);
                        return false;
                    }
                };
                
                if (!tryAddDomBtn()) {
                    // 延迟重试（等待 widgets_area 渲染完成）
                    setTimeout(() => tryAddDomBtn(), 500);
                }
            };
            
            // 添加节点双击/点击处理（无论按钮是否存在，点击节点也能打开画布）
            const origOnMouseDown = nodeType.prototype.onMouseDown;
            nodeType.prototype.onMouseDown = function(e) {
                if (origOnMouseDown) origOnMouseDown.apply(this, arguments);
                // 双击节点标题区域打开画布
            };
            
            // 在节点上添加一个可点击的标记（onDrawForeground 绘制提示）
            const origOnDrawForeground = nodeType.prototype.onDrawForeground;
            nodeType.prototype.onDrawForeground = function(ctx) {
                if (origOnDrawForeground) origOnDrawForeground.apply(this, arguments);
                // 可以在这里绘制额外提示
            };
        }
    },
});

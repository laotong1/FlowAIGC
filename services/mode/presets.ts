// 模型预设库
// 这些 ModelDef 不会在启动时自动注入 MODEL_REGISTRY
// 仅作为 SettingsModal 添加模型时"快速预填"的数据源
// 用户添加后会被深拷贝到具体模型的 ModelConfig._modelDef 中（快照语义）

import type { ModelDef, ProtocolMeta, ProtocolId, ModelRules } from "./types";

// --- 协议元信息（"自定义协议"模式 UI 渲染来源）---
export const PROTOCOLS: Record<ProtocolId, ProtocolMeta> = {
    'CHAT_IMAGE': {
        id: 'CHAT_IMAGE',
        label: 'Chat 多模态生图',
        category: 'IMAGE',
        description: 'OpenAI chat-completions 风格返图，高分辨率自动切换 Gemini Native',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/v1/chat/completions',
    },
    'BANANA_EDIT_ASYNC': {
        id: 'BANANA_EDIT_ASYNC',
        label: 'Banana 异步编辑',
        category: 'IMAGE',
        description: '专有端点 /api/gemini/nano-banana 异步轮询',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/api/gemini/nano-banana',
    },
    'IMAGE_GEN_OPENAI': {
        id: 'IMAGE_GEN_OPENAI',
        label: 'OpenAI 标准生图',
        category: 'IMAGE',
        description: '/v1/images/generations 同步返图（Flux / Jimeng / Zimage / Qwen 等）',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/v1/images/generations',
    },
    'MJ_MODAL': {
        id: 'MJ_MODAL',
        label: 'Midjourney Modal',
        category: 'IMAGE',
        description: 'Midjourney 提交端点 /mj/submit/modal',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/mj/submit/modal',
    },
    'VIDEO_GEN_CHAT': {
        id: 'VIDEO_GEN_CHAT',
        label: 'Chat 返视频',
        category: 'VIDEO',
        description: 'chat-completions 单次返视频 URL（Sora 2 风格）',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/v1/chat/completions',
    },
    'VIDEO_GEN_TASK_QUERY': {
        id: 'VIDEO_GEN_TASK_QUERY',
        label: '视频任务轮询',
        category: 'VIDEO',
        description: 'create + ?id= 轮询（Veo / Grok 风格）',
        requiresQueryEndpoint: true,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/v1/video/create',
        defaultQueryEndpoint: '/v1/video/query',
    },
    'VIDEO_GEN_MINIMAX': {
        id: 'VIDEO_GEN_MINIMAX',
        label: 'MiniMax 三阶段',
        category: 'VIDEO',
        description: 'create + query + files/retrieve 三段式',
        requiresQueryEndpoint: true,
        requiresDownloadEndpoint: true,
        defaultEndpoint: '/v1/video_generation',
        defaultQueryEndpoint: '/v1/query/video_generation',
        defaultDownloadEndpoint: '/v1/files/retrieve',
    },
    'VIDEO_GEN_KLING_OMNI': {
        id: 'VIDEO_GEN_KLING_OMNI',
        label: 'Kling Omni',
        category: 'VIDEO',
        description: '/kling/v1/videos/omni-video 任务轮询',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/kling/v1/videos/omni-video',
    },
    'VIDEO_GEN_KLING': {
        id: 'VIDEO_GEN_KLING',
        label: 'Kling 标准',
        category: 'VIDEO',
        description: '/kling/v1/videos/{text2video|image2video} 任务轮询',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/kling/v1/videos',
    },
    'VIDEO_GEN_FORM': {
        id: 'VIDEO_GEN_FORM',
        label: 'Multipart 视频',
        category: 'VIDEO',
        description: 'multipart/form-data 上传 + 任务轮询（即梦 Seedance 风格）',
        requiresQueryEndpoint: false,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/v1/videos',
    },
    'VIDEO_GEN_ALIBAILIAN': {
        id: 'VIDEO_GEN_ALIBAILIAN',
        label: '阿里百炼',
        category: 'VIDEO',
        description: 'input/parameters 嵌套 + DashScope 任务查询',
        requiresQueryEndpoint: true,
        requiresDownloadEndpoint: false,
        defaultEndpoint: '/alibailian/api/v1/services/aigc/video-generation/video-synthesis',
        defaultQueryEndpoint: '/alibailian/api/v1/tasks/{id}',
    },
};

// --- 公用规则常量 ---
const BASE_RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9'];
const EXTENDED_RATIOS = ['1:1', '3:4', '4:3', '9:16', '16:9', '21:9', '9:21'];

// --- 预设库 ---
// key 是预设标识符（用户添加时默认作为显示名，但可改）
// 协议、modelId、endpoint、rules 是核心数据
export const PRESETS: Record<string, ModelDef> = {
    // ============ 图像模型 ============
    'BananaPro': {
        id: 'gemini-3-pro-image-preview',
        name: 'Banana Pro',
        protocol: 'CHAT_IMAGE',
        category: 'IMAGE',
        defaultEndpoint: '/v1/chat/completions',
        rules: { resolutions: ['1k', '2k', '4k'], ratios: BASE_RATIOS },
        presetKey: 'BananaPro',
    },
    'Banana': {
        id: 'gemini-2.5-flash-image-preview',
        name: 'Banana',
        protocol: 'CHAT_IMAGE',
        category: 'IMAGE',
        defaultEndpoint: '/v1/chat/completions',
        rules: { resolutions: ['1k'], ratios: BASE_RATIOS },
        presetKey: 'Banana',
    },
    'Banana Pro Edit': {
        id: 'gemini-3-pro-image-preview',
        name: 'Banana Pro Edit',
        protocol: 'BANANA_EDIT_ASYNC',
        category: 'IMAGE',
        defaultEndpoint: '/api/gemini/nano-banana',
        rules: { resolutions: ['1k', '2k', '4k'], ratios: EXTENDED_RATIOS, supportsEdit: true },
        presetKey: 'Banana Pro Edit',
    },
    'Flux2': {
        id: 'flux-kontext-pro',
        name: 'Flux 2',
        protocol: 'IMAGE_GEN_OPENAI',
        category: 'IMAGE',
        defaultEndpoint: '/v1/images/generations',
        rules: { resolutions: ['1k', '2k'], ratios: BASE_RATIOS },
        presetKey: 'Flux2',
    },
    '即梦 4.5': {
        id: 'doubao-seedream-4-5-251128',
        name: 'Jimeng 4.5',
        protocol: 'IMAGE_GEN_OPENAI',
        category: 'IMAGE',
        defaultEndpoint: '/v1/images/generations',
        rules: { resolutions: ['1k', '2k', '4k'], ratios: BASE_RATIOS },
        presetKey: '即梦 4.5',
    },
    '即梦 4': {
        id: 'doubao-seedream-4-0-250828',
        name: 'Jimeng 4',
        protocol: 'IMAGE_GEN_OPENAI',
        category: 'IMAGE',
        defaultEndpoint: '/v1/images/generations',
        rules: { resolutions: ['1k'], ratios: BASE_RATIOS },
        presetKey: '即梦 4',
    },
    'Zimage': {
        id: 'z-image-turbo',
        name: 'Qwen Zimage',
        protocol: 'IMAGE_GEN_OPENAI',
        category: 'IMAGE',
        defaultEndpoint: '/v1/images/generations',
        rules: { resolutions: ['1k'], ratios: BASE_RATIOS },
        presetKey: 'Zimage',
    },
    'Qwenedit': {
        id: 'qwen-image-edit',
        name: 'Qwen Edit',
        protocol: 'IMAGE_GEN_OPENAI',
        category: 'IMAGE',
        defaultEndpoint: '/v1/images/generations',
        rules: { resolutions: ['1k'], ratios: BASE_RATIOS, supportsEdit: true },
        presetKey: 'Qwenedit',
    },
    'MJ': {
        id: 'mj_modal',
        name: 'Midjourney',
        protocol: 'MJ_MODAL',
        category: 'IMAGE',
        defaultEndpoint: '/mj/submit/modal',
        rules: { resolutions: ['1k'], ratios: BASE_RATIOS },
        presetKey: 'MJ',
    },

    // ============ 视频模型 ============
    'Sora 2': {
        id: 'sora-2',
        name: 'Sora 2',
        protocol: 'VIDEO_GEN_CHAT',
        category: 'VIDEO',
        defaultEndpoint: '/v1/chat/completions',
        rules: { resolutions: ['720p', '1080p'], durations: ['4s', '8s', '12s'], ratios: ['16:9', '9:16'], maxInputImages: 2 },
        presetKey: 'Sora 2',
    },
    'Veo 3.1 Fast': {
        id: 'veo3.1',
        name: 'Veo 3.1 Fast',
        protocol: 'VIDEO_GEN_TASK_QUERY',
        category: 'VIDEO',
        defaultEndpoint: '/v1/video/create',
        defaultQueryEndpoint: '/v1/video/query',
        rules: { resolutions: ['720p', '1080p'], durations: ['8s'], ratios: ['16:9', '9:16'], maxInputImages: 3 },
        presetKey: 'Veo 3.1 Fast',
    },
    'Veo 3.1 Pro': {
        id: 'veo3.1-pro',
        name: 'Veo 3.1 Pro',
        protocol: 'VIDEO_GEN_TASK_QUERY',
        category: 'VIDEO',
        defaultEndpoint: '/v1/video/create',
        defaultQueryEndpoint: '/v1/video/query',
        rules: { resolutions: ['720p', '1080p'], durations: ['8s'], ratios: ['16:9', '9:16'], maxInputImages: 1 },
        presetKey: 'Veo 3.1 Pro',
    },
    'Grok video 3': {
        id: 'grok-video-3',
        name: 'Grok Video',
        protocol: 'VIDEO_GEN_TASK_QUERY',
        category: 'VIDEO',
        defaultEndpoint: '/v1/video/create',
        defaultQueryEndpoint: '/v1/video/query',
        rules: { resolutions: ['720p'], durations: ['6s'], ratios: ['1:1', '3:2', '2:3'], maxInputImages: 1 },
        presetKey: 'Grok video 3',
    },
    '海螺2.0': {
        id: 'MiniMax-Hailuo-02',
        name: 'Hailuo 2.0',
        protocol: 'VIDEO_GEN_MINIMAX',
        category: 'VIDEO',
        defaultEndpoint: '/v1/video_generation',
        defaultQueryEndpoint: '/v1/query/video_generation',
        defaultDownloadEndpoint: '/v1/files/retrieve',
        rules: { resolutions: ['768p', '1080p'], durations: ['6s'], ratios: ['16:9', '9:16', '1:1'], maxInputImages: 2, hasPromptExtend: true },
        presetKey: '海螺2.0',
    },
    '海螺2.3': {
        id: 'MiniMax-Hailuo-2.3',
        name: 'Hailuo 2.3',
        protocol: 'VIDEO_GEN_MINIMAX',
        category: 'VIDEO',
        defaultEndpoint: '/v1/video_generation',
        defaultQueryEndpoint: '/v1/query/video_generation',
        defaultDownloadEndpoint: '/v1/files/retrieve',
        rules: { resolutions: ['768p', '1080p'], durations: ['6s'], ratios: ['16:9', '9:16', '1:1'], maxInputImages: 2, hasPromptExtend: true },
        presetKey: '海螺2.3',
    },
    'Kling O1 Pro': {
        id: 'kling-omni-video',
        name: 'Kling O1 Pro',
        protocol: 'VIDEO_GEN_KLING_OMNI',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos/omni-video',
        rules: { resolutions: ['1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16', '1:1'], maxInputImages: 2 },
        presetKey: 'Kling O1 Pro',
    },
    'Kling O1 Std': {
        id: 'kling-omni-video',
        name: 'Kling O1 Std',
        protocol: 'VIDEO_GEN_KLING_OMNI',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos/omni-video',
        rules: { resolutions: ['1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16', '1:1'], maxInputImages: 2 },
        presetKey: 'Kling O1 Std',
    },
    'Kling 2.5 Pro': {
        id: 'kling-v2-5-turbo',
        name: 'Kling 2.5 Pro',
        protocol: 'VIDEO_GEN_KLING',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16'], maxInputImages: 2 },
        presetKey: 'Kling 2.5 Pro',
    },
    'Kling 2.5 Std': {
        id: 'kling-v2-5-turbo',
        name: 'Kling 2.5 Std',
        protocol: 'VIDEO_GEN_KLING',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16'], maxInputImages: 2 },
        presetKey: 'Kling 2.5 Std',
    },
    'Kling 2.6 ProNS': {
        id: 'kling-v2-6-turbo',
        name: 'Kling 2.6 ProNS',
        protocol: 'VIDEO_GEN_KLING',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16'], maxInputImages: 2 },
        presetKey: 'Kling 2.6 ProNS',
    },
    'Kling 2.6 ProYS': {
        id: 'kling-v2-6-turbo',
        name: 'Kling 2.6 ProYS',
        protocol: 'VIDEO_GEN_KLING',
        category: 'VIDEO',
        defaultEndpoint: '/kling/v1/videos',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: ['16:9', '9:16'], maxInputImages: 2 },
        presetKey: 'Kling 2.6 ProYS',
    },
    '即梦 3.5': {
        id: 'doubao-seedance-1-5-pro',
        name: '即梦 3.5',
        protocol: 'VIDEO_GEN_FORM',
        category: 'VIDEO',
        defaultEndpoint: '/v1/videos',
        rules: { resolutions: ['480p', '720p', '1080p'], durations: ['5s', '7s', '10s'], ratios: EXTENDED_RATIOS, maxInputImages: 2 },
        presetKey: '即梦 3.5',
    },
    'Wan2.6': {
        id: 'wan2.6-i2v',
        name: 'Qwen Wan 2.6',
        protocol: 'VIDEO_GEN_ALIBAILIAN',
        category: 'VIDEO',
        defaultEndpoint: '/alibailian/api/v1/services/aigc/video-generation/video-synthesis',
        defaultQueryEndpoint: '/alibailian/api/v1/tasks/{id}',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: BASE_RATIOS, maxInputImages: 1 },
        presetKey: 'Wan2.6',
    },
    'Wan2.5': {
        id: 'wan2.5-i2v-preview',
        name: 'Qwen Wan 2.5',
        protocol: 'VIDEO_GEN_ALIBAILIAN',
        category: 'VIDEO',
        defaultEndpoint: '/alibailian/api/v1/services/aigc/video-generation/video-synthesis',
        defaultQueryEndpoint: '/alibailian/api/v1/tasks/{id}',
        rules: { resolutions: ['720p', '1080p'], durations: ['5s', '10s'], ratios: BASE_RATIOS, maxInputImages: 1 },
        presetKey: 'Wan2.5',
    },
};

// 工具：深拷贝预设到一个独立 ModelDef（用于"添加模型"快照）
export const cloneFromPreset = (presetKey: string, overrides?: Partial<ModelDef>): ModelDef | null => {
    const preset = PRESETS[presetKey];
    if (!preset) return null;
    return {
        ...preset,
        ...overrides,
        rules: { ...preset.rules, ...(overrides?.rules || {}) },
        presetKey,
    };
};

// 工具：从协议构建一个空白 ModelDef（自定义协议模式）
export const buildFromProtocol = (
    protocolId: ProtocolId,
    name: string,
    modelId: string,
    rules: ModelRules,
    overrides?: Partial<ModelDef>
): ModelDef => {
    const proto = PROTOCOLS[protocolId];
    return {
        id: modelId,
        name,
        protocol: protocolId,
        category: proto.category,
        defaultEndpoint: overrides?.defaultEndpoint || proto.defaultEndpoint,
        defaultQueryEndpoint: overrides?.defaultQueryEndpoint || proto.defaultQueryEndpoint,
        defaultDownloadEndpoint: overrides?.defaultDownloadEndpoint || proto.defaultDownloadEndpoint,
        rules: { ...rules },
        isCustom: true,
        ...overrides,
    };
};

// 类型转发（已在顶部 import）

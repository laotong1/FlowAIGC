// 协议处理器：协议 ID → 具体 generator 函数的包装层
// 每个 handler 做最小化的参数映射，然后 delegate 到现有的 generator 函数
// 好处：业务逻辑不变，仅迁移调度路径

import type { ProtocolId, ProtocolHandler } from "./types";
import { generateBananaChatImage, generateBananaEdit } from "./image/banana";
import { generateStandardImage, generateMjModal } from "./image/flux";
import { generateVeo3Video, generateGrokVideo } from "./video/veo";
import { generateMinimaxVideo } from "./video/minimax";
import { generateSeedanceVideo } from "./video/seedance";
import { generateKlingO1Video, generateKlingStandardVideo } from "./video/kling";
import { generateAlibailianVideo } from "./video/alibailian";
import { calculateImageSize } from "./image/rules";
import { constructUrl, fetchThirdParty } from "./network";

// ==================== 图像协议 ====================

// 协议 A：Chat 多模态生图（Banana 系列）
const handleChatImage: ProtocolHandler = async (config, def, prompt, params) => {
    const size = calculateImageSize(params.aspectRatio, params.resolution, def.presetKey || def.name);
    return await generateBananaChatImage(
        config,
        prompt,
        params.aspectRatio,
        params.resolution,
        size,
        params.inputImages
    );
};

// 协议 B：Banana 异步编辑
const handleBananaEditAsync: ProtocolHandler = async (config, def, prompt, params) => {
    return await generateBananaEdit(
        config,
        prompt,
        params.aspectRatio,
        params.resolution,
        params.inputImages
    );
};

// 协议 C：OpenAI 标准生图（Flux / Jimeng / Zimage / Qwen）
// generateStandardImage 内部依据 modelDef.id 分支，需要把 def.id 传下去
const handleImageGenOpenai: ProtocolHandler = async (config, def, prompt, params) => {
    const size = calculateImageSize(params.aspectRatio, params.resolution, def.presetKey || def.name);
    // generateStandardImage 期望的 modelDef 兼容对象（只要 id/name/type 字段）
    const legacyDef = { id: def.id, name: def.name, type: 'IMAGE_GEN' } as any;
    return await generateStandardImage(
        config,
        legacyDef,
        prompt,
        params.aspectRatio,
        params.resolution,
        size,
        params.inputImages,
        params.count,
        params.promptOptimize
    );
};

// 协议 D：Midjourney Modal
const handleMjModal: ProtocolHandler = async (config, def, prompt, params) => {
    return await generateMjModal(config, prompt, params.aspectRatio);
};

// ==================== 视频协议 ====================

// 协议 E：Chat 返视频（Sora 2）—— 原 Sora2Handler 的 inline 实现
const handleVideoGenChat: ProtocolHandler = async (config, def, prompt, params) => {
    const { inputImages = [], aspectRatio = '16:9', resolution = '720p', duration = '8s' } = params;

    const durationMap: Record<string, string> = { '4s': '4', '8s': '8', '12s': '12' };
    const durationValue = durationMap[duration] || '8';

    const sizeMap: Record<string, string> = {
        '16:9-720p': '1280x720',
        '16:9-1080p': '1792x1024',
        '9:16-720p': '720x1280',
        '9:16-1080p': '1024x1792',
    };
    const sizeKey = `${aspectRatio}-${resolution}`;
    const sizeValue = sizeMap[sizeKey] || '1280x720';

    const messages: any[] = [];
    if (inputImages.length > 0) {
        const content: any[] = [];
        content.push({ type: 'text', text: prompt || 'Generate a video from these images' });
        inputImages.forEach((img: string) => {
            content.push({ type: 'image_url', image_url: { url: img } });
        });
        messages.push({ role: 'user', content });
    } else {
        messages.push({ role: 'user', content: prompt || 'Generate a video' });
    }

    const payload: any = {
        model: config.modelId,
        messages,
        stream: false,
        duration: durationValue,
        size: sizeValue,
        images: inputImages.length > 0 ? inputImages : undefined,
    };

    const url = constructUrl(config.baseUrl, config.endpoint);
    console.log('[VIDEO_GEN_CHAT] URL:', url);
    console.log('[VIDEO_GEN_CHAT] Duration:', duration, '=>', durationValue, '| Size:', sizeKey, '=>', sizeValue);

    const res = await fetchThirdParty(url, 'POST', payload, config, { timeout: 600000 });
    const content = res.choices?.[0]?.message?.content;
    if (!content) {
        console.error('[VIDEO_GEN_CHAT] No content in response:', res);
        throw new Error('No video URL returned');
    }
    return content;
};

// 协议 F：视频任务轮询（Veo / Grok）
// 通过 def.presetKey 或 def.id 推断是 Veo 还是 Grok，然后走对应 generator
const handleVideoTaskQuery: ProtocolHandler = async (config, def, prompt, params) => {
    const isGrok = def.id.includes('grok') || (def.presetKey || '').toLowerCase().includes('grok');
    let images = params.inputImages || [];

    if (isGrok) {
        // Grok：maxInputImages 限制 1
        if (images.length > 1) images = [images[0]];
        return await generateGrokVideo(config, prompt, params.aspectRatio, params.resolution, images);
    }

    // Veo 3.1 Fast/Pro：按输入图片数量切换 modelId
    const isProModel = def.id.includes('pro') || (def.presetKey || '').toLowerCase().includes('pro');

    let modelId = def.id;
    const maxImgs = def.rules.maxInputImages ?? (isProModel ? 1 : 3);

    if (images.length > 0) {
        modelId = isProModel ? 'veo3.1-components' : 'veo3.1-fast-components';
    }
    if (images.length > maxImgs) images = images.slice(0, maxImgs);

    const endpoint = config.endpoint && config.endpoint !== '/v1/video/create' ? config.endpoint : '/v1/video/create';
    const newCfg = { ...config, modelId, endpoint };
    return await generateVeo3Video(newCfg, prompt, params.aspectRatio, images);
};

// 协议 G：MiniMax 三阶段
const handleVideoMinimax: ProtocolHandler = async (config, def, prompt, params) => {
    return await generateMinimaxVideo(
        config,
        prompt,
        params.aspectRatio,
        params.inputImages,
        params.isStartEndMode,
        params.promptOptimize
    );
};

// 协议 H：Kling Omni
const handleVideoKlingOmni: ProtocolHandler = async (config, def, prompt, params) => {
    // modelName 决定 mode（'std' 或 'pro'）—— 使用用户的模型显示名或 presetKey
    const nameForMode = params.modelName || def.presetKey || def.name;
    return await generateKlingO1Video(
        config,
        nameForMode,
        prompt,
        params.aspectRatio,
        params.resolution,
        params.duration || '5s',
        params.inputImages,
        params.isStartEndMode
    );
};

// 协议 I：Kling 标准（2.5 / 2.6）
// 通过 def.presetKey 或 def.name 决定 mode/sound 行为
const handleVideoKling: ProtocolHandler = async (config, def, prompt, params) => {
    const nameForMode = params.modelName || def.presetKey || def.name;
    return await generateKlingStandardVideo(
        config,
        nameForMode,
        prompt,
        params.aspectRatio,
        params.duration || '5s',
        params.inputImages,
        params.isStartEndMode
    );
};

// 协议 J：Multipart 视频（即梦 Seedance）
const handleVideoForm: ProtocolHandler = async (config, def, prompt, params) => {
    return await generateSeedanceVideo(
        config,
        prompt,
        params.aspectRatio,
        params.resolution,
        params.duration || '5s',
        params.inputImages,
        params.isStartEndMode
    );
};

// 协议 K：阿里百炼
const handleVideoAlibailian: ProtocolHandler = async (config, def, prompt, params) => {
    return await generateAlibailianVideo(
        config,
        prompt,
        params.resolution,
        params.duration || '5s',
        params.inputImages
    );
};

// ==================== 导出调度表 ====================

export const PROTOCOL_HANDLERS: Record<ProtocolId, ProtocolHandler> = {
    'CHAT_IMAGE': handleChatImage,
    'BANANA_EDIT_ASYNC': handleBananaEditAsync,
    'IMAGE_GEN_OPENAI': handleImageGenOpenai,
    'MJ_MODAL': handleMjModal,
    'VIDEO_GEN_CHAT': handleVideoGenChat,
    'VIDEO_GEN_TASK_QUERY': handleVideoTaskQuery,
    'VIDEO_GEN_MINIMAX': handleVideoMinimax,
    'VIDEO_GEN_KLING_OMNI': handleVideoKlingOmni,
    'VIDEO_GEN_KLING': handleVideoKling,
    'VIDEO_GEN_FORM': handleVideoForm,
    'VIDEO_GEN_ALIBAILIAN': handleVideoAlibailian,
};

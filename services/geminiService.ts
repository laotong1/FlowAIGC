// 服务入口：协议驱动的图像 / 视频生成调度
// 重构后去除了硬编码 handler 查找，改为通过 def.protocol → PROTOCOL_HANDLERS 派发

import {
    MODEL_REGISTRY,
    getModelConfig,
    saveModelConfig,
    registerCustomModel,
    deleteModel,
    isCustomModel,
    getVisibleModels,
    reloadRegistry,
    unhideModel,
} from "./mode/config";
import type { ModelConfig } from "./mode/types";
import { PROTOCOL_HANDLERS } from "./mode/protocolHandlers";
import { constructUrl, fetchThirdParty } from "./mode/network";

// Re-export for UI
export {
    MODEL_REGISTRY,
    getModelConfig,
    saveModelConfig,
    registerCustomModel,
    deleteModel,
    isCustomModel,
    getVisibleModels,
    reloadRegistry,
    unhideModel,
};
export type { ModelConfig };

// --- 创意描述优化 ---
export const generateCreativeDescription = async (input: string, mode: 'IMAGE' | 'VIDEO'): Promise<string> => {
    // 使用注册表里第一个 IMAGE 类模型做提示词优化（无则使用全局配置）
    const imageModels = getVisibleModels('IMAGE');
    if (imageModels.length === 0) return input;

    const config = getModelConfig(imageModels[0]);
    if (!config.key) return input;

    const prompt = `Optimize this ${mode.toLowerCase()} description for professional AI generation. Input: "${input}". Provide ONLY the optimized prompt text.`;
    try {
        const payload = { model: 'gemini-2.0-flash-exp', messages: [{ role: 'user', content: prompt }] };
        const url = constructUrl(config.baseUrl, '/v1/chat/completions');
        const res = await fetchThirdParty(url, 'POST', payload, config);
        return res.choices?.[0]?.message?.content || input;
    } catch (e) {
        return input;
    }
};

// --- 图像生成 ---
export const generateImage = async (
    prompt: string,
    aspectRatio: string = "1:1",
    modelName: string = "",
    resolution: string = "1k",
    count: number = 1,
    inputImages: string[] = [],
    promptOptimize: boolean = false
): Promise<string[]> => {
    if (!modelName) {
        throw new Error('未选择模型。请先在设置中添加模型。');
    }

    const def = MODEL_REGISTRY[modelName];
    if (!def) {
        throw new Error(`模型 "${modelName}" 未配置。请在设置中添加该模型。`);
    }

    const handler = PROTOCOL_HANDLERS[def.protocol];
    if (!handler) {
        throw new Error(`未知协议: ${def.protocol}（模型: ${modelName}）`);
    }

    const config = getModelConfig(modelName);
    if (!config.key) {
        throw new Error(`模型 "${modelName}" 未配置 API Key`);
    }

    console.log(`[Image Gen] Model: ${modelName}, Protocol: ${def.protocol}, Inputs: ${inputImages.length}, PromptOptimize: ${promptOptimize}`);

    const result = await handler(config, def, prompt, {
        aspectRatio,
        resolution,
        inputImages,
        count,
        promptOptimize,
        modelName,
    });
    return Array.isArray(result) ? result : [result];
};

// --- 视频生成 ---
export const generateVideo = async (
    prompt: string,
    inputImages: string[] = [],
    aspectRatio: string = "16:9",
    modelName: string = "",
    resolution: string = "720p",
    duration: string = "5s",
    count: number = 1,
    promptOptimize: boolean = false
): Promise<string[]> => {
    if (!modelName) {
        throw new Error('未选择模型。请先在设置中添加模型。');
    }

    // Start-End 模式：模型名会带 _FL 后缀
    let realModelName = modelName;
    const isStartEndMode = modelName.endsWith('_FL');
    if (isStartEndMode) realModelName = modelName.replace('_FL', '');

    const def = MODEL_REGISTRY[realModelName];
    if (!def) {
        throw new Error(`模型 "${realModelName}" 未配置。请在设置中添加该模型。`);
    }

    const handler = PROTOCOL_HANDLERS[def.protocol];
    if (!handler) {
        throw new Error(`未知协议: ${def.protocol}（模型: ${realModelName}）`);
    }

    const config = getModelConfig(realModelName);
    if (!config.key) {
        throw new Error(`模型 "${realModelName}" 未配置 API Key`);
    }

    console.log(`[Video Gen] Model: ${realModelName}, Protocol: ${def.protocol}, Inputs: ${inputImages.length}, StartEnd: ${isStartEndMode}, PromptOptimize: ${promptOptimize}`);
    console.log('[Video Gen] Config:', {
        baseUrl: config.baseUrl,
        endpoint: config.endpoint,
        queryEndpoint: config.queryEndpoint,
        modelId: config.modelId,
        hasKey: !!config.key,
    });

    const result = await handler(config, def, prompt, {
        aspectRatio,
        resolution,
        duration,
        inputImages,
        isStartEndMode,
        count,
        promptOptimize,
        modelName: realModelName,
    });
    return Array.isArray(result) ? result : [result];
};

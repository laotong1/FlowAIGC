// 模型注册表与配置加载
// 关键改动（v2 重构）：
//   - 不再硬编码 MODEL_REGISTRY
//   - 启动时从 localStorage 扫描 API_CONFIG_MODEL_*，仅收录 key 非空的条目
//   - 没有 _modelDef 快照的旧条目从 PRESETS 反查回填
//   - 用户彻底未配置的预设不会进入注册表
//   - 协议派发：通过 def.protocol 找 PROTOCOL_HANDLERS

import { EnvConfig } from "../env";
import type { ModelDef, ModelConfig } from "./types";
import { PRESETS } from "./presets";

export type { ModelConfig };

const CUSTOM_MODELS_KEY = 'CUSTOM_MODEL_REGISTRY';
const DELETED_MODELS_KEY = 'DELETED_MODELS';
const GLOBAL_BASE_URL_KEY = 'GLOBAL_BASE_URL';
const GLOBAL_API_KEY_KEY = 'GLOBAL_API_KEY';
const MIGRATION_V2_KEY = 'MODEL_SYSTEM_V2_MIGRATED';
const CONFIG_PREFIX = 'API_CONFIG_MODEL_';

// MODEL_REGISTRY 是运行时注册表 —— 启动时从 localStorage 加载
export let MODEL_REGISTRY: Record<string, ModelDef> = {};

// 全局配置读取
const getGlobalConfig = (): { baseUrl: string; key: string } => {
    if (typeof window === 'undefined') return { baseUrl: '', key: '' };
    return {
        baseUrl: localStorage.getItem(GLOBAL_BASE_URL_KEY) || '',
        key: localStorage.getItem(GLOBAL_API_KEY_KEY) || '',
    };
};

const getStorageKey = (modelName: string) => `${CONFIG_PREFIX}${modelName}`;

// 读取自定义模型存储
const loadCustomModels = (): Record<string, ModelDef> => {
    if (typeof window === 'undefined') return {};
    try {
        const stored = localStorage.getItem(CUSTOM_MODELS_KEY);
        return stored ? JSON.parse(stored) : {};
    } catch (e) {
        return {};
    }
};

// 读取已删除模型集合
const loadDeletedModels = (): Set<string> => {
    if (typeof window === 'undefined') return new Set();
    try {
        const stored = localStorage.getItem(DELETED_MODELS_KEY);
        return stored ? new Set(JSON.parse(stored)) : new Set();
    } catch (e) {
        return new Set();
    }
};

// ============== 一次性数据迁移：v1 → v2 ==============
// 把旧版 ModelConfig 升级为带 _modelDef 快照的新版
// 仅对那些已配过 key 且能在 PRESETS 中找到对应预设的条目执行
const migrateV1ToV2 = (): void => {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem(MIGRATION_V2_KEY) === 'true') return;

    console.log('[Config] Running V2 migration...');
    let migrated = 0;
    const customModels = loadCustomModels();

    for (const presetKey of Object.keys(PRESETS)) {
        const cfgKey = getStorageKey(presetKey);
        const stored = localStorage.getItem(cfgKey);
        if (!stored) continue;

        try {
            const cfg = JSON.parse(stored);
            // 仅迁移有 key 的条目
            if (!cfg.key || !cfg.key.toString().trim()) continue;
            // 已经有 _modelDef 就跳过
            if (cfg._modelDef && cfg._modelDef.protocol) continue;

            const preset = PRESETS[presetKey];
            cfg._modelDef = {
                ...preset,
                rules: { ...preset.rules },
            };
            // 补齐缺失字段（旧 endpoint 优先使用预设默认）
            if (!cfg.endpoint) cfg.endpoint = preset.defaultEndpoint;
            if (!cfg.modelId) cfg.modelId = preset.id;
            localStorage.setItem(cfgKey, JSON.stringify(cfg));
            migrated++;
        } catch (e) {
            console.warn(`[Config] Migration failed for ${presetKey}:`, e);
        }
    }

    // 自定义模型：补 protocol 字段（如果缺失，按 category 给个保底协议）
    let customMigrated = 0;
    for (const [key, def] of Object.entries(customModels)) {
        if (!(def as any).protocol) {
            (def as any).protocol = def.category === 'IMAGE' ? 'IMAGE_GEN_OPENAI' : 'VIDEO_GEN_TASK_QUERY';
            (def as any).rules = (def as any).rules || { resolutions: ['1k'], ratios: ['1:1', '16:9'] };
            (def as any).isCustom = true;
            customMigrated++;
        }
    }
    if (customMigrated > 0) {
        localStorage.setItem(CUSTOM_MODELS_KEY, JSON.stringify(customModels));
    }

    localStorage.setItem(MIGRATION_V2_KEY, 'true');
    console.log(`[Config] V2 migration done. Preset configs migrated: ${migrated}, custom defs upgraded: ${customMigrated}`);
};

// ============== 启动时构建 MODEL_REGISTRY ==============
const buildRegistry = (): Record<string, ModelDef> => {
    const registry: Record<string, ModelDef> = {};
    if (typeof window === 'undefined') return registry;

    const deleted = loadDeletedModels();
    let scanned = 0;
    let included = 0;

    // 1. 扫描 localStorage 中所有 API_CONFIG_MODEL_* 条目
    for (let i = 0; i < localStorage.length; i++) {
        const lsKey = localStorage.key(i);
        if (!lsKey || !lsKey.startsWith(CONFIG_PREFIX)) continue;
        const modelName = lsKey.slice(CONFIG_PREFIX.length);
        if (deleted.has(modelName)) continue;
        scanned++;

        try {
            const cfg = JSON.parse(localStorage.getItem(lsKey) || '{}');
            const hasKey = cfg.key && cfg.key.toString().trim() !== '';
            if (!hasKey) continue;

            // 优先使用 _modelDef 快照
            if (cfg._modelDef && cfg._modelDef.protocol) {
                registry[modelName] = cfg._modelDef as ModelDef;
                included++;
                continue;
            }

            // 旧条目：从 PRESETS 反查
            const preset = PRESETS[modelName];
            if (preset) {
                registry[modelName] = { ...preset, rules: { ...preset.rules } };
                included++;
                continue;
            }

            console.warn(`[Config] No preset found for ${modelName}, skipping`);
        } catch (e) {
            console.warn(`[Config] Failed to parse ${lsKey}:`, e);
        }
    }

    // 2. 合并自定义模型（CUSTOM_MODEL_REGISTRY），但只保留已有非空 key 配置的
    const customModels = loadCustomModels();
    for (const [key, def] of Object.entries(customModels)) {
        if (deleted.has(key)) continue;
        if (registry[key]) continue;  // 已经从 localStorage 加载了
        const cfg = localStorage.getItem(getStorageKey(key));
        if (!cfg) continue;
        try {
            const parsed = JSON.parse(cfg);
            if (parsed.key && parsed.key.toString().trim() !== '') {
                registry[key] = def;
                included++;
            }
        } catch (e) { /* skip */ }
    }

    console.log(`[Config] Loaded ${included} models (scanned ${scanned} localStorage entries)`);
    return registry;
};

// 模块初始化：执行迁移 + 构建注册表
if (typeof window !== 'undefined') {
    migrateV1ToV2();
    MODEL_REGISTRY = buildRegistry();
}

// ============== 公开 API ==============

// 强制重新加载注册表（删除/添加后调用）
export const reloadRegistry = (): void => {
    MODEL_REGISTRY = buildRegistry();
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('modelRegistryUpdated'));
    }
};

// 读取模型完整配置（含全局回退）
export const getModelConfig = (modelName: string): ModelConfig => {
    const def = MODEL_REGISTRY[modelName];
    const globalConfig = getGlobalConfig();

    if (typeof window === 'undefined') {
        return {
            baseUrl: globalConfig.baseUrl || EnvConfig.DEFAULT_BASE_URL,
            key: globalConfig.key,
            modelId: def?.id || '',
            endpoint: def?.defaultEndpoint || '/v1/chat/completions',
            queryEndpoint: def?.defaultQueryEndpoint,
            downloadEndpoint: def?.defaultDownloadEndpoint,
        };
    }

    const stored = localStorage.getItem(getStorageKey(modelName));
    if (stored) {
        try {
            const parsed = JSON.parse(stored);
            return {
                baseUrl: parsed.baseUrl || globalConfig.baseUrl || EnvConfig.DEFAULT_BASE_URL,
                key: parsed.key || globalConfig.key || '',
                modelId: parsed.modelId || def?.id || '',
                endpoint: parsed.endpoint || def?.defaultEndpoint || '/v1/chat/completions',
                queryEndpoint: parsed.queryEndpoint || def?.defaultQueryEndpoint || '',
                downloadEndpoint: parsed.downloadEndpoint || def?.defaultDownloadEndpoint || '',
                _modelDef: parsed._modelDef || def,
            };
        } catch (e) {
            console.warn(`[Config] Failed to parse stored config for ${modelName}:`, e);
        }
    }

    // 没有持久化配置 —— 用全局 + def 默认值兜底
    return {
        baseUrl: globalConfig.baseUrl || EnvConfig.DEFAULT_BASE_URL,
        key: globalConfig.key || '',
        modelId: def?.id || '',
        endpoint: def?.defaultEndpoint || '/v1/chat/completions',
        queryEndpoint: def?.defaultQueryEndpoint || '',
        downloadEndpoint: def?.defaultDownloadEndpoint || '',
        _modelDef: def,
    };
};

// 保存模型配置（必须带 _modelDef，否则下次启动会丢失）
export const saveModelConfig = (modelName: string, config: ModelConfig) => {
    if (typeof window === 'undefined') return;

    // 自动补齐 _modelDef
    if (!config._modelDef && MODEL_REGISTRY[modelName]) {
        config._modelDef = MODEL_REGISTRY[modelName];
    }

    localStorage.setItem(getStorageKey(modelName), JSON.stringify(config));

    // 把 _modelDef 同步到运行时注册表
    if (config._modelDef) {
        MODEL_REGISTRY[modelName] = config._modelDef;
    }

    window.dispatchEvent(new CustomEvent('modelConfigUpdated', { detail: { modelName } }));
};

// 注册自定义模型（用户从"自定义协议"或"预设快照"路径添加）
// 必须传完整 ModelDef（含 protocol 与 rules）
export const registerCustomModel = (key: string, def: ModelDef) => {
    if (typeof window === 'undefined') return;

    MODEL_REGISTRY[key] = def;

    // 自定义模型注册表：仅记录"非预设"模型，便于刷新时回查
    if (def.isCustom) {
        const current = loadCustomModels();
        current[key] = def;
        localStorage.setItem(CUSTOM_MODELS_KEY, JSON.stringify(current));
    }

    // 取消"已删除"标记
    unhideModel(key);

    window.dispatchEvent(new Event('modelRegistryUpdated'));
};

// 取消模型的删除标记
export const unhideModel = (key: string) => {
    if (typeof window === 'undefined') return;
    const deleted = loadDeletedModels();
    if (deleted.has(key)) {
        deleted.delete(key);
        localStorage.setItem(DELETED_MODELS_KEY, JSON.stringify([...deleted]));
    }
};

// 删除模型（任意模型都可删）
export const deleteModel = (key: string): boolean => {
    if (typeof window === 'undefined') return false;
    if (!MODEL_REGISTRY[key]) return false;

    delete MODEL_REGISTRY[key];

    // 从自定义模型存储中移除
    const customModels = loadCustomModels();
    if (customModels[key]) {
        delete customModels[key];
        localStorage.setItem(CUSTOM_MODELS_KEY, JSON.stringify(customModels));
    }

    // 标记为已删除（防止 reload 后又出现）
    const deleted = loadDeletedModels();
    deleted.add(key);
    localStorage.setItem(DELETED_MODELS_KEY, JSON.stringify([...deleted]));

    // 删除该模型的配置
    localStorage.removeItem(getStorageKey(key));

    window.dispatchEvent(new Event('modelRegistryUpdated'));
    return true;
};

// 检查是否是自定义模型（来源于自定义协议而非预设）
export const isCustomModel = (key: string): boolean => {
    const def = MODEL_REGISTRY[key];
    return !!(def && def.isCustom);
};

// 获取可见的模型列表（按 category 过滤可选）
export const getVisibleModels = (category?: 'IMAGE' | 'VIDEO'): string[] => {
    const keys = Object.keys(MODEL_REGISTRY);
    if (!category) return keys;
    return keys.filter(k => MODEL_REGISTRY[k].category === category);
};

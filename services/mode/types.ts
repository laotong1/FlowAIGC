// 协议 ID：决定一个模型如何构建请求体、解析响应、是否轮询
// 每个协议绑定到 protocolHandlers.ts 中的一个具体实现
export type ProtocolId =
  | 'CHAT_IMAGE'             // OpenAI chat-completions 返图（含 Gemini native 高分辨率自动切换）
  | 'BANANA_EDIT_ASYNC'      // /api/gemini/nano-banana 异步编辑
  | 'IMAGE_GEN_OPENAI'       // /v1/images/generations 通用（多厂商变体由 modelId 区分）
  | 'MJ_MODAL'               // Midjourney /mj/submit/modal
  | 'VIDEO_GEN_CHAT'         // chat-completions 返视频 URL（Sora 2）
  | 'VIDEO_GEN_TASK_QUERY'   // create + ?id= 轮询（Veo / Grok）
  | 'VIDEO_GEN_MINIMAX'      // 三阶段：create + query + files/retrieve
  | 'VIDEO_GEN_KLING_OMNI'   // /kling/v1/videos/omni-video
  | 'VIDEO_GEN_KLING'        // /kling/v1/videos/{text2video|image2video}
  | 'VIDEO_GEN_FORM'         // multipart/form-data 视频（即梦 3.5）
  | 'VIDEO_GEN_ALIBAILIAN';  // 阿里百炼 input/parameters 嵌套

// 协议元信息：UI 中"自定义协议"模式可见
export interface ProtocolMeta {
    id: ProtocolId;
    label: string;             // UI 显示名
    category: 'IMAGE' | 'VIDEO';
    description: string;       // 简短说明
    requiresQueryEndpoint: boolean;
    requiresDownloadEndpoint: boolean;
    defaultEndpoint: string;
    defaultQueryEndpoint?: string;
    defaultDownloadEndpoint?: string;
}

// 模型规则：UI 决定哪些分辨率/时长/比例可选
// 视频专用字段在图像协议中可省略
export interface ModelRules {
    resolutions: string[];
    ratios: string[];
    durations?: string[];        // 视频专用
    maxInputImages?: number;     // 视频专用
    supportsEdit?: boolean;
    hasPromptExtend?: boolean;
}

// 已废弃但保留以兼容旧代码引用
// 新代码请使用 ProtocolId
export type StrategyType =
  | 'CHAT'
  | 'IMAGE_GEN'
  | 'BANANA_EDIT_ASYNC'
  | 'VIDEO_GEN_MINIMAX'
  | 'VIDEO_GEN_STD'
  | 'VIDEO_GEN_CHAT'
  | 'VIDEO_GEN_FORM'
  | 'KLING'
  | 'KLING_OMNI'
  | 'MJ_MODAL'
  | 'MJ_ACTION';

export interface ModelDef {
  id: string;                          // API 的 modelId
  name: string;                        // 显示名
  protocol: ProtocolId;                // 协议标识（驱动 dispatch）
  category: 'IMAGE' | 'VIDEO';
  defaultEndpoint: string;
  defaultQueryEndpoint?: string;
  defaultDownloadEndpoint?: string;
  rules: ModelRules;                   // 快照规则（添加时从预设深拷贝）
  presetKey?: string;                  // 来源预设 ID（仅标记，可选）
  isCustom?: boolean;                  // 标记"用户自定义协议添加"

  // 已废弃字段：保留以兼容老配置文件解析
  type?: StrategyType;
}

export interface ModelConfig {
    baseUrl: string;
    key: string;
    modelId: string;
    endpoint: string;
    queryEndpoint?: string;
    downloadEndpoint?: string;
    // 新版字段：模型完整定义快照（每次 saveModelConfig 时一并写入）
    // 启动时从 localStorage 重建 MODEL_REGISTRY 的关键依据
    _modelDef?: ModelDef;
}

// 旧的 IModelHandler 接口仍由 video/image configurations.ts 内部使用
export interface ImageModelRules {
    resolutions: string[];
    ratios: string[];
    supportsEdit?: boolean;
    hasPromptExtend?: boolean;
}

export interface VideoModelRules {
    resolutions: string[];
    durations: string[];
    ratios: string[];
    maxInputImages: number;
    hasPromptExtend?: boolean;
}

export interface VideoConstraints {
    resOptions: string[];
    disabledRes: string[];
    disabledRatios: string[];
    disabledDurations: string[];
}

export interface IModelHandler<R> {
    rules: R;
    generate: (config: ModelConfig, prompt: string, params: any) => Promise<string | string[]>;
}

// 协议参数（传给 protocol handler 的标准化输入）
export interface GenerateParams {
    aspectRatio: string;
    resolution: string;
    duration?: string;
    inputImages: string[];
    isStartEndMode?: boolean;
    count: number;
    promptOptimize: boolean;
    modelName: string;     // 原始模型 key（某些 handler 需要做 mode/sound 推断）
}

export type ProtocolHandler = (
    config: ModelConfig,
    def: ModelDef,
    prompt: string,
    params: GenerateParams
) => Promise<string | string[]>;

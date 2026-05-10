# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a visual, node-based infinite canvas application for orchestrating multimodal AI generation workflows. Users create nodes on a canvas to generate images and videos using 20+ AI models (Sora 2, Veo 3.1, Kling, Flux 2, Banana Pro, etc.).

**Tech Stack:** React 19 + TypeScript 5.8 + Vite 6.2

## Development Commands

```bash
# Install dependencies
npm install

# Start dev server (localhost:3000)
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Architecture

### Core Data Flow

```
User Input → Node Component → geminiService.ts → Model Handler → API Request → Result → Node State Update
```

### Handler Pattern (Strategy Pattern)

Each AI model has a dedicated handler implementing the `IModelHandler` interface:

```typescript
interface IModelHandler<R> {
    rules: R;  // Model constraints (resolutions, ratios, durations)
    generate: (config: ModelConfig, prompt: string, params: any) => Promise<string | string[]>;
}
```

**Image Handlers:** `services/mode/image/configurations.ts`
- Maps model names to handlers (e.g., `BananaProHandler`, `Flux2Handler`)
- Each handler constructs model-specific API requests

**Video Handlers:** `services/mode/video/configurations.ts`
- Similar pattern for video models
- Handles async task polling for models that return task IDs

### Model Registry System

`services/mode/config.ts` contains `MODEL_REGISTRY` - a central registry of all supported models:

```typescript
export const MODEL_REGISTRY: Record<string, ModelDef> = {
  'BananaPro': { id: 'gemini-3-pro-image-preview', type: 'CHAT', category: 'IMAGE', ... },
  'Sora 2': { id: 'sora-2', type: 'VIDEO_GEN_CHAT', category: 'VIDEO', ... },
  // ... 20+ models
}
```

**Model Types (`StrategyType`):**
- `CHAT` - Chat-based image generation (Banana models)
- `IMAGE_GEN` - Standard image generation API
- `VIDEO_GEN_CHAT` - Chat-based video (Sora 2)
- `VIDEO_GEN_STD` - Standard video with task polling (Veo, Seedance)
- `VIDEO_GEN_MINIMAX` - MiniMax-specific (Hailuo)
- `KLING` / `KLING_OMNI` - Kling-specific formats
- `MJ_MODAL` - Midjourney modal submission

**Configuration Hierarchy:**
1. Global config: `GLOBAL_BASE_URL` + `GLOBAL_API_KEY` (localStorage)
2. Per-model config: `API_CONFIG_MODEL_{modelName}` (localStorage)
3. Model falls back to global if no per-model config exists

### Network Layer (`services/mode/network.ts`)

**Key Functions:**
- `fetchThirdParty()` - Unified API request handler with retry logic, timeout, and error handling
- `constructUrl()` - Builds full URLs from baseUrl + endpoint
- `wrapWithCorsProxy()` - Dev-only CORS proxy wrapper

**CORS Proxy:** Vite dev server includes a custom CORS proxy plugin (`vite.config.ts`) that wraps external API calls in development to bypass browser CORS restrictions. Production deployments must use CORS-enabled APIs or deploy their own proxy.

**Protocol Auto-Upgrade:** HTTP URLs are automatically upgraded to HTTPS when the app is served over HTTPS to prevent mixed content errors.

### Node System

**7 Node Types** (`types.ts`):
- `TEXT_TO_IMAGE` - Text → Image
- `TEXT_TO_VIDEO` - Text → Video  
- `IMAGE_TO_IMAGE` - Image → Image (editing)
- `IMAGE_TO_VIDEO` - Image → Video
- `START_END_TO_VIDEO` - First + Last frame → Video
- `CREATIVE_DESC` - Prompt optimization using Gemini
- `ORIGINAL_IMAGE` - Import/paste images

**Node State:**
- `prompt` - User input text
- `imageSrc` / `videoSrc` - Active selected output
- `outputArtifacts` - Array of all generated outputs (history)
- `isLoading` - Generation in progress
- `model` - Selected AI model name
- `aspectRatio`, `resolution`, `duration`, `count` - Generation parameters

### Video Generation Async Pattern

Many video models use async task submission:

1. Submit generation request → Receive `task_id`
2. Poll query endpoint with `task_id` until status is `SUCCESS`
3. Extract video URL from response
4. Return URL to node

See `services/mode/video/veo.ts` for reference implementation (`pollTaskStatus` function).

### Storage System

**Project Persistence:** `services/storageService.ts`
- Projects stored in localStorage with key pattern: `CANVAS_PROJECT_{timestamp}`
- Each project contains: nodes, connections, transform, projectName
- Supports create, load, delete, rename, export/import JSON

**Settings Persistence:**
- Global API config: `GLOBAL_BASE_URL`, `GLOBAL_API_KEY`
- Per-model config: `API_CONFIG_MODEL_{modelName}`
- Custom models: `CUSTOM_MODEL_REGISTRY`
- Deleted models: `DELETED_MODELS` (hides built-in models)

## Adding New Models

1. **Register in `services/mode/config.ts`:**
   ```typescript
   'ModelName': { 
     id: 'api-model-id', 
     type: 'IMAGE_GEN' | 'VIDEO_GEN_STD' | ..., 
     category: 'IMAGE' | 'VIDEO',
     defaultEndpoint: '/v1/...'
   }
   ```

2. **Create Handler in `services/mode/image/configurations.ts` or `video/configurations.ts`:**
   ```typescript
   export const NewModelHandler = {
     rules: { resolutions: ['1k'], ratios: ['16:9'], ... },
     generate: async (cfg, prompt, params) => {
       // Implement API call logic
     }
   };
   
   export const IMAGE_HANDLERS = {
     'ModelName': NewModelHandler,
     ...
   };
   ```

3. **Implement generation logic:**
   - For standard APIs, reuse `generateStandardImage()` or `generateGenericVideo()`
   - For custom formats, implement from scratch (see `banana.ts`, `minimax.ts` for examples)

## API Compatibility Notes

**From README.md:**
Different API providers may have incompatible request/response formats. The project defaults to [New API](https://docs.newapi.pro) format. If using a different provider:

- Parameter names may differ (`image` vs `image_url` vs `src_image`)
- Response formats may differ (`task_id` vs `id` vs `request_id`)
- Endpoint paths may differ (`/v1/video/generations` vs `/v1/video/create`)

Modify handlers in `services/mode/` to match your provider's API specification.

## Important Constraints

**Security:**
- All API calls originate from the browser (no backend)
- API keys stored in localStorage (warn users about security implications)
- Never commit API keys to the repository

**CORS:**
- Dev server uses built-in CORS proxy (`/cors-proxy` endpoint)
- Production requires CORS-enabled APIs or separate proxy deployment
- Mixed content (HTTP API on HTTPS site) is blocked by browsers - auto-upgraded to HTTPS

**Model-Specific Limits:**
- Each model has different supported resolutions, aspect ratios, durations
- `maxInputImages` varies by model (enforced in handlers)
- Some models require specific parameter formats (see handler implementations)

## Canvas Interaction

**Drag Modes** (`types.ts`):
- `PAN` - Drag canvas background (Space + drag)
- `DRAG_NODE` - Move nodes
- `CONNECT` - Draw connections between nodes
- `RESIZE_NODE` - Resize node dimensions
- `SELECT` - Multi-select nodes

**Coordinate System:**
- Screen coordinates → World coordinates via `screenToWorld()`
- Transform state: `{ x, y, k }` where `k` is zoom scale
- Nodes positioned in world space, rendered with CSS transform

## Common Pitfalls

1. **Endpoint Mismatch:** Old configs may have wrong endpoints (e.g., Sora 2 using `/v1/chat/completions` instead of video endpoint). App includes migration logic in `App.tsx` useEffect.

2. **Handler Not Found:** If `IMAGE_HANDLERS[modelName]` or `VIDEO_HANDLERS[modelName]` is undefined, falls back to default handler based on model type.

3. **Task Polling Timeout:** Video generation can take 60-600 seconds. Ensure adequate timeout in `fetchThirdParty()` options.

4. **Base64 Images:** Some models accept base64 data URLs, others require hosted URLs. Check handler implementation for format requirements.

5. **Start-End Mode:** For `START_END_TO_VIDEO` nodes, model name gets `_FL` suffix (e.g., `Kling 2.5 Pro_FL`). Handlers strip this suffix and set `isStartEndMode: true` in params.

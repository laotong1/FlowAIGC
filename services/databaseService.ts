import { NodeData, Connection, CanvasTransform } from '../types';
import type { ModelConfig } from './mode/types';

const DB_NAME = 'TapNowDB';
const DB_VERSION = 1;

interface ProjectRecord {
    id: string;
    name: string;
    created_at: number;
    updated_at: number;
    nodes: NodeData[];
    connections: Connection[];
    transform: CanvasTransform;
}

class DatabaseService {
    private db: IDBDatabase | null = null;
    private initPromise: Promise<void>;

    constructor() {
        this.initPromise = this.initDatabase();
    }

    private async initDatabase(): Promise<void> {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(DB_NAME, DB_VERSION);

            request.onerror = () => {
                console.error('Failed to open database:', request.error);
                reject(request.error);
            };

            request.onsuccess = () => {
                this.db = request.result;
                resolve();
            };

            request.onupgradeneeded = (event) => {
                const db = (event.target as IDBOpenDBRequest).result;

                // Projects store
                if (!db.objectStoreNames.contains('projects')) {
                    const projectStore = db.createObjectStore('projects', { keyPath: 'id' });
                    projectStore.createIndex('updated_at', 'updated_at', { unique: false });
                    projectStore.createIndex('name', 'name', { unique: false });
                }

                // Model configurations store
                if (!db.objectStoreNames.contains('model_configs')) {
                    db.createObjectStore('model_configs', { keyPath: 'model_name' });
                }

                // Global settings store
                if (!db.objectStoreNames.contains('global_settings')) {
                    db.createObjectStore('global_settings', { keyPath: 'key' });
                }

                // Custom models store
                if (!db.objectStoreNames.contains('custom_models')) {
                    db.createObjectStore('custom_models', { keyPath: 'key' });
                }

                // Deleted models store
                if (!db.objectStoreNames.contains('deleted_models')) {
                    db.createObjectStore('deleted_models', { keyPath: 'model_name' });
                }
            };
        });
    }

    private async ensureDB(): Promise<IDBDatabase> {
        await this.initPromise;
        if (!this.db) {
            throw new Error('Database not initialized');
        }
        return this.db;
    }

    // Project operations
    async createProject(name: string): Promise<string> {
        const db = await this.ensureDB();
        const id = `project_${Date.now()}`;
        const now = Date.now();

        const project: ProjectRecord = {
            id,
            name,
            created_at: now,
            updated_at: now,
            nodes: [],
            connections: [],
            transform: { x: 0, y: 0, k: 1 }
        };

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readwrite');
            const store = transaction.objectStore('projects');
            const request = store.add(project);

            request.onsuccess = () => resolve(id);
            request.onerror = () => reject(request.error);
        });
    }

    async getProjects(): Promise<Array<{ id: string; name: string; created_at: number; updated_at: number }>> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readonly');
            const store = transaction.objectStore('projects');
            const index = store.index('updated_at');
            const request = index.openCursor(null, 'prev');

            const projects: Array<{ id: string; name: string; created_at: number; updated_at: number }> = [];

            request.onsuccess = (event) => {
                const cursor = (event.target as IDBRequest).result;
                if (cursor) {
                    const project = cursor.value as ProjectRecord;
                    projects.push({
                        id: project.id,
                        name: project.name,
                        created_at: project.created_at,
                        updated_at: project.updated_at
                    });
                    cursor.continue();
                } else {
                    resolve(projects);
                }
            };

            request.onerror = () => reject(request.error);
        });
    }

    async getProject(id: string): Promise<ProjectRecord | null> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readonly');
            const store = transaction.objectStore('projects');
            const request = store.get(id);

            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        });
    }

    async saveProject(id: string, name: string, nodes: NodeData[], connections: Connection[], transform: CanvasTransform): Promise<void> {
        const db = await this.ensureDB();
        const now = Date.now();

        const project: ProjectRecord = {
            id,
            name,
            created_at: 0, // Will be preserved from existing
            updated_at: now,
            nodes,
            connections,
            transform
        };

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readwrite');
            const store = transaction.objectStore('projects');

            // Get existing project to preserve created_at
            const getRequest = store.get(id);

            getRequest.onsuccess = () => {
                const existing = getRequest.result as ProjectRecord;
                if (existing) {
                    project.created_at = existing.created_at;
                } else {
                    project.created_at = now;
                }

                const putRequest = store.put(project);
                putRequest.onsuccess = () => resolve();
                putRequest.onerror = () => reject(putRequest.error);
            };

            getRequest.onerror = () => reject(getRequest.error);
        });
    }

    async deleteProject(id: string): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readwrite');
            const store = transaction.objectStore('projects');
            const request = store.delete(id);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async renameProject(id: string, newName: string): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['projects'], 'readwrite');
            const store = transaction.objectStore('projects');
            const getRequest = store.get(id);

            getRequest.onsuccess = () => {
                const project = getRequest.result as ProjectRecord;
                if (project) {
                    project.name = newName;
                    project.updated_at = Date.now();
                    const putRequest = store.put(project);
                    putRequest.onsuccess = () => resolve();
                    putRequest.onerror = () => reject(putRequest.error);
                } else {
                    reject(new Error('Project not found'));
                }
            };

            getRequest.onerror = () => reject(getRequest.error);
        });
    }

    // Model configuration operations
    async saveModelConfig(modelName: string, config: ModelConfig): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['model_configs'], 'readwrite');
            const store = transaction.objectStore('model_configs');
            const request = store.put({
                model_name: modelName,
                ...config,
                updated_at: Date.now()
            });

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getModelConfig(modelName: string): Promise<ModelConfig | null> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['model_configs'], 'readonly');
            const store = transaction.objectStore('model_configs');
            const request = store.get(modelName);

            request.onsuccess = () => {
                const result = request.result;
                if (result) {
                    resolve({
                        baseUrl: result.baseUrl,
                        key: result.key,
                        modelId: result.modelId,
                        endpoint: result.endpoint,
                        queryEndpoint: result.queryEndpoint,
                        downloadEndpoint: result.downloadEndpoint
                    });
                } else {
                    resolve(null);
                }
            };
            request.onerror = () => reject(request.error);
        });
    }

    // Global settings operations
    async setGlobalSetting(key: string, value: string): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['global_settings'], 'readwrite');
            const store = transaction.objectStore('global_settings');
            const request = store.put({ key, value, updated_at: Date.now() });

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getGlobalSetting(key: string): Promise<string | null> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['global_settings'], 'readonly');
            const store = transaction.objectStore('global_settings');
            const request = store.get(key);

            request.onsuccess = () => resolve(request.result?.value || null);
            request.onerror = () => reject(request.error);
        });
    }

    // Custom models operations
    async saveCustomModel(key: string, modelDef: any): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['custom_models'], 'readwrite');
            const store = transaction.objectStore('custom_models');
            const request = store.put({ key, model_def: modelDef, created_at: Date.now() });

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getCustomModels(): Promise<Record<string, any>> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['custom_models'], 'readonly');
            const store = transaction.objectStore('custom_models');
            const request = store.getAll();

            request.onsuccess = () => {
                const result: Record<string, any> = {};
                for (const item of request.result) {
                    result[item.key] = item.model_def;
                }
                resolve(result);
            };
            request.onerror = () => reject(request.error);
        });
    }

    async deleteCustomModel(key: string): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['custom_models'], 'readwrite');
            const store = transaction.objectStore('custom_models');
            const request = store.delete(key);

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    // Deleted models operations
    async markModelDeleted(modelName: string): Promise<void> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['deleted_models'], 'readwrite');
            const store = transaction.objectStore('deleted_models');
            const request = store.put({ model_name: modelName, deleted_at: Date.now() });

            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }

    async getDeletedModels(): Promise<Set<string>> {
        const db = await this.ensureDB();

        return new Promise((resolve, reject) => {
            const transaction = db.transaction(['deleted_models'], 'readonly');
            const store = transaction.objectStore('deleted_models');
            const request = store.getAll();

            request.onsuccess = () => {
                const result = new Set(request.result.map((item: any) => item.model_name));
                resolve(result);
            };
            request.onerror = () => reject(request.error);
        });
    }

    // Migration from localStorage
    async migrateFromLocalStorage(): Promise<void> {
        console.log('[Database] Starting migration from localStorage...');

        try {
            // Migrate global settings
            const globalBaseUrl = localStorage.getItem('GLOBAL_BASE_URL');
            const globalApiKey = localStorage.getItem('GLOBAL_API_KEY');

            if (globalBaseUrl) await this.setGlobalSetting('GLOBAL_BASE_URL', globalBaseUrl);
            if (globalApiKey) await this.setGlobalSetting('GLOBAL_API_KEY', globalApiKey);

            // Migrate custom models
            const customModelsStr = localStorage.getItem('CUSTOM_MODEL_REGISTRY');
            if (customModelsStr) {
                const customModels = JSON.parse(customModelsStr);
                for (const [key, modelDef] of Object.entries(customModels)) {
                    await this.saveCustomModel(key, modelDef);
                }
            }

            // Migrate deleted models
            const deletedModelsStr = localStorage.getItem('DELETED_MODELS');
            if (deletedModelsStr) {
                const deletedModels = JSON.parse(deletedModelsStr);
                for (const modelName of deletedModels) {
                    await this.markModelDeleted(modelName);
                }
            }

            // Migrate projects
            const keys = Object.keys(localStorage);
            for (const key of keys) {
                if (key.startsWith('CANVAS_PROJECT_')) {
                    try {
                        const projectData = JSON.parse(localStorage.getItem(key)!);
                        const projectId = key.replace('CANVAS_PROJECT_', '');

                        await this.saveProject(
                            projectId,
                            projectData.projectName || '未命名项目',
                            projectData.nodes || [],
                            projectData.connections || [],
                            projectData.transform || { x: 0, y: 0, k: 1 }
                        );
                    } catch (e) {
                        console.error(`Failed to migrate project ${key}:`, e);
                    }
                }

                // Migrate model configs
                if (key.startsWith('API_CONFIG_MODEL_')) {
                    try {
                        const modelName = key.replace('API_CONFIG_MODEL_', '');
                        const config = JSON.parse(localStorage.getItem(key)!);
                        await this.saveModelConfig(modelName, config);
                    } catch (e) {
                        console.error(`Failed to migrate model config ${key}:`, e);
                    }
                }
            }

            console.log('[Database] Migration completed successfully');
        } catch (error) {
            console.error('[Database] Migration failed:', error);
        }
    }
}

export const databaseService = new DatabaseService();

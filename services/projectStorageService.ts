/**
 * Project Storage Service - 使用 IndexedDB 替代 localStorage
 * 提供更好的性能和更大的存储容量
 */

import { NodeData, Connection, CanvasTransform } from '../types';
import { databaseService } from './databaseService';

interface ProjectData {
    projectName: string;
    nodes: NodeData[];
    connections: Connection[];
    transform: CanvasTransform;
}

class ProjectStorageService {
    private migrated = false;

    async init() {
        if (!this.migrated) {
            await this.migrateFromLocalStorage();
            this.migrated = true;
        }
    }

    private async migrateFromLocalStorage() {
        // Check if migration is needed
        const migrationKey = 'INDEXEDDB_MIGRATION_DONE';
        if (localStorage.getItem(migrationKey) === 'true') {
            return;
        }

        console.log('[ProjectStorage] Starting migration from localStorage to IndexedDB...');

        try {
            await databaseService.migrateFromLocalStorage();
            localStorage.setItem(migrationKey, 'true');
            console.log('[ProjectStorage] Migration completed');
        } catch (error) {
            console.error('[ProjectStorage] Migration failed:', error);
        }
    }

    async saveProject(projectId: string, data: ProjectData): Promise<void> {
        await this.init();
        await databaseService.saveProject(
            projectId,
            data.projectName,
            data.nodes,
            data.connections,
            data.transform
        );
    }

    async loadProject(projectId: string): Promise<ProjectData | null> {
        await this.init();
        const project = await databaseService.getProject(projectId);

        if (!project) return null;

        return {
            projectName: project.name,
            nodes: project.nodes,
            connections: project.connections,
            transform: project.transform
        };
    }

    async listProjects(): Promise<Array<{ id: string; name: string; updated_at: number }>> {
        await this.init();
        return await databaseService.getProjects();
    }

    async createProject(name: string): Promise<string> {
        await this.init();
        return await databaseService.createProject(name);
    }

    async deleteProject(projectId: string): Promise<void> {
        await this.init();
        await databaseService.deleteProject(projectId);
    }

    async renameProject(projectId: string, newName: string): Promise<void> {
        await this.init();
        await databaseService.renameProject(projectId, newName);
    }

    async exportProject(projectId: string): Promise<string> {
        const project = await this.loadProject(projectId);
        if (!project) throw new Error('Project not found');
        return JSON.stringify(project, null, 2);
    }

    async importProject(jsonData: string, projectName?: string): Promise<string> {
        const data = JSON.parse(jsonData) as ProjectData;
        const name = projectName || data.projectName || '导入的项目';
        const projectId = await this.createProject(name);
        await this.saveProject(projectId, data);
        return projectId;
    }
}

export const projectStorageService = new ProjectStorageService();

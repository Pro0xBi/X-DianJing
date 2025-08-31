/**
 * UserRoleSelector - 用户角色服务
 * 
 * 基于纯服务模式 + ComponentContext架构
 * 保持100%业务逻辑兼容，提供数据服务功能
 */
class UserRoleSelector {
    static instance = null; // 单例模式
    
    constructor(componentContext) {
        if (!componentContext) {
            throw new Error('[UserRoleSelector] ComponentContext is required');
        }
        
        this.context = componentContext;
        
        // 服务状态
        this.initialized = false;
        this.hasStorageAccess = !!chrome.storage;
        
        // 设置单例引用
        UserRoleSelector.instance = this;
        
    }
    
    // === 单例获取方法 ===
    static getInstance() {
        if (!UserRoleSelector.instance) {
            throw new Error('[UserRoleSelector] Instance not initialized - call from ComponentContext');
        }
        return UserRoleSelector.instance;
    }
    
    // === 服务初始化 ===
    initialize() {
        if (this.initialized) {
            return;
        }
        
        this.initialized = true;
    }
    
    async loadAndValidateRoles() {
        try {
            const result = await new Promise((resolve, reject) => {
                // Use Chrome Storage API (maintain original logic)
                chrome.storage.local.get(['userDefinedRoles'], (res) => {
                    if (chrome.runtime.lastError) {
                        console.error("[UserRoleSelector] Error getting userDefinedRoles from storage:", chrome.runtime.lastError);
                        return resolve({ userDefinedRoles: [] }); 
                    }
                    resolve(res);
                });
            });

            // === 数据验证 (保持原逻辑) ===
            const rawRoles = result.userDefinedRoles;
            let validatedRoles = [];

            if (!Array.isArray(rawRoles)) {
                // No user-defined roles found, using empty array (normal for first-time users)
                validatedRoles = [];
            } else {
                validatedRoles = rawRoles.filter(role => 
                    role && 
                    typeof role.id === 'string' && role.id.trim() !== '' && 
                    typeof role.name === 'string' && role.name.trim() !== ''
                );
                
                if (validatedRoles.length !== rawRoles.length) {
                    console.warn('[UserRoleSelector] Some loaded roles were filtered out due to missing or invalid id/name.', { 
                        originalCount: rawRoles.length, 
                        validCount: validatedRoles.length 
                    });
                }
            }

            return validatedRoles;

        } catch (error) {
            console.error("[UserRoleSelector] Unexpected error in loadAndValidateRoles:", error);
            return [];
        }
    }
    
    // === 静态方法保持向后兼容 ===
    static async loadAndValidateRoles() {
        const instance = UserRoleSelector.getInstance();
        return await instance.loadAndValidateRoles();
    }
    
    // === 服务清理 ===
    destroy() {
        this.initialized = false;
        this.context = null;
        UserRoleSelector.instance = null;
    }
}

// 暴露类以供全局访问
try {
    window.UserRoleSelector = UserRoleSelector;
} catch(e) {
    console.error('[UserRoleSelector] Failed to expose class to window:', e);
}
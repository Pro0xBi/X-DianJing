/**
 * ComponentContext - 组件上下文系统
 * 
 * 解决EventManager到处传递的耦合问题
 * 提供统一的依赖访问接口
 */
class ComponentContext {
    constructor() {
        this.services = new Map();
        this.config = new Map();
        this.isInitialized = false;
    }
    
    /**
     * 初始化上下文
     */
    initialize(serviceContainer) {
        if (this.isInitialized) {
            console.warn('[ComponentContext] Already initialized');
            return;
        }
        
        try {
            // 从ServiceContainer获取核心服务
            this.eventManager = serviceContainer.get('eventManager');
            this.aiService = serviceContainer.get('aiService');
            this.stateManager = serviceContainer.get('stateManager');
            this.apiConfigManager = serviceContainer.get('apiConfigManager');
            this.enhancedDataExtractor = serviceContainer.get('enhancedDataExtractor');
            
            // 获取常量配置
            this.analyzeButtonConstants = serviceContainer.get('analyzeButtonConstants');
            this.customPromptConstants = serviceContainer.get('customPromptConstants');
            this.rolesConfig = serviceContainer.get('rolesConfig');
            this.defaultRoleID = serviceContainer.get('defaultRoleID');
            this.selectors = serviceContainer.get('SELECTORS');
            
            // 获取组件工厂
            this.componentFactory = serviceContainer.get('componentFactory');
            this.globalModalInstance = serviceContainer.get('globalModalInstance');
            
            this.isInitialized = true;
            // ComponentContext initialized
            
        } catch (error) {
            console.error('[ComponentContext] Initialization failed:', error);
            throw error;
        }
    }
    
    /**
     * 获取EventManager
     */
    getEventManager() {
        this.checkInitialized();
        return this.eventManager;
    }
    
    /**
     * 获取AIService
     */
    getAIService() {
        this.checkInitialized();
        return this.aiService;
    }
    
    /**
     * 获取StateManager
     */
    getStateManager() {
        this.checkInitialized();
        return this.stateManager;
    }
    
    /**
     * 获取API配置管理器
     */
    getApiConfigManager() {
        this.checkInitialized();
        return this.apiConfigManager;
    }
    
    /**
     * 获取增强数据提取器
     */
    getEnhancedDataExtractor() {
        this.checkInitialized();
        return this.enhancedDataExtractor;
    }
    
    /**
     * 获取选择器配置
     */
    getSelectors() {
        this.checkInitialized();
        return this.selectors;
    }
    
    /**
     * 获取组件工厂
     */
    getComponentFactory() {
        this.checkInitialized();
        return this.componentFactory;
    }
    
    /**
     * 获取全局Modal实例
     */
    getGlobalModal() {
        this.checkInitialized();
        return this.globalModalInstance;
    }
    
    /**
     * 获取常量配置
     */
    getConstants(type) {
        this.checkInitialized();
        
        switch (type) {
            case 'analyzeButton':
                return this.analyzeButtonConstants;
            case 'customPrompt':
                return this.customPromptConstants;
            case 'roles':
                return this.rolesConfig;
            case 'selectors':
                return this.selectors;
            default:
                console.warn(`[ComponentContext] Unknown constants type: ${type}`);
                return null;
        }
    }
    
    /**
     * 获取默认角色ID
     */
    getDefaultRoleID() {
        this.checkInitialized();
        return this.defaultRoleID;
    }
    
    /**
     * 创建组件
     */
    createComponent(type, config = {}) {
        this.checkInitialized();
        
        if (!this.componentFactory) {
            throw new Error('[ComponentContext] ComponentFactory not available');
        }
        
        // 自动注入context
        const enhancedConfig = {
            ...config,
            context: this
        };
        
        return this.componentFactory.createComponent(type, enhancedConfig);
    }
    
    /**
     * 发布事件
     */
    publishEvent(eventType, data) {
        this.checkInitialized();
        
        if (this.eventManager && typeof this.eventManager.publish === 'function') {
            this.eventManager.publish(eventType, data);
        } else {
            console.warn('[ComponentContext] EventManager not available for publishing');
        }
    }
    
    /**
     * 订阅事件
     */
    subscribeEvent(eventType, handler) {
        this.checkInitialized();
        
        if (this.eventManager && typeof this.eventManager.subscribe === 'function') {
            return this.eventManager.subscribe(eventType, handler);
        } else {
            console.warn('[ComponentContext] EventManager not available for subscribing');
            return null;
        }
    }
    
    /**
     * 取消订阅事件
     */
    unsubscribeEvent(eventType, handler) {
        this.checkInitialized();
        
        if (this.eventManager && typeof this.eventManager.unsubscribe === 'function') {
            this.eventManager.unsubscribe(eventType, handler);
        } else {
            console.warn('[ComponentContext] EventManager not available for unsubscribing');
        }
    }
    
    /**
     * 获取存储数据
     */
    async getStorageData(key) {
        this.checkInitialized();
        
        return new Promise((resolve, reject) => {
            try {
                chrome.storage.local.get(key, (result) => {
                    if (chrome.runtime.lastError) {
                        reject(chrome.runtime.lastError);
                    } else {
                        resolve(result[key]);
                    }
                });
            } catch (error) {
                reject(error);
            }
        });
    }
    
    /**
     * 设置存储数据
     */
    async setStorageData(key, value) {
        this.checkInitialized();
        
        return new Promise((resolve, reject) => {
            try {
                chrome.storage.local.set({ [key]: value }, () => {
                    if (chrome.runtime.lastError) {
                        reject(chrome.runtime.lastError);
                    } else {
                        resolve();
                    }
                });
            } catch (error) {
                reject(error);
            }
        });
    }
    
    /**
     * 检查是否已初始化
     */
    checkInitialized() {
        if (!this.isInitialized) {
            throw new Error('[ComponentContext] Context not initialized. Call initialize() first.');
        }
    }
    
    /**
     * 获取上下文信息
     */
    getInfo() {
        return {
            isInitialized: this.isInitialized,
            hasEventManager: !!this.eventManager,
            hasAIService: !!this.aiService,
            hasStateManager: !!this.stateManager,
            hasComponentFactory: !!this.componentFactory,
            servicesCount: this.services.size,
            configCount: this.config.size
        };
    }
    
    /**
     * 销毁上下文
     */
    destroy() {
        this.services.clear();
        this.config.clear();
        
        this.eventManager = null;
        this.aiService = null;
        this.stateManager = null;
        this.apiConfigManager = null;
        this.enhancedDataExtractor = null;
        this.componentFactory = null;
        this.globalModalInstance = null;
        
        this.analyzeButtonConstants = null;
        this.customPromptConstants = null;
        this.rolesConfig = null;
        this.defaultRoleID = null;
        this.selectors = null;
        
        this.isInitialized = false;
        
        // ComponentContext destroyed
    }
}

// 创建全局单例
let globalContext = null;

/**
 * 获取全局组件上下文
 */
function getComponentContext() {
    if (!globalContext) {
        globalContext = new ComponentContext();
    }
    return globalContext;
}

/**
 * 初始化全局组件上下文
 */
function initializeComponentContext(serviceContainer) {
    const context = getComponentContext();
    context.initialize(serviceContainer);
    return context;
}

// 导出
if (typeof window !== 'undefined') {
    window.ComponentContext = ComponentContext;
    window.getComponentContext = getComponentContext;
    window.initializeComponentContext = initializeComponentContext;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        ComponentContext,
        getComponentContext,
        initializeComponentContext
    };
}
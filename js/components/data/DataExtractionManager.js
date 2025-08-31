/**
 * DataExtractionManager V2 - 数据提取管理器
 * 
 * 职责：替代V1 eventHandlers，负责推文数据提取和事件分发
 * 继承BaseComponent，获得统一的生命周期和错误处理
 */
class DataExtractionManager extends BaseComponent {
    constructor(config) {
        super(config);
        
        // 业务配置
        this.selectors = config.selectors || this.context?.getSelectors();
        this.debounceDelay = config.debounceDelay || 50;
        
        // 服务依赖
        this.stateManager = null;
        this.dataExtractor = null;
        this.eventManager = null;
        
        // 防抖定时器
        this.mouseoverTimer = null;
        
        // DOM事件处理器引用（用于清理）
        this.boundMouseoverHandler = null;
        
        // 验证依赖
        if (!this.selectors) {
            throw new Error('[DataExtractionManager] selectors configuration is required');
        }
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        // DataExtraction特定验证
        if (!config.context) {
            throw new Error('[DataExtractionManager] context is required for service access');
        }
        
        return true;
    }
    
    /**
     * DataExtractionManager不需要DOM元素
     */
    createElements() {
        // 数据提取管理器不创建UI元素，但需要初始化服务依赖
        this.initializeServices();
    }
    
    /**
     * 初始化服务依赖
     */
    initializeServices() {
        if (!this.context) {
            throw new Error('[DataExtractionManager] Context not available for service initialization');
        }
        
        // 获取StateManager
        this.stateManager = this.context.getStateManager();
        if (!this.stateManager) {
            throw new Error('[DataExtractionManager] StateManager not available from context');
        }
        
        // 获取DataExtractor  
        this.dataExtractor = this.context.getEnhancedDataExtractor();
        if (!this.dataExtractor) {
            throw new Error('[DataExtractionManager] EnhancedDataExtractor not available from context');
        }
        
        // 获取EventManager
        this.eventManager = this.context.getEventManager();
        if (!this.eventManager) {
            throw new Error('[DataExtractionManager] EventManager not available from context');
        }
        
    }
    
    /**
     * 绑定DOM事件
     */
    bindEvents() {
        // 绑定鼠标悬停事件到document
        this.boundMouseoverHandler = this.handleMouseover.bind(this);
        document.addEventListener('mouseover', this.boundMouseoverHandler);
        
    }
    
    /**
     * 处理鼠标悬停事件
     */
    async handleMouseover(event) {
        try {
            // 防抖处理
            clearTimeout(this.mouseoverTimer);
            
            this.mouseoverTimer = setTimeout(async () => {
                await this.processMouseoverEvent(event);
            }, this.debounceDelay);
            
        } catch (error) {
            this.handleError(error, 'handleMouseover');
        }
    }
    
    /**
     * 处理防抖后的鼠标悬停事件
     */
    async processMouseoverEvent(event) {
        try {
            
            // 1. 检查状态管理器状态
            if (!this.isStateManagerActive()) {
                return;
            }
            
            // 2. 查找推文元素
            const tweetElement = this.findTweetElement(event.target);
            if (!tweetElement) {
                return;
            }
            
            
            // 3. 提取推文数据
            const tweetData = await this.extractTweetData(tweetElement);
            if (!tweetData) {
                return;
            }
            
            
            // 4. 发送数据提取事件（包含tweetElement）
            this.emitTweetDataEvent(tweetData, tweetElement);
            
            // 5. 通知UI更新
            this.emitEvent('ui:updateRequested', {
                tweetData,
                tweetElement,
                timestamp: Date.now()
            });
            
        } catch (error) {
            this.handleError(error, 'processMouseoverEvent');
        }
    }
    
    /**
     * 检查StateManager是否激活
     */
    isStateManagerActive() {
        if (!this.stateManager || typeof this.stateManager.getState !== 'function') {
            console.warn('[DataExtractionManager] StateManager not available or invalid');
            return false;
        }
        
        const isActive = this.stateManager.getState();
        if (!isActive) {
            console.debug('[DataExtractionManager] StateManager indicates inactive state');
            return false;
        }
        
        return true;
    }
    
    /**
     * 查找推文元素
     */
    findTweetElement(element) {
        if (!this.selectors || !this.selectors.TWEET) {
            console.error('[DataExtractionManager] Tweet selector not available');
            return null;
        }
        
        try {
            return element.closest(this.selectors.TWEET);
        } catch (error) {
            console.error('[DataExtractionManager] Error finding tweet element:', error);
            return null;
        }
    }
    
    /**
     * 提取推文数据
     */
    async extractTweetData(tweetElement) {
        try {
            if (!this.dataExtractor || typeof this.dataExtractor.extractAndUpdateTweetData !== 'function') {
                throw new Error('DataExtractor not available or invalid');
            }
            
            const tweetData = this.dataExtractor.extractAndUpdateTweetData(tweetElement);
            
            if (!tweetData) {
                console.debug('[DataExtractionManager] No tweet data extracted');
                return null;
            }
            
            return tweetData;
            
        } catch (error) {
            console.error('[DataExtractionManager] Error extracting tweet data:', error);
            return null;
        }
    }
    
    /**
     * 发送推文数据事件
     */
    emitTweetDataEvent(tweetData, tweetElement) {
        try {
            // 使用analyze:tweetDataUpdated格式，BaseComponent会自动添加component:前缀
            this.emitEvent('analyze:tweetDataUpdated', {
                tweetId: tweetData?.tweetId,
                tweetData,
                tweetElement,
                timestamp: Date.now()
            });
            
            // 也通过EventManager发送传统格式事件，保持兼容性
            if (this.eventManager && typeof this.eventManager.publish === 'function') {
                this.eventManager.publish('analyze:tweetDataUpdated', {
                    tweetId: tweetData?.tweetId,
                    tweetData,
                    timestamp: Date.now()
                });
            }
            
            
        } catch (error) {
            console.error('[DataExtractionManager] Error emitting tweet data events:', error);
        }
    }
    
    /**
     * 获取当前状态
     */
    getManagerState() {
        return {
            isActive: !!this.mouseoverTimer || this.isStateManagerActive(),
            hasServices: !!(this.stateManager && this.dataExtractor && this.eventManager),
            debounceDelay: this.debounceDelay,
            boundEvents: !!this.boundMouseoverHandler
        };
    }
    
    /**
     * 启用数据提取
     */
    enable() {
        if (!this.boundMouseoverHandler) {
            this.bindEvents();
        }
        
        this.emitEvent('extractionEnabled', {
            timestamp: Date.now()
        });
        
    }
    
    /**
     * 禁用数据提取
     */
    disable() {
        if (this.boundMouseoverHandler) {
            document.removeEventListener('mouseover', this.boundMouseoverHandler);
            this.boundMouseoverHandler = null;
        }
        
        // 清理防抖定时器
        if (this.mouseoverTimer) {
            clearTimeout(this.mouseoverTimer);
            this.mouseoverTimer = null;
        }
        
        this.emitEvent('extractionDisabled', {
            timestamp: Date.now()
        });
        
    }
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // 禁用事件监听
        this.disable();
        
        // 清理服务引用
        this.stateManager = null;
        this.dataExtractor = null;
        this.eventManager = null;
        this.selectors = null;
        
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.DataExtractionManager = DataExtractionManager;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = DataExtractionManager;
}
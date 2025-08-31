/**
 * BaseComponent - 组件基类 v2.1
 * 
 * 提供统一的组件生命周期、错误处理、事件管理
 * 解决原UIComponent职责过载和EventManager强耦合问题
 * 
 * v2.1更新：修正为同步初始化，符合UI组件的天然属性
 */
class BaseComponent {
    constructor(config = {}) {
        // 基础属性
        this.id = config.id || this.generateId();
        this.config = config;
        this.context = config.context || null; // Add context support
        this.element = null;
        this.state = {};
        this.isInitialized = false;
        this.isDestroyed = false;
        
        // 事件清理队列
        this.cleanup = [];
        
        
        // 验证配置
        this.validateConfig(config);
        
        // 绑定方法
        this.handleError = this.handleError.bind(this);
        this.safeExecute = this.safeExecute.bind(this);
    }
    
    /**
     * 生成唯一ID
     */
    generateId() {
        return `component-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * 验证配置 - 子类可重写
     */
    validateConfig(config) {
        // 基础验证
        if (config.container && !(config.container instanceof HTMLElement)) {
            throw new Error(`[${this.constructor.name}] container must be HTMLElement`);
        }
        
        // 子类可重写此方法添加具体验证
        return true;
    }
    
    /**
     * 统一的初始化流程 - 修正为同步执行
     */
    initialize() {
        if (this.isInitialized) {
            // Component already initialized, skip
            return;
        }
        
        try {
            // 1. Create DOM structure
            this.safeExecuteSync(() => this.createElements());
            
            // 2. 设置初始状态
            this.safeExecuteSync(() => this.initializeState());
            
            // 3. 绑定事件
            this.safeExecuteSync(() => this.bindEvents());
            
            // 4. Render to DOM
            this.safeExecuteSync(() => this.render());
            
            // 5. 执行后初始化
            this.safeExecuteSync(() => this.afterInitialize());
            
            this.isInitialized = true;
            this.emitEvent('initialized');
            
        } catch (error) {
            this.handleError(error, 'initialize');
            throw error;
        }
    }
    
    /**
     * 异步初始化流程 - 供特殊场景使用（如有真正的异步需求）
     */
    async initializeAsync() {
        if (this.isInitialized) {
            // Component already initialized, skip
            return;
        }
        
        try {
            // 异步初始化流程，供特殊场景使用
            await this.safeExecute(() => this.createElements());
            await this.safeExecute(() => this.initializeState());
            await this.safeExecute(() => this.bindEvents());
            await this.safeExecute(() => this.render());
            await this.safeExecute(() => this.afterInitialize());
            
            this.isInitialized = true;
            this.emitEvent('initialized');
            
        } catch (error) {
            this.handleError(error, 'initializeAsync');
            throw error;
        }
    }
    
    /**
     * 同步安全执行 - safeExecute的同步版本
     */
    safeExecuteSync(fn) {
        try {
            return fn();
        } catch (error) {
            this.handleError(error, 'safeExecuteSync');
            throw error;
        }
    }
    
    /**
     * 创建DOM元素 - 子类必须实现
     */
    createElements() {
        if (!this.element) {
            this.element = document.createElement('div');
            this.element.className = this.getDefaultClassName();
            this.element.id = this.id;
            
            // Automatically set data-component-id to maintain CSS compatibility
            this.element.dataset.componentId = this.generateComponentId();
        }
    }
    
    /**
     * 生成组件ID - 与V1 UIComponent保持兼容
     */
    generateComponentId() {
        // Use same logic as UIComponent: constructor.name.toLowerCase() + counter
        const componentType = this.constructor.name.toLowerCase();
        return `${componentType}-1`;
    }
    
    /**
     * 获取默认CSS类名 - 子类可重写
     */
    getDefaultClassName() {
        return this.constructor.name.toLowerCase().replace(/component$/, '');
    }
    
    /**
     * 初始化状态 - 子类可重写
     */
    initializeState() {
        // 默认空实现
    }
    
    /**
     * 绑定事件 - 子类可重写
     */
    bindEvents() {
        // 默认空实现
    }
    
    /**
     * 渲染到DOM - 子类可重写
     */
    render() {
        if (this.config.container && this.element && !this.element.parentNode) {
            this.config.container.appendChild(this.element);
        }
    }
    
    /**
     * 初始化后的钩子 - 子类可重写
     */
    afterInitialize() {
        // 默认空实现
    }
    
    /**
     * 安全的事件监听器添加
     */
    addEventListener(element, event, handler, options = {}) {
        if (!element || !event || !handler) {
            console.warn(`[${this.constructor.name}] Invalid addEventListener parameters`);
            return;
        }
        
        try {
            element.addEventListener(event, handler, options);
            
            // 添加到清理队列
            this.cleanup.push(() => {
                element.removeEventListener(event, handler, options);
            });
            
        } catch (error) {
            this.handleError(error, 'addEventListener');
        }
    }
    
    /**
     * 状态更新
     */
    setState(newState, callback) {
        if (this.isDestroyed) {
            console.warn(`[${this.constructor.name}] Cannot setState on destroyed component`);
            return;
        }
        
        try {
            const oldState = { ...this.state };
            
            // 更新状态
            if (typeof newState === 'function') {
                this.state = { ...this.state, ...newState(this.state) };
            } else {
                this.state = { ...this.state, ...newState };
            }
            
            // 触发状态变化事件
            this.onStateChange(oldState, this.state);
            
            // 触发重新渲染
            this.safeExecute(() => this.onStateUpdate());
            
            // 执行回调
            if (callback && typeof callback === 'function') {
                this.safeExecute(() => callback(this.state));
            }
            
            this.emitEvent('stateChanged', { oldState, newState: this.state });
            
        } catch (error) {
            this.handleError(error, 'setState');
        }
    }
    
    /**
     * 状态变化钩子 - 子类可重写
     */
    onStateChange(oldState, newState) {
        // 默认空实现
    }
    
    /**
     * 状态更新后的处理 - 子类可重写
     */
    onStateUpdate() {
        // 默认空实现
    }
    
    /**
     * 获取当前状态
     */
    getState() {
        return { ...this.state };
    }
    
    /**
     * 安全执行方法
     */
    async safeExecute(fn, context = 'unknown') {
        try {
            const result = await fn();
            return result;
        } catch (error) {
            this.handleError(error, context);
            throw error;
        }
    }
    
    /**
     * 统一错误处理
     */
    handleError(error, context = 'unknown', showToUser = false) {
        const errorInfo = {
            component: this.constructor.name,
            context,
            error: error.message || error,
            stack: error.stack,
            timestamp: new Date().toISOString(),
            componentId: this.id,
            state: this.state
        };
        
        // 记录错误 - 优先使用logger，fallback到console
        if (typeof window !== 'undefined' && window.logger) {
            window.logger.error(`[${this.constructor.name}:${context}] Error:`, errorInfo);
        } else {
            console.error(`[${this.constructor.name}:${context}] Error:`, errorInfo);
        }
        
        // 发送组件级错误事件
        this.emitEvent('error', errorInfo);
        
        // 如果需要显示给用户，使用全局ErrorHandler统一呈现
        if (showToUser && typeof window !== 'undefined' && window.ErrorHandler) {
            try {
                window.ErrorHandler.handleError(error, 'MEDIUM', {
                    source: `${this.constructor.name}:${context}`,
                    componentId: this.id
                });
            } catch (handlerError) {
                console.warn('[BaseComponent] Failed to use global ErrorHandler:', handlerError);
            }
        }
    }
    
    /**
     * 发送事件 - V2事件系统，要求ComponentContext可用
     */
    emitEvent(eventType, data = {}) {
        try {
            if (this.context && this.context.eventManager) {
                this.context.eventManager.publish(`component:${eventType}`, {
                    component: this.constructor.name,
                    componentId: this.id,
                    ...data
                });
                return;
            }
            
            console.error(`[${this.constructor.name}] Context or EventManager not available for event emission: ${eventType}`, {
                hasContext: !!this.context,
                hasEventManager: !!(this.context && this.context.eventManager),
                componentId: this.id
            });
            
        } catch (error) {
            console.error(`[${this.constructor.name}] Failed to emit event ${eventType}:`, error);
        }
    }
    
    /**
     * 监听事件 - V2事件系统，要求ComponentContext可用
     */
    on(eventType, handler) {
        try {
            if (this.context && this.context.eventManager) {
                this.context.eventManager.subscribe(`component:${eventType}`, handler);
                // 添加到清理队列
                this.cleanup.push(() => {
                    this.context.eventManager.unsubscribe(`component:${eventType}`, handler);
                });
                return;
            }
            
            console.error(`[${this.constructor.name}] Context or EventManager not available for event subscription: ${eventType}`, {
                hasContext: !!this.context,
                hasEventManager: !!(this.context && this.context.eventManager),
                componentId: this.id
            });
            
        } catch (error) {
            console.error(`[${this.constructor.name}] Failed to register event listener ${eventType}:`, error);
        }
    }
    
    /**
     * 显示/隐藏组件
     */
    show() {
        if (this.element) {
            this.element.style.display = '';
            this.emitEvent('shown');
        }
    }
    
    hide() {
        if (this.element) {
            this.element.style.display = 'none';
            this.emitEvent('hidden');
        }
    }
    
    /**
     * 启用/禁用组件
     */
    enable() {
        if (this.element) {
            this.element.classList.remove('disabled');
            if (this.element.disabled !== undefined) {
                this.element.disabled = false;
            }
            this.setState({ disabled: false });
            this.emitEvent('enabled');
        }
    }
    
    disable() {
        if (this.element) {
            this.element.classList.add('disabled');
            if (this.element.disabled !== undefined) {
                this.element.disabled = true;
            }
            this.setState({ disabled: true });
            this.emitEvent('disabled');
        }
    }
    
    /**
     * 组件销毁
     */
    destroy() {
        if (this.isDestroyed) {
            return;
        }
        
        try {
            // 1. 执行清理前钩子
            this.safeExecute(() => this.beforeDestroy());
            
            // 2. 清理事件监听器
            this.cleanup.forEach(cleanupFn => {
                try {
                    cleanupFn();
                } catch (error) {
                    console.warn(`[${this.constructor.name}] Cleanup error:`, error);
                }
            });
            this.cleanup = [];
            
            // 3. Remove from DOM
            if (this.element && this.element.parentNode) {
                this.element.parentNode.removeChild(this.element);
            }
            
            
            // 5. 清理状态
            this.state = {};
            this.element = null;
            this.config = null;
            
            // 6. 标记为已销毁
            this.isDestroyed = true;
            
            // 7. 发送销毁事件
            this.emitEvent('destroyed');
            
        } catch (error) {
            this.handleError(error, 'destroy');
        }
    }
    
    /**
     * 销毁前钩子 - 子类可重写
     */
    beforeDestroy() {
        // 默认空实现
    }
    
    /**
     * 检查组件是否可用
     */
    isAvailable() {
        return this.isInitialized && !this.isDestroyed;
    }
    
    /**
     * 获取组件信息
     */
    getInfo() {
        return {
            name: this.constructor.name,
            id: this.id,
            isInitialized: this.isInitialized,
            isDestroyed: this.isDestroyed,
            state: this.getState(),
            element: !!this.element
        };
    }
    
    /**
     * 调试信息
     */
    debug() {
        // Debug info available via getInfo() method
    }
    
    // registerEventListener, unregisterEventListener, getEventListeners methods have been removed
    
    
    /**
     * 设置元素样式 - V2标准接口
     * @param {Object} styles 样式对象，键值对形式
     */
    setStyles(styles) {
        if (!this.element) {
            console.warn(`[${this.constructor.name}] setStyles called but element not available`);
            return;
        }
        
        if (styles && typeof styles === 'object') {
            Object.assign(this.element.style, styles);
        } else {
            console.warn(`[${this.constructor.name}] setStyles called with invalid styles:`, styles);
        }
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.BaseComponent = BaseComponent;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BaseComponent;
}
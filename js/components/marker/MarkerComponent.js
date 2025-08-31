/**
 * MarkerComponent - 标记组件
 * 
 * 继承: BaseComponent
 * 依赖注入: ComponentContext
 * 生命周期: BaseComponent标准生命周期方法
 * 
 * 职责: 作为浮动容器，提供推文分析UI的挂载点
 * - 管理组件可见性状态（visible/hidden）
 * - 管理组件位置状态（position: {top, right}）
 * - 监听全局可见性状态变化事件
 * - 提供内容设置接口给UICoordinator使用
 */
class MarkerComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[MarkerComponent] ComponentContext is required - V2 environment only');
        }
        
        this.context = config.context;
        this.eventManager = this.context.getEventManager();
        
        this.state = {
            visible: false,
            position: { top: 20, right: 20 }
        };
        
        // === 事件处理器绑定 ===
        this._handleVisibilityChange = this._handleVisibilityChange.bind(this);
    }
    
    /**
     * 重写方法保持CSS兼容性
     */
    getDefaultClassName() {
        return 'twitter-comment-marker';
    }
    
    /**
     * 保持V1接口兼容
     */
    getClassName() {
        return this.getDefaultClassName();
    }
    
    /**
     * BaseComponent生命周期: 创建DOM元素
     */
    createElements() {
        super.createElements(); // ⚠️ 必须先调用
        
        // 设置CSS选择器需要的属性
        this.element.dataset.componentId = 'markercomponent-1';
        
        // MarkerComponent不创建子元素，只设置基础属性
    }
    
    /**
     * BaseComponent生命周期: 初始化状态
     */
    initializeState() {
        // 设置初始位置样式
        this.setStyles(this.state.position);
    }
    
    /**
     * BaseComponent生命周期: 绑定事件
     */
    bindEvents() {
        // 设置状态监听器
        this.setupStateListener();
    }
    
    /**
     * BaseComponent生命周期: 渲染
     */
    render() {
        // 应用可见性状态
        if (this.state.visible) {
            this.addClass('visible');
        } else {
            this.removeClass('visible');
        }
        
        super.render(); // 调用父类处理container添加
    }
    
    /**
     * BaseComponent生命周期: 后初始化处理
     */
    afterInitialize() {
        // 预留扩展点 - 目前为空实现
    }
    
    /**
     * 状态更新后的处理 - 重写BaseComponent方法
     * setState调用后会触发此方法，需要重新渲染
     */
    onStateUpdate() {
        // 状态变化时重新渲染
        this.render();
    }
    
    /**
     * 状态管理方法 - 保持V1接口完全兼容
     */
    show() {
        this.setState({ visible: true }); // 触发render()
    }
    
    hide() {
        this.setState({ visible: false }); // 触发render()
    }
    
    updatePosition(position) {
        this.setState({ position });
        this.setStyles(position);
    }
    
    /**
     * 样式设置 - 保持V1实现
     */
    setStyles(position) {
        if (!this.element) return;
        
        Object.entries(position).forEach(([key, value]) => {
            if (typeof value === 'number') {
                this.element.style[key] = `${value}px`;
            } else {
                this.element.style[key] = value;
            }
        });
    }
    
    /**
     * 事件监听设置 - 保持V1逻辑，改用V2错误处理
     */
    setupStateListener() {
        if (this.eventManager && typeof this.eventManager.subscribe === 'function') {
            const unsubscribeState = this.eventManager.subscribe('state:visibilityChanged', this._handleVisibilityChange);
            
            this.cleanup.push(() => {
                if (unsubscribeState && typeof unsubscribeState === 'function') {
                    unsubscribeState();
                }
            });
            
        } else {
            this.handleError(new Error('EventManager not available'), 'setupStateListener');
        }
    }
    
    /**
     * 可见性变化处理 - 内容驱动显示逻辑
     */
    _handleVisibilityChange(data) {
        if (data && data.isVisible !== undefined) {
            if (data.isVisible) {
                // 只有有内容时才显示，避免空白悬浮窗
                if (this.hasContent()) {
                    this.show();
                }
                // 无内容时保持隐藏，等待UICoordinator设置内容
            } else {
                this.hide();
            }
        } else {
            console.warn('[MarkerComponent] Received invalid state:visibilityChanged event data:', data);
        }
    }
    
    /**
     * 内容设置 - 保持V1接口（UICoordinator关键依赖）
     * 这是UICoordinator最重要的接口，必须100%兼容
     */
    setContent(content) {
        if (!this.element) {
            this.handleError(new Error('Element not available'), 'setContent');
            return;
        }

        try {
            // 清空现有内容
            this.element.innerHTML = '';

            // 添加新内容
            if (content instanceof Node) {
                this.element.appendChild(content);
                
                // 内容设置完成后，检查是否应该显示
                if (this.shouldBeVisible()) {
                    this.show();
                }
            } else {
                console.warn('[MarkerComponent] Received content is not a valid Node, cannot append.');
            }
            
        } catch (error) {
            this.handleError(error, 'setContent');
            
            this.element.innerHTML = '<div style="color: red;">Error displaying content.</div>';
        }
    }
    
    /**
     * 检查是否有内容可显示
     */
    hasContent() {
        return this.element && this.element.children.length > 0;
    }
    
    /**
     * 检查组件是否应该显示（有内容且插件启用）
     */
    shouldBeVisible() {
        // 检查是否有内容
        if (!this.hasContent()) {
            return false;
        }
        
        // 检查插件是否启用（通过StateManager）
        const stateManager = window.stateManagerApiTemp;
        if (stateManager && typeof stateManager.getState === 'function') {
            return stateManager.getState() === true;
        }
        
        return false;
    }
    
    /**
     * CSS类名操作方法 - V1兼容接口
     */
    addClass(className) {
        if (this.element) {
            this.element.classList.add(className);
        }
    }
    
    removeClass(className) {
        if (this.element) {
            this.element.classList.remove(className);
        }
    }
    
    /**
     * BaseComponent生命周期: 销毁前清理
     */
    beforeDestroy() {
        // 清理状态引用
        this.state = {};
        this.eventManager = null;
        this.context = null;
        
        // 其他清理由BaseComponent的cleanup机制自动处理
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.MarkerComponent = MarkerComponent;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = MarkerComponent;
}
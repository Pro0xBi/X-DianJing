/**
 * TabPanelComponent - 标签内容面板组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class TabPanelComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[TabPanelComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        
        this.tabId = config.tabId;
        this.content = config.content;
        this.isVisible = false;
    }
    
    getDefaultClassName() {
        return 'tab-panel';
    }
    
    createElements() {
        super.createElements();
        
        // ⚠️ 关键：设置data-component-id启用高级CSS样式系统
        this.element.dataset.componentId = `${this.constructor.name.toLowerCase()}-1`;
        // 启用高级效果: 显示隐藏动画、内容过渡效果等
        
        // 设置内容
        if (typeof this.content === 'string') {
            this.element.textContent = this.content;
        } else if (this.content instanceof HTMLElement) {
            this.element.appendChild(this.content);
        }
        
        // 初始状态为隐藏
        this.element.style.display = 'none';
    }
    
    show() {
        // Tab panel show() called
        if (this.isVisible) return;
        this.isVisible = true;
        this.element.style.display = 'block';
        this.element.classList.add('visible');
        // Tab panel is now visible
        
        // 发送显示事件
        this.emitEvent('shown', { tabId: this.tabId });
    }
    
    hide() {
        if (!this.isVisible) return;
        this.isVisible = false;
        this.element.style.display = 'none';
        this.element.classList.remove('visible');
        
        // 发送隐藏事件
        this.emitEvent('hidden', { tabId: this.tabId });
    }
    
    /**
     * 更新面板内容
     * @param {string|HTMLElement} content 新内容
     */
    setContent(content) {
        if (!this.element) return;
        
        // 清空现有内容
        this.element.innerHTML = '';
        
        // 设置新内容
        if (typeof content === 'string') {
            this.element.textContent = content;
        } else if (content instanceof HTMLElement) {
            this.element.appendChild(content);
        }
        
        this.content = content;
        this.emitEvent('contentChanged', { tabId: this.tabId, content });
    }
    
    /**
     * 获取面板状态
     */
    getState() {
        return {
            ...super.getState(),
            tabId: this.tabId,
            isVisible: this.isVisible,
            hasContent: !!this.content
        };
    }
    
    /**
     * V2生命周期：销毁前清理
     */
    beforeDestroy() {
        // 清理组件特有的资源
        this.tabId = null;
        this.content = null;
        this.isVisible = false;
    }
}
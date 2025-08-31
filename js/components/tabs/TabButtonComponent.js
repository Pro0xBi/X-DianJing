/**
 * TabButtonComponent - 单个标签按钮组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class TabButtonComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[TabButtonComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        
        this.tabId = config.tabId;
        this.title = config.title || '';
        this.icon = config.icon || null;
        this.isActive = false;
        this.styleMode = config.styleMode || 'tab'; // New: support styleMode
    }
    
    getDefaultClassName() {
        return 'tab-button';
    }
    
    createElements() {
        super.createElements();
        
        // ⚠️ 关键：设置data-component-id启用高级CSS样式系统
        this.element.dataset.componentId = `${this.constructor.name.toLowerCase()}-1`;
        // 匹配CSS选择器: [data-component-id^="tabbuttoncomponent-"]
        // 启用高级效果: 悬停动画、激活变换、主题适配等
        
        // 根据styleMode添加额外的CSS类
        if (this.styleMode === 'category-button') {
            this.element.classList.add('category-button');
        }
        
        const content = document.createElement('div');
        content.className = 'tab-button-content'; // 子元素保持直接类名兼容
        
        if (this.icon) {
            const iconElement = document.createElement('span');
            iconElement.className = 'tab-button-icon';
            iconElement.innerHTML = this.icon;
            if (this.title) iconElement.style.marginRight = '4px';
            content.appendChild(iconElement);
        }
        
        const titleElement = document.createElement('span');
        titleElement.className = 'tab-button-title';
        titleElement.textContent = this.title;
        content.appendChild(titleElement);
        
        this.element.appendChild(content);
        
        // 添加底部指示器
        const indicator = document.createElement('div');
        indicator.className = 'tab-button-indicator';
        this.element.appendChild(indicator);
    }
    
    activate() {
        if (this.isActive) return;
        this.isActive = true;
        this.element.classList.add('active');
    }
    
    deactivate() {
        if (!this.isActive) return;
        this.isActive = false;
        this.element.classList.remove('active');
    }
    
    /**
     * 获取按钮状态
     */
    getState() {
        return {
            ...super.getState(),
            tabId: this.tabId,
            title: this.title,
            icon: this.icon,
            isActive: this.isActive
        };
    }
    
    /**
     * V2生命周期：销毁前清理
     */
    beforeDestroy() {
        // 清理组件特有的资源
        this.tabId = null;
        this.title = null;
        this.icon = null;
        this.isActive = false;
    }
}
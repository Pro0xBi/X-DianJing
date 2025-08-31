/**
 * TabListComponent - 标签按钮容器组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class TabListComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[TabListComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        
        this.buttons = new Map();
    }
    
    getDefaultClassName() {
        return 'tab-list';
    }
    
    createElements() {
        super.createElements();
        
        // ⚠️ Critical: set data-component-id to enable advanced CSS style system
        this.element.dataset.componentId = `${this.constructor.name.toLowerCase()}-1`;
    }
    
    addButton(tabData) {
        try {
            const buttonInstance = this.context.createComponent('tabButton', {
                tabId: tabData.id,
                title: tabData.title,
                icon: tabData.icon,
                styleMode: tabData.styleMode || 'tab' // New: read styleMode from tabData
                // context auto-injected by ComponentContext.createComponent()
            });
            
            if (!buttonInstance || !buttonInstance.element) {
                throw new Error('Failed to create TabButton or its element');
            }
            
            // 初始化按钮组件
            if (typeof buttonInstance.initialize === 'function') {
                buttonInstance.initialize();
            }
            
            this.buttons.set(tabData.id, buttonInstance);
            this.element.appendChild(buttonInstance.element);
            
            this.emitEvent('buttonAdded', { tabId: tabData.id, button: buttonInstance });
            return buttonInstance;
            
        } catch (error) {
            console.error(`[TabListComponent] Error creating TabButton for tab ${tabData.id}:`, error);
            this.handleError(error, 'addButton');
            return null;
        }
    }
    
    /**
     * 移除按钮
     */
    removeButton(tabId) {
        const button = this.buttons.get(tabId);
        if (!button) {
            console.warn(`[TabListComponent] Button with tabId ${tabId} not found`);
            return;
        }
        
        try {
            // Remove from DOM
            if (button.element && button.element.parentNode) {
                button.element.remove();
            }
            
            // 销毁按钮组件
            if (typeof button.destroy === 'function') {
                button.destroy();
            }
            
            this.buttons.delete(tabId);
            this.emitEvent('buttonRemoved', { tabId });
            
        } catch (error) {
            console.error(`[TabListComponent] Error removing button ${tabId}:`, error);
            this.handleError(error, 'removeButton');
        }
    }
    
    /**
     * 设置激活按钮
     */
    setActiveButton(tabId) {
        try {
            // 先取消所有按钮的激活状态
            this.buttons.forEach((button, id) => {
                if (typeof button.deactivate === 'function') {
                    button.deactivate();
                }
            });
            
            // 激活指定按钮
            const targetButton = this.buttons.get(tabId);
            if (targetButton && typeof targetButton.activate === 'function') {
                targetButton.activate();
                this.emitEvent('activeButtonChanged', { tabId, button: targetButton });
            } else {
                console.warn(`[TabListComponent] Button with tabId ${tabId} not found or missing activate method`);
            }
            
        } catch (error) {
            console.error(`[TabListComponent] Error setting active button ${tabId}:`, error);
            this.handleError(error, 'setActiveButton');
        }
    }
    
    /**
     * 获取按钮实例
     */
    getButton(tabId) {
        return this.buttons.get(tabId) || null;
    }
    
    /**
     * 获取所有按钮
     */
    getAllButtons() {
        return new Map(this.buttons);
    }
    
    /**
     * 获取激活的按钮
     */
    getActiveButton() {
        for (const [tabId, button] of this.buttons) {
            if (button.isActive) {
                return { tabId, button };
            }
        }
        return null;
    }
    
    /**
     * 获取按钮列表状态
     */
    getState() {
        return {
            ...super.getState(),
            buttonCount: this.buttons.size,
            buttons: Array.from(this.buttons.keys())
        };
    }
    
    /**
     * V2生命周期：销毁前清理
     */
    beforeDestroy() {
        // 销毁所有按钮组件
        this.buttons.forEach((button, tabId) => {
            try {
                if (button && typeof button.destroy === 'function') {
                    button.destroy();
                }
            } catch (error) {
                console.warn(`[TabListComponent] Error destroying button ${tabId}:`, error);
            }
        });
        
        this.buttons.clear();
    }
}
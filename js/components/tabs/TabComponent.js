/**
 * TabComponent - 主标签控制器组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class TabComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[TabComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        this.eventManager = this.context.getEventManager();
        // Note: No longer need to directly get componentFactory, just use context.createComponent()
        
    }
    
    getDefaultClassName() {
        return 'tab-component-wrapper'; // BaseComponent base class name
    }
    
    createElements() {
        super.createElements();
        
        this.element.dataset.componentId = `${this.constructor.name.toLowerCase()}-1`;
        
        // 启用CSS效果说明：
        // - 启用高级容器样式、动画效果、主题适配
        
        this.contentContainer = document.createElement('div');
        this.contentContainer.className = 'tab-content-container';
    }
    
    initializeState() {
        this.tabs = new Map();
        this.activeTabId = null;
        this.options = {
            animated: true,
            theme: 'light',
            placement: 'top',
            ...this.config.options
        };
        this.styleMode = this.options.styleMode || 'tab'; // New: read styleMode from options
        this.tabPanels = new Map();
        
    }
    
    bindEvents() {
    }
    
    render() {
        super.render(); // 确保element正确添加到container
        
        try {
            this.tabList = this.context.createComponent('tabList', {
                // config参数，context由ComponentContext自动注入
            });
            
            if (!this.tabList || !this.tabList.element) {
                throw new Error('Failed to create tabList or its element.');
            }
            
            // 初始化tabList组件
            if (typeof this.tabList.initialize === 'function') {
                this.tabList.initialize();
            }
            
            // ⚠️ 关键布局修复：确保正确的DOM顺序
            // 1. 先添加TabList（Tab按钮栏）
            this.element.appendChild(this.tabList.element);
            // 2. 再添加内容容器（Tab面板区域） 
            this.element.appendChild(this.contentContainer);
        } catch (error) {
            console.error("[TabComponent] Error creating TabListComponent via context:", error);
            return;
        }
        
        this.setStyles({
            display: 'flex',
            flexDirection: 'column',
            width: '100%'
        });
    }
    
    afterInitialize() {
        requestAnimationFrame(() => {
            try {
                // 预留扩展点：未来可以添加布局检查逻辑
            } catch (e) {
                console.error('[TabComponent Init] Error getting initial dimensions:', e);
            }
        });
        
        
        if (this.config.tabs) {
            // Initializing tabs from config
            this.config.tabs.forEach(tab => this.addTab(tab));
        }

        if (this.config.options?.defaultActiveTab) {
            this.switchTab(this.config.options.defaultActiveTab);
        } else if (this.config.tabs?.length > 0 && this.tabs.size > 0) {
            const firstTabId = this.tabs.keys().next().value;
            this.switchTab(firstTabId);
        }
        
        // Tab initialization complete
    }
    
    addTab(tabData) {
        if (!tabData || !tabData.id) {
            console.warn('[TabComponent] Invalid tab data provided to addTab');
            return null;
        }

        if (this.tabs.has(tabData.id)) {
            console.warn(`[TabComponent] Tab with id ${tabData.id} already exists`);
            return this.tabs.get(tabData.id);
        }

        try {
            // 在tabs Map中记录
            this.tabs.set(tabData.id, tabData);
            
            // 在TabList中添加按钮
            // 为tabData添加styleMode信息
            const enhancedTabData = {
                ...tabData,
                styleMode: this.styleMode
            };
            const button = this.tabList ? this.tabList.addButton(enhancedTabData) : null;
            
            const panel = this.context.createComponent('tabPanel', {
                tabId: tabData.id,
                content: tabData.content
                // context由ComponentContext.createComponent()自动注入
            });
            
            if (!panel || !panel.element) {
                throw new Error('Failed to create TabPanel or its element');
            }
            
            // 初始化panel组件
            if (typeof panel.initialize === 'function') {
                panel.initialize();
            }
            
            this.tabPanels.set(tabData.id, panel);
            this.contentContainer.appendChild(panel.element);
            
            if (button && button.element && typeof button.element.addEventListener === 'function') {
                button.element.addEventListener('click', () => {
                    if (this.activeTabId !== tabData.id) {
                        this.switchTab(tabData.id);
                    }
                });
            } else {
                console.warn(`[TabComponent] Could not find button instance or its element for tab ${tabData.id} to add listener.`);
            }
            
            // 发送添加事件
            this.emitEvent('tabAdded', { tabId: tabData.id, tabData, button, panel });
            
            return { button, panel };
            
        } catch (error) {
            console.error(`[TabComponent] Error adding tab ${tabData.id}:`, error);
            this.handleError(error, 'addTab');
            
            // 清理可能创建的部分状态
            this.tabs.delete(tabData.id);
            if (this.tabPanels.has(tabData.id)) {
                this.tabPanels.delete(tabData.id);
            }
            
            return null;
        }
    }
    
    removeTab(tabId) {
        if (!this.tabs.has(tabId)) {
            console.warn(`[TabComponent] Tab with id ${tabId} does not exist`);
            return;
        }

        const wasActive = this.activeTabId === tabId;

        try {
            // 移除按钮和面板
            if (this.tabList) {
                this.tabList.removeButton(tabId);
            }
            
            const panel = this.tabPanels.get(tabId);
            if (panel) {
                if (panel.element && panel.element.parentNode) {
                    panel.element.remove();
                }
                // 销毁panel组件
                if (typeof panel.destroy === 'function') {
                    panel.destroy();
                }
                this.tabPanels.delete(tabId);
            }
            
            this.tabs.delete(tabId);

            // 如果移除的是当前激活的标签，切换到第一个可用标签
            if (wasActive && this.tabs.size > 0) {
                const firstTabId = this.tabs.keys().next().value;
                this.switchTab(firstTabId);
            } else if (this.tabs.size === 0) {
                this.activeTabId = null; // Reset active tab if none left
            }
            
            // 发送移除事件
            this.emitEvent('tabRemoved', { tabId, wasActive });
            
        } catch (error) {
            console.error(`[TabComponent] Error removing tab ${tabId}:`, error);
            this.handleError(error, 'removeTab');
        }
    }
    
    switchTab(tabId) { 
        if (!this.tabs.has(tabId) || tabId === this.activeTabId) {
            return false;
        }

        try {
            // Switch to V2 tab workflow
            
            // 直接执行切换逻辑，无beforeChange检查
            
            // 更新按钮状态
            if (this.tabList) {
                this.tabList.setActiveButton(tabId);
            } else {
                console.warn('[TabComponent] tabList is not available, cannot set active button.');
            }

            // 更新面板显示状态
            this.tabPanels.forEach((panel, id) => {
                const isActive = id === tabId;
                if (isActive) {
                    panel.show(); 
                } else { 
                    panel.hide(); 
                }
            });

            const previousTabId = this.activeTabId;
            this.activeTabId = tabId;
            
            this.emitEvent('tabSwitched', {
                tabId,
                previousTabId,
                tab: this.tabs.get(tabId),
                timestamp: Date.now()
            });
            
            // V2 event published successfully
            return true;
            
        } catch (error) {
            console.error(`[TabComponent] Error switching to tab ${tabId}:`, error);
            this.handleError(error, 'switchTab');
            return false;
        }
    }
    
    getActiveTab() {
        return this.activeTabId ? this.tabs.get(this.activeTabId) : null;
    }
    
    
    /**
     * 获取所有标签数据
     */
    getAllTabs() {
        return new Map(this.tabs);
    }
    
    /**
     * 获取标签数量
     */
    getTabCount() {
        return this.tabs.size;
    }
    
    /**
     * 获取组件状态
     */
    getState() {
        return {
            ...super.getState(),
            tabCount: this.tabs.size,
            activeTabId: this.activeTabId,
            tabs: Array.from(this.tabs.keys()),
            options: { ...this.options }
        };
    }
    
    beforeDestroy() {
        try {
            // Destroy child components
            if (this.tabList) {
                this.tabList.destroy();
                this.tabList = null;
            }
            
            this.tabPanels.forEach((panel, tabId) => {
                try {
                    if (panel && typeof panel.destroy === 'function') {
                        panel.destroy();
                    }
                } catch (error) {
                    console.warn(`[TabComponent] Error destroying panel ${tabId}:`, error);
                }
            });
            this.tabPanels.clear();

            // Clear internal state
            this.tabs.clear();
            this.activeTabId = null;
            this.options = null;
            
            // BaseComponent.destroy()会自动处理事件监听器清理
            // 不再需要手动清理this.eventListeners
            
        } catch (error) {
            console.error('[TabComponent] Error in beforeDestroy:', error);
        }
    }
}
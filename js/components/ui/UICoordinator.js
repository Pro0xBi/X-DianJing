/**
 * UICoordinator V2 - UI协调器
 * 
 * 职责：替代V1 updateMarker函数，负责UI更新和组件协调
 * 继承BaseComponent，获得统一的生命周期和错误处理
 */
class UICoordinator extends BaseComponent {
    constructor(config) {
        super(config);
        
        // 业务配置
        this.markerComponent = config.markerComponent || null;
        this.globalModal = config.globalModal || null;
        
        // UI component references
        this.activeTabInstance = null;
        this.currentTweetData = null;
        this.presetButton = null;
        this.customButton = null;
        
        // 验证必要依赖
        if (!this.markerComponent) {
            console.warn('[UICoordinator] No markerComponent provided - UI updates may be limited');
        }
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        // UICoordinator specific validation
        if (!config.context) {
            throw new Error('[UICoordinator] context is required for service access');
        }
        
        return true;
    }
    
    /**
     * UICoordinator不需要DOM元素
     */
    createElements() {
        // UI coordinator doesn't create UI elements but needs to establish connections with other components
        this.initializeUIConnections();
    }
    
    /**
     * 初始化UI连接
     */
    initializeUIConnections() {
        // Get global Modal (if not provided)
        if (!this.globalModal && this.context) {
            this.globalModal = this.context.getGlobalModal();
        }
        
    }
    
    /**
     * 绑定事件
     */
    bindEvents() {
        // 监听数据提取事件
        if (this.context) {
            this.context.subscribeEvent('component:tweetDataExtracted', this.handleTweetDataExtracted.bind(this));
            this.context.subscribeEvent('component:ui:updateRequested', this.handleUIUpdateRequested.bind(this));
            this.context.eventManager.subscribe('component:tabSwitched', this.handleModeChanged.bind(this));
        }
        
    }
    
    /**
     * 处理推文数据提取事件
     */
    async handleTweetDataExtracted(eventData) {
        try {
            this.currentTweetData = eventData.tweetData;
            
            // Handle UI update requests if any
            if (eventData.updateUI !== false) {
                await this.updateMarkerUI(eventData.tweetData, eventData.tweetElement);
            }
            
        } catch (error) {
            this.handleError(error, 'handleTweetDataExtracted');
        }
    }
    
    /**
     * 处理UI更新请求事件
     */
    async handleUIUpdateRequested(eventData) {
        try {
            // Handling UI update request
            await this.updateMarkerUI(eventData.tweetData, eventData.tweetElement);
        } catch (error) {
            this.handleError(error, 'handleUIUpdateRequested');
        }
    }
    
    /**
     * 处理tab模式切换事件
     */
    handleModeChanged(eventData) {
        try {
            // Handle V2 mode change event
            
            if (!this.presetButton || !this.customButton) {
                // Buttons will be available after component initialization
                return;
            }
            
            // Switch button display based on tabId
            if (eventData.tabId === 'preset') {
                // 显示预设按钮，隐藏自定义按钮
                if (this.presetButton.element) {
                    this.presetButton.element.style.display = '';
                }
                if (this.customButton.element) {
                    this.customButton.element.style.display = 'none';
                }
                // Switched to preset mode
            } else if (eventData.tabId === 'custom') {
                // 隐藏预设按钮，显示自定义按钮
                if (this.presetButton.element) {
                    this.presetButton.element.style.display = 'none';
                }
                if (this.customButton.element) {
                    this.customButton.element.style.display = '';
                }
                // Switched to custom mode
            }
            
        } catch (error) {
            this.handleError(error, 'handleModeChanged');
        }
    }
    
    /**
     * 更新Marker UI - 替代原updateMarker函数
     */
    async updateMarkerUI(tweetData, tweetElement) {
        try {
            if (!tweetData || !tweetElement) {
                // Missing tweet data or element
                return;
            }
            
            // Updating marker UI
            
            // 防止重复更新同一个推文
            if (this.currentTweetData && this.currentTweetData.tweetId === tweetData.tweetId) {
                // Same tweet data, skipping update
                return;
            }
            
            // 1. If it's a new tweet, need to reinitialize Tab (clean up old button instances)
            if (this.currentTweetData && this.currentTweetData.tweetId !== tweetData.tweetId) {
                // New tweet detected, reinitializing tab
                this.cleanupActiveTab();
                this.activeTabInstance = null;
            }
            
            // 2. 初始化或获取实验标签页
            if (!this.activeTabInstance) {
                this.activeTabInstance = await this.initializeExperimentalTab();
            }
            
            if (!this.activeTabInstance) {
                console.error('[UICoordinator] Failed to initialize experimental tab');
                return;
            }
            
            // 3. No longer update Marker position - fixed at top right
            // await this.updateMarkerPosition(tweetElement);
            
            // 4. 更新组件数据
            await this.updateComponentData(tweetData);
            
            // 5. Show Marker
            this.showMarker();
            
        } catch (error) {
            this.handleError(error, 'updateMarkerUI');
        }
    }
    
    /**
     * 初始化实验标签页 - 替代原initializeExperimentalTab函数
     */
    async initializeExperimentalTab() {
        try {
            if (!this.context) {
                throw new Error('Context not available for tab initialization');
            }
            
            // 获取依赖
            const dependencies = this.getTabDependencies();
            
            // 先创建内容容器
            const { presetContent, customContent } = this.createContentContainers();
            
            // 创建角色选择器和自定义编辑器
            const roleSelector = this.createRoleSelector(dependencies, presetContent);
            const customPromptEditor = this.createCustomPromptEditor(dependencies, customContent);
            // 隐藏自定义编辑器（恢复方法：删除这4行即可重新显示自定义功能）
            if (customPromptEditor && customPromptEditor.element) {
                customPromptEditor.element.style.display = 'none';
            }
            
            // 创建结果容器
            const resultContainer = this.createResultContainer();
            
            // Create button container (pass in resultContainer)
            const buttonContainer = this.createButtonContainer(dependencies, roleSelector, customPromptEditor, resultContainer);
            
            // 使用配置驱动模式创建标签页组件
            const tabInstance = this.createTabComponent(dependencies, presetContent, customContent);
            
            // 创建推文信息显示容器
            const tweetInfoContainer = this.createTweetInfoContainer();
            
            // Add all content to Marker
            if (this.markerComponent && this.markerComponent.element) {
                // 清空现有内容
                this.markerComponent.element.innerHTML = '';
                
                // Set flex properties for tab area - adaptive height but takes main space
                tabInstance.element.style.cssText += `
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                    overflow-y: auto;
                `;
                
                // 隐藏tab头部（恢复方法：删除这5行即可显示tab切换按钮）
                const tabList = tabInstance.element.querySelector('.tab-list');
                if (tabList) {
                    tabList.style.display = 'none';
                }
                
                // Set flex properties for button container - adaptive height
                buttonContainer.style.cssText += `
                    flex: 0 0 auto;
                    margin-top: 8px;
                `;
                
                // Set flex properties for result container - adaptive height
                resultContainer.style.cssText += `
                    flex: 0 0 auto;
                    margin-top: 8px;
                    overflow-y: auto;
                `;
                
                // 按顺序添加：推文信息 -> 标签页 -> 按钮 -> 结果容器
                this.markerComponent.element.appendChild(tweetInfoContainer);
                this.markerComponent.element.appendChild(tabInstance.element);
                this.markerComponent.element.appendChild(buttonContainer);
                this.markerComponent.element.appendChild(resultContainer);
            }
            
            return tabInstance;
            
        } catch (error) {
            console.error('[UICoordinator] Failed to initialize experimental tab:', error);
            return null;
        }
    }
    
    /**
     * 获取标签页依赖 - 替代原getTabDependencies函数
     */
    getTabDependencies() {
        const dependencies = {
            analyzeButtonConstants: this.context.getConstants('analyzeButton'),
            eventManager: this.context.getEventManager(),
            aiService: this.context.getAIService(),
            componentFactory: this.context.getComponentFactory(),
            globalModalInstance: this.globalModal,
            componentContext: this.context
        };
        
        // 验证必要依赖
        for (const [name, dep] of Object.entries(dependencies)) {
            if (!dep && name !== 'componentContext') {
                throw new Error(`Missing dependency for experimental tab: ${name}`);
            }
        }
        
        return dependencies;
    }
    
    /**
     * 创建标签页组件 - 使用配置驱动模式
     */
    createTabComponent(dependencies, presetContent, customContent) {
        const tabConfig = {
            eventManager: dependencies.eventManager,
            componentFactory: dependencies.componentFactory,
            context: dependencies.componentContext,
            tabs: [
                {
                    id: 'preset', 
                    title: '角色选择', 
                    icon: '',
                    content: presetContent
                }
                // 恢复方法：添加custom tab配置即可重新启用自定义功能
                // {
                //     id: 'custom', 
                //     title: '自定义', 
                //     icon: '',
                //     content: customContent
                // }
            ],
            options: {
                animated: false,
                placement: 'top',
                defaultActiveTab: 'preset'
            }
        };
        
        const tabInstance = dependencies.componentFactory.createComponent('tab', tabConfig);
        
        if (!tabInstance || !tabInstance.element) {
            throw new Error('TabComponent creation failed');
        }
        
        return tabInstance;
    }
    
    /**
     * 创建内容容器
     */
    createContentContainers() {
        const presetContent = document.createElement('div');
        presetContent.className = 'experimental-preset-content';
        
        const customContent = document.createElement('div');
        customContent.className = 'experimental-custom-content';
        
        return { presetContent, customContent };
    }
    
    /**
     * 创建角色选择器
     */
    createRoleSelector(dependencies, container) {
        const roleSelectorConfig = {
            eventManager: dependencies.eventManager,
            aiService: dependencies.aiService,
            context: dependencies.componentContext,
            componentFactory: dependencies.componentFactory,
            container: container  // Add container config
        };
        
        const roleSelector = dependencies.componentFactory.createComponent('roleSelector', roleSelectorConfig);
        
        if (roleSelector && roleSelector.element) {
            container.appendChild(roleSelector.element);
        } else {
            console.error('[UICoordinator] Failed to create RoleSelector or missing element');
        }
        
        return roleSelector;
    }
    
    /**
     * 创建自定义提示编辑器
     */
    createCustomPromptEditor(dependencies, container) {
        const editorConfig = {
            aiService: dependencies.aiService,
            eventManager: dependencies.eventManager,
            context: dependencies.componentContext,
            customPromptConstants: this.context.getConstants('customPrompt'),
            container: container  // Add container config
        };
        
        const customEditor = dependencies.componentFactory.createComponent('customPromptEditor', editorConfig);
        
        // BaseComponent.render() now automatically handles DOM addition
        
        return customEditor;
    }
    
    /**
     * 创建推文信息显示容器
     */
    createTweetInfoContainer() {
        const container = document.createElement('div');
        container.className = 'tweet-info-container';
        container.style.cssText = `
            padding: 12px;
            border-bottom: 1px solid rgba(var(--border-color-rgb), 0.2);
            margin-bottom: 8px;
            max-height: 30%;
            overflow: hidden;
            min-height: 0;
            flex: 0 0 auto;
            display: flex;
            flex-direction: column;
        `;
        
        // 创建显示名称
        const displayName = document.createElement('div');
        displayName.className = 'tweet-display-name';
        displayName.style.cssText = `
            font-weight: bold;
            color: var(--text-color);
            margin-bottom: 4px;
        `;
        displayName.textContent = '加载中...';
        
        // 创建用户名
        const username = document.createElement('div');
        username.className = 'tweet-username';
        username.style.cssText = `
            color: var(--text-secondary);
            font-size: 0.9em;
            margin-bottom: 8px;
        `;
        username.textContent = '加载中...';
        
        // 创建推文内容预览
        const tweetText = document.createElement('div');
        tweetText.className = 'tweet-text-preview';
        tweetText.style.cssText = `
            color: var(--text-color);
            font-size: 0.9em;
            line-height: 1.4;
            flex: 1;
            overflow-y: auto;
            word-wrap: break-word;
            white-space: pre-wrap;
        `;
        tweetText.textContent = '加载中...';
        
        container.appendChild(displayName);
        container.appendChild(username);
        container.appendChild(tweetText);
        
        return container;
    }
    
    /**
     * 创建结果容器
     */
    createResultContainer() {
        const container = document.createElement('div');
        container.className = 'analyze-result-container';
        container.style.cssText = `
            display: none;
        `;
        return container;
    }
    
    /**
     * 创建按钮容器
     */
    createButtonContainer(dependencies, roleSelector, customPromptEditor, resultContainer) {
        const buttonContainer = document.createElement('div');
        buttonContainer.className = 'analyze-buttons-container';
        
        // 创建预设模式按钮
        const presetButtonConfig = {
            mode: 'preset',
            getRoleSelector: () => roleSelector,
            resultContainer: resultContainer,
            eventManager: dependencies.eventManager,
            analyzeButtonConstants: dependencies.analyzeButtonConstants,
            globalModal: dependencies.globalModalInstance,
            context: dependencies.componentContext
        };
        
        this.presetButton = dependencies.componentFactory.createComponent('analyzeButton', presetButtonConfig);
        
        // 创建自定义模式按钮
        const customButtonConfig = {
            mode: 'custom',
            getCustomPromptEditor: () => customPromptEditor,
            resultContainer: resultContainer,
            eventManager: dependencies.eventManager,
            analyzeButtonConstants: dependencies.analyzeButtonConstants,
            globalModal: dependencies.globalModalInstance,
            context: dependencies.componentContext
        };
        
        this.customButton = dependencies.componentFactory.createComponent('analyzeButton', customButtonConfig);
        
        // 添加按钮到容器
        if (this.presetButton && this.presetButton.element) {
            buttonContainer.appendChild(this.presetButton.element);
        }
        
        if (this.customButton && this.customButton.element) {
            buttonContainer.appendChild(this.customButton.element);
            this.customButton.element.style.display = 'none'; // 初始隐藏自定义按钮
        }
        
        return buttonContainer;
    }
    
    /**
     * 更新Marker位置
     */
    async updateMarkerPosition(tweetElement) {
        if (!this.markerComponent || !tweetElement) {
            return;
        }
        
        try {
            // 获取推文位置
            const rect = tweetElement.getBoundingClientRect();
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            
            // Update Marker position - place on the right side inside the tweet
            const markerElement = this.markerComponent.element;
            if (markerElement) {
                markerElement.style.position = 'absolute';
                markerElement.style.left = `${rect.left + rect.width - 200}px`;  // 200px position from right side of tweet
                markerElement.style.top = `${rect.top + scrollTop + 10}px`;      // 10px below the top of tweet
                markerElement.style.zIndex = '10000';
            }
            
        } catch (error) {
            console.error('[UICoordinator] Error updating marker position:', error);
        }
    }
    
    /**
     * 更新组件数据
     */
    async updateComponentData(tweetData) {
        try {
            // 更新推文信息显示
            this.updateTweetInfoDisplay(tweetData);
            
            this.emitEvent('dataUpdate', {
                tweetData,
                timestamp: Date.now()
            });
            
        } catch (error) {
            console.error('[UICoordinator] Error updating component data:', error);
        }
    }
    
    /**
     * 更新推文信息显示
     */
    updateTweetInfoDisplay(tweetData) {
        if (!this.markerComponent || !this.markerComponent.element) {
            return;
        }
        
        try {
            const displayNameEl = this.markerComponent.element.querySelector('.tweet-display-name');
            const usernameEl = this.markerComponent.element.querySelector('.tweet-username');
            const tweetTextEl = this.markerComponent.element.querySelector('.tweet-text-preview');
            
            if (displayNameEl && tweetData && tweetData.author && tweetData.author.name) {
                displayNameEl.textContent = tweetData.author.name;
            }
            
            if (usernameEl && tweetData && tweetData.author && tweetData.author.username) {
                usernameEl.textContent = `@${tweetData.author.username}`;
            }
            
            if (tweetTextEl && tweetData && tweetData.text) {
                // 只清理换行符，不限制长度
                const cleanText = tweetData.text.replace(/\n/g, ' ').trim();
                tweetTextEl.textContent = cleanText;
            }
            
        } catch (error) {
            console.error('[UICoordinator] Error updating tweet info display:', error);
        }
    }
    
    /**
     * 显示Marker
     */
    showMarker() {
        if (this.markerComponent && typeof this.markerComponent.show === 'function') {
            this.markerComponent.show();
            
        }
    }
    
    /**
     * 隐藏Marker
     */
    hideMarker() {
        if (this.markerComponent && typeof this.markerComponent.hide === 'function') {
            this.markerComponent.hide();
        }
    }
    
    /**
     * 获取协调器状态
     */
    getCoordinatorState() {
        return {
            hasMarkerComponent: !!this.markerComponent,
            hasGlobalModal: !!this.globalModal,
            hasActiveTab: !!this.activeTabInstance,
            currentTweetData: !!this.currentTweetData
        };
    }
    
    /**
     * 清理当前的Tab实例和相关组件
     */
    cleanupActiveTab() {
        if (this.activeTabInstance && typeof this.activeTabInstance.destroy === 'function') {
            // Cleaning up active tab instance
            this.activeTabInstance.destroy();
        }
        
        // Clean up content in Marker to avoid old button residue
        if (this.markerComponent && this.markerComponent.element) {
            this.markerComponent.element.innerHTML = '';
        }
        
        if (this.activeTabInstance) {
            try {
                if (typeof this.activeTabInstance.on === 'function') {
                    console.error('❌ CRITICAL: V1方法on()仍然存在！');
                } else {
                }
            } catch (error) {
            }
        }
    }
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // 清理标签页实例
        this.cleanupActiveTab();
        this.activeTabInstance = null;
        
        // 清理引用
        this.markerComponent = null;
        this.globalModal = null;
        this.currentTweetData = null;
        this.presetButton = null;
        this.customButton = null;
        
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.UICoordinator = UICoordinator;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = UICoordinator;
}
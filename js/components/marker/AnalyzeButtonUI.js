/**
 * AnalyzeButtonUI - 分析按钮UI组件
 * 
 * 职责：专注于UI渲染、用户交互和视觉状态管理
 * 继承BaseComponent，获得统一的生命周期和错误处理
 */
class AnalyzeButtonUI extends BaseComponent {
    constructor(config) {
        super(config);
        
        // UI相关配置
        this.constants = config.analyzeButtonConstants || this.context?.getConstants('analyzeButton');
        this.mode = config.mode || this.constants?.MODES.PRESET || 'preset';
        this.showInModal = config.showInModal || false;
        
        // 用于事件标识的父组件ID
        this.parentId = config.parentId;
        
        // UI状态
        this.currentButtonState = this.constants?.STATES.WAITING_DATA || 'waiting-data';
        this.isDisabled = false;
        this.tweetId = null;
        
        // UI元素引用
        this.textSpan = null;
        this.spinnerSpan = null;
        
        // 验证依赖
        if (!this.constants) {
            throw new Error('[AnalyzeButtonUI] analyzeButtonConstants is required');
        }
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        // UI特定验证
        if (config.mode && !['preset', 'custom'].includes(config.mode)) {
            throw new Error('[AnalyzeButtonUI] Invalid mode. Must be "preset" or "custom"');
        }
        
        return true;
    }
    
    /**
     * 创建DOM元素
     */
    createElements() {
        // 创建包装容器
        this.element = document.createElement('div');
        this.element.className = 'analyze-button-wrapper';
        
        // 创建主按钮元素
        this.buttonElement = document.createElement('button');
        this.buttonElement.type = 'button';
        this.buttonElement.className = this.constants.CLASSES.BASE;
        
        // 添加模式相关的CSS类
        this.buttonElement.classList.add(
            this.mode === this.constants.MODES.PRESET 
                ? this.constants.CLASSES.PRESET_MODE 
                : this.constants.CLASSES.CUSTOM_MODE
        );
        
        // 创建内部结构 - 关键：保持与原版本相同的HTML结构
        this.buttonElement.innerHTML = `
            <span class="button-text"></span>
            <span class="spinner"></span>
        `;
        
        // 获取内部元素引用
        this.textSpan = this.buttonElement.querySelector('.button-text');
        this.spinnerSpan = this.buttonElement.querySelector('.spinner');
        
        // 创建配置链接
        this.configLink = document.createElement('a');
        this.configLink.href = '#';
        this.configLink.className = 'api-config-link';
        this.configLink.textContent = '配置API';
        this.configLink.style.display = 'none'; // 初始隐藏
        this.configLink.style.color = '#1d9bf0';
        this.configLink.style.fontSize = '12px';
        this.configLink.style.textDecoration = 'none';
        this.configLink.style.marginTop = '4px';
        this.configLink.style.textAlign = 'center';
        this.configLink.style.cursor = 'pointer';
        
        // 组装DOM结构
        this.element.appendChild(this.buttonElement);
        this.element.appendChild(this.configLink);
        
        // 设置初始状态
        this.updateButtonAppearance();
    }
    
    /**
     * 绑定事件
     */
    bindEvents() {
        // 绑定按钮点击事件
        this.addEventListener(this.buttonElement, 'click', this.handleClick.bind(this));
        
        // 绑定配置链接点击事件
        this.addEventListener(this.configLink, 'click', this.handleConfigLinkClick.bind(this));
        
        // 监听来自AnalyzeManager的状态更新 - BaseComponent的emitEvent会自动添加component:前缀
        if (this.context) {
            this.context.subscribeEvent('component:analyze:stateChanged', this.handleStateChange.bind(this));
            this.context.subscribeEvent('component:analyze:modeChanged', this.handleModeChange.bind(this));
            this.context.subscribeEvent('component:analyze:tweetDataUpdated', this.handleTweetDataUpdate.bind(this));
        }
        
        // 新增: 初始化时同步全局分析状态
        this.syncGlobalAnalysisState();
    }
    
    /**
     * 处理点击事件
     */
    handleClick(event) {
        try {
            event.preventDefault();
            
            // 检查是否可以点击
            if (this.isDisabled || !this.canAnalyze()) {
                console.warn('[AnalyzeButtonUI] Button click ignored - not ready for analysis');
                return;
            }
            
            // 发送分析请求事件
            this.emitEvent('analyze:requested', {
                mode: this.mode,
                tweetId: this.tweetId,
                timestamp: Date.now(),
                componentId: this.parentId  // 添加父组件ID用于Manager过滤
            });
            
            // 立即更新UI状态到分析中
            this.updateButtonState(this.constants.STATES.ANALYZING);
            
        } catch (error) {
            this.handleError(error, 'handleClick');
        }
    }
    
    /**
     * 处理配置链接点击事件
     */
    handleConfigLinkClick(event) {
        event.preventDefault();
        
        try {
            // 通过消息传递让background脚本打开API配置页面
            chrome.runtime.sendMessage({ action: "openOptionsPage" });
        } catch (error) {
            console.error('[AnalyzeButtonUI] Failed to open options page:', error);
        }
    }
    
    /**
     * 检查是否可以进行分析
     */
    canAnalyze() {
        const readyStates = [
            this.constants.STATES.IDLE, 
            this.constants.STATES.ERROR, 
            this.constants.STATES.SUCCESS
        ];
        
        return readyStates.includes(this.currentButtonState) && 
               this.tweetId && 
               !this.isDisabled;
    }
    
    /**
     * 处理来自Manager的状态变化
     */
    handleStateChange(eventData) {
        // 过滤事件：只处理本推文的事件，或者全局状态事件
        if (eventData.tweetId && eventData.tweetId !== this.tweetId && !eventData.globalState) {
            return; // 不是当前按钮对应的推文，且不是全局状态事件
        }
        
        this.updateButtonState(eventData.newState, eventData.data);
    }
    
    /**
     * 处理模式变化
     */
    handleModeChange(eventData) {
        if (eventData.tweetId && eventData.tweetId !== this.tweetId) {
            return;
        }
        
        this.setMode(eventData.newMode);
    }
    
    /**
     * 处理推文数据更新
     */
    handleTweetDataUpdate(eventData) {
        this.tweetId = eventData.tweetId;
        
        // 根据数据状态更新按钮
        if (eventData.tweetId) {
            // 有数据时，检查API配置状态
            this.checkAndUpdateReadyState();
            
            // 关键修复: 获得tweetId后立即同步全局分析状态
            this.syncGlobalAnalysisState();
        } else {
            // 无数据时设置为等待状态
            this.updateButtonState(this.constants.STATES.WAITING_DATA);
        }
    }
    
    /**
     * 检查并更新就绪状态
     */
    checkAndUpdateReadyState() {
        // 通过Context获取AIService检查API配置
        if (this.context) {
            const aiService = this.context.getAIService();
            if (aiService && typeof aiService.hasActiveConfig === 'function') {
                const hasConfig = aiService.hasActiveConfig();
                
                if (hasConfig && this.tweetId) {
                    this.updateButtonState(this.constants.STATES.IDLE);
                } else if (!hasConfig) {
                    this.updateButtonState(this.constants.STATES.NO_CONFIG);
                } else {
                    this.updateButtonState(this.constants.STATES.WAITING_DATA);
                }
                return;
            }
        }
        
        // 降级处理：如果无法检查配置，假设有配置
        if (this.tweetId) {
            this.updateButtonState(this.constants.STATES.IDLE);
        }
    }
    
    /**
     * 更新按钮状态
     */
    updateButtonState(newState, data = {}) {
        if (this.currentButtonState === newState) {
            return; // 状态相同，不发送事件
        }
        
        const oldState = this.currentButtonState;
        this.currentButtonState = newState;
        
        // 更新UI外观
        this.updateButtonAppearance();
        
        // 更新禁用状态
        this.updateDisabledState();
        
        // 触发状态变化事件
        this.emitEvent('ui:stateChanged', {
            oldState,
            newState,
            data,
            tweetId: this.tweetId
        });
        
        // UI state updated
    }
    
    /**
     * 更新按钮外观
     */
    updateButtonAppearance() {
        if (!this.element || !this.textSpan) {
            return;
        }
        
        // 更新按钮文字
        this.updateButtonText();
        
        // 更新CSS类
        this.updateButtonClasses();
        
        // 更新加载动画
        this.updateLoadingAnimation();
    }
    
    /**
     * 更新按钮文字
     */
    updateButtonText() {
        const textMap = {
            [this.constants.STATES.IDLE]: this.constants.TEXT.PRESET,
            [this.constants.STATES.WAITING_DATA]: this.constants.TEXT.WAITING_DATA,
            [this.constants.STATES.ANALYZING]: this.constants.TEXT.ANALYZING || '分析中...',
            [this.constants.STATES.ERROR]: this.constants.TEXT.ERROR,
            [this.constants.STATES.SUCCESS]: this.mode === this.constants.MODES.PRESET 
                ? this.constants.TEXT.SUCCESS_PRESET 
                : this.constants.TEXT.SUCCESS_CUSTOM,
            [this.constants.STATES.NO_CONFIG]: this.constants.TEXT.NO_CONFIG,
            [this.constants.STATES.DISABLED]: this.constants.TEXT.DISABLED
        };
        
        let text = textMap[this.currentButtonState];
        
        // 根据模式调整文字
        if (this.currentButtonState === this.constants.STATES.IDLE || 
            this.currentButtonState === this.constants.STATES.SUCCESS) {
            text = this.mode === this.constants.MODES.PRESET 
                ? this.constants.TEXT.PRESET 
                : this.constants.TEXT.CUSTOM;
        }
        
        if (this.textSpan) {
            this.textSpan.textContent = text || this.constants.TEXT.PRESET;
        }
    }
    
    /**
     * 更新按钮CSS类
     */
    updateButtonClasses() {
        // 重置基础类
        this.buttonElement.className = this.constants.CLASSES.BASE;
        
        // 添加模式类
        this.buttonElement.classList.add(
            this.mode === this.constants.MODES.PRESET 
                ? this.constants.CLASSES.PRESET_MODE 
                : this.constants.CLASSES.CUSTOM_MODE
        );
        
        // 添加状态类
        const stateClass = this.getStateClass(this.currentButtonState);
        if (stateClass) {
            this.buttonElement.classList.add(stateClass);
        }
    }
    
    /**
     * 获取状态对应的CSS类
     */
    getStateClass(state) {
        const stateClassMap = {
            [this.constants.STATES.ANALYZING]: this.constants.CLASSES.LOADING,
            [this.constants.STATES.ERROR]: this.constants.CLASSES.ERROR,
            [this.constants.STATES.SUCCESS]: this.constants.CLASSES.SUCCESS,
            [this.constants.STATES.DISABLED]: this.constants.CLASSES.DISABLED,
            [this.constants.STATES.NO_CONFIG]: this.constants.CLASSES.NO_CONFIG,
            [this.constants.STATES.WAITING_DATA]: this.constants.CLASSES.WAITING_DATA
        };
        
        return stateClassMap[state];
    }
    
    /**
     * 更新加载动画
     */
    updateLoadingAnimation() {
        if (!this.spinnerSpan) {
            return;
        }
        
        // 只在分析状态显示加载动画
        const isLoading = this.currentButtonState === this.constants.STATES.ANALYZING;
        this.spinnerSpan.style.display = isLoading ? '' : 'none';
    }
    
    /**
     * 更新禁用状态
     */
    updateDisabledState() {
        const disabledStates = [
            this.constants.STATES.WAITING_DATA,
            this.constants.STATES.ANALYZING,
            this.constants.STATES.DISABLED,
            this.constants.STATES.NO_CONFIG
        ];
        
        this.isDisabled = disabledStates.includes(this.currentButtonState);
        this.buttonElement.disabled = this.isDisabled;
        
        // 控制配置链接的显示
        if (this.configLink) {
            const showConfigLink = this.currentButtonState === this.constants.STATES.NO_CONFIG;
            this.configLink.style.display = showConfigLink ? 'block' : 'none';
        }
    }
    
    /**
     * 设置模式
     */
    setMode(newMode) {
        if (this.mode === newMode) {
            return;
        }
        
        const oldMode = this.mode;
        this.mode = newMode;
        
        // 更新UI
        this.updateButtonAppearance();
        
        // 发送模式变化事件
        this.emitEvent('ui:modeChanged', {
            oldMode,
            newMode,
            tweetId: this.tweetId
        });
        
        // UI mode updated
    }
    
    /**
     * 强制更新推文ID（用于外部调用）
     */
    updateTweetId(tweetId) {
        if (this.tweetId === tweetId) {
            return;
        }
        
        this.tweetId = tweetId;
        this.buttonElement.dataset.tweetId = tweetId || '';
        
        // 重新检查状态
        this.checkAndUpdateReadyState();
    }
    
    /**
     * 显示
     */
    show() {
        super.show();
        this.emitEvent('ui:visibility', { visible: true, tweetId: this.tweetId });
    }
    
    /**
     * 隐藏
     */
    hide() {
        super.hide();
        this.emitEvent('ui:visibility', { visible: false, tweetId: this.tweetId });
    }
    
    /**
     * 获取当前UI状态
     */
    getUIState() {
        return {
            buttonState: this.currentButtonState,
            mode: this.mode,
            isDisabled: this.isDisabled,
            tweetId: this.tweetId,
            canAnalyze: this.canAnalyze()
        };
    }
    
    /**
     * 获取默认CSS类名
     */
    getDefaultClassName() {
        return this.constants?.CLASSES.BASE || 'analyze-button';
    }
    
    /**
     * 同步全局分析状态
     * 解决新按钮实例创建时错过全局状态事件的问题
     */
    syncGlobalAnalysisState() {
        try {
            // 检查context可用性
            if (!this.context) {
                return;
            }
            
            // 获取AIService实例
            const aiService = this.context.getAIService();
            if (!aiService || typeof aiService.isAnalysisLocked !== 'function') {
                return;
            }
            
            // 查询全局分析状态
            if (aiService.isAnalysisLocked()) {
                // 如果全局正在分析，立即设置按钮为分析中状态
                this.updateButtonState(this.constants.STATES.ANALYZING, {
                    globalSync: true,  // 标记为全局同步
                    source: 'initial'  // 标记为初始化同步
                });
                
                // Synced to global analysis state
            }
            
        } catch (error) {
            // 状态同步失败不影响按钮基本功能，只记录警告
            console.warn('[AnalyzeButtonUI] Failed to sync global analysis state:', error);
        }
    }
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // 取消事件订阅
        if (this.context) {
            // Note: 具体取消订阅的实现依赖于Context的API
        }
        
        // 清理引用
        this.textSpan = null;
        this.spinnerSpan = null;
        this.constants = null;
        
        // UI component destroyed
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.AnalyzeButtonUI = AnalyzeButtonUI;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AnalyzeButtonUI;
}
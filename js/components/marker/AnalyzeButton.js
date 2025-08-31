/**
 * AnalyzeButton - 分析按钮统一入口
 * 
 * 职责：组合UI和Manager组件，提供向后兼容的API接口
 * 继承BaseComponent，使用组合模式整合子组件
 */
class AnalyzeButton extends BaseComponent {
    constructor(config) {
        super(config);
        
        // 保存原始配置
        this.originalConfig = config;
        
        // 基础属性
        this.constants = config.analyzeButtonConstants || this.context?.getConstants('analyzeButton');
        this.mode = config.mode || this.constants?.MODES.PRESET || 'preset';
        this.resultContainer = config.resultContainer;
        
        // 组件状态
        this.currentState = this.constants?.STATES.WAITING_DATA || 'waiting-data';
        this.currentTweetData = null;
        
        // 子组件引用
        this.ui = null;
        this.manager = null;
        
        // 验证必要依赖
        if (!this.constants) {
            throw new Error('[AnalyzeButton] analyzeButtonConstants is required');
        }
        
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        // 验证特定配置
        const required = ['analyzeButtonConstants'];
        for (const prop of required) {
            if (!config[prop]) {
                throw new Error(`[AnalyzeButton] ${prop} is required`);
            }
        }
        
        return true;
    }
    
    /**
     * 创建DOM元素 - 实际由UI组件处理
     */
    createElements() {
        this.initializeSubComponents();
        
        // 关键修复：在createElements阶段就设置element
        if (this.ui && this.ui.element) {
            this.element = this.ui.element;
        } else {
            console.error('[AnalyzeButton] ❌ UI component element not available!');
        }
        
    }
    
    /**
     * 初始化子组件
     */
    initializeSubComponents() {
        try {
            // 创建UI组件，传递parentId用于事件标识
            this.ui = new AnalyzeButtonUI({
                ...this.originalConfig,
                analyzeButtonConstants: this.constants,
                mode: this.mode,
                context: this.context,
                parentId: this.id  // 用于事件标识
            });
            
            // 创建Manager组件，传递parentId用于事件过滤
            this.manager = new AnalyzeManager({
                ...this.originalConfig,
                analyzeButtonConstants: this.constants,
                mode: this.mode,
                resultContainer: this.resultContainer,
                context: this.context,
                parentId: this.id  // 用于事件过滤
            });
            
            // 标准初始化子组件（调用BaseComponent的initialize）
            this.ui.initialize();
            
            this.manager.initialize();
            
            
        } catch (error) {
            console.error('[AnalyzeButton] Failed to create sub-components:', error);
            throw error;
        }
    }
    
    /**
     * 初始化状态
     */
    initializeState() {
        this.setState({
            initialized: true,
            mode: this.mode,
            hasUI: !!this.ui,
            hasManager: !!this.manager
        });
    }
    
    /**
     * 绑定事件
     */
    bindEvents() {
        // 建立UI和Manager之间的通信
        this.setupComponentCommunication();
    }
    
    /**
     * 建立组件间通信
     */
    setupComponentCommunication() {
        if (!this.ui || !this.manager) {
            console.warn('[AnalyzeButton] Cannot setup communication - components not ready');
            return;
        }
        
        // UI状态变化 → 更新全局状态
        this.ui.on('ui:stateChanged', (data) => {
            this.handleUIStateChange(data);
        });
        
        // UI模式变化 → 同步到Manager
        this.ui.on('ui:modeChanged', (data) => {
            this.manager.setMode(data.newMode);
            this.mode = data.newMode;
        });
        
        // Manager状态变化 → 同步到UI
        this.manager.on('analyze:stateChanged', (data) => {
            this.handleManagerStateChange(data);
        });
        
        // Manager错误 → 同步到UI
        this.manager.on('analyze:error', (data) => {
            this.handleManagerError(data);
        });
        
        // 监听数据更新事件（来自UICoordinator）
        if (this.context) {
            this.context.subscribeEvent('component:dataUpdate', (eventData) => {
                if (eventData.tweetData) {
                    this.updateTweetData(eventData.tweetData);
                }
            });
        }
        
        // Component communication established
    }
    
    /**
     * 渲染 - 委托给UI组件
     */
    render() {
        if (this.ui) {
            // UI组件负责实际的DOM渲染
            this.ui.render();
            
            // element已经在createElements中设置，这里只需确认
            if (!this.element && this.ui.element) {
                this.element = this.ui.element;
            }
        } else {
            console.warn('[AnalyzeButton] 🎨 No UI component found for rendering!');
        }
    }
    
    /**
     * 处理UI状态变化
     */
    handleUIStateChange(data) {
        if (this.currentState === data.newState) {
            return; // 状态相同，防止循环事件
        }
        
        this.currentState = data.newState;
        
        // 发送兼容的状态变化事件
        this.emitEvent('stateChanged', {
            oldState: data.oldState,
            newState: data.newState,
            component: 'AnalyzeButton'
        });
    }
    
    /**
     * 处理Manager状态变化
     */
    handleManagerStateChange(data) {
        // 防止状态循环更新
        if (this.currentState === data.newState) {
            return; // 状态相同，阻止事件发送
        }
        
        // 更新本地状态
        this.currentState = data.newState;
        
        // 不再发送analyze:stateChanged事件，防止循环
        // this.emitEvent('analyze:stateChanged', data);
        // Manager state changed
    }
    
    /**
     * 处理Manager错误
     */
    handleManagerError(data) {
        // 将错误信息传递给UI显示 - 统一使用BaseComponent事件系统
        if (this.ui && data.suggestedState) {
            this.emitEvent('analyze:stateChanged', {
                newState: data.suggestedState,
                data: { error: data.message }
            });
        }
    }
    
    // ==================== 向后兼容的API接口 ====================
    
    /**
     * 兼容方法：分析
     */
    async analyze() {
        if (!this.manager) {
            throw new Error('[AnalyzeButton] Manager component not available');
        }
        
        // 通过事件系统触发分析，模拟用户点击 - 统一使用BaseComponent事件系统
        if (this.currentTweetData) {
            this.emitEvent('analyze:requested', {
                mode: this.mode,
                tweetId: this.currentTweetData.tweetId,
                source: 'api'
            });
        } else {
            throw new Error('No tweet data available for analysis');
        }
    }
    
    /**
     * 兼容方法：设置状态
     */
    setState(newState) {
        // 如果是字符串状态，直接设置
        if (typeof newState === 'string') {
            this.updateComponentState(newState);
        } 
        // 如果是对象，提取状态
        else if (newState && newState.state) {
            this.updateComponentState(newState.state);
        }
        // 如果是BaseComponent的setState，调用父类方法
        else if (typeof newState === 'object') {
            super.setState(newState);
        }
    }
    
    /**
     * 更新组件状态
     */
    updateComponentState(newState) {
        this.currentState = newState;
        
        // 通知UI组件更新 - 统一使用BaseComponent事件系统
        if (this.ui) {
            this.emitEvent('analyze:stateChanged', {
                newState,
                tweetId: this.currentTweetData?.tweetId,
                source: 'api'
            });
        }
    }
    
    /**
     * 兼容方法：设置模式
     */
    setMode(newMode) {
        if (this.mode === newMode) {
            return;
        }
        
        this.mode = newMode;
        
        // 同步到子组件
        if (this.ui) {
            this.ui.setMode(newMode);
        }
        if (this.manager) {
            this.manager.setMode(newMode);
        }
    }
    
    /**
     * 兼容方法：显示错误
     */
    showError(message) {
        if (this.manager) {
            this.manager.displayError(message);
        }
        
        this.updateComponentState(this.constants.STATES.ERROR);
    }
    
    /**
     * 兼容方法：显示成功
     */
    showSuccess() {
        this.updateComponentState(this.constants.STATES.SUCCESS);
    }
    
    /**
     * 兼容方法：清空结果
     */
    clearResults() {
        if (this.manager) {
            this.manager.clearResults();
        }
    }
    
    /**
     * 兼容方法：更新推文数据
     */
    updateTweetData(tweetData) {
        this.currentTweetData = tweetData;
        
        // 同步到UI组件
        if (this.ui && tweetData) {
            this.ui.updateTweetId(tweetData.tweetId);
        }
        
        // 同步到Manager组件
        if (this.manager) {
            this.manager.updateTweetData(tweetData);
        }
        
        // 发送兼容事件
        this.emitEvent('tweetDataUpdated', tweetData);
    }
    
    /**
     * 兼容方法：推文数据更新事件处理
     */
    onTweetDataUpdate(newData) {
        this.updateTweetData(newData);
    }
    
    /**
     * 兼容方法：获取当前状态
     */
    getCurrentState() {
        return this.currentState;
    }
    
    /**
     * 兼容方法：获取当前模式
     */
    getCurrentMode() {
        return this.mode;
    }
    
    /**
     * 兼容方法：检查是否正在分析
     */
    isAnalyzing() {
        return this.currentState === this.constants.STATES.ANALYZING;
    }
    
    /**
     * 兼容方法：检查是否有错误
     */
    hasError() {
        return this.currentState === this.constants.STATES.ERROR;
    }
    
    /**
     * 兼容方法：获取分析结果
     */
    getAnalysisResult() {
        return this.manager ? this.manager.latestAnalysisResult : null;
    }
    
    /**
     * 兼容方法：初始化结果容器
     */
    initializeResultContainer() {
        // Manager已经处理了结果容器的创建
        // Result container handled by manager
    }
    
    /**
     * 兼容方法：创建结果容器
     */
    createResultContainer() {
        if (this.manager) {
            return this.manager.createResultContainer();
        }
        return null;
    }
    
    /**
     * 兼容方法：显示/隐藏
     */
    show() {
        if (this.ui) {
            this.ui.show();
        }
        super.show();
    }
    
    hide() {
        if (this.ui) {
            this.ui.hide();
        }
        super.hide();
    }
    
    /**
     * 兼容方法：启用/禁用
     */
    enable() {
        if (this.ui) {
            this.ui.enable();
        }
        super.enable();
    }
    
    disable() {
        if (this.ui) {
            this.ui.disable();
        }
        super.disable();
    }
    
    // ==================== 新增功能方法 ====================
    
    /**
     * 获取UI组件实例
     */
    getUIComponent() {
        return this.ui;
    }
    
    /**
     * 获取Manager组件实例
     */
    getManagerComponent() {
        return this.manager;
    }
    
    /**
     * 获取组件信息
     */
    getComponentInfo() {
        return {
            ...super.getInfo(),
            mode: this.mode,
            currentState: this.currentState,
            hasUI: !!this.ui,
            hasManager: !!this.manager,
            uiState: this.ui ? this.ui.getUIState() : null,
            managerState: this.manager ? this.manager.getManagerState() : null
        };
    }
    
    /**
     * 验证组件完整性
     */
    validateIntegrity() {
        const issues = [];
        
        if (!this.ui) {
            issues.push('UI component not initialized');
        }
        
        if (!this.manager) {
            issues.push('Manager component not initialized');
        }
        
        if (!this.constants) {
            issues.push('Constants not available');
        }
        
        if (!this.context) {
            issues.push('Context not available');
        }
        
        return {
            isValid: issues.length === 0,
            issues
        };
    }
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // 销毁子组件
        if (this.ui) {
            this.ui.destroy();
            this.ui = null;
        }
        
        if (this.manager) {
            this.manager.destroy();
            this.manager = null;
        }
        
        // 清理引用
        this.originalConfig = null;
        this.constants = null;
        this.resultContainer = null;
        this.currentTweetData = null;
        
        // Component destroyed
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.AnalyzeButton = AnalyzeButton;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AnalyzeButton;
}
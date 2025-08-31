/**
 * AnalyzeManager - Analysis Coordinator, Data Manager and Error Handler
 * 
 * Core Responsibilities:
 * - Analysis request processing and flow control
 * - Tweet data retrieval and validation  
 * - Analysis parameter preparation and AI service calls
 * - State management and event coordination
 * - Error handling and retry mechanism
 * 
 * Inherits: BaseComponent
 * Dependencies: ComponentContext, AnalysisRenderer
 * Lines: ~350 lines
 */
class AnalyzeManager extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[AnalyzeManager] ComponentContext is required');
        }
        
        this.context = config.context;
        
        // Business configuration
        this.constants = config.analyzeButtonConstants || this.context?.getConstants('analyzeButton');
        this.mode = config.mode || this.constants?.MODES.PRESET || 'preset';
        
        // === Core business state (privatized) ===
        this._isAnalyzing = false;
        this._currentTweetData = null;
        this._latestAnalysisResult = null;
        this.isRetrying = false;
        this.lastRequestTime = 0;
        
        // External component getters (maintain backward compatibility)
        this.getRoleSelector = config.getRoleSelector;
        this.getCustomPromptEditor = config.getCustomPromptEditor;
        this.parentId = config.parentId;
        
        // === Key: Create UI composition component ===
        this.renderer = new AnalysisRenderer({
            ...config,  // Pass all original configurations
            parent: this,  // Pass this reference
            context: this.context,
            parentId: this.parentId
        });
        
        // Validate dependencies
        if (!this.constants) {
            throw new Error('[AnalyzeManager] analyzeButtonConstants is required');
        }
    }
    
    // === Backward compatible property accessors ===
    get isAnalyzing() { return this._isAnalyzing; }
    get currentTweetData() { return this._currentTweetData; }
    get latestAnalysisResult() { return this._latestAnalysisResult; }
    
    /**
     * Validate configuration
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        // Business-specific validation
        if (config.mode && !['preset', 'custom'].includes(config.mode)) {
            throw new Error('[AnalyzeManager] Invalid mode. Must be "preset" or "custom"');
        }
        
        return true;
    }
    
    /**
     * Initialize - Manager doesn't need DOM elements directly
     */
    createElements() {
        // Manager component delegates DOM creation to renderer
        if (this.renderer) {
            this.renderer.initialize();
        }
    }
    
    // === UI methods removed - delegated to AnalysisRenderer ===
    
    /**
     * 绑定事件
     */
    bindEvents() {
        // 监听UI组件的分析请求 - BaseComponent会添加component:前缀
        if (this.context) {
            this.context.subscribeEvent('component:analyze:requested', this.handleAnalyzeRequest.bind(this));
        }
        
        // 监听AI服务的分析事件
        if (this.context) {
            this.context.subscribeEvent('ai:analysis:started', this.handleAnalysisStarted.bind(this));
            this.context.subscribeEvent('ai:analysis:completed', this.handleAnalysisCompleted.bind(this));
            this.context.subscribeEvent('ai:analysis:error', this.handleAnalysisError.bind(this));
            this.context.subscribeEvent('config:updated', this.handleConfigUpdated.bind(this));
        }
    }
    
    /**
     * 处理分析请求
     */
    async handleAnalyzeRequest(eventData) {
        try {
            // 事件过滤：只处理来自配对UI组件的请求
            if (this.parentId && eventData.componentId !== this.parentId) {
                return;
            }
            
            // 增强重复分析保护
            if (this.isAnalyzing || this.isRetrying) {
                console.warn('[AnalyzeManager] Analysis already in progress or retrying, ignoring request');
                return;
            }
            
            // 添加请求时间间隔保护（防止短时间内重复点击）
            const now = Date.now();
            if (this.lastRequestTime && (now - this.lastRequestTime) < 1000) {
                console.warn('[AnalyzeManager] Too frequent analysis requests, ignoring');
                return;
            }
            this.lastRequestTime = now;
            
            // 验证请求数据
            if (!this.validateAnalyzeRequest(eventData)) {
                return;
            }
            
            // 更新模式（如果需要）
            if (eventData.mode && eventData.mode !== this.mode) {
                this.setMode(eventData.mode);
            }
            
            // 开始分析
            await this.startAnalysis(eventData.tweetId);
            
        } catch (error) {
            this.handleError(error, 'handleAnalyzeRequest');
            this.emitError('Analysis request failed', error);
        }
    }
    
    /**
     * 验证分析请求
     */
    validateAnalyzeRequest(eventData) {
        if (!eventData.tweetId) {
            this.emitError('No tweet ID provided for analysis');
            return false;
        }
        
        // 检查AI服务是否可用
        if (this.context) {
            const aiService = this.context.getAIService();
            if (!aiService || typeof aiService.analyze !== 'function') {
                this.emitError('AI service not available');
                return false;
            }
            
            if (typeof aiService.hasActiveConfig === 'function' && !aiService.hasActiveConfig()) {
                this.emitError('API configuration required', null, this.constants.STATES.NO_CONFIG);
                return false;
            }
        }
        
        return true;
    }
    
    /**
     * 开始分析
     */
    async startAnalysis(tweetId) {
        try {
            this._isAnalyzing = true;
            
            // 获取推文数据
            const tweetData = await this.getTweetData(tweetId);
            if (!tweetData) {
                throw new Error('Failed to get tweet data');
            }
            
            this._currentTweetData = tweetData;
            
            // 发送分析开始状态
            this.emitStateChange(this.constants.STATES.ANALYZING, {
                tweetId,
                startTime: Date.now()
            });
            
            // 获取分析参数
            const analysisOptions = await this.prepareAnalysisOptions();
            
            // 调用AI服务
            const aiService = this.context.getAIService();
            const result = await aiService.analyze(
                tweetData,
                this.mode,
                '', // background_info
                analysisOptions
            );
            
            // 处理分析结果
            this.handleSuccessfulAnalysis(result, tweetData);
            
        } catch (error) {
            this.handleAnalysisFailure(error);
        } finally {
            this._isAnalyzing = false;
        }
    }
    
    /**
     * 获取推文数据
     */
    async getTweetData(tweetId) {
        // Handle multiple IDs connected, take the first ID
        const cleanTweetId = tweetId ? tweetId.split(' ')[0] : null;
        
        // Use existing tweet data directly, avoid complex external calls
        if (this._currentTweetData && this._currentTweetData.tweetId === cleanTweetId) {
            return this._currentTweetData;
        }
        
        // If no matching data, use current data directly (if available)
        if (this._currentTweetData) {
            return this._currentTweetData;
        }
        
        console.warn(`[AnalyzeManager] No tweet data available for ID: ${cleanTweetId}`);
        throw new Error(`Tweet data not available for ID: ${cleanTweetId}`);
    }
    
    /**
     * 准备分析选项
     */
    async prepareAnalysisOptions() {
        const options = {};
        
        if (this.mode === this.constants.MODES.CUSTOM) {
            // 自定义模式：获取自定义提示词
            if (typeof this.getCustomPromptEditor === 'function') {
                const editor = this.getCustomPromptEditor();
                if (editor && typeof editor.getPrompts === 'function') {
                    const prompts = editor.getPrompts();
                    if (prompts.systemPrompt && prompts.userPrompt) {
                        options.customSystemPrompt = prompts.systemPrompt;
                        options.customUserPrompt = prompts.userPrompt;
                    }
                }
            }
            
            if (!options.customSystemPrompt || !options.customUserPrompt) {
                throw new Error('Custom prompts are required for custom mode');
            }
            
        } else {
            // 预设模式：获取选中的角色
            if (typeof this.getRoleSelector === 'function') {
                const roleSelector = this.getRoleSelector();
                if (roleSelector && typeof roleSelector.getSelectedRole === 'function') {
                    const selectedRole = roleSelector.getSelectedRole();
                    if (selectedRole) {
                        options.selectedRole = selectedRole;
                    }
                }
                
                // 获取背景信息
                if (roleSelector && typeof roleSelector.getBackgroundInfo === 'function') {
                    const backgroundInfo = roleSelector.getBackgroundInfo();
                    if (backgroundInfo) {
                        options.backgroundInfo = backgroundInfo;
                    }
                }
            }
        }
        
        return options;
    }
    
    /**
     * 处理分析成功 - 复刻V1预览逻辑
     */
    handleSuccessfulAnalysis(result, tweetData) {
        this._latestAnalysisResult = result;
        this.latestAnalysisOriginalTweet = tweetData;
        
        // 发送成功状态
        this.emitStateChange(this.constants.STATES.SUCCESS, {
            result,
            tweetData,
            mode: this.mode,
            completedTime: Date.now()
        });
        
        if (this.renderer) {
            this.renderer.showResultPreview(result, tweetData);
        }
    }
    
    // === UI method removed - delegated to AnalysisRenderer ===
    
    // === UI modal method removed - delegated to AnalysisRenderer ===
    
    /**
     * 处理分析失败
     */
    handleAnalysisFailure(error) {
        console.error('[AnalyzeManager] Analysis failed:', error);
        
        console.error('[AnalyzeManager] API Analysis Error:', {
            error: error.message || error,
            mode: this.mode,
            tweetId: this._currentTweetData?.tweetId,
            timestamp: new Date().toISOString()
        });
        
        // 发送错误状态
        this.emitStateChange(this.constants.STATES.ERROR, {
            error: error.message || 'Analysis failed',
            timestamp: Date.now()
        });
        
        // Delegate to renderer for error UI display
        if (this.renderer) {
            this.renderer.displayError(error.message || 'Analysis failed');
        }
    }
    
    /**
     * Display analysis result - deprecated, now use renderer
     */
    displayResult(result, tweetData) {
        console.warn('[AnalyzeManager] displayResult is deprecated - use renderer.showResultPreview instead');
        if (this.renderer) {
            this.renderer.showResultPreview(result, tweetData);
        }
    }
    
    // === UI modal method removed - delegated to AnalysisRenderer ===
    
    // === UI container method removed - delegated to AnalysisRenderer ===
    
    // === UI element creation method removed - delegated to AnalysisRenderer ===
    
    // === UI event binding method removed - delegated to AnalysisRenderer ===
    
    // === UI modal formatting method removed - delegated to AnalysisRenderer ===
    
    // === UI content processing method removed - delegated to AnalysisRenderer ===
    
    // === UI clipboard method removed - delegated to AnalysisRenderer ===
    
    // === UI text selection method removed - delegated to AnalysisRenderer ===
    
    // === UI scroll method removed - delegated to AnalysisRenderer ===
    
    // === UI error display method removed - delegated to AnalysisRenderer ===
    
    /**
     * Clear results - delegate to renderer for backward compatibility
     */
    clearResults() {
        if (this.renderer) {
            this.renderer.clearResults();
        }
    }
    
    /**
     * Retry analysis - prevent infinite retry
     */
    async retryAnalysis() {
        if (this.isRetrying || this._isAnalyzing) {
            console.warn('[AnalyzeManager] Already analyzing or retrying, ignoring retry request');
            return;
        }
        
        if (this._currentTweetData) {
            this.isRetrying = true;
            try {
                await this.startAnalysis(this._currentTweetData.tweetId);
            } finally {
                this.isRetrying = false;
            }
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
        
        // 发送模式变化事件
        this.emitEvent('analyze:modeChanged', {
            oldMode,
            newMode,
            tweetId: this._currentTweetData?.tweetId
        });
        
    }
    
    /**
     * Update tweet data
     */
    updateTweetData(tweetData) {
        this._currentTweetData = tweetData;
        
        // Send tweet data update event
        this.emitEvent('analyze:tweetDataUpdated', {
            tweetId: tweetData?.tweetId,
            tweetData,
            timestamp: Date.now()
        });
    }
    
    /**
     * 发送状态变化事件
     */
    emitStateChange(newState, data = {}) {
        // 发送本地状态事件（原有逻辑保持不变）
        this.emitEvent('analyze:stateChanged', {
            newState,
            data,
            tweetId: this._currentTweetData?.tweetId,
            timestamp: Date.now()
        });
        
        // 关键状态时发送全局状态事件，让所有按钮实例都能接收
        if (newState === this.constants.STATES.ANALYZING || 
            newState === this.constants.STATES.SUCCESS || 
            newState === this.constants.STATES.ERROR) {
            this.emitEvent('analyze:stateChanged', {
                newState,
                data,
                tweetId: null,           // 全局状态不绑定特定推文
                globalState: true,       // 关键标识: 这是全局状态事件
                timestamp: Date.now()
            });
        }
    }
    
    /**
     * 发送错误事件
     */
    emitError(message, error = null, suggestedState = null) {
        this.emitEvent('analyze:error', {
            message,
            error,
            suggestedState: suggestedState || this.constants.STATES.ERROR,
            tweetId: this._currentTweetData?.tweetId,
            timestamp: Date.now()
        });
    }
    
    /**
     * 处理AI分析开始事件
     */
    handleAnalysisStarted(eventData) {
        if (typeof window !== 'undefined' && window.logger) {
            window.logger.debug('Analysis started:', eventData.tweetId);
        }
    }
    
    /**
     * 处理AI分析完成事件
     */
    handleAnalysisCompleted(eventData) {
        if (typeof window !== 'undefined' && window.logger) {
            window.logger.debug('Analysis completed:', eventData.tweetId);
        }
    }
    
    /**
     * 处理AI分析错误事件
     */
    handleAnalysisError(eventData) {
        this.handleAnalysisFailure(new Error(eventData.error || 'Analysis failed'));
    }
    
    /**
     * 处理配置更新事件
     */
    handleConfigUpdated(eventData) {
        
        // 如果当前是无配置状态，切换到就绪状态
        // 这个逻辑应该由UI组件处理，Manager只负责业务逻辑
    }
    
    /**
     * Get manager state
     */
    getManagerState() {
        return {
            mode: this.mode,
            isAnalyzing: this._isAnalyzing,
            currentTweetData: this._currentTweetData,
            hasResult: !!this._latestAnalysisResult
        };
    }
    
    /**
     * Cleanup before destroy
     */
    beforeDestroy() {
        // Cancel ongoing analysis
        this._isAnalyzing = false;
        
        // Destroy renderer
        if (this.renderer) {
            this.renderer.destroy();
            this.renderer = null;
        }
        
        // Clear references
        this._currentTweetData = null;
        this._latestAnalysisResult = null;
        this.getRoleSelector = null;
        this.getCustomPromptEditor = null;
        
    }
}

// Export component
if (typeof window !== 'undefined') {
    window.AnalyzeManager = AnalyzeManager;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = AnalyzeManager;
}
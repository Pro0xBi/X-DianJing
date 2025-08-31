/**
 * CustomPromptEditor - 自定义提示词编辑器
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 * 
 * 核心职责:
 * - 提供系统提示词和用户提示词的编辑界面
 * - 防抖处理用户输入，避免频繁触发
 * - 自动保存和加载提示词到Chrome存储
 * - 发布prompts:updated事件通知其他组件
 */
class CustomPromptEditor extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[CustomPromptEditor] ComponentContext is required');
        }
        
        this.context = config.context;
        this.aiService = this.context.getAIService();
        this.eventManager = this.context.getEventManager();
        this.CONSTANTS = this.context.getConstants('customPrompt');
        
        this.systemPromptInput = null;
        this.userPromptInput = null;
        this.isDirty = false;
        this.isLoading = false;
        
        // === 防抖函数绑定 ===
        this._initializeEventHandlers();
    }
    
    /**
     * 重写CSS类名以保持V1兼容性
     */
    getDefaultClassName() {
        return 'customprompteditor';
    }
    
    /**
     * 初始化事件处理器 - 防抖函数绑定
     */
    _initializeEventHandlers() {
        this._debouncedSystemPromptHandler = this.debounce(
            this.handlePromptChange.bind(this), 
            this.CONSTANTS?.DEBOUNCE_DELAY || 500
        );
        this._debouncedUserPromptHandler = this.debounce(
            this.handlePromptChange.bind(this), 
            this.CONSTANTS?.DEBOUNCE_DELAY || 500
        );
        this._handleContainerClick = this._handleContainerClick.bind(this);
    }
    
    /**
     * 防抖工具函数 - 自实现替代V1外部函数
     */
    debounce(func, wait) {
        let timeout;
        return function executedFunction() {
            const context = this;
            const args = arguments;
            const later = function() {
                timeout = null;
                func.apply(context, args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    }
    
    // === BaseComponent生命周期方法 ===
    
    /**
     * 创建DOM元素
     */
    createElements() {
        super.createElements(); // ⚠️ 必须先调用父类创建this.element
        
        // 设置CSS选择器需要的data属性
        this.element.dataset.componentId = 'customprompteditor-1';
        
        // 创建系统提示词区域
        this._createSystemPromptSection();
        
        // 创建用户提示词区域  
        this._createUserPromptSection();
    }
    
    /**
     * 初始化组件状态
     */
    initializeState() {
        this.isDirty = false;
        this.isLoading = false;
    }
    
    /**
     * 绑定事件监听器
     */
    bindEvents() {
        // 绑定输入事件 - 使用防抖处理
        if (this.systemPromptInput) {
            this.systemPromptInput.addEventListener('input', this._debouncedSystemPromptHandler);
        }
        if (this.userPromptInput) {
            this.userPromptInput.addEventListener('input', this._debouncedUserPromptHandler);
        }
        
        // 绑定点击事件 - 委托给容器
        if (this.element) {
            this.addEventListener(this.element, 'click', this._handleContainerClick);
        }
    }
    
    /**
     * 渲染组件
     */
    render() {
        super.render(); // 确保element正确添加到container
    }
    
    /**
     * 后初始化处理 - 加载存储的提示词
     */
    afterInitialize() {
        this._loadInitialPrompts();
    }
    
    // === DOM创建方法 ===
    
    /**
     * 创建系统提示词区域
     */
    _createSystemPromptSection() {
        const systemPromptSection = document.createElement('div');
        systemPromptSection.className = 'prompt-section';
        
        const systemPromptLabel = document.createElement('div');
        systemPromptLabel.className = 'prompt-label';
        systemPromptLabel.innerHTML = `
            <div class="label-text">
                 <span>角色设定</span>
            </div>
            <div class="prompt-actions">
                <button id="savePrompts-${this.componentId}" class="prompt-btn save-btn" data-tooltip="保存提示词">💾</button> 
            </div>
        `;
        
        this.systemPromptInput = document.createElement('textarea');
        this.systemPromptInput.className = 'system-prompt';
        this.systemPromptInput.value = this.CONSTANTS?.DEFAULT_SYSTEM_PROMPT || '';
        
        systemPromptSection.appendChild(systemPromptLabel);
        systemPromptSection.appendChild(this.systemPromptInput);
        this.element.appendChild(systemPromptSection);
    }
    
    /**
     * 创建用户提示词区域
     */
    _createUserPromptSection() {
        const userPromptSection = document.createElement('div');
        userPromptSection.className = 'prompt-section';
        
        const userPromptLabel = document.createElement('div');
        userPromptLabel.className = 'prompt-label';
        userPromptLabel.innerHTML = `
            <div class="label-text">
                用户提示模板
                <span class="info-icon" data-tooltip="这里填写的是模板，实际分析时会把推文内容填充进去">ⓘ</span>
            </div>
        `;
        
        this.userPromptInput = document.createElement('textarea');
        this.userPromptInput.className = 'user-prompt';
        this.userPromptInput.value = this.CONSTANTS?.DEFAULT_USER_PROMPT || '';
        
        userPromptSection.appendChild(userPromptLabel);
        userPromptSection.appendChild(this.userPromptInput);
        this.element.appendChild(userPromptSection);
    }
    
    // === 事件处理方法 ===
    
    /**
     * 容器点击处理 - 委托事件处理
     */
    _handleContainerClick(event) {
        const saveButton = event.target.closest('.save-btn');
        if (saveButton) {
            this.handleSave();
        }
    }
    
    /**
     * 提示词输入变化处理 - 防抖处理
     */
    handlePromptChange() {
        if (!this.isLoading) {
            this.isDirty = true;
        }
    }
    
    // === 存储和加载功能 ===
    
    /**
     * 保存提示词到存储 - 完全保持V1实现逻辑
     */
    async handleSave() {
        if (this.isLoading) return;
        
        if (!this.systemPromptInput || !this.userPromptInput) {
            this._showToast('保存出错：编辑器未初始化', this.CONSTANTS?.TOAST_DURATION);
            return;
        }
        
        const systemPrompt = this.systemPromptInput.value.trim();
        const userPrompt = this.userPromptInput.value.trim();
        
        if (!systemPrompt || !userPrompt) {
            this._showToast('角色设定和用户提示模板不能为空', this.CONSTANTS?.TOAST_DURATION);
            return;
        }
        
        if (!this.aiService || typeof this.aiService.saveToStorage !== 'function') {
            this._showToast('保存功能出错', this.CONSTANTS?.TOAST_DURATION);
            return;
        }
        
        this.isLoading = true;
        
        try {
            const result = await this.aiService.saveToStorage({ 
                systemPrompt: systemPrompt, 
                userPrompt: userPrompt 
            });
            
            // 发布事件通知其他组件
            if (result && this.eventManager && typeof this.eventManager.publish === 'function') {
                try {
                    this.eventManager.publish('prompts:updated', { 
                        systemPrompt: systemPrompt, 
                        userPrompt: userPrompt, 
                        timestamp: Date.now() 
                    });
                } catch (publishError) {
                    console.error('[CustomPromptEditor] Failed to publish prompts:updated event:', publishError);
                }
            }
            
            this._showToast(result ? '提示词保存成功' : '提示词保存失败', this.CONSTANTS?.TOAST_DURATION);
            this.isDirty = !result;
            
        } catch (error) {
            console.error('[CustomPromptEditor] 保存提示词失败:', error);
            this._showToast('保存失败: ' + error.message, this.CONSTANTS?.TOAST_DURATION);
        } finally {
            this.isLoading = false;
        }
    }
    
    /**
     * 从存储加载初始提示词 - 保持V1逻辑
     */
    async _loadInitialPrompts() {
        if (!this.aiService || typeof this.aiService.loadFromStorage !== 'function') {
            return;
        }
        
        try {
            const data = await this.aiService.loadFromStorage();
            if (data && data.systemPrompt !== undefined && data.userPrompt !== undefined) {
                this.setPrompts(data.systemPrompt, data.userPrompt);
            }
        } catch (error) {
            console.error('[CustomPromptEditor] Error loading initial prompts:', error);
            this._showToast('加载已存提示词失败', this.CONSTANTS?.TOAST_DURATION);
        }
    }
    
    
    /**
     * 获取当前提示词内容
     */
    getPrompts() {
        if (!this.systemPromptInput || !this.userPromptInput) {
            return { systemPrompt: '', userPrompt: '' };
        }
        return { 
            systemPrompt: this.systemPromptInput.value.trim(), 
            userPrompt: this.userPromptInput.value.trim() 
        };
    }
    
    /**
     * 设置提示词内容
     */
    setPrompts(systemPrompt, userPrompt) {
        if (!this.systemPromptInput || !this.userPromptInput) {
            return;
        }
        if (systemPrompt !== undefined && systemPrompt !== null) {
            this.systemPromptInput.value = systemPrompt;
        }
        if (userPrompt !== undefined && userPrompt !== null) {
            this.userPromptInput.value = userPrompt;
        }
        this.isDirty = false;
    }
    
    // === 工具方法 ===
    
    /**
     * 显示Toast提示消息
     */
    _showToast(message, duration) {
        const toast = document.createElement('div');
        toast.className = 'toast custom-prompt-editor-toast'; 
        toast.textContent = message;
        document.body.appendChild(toast);
        setTimeout(() => {
            toast.remove();
        }, duration || 2000);
    }
    
    // === 组件销毁 ===
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // 清理事件监听器
        if (this.systemPromptInput) {
            this.systemPromptInput.removeEventListener('input', this._debouncedSystemPromptHandler);
        }
        if (this.userPromptInput) {
            this.userPromptInput.removeEventListener('input', this._debouncedUserPromptHandler);
        }
        this.removeEventListener('click', this._handleContainerClick);
        
        // 清理引用
        this.aiService = null;
        this.eventManager = null;
        this.CONSTANTS = null;
        this.systemPromptInput = null;
        this.userPromptInput = null;
        this._debouncedSystemPromptHandler = null;
        this._debouncedUserPromptHandler = null;
        this._handleContainerClick = null;
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.CustomPromptEditor = CustomPromptEditor;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = CustomPromptEditor;
}
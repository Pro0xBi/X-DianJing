/**
 * BackgroundInfo - 背景信息输入组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class BackgroundInfo extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[BackgroundInfo] ComponentContext is required');
        }
        
        this.context = config.context;
        
        
        // 初始化内部状态（保持原逻辑）
        this.value = '';
        this.maxLength = 500;
        this.textarea = null;
        this.counter = null;
        
        // 在构造函数中绑定方法，确保正确的this上下文
        this._handleInput = this._handleInput.bind(this);
        this._handleHeightAdjustment = this._handleHeightAdjustment.bind(this);
        
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        if (!config.context) {
            throw new Error('[BackgroundInfo] ComponentContext is required');
        }
        
        return true;
    }
    
    /**
     * 获取默认CSS类名 - 保持与V1相同的类名
     */
    getDefaultClassName() {
        return 'background-info';
    }
    
    /**
     * 创建DOM元素 - BaseComponent生命周期
     */
    createElements() {
        // Creating elements
        
        // 首先调用父类创建基础element
        super.createElements();
        
        // 设置CSS选择器需要的data属性
        this.element.dataset.componentId = 'backgroundinfov2-1';
        
        // 创建文本输入区域（保持原逻辑）
        this.textarea = document.createElement('textarea');
        this.textarea.className = 'background-info-textarea';
        this.textarea.placeholder = '在这里输入背景信息比如作者的身份，非必填，可以帮助AI提高输出内容质量';
        this.textarea.maxLength = this.maxLength; 

        // 创建字数计数器（保持原逻辑）
        this.counter = document.createElement('div');
        this.counter.className = 'character-counter';
        this.updateCounter(0);

        // 组装DOM（保持原逻辑）
        this.element.appendChild(this.textarea);
        this.element.appendChild(this.counter);
        
    }
    
    /**
     * 初始化状态 - BaseComponent生命周期
     */
    initializeState() {
        // Initializing state
        
        this.setState({
            initialized: true,
            value: this.value,
            maxLength: this.maxLength,
            hasTextarea: !!this.textarea,
            hasCounter: !!this.counter
        });
        
    }
    
    /**
     * 绑定事件 - BaseComponent生命周期
     */
    bindEvents() {
        // Binding events
        
        // 确保textarea存在再绑定事件（保持原逻辑）
        if (this.textarea) {
            this.textarea.addEventListener('input', this._handleInput);
            this.textarea.addEventListener('input', this._handleHeightAdjustment);
        } else {
            console.error('[BackgroundInfo] Textarea element not found during bindEvents.');
        }
        
    }
    
    /**
     * 渲染 - BaseComponent生命周期
     */
    render() {
        
        this.safeExecuteSync(() => {
            // 初始化计数器显示
            this.updateCounter(this.value.length);
        }, 'render-counter');
        
        // 调用父类渲染（确保element被正确添加到container）
        super.render();
        
    }
    
    /**
     * 初始化后处理 - BaseComponent生命周期
     */
    afterInitialize() {
        
        // 无异步操作需要执行
        
    }
    
    
    /**
     * 处理textarea输入 - 字符限制和状态更新（保持原逻辑）
     */
    _handleInput(e) {
        this.safeExecuteSync(() => {
            const text = e.target.value;
            let currentText = text;
            if (text.length > this.maxLength) {
                currentText = text.slice(0, this.maxLength);
                e.target.value = currentText;
            }
            this.value = currentText;
            
            // 更新内部状态
            this.setState({ value: currentText });
            
            this.updateCounter(this.value.length);
        }, 'handle-input');
    }

    /**
     * 处理textarea高度自适应（保持原逻辑）
     */
    _handleHeightAdjustment() {
        this.safeExecuteSync(() => {
            if (this.textarea) {
                this.textarea.style.height = 'auto';
                const maxHeight = 120;
                this.textarea.style.height = Math.min(this.textarea.scrollHeight, maxHeight) + 'px';
            }
        }, 'handle-height-adjustment');
    }

    /**
     * 更新字数计数器（保持原逻辑）
     */
    updateCounter(count) {
        if (!this.counter) return;
        this.counter.textContent = `${count}/${this.maxLength}`;
        this.counter.classList.toggle('limit-reached', count >= this.maxLength);
    }

    // === 业务接口（保持100%兼容） ===
    
    /**
     * 获取当前输入的背景信息
     */
    getValue() {
        const value = this.value.trim();
        return value;
    }

    /**
     * 清空输入
     */
    clear() {
        if (this.textarea) {
            this.textarea.value = '';
            this.textarea.style.height = 'auto';
        }
        this.value = '';
        
        // 更新内部状态
        this.setState({ value: '' });
        
        this.updateCounter(0);
    }

    // === BaseComponent生命周期清理 ===
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // Destroying component
        
        // 移除事件监听器（保持原逻辑）
        if (this.textarea) {
            this.textarea.removeEventListener('input', this._handleInput);
            this.textarea.removeEventListener('input', this._handleHeightAdjustment);
        }
        
        // 清理引用
        this.textarea = null;
        this.counter = null;
        this._handleInput = null;
        this._handleHeightAdjustment = null;
        
    }
}

// 全局注册
if (typeof window !== 'undefined') {
    window.BackgroundInfo = BackgroundInfo;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BackgroundInfo;
}
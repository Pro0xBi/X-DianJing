/**
 * ModalComponent - 模态框组件
 * 
 * 继承: BaseComponent
 * 依赖注入: ComponentContext
 * 生命周期: BaseComponent标准生命周期方法
 * 
 * 职责: 全局模态框单例，用于显示AI分析结果
 * - 管理模态框可见性状态（visible/hidden）
 * - 提供安全的HTML内容渲染
 * - 处理用户交互（点击关闭、ESC键、遮罩层）
 * - 支持完整的资源清理和销毁
 */
class ModalComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[ModalComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        // ModalComponent暂无需从context获取其他服务
        
        this.isVisible = false;
        
        // === 事件处理器绑定 ===
        this._handleEscapeKey = this._handleEscapeKey.bind(this);
    }
    
    /**
     * 重写方法保持CSS兼容性
     */
    getDefaultClassName() {
        return 'ai-result-modal-overlay';
    }
    
    /**
     * BaseComponent生命周期: 创建DOM元素
     */
    createElements() {
        super.createElements(); // ⚠️ 必须先调用
        
        // === 关键CSS兼容性设置 ===
        this.element.id = 'global-ai-result-modal'; // 固定ID
        this.element.dataset.componentId = 'modalcomponent-1'; // ⚠️ 关键：CSS选择器依赖
        
        // 创建完整的模态框结构
        this._createModalStructure();
    }
    
    /**
     * 创建完整的模态框DOM结构 - 精确复制V1实现
     */
    _createModalStructure() {
        this.modalContent = document.createElement('div');
        this.modalContent.className = 'ai-result-modal-content';
        
        this._createHeader();
        
        // 关闭按钮
        this._createCloseButton();
        
        // 内容区域
        this._createContentArea();
        
        this.modalContent.appendChild(this.headerElement);
        this.modalContent.appendChild(this.closeButton);
        this.modalContent.appendChild(this.contentArea);
        this.element.appendChild(this.modalContent);
    }
    
    /**
     * 创建Header区域 - 精确复制ModalComponent.js:17-39的实现
     */
    _createHeader() {
        this.headerElement = document.createElement('div');
        this.headerElement.className = 'modal-header';

        this.logoElement = document.createElement('span');
        this.logoElement.className = 'modal-logo';

        this.logoImgElement = document.createElement('img');
        this.logoImgElement.className = 'modal-logo-img';
        try {
            this.logoImgElement.src = chrome.runtime.getURL('icons/icon48.png');
        } catch (e) {
            console.warn("[ModalComponent] Failed to get logo URL. May not be in an extension context.", e);
            this.logoImgElement.src = '../../icons/icon48.png';
        }
        this.logoImgElement.alt = 'AI点睛 Logo';

        this.titleElement = document.createElement('h2');
        this.titleElement.className = 'modal-title';
        this.titleElement.textContent = 'AI点睛';

        this.logoElement.appendChild(this.logoImgElement);
        this.headerElement.appendChild(this.logoElement);
        this.headerElement.appendChild(this.titleElement);
    }
    
    /**
     * 创建关闭按钮 - 精确复制ModalComponent.js:42-44的实现
     */
    _createCloseButton() {
        this.closeButton = document.createElement('button');
        this.closeButton.className = 'ai-result-modal-close';
        this.closeButton.innerHTML = '&times;';
    }
    
    /**
     * 创建内容区域 - 精确复制ModalComponent.js:46-47的实现
     */
    _createContentArea() {
        this.contentArea = document.createElement('div');
        this.contentArea.className = 'ai-result-modal-body';
    }
    
    /**
     * BaseComponent生命周期: 初始化状态
     */
    initializeState() {
        // 初始化可见性状态
        this.state.visible = false;
    }
    
    /**
     * BaseComponent生命周期: 绑定事件
     */
    bindEvents() {
        // 关闭按钮事件
        this.addEventListener(this.closeButton, 'click', () => this.hide());
        
        // 遮罩层点击关闭
        this.addEventListener(this.element, 'click', (event) => {
            if (event.target === this.element) {
                this.hide();
            }
        });
        
        // 阻止内容区点击冒泡
        this.addEventListener(this.modalContent, 'click', (event) => {
            event.stopPropagation();
        });
        
        // ESC键监听器会在show()时动态添加
    }
    
    /**
     * BaseComponent生命周期: 渲染
     */
    render() {
        // 应用可见性状态
        if (this.state.visible) {
            this.addClass('visible');
        } else {
            this.removeClass('visible');
        }
        
        super.render(); // 调用父类处理container添加
    }
    
    /**
     * BaseComponent生命周期: 后初始化处理
     */
    afterInitialize() {
        // 预留异步初始化扩展点 - 目前为空实现
    }
    
    /**
     * 状态更新后的处理 - 重写BaseComponent方法
     * setState调用后会触发此方法，需要重新渲染
     */
    onStateUpdate() {
        // 状态变化时重新渲染
        this.render();
    }
    
    /**
     * 显示模态框 - 保持V1接口完全兼容
     */
    show() {
        if (!this.state.visible) {
            this.setState({ visible: true }); // 触发render()
            this._addKeyboardListener();
        }
    }
    
    /**
     * 隐藏模态框 - 保持V1接口完全兼容
     */
    hide() {
        if (this.state.visible) {
            this.setState({ visible: false }); // 触发render()
            this._removeKeyboardListener();
        }
    }
    
    /**
     * 设置HTML内容 - 保持V1完全兼容
     * 这是UICoordinator和AnalyzeManager的关键依赖接口
     */
    setContent(htmlString) {
        if (!this.element) {
            this.handleError(new Error('Element not available'), 'setContent');
            return;
        }

        try {
            this.contentArea.innerHTML = htmlString;
            
        } catch (error) {
            this.handleError(error, 'setContent');
            
            this.contentArea.innerHTML = '<div style="color: red;">Error displaying content.</div>';
        }
    }
    
    /**
     * 销毁模态框组件 - 保持V1接口兼容，增强清理逻辑
     */
    destroy() {
        // 移除键盘监听器
        this._removeKeyboardListener();
        
        // 清空内容
        if (this.contentArea) {
            this.contentArea.innerHTML = '';
        }
        
        // 调用BaseComponent的销毁方法处理其他清理
        super.destroy();
    }
    
    /**
     * CSS类名操作方法 - V1兼容接口
     */
    addClass(className) {
        if (this.element) {
            this.element.classList.add(className);
        }
    }
    
    removeClass(className) {
        if (this.element) {
            this.element.classList.remove(className);
        }
    }
    
    /**
     * 添加键盘监听器 - ESC键关闭
     */
    _addKeyboardListener() {
        if (!this.escapeKeyListener) {
            this.escapeKeyListener = this._handleEscapeKey;
            document.addEventListener('keydown', this.escapeKeyListener);
        }
    }
    
    /**
     * 移除键盘监听器
     */
    _removeKeyboardListener() {
        if (this.escapeKeyListener) {
            document.removeEventListener('keydown', this.escapeKeyListener);
            this.escapeKeyListener = null;
        }
    }
    
    /**
     * ESC键处理器
     */
    _handleEscapeKey(event) {
        if (event.key === 'Escape') {
            this.hide();
        }
    }
    
    /**
     * BaseComponent生命周期: 销毁前清理
     */
    beforeDestroy() {
        // 清理键盘监听器
        this._removeKeyboardListener();
        
        // 清理状态引用
        this.isVisible = false;
        
        // 清理DOM引用
        this.modalContent = null;
        this.headerElement = null;
        this.logoElement = null;
        this.logoImgElement = null;
        this.titleElement = null;
        this.closeButton = null;
        this.contentArea = null;
        
        // 清理context引用
        this.context = null;
        
        // 其他清理由BaseComponent的cleanup机制自动处理
    }
}

// 导出组件
if (typeof window !== 'undefined') {
    window.ModalComponent = ModalComponent;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = ModalComponent;
}
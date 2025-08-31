/**
 * RoleButton - 角色按钮组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class RoleButton extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[RoleButton] ComponentContext is required');
        }
        
        this.context = config.context;
        
        this.role = config.role;
        this.isActive = config.isActive || false;
        this.onClickCallback = config.onClick;
        
        // 绑定事件处理方法
        this._handleClick = this._handleClick.bind(this);
        this._handleKeydown = this._handleKeydown.bind(this);
    }
    
    // === CSS兼容性保证 ===
    getDefaultClassName() {
        return 'role-btn';
    }
    
    // === BaseComponent生命周期方法 ===
    createElements() {
        super.createElements();
        // 手动设置CSS兼容的data-component-id
        this.element.dataset.componentId = 'rolebutton-1';
        
        // 设置按钮属性（保持原逻辑）
        this.element.setAttribute('role', 'button');
        this.element.tabIndex = 0;
        if (this.isActive) {
            this.element.classList.add('active');
        }
        if (this.role && this.role.id) {
            this.element.dataset.roleId = this.role.id;
        }
        
        // 创建内部DOM结构
        this.createContent();
    }
    
    createContent() {
        // 清空内容
        this.element.innerHTML = '';
        
        // 创建emoji元素（保持原逻辑）
        this.emojiDiv = document.createElement('div');
        this.emojiDiv.className = 'emoji';
        this.emojiDiv.textContent = this.role?.emoji || '👤';
        
        // 创建角色名称元素（保持原逻辑）
        this.nameDiv = document.createElement('div');
        this.nameDiv.className = 'role-name';
        this.nameDiv.textContent = this.role?.name || 'Unknown';
        
        // 组装DOM
        this.element.appendChild(this.emojiDiv);
        this.element.appendChild(this.nameDiv);
    }
    
    initializeState() {
        this.setState({
            initialized: true,
            isActive: this.isActive,
            hasRole: !!this.role,
            hasCallback: typeof this.onClickCallback === 'function'
        });
    }
    
    bindEvents() {
        // 绑定事件（保持原逻辑）
        if (this.element) {
            this.addEventListener(this.element, 'click', this._handleClick);
            this.addEventListener(this.element, 'keydown', this._handleKeydown);
        }
    }
    
    render() {
        // 更新ARIA属性
        this.element.setAttribute('aria-pressed', this.isActive.toString());
        
        super.render(); // 确保element添加到container
    }
    
    afterInitialize() {
        // 无异步操作需要执行
    }
    
    _handleClick() {
        if (this.onClickCallback && typeof this.onClickCallback === 'function') {
            this.onClickCallback(this.role);
        }
    }
    
    _handleKeydown(event) {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            this._handleClick();
        }
    }
    
    // === 业务接口（保持100%兼容） ===
    setActive(isActive) {
        this.isActive = !!isActive;
        this.element.classList.toggle('active', this.isActive);
        this.element.setAttribute('aria-pressed', this.isActive.toString());
        
        // 更新内部状态
        this.setState({ isActive: this.isActive });
    }
    
    // === BaseComponent生命周期清理 ===
    beforeDestroy() {
        // 移除事件监听器（保持原逻辑）
        this.removeEventListener('click', this._handleClick);
        this.removeEventListener('keydown', this._handleKeydown);
        
        // 清理回调和引用
        this.onClickCallback = null;
        this._handleClick = null;
        this._handleKeydown = null;
        this.emojiDiv = null;
        this.nameDiv = null;
    }
}
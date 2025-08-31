/**
 * AuthorComponent - 作者信息显示组件
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class AuthorComponent extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[AuthorComponent] ComponentContext is required');
        }
        
        this.context = config.context;
        // 无需特殊服务依赖 - 纯UI组件
        
        // 初始化DOM元素引用
        this.elements = {
            authorDetails: null,
            displayName: null,
            username: null
        };
    }
    
    /**
     * 获取默认CSS类名 - 保持业务类名
     */
    getDefaultClassName() {
        return 'author-info';
    }
    
    /**
     * 创建DOM元素 - V2生命周期
     */
    createElements() {
        super.createElements();
        
        // 无需手动设置 dataset.componentId
        
        this.elements.authorDetails = document.createElement('div');
        this.elements.authorDetails.className = 'author-details';

        this.elements.displayName = document.createElement('div');
        this.elements.displayName.className = 'display-name';

        this.elements.username = document.createElement('div');
        this.elements.username.className = 'username';

        // 组装作者详情
        this.elements.authorDetails.appendChild(this.elements.displayName);
        this.elements.authorDetails.appendChild(this.elements.username);
        
        // 添加到主元素
        this.element.appendChild(this.elements.authorDetails);
    }
    
    /**
     * 初始化状态 - V2生命周期
     */
    initializeState() {
        this.state = {
            displayName: '',
            username: '',
            isVerified: false
        };
    }
    
    /**
     * 绑定事件 - V2生命周期
     */
    bindEvents() {
        // 当前版本无事件，保留空实现以备将来扩展
    }
    
    /**
     * 渲染组件 - V2生命周期
     */
    render() {
        // 更新显示名称
        if (this.elements.displayName) {
            this.elements.displayName.textContent = this.state.displayName;
        }

        // 更新用户名
        if (this.elements.username) {
            this.elements.username.textContent = `@${this.state.username}`;
        }
    }
    
    /**
     * 更新作者信息 - 保持V1接口完全一致
     * @param {Object} authorData 作者数据
     */
    updateAuthor(authorData) {
        this.setState({
            displayName: authorData.displayName || '',
            username: authorData.username || '',
            isVerified: authorData.isVerified || false
        });
    }
    
    /**
     * 销毁前清理 - V2生命周期
     */
    beforeDestroy() {
        // 清理DOM引用
        this.elements = null;
    }
}
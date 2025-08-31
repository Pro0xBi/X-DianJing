/**
 * RoleSelector - 角色选择器
 * 
 * 基于BaseComponent + ComponentContext架构
 * 保持100%业务逻辑兼容
 */
class RoleSelector extends BaseComponent {
    constructor(config) {
        super(config);
        
        if (!config.context) {
            throw new Error('[RoleSelector] ComponentContext is required');
        }
        
        this.context = config.context;
        this.aiService = this.context.getAIService();
        this.eventManager = this.context.getEventManager();
        this.componentFactory = this.context.getComponentFactory();
        
        
        
        // Get default role (maintain original logic)
        let defaultRole;
        if (this.aiService && this.aiService.rolesConfig && this.aiService.defaultRoleID) {
            const roles = this.aiService.rolesConfig;
            const defaultId = this.aiService.defaultRoleID;
            
            defaultRole = roles.find(role => role.id === defaultId);
            if (!defaultRole && roles.length > 0) {
                defaultRole = roles[0];
            }
        } else {
            defaultRole = null; 
        }
        this.currentRole = defaultRole;
        
        // Button mapping (maintain original logic)
        this.buttons = new Map();
        
    }
    
    /**
     * 验证配置
     */
    validateConfig(config) {
        super.validateConfig(config);
        
        if (!config.context) {
            throw new Error('[RoleSelector] ComponentContext is required');
        }
        
        return true;
    }
    
    /**
     * 获取默认CSS类名 - 保持与V1相同的类名
     */
    getDefaultClassName() {
        return 'roleselector';
    }
    
    /**
     * 创建DOM元素 - BaseComponent生命周期
     */
    createElements() {
        // Creating elements
        
        // First call parent class to create basic element
        super.createElements();
        
        // Set data attributes needed for CSS selectors
        this.element.dataset.componentId = 'roleselector-1';
        
    }
    
    /**
     * 初始化状态 - BaseComponent生命周期
     */
    initializeState() {
        // Initializing state
        
        this.setState({
            initialized: true,
            hasAIService: !!this.aiService,
            hasEventManager: !!this.eventManager,
            hasComponentFactory: !!this.componentFactory,
            currentRoleId: this.currentRole?.id || null
        });
        
    }
    
    /**
     * 绑定事件 - BaseComponent生命周期
     */
    bindEvents() {
        // Binding events
        // Event bindings can be added here as needed
    }
    
    /**
     * 渲染 - BaseComponent生命周期
     */
    render() {
        super.render();
        
        // 创建TabComponent
        this.tabComponent = this.context.createComponent('tab', {
            tabs: this.createCategoryTabs(),
            options: {
                defaultActiveTab: this.currentRole?.category || 'analysis',  // 根据当前角色动态设置默认分类
                styleMode: 'category-button'   // 新增：使用分类按钮样式
            }
        });
        
        if (this.tabComponent && this.tabComponent.element) {
            this.element.appendChild(this.tabComponent.element);
        }
        
        // Create BackgroundInfo after TabComponent (correct timing)
        this.createBackgroundInfo();
    }
    
    /**
     * 初始化后处理 - BaseComponent生命周期
     */
    afterInitialize() {
        
        // 异步加载用户角色（保持原逻辑）
        this.loadUserRoles();
        
        
    }
    
    
    /**
     * 创建分类标签页
     */
    createCategoryTabs() {
        const categories = this.groupRolesByCategory();
        const tabs = [];
        
        // 为每个分类创建Tab
        for (const [categoryId, categoryData] of Object.entries(categories)) {
            tabs.push({
                id: categoryId,
                title: categoryData.name,
                icon: categoryData.icon,
                content: this.createCategoryContent(categoryData.roles)
            });
        }
        
        return tabs;
    }
    
    /**
     * 按分类组织角色数据
     */
    groupRolesByCategory() {
        const categories = {
            'regular': { name: '常规', icon: '', roles: [] }
        };
        
        // 角色排序工具函数
        const sortRolesByDisplayOrder = (roles) => {
            if (!window.ROLE_DISPLAY_ORDER || !Array.isArray(window.ROLE_DISPLAY_ORDER)) {
                return roles; // 如果没有配置，保持原顺序
            }
            
            return [...roles].sort((a, b) => {
                const aIndex = window.ROLE_DISPLAY_ORDER.indexOf(a.id);
                const bIndex = window.ROLE_DISPLAY_ORDER.indexOf(b.id);
                
                // 未在配置中的角色排到最后
                const aOrder = aIndex === -1 ? 999 : aIndex;
                const bOrder = bIndex === -1 ? 999 : bIndex;
                
                return aOrder - bOrder;
            });
        };
        
        // 按category字段分组角色
        if (this.aiService && this.aiService.rolesConfig) {
            this.aiService.rolesConfig.forEach(role => {
                const categoryId = role.category || 'regular';
                if (categories[categoryId]) {
                    categories[categoryId].roles.push(role);
                }
            });
            
            // 对每个分类的角色按配置顺序排序
            Object.keys(categories).forEach(categoryId => {
                categories[categoryId].roles = sortRolesByDisplayOrder(categories[categoryId].roles);
            });
        }
        
        // 过滤掉空分类
        return Object.fromEntries(
            Object.entries(categories).filter(([_, data]) => data.roles.length > 0)
        );
    }
    
    /**
     * 创建分类内容容器
     */
    createCategoryContent(roles) {
        // 创建容器来承载RoleButton
        const container = document.createElement('div');
        container.className = 'category-roles-container';
        
        // 为每个角色创建RoleButton
        roles.forEach(role => {
            const buttonConfig = {
                role: role,
                isActive: this.currentRole && role.id === this.currentRole.id,
                onClick: (selectedRole) => this.handleRoleChange(selectedRole)
            };
            
            const buttonInstance = this.context.createComponent('roleButton', buttonConfig);
            if (buttonInstance && buttonInstance.element) {
                this.buttons.set(role.id, buttonInstance);
                container.appendChild(buttonInstance.element);
            }
        });
        
        return container;  // 返回HTMLElement给TabPanel
    }
    
    
    /**
     * 异步用户角色加载（保持原逻辑，增强错误处理）
     */
    async loadUserRoles() {
        if (!window.UserRoleSelector || typeof window.UserRoleSelector.loadAndValidateRoles !== 'function') {
            // UserRoleSelector not available, skipping user roles
            return;
        }
        
        try {
            const userRoles = await window.UserRoleSelector.loadAndValidateRoles();
            
            if (userRoles && userRoles.length > 0) {
                // 为用户角色添加特殊标记
                userRoles.forEach(role => {
                    role.category = 'user_defined';
                    role.isUserDefined = true;
                });
                
                // 添加用户角色Tab
                const userTab = {
                    id: 'user_defined',
                    title: '自定义',
                    icon: '',
                    content: this.createCategoryContent(userRoles)
                };
                
                if (this.tabComponent && typeof this.tabComponent.addTab === 'function') {
                    this.tabComponent.addTab(userTab);
                }
            } else {
                // No user roles found
            }
        } catch (error) {
            this.handleError(error, 'load-user-roles');
        }
    }
    

    /**
     * 创建BackgroundInfo组件（保持原逻辑）
     */
    createBackgroundInfo() {
        // Prevent duplicate creation
        if (this.backgroundInfo) {
            return;
        }
        
        this.safeExecuteSync(() => {
            this.backgroundInfo = this.context.createComponent('backgroundInfo', {});
            if (this.backgroundInfo && this.backgroundInfo.element) {
                this.element.appendChild(this.backgroundInfo.element);
            } else {
                throw new Error('[RoleSelector] Failed to create backgroundInfo component');
            }
        }, 'create-background-info');
    }

    /**
     * 角色变更处理（保持原逻辑，增强错误处理）
     */
    async handleRoleChange(selectedRole) {
        const previousRole = this.currentRole;
        
        try {
            // Role change requested
            
            // 验证角色有效性（保持原逻辑）
            if (!selectedRole || !selectedRole.id) {
                throw new Error('[RoleSelector] Invalid role provided to handleRoleChange');
            }
            
            // 更新按钮状态（保持原逻辑）
            this.buttons.forEach(button => {
                if (button.role) {
                    button.setActive(button.role.id === selectedRole.id);
                }
            });

            // 更新当前角色（保持原逻辑）
            this.currentRole = selectedRole;
            
            // 更新内部状态
            this.setState({ 
                currentRoleId: selectedRole.id 
            });

            // 发布事件（保持原格式，100%兼容）
            const timestamp = Date.now();
            const payload = {
                role: selectedRole, // 保持完整角色对象
                timestamp: timestamp
            };
            
            // Publishing role:changed event
            this.eventManager.publish('role:changed', payload);

        } catch (error) {
            console.error('[RoleSelector] Role change failed:', error);
            
            // 错误恢复（保持原逻辑）
            this.currentRole = previousRole;
            if (this.currentRole) {
                this.buttons.forEach(button => {
                    if (button.role) {
                        button.setActive(button.role.id === this.currentRole.id);
                    }
                });
            }
            this.handleError(error, 'role-change');
            throw error;
        }
    }

    // === 业务接口（保持100%兼容） ===
    
    /**
     * 获取当前选中的角色对象
     */
    getCurrentRole() {
        return this.currentRole;
    }

    /**
     * 获取当前输入的背景信息
     */
    getBackgroundInfo() {
        if (this.backgroundInfo && typeof this.backgroundInfo.getValue === 'function') {
            try {
                const value = this.backgroundInfo.getValue();
                return String(value || ''); 
            } catch (error) {
                this.handleError(error, 'get-background-info');
                return '';
            }
        } else {
            return '';
        }
    }

    // === BaseComponent生命周期清理 ===
    
    /**
     * 销毁前清理
     */
    beforeDestroy() {
        // Destroying component
        
        // 销毁TabComponent
        if (this.tabComponent && typeof this.tabComponent.destroy === 'function') {
            this.tabComponent.destroy();
            this.tabComponent = null;
        }
        
        // 清理buttons映射
        if (this.buttons) {
            this.buttons.forEach(button => {
                if (button && typeof button.destroy === 'function') {
                    button.destroy();
                }
            });
            this.buttons.clear();
        }
        
        // 清理backgroundInfo
        if (this.backgroundInfo && typeof this.backgroundInfo.destroy === 'function') {
            this.backgroundInfo.destroy();
        }
        
        // 清理引用
        this.aiService = null;
        this.eventManager = null;
        this.componentFactory = null;
        this.backgroundInfo = null;
        this.currentRole = null;
        
    }
}

// 全局注册
if (typeof window !== 'undefined') {
    window.RoleSelector = RoleSelector;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = RoleSelector;
}